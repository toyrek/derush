// Dérush — fonctions partagées par le serveur (Node) et l'interface (navigateur).
// Convention : toutes les durées sont en secondes ; une « image » est un numéro de frame compté depuis 0.
// Le montage est toujours calé sur la grille d'images de la sortie (projet.sortie.fps).

export const VERSION = '16.2.0';

// Une émission de deux heures peut contenir plusieurs milliers de plans.
// Le manifeste, la table de l’IA et la remise des coupes partagent cette borne.
export const limitePlansIA = mode => mode==='longue' ? 12000 : 300;

// Quand le dossier est trop grand, garder les extrémités et répartir les
// autres prises sur tout le tournage, dans l’ordre de la bibliothèque.
export function echantillonReparti(liste,maximum) {
  if(liste.length<=maximum || maximum<=1)return liste.slice(0,maximum);
  return Array.from({length:maximum},(_,i)=>liste[Math.round(i*(liste.length-1)/(maximum-1))]);
}

// Un rendu repris dans la timeline peut lui-même être devenu un média.
// Écarter ces livraisons dès le décompte, dans l’éditeur comme dans le dérushage.
export function rushDuProjet(d, m) {
  if (m?.type !== 'video' || m.origine === 'export' || m.voix_invitee || /-20\d{6}-\d{6}\.mp4$/i.test(m.nom || '')) return false;
  return !Array.isArray(d.sequences) || !d.sequences.some(s => s?.origine?.mode === 'fichier' && s.origine.fichier && (
    s.origine.fichier === m.nom || String(m.chemin || '').split(/[\\/]/).at(-1) === s.origine.fichier));
}
export const cleProjetFenetre = (racine) => [...String(racine ?? '')].reduce((h,c) => (Math.imul(h,31)+c.charCodeAt(0)) >>> 0,7).toString(36);

export const FORMATS = {
  vertical: {nom: 'Vertical 9:16 (Reels, TikTok, Shorts)', ratio: '9:16', largeur: 1080, hauteur: 1920},
  horizontal: {nom: 'Horizontal 16:9 (YouTube)', ratio: '16:9', largeur: 1920, hauteur: 1080},
  carre: {nom: 'Carré 1:1', ratio: '1:1', largeur: 1080, hauteur: 1080},
  portrait: {nom: 'Portrait 4:5 (fil Instagram)', ratio: '4:5', largeur: 1080, hauteur: 1350},
};
export const CADENCES = [24, 25, 30, 50, 60];

// Blocs vides : des cases dans le montage, que l'IA remplira (elles prennent du temps dans la vidéo).
export const GENRES_BLOC = {
  scene: 'Scène à créer',
  titre: 'Titre / carton',
  animation: 'Animation / motion design',
  '3d': 'Scène 3D (Blender…)',
  generee: 'Image ou vidéo générée par IA',
  carte: 'Carte',
  image: 'Image / photo',
  broll: 'Plan de coupe',
  transition: 'Transition',
  autre: 'Autre',
};
// Indications : des consignes posées par-dessus le montage, sur une plage de temps (elles ne changent pas la durée).
export const GENRES_INDICATION = {
  texte: 'Texte à l’écran',
  animation: 'Animation',
  effet: 'Effet',
  zoom: 'Zoom / recadrage',
  musique: 'Musique',
  son: 'Son / bruitage',
  'sous-titres': 'Sous-titres',
  transition: 'Transition',
  note: 'Note',
};

// Le genre de vidéo : il règle le style de départ, et dit à l'IA quelle recette suivre (voir lib/recettes.mjs).
export const TYPES_VIDEO = {
  libre: {nom: 'Libre', description: 'Je fais à ma façon.', look: 'simple'},
  trend: {nom: 'Trend, voyage', description: 'Des plans courts, de la musique, des effets sur les coupes.', look: 'trend'},
  podcast: {nom: 'Extrait de podcast', description: 'Une voix, des sous-titres, des images à créer.', look: 'podcast'},
  face: {nom: 'Face caméra', description: 'Quelqu’un parle à la caméra : sous-titres et mots forts.', look: 'trend'},
  explication: {nom: 'Explication', description: 'Un sujet expliqué, avec des cartes, des chiffres, des schémas.', look: 'simple'},
  evenement: {nom: 'Événement, teaser', description: 'Une annonce ou un retour en images, avec un carton de fin.', look: 'cinema'},
};

// Le genre du film reste distinct du style des vidéos courtes du même projet.
export const GENRES_LONGS = {
  libre: 'Format libre', vlog: 'Vlog et voyage', documentaire: 'Documentaire et reportage',
  science: 'Vulgarisation et enquête', cours: 'Tutoriel et formation', fitness: 'Fitness et séance guidée',
  feat: 'Feat and fun · Entre invités', defi: 'Défi et divertissement', podcast: 'Entretien et podcast', cuisine: 'Cuisine et fabrication',
  essai: 'Test et comparatif', jeu: 'Jeu et direct', fiction: 'Film et fiction', musique: 'Musique et spectacle',
  face: 'Récit face caméra', sport: 'Sport et événement',
};
export function genreLong(brief) {
  if (typeof brief?.genre_long==='string' && Object.hasOwn(GENRES_LONGS, brief.genre_long)) return brief.genre_long;
  const anciens = {trend:'vlog', podcast:'podcast', explication:'science', face:'face', evenement:'sport'};
  return typeof brief?.type==='string' && Object.hasOwn(anciens, brief.type) ? anciens[brief.type] : 'libre';
}

