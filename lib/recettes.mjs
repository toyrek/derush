// Dérush — recettes pour l'IA : la marche à suivre selon le genre de vidéo, et la boîte à outils.
// Idée reprise des « pipelines » d'OpenMontage (des étapes, ce que chacune produit, ce qu'on y vérifie,
// et les moments où l'on demande l'accord de l'humain), réécrite pour le pack Dérush. Dans Dérush, l'IA travaille
// seule : personne ne lui répond en route. Aucune étape ne doit donc l'arrêter sur une question (elle le faisait
// parfois, sans livrer de vidéo) : l'accord ne s'attend que si l'humain est là pour répondre.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {TYPES_VIDEO} from './commun.mjs';
import {competencesPresentes, listerCompetences} from './competences.mjs';
import {carteNvidia} from './plateforme.mjs';

/** Les étapes communes à toutes les vidéos. */
const ETAPES = [
  {titre: 'Comprendre', fais: 'Lis le brief, regarde le storyboard et les vignettes, lis ce qui est dit. Résume en trois lignes ce que la vidéo doit faire ressentir, et à qui.', verifie: 'Tu sais dire quelle est l’accroche et quelle est la dernière image.'},
  {titre: 'Proposer', fais: 'Écris ton plan en cinq lignes : accroche, déroulé, habillage (effets, titres, sous-titres), son, fin. Dis ce que tu gardes du squelette et ce que tu changes.', verifie: 'Ton plan suit la demande et le brief, et tient en cinq lignes.', accord: 'Si l’humain peut te répondre, attends son accord ; si tu travailles seul (lancé par Dérush), avance, et dis tes choix à la fin.'},
  {titre: 'Fabriquer ce qui manque', fais: 'Crée le contenu des cases à créer (3D, carte, image, animation, voix) d’après leur consigne et leurs fichiers de référence. Range chaque élément dans `rendu/`.', verifie: 'Chaque case a son contenu, à la bonne durée et au bon format.'},
  {titre: 'Monter et habiller', fais: 'Pars du kit `remotion/` : le montage et l’habillage posé dans Dérush y sont déjà. Règle les effets dans `montage.json` (« habillage »), ajoute les tiens, cale-les sur le son.', verifie: 'Regarde des images de chaque transition, une par une : rien ne clignote, rien ne déborde.'},
  {titre: 'Vérifier et livrer', fais: 'Suis « Vérifier avant de livrer » dans LISEZMOI-IA.md. Livre la vidéo, une image de couverture et une fiche de publication (texte, mots-clés, heure conseillée).', verifie: 'Les chiffres mesurés sont dans ton message : durée, format, niveau du son.'},
];

/** Ce qui change selon le genre de vidéo. */
const PAR_TYPE = {
  libre: {
    pour: 'Une vidéo sans modèle imposé.',
    regles: ['Suis le brief avant tout. S’il est vide, ce que l’humain demande dans la conversation fait foi : fais le montage le plus fidèle à ses rushes et à ce qu’il y dit, et dis tes choix à la fin.'],
    reussite: ['La vidéo fait ce que le brief demande.', 'Elle se comprend sans le son.'],
  },
  trend: {
    pour: 'Un montage rythmé pour TikTok, Reels ou Shorts : voyage, sortie, coulisses.',
    regles: [
      'L’accroche tient dans la première seconde : un geste, un mouvement vers la caméra, une question à l’écran.',
      'Les coupes tombent sur les temps de la musique. Mesure-les (pics du son) au lieu de les deviner.',
      'Commence par des coupes franches et des raccords dans le mouvement. Réserve les effets aux vrais changements de lieu, de temps ou de ton.',
      'Quand un objet arrive sur l’objectif, le flou de zoom suffit : pas de flash blanc par-dessus.',
      'Nomme le lieu seulement si cela aide à suivre le voyage. Choisis une incrustation discrète, adaptée au décor.',
      'La fin ne reste jamais sur une image fixe : derrière le carton, l’image continue de bouger.',
      'Les bruitages restent sous la musique : on les sent plus qu’on ne les entend.',
      'Un vlog ou un voyage se raconte : si les rushes parlent peu, propose une voix off à la fin de ta réponse, après avoir livré une première version, avec 3 à 5 questions courtes et numérotées sur des moments précis (contexte/voix-off.md dit comment, et s’il n’en veut pas).',
    ],
    reussite: ['On comprend où l’on est et qui l’on suit en moins de trois secondes.', 'La vidéo boucle bien : la dernière image donne envie de revoir la première.'],
  },
  podcast: {
    pour: 'Un extrait de podcast ou d’interview, à écouter les yeux sur l’écran.',
    regles: [
      'La phrase la plus forte ouvre l’extrait, dans les trois premières secondes.',
      'Si des sous-titres sont demandés, groupe les mots par sens et garde le visage visible.',
      'Un plan « son seul » demande des images : illustre ce qui est dit, sans jamais montrer de vraie violence ni de portrait d’un mineur.',
      'Nomme la personne qui parle la première fois qu’on l’entend.',
      'Vise 30 à 60 secondes. Une idée, pas trois.',
      'La fin dit où écouter la suite.',
    ],
    reussite: ['Sans le son, on suit tout.', 'On sait qui parle et où écouter l’épisode.'],
  },
  face: {
    pour: 'Une personne qui parle à la caméra.',
    regles: [
      'Resserre les blancs et les hésitations, sans couper une respiration qui porte une émotion.',
      'Réserve les titres aux repères que la parole seule ne transmet pas.',
      'Change d’échelle si cela révèle un détail ou appuie une vraie bascule.',
      'Un plan de coupe par-dessus ne dure pas plus de trois secondes.',
    ],
    reussite: ['Aucun temps mort de plus d’une seconde.', 'Le visage reste au-dessus des sous-titres et hors des zones cachées par le réseau.'],
  },
  explication: {
    pour: 'Un sujet expliqué : cartes, chiffres, définitions, schémas.',
    regles: [
      'Une idée par plan. Chaque chiffre, chaque nom propre est écrit à l’écran pendant qu’il est dit.',
      'Ne perds rien de ce qui explique : une définition, une carte ou une animation du squelette se réinterprète, elle ne se remplace pas par un simple décor.',
      'Chaque animation va jusqu’à sa dernière étape avant la coupe.',
      'Les cartes et les données viennent de vraies sources (Natural Earth, IGN, OpenStreetMap…), citées dans la fiche de publication.',
    ],
    reussite: ['Quelqu’un qui ne connaît pas le sujet peut le résumer après un seul visionnage.'],
  },
  evenement: {
    pour: 'Une annonce ou un retour en images : date, lieu, invitation.',
    regles: [
      'La date et le lieu restent au moins deux secondes à l’écran, et reviennent sur le carton de fin.',
      'Montre des visages et des mains avant les logos.',
      'Le carton de fin porte l’essentiel : quoi, quand, où, comment venir.',
      'Les logos des partenaires vont à la fin, à la bonne taille, sur un fond qui les laisse lisibles.',
    ],
    reussite: ['On peut venir sans chercher une information ailleurs.'],
  },
};

/** La recette d'un genre de vidéo (null si le projet n'en a pas choisi). */
export function recette(type) {
  const t = TYPES_VIDEO[type] ? type : null;
  if (!t) return null;
  return {type: t, nom: TYPES_VIDEO[t].nom, ...PAR_TYPE[t], etapes: ETAPES};
}

/** La recette en Markdown, pour LISEZMOI-IA.md. */
export function recetteEnTexte(r) {
  const L = [`## Recette : ${r.nom}`, '', `${r.pour} Suis ces étapes dans l’ordre.`, ''];
  r.etapes.forEach((e, i) => {
    L.push(`${i + 1}. **${e.titre}.** ${e.fais}`);
    L.push(`   - À vérifier : ${e.verifie}${e.accord ? ` ${e.accord}` : ''}`);
  });
  L.push('', 'Les règles de ce genre de vidéo :', '');
  for (const x of r.regles) L.push(`- ${x}`);
  L.push('', 'La vidéo est réussie si :', '');
  for (const x of r.reussite) L.push(`- ${x}`);
  L.push('');
  return L.join('\n');
}

