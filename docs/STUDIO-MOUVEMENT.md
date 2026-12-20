# Studio mouvement

Ouvre un projet, puis **Outils → Réalisation → Studio mouvement**. Même avec une timeline vide, tu peux créer un court film, le revoir avec son mix et placer ses plans dans une nouvelle vidéo. Sur une vidéo déjà montée, tu peux essayer un titre ou un effet sur tes images.

## Premier essai avec Équinoxe

1. Dans **Bibliothèque → Films à personnaliser**, choisis **Équinoxe**, puis **Ouvrir l’exemple**. La flèche de retour permet de retrouver le découpage précédent.
2. Choisis le plan 7, **La sonde Équinoxe**. Dans **Contenu**, change l’élément suivi. Dans **Caméra**, fais varier le mouvement et le zoom. Le repère reste fixé à la pièce choisie.
3. Dans **Format et son**, essaie le portrait, puis **Écouter le mix**. Les légendes et le cadrage s’adaptent au format.
4. Clique sur **Brouillon du film**. Dans **Relecture**, regarde les **Temps forts**, puis le film à vitesse normale. Retourne dans **Plans** pour retoucher une scène.
5. Clique sur **Calculer le film**. Choisis **Garder une copie** pour retrouver le MP4 dans le dossier `exports` du projet, ou **Poser sur une nouvelle vidéo** pour reprendre les coupes dans Dérush.

![Les neuf temps forts du court film Équinoxe](images/mouvement-equinoxe.jpg)

**Équinoxe** dure 30 secondes à 24 images par seconde. La maquette de la sonde comprend 64 pièces. Le graphique compte les triangles de chaque matière. Les deux autres exemples durent 12 secondes à 30 images par seconde. **Carnet de voyage** propose une ouverture en trois plans. **Fiche produit** enchaîne quatre plans de présentation.

![Le plan de la sonde et son repère sur l’antenne dans la fenêtre de Dérush](images/mouvement-sonde.png)

## Choisir un plan

Dans **Plans**, utilise **＋ Ajouter un plan** ou **Changer**. Fais glisser les vignettes dans le ruban ou utilise les flèches. **Dupliquer** conserve tous les réglages. **Garder ce modèle** ajoute le plan aux modèles du projet, disponibles pour ses autres vidéos. Tu peux conserver jusqu’à 32 modèles.

| Scène | Geste à essayer | Calque transparent |
| --- | --- | --- |
| Traversée | Accompagner une cabine dans les montagnes en travelling, puis passer en caméra fixe. | |
| Vue éclatée | Révéler les pièces d’une optique ou d’un objet GLB et nommer celle qui t’intéresse. | |
| Hologramme | Balayer un volume de points avec un faisceau lumineux. Accepte un GLB ou un PLY. | Oui |
| Impact laser | Accorder la rencontre des faisceaux et la projection des particules avec le son. | Oui |
| Chiffres en mouvement | Saisir de 2 à 7 lignes comme `Lundi 125` et `Mardi -12,5`. Ajouter l’unité en sous-titre. | |
| Pas à pas | Présenter de 2 à 4 étapes, une par ligne. | |
| Logo animé | Choisir le symbole fourni ou charger ton PNG avec transparence. | Oui |
| Titre cinétique | Donner de l’élan à une phrase courte. | Oui |
| Nom et fonction | Identifier la personne qui parle en gardant son visage visible. | Oui |

Si tu as relevé les couleurs d’une **Vidéo de référence** dans Réalisation, les pastilles de **Contenu** permettent de les reprendre. La **graine** fixe le décor du film. Pour renouveler les particules d’un seul plan, change sa **Variation du dessin**. Sur une machine lente, essaie **Dessin allégé**.

### Régler l’image et le son

- Prépare de 1 à 16 plans de 1 à 20 secondes chacun. Un découpage peut durer jusqu’à 90 secondes.
- Choisis **Paysage 16:9**, **Portrait 9:16** ou **Carré 1:1**, à 24, 25, 30, 50 ou 60 images par seconde. Le petit côté du fichier mesure 720, 1 080 ou 2 160 pixels. En paysage, 2 160 donne 3 840 × 2 160.
- Dans **Rythme**, l’**Accent** indique l’instant du geste principal et de son bruitage. **Fin sur le temps** ajuste la durée du plan. **Accent sur le temps** déplace le geste vers un battement. Le ralenti rejoint le rythme initial sans décaler les plans suivants.
- Dans **Format et son**, choisis une composition et son tempo de 50 à 200 battements par minute. La musique et le volume de l’accent de chaque plan se règlent séparément. **Sans musique** garde les bruitages. **Couper tous les sons** donne une vidéo muette.
- Dans le viseur, **Lire** joue le plan à sa place dans le mix. **Accent** montre son temps fort. Le mix stéréo est calculé localement à 48 kHz. Les positions des sons proviennent des mêmes numéros d’image que les gestes.

