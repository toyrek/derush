# Ce que Dérush doit à d'autres

Dérush s'appuie sur le travail de beaucoup de monde. Voici ce qui est livré dans ce dépôt, ce qui est installé chez toi,
et sous quelle licence.

## Applications à télécharger

- Les installateurs incluent [Node.js](https://nodejs.org/) avec sa licence et ses mentions tierces dans `moteur/LICENSE-Node.txt`, ainsi que npm, npx et les licences qui les accompagnent. [uv](https://github.com/astral-sh/uv) est distribué sous la licence MIT, fournie dans `moteur/LICENSE-uv.txt`. [Versions et empreintes des archives](outils/distribution/versions.json).
- Les programmes d’installation et de lancement Windows sont construits avec [NSIS](https://nsis.sourceforge.io/License). Les paquets Debian déclarent FFmpeg comme dépendance. Pour préparer les outils vidéo manquants, Dérush peut télécharger directement les binaires GPL de [Jellyfin FFmpeg](https://github.com/jellyfin/jellyfin-ffmpeg/releases) après accord. [Archives et empreintes](lib/ffmpeg-portable.json).
- Les illustrations, la musique et les bruitages de « Japon en train » sont originaux. Les [sources de l’exemple](modeles/demo-japon/sources) font partie du dépôt. Les [polices](public/polices/LICENCES.md) et les marques conservent leurs conditions respectives.

## Livré dans ce dépôt

| Quoi | Où | Auteur | Licence |
|---|---|---|---|
| Compétences « réseaux » (51) | `competences/` | Frank Heijdenrijk — social-media-skills/skills | MIT |
| Compétences « viral » (7) | `competences/` | Vyral — vyralcontent/content-skills | MIT |
| Compétences Instagram (13, `ig-…`) et YouTube (11, `yt-…`) | `competences/` | Jake Schincariol — instagram-agent-skill, youtube-agent-skill | MIT |
| Compétences ElevenLabs (7) | `competences/` | ElevenLabs — elevenlabs/skills | MIT |
| ffmpeg-skill et les compétences de montage (12) | `competences/` | kajisho5 | MIT |
| Compétences de montage trouvées dans l'annuaire skills.sh (31, plus les deux de la ligne suivante : montage, son, musique, motion design, formats ; liste dans `competences/LICENCES.md`) | `competences/` | calesthio, iart.ai, Melvyn Malherbe, Charlie Hills, Ethan Woo, Louise de Sadeleer, Digital Samba, Leonxlnx, Sri Nath, Agam More, edotheDev, Frank Heijdenrijk | MIT |
| `video-prompting` et `raccords-en-mouvement` | `competences/` | Square Zero Labs ; HeyGen, Inc. (HyperFrames) | Apache-2.0 |
| Compétence `motion-design` (les principes du mouvement : intention, rythme, courbes, chorégraphie) | `competences/` | LottieFiles — motion-design-skill | MIT |
| Compétence `derush-serie-animee` (une série animée en images générées, sans que le personnage change) | `competences/` | IABAI, d'après la méthode d'un article public de Movez (12 novembre 2026), réécrite | celle de Dérush |
| Compétence `sons-openverse` (chercher des sons libres, noter leurs crédits) | `competences/` | IABAI | celle de Dérush |
| Compétence `derush-viralite` (analyser une vidéo avant de la publier) | `competences/` | IABAI | celle de Dérush |
| Compétences `derush-createur` (dresser le profil d'un créateur) et `derush-publier` | `competences/` | IABAI | celle de Dérush |
| Logos des services | `public/logos/` | Simple Icons | CC0 1.0 (les marques restent à leurs détenteurs) |
| Icône et logo Higgsfield | `public/logos/higgsfield.svg`, `public/logos/higgsfield.png` | [Higgsfield AI](https://github.com/higgsfield-ai/skills/tree/27000402070db19d958789d05b3b52b6f4718d7c/assets) | [MIT](public/logos/higgsfield-LICENCE.txt), marque de Higgsfield AI |
| Polices Anton, Archivo Black, Bebas Neue, Montserrat, Playfair Display, Poppins (droits de chacune et texte de la licence dans `public/polices/LICENCES.md` et `OFL.txt`) | `public/polices/` | leurs auteurs, via Google Fonts | SIL Open Font License 1.1 |
| Police Permanent Marker | `public/polices/` | Font Diner, via Google Fonts | Apache 2.0 |
| Polices Geist, Geist Mono et Geist Pixel | `public/polices/` | The Geist Project Authors (Vercel), paquet npm `geist` 1.9.2 | SIL Open Font License 1.1 |
| Compétences `hyperframes`, `hyperframes-cli`, `hyperframes-registry` (adaptées : commande `derush-hyperframes`, sans télémétrie ni avis envoyés) | `competences/` | HeyGen, Inc. (HyperFrames 0.9.64) | Apache-2.0 |
| Compétences `bang-motion` (ouvertures, typographie animée, motion design) et `lottie` (animations Lottie) | `competences/` | Bang Tutorial ; Diffusion Studio Inc. | MIT |
| Compétence `styles-video` : 96 recettes de style et 3 guides face caméra (adaptés : en-tête et outils de Dérush, noms et index en français, liens vers des vidéos d'autres créateurs retirés) | `competences/styles-video/` | nexu-io, OpenDesign (OpenMotion, commit 2b57cf6) | Apache-2.0 |
| Icône d'HyperFrames | `public/logos/hyperframes.png` | HeyGen, Inc. (dépôt sous Apache-2.0) | montrée seulement pour dire quel moteur Dérush installe |
| Logos IABAI, Dérush et YABAÏ | `public/marque/`, `public/icone.svg` | IABAI / YABAÏ | marques de l'association : la licence GPL-3.0 de Dérush ne donne pas de droit sur elles |
| Compétence `genres-video` : 42 fiches de montage par genre (adaptées : en-tête de Dérush, noms et index en français, moteur et habillages d'origine non repris) | `competences/` | Viprasol Tech (Claude Video Editing Skills) | MIT |
| Compétence `tableaux-en-mouvement` : un moteur de dessin (53 scènes, 45 transitions) et 53 fiches de styles d'art ; 32 fiches de matières de dessin ; 15 fiches de styles de mouvement (noms, index et méthode en français écrits pour Dérush) | `competences/tableaux-en-mouvement/` | alchaincyf, 花叔 (huashu-art-motion) ; Alex Greenshpun (anidoodle) ; Vincentwei1021 (mg-styles-15) | MIT ; Apache-2.0 (anidoodle) ; les polices du moteur : SIL OFL 1.1 |
| Compétence `motionmaxxing` : la direction d'un motion design et 13 documents (adaptée : outils de Dérush ; son moteur, ses scripts et GSAP ne sont pas repris) | `competences/motionmaxxing/` | Tejas Makwana | Apache-2.0 |
| La page de départ « encre » des toiles (adaptée de WebGL Fluid Simulation) | `modeles/toiles/encre/fluide.js` | Pavel Dobryakov | MIT |
| Compétence `animation-illustree` : la relecture, le jeu et la lumière d'une animation (fiches adaptées en français ; les pages de départ sont écrites pour Dérush) | `competences/animation-illustree/` | IABAI, d'après Leonxlnx (Taste Skill), Paul Bakaus (Impeccable) et flxrnc (Glint, commit 5f23d1f) | MIT (Taste Skill, Glint) ; Apache-2.0 (Impeccable) |
| Compétence `huashu-motion` : la direction d'un film et 41 documents, dont 16 mondes musicaux et 3 partitions d'exemple (adaptée : outils de Dérush ; son outil, son studio et son moteur de film ne sont pas repris) | `competences/huashu-motion/` | Huashu, 花叔 (huashu-motion) | MIT |
| Le compositeur de musique et le traceur de temps de `derush-musique` : 12 fichiers repris sans un octet de changé (leur taille et leur empreinte sont dans `lib/musique/LISEZ-MOI.md`) | `lib/musique/` | Huashu, 花叔 (huashu-motion) | MIT |
| Les idées de la porte des IA (un serveur MCP dans le logiciel de montage, chaque geste d'une IA joué sous les yeux et annulable, l'extension de l'app Claude, la section de Codex), des transitions centrées sur la coupe, des quatre courbes de fondu, de la recherche par ce qu'on voit (étiquettes d'Apple Vision dites en mots de tous les jours), de « Couper sur le temps », d'« Égaliser le son » et de l'export par niveau sonore. Le code est celui de Dérush, écrit pour lui ; seules les formules des courbes de fondu sont les mêmes. | `lib/porte-ia.mjs`, `lib/porte-ia-outils.mjs`, `lib/porte-apps.mjs`, `public/porte.js`, `lib/etiquettes.mjs`, `lib/gestes.mjs`, `public/moteur.js` (`niveauFondu`), `lib/commun.mjs` (transitions) | Robbie Tilton — Editroom (© 2026 Wonder Assembly LLC) | MIT |

Le détail compétence par compétence (source, version, ce qui a été retiré) est dans
[competences/LICENCES.md](competences/LICENCES.md), avec le texte des licences dans `competences/licences/`.
Les logos et leurs règles d'usage sont décrits dans [public/logos/LISEZMOI.md](public/logos/LISEZMOI.md).

## Installé chez toi par Dérush (jamais livré ici)

| Quoi | Pour quoi | Licence |
|---|---|---|
| [Client TypeScript Higgsfield 0.2.6](https://www.npmjs.com/package/@higgsfield/client) et [CLI Higgsfield 1.2.5](https://www.npmjs.com/package/@higgsfield/cli) | Accès facultatif aux effets vidéo, selon le mode choisi | MIT pour ces paquets. Le service de génération est soumis aux conditions de Higgsfield. |
| [OpenToonz 1.8.0](https://github.com/opentoonz/opentoonz/tree/v1.8.0) et [innoextract](https://github.com/dscharrer/innoextract/tree/1.9) | Ouvrir et retoucher une scène de dessin animé. innoextract sert à installer OpenToonz. | Voir les notices d’OpenToonz, de ses composants et d’innoextract dans leurs dépôts |
| [ToonCrafter](https://github.com/Doubiiu/ToonCrafter/tree/b0c47ff339c5e5ec45b84d0c6587850f242d41ef) | Proposer les dessins entre deux poses | Code sous Apache-2.0. Pour les poids et les dépendances, voir [les sources de l’atelier](docs/SOURCES-ANIME.md). |
| [Anime4K](https://github.com/bloc97/Anime4K) et [Video2X 6.4.0](https://github.com/k4yt3x/video2x/releases/tag/6.4.0) | Affiner le dessin agrandi avec un programme séparé | MIT pour Anime4K, AGPL-3.0 pour Video2X |
| Remotion | Le moteur de rendu (animations, titres, sous-titres) | Licence Remotion : gratuit pour les particuliers et les structures de trois personnes au plus, licence payante au-delà — https://remotion.dev/license |
| Les bibliothèques du kit de rendu : three, @react-three/fiber, @react-three/postprocessing, animejs, konva, react-konva, lottie-web, planck, regl, scenejs, zdog, React | Animer, la 3D, les effets de lumière de la 3D | MIT |
| postprocessing (avec n8ao, maath, three-stdlib) | Les effets de lumière de la 3D | Zlib (n8ao : ISC ; maath, three-stdlib : MIT) |
| Rapier (@dimforge/rapier3d-compat) | La physique en 3D | Apache-2.0 |
| GSAP 3.15.1 (dans le kit de rendu) | Animer, pour les vidéos écrites par l'IA | Licence « Standard No-Charge » de Webflow : gratuite, aussi pour un usage commercial ; elle interdit de s'en servir pour un outil d'animation visuelle sans code qui concurrence Webflow — https://gsap.com/standard-license |
| Lucide (`lucide-react` 1.74.0, dans le kit de rendu) | Plus de 2 000 icônes | ISC ; les icônes reprises de Feather : MIT |
| L'effaceur de texte : onnxruntime 1.31.1, opencv-python-headless 4.14.0.94, le modèle LaMa (big-lama, port ONNX de Carve/LaMa-ONNX) | Effacer le texte incrusté d'un rush | MIT (onnxruntime) ; Apache-2.0 (OpenCV, LaMa) |
| [Meta SAM 2.1 Hiera Tiny, conversion ONNX](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX/tree/b9034919d2d898944252ac8984061e0efa48ed21), modèle facultatif téléchargé à la demande | Détourer un objet avec un cadre et des points dans les effets locaux | Apache-2.0 |
| yt-dlp 2026.10.26 (téléchargé au premier lien de « Comme cette vidéo ») | Télécharger une vidéo de référence depuis TikTok, Instagram ou YouTube, pour en étudier le style | The Unlicense ; l'exécutable autonome contient du code sous GPLv3+ |
| HyperFrames 0.9.64 (HeyGen), et ce qu'il installe (sharp, puppeteer-core…) | Le second moteur de rendu : des vidéos écrites en HTML, et environ 450 blocs | Apache-2.0 (son catalogue : Apache-2.0, quelques blocs MIT ou OFL) ; il embarque GSAP (licence de Webflow ci-dessus) |
| Compétences Remotion (remotion-dev/skills) | Les fiches que l'IA lit pour Remotion | Pas de licence de redistribution : téléchargées chez toi depuis leur dépôt officiel |
| Les fiches de Lemo-Opuscar (Lemomo / LemoLab), seulement si tu cliques « Télécharger » dans le bouton Styles | 99 styles de film à faire en code (« Films en 99 styles ») | CC BY-NC 4.0, avec la permission de s'en servir pour ses propres films, même commerciaux ; elles ne se redonnent pas, donc Dérush les prend chez toi, à la source, et vérifie chaque fichier. « Memphis Diorama » est de EianLu, « Crayon World 3D » de 2nd1st |
| Rough.js, three.quarks, quarks.core, simplex-noise (dans le kit de rendu) | Le trait de main, les particules et le bruit des toiles | MIT |
| Glint (`flxrnc/glint`, commit 5f23d1f, avec le three.js r160 qu'il contient), à la première animation qui s'en sert | La lumière, la caméra et le flou des pages « Mascotte en 3D » et « Objet filmé » | MIT (Glint : © 2026 flxrnc ; three.js : MIT) |
| Manim 0.22.1, seulement si tu le demandes | Des maths animées | MIT |
| RIFE : `rife-ncnn-vulkan` 20221029 (nihui) et le modèle RIFE 4.6 (hzwer), seulement si tu cliques « Installer » (Connexions › Ralenti fluide), sur Mac | Inventer les images d'un ralenti | MIT (rife-ncnn-vulkan : © 2020 nihui ; Practical-RIFE : © 2021 hzwer) ; ncnn : BSD-3-Clause (Tencent) |
| Real-ESRGAN : `realesrgan-ncnn-vulkan` 20220424 (v0.2.5.0) et les modèles realesr-animevideov3 et RealESRGAN_x4plus, seulement si tu cliques « Installer » (Connexions › Agrandisseur), sur Mac | Agrandir une image ou une vidéo en inventant les détails | BSD-3-Clause (Real-ESRGAN : © 2021 Xintao Wang) ; MIT (Real-ESRGAN-ncnn-vulkan : © 2021 Xintao Wang) ; ncnn : BSD-3-Clause (Tencent) |
| Real SFX (Clipwing/skills), à la version examinée | Poser de vrais sons à l'image près | Scripts sous licence MIT ; sons d'interface uisfx : code MIT, sons CC0 (d'après son README). Fait par Alexander Korbanov |
| Earshot (Leonxlnx/earshot), facultatif | Écouter, choisir, fabriquer des sons, sur ton ordinateur | MIT (Leon Lin) ; ses modèles : CLAP (Apache-2.0), AST (BSD-3-Clause) |
| Whisper large-v3-turbo (MLX ou faster-whisper) | Le texte des vidéos, sur ton ordinateur | MIT |
| Demucs | Séparer la voix de la musique | MIT |
| FFmpeg | Lire, couper, encoder | LGPL / GPL selon la version installée |
| Blender (facultatif) | La 3D réaliste | GPL |
| uv | Installer les moteurs Python | MIT / Apache 2.0 |
| Claude Code | L'IA qui monte (compte Claude) | Conditions d'Anthropic |
| Codex | L'IA qui monte (compte ChatGPT) | Apache 2.0 (l'outil), conditions d'OpenAI (le service) |
| Antigravity CLI (commande `agy`) | L'IA qui monte (compte Google, Gemini) | Conditions de Google |

## Services en ligne (avec tes comptes)

ElevenLabs (son, voix, images, vidéos générées), Treg (publication sur les réseaux), Google Drive, et les réseaux
eux-mêmes (TikTok, YouTube, Instagram, LinkedIn) : chacun a ses conditions et ses tarifs. Dérush ne publie et ne génère
rien avec eux sans que tu le demandes.

Openverse (WordPress) sert à chercher des sons libres, sans compte. Les sons gardent la licence de leurs auteurs : Dérush
ne télécharge que le domaine public (CC0, marque du domaine public) et la licence CC BY, et note chaque crédit dans
`CREDITS.md`, dans ta bibliothèque de sons.

## Carte des trajets

Le fond hors ligne utilise les [terres de Natural Earth au 1/50 millions](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/),
dans le [domaine public](https://www.naturalearthdata.com/about/terms-of-use/). Le script `outils/preparer-terres.mjs`
arrondit les points au millième de degré et compresse les contours du
[fichier de départ](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson).
Les traits entre les étapes illustrent une progression, sans décrire de chemin routier.