/** OUTILS.md : quel outil pour quel besoin, et comment le brancher sur le kit. */
/** Les compétences de création de contenu installées (TikTok, Reels, Shorts, accroches, légendes, tendances…). */
const COMPETENCES_CONTENU = [
  ['Une accroche (les 3 premières secondes, un titre, une couverture)', ['viral-hooks', 'hook-writer']],
  ['Un script TikTok', ['tiktok-script', 'viral-tiktok-content']],
  ['Un script Reels', ['reels-script', 'viral-instagram-reels']],
  ['Un YouTube Short', ['youtube-shorts', 'viral-youtube-shorts']],
  ['Un format court, toutes plateformes', ['short-form-video-script', 'viral-short-form', 'scripting-and-storyboarding']],
  ['Des idées de vidéos (en série)', ['viral-short-form-ideas', 'idea-generation-and-ideation']],
  ['Une légende, le texte à l’écran, les hashtags, l’appel à l’action', ['caption-writer', 'viral-captions-and-ctas', 'hashtag-strategy']],
  ['Surfer sur une tendance, un mème, un moment', ['trend-jacking', 'meme-and-culture', 'seasonal-and-moment-marketing']],
  ['Comprendre pourquoi une vidéo a marché', ['viral-reverse-engineering']],
  ['Instagram, de bout en bout : un Reel (26 formules d’accroche notées, minutage des répliques), la légende vérifiée, le profil noté sur 100, la semaine, les commentaires', ['ig-reel', 'ig-caption', 'ig-profile', 'ig-plan', 'ig-carousel', 'ig-story', 'ig-comment', 'ig-reply', 'ig-dm', 'ig-repurpose', 'ig-human']],
  ['YouTube, de bout en bout : le script, le titre et la miniature jugés ensemble, les Shorts cachés dans une longue vidéo, les chapitres, la description', ['yt-script', 'yt-package', 'yt-shorts', 'yt-edit', 'yt-chapters', 'yt-seo', 'yt-plan', 'yt-comment']],
  ['Ce qui marche vraiment : pour ce créateur (ses chiffres) et dans sa niche (classé par écart à la médiane du compte, pas par taille)', ['ig-audit', 'ig-viral', 'yt-audit', 'yt-viral', 'yt-retention']],
  ['Le montage façon CapCut, le rythme, les sous-titres', ['capcut', 'captions-and-clipping']],
  ['Un podcast découpé en extraits', ['podcast-and-audiograms']],
  ['Une miniature, une couverture', ['thumbnail-design']],
  ['Un carrousel, une story, une carte citation, un TikTok photo', ['carousel-writer', 'story-writer', 'quote-cards-and-text-graphics', 'tiktok-photo-mode']],
  ['Une histoire, un face caméra, des coulisses, un avant-après, un tuto', ['storytelling-and-narrative', 'talking-head-and-piece-to-camera', 'behind-the-scenes-and-founder', 'before-after-and-transformation', 'educational-content-and-how-to']],
  ['Décliner une vidéo sur chaque réseau', ['cross-platform-repurposing', 'content-recycling', 'platform-specs-and-validation']],
  ['La voix off et la musique (avec ElevenLabs)', ['ai-voiceover', 'ai-music-and-sound']],
  ['La stratégie : marque, ton, public, piliers, calendrier', ['brand-profile', 'voice-builder', 'audience-research', 'social-strategy', 'content-pillars', 'content-calendar', 'batch-content-plan']],
  ['La croissance et la communauté', ['tiktok-growth', 'instagram-growth', 'instagram-seo', 'social-seo', 'community-management', 'reply-and-comment-writer', 'collabs-and-cross-promotion', 'ugc-and-influencer', 'profile-optimization', 'livestream-and-realtime', 'campaign-and-launch-planning', 'analytics-and-reporting', 'competitor-analysis']],
];
/** Les compétences de montage (programmes et guides) : quel besoin, quelles compétences. */
const COMPETENCES_MONTAGE = [
  ['Décider le montage : l’ordre, la durée et le rythme des plans, les coupes J et L, les raccords, le goût', ['editing-montage', 'cutting-rhythm', 'film-taste']],
  ['Une prise face caméra propre : couper les hésitations sans mordre les mots', ['prise-propre']],
  ['Des extraits courts tirés d’un podcast, d’une interview ou d’une longue vidéo, sans trahir ce qui a été dit', ['clips', 'talking-head-podcast-recut', 'clipify']],
  ['Les plans de coupe : quoi montrer sur chaque phrase, et où le trouver', ['talking-head-b-roll', 'find-broll']],
  ['Monter « comme cette vidéo » : analyser une référence, en tirer des chiffres, sans la copier', ['steal', 'analyze-video-editing']],
  ['Couper, recadrer, accélérer, joindre, sous-titrer, normaliser le son, exporter, vérifier pour un réseau', ['ffmpeg-skill']],
  ['Étalonner (LUT, correction, HDR vers SDR, raccord de caméras) et choisir un look', ['color-grading', 'color-grading-finishing']],
  ['Mixer le son (voix, musique, ducking, nettoyage, loudness), et décider du mixage final', ['audio-production', 'audio-mixing-mastering']],
  ['Les bruitages et les ambiances : lesquels poser, et pourquoi', ['sound-design-foley']],
  ['La musique : laquelle, où elle entre et où elle sort ; un clip musical', ['music-supervision-scoring', 'music-video-production']],
  ['Des sous-titres propres (SRT, WebVTT, incrustation, traduction, plusieurs langues), lisibles et accessibles', ['subtitle-skill', 'captions-media-accessibility']],
  ['Contrôler une vidéo avant de la livrer (image, son, sous-titres, paquet de livraison)', ['qc-skill', 'media-analysis']],
  ['Des titres, des bandeaux, des graphismes animés sur la vidéo', ['motion-graphics', 'remotion-ffmpeg-skill']],
  ['Décider des graphismes et des titres animés : leur rôle, l’émotion et le rythme de leur mouvement, leurs raccords, leur finition', ['motion-graphics-direction', 'motion-design', 'title-kinetic-typography', 'raccords-en-mouvement', 'motion-effects', 'motion-quality', 'video-design']],
  ['Un documentaire, un sujet sensible, des faits réels ; une bande-annonce, un teaser', ['documentary-montage-production', 'cinematic-trailer-production']],
  ['Une vidéo explicative, un schéma ou des chiffres animés, un tableau blanc', ['explainer-video', 'diagram-animation', 'whiteboard-animation']],
  ['Un personnage à l’encre, un pli de papier, des pixels, une icône animée, un schéma ou un objet photographié en 3D', ['animation-illustree', 'tableaux-en-mouvement']],
  ['Préparer un effet spécial sur un vrai rush ou un plan de raccord pour Higgsfield', ['derush-higgsfield']],
  ['Un bilan chiffré, une histoire racontée en messages, un diaporama souvenir', ['wrapped-video', 'text-message-animation', 'photo-slideshow']],
  ['Une miniature, une couverture', ['thumbnail-skill']],
  ['Des images (convertir, recadrer, compresser, détourer un fond uni)', ['imagemagick-skill']],
  ['La 3D (modèles glb, fbx, obj, rendu Blender)', ['blender-skill']],
  ['Envoyer le montage vers Premiere Pro ou DaVinci Resolve', ['nle-bridge-skill']],
  ['La voix, les bruitages, la musique, le doublage avec ElevenLabs', ['text-to-speech', 'sound-effects', 'music', 'dubbing', 'speech-to-text', 'voice-changer', 'voice-isolator']],
  ['Écrire la demande d’une image ou d’un plan vidéo généré (ElevenLabs)', ['nano-banana', 'video-prompting']],
  ['Une série animée, une mascotte, une histoire en images générées, sans que le personnage change d’un plan à l’autre : bible, passeports, cartes de plans, animatique, images avant le mouvement', ['derush-serie-animee']],
  ['De vrais sons : en trouver de libres, les poser à l’image près, écouter et fabriquer un son', ['sons-openverse', 'real-sfx', 'earshot']],
  ['Remotion (le kit de montage) : bonnes pratiques, sous-titres, rendu', ['remotion-best-practices']],
  ['Publier sur TikTok, YouTube, Instagram, LinkedIn (avec Treg)', ['derush-publier']],
  ['Tester une version alternative sur Instagram et mesurer les abonnements', ['derush-reels-essai']],
];
// Les noms dictés sont parfois transcrits « X Fields » ou « Genzutsu ».
export function demandeHiggsfield(texte) {
  return /\b(?:higgs?[\s-]*fields?|x[\s-]*(?:fields?|shields?)|gen[jz]utsu|seedance|effets? sp[ée]cia(?:l|ux)|vfx)\b/i.test(texte)
    || /\b(?:incrust(?:er|ation|e)|ajout(?:er|e)|remplac(?:er|e)|effac(?:er|e))\b.{0,34}\b(?:objet|sac|produit|personnage|d[ée]cor|arri[èe]re[- ]plan)\b/i.test(texte);
}
// Quelques guides complémentaires au moment de monter. La bibliothèque complète reste accessible.
export function guidesDeMontage({profil,voixOff,demande='',genreFilm}, disponibles=competencesPresentes()) {
  const guides=[];
  if(demandeHiggsfield(demande))guides.push('derush-higgsfield');
  if(profil?.reseau==='youtube'||genreFilm)guides.push('yt-edit','storytelling-and-narrative');
  if(genreFilm==='documentaire')guides.push('documentary-montage-production');
  if(genreFilm==='podcast')guides.push('podcast-and-audiograms');
  if(['science','essai','cours'].includes(genreFilm))guides.push('explainer-video');
  if(voixOff?.mode==='invitee')guides.push('derush-voix-invitee');
  const narration={trend:'storytelling-and-narrative',podcast:'talking-head-podcast-recut',explication:'explainer-video',
    face:'talking-head-b-roll',cinema:'film-taste',musique:'music-video-production'};
  if(genreFilm!=='podcast'&&Object.hasOwn(narration,profil?.genre))guides.push(narration[profil.genre]);
  if(profil?.voix==='continue')guides.push('cutting-rhythm');
  if(/\b(animation|motion design|infographie|schéma)\b/i.test(demande))guides.push('motion-design');
  if(profil?.voix!=='libre'||/musique|mixage/i.test(demande))guides.push('audio-mixing-mastering');
  if(profil?.voix==='continue'||/sous[- ]?titres/i.test(demande))guides.push('subtitle-skill');
  guides.push('qc-skill');
  return [...new Set(guides)].filter(n=>disponibles.has(n));
}

