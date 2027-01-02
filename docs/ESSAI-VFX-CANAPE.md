# Essai VFX · Le bureau devient une chambre

**But du plan** — La personne allume une lampe. Le bureau devient une chambre. On garde le geste, le visage, les coussins, le canapé et le son de la prise. La chambre seule change.

## Avant de ranger le trépied

| À tourner | Pourquoi |
| --- | --- |
| **A · La prise jouée** avec deux secondes de marge de chaque côté du geste. Laisse la main se poser sur l’interrupteur. | Le clic donne un point précis pour le raccord. |
| **B · Le canapé seul**, avec les coussins et la lampe à la même place. Garde 5 à 10 s de chaque état de lumière. | Le masque de l’objet peut partir d’une image où la personne ne cache rien. |
| **C · La pièce vide**, si tu peux déplacer le canapé sans toucher à la caméra. Tourne aussi 5 à 10 s. | La comparaison avec le bureau vide peut sauver un détourage difficile sans utiliser de modèle. |
| **D · Un vrai profil et un gros plan sur l’interrupteur.** | Tu gardes un second angle fidèle et une coupe possible si le masque décroche. |
| **E · Une chambre sans personne ni second canapé** en photo ou en vidéo, si disponible. | Les lignes du sol, la hauteur du regard, la direction des ombres et la focale doivent correspondre à A. |

Verrouille la focale, la mise au point, l’exposition et la balance des blancs. Repère les pieds du trépied et du canapé au ruban. Garde le cadre fixe entre A, B et C. Prévois une vraie lumière chaude qui s’allume sur la peau et le tissu au bon moment. Le changement de couleur du fond laisse le premier plan intact. Un tissu qui se déforme ou une ombre qui passe devant le canapé demande une vérification.

**Avant de quitter la pièce**, compare une image de A et de B. Les deux accoudoirs doivent se superposer. Si le trépied a bougé, refais B. Vérifie aussi le son du clic.

## Premier essai dans Dérush

1. Importe les prises. Garde une vidéo de travail distincte et pose A sur la timeline. Repère le clic à l’image près. Pour un premier calcul, limite le passage à quatre secondes autour du geste.
2. Choisis **VFX → Budget**. Le mode **Intelligent** compare les possibilités. Pour fermer tous les envois pendant l’essai, choisis **Local uniquement** et enregistre. Cet écran affiche les plafonds de ce projet sur cet ordinateur.
3. Dans **Conseils**, décris la scène ou mets-la dans le storyboard. Tu peux reprendre « Le bureau devient une chambre au clic de la lampe. Garder la personne et le canapé. Éclairage chaud dans le décor. » Choisis la solution locale de **Changer le décor**.
4. Dans **Sur cet ordinateur → Remplacer le décor**, sélectionne E comme nouveau décor. Coche **Conserver les personnes filmées** si le détourage est prêt. Pour le meuble, choisis **Isoler dans le cadre · SAM 2.1** et B comme **Prise témoin du meuble seul**. Trace un cadre autour du canapé entier. Si nécessaire, inclus les coussins avec des points et exclus le mur. Le lecteur montre la prise jouée, les points de SAM se rapportent à la première image de B lorsque ce témoin est sélectionné.
5. Commence sans **Fond témoin sans acteur**. Si les bords de la personne sont mauvais, essaie C dans ce champ. Essaie aussi C seul en désactivant le détourage. Une variation de lumière peut faire réapparaître le bureau. Sans SAM, un contour fixe ou un rectangle peut garder le canapé. Avec une toile verte ou bleue, choisis directement **Fond vert ou bleu**.
6. Clique sur **Tester la découpe**. La première image montre le nouveau décor à pleine intensité. Zoome sur les deux accoudoirs, les coussins, les chaussures et la silhouette. Reviens au rush puis utilise **Corriger · garder le rush** ou **Corriger · remettre le fond**. Ferme chaque contour. Ces corrections sont fixes pendant toute la prise. Ne dessine pas de contour fixe autour d’une main en mouvement.
7. Règle **Déclenchement** au clic, en secondes depuis le début de l’extrait, ou choisis **Au curseur**. Essaie une transition de 0,3 à 0,5 s. Lance le calcul. La première image sert à régler le masque. Seule la lecture du résultat complet montre comment il tient en mouvement.
8. Dans **Mes rendus**, choisis **Zone** et trace un rectangle à l’intérieur du visage. Clique sur **Contrôler**. Recommence sur le tissu, puis sur le mur du fond. Les écarts de couleur et de lumière doivent se concentrer sur le mur. Si le visage bouge, ajoute un rectangle avec **Zone à la fin**. Vérifie à l’œil que le cadre suit le bon détail.
9. Compare avec l’original, à vitesse normale puis image par image pendant le geste. Regarde aussi le raccord avant et après le plan. Avec **Reprendre les réglages**, tu peux retoucher les contours et créer une variante sans perdre le premier résultat. **Poser sur le plan** crée un calque muet quand le plan s’y prête. Sinon, utilise **Ajouter aux rushs** puis place la copie en ne gardant le son qu’une fois.

## À donner au monteur par MCP

> Travaille dans la vidéo d’essai, préserve les originaux et vérifie les protections. Inventorie les effets et lis le storyboard. Repère les outils locaux disponibles et identifie A, B, C et E dans les médias. Prépare le changement de décor au clic avec une seule image de contrôle. Montre la découpe, affine les contours puis calcule le petit passage. Compare le résultat sur le visage, le meuble et le fond. Vérifie le son, les mains et les zones de contact. Importe la meilleure copie. Signale les défauts restants. N’envoie rien à un service de génération, ne publie rien.

L’agent appelle `inventorier_effets` puis `preparer_effets`. Il vérifie les bons médias et les secondes source. Avec `creer_effet_local`, il peut demander `apercu: true` pour recevoir **une image**. Pour lancer le rendu complet, il rappelle l’outil sans cet argument, puis utilise `suivre_effets`, `controler_effet` et `importer_effet_local`. Le logiciel communique l’image demandée au client MCP. Pour garder toutes les images sur l’ordinateur, travaille dans la fenêtre et n’en demande aucune à l’agent distant.

Dans le kit d’essai, la prise 3D dure quatre secondes à 24 images/s. Le fichier `parametres.json` contient les cadres et les corrections de **cette scène seulement**. Remplace les identifiants par ceux du projet avant de les reprendre. L’exemple utilise `M1` pour A, `M2` pour E, `M3` pour B et réserve `M4` à C. Le déclenchement est à 1,52 s et le fondu dure 0,48 s. Le fichier du bureau vide sert à la comparaison facultative. L’exemple est silencieux.

## Si la chambre manque

Commence par chercher une vraie image de chambre depuis une hauteur comparable. Si tu choisis ensuite une génération, prépare seulement une image vide dans **Higgsfield → Créer un décor fixe**. Écarte les photos de personnes. Exemple de description à adapter à la focale et à la lumière du tournage.

> Chambre calme en fin de journée, caméra fixe de face à hauteur du regard d’une personne assise. Lit au fond à droite, lampe chaude à gauche. Le premier plan est vide, avec un parquet dégagé. Aucun personnage, aucun canapé, aucune inscription.

Fais valider le transfert du texte et des éventuelles références puis le devis dans la fenêtre. Importe l’image obtenue et utilise-la comme E. Si elle ne respecte ni les axes ni les ombres, préfère le gros plan de secours. [Accès, prix et limites des effets](HIGGSFIELD.md).
