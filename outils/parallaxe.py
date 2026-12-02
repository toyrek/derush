#!/usr/bin/env python3
"""Dérush — une photo en relief (parallaxe 2,5D) : Depth Anything V2 Small (Apache-2.0) estime la profondeur de la photo,
puis la caméra bouge doucement devant : le premier plan se déplace plus que le fond, comme une vraie caméra qui avance,
recule, glisse ou tourne autour du sujet. Sur la carte NVIDIA s'il y en a une, sinon sur le processeur.

Usage : parallaxe.py <photo> <sortie.mp4> [--duree 4] [--mouvement avance|recul|lateral|orbite] [--force 1]
                     [--largeur L] [--hauteur H] [--fps 30] [--encodage '["-c:v", "libx264", …]'] [--profondeur p.png]
                     [--lama lama_fp32.onnx] [--couches dossier]
Sortie : une ligne JSON {"ok", "images", "largeur", "hauteur", "devant", "fond", "duree_s"} ; « progress=NN% » sur la
sortie d'erreur. La largeur et la hauteur : celles de la photo par défaut (paires, 3840 de côté au plus) ; donne celles
du montage pour qu'elle le remplisse (la photo est alors recadrée au centre). --profondeur : garde la carte de profondeur
(PNG 16 bits) ; --couches : garde les deux couches (PNG), pour les regarder.

Comment, en deux couches (comme les « photos 3D ») :
  - devant : les personnes (le détourage de Dérush : BiRefNet sur la carte, PP-HumanSeg sinon, des bords nets jusqu'aux
    cheveux) et les objets nettement détachés de ce qui est derrière eux (un saut de profondeur tout autour) ;
  - le fond : la photo sans ce premier plan, refaite par LaMa (l'effaceur de Dérush, --lama) ou, sans lui, par OpenCV
    (Telea, plus flou) : c'est ce que la caméra découvre en bougeant, derrière les personnes.
Chaque couche bouge selon sa propre profondeur, puis le premier plan est posé sur le fond avec ses bords doux. Une seule
couche déformée laisserait des fantômes : un nez de profil classé « fond » glisse avec le mur, un second profil apparaît.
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


def progres(x):
    sys.stderr.write(f"progress={int(100 * x)}%\n")
    sys.stderr.flush()


def profondeur(rgb):
    """La profondeur relative (0 : loin, 1 : près), à la taille de l'image, collée à ses bords (filtre guidé)."""
    import cv2
    import vision_pc
    s = vision_pc.session("profondeur")
    h, w = rgb.shape[:2]
    r = 518 / max(h, w)
    th, tw = max(14, round(h * r / 14) * 14), max(14, round(w * r / 14) * 14)
    x = cv2.resize(rgb, (tw, th), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    x = ((x - vision_pc.MOYENNE) / vision_pc.ECART).transpose(2, 0, 1)[None].astype(np.float32)
    d = s.run(None, {s.get_inputs()[0].name: x})[0][0].astype(np.float32)
    d = (d - np.percentile(d, 1)) / max(1e-6, np.percentile(d, 99) - np.percentile(d, 1))
    d = cv2.resize(np.clip(d, 0, 1), (w, h), interpolation=cv2.INTER_CUBIC)
    gris = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    return np.clip(vision_pc.filtre_guide(gris, d, max(4, w // 200), 1e-3), 0, 1).astype(np.float32)


def ecrire_image(chemin, img):
    """Une image écrite même dans un dossier à accents (cv2.imwrite ne sait pas, sous Windows)."""
    import cv2
    ok, b = cv2.imencode(os.path.splitext(chemin)[1] or ".png", img)
    if ok:
        if os.path.dirname(chemin):
            os.makedirs(os.path.dirname(chemin), exist_ok=True)
        b.tofile(chemin)


def recadrer(rgb, L, H):
    """La photo à la taille voulue, recadrée au centre pour la remplir."""
    import cv2
    h, w = rgb.shape[:2]
    e = max(L / w, H / h)
    img = cv2.resize(rgb, (max(L, round(w * e)), max(H, round(h * e))), interpolation=cv2.INTER_LANCZOS4 if e > 1 else cv2.INTER_AREA)
    y0, x0 = (img.shape[0] - H) // 2, (img.shape[1] - L) // 2
    return img[y0:y0 + H, x0:x0 + L]


def personnes(bgr):
    """Le masque doux des personnes (0 à 1), ou None (personne, ou pas de détourage). YOLOX regarde d'abord s'il y a
    quelqu'un (une demi-seconde) : le détourage fin met plusieurs secondes à se charger."""
    import cv2
    import vision_pc
    try:
        if not any(b[4] >= 0.4 and b[3] >= 0.08 for b in vision_pc.corps(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))):
            return None
        m = vision_pc.masque_personne_bgr(bgr)
    except Exception as e:  # noqa: BLE001 (pas de modèle de détourage, une carte qui refuse)
        print(f"détourage indisponible ({e})", file=sys.stderr)
        return None
    return m if m is not None and (m > 0.5).mean() >= 0.005 else None


def objets_detaches(dep):
    """Les objets nettement devant ce qui les entoure : un saut de profondeur (plus de 0,25 sur 1 % de l'image), puis
    tout ce qui, de proche en proche, est aussi près que ce bord. Gardés seulement si leur contour est surtout fait de
    ces sauts (hors du cadre) : un sol qui monte doucement vers la caméra s'y accrocherait sinon, et deux couches
    d'un même sol glisseraient l'une sur l'autre. Pas non plus une zone de plus de la moitié de l'image (la scène)."""
    import cv2
    h, w = dep.shape
    pw, ph = max(16, w // 4), max(16, h // 4)
    petit = cv2.resize(dep, (pw, ph), interpolation=cv2.INTER_AREA)
    r = max(2, int(0.012 * max(pw, ph)))
    k = cv2.getStructuringElement(cv2.MORPH_RECT, (2 * r + 1, 2 * r + 1))
    haut, bas = cv2.dilate(petit, k), cv2.erode(petit, k)
    bord = ((haut - bas) > 0.25) & (petit > (haut + bas) / 2)
    res = np.zeros((ph, pw), bool)
    n, lab = cv2.connectedComponents(bord.astype(np.uint8))
    for i in range(1, n):
        zone = lab == i
        if zone.sum() < 0.0005 * pw * ph:
            continue
        z0 = float(np.percentile(petit[zone], 10))
        n2, lab2 = cv2.connectedComponents((petit >= z0 - 0.03).astype(np.uint8))
        ids = np.unique(lab2[zone])
        region = np.isin(lab2, ids[ids > 0])
        if region.mean() >= 0.5:
            continue
        contour = region & ~cv2.erode(region.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        contour[[0, -1], :] = False
        contour[:, [0, -1]] = False
        sauts = cv2.dilate(((haut - bas) > 0.25).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        if contour.any() and (contour & sauts).sum() >= 0.6 * contour.sum():
            res |= region
    return cv2.resize(res.astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR) if res.any() else None


def couche_devant(dep, bgr):
    """Le premier plan : son masque doux (0 à 1) et ce qui l'a donné ({"personnes", "objets"}). Les personnes d'abord
    (leurs bords viennent du détourage, bien plus justes que ceux de la profondeur) ; les objets détachés seulement
    s'il n'y a personne (sinon le sol à leurs pieds s'y accroche, et il glisserait sur lui-même)."""
    import cv2
    import vision_pc
    pers = personnes(bgr)
    if pers is not None:
        return pers, {"personnes": True, "objets": False}
    obj = objets_detaches(dep)
    if obj is None:
        return np.zeros(dep.shape, np.float32), {"personnes": False, "objets": False}
    gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    return np.clip(vision_pc.filtre_guide(gris, obj, max(3, dep.shape[1] // 300), 1e-3), 0, 1).astype(np.float32), {"personnes": False, "objets": True}


def plaque_fond(bgr, trou, lama):
    """La photo sans son premier plan : le trou refait par LaMa (le contexte autour) ou Telea. Rend (plaque, méthode)."""
    import cv2
    h, w = trou.shape
    if lama:
        try:
            import onnxruntime as ort
            import vision_pc
            s = ort.InferenceSession(lama, providers=vision_pc.fournisseurs())
            x = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB), (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32).transpose(2, 0, 1)[None] / 255
            mm = (cv2.resize(trou, (512, 512), interpolation=cv2.INTER_AREA) > 0).astype(np.float32)[None, None]
            y = s.run(None, {"image": x, "mask": mm})[0][0].transpose(1, 2, 0)
            return cv2.resize(cv2.cvtColor(np.clip(y, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR), (w, h), interpolation=cv2.INTER_CUBIC), "lama"
        except Exception as e:  # noqa: BLE001 (un modèle abîmé, une carte qui refuse) : Telea
            print(f"LaMa indisponible ({e}) : Telea à la place", file=sys.stderr)
    # Telea sur une image réduite (sur l'image entière, un grand trou prendrait des minutes)
    r = min(1.0, 480 / max(h, w))
    petit = cv2.resize(bgr, (max(1, round(w * r)), max(1, round(h * r))), interpolation=cv2.INTER_AREA)
    pm = cv2.resize(trou, (petit.shape[1], petit.shape[0]), interpolation=cv2.INTER_NEAREST)
    return cv2.resize(cv2.inpaint(petit, pm, 7, cv2.INPAINT_TELEA), (w, h), interpolation=cv2.INTER_CUBIC), "telea"


def couches(dep, bgr, lama):
    """Les deux couches : (premier plan : masque, profondeur, couleur ; fond : image, profondeur), et le compte rendu."""
    import cv2
    h, w = dep.shape
    alpha, quoi = couche_devant(dep, bgr)
    dur = (alpha > 0.02).astype(np.uint8) * 255
    if not dur.any():
        lisse = cv2.GaussianBlur(dep, (0, 0), 0.01 * max(w, h))
        return None, None, None, bgr, lisse, {**quoi, "fond": "aucun"}
    e = max(4, int(0.012 * max(w, h)))
    # le trou donné à LaMa couvre largement le premier plan (ses bords mêlés ne doivent pas servir de modèle au fond) ;
    # la plaque garde la vraie photo au-delà d'une bande plus fine autour de lui
    trou = cv2.dilate(dur, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * e + 1, 2 * e + 1)))
    refait, methode = plaque_fond(bgr, trou, lama)
    f = max(2, e // 2)
    b = cv2.GaussianBlur(cv2.dilate(dur, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * f + 1, 2 * f + 1))), (0, 0), f / 2).astype(np.float32)[..., None] / 255
    plaque = (bgr * (1 - b) + refait * b + 0.5).astype(np.uint8)
    # la profondeur du fond : celle de la photo, le trou comblé depuis ses bords, adoucie (le fond se plie sans se déchirer)
    pw, ph = max(16, w // 4), max(16, h // 4)
    pd = (cv2.resize(dep, (pw, ph), interpolation=cv2.INTER_AREA) * 65535).astype(np.uint16)
    pt = cv2.resize(trou, (pw, ph), interpolation=cv2.INTER_NEAREST)
    comble = cv2.inpaint(pd, pt, 5, cv2.INPAINT_TELEA).astype(np.float32) / 65535
    dep_fond = cv2.GaussianBlur(cv2.resize(comble, (w, h), interpolation=cv2.INTER_LINEAR), (0, 0), 0.01 * max(w, h))
    # la profondeur du premier plan, prolongée autour de lui (là où il ira quand la caméra bouge)
    dans = np.where(alpha > 0.5, dep, 0).astype(np.float32)
    r = max(3, int(0.1 * max(pw, ph)))
    autour = cv2.resize(cv2.dilate(cv2.resize(dans, (pw, ph), interpolation=cv2.INTER_AREA), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))), (w, h), interpolation=cv2.INTER_LINEAR)
    # adoucie elle aussi : deux personnes qui se touchent, à deux profondeurs, se plient au lieu de se déchirer
    dep_devant = cv2.GaussianBlur(np.where(alpha > 0.5, dep, autour).astype(np.float32), (0, 0), 0.008 * max(w, h))
    # la couleur du premier plan, sans le fond d'origine mêlé à ses bords (cheveux, flou) : sinon un halo de l'ancien
    # décor le suit quand il bouge. L'équation du détourage, I = αF + (1 − α)B, avec la plaque pour B.
    a3 = alpha[..., None]
    pur = np.where(a3 > 0.1, (bgr.astype(np.float32) - (1 - a3) * refait.astype(np.float32)) / np.maximum(a3, 0.1), bgr)
    couleur = np.clip(pur, 0, 255).astype(np.uint8)
    return alpha, dep_devant, couleur, plaque, dep_fond.astype(np.float32), {**quoi, "fond": methode}


class Camera:
    """D'où vient, dans la photo, le point (x, y) de l'image d'arrivée quand il est à la profondeur z (l'instant u : 0 → 1)."""

    def __init__(self, mouvement, force, Lm, Hm, focus, amp):
        """Lm, Hm : la photo avec sa marge (le centre de la caméra) ; amp : le plus grand glissement, en pixels."""
        self.m, self.f, self.cx, self.cy, self.focus, self.amp = mouvement, force, Lm / 2, Hm / 2, focus, amp

    def regle(self, u):
        e = 0.5 - 0.5 * np.cos(np.pi * u)  # un départ et une arrivée en douceur
        self.e, self.u = (1 - e if self.m == "recul" else e), u

    def retour(self, x, y, z):
        if self.m in ("avance", "recul"):
            # la caméra avance : tout grossit, le premier plan plus vite que le fond
            s = 1.0 + 0.06 * self.f * self.e * (1.0 + 1.5 * z)
            return self.cx + (x - self.cx) / s, self.cy + (y - self.cy) / s
        if self.m == "lateral":
            dx, dy = self.amp * (2 * self.e - 1) * (z - self.focus), 0.0
        else:
            a = 2 * np.pi * self.u
            dx, dy = self.amp * np.cos(a) * (z - self.focus), 0.5 * self.amp * np.sin(a) * (z - self.focus)
        return x + dx, y + dy


def tirer(cam, d, xx, yy, taille):
    """Les coordonnées où chercher chaque pixel d'arrivée dans une couche de profondeur d : deux allers-retours, pour
    lire la profondeur là d'où le pixel vient vraiment, pas là où il arrive. Calculées sur une grille moins fine (xx, yy),
    puis agrandies à `taille` (L, H) : dans une couche, la profondeur varie doucement."""
    import cv2
    z = cv2.remap(d, xx, yy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    for _ in range(2):
        mx, my = cam.retour(xx, yy, z)
        z = cv2.remap(d, np.asarray(mx, np.float32), np.asarray(my, np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    mx, my = cam.retour(xx, yy, z)
    return (cv2.resize(np.asarray(mx, np.float32), taille, interpolation=cv2.INTER_LINEAR),
            cv2.resize(np.asarray(my, np.float32), taille, interpolation=cv2.INTER_LINEAR))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("photo")
    p.add_argument("sortie")
    p.add_argument("--duree", type=float, default=4.0)
    p.add_argument("--mouvement", default="avance", choices=["avance", "recul", "lateral", "orbite"])
    p.add_argument("--force", type=float, default=1.0)
    p.add_argument("--largeur", type=int, default=0)
    p.add_argument("--hauteur", type=int, default=0)
    p.add_argument("--fps", type=float, default=30.0)
    p.add_argument("--encodage", default=None)
    p.add_argument("--profondeur", default=None)
    p.add_argument("--lama", default=None)
    p.add_argument("--couches", default=None)
    A = p.parse_args()
    t0 = time.perf_counter()
    import cv2
    import vision_pc
    bgr0 = vision_pc.lire_image(A.photo)
    if bgr0 is None:
        print(json.dumps({"ok": False, "erreur": "photo illisible"}))
        return
    force = min(2.0, max(0.2, A.force))
    h0, w0 = bgr0.shape[:2]
    if A.largeur and A.hauteur:
        L, H = max(2, A.largeur // 2 * 2), max(2, A.hauteur // 2 * 2)
    else:
        e = min(1.0, 3840 / max(w0, h0))
        L, H = max(2, int(w0 * e) // 2 * 2), max(2, int(h0 * e) // 2 * 2)
    # une marge autour de l'image, juste ce que la caméra peut glisser (3 % du grand côté × la force) : elle bouge sans
    # jamais montrer de bord vide. Quand elle avance ou recule, tout grossit vers le centre : pas besoin de marge.
    amp = 0.03 * force * max(L, H)
    pas_de_cote = 0 if A.mouvement in ("avance", "recul") else int(np.ceil(amp)) + 2
    Lm, Hm = L + 2 * pas_de_cote, H + 2 * pas_de_cote
    src = recadrer(cv2.cvtColor(bgr0, cv2.COLOR_BGR2RGB), Lm, Hm)
    bgr = cv2.cvtColor(src, cv2.COLOR_RGB2BGR)
    dep = profondeur(src)
    if A.profondeur:
        ecrire_image(A.profondeur, (dep * 65535).astype(np.uint16))
    progres(0.05)
    t_prof = time.perf_counter() - t0
    alpha, dep_devant, couleur, plaque, dep_fond, quoi = couches(dep, bgr, A.lama if A.lama and os.path.exists(A.lama) else None)
    if A.couches:
        os.makedirs(A.couches, exist_ok=True)
        ecrire_image(os.path.join(A.couches, "fond.png"), plaque)
        if alpha is not None:
            ecrire_image(os.path.join(A.couches, "devant.png"), np.dstack([couleur, (alpha * 255).astype(np.uint8)]))
    progres(0.1)
    t_couches = time.perf_counter() - t0 - t_prof
    # le sujet reste à peu près en place pendant un glissement, le fond passe derrière lui
    focus = float(np.percentile(dep[alpha > 0.5], 50)) if alpha is not None and (alpha > 0.5).any() else float(np.percentile(dep, 80))
    cam = Camera(A.mouvement, force, Lm, Hm, focus, amp)
    n = max(2, int(round(A.duree * A.fps)))
    enc = json.loads(A.encodage) if A.encodage else ["-c:v", "libx264", "-preset", "medium", "-crf", "16"]
    if "-pix_fmt" not in enc:
        enc += ["-pix_fmt", "yuv420p", "-movflags", "+faststart"]
    ff = subprocess.Popen([FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{L}x{H}", "-r", f"{A.fps:g}", "-i", "-",
                           "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709",
                           *enc, A.sortie], stdin=subprocess.PIPE)
    y0, x0 = (Hm - H) // 2, (Lm - L) // 2
    # seule la partie gardée de l'image est calculée (la marge sert de réserve, pas d'image), sur une grille quatre fois
    # moins fine pour les déplacements (une couche a une profondeur douce) : 0,06 s par image en 1080 × 1920 au lieu de 0,28
    h2, l2 = max(2, H // 4), max(2, L // 4)
    yy, xx = np.mgrid[0:h2, 0:l2].astype(np.float32)
    xx, yy = x0 + (xx + 0.5) * (L / l2) - 0.5, y0 + (yy + 0.5) * (H / h2) - 0.5
    try:
        for k in range(n):
            cam.regle(k / (n - 1))
            fx, fy = tirer(cam, dep_fond, xx, yy, (L, H))
            img = cv2.remap(plaque, fx, fy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            if alpha is not None:
                dx, dy = tirer(cam, dep_devant, xx, yy, (L, H))
                a = cv2.remap(alpha, dx, dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                devant = cv2.remap(couleur, dx, dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
                img = cv2.blendLinear(devant, img, a, 1 - a)
            ff.stdin.write(np.ascontiguousarray(img).tobytes())
            if k % 10 == 0:
                progres(0.1 + 0.9 * k / n)
        ff.stdin.close()
    except BrokenPipeError:
        pass
    code = ff.wait()
    print(json.dumps({"ok": code == 0, "images": n, "largeur": L, "hauteur": H, "mouvement": A.mouvement, "devant": {k: v for k, v in quoi.items() if k != "fond"},
                      "fond": quoi["fond"], "carte": vision_pc.sur_la_carte("profondeur"), "duree_s": round(time.perf_counter() - t0, 1),
                      "temps": {"profondeur": round(t_prof, 1), "couches": round(t_couches, 1), "images": round(time.perf_counter() - t0 - t_prof - t_couches, 1)}}))
    progres(1)


if __name__ == "__main__":
    main()
