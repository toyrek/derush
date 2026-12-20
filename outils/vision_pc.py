#!/usr/bin/env python3
"""Dérush — l'analyse d'images hors du Mac : ce qu'Apple Vision fait sur le Mac (outils/vision.swift, detourer.py,
controle.py, effacer.py), avec des modèles libres en ONNX (lib/moteurs-vision.json). Sur la carte graphique NVIDIA
(CUDA) s'il y en a une, sinon sur le processeur. Rien n'est envoyé en ligne.

Usage, avec les mêmes sorties que derush-vision (outils/vision.swift) :
  vision_pc.py cadrage <dossier d'images>      visages, haut du corps et zones qui attirent l'œil, pour chaque image
  vision_pc.py etiquettes <dossier d'images>   ce que montre chaque image : [[étiquette, confiance], …]
  vision_pc.py version                         la version de cet outil (celle de derush-vision)
  vision_pc.py etat                            ce qui marche ici (carte graphique, modèles), en JSON
  vision_pc.py preparer-etiquettes <dossier>   pour l'équipe de Dérush : refait outils/etiquettes-vision.npz (voir
                                               « preparation_etiquettes » dans lib/moteurs-vision.json)
Les fonctions masque_personne, lire_texte, boites_texte et correcteur servent à detourer.py, controle.py et effacer.py.

Les modèles : DERUSH_VISION_MODELES, sinon le dossier « modeles » à côté de ce Python (moteurs/vision/modeles).
DERUSH_VISION_CPU=1 : le processeur seul, même avec une carte NVIDIA (pour comparer).
Coordonnées normalisées 0..1, origine en haut à gauche. La progression sur la sortie d'erreur (« progress=NN% »).
"""
import json
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
TABLE = os.path.join(ICI, "..", "lib", "moteurs-vision.json")
ETIQUETTES_TXT = os.path.join(ICI, "etiquettes-vision.txt")
ETIQUETTES_NPZ = os.path.join(ICI, "etiquettes-vision.npz")
VERSION = 2  # celle de derush-vision (outils/vision.swift) : lib/moteurs.mjs la compare


def progres(i, n):
    sys.stderr.write(f"progress={int(100 * i / max(1, n))}%\n")
    sys.stderr.flush()


# ——— les modèles ———
_TABLE = None


def table():
    global _TABLE
    if _TABLE is None:
        with open(TABLE, encoding="utf-8") as f:
            _TABLE = json.load(f)
    return _TABLE


def dossier_modeles():
    d = os.environ.get("DERUSH_VISION_MODELES")
    if d:
        return d
    # moteurs/vision/Scripts/python.exe (Windows) ou moteurs/vision/bin/python : modeles/ est dans moteurs/vision
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(sys.executable))), "modeles")


def chemin(cle):
    return os.path.join(dossier_modeles(), table()["modeles"][cle]["fichier"])


def present(cle):
    try:
        return os.path.getsize(chemin(cle)) == table()["modeles"][cle]["octets"]
    except OSError:
        return False


def lire_image(f):
    """Une image en BGR (OpenCV), même si son chemin a des accents (cv2.imread ne les lit pas sous Windows)."""
    import cv2
    try:
        return cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_COLOR)
    except (OSError, ValueError):
        return None


# ——— la carte graphique ———
_FOURNISSEURS = None


def fournisseurs():
    """CUDA d'abord (carte NVIDIA), puis le processeur. Les bibliothèques CUDA viennent des paquets nvidia-* du Python
    de ce moteur : onnxruntime les charge (preload_dlls) avant toute session, sinon il ne les trouve pas."""
    global _FOURNISSEURS
    if _FOURNISSEURS is None:
        import onnxruntime as ort
        ort.set_default_logger_severity(3)
        _FOURNISSEURS = ["CPUExecutionProvider"]
        if os.environ.get("DERUSH_VISION_CPU") != "1" and "CUDAExecutionProvider" in ort.get_available_providers():
            try:
                ort.preload_dlls()
            except Exception:  # noqa: BLE001 (une ancienne version, ou les bibliothèques sont déjà là)
                pass
            _FOURNISSEURS = [("CUDAExecutionProvider", {"cudnn_conv_algo_search": "HEURISTIC"}), "CPUExecutionProvider"]
    return _FOURNISSEURS


