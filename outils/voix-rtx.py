"""Nettoyer un WAV de travail avec un moteur local installé dans Dérush."""
import argparse
import ctypes
import os
from pathlib import Path

import numpy as np
import soundfile as sf


def maxine(dossier, entree, sortie, force, echo):
    effet = "dereverb_denoiser" if echo else "denoiser"
    # Les noms de modèles relatifs fonctionnent aussi dans un profil Windows accentué.
    os.chdir(dossier)
    chemins = [dossier, *(d.parent for d in (dossier / "external").rglob("*.dll"))]
    repertoires = [os.add_dll_directory(str(d)) for d in set(chemins)]
    dll = ctypes.CDLL(str(dossier / "NVAudioEffects.dll"))
    poignee = ctypes.c_void_p()
    canal = ctypes.POINTER(ctypes.c_float)
    entier = ctypes.c_uint

    def appeler(nom, *args):
        resultat = getattr(dll, "NvAFX_" + nom)(*args)
        if resultat:
            raise RuntimeError(f"Maxine {nom} a renvoyé {resultat}.")

    def valeur(nom):
        v = entier()
        appeler("GetU32", poignee, nom, ctypes.byref(v))
        return v.value

    appeler("CreateEffect", effet.encode(), ctypes.byref(poignee))
    try:
        appeler("SetString", poignee, b"model_path", f"models/{effet}_48k.trtpkg".encode())
        appeler("SetU32", poignee, b"input_sample_rate", entier(48000))
        appeler("SetFloat", poignee, b"intensity_ratio", ctypes.c_float({"doux": 0.45, "normal": 0.8, "fort": 1.0}[force]))
        appeler("Load", poignee)
        taille = valeur(b"num_input_samples_per_frame")
        taille_sortie = valeur(b"num_output_samples_per_frame")
        if not 0 < taille == taille_sortie <= 48000:
            raise ValueError("Format des trames Maxine inattendu.")
        x, y = np.zeros(taille, dtype="float32"), np.empty(taille, dtype="float32")
        source, cible = (canal * 1)(x.ctypes.data_as(canal)), (canal * 1)(y.ctypes.data_as(canal))
        with sf.SoundFile(entree) as son, sf.SoundFile(sortie, "w", 48000, 1, subtype="FLOAT") as rendu:
            if son.channels != 1 or son.samplerate != 48000:
                raise ValueError("Maxine attend un WAV mono à 48 kHz.")
            # Vider aussi la fin du filtre. Dérush recale et remet la durée de la source.
            for _ in range((len(son) + taille - 1) // taille + (48000 + taille - 1) // taille):
                bloc = son.read(taille, dtype="float32")
                x.fill(0)
                x[:len(bloc)] = bloc
                appeler("Run", poignee, source, cible, entier(taille), entier(1))
                rendu.write(y)
    finally:
        dll.NvAFX_DestroyEffect(poignee)
        for rep in repertoires:
            rep.close()


def clearvoice(dossier, entree, sortie):
    from clearvoice import ClearVoice
    os.chdir(dossier)
    moteur = ClearVoice(task="speech_enhancement", model_names=["MossFormer2_SE_48K"])
    resultat = moteur(input_path=str(entree), online_write=False)
    moteur.write(resultat, output_path=str(sortie))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("moteur", choices=["maxine", "clearvoice"])
    p.add_argument("dossier", type=Path)
    p.add_argument("entree", type=Path)
    p.add_argument("sortie", type=Path)
    p.add_argument("--force", choices=["doux", "normal", "fort"], default="normal")
    p.add_argument("--echo", action="store_true")
    a = p.parse_args()
    chemins = (a.dossier.resolve(), a.entree.resolve(), a.sortie.resolve())
    if a.moteur == "maxine":
        maxine(*chemins, a.force, a.echo)
    else:
        clearvoice(*chemins)
