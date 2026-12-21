# Dessin animé

Ouvre un projet dans Dérush, puis **Outils → Réalisation → Dessin animé**. Tu peux commencer sur une vidéo vide. Chaque vidéo garde sa propre feuille de dessins sur cet ordinateur.

![Écran du banc de dessin avec les seize poses du héron](images/anime-feuille.png)

## Premier essai avec le héron

1. Choisis **Exemples → Premier envol**. Clique sur **Lire**. Le héron baisse ses ailes en seize dessins. Chaque dessin est tenu deux images à 24 images par seconde.
2. Mets en pause, choisis la huitième vignette et coche **Voir les dessins voisins**. Trace un trait. La flèche de retour annule la retouche.
3. Dans **Sortie**, sélectionne le bruitage **Envol** et choisis **Caler ici** si tu veux déplacer l’accent. L’onde sous la vignette repère le dessin qui porte le son.
4. Clique sur **Calculer le film**. La feuille est enregistrée sur cette vidéo. Regarde le MP4 en entier, avec le son. Sous le film, le curseur avance image par image. Active **Lire en boucle** pour vérifier le raccord. Clique sur un des neuf instants, puis sur **Loupe** pour comparer le dessin et l’image rendue. Déplace le cadre au pointeur ou avec les flèches.
5. Pour reprendre une aile, clique sur **Retoucher**. Tu retrouves le dessin correspondant à la position de lecture. Enregistre ou recalcule après ta correction.

Le brouillon, le dessin manuel, les exemples, la sortie classique et les échanges de fichiers fonctionnent sans modèle de génération. Le calcul du film et les PNG utilisent les outils vidéo habituels de Dérush.

## Animer les deux clés de Vent du soir

Le but est de faire osciller la lanterne et de garder le quai immobile. Compare la fleur, les fils et les fenêtres éclairées sur les deux premières poses.

1. Choisis **Exemples → Vent du soir**. Dans **Animer**, garde le premier dessin sélectionné. Les deux vignettes montrent les limites du geste. L’option **Première et dernière** ramène une série sans coupe à ses deux extrémités. Cette opération peut s’annuler.
2. Avec ToonCrafter disponible, clique sur **Proposer 14 intervalles**. Le calcul est local. Tu peux fermer la rubrique et la retrouver pendant le travail. Si tu arrêtes le calcul, les deux originaux restent enregistrés.
3. Joue la proposition. Les points d’exclamation invitent à revoir une variation marquée ou un arrêt de mouvement. **Stabiliser le décor**, quand l’option est disponible, conserve les bords qui varient peu entre les clés. Désactive-la pour comparer. Sur un panoramique ou une trajectoire qui sort du cadre estimé, le geste risque d’être coupé.
4. Choisis **Écarter** ou **Insérer les 14 dessins**. L’insertion conserve les deux clés. Chaque intervalle devient un dessin retouchable. Les intervalles peuvent déformer une main ou une aile, surtout si les deux poses sont éloignées. Ajoute une pose intermédiaire dessinée là où le geste change de direction.
5. Clique sur **Aller-retour** pour boucler sans doubler les poses extrêmes. Avec les réglages de l’exemple, tu obtiens 30 dessins sur 62 images. Choisis **Sortie → 4K**, coche **Affiner avec Anime4K** si tu souhaites une finition plus nette, puis calcule le film.

![Neuf instants décodés de Vent du soir, de l’aller jusqu’au retour](images/anime-lanterne.jpg)

## Dessiner, tenir une pose et couper

- **Ouvrir des dessins** charge une série PNG, JPEG ou WebP par ordre numérique. Les images gardent leurs proportions dans un cadre de 512 × 288 pixels sur fond papier. Garde tes originaux à part. La sortie Full HD ou 4K est un agrandissement du dessin.
- Utilise la feuille blanche, le pinceau, le nuancier et les boutons de duplication ou de déplacement. Sur le ruban, les flèches changent de dessin et la barre d’espace commande la lecture. Sous le dessin, les flèches avancent d’une image du film à la fois.
- La **Durée de pose** indique le nombre d’images qui montrent le même dessin. **Coupe après ce dessin** protège un changement de plan. La vue des voisins et les intervalles s’arrêtent à la coupe.
- Une feuille accepte de 1 à 32 dessins et 480 images au plus, à 24, 25, 30, 50 ou 60 images par seconde. Une pose peut durer de 1 à 96 images. La commande **Aller-retour** est disponible lorsque la série sans coupe et son retour tiennent dans la feuille.
- La graine et les réglages du calcul suivent la feuille. Une machine ou un décodeur différent peut modifier les intervalles. Pour garder exactement les dessins retenus, conserve le plan entier.
- Les bruitages **Pinceau**, **Envol** et **Carillon** sont synthétisés en stéréo à 48 kHz. Déplacer le dessin déplace le repère. Pour un plan muet, choisis **Aucun**.

## Conserver, corriger ou monter

**Exporter la scène** crée un nouveau dossier sous `exports` dans le projet. Si tu as déjà calculé ce plan sans le modifier, l’export contient aussi le film. **Ouvrir dans OpenToonz** crée une copie et demande à l’application locale d’ouvrir la scène. Les changements effectués dans OpenToonz restent dans cette copie.