_SESSIONS = {}


def session(cle):
    if cle not in _SESSIONS:
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.log_severity_level = 3
        _SESSIONS[cle] = ort.InferenceSession(chemin(cle), so, providers=fournisseurs())
    return _SESSIONS[cle]


def sur_la_carte(cle):
    """La session de ce modèle tourne-t-elle vraiment sur la carte ? (CUDA absent ou refusé : le processeur.)"""
    return "CUDAExecutionProvider" in session(cle).get_providers()


def carte_nvidia():
    """La carte NVIDIA sert-elle ici ? Essayé sur le plus petit modèle de calcul (U²-Net-p)."""
    if not any(isinstance(f, tuple) for f in fournisseurs()) or not present("saillance"):
        return False
    try:
        return sur_la_carte("saillance")
    except Exception:  # noqa: BLE001
        return False


def boite(x, y, l, h, confiance):
    """[x, y, largeur, hauteur, confiance], bornée à l'image, comme derush-vision."""
    x0, y0 = min(max(float(x), 0.0), 1.0), min(max(float(y), 0.0), 1.0)
    x1, y1 = min(max(float(x) + float(l), 0.0), 1.0), min(max(float(y) + float(h), 0.0), 1.0)
    return [round(v, 4) for v in (x0, y0, x1 - x0, y1 - y0, float(confiance))]


# ——— 1. le recadrage : visages, haut du corps, ce qui attire l'œil ———
_YUNET = None


def visages(bgr):
    """YuNet (OpenCV) : les visages. Il tourne sur le processeur (quelques millisecondes sur une image de 480 px)."""
    import cv2
    global _YUNET
    h, w = bgr.shape[:2]
    if _YUNET is None:
        # le modèle passe en mémoire : OpenCV ne lit pas un chemin avec des accents sous Windows
        _YUNET = cv2.FaceDetectorYN.create("onnx", np.fromfile(chemin("visages"), np.uint8), np.zeros(0, np.uint8), (w, h), 0.6, 0.3, 100)
    _YUNET.setInputSize((w, h))
    _, faces = _YUNET.detect(bgr)
    if faces is None:
        return []
    # un visage minuscule (moins de 2,5 % de la hauteur : une foule au loin, une bulle de dessin animé) n'est pas un
    # sujet à suivre ; YuNet voit aussi les personnages dessinés, qu'Apple Vision ignore
    return [boite(f[0] / w, f[1] / h, f[2] / w, f[3] / h, f[-1]) for f in faces if f[3] / h >= 0.025]


_GRILLES = None


def grilles():
    """Les cases de YOLOX (pas de 8, 16 et 32 sur 640 px), pour retrouver les boîtes."""
    global _GRILLES
    if _GRILLES is None:
        g, s = [], []
        for pas in (8, 16, 32):
            n = 640 // pas
            xv, yv = np.meshgrid(np.arange(n), np.arange(n))
            g.append(np.stack((xv, yv), 2).reshape(-1, 2))
            s.append(np.full((n * n, 1), pas))
        _GRILLES = (np.concatenate(g).astype(np.float32), np.concatenate(s).astype(np.float32))
    return _GRILLES


