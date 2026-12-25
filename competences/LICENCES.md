# Les compétences livrées avec Dérush

Ces compétences (« skills ») sont lues directement par l’IA qui monte, Claude, Codex ou Gemini : Dérush les relie dans chaque dossier de travail (`.claude/skills/` et `.agents/skills/`).
Celles que la personne ajoute elle-même (Connexions › Compétences, ou `node derush.mjs competences ajouter`) ne sont pas livrées : elles sont téléchargées chez elle, avec leur provenance et leur licence dans leur `SOURCE.md`.
Les compétences Remotion (remotion-dev/skills) n’ont pas de licence de redistribution : Dérush les télécharge chez toi à l’installation, depuis leur dépôt officiel.
Real SFX (Clipwing/skills) et le guide d’Earshot (Leonxlnx/earshot) ne sont pas livrés non plus : Dérush les télécharge chez toi, à la version qu’il a examinée (voir `lib/sons.mjs`).

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `sons-openverse` | Montage | écrite pour Dérush (API Openverse, sans clé) | celle de Dérush | IABAI |
| `derush-createur` | Réseaux sociaux | écrite pour Dérush (lecture des comptes du créateur avec Treg, en lecture seule) | celle de Dérush | IABAI |
| `derush-viralite` | Réseaux sociaux | écrite pour Dérush (grille d'analyse et repères datés, sources citées dans `reperes.md`) | celle de Dérush | IABAI |
| `derush-piloter` | Montage | écrite pour Dérush (pilotage MCP, livraison, notation et révision) | celle de Dérush | IABAI |
| `derush-voix-invitee` | Montage | écrite pour Dérush (script oral, direction de lecture, prise sur téléphone et retour par MCP) | celle de Dérush | IABAI |
| `derush-publier` | Réseaux sociaux | écrite pour Dérush (publication avec Treg, seulement sur demande) | celle de Dérush | IABAI |
| `derush-reperer` | Montage | écrite pour Dérush (repérage dans les rushes sur la carte NVIDIA, sans rien envoyer en ligne : commande `derush-medias`) | celle de Dérush | IABAI |
| `derush-serie-animee` | Montage | écrite pour Dérush (une série animée en images générées, sans que le personnage change ; d'après la méthode d'un article public de Movez, 12 novembre 2026, réécrite) | celle de Dérush | IABAI |
| `audio-production` | Montage | https://github.com/kajisho5/audio-production-skill | MIT | kajisho5 |
| `blender-skill` | Montage | https://github.com/kajisho5/blender-skill | MIT | kajisho5 |
| `color-grading` | Montage | https://github.com/kajisho5/color-grading-skill | MIT | kajisho5 |
| `ffmpeg-skill` | Montage | https://github.com/kajisho5/ffmpeg-skill | MIT | kajisho5 |
| `imagemagick-skill` | Montage | https://github.com/kajisho5/imagemagick-skill | MIT | kajisho5 |
| `media-analysis` | Montage | https://github.com/kajisho5/media-analysis-skill | MIT | kajisho5 |
| `motion-graphics` | Montage | https://github.com/kajisho5/motion-graphics-skill | MIT | kajisho5 |
| `nle-bridge-skill` | Montage | https://github.com/kajisho5/nle-bridge-skill | MIT | kajisho5 |
| `qc-skill` | Montage | https://github.com/kajisho5/qc-skill | MIT | kajisho5 |
| `remotion-ffmpeg-skill` | Montage | https://github.com/kajisho5/remotion-ffmpeg-skill | MIT | kajisho5 |
| `subtitle-skill` | Montage | https://github.com/kajisho5/subtitle-skill | MIT | kajisho5 |
| `thumbnail-skill` | Montage | https://github.com/kajisho5/thumbnail-skill | MIT | kajisho5 |
| `ai-music-and-sound` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `ai-voiceover` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `analytics-and-reporting` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `audience-research` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `batch-content-plan` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `before-after-and-transformation` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `behind-the-scenes-and-founder` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `brand-profile` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `campaign-and-launch-planning` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `capcut` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `caption-writer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `captions-and-clipping` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `carousel-writer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `collabs-and-cross-promotion` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `community-management` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `competitor-analysis` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `content-calendar` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `content-pillars` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `content-recycling` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `cross-platform-repurposing` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `educational-content-and-how-to` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `hashtag-strategy` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `hook-writer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `idea-generation-and-ideation` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `instagram-growth` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `instagram-seo` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `livestream-and-realtime` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `meme-and-culture` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `platform-specs-and-validation` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `podcast-and-audiograms` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `profile-optimization` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `quote-cards-and-text-graphics` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `reels-script` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `reply-and-comment-writer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `scripting-and-storyboarding` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `seasonal-and-moment-marketing` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `short-form-video-script` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `social-seo` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `social-strategy` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `story-writer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `storytelling-and-narrative` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `talking-head-and-piece-to-camera` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `thumbnail-design` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `tiktok-growth` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `tiktok-photo-mode` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `tiktok-script` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `trend-jacking` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `ugc-and-influencer` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `viral-captions-and-ctas` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-hooks` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-instagram-reels` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-reverse-engineering` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `viral-short-form` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-short-form-ideas` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-tiktok-content` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `viral-youtube-shorts` | Réseaux sociaux | https://github.com/vyralcontent/content-skills | MIT | Vyral |
| `voice-builder` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `youtube-shorts` | Réseaux sociaux | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `dubbing` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `music` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `sound-effects` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `speech-to-text` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `text-to-speech` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `voice-changer` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `voice-isolator` | Son et voix (ElevenLabs) | https://github.com/elevenlabs/skills | MIT | ElevenLabs |
| `ig-audit` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-caption` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-carousel` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-comment` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-dm` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-human` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-plan` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-profile` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-reel` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-reply` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-repurpose` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-story` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `ig-viral` | Réseaux sociaux (Instagram) | https://github.com/Jakeschincariol/instagram-agent-skill | MIT | Jake Schincariol |
| `yt-audit` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-chapters` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-comment` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-edit` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-package` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-plan` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-retention` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-script` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-seo` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-shorts` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |
| `yt-viral` | Réseaux sociaux (YouTube) | https://github.com/Jakeschincariol/youtube-agent-skill | MIT | Jake Schincariol |

## Ajoutées le 14 novembre 2026 (trouvées dans l’annuaire skills.sh, relues deux fois)

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `analyze-video-editing` | Montage | https://github.com/gitethanwoo/video-editing | MIT | Ethan Woo |
| `audio-mixing-mastering` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `captions-media-accessibility` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `cinematic-trailer-production` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `clipify` | Montage | https://github.com/louisedesadeleer/clipify | MIT | Louise de Sadeleer |
| `clips` | Montage | https://github.com/Melvynx/video-agent-skills | MIT | Melvyn Malherbe |
| `color-grading-finishing` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `cutting-rhythm` | Montage | https://github.com/agamm/video-agent | MIT | Agam More |
| `diagram-animation` | Montage | https://github.com/iart-ai/explainer-video-skills | MIT | iart.ai |
| `documentary-montage-production` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `editing-montage` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `explainer-video` | Montage | https://github.com/iart-ai/explainer-video-skills | MIT | iart.ai |
| `film-taste` | Montage | https://github.com/edothedev/claude-video-kit | MIT | edotheDev |
| `find-broll` | Montage | https://github.com/gitethanwoo/video-editing | MIT | Ethan Woo |
| `motion-effects` | Montage | https://github.com/charlie947/motion-graphics-skills | MIT | Charlie Hills |
| `motion-graphics-direction` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `motion-quality` | Montage | https://github.com/shadcn-labs/snapcn | MIT | Sri Nath (shadcn-labs) |
| `music-supervision-scoring` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `music-video-production` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `nano-banana` | Montage | https://github.com/social-media-skills/skills | MIT | Frank Heijdenrijk |
| `photo-slideshow` | Montage | https://github.com/iart-ai/ecommerce-video-skills | MIT | iart.ai |
| `prise-propre` | Montage | https://github.com/charlie947/reel-editing-skills | MIT | Charlie Hills |
| `raccords-en-mouvement` | Montage | https://github.com/heygen-com/hyperframes | Apache-2.0 | HeyGen, Inc. |
| `sound-design-foley` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `steal` | Montage | https://github.com/Melvynx/video-agent-skills | MIT | Melvyn Malherbe |
| `talking-head-b-roll` | Montage | https://github.com/iart-ai/b-roll-skills | MIT | iart.ai |
| `talking-head-podcast-recut` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `text-message-animation` | Montage | https://github.com/iart-ai/text-message-video-skills | MIT | iart.ai |
| `title-kinetic-typography` | Montage | https://github.com/calesthio/generative-media-skills | MIT | calesthio (generative-media-skills contributors) |
| `video-design` | Montage | https://github.com/digitalsamba/claude-code-video-toolkit | MIT | Digital Samba (avec des parties de taste-skill, Leonxlnx, MIT) |
| `video-prompting` | Montage | https://github.com/Square-Zero-Labs/video-prompting-skill | Apache-2.0 | Square Zero Labs |
| `whiteboard-animation` | Montage | https://github.com/iart-ai/explainer-video-skills | MIT | iart.ai |
| `wrapped-video` | Montage | https://github.com/iart-ai/explainer-video-skills | MIT | iart.ai |

## Ajoutée le 14 novembre 2026, avec les outils de motion

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `motion-design` | Montage | https://github.com/LottieFiles/motion-design-skill | MIT | LottieFiles |


## Ajoutées le 18 novembre 2026 (relues fichier par fichier ; provenance et retraits dans leur `SOURCE.md`)

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `bang-motion` | Montage | https://github.com/bangtutorial/bang-motion | MIT | Bang Tutorial |
| `lottie` | Montage | https://github.com/diffusionstudio/lottie | MIT | Diffusion Studio Inc. |
| `hyperframes` | Montage | https://github.com/heygen-com/hyperframes (v0.9.64, adaptée à Dérush) | Apache-2.0 | HeyGen, Inc. |
| `hyperframes-cli` | Montage | https://github.com/heygen-com/hyperframes (v0.9.64, adaptée à Dérush) | Apache-2.0 | HeyGen, Inc. |
| `hyperframes-registry` | Montage | https://github.com/heygen-com/hyperframes (v0.9.64, adaptée à Dérush) | Apache-2.0 | HeyGen, Inc. |
| `styles-video` | Montage | https://github.com/nexu-io/openmotion (commit 2b57cf6 : 96 recettes de style et 3 guides face caméra, adaptés à Dérush, noms et index en français) | Apache-2.0 | nexu-io (OpenDesign) |

## Ajoutée le 23 novembre 2026 (relue fiche par fiche ; provenance et retraits dans son `SOURCE.md`)

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `genres-video` | Montage | https://github.com/Viprasol-Tech/claude-video-editing-skills (commit 0212f77 : 42 fiches de montage par genre, adaptées à Dérush, noms et index en français ; leur moteur et leurs habillages ne sont pas repris) | MIT | Viprasol Tech |

## Ajoutées le 24 novembre 2026 (les tableaux en mouvement, la direction et la musique de huashu-motion ; provenance, changements et retraits dans leur `SOURCE.md`)

| Compétence | Domaine | Source | Licence | Auteur |
|---|---|---|---|---|
| `tableaux-en-mouvement` | Montage | https://github.com/alchaincyf/huashu-art-motion (commit a97c450 : son moteur de dessin, 53 fiches de styles d'art, 15 documents de méthode) ; https://github.com/alexgreensh/anidoodle (commit 4ae27d2 : 32 fiches de matières de dessin, 9 documents de méthode ; son moteur n'est pas repris) ; https://github.com/Vincentwei1021/mg-styles-15 (commit 46fd009 : 15 fiches de styles de mouvement, la grille du jury). Noms, index et méthode en français écrits pour Dérush. Les polices du moteur : SIL OFL 1.1 ; three.js : MIT. | MIT (huashu-art-motion, mg-styles-15), Apache-2.0 (anidoodle) | alchaincyf (花叔), Alex Greenshpun, Vincentwei1021 |
| `motionmaxxing` | Montage | https://github.com/Tejashmakwana/motionmaxxing (commit 8c8ec0f : sa direction et ses 13 documents de référence, adaptés aux outils de Dérush ; son moteur, ses scripts et GSAP ne sont pas repris) | Apache-2.0 | Tejas Makwana |
| `huashu-motion` | Montage | https://github.com/alchaincyf/huashu-motion (commit f4f38bf : sa direction de réalisateur et 41 documents de référence, dont 16 mondes musicaux et 3 partitions d'exemple, adaptés aux outils de Dérush ; son outil `om`, son studio, son moteur de film, GSAP, ses polices et sa bibliothèque de musiques ne sont pas repris) | MIT | Huashu (花叔) |

La page de départ « encre » des toiles (`modeles/toiles/encre/fluide.js`) est adaptée de WebGL Fluid Simulation de Pavel Dobryakov (https://github.com/PavelDoGreat/WebGL-Fluid-Simulation, commit a2d2929, MIT : `licences/paveldogreat.txt`). Rough.js, three.js, three.quarks et simplex-noise (MIT) ne sont pas livrés : le moteur de rendu les installe chez toi, avec ses autres bibliothèques.

Le compositeur de musique et le traceur de temps de huashu-motion (12 fichiers de son dossier `cli/lib/`, commit f4f38bf, MIT : `licences/alchaincyf-huashu-motion.txt`) sont repris sans un octet de changé hors de ce dossier, dans `lib/musique/` : c'est la commande `derush-musique`. Aucune musique et aucun instrument enregistré ne sont livrés avec.

Les textes complets des licences sont dans `licences/`. Chaque dossier garde aussi sa licence (quand le dépôt en a une) et un `SOURCE.md` qui dit d’où il vient et ce qui a été retiré.

La compétence [animation-illustree](animation-illustree/SOURCE.md) adapte au montage le travail de Leonxlnx sur les mouvements et les diagrammes (Taste Skill, MIT), celui de Paul Bakaus sur la hiérarchie visuelle et la typographie (Impeccable, Apache-2.0), et celui de flxrnc sur la lumière, le cadre, l’histoire, le son et la relecture (Glint, commit 5f23d1f, MIT : `licences/flxrnc-glint.txt`). Les moteurs de ses pages de départ se téléchargent dans le dossier de Dérush.
