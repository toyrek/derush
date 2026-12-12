"""Dérush — repérer dans les rushes, sur la carte NVIDIA (la commande derush-medias, lib/reperer.mjs).

Six moteurs hors ligne : qwen (l'image, Qwen3-VL-Embedding 2B), reclasser (Qwen3-VL-Reranker 8B), pe-av (l'image et le
son ensemble, PE-AV de Meta), notes (des textes, BGE-M3), voix (qui parle quand, Nemotron 3 Diarization) et profondeur
(Video Depth Anything Small). Ils lisent un manifeste JSON et rendent un JSON sur la sortie standard, rien d'autre :
tout ce que les bibliothèques écrivent en route (avertissements, chargement) part sur la sortie d'erreur.

Lancé par Dérush avec DERUSH_REPERER_MOTEURS (le dossier des moteurs), DERUSH_FFMPEG et DERUSH_FFPROBE. Deux Python à
part : celui de qwen3-vl-recherche pour qwen et reclasser (transformers 4.57), celui de medias-yabai pour les autres
(transformers 5). Les noms des dossiers viennent de la première installation, faite à la main sur le PC de montage.
"""
import argparse
import hashlib
import io
import json
import os
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
import numpy as np
import torch
from PIL import Image

if not os.environ.get("DERUSH_REPERER_MOTEURS"):
    sys.exit("reperer.py : se lance par la commande derush-medias (DERUSH_REPERER_MOTEURS manque).")
MOTEURS = Path(os.environ["DERUSH_REPERER_MOTEURS"])
SUITE = MOTEURS / "medias-yabai"
MODELES = SUITE / "modeles"
QWEN = MOTEURS / "qwen3-vl-recherche/modeles"
FFMPEG = os.environ.get("DERUSH_FFMPEG") or "ffmpeg"
FFPROBE = os.environ.get("DERUSH_FFPROBE") or "ffprobe"


def lire_json(fichier):
    return json.loads(Path(fichier).read_text(encoding="utf-8-sig"))


def source(p):
    # le chemin tel qu'il est écrit, depuis le dossier où la commande est lancée : « ~ » n'est pas développé (le relais
    # de Dérush vérifie ce chemin-là pour une IA dans un bac à sable ; un autre sens ici lui ferait lire autre chose)
    fichier = Path(p["fichier"]).resolve(strict=True)
    if not fichier.is_file():
        raise ValueError(f"Le fichier demandé est un dossier : {fichier}")
    return fichier


def intervalle(p):
    if "debut" not in p or "fin" not in p:
        raise ValueError(f"{p.get('id', '?')} : il faut « debut » et « fin », en secondes dans le fichier.")
    debut, fin = float(p["debut"]), float(p["fin"])
    if not (0 <= debut < fin < float("inf")):
        raise ValueError(f"Intervalle incorrect : {debut} à {fin}")
    return debut, fin


def extraire(p, options):
    debut, fin = intervalle(p)
    args = [FFMPEG, "-nostdin", "-v", "error", "-ss", str(debut), "-i", str(source(p)),
            "-t", str(fin - debut), *options, "pipe:1"]
    return subprocess.run(args, check=True, stdout=subprocess.PIPE).stdout


def images(p, nombre):
    if "debut" not in p and "fin" not in p:
        with Image.open(source(p)) as original:
            return [original.convert("RGB")]
    import av
    debut, fin = intervalle(p)
    filtres = f"fps={nombre / (fin-debut):.10f}:round=up,scale=512:512:force_original_aspect_ratio=decrease"
    data = extraire(p, ["-map", "0:v:0", "-an", "-vf", filtres, "-frames:v", str(nombre),
                        "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe"])
    with av.open(io.BytesIO(data), format="mjpeg") as f:
        vues = [frame.to_image().convert("RGB") for frame in f.decode(video=0)]
    if not vues:
        raise ValueError(f"Aucune image dans {p['id']}.")
    return [vues[i] for i in np.linspace(0, len(vues)-1, nombre).round().astype(int)]