def corps(rgb):
    """YOLOX-s : les personnes ; on garde le haut du corps (tête et buste), comme la requête d'Apple (upperBodyOnly)."""
    import cv2
    h, w = rgb.shape[:2]
    r = min(640 / h, 640 / w)
    toile = np.full((640, 640, 3), 114, np.float32)
    toile[: int(h * r), : int(w * r)] = cv2.resize(rgb, (int(w * r), int(h * r)), interpolation=cv2.INTER_LINEAR)
    s = session("personnes")
    sortie = s.run(None, {s.get_inputs()[0].name: toile.transpose(2, 0, 1)[None]})[0][0]
    g, pas = grilles()
    centres = (sortie[:, :2] + g) * pas
    tailles = np.exp(sortie[:, 2:4]) * pas
    score = sortie[:, 4] * sortie[:, 5]  # objet × classe « personne » (la première de COCO)
    garde = score > 0.3
    if not garde.any():
        return []
    c, t, sc = centres[garde] / r, tailles[garde] / r, score[garde]
    boites = [[float(x - l / 2), float(y - hh / 2), float(l), float(hh)] for (x, y), (l, hh) in zip(c, t)]
    res = []
    for k in np.array(cv2.dnn.NMSBoxes(boites, sc.tolist(), 0.3, 0.45)).reshape(-1):
        x, y, l, hh = boites[k]
        x0, y0 = max(0.0, x), max(0.0, y)
        l, hh = min(w, x + l) - x0, min(h, y + hh) - y0
        if l <= 1 or hh <= 1:
            continue
        # le haut du corps : une personne en pied fait environ 3 largeurs de haut, son buste et sa tête un peu moins de la
        # moitié ; une personne coupée par le cadre (plan taille, assise) est déjà presque toute « haut du corps »
        haut = min(hh, max(0.45 * hh, 1.1 * l))
        res.append(boite(x0 / w, y0 / h, l / w, haut / h, sc[k]))
    return sorted(res, key=lambda b: -b[4])


MOYENNE = np.array([0.485, 0.456, 0.406], np.float32)
ECART = np.array([0.229, 0.224, 0.225], np.float32)


