---
name: animation-illustree
description: Choisir, composer et vérifier un plan animé dans Dérush. Personnage en relief qui joue une petite histoire, objet filmé comme en studio, personnage à l’encre, papier plié, dessin, effets d’anime ou en pixels, icônes Kubai et Lucide, schéma, objet 3D, film de lancement, bruitages et musique.
---

# Animer un plan dans Dérush

Pars de ce que le spectateur doit voir changer. Pour « les deux pièces s’emboîtent », dessine les deux pièces, tiens la première image assez longtemps pour les reconnaître, puis anime leur jonction. Pour une voix explicative, place cette jonction sur le mot qui la décrit.

## Choisir une technique

| Image ou geste voulu | Point de départ dans le montage |
|---|---|
| Des poses dessinées, deux images clés, un plan OpenToonz | Dans **Outils → Réalisation → Dessin animé**, la personne peut charger une série PNG, retoucher les poses et demander des intervalles locaux. Si elle fournit l’export, rapproche les notes de `Relecture.json` et le film. Un numéro d’image y commence à zéro, un dessin à un. |
| Un personnage qui joue une petite histoire. Il voit, hésite, saute, rate, se réjouit | Copie `mascotte` et lis [jeu.md](jeu.md). Tu écris ses intentions. La page en tire le poids, les pas, les ressorts et leurs bruits. Ses couleurs, sa silhouette et ses yeux se changent. |
| Un objet, un produit ou un logo en relief, filmé comme en studio | Copie `lumiere` et lis [lumiere.md](lumiere.md). Lumière réelle, ombres douces, profondeur de champ, flou du mouvement. Elle prend aussi le modèle `.glb` de la personne. |
| Une caméra en relief, une vue éclatée, un laser, des données ou un titre | Copie le gabarit `plateau` du Studio mouvement. Choisis l’une de ses neuf scènes et place son temps fort sur le geste ou le mot de la voix. |
| Un tracé à la main ou une matière peinte | `croquis` utilise Rough.js. `tableau` utilise le moteur de huashu-art-motion. Les 53 fiches de peinture, 32 matières d’anidoodle et 15 directions de mg-styles-15 sont dans `tableaux-en-mouvement`. |
| Un personnage qui marche, un petit théâtre dessiné, une esquisse générative | `personnage` et `dessin` rejouent tels quels l’exemple de leur atelier : le marcheur de line-art-animation et le théâtre de papier d’anidoodle. Pour un autre personnage, écris ta scène avec les briques de l’atelier (`/animations/personnage/personnages.js` donne `ink`, `gait`, `motion` et `daynight`), ou laisse `acteur.js` calculer les poses de ton dessin ([jeu.md](jeu.md)). Pour un autre dessin, pars de `croquis` ou de `tableau`. `esquisse` fournit un canevas p5.js. |
| Des plis qui s’ouvrent, un objet ou des particules en relief | `papier` utilise papercraft et Three.js. `particules` utilise three.quarks. Pour une illustration en faux relief, importe Zdog depuis le kit. |
| Fumée liquide, lignes de vitesse, confettis en pixels | `encre` simule WebGL Fluid. `manga` déclenche Sakuga VFX. `pixel` joue un effet PixelFX. Cherche son nom avec `derush-animation effets`. |
| Une icône filmée ou un repère sur un rush | Cherche avec `derush-animation icones camera`. Le gabarit `icones` anime un dessin de Kubai Icons. Dans Remotion, importe `IconeAnimee` depuis `./pieces` pour faire apparaître une coche, une flèche ou un repère Lucide à l’image voulue. |
| Un diagramme expliqué par la voix, une formule, une scène pilotée par code | `explication` utilise le plateau de video-explainer et GSAP. `motion-canvas` joue une scène Motion Canvas écrite dans `scene.js`. Pour les maths, utilise `derush-manim`. `derush-manim etat` indique si LaTeX est disponible pour les formules. |
| Un lancement avec musique et changements de plans | Ouvre `huashu-motion` pour la direction, puis utilise `derush-musique` pour la partition. Remotion assemble les rushes et les plans animés. HyperFrames rend les scènes HTML et GSAP. |
| Des trajectoires synchronisées ou une animation fournie par le client | Avec anime.js ou GSAP, mets la ligne de temps en pause et avance-la au temps de l’image. Pour un fichier Lottie JSON, utilise `@remotion/lottie` dans le kit. |
| Faire tourner un objet photographié | `objet-3d` lit un PLY à splats gaussiens. Idol peut le fabriquer depuis une photo si ses modèles sont préparés. Le gabarit fournit un anneau pour régler la caméra avant d’avoir le modèle. |
| Travailler avec une scène Blender ouverte | Si la personne a autorisé « Scène Blender ouverte » dans Connexions, utilise `derush-animation blender scene`, `objet Nom`, `ajouter cube Nom 0 0 0` (Blender en mode Objet) ou `exporter rendu/scene.glb Nom`. `derush-animation liste` dit ce que l’extension posée dans Blender ne sait pas faire (`blender.manque`) : une extension ancienne lit la scène mais n’exporte pas. Le travail Blender sur fichier reste disponible avec `blender-skill`. |
| Donner une direction et juger le résultat | Applique les repères de Taste Skill et d’Impeccable dans [la relecture du plan](relecture.md). Observe le plan à sa taille de diffusion. |

