// Dérush — moteur d'habillage : effets, titres, sous-titres et styles.
// Le MÊME fichier dessine l'aperçu dans l'app et la vidéo finale (kit Remotion) : ce qu'on voit est ce qu'on obtient.
// Aucune dépendance. Tout se calcule à partir du temps t (en secondes) : rien ne dépend d'une horloge.

const borner = (x, a, b) => Math.min(b, Math.max(a, x));
/** Une clé que la table a vraiment : « constructor » ou « toString », que tout objet connaît, n'en sont pas. */
const connu = (table, cle) => typeof cle === 'string' && Object.hasOwn(table, cle);
export const PARAMETRES_CLES = {gain:[-60,24,0],x:[-100,100,0],y:[-100,100,0],zoom:[0.1,8,1],opacite:[0,1,1]};
export function clesPropres(cles) {
  const resultat = {};
  for (const [k,[min,max]] of Object.entries(PARAMETRES_CLES)) {
    if (!Array.isArray(cles?.[k])) continue;
    const points = new Map();
    for (const p of cles[k].slice(0,200)) if (Number.isFinite(p?.temps) && p.temps >= 0 && Number.isFinite(p.valeur)) {
      points.set(p.temps,{temps:p.temps,valeur:borner(p.valeur,min,max),courbe:p.courbe === 'douce' ? 'douce' : 'lineaire'});
    }
    if (points.size) resultat[k]=[...points.values()].sort((a,b)=>a.temps-b.temps);
  }
  return resultat;
}
export function valeurCle(cles,k,t,defaut=PARAMETRES_CLES[k][2]) {
  const points=cles?.[k]; if (!points?.length) return defaut;
  const i=points.findIndex((p)=>p.temps>=t);
  if(i<0) return points.at(-1).valeur;
  if(i===0) return points[0].valeur;
  const a=points[i-1], b=points[i]; let part=(t-a.temps)/(b.temps-a.temps);
  if(a.courbe==='douce') part=part*part*(3-2*part);
  return a.valeur+(b.valeur-a.valeur)*part;
}
export const EASE = {
  lin: (x) => x,
  in3: (x) => x * x * x,
  out3: (x) => 1 - (1 - x) ** 3,
  outExp: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  outBack: (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2,
};
/** Interpolation bornée : x parcourt xs (croissants), la valeur parcourt ys. */
export function entre(x, xs, ys, ease = EASE.lin) {
  const n = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n]) return ys[n];
  let i = 0;
  while (x > xs[i + 1]) i++;
  return ys[i] + (ys[i + 1] - ys[i]) * ease((x - xs[i]) / (xs[i + 1] - xs[i]));
}
/** Hasard reproductible (le même nombre pour la même image, à chaque rendu). */
const alea = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

// ——— Polices fournies avec Dérush (libres : OFL / Apache) ———
export const POLICES = {
  Anton: [[400, 'anton-400.woff2']],
  'Bebas Neue': [[400, 'bebas-neue-400.woff2']],
  'Archivo Black': [[400, 'archivo-black-400.woff2']],
  Montserrat: [[600, 'montserrat-600.woff2'], [800, 'montserrat-800.woff2']],
  Poppins: [[600, 'poppins-600.woff2'], [800, 'poppins-800.woff2']],
  'Playfair Display': [[800, 'playfair-display-800.woff2']],
  'Permanent Marker': [[400, 'permanent-marker-400.woff2']],
  // Geist (Vercel, OFL) : une linéale nette, sa version à chasse fixe, et une version en pixels
  Geist: [[600, 'geist-600.woff2'], [900, 'geist-900.woff2']],
  'Geist Mono': [[500, 'geist-mono-500.woff2'], [700, 'geist-mono-700.woff2']],
  'Geist Pixel': [[400, 'geist-pixel-400.woff2']],
};
export const POLICES_TITRES = ['Anton', 'Bebas Neue', 'Archivo Black', 'Montserrat', 'Poppins', 'Playfair Display', 'Permanent Marker', 'Geist', 'Geist Mono', 'Geist Pixel'];
const poidsFort = (famille) => Math.max(...(POLICES[famille] ?? [[800]]).map((p) => p[0]));
const JAPONAIS = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif';

// ——— Réseaux : zones recouvertes par leur interface (fractions de l'image) et repères de livraison ———
export const PLATEFORMES = {
  tiktok: {nom: 'TikTok', zones: {haut: 0.10, bas: 0.22, gauche: 0.05, droite: 0.14}, duree_max_s: 600},
  reels: {nom: 'Instagram Reels', zones: {haut: 0.08, bas: 0.20, gauche: 0.05, droite: 0.12}, duree_max_s: 180},
  shorts: {nom: 'YouTube Shorts', zones: {haut: 0.06, bas: 0.18, gauche: 0.05, droite: 0.12}, duree_max_s: 180},
  youtube: {nom: 'YouTube', zones: {haut: 0.05, bas: 0.05, gauche: 0.05, droite: 0.05}, duree_max_s: null},
  libre: {nom: 'Aucun réseau en particulier', zones: {haut: 0.05, bas: 0.05, gauche: 0.05, droite: 0.05}, duree_max_s: null},
};
/** Le réseau visé par défaut, d'après le format de la vidéo. */
export const plateformeParDefaut = (sortie) => (sortie.hauteur > sortie.largeur ? 'tiktok' : sortie.largeur > sortie.hauteur ? 'youtube' : 'libre');

// ——— Catalogue des effets ———
const texte = (nom, defaut = '', aide = '') => ({type: 'texte', nom, defaut, aide});
const choix = (nom, options, defaut) => ({type: 'choix', nom, options, defaut});
const nombre = (nom, defaut, min, max, unite = '') => ({type: 'nombre', nom, defaut, min, max, unite});
const bascule = (nom, defaut) => ({type: 'bascule', nom, defaut});
const FORCE = choix('Force', {doux: 'Doux', normal: 'Normal', fort: 'Fort'}, 'normal');
const BRUIT = bascule('Avec son', true);
const COULEUR = choix('Couleur', {blanc: 'Blanc', accent: 'Couleur du style', noir: 'Noir'}, 'blanc');
const K = {doux: 0.55, normal: 1, fort: 1.6};

export const CATEGORIES = {
  transition: {nom: 'Transitions', aide: 'À glisser sur une coupe entre deux plans.'},
  titre: {nom: 'Titres', aide: 'À glisser où tu veux : le texte se règle à droite.'},
  ambiance: {nom: 'Mouvements', aide: 'Sur un passage du montage.'},
  son: {nom: 'Bruitages', aide: 'Un son bref, à l’endroit où tu le poses.'},
};

/**
 * Chaque effet : nom, catégorie, durée par défaut (s) et réglages.
 * Une transition se cale sur une coupe : elle commence `avant` secondes avant et finit `apres` secondes après.
 */