def saillance(rgb):
    """U²-Net-p : ce qui se détache dans l'image (le sujet). Une boîte par zone d'un seul tenant, la plus sûre d'abord."""
    import cv2
    x = cv2.resize(rgb, (320, 320), interpolation=cv2.INTER_AREA).astype(np.float32)
    x = (x / max(1.0, float(x.max())) - MOYENNE) / ECART
    s = session("saillance")
    m = s.run(None, {s.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0, 0]
    if m.max() < 0.3:
        return []
    zones = (m > 0.5).astype(np.uint8)
    n, etiq, stats, _ = cv2.connectedComponentsWithStats(zones, connectivity=8)
    res = []
    for k in range(1, n):
        x0, y0, l, hh, aire = stats[k]
        if aire < 0.01 * 320 * 320:
            continue
        res.append(boite(x0 / 320, y0 / 320, l / 320, hh / 320, float(m[etiq == k].mean())))
    return sorted(res, key=lambda b: -b[4])[:3]


def cadrage(dossier):
    import cv2
    fichiers = sorted(f for f in os.listdir(dossier) if f.lower().endswith((".jpg", ".jpeg", ".png")))
    images = []
    econome = not sur_la_carte("personnes")
    for k, nom in enumerate(fichiers):
        e = {"fichier": nom}
        bgr = lire_image(os.path.join(dossier, nom))
        if bgr is not None:
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            e["visages"] = visages(bgr)
            # sur le processeur, on s'épargne ce que Dérush ne regardera pas (lib/cadrage.mjs : un visage sûr passe avant le
            # haut du corps, qui passe avant ce qui attire l'œil) : trois fois moins de temps sur un rush où l'on parle
            sur = lambda l: any(b[4] >= 0.5 for b in l)  # noqa: E731
            e["corps"] = [] if econome and sur(e["visages"]) else corps(rgb)
            e["saillance"] = [] if econome and (sur(e["visages"]) or sur(e["corps"])) else saillance(rgb)
        images.append(e)
        if k % 25 == 0:
            progres(k, len(fichiers))
    return {"images": images}


# ——— 2. les étiquettes : ce que montre une image ———
_PHRASES = None


def phrases_etiquettes():
    """Les étiquettes de outils/etiquettes-vision.txt : [(identifiant, phrase)]."""
    res = []
    with open(ETIQUETTES_TXT, encoding="utf-8") as f:
        for ligne in f:
            if ligne.strip() and not ligne.startswith("#"):
                ident, _, phrase = ligne.rstrip("\n").partition("\t")
                res.append((ident.strip(), (phrase or ident.replace("_", " ")).strip()))
    return res


def etiquettes_calculees():
    """Les étiquettes déjà calculées par la partie « texte » de SigLIP 2 (outils/etiquettes-vision.npz)."""
    global _PHRASES
    if _PHRASES is None:
        d = np.load(ETIQUETTES_NPZ, allow_pickle=False)
        ids = [str(x) for x in d["ids"]]
        if ids != [i for i, _ in phrases_etiquettes()]:
            raise SystemExit("outils/etiquettes-vision.npz ne correspond plus à etiquettes-vision.txt : lance vision_pc.py preparer-etiquettes.")
        _PHRASES = (ids, d["vecteurs"].astype(np.float32), float(d["echelle"]), float(d["biais"]), float(d["decalage"]))
    return _PHRASES


def preparer_image_siglip(rgb):
    """Comme le préparateur de SigLIP : 224 × 224 (bilinéaire), valeurs ramenées entre -1 et 1."""
    from PIL import Image
    x = np.asarray(Image.fromarray(rgb).resize((224, 224), Image.BILINEAR), np.float32) / 255.0
    return ((x - 0.5) / 0.5).transpose(2, 0, 1)


def etiquettes(dossier, lot=16):
    """Pour chaque image, les étiquettes dont le modèle est un peu sûr (0,1 ou plus), les plus sûres d'abord (25 au plus).
    La confiance : la probabilité de SigLIP, décalée pour se lire comme celle d'Apple Vision (DECALAGE_ETIQUETTES), et
    un peu plus quand la meilleure étiquette de l'image est timide : elle atteint alors 0,73 si elle n'est pas trop loin."""
    import cv2
    ids, vecteurs, echelle, biais, decalage = etiquettes_calculees()
    s = session("etiquettes")
    fichiers = sorted(f for f in os.listdir(dossier) if f.lower().endswith((".jpg", ".jpeg", ".png")))
    images = [{"fichier": f} for f in fichiers]
    for a in range(0, len(fichiers), lot):
        prets, x = [], []
        for k in range(a, min(len(fichiers), a + lot)):
            bgr = lire_image(os.path.join(dossier, fichiers[k]))
            if bgr is not None:
                prets.append(k)
                x.append(preparer_image_siglip(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
        if x:
            v = s.run(["pooler_output"], {"pixel_values": np.stack(x)})[0].astype(np.float32)
            v /= np.linalg.norm(v, axis=1, keepdims=True)
            s_ = v @ vecteurs.T * echelle + biais
            # le décalage de chaque image : celui de la table, plus grand quand même la meilleure étiquette est timide
            # (une grande scène, une rue de nuit) ; borné, pour qu'une image où rien ne va bien ne reçoive rien de sûr
            d = np.clip(1.0 - s_.max(1, keepdims=True), decalage, decalage + 2.5)
            p = 1 / (1 + np.exp(-(s_ + d)))
            for j, k in enumerate(prets):
                ordre = np.argsort(-p[j])[:25]
                images[k]["etiquettes"] = [[ids[i], round(float(p[j, i]), 3)] for i in ordre if p[j, i] >= 0.1]
        progres(min(len(fichiers), a + lot), len(fichiers))
    return {"images": images}


def preparer_etiquettes(dossier):
    """Pour l'équipe de Dérush : calcule les phrases de etiquettes-vision.txt avec la partie « texte » de SigLIP 2
    (text_model_fp16.onnx et tokenizer.json, dans <dossier>), lit l'échelle et le biais du modèle (dans ses poids,
    sans tout télécharger) et range le tout dans etiquettes-vision.npz. Demande le paquet tokenizers."""
    import struct
    import urllib.request
    import onnxruntime as ort
    from tokenizers import Tokenizer
    prep = table()["preparation_etiquettes"]
    tok = Tokenizer.from_file(os.path.join(dossier, "tokenizer.json"))
    s = ort.InferenceSession(os.path.join(dossier, "text_model_fp16.onnx"), providers=fournisseurs())
    # plusieurs tournures pour la même étiquette, moyennées : plus stable qu'une seule phrase
    modeles = ["a photo of {}.", "a video frame showing {}.", "{}"]
    paires = phrases_etiquettes()
    vecteurs = []
    for _, phrase in paires:
        ids = []
        for m in modeles:
            e = tok.encode(m.format(phrase).lower())
            ids.append((e.ids + [0] * 64)[:64])  # SigLIP lit 64 mots, complétés par le mot vide (0)
        v = s.run(["pooler_output"], {"input_ids": np.array(ids, np.int64)})[0].astype(np.float32)
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        v = v.mean(0)
        vecteurs.append(v / np.linalg.norm(v))

    def tenseur(nom):
        """Un seul tenseur des poids du modèle (safetensors), lu par morceaux : quelques octets au lieu de 1,5 Go."""
        def morceau(a, b):
            r = urllib.request.Request(prep["poids"], headers={"Range": f"bytes={a}-{b}"})
            with urllib.request.urlopen(r, timeout=60) as f:
                return f.read()
        n = struct.unpack("<Q", morceau(0, 7))[0]
        entete = json.loads(morceau(8, 8 + n - 1))
        a, b = entete[nom]["data_offsets"]
        brut = morceau(8 + n + a, 8 + n + b - 1)
        return np.frombuffer(brut, {"F32": np.float32, "F16": np.float16, "BF16": np.uint16}[entete[nom]["dtype"]]).astype(np.float32)

    echelle = float(np.exp(tenseur("logit_scale")[0]))
    biais = float(tenseur("logit_bias")[0])
    np.savez_compressed(ETIQUETTES_NPZ, ids=np.array([i for i, _ in paires]), vecteurs=np.array(vecteurs, np.float16),
                        echelle=np.float32(echelle), biais=np.float32(biais), decalage=np.float32(DECALAGE_ETIQUETTES))
    return {"etiquettes": len(paires), "echelle": echelle, "biais": biais, "fichier": ETIQUETTES_NPZ}


# SigLIP est prudent : une étiquette juste dépasse rarement 0,2 de probabilité (son biais est de -16,8), quand Apple Vision
# dit 0,5 ou plus. On décale ses scores de 2,5 pour que les seuils de Dérush (lib/etiquettes.mjs : 0,3 pour un rush, 0,25
# à un instant) gardent le même sens : regardé le 1er déc. 2026 sur des images de vrais rushes (le ping-pong, 0,87 ; un
# bureau, 0,62 ; « à l'intérieur », 0,17 ; une étiquette sans rapport, sous 0,1).
DECALAGE_ETIQUETTES = 2.5


# ——— 3. le détourage de la personne ———
def filtre_guide(guide, p, rayon, eps):
    """Le filtre guidé (He et al.) : un masque grossier épouse les bords de l'image (cheveux, épaules)."""
    import cv2
    m = lambda x: cv2.boxFilter(x, cv2.CV_32F, (2 * rayon + 1, 2 * rayon + 1))  # noqa: E731
    mi, mp = m(guide), m(p)
    a = (m(guide * p) - mi * mp) / (m(guide * guide) - mi * mi + eps)
    b = mp - a * mi
    return m(a) * guide + m(b)


_DETOURAGE_FIN = None


def detourage_fin():
    """BiRefNet sur la carte graphique, s'il est là et que la carte répond ; sinon PP-HumanSeg sur le processeur."""
    global _DETOURAGE_FIN
    if _DETOURAGE_FIN is None:
        _DETOURAGE_FIN = False
        if present("detourage") and any(isinstance(f, tuple) for f in fournisseurs()):
            try:
                _DETOURAGE_FIN = sur_la_carte("detourage")
            except Exception:  # noqa: BLE001 (mémoire de la carte trop petite…)
                _DETOURAGE_FIN = False
    return _DETOURAGE_FIN


def masque_personne(chemin_image):
    """Le masque de la ou des personnes (0 à 1), à la taille de l'image (bornée à 1920 px). None si l'image ne se lit pas."""
    bgr = lire_image(chemin_image)
    return None if bgr is None else masque_personne_bgr(bgr)


def masque_personne_bgr(bgr):
    """Le masque de la ou des personnes (0 à 1) d'une image déjà lue (BGR), à sa taille."""
    import cv2
    h, w = bgr.shape[:2]
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    if detourage_fin():
        x = (cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0 - MOYENNE) / ECART
        s = session("detourage")
        try:
            y = s.run(None, {s.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0, 0]
            return cv2.resize(1 / (1 + np.exp(-y)), (w, h), interpolation=cv2.INTER_LINEAR).astype(np.float32)
        except Exception:  # noqa: BLE001 (la carte manque de mémoire en route : le modèle léger)
            globals()["_DETOURAGE_FIN"] = False
    x = (cv2.resize(rgb, (192, 192), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0 - 0.5) / 0.5
    s = session("detourage_leger")
    # le modèle rend déjà la probabilité de chaque classe (fond, personne)
    p = s.run(None, {s.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0][1].astype(np.float32)
    # 192 px pour toute l'image : le masque est remis à la taille de l'image, rendu franc (une personne opaque, sinon le
    # titre se verrait à travers), puis collé aux bords de l'image par un filtre guidé fin
    gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    franc = np.clip((cv2.resize(p, (w, h), interpolation=cv2.INTER_LINEAR) - 0.35) / 0.3, 0, 1)
    return np.clip(filtre_guide(gris, franc, max(3, w // 240), 1e-4), 0, 1).astype(np.float32)


# ——— 4 et 5. le texte à l'écran ———
_OCR = None


def ocr():
    """RapidOCR, avec les modèles de Dérush (rien n'est téléchargé par lui). Les boîtes sont un peu moins élargies
    qu'il ne le fait (1,3 au lieu de 1,6) : leur hauteur est alors celle du texte, comme chez Apple Vision."""
    global _OCR
    if _OCR is None:
        fournisseurs()  # les bibliothèques CUDA d'abord : RapidOCR ne les charge pas lui-même
        from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR
        p = {"Global.log_level": "error", "Global.use_cls": False, "Global.text_score": 0.3,
             "EngineConfig.onnxruntime.use_cuda": any(isinstance(f, tuple) for f in fournisseurs()),
             "Det.model_path": chemin("texte_reperer"), "Det.ocr_version": OCRVersion.PPOCRV5, "Det.model_type": ModelType.MOBILE,
             "Det.limit_type": "max", "Det.limit_side_len": 960, "Det.unclip_ratio": 1.3,
             "Rec.model_path": chemin("texte_lire"), "Rec.rec_keys_path": chemin("texte_lettres"),
             "Rec.ocr_version": OCRVersion.PPOCRV5, "Rec.lang_type": LangRec.LATIN, "Rec.model_type": ModelType.MOBILE}
        _OCR = RapidOCR(params=p)
    return _OCR


def mots_de_la_ligne(texte, morceaux):
    """Les mots d'une ligne lue : [(texte, x0, x1)], à partir des morceaux que rend RapidOCR. Il commence un mot dès que
    deux lettres sont à plus de 5 colonnes l'une de l'autre : dans une police large ou grasse, une lettre ronde se
    retrouve seule (« MIZUN » + « O », « EK » + « O »), et le contrôle des textes ne reconnaît plus les mots du montage.
    Les espaces du texte lu sont plus sûres (une espace ne pèse qu'une colonne et demie) : les morceaux d'un même mot du
    texte sont recollés, comme chez Apple Vision. Si les morceaux ne suivent pas le texte, ils sont rendus tels quels."""
    res, i = [], 0
    for mot in str(texte).split():
        if any("一" <= c <= "鿿" for c in mot):
            return morceaux  # du chinois : RapidOCR rend chaque signe à part, on n'y touche pas
        reste, x0, x1 = mot, None, None
        while reste and i < len(morceaux) and reste.startswith(morceaux[i][0]):
            t, a, b = morceaux[i]
            reste, x0, x1 = reste[len(t):], (a if x0 is None else min(x0, a)), (b if x1 is None else max(x1, b))
            i += 1
        if reste or x0 is None:
            return morceaux
        res.append((mot, x0, x1))
    return res if i == len(morceaux) else morceaux


def jusqu_au_bord(mots, x0, x1, largeur):
    """Un texte coupé au bord de l'image : la boîte de la ligne va jusqu'au bord (le reste de la lettre coupée s'y
    trouve), mais cette lettre n'est pas lue, et le premier mot lu commence un peu plus loin. Apple Vision rend ce mot
    depuis le bord : on fait de même, tant qu'il manque moins d'une lettre du mot. Pareil à droite."""
    if not mots:
        return mots
    bord = 0.004 * largeur  # le bord, pour le contrôle des textes (lib/controle.mjs)
    t, a, b = mots[0]
    if x0 <= bord and 0 < a - x0 < (b - a) / max(1, len(t)):
        mots[0] = (t, x0, b)
    t, a, b = mots[-1]
    if x1 >= largeur - bord and 0 < x1 - b < (b - a) / max(1, len(t)):
        mots[-1] = (t, a, x1)
    return mots


def lire_texte(chemin_image):
    """Les lignes de texte d'une image : [{t, confiance, x, y, l, h, mots: [{t, x, y, l, h}]}] (comme controle.py)."""
    img = lire_image(chemin_image)
    if img is None:
        return []
    H, W = img.shape[:2]
    r = ocr()(img, use_cls=False, return_word_box=True)
    if r.boxes is None or not len(r.boxes):
        return []
    mots_lignes = r.word_results if r.word_results and len(r.word_results) == len(r.boxes) else [()] * len(r.boxes)
    lignes = []
    for b, t, sc, mots in zip(r.boxes, r.txts, r.scores, mots_lignes):
        b = np.asarray(b, np.float32)
        x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 0].max(), b[:, 1].max()
        morceaux = []
        for mot in mots or ():
            texte, _, mb = mot
            mb = np.asarray(mb, np.float32)
            if not str(texte).strip():
                continue
            morceaux.append((str(texte), float(mb[:, 0].min()), float(mb[:, 0].max())))
        m = [{"t": texte, "x": round(float(mx0 / W), 4), "y": round(float(y0 / H), 4), "l": round(float((mx1 - mx0) / W), 4), "h": round(float((y1 - y0) / H), 4)}
             for texte, mx0, mx1 in jusqu_au_bord(mots_de_la_ligne(t, morceaux), float(x0), float(x1), W)]
        lignes.append({"t": str(t), "confiance": round(float(sc), 2), "x": round(float(x0 / W), 4), "y": round(float(y0 / H), 4),
                       "l": round(float((x1 - x0) / W), 4), "h": round(float((y1 - y0) / H), 4), "mots": m})
    return lignes


def boites_texte(rgb, hauteur_min=0.0):
    """Où est le texte (sans le lire) : [[x0, y0, x1, y1]] en pixels, les lignes d'au moins hauteur_min de l'image."""
    import cv2
    H = rgb.shape[0]
    r = ocr()(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), use_det=True, use_cls=False, use_rec=False)
    res = []
    for b in r.boxes if r.boxes is not None else []:
        b = np.asarray(b, np.float32)
        x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 0].max(), b[:, 1].max()
        if (y1 - y0) / H >= hauteur_min:
            res.append([int(x0), int(y0), int(np.ceil(x1)), int(np.ceil(y1))])
    return res


def correcteur():
    """Le correcteur d'orthographe de Windows (français, sinon anglais) : dit si un mot existe ; None s'il manque."""
    try:
        import comtypes
        from ctypes import POINTER, c_int, c_wchar_p
        from comtypes import COMMETHOD, GUID, HRESULT, IUnknown

        class ISpellingError(IUnknown):
            _iid_ = GUID("{B7C82D61-FBE8-4B47-9B27-6C0D2E0DE0A3}")
            _methods_ = []

        class IEnumSpellingError(IUnknown):
            _iid_ = GUID("{803E3BD4-2828-4410-8290-418D1D73C762}")
            _methods_ = [COMMETHOD([], HRESULT, "Next", (["out"], POINTER(POINTER(ISpellingError)), "value"))]

        class ISpellChecker(IUnknown):
            _iid_ = GUID("{B6FD0B71-E2BC-4653-8D05-F197E412770B}")
            _methods_ = [
                COMMETHOD(["propget"], HRESULT, "LanguageTag", (["out", "retval"], POINTER(c_wchar_p), "value")),
                COMMETHOD([], HRESULT, "Check", (["in"], c_wchar_p, "text"), (["out", "retval"], POINTER(POINTER(IEnumSpellingError)), "value")),
            ]

        class ISpellCheckerFactory(IUnknown):
            _iid_ = GUID("{8E018A9D-2415-4677-BF08-794EA61F94BB}")
            _methods_ = [
                COMMETHOD(["propget"], HRESULT, "SupportedLanguages", (["out", "retval"], POINTER(POINTER(IUnknown)), "value")),
                COMMETHOD([], HRESULT, "IsSupported", (["in"], c_wchar_p, "languageTag"), (["out", "retval"], POINTER(c_int), "value")),
                COMMETHOD([], HRESULT, "CreateSpellChecker", (["in"], c_wchar_p, "languageTag"), (["out", "retval"], POINTER(POINTER(ISpellChecker)), "value")),
            ]

        comtypes.CoInitialize()
        usine = comtypes.CoCreateInstance(GUID("{7AB36653-1796-484B-BDFA-E74F1DB7C1DC}"), interface=ISpellCheckerFactory)
        correcteurs = [usine.CreateSpellChecker(l) for l in ("fr-FR", "en-US") if usine.IsSupported(l)]
    except Exception:  # noqa: BLE001 (pas sous Windows, comtypes absent, aucun dictionnaire)
        return None
    if not correcteurs:
        return None
    memo = {}

    def connu(mot):
        m = mot.lower()
        if m not in memo:
            ok = False
            for c in correcteurs:
                try:
                    if not c.Check(m).Next():
                        ok = True
                        break
                except Exception:  # noqa: BLE001
                    continue
            memo[m] = ok
        return memo[m]

    return connu


# ——— ce qui marche ici ———
def etat():
    import onnxruntime as ort
    modeles = {cle: present(cle) for cle in table()["modeles"]}
    r = {"version": VERSION, "onnxruntime": ort.__version__, "carte_nvidia": carte_nvidia(), "modeles": modeles}
    r["detourage_fin"] = bool(r["carte_nvidia"] and modeles.get("detourage"))
    r["correcteur"] = correcteur() is not None
    try:
        etiquettes_calculees()
        r["etiquettes"] = True
    except (OSError, SystemExit, KeyError, ValueError):
        r["etiquettes"] = False
    return r


def protection(dossier):
    """Repères sur les images choisies. Reconnaissance du texte sur une image sur deux."""
    import cv2
    fichiers = sorted(f for f in os.listdir(dossier) if f.endswith(".jpg"))
    images, incomplet = [], False
    try:
        cascade = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, "haarcascade_russian_plate_number.xml"))
        if cascade.empty():
            cascade = None
    except (AttributeError, cv2.error, OSError):
        cascade = None
    for i, nom in enumerate(fichiers):
        chemin_image = os.path.join(dossier, nom)
        img = lire_image(chemin_image)
        image = {"fichier": nom, "lignes": [], "plaques": [], "visages": []}
        if img is not None:
            h, l = img.shape[:2]
            image["visages"] = visages(img)
            if cascade is not None:
                gris = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                for x, y, w, b in cascade.detectMultiScale(gris, 1.12, 4, minSize=(40, 12)):
                    image["plaques"].append(boite(x / l, y / h, w / l, b / h, .6))
            if i % 2 == 0 and not incomplet:
                try:
                    image["lignes"] = [{k: ligne[k] for k in ("x", "y", "l", "h", "t")} for ligne in lire_texte(chemin_image)]
                except Exception:
                    incomplet = True
        images.append(image)
        progres(i + 1, len(fichiers))
    return {"images": images, "ocr_incomplet": incomplet, "plaques": cascade is not None}


def main():
    a = sys.argv[1:]
    if a[:1] == ["version"]:
        print(VERSION)
        return
    if a[:1] == ["etat"]:
        print(json.dumps(etat()))
        return
    if len(a) >= 2 and a[0] in ("cadrage", "etiquettes", "preparer-etiquettes", "protection"):
        r = {"cadrage": cadrage, "protection": protection, "etiquettes": etiquettes, "preparer-etiquettes": preparer_etiquettes}[a[0]](a[1])
        sys.stdout.write(json.dumps(r))
        sys.stdout.flush()
        return
    sys.stderr.write("usage : vision_pc.py cadrage|etiquettes <dossier d'images> | version | etat\n")
    sys.exit(2)


if __name__ == "__main__":
    main()