| Ce que tu veux faire | Pièce à utiliser |
| --- | --- |
| Reprendre le plan entier sur un autre ordinateur | Dans **Ouvrir des dessins**, choisis uniquement `Plan.derush.json`. Le fichier contient les pixels, le mouvement décrit, les coupes, les durées et les réglages du son. |
| Modifier une pose dans OpenToonz | Garde le dossier entier et ouvre `scenes/Dessin.tnz`. Les images numérotées sont dans `images`. La scène représente une colonne de dessins avec ses durées. Le bruitage reste séparé. |
| Récupérer les retouches | Ouvre d’abord le bon plan. Avec **Reprendre les PNG**, sélectionne les dessins modifiés, par exemple `Dessin.0008.png`. Les numéros reprennent leur place sur la feuille. Les durées, les coupes et le son restent ceux de Dérush. |
| Vérifier le rythme | `Feuille.json` donne les durées et la première image de chaque dessin, à partir de 1 comme dans la fenêtre. |
| Voir et écouter le résultat | `Film.mp4` contient le son si tu en as choisi un. `Ponctuation.wav` en garde une piste séparée. |
| Revoir une correction | `Relecture.jpg` et `Relecture.json` relient les vues, le son et les remarques au MP4. Dans ce JSON technique, la première image porte le numéro 0 et le premier dessin le numéro 1. |

Dans **Relecture**, **Noter ici** associe une remarque à la position du film. Clique dessus pour retrouver le passage. Le lecteur et les notes restent temporaires pendant une heure au plus dans la session. Clique sur **Conserver le film et la scène** avant de modifier la feuille ou de quitter Dérush pour garder cette version et ses remarques.

Pour reprendre une correction lors d’une autre séance, clique sur **Garder sur la feuille** après avoir noté les points à revoir, puis sur **Enregistrer**. Si tu veux aussi conserver le film et les instants d’origine, garde d’abord une copie du rendu. Les rappels inscrits sur la feuille figurent dans les copies du plan.

- Clique sur une remarque sous les vignettes pour sélectionner le dessin. Déplace la pose ou change sa durée, le repère de la retouche se recale. Un aller-retour garde une seule fois les points à reprendre.
- Clique sur **Fait** et enregistre la feuille pour enlever un rappel. La flèche de retour permet d’annuler cette opération tant que la feuille reste ouverte.
- Un nouveau rendu a sa propre relecture. Regarde et écoute le passage corrigé avant de valider la retouche.

**Créer une nouvelle vidéo** demande confirmation. Dérush y place le plan muet, les repères de coupe et, si tu en as choisi un, le son sur sa propre piste. La nouvelle vidéo reprend aussi la feuille. La précédente reste disponible.

## Préparer les outils facultatifs

La préparation intégrée des trois programmes externes cible Windows x64. Ouvre un terminal dans le dossier du logiciel. La première commande affiche leur présence. Lance ensuite uniquement les commandes qui t’intéressent.

```sh
node outils/preparer-anime.mjs --etat
node outils/preparer-anime.mjs --opentoonz
node outils/preparer-anime.mjs --anime4k
node outils/preparer-anime.mjs --tooncrafter
```

Les programmes se rangent dans le dossier de données de Dérush, sous `moteurs/anime`. L’installation télécharge des fichiers dont Dérush vérifie les empreintes. L’ouverture du banc ne déclenche aucun téléchargement. Les dessins restent sur l’ordinateur pendant le calcul.

- **OpenToonz** permet de travailler la scène. Tu peux aussi exporter la scène sur une machine où il n’est pas installé.
- **Anime4K** utilise Video2X et une carte compatible Vulkan. Le filtre agit uniquement à l’agrandissement. Vérifie le trait fin et les ombres avec la loupe.
- **ToonCrafter** nécessite `uv`, un pilote NVIDIA compatible et au moins 22 Gio disponibles sur le disque lors de la préparation. Les poids font environ 10,5 Go. Le programme contrôle une capacité annoncée d’au moins 8 Go et 7 Gio libres au moment du calcul. Sous 11 Gio libres, Dérush décode par fenêtres avec recouvrement. Les deux modes ont été essayés sur une RTX 3090 Ti de 24 Go. Les seuils de démarrage ne garantissent pas le fonctionnement sur une carte plus petite.

## Vérifier une copie après transfert

Après extraction, désigne le dossier d’une scène exportée. Pour vérifier aussi chaque pose avec le moteur d’OpenToonz installé par Dérush, ajoute `--opentoonz`.

```sh
node outils/verifier-dessin-anime.mjs "chemin/vers/la-scene"
```

La commande vérifie la feuille, les pixels, la scène et les pièces de relecture. Elle décode les images du film, mesure leur écart avec les poses prévues et compare la piste sonore au WAV. Le contrôle facultatif reconstruit localement la scène avant le rendu. Une modification faite après export peut donc être signalée. L’écart mesuré sur des images réduites ne permet pas de juger la qualité d’un geste.

Les essais de développement utilisent une bibliothèque temporaire. `node outils/essai-dessin-anime.mjs --rendu --interface` vérifie le parcours sans compte. Pour exercer les trois outils et la fenêtre avec la carte graphique, donne le chemin absolu de `moteurs/anime` dans `DERUSH_ESSAI_ANIME` et lance `node outils/essai-dessin-anime.mjs --rendu --moteurs --interface-moteurs`.

[Voir les vingt projets et les versions utilisées](SOURCES-ANIME.md) · [Retrouver les autres outils de Réalisation](REALISATION.md)
