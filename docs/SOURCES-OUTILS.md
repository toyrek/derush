# Vingt outils et un guide · Ce que Dérush en garde

Examen du 24 décembre 2026. La liste réunit vingt outils de 3D, de mouvement, de jeu, de montage, de sous-titres et de design. Un guide de @woodxbt, « How to Build a Motion Design Studio with Opus 5.6 », l’accompagnait.

Douze de ces outils travaillaient déjà dans Dérush. Trois autres ont donné une idée, écrite ici à notre façon : juger les coupes sur le film rendu, régler un ressort par sa durée, extraire un passage sans perte. Le guide a fait entrer Glint, son moteur de lumière, et une manière de relire une animation.

Les liens ouvrent la révision consultée. Sans révision, ils ouvrent le dépôt, et la version que Dérush emploie est écrite à côté. Les étoiles et les promesses du billet ne servent pas de critères.

| N° | Projet | Choix pour Dérush | Licence |
| --- | --- | --- | --- |
| 1 | [ComfyUI](https://github.com/Comfy-Org/ComfyUI/tree/1d52500c4fc7e10521c0dca67363dacf8f90a913) | Non retenu. Il fabrique des images et des vidéos. Dérush monte les tiennes. Déjà étudié pour [le dessin animé](SOURCES-ANIME.md). | GPL-3.0 |
| 2 | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender/tree/76da658ff1de1aa11549df8dcd4975b192b15a30) | Déjà là. **Connexions → Scène Blender ouverte** relie ton IA à la scène ouverte dans Blender. | GPL-3.0 |
| 3 | [React Three Fiber](https://github.com/pmndrs/react-three-fiber) | Déjà là, version 8.18.0, dans le moteur de rendu. | MIT |
| 4 | [Manim](https://github.com/3b1b/manim/tree/fafa083a4fb274bba9cabde0b6e2f50ba6da0622) | Déjà là, à la demande. Dérush installe la version 0.22.1 de l’édition de la communauté, née de ce dépôt pour être plus stable et mieux testée. | MIT |
| 5 | [video-use](https://github.com/browser-use/video-use/tree/43cfc566833548093455c9d4a46bd69913b7e552) | Idée reprise. Une coupe se juge sur le film rendu, pas sur la liste des plans. Dérush relit donc la vidéo finie, image par image. Le montage par une IA existait déjà ici. | MIT |
| 6 | [Three.js](https://github.com/mrdoob/three.js/tree/050286de156c9fefaa89d3cc578ec6f81af8d22c) | Déjà là, version 0.187.0. Les pages éclairées par Glint gardent la version que Glint embarque. | MIT |
| 7 | [Whisper](https://github.com/openai/whisper) | Déjà là, modèle large-v3-turbo, sur ton ordinateur. | MIT |
| 8 | [Motion](https://github.com/motiondivision/motion/tree/95c12c662dafdc03a923567d930a132b33e585f4) | Idée reprise. La bibliothèque sert aux sites web. Ses deux réglages de ressort, la durée à l’œil et la part de rebond, entrent dans les pages d’animation. | MIT |
| 9 | [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo/tree/22fff65cd23c05393e3a54438e20b2499518ff4d) | Non retenu. Il écrit un court à partir d’un sujet, avec des images de banque et une voix de synthèse. Dérush part de tes rushes. Les sous-titres mot à mot existaient déjà. | MIT |
| 10 | [Godot](https://github.com/godotengine/godot/tree/1d0a6fe97e8e19781f4915dafa6f745f795ce73e) | Non retenu. C’est un moteur de jeux. | MIT |
| 11 | [FFmpeg](https://github.com/FFmpeg/FFmpeg) | Déjà là. Il lit, coupe et encode presque tout ce que Dérush touche. | LGPL ou GPL selon la version installée |
| 12 | [GSAP](https://github.com/greensock/GSAP) | Déjà là, version 3.15.1, dans le moteur de rendu et dans HyperFrames. | [Standard No-Charge](https://gsap.com/standard-license) |
| 13 | [Impeccable](https://github.com/pbakaus/impeccable/tree/773cfb9aefdccdb149e725118cd44f83cc9b120f) | Déjà là. Sa critique de la hiérarchie et du texte nourrit [la relecture](../competences/animation-illustree/relecture.md). | Apache-2.0 |
| 14 | [Remotion](https://github.com/remotion-dev/remotion/tree/f7bf0e882db6f7b06e0069bb418c6792f1ec2473) | Déjà là, version 4.0.548. C’est le moteur de rendu. | Licence Remotion |
| 15 | [Upscayl](https://github.com/upscayl/upscayl/tree/a00d55fee90e0f9435d5eaa86e76700df8199af8) | Rien à ajouter. Il s’appuie sur Real-ESRGAN, que l’agrandisseur de Dérush emploie déjà. | AGPL-3.0 |
| 16 | [LosslessCut](https://github.com/mifi/lossless-cut/tree/89a3d70d40ef6deaae8b7e72c283917b2289374e) | Idée reprise. Le bouton **Extraire** copie un passage d’un rush sans le réencoder. Le code est écrit pour Dérush. | GPL-2.0 |
| 17 | [Anime.js](https://github.com/juliangarnier/anime) | Déjà là, version 4.5.0, dans le moteur de rendu. | MIT |
| 18 | [HyperFrames](https://github.com/heygen-com/hyperframes/tree/1d6a8392ec771cc74550b8f9c9b1359dc66b277e) | Déjà là, version 0.9.64. C’est le second moteur de rendu. | Apache-2.0 |
| 19 | [Taste Skill](https://github.com/Leonxlnx/taste-skill/tree/952435f63acece7d2fcb4b4d3c1786c1c43603e0) | Déjà là. Ses principes du mouvement motivé nourrissent [la relecture](../competences/animation-illustree/relecture.md). | MIT |
| 20 | [OpenMontage](https://github.com/OpenMontageInc/OpenMontage/tree/4daa0566053be270ee6109dee0b0c940bcce7301) | Déjà étudié pour [le Studio mouvement](SOURCES-MOUVEMENT.md). Direction, plans et mixage y ont chacun leur étape. | AGPL-3.0 |

## Le guide et Glint

Le guide décrit un petit studio d’animation. Il ne donne pas de licence, alors ses idées sont réécrites pour Dérush, sans son texte ni son code. En viennent l’horloge commune à l’image et au son, l’ordre d’un geste (les yeux, l’élan, l’action, le retour), les planches de contrôle et le tableau de sept lignes.

Il cite [Glint](https://github.com/flxrnc/glint/tree/5f23d1f1f4d407e7799ff4bed2a3337496298704) de flxrnc, sous licence MIT. Dérush télécharge son moteur à la première utilisation, dans son propre dossier, à cette révision et après avoir vérifié son empreinte. Deux pages de départ s’en servent, **Mascotte en 3D** et **Objet filmé**. Ses conseils de lumière et de cadre sont adaptés dans [la fiche « Éclairer et filmer un objet »](../competences/animation-illustree/lumiere.md).

## Ce qui est nouveau

- **Extraire.** Dans l’aperçu d’un rush, choisis un passage puis **Extraire**. Dérush copie les images et le son tels quels dans le dossier `passages` du projet. Une vidéo ne part que d’une image complète : le fichier peut commencer un peu avant ton choix, et Dérush dit de combien.
- **Raccords.** Une vidéo finie de quinze minutes au plus est relue image par image. Une image oubliée entre deux plans, une image noire, un plan qui saccade, des éclairs trop rapprochés ou un claquement à la coupe apparaissent dans ses contrôles.
- **Bruitages.** Trente sons calculés se posent sur les gestes d’une animation : un saut, un choc, une cloche. La musique s’efface un instant sous les chocs.
- **Relecture.** Cinq planches montrent le film entier, l’arc des gestes rapides, chaque contact, la couture d’une boucle et la lisibilité sur un petit écran.
- **Flou de mouvement.** Les images sont mélangées en vraie lumière. Un reflet qui file garde son éclat au lieu de devenir gris.

## Ce que les essais mesurent

- [Le passage extrait](../outils/essai-passages.mjs) est comparé à l’original, image par image, pour plusieurs formats de caméra. Un son que FFmpeg recopie sans savoir le relire est refusé.
- [Les raccords](../outils/essai-raccords.mjs) sont essayés sur des vidéos fabriquées avec un défaut connu, puis sans défaut. Un volet, un fondu, un éclair voulu ou une percussion posée sur la coupe ne doivent pas être signalés.
- [Les bruitages](../outils/essai-bruitages.mjs) sont relus dans le fichier : l’instant, le niveau, la musique qui s’efface. Une mesure ne dit pas si un son est beau. Écoute avant de publier.
- [La mascotte](../outils/essai-mascotte.mjs) et [la relecture](../outils/essai-relecture.mjs) vérifient les calculs. Le jeu d’un personnage se juge à l’œil.