export const CATALOGUE = {
  zoom: {nom: 'Coup de zoom', categorie: 'transition', avant: 0.1, apres: 0.35, description: 'Le plan suivant arrive en zoom, d’un coup.', reglages: {force: FORCE, son: BRUIT}},
  plongee: {nom: 'Plongée', categorie: 'transition', avant: 0.3, apres: 0.4, description: 'On fonce dans l’image, et on ressort dans le plan suivant.', reglages: {force: FORCE, son: BRUIT}},
  fouet: {nom: 'Fouet', categorie: 'transition', avant: 0.2, apres: 0.25, description: 'Un filé rapide, comme un coup de caméra.', reglages: {direction: choix('Direction', {haut: 'Vers le haut', bas: 'Vers le bas', gauche: 'Vers la gauche', droite: 'Vers la droite'}, 'haut'), son: BRUIT}},
  glitch: {nom: 'Glitch', categorie: 'transition', avant: 0.1, apres: 0.2, description: 'Les couleurs se décalent, l’image saute.', reglages: {force: FORCE, son: BRUIT}},
  flash: {nom: 'Flash', categorie: 'transition', avant: 0.07, apres: 0.3, description: 'Un éclair sur la coupe.', reglages: {couleur: choix('Couleur', {blanc: 'Blanc', accent: 'Couleur du style'}, 'blanc'), son: BRUIT}},
  fondu: {nom: 'Fondu au noir', categorie: 'transition', avant: 0.3, apres: 0.3, description: 'L’image s’éteint, puis se rallume.', reglages: {}},

  titre: {nom: 'Titre', categorie: 'titre', duree: 2.5, description: 'Un grand titre animé.', reglages: {
    texte: texte('Texte', 'TON TITRE'), sous_titre: texte('Petite ligne', '', 'Facultatif'),
    position: choix('Position', {haut: 'En haut', centre: 'Au centre', bas: 'En bas'}, 'centre'),
    animation: choix('Animation', {lettres: 'Lettre par lettre', pop: 'Pop', glisse: 'Glisse'}, 'lettres'),
    couleur: COULEUR, fond: choix('Fond', {aucun: 'Aucun', bandeau: 'Bandeau', cartouche:'Bandeau discret'}, 'aucun')}},
  'chapitre-film': {nom:'Chapitre',categorie:'titre',duree:3.6,description:'Un titre sur l’image, avec un repère de lieu ou de temps.',reglages:{
    texte:texte('Titre','Le départ'),etiquette:texte('Repère','Chapitre 01'),sous_titre:texte('Contexte','','Lieu, date ou question'),
    position:choix('Position',{gauche:'À gauche',droite:'À droite'},'gauche')}},
  'mention-film': {nom:'Nom ou source',categorie:'titre',duree:4,description:'Un nom et sa fonction ou le crédit d’une archive.',reglages:{
    texte:texte('Nom, auteur ou organisme','Nom'),sous_titre:texte('Fonction ou œuvre','','Titre de l’extrait'),
    position:choix('Position',{bas:'En bas',haut:'En haut',pied:'Crédit discret en bas'},'bas'),url:texte('Source pour YouTube','','Lien HTTPS public, si nécessaire'),licence:texte('Licence','','Si nécessaire')}},
  'indice-film': {nom:'Indice ou verdict',categorie:'titre',duree:4,description:'Un repère de jeu, à placer au moment où le public peut le voir.',reglages:{
    repere:choix('Moment',{question:'Question',indice:'Indice',vote:'À vous de jouer',choix:'Choix de l’invité',reponse:'Réponse'},'indice'),
    etiquette:texte('Repère personnalisé','','Nom de l’invité ou de la manche, 24 caractères au plus'),
    texte:texte('Texte à afficher','','80 caractères au plus'),position:choix('Position',{bas:'En bas',haut:'En haut',gauche:'À gauche',droite:'À droite'},'bas')}},
  'score-film': {nom:'Score de la manche',categorie:'titre',duree:4,description:'Deux à quatre invités ou équipes. Le score reste dans un coin de l’image.',reglages:{
    texte:texte('Repère','Manche 1','24 caractères au plus'),
    nom_a:texte('Premier nom','','Invité ou équipe'),points_a:texte('Ses points','','De 0 à 999'),
    nom_b:texte('Deuxième nom','','Invité ou équipe'),points_b:texte('Ses points','','De 0 à 999'),
    nom_c:texte('Troisième nom','','Facultatif'),points_c:texte('Ses points','','Facultatif'),
    nom_d:texte('Quatrième nom','','Facultatif'),points_d:texte('Ses points','','Facultatif'),
    position:choix('Position',{gauche:'En haut à gauche',droite:'En haut à droite'},'gauche')}},
  'comparaison-film': {nom:'Deux chiffres',categorie:'titre',duree:6,description:'Deux barres à la même échelle, avec unité et source.',reglages:{
    texte:texte('Titre','Comparaison'),unite:texte('Unité','','min, km, %…'),
    nom_a:texte('Premier nom','Avant'),valeur_a:texte('Première valeur','','Nombre positif ou nul'),
    nom_b:texte('Deuxième nom','Après'),valeur_b:texte('Deuxième valeur','','Même unité'),
    auteur:texte('Source à l’image','','Auteur ou organisme'),url:texte('Source pour YouTube','','Lien HTTPS public'),
    position:choix('Position',{gauche:'À gauche',droite:'À droite'},'gauche')}},
  'titre-derriere': {nom: 'Titre derrière la personne', categorie: 'titre', duree: 3, description: 'Le texte passe derrière la personne filmée (détourage automatique).', reglages: {
    texte: texte('Texte', 'SHIBUYA'), etiquette: texte('Étiquette', '', 'Petit mot sur fond de couleur, ex. 渋谷'), sous_titre: texte('Petite ligne', '', 'ex. TOKYO · JAPON'),
    hauteur: nombre('Hauteur dans l’image', 47, 12, 80, '%'), couleur: COULEUR, son: BRUIT}},
  lieu: {nom: 'Lieu', categorie: 'titre', duree: 2, description: 'Une pastille avec une épingle et un nom de lieu.', reglages: {
    texte: texte('Texte', 'NOM DU LIEU'), position: choix('Position', {'bas-gauche': 'En bas à gauche', 'haut-gauche': 'En haut à gauche'}, 'bas-gauche'), son: BRUIT}},
  fin: {nom: 'Carton de fin', categorie: 'titre', duree: 2.5, description: 'Le mot de la fin, sur un fond qui reste vivant.', reglages: {
    texte: texte('Texte', 'TON TITRE'), etiquette: texte('Étiquette', ''), sous_titre: texte('Petite ligne', ''), ligne: texte('Dernière ligne', '', 'ex. @compte, date, lieu'),
    fond: choix('Fond', {flou: 'L’image floutée', anime: 'Couleurs animées', noir: 'Noir'}, 'flou'), son: BRUIT}},

  // 12.1 : une animation écrite en code par l'IA, fabriquée image par image par Dérush (lib/animations.mjs). Interne :
  // elle n'est pas dans la bibliothèque des effets ; l'aperçu et le kit la montrent depuis ses images, pas ce moteur.
  itineraire: {nom:'Carte animée',categorie:'titre',duree:5,interne:true,description:'Les étapes d’un trajet confirmé dans Réalisation.',
    reglages:{trace:{type:'trace',defaut:null},texte:texte('Titre'),theme:choix('Carte',{nuit:'Nuit',papier:'Papier'},'nuit')}},
  animation: {nom: 'Animation de l’IA', categorie: 'titre', duree: 3, interne: true, description: 'Une animation écrite par ton IA (titre animé, graphisme, carte…), image par image.', reglages: {}},

  'zoom-lent': {nom: 'Zoom lent', categorie: 'ambiance', duree: 3, description: 'L’image avance (ou recule) tout doucement.', reglages: {sens: choix('Sens', {avant: 'Vers l’avant', arriere: 'Vers l’arrière'}, 'avant'), force: FORCE}},
  secousse: {nom: 'Secousse', categorie: 'ambiance', duree: 0.6, description: 'L’image tremble.', reglages: {force: FORCE}},

  'son-souffle': {nom: 'Souffle qui monte', categorie: 'son', duree: 0.55, fichier: 'souffle.wav', description: 'Juste avant un moment fort.', reglages: {volume: nombre('Volume', 70, 0, 100, '%')}},
  'son-passage': {nom: 'Passage d’air', categorie: 'son', duree: 0.36, fichier: 'passage.wav', description: 'Un « whoosh » court.', reglages: {volume: nombre('Volume', 60, 0, 100, '%')}},
  'son-fouet': {nom: 'Fouet', categorie: 'son', duree: 0.2, fichier: 'fouet.wav', description: 'Un sifflement très bref.', reglages: {volume: nombre('Volume', 70, 0, 100, '%')}},
  'son-impact': {nom: 'Coup sourd', categorie: 'son', duree: 0.45, fichier: 'impact.wav', description: 'Une basse qui tombe.', reglages: {volume: nombre('Volume', 60, 0, 100, '%')}},
  'son-declic': {nom: 'Déclic', categorie: 'son', duree: 0.14, fichier: 'declic.wav', description: 'Un appareil photo.', reglages: {volume: nombre('Volume', 45, 0, 100, '%')}},
  'son-pop': {nom: 'Pop', categorie: 'son', duree: 0.09, fichier: 'pop.wav', description: 'Une petite bulle.', reglages: {volume: nombre('Volume', 50, 0, 100, '%')}},
  'son-glitch': {nom: 'Parasites', categorie: 'son', duree: 0.26, fichier: 'glitch.wav', description: 'Des parasites numériques.', reglages: {volume: nombre('Volume', 50, 0, 100, '%')}},
};
// ——— 12.0 : les fondus d'un plan (le même calcul dans l'aperçu de Dérush et dans le rendu) ———
// Idée reprise d'Editroom (Robbie Tilton, licence MIT) : quatre courbes, pour l'image et pour le son.
const COURBES = {lineaire: (x) => x, lente: (x) => x * x * x, rapide: (x) => 1 - (1 - x) ** 3, douce: (x) => x * x * (3 - 2 * x)};
/**
 * Le niveau d'un plan à cause de ses fondus (de 0 à 1), `dt` secondes après son début dans le montage, pour un plan
 * de `duree` secondes. `pour` : « image » ou « son » (un fondu réservé à l'autre ne change rien).
 */
export function niveauFondu(fondu, dt, duree, pour = 'image') {
  if (!fondu || (fondu.quoi && fondu.quoi !== 'tout' && fondu.quoi !== pour)) return 1;
  const c = connu(COURBES, fondu.courbe) ? COURBES[fondu.courbe] : COURBES.lineaire;
  let g = 1;
  const e = Number(fondu.entree) || 0;
  const s = Number(fondu.sortie) || 0;
  if (e > 0) g = Math.min(g, c(borner(dt / e, 0, 1)));
  if (s > 0) g = Math.min(g, c(borner((duree - dt) / s, 0, 1)));
  return borner(g, 0, 1);
}

/**
 * Remotion traduit chaque niveau de volume en un « if » imbriqué pour FFmpeg. Son arrondi à 98 niveaux
 * suppose un volume entre 0 et 1. Au-dessus de 0 dB, une courbe ou un fondu peut dépasser la profondeur
 * autorisée et faire échouer le mixage à la fin du rendu. On garde le gain de crête et des pas plus fins
 * dans les sons faibles. Les points du montage et les pistes à volume constant ne changent pas.
 */
export function volumeDuRendu(p, debut, duree, fps) {
  const amplitude = db => Math.pow(10, (db || 0) / 20);
  const points = p.cles?.gain;
  const fixe = amplitude(p.son.gain_db);
  const fondu = p.fondu && p.fondu.quoi !== 'image' && (p.fondu.entree || p.fondu.sortie);
  if (!fondu && !points?.length) return fixe;
  const crete = points?.length ? amplitude(points.reduce((max, pt) => Math.max(max, pt.valeur), -Infinity)) : fixe;
  return f => {
    const t = (f + debut - p.debut.image) / fps;
    const v = amplitude(valeurCle(p.cles, 'gain', t, p.son.gain_db)) * niveauFondu(p.fondu, f / fps, duree / fps, 'son');
    if (crete <= 1 || duree <= 96 || v === 1) return v;
    return crete * (Math.round(96 * Math.sqrt(v / crete)) / 96) ** 2;
  };
}

/** Durée d'un effet posé (s). */
export const dureeEffet = (modele) => { const d = connu(CATALOGUE, modele) ? CATALOGUE[modele] : null; return d ? d.duree ?? d.avant + d.apres : 1; };
/**
 * Réglages complets d'un effet (valeurs par défaut + ce que la personne a changé). Une valeur venue d'ailleurs (un
 * fichier écrit à la main, une IA) est remise dans ses bornes : un nombre entre son min et son max, un choix parmi ses
 * options, un texte en texte. Sinon, la valeur par défaut.
 */
export function reglagesDe(modele, donnes = {}) {
  const r = {};
  for (const [k, p] of Object.entries(CATALOGUE[modele]?.reglages ?? {})) {
    const v = donnes?.[k];
    if (v == null) r[k] = p.defaut;
    else if (p.type === 'nombre') { const x = Number(v); r[k] = borner(Number.isFinite(x) ? x : p.defaut, p.min, p.max); }
    else if (p.type === 'choix') r[k] = typeof v === 'string' && Object.hasOwn(p.options, v) ? v : p.defaut;
    else if (p.type === 'trace') r[k] = tracePropre(v);
    else if (p.type === 'texte') r[k] = typeof v === 'string' ? v : String(v);
    else r[k] = v;
  }
  return r;
}
/** Ce que l'effet affiche dans la timeline ou dans une liste. */
export function resumeEffet(e) {
  const d = connu(CATALOGUE, e.modele) ? CATALOGUE[e.modele] : null;
  if (!d) return e.modele ?? '';
  if (e.modele === 'animation') return e.animation?.nom ? `Animation · ${e.animation.nom}` : d.nom;
  const t = e.reglages?.texte ?? d.reglages.texte?.defaut;
  return t ? `${d.nom} · ${t}` : d.nom;
}

