# Faire jouer un personnage

Un personnage vit quand on devine ce qu’il veut avant qu’il bouge. Cette fiche donne l’ordre du travail, les nombres de départ et le vocabulaire de la page `mascotte`. Les nombres valent aussi pour un dessin, ou pour un objet à qui l’on prête une intention. Les sources sont dans [SOURCE.md](SOURCE.md).

## Six lignes avant la première image

1. **Le film.** Qui veut quoi, ce qui l’en empêche, ce qui a changé à la fin. Une phrase.
2. **Le héros.** Sa taille, sa matière, son poids (`leger`, `moyen` ou `lourd`), ce qui le rend reconnaissable en ombre chinoise.
3. **L’horloge.** La liste des instants qui comptent : le regard, l’élan, le contact, le déclic. L’image, la caméra et le son lisent les mêmes.
4. **Les poses.** Trois à six pour tout le film. Entre deux poses, il se prépare ou il retombe.
5. **La lumière.** Voir [lumiere.md](lumiere.md).
6. **Ce qu’on ne veut pas voir.** Un texte, une couleur, un logo.

Si la demande laisse le choix, propose dans ton plan la chute la plus simple à comprendre sans le son.

## Les nombres de départ

| Ce qu’on veut sentir | Réglage |
|---|---|
| Il pense avant d’agir | Les yeux partent quatre à huit images avant le corps |
| Il va faire quelque chose | Un petit geste dans l’autre sens d’abord, puis l’action, puis le retour |
| On lit la pose | Tenue douze images au moins, bras dégagés du corps |
| Il est léger | Élan 0,22 s, en l’air 0,62 s, écrasé à 0,86 de sa hauteur |
| Il est lourd | Élan 0,46 s, en l’air 0,42 s, écrasé à 0,68, et un petit choc de caméra au contact |
| Il est souple | Ce qu’il perd en hauteur, il le gagne en largeur : son volume ne change pas |
| Il a des cheveux, des oreilles, une queue | Ils arrivent quatre à six images après la tête et la dépassent un peu |
| Il a du ressort | Un dépassement de 16 % pour un personnage, de 5 % pour un objet, aucun pour un texte |
| Il est vraiment là | Un pied posé ne glisse pas. Pour se tourner, il fait des petits pas |
| Il attend | Il respire, à peine, et il cligne : la paupière tombe en deux images et remonte en cinq |

Les fonctions sont dans `toile.js`, copié avec chaque page de départ : `poses` (des intentions reliées par des ressorts), `ressortDe({duree, rebond})`, `saut(t, {debut, haut, poids})`, `tempsSaut`, `traine` (ce qui suit avec du retard), `volume`, `secousse`. Elles ne gardent rien d’une image à l’autre.

## La page `mascotte`

Un personnage en trois dimensions, éclairé comme un jouet en studio. Tu écris ses intentions dans `JEU`, en tête du script. Les ressorts, le poids, le retard des membres, les pas et leurs bruits en sortent.

```sh
derush-toile gabarit mascotte heros
derush-toile images heros/index.html --instants 0.8,2.7,3,3.4,5.5 --planche rendu/controle/heros.jpg
derush-toile rendre heros/index.html -o rendu/controle/heros-brouillon.mp4 --echelle 0.5 --parametres "sub=4" --relire rendu/controle/heros
derush-toile rendre heros/index.html -o rendu/heros.mp4 --largeur 1080 --hauteur 1920 --relire rendu/controle/heros
```

Le brouillon va trois fois plus vite que le rendu final (environ une demi-seconde par image en 1080p avec une grosse carte graphique, bien plus sans).

Une piste est une liste d’instants et de poses, dans l’ordre : `bouche: [[0, 'neutre'], [0.8, 'o'], [1.9, 'sourire']]`. Les temps sont en secondes, les distances en hauteurs de corps, les angles en degrés. Gauche et droite sont celles de l’image.