def audio(p, taux):
    data = extraire(p, ["-map", "0:a:0", "-vn", "-ac", "1", "-ar", str(taux), "-f", "f32le"])
    signal = np.frombuffer(data, dtype="<f4").copy()
    if not signal.size:
        raise ValueError(f"Aucun son dans {p['id']}.")
    return signal


def passages_audiovisuels(passages):
    disponibles, ecartes = [], []
    pistes_de = {}  # un rush découpé en cent passages n'est sondé qu'une fois
    for p in passages:
        chemin = str(source(p))
        if chemin not in pistes_de:
            flux = subprocess.check_output([FFPROBE, "-v", "error", "-show_entries", "stream=codec_type",
                                            "-of", "csv=p=0", chemin], text=True)
            pistes_de[chemin] = {ligne.strip() for ligne in flux.splitlines()}
        pistes = pistes_de[chemin]
        if {"video", "audio"} <= pistes and "debut" in p and "fin" in p:
            disponibles.append(p)
        else:
            ecartes.append({"id": p["id"], "fichier": p["fichier"],
                            "motif": "PE-AV utilise un intervalle vidéo avec une piste son."})
    return disponibles, ecartes


def unite(tenseur):
    v = tenseur.detach().float().cpu().numpy().reshape(-1)
    norme = np.linalg.norm(v)
    if not np.isfinite(norme) or norme <= 0:
        raise ValueError("Le moteur a produit un vecteur inexploitable.")
    return v / norme


def qwen_document(p):
    vues = images(p, 16)
    return {"image": vues[0]} if len(vues) == 1 else {"video": vues}


def qwen_modele(classement=False):
    nom = "Qwen3-VL-Reranker-8B" if classement else "Qwen3-VL-Embedding-2B"
    dossier = QWEN / nom
    sys.path.insert(0, str(dossier / "scripts"))
    if classement:
        from qwen3_vl_reranker import Qwen3VLReranker as Classe
    else:
        from qwen3_vl_embedding import Qwen3VLEmbedder as Classe
    # Le reclasseur reçoit les seize images déjà sélectionnées dans le passage.
    echantillon = None if classement else 16
    return Classe(str(dossier), torch_dtype=torch.bfloat16, device_map={"": 0},
                  attn_implementation="sdpa", num_frames=echantillon, max_frames=echantillon,
                  max_pixels=384 * 512, total_pixels=16 * 224 * 336)


def encodeurs(nom):
    if nom == "qwen":
        modele = qwen_modele()

        def document(p):
            return unite(modele.process([qwen_document(p)])[0])

        def texte(q):
            return unite(modele.process([{"text": q, "instruction": "Retrieve the video or image matching the description."}])[0])
        return document, texte

    from transformers import AutoConfig, PeAudioVideoModel, PeAudioVideoProcessor
    dossier = MODELES / "pe-av-small-16-frame"
    config = AutoConfig.from_pretrained(dossier)
    vision = config.audio_video_config.video_config.vision_config
    # La carte Meta donne num_classes ; Transformers lit num_labels pour la projection.
    classes = lire_json(dossier / "config.json")["audio_video_config"]["video_config"]["vision_config"]["num_classes"]
    vision.num_labels = classes
    modele = PeAudioVideoModel.from_pretrained(dossier, config=config, dtype=torch.float32).eval().to("cuda")
    processeur = PeAudioVideoProcessor.from_pretrained(dossier)

    def document(p):
        vues = np.stack([np.asarray(img) for img in images(p, 16)])
        taux = processeur.feature_extractor.sampling_rate
        sons = processeur.feature_extractor(audio(p, taux), sampling_rate=taux, return_tensors="pt").to("cuda")
        videos = processeur.video_processor(videos=[vues], do_sample_frames=False, return_tensors="pt").to("cuda")
        sortie = modele.get_audio_video_embeds(sons["input_values"], videos["pixel_values_videos"],
                                               padding_mask=sons.get("padding_mask"),
                                               padding_mask_videos=videos.get("padding_mask_videos"))
        return unite(sortie.audio_video_embeds)

    def texte(q):
        tokens = processeur.tokenizer(q, return_tensors="pt", truncation=True, max_length=128).to("cuda")
        return unite(modele.get_text_audio_video_embeds(tokens.input_ids, tokens.attention_mask))
    return document, texte


