#!/usr/bin/env python3
"""Dérush — qui parle à l'image : Light-ASD (MIT) dit, image par image, si chaque visage filmé est celui qui parle, d'après
ses lèvres et le son. Sert au recadrage d'un plan où plusieurs personnes sont filmées ensemble (un podcast, une
interview à deux) : la caméra passe à celui qui parle. Sur la carte NVIDIA s'il y en a une, sinon sur le processeur.

Usage : qui_parle.py <vidéo> <sortie.json> [--de S] [--a S] [--plages a-b,c-d]
Sortie : {"ok", "pas": 0.2, "images": [{"t": secondes, "visages": [[x, y, l, h, score], …]}], "duree_s"}
  x, y, l, h : la boîte du visage en fractions de l'image (origine en haut à gauche) ; score : positif quand il parle
  (moyenne sur cinq images voisines). Les visages : YuNet (le même que le recadrage), suivis d'une image à l'autre.
Par fenêtres de 10 s (la mémoire reste petite, même pour une heure de podcast), seulement dans les --plages données (les
passages où plusieurs personnes sont à l'image, que le recadrage connaît). La progression sur la sortie d'erreur.
Les modèles : DERUSH_QUI_PARLE_MODELES (un dossier qui contient pretrain_AVA_CVPR.model et
face_detection_yunet_2023mar.onnx), sinon le dossier « modele » à côté de ce Python.
"""
import argparse
import json
import os
import subprocess
import sys
import time

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
FFMPEG = os.environ.get("DERUSH_FFMPEG", "ffmpeg")
FFPROBE = os.environ.get("DERUSH_FFPROBE", "ffprobe")
FPS = 25
COTE = 960  # le plus grand côté des images regardées par Light-ASD (à 480, un visage de plan large fait 40 px : ses lèvres ne se voient plus)
COTE_DETECTION = 480  # celui des images où YuNet cherche les visages (à 960, il prenait 32 ms par image ; un visage y fait encore 20 px)
FENETRE = 10.0
DETECTION = 5  # un visage cherché toutes les 5 images (5 par seconde), suivi entre deux
ECHELLE = 0.40  # la marge autour du visage, celle de Light-ASD


def progres(x):
    sys.stderr.write(f"progress={int(100 * x)}%\n")
    sys.stderr.flush()


def dossier_modeles():
    d = os.environ.get("DERUSH_QUI_PARLE_MODELES")
    if d:
        return d
    return os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(sys.executable)))), "modele")


def infos(video):
    r = subprocess.run([FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", video],
                       capture_output=True, text=True, check=True)
    d = json.loads(r.stdout)
    s = d["streams"][0]
    return int(s["width"]), int(s["height"]), float(d.get("format", {}).get("duration") or 0)


def images(video, debut, duree, L, H, fps=FPS, gris=False):
    """Les images d'un passage à `fps` par seconde, L × H, en gris (pour Light-ASD : trois fois moins à transporter) ou
    en BGR (pour YuNet)."""
    c = 1 if gris else 3
    b = subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-ss", f"{debut:.3f}", "-t", f"{duree:.3f}", "-i", video, "-map", "0:v:0",
                        "-vf", f"fps={fps},scale={L}:{H}", "-f", "rawvideo", "-pix_fmt", "gray" if gris else "bgr24", "-"], capture_output=True, check=True).stdout
    n = len(b) // (L * H * c)
    return np.frombuffer(b[:n * L * H * c], np.uint8).reshape((n, H, L) if gris else (n, H, L, 3))


def son(video, debut, duree):
    b = subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-ss", f"{debut:.3f}", "-t", f"{duree:.3f}", "-i", video, "-map", "0:a:0?",
                        "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.int16)