// Même création depuis la fenêtre et la porte MCP, avec ou sans fenêtre
// ouverte. Un cadre « auto » demandé explicitement reste automatique.
export function departMontage(looks,{mode='montage',format,genre='trend',genre_long,duree_visee}={}) {
  const film=mode==='longue';
  const type=mode==='motion'?'explication':film||mode==='son'?'libre':
    typeof genre==='string'&&Object.hasOwn(TYPES_VIDEO,genre)?genre:'trend';
  const look=film?'reportage':TYPES_VIDEO[type].look;
  const {style}=looks[look]??looks.simple;
  const preset=format??(film?'horizontal':'auto');
  const sortie=typeof preset==='string'&&Object.hasOwn(FORMATS,preset)?{preset,fps:30,auto:false}:
    mode==='motion'?{preset:'vertical',fps:30,auto:false}:{auto:true,fps:30};
  const brief=film?{type,genre_long:genreLong({genre_long,type:genre}),plateformes:'YouTube',
    duree_visee:typeof duree_visee==='string'?duree_visee.trim().slice(0,60):''}:{type};
  return {mode,sortie,brief,style:{...style,look,sous_titres:{...style.sous_titres,style:'aucun'}}};
}

/**
 * Les modes de création : ce que la personne donne, et ce que l'IA doit en faire. « matiere » dit s'il faut déposer
 * quelque chose avant de demander ; « consigne » est redite à l'IA à chaque message.
 */
export const MODES = {
  montage: {nom: 'Montage', description: 'Tu déposes tes vidéos, ton IA les monte.', matiere: true, consigne: ''},
  longue: {nom: 'Vidéo longue', description: 'Écris et monte un film YouTube par chapitres, du premier plan à la description.', matiere: false,
    consigne: 'Mode vidéo longue YouTube. Suis le genre et le public du brief. Prépare une progression par chapitres, vérifie les raccords et la conclusion. Pour une demande de script, de recherche ou de plan seule, écris sans rendre de vidéo. Pour un film, livre la version complète et ses sources. Ne publie rien sans demande explicite.'},
  motion: {nom: 'Motion design', description: 'Rien à déposer : tu décris, ton IA cherche, écrit et anime tout.', matiere: false,
    consigne: 'Mode « motion design » : il n’y a pas de rush à monter (seulement les pièces jointes, s’il y en a). Tout est à créer dans Remotion : textes animés, formes, schémas, chiffres, icônes, transitions, et le son (ElevenLabs s’il est branché, sinon la bibliothèque de sons, sinon rien). Avant d’animer : cherche sur le web ce qu’il te faut (faits, chiffres, exemples) et garde tes sources ; écris un plan court (une accroche, 3 à 6 scènes, une fin) ; respecte la charte et le logo joints. Lis MOTION.md et la compétence motion-graphics. Dans ton compte rendu, cite tes sources en une ligne.'},
  extraits: {nom: 'Extraits courts', description: 'Une longue vidéo ou un podcast : ton IA en tire les meilleurs moments.', matiere: true,
    consigne: 'Mode « extraits courts » : la matière est longue (une vidéo, un podcast, un direct). Lis le texte mot à mot, trouve les meilleurs passages (compétences yt-shorts, podcast-and-audiograms, captions-and-clipping), et fais un clip par passage : 20 à 60 secondes, vertical sauf demande contraire, une première phrase qui accroche, des sous-titres, un titre. Livre-les tous dans rendu/livraison/, avec leur titre.'},
  voix: {nom: 'Voix off', description: 'Tu filmes, tu racontes : enregistre ta voix sur tes images, ton IA monte dessus.', matiere: true,
    consigne: 'Mode « voix off » : l’humain raconte ses images. Sa voix (enregistrée dans Dérush ou importée, marquée "voix_off" dans les superpositions de montage.json) est le fil du film : garde-la entière et dans l’ordre, sauf s’il te demande de la couper. Travaille dans cet ordre : 1) nettoie la voix sans la dénaturer (ffmpeg-skill, audio.py --voice ; ou l’isolateur de voix d’ElevenLabs s’il est branché) et mets-la à un niveau régulier ; 2) transcris-la mot à mot ; 3) remonte les images sur ce qu’elle dit (le bon plan au bon mot, les coupes sur les respirations), avec le son d’origine des plans très bas ou coupé sous la voix ; 4) pose des sous-titres calés sur les mots ; 5) ajoute une musique discrète qui baisse quand la voix parle, si elle aide. Si l’humain demande seulement d’améliorer la voix ou de poser des sous-titres, ne touche pas à son montage. Sans voix off dans le projet : suis contexte/voix-off.md s’il est là (ses réponses, son choix) ; sinon dis-lui qu’il peut l’enregistrer avec le bouton du micro (Dérush peut lui poser des questions pour l’aider à l’écrire) ou te demander une voix ElevenLabs.'},
  son: {nom: 'Sur un son', description: 'Une musique, une voix ou un podcast : ton IA crée les images qui vont avec.', matiere: true,
    consigne: 'Mode « sur un son » : la matière est un son (musique, voix, podcast). Crée l’image qui va avec : du motion design calé sur le rythme ou sur les mots (paroles ou sous-titres mot à mot), et des visuels générés si ElevenLabs est branché. Le son d’origine reste la bande son, sans le recouvrir.'},
};