// ——— Styles : l'habillage de tout le film, en un clic ———
export const STYLE_DEFAUT = {
  look: 'simple', accent: '#FFD400', police_titres: 'Anton', police_textes: 'Montserrat',
  sous_titres: {style: 'aucun', position: 'bas', majuscules: false},
  transition_auto: 'aucune', grain: 0, vignette: 0, bandes: false, barre: false, bruitages: true, plateforme: null,
};
export const LOOKS = {
  reportage: {nom:'Reportage', description:'Titres sobres, accent ambré, coupes franches et son direct.',style:{accent:'#FFC575',police_titres:'Geist',police_textes:'Geist',sous_titres:{style:'aucun',position:'bas',majuscules:false},transition_auto:'aucune',grain:0,vignette:0,bandes:false,barre:false}},
  simple: {nom: 'Simple', description: 'Le montage tel quel. Les sous-titres s’ajoutent d’un clic (bouton Sous-titres).', style: {accent: '#FFD400', police_titres: 'Anton', sous_titres: {style: 'aucun', position: 'bas', majuscules: false}, transition_auto: 'aucune', grain: 0, vignette: 0, bandes: false, barre: false}},
  trend: {nom: 'Trend', description: 'Coup de zoom à chaque coupe, sous-titres mot à mot, un peu de grain.', style: {accent: '#FFD400', police_titres: 'Anton', sous_titres: {style: 'mot', position: 'bas', majuscules: true}, transition_auto: 'zoom', grain: 0.35, vignette: 0.3, bandes: false, barre: false}},
  voyage: {nom: 'Voyage', description: 'Filés entre les plans, grain et bords sombres, pas de sous-titres.', style: {accent: '#FFFFFF', police_titres: 'Anton', sous_titres: {style: 'aucun', position: 'bas', majuscules: false}, transition_auto: 'fouet', grain: 0.4, vignette: 0.45, bandes: false, barre: false}},
  podcast: {nom: 'Podcast', description: 'Sous-titres karaoké bien lisibles et barre de progression.', style: {accent: '#FFD400', police_titres: 'Archivo Black', sous_titres: {style: 'karaoke', position: 'bas', majuscules: false}, transition_auto: 'aucune', grain: 0, vignette: 0.2, bandes: false, barre: true}},
  cinema: {nom: 'Cinéma', description: 'Bandes noires, fondus, bords sombres, sous-titres classiques.', style: {accent: '#F2E6C8', police_titres: 'Playfair Display', sous_titres: {style: 'phrase', position: 'bas', majuscules: false}, transition_auto: 'fondu', grain: 0.3, vignette: 0.55, bandes: true, barre: false}},
  yabai: {nom: 'YABAÏ', description: 'La charte de l’association : rouge, Anton, karaoké.', style: {accent: '#E10600', police_titres: 'Anton', police_textes: 'Montserrat', sous_titres: {style: 'karaoke', position: 'bas', majuscules: false}, transition_auto: 'zoom', grain: 0.2, vignette: 0.25, bandes: false, barre: false}},
};
export const STYLES_SOUS_TITRES = {karaoke: 'Karaoké', mot: 'Mot à mot', phrase: 'Classique', aucun: 'Aucun'};
/** Le style complet d'un projet (ce qui manque prend la valeur par défaut). */
export function styleComplet(style = {}, sortie = null) {
  const s = {...STYLE_DEFAUT, ...style, sous_titres: {...STYLE_DEFAUT.sous_titres, ...(style?.sous_titres ?? {})}};
  // Une variante internationale peut incruster sa piste sans changer le film d’origine.
  if(Object.hasOwn(STYLES_SOUS_TITRES,sortie?.sous_titres_version))s.sous_titres.style=sortie.sous_titres_version;
  if (!connu(PLATEFORMES, s.plateforme)) s.plateforme = sortie ? plateformeParDefaut(sortie) : 'libre';
  if (!connu(POLICES, s.police_titres)) s.police_titres = 'Anton';
  if (!connu(POLICES, s.police_textes)) s.police_textes = 'Montserrat';
  // la couleur entre telle quelle dans le dessin (styles, SVG) : seulement « #rrggbb »
  if (!/^#[0-9a-f]{6}$/i.test(String(s.accent))) s.accent = STYLE_DEFAUT.accent;
  s.grain = borner(Number(s.grain) || 0, 0, 1);
  s.vignette = borner(Number(s.vignette) || 0, 0, 1);
  return s;
}

// Le moteur pose ces effets même si la liste des indications est vide.
// La fenêtre et le monteur doivent voir la même chose avant de rajouter un son.
export function transitionDuStyle(style) {
  const k=style?.transition_auto;
  const d=typeof k==='string'&&Object.hasOwn(CATALOGUE,k)?CATALOGUE[k]:null;
  if(d?.categorie!=='transition')return null;
  return {nom:d.nom,son:style.bruitages!==false&&d.reglages.son?.defaut===true};
}

// ——— Préparation : tout ce qui ne dépend pas du temps ———
function pivotDe(e, coupes) {
  const voulu = e.debut + (CATALOGUE[e.modele].avant ?? 0);
  let mieux = null;
  for (const c of coupes) if (c >= e.debut - 1e-6 && c <= e.fin + 1e-6 && (mieux == null || Math.abs(c - voulu) < Math.abs(mieux - voulu))) mieux = c;
  return mieux ?? voulu;
}

/**
 * Prépare l'état que le moteur dessine.
 * sortie {largeur, hauteur, fps} · duree (s) · coupes [temps des coupes] · effets [{id, modele, debut, fin, reglages}]
 * style · mots [{t, debut, fin, plan, evenement?}] (temps du montage) · sansSousTitres [id des plans déjà sous-titrés]
 */
export function preparerEtat({sortie, duree, coupes = [], effets = [], style = {}, mots = [], sansSousTitres = []}) {
  const st = styleComplet(style, sortie);
  const fps = sortie.fps;
  const liste = [];
  for (const e of effets) {
    const d = connu(CATALOGUE, e.modele) ? CATALOGUE[e.modele] : null;
    if (!d) continue;
    const x = {id: e.id, modele: e.modele, categorie: d.categorie, debut: e.debut, fin: Math.max(e.fin, e.debut + 1 / fps), r: reglagesDe(e.modele, e.reglages)};
    if (d.categorie === 'transition') x.pivot = pivotDe(x, coupes);
    liste.push(x);
  }
  // la transition du style : sur chaque coupe qui n'a pas déjà la sienne
  const auto = CATALOGUE[st.transition_auto]?.categorie === 'transition' ? CATALOGUE[st.transition_auto] : null;
  if (auto) {
    const prises = liste.filter((x) => x.categorie === 'transition').map((x) => x.pivot);
    coupes.forEach((c, i) => {
      if (c <= 1e-6 || c >= duree - 1e-6 || prises.some((p) => Math.abs(p - c) < 0.5 / fps)) return;
      liste.push({id: `auto-${i}`, auto: true, modele: st.transition_auto, categorie: 'transition', debut: c - auto.avant, fin: c + auto.apres, pivot: c, r: reglagesDe(st.transition_auto)});
    });
  }
  liste.sort((a, b) => a.debut - b.debut);
  const etat = {sortie, fps, duree, coupes, style: st, effets: liste, mots, sansSousTitres: new Set(sansSousTitres)};
  etat.sons = sonsDe(etat);
  etat.lignes = lignesSousTitres(etat);
  return etat;
}

/** Les bruitages à jouer : [{t, fichier, volume}] (ceux que l'on a posés, et ceux des transitions et des titres). */
function sonsDe(etat) {
  const sons = [];
  const ok = etat.style.bruitages !== false;
  const ajouter = (t, fichier, volume) => { if (t < etat.duree && volume > 0) sons.push({t: Math.max(0, t), fichier, volume: borner(volume, 0, 1)}); };
  for (const e of etat.effets) {
    const d = CATALOGUE[e.modele];
    const k = e.auto ? 0.7 : 1;
    if (d.categorie === 'son') { ajouter(e.debut, d.fichier, e.r.volume / 100); continue; }
    if (!ok || e.r.son === false) continue;
    if (e.modele === 'zoom') ajouter(e.pivot - 0.14, 'passage.wav', 0.5 * k);
    if (e.modele === 'plongee') { ajouter(e.pivot - 0.55, 'souffle.wav', 0.75 * k); ajouter(e.pivot, 'impact.wav', 0.5 * k); }
    if (e.modele === 'fouet') ajouter(e.pivot - 0.07, 'fouet.wav', 0.75 * k);
    if (e.modele === 'glitch') ajouter(e.pivot - 0.06, 'glitch.wav', 0.45 * k);
    if (e.modele === 'flash') ajouter(e.pivot - 0.02, 'declic.wav', 0.4 * k);
    if (e.modele === 'titre-derriere') ajouter(e.debut + 7 / etat.fps, 'impact.wav', 0.55);
    if (e.modele === 'lieu') ajouter(e.debut, 'pop.wav', 0.4);
    if (e.modele === 'fin') ajouter(e.debut, 'impact.wav', 0.5);
  }
  return sons.sort((a, b) => a.t - b.t);
}

/** Les sous-titres découpés en lignes courtes, selon le style choisi. */
function lignesSousTitres(etat) {
  const mode = etat.style.sous_titres.style;
  if (mode === 'aucun') return [];
  const lignes = [];
  let l = null;
  const maxMots = mode === 'mot' ? 1 : mode === 'karaoke' ? 3 : 9;
  const maxLettres = mode === 'phrase' ? 46 : 99;
  for (const w of etat.mots) {
    if (w.evenement || etat.sansSousTitres.has(w.plan)) continue;
    const t = String(w.t ?? '').trim();
    if (!t) continue;
    const dernier = l?.mots.at(-1);
    const colle = dernier && w.plan===l.plan && (/['’]$/.test(dernier.t) || /^['’,.…!?;:]/.test(t) || /^-\p{L}/u.test(t)); // « l’ » et la ponctuation restent avec leur mot, sans franchir une coupe
    const nouvelle = !l || (!colle && (l.mots.length >= maxMots || l.lettres + t.length > maxLettres || w.debut - l.fin > 0.4 || w.plan !== l.plan || /[.!?…]$/.test(dernier.t) || (mode !== 'phrase' && /,$/.test(dernier.t))));
    if (nouvelle) {
      if (l) lignes.push(l);
      l = {debut: w.debut, fin: w.fin, plan: w.plan, lettres: t.length, mots: [{t, debut: w.debut, fin: w.fin}]};
    } else {
      l.mots.push({t, debut: w.debut, fin: w.fin});
      l.fin = w.fin;
      l.lettres += t.length + 1;
    }
  }
  if (l) lignes.push(l);
  // une ligne reste à l'écran un court instant après son dernier mot, sans déborder sur la suivante
  lignes.forEach((x, i) => {
    const coupe = etat.coupes.find((c) => c >= x.fin - 1e-6) ?? Infinity; // jamais sur le plan suivant
    x.jusque = Math.max(x.fin, Math.min(x.fin + 0.25, lignes[i + 1]?.debut ?? Infinity, coupe));
  });
  return lignes;
}

// ——— Mouvement de l'image au temps t (transitions, zooms, secousses) ———
/**
 * Ce que l'image fait au temps t.
 * echelle, tx, ty (pixels de la sortie), rot (degrés) : à appliquer au conteneur des plans et des titres ;
 * flouZoom, flouFile {px, angle}, rvb (pixels) : effets d'optique sur la vidéo ;
 * flou (pixels), sombre (0–1) : pour le fond d'un carton de fin ; flash {a, couleur}, noir (0–1) : voiles par-dessus.
 */
export function mouvementA(etat, t) {
  const {fps, sortie} = etat;
  const m = {echelle: 1, tx: 0, ty: 0, rot: 0, flouZoom: 0, flouFile: {px: 0, angle: 0}, rvb: 0, flou: 0, sombre: 0, flash: {a: 0, couleur: '#fff'}, noir: 0};
  for (const e of etat.effets) {
    if (t < e.debut - 0.6 || t > e.fin + 0.6) continue;
    const k = K[e.r.force] ?? 1;
    if (e.categorie === 'transition') {
      const f = (t - e.pivot) * fps; // images depuis la coupe (négatif avant)
      if (e.modele === 'zoom' && f >= 0 && f < 8) {
        m.echelle *= entre(f, [0, 7], [1 + 0.13 * k, 1], EASE.out3);
        m.flouZoom += entre(f, [0, 4], [32 * k, 0]);
      } else if (e.modele === 'plongee') {
        if (f >= -8 && f < 0) {
          m.echelle *= entre(f, [-8, -1], [1, 1 + 0.32 * k], EASE.in3);
          m.flouZoom += entre(f, [-7, -1], [0, 80 * k]);
          const a = entre(f, [-8, -1], [0, 9 * k]);
          m.tx += Math.sin(t * fps * 1.9) * a;
          m.ty += Math.cos(t * fps * 2.7) * a;
        } else if (f >= 0 && f < 10) {
          m.echelle *= entre(f, [0, 9], [1 + 0.28 * k, 1], EASE.outExp);
          m.flouZoom += entre(f, [0, 6], [60 * k, 0]);
          m.rvb += entre(f, [0, 7], [16 * k, 0]);
        }
      } else if (e.modele === 'fouet' && f >= -6 && f < 7) {
        const [dx, dy] = {haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0]}[e.r.direction] ?? [0, -1];
        const taille = dx ? sortie.largeur : sortie.hauteur;
        const glisse = f < 0 ? entre(f, [-6, -1], [0, 0.06], EASE.in3) : entre(f, [0, 6], [-0.06, 0], EASE.out3);
        m.tx += dx * glisse * taille;
        m.ty += dy * glisse * taille;
        m.echelle *= 1 + 0.14 * entre(f, [-6, -1, 0, 6], [0, 1, 1, 0]);
        m.flouFile = {px: Math.max(m.flouFile.px, entre(f, [-6, -1, 0, 6], [0, 36, 32, 0])), angle: dx ? 0 : 90};
        m.rvb += entre(f, [-1, 2, 6], [0, 7, 0]);
      } else if (e.modele === 'glitch' && f >= -3 && f < 6) {
        const n = Math.round(t * fps);
        m.rvb += entre(f, [-3, 0, 5], [4, 16, 0]) * k;
        m.tx += (alea(n) - 0.5) * 36 * k * entre(f, [-3, 0, 5], [0.4, 1, 0]);
        m.echelle *= 1.03;
      } else if (e.modele === 'flash' && f >= -2 && f < 8) {
        m.flash = {a: Math.max(m.flash.a, f < 0 ? entre(f, [-2, 0], [0, 0.35]) : entre(f, [0, 7], [0.6, 0], EASE.out3)), couleur: e.r.couleur === 'accent' ? etat.style.accent : '#fff'};
      } else if (e.modele === 'fondu' && f >= -9 && f < 9) {
        m.noir = Math.max(m.noir, f < 0 ? entre(f, [-9, -1], [0, 1]) : entre(f, [0, 8], [1, 0]));
      }
      continue;
    }
    if (t < e.debut || t >= e.fin) continue;
    if (e.modele === 'zoom-lent') {
      const a = 1 + 0.08 * k;
      m.echelle *= e.r.sens === 'arriere' ? entre(t, [e.debut, e.fin], [a, 1]) : entre(t, [e.debut, e.fin], [1, a]);
    } else if (e.modele === 'secousse') {
      const a = 12 * k * Math.sin(Math.PI * entre(t, [e.debut, e.fin], [0, 1]));
      m.tx += Math.sin(t * fps * 1.9) * a;
      m.ty += Math.cos(t * fps * 2.7) * a;
      m.echelle *= 1 + 0.02 * k;
    } else if (e.modele === 'titre-derriere') {
      // le titre « tape » l'image quand il se pose
      const f = (t - e.debut) * fps;
      const choc = entre(f, [7, 13], [7, 0]) * (f >= 7 ? 1 : 0);
      m.tx += Math.sin(t * fps * 3.1) * choc;
      m.ty += Math.cos(t * fps * 2.3) * choc;
    } else if (e.modele === 'fin' && e.r.fond === 'flou') {
      const f = (t - e.debut) * fps;
      m.flou = Math.max(m.flou, entre(f, [0, 12], [26, 14], EASE.out3));
      m.sombre = Math.max(m.sombre, entre(f, [0, 8], [0, 0.5]));
      m.echelle *= entre(t, [e.debut, e.fin], [1.06, 1.16]);
    }
  }
  return m;
}
/** Le titre « derrière la personne » actif au temps t (l'hôte dessine alors la personne détourée par-dessus). */
export const decoupeA = (etat, t) => etat.effets.find((e) => e.modele === 'titre-derriere' && t >= e.debut && t < e.fin) ?? null;