def iou(a, b):
    xa, ya, xb, yb = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, xb - xa) * max(0.0, yb - ya)
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def pistes(detections, n):
    """Les visages suivis : des détections (toutes les DETECTION images) reliées quand elles se recouvrent, puis
    interpolées sur chaque image. Rend [{"debut": image, "boites": array (k, 4) x0 y0 x1 y1}]."""
    from scipy.interpolate import interp1d
    from scipy.signal import medfilt
    restantes = {i: list(v) for i, v in detections.items()}
    res = []
    while True:
        piste = []
        for i in sorted(restantes):
            for b in list(restantes[i]):
                if not piste:
                    piste.append((i, b))
                    restantes[i].remove(b)
                elif i - piste[-1][0] <= 2 * DETECTION and iou(b, piste[-1][1]) > 0.3:
                    piste.append((i, b))
                    restantes[i].remove(b)
                    break
            if piste and i - piste[-1][0] > 2 * DETECTION:
                break
        if not piste:
            break
        if piste[-1][0] - piste[0][0] >= FPS:  # une seconde au moins
            idx = np.array([p[0] for p in piste])
            boites = np.array([p[1] for p in piste], np.float32)
            tout = np.arange(idx[0], min(n - 1, idx[-1] + DETECTION - 1) + 1)
            interp = np.stack([interp1d(idx, boites[:, k], bounds_error=False, fill_value=(boites[0, k], boites[-1, k]))(tout) for k in range(4)], 1)
            for k in range(4):
                interp[:, k] = medfilt(interp[:, k], kernel_size=13) if len(interp) >= 13 else interp[:, k]
            res.append({"debut": int(tout[0]), "boites": interp})
    return res