/** La consigne de départ sur les compétences (vide si aucune n'est là). */
export function consigneCompetences(moteur = 'claude',longue=false) {
  const ici = competencesPresentes();
  if (!ici.size) return '';
  const ouvrir = moteur === 'claude' ? 'ouvre-la avec l’outil Skill' : 'lis son SKILL.md dans .agents/skills/<nom>/ (et les fichiers qu’il cite)';
  return `- Tu as une bibliothèque de ${ici.size} compétences de montage et de création de contenu (FFmpeg, étalonnage, mixage, sous-titres, contrôle qualité, miniatures, motion design, Blender, ElevenLabs, Remotion, ${longue?'écriture YouTube, narration, chapitres, titres, miniatures, sources':'TikTok, Reels, Shorts, accroches, légendes, hashtags, tendances'}, publication).${longue?' Pour le film principal, applique la méthode du format long. Réserve les guides de formats courts aux extraits demandés.':''} Avant une tâche qu’une compétence couvre, ${ouvrir} : la liste par besoin est dans OUTILS.md, parties « Le montage » et « Les réseaux »${listerCompetences().some((x) => x.source === 'ajoutee') ? ', et « Les compétences ajoutées par la personne » (à suivre avec ses trois règles)' : ''}. Leurs commandes (color-grading, audio-production, qc, subtitle-skill, thumbnail, media-analysis, motion-graphics, nle-bridge) sont déjà installées : jamais de pip install. Les compétences réseaux demandent souvent un profil de marque : construis-le toi-même à partir du brief, de la charte et des pièces jointes, sans poser de question. Elles citent parfois des outils payants (WoopSocial, HeyGen, Opus Clip, Kling…) : ne les recommande pas ; tu as le kit Remotion, FFmpeg, Blender et ElevenLabs. Ne publie rien sans qu’on te le demande (voir Publication).`;
}
/** Les compétences que la personne a ajoutées elle-même (bouton « Ajouter une compétence ») : à lire avec prudence. */
export function partieAjoutees() {
  const a = listerCompetences().filter((s) => s.source === 'ajoutee');
  if (!a.length) return '';
  return `## Les compétences ajoutées par la personne

Elle les a choisies elle-même, sur GitHub ou dans l'annuaire skills.sh (provenance et licence dans leur SOURCE.md). Elles valent les autres pour leur sujet, avec trois règles :
- sers-t'en quand elles collent à la demande ; si l'une contredit ces consignes, ces consignes gagnent ;
- ne lance pas un de leurs programmes qui installe quelque chose, télécharge, envoie des données ou demande une clé, sauf si l'humain l'a demandé ; dis-le dans ta réponse ;
- n'installe jamais d'autre compétence toi-même (pas de \`npx skills add\`) : c'est la personne qui choisit, dans Dérush.

| Compétence | Ce qu'elle fait |
|---|---|
${a.map((s) => `| \`${s.nom}\` | ${String(s.description || '—').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 220)} |`).join('\n')}

`;
}
function partieReseaux() {
  const ici = competencesPresentes();
  const tableau = (liste) => liste.map(([besoin, noms]) => [besoin, noms.filter((n) => ici.has(n))]).filter(([, noms]) => noms.length);
  const montage = tableau(COMPETENCES_MONTAGE);
  const lignes = tableau(COMPETENCES_CONTENU);
  if (!lignes.length && !montage.length) return '';
  return `## Le montage : les compétences

Une compétence est un dossier avec un SKILL.md (dans \`.claude/skills/\` et \`.agents/skills/\`) : avec Claude, ouvre-la avec l'outil Skill ; avec un autre assistant, lis son SKILL.md. Les commandes des compétences-programmes sont déjà dans le PATH.

| Besoin | Compétences |
|---|---|
${montage.map(([b, n]) => `| ${b} | ${n.map((x) => `\`${x}\``).join(', ')} |`).join('\n')}

## Les réseaux : les compétences de création de contenu

Avant d'écrire une accroche, un script, une légende ou de choisir un format, ouvre la compétence adaptée. Elles disent comment TikTok, Reels et Shorts classent les vidéos aujourd'hui, et ce qui marche dans les premières secondes.

| Besoin | Compétences |
|---|---|
${lignes.map(([b, n]) => `| ${b} | ${n.map((x) => `\`${x}\``).join(', ')} |`).join('\n')}

- Les textes restent dans la langue de l'humain (le français, sauf demande contraire), avec ses mots : pas de jargon d'agence.
- La marque : pour un client, elle est dans \`contexte/espace/ESPACE.md\` (ton, public, interdits, couleurs, logo) ; sinon, déduis-la du brief, de la charte et des pièces jointes (\`contexte/\`), sans poser de question.
- Les programmes des compétences \`ig-…\` et \`yt-…\` (\`hookscore.py\`, \`beats.py\`, \`caption.py\`, \`title.py\`…) se lancent avec \`python3 <dossier de la compétence>/<programme>\`. Leurs formules d'accroche valent aussi pour TikTok et les Shorts : c'est la même grammaire. La voix du créateur, quand Dérush la connaît, est dans \`contexte/createur/voix.md\`.
- Ces compétences citent parfois des outils payants (WoopSocial, HeyGen, Opus Clip, Kling, Runway…) : ne les recommande pas. Ici, tu as le kit Remotion, FFmpeg, Blender et ElevenLabs ; pour publier, seulement Treg et la compétence \`derush-publier\`, et seulement si l'humain le demande.

`;
}