## Essayer un calque sur ton montage

1. Place la tête de lecture à l’endroit voulu et ouvre le studio. Garde le format et la cadence de la vidéo ouverte.
2. Dans **Plans**, choisis par exemple **Nom et fonction**. Saisis les deux lignes, ajuste la durée, puis clique sur **Calque transparent**.
3. Dans **Relecture**, clique sur **Superposer au montage**. Le début en secondes est modifiable. Si le calque dépasse la fin depuis la tête de lecture, le studio propose le dernier départ possible.
4. **Voir sur mes images** calcule l’extrait avec le moteur de Dérush et le son du montage. Contrôle le visage, les sous-titres et le contraste. Un autre départ demande un nouvel aperçu. Tu peux encore annuler.
5. **Créer la copie** place le calque dans la piste des effets d’une nouvelle vidéo. Le montage initial reste intact. Pour un autre logiciel, **Garder une copie** fournit un MOV ProRes 4444 transparent et muet.

## Revoir et corriger

| Commande | Résultat |
| --- | --- |
| Essai · 3 s | Les trois premières secondes du plan sélectionné, ou tout le plan s’il est plus court. |
| Ce plan | Une prise à la définition choisie, avec l’extrait correspondant du mix. |
| Brouillon du film | Le film entier à taille réduite, avec le son. |
| Calculer le film | Le film entier à la définition choisie, prêt pour la timeline. |

Dans **Relecture**, les **Neuf vues** vont de la première à la dernière image. Avec plusieurs plans, **Temps forts** montre un instant par plan. Clique sur une vignette, affine avec **−1** et **+1**, puis écris ce que tu vois et la correction envisagée. **Noter ici** fixe la note à l’image. **Réglé** et **Rouvrir** permettent de suivre les retouches. Le compteur affiche les minutes, les secondes et le numéro d’image dans la seconde. À 24 images par seconde, `0:01.12` correspond à une seconde et demie.

Le suivi indique quel plan est en cours de calcul, puis l’assemblage et la relecture. Tu peux fermer **Réalisation** pendant ce travail en laissant Dérush ouvert. Rouvre le studio sur la même vidéo pour retrouver le suivi ou le résultat terminé. **Arrêter** interrompt le travail. Les prises déjà terminées restent disponibles pour le prochain essai.

Après une retouche, **Comparer** permet de revoir deux versions disponibles côte à côte. Le son vient de la version sélectionnée. Le cache réutilise les prises compatibles et vérifie leur contenu. Un changement de musique seul conserve les images. Pour libérer de l’espace, **Format et son → Vider le cache du studio** retire les prises de calcul.

Dérush vérifie le décodage et les horodatages de chaque image, la durée du son et les caractéristiques du fichier. Il signale les passages à examiner, par exemple un texte petit sur un écran de 390 pixels. Une pause intentionnelle ou un fondu peut aussi déclencher une remarque. Regarde et écoute le film en entier pour apprécier le mouvement et les raccords.

## Garder un résultat et le reprendre

- **Enregistrer** conserve le découpage de cette vidéo sur cet ordinateur. Chaque calcul enregistre d’abord les réglages. Les prévisualisations et leurs notes restent disponibles une heure au plus dans la session, pour les deux derniers films et les deux derniers plans calculés.
- **Garder une copie** crée un nouveau dossier dans `exports`. Il réunit le film ou le calque, `Planche.jpg`, `Temps-forts.jpg` s’il y a plusieurs plans, `Relecture.json` avec les notes et `Decoupage.json`.
- **Exporter HyperFrames** ajoute `index.html`, les prises vidéo séparées et le mix WAV s’il existe. Ouvre cette composition avec le moteur HyperFrames pour remplacer une prise ou le son. Les textes et les matières 3D se modifient dans le studio avant de recalculer la prise.
- **Poser sur une nouvelle vidéo → Créer la vidéo** ajoute un média par plan, un marqueur par accent et, si le film est sonore, une seule piste WAV. Déplacer une coupe ensuite dans la timeline laisse le mix en place. Pour recaler toute la musique, change l’ordre ou la durée dans le studio puis recalcule le film. La définition d’export de la timeline se choisit dans Dérush.
- **Brief → Exporter le JSON** conserve les réglages et le texte du brief. Les fichiers d’origine devront être chargés de nouveau si tu changes de projet.

### Reprendre un film sur une autre machine

Dans **Brief**, si le découpage utilise une maquette, un nuage de points ou un logo, choisis **Exporter avec les pièces**. Le fichier `Decoupage-complet.json` inclut les objets du dessin et les logos réencodés, jusqu’à 24 Mo au total. Il contient aussi les textes du brief. Vérifie-les avant de le partager. Un même objet utilisé dans plusieurs plans n’y figure qu’une fois.

