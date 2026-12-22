// Dérush — les essais de l'interface « plusieurs vidéos dans une timeline » (public/sequences.js et son branchement dans
// public/app.js), pour qui modifie Dérush :
//   node outils/essai-sequences-interface.mjs [dossier où créer le dossier d'essai]
// 1. Les petites aides de public/sequences.js, sans page : durées, tailles, la forme d'un format, l'ordre après un glissé,
//    ce que « Créer toutes les vidéos » va faire, ce que disent les boutons sous les vidéos de l'IA.
// 2. L'interface pour de vrai, dans Chrome sans fenêtre (sautée si Chrome manque ; DERUSH_CHROME=<programme> pour en
//    donner un ; sautée aussi sans FFmpeg) : le vrai serveur de Dérush, dans ce processus, sur un dossier de Dérush, une
//    bibliothèque, un dossier personnel et un faux Google Drive jetables (DERUSH_SUPPORT, DERUSH_BIBLIOTHEQUE, HOME,
//    DERUSH_DRIVE). Les rushes sont de petites vidéos faites par FFmpeg ; trois vidéos « livrées par l'IA » sont écrites
//    dans le projet comme lib/claude.mjs les range. Aucune IA n'est lancée (lib/ia.mjs est remplacé par un crochet de
//    chargement, et la page coupe l'envoi à l'IA) ; « Créer toutes les vidéos » passe par un faux moteur de rendu qui
//    fabrique chaque vidéo avec FFmpeg (rien n'est téléchargé : l'essai s'arrête si ce faux moteur n'est pas reconnu) ;
//    la place libre sur le disque est lue pour de faux (FAUX_PLACE, 50 Go par défaut).
//    DERUSH_ESSAI_CAPTURES=<dossier> y garde une capture de chaque écran.
// Le dossier d'essai est effacé à la fin, sauf en cas d'échec.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {register} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Chrome garde le vrai dossier personnel (sur Mac, sans lui il ne charge aucune page) ; son profil, lui, est à part
const MAISON_REELLE = os.homedir();
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const T = fs.mkdtempSync(path.join(fs.realpathSync(parent), 'derush-essai-sequences-interface-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const SUPPORT = path.join(T, 'support');
const BIBLIO = path.join(T, 'bibliotheque');
const MAISON = path.join(T, 'maison');
const TMP = path.join(T, 'tmp');
const DRIVE = path.join(T, 'compte', 'Mon Drive');
for (const d of [SUPPORT, BIBLIO, MAISON, TMP, DRIVE, path.join(T, 'sons')]) fs.mkdirSync(d, {recursive: true});
process.env.DERUSH_SUPPORT = SUPPORT; // « = », jamais « ??= »
process.env.DERUSH_BIBLIOTHEQUE = BIBLIO;
process.env.DERUSH_DRIVE = DRIVE; // jamais le Drive de l'ordinateur
process.env.DERUSH_SONS = path.join(T, 'sons');
process.env.DERUSH_SANS_MAJ = '1';
process.env.DERUSH_SANS_NAVIGATEUR = '1';
process.env.DERUSH_TREG_BASE = 'http://127.0.0.1:9';
process.env.HOME = MAISON;
process.env.USERPROFILE = MAISON;
process.env.TMPDIR = TMP;
process.env.TEMP = TMP;
process.env.TMP = TMP;
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];

let bons = 0;
let total = 0;
function essai(quoi, vrai, detail = '') {
  total++;
  if (vrai) bons++;
  console.log(`${vrai ? '  ✓' : '  ✗'} ${quoi}${vrai || detail === '' ? '' : ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)?.slice(0, 700)}`}`);
}
const titre = (t) => console.log(`\n${t}`);
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const json = (x) => JSON.stringify(x);

// ——— 1. les petites aides, sans page ———
const SQ = await import(pathToFileURL(path.join(D, 'public', 'sequences.js')).href);
const {monteurActif} = await import(pathToFileURL(path.join(D, 'public', 'direction.js')).href);
const modeleDelegue = {id: 'gpt-test', nom: 'GPT test', entrees: ['image', 'audio']};
const delegation = {ia: {choisi: 'claude'}, modeles_ia: {codex: [modeleDelegue]},
  en_cours: {moteur: 'codex', modele: 'gpt-test', qualite: 'max', effort: 'xhigh'}};
essai('un montage délégué montre le modèle et la réflexion effectifs', monteurActif(delegation).modele === 'GPT test' &&
  monteurActif(delegation).niveau === 'Très haute' && monteurActif(delegation).ecoute);
delegation.en_cours.effort = 'ultra';
essai('Ultra est distinct du mode persistant et ne change pas le choix habituel', monteurActif(delegation).niveau === 'Ultra' &&
  delegation.ia.choisi === 'claude' && !monteurActif({ia: delegation.ia}));
titre('Les petites aides de public/sequences.js');
essai('la durée d’un onglet : « 0:09 », « 1:05 », « 1:02:03 », « 0:01 » pour un plan très court, rien pour une vidéo vide',
  SQ.dureeOnglet(9) === '0:09' && SQ.dureeOnglet(65.4) === '1:05' && SQ.dureeOnglet(3723) === '1:02:03' && SQ.dureeOnglet(0.4) === '0:01' && SQ.dureeOnglet(0) === '' && SQ.dureeOnglet(null) === '',
  [9, 65.4, 3723, 0.4, 0].map(SQ.dureeOnglet));
essai('les durées et les tailles en clair, comme le serveur : « 18 s », « 1 min 05 », « 1 h 02 », « 1,5 Ko », « 17,4 Mo »',
  SQ.dureeTexte(18) === '18 s' && SQ.dureeTexte(65) === '1 min 05' && SQ.dureeTexte(3720) === '1 h 02' && SQ.tailleLisible(1500) === '1,5 Ko' && SQ.tailleLisible(17.4e6) === '17,4 Mo');
essai('la petite forme d’un format : 9:16 debout, 16:9 couché, 1:1 carré',
  json(SQ.formeOnglet(1080, 1920)) === json({l: 7, h: 13}) && json(SQ.formeOnglet(1920, 1080)) === json({l: 13, h: 7}) && json(SQ.formeOnglet(1080, 1080)) === json({l: 13, h: 13}));
essai('l’ordre après un glissé : « a » posé en dernier, « c » posé en premier ; un id inconnu ne change rien',
  json(SQ.ordreApres(['a', 'b', 'c'], 'a', 2)) === json(['b', 'c', 'a']) && json(SQ.ordreApres(['a', 'b', 'c'], 'c', 0)) === json(['c', 'a', 'b']) && json(SQ.ordreApres(['a', 'b'], 'z', 0)) === json(['a', 'b'])
  && SQ.placeDepot([100, 200, 300], 250) === 2 && SQ.placeDepot([100, 200, 300], 50) === 0);
essai('des noms entre guillemets : un, deux, et « et 2 autres » au-delà de trois',
  SQ.listeNoms(['A']) === '« A »' && SQ.listeNoms(['A', 'B']) === '« A » et « B »' && SQ.listeNoms(['A', 'B', 'C', 'D', 'E']) === '« A », « B », « C » et 2 autres');
const sup = SQ.phraseSuppression({plans: 4, effets: 2});
essai('supprimer : ce que la vidéo emporte, et que les médias restent ; une vidéo vide le dit',
  sup.startsWith('Ce qu’elle contient quitte le projet : 4 plans et 2 effets ou titres.') && sup.includes('Tes médias restent') && SQ.phraseSuppression({}).startsWith('Elle est vide.'), sup);
const plan = {a_rendre: 2, vides: ['Brouillon'], duree_s: 18, taille_lisible: 'environ 17,4 Mo', place: {ok: true, texte: null, libre_lisible: '8,9 Go'}};
const R1 = SQ.resumePlan(plan);
essai('« Créer toutes les vidéos » : combien, combien de temps, combien de place, la vidéo vide laissée de côté, le bouton',
  R1.total === '2 vidéos à créer · 18 s en tout · environ 17,4 Mo' && R1.vides === 'La vidéo vide « Brouillon » est laissée de côté.' && R1.bouton === 'Créer les 2 vidéos' && R1.ok
  && R1.place.texte === 'Il reste 8,9 Go sur le disque du projet.' && R1.place.classe === 'ok', R1);
const R2 = SQ.resumePlan({...plan, place: {ok: false, texte: 'Il ne reste que 0,7 Go sur ton disque…'}});
const R3 = SQ.resumePlan({a_rendre: 0, vides: ['A', 'B'], duree_s: 0, place: {ok: true}});
essai('… un disque presque plein : le texte du serveur, et le bouton grisé ; rien à créer : grisé aussi',
  R2.ok === false && R2.place.classe === 'refus' && R2.place.texte.startsWith('Il ne reste que') && R3.ok === false && R3.bouton === 'Rien à créer' && R3.vides === 'Les vidéos vides « A » et « B » sont laissées de côté.');
const L = (x, o) => SQ.libelleVideoIA(x, o);
essai('sous une vidéo de l’IA : « Mettre dans ma timeline » (« Vers ma timeline » dans un lot), plan par plan ou comme un seul plan',
  L({timeline: 'plans'}).bouton === 'Mettre dans ma timeline' && L({timeline: 'plans'}).court === 'Vers ma timeline' && L({timeline: 'plans'}).sous === 'plan par plan, à retoucher' && L({timeline: 'fichier'}).sous === 'comme un seul plan (le fichier)');
essai('… déjà dans la timeline : « Ouvrir « son nom d’aujourd’hui » », ou « Dans ta timeline » si elle est ouverte ; supprimée depuis : de nouveau « Mettre »',
  L({dans_timeline: {id: 'V3', nom: 'X'}}, {noms: {V3: 'Y', V1: 'Z'}, ouverte: 'V1'}).bouton === 'Ouvrir « Y »' && L({dans_timeline: {id: 'V3', nom: 'X'}}, {noms: {V3: 'Y'}, ouverte: 'V3'}).quoi === 'ici'
  && L({dans_timeline: {id: 'V3', nom: 'X'}, timeline: 'plans'}, {noms: {V1: 'Z'}, ouverte: 'V1'}).quoi === 'mettre');
const lot = (n, dedans) => ({videos: Array.from({length: n}, (_, k) => ({rang: k, dans_timeline: k < dedans ? {id: `V${k + 2}`} : null}))});
essai('au-dessus d’un lot : « Mettre les 3 vidéos… », « …les 2 autres… », « …l’autre… », puis « Les 3 sont dans ta timeline »',
  SQ.libelleLotIA(lot(3, 0)).bouton === 'Mettre les 3 vidéos dans ma timeline' && SQ.libelleLotIA(lot(3, 1)).bouton === 'Mettre les 2 autres dans ma timeline'
  && SQ.libelleLotIA(lot(3, 2)).bouton === 'Mettre l’autre dans ma timeline' && SQ.libelleLotIA(lot(3, 3)).quoi === 'ici' && SQ.libelleLotIA(lot(3, 3)).bouton === 'Les 3 sont dans ta timeline');
const ph1 = SQ.phraseApresIA({faites: [{nom: 'Le matin', mode: 'plans', deja: false}]});
const ph2 = SQ.phraseApresIA({faites: [{nom: 'A', mode: 'plans', deja: true}, {nom: 'B', mode: 'plans'}, {nom: 'C', mode: 'fichier'}]});
essai('la note après : une vidéo (plan par plan), plusieurs (combien de nouvelles, laquelle est ouverte)',
  ph1 === '« Le matin » est dans ta timeline, plan par plan : retouche-la comme tu veux.' && ph2 === '3 vidéos dans ta timeline (2 nouvelles, 1 déjà là) : « A », « B » et « C ». « A » est ouverte.', [ph1, ph2]);
const E = SQ.etatRendus([{t: {etat: 'fini'}}, {t: {etat: 'en cours', progression: 0.5}}, {t: null}]);
essai('le suivi de « Créer toutes les vidéos » : finies, en cours, et le titre de la fin',
  E.total === 3 && E.finies === 1 && !E.fini && Math.abs(E.progression - 0.5) < 1e-9 && SQ.titreRendus({total: 2, finies: 2}) === 'Tes deux vidéos sont prêtes'
  && SQ.titreRendus({total: 3, finies: 2}) === '2 vidéos sur 3 sont prêtes' && SQ.etatRendus([{t: {etat: 'erreur'}}, {t: {etat: 'inconnu'}}]).fini, E);

// ——— 2. l'interface pour de vrai ———
const CHROME = process.env.DERUSH_CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((c) => fs.existsSync(c));
const CAPTURES = process.env.DERUSH_ESSAI_CAPTURES ? path.resolve(process.env.DERUSH_ESSAI_CAPTURES) : null;
const FF = process.env.DERUSH_FFMPEG || 'ffmpeg';
const ffOk = spawnSync(FF, ['-version']).status === 0;
let serveur = null;
let chrome = null;
const tombes = [];
if (!CHROME || !ffOk) {
  titre(`L’interface dans Chrome : sautée (${!CHROME ? 'Chrome introuvable ; DERUSH_CHROME=<programme> pour en donner un' : 'FFmpeg introuvable'})`);
} else {
  process.on('unhandledRejection', (e) => tombes.push(e));
  process.on('uncaughtException', (e) => tombes.push(e));
  const journalServeur = [];
  console.error = (...a) => { journalServeur.push(a.map((x) => String(x?.message ?? x)).join(' ')); };
  try {
    const ff = (args) => { const r = spawnSync(FF, ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(`FFmpeg : ${r.stderr?.toString().slice(-300)}`); };
    const video = (f, l, h, d, src = 'testsrc2') => { ff(['-f', 'lavfi', '-i', `${src}=size=${l}x${h}:rate=30:duration=${d}`, '-f', 'lavfi', '-i', `sine=frequency=330:duration=${d}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f]); return f; };
    const RUSHES = path.join(T, 'rushes');
    fs.mkdirSync(RUSHES, {recursive: true});
    const rushes = [video(path.join(RUSHES, 'vendredi-matin.mp4'), 360, 640, 4), video(path.join(RUSHES, 'vendredi-temple.mp4'), 360, 640, 5, 'smptebars'), video(path.join(RUSHES, 'vendredi-soir.mp4'), 640, 360, 4, 'rgbtestsrc')];

    // — les crochets : lib/ia.mjs (aucune IA lancée) et la place sur le disque (lue pour de faux) —
    const B = path.join(T, 'bouchons');
    fs.mkdirSync(B, {recursive: true});
    const FAUX = path.join(B, 'faux-claude.mjs');
    fs.writeFileSync(FAUX, 'process.exit(1); // jamais lancé : l’essai ne parle à aucune IA\n');
    const vrai = (f) => `${pathToFileURL(path.join(D, 'lib', f)).href}?vrai`;
    fs.writeFileSync(path.join(B, 'faux-ia.mjs'), `export * from '${vrai('ia.mjs')}';
export async function etatIA() {
  return {claude: {ok: true, chemin: ${json(FAUX)}, version: '0.0.0', modeles: []}, codex: {ok: false, pourquoi: 'absent (essai)'}, gemini: {ok: false, pourquoi: 'absent (essai)'}, choisi: 'claude'};
}
export function commandeLancement(chemin) { throw new Error('essai : aucune IA ne doit être lancée (' + chemin + ')'); }
`);
    fs.writeFileSync(path.join(B, 'faux-disque.mjs'), `export * from '${vrai('disque.mjs')}';
import {verifierPlace as vraie} from '${vrai('disque.mjs')}';
export function verifierPlace(dossier, o = {}) { return vraie(dossier, {...o, lire: () => Number(process.env.FAUX_PLACE ?? 50 * 1024 ** 3)}); }
`);
    const remplaces = {[pathToFileURL(path.join(D, 'lib', 'ia.mjs')).href]: pathToFileURL(path.join(B, 'faux-ia.mjs')).href,
      [pathToFileURL(path.join(D, 'lib', 'disque.mjs')).href]: pathToFileURL(path.join(B, 'faux-disque.mjs')).href};
    fs.writeFileSync(path.join(B, 'crochets.mjs'), `const R = ${json(remplaces)};
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  return R[r.url] ? {...r, url: R[r.url], shortCircuit: true} : r;
}
`);
    register(pathToFileURL(path.join(B, 'crochets.mjs')).href);

    const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
    const {Projet} = await lib('projet.mjs');
    const {FileDAttente, FFMPEG} = await lib('outils.mjs');
    const {demarrerServeur} = await lib('serveur.mjs');
    const {changerReglages} = await lib('reglages.mjs');
    const {dossierMoteurRendu, etatRendu} = await lib('rendu.mjs');
    const Mx = await lib('medias.mjs');
    const Bi = await lib('bibliotheque.mjs');
    changerReglages({tuto_vu: true, accueil_vu: true}); // ni tutoriel ni accueil par-dessus l'éditeur

    // — le faux moteur de rendu, dans le dossier de Dérush d'essai : les paquets du kit (vides) et un remotion-cli qui
    //   fabrique la vidéo avec FFmpeg et note ce qu'il a reçu —
    const MOTEUR = dossierMoteurRendu();
    if (!MOTEUR.startsWith(SUPPORT)) throw new Error(`le moteur de rendu n’est pas dans le dossier d’essai : ${MOTEUR}`);
    const KIT = JSON.parse(fs.readFileSync(path.join(D, 'modeles', 'kit-remotion', 'package.json'), 'utf8'));
    const RENDUS = path.join(T, 'rendus.jsonl');
    fs.mkdirSync(MOTEUR, {recursive: true});
    fs.writeFileSync(path.join(MOTEUR, 'package.json'), json({name: 'derush-moteur-rendu', private: true, dependencies: KIT.dependencies}));
    for (const [nom, version] of Object.entries(KIT.dependencies)) {
      const d = path.join(MOTEUR, 'node_modules', ...nom.split('/'));
      fs.mkdirSync(d, {recursive: true});
      fs.writeFileSync(path.join(d, 'package.json'), json({name: nom, version}));
    }
    fs.writeFileSync(path.join(MOTEUR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), `import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const a = process.argv.slice(2);
if (a[0] !== 'render') process.exit(0);
const sortie = a[3];
const M = JSON.parse(fs.readFileSync(path.join(process.cwd(), '..', 'montage.json'), 'utf8'));
const {largeur, hauteur, fps} = M.sortie;
const duree = Math.max(0.5, M.sortie.duree.s);
fs.appendFileSync(${json(RENDUS)}, JSON.stringify({video: M.projet?.video?.nom ?? null, plans: M.montage.map((x) => x.id), largeur, hauteur}) + '\\n');
execFileSync(${json(FFMPEG)}, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=' + largeur + 'x' + hauteur + ':rate=' + fps + ':duration=' + duree, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=' + duree,
  '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-shortest', sortie]);
console.log('Rendered 1/1');
console.log('Encoded 1/1');
`);
    fs.writeFileSync(path.join(MOTEUR, '.navigateur-pret'), 'essai');
    // jamais d'installation pour de vrai (npm, navigateur de rendu) : sans ce faux moteur reconnu, l'essai s'arrête
    if (!etatRendu().ok) throw new Error(`le faux moteur de rendu n’est pas reconnu (rien n’est installé) : ${json(etatRendu())}`);

    // — le projet : trois rushes préparés, et trois vidéos « livrées par l'IA », rangées comme lib/claude.mjs les range —
    const ctx = {P: null, file: new FileDAttente(), app: false, natif: false,
      ouvrir(d, t) { const P = new Projet(d); if (t && !fs.existsSync(path.join(P.racine, '.derush'))) { P.d.titre = t; P.sauver(); } ctx.P = P; Bi.noterRecent(P.racine); return P; },
      projetVivant(d) { return ctx.P?.racine === path.resolve(d) ? ctx.P : null; },
      fermer() { ctx.P = null; }};
    const PROJET = path.join(BIBLIO, 'Japon');
    const P0 = ctx.ouvrir(PROJET, 'Japon');
    await Mx.ajouterMedias(P0, rushes, ctx.file);
    await ctx.file.vide();
    const VIDEOS = path.join(PROJET, 'vidéos');
    fs.mkdirSync(VIDEOS, {recursive: true});
    fs.mkdirSync(path.join(PROJET, 'claude'), {recursive: true});
    fs.mkdirSync(path.join(PROJET, 'exports', 'pack-ia'), {recursive: true});
    fs.writeFileSync(path.join(PROJET, 'exports', 'pack-ia', 'montage.json'), json({decoupe: 'libre', montage: []}));
    for (const [n, d] of [['japon-claude-v1-1-le-matin.mp4', 3], ['japon-claude-v1-2-le-temple.mp4', 3], ['japon-claude-v1-3.mp4', 2]]) video(path.join(VIDEOS, n), 360, 640, d);
    const v = (nom, titreV, extra = {}) => ({nom, titre: titreV, largeur: 1080, hauteur: 1920, fps: 30, duree: 3, controles: [{ok: true, t: 'Format 9:16'}], ...extra});
    fs.writeFileSync(path.join(PROJET, 'claude', 'etat.json'), json({
      atelier: 'exports/pack-ia', moteur: 'claude', sessions: {claude: 'session-essai'}, sequence: P0.d.sequence, sequence_nom: 'Vidéo 1',
      echanges: [{role: 'humain', texte: 'Fais-moi 3 TikToks de la journée du vendredi.', quand: '2026-11-14T15:00:00.000Z'},
        {role: 'claude', texte: 'Voici tes 3 TikToks du vendredi.', quand: '2026-11-14T15:07:00.000Z', version: 1, moteur: 'claude', duree_s: 412}],
      versions: [{n: 1, moteur: 'claude', qualite: 'max', cree_le: '2026-11-14T15:07:00.000Z', atelier: 'exports/pack-ia', videos: [
        v('japon-claude-v1-1-le-matin.mp4', 'Le matin', {coupes: [{type: 'plan', media: 'M1', entree: 0.5, sortie: 2.5, titre: 'La rue'}, {type: 'plan', media: 'M2', entree: 1, sortie: 2, titre: 'Le temple au loin'}]}),
        v('japon-claude-v1-2-le-temple.mp4', 'Le temple', {coupes: [{type: 'plan', media: 'M2', entree: 0, sortie: 3, titre: 'Le temple'}]}),
        v('japon-claude-v1-3.mp4', null, {duree: 2}),
      ]}],
    }));
    ({serveur} = await demarrerServeur(ctx, {port: 0}));
    const base = `http://127.0.0.1:${serveur.address().port}`;

    // — Chrome sans fenêtre, piloté par son protocole —
    const portLibre = () => new Promise((ok, ko) => { const s = net.createServer(); s.on('error', ko); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
    const PORT_CDP = await portLibre();
    chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(T, 'chrome')}`, '--window-size=1480,1200',
      // un faux micro, accepté sans question : pour essayer qu'une prise en cours garde la vidéo ouverte
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      `--remote-debugging-port=${PORT_CDP}`, `${base}/`], {stdio: 'ignore', env: {...process.env, HOME: MAISON_REELLE, USERPROFILE: MAISON_REELLE}});
    let ws = null;
    for (let i = 0; i < 120 && !ws; i++) {
      try { ws = (await (await fetch(`http://127.0.0.1:${PORT_CDP}/json/list`)).json()).find((x) => x.type === 'page' && x.url.startsWith(base))?.webSocketDebuggerUrl; } catch { /* Chrome démarre */ }
      if (!ws) await dormir(250);
    }
    if (!ws) throw new Error('Chrome ne répond pas');
    const sock = new WebSocket(ws);
    await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
    let num = 0;
    const attente = new Map();
    const erreursPage = [];
    sock.onmessage = (m) => {
      const j = JSON.parse(m.data);
      if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
      if (j.method === 'Runtime.exceptionThrown') erreursPage.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
      if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreursPage.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
    };
    const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++num; attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result))); sock.send(JSON.stringify({id, method, params})); });
    await cdp('Runtime.enable');
    const js = async (expr) => {
      const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true});
      if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    const jusqua = async (expr, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(`!!(${expr})`)) return true; await dormir(120); } return false; };
    // le milieu de l'élément, amené à l'écran (dans la colonne de l'IA qui défile, par exemple)
    const centre = (sel) => js(`(() => { const e = document.querySelector(${json(sel)}); if (!e) return null; e.scrollIntoView({block: 'nearest', inline: 'nearest'}); const b = e.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2}; })()`);
    const souris = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', {type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' || type === 'mouseMoved' ? (o.buttons ?? 0) : 1, clickCount: o.n ?? 1});
    /** Un vrai clic de souris au milieu de l'élément. */
    const clic = async (sel) => { const p = await centre(sel); if (!p) return false; await souris('mousePressed', p); await souris('mouseReleased', p); await dormir(80); return true; };
    const doubleClic = async (sel) => { const p = await centre(sel); if (!p) return false; for (const n of [1, 2]) { await souris('mousePressed', p, {n}); await souris('mouseReleased', p, {n}); } await dormir(120); return true; };
    const glisser = async (de, vers, pas = 14) => {
      await souris('mousePressed', de);
      for (let i = 1; i <= pas; i++) { await souris('mouseMoved', {x: de.x + ((vers.x - de.x) * i) / pas, y: de.y + ((vers.y - de.y) * i) / pas}, {buttons: 1}); await dormir(16); }
      await souris('mouseReleased', vers);
      await dormir(150);
    };
    const touche = async (key, code = key, vk = 0, mod = 0) => {
      for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', {
        type, key, code, windowsVirtualKeyCode: vk, modifiers: mod,
        ...(key === 'Enter' && type === 'keyDown' ? {text: '\r'} : {}),
      });
      await dormir(80);
    };
    const taper = (texte) => cdp('Input.insertText', {text: texte});
    const capture = async (nom) => { if (!CAPTURES) return; fs.mkdirSync(CAPTURES, {recursive: true}); const {data} = await cdp('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(CAPTURES, `${nom}.png`), Buffer.from(data, 'base64')); };
    const appels = (re) => js(`window.__appels.filter((a) => ${re}.test(a.m + ' ' + a.u)).map((a) => a.corps)`);
    const texteDe = (sel) => js(`(document.querySelector(${json(sel)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`);
    const liste = () => js('JSON.stringify(window.derush.videos.liste().map((v) => [v.id, v.nom, v.plans, v.ouverte]))').then(JSON.parse);
    const serveurVideos = () => js("window.derush.api('GET', '/api/sequences')");
    // le projet relu sur le disque, comme Dérush le rouvrira
    const disque = () => JSON.parse(fs.readFileSync(path.join(PROJET, 'derush.json'), 'utf8'));
    const contenuSurDisque = (id) => { const d = disque(); return d.sequence === id ? d.montage : d.sequences.find((s) => s.id === id)?.montage; };

    titre('Une seule vidéo : juste le « + »');
    const ouvert = await jusqua("window.derush && window.derush.projet() && window.derush.videos && document.querySelector('#b-seq-plus')", 30000);
    essai('l’éditeur s’ouvre sur le projet', ouvert, ouvert ? '' : {page: await js("location.href + ' | ' + document.body.innerText.slice(0, 300)").catch((e) => e.message), erreurs: erreursPage.slice(0, 5)});
    if (!ouvert) throw new Error('l’éditeur ne s’est pas ouvert');
    // la garde : la fenêtre « Ouvrir », les liens, une installation et tout envoi à une IA sont coupés et notés ;
    // confirm() est noté (les gestes des vidéos demandent dans la page, jamais par une boîte du navigateur)
    await js(`(() => {
      window.__appels = [];
      window.__confirm = [];
      window.confirm = (t) => { window.__confirm.push(t); return false; };
      const vrai = window.fetch.bind(window);
      const json = (j, code = 200) => new Response(JSON.stringify(j), {status: code, headers: {'content-type': 'application/json'}});
      window.fetch = async (url, opts = {}) => {
        const u = String(url);
        const m = (opts.method || 'GET').toUpperCase();
        let corps = null;
        try { corps = opts.body ? JSON.parse(opts.body) : null; } catch { corps = null; }
        window.__appels.push({m, u, corps});
        if (window.__manquants) {
          if (u === '/api/medias/introuvables') return json({medias: window.__manquants});
          if (u === '/api/choisir' && corps?.usage === 'retrouver') return json({chemins: ['/essai/jour']});
          if (u === '/api/medias/retrouver') {
            if (corps.confirmations) {
              window.__choix = corps.confirmations;
              window.__manquants = [];
              return json({retrouves: 1, restants: []});
            }
            return json({retrouves: 0, restants: window.__manquants, propositions: window.__manquants});
          }
        }
        if (u.startsWith('/api/choisir') || u.startsWith('/api/moteurs/installer')) return json({erreur: 'coupé pendant l’essai'}, 400);
        if (u.startsWith('/api/lien')) return json({ok: true});
        if (u === '/api/asso') return json({
          asso: {nom: 'Association', recit: {}, site: 'https://exemple.test'}, direct: true, reseaux: [], photos: [],
          dons: {asso: {titre: 'Soutenir', texte: 'Don libre', bouton: 'Don libre'}, projets: [{
            titre: 'Un projet', texte: 'Une collecte pour les jeunes.', objectif: 10000, jours: 15,
            bouton: 'Soutenir le projet', lien: 'https://exemple.test/collecte', images: [{src: '/marque/yabai.webp', legende: 'Groupe'}]
          }]}
        });
        if (u === '/api/asso/don') {
          await new Promise(fin => { window.__finDon = fin; });
          return json({erreur: 'Envoi simulé'}, 400);
        }
        if (m === 'POST' && /^\\/api\\/(claude\\/(demander|ajouter)|voix-off\\/questions|drive\\/chercher|conseil|publication)/.test(u)) return json({erreur: 'coupé pendant l’essai'}, 400);
        return vrai(url, opts);
      };
      return true;
    })()`);
    await jusqua('window.derush.claude() && window.derush.claude().versions && window.derush.claude().versions.length', 15000);
    await js(`window.__manquants = [{id:'M1', nom:'Plan [abcde12345].mp4', fichier:'Plan complet.mp4', chemin:'/essai/jour/Plan complet.mp4'}]; window.dispatchEvent(new Event('focus'))`);
    await jusqua("document.querySelector('[data-retrouver]')");
    await clic('[data-retrouver]');
    essai('un nom raccourci demande confirmation et laisse le choix vide', await jusqua("document.querySelector('[data-relier]:disabled')") &&
      /Plan complet/.test(await texteDe('.liens-medias')));
    await clic('.liens-medias input');
    await clic('[data-relier]');
    essai('le chemin coché est confirmé et la bande disparaît', await jusqua("window.__choix?.[0]?.chemin === '/essai/jour/Plan complet.mp4' && !document.querySelector('#medias-manquants')"));
    await js('delete window.__manquants');
    await capture('01-une-video');
    essai('pas d’onglets : la barre des vidéos est cachée, le « + Vidéo » est dans les outils de la timeline',
      await js("document.querySelector('#sequences').classList.contains('cache') && !document.querySelector('#b-seq-plus').classList.contains('cache')"));
    await js("window.derush.poserMedias(['M1', 'M2'])");
    await jusqua("window.derush.projet().montage.length === 2");
    await dormir(700);
    const V1 = await js('window.derush.videos.ouverte()');
    essai('deux plans posés dans la vidéo, enregistrés (avec la vidéo ouverte dans la requête)',
      contenuSurDisque(V1)?.length === 2 && (await appels('/PUT \\/api\\/projet/')).some((c) => c?.sequence === V1), contenuSurDisque(V1));

    titre('Impact de la vidéo active');
    await clic('#b-impact');
    essai('les deux plans ont une courbe de rythme',await jusqua("document.querySelector('.imp-barres button')",4000));
    await dormir(350);
    await capture('01-impact');
    essai('la fenêtre tient dans la largeur et les actions restent visibles',await js("document.querySelector('.imp-corps')?.scrollWidth <= document.querySelector('.imp-corps')?.clientWidth && document.querySelector('#imp-plan')?.getBoundingClientRect().bottom < innerHeight"));
    await js("(()=>{const e=document.querySelector('#imp-genre');if(e){e.value='musique';e.dispatchEvent(new Event('change',{bubbles:true}));}})()");
    essai('un clip ne demande pas de combler les silences',await jusqua("document.querySelector('#imp-voix')?.value==='libre' && document.querySelector('.imp-grille aside h4')?.textContent==='Clip et musique'",3000));
    await clic('#imp-retenir');
    essai('le profil est retenu pour cette vidéo',await jusqua("document.querySelector('#imp-info')?.textContent.includes('Choix retenus')",3000));
    await clic('[data-imp-onglet=reactions]');
    essai('les prises ont une vue dédiée',await jusqua("document.querySelector('.imp-corps h4')?.textContent.includes('Voix à retrouver')",2000));
    await clic('[data-imp-onglet=tendances]');
    essai('le sujet est vide et la recherche reste au repos',await js("document.querySelector('#imp-sujet')?.value==='' && !document.querySelector('#imp-arreter')"));
    await capture('01-tendances');
    await clic('[data-imp-onglet=versions]');
    essai('les deux derniers exports sont lisibles côte à côte',await jusqua("document.querySelectorAll('.imp-version video').length===2 && Array.from(document.querySelectorAll('.imp-version video')).every(v=>v.readyState>=1)",5000));
    await js("(()=>{const a=document.querySelector('[data-imp-version=A]'),b=document.querySelector('[data-imp-version=B]');if(!a||!b)return;a.value=b.value;a.dispatchEvent(new Event('change',{bubbles:true}));})()");
    essai('choisir le même export inverse les deux lecteurs',await js("document.querySelector('[data-imp-version=A]')?.value!==document.querySelector('[data-imp-version=B]')?.value"));
    await clic('[data-imp-mesure="A"]');
    essai('les mesures du premier export se font localement sans conseiller',await jusqua("document.querySelector('.imp-version .imp-mesures') && document.querySelector('#imp-info')?.textContent.includes('enregistrées')",25000));
    await js("document.querySelector('.imp-version video')?.play().catch(()=>{})");
    await js("document.querySelectorAll('.imp-version video')[1]?.play().catch(()=>{})");
    essai('écouter le second lecteur interrompt le premier',await jusqua("document.querySelectorAll('.imp-version video').length===2 && document.querySelectorAll('.imp-version video')[0].paused && !document.querySelectorAll('.imp-version video')[1].paused",1500));
    await capture('01-versions');
    await clic('#imp-fermer');
    await clic('#b-impact');
    essai('la réouverture reprend le rythme de cette vidéo',await jusqua("document.querySelector('#imp-genre')?.value==='musique'",3000));
    await dormir(380);
    await clic('.imp-barres button');
    essai('cliquer dans la courbe ramène au montage',await jusqua("document.querySelector('#voile').classList.contains('cache')",2500));
    // Trois exports factices du banc, chacun avec sa propre courbe. Aucun service ne reçoit de données.
    const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
    const {fichierLivre}=await import('../lib/livraison.mjs');
    const importer=outilsEditoriaux(()=>P0).importer_retention;
    for(const [i,video] of fs.readdirSync(VIDEOS).filter(n=>n.endsWith('.mp4')).entries()){
      importer({video,revision:fichierLivre(P0,video),duree:video.endsWith('-3.mp4')?2:3,
        points:[{temps:0,pourcent:100},{temps:1,pourcent:80-i*5},{temps:2,pourcent:72-i*5}]});
    }
    await clic('#b-impact');
    await jusqua("document.querySelector('#imp-retention')",3000);
    await dormir(380);
    await clic('#imp-retention');
    essai('Impact mène à la rétention de la livraison',await jusqua("document.querySelector('[data-comparer-avec]')",4000));
    await js("(()=>{const e=document.querySelector('[data-comparer-avec]');if(e){e.selectedIndex=1;e.dispatchEvent(new Event('change',{bubbles:true}));}})()");
    essai('les courbes sont reliées à deux exports et comparées à temps égal',await jusqua("document.querySelectorAll('.imp-courbes polyline').length===2 && document.querySelectorAll('[data-instant]').length===3",3000));
    await capture('01-courbes');
    await clic('[data-instant="1"]');
    essai('la seconde de la mesure choisie est visible dans le lecteur',await jusqua("document.querySelector('[data-film]')?.currentTime===1",2000));
    await clic('.feuille-atelier [data-fermer]');

    titre('« + » : une copie de la vidéo, dans un onglet');
    await clic('#b-seq-plus');
    await jusqua("document.querySelector('.seq-menu')");
    essai('le « + » propose une vidéo vide (au format de celle-ci) ou la copie de celle-ci',
      /Nouvelle vidéo.*vide, au format 9:16/.test(await texteDe('.seq-menu')) && /Dupliquer « Vidéo 1 »/.test(await texteDe('.seq-menu')));
    await capture('02-menu-plus');
    await clic('.seq-menu [data-seq-act=copie]');
    await jusqua('window.derush.videos.liste().length === 2');
    await dormir(400);
    const apresCopie = await js("JSON.stringify({ouverte: window.derush.videos.ouverte(), plans: window.derush.projet().montage.map((x) => x.id), h: window.derush.videos.historique()})").then(JSON.parse);
    const V2 = apresCopie.ouverte;
    essai('la copie s’ouvre : deux onglets, ses plans ont des ids neufs, l’historique repart de zéro',
      V2 !== V1 && apresCopie.plans.length === 2 && !apresCopie.plans.includes('P1') && apresCopie.h.annuler === 0
      && !(await js("document.querySelector('#sequences').classList.contains('cache')")) && (await js("document.querySelectorAll('.seq-onglet').length")) === 2
      && (await js("document.querySelector('#b-seq-plus').classList.contains('cache')")), apresCopie);
    essai('l’onglet ouvert montre son nom, son format et sa durée', /Vidéo 1 \(copie\)\s*9:16 · 0:09/.test(await texteDe('.seq-onglet.ouverte')), await texteDe('.seq-onglet.ouverte'));
    essai('l’écran de l’IA dit pour quelle vidéo vaut la demande', /Ta demande vaut pour « Vidéo 1 \(copie\) »\s*2 sur 2/.test(await texteDe('.cl-video-ouverte')), await texteDe('.cl-video-ouverte'));
    await capture('03-deux-videos');

    titre('Basculer garde tout, et ⌘Z ne mélange jamais deux vidéos');
    const P3 = apresCopie.plans[0];
    await js(`window.derush.selectionner(${json(P3)})`);
    await touche('Backspace', 'Backspace', 8);
    await jusqua('window.derush.projet().montage.length === 1');
    await touche('z', 'KeyZ', 90, 2);
    const annule = await js('window.derush.projet().montage.length');
    await js(`window.derush.selectionner(${json(P3)})`);
    await touche('Backspace', 'Backspace', 8);
    await dormir(700);
    essai('dans une vidéo, ⌘Z annule comme avant (un plan supprimé revient, puis repart)', annule === 2 && (await js('window.derush.projet().montage.length')) === 1);
    await clic(`.seq-onglet[data-seq="${V1}"]`);
    await jusqua(`window.derush.videos.ouverte() === ${json(V1)}`);
    await dormir(500);
    const apresBascule = await js("JSON.stringify({plans: window.derush.projet().montage.map((x) => x.id), h: window.derush.videos.historique(), sel: window.derush.ui().sel})").then(JSON.parse);
    essai('un clic sur l’onglet : la vidéo 1 revient telle quelle, sans sélection ni historique',
      json(apresBascule.plans) === json(['P1', 'P2']) && apresBascule.h.annuler === 0 && apresBascule.h.refaire === 0 && apresBascule.sel === null, apresBascule);
    essai('… et la copie est gardée avec sa retouche (un plan), sur le disque', contenuSurDisque(V2)?.length === 1 && contenuSurDisque(V1)?.length === 2, [contenuSurDisque(V1), contenuSurDisque(V2)]);
    essai('l’enregistrement part avant le changement de vidéo', await js(`(() => { const a = window.__appels.map((x) => x.m + ' ' + x.u); const k = a.lastIndexOf('POST /api/sequences/activer'); return k > 0 && a.slice(0, k).reverse().find((x) => x.startsWith('PUT ') || x.startsWith('POST /api/sequences')) === 'PUT /api/projet'; })()`));
    await touche('z', 'KeyZ', 90, 2);
    await dormir(600);
    essai('⌘Z juste après le changement : rien à annuler, aucune des deux vidéos ne bouge',
      (await js('window.derush.projet().montage.length')) === 2 && contenuSurDisque(V2)?.length === 1 && /Rien à annuler/.test(await texteDe('#notes')));
    await capture('04-bascule');

    titre('Renommer (double-clic), glisser pour l’ordre');
    await doubleClic('.seq-onglet.ouverte');
    const champ = await jusqua("document.querySelector('.seq-renommer') === document.activeElement", 4000);
    await js("document.querySelector('.seq-renommer').select()");
    await taper('Vendredi');
    await capture('05-renommer');
    await touche('Enter', 'Enter', 13);
    await jusqua("!document.querySelector('.seq-renommer')");
    await dormir(400);
    essai('double-clic sur l’onglet ouvert : un champ, Entrée garde le nom (le serveur aussi)',
      champ && (await liste()).find((x) => x[0] === V1)?.[1] === 'Vendredi' && disque().sequences.find((s) => s.id === V1)?.nom === 'Vendredi');
    await doubleClic('.seq-onglet.ouverte');
    await jusqua("document.querySelector('.seq-renommer')", 4000);
    await js("document.querySelector('.seq-renommer').select()");
    await taper('À ne pas garder');
    await touche('Escape', 'Escape', 27);
    await dormir(300);
    essai('Échap annule le nom tapé', !(await js("!!document.querySelector('.seq-renommer')")) && (await liste()).find((x) => x[0] === V1)?.[1] === 'Vendredi');
    const de = await centre(`.seq-onglet[data-seq="${V2}"]`);
    const vers = await js(`(() => { const b = document.querySelector('.seq-onglet[data-seq="${V1}"]').getBoundingClientRect(); return {x: b.left + 6, y: b.top + b.height / 2}; })()`);
    await glisser(de, vers);
    await dormir(500);
    essai('glisser la copie avant la vidéo 1 : le nouvel ordre, enregistré, sans changer de vidéo ouverte',
      json((await liste()).map((x) => x[0])) === json([V2, V1]) && json(disque().sequences.map((s) => s.id)) === json([V2, V1]) && (await js('window.derush.videos.ouverte()')) === V1
      && (await appels('/POST \\/api\\/sequences\\/ordre/')).some((c) => json(c?.ids) === json([V2, V1])), await liste());
    await capture('06-ordre');

    titre('Une vidéo vide, puis la supprimer (confirmation dans la page)');
    await clic('#sequences [data-seq-plus]');
    await jusqua("document.querySelector('.seq-menu [data-seq-act=vide]')");
    await clic('.seq-menu [data-seq-act=vide]');
    await jusqua('window.derush.videos.liste().length === 3');
    await dormir(500);
    const V3 = await js('window.derush.videos.ouverte()');
    essai('« Nouvelle vidéo » : un troisième onglet, vide, ouvert ; l’aperçu propose de commencer',
      ![V1, V2].includes(V3) && (await js('window.derush.projet().montage.length')) === 0 && /vide/.test(await texteDe('.seq-onglet.ouverte')) && (await js("!document.querySelector('#vide').classList.contains('cache')")));
    await js(`(() => { const e = document.querySelector('.seq-onglet[data-seq="${V3}"]'); const b = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: b.left + 20, clientY: b.top + 10})); return true; })()`);
    await jusqua("document.querySelector('.seq-menu [data-seq-act=supprimer]')");
    essai('le clic droit sur un onglet : renommer, dupliquer, supprimer', /Renommer.*Dupliquer.*Supprimer/.test(await texteDe('.seq-menu')));
    await capture('07-menu-onglet');
    await clic('.seq-menu [data-seq-act=supprimer]');
    await jusqua("document.querySelector('#feuille .seq-confirmer')");
    essai('« Supprimer… » demande dans la page, avec ce qui part et ce qui reste ; aucune boîte du navigateur',
      /Supprimer « Vidéo 3 » \?/.test(await texteDe('#feuille')) && /Elle est vide/.test(await texteDe('#feuille')) && (await js('window.__confirm.length')) === 0, await texteDe('#feuille'));
    await capture('08-confirmer');
    await clic('#feuille [data-oui]');
    await jusqua('window.derush.videos.liste().length === 2');
    await dormir(400);
    essai('supprimée : deux onglets, sa voisine est ouverte ; une copie de sécurité est gardée',
      !(await liste()).some((x) => x[0] === V3) && [V1, V2].includes(await js('window.derush.videos.ouverte()')) && fs.readdirSync(path.join(PROJET, '.derush', 'videos-supprimees')).some((f) => f.startsWith(`${V3}-`)));

    titre('Pendant une prise de voix, la vidéo ouverte ne change pas');
    const ouverteAvantPrise = await js('window.derush.videos.ouverte()');
    await js("window.derush.enregistrer('voix')");
    const prise = await jusqua('window.derush.enregistre()', 8000);
    const autre = (await liste()).find((x) => x[0] !== ouverteAvantPrise)?.[0];
    await clic(`.seq-onglet[data-seq="${autre}"]`);
    await dormir(600);
    essai('le micro est ouvert : un clic sur un autre onglet ne l’ouvre pas, et Dérush dit pourquoi',
      prise && (await js('window.derush.videos.ouverte()')) === ouverteAvantPrise && /Un enregistrement est ouvert/.test(await texteDe('#notes')), {prise, ouverte: await js('window.derush.videos.ouverte()')});
    await clic('[data-enr="fermer"]');
    await jusqua('!window.derush.enregistre()', 8000);

    titre('« Créer la vidéo » : celle-ci, ou toutes');
    await js('window.derush.videos.activer(' + json(V1) + ')');
    await jusqua(`window.derush.videos.ouverte() === ${json(V1)}`);
    await js("window.derush.menu('creer-video')");
    await jusqua("document.querySelector('#feuille .seq-choix')");
    essai('avec deux vidéos, « Créer la vidéo » propose celle-ci (choisie) ou toutes, et dit qu’elle est figée au clic',
      (await js("document.querySelector('#feuille [data-choix=une]').classList.contains('actif')")) && /Celle-ci · « Vendredi »/.test(await texteDe('#feuille .seq-choix')) && /Toutes les vidéos \(2\)/.test(await texteDe('#feuille .seq-choix'))
      && /figée au clic/.test(await texteDe('#feuille .seq-creer-corps')));
    process.env.FAUX_PLACE = String(0.7 * 1024 ** 3);
    await clic('#feuille [data-choix=toutes]');
    await jusqua("document.querySelector('#feuille .seq-plan')");
    await dormir(300);
    essai('un disque presque plein : le texte du serveur, et le bouton grisé', /Il ne reste que 0,7 Go/.test(await texteDe('#feuille .seq-creer-corps')) && (await js("document.querySelector('#feuille [data-go]').disabled")));
    await capture('09-creer-disque-plein');
    delete process.env.FAUX_PLACE;
    await js('window.derush.menu("creer-toutes")');
    await jusqua("document.querySelector('#feuille .seq-plan') && !document.querySelector('#feuille [data-go]').disabled");
    essai('« Créer toutes les vidéos » : les deux vidéos, leur durée, la place estimée, la place libre, avant de lancer',
      (await js("document.querySelectorAll('#feuille .seq-plan-ligne').length")) === 2 && /^2 vidéos à créer · 14 s en tout · environ [\d,]+ Mo$/.test(await texteDe('#feuille .seq-total'))
      && /Il reste 53,7 Go sur le disque du projet/.test(await texteDe('#feuille .seq-creer-corps')) && (await texteDe('#feuille [data-go]')) === 'Créer les 2 vidéos'
      && !(await appels('/POST \\/api\\/sequences\\/rendre/')).length, await texteDe('#feuille .seq-creer-corps'));
    await capture('10-creer-toutes');
    await clic('#feuille [data-go]');
    await jusqua("document.querySelector('#seq-rendus')");
    essai('le clic lance une tâche par vidéo (dans la file : « Création de la vidéo · Vendredi »…), et le suivi s’affiche',
      (await appels('/POST \\/api\\/sequences\\/rendre/')).length === 1 && (await js("document.querySelectorAll('#seq-rendus .seq-rendu').length")) === 2);
    await capture('11-suivi');
    const finis = await jusqua("document.querySelector('.seq-rendus-feuille.fini')", 180000);
    const lignes = await js("JSON.stringify([...document.querySelectorAll('.seq-rendu')].map((e) => e.className + ' | ' + e.textContent.replace(/\\s+/g, ' ').trim()))").then(JSON.parse);
    const rendus = fs.existsSync(RENDUS) ? fs.readFileSync(RENDUS, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
    const faites = fs.readdirSync(VIDEOS).filter((f) => !/^japon-claude/.test(f) && f.endsWith('.mp4'));
    essai('la fin : « Tes deux vidéos sont prêtes », chacune avec son état et « Voir »',
      finis && /Tes deux vidéos sont prêtes/.test(await texteDe('#feuille h3')) && lignes.length === 2 && lignes.every((l) => /e-fini/.test(l) && /Voir/.test(l)), lignes);
    essai('chaque vidéo a été rendue avec ses propres plans, à son nom, dans « vidéos »',
      rendus.length === 2 && json(rendus.map((r) => r.video)) === json(['Vidéo 1 (copie)', 'Vendredi']) && rendus[0].plans.length === 1 && rendus[1].plans.length === 2
      && faites.some((f) => /vendredi/.test(f)) && faites.some((f) => /copie/.test(f)), {rendus, faites});
    await capture('12-fini');
    await clic('#feuille [data-voir]');
    await jusqua("document.querySelector('#feuille [data-retour]')");
    essai('« Voir » : la vidéo, son nom (« … est prête »), et un retour à la liste', /« Vidéo 1 \(copie\) » est prête/.test(await texteDe('#feuille h3')));
    await capture('13-voir');
    await clic('#feuille [data-retour]');
    await jusqua("document.querySelector('.seq-rendus-feuille.fini')");
    essai('… le retour montre de nouveau toutes les vidéos', (await js("document.querySelectorAll('#feuille .seq-rendu').length")) === 2);
    await clic('#feuille [data-fermer]');
    await dormir(300);

    titre('Les vidéos livrées par l’IA, dans la timeline');
    await js("(() => { const b = document.querySelector('[data-cl=vo-replier]'); if (b) b.click(); return true; })()");
    await jusqua("document.querySelector('[data-cl=seq-mettre-tout]')");
    const boutons = await js("JSON.stringify([...document.querySelectorAll('.cl-seq')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim()))").then(JSON.parse);
    essai('sous chaque vidéo du lot : « Vers ma timeline », plan par plan (deux), comme un seul plan (la troisième) ; au-dessus : les trois d’un coup',
      boutons.length === 3 && boutons.filter((b) => /^Vers ma timeline\s*plan par plan, à retoucher$/.test(b)).length === 2 && /^Vers ma timeline\s*comme un seul plan \(le fichier\)$/.test(boutons[2])
      && /Mettre les 3 vidéos dans ma timeline/.test(await texteDe('[data-cl=seq-mettre-tout]')), boutons);
    essai('la vidéo ouverte est celle du dossier de travail de l’IA : rien à choisir', !(await js("!!document.querySelector('.ia-change')")));
    await js("(() => { const h = document.querySelector('#cl-haut'); const e = document.querySelector('.cl-lot'); h.scrollTop = e.getBoundingClientRect().top - h.getBoundingClientRect().top + h.scrollTop - 12; return true; })()");
    await capture('14-ia');
    essai('les cartes de l’IA tiennent dans la colonne (rien ne déborde)', await js("(() => { const h = document.querySelector('#cl-haut'); return h.scrollWidth <= h.clientWidth + 1; })()"));
    await clic('[data-cl=seq-mettre]');
    await jusqua('window.derush.videos.liste().length === 3');
    await dormir(600);
    const ia1 = await js("JSON.stringify({ouverte: window.derush.videos.liste().find((v) => v.ouverte), montage: window.derush.projet().montage.map((x) => [x.media, x.entree, x.sortie]), h: window.derush.videos.historique()})").then(JSON.parse);
    essai('« Mettre dans ma timeline » : « Le matin » devient une vidéo de la timeline, plan par plan, et s’ouvre',
      ia1.ouverte?.nom === 'Le matin' && ia1.ouverte?.origine?.mode === 'plans' && json(ia1.montage) === json([['M1', 0.5, 2.5], ['M2', 1, 2]]) && ia1.h.annuler === 0, ia1);
    essai('la note le dit, et l’onglet porte l’étincelle de l’IA', /« Le matin » est dans ta timeline, plan par plan/.test(await texteDe('#notes')) && (await js("!!document.querySelector('.seq-onglet.ouverte .seq-ia')")));
    await jusqua("document.querySelector('.ia-change.seq')", 8000);
    essai('une autre vidéo est ouverte que celle du dossier de l’IA : l’écran de l’IA le dit, et propose de repartir d’elle',
      /L’IA a préparé son dossier pour « Vendredi »/.test(await texteDe('.ia-change.seq')) && (await js("document.querySelector('.ia-change [data-depart=nouveau]').classList.contains('actif')")), await texteDe('.ia-change'));
    essai('« Ta demande vaut pour « Le matin » »', /Ta demande vaut pour « Le matin »\s*3 sur 3/.test(await texteDe('.cl-video-ouverte')), await texteDe('.cl-video-ouverte'));
    await jusqua("/Dans ta timeline/.test(document.querySelector('.cl-seq.ici')?.textContent ?? '')", 8000);
    essai('l’écran de l’IA se relit : sous « Le matin », « Dans ta timeline » ; au-dessus, « les 2 autres »',
      /Dans ta timeline/.test(await texteDe('.cl-seq.ici')) && /Mettre les 2 autres dans ma timeline/.test(await texteDe('[data-cl=seq-mettre-tout]')));
    await capture('15-apres-ia');
    await clic('[data-cl=seq-mettre-tout]');
    await jusqua('window.derush.videos.liste().length === 5', 20000);
    await dormir(800);
    const ia2 = await js("JSON.stringify(window.derush.videos.liste().map((v) => [v.nom, v.plans, v.origine && v.origine.mode, v.ouverte]))").then(JSON.parse);
    essai('« Mettre les 3 vidéos » : les deux autres arrivent (la troisième comme un seul plan, son fichier devenu un média), « Le matin » n’est pas refaite',
      json(ia2.slice(2).map((x) => [x[0], x[2]])) === json([['Le matin', 'plans'], ['Le temple', 'plans'], ['Version 1 de l’IA · 3', 'fichier']]) && ia2.filter((x) => x[0] === 'Le matin').length === 1
      && (await js("window.derush.projet().medias.some((m) => m.nom === 'japon-claude-v1-3.mp4')")), ia2);
    await jusqua("document.querySelector('[data-cl=seq-ouvrir]')", 8000);
    await capture('16-lot');
    essai('au-dessus, « Les 3 sont dans ta timeline » ; sous les autres, « Ouvrir « … » »',
      /Les 3 sont dans ta timeline/.test(await texteDe('.seq-lot.ici')) && (await js("document.querySelectorAll('[data-cl=seq-ouvrir]').length")) === 2);
    const cible = await js("document.querySelector('[data-cl=seq-ouvrir]').dataset.seq");
    await clic('[data-cl=seq-ouvrir]');
    await jusqua(`window.derush.videos.ouverte() === ${json(cible)}`, 8000);
    await capture('16b-ouvrir');
    essai('« Ouvrir « … » » ouvre cette vidéo dans la timeline', (await js('window.derush.videos.ouverte()')) === cible,
      await js("JSON.stringify({ouverte: window.derush.videos.ouverte(), notes: document.querySelector('#notes').textContent.slice(0, 300)})"));

    titre('Une timeline en retard sur le serveur : Dérush relit le projet');
    const avant = await js('window.derush.videos.ouverte()');
    await js(`(() => { window.derush.projet().sequence = 'V999'; const t = document.querySelector('#titre-projet'); t.value = 'Japon (essai)'; t.dispatchEvent(new Event('input', {bubbles: true})); return true; })()`);
    const relu = await jusqua(`window.derush.projet().sequence === ${json(avant)}`, 8000);
    essai('un enregistrement refusé pour une autre vidéo (sequence_ignoree) : la timeline revient à la vidéo du serveur, et le dit',
      relu && /Dérush a relu ton projet/.test(await texteDe('#notes')) && disque().sequence === avant && disque().titre === 'Japon (essai)');
    await capture('17-relu');

    titre('Pour finir');
    const d = disque();
    essai('relu sur le disque : cinq vidéos, leurs noms, la vidéo ouverte', d.sequences.length === 5 && d.sequences.map((s) => s.nom).join() === 'Vidéo 1 (copie),Vendredi,Le matin,Le temple,Version 1 de l’IA · 3' && d.sequence === avant, d.sequences.map((s) => s.nom));
    essai('aucune IA lancée, rien d’installé, aucune boîte confirm()', !(await appels('/(claude\\/demander|moteurs\\/installer)/')).length && (await js('window.__confirm.length')) === 0);
    titre('Dérusher, éprouver le rythme et créer une première coupe');
    await jusqua("!document.querySelector('#notes .erreur')",10000);
    const exemples = ['On est arrivés six heures en avance.', 'Incroyable !', 'Le dernier train vient de partir.'];
    for (const [k,texte] of exemples.entries()) {
      const mots = texte.split(' ').map((t,i) => ({t,d:.4+i*.29,f:.66+i*.29,p:i===2?.48:.96}));
      fs.writeFileSync(path.join(ctx.P.dossierMedia(ctx.P.d.medias[k].id),'mots.json'),json({mots}));
    }
    await clic('#b-derusher');
    const pret = await jusqua("document.querySelectorAll('.de-ligne').length>=2 && document.querySelector('.de-coupe[aria-busy=false]')",6000);
    essai('les trois rushes sont identifiés, le rendu de l’IA reste à part', (await texteDe('.de-entete [data-bilan]')).includes('3 vidéos'));
    essai('les paroles du dossier de test entrent dans une proposition sans modifier la timeline',
      pret && disque().sequence===avant && disque().sequences.length===5,await texteDe('.de-coupe'));
    await dormir(380);
    await capture('18-derushage');
    if (pret) {
      const repris = () => js("Array.from(document.querySelectorAll('.de-ligne'), l=>l.dataset.id)");
      const ordre = await repris();
      const variante = await js("!!document.querySelector('[data-debut=B]')");
      essai('deux débuts possibles sur la même durée', variante);
      if (variante) {
        essai('une seule vidéo par défaut',await js("!document.querySelector('[data-variantes]').checked && document.querySelector('.de-coupe [data-action=creer]').textContent.includes('une vidéo')"));
        await clic('[data-variantes]');
        essai('la création groupée annonce le nombre de vidéos à créer',await js("document.querySelector('.de-coupe [data-action=creer]').textContent.includes('2 vidéos')"));
        await clic('[data-debut=B]');
        essai('écouter B joue la réaction avec le raccord suivant sans toucher à la coupe',await jusqua("document.querySelector('.de-voir')?.getAttribute('aria-current')==='true' && document.querySelector('[data-debut=B]')?.getAttribute('aria-pressed')==='true'",4200) && json(await repris())===json(ordre));
        await capture('18a-debuts');
        await clic('[data-action=adopter]');
        const autre = await repris();
        essai('retenir B change le début et garde les autres plans dont la fin',autre[0]===ordre[1] && autre.at(-1)===ordre.at(-1) && autre.length===ordre.length && disque().sequence===avant);
        await clic('.de-coupe [data-action=retablir]');
      }
      await clic('.de-ligne [data-action=descendre]');
      essai('les flèches déplacent un plan sans perdre la sélection', (await repris())[1]===ordre[0]);
      await clic('.de-ligne [data-action=retirer]');
      essai('le plan est écarté de la coupe seulement', (await repris()).length===ordre.length-1);
      essai('un extrait en moins annule la demande de variantes',await js("!document.querySelector('[data-variantes]').checked && !document.querySelector('.de-variantes').offsetWidth"));
      await clic('.de-coupe [data-action=retablir]');
      essai('rétablir retrouve la proposition dans son ordre initial',json(await repris())===json(ordre));
      await clic('.de-legende [data-action=planche]');
      const planche=await jusqua("document.querySelectorAll('.de-triplet').length===3 && document.querySelectorAll('.de-triplet [data-action=instant]:enabled').length===9",20000);
      essai('une planche montre trois vues par extrait sans créer de vidéo',planche && disque().sequences.length===5 && disque().sequence===avant, await texteDe('.de-info'));
      if (planche) {
        await dormir(280);
        essai('les images des trois plans apparaissent dans la vue en grille',await js("[...document.querySelectorAll('.de-triplet [data-action=instant]')].every(e=>getComputedStyle(e).backgroundImage.startsWith('url(') && e.offsetWidth>50 && e.offsetHeight>40)"));
        await capture('18aa-planche');
        const cible='.de-triplet:nth-of-type(2) [data-action=instant]:nth-child(2)';
        const t=await js('Number(document.querySelector('+json(cible)+').dataset.temps)');
        await clic(cible);
        essai('cliquer sur une image ouvre le bon rush en pause au temps de la case',
          await jusqua("document.querySelector('.de-triplet:nth-of-type(2) .de-voir')?.getAttribute('aria-current')==='true' && document.querySelector('.de-moniteur video').paused && Math.abs(document.querySelector('.de-moniteur video').currentTime-"+t+")<.04",4000));
        const dureeAvant=await js("document.querySelector('.de-transport input').max");
        const choixAvant=await texteDe('[data-total]');
        await clic('[data-action=autour]');
        essai('voir autour ajoute les marges disponibles au lecteur seul',
          await jusqua("Number(document.querySelector('.de-transport input').max)>"+dureeAvant+" && !document.querySelector('.de-position').hidden && !document.querySelector('.de-moniteur video').paused",2500) &&
          choixAvant===await texteDe('[data-total]') && disque().sequences.length===5);
        essai('un repère signale le passage à la suite du rush',await jusqua("document.querySelector('.de-position').textContent==='Après l’extrait'",2900));
        await clic('[data-action=autour]');
        essai('revenir à la réplique rétablit les temps exacts',
          await js("document.querySelector('.de-transport input').max==="+json(dureeAvant)+" && document.querySelector('.de-position').hidden"));
        await clic('.de-legende [data-action=planche]');
        essai('fermer la planche conserve tous les plans dans leur ordre',json(await repris())===json(ordre));
      }
      await clic('[data-onglet=reaction]');
      essai('l’onglet Réactions retrouve le passage par ses mots', await jusqua("document.querySelector('.de-ligne[data-role=reaction]') && document.querySelector('.de-liste').textContent.includes('Incroyable')",2500));
      await clic('.de-ligne [data-action=voir]');
      essai('l’extrait se lit à partir du temps source dans le lecteur local',await jusqua("document.querySelector('.de-apercu video')?.currentTime > .45",4000));
      await clic('[data-onglet=choix]');
      await clic('.de-coupe [data-action="enchaîner"]');
      essai('la lecture de la coupe passe au deuxième plan',await jusqua("document.querySelectorAll('.de-voir')[1]?.getAttribute('aria-current')==='true'",5000));
      await clic('[data-onglet=illustration]');
      await dormir(360);
      await capture('18b-illustrations');
      await clic('[data-onglet=choix]');
      for (const [width,height] of [[1280,720],[1024,640]]) {
        await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await dormir(300);
        const visible = await js(`['.de-form [type=submit]','.de-voir','.de-coupe [data-action=creer]','.de-coupe [data-action=brouillon]','.de-coupe [data-action=son]'].every(s=>{
          const el=document.querySelector(s), b=el.getBoundingClientRect();return b.width>0 && b.height>0 && b.bottom<=innerHeight && b.right<=innerWidth && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
        }) && ![...document.querySelectorAll('.de-zone,.de-tabs,.de-form,.de-pied,.de-liste')].some(e=>e.scrollWidth>e.clientWidth+1)`);
        essai(`l’atelier reste lisible et ses commandes accessibles en ${width} × ${height}`,visible);
        await capture(`18c-derushage-${width}`);
      }
      await cdp('Emulation.clearDeviceMetricsOverride');
      await clic('.de-coupe [data-action=brouillon]');
      essai('le plan devient un brouillon non envoyé, les médias sont cités avec leurs temps',
        await jusqua("document.querySelector('#cl-texte')?.value.includes('temps source') && !document.querySelector('.de-coupe')",3000)
        && !(await appels('/(claude\\/demander|medias\\/analyser)/')).length && disque().sequences.length===5);
      await clic('#b-derusher');
      await jusqua("document.querySelectorAll('.de-ligne').length>=2",3000);
      await js("const s=document.querySelector('.de-form [name=duree]');s.value=15;s.dispatchEvent(new Event('input',{bubbles:true}));true");
      essai('changer la cible impose un nouveau calcul avant de créer',await js("document.querySelector('.de-coupe [data-action=creer]')?.disabled"));
      await clic('.de-form [type=submit]');
      await jusqua("document.querySelector('.de-coupe [data-total]')?.textContent.endsWith('/ 15 s')",2500);
      await clic('.de-ligne [data-action=descendre]');
      const pris=await js("Array.from(document.querySelectorAll('.de-description>span'),b=>b.textContent.match(/M\\d+/)?.[0])");
      await clic('.de-coupe [data-action=finition]');
      const finPret=await jusqua("document.querySelector('.de-option [data-garder=voix]')",12000);
      essai('les niveaux des voix sont proposés sans changement sur le disque',finPret && disque().sequence===avant && disque().sequences.length===5,await texteDe('.de-coupe'));
      if (finPret) {
        await clic('[data-garder=voix]');
        await clic('.de-finition summary');
        await dormir(260);
        essai('le niveau de chaque passage est visible avant création',await js("document.querySelectorAll('.de-mesure').length>=2 && document.querySelector('[data-resume]').textContent.includes('équilibrées')"));
        await jusqua("!document.querySelector('#notes .note')",6200);
        await capture('18d-finition');
        await clic('.de-finition summary');
        await clic('.de-relecture summary');
        await clic('[data-doutes]');
        essai('les paroles incertaines se retrouvent sans masquer les réglages',await js("document.querySelectorAll('.de-replique').length===3 && [...document.querySelectorAll('.de-replique')].filter(q=>q.offsetWidth).length>0 && [...document.querySelectorAll('.de-replique[data-doute=false]')].every(q=>!q.offsetWidth)"));
        await clic('[data-doutes]');
        await js("(()=>{const z=document.querySelector('.de-replique textarea');z.value='C’est incroyable !';z.dispatchEvent(new Event('input',{bubbles:true}));})()");
        essai('corriger une réplique prépare la piste de la copie',await js("document.querySelector('[data-garder=texte]').checked && document.querySelector('[data-resume]').textContent.includes('Texte relu')"));
        await capture('18e-relecture');
        await clic('.de-coupe [data-action=finition]');
        await clic('[data-debut=A]');
        await clic('[data-action=adopter]');
        essai('l’autre début reprend le mixage sans perdre le texte',await jusqua("document.querySelector('[data-retenu]')?.textContent==='A retenu' && document.querySelector('[data-resume]').textContent.includes('Voix équilibrées')",4500));
        await clic('.de-coupe [data-action=finition]');
        essai('la correction suit sa réplique au nouveau rang',await jusqua("document.querySelectorAll('.de-replique textarea')[1]?.value==='C’est incroyable !' && document.querySelectorAll('.de-replique textarea')[0]?.value!=='C’est incroyable !'",2000));
        await clic('.de-coupe [data-action=finition]');
        await clic('[data-debut=B]');
        await clic('[data-action=adopter]');
        await jusqua("document.querySelector('[data-retenu]')?.textContent==='B retenu' && document.querySelector('.de-coupe[aria-busy=false]')",4500);
        await clic('.de-coupe [data-action=finition]');
        await clic('.de-relecture summary');
        essai('on peut revenir au début B avec la même correction',await jusqua("document.querySelector('.de-replique textarea')?.value==='C’est incroyable !'",2500));
        await clic('.de-replique [data-action=voir]');
        essai('chaque réplique peut être écoutée indépendamment', await jusqua("document.querySelector('.de-detail').textContent.includes('Réplique 1') && !document.querySelector('.de-moniteur video').paused",3500));
        await clic('.de-coupe [data-action=enchaîner]');
        essai('la lecture avec finition reprend la sélection',await jusqua("document.querySelector('.de-moniteur video').currentTime>.3 && !document.querySelector('.de-moniteur video').paused",3500));
        await clic('.de-coupe [data-action=enchaîner]');
        essai('la pause interrompt aussi les inserts',await js("[...document.querySelectorAll('.de-moniteur video')].every(v=>v.paused)"));
      }
      await clic('[data-variantes]');
      await clic('.de-coupe [data-action=creer]');
      const creee = await jusqua("window.derush.videos.liste().length===7 && !document.querySelector('.de-coupe')",5000);
      const d2=disque();
      const [versionA,versionB]=d2.sequences.slice(5);
      essai('la variante A garde le texte corrigé sur le bon plan et possède ses propres identifiants',
        versionA?.nom.startsWith('A · ') && versionB?.nom.startsWith('B · ') && d2.sequence===versionB.id &&
        d2.textes_par_sequence?.[versionA.id]?.langues.fr[1]?.texte==='C’est incroyable !' &&
        versionA.montage[1].media===d2.montage[0].media && versionA.montage[1].id!==d2.montage[0].id &&
        d2.montage[0].titre==='C’est incroyable !' && versionA.montage[1].titre===d2.montage[0].titre &&
        versionA.montage[1].son.gain_db===d2.montage[0].son.gain_db);
      const piste=d2.textes_par_sequence?.[d2.sequence];
      essai('la réplique corrigée est dans la nouvelle piste et non dans la vidéo de départ',piste?.langues?.[piste.active]?.[0]?.texte==='C’est incroyable !' && json(d2.textes_par_sequence?.[avant])===json(d.textes_par_sequence?.[avant]));
      essai('les voix des rushes sont ajustées dans la copie',d2.montage.some(x=>Math.abs(x.son?.gain_db||0)>.1));
      essai('la coupe choisie est ouverte et suit l’ordre validé',creee && d2.sequence!==avant && json(d2.montage.map(m=>m.media))===json(pris),[pris,d2.montage.map(m=>m.media),await texteDe('#feuille')]);
      essai('les plans de la vidéo de départ sont inchangés',json(d2.sequences.find(s=>s.id===avant).montage)===json(d.montage));
      await dormir(420);
      essai('le plan préparé pour une autre vidéo ne remplit pas le brouillon de celle-ci',await jusqua("document.querySelector('#cl-texte')?.value===''",2400));
      await jusqua("!document.querySelector('#notes .note')",6200);
      await capture('19-premiere-coupe');
      await js("(()=>{const z=document.querySelector('#cl-texte');z.value='Pour la nouvelle coupe';z.dispatchEvent(new Event('input',{bubbles:true}));})()");
      await js('window.derush.videos.activer('+json(avant)+')');
      essai('l’ancien onglet retrouve son brouillon de montage en revenant',await jusqua("document.querySelector('#cl-texte')?.value.includes('temps source')",3000));
      await js('window.derush.videos.activer('+json(d2.sequence)+')');
      essai('la nouvelle vidéo garde son propre texte et rien ne part au monteur',await jusqua("document.querySelector('#cl-texte')?.value==='Pour la nouvelle coupe'",3000) && !(await appels('/(claude\\/demander|medias\\/analyser)/')).length);
    }
    if (await js("!!document.querySelector('.de-coupe')")) await touche('Escape','Escape',27);
    titre('Un accès commun aux outils, vidéos et paroles du projet');
    await jusqua("!document.querySelector('#notes .note')",6200);
    const rechercher=async q=>js("(()=>{const z=document.querySelector('.recherche-projet input');z.value="+json(q)+";z.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await clic('#b-recherche');
    const rechercheOuverte=await jusqua("document.activeElement?.matches('.recherche-projet input') && document.querySelectorAll('.re-choix').length>6",3000);
    essai('la recherche donne le focus au champ et propose les outils et les vidéos',rechercheOuverte);
    if (rechercheOuverte) {
      await dormir(330);
      await capture('19a-recherche');
      await touche('ArrowDown','ArrowDown',40);
      essai('les flèches déplacent le choix au clavier',await js("document.querySelector('.re-choix[aria-selected=true]')?.textContent.includes('Studio voix')"));
      await rechercher('premiere coupe');
      essai('un nom de vidéo sans accents retrouve son onglet',await js("document.querySelector('#re-resultats')?.textContent.includes('Première coupe')"));
      await rechercher('heures');
      const retrouve=await jusqua("document.querySelector('#re-resultats [aria-label=\"Dans les paroles\"]')?.textContent.includes('six heures')",5000);
      essai('un mot prononcé retrouve le rush et son repère',retrouve,await texteDe('#re-resultats'));
      if(retrouve) {
        await capture('19b-paroles');
        await touche('Enter','Enter',13);
        essai('Entrée ouvre l’extrait avec ses bornes sans le poser',await jusqua("window.derush.ui().src.id==='M1' && window.derush.ui().src.sortie>0 && !document.querySelector('.recherche-projet')",2500) && disque().sequences.length===7);
      } else await touche('Escape','Escape',27);
      await touche('k','KeyK',75,2);
      essai('Ctrl K rouvre la recherche',await jusqua("document.querySelector('.recherche-projet input')",2000));
      if(await js("!!document.querySelector('.recherche-projet input')")) {
        await rechercher('studio voix');
        await touche('Enter','Enter',13);
        essai('un outil trouvé s’ouvre sans déclencher d’envoi',await jusqua("document.querySelector('#feuille').textContent.toLowerCase().includes('voix') && !document.querySelector('.recherche-projet')",3000));
        await touche('Escape','Escape',27);
      }
    }
    titre('Retrouver un projet et découvrir Dérush au clavier');
    await clic('#b-biblio');
    const biblio = await jusqua("document.querySelector('#recherche-projets') && document.querySelector('.projet .affiche')");
    essai('les vidéos du même projet partagent sa carte dans la bibliothèque', biblio && await js("document.querySelectorAll('.grille-projets .projet').length === 1"));
    if (biblio) {
      await jusqua("!document.querySelector('#notes .note')",6000);
      await capture('20-projets');
      essai('l’accueil signale la vidéo active, le dérushage et le studio dans le dernier projet',
        await js("document.querySelector('.bi-recent .bi-detail')?.textContent.includes('Première coupe') && !!document.querySelector('.bi-recent [data-b=derusher]') && !!document.querySelector('.bi-recent [data-b=voix]')"));
      await clic('.bi-disposition [data-mode=liste]');
      essai('la vue liste conserve toutes les vidéos du projet et le raccourci des livraisons', await js("!!document.querySelector('.bi-liste .projet .biblio-livraisons')"));
      await clic('.bi-disposition [data-mode=grille]');
      await js("(()=>{const e=document.querySelector('#etat-projets');e.value='prises';e.dispatchEvent(new Event('change'));})()");
      essai('filtrer sur les voix reçues écarte un projet sans voix invitée',await js("!document.querySelector('.grille-projets .projet')"));
      await clic('[data-b=effacer-recherche]');
      await touche('f', 'KeyF', 70, 2);
      essai('Ctrl+F amène à la recherche de projets', await js("document.activeElement.id === 'recherche-projets'"));
      await taper('éssai JAPON');
      essai('les mots sont cherchés dans le désordre, sans tenir compte des accents ni des majuscules', await js("document.querySelectorAll('.grille-projets .projet').length === 1"));
      await taper(' introuvable');
      essai('une recherche vide de résultats offre de tout réafficher', await js("!document.querySelector('.grille-projets .projet') && !!document.querySelector('[data-b=effacer-recherche]')"));
      await clic('[data-b=effacer-recherche]');
      essai('effacer ramène le projet et le curseur', await js("!!document.querySelector('.projet .affiche') && document.activeElement.id === 'recherche-projets' && !document.activeElement.value"));
      await clic('[data-b=nouveau]');
      const {MODES}=await import('../lib/commun.mjs');
      const cartes=await js("[...document.querySelectorAll('.creation .mode-carte')].map(b=>b.dataset.mode)");
      essai('créer un projet expose chaque mode, dont Vidéo longue, et laisse le nom modifiable au clavier',
        cartes.includes('longue') && JSON.stringify(cartes.sort())===JSON.stringify(Object.keys(MODES).sort())
          && await js("document.activeElement.matches('.creation input')"));
      await touche('Escape', 'Escape', 27);
      essai('annuler revient au bouton de création', await js("document.activeElement.matches('[data-b=nouveau]')"));
      await clic('#biblio-menu summary');
      await clic('[data-b=tutoriel]');
      await touche('ArrowRight', 'ArrowRight', 39);
      essai('le tutoriel annonce l’étape atteinte avec la flèche droite', await js("document.querySelector('.tuto [aria-current=step]')?.dataset.aller === '1'"));
      await js("document.querySelector('.tuto [data-tuto=precedent]').focus()");
      await touche('Enter', 'Enter', 13);
      essai('Entrée sur Précédent revient au premier geste', await js("document.querySelector('.tuto [aria-current=step]')?.dataset.aller === '0'"));
      await clic('[data-tuto=pause]');
      essai('la lecture des scènes se met en pause', await js("!!document.querySelector('.tuto.pause .ts-mode') && getComputedStyle(document.querySelector('.tuto .ts-mode')).animationPlayState === 'paused'"));
      await touche('Escape', 'Escape', 27);
      essai('Échap quitte le tutoriel sans créer de projet', await jusqua("!document.querySelector('.tuto')") && await js("document.querySelectorAll('.grille-projets .projet').length === 1"));
      await clic('.bi-recent [data-b=derusher]');
      const raccourci = await jusqua("document.querySelectorAll('.de-ligne').length>=2",6000);
      essai('dérusher depuis la bibliothèque retrouve le bon projet et ses passages',raccourci);
      if(raccourci)await clic('.de-coupe [data-action=fermer]');
      await clic('#b-biblio');
      await jusqua("!!document.querySelector('.bi-recent [data-b=voix]')");
      titre('De la bibliothèque aux prises du téléphone');
      const invitee = new Projet(PROJET), seqVoix=invitee.d.sequence, seance='voix-essai';
      for (const plan of invitee.d.montage) plan.son.actif=false;
      const cheminVoix=path.join(RUSHES,'narration.mp4');
      ff(['-f','lavfi','-i','sine=frequency=340:duration=2','-c:a','aac',cheminVoix]);
      const maVoix=await Mx.ajouterMedia(invitee,cheminVoix,ctx.file,{voix_invitee:{seance,sequence:seqVoix}});
      await ctx.file.vide(); invitee.sauver();
      const prises=[{numero:1,texte:'On avait une heure.',ton:'Confidence',entree:0,sortie:1,debut_film:.2,fin_film:1.6},
        {numero:2,texte:'Le train est arrivé.',pause:'Un temps.',entree:1,sortie:2,debut_film:2,fin_film:3.5}];
      ctx.studioVoix.liste=()=>[{seance,sequence:seqVoix,titre:'Le dernier train',etat:'recue',phrases:2,recues:2,media:maVoix.id,media_nom:'Narration',passages:prises}];
      await clic('.bi-recent [data-b=voix]');
      const studioOuvert=await jusqua("!!document.querySelector('.studio-prises [data-action=inspecter]')",6000);
      essai('le studio retrouve la séance reçue de cette vidéo',studioOuvert,await texteDe('#feuille'));
      if(studioOuvert){
        await clic('.studio-prises [data-action=inspecter]');
        const regie=await jusqua("document.querySelectorAll('.sv-prise').length===2 && !document.querySelector('.sv-validation [data-action=caler]')?.disabled",6000);
        essai('les deux prises du studio ont leur durée et leurs repères',regie,await texteDe('#feuille'));
        if(regie) {
          await dormir(350);
          await capture('21-voix-recues');
          await clic('.sv-prise [data-action=ecouter]');
          essai('une prise démarre à la demande',await js("document.querySelector('.sv-prise [data-action=ecouter]').getAttribute('aria-pressed')==='true'"));
          await clic('.sv-prise input');
          await clic('.sv-validation [data-action=reprise]');
          essai('en reprise seule la deuxième phrase revient dans le formulaire avec son vrai repère',
            await jusqua("document.querySelectorAll('[data-phrases] [data-dit]').length===1 && document.querySelector('[data-phrases] [data-dit]').value==='Le train est arrivé.' && document.querySelector('[data-phrases] [data-debut]').value==='2'"));
          await dormir(450);
          await capture('22-reprise');
          essai('une reprise partielle ne peut pas écraser le prompteur complet',await js("document.querySelector('.studio-prises [data-action=sauver]').hidden"));
          await clic('.studio-prises [data-action=restaurer]');
          await clic('.studio-prises [data-action=inspecter]');
          await jusqua("document.querySelectorAll('.sv-prise').length===2");
          await clic('.sv-validation [data-action=caler]');
          const copieVoix=await jusqua("window.derush.videos.liste().length===8 && !document.querySelector('.studio-prises')",7000);
          essai('une copie du montage accueille les deux prises sans vider les autres vidéos',copieVoix && disque().superpositions.filter(t=>t.voix_off).length===2,await texteDe('#feuille'));
          await clic('#b-inviter-voix');
          const titres=await jusqua("document.querySelector('.studio-prises [data-action=timeline]')?.hidden===false",3500);
          if(titres)await clic('.studio-prises [data-action=timeline]');
          essai('les titres et les temps de la timeline peuvent être relus sans invitation',
            titres && await js("document.querySelectorAll('[data-phrases] [data-dit]').length===2 && document.querySelector('[data-phrases] [data-debut]').value==='0.2'")
            && !(await appels('/(inviter_voix_off|preparer_script_voix)/')).length);
          await dormir(390);await capture('23-timeline-voix');
          await clic('.studio-prises [data-toutes]');
          essai('aucune phrase cochée, le bouton d’invitation se désactive',await js("document.querySelector('.studio-prises [data-action=inviter]').disabled"));
          await clic('.studio-prises [data-phrases] fieldset:last-child [data-a-dire]');
          essai('une phrase sur deux est destinée au téléphone',await js("document.querySelector('[data-compte]').textContent.includes('1 sur 2') && document.querySelector('[data-toutes]').indeterminate"));
          let recu=null;
          ctx.studioVoix.creer=async(p,x)=>{recu=x;throw new Error('Fin du test local de sélection, aucun lien ouvert.');};
          await clic('.studio-prises [data-action=inviter]');
          await jusqua("document.querySelector('.studio-prises [data-etat]').textContent.includes('Fin du test local')",3000);
          essai('l’invitation se limite au second texte et ne contient pas la première phrase',recu?.phrases?.length===1 && recu.phrases[0].texte===prises[1].texte && !json(recu).includes(prises[0].texte),recu);
          await clic('.studio-prises [data-fermer]');
          const actuelle=ctx.P, sourceVoix=actuelle.d.sequence;
          const voix2=path.join(RUSHES,'seconde-lecture.mp4');
          ff(['-f','lavfi','-i','sine=frequency=510:duration=1','-c:a','aac',voix2]);
          const seconde=await Mx.ajouterMedia(actuelle,voix2,ctx.file,{voix_invitee:{seance:'secondevoix',sequence:sourceVoix}});
          await ctx.file.vide();actuelle.sauver();
          ctx.studioVoix.liste=()=>[{seance:'secondevoix',sequence:sourceVoix,titre:'Reprise du train',etat:'recue',phrases:1,recues:1,media:seconde.id,
            media_nom:'Seconde lecture',passages:[{...prises[1],numero:1,entree:0,sortie:1}]}];
          await clic('#b-inviter-voix');
          if (await jusqua("!!document.querySelector('.studio-prises [data-action=inspecter]')",6000))await clic('.studio-prises [data-action=inspecter]');
          const remplacer=await jusqua("document.querySelector('[data-remplacer]') && document.querySelector('.sv-validation [data-action=caler]')?.disabled",6000);
          essai('la prise refaite retrouve sa phrase mais attend un accord avant remplacement',remplacer,await texteDe('#feuille'));
          if(remplacer){
            await clic('[data-remplacer]');await dormir(300);await capture('24-remplacer');
            await clic('.sv-validation [data-action=caler]');
            const remplacee=await jusqua("window.derush.videos.liste().length===9 && !document.querySelector('.studio-prises')",7000);
            const dd=disque(),m=dd.superpositions.filter(x=>x.voix_off).map(x=>x.media);
            essai('la seconde prise remplace uniquement la voix choisie sur une autre copie',remplacee && json(m)===json([maVoix.id,seconde.id]) &&
              dd.sequences.find(s=>s.id===sourceVoix).superpositions.every(x=>x.media!==seconde.id),[m,await texteDe('#feuille')]);
          }
        }
      }
    }
    // Fenêtre de soutien du vrai éditeur. Une image livrée avec l'app tient la place de la photo,
    // les liens et le paiement sont interceptés dans la page. Aucun appel à l'association.
    await clic('#b-soutenir');
    const appelVisible = await jusqua("document.querySelector('.don-primaire') && document.querySelector('.don-projet .don-photo.vue img')", 4000);
    essai('soutenir ouvre le projet, les détails restent repliés', appelVisible &&
      await js("document.querySelectorAll('.don-plus[open]').length === 0 && !window.__appels.some(a => a.u === '/api/asso/don')"));
    if (appelVisible) {
      for (const [width, height] of [[1024, 600], [744, 595], [550, 630], [390, 740]]) {
        await cdp('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
        await dormir(270);
        const bon = await js(`(() => {
          const b = document.querySelector('.don-primaire'), r = b.getBoundingClientRect();
          const photo = document.querySelector('.don-projet .don-photos'), corps = document.querySelector('.don-corps');
          return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === b &&
            corps.scrollTop === 0 && corps.scrollWidth <= corps.clientWidth + 2 && photo.clientHeight > 120 && photo.clientWidth > 200;
        })()`);
        essai(`le bouton de don est visible sans défiler et la photo garde sa place en ${width} × ${height}`, bon);
      }
      await js("document.querySelector('.don-primaire').click()");
      essai('un seul clic ouvre la collecte prévue', await js("window.__appels.filter(a => a.u === '/api/lien' && a.corps.url === 'https://exemple.test/collecte').length === 1"));
      const unique = await js(`(() => {
        document.querySelectorAll('.don-plus summary')[1].click();
        document.querySelector('[data-libre]').click();
        document.querySelector('#don-prenom').value = 'Test';
        document.querySelector('#don-nom').value = 'Essai';
        document.querySelector('#don-anonyme').click();
        const envoyer = document.querySelector('[data-donner]');
        envoyer.click();
        document.querySelector('[data-montant="10"]').click();
        envoyer.click();
        const dons = window.__appels.filter(a => a.u === '/api/asso/don');
        return envoyer.disabled && dons.length === 1 && dons[0].corps.anonyme && !dons[0].corps.prenom && !dons[0].corps.nom;
      })()`);
      essai('le don anonyme omet le nom et les clics répétés pendant l’envoi sont ignorés', unique);
      await js("window.__finDon?.(); document.querySelector('[data-retour]').click()");
    }
    await js("document.querySelector('.don-clore')?.click()");
    await cdp('Emulation.clearDeviceMetricsOverride');
    const errs = erreursPage.filter((e) => !/favicon/i.test(e));
    essai('aucune erreur dans la page', !errs.length, errs.slice(0, 5));
    const errServeur = journalServeur.filter((l) => /TypeError|ReferenceError|SyntaxError/.test(l));
    essai('aucune erreur de programme côté serveur', !errServeur.length, errServeur.slice(0, 3));
  } catch (e) {
    essai(`l’essai de l’interface a pu aller au bout (${e.message})`, false, e.stack?.split('\n').slice(0, 4).join(' | '));
  } finally {
    try { chrome?.kill('SIGTERM'); } catch { /* déjà fermé */ }
    try { serveur?.close(); serveur?.closeAllConnections?.(); } catch { /* déjà fermé */ }
  }
  if (tombes.length) essai('aucune erreur perdue en route', false, tombes.map((e) => String(e?.message ?? e)).slice(0, 3));
}

console.log(`\n${bons}/${total} essais réussis.`);
if (bons === total) {
  await dormir(300);
  fs.rmSync(T, {recursive: true, force: true});
} else console.log(`Dossier d’essai gardé : ${T}`);
process.exit(bons === total ? 0 : 1);