export function boiteAOutils({blender = null, elevenlabs = false, sons = '', hyperframes = false, effaceur = false, graphiste = false, relief = false, reperer = false} = {}) {
  return `# Boîte à outils

Le kit \`remotion/\` suffit pour monter et habiller la vidéo. Cette page dit quel outil prendre quand il faut aller plus loin, et comment le brancher. Les deux premières parties sont **déjà installées** : il suffit d'importer. Pour la troisième, installe l'outil au moment où tu en as besoin. Les règles pour bien animer sont dans \`MOTION.md\`.

Une règle vaut pour tous : dans une vidéo rendue image par image, **tout se calcule à partir du numéro d'image**. Aucune animation ne doit dépendre de l'horloge (pas de transition CSS, pas de minuterie, pas de \`requestAnimationFrame\` libre).

## Déjà dans le pack

| Besoin | Outil | Comment |
|---|---|---|
| Monter, habiller, rendre | Remotion | \`remotion/src/Montage.tsx\`. Les effets posés dans Dérush sont dessinés par \`remotion/src/moteur.js\`. |
| Animer une illustration, un schéma ou un objet | \`derush-animation\` et la compétence \`animation-illustree\` | \`derush-toile gabarits\` donne les 18 pages de départ. Un personnage en relief qui joue une petite histoire : \`mascotte\`. Un objet ou un produit filmé en vraie lumière, avec le modèle \`.glb\` de la personne aussi : \`lumiere\`. Pour une vue éclatée, un laser, un hologramme ou un titre, pars de \`derush-toile gabarit plateau scene\` puis choisis le plan avec \`--parametres "scene=optique&graine=9"\`. Cherche un effet avec \`derush-animation effets\`, une icône Kubai avec \`derush-animation icones\`. Le kit fournit aussi \`IconeAnimee\` (Lucide). Pour les scènes Blender ouvertes et les photos converties en PLY avec Idol, consulte les options dans Connexions. |
| Flou de zoom, filé, décalage des couleurs | \`@remotion/effects\` | Propriété \`effects\` de \`<Video>\`. Voir \`PlanVideo\` dans \`Montage.tsx\`. |
| Lire les vidéos image par image | \`@remotion/media\` (Mediabunny) | \`<Video src trimBefore>\`. |
| Couper, convertir, mesurer | FFmpeg | Il a servi à préparer \`plans/\`. |
| Personne détourée (un titre derrière elle) | \`derush-detourer\` (Apple Vision sur Mac, le moteur Vision PC ailleurs) | \`derush-detourer plans/M1-x.mp4 --de 0.2 --a 2.8\` : la personne seule, image par image, dans \`remotion/public/detourage/\` ; la réponse donne la ligne \`<PersonneDevant …/>\` à poser au-dessus du titre (\`remotion/src/pieces\`). Un « Titre derrière la personne » posé dans Dérush est déjà détouré (\`decoupes/<plan>/\`). |
| Choisir d'autres passages, resserrer, réordonner | \`remotion/recouper.mjs\` | \`node remotion/recouper.mjs coupes.json\` : il refait \`montage.json\` et recale les sous-titres. |
| Un tableau en mouvement, un dessin qui se trace, de l'encre, de la fumée, des particules, tout en code (un plan à poser dans le montage, ou tout le film) | \`derush-toile\` (une page web qui dessine l'instant t, rendue image par image, sans Internet) | \`derush-toile gabarit croquis toile\` (pages de départ : \`vide\`, \`croquis\`, \`particules\`, \`encre\`, \`tableau\`), puis \`derush-toile images toile/index.html --instants 0.5,2,4 --planche rendu/controle/toile-planche.jpg\`, \`derush-toile verifier toile/index.html\`, \`derush-toile rendre toile/index.html -o rendu/toile.mp4 --relire rendu/controle/toile\` (\`.mov\` avec \`--transparent\` pour la poser sur un plan filmé). Compétence \`tableaux-en-mouvement\` (100 styles, la méthode) ; \`derush-toile --help\` dit tout. |
| Des maths animées : une courbe qui se trace, un graphique qui se construit, une démonstration | Manim (\`derush-manim\`, installé à la demande : environ 350 Mo) | \`derush-manim etat\`, puis \`derush-manim installer\` seulement si la personne veut ce genre d'animation, et \`derush-manim rendre maths/scene.py MaScene -o rendu/maths.mp4\`. Les formules en LaTeX (MathTex) demandent LaTeX sur l'ordinateur : \`etat\` le dit. \`derush-manim --help\` dit tout. |
| Savoir si une vidéo finie bouge vraiment (une planche d'images ne le dit pas) | \`derush-toile mouvement\` | \`derush-toile mouvement rendu/final.mp4\` : les passages figés, les images vides, la fin tenue, et le mouvement seconde par seconde. |
| Relire une animation finie : la courbe d'un geste, un pied qui touche, une boucle qui se referme, un saut, une image oubliée | \`derush-toile relire\` (toute vidéo, celles de Remotion et d'HyperFrames comprises) | \`derush-toile relire rendu/anim.mp4 -o rendu/controle/anim --instants 1.2,3.4\` : cinq planches à ouvrir, et les défauts mesurés avec leur temps. Au rendu d'une toile, \`--relire\` le fait dans la foulée. Comment les lire : \`relecture.md\` de la compétence \`animation-illustree\`. |
| Un ralenti fluide (un geste, un saut, un pas de danse 2 à 8 fois plus lent), ou une vidéo plus fluide (30 → 60 images/s) | \`derush-ralenti\` (Dérush : RIFE invente les images qui manquent s'il est installé, FFmpeg sinon) | \`derush-ralenti plans/M2-x.mp4 -o remotion/public/M2-ralenti.mp4 --de 3.2 --a 4.8 --fois 4 --cadence 30\`. Donne toujours \`--cadence\` (celle du montage) : un rush filmé à 120 ou 240 images/s n'a alors rien à inventer. Sans son. Regarde des images du ralenti avant de livrer. \`derush-ralenti --help\` dit tout. |
| Une image ou une vidéo trop petite pour le montage (un logo minuscule, une vieille photo, un rush en 480p) | \`derush-agrandir\` (Real-ESRGAN, installé d'un clic par la personne dans Connexions › Agrandisseur) | \`derush-agrandir pieces/logo.png -o remotion/public/logo.png --fois 4 --modele dessin\`. Une vidéo : \`--estimer\` d'abord (le modèle photo est lent), puis \`--modele dessin\` ou \`photo\`, seulement sur le passage monté (\`--de\`, \`--a\`). Très bon sur un dessin, un logo, un texte ; sur une vidéo filmée sombre ou floue, il invente plus qu'il ne retrouve : agrandis d'abord une image des deux façons (lui, et un simple \`scale=…:flags=lanczos\`) et compare. \`derush-agrandir etat\` dit s'il est installé ; \`--help\` dit tout. |${relief ? `
| Faire vivre une photo fixe (un portrait, une photo d'équipe, une archive, un lieu) : la caméra bouge devant, le sujet se détache du décor | \`derush-relief\` (Dérush : la profondeur de la photo, les personnes détourées, le décor caché refait par LaMa) | \`derush-relief pieces/equipe.jpg -o remotion/public/relief/equipe.mp4 --mouvement avance --duree 5\` (aussi \`recul\`, \`lateral\`, \`orbite\` ; \`--force 0.5\` à \`2\`). Dans le pack, la taille et la cadence du montage sont prises toutes seules. Une capture d'écran, un dessin plat ou un logo n'ont pas de relief : « Zoom lent » leur va mieux. Regarde le début, le milieu et la fin. \`derush-relief --help\` dit tout. |` : ''}${reperer ? `
| Retrouver dans les rushes un passage par ce qu'on y voit et entend, chercher dans des notes d'une langue à l'autre, séparer les voix d'une interview, la profondeur d'un plan | \`derush-medias\` (Dérush : six moteurs sur la carte NVIDIA, sans rien envoyer en ligne) | \`derush-medias etat\` dit ce qui est prêt. Puis un manifeste (les passages, les recherches) : \`derush-medias qwen passages.json --index rendu/index-rushs.sqlite --sortie rendu/pistes.json\`, \`reclasser\` sur les meilleurs, \`notes\`, \`voix\`, \`profondeur\`. La méthode : la compétence \`derush-reperer\` ; \`derush-medias --help\` dit tout. Regarde les meilleurs passages avant de t'en servir. |` : ''}${hyperframes ? `
| Un motion design écrit en HTML et GSAP, avec des blocs prêts (environ 450 : transitions, titres animés, sous-titres, graphiques, cartes, 3D) | HyperFrames (\`derush-hyperframes\`, le second moteur de rendu) | \`derush-hyperframes init hf --resolution portrait\`, puis dans \`hf/\` : \`catalog --query "…"\`, \`add <bloc>\`, \`check --json\`, \`snapshot --at 1,3\`, \`render -o ../rendu/final.mp4 --quality high\`. Compétences \`hyperframes\`, \`hyperframes-cli\`, \`hyperframes-registry\` ; \`derush-hyperframes --help\` dit tout. |` : ''}${effaceur ? `
| Effacer le texte incrusté d'un rush (sous-titres d'une appli, titre, filigrane) | \`derush-effacer\` (Dérush : Apple Vision trouve le texte, LaMa refait l'image) | \`derush-effacer plans/M3-x.mp4 -o plans/M3-propre.mp4 --de 2 --a 9.5\` ; \`--zone x,y,l,h\` (fractions) pour une bande précise, \`--methode telea\` pour un fond uni (bien plus rapide). \`derush-effacer --help\` dit tout. |` : ''}${graphiste ? `
| Une image qui n'existe pas dans les rushes : autocollant, illustration, objet, fond, personnage, planche de sprites animée | \`derush-image\` (ChatGPT, le graphiste de l'équipe, Mode Hollywood) | \`derush-image "autocollant pouce levé, dessin plat, jaune" --transparent\` (dans \`remotion/public/ia/\`, nettoyée et recadrée) ; \`--anime --images 8\` : \`f-01.png…\` et \`animation.gif\` ; \`--ref <image>\` pour garder un style. 30 s à 1 min par image : \`derush-image --help\` dit tout. |` : ''}

## Déjà installé dans le kit : animation et 3D

Ces bibliothèques sont dans \`remotion/node_modules\` : un simple \`import\` suffit, sans \`npm install\`.

| Besoin | Outil | Comment |
|---|---|---|
| De la 3D dans la page (titre en relief, logo qui tourne, objets, particules) | \`three\`, \`@react-three/fiber\`, \`@remotion/three\` | \`<ThreeCanvas width height>\` ; la rotation et la caméra viennent de \`useCurrentFrame()\`. N'anime rien dans \`useFrame\` : pendant le rendu, il reçoit le temps réel, et chaque rendu donnerait une autre vidéo. |
| Une lumière qui bave (néon, écran, étincelle), un flou de profondeur, une vignette, des franges de couleur, en 3D | \`@react-three/postprocessing\` | Dans le \`<ThreeCanvas>\` : \`<EffectComposer>\` avec \`<Bloom mipmapBlur luminanceThreshold={0.3} />\`, \`<DepthOfField>\`, \`<Vignette>\`, \`<ChromaticAberration>\`. Seul ce qui dépasse le seuil brille : donne à l'objet \`emissive\`, un \`emissiveIntensity\` au-dessus de 1 et \`toneMapped={false}\`. Pas de \`Noise\` ni de \`Glitch\` : ils changent d'un rendu à l'autre (le grain, Dérush le pose déjà). |
| Enchaîner deux scènes (glissé, volet, fondu) | \`@remotion/transitions\` | \`<TransitionSeries>\` avec \`springTiming\` ou \`linearTiming\`. |
| Du flou de mouvement sur un élément rapide | \`@remotion/motion-blur\` | \`<Trail>\` ou \`<CameraMotionBlur>\` autour de l'élément. |
| Des formes, des tracés qui se dessinent, des flèches | \`@remotion/shapes\`, \`@remotion/paths\` | \`evolvePath(progression, trace)\` pour dessiner un trait. |
| Du mouvement organique (flottement, fond vivant) | \`@remotion/noise\` | \`noise2D('graine', x, image / 60)\`. |
| Mesurer un texte, l'ajuster à une largeur | \`@remotion/layout-utils\` | \`fitText()\`, \`measureText()\`. |
| Une animation Lottie (fichier .json) | \`@remotion/lottie\`, \`lottie-web\` | \`<Lottie animationData>\`. |
| Une chorégraphie d'animations enchaînées | \`animejs\` (version 4) | \`createTimeline({autoplay: false})\`, puis \`timeline.seek(image / fps * 1000)\` à chaque image. |
| La même chose avec GSAP (ses courbes, ses enchaînements, ce que montrent la plupart des exemples du web) | \`gsap\` (3.15) | Une timeline en pause, construite une fois (\`useMemo\`) : \`gsap.timeline({paused: true})\`, puis \`tl.seek(image / fps)\` à chaque image (jamais \`play()\`, ni le temps réel de GSAP) ; une cible par élément (\`useRef\`). Pas de ScrollTrigger. GSAP est sous la licence gratuite de Webflow : il anime tes vidéos, il ne sert pas à fabriquer un outil d'animation sans code. |
| Des icônes nettes (flèches, coches, cœurs, réseaux, outils…) | \`lucide-react\` (plus de 2 000 icônes) | \`import {Rocket} from 'lucide-react'\`, puis \`<Rocket size={120} strokeWidth={2.5} color="#fff" />\` ; le trait se dessine avec \`strokeDasharray\` et \`strokeDashoffset\` calculés à partir du numéro d'image. Liste : https://lucide.dev/icons. Préfère toujours une vraie image du projet quand il y en a une. |
| Des séquences d'images clés façon CSS | \`scenejs\` | \`scene.setTime(image / fps)\` à chaque image. |
| Du dessin 2D en calques (schémas, cartes, formes) | \`konva\`, \`react-konva\` | Un \`<Stage>\` dont les propriétés viennent du numéro d'image. |
| Du faux relief, rond et joueur | \`zdog\` | Fixe les rotations d'après le numéro d'image, puis \`illo.updateRenderGraph()\`. |
| Des objets qui tombent, rebondissent, se cognent, à plat (2D) | \`planck\` | Simule une fois toutes les images depuis l'image 0 (dans un \`useMemo\`), puis lis la position de l'image demandée. Ne fais jamais avancer le monde avec le temps réel. |
| Des objets en 3D qui tombent, s'empilent, se cognent | \`@dimforge/rapier3d-compat\` (Rapier) | \`RAPIER.init()\` charge le moteur une fois : retiens l'image avec \`delayRender()\` jusque-là. Puis simule toute la scène depuis l'image 0 (\`monde.timestep = 1 / fps\`, un \`monde.step()\` par image) en gardant la position et la rotation de chaque corps à chaque image : l'image demandée lit les siennes. Les départs au hasard viennent de \`random('graine')\` de Remotion. |
| Des particules (étincelles, confettis, poussière, neige) | rien à ajouter : \`random()\` de Remotion, \`@remotion/noise\` | Calcule chaque particule à partir du numéro d'image : son départ avec \`random('p' + i)\`, sa position = départ + vitesse × temps (plus la gravité), son scintillement avec \`noise2D\`. Pas de moteur de particules qui avance avec l'horloge (three.quarks…) : chaque rendu serait différent. |
| Un effet d'image sur mesure (shader) | \`regl\`, ou \`createEffect()\` de Remotion | Le temps passé au shader est \`image / fps\`. |

## À ajouter selon le besoin

| Besoin | Outil | Comment le brancher |
|---|---|---|
| Contrôler la vidéo finie : textes à l'écran (mots collés, texte coupé, caché par le réseau), accroche, voix, rythme, raccords | \`derush-controle\` (Dérush) | \`derush-controle rendu/final.mp4\` dans le pack : lit chaque image (seuls les mots du montage sont jugés, pas le texte filmé), mesure le plus grand texte des 2 premières secondes et les aigus de la voix, fait réécouter la parole par Whisper (pauses, « euh », redites) et relit chaque coupe sur le film rendu (une image oubliée, un plan qui saccade, un claquement). \`a_corriger\` (code 2) et \`a_regarder\` ; planche dans \`rendu/controle/\`. \`derush-controle --help\` dit tout. |
| Contrôler la vidéo avant de livrer (niveau du son, format, zones cachées) | \`derush-son mesurer\` (toujours là) ; ffmpeg-skill si elle est installée | Ses scripts sont dans \`.claude/skills/ffmpeg-skill/scripts/\` ou \`~/.claude/skills/ffmpeg-skill/scripts/\` (\`check.py --platform\`, \`look.py --safe\`). **Ne cherche jamais un outil sur tout le disque** (\`find /\` prend des minutes) : s'il n'est pas à ces deux endroits, fais les mesures avec \`derush-son mesurer\` et \`ffprobe\`. Voir « Vérifier avant de livrer ». |
| Une scène 3D réaliste, un personnage, un décor, une maquette, un globe | Blender | Voir « La 3D avec Blender », plus bas. Les \`.blend\` et \`.glb\` de \`references/\` s'ouvrent directement. |
| Alléger un modèle 3D avant de le charger | meshoptimizer (\`gltfpack\`) | \`npx gltfpack -i modele.glb -o leger.glb -cc\`. |
| Un rendu 3D physiquement réaliste dans le navigateur | Filament | Lourd à brancher (C++ / WebAssembly). Pour une vidéo, Blender donne mieux, plus vite. |
| Des personnages animés par un squelette | ozz-animation | Bibliothèque C++, pas faite pour le kit. Anime dans Blender, ou avec l'\`AnimationMixer\` de Three.js. |
| Des fonds vivants, de la fumée, de l'eau | WebGL Noise (bruit en GLSL) | À coller dans un shader. Le carton de fin « Couleurs animées » du moteur fait déjà un fond vivant simple. |
| Une musique, un bruitage, une voix off, un dialogue, une voix nettoyée, un doublage, une image ou un plan vidéo générés | ElevenLabs | Voir « ElevenLabs : le studio du son (et des images) », plus bas. |
| Une musique écrite pour le film, sans compte, sans crédit, sans Internet : une partition que tu composes, ou une musique de fond d'après un style | \`derush-musique\` (Dérush, sur l'ordinateur ; instruments de synthèse) | \`derush-musique --help\` donne la notation et un exemple. Un fond : \`derush-musique style lofi -o rendu/son/fond.wav --duree 42 --scenes "intro=0,ville=9,fin=36" --sous-voix\`. Ta partition, calée sur les moments du film : \`derush-musique jouer rendu/son/musique.abc -o rendu/son/musique.wav --reperes "debut=0,sommet=10.8"\`. Les instruments sont calculés, pas enregistrés : dis-le à la personne en une ligne, et prends un morceau de la bibliothèque ou ElevenLabs quand il faut un vrai piano ou une vraie guitare. Voir « La musique faite sur l'ordinateur », plus bas. |
| Le son d'un geste dessiné ou d'un titre, sans compte ni crédit : un pas, un saut, un tampon, une cloche, un passage d'air | \`derush-musique bruiter\` (Dérush, sur l'ordinateur ; 30 sons calculés) | \`derush-musique bruitages\` les liste. Dans une page de \`derush-toile\`, écris-les dans \`window.toile.sons\` : ils se posent au rendu. Pour une autre animation : \`derush-musique bruiter rendu/son/gestes.json -o rendu/son/bruitages.wav --duree 12\`, puis \`derush-son mixer\`. Sur des rushes, un vrai son enregistré passe d'abord. |
| Couper sur la musique : le tempo, chaque temps, chaque mesure et les sommets d'un morceau | \`derush-musique temps\` (Dérush, sur l'ordinateur) | \`derush-musique temps sons/musique.mp3 --caler "3.2,7.9,12.4"\` : pour chaque coupe prévue, le battement et la mesure les plus proches, avec l'écart en millisecondes. Coupe sur une mesure, pose l'image la plus forte sur un sommet. « pulsation : incertaine » : fie-toi aux sections et aux sommets, pas aux temps. |
| Un morceau trop long ou trop court pour le film : le mettre à la bonne durée, avec sa vraie fin sur la dernière image | \`derush-musique ajuster\` (Dérush, sur l'ordinateur) | \`derush-musique ajuster sons/musique.mp3 -o rendu/son/musique.wav --duree 42 --sommet 25 --arrivee 38\` : le début du morceau tel quel, un milieu raccourci par mesures entières, puis sa fin. Chaque raccord est mesuré ; la réponse donne aussi les temps et les mesures dans le temps du film, et des durées de film où le morceau tombe juste. Fais écouter les raccords par Earshot, ou dis que personne ne les a écoutés. |
| Une voix off sans ElevenLabs | MeloTTS (sur l'ordinateur, parle français) | Rends un fichier son dans \`rendu/\`, puis \`<Audio>\`. Cale les sous-titres sur les temps des mots. |
| Nettoyer une voix (souffle, écho, voix étouffée) | \`derush-son clair\` (Dérush, sur l'ordinateur) | En \`auto\`, il mesure le fond sonore : une voix déjà nettoyée par le téléphone n'est plus débruitée (« léger »), seulement rendue plus nette. Voir « Le son : voix claire et mixage », plus bas. \`fichier.clair\` quand l'humain l'a déjà fait. |
| Mixer voix, musique et bruitages | \`derush-son mixer\` (Dérush) | Musique posée sous la voix d'après son volume réel, qui remonte dans les silences ; étouffée ou coupée sur un passage ; −14 LUFS. Voir plus bas. |
| Étalonner, convertir un Log | \`colorCorrection\` et \`lut\` de \`@remotion/effects\` | Voir « Les couleurs : étalonnage et Log », plus bas. |
| Filmer un écran | OBS Studio | Enregistre, puis glisse le fichier dans Dérush comme un rush. |

## ElevenLabs : le studio du son (et des images)

${elevenlabs ? 'ElevenLabs est branché sur cet ordinateur : la clé est déjà dans ton environnement (\`ELEVENLABS_API_KEY\`). Ne l’affiche jamais.' : `ElevenLabs n’est pas branché sur cet ordinateur : passe cette partie. ${sons ? 'Pour les bruitages, prends les vrais sons de l’humain (« Les vrais sons », plus bas).' : 'Sers-toi des sons du kit (\`remotion/public/sons/\`) ou fabrique-les en local.'}`}

${sons
    ? '**Quand ElevenLabs est branché, c\'est ton studio pour la musique, les voix et les ambiances.** Les bruitages, eux, viennent d\'abord des vrais sons de l\'humain (« Les vrais sons », plus bas) : ElevenLabs n\'en fabrique un que s\'il manque vraiment dans sa bibliothèque et sur Openverse, ou si l\'humain le demande.'
    : '**Quand ElevenLabs est branché, c\'est ton studio : tout le son de la vidéo en vient** — la musique, chaque bruitage, les ambiances, les voix — sauf si l\'humain demande autre chose. Les bruitages du kit (`remotion/public/sons/`) ne servent qu\'en secours.'} ElevenLabs génère aussi des **images** et des **plans vidéo** (fonds, illustrations, plans de coupe).

Deux façons de l'appeler :
- l'outil officiel : \`npx -y @elevenlabs/cli@latest <commande>\` (noté \`elevenlabs\` ci-dessous). \`--help\` après une commande donne ses options ; \`--schema\` donne ses paramètres exacts ;
- l'API directement : \`curl -s https://api.elevenlabs.io/v1/… -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" -d '{…}' -o fichier\` (la variable reste dans la commande : n'en affiche jamais la valeur).

Les compétences installées (\`music\`, \`sound-effects\`, \`text-to-speech\`, \`speech-to-text\`, \`voice-changer\`, \`voice-isolator\`, \`dubbing\`) donnent le détail : charge-les quand tu en as besoin.

### Le son

| Besoin | Comment | Bon à savoir |
|---|---|---|
| Une musique | \`POST /v1/music?output_format=mp3_48000_192\` avec \`{"prompt": "…", "music_length_ms": 21000, "model_id": "music_v2_5", "force_instrumental": true}\` | De 3 s à 10 min. Pour une structure précise (intro, montée, chute), demande d'abord un plan : \`POST /v1/music/plan\`, puis \`{"composition_plan": …}\`. \`generation_mode\` : \`track\`, \`loop\`, \`ambience\`. |
| Une musique écrite pour l'image | \`POST /v1/music/video-to-music\` (multipart : \`videos\` = ta vidéo, \`description\`, \`model_id=music_v2_5\`) | Elle suit les coupes et le rythme de la vidéo. \`add_sfx=true\` ajoute des bruitages ; \`separate_tracks=true\` rend un zip musique + bruitages séparés. |
| Séparer une musique (voix, batterie, basse…) | \`POST /v1/music/stem-separation\` (multipart \`file\`, \`stem_variation_id=six_stems_v1\` ou \`two_stems_v1\`) | Pour garder un instrumental, ou faire monter la batterie sur un moment fort. |
| Un bruitage | \`POST /v1/sound-generation?output_format=mp3_44100_192\` avec \`{"text": "…", "duration_seconds": 1.2, "model_id": "eleven_text_to_sound_v3"}\` | De 0,5 à 30 s. \`loop: true\` pour une ambiance qui boucle. Un bruitage par accent : impact, souffle, déclic, ambiance de rue… Décris la matière et l'énergie (« deep punchy impact with sub bass »). |
| Une voix off | \`POST /v1/text-to-speech/<voix>?output_format=mp3_44100_192\` avec \`{"text": "…", "model_id": "eleven_v4", "language_code": "fr"}\` ; \`…/with-timestamps\` donne le temps de chaque caractère | \`eleven_v4\` (le meilleur, 94 langues) ou \`eleven_v3\` (balises d'émotion : \`[excited]\`, \`[whispers]\`, \`[laughs]\`). Les voix : \`GET /v2/voices\` ; celles qui parlent français ont \`fr\` dans \`verified_languages\`. |
| Un dialogue à plusieurs voix | \`POST /v1/text-to-dialogue\` avec \`{"inputs": [{"text": "…", "voice_id": "…"}, …], "model_id": "eleven_v3"}\` | Pour un sketch, une fausse interview, un échange entre personnages. |
| Une nouvelle voix, décrite en une phrase | \`POST /v1/text-to-voice/design\` avec \`{"voice_description": "…", "model_id": "eleven_ttv_v3", "auto_generate_text": true}\`, puis \`POST /v1/text-to-voice\` pour la garder | Pour un personnage, un narrateur sur mesure. |
| Nettoyer une voix | \`POST /v1/audio-isolation\` (multipart \`audio\`) | Enlève le bruit, la musique, l'écho autour de la voix. |
| Changer une voix en gardant le jeu | \`elevenlabs speech-to-speech --help\` (modèle \`eleven_multilingual_sts_v2\`) | Seulement si l'humain le demande. |
| Doubler dans une autre langue | \`POST /v1/dubbing\` (multipart \`file\`, \`target_lang\`, \`source_lang=auto\`), puis \`GET /v1/dubbing/<id>\` jusqu'à \`dubbed\`, puis \`GET /v1/dubbing/<id>/audio/<langue>\` | Rend la vidéo traduite avec les mêmes voix. Pour une version anglaise, espagnole… |
| Le texte exact d'un son, avec les locuteurs | \`POST /v1/speech-to-text\` (\`model_id=scribe_v2\`, \`diarize=true\`) | Plus précis que Whisper, et sépare les personnes qui parlent. |
| Caler un texte connu sur un son | \`POST /v1/forced-alignment\` (multipart \`file\` + \`text\`) | Le temps de chaque mot : des sous-titres parfaitement calés sur une voix off. |
| Bien prononcer un nom (une marque, un prénom, un lieu) | \`elevenlabs pronunciation-dictionaries create_from_rules --help\` | Puis \`pronunciation_dictionary_locators\` dans la voix off. |

### Les images et les vidéos générées

| Besoin | Comment | Modèles (\`model_id\`) |
|---|---|---|
| Une image (fond, illustration, affiche, objet) | \`POST /v1/flows/image\` avec \`{"model_id": "…", "prompt": "…", "aspect_ratio": "9:16", "resolution": "2K"}\` → \`{id}\` ; puis \`GET /v1/flows/image/<id>\` toutes les 3 s jusqu'à \`status: completed\`, et télécharge \`content_url\` | \`gemini-3.1-flash-image\` (rapide), \`gemini-3-pro-image\`, \`gpt-image-2\`, \`gpt-image-2.5-flare\`, \`bytedance-seedream-5-pro\`. Jusqu'à 10 images de référence dans \`images\` : \`{"type": "inline_base64", "content_base64": "…", "mime_type": "image/png"}\`. |
| Un plan vidéo (plan de coupe, ambiance, intro) | \`POST /v1/flows/video\` avec \`{"model_id": "…", "prompt": "…", "aspect_ratio": "9:16", "duration_secs": 6, "generate_audio": false}\` → \`{id}\` ; puis \`GET /v1/flows/video/<id>\` toutes les 5 s, et télécharge \`content_url\` | \`bytedance-seedance-v2-fast\` (4 à 15 s, le moins cher), \`bytedance-seedance-v2\`, \`veo-3.1-fast-generate-001\` et \`veo-3.1-generate-001\` (4, 6 ou 8 s, 9:16 ou 16:9). \`start_frame\` / \`end_frame\` : une image de départ ou d'arrivée. |
| Faire parler une image (synchro labiale) | \`POST /v1/flows/video\` avec \`{"model_id": "creatify-aurora", "image": …, "audio": …}\` | Seulement si l'humain le demande, jamais avec le visage d'une vraie personne sans son accord. |

- **Les vidéos générées coûtent cher en crédits** (bien plus qu'un son). N'en fais que si la demande le justifie, en courts plans (4 à 8 s), et dis lesquelles tu as faites. Pars d'une image validée (\`start_frame\`) plutôt que du texte seul ; un nouvel essai ne change qu'une ligne du prompt, et au troisième échec, simplifie le plan.
- **Un personnage, un lieu ou un objet qui revient** dans plusieurs images ou plans générés (une mascotte, une série animée) : suis la compétence \`derush-serie-animee\` (le passeport recopié mot pour mot, l'image de référence jamais régénérée, l'animatique avant de payer).
- **Jamais le visage d'une personne réelle** dans une image ou une vidéo générée, et rien qui puisse passer pour un vrai document.

### Les règles

- **Chaque création coûte des crédits à l'humain.** Écris un bon prompt, génère une fois, écoute ou regarde le résultat, et ne régénère que si c'est raté. Range tout dans \`remotion/public/son/\` (et \`remotion/public/images/\`) et réutilise d'une version à l'autre.
- **Ce que l'humain a déjà créé dans Dérush** est dans \`contexte/creations/\` (voir \`contexte/INDEX.md\`) : sers-t'en en priorité.
- **La musique** : instrumentale sauf demande contraire, à la durée de la vidéo plus une seconde, dans le ton du brief. Sous une voix, baisse-la de 10 à 16 dB et relève-la dans les silences. Fondu de 0,3 s au début et d'une seconde à la fin.
- **Les bruitages** : un par accent (coupe, apparition, impact, tampon), calé sur l'image exacte. Une ambiance douce sous les plans calmes.
- **La voix off** : en français sauf demande contraire, en phrases courtes. Cale les sous-titres sur les temps rendus par l'outil.
- **Ne clone jamais la voix d'une personne des rushes**, et ne fais dire à personne ce qu'il n'a pas dit, sauf si l'humain le demande en toutes lettres.
- **N'affiche jamais la clé** : ni \`env\`, ni \`printenv\`, ni \`echo\` de la variable. Ne lance ni \`onboard\` ni \`auth\`.
- **Dis à la fin** ce que tu as créé avec ElevenLabs (musique, voix, bruitages, images, vidéos).

${sons}${partieReseaux()}${partieAjoutees()}## La 3D avec Blender

${blender?.ok ? `Blender ${blender.version} est installé sur cet ordinateur : \`${blender.chemin}\`.` : 'Si Blender est installé (le message de départ le dit), voici comment s’en servir. Sinon, fais la 3D dans la page avec \`@remotion/three\`.'}

- **Lance-le sans interface, avec les réglages d'usine** : \`"${blender?.chemin ?? '/Applications/Blender.app/Contents/MacOS/Blender'}" -b --factory-startup --python scene.py -- tes arguments\`. Sans \`--factory-startup\`, Blender peut être en français : les nœuds et les objets créés portent alors des noms traduits, et un script qui cherche « Principled BSDF » échoue.
- **N'appelle jamais Blender par un lien** (\`~/.local/bin/blender\`, par exemple) : il cherche ses fichiers à côté de son exécutable et ne démarre pas (« No module named 'bpy_types' »). Utilise le chemin complet ci-dessus.
- **Cherche un nœud par son type**, pas par son nom : \`next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')\`.
- **Moteur** : Eevee, rapide (une image en une seconde environ). Son nom change selon la version (\`BLENDER_EEVEE_NEXT\` de la 4.2 à la 4.5, \`BLENDER_EEVEE\` sinon) : lis la liste des moteurs avant de choisir. Garde Cycles pour une image fixe.
${carteNvidia() ? `- **Cycles sur la carte graphique** (${carteNvidia().nom}) : sinon il calcule sur le processeur, dix fois plus lentement. Au début du script : \`p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; bpy.context.scene.cycles.device = 'GPU'; bpy.context.scene.cycles.denoising_use_gpu = True\`. Une image 1080p à 256 échantillons prend alors quelques secondes : Cycles devient possible pour une courte animation (des reflets, du verre, des ombres douces).
` : ''}- **Fond transparent** : \`scene.render.film_transparent = True\`, images PNG en RGBA, rangées dans \`remotion/public/3d/<scène>/0001.png\`, \`0002.png\`…
- **Même cadence que la vidéo** (\`scene.render.fps\`), et une taille égale à celle où l'élément sera affiché, pas plus.
- **Couleurs fidèles** : \`scene.view_settings.view_transform = 'Standard'\`, sinon les couleurs du projet sortent ternes.
- **Texte en relief** : charge une police \`.ttf\` ou \`.otf\` (les \`.woff2\` du kit ne conviennent pas), par exemple \`/System/Library/Fonts/Supplemental/Impact.ttf\` ou \`DIN Condensed Bold.ttf\`.
- **Dans le kit** : une \`<Img>\` par image, choisie d'après le numéro d'image (\`staticFile('3d/intro/' + String(n).padStart(4, '0') + '.png')\`), comme le fait \`Decoupe\` dans \`Montage.tsx\`.
- Rends d'abord **une seule image** pour vérifier le cadrage et la lumière, regarde-la, puis rends la suite.

## Le son : voix claire et mixage

Une voix qu'on comprend sans effort, une musique qui ne la couvre jamais, un volume égal d'un plan à l'autre : c'est ce que l'humain entend d'abord. Les mesures de chaque rush (\`sources[].mesures.son\` dans \`montage.json\`, et \`analyse/\`) disent déjà où il y a du bruit de fond, une voix étouffée ou de l'écho.

1. **Nettoie chaque voix qui en a besoin.** Si un plan a \`fichier.clair\`, l'humain l'a déjà fait : prends ce fichier. Sinon :
   \`derush-son clair plans/M3-interview.mp4 rendu/son/M3-clair.wav\` (\`auto\` par défaut : Dérush mesure le fond sonore et choisit « léger » pour une voix déjà nettoyée par le téléphone ou une appli, « normal » sinon ; \`--force doux\` pour garder l'ambiance, \`fort\` pour un son très sale, \`--echo\` pour une voix qui résonne ; \`--debut s --duree s\` pour un passage). Regarde \`apres.brillance_db\` : entre −15 et −11, la voix est nette ; en dessous de −16, elle reste sourde. Ne garde pas la voix d'origine « parce qu'elle est plus naturelle » sans l'avoir mesurée : une voix sourde fatigue et se comprend mal sur un téléphone. Le résultat a exactement la durée du passage, reste synchrone avec l'image, et sort à −16 LUFS : remplace le son du plan par ce fichier (\`<Audio>\` muet sur la vidéo, la voix claire à côté, mêmes temps).
2. **Mixe.** La voix devant ; la musique bien en dessous quand quelqu'un parle, qui remonte dans les silences ; les bruitages sur l'image exacte du geste. Le plus simple : rends la vidéo sans son, puis
   \`derush-son mixer mix.json rendu/son/mix.wav\` avec \`{"duree": 46, "pistes": [{"fichier": "rendu/son/voix.wav", "role": "voix"}, {"fichier": "sons/musique.mp3", "role": "musique", "longueur": 46, "fondu_sortie": 2, "effets": [{"type": "etouffer", "de": 15.8, "a": 23.2}]}, {"fichier": "rendu/son/clic.wav", "role": "effet", "debut": 3.2, "gain_db": -8}]}\`.
   - **La musique se règle toute seule d'après la voix** : Dérush mesure les deux et la pose **15 dB sous la voix** pendant qu'on parle (\`"musique_sous_voix_db"\` à la racine du plan pour changer : 12 = plus présente, 18 = plus discrète), et la fait **remonter de 6 dB** dans les silences de plus d'une seconde (\`"remontee_db"\`, 0 pour un lit constant). Le \`gain_db\` d'une musique ajuste encore ce niveau (+3 = un peu plus présente). \`"ducking": false\` : chaque piste garde exactement son \`gain_db\`, rien d'automatique.
   - **La musique suit le sens** : \`"effets"\` d'une piste, en temps de la vidéo : \`etouffer\` (comme derrière un mur : un passage grave, un souvenir, une prison), \`couper\` (un silence qui fait effet), \`volume\` avec \`db\` (plus fort ou plus faible sur un passage). Fondus de 0,3 s.
   - Le tout sort à −14 LUFS, crête −1 dBTP ; la réponse donne le volume de la voix et le gain posé sur chaque musique. Colle ce son sur la vidéo : \`ffmpeg -i video.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k final.mp4\`.
3. **Mesure.** \`derush-son mesurer rendu/final.mp4\` : −14 LUFS (±1), crête sous −1 dBTP. Écoute ce que tu peux (Earshot, s'il est là) avant de livrer.

## La musique faite sur l'ordinateur

Un vrai morceau sonne toujours mieux qu'une musique calculée : prends d'abord celui de la personne, un morceau de sa bibliothèque de sons, ou une musique d'ElevenLabs s'il est branché, puis \`derush-musique temps\` (pour couper dessus) et \`derush-musique ajuster\` (pour le mettre à la durée du film, avec sa vraie fin).

Quand il n'y a aucun morceau qui convient, ou que la personne ne veut dépenser aucun crédit, \`derush-musique\` fait la musique ici, sans Internet. Deux façons :

1. **Un fond d'après un style**, en une commande. \`derush-musique styles\` les décrit. \`derush-musique style piano -o rendu/son/fond.wav --duree 46 --scenes "intro=0,recit=8,tournant=31,fin=41" --sommet tournant --sous-voix\` : donne les vrais changements de plan dans \`--scenes\`, la musique change à chacun et son tempo est choisi pour tomber dessus (\`ecart_coupes_ms\` dans la réponse). \`--graine 2\`, \`3\`… pour un autre tirage.
2. **Une partition écrite pour ce film.** Tu composes en notation ABC (tout est dans \`derush-musique --help\`, exemple compris), \`derush-musique lire\` vérifie sans rien jouer, \`derush-musique jouer musique.abc -o rendu/son/musique.wav --reperes "debut=0,tournant=31"\` joue et pose chaque \`!mark:nom!\` sur son moment du film. Écris pour l'image : un motif court qu'on retient, un silence juste avant le moment fort, la mélodie loin du registre de la voix quand quelqu'un parle, la dernière note sur la dernière image.

Ensuite \`derush-son mixer\` la pose sous la voix. **Dis-le en une ligne à la personne** : les instruments sont calculés (de la synthèse), pas enregistrés. Tu ne peux pas l'entendre : fais-la écouter par Earshot s'il est là, sinon dis seulement ce que tu as mesuré (durée, volume, tempo, repères).

Pour couper sur un morceau déjà fait : \`derush-musique temps sons/musique.mp3 --caler "3.2,7.9,12.4"\`.

## Les couleurs : étalonnage et Log

Chaque plan doit avoir l'air de venir du même film : même exposition, même blanc, même saturation. Les mesures de chaque rush sont dans \`sources[].mesures.image\` (exposition, contraste, saturation, dominante, Log probable).

- **Le Log est déjà converti.** Si \`sources[].couleur_camera\` est donné (S-Log3, V-Log, D-Log M…), le fichier de \`plans/\` est déjà en couleurs normales (Rec.709). Si un rush a l'air gris et plat mais n'est pas converti (\`mesures.image.log_probable\`), dis-le à l'humain : il le convertit en un clic (menu « … » du média, Couleurs de la caméra).
- **Ce que l'humain a réglé, tu le gardes** : \`couleur\` d'un plan (déjà appliqué par le kit, avec \`colorCorrection\`), \`couleur_reglages\` (ses curseurs, de −100 à 100). Affine par-dessus, ne repars pas de zéro.
- **Étalonne toi-même les autres plans**, dans \`PlanVideo\` (\`Montage.tsx\`) : \`import {colorCorrection} from '@remotion/effects/color-correction'\`, puis \`effects={[colorCorrection({exposure, contrast, saturation, temperature, tint})]}\` (exposition en diaphragmes de −5 à 5 ; contraste et saturation : 1 = rien ; température et teinte de −1 à 1). Corrige d'abord ce qui est faux (une image trop sombre, une dominante orangée ou verte), puis donne un look discret et commun à tout le film. Pour un LUT : \`import {lut} from '@remotion/effects/lut'\` et \`lut({content: texteDuFichierCube})\`.
- **Vérifie** : rends une image fixe de chaque plan (\`npx remotion still\`) et pose-les côte à côte. Peau naturelle, blancs blancs, noirs pas bouchés, rien de brûlé.

## Pièges déjà rencontrés

Ils ont coûté du temps à des IA avant toi ; évite-les d'emblée.

- **Les commandes de Dérush disent tout avec \`--help\`** : \`derush-son\`, \`derush-musique\`, \`derush-toile\`, \`derush-ralenti\`, \`derush-agrandir\`, \`derush-relief\`, \`derush-medias\`, \`derush-controle\`, \`derush-detourer\`, \`derush-ecouter\` (pour une IA qui entend le son : ChatGPT avec GPT-6.3 Astra), \`derush-youtube\`, \`node remotion/images.mjs --help\`. Inutile d'ouvrir leur code.
- **FFmpeg de Dérush est récent (version 9)** : \`-vsync\` n'existe plus, écris \`-fps_mode passthrough\` (ou \`cfr\`).
- **Un son à travailler s'extrait en virgule flottante** (\`-c:a pcm_f32le\`) : en 16 bits, les crêtes d'un AAC au-dessus de 0 dB sont écrêtées.
- **Mesurer un texte avant que les polices soient chargées donne une mesure fausse** (\`measureText\` et \`fitText\` de @remotion/layout-utils la gardent en cache) : mesure après \`usePolices()\` (pièces du kit) ou \`document.fonts.load\`.
- **Un contour épais mange l'espace entre les mots** : de vraies espaces, ou un écart d'au moins 0,3 em plus le contour (\`derush-controle\` le voit).
- **Certains sons de la bibliothèque demandent un crédit** (CC BY) : après un choix automatique (Real SFX), regarde \`credit\` dans \`catalog.csv\` ; préfère un son sans crédit à citer, ou cite-le.
- **Le disque peut être presque plein** : \`df -h .\` avant un gros rendu ; efface au fil de l'eau tes intermédiaires lourds (rendus d'essai, extractions d'images). Ne cherche jamais un fichier sur tout le disque (\`find /\`).
- **Une voix « plus naturelle » sans mesure** : compare \`brillance_db\` avant et après \`derush-son clair\` ; une voix qui reste sourde (sous −16) se comprend mal sur un téléphone.

## Où mettre ton code

- Une scène à toi : un fichier dans \`remotion/src/\`, appelé depuis \`Montage.tsx\` à la place d'un \`<ACreer>\`. Garde le \`from\` et le \`durationInFrames\` de la case.
- Un effet du catalogue à régler : \`habillage.effets\` dans \`montage.json\`. Le catalogue complet, avec les réglages possibles, est dans \`habillage.catalogue\`.
- Un changement de découpe : \`retours-ia.json\`, pour que l'humain le voie dans Dérush.
`;
}

