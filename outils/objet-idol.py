"""Photo vers splats gaussiens avec Idol. Seule la préparation télécharge des poids."""
import argparse
import json
import os
from pathlib import Path
import sys
import tempfile


class Explication(Exception):
    """Une erreur que ce script sait dire en clair : Dérush montre sa phrase, sans la trace de Python."""


IDOL =("speridlabs/idol", "2731c2291fc65a797c5cb627a5e5526fc1490902")
DINO = ("facebook/dinov3-vith16plus-pretrain-lvd1689m", "c807c9eeea853df70aec4069e6f56b28ddc82acc")
VAE = ("black-forest-labs/FLUX.2-klein-4B", "e7b7dc27f91deacad38e78976d1f2b499d76a294")


def preparer(registre, repertoire_dino):
    # Le dossier donné se contrôle avant tout : une faute de frappe ne doit pas attendre le chargement du client.
    dino = None
    if repertoire_dino:
        dino = Path(repertoire_dino).resolve()
        if not (dino / "config.json").is_file() or not list(dino.glob("*.safetensors")):
            raise Explication("Le dossier DINOv3 ViT-H/16+ doit contenir sa configuration et ses poids.")

    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import GatedRepoError

    def prendre(source, fichiers):
        return snapshot_download(source[0], revision=source[1], allow_patterns=fichiers)

    if dino is None:
        try:
            dino = prendre(DINO, ["config.json", "*.safetensors", "*.safetensors.index.json"])
        except GatedRepoError as exc:
            raise Explication("Meta demande d’autoriser DINOv3 pour ce compte Hugging Face. Connecte ce compte sur cet ordinateur, ou indique le dossier local du modèle.") from exc
    from idol.pipeline import WEIGHT_FILES
    modele = prendre(IDOL, WEIGHT_FILES)
    vae = prendre(VAE, ["vae/config.json", "vae/diffusion_pytorch_model.safetensors"])
    with tempfile.NamedTemporaryFile(mode="w", dir=registre.parent, encoding="utf-8", delete=False) as f:
        json.dump({"idol": modele, "dinov3": str(dino), "flux2_vae": vae}, f)
        tmp = f.name
    os.replace(tmp, registre)


def transformer(registre, photo, sortie, graine):
    from idol import IdolPipeline
    chemins = json.loads(registre.read_text(encoding="utf-8"))
    modele = IdolPipeline.from_pretrained(chemins["idol"], optimize=False, image_encoders={
        "dinov3": chemins["dinov3"], "flux2_vae": chemins["flux2_vae"]})
    objet = modele(str(photo), mode="real", seed=graine, num_gaussians=262144)
    objet.gaussian.save_ply(str(sortie))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("commande", choices=["preparer", "transformer"])
    parser.add_argument("registre", type=Path)
    parser.add_argument("--dino")
    parser.add_argument("--photo", type=Path)
    parser.add_argument("--sortie", type=Path)
    parser.add_argument("--graine", type=int, default=42)
    a = parser.parse_args()
    try:
        if a.commande == "preparer":
            preparer(a.registre, a.dino)
        else:
            transformer(a.registre, a.photo, a.sortie, a.graine)
    except Explication as erreur:
        # une seule ligne, que lib/objet-idol.mjs reconnaît à son début
        print(f"IDOL : {erreur}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
