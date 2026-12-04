"""Synchronisation par le son et regroupement indicatif des voix, sur cet ordinateur."""
import json
import subprocess
import sys
import numpy as np


def audio(ffmpeg, fichier, de, duree, frequence):
    args = [ffmpeg, "-nostdin", "-v", "error", "-ss", str(de), "-i", fichier, "-t", str(duree),
            "-map", "0:a:0", "-ac", "1", "-ar", str(frequence), "-f", "f32le", "pipe:1"]
    return np.frombuffer(subprocess.check_output(args, timeout=100), dtype="<f4")


def enveloppe(ffmpeg, fichier):
    signal = audio(ffmpeg, fichier, 0, 180, 4000)
    if len(signal) < 4000:
        raise ValueError("Il faut au moins une seconde de son par caméra.")
    blocs = signal[:len(signal) // 40 * 40].reshape(-1, 40)
    niveaux = np.log(1e-5 + np.sqrt(np.mean(blocs * blocs, axis=1)))
    return np.diff(niveaux, prepend=niveaux[0])


def decalage(a, b):
    taille = 1 << (len(a) + len(b) - 1).bit_length()
    corr = np.fft.irfft(np.fft.rfft(a, taille) * np.fft.rfft(b[::-1], taille), taille)[:len(a)+len(b)-1]
    delais = np.arange(len(corr)) - len(b) + 1
    debut_a, debut_b = np.maximum(0, delais), np.maximum(0, -delais)
    longueurs = np.minimum(len(a) - debut_a, len(b) - debut_b)
    def energies(s, debut):
        cumul = np.r_[0, np.cumsum(s.astype(float) ** 2)]
        return cumul[debut + longueurs] - cumul[debut]
    normes = np.sqrt(np.maximum(0, energies(a, debut_a) * energies(b, debut_b)))
    scores = np.divide(corr, normes, out=np.zeros_like(corr), where=normes > 1e-8)
    scores[longueurs < min(500, min(len(a), len(b)) // 2)] = -1
    k = int(np.argmax(scores))
    return {"decalage": float(delais[k]) / 100, "confiance": round(float(scores[k]), 3), "fiable": bool(scores[k] >= .32)}


def timbre(s):
    if len(s) < 400:
        return None
    cadres = np.lib.stride_tricks.sliding_window_view(s, 400)[::160]
    niveaux = np.sqrt(np.mean(cadres ** 2, axis=1))
    cadres = cadres[niveaux > max(.001, float(np.percentile(niveaux, 30)) * .8)]
    if not len(cadres):
        return None
    spectre = np.abs(np.fft.rfft(cadres * np.hanning(400), 512))
    bornes = np.unique(np.geomspace(3, 224, 18).astype(int))
    bandes = np.stack([np.log1p(100 * spectre[:, a:b].mean(axis=1)) for a, b in zip(bornes, bornes[1:])], axis=1)
    bandes -= bandes.mean(axis=1, keepdims=True)
    return np.r_[bandes.mean(axis=0), bandes.std(axis=0)]


def voix(ffmpeg, j):
    passages = j["passages"]
    vecteurs = []
    for i, p in enumerate(passages):
        if p["a"] - p["de"] < .35:
            continue
        v = timbre(audio(ffmpeg, j["chemin"], p["de"], min(4, p["a"]-p["de"]), 16000))
        if v is not None:
            vecteurs.append((i, v))
    if not vecteurs:
        return []
    matrice = np.array([x for _, x in vecteurs])
    matrice = (matrice - matrice.mean(axis=0)) / np.maximum(matrice.std(axis=0), .1)
    k = min(j["nombre"], len(matrice))
    centres = [matrice[0]]
    for _ in range(1, k):
        dist = np.min([np.sum((matrice-c)**2, axis=1) for c in centres], axis=0)
        if float(dist.max()) < 1e-6:
            break
        centres.append(matrice[np.argmax(dist)])
    for _ in range(15):
        distances = np.stack([np.sum((matrice-c)**2, axis=1) for c in centres], axis=1)
        groupes = distances.argmin(axis=1)
        centres = [matrice[groupes == n].mean(axis=0) if np.any(groupes == n) else c for n, c in enumerate(centres)]
    return [{**passages[i], "voix": "Voix " + str(int(g)+1)} for (i, _), g in zip(vecteurs, groupes)]


if __name__ == "__main__":
    ffmpeg, f = sys.argv[1:]
    with open(f, encoding="utf-8") as flux:
        j = json.load(flux)
    if j["action"] == "angles":
        sons = [enveloppe(ffmpeg, x) for x in j["fichiers"]]
        resultat = [{"decalage": 0, "confiance": 1, "fiable": True}] + [decalage(sons[0], s) for s in sons[1:]]
    else:
        resultat = voix(ffmpeg, j)
    print(json.dumps(resultat, ensure_ascii=True))