// Tout ce que FFmpeg sait lire : vidéos (caméras, téléphones, drones, GoPro, Insta360…), sons et images fixes.
export const EXT_VIDEOS = /\.(mp4|mov|m4v|mkv|webm|avi|mts|m2ts|ts|mxf|mpg|mpeg|m2v|vob|3gp|3g2|wmv|asf|flv|f4v|ogv|dv|mod|tod|insv|lrv|hevc|h264|h265|264|265|y4m|gif)$/i;
export const EXT_SONS = /\.(mp3|wav|m4a|aac|aif|aiff|aifc|flac|ogg|oga|opus|wma|caf|alac|ac3|eac3|mka|amr|m4b)$/i;
export const EXT_IMAGES = /\.(jpe?g|png|webp|heic|heif|tiff?|bmp|avif)$/i;
// Formats RAW de caméra de cinéma : FFmpeg ne sait pas les décoder
export const EXT_RAW = /\.(r3d|braw|ari|arx|crm|cine)$/i;
export const EXT_MEDIAS = new RegExp(`(${[EXT_VIDEOS, EXT_SONS, EXT_IMAGES].map((r) => r.source).join('|')})`, 'i');

const pad = (n, w = 2) => String(Math.floor(Math.abs(n))).padStart(w, '0');
export const arrondi = (x, n = 4) => Math.round(x * 10 ** n) / 10 ** n;
export const borner = (x, a, b) => Math.min(b, Math.max(a, x));

/** Numéro d'image (frame) le plus proche d'un temps donné. */
export const versImage = (s, fps) => Math.round(s * fps + 1e-7);
/** Ramène un temps sur la grille d'images. */
export const surGrille = (s, fps) => versImage(s, fps) / fps;

/** Timecode HH:MM:SS:II (non drop-frame, comme la plupart des logiciels de montage). */
export function tc(s, fps) {
  const nominal = Math.round(fps) || 30;
  const total = Math.max(0, versImage(s, fps));
  const sec = Math.floor(total / nominal);
  return `${pad(sec / 3600)}:${pad((sec / 60) % 60)}:${pad(sec % 60)}:${pad(total % nominal)}`;
}

