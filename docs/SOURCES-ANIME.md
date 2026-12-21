# Dessin animé · Les vingt projets étudiés

Le [banc de dessin](DESSIN-ANIME.md) part de deux dessins qui doivent rester identiques au début et à la fin de chaque proposition. La personne peut retoucher les poses, tenir une image, protéger une coupe et réécouter le film. Le choix des outils dépend de ces gestes.

Les liens ouvrent les révisions consultées. La colonne « Code » reprend le repère du dépôt à cette révision. Pour les poids, les voix et les composants intégrés, consulter leurs notices distinctes. Les étoiles, les promesses de vitesse et les exemples du billet ne servent pas de critères de réussite.

| N° | Projet | Choix pour Dérush | Code |
| --- | --- | --- | --- |
| 1 | [ToonCrafter](https://github.com/Doubiiu/ToonCrafter/tree/b0c47ff339c5e5ec45b84d0c6587850f242d41ef) | Retenu. Propose 14 dessins entre deux clés rapprochées. Dérush conserve les deux originaux, protège les coupes et présente une comparaison avant insertion. | Apache-2.0 |
| 2 | [FramePack](https://github.com/lllyasviel/FramePack/tree/97fe5dbe06ac1f337ece08935b1076a35eefeeb9) | La génération d’une vidéo depuis une image ne donne pas les deux poses de référence du plan. Pas de second générateur pour ce besoin. | Apache-2.0 |
| 3 | [AnimateDiff](https://github.com/guoyww/AnimateDiff/tree/e92bd5671ba62c0d774a32951453e328018b7c5b) | Animer des images de diffusion demande une combinaison de modèles. La tenue d’un contour précis reste à contrôler sur les dessins. | Apache-2.0 |
| 4 | [OpenToonz](https://github.com/opentoonz/opentoonz/tree/c09fc4483c18d1ae985f31ac593c92a156e47e5d) | Retenu. Une colonne de PNG numérotés et leurs durées de pose constituent une scène éditable. Le moteur de rendu permet de contrôler le retour image par image. | Voir les notices du dépôt |
| 5 | [Tahoma2D](https://github.com/tahoma2d/tahoma2d/tree/0ca33cb8af95d8b1648889d336e50e23dd9cfb2b) | Autre atelier de dessin. La série PNG reste réutilisable ailleurs. La compatibilité de la scène native a été testée dans OpenToonz uniquement. | Voir les notices du dépôt |
| 6 | [ComfyUI](https://github.com/Comfy-Org/ComfyUI/tree/1d52500c4fc7e10521c0dca67363dacf8f90a913) | L’assemblage libre de modèles demande un serveur et des extensions. Dérush garde un calcul local borné à deux clés et des réglages contrôlés. | GPL-3.0 |
| 7 | [ControlNet](https://github.com/lllyasviel/ControlNet/tree/ed85cd1e25a5ed592f7d8178495b4483de0331bf) | Utile pour conditionner une image par un contour ou une pose. Pour ce plan, garder les dessins maîtres évite de les redessiner. | Apache-2.0 |
| 8 | [Style2Paints](https://github.com/lllyasviel/style2paints/tree/a0d164d6a8a69fa4a87139bcd193291057f4ca39) | La mise en couleur d’un croquis est un autre choix artistique. Le nuancier, la retouche et l’import de dessins déjà colorés restent possibles. | Apache-2.0 |
| 9 | [IC-Light](https://github.com/lllyasviel/IC-Light/tree/bcf3f29ca85be8a4686215f477b546f5030be8b7) | Le rééclairage peut changer la lumière de la scène entre deux poses. Pour une caméra fixe, le contrôle du décor porte sur les différences des deux clés. | Apache-2.0 |
| 10 | [StoryDiffusion](https://github.com/HVision-NKU/StoryDiffusion/tree/8de45e424887766fdd84dc917436ff8605f00149) | L’identité entre plusieurs plans se vérifie avec des références. Dérush a déjà un carnet de série et des fiches de personnages. | Apache-2.0 |
| 11 | [LivePortrait](https://github.com/KlingAIResearch/LivePortrait/tree/9b294b3d0536135442ea73cb01e6cb3ca7029dd3) | Le mouvement d’un portrait guidé par une autre vidéo ne correspond pas à une série libre de dessins. | Voir les notices du dépôt |
| 12 | [LatentSync](https://github.com/bytedance/LatentSync/tree/a229c3948406bc2cf6eaf4873e662e70c6a04746) | Synchroniser des lèvres avec des paroles demande un visage et un dialogue. Aucun de ces éléments dans les deux exercices. | Apache-2.0 |
| 13 | [Talking Head Anime 3](https://github.com/pkhungurn/talking-head-anime-3-demo/tree/8946939ec7b417f443d7b0e3fcd97384313fcdb8) | Le pilotage d’un portrait préparé pour ce modèle ne convient pas à tous les objets ou animaux. | MIT |
| 14 | [Anime4K](https://github.com/bloc97/Anime4K/tree/7684e9586f8dcc738af08a1cdceb024cc184f426) | Retenu. Filtre de finition optionnel pour les sorties Full HD et 4K. Comparer les lignes fines avec l’agrandissement classique. | MIT |
| 15 | [RIFE](https://github.com/hzwer/ECCV2022-RIFE/tree/5d8adbdd40e12c2c8f91930eff838aebe561c086) | Dérush dispose déjà du ralenti fluide avec RIFE dans ses moteurs de pixels. Une pose tenue sur la feuille doit rester immobile. | MIT |
| 16 | [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN/tree/a4abfb2979a7bbff3f69f58f58ae324608821e27) | Le modèle animevideov3 est déjà pris en charge par l’agrandisseur de Dérush. Il n’est pas appliqué après Anime4K. | BSD-3-Clause |
| 17 | [Video2X](https://github.com/k4yt3x/video2x/tree/7db9c18d6278bbad9c3eda0e4e4ae210f9a688eb) | Support technique d’Anime4K. Seuls son programme, ses bibliothèques et le filtre retenu sont extraits du paquet. Aucune autre famille de modèles n’est installée avec ce filtre. | AGPL-3.0 |
| 18 | [ACE-Step](https://github.com/ACE-Music/ACE-Step/tree/2571b814cadfee592e10db0daa14a629148981e9) | La composition musicale demande des choix de style, de durée et de droits propres à chaque film. Les exemples utilisent de courts sons synthétisés. | Apache-2.0 |
| 19 | [MMAudio](https://github.com/hkchengrex/MMAudio/tree/974010a026c731054592d8f777218bd9d85a6c24) | Les effets déduits d’une vidéo ne sont pas nécessaires pour un accent sur une pose précise. La piste stéréo est calculée au même instant que le dessin. | MIT |
| 20 | [Style-Bert-VITS2](https://github.com/litagin02/Style-Bert-VITS2/tree/66de777e06392c0f313600be03c43ef96658b244) | La synthèse d’une voix japonaise relève d’un choix de voix et de modèle pour une réplique. Aucune voix fournie ou requise ici. | AGPL-3.0 |

## Versions employées par le programme de préparation

- [ToonCrafter](https://github.com/Doubiiu/ToonCrafter/tree/b0c47ff339c5e5ec45b84d0c6587850f242d41ef) et [ses poids du 512 × 320](https://huggingface.co/Doubiiu/ToonCrafter/tree/7c56c5a23d9f8a9d99398e2a2491fff4bd6cffaf). Dérush prolonge chaque bord horizontal de 16 lignes et retire ces marges au retour. Les 14 dessins intermédiaires sont les seuls à sortir du décodeur vers la feuille.
- [OpenToonz 1.8.0](https://github.com/opentoonz/opentoonz/releases/tag/v1.8.0) pour une scène avec une colonne de dessins et son rendu par `tcomposer`. [innoextract 1.9](https://github.com/dscharrer/innoextract/releases/tag/1.9) extrait le programme dans le dossier utilisateur de Dérush.
- [Video2X 6.4.0](https://github.com/k4yt3x/video2x/releases/tag/6.4.0) porte le filtre `anime4k-v4-a+a` de la famille [Anime4K](https://github.com/bloc97/Anime4K). Le programme fonctionne séparément par Vulkan.

Les trois outils facultatifs sont préparés sur l’ordinateur. Les sources et les empreintes des archives sont dans [le programme de préparation](../outils/preparer-anime.mjs). Les paquets Python sont fixés par [version et empreinte](../outils/tooncrafter-windows.txt). Aucun exécutable ni poids de ces dépôts n’est livré dans le code de Dérush.

## Ce que les essais mesurent

Le [test du banc](../outils/essai-dessin-anime.mjs) distingue le calcul automatique, la fidélité des dessins, les mesures du fichier rendu et le regard de la personne. Un plan peut avoir une durée exacte et déformer une aile. Une variation anormale invite à regarder le raccord. Le choix d’insérer ou de reprendre un dessin revient toujours à la personne.
