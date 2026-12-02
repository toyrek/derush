#!/usr/bin/env python3
"""Dérush — recale les mots d'une transcription sur la voix, avec Qwen3-ForcedAligner-0.6B (Apache-2.0) : le début et
la fin de chaque mot deviennent ceux qu'on entend, pour couper au mot près. Sur la carte NVIDIA s'il y en a une, sinon
sur le processeur. Rien n'est envoyé en ligne.

Usage : recaler.py <média> <mots.json> <sortie.json> [langue]
  <mots.json> : {"mots": [{"t": "Bonjour,", "d": 0.31, "f": 0.62, "ev": true?}, …]} (le format de Dérush, lib/transcription.mjs)
  <sortie.json> : {"ok", "mots": [{"d", "f"}, …] (le même nombre, dans le même ordre), "recales", "langue", "duree_s"}
Les mots sont recalés par fenêtres de quatre minutes au plus (le modèle en prend cinq). Un mot que l'aligneur ne retrouve
pas, ou qu'il placerait à plus d'une seconde de Whisper (une erreur plus probable qu'un vrai décalage), garde ses temps.
Le modèle : DERUSH_ALIGNEUR_MODELE (un dossier), sinon le dossier « modele » à côté de ce Python. La progression est
écrite sur la sortie d'erreur (« progress=NN% »).
"""
import difflib
import json
import os
import subprocess
import sys
import time
import unicodedata

import numpy as np

FFMPEG = os.environ.get("DERUSH_FFMPEG", "ffmpeg")
FENETRE = 240.0  # secondes de parole au plus par appel (le modèle en accepte cinq minutes)
ECART_MAX = 1.0  # au-delà, l'aligneur s'est trompé de mot : on garde le temps de Whisper
LANGUES = {"fr": "French", "fra": "French", "fre": "French", "en": "English", "eng": "English", "de": "German", "deu": "German",
           "ger": "German", "es": "Spanish", "spa": "Spanish", "it": "Italian", "ita": "Italian", "pt": "Portuguese", "por": "Portuguese",
           "ru": "Russian", "rus": "Russian", "ja": "Japanese", "jpn": "Japanese", "ko": "Korean", "kor": "Korean", "zh": "Chinese",
           "zho": "Chinese", "chi": "Chinese", "cmn": "Chinese", "yue": "Cantonese"}


def progres(x):
    sys.stderr.write(f"progress={int(100 * x)}%\n")
    sys.stderr.flush()


def nagisa_a_la_demande():
    """qwen-asr importe nagisa (le découpage du japonais), qui charge son modèle dès l'import et ne sait pas le lire dans
    un dossier dont le nom a un accent (celui de Dérush : « Dérush ») ; tout s'arrêtait. Il n'est chargé que si le
    japonais le demande vraiment."""
    import importlib
    import types

    class NagisaParesseux(types.ModuleType):
        def __getattr__(self, nom):
            # les questions des autres bibliothèques sur le module (__file__, __spec__…) ne le chargent pas
            if nom.startswith("__"):
                raise AttributeError(nom)
            sys.modules.pop("nagisa", None)
            return getattr(importlib.import_module("nagisa"), nom)

    sys.modules.setdefault("nagisa", NagisaParesseux("nagisa"))


def lettres(t):
    """Les lettres et chiffres d'un mot, en minuscules, accents gardés (l'apostrophe et la ponctuation s'en vont)."""
    return [c for c in unicodedata.normalize("NFC", str(t).lower()) if c.isalnum()]


def dossier_modele():
    d = os.environ.get("DERUSH_ALIGNEUR_MODELE")
    if d:
        return d
    # moteurs/alignement/python/Scripts/python.exe (ou bin/python) : le modèle est dans moteurs/alignement/modele
    return os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(sys.executable)))), "modele")


def son(media, sr=16000):
    b = subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-i", media, "-map", "0:a:0", "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"],
                       capture_output=True, check=True).stdout
    return np.frombuffer(b, np.int16).astype(np.float32) / 32768.0


def plausible(texte, d, f):
    """Un mot de quatre lettres ou plus prend au moins 25 ms par lettre : en dessous, l'aligneur l'a écrasé (le bruit
    d'une salle, deux voix mêlées) et le temps de Whisper reste meilleur."""
    n = len(lettres(texte))
    return n < 4 or (f - d) >= 0.025 * n


def fenetres(mots):
    """Des paquets de mots qui se suivent, de FENETRE secondes au plus, coupés de préférence dans un silence."""
    paquets, courant = [], []
    for k, w in enumerate(mots):
        if w.get("ev") or not lettres(w["t"]):
            continue
        if courant:
            debut = mots[courant[0]]["d"]
            pause = w["d"] - mots[courant[-1]]["f"]
            if w["f"] - debut > FENETRE or (w["f"] - debut > FENETRE * 0.8 and pause >= 0.3):
                paquets.append(courant)
                courant = []
        courant.append(k)
    if courant:
        paquets.append(courant)
    return paquets