| Piste | Ce qu’elle prend |
|---|---|
| `regard` | `[x, y]` de −1 à 1 : vers la droite, vers le haut |
| `bouche` | neutre, sourire, content, rire, o, oh, moue, effort, doute |
| `sourcils` | calme, leve, fronce, triste, ruse |
| `gauche`, `droite` (les mains) | repos, ballant, arriere, hanche, ouvertes, ciel, hourra, salut, bouche, ventre, tete, ou `[dehors, haut, devant]` depuis l’épaule |
| `tourne` | l’angle du corps ; ses pieds suivent tout seuls |
| `penche` | `[vers la droite, vers la caméra]` |
| `poids` | `[droite, devant]` : il passe d’une jambe sur l’autre |
| `etire`, `plie` | sa hauteur (1 au repos), ses jambes (0 tendues, 1 accroupies) |
| `ecarquille`, `paupieres`, `plisse` | la taille des yeux (1), à quel point ils se ferment (0 à 1), le sourire des yeux (0 à 1) |
| `feuilles`, `brille` | ses feuilles tombantes ou dressées (−1 à 1), des yeux qui luisent dans le noir (0 à 1) |
| `sauts` | `{debut, vers: [droite, devant], haut, poids}` |
| `marches` | `{debut, fin, vers: [droite, devant], pas}` |
| `saluts` | `{debut, fin, main: 'droite'}` : la main levée va et vient |
| `depart`, `cligne`, `vie`, `boucle` | où il commence, ses clignements (`[]` : aucun), sa respiration (0 : aucune), un film en boucle |

Un nom mal écrit, des instants dans le désordre, deux trajets à la fois : la page refuse et dit où.

**Un autre personnage.** Donne à `creerMascotte(F, {…})` ses couleurs, sa silhouette et ses yeux. La liste est en tête de `mascotte.js`. Deux exemples essayés :

```js
// un mochi : rond, blanc, sans rien sur la tête
{haut: '#fff6ef', bas: '#ffffff', joues: '#ff9fb0', membres: '#fff3ea', jambes: '#f3e2d6', pieds: '#e8b9a8', cils: '#5a3a36', feuilles: null,
 silhouette: [[0, 0], [0.08, 0.34], [0.4, 0.46], [0.75, 0.38], [0.94, 0.2], [1, 0]], oeil: {rayon: 0.09, ecart: 0.34, haut: 0.56}}
// une clémentine
{haut: '#ff8a1f', bas: '#ffa63d', joues: '#ff5a2a', membres: '#ff8a1f', jambes: '#ffd9a8', pieds: '#c9540f', feuilles: '#2f8f46',
 silhouette: [[0, 0], [0.12, 0.36], [0.45, 0.5], [0.8, 0.36], [0.95, 0.17], [1, 0]]}
```

`sommet(jeu(t))` donne le haut de sa tête dans la scène, pour y poser un chapeau ou une lampe. Si la personne a sa propre mascotte, garde ses proportions, ses couleurs et ses accessoires. Ne copie jamais un personnage connu.

**Un personnage que tu dessines toi-même.** `acteur.js` ne dessine rien : `acteur(JEU).jeu(t)` rend la pose de l’instant (le regard, la bouche, les mains, les pieds, la hauteur du corps). Branche ces nombres sur ton dessin, en Canvas ou en SVG.

## Le son du geste

`mascotte` déclare ses pas, ses élans et ses retombées. Ajoute les autres à la liste `sons` : `{t: 4.4, son: 'cloche', force: 0.8}`. `derush-musique bruitages` donne les trente sons. Un bruit par geste qui compte, deux pour un grand choc, rien sur ce qui ne bouge pas. Un silence court avant le moment fort le rend plus fort. Avec `--musique fond.wav`, Dérush règle la musique et la creuse sous les chocs.

## Relire

Ajoute `--relire <dossier>` au rendu, puis suis [relecture.md](relecture.md). Pour un personnage, regarde d’abord `contacts.jpg` (au milieu, ça touche ; l’écrasement vient après) et `fantomes.jpg` (la main et la tête décrivent des courbes).