def recherche(nom, passages, recherches, cache):
    encoder_document, encoder_texte = encodeurs(nom)
    # La clé change avec le passage, le média, l'échantillonnage et les poids.
    marqueur = (QWEN / "Qwen3-VL-Embedding-2B/model.safetensors" if nom == "qwen"
                else MODELES / "pe-av-small-16-frame/model.safetensors").stat()
    cache.parent.mkdir(parents=True, exist_ok=True)
    vecteurs = []
    calcules = 0
    debut = time.perf_counter()
    with sqlite3.connect(cache, timeout=30) as db:
        db.execute("CREATE TABLE IF NOT EXISTS vecteurs (cle TEXT PRIMARY KEY, valeur BLOB NOT NULL)")
        for p in passages:
            chemin = source(p)
            stat = chemin.stat()
            signature = [nom, "16-v2", marqueur.st_size, marqueur.st_mtime_ns, str(chemin),
                         stat.st_size, stat.st_mtime_ns, p.get("debut"), p.get("fin")]
            cle = hashlib.sha256(json.dumps(signature).encode()).hexdigest()
            ligne = db.execute("SELECT valeur FROM vecteurs WHERE cle=?", (cle,)).fetchone()
            if ligne:
                v = np.frombuffer(ligne[0], dtype=np.float32)
            else:
                v = encoder_document(p)
                db.execute("INSERT OR REPLACE INTO vecteurs VALUES (?,?)", (cle, v.tobytes()))
                db.commit()
                calcules += 1
            vecteurs.append(v)
    index = np.stack(vecteurs)
    duree = time.perf_counter() - debut
    scores = [index @ encoder_texte(q["texte"]) for q in recherches]
    return scores, {"passages_calcules": calcules, "secondes_index": round(duree, 3)}


def notes(passages, recherches):
    from transformers import AutoModel, AutoTokenizer
    dossier = MODELES / "bge-m3"
    tok = AutoTokenizer.from_pretrained(dossier)
    modele = AutoModel.from_pretrained(dossier, dtype=torch.float16).eval().to("cuda")
    tete = torch.nn.Linear(modele.config.hidden_size, 1)
    tete.load_state_dict(torch.load(dossier / "sparse_linear.pt", map_location="cpu", weights_only=True))
    tete = tete.eval().half().to("cuda")
    exclus = {tok.cls_token_id, tok.eos_token_id, tok.pad_token_id, tok.unk_token_id}

    def calculer(texte):
        tokens = tok(texte, return_tensors="pt", truncation=True, max_length=8192).to("cuda")
        etats = modele(**tokens).last_hidden_state
        dense = unite(etats[0, 0])
        poids = tete(etats)[0, :, 0].relu().float().cpu().tolist()
        lexical = {}
        for ident, valeur in zip(tokens.input_ids[0].tolist(), poids):
            if ident not in exclus and valeur > lexical.get(ident, 0):
                lexical[ident] = valeur
        return dense, lexical
    docs = [calculer(p["texte"]) for p in passages]
    scores = []
    for q in recherches:
        dense, lexical = calculer(q["texte"])
        scores.append([(float(dense @ doc) + sum(v * mots.get(k, 0) for k, v in lexical.items())) / 2
                       for doc, mots in docs])
    return scores