/** Les règles pour bien animer, écrites pour l'IA qui monte : elles partent dans chaque pack (MOTION.md). */
export function guideMotion() {
  return `# Bien animer

Ce que l'humain attend : une vidéo qui a l'air montée par un bon monteur, pas par une machine. Ces règles viennent de retours réels sur des vidéos faites avec Dérush.

## La méthode

C'est ainsi qu'ont été faits les meilleurs montages livrés par Dérush. Elle prend du temps : c'est ce temps qui fait la différence. Ne saute aucune étape.

1. **Regarde tout, en vrai.** Une planche d'une image par seconde de chaque rush ; 6 à 10 images par seconde sur les passages riches (un objet montré, des pages, un geste, un effet déjà incrusté) ; les images clés en pleine taille. L'analyse de Dérush a déjà repéré ce qui est incrusté dans les rushes (\`incrustes\` dans \`analyse/<rush>.json\` : images noires, flashs, flous, logo d'une appli, texte, son coupé) : sale, on le retire ou on le refait mieux.
2. **Relis le texte mot à mot.** Corrige chaque nom propre (vérifie l'orthographe sur le web : un auteur, une collection, un lieu) et chaque mot mal entendu ; réécoute un passage douteux (Whisper sur l'ordinateur). Repère les redites, les hésitations, les mots repris et les pauses qui traînent : garde tout ce qui est dit, dans l'ordre, sauf ce qui se répète ou hésite (la meilleure prise d'une redite).
3. **Compare deux ouvertures.** Une action, une parole ou un contraste précis peut suffire. Vérifie très vite la promesse du premier plan. Si tu ajoutes un titre, essaie aussi l’image seule. Utilise le détourage et la typographie expressive quand ils font partie du style demandé.
4. **Écris ton plan avant de fabriquer** : \`coupes.json\` avec un titre et une note par passage, puis \`rendu/timeline.json\` (l'accroche choisie, chaque titre, carte, effet, musique, bruitage, avec son temps).
5. **Prépare la matière en comparant.** Voix claire : \`derush-son clair\` en \`auto\`, puis compare \`brillance_db\` avant et après (entre −15 et −11 : nette). Étalonnage : trois essais côte à côte, le visage à 100 %, garde l'ambiance du lieu. Détourage pour un titre derrière la personne (garde devant ce qui doit rester devant : une main, des étincelles). Une image fixe filmée (une page, un document, un écran) : la moyenne de ses images immobiles est plus nette et sans bruit.
6. **Habille le récit avec intention.** D’abord une coupe claire et un son propre. Ajoute une carte pour se situer, une légende pour identifier, une animation pour expliquer. Prends tes repères dans les couleurs et les formes du sujet. Avant de garder un effet, compare avec et sans. Les pièces du kit se trouvent dans \`remotion/src/pieces/LISEZMOI.md\`.
7. **La musique raconte aussi.** Choisis-la au tempo (mesure-le : \`derush-musique temps\`), cale un temps fort sur l'arrivée d'un objet ou d'un titre, et fais-la suivre le sens : étouffée sur un passage grave, rouverte sur le tournant, coupée pour un silence qui fait effet (\`derush-son mixer\` et ses \`effets\`, voir \`OUTILS.md\`). Garde les sons du lieu. Renforce un geste au besoin, discrètement.
8. **Si des sous-titres sont demandés**, groupe les mots par sens, calés sur la voix nettoyée (vérifie le début des mots qui suivent un silence), sans isoler un article. Ne souligne le mot prononcé que si le style le demande (\`<SousTitres>\` du kit le fait). Un contour épais mange l'espace entre les mots : écris de vraies espaces ou un écart d'au moins 0,3 em plus l'épaisseur du contour. Sur un fond clair (une page blanche), une plaque sombre derrière le texte.
9. **Contrôle avant le rendu complet** : \`node remotion/images.mjs --de 0 --a 10 --pas 10\` rend des images fixes et une planche ; fais-en pour toute la vidéo, partie par partie (20 à 30 images chacune), agrandis chaque effet (une page qui tourne, un titre qui arrive), corrige, recommence.
10. **Après le rendu** : une planche à deux images par seconde, chaque transition image par image, quatre images en pleine taille (titre, sous-titres, carte, carton de fin), puis \`derush-controle\` : rien dans \`a_corriger\`, et chaque point de \`a_regarder\` (accroche, voix, rythme, raccords) tranché, corrigé ou gardé pour une raison que tu dis. Les zones des réseaux, le son (−14 LUFS), et fais écouter le mixage par Earshot.
11. **Dis ce que tu n'as pas pu faire**, et pourquoi (une image d'origine trop floue, un son qui manque), et ce que tu as appris d'utile pour les prochains montages dans \`carnet-ia.md\` (voir \`LISEZMOI-IA.md\`).

## Avant d'animer

- Une seule idée par plan. Si deux choses bougent en même temps, l'œil n'en suit aucune.
- Reprends l'identité du projet : la couleur d'accent et les polices sont dans \`style\` (\`montage.json\`). Deux polices au plus, trois tailles de texte au plus.
- Écris ton plan en quelques lignes (ce qui se passe, seconde par seconde) avant de coder.
- N'invente rien : pas de chiffre, de nom ni de citation qui ne vienne pas des rushes, du brief ou des fichiers donnés.

## Le rythme

- À 25 images/s, essaie une entrée de 8 à 14 images et une sortie de 6 à 10. Choisis leur durée en fonction du geste et de la cadence du projet.
- Décale les éléments d'un même groupe de 2 à 4 images : le titre, puis le sous-titre, puis le trait.
- Rien ne bouge à vitesse constante. \`spring()\` pour ce qui arrive (\`damping\` de 14 à 20 pour un léger rebond, 200 pour aucun), \`Easing.bezier(0.16, 1, 0.3, 1)\` pour ce qui glisse. Seule l'opacité peut être linéaire.
- Un texte reste à l'écran le temps de le lire deux fois : au moins 1,2 s, et 0,3 s par mot.
- Cale les coupes et les apparitions sur la parole (fin de phrase, mot fort) ou sur le temps de la musique. Les temps des mots sont dans \`sous-titres/mots.json\`.
- Sur un format court, choisis les premières images pour rendre le sujet évident. Teste le départ sur une action, une phrase ou un son. Un titre n’est utile que s’il ajoute une information.

## Le texte

- Fais apparaître mot par mot ou ligne par ligne, derrière un cache (\`overflow: hidden\` et une translation), plutôt que lettre par lettre.
- Sur une image filmée, un texte a besoin d'un contour, d'une ombre ou d'un fond. Vérifie-le sur l'image la plus claire du plan.
- Un contour (\`WebkitTextStroke\`) déborde de moitié de chaque côté des lettres : entre deux mots, il mange l'espace. Avec \`display: flex\` et \`gap\`, prends un écart d'au moins 0,3 em **plus** l'épaisseur du contour, sinon les mots se collent (« cettecollection »). \`derush-controle\` le voit.
- Aucun texte ne touche le bord de l'image : mesure-le ou réduis-le pour qu'il tienne dans la zone sûre, même le plus long.
- Reste dans les zones sûres du réseau visé (\`livraison\` dans \`montage.json\`) : rien d'important sous les boutons ni sous la légende.
- Si un plan a déjà du texte incrusté, n'en rajoute pas par-dessus.

## Les transitions et les effets

- Une transition prolonge un mouvement qui existe déjà dans l'image : un geste, un panoramique, un objet qui passe. Sans mouvement à prolonger, une coupe franche est meilleure.
- Deux sortes de transitions au plus dans une vidéo.
- Pas de flash blanc sur une transition portée par un objet lancé vers la caméra : l'objet fait déjà le travail.
- Un zoom lent de 2 à 4 % sur un plan fixe suffit à le rendre vivant.
- Le flou de mouvement (\`@remotion/motion-blur\`) se garde pour ce qui va vite. Partout, il fatigue.

## La fin

- Le carton de fin ne se pose jamais sur une image figée : le fond continue de bouger (la vidéo, ralentie ou floutée, ou un fond animé).
- Termine sur une image qui peut se rejouer : la boucle doit paraître naturelle.

## Le son

- Pour clarifier un rush de la timeline utilise \`clarifier_voix\` puis \`regler_son\` avec la version \`clair\`. Dans un pack utilise \`derush-son clair\`. Le moteur automatique exploite la RTX disponible, notamment Maxine. Si la personne demande Studio Voice, choisis le moteur \`broadcast\`. Écoute la voix et garde l’ambiance du tournage si elle sert le film.
- Chaque accent visuel a son bruit, posé sur l'image exacte de l'impact. Les sons du kit sont dans \`remotion/public/sons/\`.
- La voix reste devant : la musique environ 15 dB plus bas quand quelqu'un parle, qui remonte dans les silences (\`derush-son mixer\` le règle tout seul, d'après la voix mesurée).
- La musique suit le sens : étouffée sur un passage grave, rouverte sur le tournant, coupée pour un silence qui fait effet (\`effets\` d'une piste, dans \`derush-son mixer\`).
- Vise −14 LUFS, avec une crête à −1 dBTP au plus.

## Les couleurs

- Étalonne toujours : une vidéo montée avec des plans de couleurs différentes trahit l'amateur. Corrige, puis harmonise (voir \`OUTILS.md\`, « Les couleurs »).

## La 3D

- En accent, pas en décor : 1 à 3 secondes (un titre en relief, un objet qui tourne, une intro).
- Dans la page avec \`@remotion/three\` pour ce qui est simple ; avec Blender pour ce qui doit être réaliste. Voir \`OUTILS.md\`.
- Trois lumières au plus, les couleurs du projet, et une caméra qui bouge lentement.
- Un halo seulement sur ce qui émet de la lumière (un néon, un écran, une étincelle), jamais pour faire joli.
- Une chute, un choc, une pile d'objets se simulent (Rapier, voir \`OUTILS.md\`) plutôt que de s'animer à la main.

## Ce qui trahit une vidéo faite par une machine

- Tout bouge en même temps, tout le temps.
- Des dégradés, des halos et des particules sans raison.
- Des icônes génériques à la place des vraies images du projet.
- Des animations toutes à la même vitesse.
- Du texte qu'on n'a pas le temps de lire, ou qui répète mot pour mot ce qui est dit sans rien souligner.

## Contrôler son travail

1. Avant le rendu complet : \`node remotion/images.mjs --de <s> --a <s> --pas <images>\` pour chaque partie de la vidéo (20 à 30 images par planche, toute la vidéo y passe), regarde-les vraiment, agrandis chaque effet, corrige.
2. Rends la vidéo, fais une planche (deux images par seconde) et regarde l'enchaînement.
3. Regarde chaque transition image par image : pas d'image noire, pas de saut.
4. Quatre images en pleine taille (titre, sous-titres, carte, carton de fin) : la typographie se juge à 100 %.
5. Vérifie le MP4 avec \`derush-controle rendu/final.mp4\`. Corrige les défauts de lecture confirmés. Revois les points signalés sur l’ouverture, la voix, le rythme et les raccords. Un geste clair peut ouvrir le film à lui seul. Préserve les silences expressifs et les respirations. Recontrôle la dernière version, deux passes de correction au plus.
6. Puis suis « Vérifier avant de livrer » dans \`LISEZMOI-IA.md\`.
`;
}