def visage_112(image, boite):
    """Le visage comme Light-ASD le regarde : un carré autour de lui (marge ECHELLE), 224 px, en gris, le centre 112 px.
    Comme dans Light-ASD, ce qui déborde de l'image est gris (110) ; seul le carré est copié (pas toute l'image)."""
    import cv2
    x0, y0, x1, y1 = boite
    bs = max(x1 - x0, y1 - y0) / 2
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    bsi = int(bs * (1 + 2 * ECHELLE))
    # les bornes de Light-ASD (calculées dans l'image bordée de bsi), ramenées à l'image
    r0, r1 = int(my + bsi - bs) - bsi, int(my + bsi + bs * (1 + 2 * ECHELLE)) - bsi
    c0, c1 = int(mx + bsi - bs * (1 + ECHELLE)) - bsi, int(mx + bsi + bs * (1 + ECHELLE)) - bsi
    if r1 <= r0 or c1 <= c0:
        return np.full((112, 112), 110, np.uint8)
    h, w = image.shape[:2]
    v = np.full((r1 - r0, c1 - c0), 110, np.uint8)
    ya, yb, xa, xb = max(0, r0), min(h, r1), max(0, c0), min(w, c1)
    if ya < yb and xa < xb:
        v[ya - r0:yb - r0, xa - c0:xb - c0] = image[ya:yb, xa:xb]
    return cv2.resize(v, (224, 224))[56:168, 56:168]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("video")
    p.add_argument("sortie")
    p.add_argument("--de", type=float, default=0.0)
    p.add_argument("--a", type=float, default=None)
    p.add_argument("--plages", default=None)
    A = p.parse_args()
    t0 = time.perf_counter()
    import cv2
    import python_speech_features
    import torch
    from lightasd_modele import LightASD
    carte = torch.cuda.is_available() and os.environ.get("DERUSH_QUI_PARLE_CPU") != "1"
    appareil = "cuda" if carte else "cpu"
    modeles = dossier_modeles()
    asd = LightASD().charger(os.path.join(modeles, "pretrain_AVA_CVPR.model"), appareil).to(appareil).eval()
    W, H, duree = infos(A.video)
    fin = min(duree, A.a) if A.a is not None else duree
    r = min(1.0, COTE / max(W, H))
    L, Hh = max(2, int(W * r) // 2 * 2), max(2, int(H * r) // 2 * 2)
    rd = min(1.0, COTE_DETECTION / max(W, H))
    Ld, Hd = max(2, int(W * rd) // 2 * 2), max(2, int(H * rd) // 2 * 2)
    sx, sy = L / Ld, Hh / Hd
    yunet = cv2.FaceDetectorYN.create("onnx", np.fromfile(os.path.join(modeles, "face_detection_yunet_2023mar.onnx"), np.uint8), np.zeros(0, np.uint8), (Ld, Hd), 0.6, 0.3, 50)
    # les passages à regarder : ceux donnés (plusieurs personnes à l'image), sinon toute la vidéo
    plages = []
    for morceau in (A.plages or "").split(","):
        try:
            a, b = (float(x) for x in morceau.split("-"))
        except ValueError:
            continue
        a, b = max(A.de, a), min(fin, b)
        if b - a >= 1.0:
            plages.append((a, b))
    plages = plages or [(A.de, fin)]
    total = sum(b - a for a, b in plages)
    fait = 0.0
    sortie = []
    fenetres = []
    for pa, pb in plages:
        debut = pa
        while debut < pb - 0.5:
            fenetres.append((debut, min(FENETRE, pb - debut)))
            debut += FENETRE
    for debut, d in fenetres:
        imgs = images(A.video, debut, d, L, Hh, gris=True)
        petites = images(A.video, debut, d, Ld, Hd, fps=FPS / DETECTION)
        audio = son(A.video, debut, d)
        n = len(imgs)
        detections = {}
        for j, im in enumerate(petites):
            i = j * DETECTION
            if i >= n:
                break
            _, f = yunet.detect(im)
            detections[i] = [[float(x[0]) * sx, float(x[1]) * sy, float(x[0] + x[2]) * sx, float(x[1] + x[3]) * sy] for x in (f if f is not None else []) if x[3] >= 0.025 * Hd]
        par_image = {}
        for pi in pistes(detections, n):
            k0, boites = pi["debut"], pi["boites"]
            visages = np.stack([visage_112(imgs[k0 + j], boites[j]) for j in range(len(boites))])
            a0, a1 = int(k0 / FPS * 16000), int((k0 + len(boites)) / FPS * 16000)
            if a1 - a0 < 16000 * 0.5 or a1 > len(audio) + 1600:
                continue
            mfcc = python_speech_features.mfcc(audio[a0:a1], 16000, numcep=13, winlen=0.025, winstep=0.010)
            longueur = min((mfcc.shape[0] - mfcc.shape[0] % 4) / 100, len(visages) / FPS)
            nb_img = int(round(longueur * FPS))
            if nb_img < FPS:
                continue
            mfcc_t = torch.tensor(mfcc[:int(round(longueur * 100))], dtype=torch.float32, device=appareil)
            vis_t = torch.tensor(visages[:nb_img], dtype=torch.float32, device=appareil)
            # comme Light-ASD : des morceaux d'une, deux, trois… secondes, et la moyenne de leurs scores
            essais = []
            for duree_m in (1, 2, 3, 4, 6):
                s = []
                for b in range(int(np.ceil(longueur / duree_m))):
                    ma = mfcc_t[b * duree_m * 100:(b + 1) * duree_m * 100]
                    mv = vis_t[b * duree_m * FPS:(b + 1) * duree_m * FPS]
                    if len(mv) == 0 or len(ma) < 4:
                        continue
                    ma = ma[:len(mv) * 4]
                    mv = mv[:len(ma) // 4]
                    s.extend(asd.scores(ma, mv).float().cpu().numpy().tolist())
                essais.append(np.array(s[:nb_img] + [s[-1]] * max(0, nb_img - len(s))))
            score = np.mean(np.stack(essais), 0)
            lisse = np.convolve(score, np.ones(5) / 5, mode="same")
            for j in range(0, nb_img, DETECTION):
                k = k0 + j
                if k % DETECTION:
                    continue
                x0, y0, x1, y1 = boites[j]
                par_image.setdefault(k, []).append([round(x0 / L, 4), round(y0 / Hh, 4), round((x1 - x0) / L, 4), round((y1 - y0) / Hh, 4), round(float(lisse[j]), 3)])
        for k in sorted(par_image):
            sortie.append({"t": round(debut + k / FPS, 2), "visages": sorted(par_image[k], key=lambda v: -v[4])})
        fait += d
        progres(min(1.0, fait / max(0.01, total)))
    with open(A.sortie, "w", encoding="utf-8") as f:
        json.dump({"ok": True, "pas": DETECTION / FPS, "images": sortie, "carte": bool(carte), "duree_s": round(time.perf_counter() - t0, 1)}, f)
    progres(1)


if __name__ == "__main__":
    main()