def recaler_paquet(modele, audio, mots, paquet, langue):
    """Aligne un paquet de mots ; rend {indice du mot: (début, fin)} pour ceux qu'on a retrouvés."""
    sr = 16000
    a = max(0.0, mots[paquet[0]]["d"] - 0.5)
    b = min(len(audio) / sr, mots[paquet[-1]]["f"] + 0.5)
    morceau = audio[int(a * sr):int(b * sr)]
    if len(morceau) < sr * 0.2:
        return {}
    texte = " ".join(str(mots[k]["t"]).strip() for k in paquet)
    unites = modele.align(audio=(morceau, sr), text=texte, language=langue)[0]
    # les lettres des mots et celles des unités de l'aligneur, mises bout à bout, puis rapprochées
    cote_mots, qui_mot = [], []
    for k in paquet:
        for c in lettres(mots[k]["t"]):
            cote_mots.append(c)
            qui_mot.append(k)
    cote_unites, qui_unite = [], []
    for j, u in enumerate(unites):
        for c in lettres(u.text):
            cote_unites.append(c)
            qui_unite.append(j)
    trouve = {}
    sm = difflib.SequenceMatcher(None, cote_mots, cote_unites, autojunk=False)
    for bloc in sm.get_matching_blocks():
        for i in range(bloc.size):
            k = qui_mot[bloc.a + i]
            u = unites[qui_unite[bloc.b + i]]
            d, f = a + float(u.start_time), a + float(u.end_time)
            if k in trouve:
                trouve[k] = (min(trouve[k][0], d), max(trouve[k][1], f))
            else:
                trouve[k] = (d, f)
    return trouve


def main():
    media, entree, sortie = sys.argv[1], sys.argv[2], sys.argv[3]
    langue_code = (sys.argv[4] if len(sys.argv) > 4 else "") or ""
    with open(entree, encoding="utf-8") as f:
        d = json.load(f)
    mots = d["mots"]
    langue = LANGUES.get(str(langue_code or d.get("langue") or "").lower().split("-")[0])
    t0 = time.perf_counter()
    if not langue:
        json.dump({"ok": False, "erreur": f"langue non prise en charge par l'aligneur : {langue_code or d.get('langue')}"}, open(sortie, "w", encoding="utf-8"))
        return
    # le modèle est sur le disque : rien ne doit partir vers huggingface.co
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    nagisa_a_la_demande()
    import torch
    from qwen_asr import Qwen3ForcedAligner
    carte = torch.cuda.is_available() and os.environ.get("DERUSH_ALIGNEUR_CPU") != "1"
    modele = Qwen3ForcedAligner.from_pretrained(dossier_modele(), dtype=torch.bfloat16 if carte else torch.float32, device_map="cuda:0" if carte else "cpu")
    audio = son(media)
    paquets = fenetres(mots)
    nouveaux = [(w["d"], w["f"]) for w in mots]
    recales = 0
    for n, paquet in enumerate(paquets):
        trouve = recaler_paquet(modele, audio, mots, paquet, langue)
        for k, (dd, ff) in trouve.items():
            if abs(dd - mots[k]["d"]) <= ECART_MAX and plausible(mots[k]["t"], dd, ff):
                nouveaux[k] = (dd, ff)
                recales += 1
        progres((n + 1) / max(1, len(paquets)))
    # dans l'ordre, et chaque mot avec une durée : un début jamais avant celui du mot d'avant ; une fin nulle (l'aligneur
    # en donne pour les mots très courts) prend la durée d'origine, sans déborder sur le mot suivant
    for k in range(len(nouveaux)):
        dd, ff = nouveaux[k]
        if k and dd < nouveaux[k - 1][0]:
            dd = nouveaux[k - 1][0]
        suivant = next((nouveaux[j][0] for j in range(k + 1, len(nouveaux)) if not mots[j].get("ev")), None)
        if ff - dd < 0.03:
            ff = dd + max(0.05, min(0.5, mots[k]["f"] - mots[k]["d"]))
            if suivant is not None and suivant > dd:
                ff = min(ff, suivant)
        nouveaux[k] = (round(dd, 3), round(max(ff, dd + 0.01), 3))
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump({"ok": True, "mots": [{"d": dd, "f": ff} for dd, ff in nouveaux], "recales": recales, "total": len(mots), "langue": langue,
                   "carte": bool(carte), "duree_s": round(time.perf_counter() - t0, 1)}, f, ensure_ascii=False)
    progres(1)


if __name__ == "__main__":
    main()