def repliques(mots, segments, debut, fin):
    """Relie les horodatages natifs de Dérush aux voix, y compris les chevauchements."""
    resultat = []
    premier = 0
    for mot in sorted(mots, key=lambda m: m["d"]):
        if mot.get("ev") or not mot["t"].strip() or mot["d"] >= fin or mot["f"] < debut:
            continue
        d, f = max(debut, mot["d"]), min(fin, mot["f"])
        if f < d or (f == d and mot["f"] != mot["d"]):
            continue
        while premier < len(segments) and segments[premier]["fin"] <= d:
            premier += 1
        durees = {}
        for i in range(premier, len(segments)):
            s = segments[i]
            if s["debut"] > f:
                break
            commun = min(f, s["fin"]) - max(d, s["debut"])
            if commun > 0 or (d == f and s["debut"] <= d < s["fin"]):
                durees[s["voix"]] = durees.get(s["voix"], 0) + (commun if f > d else 1)
        voix = sorted(v for v, duree in durees.items() if duree > (f-d)/2)
        if resultat and resultat[-1]["voix"] == voix and d - resultat[-1]["fin"] <= 1:
            resultat[-1]["texte"] += " " + mot["t"].strip()
            resultat[-1]["fin"] = max(resultat[-1]["fin"], f)
        else:
            resultat.append({"debut": d, "fin": f, "voix": voix, "texte": mot["t"].strip()})
    return resultat


def mots_interview(p):
    """Les mots d'une interview, en temps du fichier : ceux de Dérush (t, d, f, ev) ou ceux que l'IA trouve dans son
    dossier de travail, transcriptions/<rush>.json (t, debut, fin, evenement). None : pas de transcription donnée."""
    if p.get("transcription"):
        contenu = lire_json(p["transcription"])
        mots = contenu.get("mots") if isinstance(contenu, dict) else contenu
    else:
        mots = p.get("mots")
    if mots is None:
        return None
    propres = []
    for mot in mots:
        d, f = mot.get("d", mot.get("debut")), mot.get("f", mot.get("fin"))
        if d is None or f is None:
            raise ValueError(f"{p['id']} : un mot sans début ni fin dans la transcription (t, d, f ou t, debut, fin).")
        propres.append({"t": str(mot.get("t", "")), "d": float(d), "f": float(f), "ev": bool(mot.get("ev") or mot.get("evenement"))})
    return propres


def interviews(passages):
    from transformers import AutoModelForAudioFrameClassification, AutoProcessor
    dossier = MODELES / "Nemotron-3-Diarization"
    proc = AutoProcessor.from_pretrained(dossier)
    modele = AutoModelForAudioFrameClassification.from_pretrained(dossier).eval().to("cuda")
    taux = proc.feature_extractor.sampling_rate
    analyses = []
    for p in passages:
        debut, fin = intervalle(p)
        entree = proc(audio(p, taux), sampling_rate=taux).to("cuda")
        logits = modele(**entree).logits
        tours = proc.extract_speaker_dict(logits, entree.attention_mask)[0]
        segments = []
        for s in tours:
            d, f = round(debut + float(s["Start"]), 3), round(min(fin, debut + float(s["End"])), 3)
            if d < f:
                segments.append({"voix": str(s["Speaker"]), "debut": d, "fin": f})
        # le fichier tel que le manifeste le nomme : le chemin résolu dirait à l'IA où le rush est rangé sur l'ordinateur
        analyse = {"id": p["id"], "fichier": str(p["fichier"]), "debut": debut, "fin": fin,
                   "noms": {v: "" for v in sorted({s["voix"] for s in segments})}, "segments": segments}
        mots = mots_interview(p)
        if mots is not None:
            analyse["repliques"] = repliques(mots, segments, debut, fin)
        analyses.append(analyse)
    return analyses


def reclasser(passages, recherches):
    modele = qwen_modele(classement=True)
    scores = [[] for _ in recherches]
    # Une seule vidéo en mémoire à la fois, même pour vingt candidats.
    for p in passages:
        document = qwen_document(p)
        for ligne, q in zip(scores, recherches, strict=True):
            score, = modele.process({"query": {"text": q["texte"]}, "documents": [document]})
            ligne.append(score)
    return scores