// ——— Dessin : titres, sous-titres, voiles ———
let policesDemandees = null;
let policesPretes = false;
/** Déclare les polices fournies (une seule fois). `urlBase` : dossier qui contient polices/. */
export function chargerPolices(urlBase = '') {
  if (policesDemandees || typeof document === 'undefined') return policesDemandees ?? Promise.resolve();
  const css = Object.entries(POLICES).flatMap(([famille, variantes]) => variantes.map(([poids, fichier]) =>
    `@font-face{font-family:"${famille}";font-weight:${poids};font-style:normal;font-display:block;src:url("${urlBase}/polices/${fichier}") format("woff2")}`)).join('\n');
  const s = document.createElement('style');
  s.dataset.derush = 'polices';
  s.textContent = css;
  document.head.append(s);
  policesDemandees = Promise.all(Object.entries(POLICES).flatMap(([famille, variantes]) => variantes.map(([poids]) => document.fonts.load(`${poids} 40px "${famille}"`))))
    .catch(() => {}).then(() => { policesPretes = true; });
  return policesDemandees;
}

let toile = null;
/** Largeur d'un texte à 100 px de corps (pour ajuster la taille à la place disponible). */
function largeur100(txt, famille, poids, espacementEm = 0) {
  toile ??= document.createElement('canvas').getContext('2d');
  toile.font = `${poids} 100px "${famille}"`;
  return toile.measureText(txt).width + espacementEm * 100 * Math.max(0, [...txt].length - 1);
}
/**
 * Le style d'une petite ligne de texte (sous-titre d'un titre, étiquette, lieu…) qui tient dans `dispo` pixels :
 * la taille voulue si elle tient, plus petite sinon (jusqu'à `mini`), et sur deux lignes équilibrées en dernier
 * recours. `espacementEm` = l'espacement des lettres ; `extraEm` = ce qui s'ajoute à la largeur (marges intérieures,
 * icône), en em de la ligne.
 */
function styleLigne(txt, famille, poids, {voulue, dispo, espacementEm = 0, extraEm = 0, mini = voulue * 0.6}) {
  const parEm = largeur100(String(txt ?? ''), famille, poids, espacementEm) / 100 + extraEm;
  const taille = Math.max(mini, Math.min(voulue, dispo / Math.max(0.01, parEm)));
  const tient = taille * parEm <= dispo + 0.5;
  return tient ? {fontSize: px(taille), whiteSpace: 'nowrap'} : {fontSize: px(taille), whiteSpace: 'normal', maxWidth: px(dispo), textWrap: 'balance', lineHeight: 1.25};
}
const el = (style = {}, html = null, tag = 'div') => {
  const x = document.createElement(tag);
  Object.assign(x.style, style);
  if (html != null) x.innerHTML = html;
  return x;
};
const px = (v) => `${Math.round(v * 100) / 100}px`;
const echapper = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const couleurDe = (nom, style) => (nom === 'accent' ? style.accent : nom === 'noir' ? '#0b0b0f' : '#ffffff');
/** Noir ou blanc, selon ce qui se lit le mieux sur cette couleur. */
function contraste(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0b0b0f' : '#fff';
}
/** Coupe un titre trop long en deux lignes équilibrées (un retour à la ligne tapé est respecté). */
function lignesTitre(txt, garderPonctuation = false) {
  const t = String(txt ?? '').trim();
  if (t.includes('\n')) return t.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3);
  if (t.length <= 16 || !t.includes(' ')) return [t];
  const mots = t.split(/\s+/);
  let mieux = [t];
  let ecart = Infinity;
  for (let i = 1; i < mots.length; i++) {
    if (garderPonctuation && /^[?!…:;,.)»]/.test(mots[i])) continue;
    const a = mots.slice(0, i).join(' ');
    const b = mots.slice(i).join(' ');
    if (Math.abs(a.length - b.length) < ecart) { ecart = Math.abs(a.length - b.length); mieux = [a, b]; }
  }
  return mieux;
}
/** La zone où le texte reste lisible sur le réseau visé (en pixels de la sortie). */
function zoneSure(env) {
  const z = PLATEFORMES[env.style.plateforme]?.zones ?? PLATEFORMES.libre.zones;
  return {x0: env.L * (z.gauche + 0.01), x1: env.L * (1 - z.droite), y0: env.H * z.haut, y1: env.H * (1 - z.bas)};
}
/** Un bloc de lettres animables : renvoie l'élément et la liste de ses lettres. */
function blocLettres(lignes, style) {
  const bloc = el({whiteSpace: 'nowrap', textAlign: 'center', ...style});
  const lettres = [];
  for (const ligne of lignes) {
    const l = el({display: 'block'});
    for (const c of [...ligne]) {
      const s = el({display: 'inline-block', whiteSpace: 'pre', willChange: 'transform, opacity'}, echapper(c), 'span');
      l.append(s);
      if (c.trim()) lettres.push(s);
    }
    bloc.append(l);
  }
  return {bloc, lettres};
}
/** Entrée lettre par lettre : chaque lettre monte, se précise et apparaît, l'une après l'autre. */
function entreeLettres(lettres, f, taille, pas = 1) {
  lettres.forEach((s, i) => {
    const d = i * pas;
    s.style.opacity = entre(f, [d, d + 4], [0, 1]);
    s.style.transform = `translateY(${px(entre(f, [d, d + 7], [taille * 0.5, 0], EASE.out3))})`;
    const b = entre(f, [d, d + 6], [taille * 0.05, 0]);
    s.style.filter = b > 0.3 ? `blur(${px(b)})` : 'none';
  });
}

