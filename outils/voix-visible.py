"""Isole la voix d'un visage montré au début d'un passage court de vidéo."""
import argparse
import os
from pathlib import Path

import cv2
import numpy as np
import soundfile as sf
import torch
from clearvoice import ClearVoice
from clearvoice.models.av_mossformer2_tse.faceDetector.s3fd import S3FD
from clearvoice.utils.decode import decode_one_audio_AV_MossFormer2_TSE_16K


def extraire(dossier, video, audio, sortie, point):
    os.chdir(dossier)
    import clearvoice
    poids = Path(clearvoice.__file__).parent / "models/av_mossformer2_tse/faceDetector/s3fd/sfd_face.pth"
    if not poids.is_file():
        raise ValueError("Il manque le détecteur S3FD du moteur ClearerVoice.")
    signal, frequence = sf.read(audio, dtype="float32")
    if frequence != 16000 or signal.ndim != 1 or len(signal) < 4000:
        raise ValueError("Le passage sonore doit durer au moins un quart de seconde.")
    appareil = "cuda" if torch.cuda.is_available() else "cpu"
    detecteur = S3FD(device=appareil)
    cap = cv2.VideoCapture(str(video))
    largeur, hauteur = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cible = np.array([point[0] * largeur, point[1] * hauteur])
    boite = None
    images = []
    try:
        while True:
            lu, image = cap.read()
            if not lu:
                break
            if len(images) % 5 == 0:
                candidats = detecteur.detect_faces(cv2.cvtColor(image, cv2.COLOR_BGR2RGB), conf_th=0.85, scales=[1.0])
                if not len(candidats):
                    raise ValueError("Le visage est sorti du cadre. Raccourcis le passage.")
                centres = (candidats[:, :2] + candidats[:, 2:4]) / 2
                distances = np.linalg.norm(centres - cible, axis=1)
                i = int(np.argmin(distances))
                nouveau = candidats[i, :4]
                if boite is not None and distances[i] > max(boite[2]-boite[0], boite[3]-boite[1]):
                    raise ValueError("Le plan a changé. Indique à nouveau la position du visage.")
                boite = nouveau
                cible = centres[i]
            x, y = cible
            rayon = max(boite[2]-boite[0], boite[3]-boite[1]) / 2
            # Même cadrage de bouche que le modèle entraîné avec cropScale=0,4.
            rayon *= 1.4
            centre = (float(x), float(y + (rayon / 1.4) * .4))
            cote = max(2, round(rayon))
            bouche = cv2.getRectSubPix(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), (cote, cote), centre)
            images.append(cv2.resize(bouche, (112, 112)))
    finally:
        cap.release()
    if not images:
        raise ValueError("Aucune image lisible dans ce passage.")
    del detecteur
    if appareil == "cuda":
        torch.cuda.empty_cache()
    vision = (np.array(images, dtype=np.float32) / 255.0 - 0.4161) / 0.1688
    attendu = max(1, (len(signal) + 639) // 640)
    if len(vision) < attendu:
        vision = np.pad(vision, ((0, attendu-len(vision)), (0, 0), (0, 0)), mode="edge")
    reseau = ClearVoice(task="target_speaker_extraction", model_names=["AV_MossFormer2_TSE_16K"]).models[0]
    reseau.args.device = reseau.device
    with torch.inference_mode():
        voix = decode_one_audio_AV_MossFormer2_TSE_16K(reseau.model, (signal[None], vision[None, :attendu]), reseau.args)
    if not np.all(np.isfinite(voix)) or not len(voix):
        raise ValueError("Le moteur n’a pas rendu de voix exploitable.")
    sf.write(sortie, voix[:len(signal)], 16000, subtype="PCM_24")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for nom in ["dossier", "video", "audio", "sortie"]:
        p.add_argument(nom, type=Path)
    p.add_argument("x", type=float)
    p.add_argument("y", type=float)
    a = p.parse_args()
    extraire(a.dossier, a.video, a.audio, a.sortie, (a.x, a.y))
