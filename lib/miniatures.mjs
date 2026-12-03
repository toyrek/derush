// Une demande par vidéo. L'IA écrit les calques, Dérush garde les photos originales et compose l'image dans la fenêtre.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {ffmpeg, lancer, FFPROBE, ecrireJson, lireJson} from './outils.mjs';
import {lireMots} from './transcription.mjs';
import {texteDesMots} from './commun.mjs';
import {fichierLecture} from './medias.mjs';
import {lireAnalyseIA} from './analyse.mjs';
import {videoLivreeParNom} from './claude.mjs';
import {lancerConseil, etatConseil, oublierConseil} from './conseil.mjs';
import {compteActif, envCompte, maisonCodex} from './comptes.mjs';
import {envIA, etatIA} from './ia.mjs';
import {dessiner} from './graphiste.mjs';
import {espaceDuProjet, changerEspace, cheminLogo} from './espaces.mjs';
import {lireReglages} from './reglages.mjs';
import {nomVideo, dossierMiniatures, choixCouverture, poserCouverture, fichierChoisi, REGLES_MINIATURE} from './couverture.mjs';

const FORMATS = {paysage: [1280, 720], portrait: [720, 1280], carre: [1080, 1080]};
// Le graphiste ne reçoit que ce vocabulaire et deux couleurs. Les titres, photos, logos et références restent à part.
const DECORS = {papier: 'papier mat légèrement fibreux', encre: 'lavis d’encre abstrait sur papier',
  relief: 'reliefs de papier découpé, géométrie abstraite', paysage: 'paysage illustré vide, reliefs et ciel',
  cuisine: 'illustration culinaire décorative, quelques ingrédients végétaux en nature morte sur un fond uni'};
const travaux = new Map();
const imports = new Map();
const propositionsApresImport = new WeakMap();
export function dernieresMiniatures(P) {
  const lot = propositionsApresImport.get(P);
  return lot && lot.sequence === P.d.sequence && lot.espace === (P.d.espace || 'moi') ? lot : null;
}
const travailActif = (t) => !!t && !t.erreur;
export const miniaturesEnCours = () => imports.size > 0 || [...travaux.values()].some(travailActif);
const court = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const couleur = (v, defaut) => /^#[a-f\d]{6}$/i.test(v) ? v : defaut;
const nombre = (v, min, max, defaut) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut;

function verifierCible(P, cible) {
  if (!fs.existsSync(P.fichier)) throw new Error('Ce projet a été déplacé.');
  if (cible.video) {
    if (!fs.statSync(path.join(P.racine, 'vidéos', nomVideo(cible.video)), {throwIfNoEntry: false})?.isFile()) throw new Error('Cette vidéo a été déplacée.');
  } else if (!P.d.sequences.some((s) => s.id === cible.sequence)) throw new Error('Cette vidéo du montage n’existe plus.');
  return dossierMiniatures(P, cible);
}
const contexte = (D, espace) => createHash('sha256').update(D + '\n' + espace.id).digest('hex').slice(0, 24);
function verifierContexte(P, cible, attendu) {
  const D = verifierCible(P, cible), espace = espaceDuProjet(P);
  if (attendu !== contexte(D, espace)) throw new Error('Le projet ou son espace a changé. Rouvre les miniatures.');
  return {D, espace};
}

export function etatMiniatures(P, cible) {
  const D = verifierCible(P, cible), espace = espaceDuProjet(P);
  const t = travaux.get(D), dernier = lireJson(path.join(D, 'propositions.json'));
  const regle = !cible.video && lireJson(path.join(D, 'apres-import.json'));
  const conseil = t?.cle && etatConseil(t.cle);
  return {contexte: contexte(D, espace), espace: espace.nom, memorisable: espace.type !== 'neutre', direction: espace.marque?.miniatures || '',
    etape: travailActif(t) ? t.etape : '', demande: t?.lot || null, erreur: t?.erreur || '', geste: conseil?.etapes?.at(-1)?.texte || '',
    propositions: dernier?.espace === espace.id ? dernier : null, choisie: choixCouverture(P, cible),
    automatique: regle?.espace === espace.id, format_automatique: regle?.espace === espace.id ? regle.format : null};
}