// Coordonnées de dessin entre 0 et 10 000. Le moteur du pack se suffit à lui-même.
export function tracePropre(t) {
  const valide=n=>Number.isInteger(n)&&n>=0&&n<=10000;
  if(!Array.isArray(t?.points)||t.points.length<2||t.points.length>30||!Array.isArray(t.terres)||t.terres.length>3400)return null;
  let total=0;
  if(!t.points.every(p=>typeof p?.nom==='string'&&valide(p.x)&&valide(p.y))||
     !t.terres.every(a=>Array.isArray(a)&&a.length>=6&&a.length%2===0&&(total+=a.length)<=20000&&a.every(valide)))return null;
  return {points:t.points.map(p=>({x:p.x,y:p.y,nom:p.nom.slice(0,45)})),terres:t.terres.map(a=>[...a])};
}

export function dessinerItineraire(toile,r,avancement) {
  const {width:l,height:h}=toile,ctx=toile.getContext('2d'),u=Math.min(l,h)/1000;
  if(!r.trace)return;
  const {points,terres}=r.trace;
  const clair=r.theme==='papier';
  const mer=clair?'#b8d7d9':'#0a1f2c',sol=clair?'#fff5d8':'#285263';
  const accent=clair?'#d44724':'#ffb56e',texte=clair?'#1e2d38':'#fff8e9';
  const x=v=>v*l/10000,y=v=>v*h/10000;
  ctx.save();
  ctx.fillStyle=mer;
  ctx.fillRect(0,0,l,h);
  ctx.beginPath();
  for(const a of terres){
    ctx.moveTo(x(a[0]),y(a[1]));
    for(let i=2;i<a.length;i+=2)ctx.lineTo(x(a[i]),y(a[i+1]));
    ctx.closePath();
  }
  ctx.fillStyle=sol;
  ctx.fill('evenodd');
  ctx.strokeStyle=clair?'#6da2a9':'#487380';ctx.lineWidth=u*1.6;ctx.stroke();
  ctx.globalAlpha=.085;
  ctx.beginPath();
  for(let k=1;k<16;k++){ctx.moveTo(l*k/16,0);ctx.lineTo(l*k/16,h);ctx.moveTo(0,h*k/16);ctx.lineTo(l,h*k/16);}
  ctx.strokeStyle=texte;ctx.lineWidth=u;ctx.stroke();ctx.globalAlpha=1;
  const p=borner((avancement-.06)/.83,0,1)*(points.length-1);
  const position=(a,b,t)=>{
    const dx=x(b.x-a.x),dy=y(b.y-a.y),courbe=.42*t*(1-t);
    return [x(a.x)+dx*t+dy*courbe,y(a.y)+dy*t-dx*courbe];
  };
  ctx.lineWidth=u*6;ctx.lineJoin='round';ctx.lineCap='round';
  function chemin(progress){
    ctx.beginPath();ctx.moveTo(x(points[0].x),y(points[0].y));
    let ici=[x(points[0].x),y(points[0].y)];
    for(let i=0;i<points.length-1&&i<progress;i++){
      const limite=Math.min(1,progress-i);
      for(let j=1;j<=32;j++){
        ici=position(points[i],points[i+1],limite*j/32);
        ctx.lineTo(...ici);
      }
    }
    ctx.stroke();return ici;
  }
  ctx.strokeStyle=texte;ctx.globalAlpha=.48;ctx.setLineDash([6*u,14*u]);chemin(points.length-1);
  ctx.globalAlpha=1;ctx.setLineDash([]);ctx.strokeStyle=accent;
  const ici=chemin(p);
  function point(a,b,rayon,couleur){ctx.fillStyle=couleur;ctx.beginPath();ctx.arc(a,b,rayon*u,0,2*Math.PI);ctx.fill();}
  points.forEach((v,i)=>{point(x(v.x),y(v.y),12,mer);point(x(v.x),y(v.y),8,i<=p?accent:texte);});
  ctx.globalAlpha=.24;point(...ici,32+6*Math.cos(8*Math.PI*avancement),accent);
  ctx.globalAlpha=1;point(...ici,14,accent);point(...ici,6,mer);
  const k=Math.min(points.length-2,Math.floor(p));
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=texte;
  const police=(taille,poids=700)=>{ctx.font=`${poids} ${taille*u}px Montserrat, sans-serif`;};
  police(31,600);
  if(r.texte)ctx.fillText(String(r.texte).toUpperCase(),l*.5,h*.1,l*.84);
  // Les deux extrémités du tronçon restent lisibles même si des lieux sont très proches.
  const a=points[k],b=points[k+1];
  police(45);
  ctx.fillStyle=texte;ctx.fillText(a.nom+'  →  '+b.nom,l*.5,h*.87,l*.87);
  ctx.fillStyle=accent;police(24);
  ctx.fillText(String(k+1).padStart(2,'0')+'   /   '+String(points.length-1).padStart(2,'0'),l*.5,h*.94);
  ctx.restore();
}


/** Les deux barres partent de zéro et grandissent ensemble. L'unité reste
 * à part. Un texte illisible ne se transforme jamais en un faux zéro. */
export function donneesComparaison(r) {
  const lire=s=>{
    const t=String(s??'').trim();
    if(!/^(?:\d{1,12}|\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,3})(?:[,.]\d{1,6})?$/.test(t))return null;
    return {nombre:Number(t.replace(/\s/g,'').replace(',','.')),texte:t.replace('.',',')};
  };
  const a=lire(r.valeur_a), b=lire(r.valeur_b);
  if(!a||!b)return null;
  const max=Math.max(a.nombre,b.nombre);
  return [a,b].map((x,i)=>({nom:i?r.nom_b:r.nom_a,
    part:max?x.nombre/max:0,valeur:[x.texte,r.unite].filter(Boolean).join('\u202f')}));
}

// Ni nombre reconstitué ni équipe inventée quand la case est vide.
export function donneesScore(r) {
  const texte=x=>typeof x==='string'?x.trim().replace(/\s+/gu,' '):'';
  const lignes=[];
  if(texte(r.texte).length>24)return null;
  for(const k of ['a','b','c','d']){
    const nom=texte(r['nom_'+k]),valeur=r['points_'+k];
    const points=Number.isSafeInteger(valeur)?String(valeur):texte(valeur);
    if(!nom&&!points&&lignes.length>=2)continue;
    if(!nom||nom.length>24||!/^\d{1,3}$/.test(points))return null;
    lignes.push({nom,points:String(Number(points))});
  }
  return lignes;
}