Les découpages et les messages enregistrés vont dans un dossier neuf sous `exports` dans le projet. Le bouton **Afficher le fichier** le retrouve sur ton ordinateur.

Sur l’autre ordinateur, ouvre un projet, puis **Studio mouvement → Brief → Ouvrir un JSON**. Choisis ce fichier, vérifie le résultat et clique sur **Enregistrer**. Le studio permet de déplacer la caméra, modifier les textes, changer le mix et recalculer le film. Les rushes du montage, les exports MP4 et les notes de relecture restent séparés de cette copie.

## Donner une direction au monteur

**Brief** regroupe le tableau des plans et cinq questions. Essaie par exemple ces réponses pour une ouverture de vlog.

| Champ | Exemple |
| --- | --- |
| Histoire | Une cabine quitte la vallée. Le nom du lieu apparaît au-dessus des sapins. |
| Sensation | On glisse au-dessus du vide, puis on ralentit au passage d’un pylône. |
| Image | Lumière orange en contre-jour. Le premier repère suit la cabine. |
| Limites | Douze secondes en portrait. Laisser la voix du vlog commencer seule. |
| Vérification | Sur un téléphone, le lieu doit se lire avant la première coupe. |

**Préparer le message** rassemble le brief, les plans, les repères sonores et les premiers points à corriger. Tu peux modifier le texte, l’enregistrer ou l’ajouter au brouillon du monteur avant de l’envoyer toi-même.

La fabrication et les contrôles techniques se font en local. Deux boutons font appel à l’IA sur demande et peuvent consommer ton forfait.

- **Demander des idées à l’IA** transmet le brief, le format, la cadence et les choix du studio. Le studio présente jusqu’à trois propositions. Tu choisis celle à essayer.
- **Demander un avis sur la planche** transmet le brief et les neuf vues du rendu avec leurs instants. L’IA peut indiquer trois corrections visuelles. Elle ne reçoit ni la bande-son ni l’extrait d’essai du calque posé sur ton montage.

## Préparer des fichiers

Chaque fichier importé est limité à 5 Mo. Les scènes 3D utilisent Three.js dans le moteur de rendu de Dérush. Le viseur 3D demande un navigateur avec WebGL. Si le moteur manque, vérifie **Réglages → Fabriquer la vidéo**. Sur un ordinateur sans moteur 3D, un nouveau découpage commence par un titre animé. Les exemples sont prêts à l’emploi sans installer Blender.

| Format | Préparation |
| --- | --- |
| PNG | Jusqu’à 4 096 pixels par côté et 9 millions de pixels au total. Dérush garde la transparence et ramène le grand côté à 2 048 pixels au maximum. |
| GLB | glTF 2.0 avec géométrie intégrée et triangles statiques. Jusqu’à 128 pièces, 250 000 sommets et 200 000 triangles. Donne un nom aux objets et une couleur aux matières. Exporte sans textures, squelette, animation, compression ou ressource externe. |
| PLY | De 1 à 100 000 points en texte ou en binaire petit-boutiste. Les coordonnées x, y, z viennent avec des couleurs facultatives RGB ou des composantes de couleur constante. L’effet dessine les centres des points. Les ellipsoïdes d’un relevé gaussien complet ne sont pas reproduits. |

## Reproduire les essais

Le [script de la sonde](exemples-mouvement/sonde.py) construit sa géométrie dans Blender. Pour créer un GLB séparé, choisis un nom de sortie libre depuis la racine du dépôt.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P docs/exemples-mouvement/sonde.py -- sonde.glb
```

Dans un dossier de montage préparé par Dérush, le gabarit `plateau` permet de partir d’une scène et de vérifier plusieurs instants. [Les commandes de la toile](../competences/animation-illustree/SKILL.md#reprendre-un-plan-du-studio-mouvement) décrivent ce parcours.

Depuis la racine du dépôt, ces essais utilisent des données de test et un projet temporaire.

```sh
node outils/essai-studio-mouvement.mjs
node outils/essai-studio-mouvement.mjs --rendu --interface
```

Le premier contrôle les données, le mix et les réponses simulées de l’IA. Le second demande FFmpeg, FFprobe et un navigateur compatible. Pour inclure les plans en relief et les comparaisons du calque avec l’export natif, indique le dossier du moteur de rendu installé dans `DERUSH_ESSAI_MOTEUR`. Pour essayer la 3D seule, `DERUSH_TOILE_LIBS` peut désigner son dossier `node_modules`.

[Consulter les vingt références du studio et les apports du cours](SOURCES-MOUVEMENT.md)