export function reglerImport(P, cible, o) {
  const {D, espace} = verifierContexte(P, cible, o.contexte);
  if (cible.video || !Object.hasOwn(FORMATS, o.format)) throw new Error('Choisis une vidéo du montage et son format.');
  const f = path.join(D, 'apres-import.json');
  if (o.actif === true) ecrireJson(f, {espace: espace.id, format: o.format});
  else { fs.rmSync(f, {force: true}); clearTimeout(imports.get(D)?.minuteur); imports.delete(D); }
}
/** Regroupe les imports rapprochés. Si une demande travaille, les nouveaux rushes passent au tour suivant. */
export function apresImport(P, sequence, ids) {
  const cible = {sequence}, D = dossierMiniatures(P, cible), ancien = imports.get(D);
  const attente = ancien || {ids: new Set()};
  ids.forEach((id) => attente.ids.add(id));
  clearTimeout(attente.minuteur);
  const partir = () => {
    if (imports.get(D) !== attente) return;
    const t = travaux.get(D);
    if (travailActif(t)) { t.apres = partir; return; }
    imports.delete(D);
    const regle = lireJson(path.join(D, 'apres-import.json')), espace = espaceDuProjet(P);
    if (!regle || regle.espace !== espace.id || !fs.existsSync(P.fichier) || !P.d.sequences.some((s) => s.id === sequence)) return;
    const direction = espace.marque?.miniatures;
    try { proposerMiniatures(P, cible, {contexte: contexte(D, espace), format: regle.format, moteur: lireReglages().ia_moteur,
      mode: direction ? 'personnelle' : 'libre', direction}, [...attente.ids]); }
    catch (e) { travaux.set(D, {erreur: e.message}); }
  };
  attente.minuteur = setTimeout(partir, 1500);
  imports.set(D, attente);
}

