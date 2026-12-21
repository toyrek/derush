"""Calcul local de 16 images avec les paramètres officiels de ToonCrafter."""
import os
import sys
import time
from pathlib import Path
from unittest.mock import patch

os.environ.update(XFORMERS_FORCE_DISABLE_TRITON='1', HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1',
                  TOKENIZERS_PARALLELISM='false', TORCH_FORCE_WEIGHTS_ONLY_LOAD='1')
racine = Path.cwd()
sys.path.insert(0, str(racine / 'source-toon'))
import torch
import open_clip
import numpy as np
from accelerate import init_empty_weights
from omegaconf import OmegaConf
from utils.utils import instantiate_from_config
from scripts.evaluation.funcs import batch_ddim_sampling, DDIMSampler


def charger():
    configuration = OmegaConf.load(racine / 'source-toon/configs/inference_512_v1.0.yaml').model
    configuration.params.unet_config.params.use_checkpoint = False
    configuration.params.en_and_decode_n_samples_a_time = 16
    # Les deux encodeurs sont déjà dans le modèle complet. Aucun second téléchargement.
    for source in (configuration.params.cond_stage_config, configuration.params.img_cond_stage_config):
        source.params.version = None
    with init_empty_weights(include_buffers=False), patch.object(open_clip.CLIP, 'to', lambda self, *a, **k: self):
        reseau = instantiate_from_config(configuration)
    etat = torch.load(racine / 'model.ckpt', map_location='cpu', mmap=True, weights_only=True)['state_dict']
    reseau.load_state_dict(etat, strict=True, assign=True)
    del etat
    for partie in (reseau.model, reseau.cond_stage_model, reseau.embedder, reseau.image_proj_model):
        partie.to(device='cuda', dtype=torch.float16)
    return reseau.eval().cuda()


def par_fenetres(reseau):
    """Décoder huit vues à la fois en gardant les deux vraies clés dans chaque fenêtre."""
    decoder = reseau.decode_first_stage

    def traiter(z, **options):
        n = z.shape[2]
        if n <= 8:
            return decoder(z, **options)
        # Chaque fenêtre contient six voisins et les deux appuis du dessin.
        # Dans le recouvrement, garder la vue la plus éloignée d’une coupure.
        departs = list(range(1, n - 7, 4)) + [n - 7]
        sorties = []
        for i, debut in enumerate(departs):
            indices = [0, *range(debut, debut + 6), n - 1]
            morceau = decoder(z[:, :, indices], **options)
            gauche = 0 if i == 0 else (departs[i-1] + debut + 6) // 2 - debut + 1
            droite = 8 if i == len(departs) - 1 else (departs[i+1] + debut + 6) // 2 - debut + 1
            sorties.append(morceau[:, :, gauche:droite])
        return torch.cat(sorties, dim=2)
    return traiter


@torch.no_grad()
def dessiner(reseau, debut, fin, texte, graine, etapes, mouvement, memoire_reduite):
    torch.manual_seed(graine)
    # Les marges prolongent les deux lignes du bord. Le cadre utile reste au format 16:9.
    cles = np.stack([np.fromfile(p, dtype=np.uint8).reshape((288, 512, 3)) for p in (debut, fin)])
    cles = np.pad(cles, ((0, 0), (16, 16), (0, 0), (0, 0)), mode='edge')
    pixels = torch.from_numpy(cles).permute(0, 3, 1, 2).to('cuda', torch.float32) / 127.5 - 1
    with torch.autocast('cuda', dtype=torch.float16):
        phrase = reseau.get_learned_conditioning([texte])
        vision = reseau.image_proj_model(reseau.embedder(pixels[:1]))
        code, cartes = reseau.first_stage_model.encode(pixels, return_hidden_states=True)
        poses = reseau.get_first_stage_encoding(code)
        appuis = [c.transpose(0, 1).unsqueeze(0).contiguous() for c in cartes]
        taille = (1, 4, 16, 40, 64)
        bornes = poses.new_zeros(taille)
        bornes[0, :, 0] = poses[0]
        bornes[0, :, -1] = poses[1]
        conditions = {'c_crossattn': [torch.cat((phrase, vision), dim=1)], 'c_concat': [bornes],
                      'fs': torch.tensor([mouvement], dtype=torch.long, device='cuda')}
        # Le texte et les images de référence sont déjà encodés lorsque le débruitage commence.
        calcul = DDIMSampler.sample
        def prelever(sampler, *args, **options):
            for partie in (reseau.cond_stage_model, reseau.embedder, reseau.image_proj_model):
                partie.to('meta')
            torch.cuda.empty_cache()
            options['callback'] = lambda i: print(f'ETAPE {i+1} {etapes}', flush=True)
            codes = calcul(sampler, *args, **options)
            reseau.model.to('meta')
            torch.cuda.empty_cache()
            print('DECODAGE', flush=True)
            return codes
        decoder = par_fenetres(reseau) if memoire_reduite else reseau.decode_first_stage
        with patch.object(DDIMSampler, 'sample', prelever), patch.object(reseau, 'decode_first_stage', decoder):
            sortie = batch_ddim_sampling(reseau, conditions, list(taille), ddim_steps=etapes,
                                         cfg_scale=7.5, ddim_eta=1.0, hs=appuis)[0, 0]
    if not torch.isfinite(sortie).all():
        raise ValueError('Le moteur a produit des valeurs non valides.')
    film = (sortie.float().clamp(-1, 1).permute(1, 2, 3, 0) * 127.5 + 127.5).round().byte().cpu().numpy()
    # Dérush conserve les deux dessins de la personne, sans passage par le décodeur.
    return film[1:-1, 16:-16].copy()


if __name__ == '__main__':
    instant = time.monotonic()
    torch.set_num_threads(4)
    if not torch.cuda.is_available():
        raise RuntimeError('CUDA_INDISPONIBLE')
    if torch.cuda.mem_get_info()[0] < 7 * 1024**3:
        raise RuntimeError('MEMOIRE_COURTE')
    memoire_reduite = torch.cuda.mem_get_info()[0] < 11 * 1024**3 or os.environ.get('DERUSH_ESSAI_MEMOIRE_ANIME') == '1'
    reseau = charger()
    print('PRET', round(time.monotonic()-instant, 1), 's', torch.cuda.memory_allocated()//1048576, 'Mo', flush=True)
    if len(sys.argv) > 1:
        import json
        dossier = Path(sys.argv[1])
        demande = json.loads((dossier / 'plan.json').read_text(encoding='utf-8'))
        resultat = dessiner(reseau, dossier / 'debut.rgb', dossier / 'fin.rgb', demande['texte'], demande['graine'], demande['etapes'], demande['mouvement'], memoire_reduite)
        with (dossier / 'intervalles.rgb').open('xb') as fichier:
            fichier.write(resultat.tobytes())
        print('TERMINE', round(time.monotonic()-instant, 1), 's', torch.cuda.max_memory_allocated()//1048576, 'Mo', flush=True)