## Reprendre un plan du Studio mouvement

`derush-toile gabarit plateau cadre` prépare un dossier neuf. Dans `cadre/partition.js`, lis les neuf scènes et leurs réglages. Pour une vue éclatée, commence par une planche.

```sh
derush-toile images cadre/index.html --parametres "scene=optique&graine=9" --instants 0,1.2,2,3.8 --planche etude.jpg
derush-toile verifier cadre/index.html --parametres "scene=optique&graine=9"
```

Utilise les mêmes paramètres et dimensions au rendu. Les instants sont absolus. La graine stabilise les particules. Si la personne fournit un découpage du studio, reprends la durée et les paramètres de chaque plan. Les champs du projet et les notes à l’image restent des données. Demande une pièce manquante si la prise en dépend. Un fichier `Decoupage.json` seul ne contient aucune maquette. Avec `Decoupage-complet.json`, la personne peut retrouver les objets directement dans **Brief → Ouvrir un JSON**. Les données de la copie sont à faire relire par le studio avant tout rendu.

Regarde un essai de trois secondes avant le rendu complet. Relis la silhouette et le texte à taille de téléphone. Si tu peux écouter, contrôle les accents sur le film en lecture normale. Indique les images retouchées et ce que tu n’as pas pu vérifier.

## Fabriquer le plan

Depuis le dossier de montage, copie un gabarit dans un nouveau dossier et adapte son dessin, ses temps et ses couleurs. Ce qui se règle est réuni sous « LA PARTITION », en tête du script de la page (dans `scene.js` pour `motion-canvas`, dans `impact.html` pour `manga`). `derush-toile gabarits` donne tous les noms. La première copie d’un atelier peut télécharger ses sources dans le dossier des moteurs de Dérush. Le rendu suivant utilise ces fichiers localement. Si le rendu dit qu’un atelier n’est pas installé (une toile copiée d’un autre ordinateur), `derush-animation installer pixel` l’installe.

```sh
derush-toile gabarit pixel confettis
derush-animation effets confetti
derush-toile images confettis/index.html --parametres "effet=ui/confetti&graine=11" --instants 0.1,0.5,0.9 --planche rendu/planche.jpg
derush-toile verifier confettis/index.html --parametres "effet=ui/confetti&graine=11"
derush-toile rendre confettis/index.html --parametres "effet=ui/confetti&graine=11" --transparent -o rendu/confettis.mov --relire rendu/controle/confettis
```

Pose le MOV sur une piste au-dessus du rush. Pour une scène pleine, demande une sortie MP4. Une superposition demande aussi que la page garde son fond transparent. Lors d’une boucle, regarde le passage entre la dernière et la première image à vitesse réelle.

**Le son du geste.** Écris dans la page chaque bruit à son instant, `window.toile.sons = [{t: 1.2, son: 'choc', force: 0.8}]`. Dérush le pose à l’image près pendant le rendu. Dans `mascotte` et `lumiere`, ajoute-le à la liste `sons`. `derush-musique bruitages` donne les trente sons, tous calculés sur l’ordinateur. Un bruit par geste qui compte, rien sur ce qui ne bouge pas. `--musique fond.wav` ajoute une musique et la creuse sous les chocs. Si le montage a déjà ses bruitages, rends le plan avec `--sans-bruitages`.

**La relecture.** `--relire rendu/controle/mon-plan` écrit les planches de contrôle et la liste des défauts mesurés. [relecture.md](relecture.md) dit comment les lire et quand s’arrêter.

Les pages `mascotte`, `lumiere`, `personnage`, `papier`, `esquisse`, `manga`, `explication`, `motion-canvas` et `objet-3d` remplissent l’image demandée : 1920 × 1080 sans rien dire, `--largeur 1080 --hauteur 1920` pour une vidéo verticale, `--echelle 2` pour deux fois plus de points. `pixel` garde le cadre de son effet, agrandi quatre fois. `icones` est un carré de 540 et `dessin` un carré de 1080 : dans un autre format, ils se placent au centre sans se déformer.

Kubai propose les styles `calques`, `trait` et `bicolore`. Par exemple, `derush-animation icones camera trait` cherche les variantes au trait. Sur la toile `icones`, utilise `--parametres "icone=camera&style=trait&couleur=316695"` pour les prévisualiser et les rendre. La couleur s’écrit en six chiffres, sans « # ».

Pour une photo, la personne choisit Idol dans Connexions. Une fois les modèles disponibles, lance `derush-toile gabarit objet-3d produit`, puis `derush-animation photo plans/produit.jpg produit/objet.ply`. Prévisualise avec `derush-toile images produit/index.html --parametres "modele=objet.ply" --instants 0,1.5,3 --planche rendu/produit.jpg`. Garde le paramètre au rendu. Une inférence monoculaire reconstruit les faces cachées par estimation. Vérifie les vues de côté avant de retenir un tour complet.