// On échantillonne toute la vidéo, y compris les derniers rushes d'un long montage.
function repartir(liste, max) {
  return liste.length <= max ? liste : Array.from({length: max}, (_, i) => liste[Math.round(i * (liste.length - 1) / (max - 1))]);
}
function rushesVisuels(P, plans, tous) {
  const retenus = plans.filter((p) => P.media(p.media)?.type !== 'audio' && P.media(p.media));
  const prises = retenus.length || !tous ? retenus : P.d.medias.filter((m) => ['image', 'video'].includes(m.type)).map((m) => ({media: m.id}));
  const vus = new Set(), sources = [];
  for (const p of repartir(prises, 12)) {
    const m = P.media(p.media);
    if (!['image', 'video'].includes(m.type)) continue;
    const analyse = lireAnalyseIA(P, m), debut = Math.max(0, p.entree || 0), fin = Math.min(m.duree || 0, p.sortie ?? m.duree ?? 0);
    const moment = analyse?.moments?.find((x) => Number.isFinite(x.debut) && x.debut >= debut && x.debut < fin);
    const instants = m.type === 'image' ? [0] : [moment?.debut ?? debut + (fin - debut) * 0.32, debut + (fin - debut) * 0.72];
    const mots = lireMots(P, m) || [];
    for (const instant of instants) {
      const t = Math.max(0, Math.round(instant * 100) / 100), cle = m.id + '/' + t;
      if (vus.has(cle)) continue;
      vus.add(cle);
      sources.push({media: m.id, nom: m.nom, t, chemin: fs.existsSync(m.chemin) ? m.chemin : fichierLecture(P, m),
        secours: fichierLecture(P, m), resume: court(analyse?.resume, 350), paroles: court(texteDesMots(mots.filter((w) => w.d >= t - 3 && w.d <= t + 6)), 320)});
    }
  }
  return sources;
}
async function sourcesDuFilm(P, cible, nouveaux) {
  if (!cible.video) {
    const s = P.d.sequences.find((v) => v.id === cible.sequence);
    const d = s.id === P.d.sequence ? P.d : s;
    const plans = [...(d.montage || []), ...(d.superpositions || [])];
    if (nouveaux.length) plans.push(...nouveaux.map((media) => ({media})));
    return {titre: P.d.sequences.length > 1 ? s.nom : P.d.titre, sources: repartir(rushesVisuels(P, plans, true), 10)};
  }
  const video = cible.video, chemin = path.join(P.racine, 'vidéos', video);
  const livree = videoLivreeParNom(P, video);
  const {out} = await lancer(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', chemin], {dureeMax: 30000});
  const duree = Number(out.toString()) || 0;
  const images = [.08, .27, .47, .68, .87].map((s) => ({nom: video, chemin, t: Math.floor(duree * s * 100) / 100}));
  return {titre: livree?.titre || lireJson(chemin.slice(0, -4) + '.json')?.sequence?.nom || P.d.titre,
    sources: [...repartir(rushesVisuels(P, livree?.coupes || [], false), 5), ...images]};
}

const filtreImage = "scale=w='min(iw,1600)':h='min(ih,1600)':force_original_aspect_ratio=decrease,setsar=1";
async function extraireImage(f, t, sortie) {
  await ffmpeg(['-y', '-threads', '2', ...(t ? ['-ss', String(t)] : []), '-i', f, '-map', '0:v:0', '-frames:v', '1', '-an', '-vf', filtreImage, '-q:v', '2', sortie], {silenceMax: 45000});
  if (!fs.statSync(sortie, {throwIfNoEntry: false})?.size) throw new Error('Image illisible.');
}
function jpegRecu(data, max) {
  const prefixe = 'data:image/jpeg;base64,';
  if (typeof data !== 'string' || !data.startsWith(prefixe) || data.length > max * 4 / 3 + 32) throw new Error('Image JPEG manquante ou trop grande.');
  const octets = Buffer.from(data.slice(prefixe.length), 'base64');
  if (octets.length < 20 || octets.readUInt16BE(0) !== 0xffd8 || octets.readUInt16BE(octets.length - 2) !== 0xffd9) throw new Error('Image JPEG incomplète.');
  return octets;
}

function photosDeLAgent(P, cible, photos) {
  if (!Array.isArray(photos) || !photos.length || photos.length > 10) throw new Error('Choisis de une à dix images du projet.');
  return photos.map((photo) => {
    const t = photo?.temps ?? 0;
    if (!Number.isFinite(t) || t < 0) throw new Error('Le temps de la photo doit être positif ou nul.');
    if (photo && !photo.media && cible.video) return {nom: cible.video, chemin: path.join(P.racine, 'vidéos', cible.video), t};
    const m = P.media(photo?.media);
    if (!m || !['image', 'video'].includes(m.type)) throw new Error('Choisis un média visuel du projet avec lister_medias.');
    if (m.type === 'image' ? t !== 0 : m.duree > 0 && t >= m.duree) throw new Error('Ce temps se trouve en dehors du rush.');
    return {nom: m.nom, media: m.id, chemin: fs.existsSync(m.chemin) ? m.chemin : fichierLecture(P, m), secours: fichierLecture(P, m), t};
  });
}
async function preparerImages(P, cible, espace, dossier, lecture, references, nouveaux, agent) {
  const {titre, sources} = agent?.propositions ? {titre: P.d.titre, sources: photosDeLAgent(P, cible, agent.photos)} : await sourcesDuFilm(P, cible, nouveaux);
  const assets = {};
  for (const s of sources) {
    const id = 'F' + (Object.keys(assets).length + 1), nom = id + '.jpg', dest = path.join(dossier, nom);
    try { await extraireImage(s.chemin, s.t, dest); } catch {
      try {
        if (!s.secours || s.secours === s.chemin) throw new Error();
        await extraireImage(s.secours, s.t, dest);
      } catch {
        if (agent?.propositions) throw new Error('Image illisible au temps demandé pour ' + id + '.');
        continue;
      }
    }
    fs.copyFileSync(dest, path.join(lecture, nom));
    assets[id] = {fichier: nom, nom: s.nom, media: s.media, t: s.t, resume: s.resume, paroles: s.paroles};
  }
  if (!Object.keys(assets).length) throw new Error('Ajoute un rush vidéo ou une photo lisible pour composer une miniature.');
  const logo = cheminLogo(espace);
  if (logo && fs.existsSync(logo)) {
    const fichier = 'logo' + path.extname(logo).toLowerCase();
    fs.copyFileSync(logo, path.join(dossier, fichier));
    fs.copyFileSync(logo, path.join(lecture, fichier));
    assets.logo = {fichier, nom: 'Logo fourni par ' + espace.nom};
  }
  for (const [i, image] of references.entries()) fs.writeFileSync(path.join(lecture, 'reference-' + (i + 1) + '.jpg'), jpegRecu(image, 1200000));
  for (const [i, id] of (agent?.references || []).entries()) {
    const m = P.media(id);
    if (m?.type !== 'image') throw new Error('Chaque référence doit être une photo importée dans le projet.');
    await extraireImage(fichierLecture(P, m), 0, path.join(lecture, 'reference-' + (i + references.length + 1) + '.jpg'));
  }
  return {titre, assets};
}

/** Une recette ne peut citer que les photos que Dérush a réellement extraites, ou le logo fourni. */
export function validerMiniatures(r, assets, avecDecor) {
  if (!Array.isArray(r?.propositions) || r.propositions.length < 2 || r.propositions.length > 3) throw new Error('L’IA doit rendre deux ou trois compositions.');
  return r.propositions.map((p) => {
    if (!p || !Array.isArray(p.calques) || !p.calques.length || p.calques.length > 16) throw new Error('La composition de l’IA est illisible.');
    const calques = p.calques.map((c) => {
      if (!c || ![c.x, c.y, c.l, c.h].every(Number.isFinite) || c.x < 0 || c.y < 0 || c.l <= 0 || c.h <= 0 || c.x + c.l > 100.01 || c.y + c.h > 100.01) throw new Error('L’IA a placé un calque en dehors de la miniature.');
      const cadre = {type: c.type, x: c.x, y: c.y, l: c.l, h: c.h};
      if (c.type === 'image' && Object.hasOwn(assets, c.source)) return {...cadre, source: c.source, foyer_x: nombre(c.foyer_x, 0, 100, 50), foyer_y: nombre(c.foyer_y, 0, 100, 50),
        arrondi: c.source === 'logo' ? 0 : nombre(c.arrondi, 0, 50, 0)};
      if (c.type === 'aplat') return {...cadre, couleur: couleur(c.couleur, '#171717'), opacite: nombre(c.opacite, 0, 1, 1),
        vers: couleur(c.vers, null), opacite_fin: nombre(c.opacite_fin, 0, 1, 1), vertical: c.vertical === true};
      if (c.type === 'texte' && court(c.texte, 120)) return {...cadre, texte: court(c.texte, 120), couleur: couleur(c.couleur, '#ffffff'),
        police: /^[\p{L}\d -]{1,60}$/u.test(c.police || '') ? c.police : 'Archivo Black', taille: nombre(c.taille, 3, 32, 12),
        graisse: nombre(c.graisse, 100, 900, null), ombre: couleur(c.ombre, null),
        alignement: ['centre', 'droite'].includes(c.alignement) ? c.alignement : 'gauche', contour: couleur(c.contour, null)};
      throw new Error('L’IA a demandé une image ou un calque inconnu.');
    });
    if (!calques.some((c) => c.type === 'image' && /^F\d+$/.test(c.source))) throw new Error('Chaque miniature doit montrer une vraie image de la vidéo.');
    return {nom: court(p.nom, 70) || 'Miniature', fond: couleur(p.fond, '#161719'), accent: couleur(p.accent, '#faf6e9'),
      decor: avecDecor && Object.hasOwn(DECORS, p.decor) ? p.decor : null, calques};
  });
}

const CONSIGNE = `Lis brief.json et regarde les JPEG F1.jpg, F2.jpg… avant de choisir les images. Les références éventuelles servent uniquement à comprendre la direction artistique.
Pour dessiner un dégradé en code, un aplat peut indiquer sa couleur "vers", son "opacite_fin" (0 à 1) et "vertical":true pour un dégradé du haut vers le bas. Une photo peut recevoir "arrondi" (0 à 50 % du petit côté). Un texte peut préciser sa "graisse" (100 à 900) et la couleur hexadécimale de son "ombre".
Écris reponse.json avec deux ou trois propositions vraiment différentes, ancrées dans ce que tu as vu ou entendu. En mode personnel, décline la même charte. En mode libre, choisis la DA. Compose chacune en code déclaratif avec les calques ci-dessous, dans leur ordre de dessin. Pense le cadrage, l’espace négatif, le contraste et la lisibilité à 160 px de large. Évite de recouvrir le sujet, les yeux ou le plat. Une accroche courte est facultative.
Exemple de structure : {"propositions":[{"nom":"Nom de la piste","fond":"#222322","accent":"#f5dfb8","decor":null,"calques":[{"type":"image","source":"F1","x":42,"y":0,"l":58,"h":100,"foyer_x":50,"foyer_y":45},{"type":"texte","texte":"La première table","police":"Archivo Black","taille":12,"couleur":"#ffffff","alignement":"gauche","x":4,"y":14,"l":35,"h":70}]}]}.
Les positions et les dimensions sont des pourcentages du cadre (0 à 100). Un calque doit rester entièrement dans le cadre. Un calque image recadre la photo autour de foyer_x et foyer_y (pourcentages dans la source). Le calque image "logo" conserve le logo entier si le brief le fournit. Un "aplat" reçoit une couleur hexadécimale et une opacite entre 0 et 1. Le texte accepte les sauts de ligne, un alignement gauche/centre/droite et un contour hexadécimal facultatif. Sa taille est un pourcentage du petit côté. Polices livrées : Archivo Black, Anton, Bebas Neue, Montserrat, Playfair Display, Permanent Marker, Geist Mono. Une police locale de la charte peut aussi être nommée. Utilise seulement les identifiants fournis. Le décor éventuel est toujours au fond, avant tous les calques. Laisse-lui une zone visible si tu le demandes.`;

async function dessinerDecor(proposition, dossier, format) {
  const etats = await etatIA(), codex = etats.codex;
  const compte = codex?.compte?.id || compteActif('codex').id;
  const nom = 'decor.png';
  await dessiner({decorationMiniature: true, description: DECORS[proposition.decor] + ' dans les couleurs ' + proposition.fond + ' et ' + proposition.accent,
    transparent: false, format: {paysage: 'large', portrait: 'vertical', carre: 'carre'}[format], anime: null, variantes: 1, refs: [], sortie: path.join(dossier, nom)},
  {codex: codex?.ok && codex.chemin, modele: lireReglages().hollywood_graphiste_modele, env: {...envIA([], false), ...envCompte('codex', compte)}, home: maisonCodex(compte)});
  return nom;
}

/** Un second regard sur les pixels obtenus. Le contrôleur ne reçoit que le décor brut. */
async function verifierDecor(fichier, moteur) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-verifier-decor-')), cle = 'controle-decor/' + randomUUID();
  try {
    fs.copyFileSync(fichier, path.join(dossier, 'decor.png'));
    return await new Promise((ok) => lancerConseil({cle, dossier, moteur, moteurImpose: true, qualite: 'rapide',
      systeme: 'Tu contrôles une image décorative de fond pour une miniature. Sois prudent en cas de doute. Réponds en français.',
      consigne: 'Ouvre decor.png et examine ses pixels, y compris les détails en bordure. Écris dans reponse.json cinq booléens. « examine » indique si tu as vu l’image. Pour « visage_ou_personne », « logo_ou_marque » et « texte_ou_filigrane », mets true dès que tu aperçois ou soupçonnes cet élément, même une silhouette, une inscription illisible ou un emballage marqué. « decor_seul » indique si l’image peut servir de simple fond. Un paysage vide ou une illustration culinaire est permis. Si tu ne peux pas voir l’image, mets examine à false.',
      valider: (r) => r.examine === true && r.visage_ou_personne === false && r.logo_ou_marque === false && r.texte_ou_filigrane === false && r.decor_seul === true,
      surFin: (err, conforme) => ok(!err && conforme === true)}));
  } finally {
    oublierConseil(cle);
    try { fs.rmSync(dossier, {recursive: true, force: true}); } catch { /* le contrôleur vient de fermer le fichier */ }
  }
}