# La profondeur garde toutes les images du passage en mémoire : à 60 images par seconde, 20 secondes font déjà 4 Go.
PROFONDEUR_MAX_S = 20


def profondeur(p, sortie):
    import av
    code = SUITE / "code/Video-Depth-Anything"
    sys.path.insert(0, str(code))
    from video_depth_anything.video_depth import VideoDepthAnything
    modele = VideoDepthAnything(encoder="vits", features=64, out_channels=[48, 96, 192, 384])
    poids = MODELES / "Video-Depth-Anything-Small/video_depth_anything_vits.pth"
    modele.load_state_dict(torch.load(poids, map_location="cpu", weights_only=True))
    modele.eval().to("cuda")
    # Dérivé de montage en gris 16 bits, compressé sans perte dans Matroska.
    # Le même contraste s'applique à toutes les images du passage.
    data = extraire(p, ["-map", "0:v:0", "-an", "-vf", "scale=768:768:force_original_aspect_ratio=decrease",
                        "-fps_mode", "cfr", "-c:v", "mjpeg", "-q:v", "3", "-f", "nut"])
    with av.open(io.BytesIO(data)) as container:
        piste = container.streams.video[0]
        fps = piste.average_rate or piste.guessed_rate
        frames = np.stack([f.to_ndarray(format="rgb24") for f in container.decode(piste)])
    depths, _ = modele.infer_video_depth(frames, float(fps), device="cuda")
    bas, haut = float(depths.min()), float(depths.max())
    if not (np.isfinite(bas) and np.isfinite(haut) and haut > bas):
        raise RuntimeError("Carte de profondeur uniforme ou non finie.")
    cartes = np.rint((depths.astype(np.float32) - bas) * (65535 / (haut-bas))).astype("<u2")
    h, w = cartes.shape[1:]
    subprocess.run([FFMPEG, "-nostdin", "-v", "error", "-n", "-f", "rawvideo", "-pixel_format", "gray16le",
                    "-video_size", f"{w}x{h}", "-framerate", str(fps), "-i", "pipe:0",
                    "-an", "-c:v", "ffv1", "-f", "matroska", str(sortie)], input=cartes.tobytes(), check=True)
    return {"fichier": str(sortie.resolve()), "images": len(cartes), "cadence": str(fps), "largeur": w, "hauteur": h}


# Ce que chaque moteur lit dans un passage (une photo n'a ni « debut » ni « fin »).
BESOINS = {"qwen": ("id", "fichier"), "pe-av": ("id", "fichier"), "reclasser": ("id", "fichier"),
           "notes": ("id", "texte"), "voix": ("id", "fichier", "debut", "fin"), "profondeur": ("id", "fichier", "debut", "fin")}


def classer(passages, recherches, scores):
    lignes = []
    for q, valeurs in zip(recherches, scores, strict=True):
        if not np.isfinite(valeurs).all():
            raise RuntimeError("Score non fini.")
        indices = np.argsort(-np.asarray(valeurs), kind="stable")
        choix = [{"id": passages[i]["id"], **{k: passages[i][k] for k in ("fichier", "debut", "fin")
                  if k in passages[i]}, "score": round(float(valeurs[i]), 6)} for i in indices]
        lignes.append({"id": q["id"], "texte": q["texte"], "classement": choix})
    return lignes


