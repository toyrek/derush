"""Masques sur un extrait muet préparé par Dérush, jamais sur une adresse du projet."""
import json
import os
import sys
import cv2
import numpy as np
import vision_pc as vision

cv2.setNumThreads(3)


class Objet:
    """SAM 2.1 par image. Entre les repères, on conserve le masque du meuble fixe
    ou on le déplace avec les points visibles. Ce n'est pas le prédicteur vidéo de Meta."""

    def __init__(self, dossier):
        import onnxruntime as ort
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        options.log_severity_level = 3

        def session(nom):
            return ort.InferenceSession(os.path.join(dossier, nom + ".onnx"), options, providers=vision.fournisseurs())
        self.vision = session("vision_encoder")
        self.decodage = session("prompt_encoder_mask_decoder")

    def isoler(self, image, boite, points=()):
        h, w = image.shape[:2]
        rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        x = cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255
        x = np.ascontiguousarray(((x - vision.MOYENNE) / vision.ECART).transpose(2, 0, 1)[None], dtype=np.float32)
        sorties = self.vision.run(None, {"pixel_values": x})
        entrees = {"image_embeddings." + str(i): v for i, v in enumerate(sorties)}
        echelle = np.array([1024/w, 1024/h, 1024/w, 1024/h], np.float32)
        entrees["input_boxes"] = (np.array(boite, np.float32) * echelle)[None, None]
        entrees["input_points"] = np.array([[p[0]*1024, p[1]*1024] for p in points], np.float32).reshape(1, 1, -1, 2)
        entrees["input_labels"] = np.array([p[2] for p in points], np.int64).reshape(1, 1, -1)
        scores, masques, _ = self.decodage.run(None, entrees)
        # Rejeter une disparition et une sélection qui déborde largement sur le décor.
        boite_pleine = rectangle(boite, w, h, 0)
        aire = max(1, cv2.countNonZero(boite_pleine))
        candidats = []
        for score, masque in zip(scores[0, 0], masques[0, 0]):
            logits = cv2.resize(masque, (w, h), interpolation=cv2.INTER_LINEAR)
            interieur = (logits > 0) & (boite_pleine > 0)
            n = np.count_nonzero(interieur)
            if n < max(9, aire * .012):
                continue
            debord = 1 - n / max(1, np.count_nonzero(logits > 0))
            if debord < .42:
                candidats.append((float(score) - .8 * debord, logits))
        if not candidats:
            raise ValueError("objet_perdu")
        meilleur = max(candidats, key=lambda a: a[0])[1]
        bord = rectangle(boite, w, h, max(2, int(w*.006))) > 0
        return (np.clip(meilleur*.32 + .5, 0, 1) * bord).astype(np.float32)


def rectangle(boite, largeur, hauteur, marge):
    a, b, c, d = [int(round(v)) for v in boite]
    m = np.zeros((hauteur, largeur), np.uint8)
    cv2.rectangle(m, (a-marge, b-marge), (c+marge, d+marge), 255, -1)
    return m


def zone(z, w, h):
    return np.array([z["x"]*w, z["y"]*h, (z["x"]+z["w"])*w, (z["y"]+z["h"])*h], np.float32)