export function proposerMiniatures(P, cible, o, nouveaux = [], agent = null) {
  const {D, espace} = verifierContexte(P, cible, o.contexte);
  if (travailActif(travaux.get(D))) return;
  if (!Object.hasOwn(FORMATS, o.format) || !['libre', 'personnelle'].includes(o.mode)) throw new Error('Choisis le format et la direction artistique.');
  const personnelle = o.mode === 'personnelle', direction = personnelle ? court(o.direction, 4000) : '';
  const refs = personnelle && Array.isArray(o.references) ? o.references : [];
  const nbRefs = refs.length + (agent?.references?.length || 0);
  if (nbRefs > 3) throw new Error('Choisis trois références au plus.');
  if (personnelle && !direction && !nbRefs && !espace.marque?.couleurs?.length && !espace.marque?.polices?.length) throw new Error('Colle ta charte ou ajoute une miniature de référence.');
  if (o.memoriser && personnelle && espace.type !== 'neutre') changerEspace(espace.id, {marque: {miniatures: direction}});
  const lot = randomUUID(), dossier = path.join(D, lot), cle = 'miniatures/' + lot;
  fs.mkdirSync(dossier, {recursive: true});
  const lecture = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-miniatures-'));
  const t = {etape: 'Dérush prépare les images de la vidéo.', cle, lot};
  travaux.set(D, t);
  const finir = (e) => {
    oublierConseil(cle);
    if (e) t.erreur = e.message;
    else travaux.delete(D);
    for (const temporaire of e ? [lecture, dossier] : [lecture]) {
      try { fs.rmSync(temporaire, {recursive: true, force: true}); } catch { /* un fichier encore ouvert sous Windows */ }
    }
    t.apres?.();
  };
  (async () => {
    const {titre, assets} = await preparerImages(P, cible, espace, dossier, lecture, refs, nouveaux, agent);
    verifierContexte(P, cible, o.contexte);
    const format = o.format, avecDecor = o.avec_decor === true;
    const garder = async (r) => {
      const variantes = validerMiniatures(r, assets, avecDecor);
      const avec = variantes.find((v) => v.decor);
      let decor = null, avis = '';
      if (avec) {
        t.etape = 'ChatGPT dessine le décor.';
        try {
          const fichier = await dessinerDecor(avec, dossier, format);
          t.etape = 'L’IA vérifie le décor avant de le proposer.';
          if (await verifierDecor(path.join(dossier, fichier), etatConseil(cle)?.moteur || o.moteur)) decor = fichier;
          else {
            avis = 'Le décor illustré n’a pas passé le contrôle visuel. Les miniatures gardent leur fond en couleur.';
            fs.rmSync(path.join(dossier, fichier), {force: true});
          }
        }
        catch { avis = 'Le décor illustré est indisponible. Les compositions utilisent leur fond en couleur.'; }
        for (const v of variantes) if (v.decor !== avec.decor || !decor) v.decor = null;
      }
      verifierContexte(P, cible, o.contexte);
      const avant = lireJson(path.join(D, 'propositions.json'));
      const resultat = {lot, espace: espace.id, format, dimensions: FORMATS[format], mode: o.mode, variantes, assets, decor, avis};
      ecrireJson(path.join(D, 'propositions.json'), resultat);
      if (!cible.video && (nouveaux.length || agent)) propositionsApresImport.set(P, {lot, sequence: cible.sequence, espace: espace.id, nombre: variantes.length});
      if (avant?.lot && /^[\da-f-]{36}$/.test(avant.lot) && avant.lot !== lot) {
        try { fs.rmSync(path.join(D, avant.lot), {recursive: true, force: true}); } catch { /* l’ancienne image est peut-être encore affichée */ }
      }
      return {nombre: variantes.length};
    };
    if (agent?.propositions) {
      await garder({propositions: agent.propositions});
      finir();
    } else {
      const brief = {titre, objectif: P.d.brief?.objectif, public: P.d.brief?.public, format, dimensions: FORMATS[format], mode: o.mode,
        direction, souhait: court(o.souhait, 900), references: Array.from({length: nbRefs}, (_, i) => 'reference-' + (i + 1) + '.jpg'), images: assets,
        marque: personnelle && espace.type !== 'neutre' ? {couleurs: espace.marque.couleurs, polices: espace.marque.polices, interdits: espace.marque.interdits} : null,
        decors_permis: avecDecor ? Object.keys(DECORS) : []};
      ecrireJson(path.join(lecture, 'brief.json'), brief);
      t.etape = 'L’IA choisit les images et compose les miniatures.';
      lancerConseil({cle, dossier: lecture, moteur: o.moteur, moteurImpose: true, systeme: 'Tu conçois des miniatures en français. ' + REGLES_MINIATURE,
        consigne: CONSIGNE, valider: garder, surFin: finir});
    }
  })().catch(finir);
  return lot;
}