// Ces titres suivent le temps du montage, y compris image par image en
// arrière. La fenêtre et l'export les dessinent avec les mêmes polices.
function habillageFilm(e,env) {
  const {L,H,style}=env, r=e.r, z=zoneSure(env);
  const u=Math.min(L,H)/1080, largeur=z.x1-z.x0;
  const cote=r.position==='droite'?'right':'left';
  const bord=cote==='right'?L-z.x1:z.x0;
  const racine=el({position:'absolute',inset:'0',color:'#fffdf8',fontFamily:`Geist, ${JAPONAIS}`,fontWeight:600,overflow:'hidden'});
  const accent=style.accent;
  const fond='rgba(12,21,28,.94)';
  const ligne=(s,taille,largeur,poids=600,autres={})=>{
    const famille=autres.fontFamily??'Geist';
    const txt=String(s??'').replace(/\s+/g,' ').trim();
    const espacementEm=autres.letterSpacing?.endsWith('em')?parseFloat(autres.letterSpacing):0;
    const f=styleLigne(txt,famille,poids,{voulue:taille*u,dispo:largeur,mini:taille*u*.61,espacementEm});
    // La largeur mesurée est celle des lettres. Laisser les marges du carton en plus,
    // y compris dans le lecteur dont le style global inclut les marges dans la largeur.
    const l=el({boxSizing:'content-box',lineHeight:'1.14',fontWeight:poids,maxWidth:px(largeur),...f,...autres,
      overflowWrap:'anywhere',fontFamily:`"${famille}", ${JAPONAIS}`});
    l.textContent=txt;
    return l;
  };
  const gestes=[];
  const lever=(element,delai)=>{
    gestes.push(t=>{
      const avance=entre(t,[delai,delai+.38],[0,1],EASE.out3);
      element.style.opacity=String(avance);
      element.style.transform=`translateY(${px(22*u*(1-avance))})`;
    });
  };
  const bas=Math.max(H-z.y1,H*(style.sous_titres.style==='aucun'?.125:.265),style.bandes?(H-L/(H>L?.78:2.39))*.5+22*u:0);
  if(e.modele==='chapitre-film'){
    const w=Math.min(largeur-42*u,1040*u);
    const zone=el({position:'absolute',bottom:px(bas),[cote]:px(bord+16*u),width:px(w),
      textAlign:cote,textShadow:`0 ${px(3*u)} ${px(15*u)} rgba(0,0,0,.4)`});
    racine.style.background=`linear-gradient(to ${cote==='left'?'right':'left'},rgba(8,15,20,.78),rgba(8,15,20,.42) 45%,transparent 90%)`;
    const repere=el({display:'flex',alignItems:'center',gap:px(23*u),justifyContent:cote==='left'?'flex-start':'flex-end',marginBottom:px(23*u)});
    const filet=el({height:px(5*u),width:px(92*u),background:accent,flexShrink:0,transformOrigin:cote});
    repere.append(filet);
    gestes.push(t=>{filet.style.transform=`scaleX(${entre(t,[0,.48],[0,1],EASE.out3)})`;});
    if(r.etiquette){
      const nom=ligne(r.etiquette.toLocaleUpperCase('fr'),27,w-124*u,700,{fontFamily:'Geist Mono',letterSpacing:'.06em'});
      repere.append(nom);lever(nom,.03);
    }
    zone.append(repere);
    // Laisser les articles et prépositions courts avec le groupe qui suit.
    const lignes=lignesTitre(r.texte);
    if(lignes.length===2&&!r.texte.includes('\n')){
      const fin=/^(.+?)\s+(à|au|aux|en|de|du|des|et|à la|à un|la|le|les|un|une)$/i.exec(lignes[0]);
      if(fin){lignes[0]=fin[1];lignes[1]=fin[2]+' '+lignes[1];}
    }
    const taille=Math.min(86,100*w/u/Math.max(1,...lignes.map(l=>largeur100(l,'Geist',900))));
    for(const [i,l] of lignes.entries()){
      const titre=ligne(l,Math.max(44,taille),w,900,{letterSpacing:'-.025em',lineHeight:1.04});
      zone.append(titre);lever(titre,.08+i*.055);
    }
    if(r.sous_titre){
      const suite=ligne(r.sous_titre,35,w,600,{marginTop:px(22*u),color:'#f4f3ee'});
      zone.append(suite);lever(suite,.23);
    }
    racine.append(zone);
  }else if(e.modele==='indice-film'){
    const lateral=r.position==='gauche'||r.position==='droite';
    const w=lateral?Math.min(largeur*.6,Math.max(largeur*.28,446*u)):Math.min(largeur-100*u,1170*u);
    const place=lateral?{[cote]:px(bord),top:'64%',transform:'translateY(-50%)'}:
      {left:'50%',transform:'translateX(-50%)',...(r.position==='haut'?{top:px(Math.max(z.y0,.12*H))}:{bottom:px(bas)})};
    const carte=el({position:'absolute',...place,
      display:'flex',flexDirection:'column',alignItems:'center'});
    const question=ligne(r.texte||'À compléter',50,w-80*u,800,{textAlign:'center',padding:`${px(36*u)} ${px(40*u)} ${px(22*u)}`,
      background:fond,borderRadius:px(12*u),boxShadow:`0 ${px(8*u)} ${px(24*u)} #0003`});
    const teinte=r.repere==='reponse'?'#9aecc9':accent;
    const libelle=r.etiquette?.trim()||CATALOGUE[e.modele].reglages.repere.options[r.repere];
    const marque=ligne(libelle.toLocaleUpperCase('fr'),25,w-42*u,850,
      {background:teinte,color:contraste(teinte),letterSpacing:'.06em',padding:`${px(8*u)} ${px(21*u)}`,
        borderRadius:px(6*u),marginBottom:px(-20*u),zIndex:1});
    carte.append(marque,question);racine.append(carte);
    lever(marque,0);lever(question,.08);
  }else if(e.modele==='score-film'){
    const scores=donneesScore(r);
    const zone=el({position:'absolute',[cote]:px(bord),top:px(Math.max(z.y0,.08*H)),
      display:'flex',flexDirection:'column',gap:px(3*u),alignItems:cote==='left'?'flex-start':'flex-end'});
    const w=Math.min(largeur,410*u);
    if(r.texte){
      const titre=ligne(r.texte.toLocaleUpperCase('fr'),25,w-42*u,830,{padding:`${px(10*u)} ${px(19*u)}`,letterSpacing:'.035em',
        background:accent,color:contraste(accent),borderRadius:px(6*u)});
      zone.append(titre);lever(titre,0);
    }
    if(!scores)zone.append(ligne('Noms et points à compléter',28,w-32*u,600,{background:fond,padding:px(16*u)}));
    for(const [i,s] of (scores??[]).entries()){
      const rang=el({background:fond,width:px(w),minHeight:px(69*u),borderRadius:px(6*u),display:'flex',alignItems:'center',
        justifyContent:'space-between',overflow:'hidden'});
      const nom=ligne(s.nom,34,w-142*u,700,{marginLeft:px(22*u)});
      const points=ligne(s.points,42,94*u,850,{width:px(100*u),textAlign:'center',fontVariantNumeric:'tabular-nums',
        background:'#ffffff12',lineHeight:px(69*u),color:accent});
      rang.append(nom,points);zone.append(rang);
      gestes.push(t=>{
        const x=entre(t,[.04+i*.065,.4+i*.065],[0,1],EASE.out3);
        rang.style.transform=`translateX(${px((cote==='left'?-1:1)*44*u*(1-x))})`;
        rang.style.opacity=String(x);
      });
    }
    racine.append(zone);
  }else if(e.modele==='mention-film'&&r.position==='pied'){
    const w=Math.min(largeur-42*u,1390*u);
    const pied=el({position:'absolute',left:px(z.x0),bottom:px(Math.max(H-z.y1,bas-H*.077)),
      padding:px(7*u)+' '+px(13*u),background:'rgba(8,15,20,.78)'});
    pied.append(ligne([r.texte,r.sous_titre].filter(Boolean).join(' · '),26,w));
    racine.append(pied);
  }else if(e.modele==='mention-film'){
    const w=Math.min(largeur-80*u,970*u);
    const nom=el({position:'absolute',left:px(z.x0),...(r.position==='haut'?{top:px(Math.max(z.y0,.14*H))}:{bottom:px(bas)}),
      background:fond,borderLeft:`${px(7*u)} solid ${accent}`,padding:`${px(19*u)} ${px(32*u)} ${px(23*u)}`});
    nom.append(ligne(r.texte,44,w,900));
    if(r.sous_titre)nom.append(ligne(r.sous_titre,30,w,600,{color:'#e4e9ec',marginTop:px(7*u)}));
    racine.append(nom);
    gestes.push(t=>{nom.style.clipPath=`inset(0 ${100*entre(t,[0,.45],[1,0],EASE.out3)}% 0 0)`;});
  }else{
    const chiffres=donneesComparaison(r),w=Math.min(largeur-108*u,694*u);
    const cadre=el({position:'absolute',top:'50%',[cote]:px(bord),transform:'translateY(-50%)',
      background:fond,width:px(w),padding:`${px(39*u)} ${px(46*u)}`,boxSizing:'content-box',borderRadius:px(9*u)});
    const titre=ligne(r.texte,47,w,900,{letterSpacing:'-.018em'});
    cadre.append(titre);lever(titre,0);
    if(!chiffres)cadre.append(ligne('Deux valeurs à renseigner',30,w,600,{marginTop:px(35*u)}));
    for(const [i,x] of (chiffres??[]).entries()){
      const rang=el({display:'flex',alignItems:'baseline',justifyContent:'space-between',gap:px(w*.05),marginTop:px(40*u)});
      rang.append(ligne(x.nom,33,w*.52),ligne(x.valeur,35,w*.43,700,{fontFamily:'Geist Mono',textAlign:'right'}));
      const piste=el({height:px(18*u),background:'rgba(255,255,255,.14)',marginTop:px(12*u)});
      const barre=el({width:x.part*100+'%',height:'100%',background:i?accent:'#e5edf1',transformOrigin:'left'});
      piste.append(barre);cadre.append(rang,piste);lever(rang,.075);
      gestes.push(t=>{barre.style.transform=`scaleX(${entre(t,[.15,1],[0,1],EASE.out3)})`;});
    }
    if(r.auteur){
      const source=ligne(r.auteur,26,w,600,{color:'#ccd8df',marginTop:px(44*u)});
      cadre.append(source);lever(source,.15);
    }
    racine.append(cadre);
  }
  return {el:racine,couche:'devant',maj(t,duree){
    const k=Math.max(.001,Math.min(1,duree/2));
    racine.style.opacity=String(entre(t/k,[0,.22],[0,1])*entre((duree-t)/k,[0,.26],[0,1]));
    for(const faire of gestes)faire(t/k);
  }};
}