def remplir_decor(dossier, modele, cadre):
    """Un seul passage de LaMa pour un objet immobile sur trépied.
    Une texture unique évite le fourmillement d'un remplissage par image."""
    import onnxruntime as ort
    prise = vision.lire_image(os.path.join(dossier, "depart.png"))
    h, w = prise.shape[:2]
    x, y, droite, bas = np.rint(zone(cadre, w, h)).astype(int)
    if droite-x < 4 or bas-y < 4 or min(x, y, w-droite, h-bas) < 3:
        raise ValueError("cadre")
    # Compléter le contexte jusqu'au carré, même dans une image verticale.
    cote = max(droite-x, bas-y)
    marge = min(320, max(64, round(cote*.5)))
    xx, yy = max(0, x-marge), max(0, y-marge)
    hh, ll = min(h, bas+marge)-yy, min(w, droite+marge)-xx
    image = prise[yy:yy+hh, xx:xx+ll]
    masque = np.zeros((hh, ll), np.uint8)
    masque[y-yy:bas-yy, x-xx:droite-xx] = 255
    taille = max(hh, ll)
    haut, gauche = (taille-hh)//2, (taille-ll)//2
    bord = (haut, taille-hh-haut, gauche, taille-ll-gauche)
    couleurs = cv2.copyMakeBorder(image, *bord, cv2.BORDER_REPLICATE)
    trou = cv2.copyMakeBorder(masque, *bord, cv2.BORDER_CONSTANT)
    pixels = cv2.resize(couleurs, (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32)
    entree = pixels.transpose(2, 0, 1)[None] / 255
    cible = (cv2.resize(trou, (512, 512), interpolation=cv2.INTER_AREA) > 0).astype(np.float32)[None, None]
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.log_severity_level = 3
    session = ort.InferenceSession(modele, options, providers=["CPUExecutionProvider"])
    sortie = session.run(None, {"image": entree, "mask": cible})[0][0].transpose(1, 2, 0)
    valeurs = cv2.resize(np.clip(sortie, 0, 255).astype(np.uint8), (taille, taille), interpolation=cv2.INTER_CUBIC)
    couleur = valeurs[haut:haut+hh, gauche:gauche+ll]
    alpha = cv2.GaussianBlur(cv2.dilate(masque, np.ones((5, 5), np.uint8)), (0, 0), 1.5)
    rendu = np.zeros((h, w, 4), np.uint8)
    rendu[yy:yy+hh, xx:xx+ll, :3] = couleur
    rendu[yy:yy+hh, xx:xx+ll, 3] = alpha
    valide, png = cv2.imencode(".png", rendu, [cv2.IMWRITE_PNG_COMPRESSION, 2])
    if not valide:
        raise ValueError("ecriture")
    with open(os.path.join(dossier, "morceau.png"), "xb") as f:
        f.write(png)


def recaler(avant, apres, masque):
    """Contrôle aller-retour et consensus sur une similitude. Arrêt si le suivi est douteux."""
    pts = cv2.goodFeaturesToTrack(avant, maxCorners=140, qualityLevel=.007, minDistance=4,
                                  mask=(masque > .5).astype(np.uint8)*255, blockSize=5)
    if pts is None or len(pts) < 5:
        raise ValueError("suivi_perdu")
    def flux(a, b, p):
        return cv2.calcOpticalFlowPyrLK(a, b, p, None, winSize=(23, 23), maxLevel=3)
    vus, valides, _ = flux(avant, apres, pts)
    retour, retours, _ = flux(apres, avant, vus)
    utile = (valides[:, 0] == 1) & (retours[:, 0] == 1) & (np.linalg.norm(retour-pts, axis=2)[:, 0] < 1.3)
    if utile.sum() < max(4, len(pts)*.45):
        raise ValueError("suivi_perdu")
    mat, bons = cv2.estimateAffinePartial2D(pts[utile], vus[utile], method=cv2.RANSAC, ransacReprojThreshold=2.2)
    if mat is None or bons.sum() < max(4, utile.sum()*.6) or not .88 <= np.linalg.norm(mat[0, :2]) <= 1.13:
        raise ValueError("suivi_perdu")
    return mat


def fabriquer(dossier, sam, options):
    video = cv2.VideoCapture(os.path.join(dossier, "lecture.mp4"))
    if not video.isOpened():
        raise ValueError("lecture")
    nombre = options["images"]
    objet = Objet(sam) if options["objet"] == "sam" else None
    personne = options["personne"]
    graphique = options["objet"] == "forme"
    suivi = options["suivi"]
    cache = options["cache"]
    cadre = options.get("zone")
    precedent = humain_avant = masque = reference = None
    cumul = np.eye(3)
    for i in range(nombre):
        disponible, bgr = video.read()
        if not disponible:
            raise ValueError("lecture")
        h, w = bgr.shape[:2]
        gris = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        if i == 0:
            reference = np.zeros((h, w), np.float32)
            if objet or graphique or cache:
                boite = zone(cadre, w, h)
                if objet:
                    temoin = vision.lire_image(os.path.join(dossier, "temoin.png")) if options.get("temoin") else bgr
                    reference = objet.isoler(temoin, boite, options.get("points", []))
                elif options.get("polygone"):
                    points = np.rint(np.array(options["polygone"])*[w, h]).astype(np.int32)
                    cv2.fillPoly(reference, [points], 1)
                else:
                    reference = rectangle(boite, w, h, 0).astype(np.float32)/255
            masque = reference
        elif suivi:
            mat = recaler(precedent, gris, masque)
            cumul = np.vstack((mat, [0, 0, 1])) @ cumul
            masque = cv2.warpAffine(reference, cumul[:2], (w, h))
            if masque.sum() < reference.sum() * .28:
                raise ValueError("suivi_perdu")
        precedent = gris
        final = masque
        if personne:
            humain = vision.masque_personne_bgr(bgr)
            if humain_avant is not None:
                # Ne lisser que les pixels stables pour éviter la traînée des mains.
                proche = np.abs(humain-humain_avant) < .15
                humain = np.where(proche, humain*.72+humain_avant*.28, humain)
            humain_avant = humain
            final = np.maximum(masque, humain)
        if cache:
            rayon = max(4, int(w*.009))
            final = cv2.dilate((final > .05).astype(np.float32), np.ones((rayon*2+1, rayon*2+1), np.uint8))
        elif options["douceur"] > 0:
            final = cv2.GaussianBlur(final, (0, 0), options["douceur"]*w/1920)
        rep = np.rint(np.clip(final, 0, 1)*255).astype(np.uint8)
        valide, png = cv2.imencode(".png", rep, [cv2.IMWRITE_PNG_COMPRESSION, 2])
        if not valide:
            raise ValueError("lecture")
        with open(os.path.join(dossier, f"masque-{i:05d}.png"), "xb") as f:
            f.write(png)
        vision.progres(i+1, nombre)
    video.release()


if __name__ == "__main__":
    try:
        parametres = json.loads(sys.argv[3])
        if parametres.get("effacer"):
            remplir_decor(sys.argv[1], sys.argv[2], parametres["zone"])
        else:
            fabriquer(sys.argv[1], sys.argv[2], parametres)
    except ValueError as erreur:
        if str(erreur) in ("suivi_perdu", "objet_perdu", "lecture"):
            sys.exit(str(erreur))
        raise
