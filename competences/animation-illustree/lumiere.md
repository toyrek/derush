# Éclairer et filmer un objet

Une scène en trois dimensions paraît vraie quand la lumière a une direction, que la matière a quelque chose à refléter et que la caméra se comporte comme une vraie. Cette fiche vaut pour les pages `lumiere` et `mascotte` (le moteur Glint), et ses repères de cadre pour toute scène en relief. Elle adapte en français les conseils de Glint (flxrnc, MIT ; voir [SOURCE.md](SOURCE.md)).

## Une seule image d’abord

Avant d’animer, règle une image du héros au repos et regarde-la en petit, à la taille d’un téléphone :

```sh
derush-toile gabarit lumiere produit
derush-toile images produit/index.html --instants 6 --parametres "sub=16" --planche rendu/controle/produit.jpg
```

Essaie trois lumières et garde la meilleure. Vérifie, dans l’ordre :

1. Un seul héros. Il occupe 45 à 70 % de la hauteur de l’image, et sa silhouette est entière.
2. Il y a du clair, du moyen et un vrai noir quelque part. Jamais de voile laiteux.
3. Il se détache du fond par la clarté et par la couleur.
4. Un trait de lumière dessine son bord.
5. Chaque surface brillante montre un reflet qui a une forme (une fenêtre, un panneau), pas un point.
6. Une ombre de contact sous tout ce qui est posé. Sans elle, l’objet flotte.
7. Le fond s’assombrit vers les coins et porte une ou deux formes floues.

Animer une image mal éclairée coûte tout le reste du travail.

## La lumière

- **Une lumière principale**, à 45° du sujet et en hauteur. Les ombres tombent toutes du même côté.
- **Un appoint** quatre à huit fois plus faible. Pour un visage, un peu plus : les yeux doivent se lire.
- **Un contre-jour** pour détacher le bord, surtout sur du verre ou un objet sombre.
- Chaud d’un côté, plus froid de l’autre. Tout chaud, l’image devient marron.

`ENV.stage(F, nom, {…})` pose un décor déjà éclairé :

| Décor | Pour |
|---|---|
| `colour-studio` | un fond de couleur sans horizon ; un personnage, un produit coloré. Prends une couleur qui n’est pas celle du héros |
| `gallery-day` | un mur clair et une tache de soleil ; porcelaine, papier, verre |
| `tabletop-window` | une table près d’une fenêtre ; un petit objet |
| `studio-dark` | un fond sombre ; le métal, un objet brillant |
| `night-warm` | la nuit et une lampe ; une ambiance |

Il rend ses lampes (`key`, `fill`, `rim`, `sun`…) : `decor.aim(decor.sun, {az, el})` tourne le soleil, `decor.soften(lampe, rayon)` adoucit son ombre, `decor.setGobo('blinds')` change le motif de la fenêtre. N’ajoute pas `F.softLight` à une lampe d’un décor : elle l’a déjà, et le reflet se dédouble. `ENV.contactShadow(F, objet, {size})` pose l’ombre de contact, `ENV.lamp` une lampe visible à l’image, `ENV.caustic` la lumière qui traverse un verre.

## Les matières

- **Le verre** veut un bord épais, un fond sombre et une lumière derrière lui.
- **Le métal** ne montre que ce qui l’entoure : donne-lui des zones claires et des zones noires (`metalCards` dans le décor).
- **Le plastique, le bois, la laque** paraissent faux quand ils sont parfaitement lisses. `M.plastic`, `M.wood` et `M.lacquer` ont déjà leur grain.
- **Le papier et le feutre** ne brillent pas.
- Une arête vive n’existe pas : arrondis tous les bords, même d’un rien.

## La caméra

| Focale | Pour |
|---|---|
| 35 mm | montrer le lieu |
| 50 mm | l’action |
| 70 à 85 mm | un produit, un visage |
| 100 mm et plus | un détail, une scène naturelle filmée comme en macro |

- `distancePour(F, {large, haut, mm})` donne la distance qui fait tenir le sujet dans le cadre, en paysage comme en vertical.
- Place-la 8 à 18° au-dessus du héros. Au ras, on dirait un plan technique.
- **La profondeur de champ** se resserre très vite de près. La moitié de l’épaisseur nette vaut environ 0,03 × f × distance² × (50 ÷ focale)², en mètres. À 1 m et 50 mm, f/2,8 garde ± 8 cm ; à 85 mm, ± 3 cm. Le héros reste net en entier, seul le fond fond.
- Un mouvement lent, qui part et arrive en douceur, avec une raison : révéler, suivre, s’approcher. Pas de zoom rapide, pas d’aller-retour.
- Quand quelque chose casse, tombe ou fait rire, la caméra ne bouge plus.
- Le plus bel angle dure un temps entier.

## Ce qui se passe

- À la première image, quelque chose a déjà commencé. Le premier résultat arrive avant une demi-seconde.
- L’objet se transforme lui-même (il se plie, se remplit, s’allume, se peint). Un objet avec des étiquettes autour n’est pas un spectacle.
- Un moment calme juste avant le plus beau. Puis le plus beau, qui bouge encore un peu.
- La fin tient au moins deux secondes, trois si elle porte un texte.

## Ton objet

`lumiere` prend un modèle exporté de Blender : pose `mon-objet.glb` dans le dossier de la page, puis `--parametres "objet=mon-objet.glb"`. La page le met à l’échelle, le centre et le pose. Garde-le sous 5 Mo, ses textures comprises. Pour le fabriquer : `blender-skill`, ou la scène ouverte de la personne avec `derush-animation blender exporter`. Vérifie toujours l’image : un modèle peut arriver retourné, trop sombre ou sans sa matière.

Glint fait déjà seize sous-images par image, en vraie lumière : le flou du mouvement et celui de l’objectif en viennent. N’ajoute pas `--flou`. `--parametres "sub=4"` et `--echelle 0.5` donnent un brouillon.