function lotCourant(P, cible, lot) {
  const D = verifierCible(P, cible), fiche = lireJson(path.join(D, 'propositions.json'));
  if (!fiche || !/^[\da-f-]{36}$/.test(lot) || fiche.lot !== lot || fiche.espace !== espaceDuProjet(P).id) throw new Error('Les propositions ont changé. Rouvre les miniatures.');
  return {dossier: path.join(D, lot), fiche};
}
export function imageMiniature(P, cible, lot, id) {
  if (id === 'choisie') {
    verifierCible(P, cible);
    if (!choixCouverture(P, cible)) throw new Error('Choisis d’abord une miniature.');
    return fichierChoisi(P, cible);
  }
  const {dossier, fiche} = lotCourant(P, cible, lot);
  const nom = id === 'decor' ? fiche.decor : fiche.assets?.[id]?.fichier;
  if (!/^(F\d+\.jpg|logo\.(?:png|jpe?g|webp|svg)|decor\.png)$/i.test(nom ?? '')) throw new Error('Image inconnue.');
  return path.join(dossier, nom);
}
export async function choisirMiniature(P, cible, o) {
  verifierContexte(P, cible, o.contexte);
  const {dossier, fiche} = lotCourant(P, cible, o.lot), n = o.indice;
  if (!Number.isInteger(n) || !fiche.variantes[n]) throw new Error('Choisis une proposition.');
  const fichier = path.join(dossier, 'choix-' + randomUUID() + '.jpg');
  try {
    fs.writeFileSync(fichier, jpegRecu(o.image, 4500000));
    const {out} = await lancer(FFPROBE, ['-v', 'error', '-f', 'mjpeg', '-i', fichier, '-show_entries', 'stream=width,height', '-of', 'json']);
    const v = JSON.parse(out).streams?.[0];
    if (v?.width !== fiche.dimensions[0] || v?.height !== fiche.dimensions[1]) throw new Error('Les dimensions du JPEG ont changé. Rouvre la miniature.');
    lotCourant(P, cible, o.lot);
    const textes = fiche.variantes[n].calques.filter((c) => c.type === 'texte').map((c, i) => typeof o.textes?.[i] === 'string' ? o.textes[i].slice(0, 120) : c.texte);
    const choix = {source: 'miniature', instant_s: null, nom_image: fiche.variantes[n].nom, choisie_le: new Date().toISOString(), lot: o.lot, indice: n, textes,
      espace: fiche.espace, avec_decor: !!fiche.variantes[n].decor && o.avec_decor === true};
    poserCouverture(P, cible, fichier, choix);
    return choix;
  } finally { fs.rmSync(fichier, {force: true}); }
}
