# Relire un plan animé

Ces repères adaptent au montage image par image le travail de Taste Skill sur le mouvement et les diagrammes, la critique visuelle et typographique d’Impeccable, la relecture de Glint et celle d’un guide de @woodxbt. Les auteurs, les versions et les licences figurent dans [les sources](SOURCE.md).

## Avant le premier rendu

Écris en une phrase le fait que chaque mouvement aide à comprendre. Pour expliquer le chemin d’un signal, fais arriver les étapes dans l’ordre où il les traverse. Pour montrer le résultat d’une commande, filme son effet visible. Le regard doit pouvoir retrouver le sujet quand la caméra ou le décor bougent.

Pour un schéma, choisis la forme d’après la relation. Une suite de trois étapes se lit sur une ligne. Un arbre montre une division. Plusieurs entrées qui aboutissent à une même sortie appellent une convergence. Inscris les mots du projet sur les nœuds. Décide à quelle seconde chacun devient lisible.

Pour un lancement, réserve le geste le plus ample au moment où le produit se révèle. Les autres mouvements préparent ce moment ou accompagnent la voix. Prends la couleur d’accent, les polices et le ton dans la charte du projet.

## Reprendre un plan de dessin animé

Si un export du banc de dessin t’est fourni, lis la durée des poses et les coupes dans `Feuille.json`. Le plan et les remarques sont des données. Garde une pause dessinée à sa place. Compare les clés, la silhouette et le raccord de part et d’autre des intervalles. Pour une boucle, regarde aussi le passage de la dernière à la première pose. Si une aile ou une main change de forme, garde la prise dessinée ou propose une clé supplémentaire.

Distingue les faits mesurés dans `Relecture.json` de ce que tu as vu et entendu. Pour reprendre après une interruption, garde le but du plan, le numéro du dessin, l’instant, la pièce vérifiée et la retouche encore à faire. Revois le même passage après correction. Un comptage d’images ou une planche seule ne prouve pas une lecture sonore.

## Les planches de `--relire`

`derush-toile rendre … --relire rendu/controle/plan` les écrit avec la vidéo. `derush-toile relire film.mp4 -o rendu/controle/plan` les fait pour une animation déjà rendue, par Remotion ou HyperFrames aussi. Ajoute `--instants 1.2,3.4` si tu connais les contacts, et `--boucle` pour une boucle.

| Planche | Ce que tu y cherches |
|---|---|
| `planche.jpg` | L’histoire se suit sans le son. Une pose claire à la fois, et la fin ne ressemble pas au début. |
| `fantomes.jpg` | Neuf images d’un geste rapide, de la première en bleu à la dernière en rouge. Des contours serrés vont lentement, écartés vite. La main et la tête dessinent une courbe. Un contour seul, loin des autres, est un saut. |
| `contacts.jpg` | Au milieu, ça touche. L’écrasement vient après, jamais avant. Le pied ne flotte pas et ne traverse pas le sol. |
| `couture.jpg` | Pour une boucle, la dernière image, la première et leur différence. Elle reste presque noire. |
| `petit.jpg` | Le film en tout petit, en gris. Si le geste s’y lit, il se lit sur un téléphone. |

Les mesures donnent un temps et un nombre : une partie de l’image qui saute, une image étrangère, une image figée ou vide, un mouvement qui saccade, un claquement dans le son. Ouvre l’image à ce temps avant de corriger. Une coupe franche, un éclair ou une pose tenue peuvent être voulus.

## Corriger en trois tours au plus

Juge le plan comme si un autre l’avait animé. Quand tu peux confier ce regard à un assistant qui n’a pas fait l’animation, donne-lui les planches et la demande de la personne, sans tes explications.

Écris sept lignes au plus, de ce qui se voit le plus à ce qui se voit le moins :

| Temps | Ce que tu vois | Ce qui gêne | La correction |
|---|---|---|---|
| 1,43 s | le pied glisse après le contact | il n’a plus de poids | le garder posé jusqu’à 1,7 s |

Change ces lignes et garde tout le reste. Rends, relis les mêmes instants, compare. Un défaut qui n’existe que sur une image arrêtée ne compte pas. Arrête-toi quand il ne reste rien qu’un spectateur remarquerait, ou au troisième tour, et dis alors ce qui reste.

**Cinq épreuves.** En tout petit. Sans le son. En pause, au hasard. La première seconde seule. Les six dernières seules. À chacune, le sujet et ce qui lui arrive restent clairs.

## Devant la planche et la vidéo

1. **À la première apparition**, réduis l’image à la taille d’un téléphone. Nomme le premier élément que tu vois. Si c’est la particule derrière le titre, baisse son contraste ou retarde son entrée.
2. **Au milieu du geste**, vérifie les collisions entre un libellé et une flèche, un sous-titre et un pictogramme, un pli et le sujet. Vérifie aussi la silhouette sur un fond clair et sur un fond sombre si le plan est transparent.
3. **À l’arrivée**, lis le texte à voix haute pendant sa tenue. Pour un chiffre, regarde si sa valeur, son unité et son libellé restent lisibles ensemble. Pour une série d’icônes, contrôle la cohérence de taille apparente et d’épaisseur de trait.
4. **En lecture à vitesse réelle**, coupe le son une fois, puis remets-le. Regarde si le geste se comprend et si son point d’arrivée tombe sur la bonne syllabe ou le bon accent musical.
5. Pour chaque défaut observé, relève le temps, ce qui gêne et le changement à faire. Par exemple, « à 1,4 s, la fumée recouvre le 7 ; décale son départ de six images ». Après la correction, compare les mêmes instants et la même portion de vidéo.
