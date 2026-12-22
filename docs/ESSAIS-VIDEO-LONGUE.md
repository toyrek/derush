# Vérifier le mode Vidéo longue

Ce protocole accompagne le [guide de montage](VIDEO-LONGUE.md) et [l’étude YouTube](ETUDE-YOUTUBE.md). Les contrôles techniques du 22 décembre 2026 ont été faits sous Windows avec Node 22, FFmpeg et Chrome. Les montages des assistants de test sont simulés. Les MP4 servant aux mesures, aux extraits et aux exports natifs sont de vrais fichiers.

## Essai local sans compte

Utiliser un dossier d’essai neuf. Lancer les commandes depuis la racine du dépôt. Le serveur, les données utilisateur et les projets ouverts dans Dérush restent séparés de l’essai. Lancer un seul essai de fenêtre à la fois.

```sh
node outils/essai-video-longue.mjs
node outils/essai-video-longue.mjs --conseiller --deux-heures --interface
node outils/essai-analyse-video.mjs
node outils/essai-finition.mjs
node outils/essai-claude.mjs
```

- **Fenêtre.** Chrome est requis pour `--interface`. Si nécessaire, indiquer son chemin dans `DERUSH_CHROME`. Donner un dossier temporaire à `DERUSH_ESSAI_CAPTURES` pour voir les étapes.
- **Rendu.** Pour ajouter les exports au deuxième essai, donner à `DERUSH_ESSAI_MOTEUR` un dossier d’essai avec une copie du moteur Remotion déjà installé. Le rendu peut prendre plusieurs minutes.
- **Montage assisté.** Définir `DERUSH_ESSAI_RELECTURE=1` pour le dernier essai. Les fausses commandes répondent aux mêmes appels qu’un assistant. Elles permettent notamment d’essayer un quota épuisé ou une limite de quatre heures sans les attendre.
- **MCP.** Lancer `node outils/essai-porte.mjs` en indiquant explicitement le chemin de Chrome dans `DERUSH_CHROME` pour inclure les gestes dans la fenêtre. La dernière ligne et le journal permettent de distinguer les essais de fenêtre des seuls appels au serveur.

## Ce que les essais établissent

| Cas | Observation vérifiée | Limite |
| --- | --- | --- |
| Film de deux heures | Une mire animée de 160 × 90 à 2 images/s donne 48 intervalles et 15 planches. Un changement à 1 h 59 min 57 s est retrouvé. | Cela vérifie les temps et le parcours jusqu’au bout. Les performances d’un film 4K à 60 images/s restent à mesurer. |
| Cours filmé de 1 h 58 min 56 s | Le [cours de Harvard](ETUDE-YOUTUBE.md) en 640 × 360 à 24 images/s a été traité de bout en bout. Sur 171 254 images, le détecteur a relevé 663 changements. Les quatre quarts en comptent 240, 143, 147 et 133. Les 48 intervalles et 15 planches sont présents. | Un changement de diapositive peut déclencher le détecteur. Les planches présentent un échantillon des images analysées. |
| Beaucoup de plans | Une table de 3 600 blocs est relue jusqu’à la dernière illustration. Une autre épreuve utilise 3 600 phrases simulées sur une prise de deux heures et retrouve des mots dans la dernière plage. Sur 600 entrées simulées, la dernière réplique est présente pour l’écriture et le montage. Sur 80 parties, celle à développer reste intégrale. | La reconnaissance vocale et la qualité du choix des prises ne se déduisent pas de ces chiffres. |
| Premier montage | Les préparations pour Claude, ChatGPT et Gemini sont exercées en format court et avec un conducteur de 80 minutes. Les appels vérifient les pièces fournies et les consignes. | Aucun classement des trois modèles. Aucun compte de production connecté. |
| Feat and fun | Entre 1 et 12 manches, indice, choix, verdict et réaction. Les notes ne passent ni au prompteur ni dans la fiche publique. La démo de 57 secondes comporte 14 repères de jeu sans voix parlée, dont six propositions et trois scores. | Un mot entendu peut être un rappel d’une manche précédente. Relire le contexte avant de couper. |
| Conducteur | Export texte et JSON, relecture, refus d’une copie invalide, aperçu et choix de garder l’original. Toute modification concurrente rend la révision périmée. | Le passage d’un espace à l’autre nécessite un import explicite. |
| Illustrations et habillage | Extrait de 3 s, son, crédit à l’image, fiche liée au bon MP4, cinq titres animés, comparaison à échelle commune et vérification des scores. Après édition, les sources structurées restent présentes. | Examiner les droits de chaque document, les positions et l’orthographe. |
| Analyse et description | Les essais du serveur reprennent aussi une vidéo de 21 minutes. Arrêt, réessai, film remplacé, notes et brouillons séparés, absence de perte des crédits et courbe liée au bon fichier. | La courbe de test est fabriquée. Les données réelles dépendent du compte ou d’un CSV importé. |
| Lecture locale | Les outils MCP retrouvent les 68 planches et les relevés des huit films de l’étude. Dans Chrome, la dernière barre du cours de CS50 rejoint le lecteur à 1 h 56 min 27 s. La copie du texte est essayée avec un presse-papiers simulé. | Chaque barre décrit un intervalle. Les changements de luminosité peuvent aussi venir d’un mouvement ou d’un changement d’éclairage. |
| Veille | Relecture des guides en cache, rafraîchissement, page modifiée ou indisponible, doublons, date et format des exemples. Un appel de contrôle en ligne a atteint les sept guides. | Les pages changent. La disponibilité des moteurs de recherche et de chaque hébergeur varie. |
| Persistance | Le choix de quatre heures est visible pour un modèle compatible. L’essai couvre refus, arrêt à l’échéance, quota, suivi et retour au choix ordinaire. La fenêtre et MCP partagent le suivi par partie et écartent les notes de travail. | Horloge accélérée. La limite choisie ne garantit aucune durée de travail ni livraison. |