/** Durée courte et lisible : « 4,4 s », « 1 min 05 ». */
export function dureeLisible(s) {
  if (!Number.isFinite(s)) return '—';
  if (s < 60) return `${(Math.round(s * 10) / 10).toLocaleString('fr-FR')} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  if (m < 60) return `${m} min ${String(r).padStart(2, '0')}`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

/**
 * Lit un temps tapé à la main. Formats acceptés :
 * « HH:MM:SS:II » (timecode), « HH:MM:SS », « MM:SS », « 12,5 » ou « 12.5 s » (secondes), « 372i » (images).
 * Renvoie des secondes, ou null si le texte n'est pas compris.
 * Un timecode se lit comme tc() l'écrit : il compte des images (à 29,97 i/s, une « seconde » du timecode fait 30
 * images, donc un peu plus d'une seconde réelle). C'est l'inverse exact de tc(), à toutes les cadences.
 */
export function lireTemps(txt, fps) {
  const t = String(txt ?? '').trim().replace(/,/g, '.').replace(/\s*(s|sec|secondes?)$/i, '');
  if (!t) return null;
  const img = /^(\d+)\s*i(mages?)?$/i.exec(t);
  if (img) return Number(img[1]) / fps;
  const parts = t.split(':');
  if (parts.some((p) => p === '' || !Number.isFinite(Number(p)))) return null;
  const n = parts.map(Number);
  if (n.length === 1) return n[0];
  const nominal = Math.round(fps) || 30;
  // les heures, minutes et secondes du timecode, en images (base « nominal »), ramenées à la vraie cadence
  const versSecondes = (sec, images = 0) => (sec * nominal + images) / (fps || nominal);
  if (n.length === 2) return versSecondes(n[0] * 60 + n[1]);
  if (n.length === 3) return versSecondes(n[0] * 3600 + n[1] * 60 + n[2]);
  if (n.length === 4) return n[3] >= nominal ? null : versSecondes(n[0] * 3600 + n[1] * 60 + n[2], n[3]);
  return null;
}

/** Un temps sous ses trois formes : secondes, numéro d'image, timecode. */
export const temps = (s, fps) => ({s: arrondi(s), image: versImage(s, fps), tc: tc(s, fps)});

/** Cadence de la source : celle du fichier vidéo, ou celle de la sortie pour un fichier son. */
export const fpsSource = (m, projet) => (m && m.fps) || projet.sortie.fps;

export const dureeItem = (it) => (it.type === 'plan' ? (it.sortie - it.entree) / vitesseDe(it) : it.duree);

// ——— 12.0 : la vitesse d'un plan (ralenti, accéléré) ———
// Un plan à la vitesse 0,5 montre le même passage de son fichier, deux fois plus lentement : il dure deux fois plus
// longtemps dans le montage. entree et sortie restent des temps du fichier ; seule la durée dans le montage change.
export const VITESSE_MIN = 0.05;
export const VITESSE_MAX = 100;
/** Les vitesses proposées d'un clic (le reste se tape). */
export const VITESSES = [0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8];
/** La vitesse d'un plan (1 : normale). */
export function vitesseDe(it) {
  const v = Number(it?.vitesse);
  return Number.isFinite(v) && v > 0 ? Math.min(VITESSE_MAX, Math.max(VITESSE_MIN, v)) : 1;
}
/** Le temps dans le fichier d'un plan, `dt` secondes après son début dans le montage. */
export const sourceDe = (it, dt) => it.entree + dt * vitesseDe(it);
/** Combien de secondes après le début du plan, dans le montage, passe l'instant `ts` de son fichier. */
export const montageDe = (it, ts) => (ts - it.entree) / vitesseDe(it);
/** Une vitesse dite en clair : « ×0,5 », « ×2 ». */
export const nomVitesse = (v) => `×${String(Math.round(v * 100) / 100).replace('.', ',')}`;

// ——— 12.0 : les fondus d'un plan (l'image depuis ou vers le noir, le son qui monte ou qui s'éteint) ———
export const COURBES_FONDU = {lineaire: 'Régulière', lente: 'Lente puis rapide', rapide: 'Rapide puis lente', douce: 'Douce (en S)'};
export const QUOI_FONDU = {tout: 'Image et son', image: 'L’image', son: 'Le son'};
/** Un fondu propre ({entree, sortie, courbe, quoi} : durées en secondes du montage), ou null s'il n'y en a pas. */
export function fonduPropre(f) {
  if (!f || typeof f !== 'object') return null;
  const s = (v) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.round(Math.min(30, x) * 1000) / 1000 : 0; };
  const o = {entree: s(f.entree), sortie: s(f.sortie)};
  if (!o.entree && !o.sortie) return null;
  // (une courbe et une cible que ces tables portent vraiment : « constructor », que tout objet connaît, passait)
  if (typeof f.courbe === 'string' && Object.hasOwn(COURBES_FONDU, f.courbe) && f.courbe !== 'lineaire') o.courbe = f.courbe;
  if (typeof f.quoi === 'string' && Object.hasOwn(QUOI_FONDU, f.quoi) && f.quoi !== 'tout') o.quoi = f.quoi;
  return o;
}
/**
 * Un élément coupé en deux : la moitié de gauche garde son fondu d'entrée et la transition qui l'amenait, celle de droite
 * son fondu de sortie. Recopiés des deux côtés, ils faisaient passer l'image par le noir (ou par un fondu enchaîné) à
 * l'endroit même de la coupe. La même règle pour la fenêtre (public/app.js) et pour la porte (public/porte.js).
 */
export function partagerFondus(gauche, droite) {
  for (const [x, bord] of [[gauche, 'sortie'], [droite, 'entree']]) {
    if (!x.fondu) continue;
    const f = fonduPropre({...x.fondu, [bord]: 0});
    if (f) x.fondu = f; else delete x.fondu;
  }
  delete droite.transition;
}

/**
 * Place chaque élément du montage sur la grille d'images de la sortie.
 * Les durées sont arrondies image par image et cumulées en images entières : aucune dérive, même sur un long montage.
 */
export function sequence(projet) {
  const fps = projet.sortie.fps;
  const segs = [];
  let f = 0;
  projet.montage.forEach((it, k) => {
    const n = Math.max(1, versImage(dureeItem(it), fps));
    segs.push({it, k, i0: f, i1: f + n, debut: f / fps, fin: (f + n) / fps});
    f += n;
  });
  return {segs, images: f, duree: f / fps, fps};
}

/** Élément du montage présent au temps t (null en dehors). */
export function segmentA(seq, t) {
  let a = 0;
  let b = seq.segs.length - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    const s = seq.segs[m];
    if (t < s.debut) b = m - 1;
    else if (t >= s.fin) a = m + 1;
    else return s;
  }
  return null;
}

// ——— Les passages protégés (Atelier de montage, onglet Protections) ———
// Une protection garde un intervalle de temps d'une piste de la vidéo ouverte : {id, sequence, piste, debut, fin, portee}.
// Le serveur refuse tout enregistrement qui le change, et la fenêtre refuse le geste avant même de l'enregistrer.
/** Le nom que la personne lit pour chaque piste qu'on peut protéger. */
export const PISTES_PROTEGEES = {montage: 'Montage', superpositions: 'Par-dessus', indications: 'Titres et effets'};
/** Ce qu'une protection garde d'un élément : tout, son seul son, ou sa seule image. */
function vueProtegee({it, debut, fin}, portee) {
  if (portee === 'son') {
    return {id: it.id, debut, fin, media: it.media, entree: it.entree, sortie: it.sortie, vitesse: vitesseDe(it), son: it.son, cles: it.cles?.gain,
      fondu: it.fondu?.quoi === 'image' ? null : it.fondu};
  }
  if (portee === 'image') {
    const {son, cles, notes, ...image} = it;
    const {gain, ...mouvements} = cles ?? {};
    return {debut, fin, image, mouvements};
  }
  return {it, debut, fin};
}
/** Ce qu'une protection regarde dans une version du projet : les éléments de sa piste qui touchent son intervalle. */
function partProtegee(projet, r) {
  const elements = r.piste === 'montage'
    ? sequence(projet).segs.map(({it, debut, fin}) => ({it, debut, fin}))
    : (projet[r.piste] ?? []).map((it) => ({it, debut: it.debut, fin: it.fin ?? it.debut + it.sortie - it.entree}));
  return elements.filter(({debut, fin}) => debut < r.fin && fin > r.debut).map((e) => vueProtegee(e, r.portee));
}
/** La phrase dite quand un passage protégé refuse un changement : ce qui est protégé, et les deux façons d'en sortir. */
const refusProtege = (r) => `Passage protégé (${PISTES_PROTEGEES[r.piste] ?? r.piste}, de ${r.debut} à ${r.fin} s) : ce changement le toucherait. `
  + 'Annule-le, ou libère ce passage dans l’Atelier de montage, onglet Protections.';
/**
 * Refuse, en levant une erreur, un changement qui touche un passage protégé de la vidéo ouverte. `avant` porte les
 * protections. L'erreur dit laquelle a refusé (`protection`) : la fenêtre peut alors mener la personne jusqu'à elle.
 */
export function verifierProtections(avant, apres) {
  for (const r of avant.protections ?? []) {
    if (r.sequence !== avant.sequence) continue;
    if (JSON.stringify(partProtegee(avant, r)) === JSON.stringify(partProtegee(apres, r))) continue;
    throw Object.assign(new Error(refusProtege(r)), {protection: r});
  }
}

// ——— Les chapitres (une vidéo du projet posée dans une autre, comme une case) ———
/** Le nombre de chapitres qu'on peut imbriquer les uns dans les autres. */
const CHAPITRES_IMBRIQUES_MAX = 16;
/** Une vidéo du projet et son montage : la timeline pour la vidéo ouverte, son entrée de la liste pour les autres. */
const videoDuProjet = (d, id) => (id === d.sequence ? d : d.sequences?.find((s) => s.id === id));
/**
 * Refuse, en levant une erreur, que la vidéo `parent` contienne la vidéo `enfant` comme chapitre : `enfant` doit exister,
 * ne pas être `parent` ni la contenir (une vidéo qui se contient elle-même ne peut plus être rendue), et ne pas
 * imbriquer plus de seize chapitres. Le serveur et la fenêtre appliquent cette même règle.
 */
export function verifierChapitre(d, parent, enfant) {
  const hauteurs = new Map(), enCours = new Set([parent]);
  function hauteur(id, profondeur) {
    const video = videoDuProjet(d, id);
    if (!video) throw new Error('Ce chapitre n’existe plus dans le projet.');
    if (enCours.has(id)) throw new Error('Cette liaison créerait une boucle : une vidéo ne peut pas se contenir elle-même.');
    if (profondeur > CHAPITRES_IMBRIQUES_MAX) throw new Error('Seize chapitres imbriqués au maximum.');
    if (hauteurs.has(id)) return hauteurs.get(id);
    enCours.add(id);
    let maximum = 1;
    for (const it of video.montage ?? []) if (it.sequence_liee) maximum = Math.max(maximum, 1 + hauteur(it.sequence_liee, profondeur + 1));
    enCours.delete(id);
    hauteurs.set(id, maximum);
    return maximum;
  }
  if (hauteur(enfant, 1) > CHAPITRES_IMBRIQUES_MAX) throw new Error('Seize chapitres imbriqués au maximum.');
}

/** Les anciennes transcriptions ont parfois des temps nommés debut et fin. */
export function motsAvecTemps(mots) {
  if (!Array.isArray(mots)) return null;
  if (mots.every(w=>w && w.d!=null && w.f!=null)) return mots;
  return mots.filter(Boolean).map(w=>({...w,d:w.d??w.debut,f:w.f??w.fin}));
}

/** Mots d'une transcription compris dans [entree, sortie[ (critère : le milieu du mot). */
export function motsEntre(mots, entree, sortie) {
  if (!mots) return [];
  const r = [];
  for (const w of mots) {
    const c = (w.d + w.f) / 2;
    if (c >= entree && c < sortie) r.push(w);
    else if (w.d >= sortie) break;
  }
  return r;
}

/** Texte lisible d'une suite de mots (les événements sonores entre parenthèses sont gardés tels quels). */
export function texteDesMots(mots) {
  let s = '';
  for (const w of mots) {
    const t = String(w.t ?? '').trim();
    if (!t) continue;
    // ponctuation et élisions collées : « tous, », « l'association », « (rires) »
    if (!s) s = t;
    else if (/^[,.…)\]%'’]/.test(t) || /^-\p{L}/u.test(t) || /['’([]$/.test(s)) s += t;
    else s += ` ${t}`;
  }
  return s;
}

/** Identifiant suivant : P1, P2… (jamais réutilisé grâce au compteur du projet). */
export function nouvelId(projet, prefixe) {
  projet.compteurs ??= {};
  projet.compteurs[prefixe] = (projet.compteurs[prefixe] ?? 0) + 1;
  return `${prefixe}${projet.compteurs[prefixe]}`;
}

/** Nom de fichier sans accents ni caractères spéciaux. */
export function slug(txt, max = 40) {
  return String(txt ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, max).replace(/-+$/g, '');
}

/** Coupe un texte en lignes de `largeur` caractères au plus (sans couper les mots, sauf s'ils sont trop longs). */
export function couperLignes(txt, largeur) {
  const lignes = [];
  for (const para of String(txt ?? '').split('\n')) {
    let l = '';
    for (const mot of para.split(/\s+/).filter(Boolean)) {
      if (!l) l = mot;
      else if ((l + ' ' + mot).length <= largeur) l += ' ' + mot;
      else { lignes.push(l); l = mot; }
      while (l.length > largeur) { lignes.push(l.slice(0, largeur)); l = l.slice(largeur); }
    }
    lignes.push(l);
  }
  return lignes;
}

/** Le format le plus proche d'une image largeur × hauteur (pour le format « comme la vidéo »). */
export function formatProche(largeur, hauteur) {
  const r = largeur / Math.max(1, hauteur);
  if (r >= 1.25) return 'horizontal';
  if (r >= 0.9) return 'carre';
  if (r >= 0.7) return 'portrait';
  return 'vertical';
}

/**
 * Ce qui appartient à chaque vidéo d'un projet (lib/sequences.mjs) : son montage, ses plans par-dessus, ses effets et
 * indications, son format. Le reste (médias, brief, style, conversation avec l'IA) est commun à tout le projet.
 */
export const CHAMPS_SEQUENCE = ['montage', 'superpositions', 'indications', 'sortie', 'marqueurs'];

// ——— 12.0 : les transitions entre deux plans (fondu enchaîné, volet) ———
// Centrées sur la coupe, comme dans les logiciels de montage : le plan qui sort continue un peu après sa fin, celui qui
// entre commence un peu avant son début, pris dans leurs fichiers (les « poignées »). La durée du montage ne change pas.
// Une transition est raccourcie à ce que les fichiers permettent ; sans poignée, elle n'a pas lieu (le dire).
// Idée reprise d'Editroom (Robbie Tilton, licence MIT).
export const GENRES_TRANSITION = {enchaine: 'Fondu enchaîné', volet: 'Volet'};
/** Une transition propre ({genre, duree}, posée sur le plan qui entre), ou null. */
export function transitionPropre(t) {
  if (!t || typeof t !== 'object' || !GENRES_TRANSITION[t.genre]) return null;
  const d = Number(t.duree);
  return {genre: t.genre, duree: Number.isFinite(d) && d > 0 ? Math.round(Math.min(5, d) * 1000) / 1000 : 0.5};
}
/**
 * Les transitions du montage, calées sur leurs coupes. Rend {plans: Map(id → {avant, apres}), passages: [{coupe, debut,
 * fin, demi, genre, sortant, entrant, voulue}]} : `avant` (pour le plan qui entre) et `apres` (pour celui qui sort) en
 * secondes du montage ; `demi` la demi-durée tenue (la transition va de coupe − demi à coupe + demi).
 * `mediaDe(id)` : le média d'un plan (pour sa durée et son genre).
 */
export function transitionsDuMontage(projet, seq = sequence(projet), mediaDe = (id) => projet.medias?.find((m) => m.id === id)) {
  const plans = new Map();
  const passages = [];
  const fps = projet.sortie?.fps || 30;
  for (let k = 1; k < seq.segs.length; k++) {
    const b = seq.segs[k];
    const a = seq.segs[k - 1];
    const t = transitionPropre(b.it.transition);
    if (!t || a.it.type !== 'plan' || b.it.type !== 'plan') continue;
    const ma = mediaDe(a.it.media);
    const mb = mediaDe(b.it.media);
    if (!ma || !mb || ma.type === 'audio' || mb.type === 'audio') continue;
    const queue = ma.type === 'image' ? Infinity : Math.max(0, ((ma.duree ?? 0) - a.it.sortie) / vitesseDe(a.it));
    const tete = mb.type === 'image' ? Infinity : Math.max(0, b.it.entree / vitesseDe(b.it));
    const demi = Math.floor(Math.min(t.duree / 2, queue, tete, (a.fin - a.debut) / 2, (b.fin - b.debut) / 2) * fps + 1e-6) / fps;
    if (demi < 1 / fps) { passages.push({coupe: b.debut, debut: b.debut, fin: b.debut, demi: 0, genre: t.genre, sortant: a.it.id, entrant: b.it.id, voulue: t.duree, impossible: true}); continue; }
    plans.set(a.it.id, {...(plans.get(a.it.id) ?? {avant: 0}), apres: demi});
    plans.set(b.it.id, {...(plans.get(b.it.id) ?? {apres: 0}), avant: demi});
    passages.push({coupe: b.debut, debut: b.debut - demi, fin: b.debut + demi, demi, genre: t.genre, sortant: a.it.id, entrant: b.it.id, voulue: t.duree});
  }
  for (const v of plans.values()) { v.avant ??= 0; v.apres ??= 0; }
  return {plans, passages};
}

// ——— 12.0 : les marqueurs (les moments qui comptent, posés sur la règle de la timeline) ———
export const COULEURS_MARQUEUR = {rouge: '#FF453A', orange: '#FF9F0A', jaune: '#FFD60A', vert: '#30D158', bleu: '#0A84FF', violet: '#BF5AF2'};
/** Un marqueur propre. Seuls les repères choisis peuvent devenir des chapitres publics. */
export function marqueurPropre(k) {
  if (!k || typeof k !== 'object' || !/^K\d{1,9}$/.test(String(k.id))) return null;
  const t = Number(k.t);
  if (!Number.isFinite(t) || t < 0) return null;
  return {id: k.id, t: Math.round(t * 1000) / 1000, nom: typeof k.nom === 'string' ? k.nom.slice(0, 120) : '',
    couleur: Object.hasOwn(COULEURS_MARQUEUR,k.couleur) ? k.couleur : 'jaune', ...(k.chapitre_youtube===true?{chapitre_youtube:true}:{})};
}

/** Projet vide, prêt à l'emploi. */
export function projetVide(titre) {
  const maintenant = new Date().toISOString();
  return {
    format: 'derush',
    version: 1,
    titre: titre || 'Nouveau montage',
    cree_le: maintenant,
    modifie_le: maintenant,
    // le mode de création (voir MODES) : montage par défaut
    mode: 'montage',
    brief: {type: '', genre_long: '', objectif: '', public: '', ton: '', plateformes: '', duree_visee: '', a_eviter: '', references: ''},
    sortie: {preset: 'vertical', largeur: 1080, hauteur: 1920, fps: 30},
    langue: 'fr',
    export: {poignees_s: 0.5, rushes_complets: false, zip: false, kit_remotion: true},
    compteurs: {M: 0, P: 0, B: 0, I: 0, S: 0, V: 1},
    medias: [],
    // les vidéos du projet (voir lib/sequences.mjs) : la vidéo ouverte vit dans montage, superpositions, indications et
    // sortie ; les autres sont rangées ici avec leur contenu (l'entrée de la vidéo ouverte ne porte que son nom)
    sequences: [{id: 'V1', nom: 'Vidéo 1'}],
    sequence: 'V1',
    montage: [],
    superpositions: [],
    // les marqueurs de la vidéo ouverte (Dérush 12) : {id: 'K1', t, nom, couleur}
    marqueurs: [],
    // consignes pour l'IA et effets posés (un effet = une indication avec un « modele » du catalogue : Dérush le dessine)
    indications: [],
    // l'habillage de tout le film : sous-titres, couleur, police, transition sur chaque coupe, grain… (voir public/moteur.js)
    style: {},
    // fichiers de référence pour l'IA (images, modèles 3D, PDF…) : sur le projet, ou sur une case à créer (cible)
    references: [],
    // pour qui est ce projet (voir lib/espaces.mjs) : « moi », un client, ou « neutre » (personne : rien n'est donné ni appris)
    espace: 'moi',
    // la série dont ce projet est un épisode ({id, nom, espace}, voir lib/series.mjs), ou null
    serie: null,
  };
}

export const LANGUES = {fr: 'Français', en: 'Anglais', es: 'Espagnol', ar: 'Arabe', pt: 'Portugais', de: 'Allemand', it: 'Italien', ja: 'Japonais', auto: 'Détection automatique'};

/**
 * Fenêtre de recadrage [gauche, haut, largeur, haut.] (fractions de l'image source) pour passer
 * d'un rush de rapport rs (largeur / hauteur) à une sortie de rapport ro, centrée sur le point (x, y).
 */
export function fenetreCadrage(x, y, rs, ro) {
  if (!(rs > 0) || !(ro > 0) || Math.abs(rs - ro) < 0.01) return [0, 0, 1, 1];
  if (ro < rs) {
    const w = ro / rs;
    return [arrondi(borner(x - w / 2, 0, 1 - w), 4), 0, arrondi(w, 4), 1];
  }
  const h = rs / ro;
  return [0, arrondi(borner(y - h / 2, 0, 1 - h), 4), 1, arrondi(h, 4)];
}

/** Position du sujet au temps t (interpolée ; la caméra saute d'un coup aux changements de plan). */
export function pointCadrage(points, t) {
  if (!points?.length) return null;
  const n = points.length - 1;
  if (t <= points[0].t) return points[0];
  if (t >= points[n].t) return points[n];
  let a = 0;
  let b = n;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (points[m].t <= t) a = m; else b = m;
  }
  const p = points[a];
  const q = points[b];
  if (q.coupe) return p;
  const f = (t - p.t) / (q.t - p.t);
  return {t, x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, type: p.type};
}

/** Débordement du son d'un plan : avant (J-cut) et après (L-cut), en secondes. */
export const debordements = (it) => ({avant: Math.max(0, Number(it.son?.avant_s) || 0), apres: Math.max(0, Number(it.son?.apres_s) || 0)});

// ——— 11.0 : l'étalonnage d'un plan (le même dans l'aperçu de Dérush et dans le rendu) ———
// Des réglages de −100 à 100 (0 = rien), comme dans CapCut. Le rendu passe par colorCorrection de Remotion, l'aperçu par
// les filtres de la page : les correspondances ont été mesurées sur une mire (rendu Remotion contre filtres de la page).
export const REGLAGES_COULEUR = {
  exposition: {nom: 'Exposition', aide: 'Plus clair ou plus sombre (±2 diaphragmes)'},
  contraste: {nom: 'Contraste', aide: 'Des ombres et des lumières plus marquées, ou plus douces'},
  saturation: {nom: 'Saturation', aide: 'Des couleurs plus vives, ou plus pâles'},
  temperature: {nom: 'Température', aide: 'Plus chaud (orangé) ou plus froid (bleuté)'},
  teinte: {nom: 'Teinte', aide: 'Vers le magenta, ou vers le vert'},
};
// 12.0 — les ambiances : des réglages tout faits des mêmes cinq curseurs (donc identiques dans l'aperçu et dans la vidéo
// finale), à retoucher ensuite. Une ambiance remplace l'étalonnage du plan.
export const AMBIANCES = {
  chaud: {nom: 'Chaud', reglages: {temperature: 35, saturation: 10, contraste: 8}},
  froid: {nom: 'Froid', reglages: {temperature: -32, teinte: 4, contraste: 5}},
  nb: {nom: 'Noir et blanc', reglages: {saturation: -100, contraste: 20}},
  film: {nom: 'Film', reglages: {contraste: 14, saturation: -18, temperature: 12, exposition: -4}},
  pastel: {nom: 'Pastel', reglages: {contraste: -22, saturation: -12, exposition: 10}},
  vif: {nom: 'Vif', reglages: {saturation: 35, contraste: 15}},
  nuit: {nom: 'Nuit', reglages: {exposition: -28, temperature: -30, saturation: -20, contraste: 10}},
};
/** Un étalonnage propre (valeurs entières de −100 à 100), ou null s'il ne change rien. */
export function couleurPropre(c) {
  if (!c || typeof c !== 'object') return null;
  const o = {};
  for (const k of Object.keys(REGLAGES_COULEUR)) {
    const v = Math.round(Number(c[k]));
    if (Number.isFinite(v) && v !== 0) o[k] = Math.min(100, Math.max(-100, v));
  }
  return Object.keys(o).length ? o : null;
}
/** Les paramètres de colorCorrection (@remotion/effects) pour un étalonnage de Dérush. */
export function couleurVersRemotion(c) {
  const x = couleurPropre(c);
  if (!x) return null;
  return {exposure: (x.exposition ?? 0) / 50, contrast: 1 + ((x.contraste ?? 0) / 100) * 0.6, saturation: 1 + (x.saturation ?? 0) / 100, temperature: (x.temperature ?? 0) / 100, tint: (x.teinte ?? 0) / 100};
}
/**
 * L'aperçu dans la page : des filtres CSS (contraste, luminosité pour l'exposition, saturation) et une matrice de
 * couleur pour la température et la teinte (gains rouge, vert, bleu mesurés sur le rendu). L'ordre compte : contraste,
 * température, exposition, saturation donne l'image du rendu Remotion à 1,4 niveau près sur 255 en moyenne (mesuré sur
 * un vrai plan étalonné). Renvoie {avant, matrice, apres} : le filtre est « avant url(#matrice) apres ».
 */
export function couleurVersApercu(c) {
  const r = couleurVersRemotion(c);
  if (!r) return {avant: '', matrice: null, apres: ''};
  const t = r.temperature;
  const g = r.tint;
  return {
    avant: r.contrast !== 1 ? `contrast(${r.contrast.toFixed(4)})` : '',
    matrice: t || g ? [1 + 0.094 * t + 0.108 * g, 1 - 0.008 * t - 0.046 * g, 1 - 0.094 * t + 0.108 * g] : null,
    apres: [r.exposure ? `brightness(${(2 ** (r.exposure / 2.2)).toFixed(4)})` : '', r.saturation !== 1 ? `saturate(${r.saturation.toFixed(4)})` : ''].filter(Boolean).join(' '),
  };
}
/**
 * Un étalonnage de départ, calculé à partir des mesures d'un rush (exposition, contraste, saturation, dominante) :
 * le bouton « Auto ». Doux : il corrige ce qui est franchement à côté, sans donner un « look ».
 */
export function couleurAuto(im) {
  if (!im) return null;
  const o = {};
  // l'exposition visée : une image moyenne vers 45 % (en diaphragmes, ramenés à l'échelle de −100 à 100)
  if (im.exposition > 0.02) { const d = Math.log2(0.45 / im.exposition) * 2.2; if (Math.abs(d) > 0.15) o.exposition = Math.round(Math.max(-1.2, Math.min(1.2, d)) * 50); }
  if (im.contraste < 0.6) o.contraste = Math.round(Math.min(40, (0.75 - im.contraste) * 120));
  if (im.saturation < 0.35) o.saturation = Math.round(Math.min(35, (0.42 - im.saturation) * 120));
  const {bleu = 0, rouge = 0} = im.dominante ?? {};
  // une dominante : la température compense l'axe orangé / bleuté, la teinte l'axe vert / magenta
  const chaud = (rouge - bleu) / 2;
  const vert = -(rouge + bleu) / 2;
  if (Math.abs(chaud) > 3) o.temperature = Math.round(Math.max(-40, Math.min(40, -chaud * 4)));
  if (Math.abs(vert) > 3) o.teinte = Math.round(Math.max(-40, Math.min(40, vert * 4)));
  return couleurPropre(o);
}

/**
 * Le message de la personne demande-t-il d'aller chercher des rushes dans son Drive (« va dans mon Drive, prends les
 * vidéos de mon séjour au Japon, fais-moi un vlog du vendredi ») ? Partagé avec l'interface : avant d'envoyer ce
 * message à l'IA de montage, elle propose « Depuis mon Drive », la demande déjà remplie. Un verbe qui va chercher
 * (récupère, prends, va dans, importe…) suffit ; sinon il faut des rushes nommés (vidéos, photos, séjour…) et aucun
 * verbe d'envoi : « envoie la vidéo sur mon Drive » ou « mets-la dans mon Drive » ne sont pas des demandes de rushes.
 * Ni « drive-in ». Ni un document seul (« va chercher mon brief dans mon Drive », « prends le logo dans mon Drive ») :
 * l'IA le copie elle-même depuis drive/.
 */
export function parleDuDrive(texte) {
  const t = String(texte ?? '').toLowerCase();
  if (!/\bdrive\b(?!-)/.test(t)) return false;
  const document = /\b(brief|script|sc[ée]nario|logo|charte|docs?|documents?|planning|pdf|polices?|texte)\b/.test(t);
  const rushes = /(vid[ée]os\b|rush|photos\b|s[ée]jour|voyage|vacances|films\b)/.test(t);
  if (document && !rushes) return false;
  const chercher = /(r[ée]cup[èe]r|\bprends?\b|\bprendre\b|\bva\b|\bvas\b|\ballez\b|\baller\b|t[ée]l[ée]charg|\bimporte|\bcherche|\btrouve|\bfouille|depuis (mon|ton|le) (google )?drive)/.test(t);
  const matiere = /(vid[ée]o|rush|photo|s[ée]jour|voyage|vacances|images|films?\b)/.test(t);
  const envoi = /\b(envoie|envoyer|d[ée]pose|d[ée]poser|mets|mettre|sauvegarde|sauvegarder|partage|partager|upload|exporte|exporter|publie|range|ranger|copie-la|copie-les)\b/.test(t);
  return chercher || (matiere && !envoi);
}