const FABRIQUES = {
  'indice-film':habillageFilm,
  'score-film':habillageFilm,
  'chapitre-film':habillageFilm,
  'mention-film':habillageFilm,
  'comparaison-film':habillageFilm,
  itineraire(e,{L,H}) {
    const toile=document.createElement('canvas');
    toile.width=L;toile.height=H;
    Object.assign(toile.style,{position:'absolute',inset:'0',width:'100%',height:'100%'});
    return {el:toile,couche:'devant',maj:(t,duree)=>dessinerItineraire(toile,e.r,t/duree)};
  },
  titre(e, env) {
    const {L, H, style, fps} = env;
    const r = e.r;
    const z = zoneSure(env);
    const discret = r.fond === 'cartouche';
    const famille = discret ? 'Geist' : style.police_titres;
    const poids = poidsFort(famille);
    const texte = String(r.texte ?? '');
    const lignes = discret && texte.length<=22 && !texte.includes('\n') ? [texte] : lignesTitre(texte,discret);
    const dispo = (z.x1 - z.x0) * (discret ? .90 : .98);
    // Le bandeau discret garde la première ligne lisible au-dessus d'un portrait,
    // même pour trois mots que le grand titre afficherait sur toute la largeur.
    const limite = discret ? Math.min(L*.061,H*.088/lignes.length) : Math.min(L*.26,H*.15);
    const taille = Math.min(limite, dispo / (Math.max(1, ...lignes.map((x) => largeur100(x, famille, poids, 0.01))) / 100));
    const bandeau = r.fond === 'bandeau';
    const couleur = bandeau ? contraste(style.accent) : couleurDe(r.couleur, style);
    const racine = el({position: 'absolute', left: px(z.x0), width: px(z.x1 - z.x0), display: 'flex', flexDirection: 'column', alignItems: 'center'});
    const {bloc, lettres} = blocLettres(lignes, {fontFamily: `"${famille}"`, fontWeight: poids, fontSize: px(taille), lineHeight: 1.02, letterSpacing: '0.01em', color: couleur,
      textShadow: bandeau ? 'none' : `0 ${px(taille * 0.045)} ${px(taille * 0.16)} rgba(0,0,0,.5)`, padding: bandeau ? `${px(taille * 0.1)} ${px(taille * 0.22)}` : '0', background: bandeau ? style.accent : 'none', borderRadius: bandeau ? px(taille * 0.08) : '0'});
    if (discret) Object.assign(bloc.style,{background:'rgba(12,17,21,.89)',color:'#fff',textShadow:'none',
      lineHeight:1.10,letterSpacing:'-.015em',borderRadius:px(taille*.13),borderLeft:px(taille*.12)+' solid '+style.accent,
      padding:px(taille*.22)+' '+px(taille*.36)});
    racine.append(bloc);
    let petit = null;
    if (r.sous_titre?.trim()) {
      const st = styleLigne(r.sous_titre.trim(), style.police_textes, 800, {voulue: Math.max(L * 0.026, taille * 0.14), dispo, espacementEm: 0.3});
      petit = el({marginTop: px(taille * 0.16), fontFamily: `"${style.police_textes}"`, fontWeight: 800, letterSpacing: '0.3em', color: '#fff', textShadow: '0 3px 14px rgba(0,0,0,.65)', textAlign: 'center', ...st}, echapper(r.sous_titre.trim()));
      racine.append(petit);
    }
    const hauteurBloc = taille * (discret?1.10:1.02) * lignes.length + (discret ? taille*.44 : bandeau ? taille * 0.2 : 0) + (petit ? taille * 0.4 : 0);
    const y = r.position === 'haut' ? z.y0 + H * (discret?.012:.035) : r.position === 'bas' ? z.y1 - H * 0.1 - hauteurBloc : (z.y0 + z.y1) / 2 - hauteurBloc / 2;
    racine.style.top = px(y);
    return {couche: 'milieu', el: racine, maj(tl, duree) {
      const f = tl * fps;
      const reste = (duree - tl) * fps;
      racine.style.opacity = entre(reste, [0, 5], [0, 1]);
      if (r.animation === 'pop') {
        bloc.style.opacity = entre(f, [0, 3], [0, 1]);
        bloc.style.transform = `scale(${entre(f, [0, 9], [0.55, 1], EASE.outBack)})`;
      } else if (r.animation === 'glisse') {
        bloc.style.clipPath = `inset(0 ${entre(f, [0, 10], [100, 0], EASE.out3)}% 0 0)`;
        bloc.style.transform = `translateX(${px(entre(f, [0, 10], [-L * 0.06, 0], EASE.out3))})`;
      } else entreeLettres(lettres, f, taille, lettres.length > 16 ? 0.5 : 1);
      if (petit) {
        petit.style.opacity = entre(f, [6, 12], [0, 1]);
        petit.style.transform = `translateY(${px(entre(f, [6, 13], [taille * 0.12, 0], EASE.out3))})`;
      }
    }};
  },

  'titre-derriere'(e, env) {
    const {L, H, style, fps} = env;
    const r = e.r;
    const z = zoneSure(env);
    const famille = style.police_titres;
    const poids = poidsFort(famille);
    const lignes = lignesTitre(r.texte).slice(0, 2);
    const dispo = z.x1 - z.x0;
    const taille = Math.min(L * 0.3, H * 0.17, dispo / (Math.max(1, ...lignes.map((x) => largeur100(x, famille, poids, 0.01))) / 100));
    const couleur = couleurDe(r.couleur, style);
    const racine = el({position: 'absolute', left: 0, top: 0, width: px(L), height: px(H)});
    const hautTitre = H * (r.hauteur / 100) - (taille * 1.0 * lignes.length) / 2;
    const {bloc, lettres} = blocLettres(lignes, {position: 'absolute', left: px(z.x0), width: px(dispo), top: px(hautTitre), fontFamily: `"${famille}"`, fontWeight: poids, fontSize: px(taille), lineHeight: 1, letterSpacing: '0.01em', color: couleur, transformOrigin: '50% 50%'});
    racine.append(bloc);
    const corps = Math.max(L * 0.028, taille * 0.11);
    let etiquette = null;
    let petit = null;
    if (r.etiquette?.trim()) {
      const st = styleLigne(r.etiquette.trim(), style.police_textes, 800, {voulue: corps * 1.5, dispo: dispo - L * 0.02, extraEm: 0.62});
      etiquette = el({position: 'absolute', left: px(z.x0 + L * 0.02), top: px(hautTitre - corps * 2.3), background: style.accent, color: contraste(style.accent), fontFamily: `"${style.police_textes}", ${JAPONAIS}`, fontWeight: 800, padding: `${px(corps * 0.14)} ${px(corps * 0.46)} ${px(corps * 0.2)}`, borderRadius: px(corps * 0.2), ...st}, echapper(r.etiquette.trim()));
      racine.append(etiquette);
    }
    if (r.sous_titre?.trim()) {
      const st = styleLigne(r.sous_titre.trim(), style.police_textes, 800, {voulue: corps, dispo: dispo - L * 0.01, espacementEm: 0.32});
      petit = el({position: 'absolute', right: px(L - z.x1 + L * 0.01), top: px(hautTitre - corps * 1.75), color: '#fff', fontFamily: `"${style.police_textes}"`, fontWeight: 800, letterSpacing: '0.32em', textShadow: '0 3px 14px rgba(0,0,0,.6)', textAlign: 'right', ...st}, echapper(r.sous_titre.trim()));
      racine.append(petit);
    }
    const ombre = `0 ${px(taille * 0.045)} ${px(taille * 0.16)} rgba(0,0,0,.45), 0 0 ${px(taille * 0.1)} rgba(255,255,255,.22)`;
    return {couche: 'derriere', el: racine, maj(tl, duree) {
      const f = tl * fps;
      const reste = (duree - tl) * fps;
      entreeLettres(lettres, f, taille * 1.03);
      const sortie = reste < 8; // le titre repart en « glitch »
      const d = sortie ? entre(reste, [0, 8], [taille * 0.06, taille * 0.012]) : 0;
      const n = Math.round(tl * fps);
      const clignote = sortie && (Math.round(reste) === 4 || Math.round(reste) === 2) ? 0.35 : 1;
      bloc.style.opacity = clignote;
      bloc.style.transform = `translateX(${px(sortie ? Math.sin(n * 7) * d : 0)}) scale(${entre(f, [0, 8], [1.18, 1], EASE.out3) * entre(tl, [0, duree], [1, 1.02])})`;
      bloc.style.textShadow = sortie ? `${px(d)} 0 0 rgba(255,0,80,.85), ${px(-d)} 0 0 rgba(0,230,255,.85), ${ombre}` : ombre;
      if (etiquette) {
        etiquette.style.opacity = entre(f, [9, 14], [0, clignote]);
        etiquette.style.transform = `translateX(${px(entre(f, [9, 16], [-L * 0.04, 0], EASE.out3))})`;
      }
      if (petit) {
        petit.style.opacity = entre(f, [11, 16], [0, clignote]);
        petit.style.transform = `translateX(${px(entre(f, [11, 18], [L * 0.04, 0], EASE.out3))})`;
      }
    }};
  },

  lieu(e, env) {
    const {L, H, style, fps} = env;
    const z = zoneSure(env);
    const st = styleLigne(String(e.r.texte ?? ''), style.police_textes, 800, {voulue: L * 0.028, dispo: z.x1 - z.x0 - L * 0.01, espacementEm: 0.08, extraEm: 2.6});
    const corps = parseFloat(st.fontSize);
    // en bas, la pastille se place au-dessus des sous-titres quand il y en a
    const bas = style.sous_titres.style !== 'aucun' && style.sous_titres.position !== 'centre' ? z.y1 - H * 0.165 : z.y1 - H * 0.09;
    const racine = el({position: 'absolute', left: px(z.x0 + L * 0.01), top: px(e.r.position === 'haut-gauche' ? z.y0 + H * 0.025 : bas), display: 'flex', alignItems: 'center', gap: px(corps * 0.45),
      padding: `${px(corps * 0.4)} ${px(corps * 0.75)} ${px(corps * 0.4)} ${px(corps * 0.55)}`, borderRadius: '999px', background: 'rgba(0,0,0,.5)', color: '#fff', fontFamily: `"${style.police_textes}"`, fontWeight: 800, fontSize: px(corps), letterSpacing: '0.08em', whiteSpace: st.whiteSpace, maxWidth: px(z.x1 - z.x0 - L * 0.01), boxSizing: 'border-box'},
    `<svg width="${corps * 0.86}" height="${corps * 1.13}" viewBox="0 0 26 34"><path d="M13 1C6.4 1 1 6.3 1 12.9 1 22 13 33 13 33s12-11 12-20.1C25 6.3 19.6 1 13 1z" fill="${echapper(style.accent)}"/><circle cx="13" cy="12.6" r="4.6" fill="${contraste(style.accent)}"/></svg><span>${echapper(e.r.texte)}</span>`);
    return {couche: 'milieu', el: racine, maj(tl, duree) {
      const f = tl * fps;
      racine.style.opacity = Math.min(entre(f, [0, 3], [0, 1]), entre((duree - tl) * fps, [0, 4], [0, 1]));
      racine.style.transform = `translateX(${px(entre(f, [0, 6], [-L * 0.03, 0], EASE.out3))})`;
    }};
  },

  fin(e, env) {
    const {L, H, style, fps, etat} = env;
    const r = e.r;
    const famille = style.police_titres;
    const poids = poidsFort(famille);
    const lignes = lignesTitre(r.texte);
    const taille = Math.min(L * 0.24, H * 0.14, (L * 0.8) / (Math.max(1, ...lignes.map((x) => largeur100(x, famille, poids, 0.02))) / 100));
    const corps = Math.max(L * 0.03, taille * 0.14);
    const racine = el({position: 'absolute', left: 0, top: 0, width: px(L), height: px(H), overflow: 'hidden'});
    const fond = el({position: 'absolute', inset: 0});
    const voile = el({position: 'absolute', inset: 0, background: r.fond === 'flou' ? 'linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.05) 45%, rgba(0,0,0,.4) 100%)' : 'none'});
    const centre = el({position: 'absolute', left: 0, top: px(-H * 0.03), width: px(L), height: px(H), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'});
    let etiquette = null;
    if (r.etiquette?.trim()) {
      const st = styleLigne(r.etiquette.trim(), style.police_textes, 800, {voulue: corps * 1.35, dispo: L * 0.84, extraEm: 0.67});
      etiquette = el({background: style.accent, color: contraste(style.accent), fontFamily: `"${style.police_textes}", ${JAPONAIS}`, fontWeight: 800, padding: `${px(corps * 0.12)} ${px(corps * 0.45)} ${px(corps * 0.18)}`, borderRadius: px(corps * 0.18), marginBottom: px(corps * 0.5), textAlign: 'center', ...st}, echapper(r.etiquette.trim()));
      centre.append(etiquette);
    }
    const {bloc, lettres} = blocLettres(lignes, {fontFamily: `"${famille}"`, fontWeight: poids, fontSize: px(taille), lineHeight: 1.02, letterSpacing: '0.02em', color: '#fff', textShadow: `0 ${px(taille * 0.05)} ${px(taille * 0.2)} rgba(0,0,0,.5)`});
    centre.append(bloc);
    const petit = r.sous_titre?.trim() ? el({marginTop: px(corps * 0.75), fontFamily: `"${style.police_textes}"`, fontWeight: 800, letterSpacing: '0.42em', color: '#fff', textAlign: 'center', ...styleLigne(r.sous_titre.trim(), style.police_textes, 800, {voulue: corps, dispo: L * 0.84, espacementEm: 0.42})}, echapper(r.sous_titre.trim())) : null;
    const ligne = r.ligne?.trim() ? el({marginTop: px(corps * 0.5), fontFamily: `"${style.police_textes}"`, fontWeight: 600, letterSpacing: '0.24em', color: 'rgba(255,255,255,.75)', textAlign: 'center', ...styleLigne(r.ligne.trim(), style.police_textes, 600, {voulue: corps * 0.74, dispo: L * 0.84, espacementEm: 0.24})}, echapper(r.ligne.trim())) : null;
    if (petit) centre.append(petit);
    if (ligne) centre.append(ligne);
    const noir = el({position: 'absolute', inset: 0, background: '#000', opacity: 0});
    racine.append(fond, voile, centre, noir);
    const jusquAuBout = e.fin >= etat.duree - 1.5 / fps;
    return {couche: 'devant', el: racine, maj(tl, duree) {
      const f = tl * fps;
      if (r.fond === 'noir') fond.style.background = '#000';
      else if (r.fond === 'anime') {
        // des nappes de couleur qui dérivent lentement : jamais une image fixe
        const a = tl * 0.9;
        const p = (cx, cy, ray, c) => `radial-gradient(circle at ${cx}% ${cy}%, ${c} 0%, transparent ${ray}%)`;
        fond.style.background = [p(30 + 22 * Math.sin(a), 32 + 18 * Math.cos(a * 0.8), 55, style.accent), p(72 + 18 * Math.cos(a * 0.7), 70 + 16 * Math.sin(a * 1.1), 60, '#2b3cff'), p(50 + 30 * Math.sin(a * 0.5 + 2), 50 + 24 * Math.cos(a * 0.6 + 1), 45, '#ff3d81')].join(',') + ', #07070c';
        fond.style.filter = `saturate(.9) brightness(${0.5 + 0.06 * Math.sin(a * 2)})`;
      }
      fond.style.opacity = r.fond === 'flou' ? 0 : entre(f, [0, 6], [0, 1]);
      if (etiquette) {
        etiquette.style.opacity = entre(f, [2, 7], [0, 1]);
        etiquette.style.transform = `scale(${entre(f, [2, 9], [0.7, 1], EASE.out3)})`;
      }
      lettres.forEach((s, i) => {
        const d = 3 + i * 1.5;
        s.style.opacity = entre(f, [d, d + 4], [0, 1]);
        s.style.transform = `translateY(${px(entre(f, [d, d + 8], [taille * 0.36, 0], EASE.out3))})`;
      });
      if (petit) petit.style.opacity = entre(f, [16, 22], [0, 1]);
      if (ligne) ligne.style.opacity = entre(f, [20, 27], [0, 1]);
      noir.style.opacity = jusquAuBout ? entre((duree - tl) * fps, [1, 9], [1, 0]) : 0;
      if (!jusquAuBout) racine.style.opacity = entre((duree - tl) * fps, [0, 6], [0, 1]);
    }};
  },
};

/**
 * Crée l'habillage dans trois calques posés par l'hôte :
 *   derriere — sous la personne détourée (titre « derrière ») ; milieu — avec l'image (titres, lieux) ;
 *   devant — par-dessus tout, sans bouger avec l'image (sous-titres, grain, carton de fin, voiles).
 * `maj(etat, t)` dessine le temps t. Les calques ont la taille de la sortie, en pixels.
 */
export function creerHabillage({derriere, milieu, devant, urlBase = ''}) {
  chargerPolices(urlBase).then(() => { cleGlobale = ''; });
  const couches = {derriere, milieu, devant};
  const objets = new Map();
  let cleGlobale = '';
  let fixes = null;
  let ligneVue = null;
  let dernier = null;

  function construireFixes(env) {
    const {L, H} = env;
    for (const c of Object.values(couches)) { c.innerHTML = ''; Object.assign(c.style, {position: 'absolute', left: '0', top: '0', width: px(L), height: px(H), pointerEvents: 'none', overflow: 'hidden'}); }
    objets.clear();
    ligneVue = null;
    const plein = {position: 'absolute', left: 0, top: 0, width: px(L), height: px(H)};
    fixes = {
      vignette: el({...plein, background: 'radial-gradient(ellipse 78% 62% at 50% 48%, rgba(0,0,0,0) 52%, rgba(0,0,0,1) 100%)'}),
      grain: el({...plein, mixBlendMode: 'overlay'}, `<svg width="${L}" height="${H}" viewBox="0 0 ${L / 2} ${H / 2}" preserveAspectRatio="none"><filter id="dg" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="1"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#dg)"/></svg>`),
      bandeHaut: el({position: 'absolute', left: 0, top: 0, width: px(L), background: '#000'}),
      bandeBas: el({position: 'absolute', left: 0, bottom: 0, width: px(L), background: '#000'}),
      sousTitres: el({position: 'absolute', left: 0, width: px(L), display: 'flex', justifyContent: 'center'}),
      effets: el(plein),
      barre: el({position: 'absolute', left: 0, top: 0, height: px(Math.max(6, H * 0.006)), background: env.style.accent}),
      flash: el({...plein, opacity: 0}),
      noir: el({...plein, background: '#000', opacity: 0}),
    };
    fixes.turbulence = fixes.grain.querySelector('feTurbulence');
    devant.append(fixes.vignette, fixes.grain, fixes.bandeHaut, fixes.bandeBas, fixes.sousTitres, fixes.effets, fixes.barre, fixes.flash, fixes.noir);
  }

  function majSousTitres(etat, env, t) {
    const {L, H, style} = env;
    const box = fixes.sousTitres;
    const st = style.sous_titres;
    // recherche de la ligne active (les lignes sont triées)
    let l = null;
    for (const x of etat.lignes) { if (x.debut > t) break; if (t < x.jusque) l = x; }
    if (!l) { if (ligneVue) { box.innerHTML = ''; ligneVue = null; } return; }
    const vertical = H > L;
    const z = zoneSure(env);
    if (l !== ligneVue) {
      ligneVue = l;
      const maj = (s) => (st.majuscules ? s.toLocaleUpperCase('fr-FR') : s).replace(/'/g, '’');
      const famille = st.style === 'phrase' ? style.police_textes : style.police_titres === 'Playfair Display' || style.police_titres === 'Permanent Marker' ? style.police_textes : style.police_titres;
      const poids = st.style === 'phrase' ? 600 : poidsFort(famille);
      const corps = st.style === 'mot' ? L * 0.105 : st.style === 'phrase' ? L * (vertical ? 0.046 : 0.032) : L * (vertical ? 0.07 : 0.045);
      const largeurMax = z.x1 - z.x0;
      // pas d'espace autour d'une apostrophe ni avant une virgule ou un point (« j’ai », « tous, »)
      const sep = (i) => (i === 0 || /^['’,.…)\]%]/.test(l.mots[i].t) || /^-\p{L}/u.test(l.mots[i].t) || /['’(\[]$/.test(l.mots[i - 1].t) ? '' : ' ');
      const txt = l.mots.map((w, i) => sep(i) + maj(w.t)).join('');
      // un contour de 0,085 em mange l'espace entre deux mots (la moitié de chaque côté) : l'espace grandit d'autant
      const espaces = st.style === 'phrase' ? 0 : (txt.match(/ /g) ?? []).length;
      const ajuste = Math.min(corps, (st.style === 'phrase' ? Infinity : largeurMax / (largeur100(txt, famille, poids) / 100 + espaces * 0.085 + 0.09)));
      const trait = Math.max(2, ajuste * 0.085);
      const style0 = st.style === 'phrase'
        ? {fontFamily: `"${famille}"`, fontWeight: poids, fontSize: px(ajuste), lineHeight: 1.25, color: '#fff', background: 'rgba(0,0,0,.62)', padding: `${px(ajuste * 0.28)} ${px(ajuste * 0.6)}`, borderRadius: px(ajuste * 0.3), maxWidth: px(largeurMax), textAlign: 'center', textWrap: 'balance'}
        : {fontFamily: `"${famille}"`, fontWeight: poids, fontSize: px(ajuste), lineHeight: 1.08, color: '#fff', textAlign: 'center', whiteSpace: 'nowrap', WebkitTextStroke: `${px(trait)} #000`, paintOrder: 'stroke fill', textShadow: `0 ${px(ajuste * 0.07)} ${px(ajuste * 0.28)} rgba(0,0,0,.55)`, letterSpacing: st.style === 'mot' ? '0.01em' : '0', wordSpacing: px(trait)};
      const ligne = el(style0, l.mots.map((w, i) => `${sep(i)}<span>${echapper(maj(w.t))}</span>`).join(''));
      box.innerHTML = '';
      box.append(ligne);
      box.style.left = px(z.x0);
      box.style.width = px(largeurMax);
      // au-dessus des boutons du réseau (en vertical), ou au centre si demandé
      if (st.position === 'centre') { box.style.top = px(H * 0.5 - ajuste * 0.6); box.style.bottom = ''; } else { box.style.bottom = px(vertical ? Math.max(H * 0.25, H - z.y1 + H * 0.02) : H * 0.08); box.style.top = ''; }
    }
    const ligne = box.firstChild;
    const spans = ligne.children;
    if (st.style === 'karaoke') l.mots.forEach((w, i) => { spans[i].style.color = t >= w.debut ? style.accent : '#fff'; });
    if (st.style === 'mot') {
      const f = (t - l.debut) * etat.fps;
      ligne.style.transform = `scale(${entre(f, [0, 3], [0.82, 1], EASE.out3)})`;
      ligne.style.color = '#fff';
    }
  }

  function maj(etat, t) {
    // des nombres, rien d'autre : ces tailles entrent telles quelles dans le dessin (styles, SVG du grain)
    const L = Number(etat.sortie.largeur) || 0;
    const H = Number(etat.sortie.hauteur) || 0;
    const style = etat.style;
    const env = {L, H, fps: etat.fps, style, etat};
    const cle = `${L}x${H}|${policesPretes}|${style.accent}|${style.police_titres}|${style.police_textes}|${style.plateforme}|${JSON.stringify(style.sous_titres)}`;
    if (cle !== cleGlobale || !fixes) { cleGlobale = cle; construireFixes(env); }
    if (etat !== dernier) { ligneVue = null; fixes.sousTitres.innerHTML = ''; dernier = etat; }

    // effets visibles
    const vus = new Set();
    for (const e of etat.effets) {
      const fab = FABRIQUES[e.modele];
      if (!fab || t < e.debut - 1e-9 || t >= e.fin) continue;
      const cleObjet = `${e.modele}|${e.debut}|${e.fin}|${JSON.stringify(e.r)}`;
      let o = objets.get(e.id);
      if (!o || o.cle !== cleObjet) {
        o?.el.remove();
        o = fab(e, env);
        o.cle = cleObjet;
        (o.couche === 'devant' ? fixes.effets : couches[o.couche]).append(o.el);
        objets.set(e.id, o);
      }
      o.maj(t - e.debut, e.fin - e.debut);
      vus.add(e.id);
    }
    for (const [id, o] of objets) if (!vus.has(id)) { o.el.remove(); objets.delete(id); }

    // tout le film : sous-titres, grain, bords sombres, bandes, barre
    majSousTitres(etat, env, t);
    fixes.vignette.style.opacity = borner(style.vignette, 0, 1) * 0.55;
    const g = borner(style.grain, 0, 1);
    fixes.grain.style.display = g > 0.01 ? '' : 'none';
    if (g > 0.01) { fixes.grain.style.opacity = g * 0.28; fixes.turbulence.setAttribute('seed', String(1 + (Math.round(t * etat.fps) % 17))); }
    const bande = style.bandes ? Math.max(0, (H - L / (H > L ? 0.78 : 2.39)) / 2) : 0;
    fixes.bandeHaut.style.height = fixes.bandeBas.style.height = px(bande);
    fixes.barre.style.display = style.barre ? '' : 'none';
    fixes.barre.style.width = px(L * borner(t / Math.max(1e-6, etat.duree), 0, 1));
    fixes.barre.style.background = style.accent;

    // voiles des transitions
    const m = mouvementA(etat, t);
    fixes.flash.style.opacity = m.flash.a;
    fixes.flash.style.background = m.flash.couleur;
    fixes.noir.style.opacity = m.noir;
    return m;
  }

  return {maj, invalider() { cleGlobale = ''; }};
}
