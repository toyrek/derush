"""Décrit les extraits préparés par Dérush avec le Thinker de Qwen, sur la carte locale."""
import json
import sys
from pathlib import Path

import soundfile as sf
import torch
from PIL import Image
from transformers import BitsAndBytesConfig, Qwen2_5OmniProcessor, Qwen2_5OmniThinkerForConditionalGeneration


def charger(dossier):
    processeur = Qwen2_5OmniProcessor.from_pretrained(dossier, local_files_only=True)
    poids = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16)
    modele = Qwen2_5OmniThinkerForConditionalGeneration.from_pretrained(
        dossier, local_files_only=True, quantization_config=poids, torch_dtype=torch.bfloat16,
        device_map={"": 0}, attn_implementation="sdpa")
    return processeur, modele.eval()


def decrire(processeur, modele, demande):
    images = []
    for chemin in demande["images"]:
        with Image.open(chemin) as image:
            images.append(image.convert("RGB"))
    audio = None
    contenu = [{"type": "image"} for _ in images]
    if demande.get("son"):
        signal, frequence = sf.read(demande["son"], dtype="float32")
        if frequence != 16000:
            raise ValueError("Le son doit être en 16 kHz.")
        audio = [signal]
        contenu.append({"type": "audio"})
    contenu.append({"type": "text", "text": demande["consigne"]})
    texte = processeur.apply_chat_template([{"role": "user", "content": contenu}], add_generation_prompt=True, tokenize=False)
    entrees = processeur(text=[texte], images=images or None, audio=audio, return_tensors="pt", padding=True)
    entrees = entrees.to(modele.device, dtype=torch.bfloat16)
    with torch.inference_mode():
        sortie = modele.generate(**entrees, max_new_tokens=80, do_sample=False)
    return processeur.batch_decode(sortie[:, entrees.input_ids.shape[1]:], skip_special_tokens=True)[0].strip()


if __name__ == "__main__":
    processeur, modele = charger(Path(sys.argv[1]))
    for ligne in sys.stdin:
        try:
            reponse = {"texte": decrire(processeur, modele, json.loads(ligne))}
        except Exception as erreur:
            reponse = {"erreur": str(erreur)}
        print(json.dumps(reponse, ensure_ascii=True), flush=True)