Les deux messages de refus d’extrait pour une fin située au-delà de la vidéo et pour un média absent sont attendus. Ils vérifient que le projet ne reçoit pas de fichier incomplet.

## Pourquoi deux premières versions peuvent différer

1. Dans la préparation du monteur, certaines étapes de sélection et de contrôle étaient réservées au chemin Codex. L’appel par la fenêtre et la délégation MCP pouvaient aussi démarrer avec des éléments de brief ou de style différents. Dans un même mode, vérifier maintenant le genre, le format, la durée, la sélection et la présence des planches avant de juger les modèles.
2. Un style ajoute parfois des effets même si la liste des indications est vide. Sur quatre coupes en **Trend** dont une porte déjà un fondu, le test retrouve trois zooms et trois sons. Dans **Style → Sur chaque coupe**, choisir **Rien** pour isoler l’effet du réglage. Le projet neuf en vidéo longue utilise **Reportage**. Un projet existant garde ses choix.
3. Une suggestion sonore demandait un bruitage sur chaque coupe. Les méthodes communes demandent maintenant de comparer une scène avant et après habillage, de vérifier les raccords et de privilégier le son utile. Le contrôle automatique d’une table cherche aussi des séries de trois effets et certaines superpositions de textes. Il reste limité aux choix décrits dans la table.
4. Les capacités des modèles diffèrent toujours. L’écoute du son et une nouvelle passe autonome de correction dépendent du modèle, du forfait, de la durée et des options. Le contrôle local `derush-controle --film` peut être demandé à tous. Une planche d’images et des niveaux sonores ne prouvent pas qu’un assistant a regardé ou écouté le film entier.

## Contrôles de compatibilité

Sur Windows, le parcours MCP avec Chrome a réussi 296 contrôles sur 296, celui des séquences dans la fenêtre 160 sur 160 et celui du studio de voix 143 sur 143. Les essais du monteur avec commandes simulées ont réussi 129 contrôles sur 129. Ceux de l’analyse vidéo en ont réussi 32 sur 32. Ces nombres comptent des vérifications techniques. Ils ne représentent ni des participants ni des films jugés par un public.

Les essais avec des comptes réels restent distincts. Aucune séance de plusieurs heures sur un forfait utilisateur, aucune diffusion YouTube et aucun essai natif sur Mac ou Linux ne font partie de ces résultats.

## Essai comparatif sur des rushes réels

Garder les mêmes fichiers, la même version du logiciel, la même transcription, le même script et la même durée visée. Créer une copie neuve par essai, avec les mêmes connexions, la même mémoire de travail et les mêmes choix de style. Commencer en Classique, sans relais ni mode persistant. Une équipe Hollywood ou un brief enrichi par l’assistant extérieur doivent être évalués séparément.

- Préparer trois séquences. Pour un vlog, retrouver l’objectif du trajet et garder une réaction spontanée. Pour un jeu, faire choisir le public avant le verdict. Pour une explication, synchroniser un chiffre, un exemple et sa source.
- Sur chaque séquence, comparer d’abord un même monteur par la fenêtre et par MCP. Puis changer uniquement de modèle. Conserver la première version complète avant de donner des retours. Noter les versions de modèle, le budget de calcul et les outils disponibles.
- Masquer le nom du monteur. Faire revoir l’ouverture, une transition au milieu et la fin. Pour chaque défaut, relever le temps du MP4, la consigne concernée et le résultat attendu. Vérifier également l’intelligibilité sur téléphone et l’absence de répétition musicale involontaire.
- Tester la demande persistante à part, avec une interruption volontaire entre deux chapitres. Vérifier le dossier de travail, la dernière version complète et les chapitres encore à faire avant la reprise. Ne lancer aucune publication.

Une différence répétée à réglages identiques pourra alors être attribuée plus précisément au modèle, au dossier préparé ou au parcours employé.