def principal():
    # ses messages d'erreur portent le nom de la commande que l'IA a lancée
    parser = argparse.ArgumentParser(prog="derush-medias", description="Moteurs locaux pour les passages et notes de Dérush.")
    parser.add_argument("moteur", choices=["qwen", "reclasser", "pe-av", "voix", "notes", "profondeur"])
    parser.add_argument("manifeste", type=Path, help="Fichier JSON des passages et des recherches.")
    parser.add_argument("--sortie", type=Path, help="Résultat JSON ou carte de profondeur MKV.")
    parser.add_argument("--index", type=Path, default=SUITE / "index.sqlite", help="Cache des vecteurs pour qwen et pe-av.")
    args = parser.parse_args()
    # La sortie standard ne porte que le résultat : PE-AV et Video Depth Anything y écrivaient des avertissements au
    # chargement (« xFormers not available »…), et le JSON devenait illisible pour qui le lit.
    resultat = sys.stdout
    sys.stdout = sys.stderr
    if not torch.cuda.is_available():
        parser.error("La carte NVIDIA est indisponible.")
    contenu = lire_json(args.manifeste)
    if not isinstance(contenu, dict) or not isinstance(contenu.get("passages"), list) \
            or not isinstance(contenu.get("recherches", []), list):
        parser.error("Le manifeste est un objet JSON, avec la liste « passages » (derush-medias --help).")
    passages = contenu["passages"]
    recherches = contenu.get("recherches", [])
    if not all(isinstance(x, dict) for x in passages + recherches):
        parser.error("Chaque passage et chaque recherche est un objet JSON (derush-medias --help).")
    if not passages or len({p.get("id") for p in passages}) != len(passages):
        parser.error("Indiquer au moins un passage et un identifiant unique pour chacun.")
    manque = [f"{p.get('id', '?')} : « {cle} »" for p in passages for cle in BESOINS[args.moteur] if cle not in p]
    manque += [f"{q.get('id', '?')} : « {cle} »" for q in recherches for cle in ("id", "texte") if cle not in q]
    if manque:
        parser.error(f"Il manque dans le manifeste {', '.join(manque[:8])}{' …' if len(manque) > 8 else ''}.")
    if args.moteur not in ("voix", "profondeur") and not recherches:
        parser.error("Ajouter au moins une recherche au manifeste.")
    bilan = {"moteur": args.moteur, "carte": torch.cuda.get_device_name()}
    if args.moteur == "profondeur":
        if len(passages) != 1 or not args.sortie or args.sortie.suffix.lower() != ".mkv" or args.sortie.exists():
            parser.error("Pour la profondeur, choisir un passage et un nouveau fichier .mkv.")
        # toutes les images du passage tiennent en mémoire (et leur profondeur avec elles) : un plan, pas un rush entier
        debut_p, fin_p = intervalle(passages[0])
        if fin_p - debut_p > PROFONDEUR_MAX_S:
            parser.error(f"Pour la profondeur, un passage de {PROFONDEUR_MAX_S} secondes au plus (toutes ses images tiennent en "
                         f"mémoire) : celui-ci en fait {fin_p - debut_p:g}. Choisis le plan, ou coupe-le en morceaux.")
        bilan.update(profondeur(passages[0], args.sortie))
    elif args.moteur == "voix":
        bilan["passages"] = interviews(passages)
    else:
        if args.moteur == "pe-av":
            passages, bilan["ecartes"] = passages_audiovisuels(passages)
        if not passages:
            scores = [[] for _ in recherches]
            bilan.update(passages_calcules=0, secondes_index=0.0)
        elif args.moteur in ("pe-av", "qwen"):
            scores, stats = recherche(args.moteur, passages, recherches, args.index)
            bilan.update(stats)
        elif args.moteur == "notes":
            scores = notes(passages, recherches)
        else:
            scores = reclasser(passages, recherches)
        bilan["recherches"] = classer(passages, recherches, scores)
    texte = json.dumps(bilan, ensure_ascii=False, indent=2)
    if args.sortie and args.moteur != "profondeur":
        with args.sortie.open("x", encoding="utf-8") as f:
            f.write(texte + "\n")
    else:
        resultat.write(texte + "\n")
        resultat.flush()


if __name__ == "__main__":
    # des chemins et des textes de toutes les langues : la sortie est toujours en UTF-8
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8", errors="backslashreplace")
    with torch.inference_mode():
        try:
            principal()
        except (ValueError, FileNotFoundError, subprocess.CalledProcessError) as e:
            sys.exit(f"reperer : {e}")
