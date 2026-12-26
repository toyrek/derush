// Dérush — les essais de la vue affichée dans une conversation (MCP Apps), pour qui modifie lib/porte-ia-vue.html, la
// ressource « ui://derush/vue » (lib/guide-porte.mjs) ou la liste des outils qui la montrent (lib/porte-ia-outils.mjs) :
//   node outils/essai-vue-porte.mjs [dossier où créer le dossier d'essai]
// 1. Sans navigateur : la page ne charge rien d'ailleurs, n'écrit jamais du code de page avec une donnée, ne rappelle que
//    des outils qui lisent ; la ressource, et les outils qui la nomment seulement pour une app qui sait l'afficher.
// 2. Dans Chrome sans fenêtre (sauté s'il manque ; DERUSH_CHROME=<programme> pour en donner un) : une fausse app d'IA
//    pose la vue dans un cadre, lui parle comme la norme le dit, et lit ce qu'elle montre pour chaque outil ; des données
//    hostiles, le thème, « Actualiser », la veille pendant un montage (trente secondes d'attente), un intrus, le bac à
//    sable, la fermeture.
// DERUSH_ESSAI_CAPTURES=<dossier> garde une capture de chaque vue. Aucune IA, aucun réseau, jamais une fenêtre du système.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAISON_REELLE = os.homedir(); // Chrome garde le vrai dossier personnel ; son profil, lui, est à part
if (/^-/.test(process.argv[2] ?? '')) { console.log(`Usage : node ${path.relative(process.cwd(), process.argv[1])} [dossier temporaire]`); process.exit(0); }
const parent = path.resolve(process.argv[2] ?? os.tmpdir());
fs.mkdirSync(parent, {recursive: true});
const T = fs.mkdtempSync(path.join(fs.realpathSync(parent), 'derush-essai-vue-'));
// AVANT tout import de lib/ : ces dossiers sont lus une seule fois, au chargement
const [SUPPORT, BIBLIO, MAISON, TMP] = ['support', 'bibliotheque', 'maison', 'tmp'].map((n) => path.join(T, n));
for (const d of [SUPPORT, BIBLIO, MAISON, TMP]) fs.mkdirSync(d, {recursive: true});
Object.assign(process.env, {DERUSH_SUPPORT: SUPPORT, DERUSH_BIBLIOTHEQUE: BIBLIO, DERUSH_DRIVE: path.join(T, 'pas-de-drive'), DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1',
  HOME: MAISON, USERPROFILE: MAISON, TMPDIR: TMP, TEMP: TMP, TMP});
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];

const lib = (m) => import(pathToFileURL(path.join(D, 'lib', m)).href);
const {definitionsPour, enLecture, OUTILS_AVEC_VUE, VUE_PORTE, TYPE_VUE, DEFINITIONS} = await lib('porte-ia-outils.mjs');
const {ressourcePorte, lireVue} = await lib('guide-porte.mjs');
const {ecouterIci, portLibreIci} = await lib('outils.mjs');
const {arreterNet} = await lib('plateforme.mjs');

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
const tombes = [];
process.on('unhandledRejection', (e) => tombes.push(e));

// ——— ce qu'un outil de la porte rend à une app : le contenu structuré, ou le contenu simple quand une image voyage ———
const res = (donnees, texte = '', message = '') => ({
  content: [{type: 'text', text: [texte, json(donnees)].filter(Boolean).join('\n')}, ...(message ? [{type: 'text', text: message}] : [])],
  structuredContent: {...(texte ? {texte} : {}), donnees, ...(message ? {message_chat: message} : {})}});
const resSimple = (donnees, texte, image = null) => ({content: [...(image ? [{type: 'image', data: image, mimeType: 'image/png'}] : []), {type: 'text', text: `${texte}\n${json(donnees)}`}]});
const POINT_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const POINT = {derush: {version: '16.3.0', fenetre_ouverte: true},
  projet: {titre: 'Japon en été', dossier: 'ailleurs', format: '9:16', largeur: 1080, hauteur: 1920, fps: 30, rushes: 12, plans: 9, duree_s: 42.5, sequences: 2, sequence: 'V1', nom_sequence: 'Vidéo 1',
    derushage: {videos: 10, sans_transcription: 1}, medias: {total: 12, videos: 10, sons: 1, photos: 1, en_preparation: 2, sans_transcription: 1}},
  au_travail: {montage_ia: {ia: 'claude', modele: 'Opus', effort: null, etape: 'claude', depuis_s: 725}, import_drive: {projet: 'Japon', fait: 3, n: 12, progression: 25}, video: null},
  videos: [{video: 'japon-v2.mp4', revision: 'r2', titre: 'Version 2 de l’IA', duree_s: 34.5, note_sur_100: 72}, {video: 'japon-v1.mp4', revision: 'r1', titre: null, note_sur_100: null}],
  routines: [{routine: 'R1', nom: 'Vlog du jour', en_route: true, dernier_passage: {jour: '2026-12-26', etat: 'lance'}}],
  ensuite: [{outil: 'suivre_montage', pourquoi: 'l’IA de Dérush monte en ce moment : suis-la'}, {outil: 'importer_depuis_drive', pourquoi: 'un import est en cours'},
    {outil: 'preparer_routine', pourquoi: 'la routine « Vlog du jour »', arguments: {routine: 'R1'}}]};
const EN_COURS = {en_cours: true, etat: 'en_cours', ia: 'claude', modele: 'Opus 5.5', effort: null, niveau: 'max', relais_de: null, relais_vers: null, relais_prevu: null,
  etape: 'claude', rendu: 'T4', progression: 0.42, depuis_s: 1260, derniers_gestes: ['Lit la transcription', 'Pose le plan 3', 'Rend la vidéo'], demande: 'Monte un vlog'};
const TERMINE = {en_cours: false, etat: 'termine', ia: 'claude', modele: 'Opus 5.5', effort: null, niveau: 'max', relais_de: null, reponse: 'Voici la vidéo : un vlog de 34 secondes.',
  livraison: {version: 2, videos: [{fichier: 'japon-v2.mp4', duree_s: 34.5, largeur: 1080, hauteur: 1920}]}, versions: []};
const QUOTA = {en_cours: false, etat: 'quota_atteint', ia: 'claude', modele: 'Opus 5.5', effort: null, niveau: 'max', relais_de: null, recharge: '2026-12-27T08:00:00.000Z',
  reprise: {outil: 'reprendre_montage', reference: 'a'.repeat(64)}, reponse: '', livraison: null, versions: []};
const ROUTINE = {id: 'R2', nom: 'Vlog du Japon'};
const PASSAGE = {jour: '2026-12-26', etat: 'lance', lot: 'Jour 02 - Kyoto', medias: 4, projet: 'Vlog du Japon - Jour 02 - Kyoto - 2026-12-26', reference: 'routine-R2-2026-12-26'};
const revenir = {outil: 'preparer_routine', pourquoi: 'garde l’appel ouvert jusqu’au prochain changement', arguments: {routine: 'R2', attendre_s: 45}};
const A_LANCER = {routine: ROUTINE, jour: '2026-12-26', etat: 'a_lancer',
  matiere: {source: 'pc', lots_par: 'dossiers', total_lots: 3, lots_jamais_servis: 2, medias_nouveaux: 7, conseille: 'Jour 02 - Kyoto', lots: [
    {lot: 'Jour 02 - Kyoto', medias: 4, videos: 4, mo: 812.4, du: '2026-07-12', au: '2026-07-12', nouveaux: 4},
    {lot: 'Jour 03 - Nara', medias: 3, videos: 3, mo: 420, du: '2026-07-13', au: '2026-07-14', nouveaux: 3},
    {lot: 'Jour 01 - Osaka', medias: 5, videos: 5, mo: 900, du: '2026-07-11', au: '2026-07-11', nouveaux: 0, deja: [{jour: '2026-12-25', sujet: 'Arrivée à Osaka'}]}]},
  sujets_deja_traites: ['25 décembre : Arrivée à Osaka'],
  ensuite: [{outil: 'lancer_routine', pourquoi: 'faire partir la vidéo avec le lot conseillé (4 médias)', arguments: {routine: 'R2', lot: 'Jour 02 - Kyoto'}}]};
const EN_IMPORT = {routine: ROUTINE, jour: '2026-12-26', etat: 'import', importation: {fait: 3, nombre: 5, pct: 60}, passage: PASSAGE, ensuite: [revenir]};
const EN_MONTAGE = {routine: ROUTINE, jour: '2026-12-26', etat: 'montage', montage: {ia: 'claude', etape: 'claude', pct: 35}, passage: PASSAGE, ensuite: [revenir]};
const A_NOTER = {routine: ROUTINE, jour: '2026-12-26', etat: 'a_noter', video: {video: 'vlog-v1.mp4', revision: 'abc', duree_s: 31.2, note_sur_100: null, livraisons: 1}, passage: PASSAGE,
  ensuite: [{outil: 'analyser_pour_reseaux', pourquoi: 'faire noter la vidéo livrée', arguments: {video: 'vlog-v1.mp4', revision: 'abc'}}]};
const FINI = {routine: ROUTINE, etat: 'fini', passage: {...PASSAGE, etat: 'fini', video: 'vlog-v1.mp4', revision: 'abc', duree_s: 31.2, note_sur_100: 82, sujet: 'Les temples de Kyoto au lever du jour',
  drive: {dossier: 'Mon Drive › Dérush', fichier: 'vlog-v1.mp4'}}, depot: {ok: true, dossier: 'Mon Drive › Dérush', fichier: 'vlog-v1.mp4'}, videos_faites: 6, ensuite: []};
const MESSAGE_FINI = 'Routine « Vlog du Japon » — vidéo du samedi 26 décembre\nVidéo : « vlog-v1.mp4 » (31 s), notée 82/100.\nSujet : Les temples de Kyoto au lever du jour\nRien n’a été publié.';
const ECHEC = {routine: ROUTINE, jour: '2026-12-26', etat: 'echec', raison: 'montage', reponse: 'Le rendu a échoué.', passage: PASSAGE,
  ensuite: [{outil: 'lancer_routine', pourquoi: 'relancer ce passage', arguments: {routine: 'R2', refaire: true}}, {outil: 'noter_routine', pourquoi: 'ou abandonner ce passage', arguments: {routine: 'R2', etat: 'echec'}}]};
const SAUTE = {routine: ROUTINE, etat: 'saute', passage: {jour: '2026-12-26', etat: 'saute', medias: 0, sujet: 'Rien de neuf dans la source.'}, ensuite: []};
const LISTE = {routines: [
  {routine: 'R1', nom: 'Vlog du jour', rythme: 'tous les jours à 18 h', source: 'pc', lots: 'auto', videos_faites: 12, note_moyenne: 74, en_route: false, dernier_passage: {jour: '2026-12-25', etat: 'fini', medias: 4}},
  {routine: 'R2', nom: 'Shorts du Drive', source: 'drive', lots: 'jours', videos_faites: 0, en_route: true}]};
const FICHE = {routine: 'R1', nom: 'Vlog du jour', rythme: 'tous les jours à 18 h', source: 'pc', lots: 'auto', videos_faites: 12, note_moyenne: 74, en_route: false,
  consigne: 'Un vlog de 30 secondes, voix off, sous-titres.', ordre: 'ancien', ia: 'claude', niveau: 'max', noter: true, note_minimale: 70, drive: true,
  cree_le: '2026-12-01T10:00:00.000Z', modifie_le: '2026-12-20T10:00:00.000Z', sujets_deja_traites: ['24 décembre : Le marché'],
  passages: [{jour: '2026-12-24', etat: 'fini', medias: 4, video: 'a.mp4', revision: 'x', duree_s: 30, note_sur_100: 71, sujet: 'Le marché de Nishiki'}, {jour: '2026-12-25', etat: 'echec', medias: 3, remarque: 'forfait épuisé'}],
  tache_planifiee: 'Routine Dérush « Vlog du jour » (R1). Appelle l’outil preparer_routine du serveur MCP « derush » avec {"routine":"R1"}.'};
const LIVRAISONS = {videos: [
  {nom: 'japon-v2.mp4', titre: 'Version 2 de l’IA', origine: 'ia', version: 2, duree: 34.5, largeur: 1080, hauteur: 1920, longue: false, revision: 'r2', taille_lisible: '12 Mo', modifie_le: '2026-12-25T17:00:00.000Z',
    analyse: {score: 72, cree_le: '2026-12-25T17:30:00.000Z'}, partage: {cree_le: '2026-12-25T18:00:00.000Z', reseaux: ['tiktok', 'instagram']}},
  {nom: 'japon-v1.mp4', titre: 'Version 1 de l’IA', origine: 'ia', version: 1, duree: 31, largeur: 1080, hauteur: 1920, longue: false, revision: 'r1', taille_lisible: '10 Mo', modifie_le: '2026-12-24T17:00:00.000Z', analyse: null, partage: null}]};
const AXES = [['accroche', 'Accroche', 8], ['structure', 'Histoire', 7], ['rythme', 'Rythme', 7.5], ['son', 'Son', 6], ['texte', 'Textes à l’écran', 8], ['format', 'Format', 9], ['fin', 'Fin', 4.5], ['originalite', 'Originalité', 6.5]];
const ANALYSE = {video: 'japon-v2.mp4', longue: false, axes: AXES.map(([id, nom]) => ({id, nom, sous: '', poids: 10})), etat: 'fini', erreur: null, etapes: [], depuis_s: 0, nom_ia: null, mesures: {duree: 34.5}, precedent: null,
  resultat: {verdict: 'L’accroche tient, la fin retombe.', sujet: 'Kyoto au lever du jour', axes: AXES.map(([id, , note]) => ({id, note, constat: 'vu', conseil: '', demande: ''})),
    reseaux: {tiktok: {note: 7.5, pourquoi: 'rythme'}, instagram: {note: 7, pourquoi: 'cadre'}, youtube: {note: 6.5, pourquoi: 'fin'}},
    priorites: [{titre: 'Raccourcir la fin', gain: 'fort', demande: 'Coupe la fin.'}, {titre: 'Monter la musique', gain: 'léger', demande: 'Monte la musique.'}], tendances: [], limites: '', score: 72, web: true},
  revision: 'r2', mesures_pretes: true};
const ANALYSE_EN_COURS = {...ANALYSE, etat: 'ia', depuis_s: 95, mesures: null, resultat: null, mesures_pretes: false};
const DISTANCE = {reference: 'routine-R2-2026-12-26', titre: 'Vlog du Japon - Jour 02', rushes: 4, plans: 0, duree_s: 0, importation: {etat: 'import', fait: 1, nombre: 4, pct: 25}, monteur: null, file: null, film: null, direct: {actif: false}};
const HOSTILE = '<img src=x onerror="window.top.pirate=1"><script>window.top.pirate=1</script>';

const PAGE_HOTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Banc de la vue</title>
<style>body{margin:0;padding:18px;font:14px system-ui;background:#fff}body.sombre{background:#1f2023}iframe{display:block;width:640px;height:60px;border:1px solid rgba(128,128,128,.35);border-radius:12px}</style>
</head><body><div id="scene"></div><script>
window.hote = (() => {
  let cadre = null, capacites = {}, contexte = {}, muet = false;
  const etat = {messages: [], outils: [], contextes: [], reponses: {}, violations: []};
  const poster = (m) => cadre.contentWindow.postMessage({jsonrpc: '2.0', ...m}, '*');
  window.addEventListener('message', (e) => {
    if (!cadre || e.source !== cadre.contentWindow) return;
    const m = e.data;
    etat.messages.push(m);
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return;
    if (m.method === 'ui/initialize') { if (!muet) poster({id: m.id, result: {protocolVersion: '2026-01-26', hostInfo: {name: 'banc', version: '1'}, hostCapabilities: capacites, hostContext: contexte}}); return; }
    if (m.method === 'tools/call') {
      etat.outils.push(m.params);
      const r = etat.reponses[m.params && m.params.name];
      poster(r === undefined ? {id: m.id, error: {code: -32000, message: 'Refusé par le banc.'}} : {id: m.id, result: r});
      return;
    }
    if (m.method === 'ui/update-model-context') { etat.contextes.push(m.params); poster({id: m.id, result: {}}); return; }
    if (m.method === 'ui/notifications/size-changed' && m.params && m.params.height > 0) cadre.style.height = m.params.height + 'px';
  });
  return {
    etat,
    ouvrir(o = {}) {
      capacites = o.capacites || {}; contexte = o.contexte || {}; muet = !!o.muet;
      Object.assign(etat, {messages: [], outils: [], contextes: [], reponses: {}});
      document.body.classList.toggle('sombre', contexte.theme === 'dark');
      cadre = document.createElement('iframe');
      if (o.bac) cadre.setAttribute('sandbox', 'allow-scripts');
      cadre.src = '/vue?' + Math.random();
      if (!o.bac) cadre.addEventListener('load', () => cadre.contentDocument.addEventListener('securitypolicyviolation', (v) => etat.violations.push(v.violatedDirective + ' ' + v.blockedURI)));
      document.getElementById('scene').replaceChildren(cadre);
    },
    notifier(method, params) { poster({method, params}); },
    demander(id, method, params) { poster({id, method, params}); },
    doc() { return cadre.contentDocument; },
    // le texte d'un élément comme on le lit : chaque morceau séparé du suivant par une espace
    textes(sel) {
      const d = cadre.contentDocument;
      return [...d.querySelectorAll(sel)].map((e) => {
        const morceaux = [], marcheur = d.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        while (marcheur.nextNode()) morceaux.push(marcheur.currentNode.nodeValue);
        return morceaux.join(' ').replace(/\\s+/g, ' ').trim();
      });
    },
    cadre() { const r = cadre.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; },
    intrus(message) {
      const autre = document.createElement('iframe');
      autre.style.display = 'none';
      autre.srcdoc = '<script>parent.frames[0].postMessage(' + JSON.stringify(message).replace(/</g, '\\\\u003c') + ', "*")</' + 'script>';
      document.body.append(autre);
    },
  };
})();
</script></body></html>`;
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'";

let chrome = null, serveur = null, fermerChrome = null;
try {
  titre('1. La page, sans navigateur');
  const page = lireVue();
  const style = /<style>([\s\S]*?)<\/style>/.exec(page)?.[1] ?? '', script = /<script>([\s\S]*?)<\/script>/.exec(page)?.[1] ?? '';
  essai('la page est là, en un seul fichier léger', page.length > 5000 && Buffer.byteLength(page) < 60000 && !!style && !!script, Buffer.byteLength(page));
  const adresses = (page.match(/https?:\/\/[^\s"'<>)]+/g) ?? []).filter((a) => a !== 'http://www.w3.org/2000/svg');
  essai('elle ne nomme aucune adresse d’un site', !adresses.length, adresses);
  const balises = page.match(/<(script[^>]*\ssrc|link|iframe|object|embed|base|form|meta[^>]*http-equiv)\b/gi) ?? [];
  essai('elle ne charge ni script, ni feuille de style, ni cadre', !balises.length && (page.match(/<script/g) ?? []).length === 1, balises);
  const styleDehors = style.match(/@import|@font-face|url\(/gi) ?? [];
  essai('son style ne va rien chercher (ni police, ni image)', !styleDehors.length, styleDehors);
  const interdits = script.match(/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|eval|Function|localStorage|sessionStorage|indexedDB|cookie|innerHTML|outerHTML|insertAdjacentHTML|srcdoc|open)\s*[(=.]|document\.write|\bimport\s*\(/g) ?? [];
  essai('son script n’appelle aucun site, ne garde rien et n’écrit jamais du code de page', !interdits.length, interdits);
  essai('elle n’écoute que l’app qui l’affiche', /e\.source !== HOTE/.test(script) && /const HOTE = window\.parent/.test(script));
  const lectures = [...(/const LECTURES = \{([\s\S]*?)\n  \};/.exec(script)?.[1] ?? '').matchAll(/\['([a-z_]+)',/g)].map((m) => m[1]);
  const connus = new Set(DEFINITIONS.map((d) => d.name));
  essai('pour se remettre à jour, elle ne rappelle que des outils qui existent et qui lisent', lectures.length >= 7 && lectures.every((n) => connus.has(n) && enLecture(n)), lectures.filter((n) => !connus.has(n) || !enLecture(n)));
  essai('ces outils sont de ceux qui montrent la vue', lectures.every((n) => OUTILS_AVEC_VUE.has(n)), lectures.filter((n) => !OUTILS_AVEC_VUE.has(n)));

  const lue = ressourcePorte('resources/read', {uri: VUE_PORTE}, false, {protocole: '2025-11-25', vues: true});
  essai('la ressource « ui://derush/vue » rend cette page, au type des vues, avec une bordure', lue.contents?.[0]?.text === page && lue.contents[0].mimeType === TYPE_VUE
    && lue.contents[0].uri === VUE_PORTE && lue.contents[0]._meta?.ui?.prefersBorder === true && !lue.contents[0]._meta.ui.csp, lue.contents?.[0]?._meta);
  const listee = (vues) => ressourcePorte('resources/list', {}, false, {protocole: '2025-11-25', vues}).resources.some((r) => r.uri === VUE_PORTE);
  essai('elle n’est listée que pour une app qui sait afficher les vues', listee(true) && !listee(false));
  const avecVue = (o) => definitionsPour('2025-11-25', false, o).filter((d) => d._meta?.ui).map((d) => d.name).sort();
  essai('les outils ne nomment la vue que pour une telle app', json(avecVue({vues: true})) === json([...OUTILS_AVEC_VUE].sort()) && !avecVue({vues: false}).length && !avecVue({}).length, avecVue({vues: true}));
  essai('chacun la nomme comme la norme le dit', definitionsPour('2025-11-25', false, {vues: true}).filter((d) => d._meta?.ui).every((d) => d._meta.ui.resourceUri === VUE_PORTE && Object.keys(d._meta).length === 1));
  essai('un outil qui montre la vue rend toujours des données lisibles sans elle', [...OUTILS_AVEC_VUE].every((n) => connus.has(n)));

  const {navigateurToile} = await lib('toile.mjs');
  const CHROME = navigateurToile();
  if (!CHROME) console.log('\n  – la vue dans Chrome : sautée (Chrome introuvable ; DERUSH_CHROME=<programme> pour en donner un)');
  else {
    const CAPTURES = process.env.DERUSH_ESSAI_CAPTURES ? path.resolve(process.env.DERUSH_ESSAI_CAPTURES) : null;
    serveur = http.createServer((req, rep) => {
      const chemin = new URL(req.url, 'http://x').pathname;
      if (chemin === '/hote') { rep.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); rep.end(PAGE_HOTE); return; }
      if (chemin === '/favicon.ico') { rep.writeHead(204); rep.end(); return; }
      if (chemin === '/vue') { rep.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'cache-control': 'no-store'}); rep.end(page); return; }
      rep.writeHead(404); rep.end();
    });
    const portHote = await ecouterIci(serveur);
    const PORT = await portLibreIci();
    chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--mute-audio', `--user-data-dir=${path.join(T, 'chrome')}`, '--window-size=720,1400', `--remote-debugging-port=${PORT}`, 'about:blank'],
      {stdio: 'ignore', env: {...process.env, HOME: MAISON_REELLE, USERPROFILE: MAISON_REELLE}});
    let ws = null;
    for (let i = 0; i < 120 && !ws; i++) {
      try { ws = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((e) => e.type === 'page')?.webSocketDebuggerUrl; } catch { /* Chrome démarre */ }
      if (!ws) await dormir(150);
    }
    if (!ws) throw new Error('Chrome ne répond pas');
    const sock = new WebSocket(ws);
    await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
    let num = 0;
    const attente = new Map();
    const erreursPage = [];
    sock.onmessage = (e) => {
      const j = JSON.parse(e.data);
      if (j.id && attente.has(j.id)) { attente.get(j.id)(j); attente.delete(j.id); }
      if (j.method === 'Runtime.exceptionThrown') erreursPage.push(j.params.exceptionDetails.exception?.description ?? j.params.exceptionDetails.text);
      if (j.method === 'Runtime.consoleAPICalled' && j.params.type === 'error') erreursPage.push(j.params.args.map((a) => a.value ?? a.description).join(' '));
      if (j.method === 'Log.entryAdded' && ['error', 'warning'].includes(j.params.entry.level)) erreursPage.push(`${j.params.entry.source} : ${j.params.entry.text}`);
    };
    const cdp = (method, params = {}) => new Promise((ok, ko) => { const id = ++num; attente.set(id, (j) => (j.error ? ko(new Error(`${method} : ${j.error.message}`)) : ok(j.result))); sock.send(json({id, method, params})); });
    const js = async (expr) => { const r = await cdp('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(`JS : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
    const jusqua = async (expr, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(`!!(${expr})`)) return true; await dormir(50); } return false; };
    const capture = async (nom) => {
      if (!CAPTURES) return;
      await dormir(700);
      fs.mkdirSync(CAPTURES, {recursive: true});
      const c = await js('hote.cadre()');
      const {data} = await cdp('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true, clip: {x: Math.max(0, c.x - 12), y: Math.max(0, c.y - 12), width: c.width + 24, height: c.height + 24, scale: 2}});
      fs.writeFileSync(path.join(CAPTURES, `${nom}.png`), Buffer.from(data, 'base64'));
    };
    fermerChrome = () => cdp('Browser.close');
    await cdp('Runtime.enable');
    await cdp('Page.enable');
    await cdp('Log.enable');
    await cdp('Page.navigate', {url: `http://127.0.0.1:${portHote}/hote`});
    if (!await jusqua('window.hote')) throw new Error('la page du banc ne s’ouvre pas');

    // ——— piloter la fausse app ———
    const LISENT = {serverTools: {}, updateModelContext: {text: {}}};
    const recus = (methode) => js(`hote.etat.messages.filter((m) => m && m.method === ${json(methode)}).map((m) => m.params ?? null)`);
    const ouvrir = async (o = {}) => {
      await js(`hote.ouvrir(${json({capacites: LISENT, contexte: {theme: 'light'}, ...o})})`);
      return o.muet ? jusqua("hote.etat.messages.some((m) => m && m.method === 'ui/initialize')") : jusqua("hote.etat.messages.some((m) => m && m.method === 'ui/notifications/initialized')");
    };
    const montrer = async (resultat) => { await js(`hote.notifier('ui/notifications/tool-result', ${json(resultat)})`); await dormir(90); };
    const textes = (sel) => js(`hote.textes(${json(sel)})`);
    const un = async (sel) => (await textes(sel))[0] ?? '';
    const combien = (sel) => js(`hote.doc().querySelectorAll(${json(sel)}).length`);
    const dans = (expr) => js(`(() => { const d = hote.doc(); return ${expr}; })()`);
    const tete = async () => [await un('#titre'), await un('#sous'), (await textes('#etat .pastille')).join(' | ')];
    const barres = () => dans("[...d.querySelectorAll('#corps .barre')].map((b) => b.getAttribute('aria-valuenow'))");

    titre('2. La vue et l’app se parlent');
    essai('la vue se présente à l’app, puis dit qu’elle est prête', await ouvrir());
    const init = (await recus('ui/initialize'))[0];
    essai('elle parle la version publiée des vues, sans rien demander de plus', init?.protocolVersion === '2026-01-26' && typeof init.appInfo?.name === 'string' && typeof init.appInfo.version === 'string'
      && json(init.appCapabilities) === '{}', init);
    const ordre = await js("hote.etat.messages.map((m) => m && m.method).filter(Boolean)");
    essai('« prête » ne part qu’après la réponse de l’app', ordre.indexOf('ui/initialize') === 0 && ordre.indexOf('ui/notifications/initialized') > 0, ordre);
    essai('avant la réponse de l’outil, elle dit qu’elle attend', /prépare sa réponse/.test(await un('#corps')) && await dans("d.getElementById('actualiser').hidden"));
    await js("hote.notifier('ui/notifications/tool-input', {arguments: {}})");
    await dormir(80);
    essai('la demande reçue, une barre d’attente', await combien('#corps .barre.floue') === 1);
    essai('le style en ligne s’applique sous une politique stricte', await dans("getComputedStyle(d.querySelector('.barre')).borderRadius") !== '0px');

    titre('3. Le point');
    await montrer(res(POINT, '« Japon en été » est ouvert.'));
    essai('le titre du projet, la version, la fenêtre', json(await tete()) === json(['Japon en été', 'Le point · Dérush 16.3.0', 'Fenêtre ouverte']), await tete());
    essai('les chiffres du projet, et ce qui se prépare encore', json(await textes('.tuile')) === json(['12 médias', '9 plans', '0:43 montage', '2 vidéos'])
      && (await textes('#corps > .phrase'))[0] === 'Vidéo 1 · 1080 × 1920 · 30 i/s · 2 médias en préparation · 1 sans transcription', [await textes('.tuile'), await textes('#corps > .phrase')]);
    essai('le thème clair de l’app est pris, même sur un système sombre', await dans('d.documentElement.dataset.theme') === 'light' && await dans('getComputedStyle(d.documentElement).colorScheme') === 'light',
      await dans('getComputedStyle(d.documentElement).colorScheme'));
    essai('ce qui travaille, avec ses barres', (await textes('.rang .nom')).slice(0, 2).join(' | ') === 'Claude monte | Import depuis le Drive' && json(await barres()) === json([null, '25']), [await textes('.rang .nom'), await barres()]);
    essai('les dernières vidéos et leur note', (await textes('.rang')).some((t) => /Version 2 de l’IA.*0:35.*72 \/ 100/.test(t)) && (await textes('.rang')).some((t) => /japon-v1\.mp4.*pas notée/.test(t)), await textes('.rang'));
    essai('les routines', (await textes('.rang')).some((t) => /Vlog du jour.*26 décembre.*en route/.test(t)), await textes('.rang'));
    essai('la suite proposée, en deux lignes au plus', json(await textes('.suite code')) === json(['suivre_montage', 'importer_depuis_drive']), await textes('.suite code'));
    const hauteurVue = await dans("Math.ceil(d.getElementById('vue').getBoundingClientRect().height)");
    await jusqua(`hote.etat.messages.some((m) => m.method === 'ui/notifications/size-changed' && m.params.height === ${hauteurVue})`, 3000);
    const hauteurs = (await recus('ui/notifications/size-changed')).map((p) => p?.height);
    essai('elle dit sa hauteur à l’app', hauteurs.length >= 2 && hauteurs.at(-1) > 250 && hauteurs.at(-1) === hauteurVue && hauteurs.every((h) => Number.isInteger(h)), [hauteurs, hauteurVue]);
    essai('« Actualiser » et l’heure sont là', !(await dans("d.getElementById('actualiser').hidden")) && /^Vu à \d\d:\d\d$/.test(await un('#heure')), await un('#heure'));
    await capture('point-clair');

    titre('4. Des données hostiles');
    await montrer(res({...POINT, projet: {...POINT.projet, titre: HOSTILE, nom_sequence: HOSTILE}, videos: [{video: HOSTILE, revision: 'r', titre: HOSTILE, note_sur_100: 50}],
      routines: [{routine: 'R1', nom: HOSTILE, en_route: false}], ensuite: [{outil: HOSTILE, pourquoi: HOSTILE}, {outil: 'lire_projet', pourquoi: HOSTILE}]}, HOSTILE, HOSTILE));
    essai('un titre qui ressemble à du code reste du texte', (await un('#titre')).startsWith('<img src=x') && await combien('img') === 0 && await combien('script') === 1 && await js('window.pirate') === undefined,
      [await un('#titre'), await combien('img'), await combien('script')]);
    essai('un nom d’outil qui n’en est pas un n’est pas montré', json(await textes('.suite code')) === json(['lire_projet']), await textes('.suite code'));
    await montrer({content: [{type: 'image', data: 'javascript:alert(1)', mimeType: 'image/svg+xml'}, {type: 'image', data: POINT_PNG, mimeType: 'text/html'}, {type: 'text', text: 'Fait.'}]});
    essai('une image d’un type inattendu n’est pas affichée', await combien('img') === 0 && await un('#corps') === 'Fait.', await un('#corps'));

    titre('5. Le suivi d’un montage');
    await montrer(res(EN_COURS, 'Claude travaille depuis 21 min.'));
    essai('en cours : qui monte, avec quel réglage', json(await tete()) === json(['Montage en cours', 'Claude · Opus 5.5 · niveau max', 'en cours']), await tete());
    essai('l’étape, la part faite, le temps', await un('#corps .phrase.fort') === 'Création de la vidéo · 42 % · depuis 21 min' && json(await barres()) === json(['42']), [await un('#corps .phrase.fort'), await barres()]);
    essai('ses derniers gestes', json(await textes('.gestes li')) === json(EN_COURS.derniers_gestes), await textes('.gestes li'));
    await capture('suivi-clair');
    await montrer(resSimple({...EN_COURS, progression: 0.5}, 'Claude travaille.', POINT_PNG));
    essai('avec une image du montage (contenu simple) : l’image et les données sont lues', await dans("d.querySelector('#corps img.image')?.src.startsWith('data:image/png;base64,')") === true
      && json(await barres()) === json(['50']) && await dans("d.querySelector('#corps img.image').alt") === 'Une image du montage', await barres());
    await montrer(res({en_cours: true, ia: 'codex', niveau: 'max', modele: 'GPT-6.3 Astra', effort: 'max', relais_de: null, relais_prevu: null, hollywood: false}, 'C’est parti.'));
    essai('juste après la demande : « C’est parti », sans mesure', json(await tete()) === json(['Montage en cours', 'ChatGPT · GPT-6.3 Astra · niveau max', 'en cours'])
      && await un('#corps .phrase.fort') === 'C’est parti' && json(await barres()) === json([null]), [await tete(), await un('#corps .phrase.fort')]);
    await montrer(res({...EN_COURS, etat: 'relais_en_cours', relais_vers: 'codex'}, 'Dérush passe le montage.'));
    essai('un passage de relais est dit', (await un('#titre')) === 'Passage de relais' && (await textes('#corps .phrase')).includes('Dérush passe le montage à ChatGPT.'), await textes('#corps .phrase'));
    await montrer(res(TERMINE, 'Fini : la vidéo est « japon-v2.mp4 ».'));
    essai('terminé : la vidéo livrée et la réponse du monteur', json(await tete()) === json(['Montage terminé', 'Claude · Opus 5.5 · niveau max', 'terminé'])
      && /^japon-v2\.mp4 0:35 · 1080 × 1920 version 2$/.test(await un('.rang')) && await un('.bloc') === TERMINE.reponse, [await tete(), await un('.rang'), await un('.bloc')]);
    await montrer(res(QUOTA, 'Montage en pause sur quota.'));
    essai('forfait épuisé : dit, avec la recharge, sans rien proposer d’autre', json(await tete()) === json(['Montage en pause', 'Claude · Opus 5.5 · niveau max', 'forfait épuisé'])
      && /Le forfait de l’IA est épuisé \(recharge le 27 déc\.\)/.test(await un('#corps .phrase')), await un('#corps .phrase'));
    await montrer(res({en_cours: false, etat: 'aucune', ia: null, modele: null, effort: null, niveau: null, relais_de: null, reponse: null, livraison: null, versions: []}, 'Aucune demande de montage.'));
    essai('aucun montage : dit simplement', (await un('#titre')) === 'Aucun montage en cours' && await un('#corps .phrase') === 'Aucune demande de montage.', await un('#corps'));

    titre('6. Une routine, étape par étape');
    const etapes = () => dans("[...d.querySelectorAll('.etapes li')].map((l) => l.className || '-').join(' ')");
    await montrer(res(A_LANCER, 'Routine « Vlog du Japon » : rien n’est encore lancé aujourd’hui.'));
    essai('à lancer : son nom, le jour, l’état', (await tete())[0] === 'Vlog du Japon' && /^Routine · \S+ 26 décembre$/.test((await tete())[1]) && (await tete())[2] === 'à lancer', await tete());
    essai('cinq étapes, la première en cours', await etapes() === 'ici - - - -' && json(await textes('.etapes li')) === json(['Matière', 'Rushes', 'Montage', 'Note', 'Fini']), await etapes());
    essai('la matière neuve, par lots', (await textes('.etiquette')).includes('Matière · 7 médias nouveaux dans 2 lots') && await combien('.section .rang') === 3, await textes('.etiquette'));
    essai('le lot conseillé est mis en avant, un lot déjà servi est dit', /^Jour 02 - Kyoto 4 médias · 812 Mo · \S+ 12 juillet conseillé$/.test((await textes('.rang.choisi'))[0] ?? '')
      && (await textes('.rang')).some((t) => /^Jour 03 - Nara 3 médias · 420 Mo · du 13 juil\. au 14 juil\.$/.test(t)) && (await textes('.rang')).some((t) => /Jour 01 - Osaka.*déjà servi$/.test(t)), await textes('.rang'));
    essai('ce que l’agent fera ensuite', json(await textes('.suite code')) === json(['lancer_routine']) && /lot conseillé \(4 médias\)/.test(await un('.suite span')), await textes('.suite .ligne'));
    await capture('routine-a-lancer-clair');
    await montrer(res(EN_IMPORT, 'Les rushes arrivent.'));
    essai('import : deuxième étape, les rushes comptés', await etapes() === 'faite ici - - -' && (await textes('#corps .phrase')).includes('3 sur 5 médias') && json(await barres()) === json(['60']) && (await tete())[2] === 'import', [await etapes(), await barres()]);
    await montrer(res(EN_MONTAGE, 'Le monteur travaille.'));
    essai('montage : troisième étape, qui monte et où il en est', await etapes() === 'faite faite ici - -' && (await textes('#corps .phrase')).includes('Claude · Montage · 35 %') && json(await barres()) === json(['35']), [await etapes(), await textes('#corps .phrase')]);
    await montrer(res(A_NOTER, 'Une vidéo est livrée.'));
    essai('vidéo livrée : quatrième étape, pas encore notée', await etapes() === 'faite faite faite ici -' && /^vlog-v1\.mp4 0:31 pas encore notée$/.test(await un('.rang')) && (await tete())[2] === 'livrée', [await etapes(), await un('.rang')]);
    await montrer(res(FINI, 'Passage fermé.', MESSAGE_FINI));
    essai('fini : tout est fait, la note dans son anneau', await etapes() === 'faite faite faite faite faite' && await un('.anneau .valeur b') === '82' && await dans("d.querySelector('.anneau').getAttribute('aria-label')") === 'Note : 82 sur 100'
      && await dans("d.querySelector('.anneau').classList.contains('vert')"), [await etapes(), await un('.anneau .valeur b')]);
    essai('le sujet, le dépôt sur le Drive, le compte des vidéos', await un('.verdict .nom') === 'Les temples de Kyoto au lever du jour' && json(await textes('.verdict .pastille')) === json(['sur le Drive', '6 vidéos en tout']), await textes('.verdict .pastille'));
    essai('le compte rendu à donner à la personne, une seule fois', json(await textes('.bloc')) === json([MESSAGE_FINI.replace(/\s+/g, ' ')]) && (await textes('.etiquette')).includes('À donner à la personne'), await textes('.bloc'));
    await capture('routine-fini-clair');
    await montrer(res({...FINI, sous_le_seuil: true, depot: {ok: false, raison: 'Drive absent'}, passage: {...FINI.passage, drive: undefined, note_sur_100: 52}}, 'Passage fermé.'));
    essai('une note sous le seuil et un dépôt raté se voient', json(await textes('.verdict .pastille')) === json(['sous la note minimale', 'dépôt sur le Drive raté', '6 vidéos en tout'])
      && await dans("d.querySelector('.anneau').classList.contains('rouge')"), await textes('.verdict .pastille'));
    await montrer(res(ECHEC, 'Le passage a échoué.'));
    essai('échec : l’étape en cause en alerte, ce qu’a dit le monteur', await etapes() === 'faite faite alerte - -' && await combien('#corps .phrase.alerte') === 1 && await un('.bloc') === 'Le rendu a échoué.' && (await tete())[2] === 'échec', [await etapes(), await tete()]);
    await montrer(res(SAUTE, 'Noté : pas de vidéo.'));
    essai('un passage sauté : pas d’étapes, la raison', await combien('.etapes') === 0 && json(await textes('#corps .phrase')) === json(['Pas de vidéo pour ce passage.', 'Rien de neuf dans la source.']) && (await tete())[2] === 'sautée', await textes('#corps .phrase'));

    titre('7. Les routines, les vidéos, la note, le montage à distance');
    await montrer(res(LISTE, '2 routines.'));
    essai('la liste des routines', json(await tete()) === json(['Routines', '2 routines', '']) && json(await textes('.rang')) === json(['Vlog du jour tous les jours à 18 h · 12 vidéos · note moyenne 74 · dossier du PC faite', 'Shorts du Drive 0 vidéo · Google Drive en route']), await textes('.rang'));
    await montrer(res({routines: [], ensuite: [{outil: 'lister_sources_montage', pourquoi: 'trouver la source'}, {outil: 'enregistrer_routine', pourquoi: 'créer la routine'}]}, 'Aucune routine.'));
    essai('aucune routine : dit, avec la suite', /^Aucune routine pour l’instant/.test(await un('#corps .phrase')) && json(await textes('.suite code')) === json(['lister_sources_montage', 'enregistrer_routine']), await un('#corps'));
    await montrer(res(FICHE, 'Routine « Vlog du jour ».'));
    essai('la fiche d’une routine : ses chiffres, sa consigne', json(await tete()) === json(['Vlog du jour', 'Routine · tous les jours à 18 h', '']) && json(await textes('.tuile')) === json(['12 vidéos faites', '74 note moyenne', '70 note minimale', 'Claude monteur'])
      && (await textes('.bloc'))[0] === FICHE.consigne, [await tete(), await textes('.tuile')]);
    essai('ses derniers passages, le plus récent d’abord, et la phrase de la tâche planifiée', /^\S+ 25 décembre forfait épuisé échec$/.test((await textes('.rang'))[0]) && /^Le marché de Nishiki \S+ 24 décembre · 0:30 71 \/ 100$/.test((await textes('.rang'))[1])
      && await un('.bloc.mono') === FICHE.tache_planifiee, await textes('.rang'));
    await montrer(res(LIVRAISONS, 'Choisis la vidéo.'));
    essai('les vidéos livrées : durée, taille, note, plan de partage', json(await tete()) === json(['Vidéos livrées', '2 vidéos', '']) && /^72 sur 100 Version 2 de l’IA japon-v2\.mp4 · 0:35 · 1080 × 1920 · 12 Mo · 25 déc\. plan de partage$/.test((await textes('.rang'))[0])
      && /Version 1 de l’IA.*pas notée$/.test((await textes('.rang'))[1]), await textes('.rang'));
    await capture('livraisons-clair');
    await montrer(res({videos: []}, 'Aucune livraison.'));
    essai('aucune vidéo : dit', await un('#corps .phrase') === 'Aucune vidéo livrée dans ce projet pour l’instant.');
    await montrer(res(ANALYSE, 'Analyse terminée.'));
    essai('la note : sur 100, le verdict, le sujet', json(await tete()) === json(['Note de la vidéo', 'japon-v2.mp4', 'à améliorer']) && await un('.anneau .valeur b') === '72' && await un('.verdict .nom') === 'Kyoto au lever du jour'
      && await un('.verdict .phrase') === 'L’accroche tient, la fin retombe.' && await dans("d.querySelector('.anneau').classList.contains('orange')"), await tete());
    essai('les huit axes, chacun avec sa barre et sa couleur', json(await textes('.axe .nom')) === json(AXES.map((a) => a[1])) && json(await textes('.axe .val')) === json(AXES.map((a) => `${String(a[2]).replace('.', ',')} / 10`))
      && json(await barres()) === json(AXES.map((a) => String(Math.round(a[2] * 10)))) && await dans("d.querySelectorAll('.axe.vert').length + '/' + d.querySelectorAll('.axe.orange').length + '/' + d.querySelectorAll('.axe.rouge').length") === '4/3/1',
      [await textes('.axe .val'), await barres()]);
    essai('les réseaux et les priorités', json(await textes('.section .pastilles .pastille')) === json(['TikTok 7,5', 'Instagram 7', 'YouTube 6,5']) && json(await textes('.rang')) === json(['Raccourcir la fin gain fort', 'Monter la musique gain léger']), await textes('.rang'));
    await capture('analyse-clair');
    await montrer(res(ANALYSE_EN_COURS, 'Analyse : ia.'));
    essai('une analyse en cours : dit, avec une barre', json(await tete()) === json(['Analyse en cours', 'japon-v2.mp4', 'en cours']) && /^L’IA regarde la vidéo et la note… depuis 2 min$/.test(await un('#corps .phrase')) && await combien('.barre.floue') === 1, await un('#corps'));
    await montrer(res({...ANALYSE_EN_COURS, etat: 'erreur', erreur: 'L’analyse rendue est incomplète. Réessaie.'}, 'x'));
    essai('une analyse ratée : son erreur', (await tete())[2] === 'erreur' && await un('#corps .phrase.alerte') === 'L’analyse rendue est incomplète. Réessaie.');
    await montrer(res({...ANALYSE_EN_COURS, etat: 'rien'}, 'Analyse : rien.'));
    essai('une vidéo pas encore notée', (await tete())[2] === 'pas encore notée' && await un('#corps .phrase') === 'Analyse : rien.', await tete());
    await montrer(res(DISTANCE, 'Le PC importe les rushes. 1 sur 4.', 'Voir le montage en direct (lien privé)'));
    essai('un montage à distance : le projet, l’import, le message à donner', json(await tete()) === json(['Vlog du Japon - Jour 02', 'Montage à distance', 'en cours']) && (await textes('#corps .phrase')).includes('1 sur 4')
      && json(await barres()) === json(['25']) && await un('.bloc') === 'Voir le montage en direct (lien privé)', [await tete(), await textes('#corps .phrase')]);
    await montrer({content: [{type: 'text', text: 'Routine inconnue : R9.'}], isError: true});
    essai('un refus de Dérush : dit en clair, sans bouton', json(await tete()) === json(['Dérush', 'Dérush n’a pas pu répondre', 'à revoir']) && await un('#corps .phrase.alerte') === 'Routine inconnue : R9.' && await dans("d.getElementById('actualiser').hidden"), await tete());
    await montrer(res({arrete: true}, 'L’IA de Dérush s’arrête.'));
    essai('des données sans vue prévue : la phrase de Dérush', await un('#corps .phrase') === 'L’IA de Dérush s’arrête.' && await dans("d.getElementById('actualiser').hidden"));

    titre('8. « Actualiser », et la veille pendant un montage');
    await montrer(res(A_LANCER, 'x'));
    await js(`hote.etat.reponses.preparer_routine = ${json(res(EN_IMPORT, 'Les rushes arrivent.'))}`);
    await dans("d.getElementById('actualiser').click()");
    essai('un clic relit la routine par l’outil qui lit, avec son identifiant', await jusqua('hote.etat.outils.length === 1') && json(await js('hote.etat.outils')) === json([{name: 'preparer_routine', arguments: {routine: 'R2'}}]), await js('hote.etat.outils'));
    essai('la vue montre la nouvelle étape', await jusqua("hote.doc().querySelectorAll('.etapes li.faite').length === 1") && await etapes() === 'faite ici - - -', await etapes());
    await js(`hote.etat.reponses.preparer_routine = ${json(res(LIVRAISONS, 'autre chose'))}`);
    await dans("d.getElementById('actualiser').click()");
    await jusqua('hote.etat.outils.length === 2');
    await dormir(150);
    essai('une réponse d’une autre forme : la vue garde ce qu’elle montre, le bouton reste', await etapes() === 'faite ici - - -' && !(await dans("d.getElementById('actualiser').hidden")) && !(await dans("d.getElementById('actualiser').disabled")));
    for (const [nom, donnees, attendu] of [['le point', POINT, {name: 'faire_le_point', arguments: {}}], ['les routines', LISTE, {name: 'lire_routines', arguments: {}}], ['une fiche', FICHE, {name: 'lire_routines', arguments: {routine: 'R1'}}],
      ['les vidéos', LIVRAISONS, {name: 'lister_livraisons', arguments: {}}], ['la note', ANALYSE, {name: 'lire_analyse_reseaux', arguments: {video: 'japon-v2.mp4', revision: 'r2'}}],
      ['le montage à distance', DISTANCE, {name: 'etat_montage_distance', arguments: {reference: 'routine-R2-2026-12-26'}}], ['le suivi', TERMINE, {name: 'suivre_montage', arguments: {}}]]) {
      await montrer(res(donnees, 'x'));
      const avant = await js('hote.etat.outils.length');
      await dans("d.getElementById('actualiser').click()");
      await jusqua(`hote.etat.outils.length === ${avant + 1}`);
      essai(`${nom} : relu par ${attendu.name}`, json((await js('hote.etat.outils')).at(-1)) === json(attendu), (await js('hote.etat.outils')).at(-1));
      await dormir(120);
    }
    await montrer(res({...A_LANCER, routine: {id: 'R2; rm', nom: 'x'}}, 'x'));
    essai('un identifiant de routine d’une autre forme : pas de bouton', await dans("d.getElementById('actualiser').hidden"));

    console.log('  … la veille : trente secondes d’attente');
    await ouvrir();
    await montrer(res(EN_COURS, 'Claude travaille.'));
    await js(`hote.etat.reponses.suivre_montage = ${json(res(TERMINE, 'Fini : la vidéo est « japon-v2.mp4 ».'))}; hote.etat.outils.length = 0; hote.etat.contextes.length = 0`);
    const depart = Date.now();
    const relu = await jusqua('hote.etat.outils.length >= 1', 40000);
    essai('pendant un montage, la vue relit toute seule, au bout de trente secondes', relu && Date.now() - depart > 25000 && json(await js('hote.etat.outils')) === json([{name: 'suivre_montage', arguments: {}}]), [Date.now() - depart, await js('hote.etat.outils')]);
    essai('le montage fini, elle le montre', await jusqua("hote.doc().getElementById('titre').textContent === 'Montage terminé'"), await un('#titre'));
    essai('et l’IA de la conversation l’apprend, une fois', await jusqua('hote.etat.contextes.length === 1') && json(await js('hote.etat.contextes')) === json([{content: [{type: 'text', text: 'Dérush, mis à jour dans la vue : Fini : la vidéo est « japon-v2.mp4 ».'}]}]), await js('hote.etat.contextes'));

    titre('9. Le thème de l’app');
    essai('la vue s’ouvre en sombre quand l’app le dit', await ouvrir({contexte: {theme: 'dark', toolInfo: {tool: {name: 'faire_le_point'}}, styles: {variables: {'--color-text-primary': '#fafafa', '--mauvaise': 'url(http://exemple.invalid/x)', 'pas-une-variable': 'red', '--font-sans': 'Georgia, serif'}}}})
      && await dans('d.documentElement.dataset.theme') === 'dark' && await dans('getComputedStyle(d.documentElement).colorScheme') === 'dark');
    await montrer(res(POINT, 'x'));
    essai('les couleurs et la police de l’app sont prises', await dans("d.documentElement.style.getPropertyValue('--color-text-primary')") === '#fafafa' && await dans("getComputedStyle(d.getElementById('titre')).color") === 'rgb(250, 250, 250)'
      && /Georgia/.test(await dans('getComputedStyle(d.body).fontFamily')), await dans("getComputedStyle(d.getElementById('titre')).color"));
    essai('une valeur qui irait chercher ailleurs est refusée', await dans("d.documentElement.style.getPropertyValue('--mauvaise')") === '' && await dans("d.documentElement.style.getPropertyValue('pas-une-variable')") === '');
    await capture('point-sombre');
    await montrer(res(ANALYSE, 'x'));
    await capture('analyse-sombre');
    await montrer(res(FINI, 'x', MESSAGE_FINI));
    await capture('routine-fini-sombre');
    await js("hote.notifier('ui/notifications/host-context-changed', {theme: 'light'})");
    essai('l’app change de thème : la vue suit', await jusqua("hote.doc().documentElement.dataset.theme === 'light'") && await dans('getComputedStyle(d.documentElement).colorScheme') === 'light');
    essai('sans thème donné par l’app, la vue prend celui du système', await ouvrir({contexte: {}}) && await dans('d.documentElement.dataset.theme') === await js("matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'"));

    titre('10. Ce que la vue refuse');
    essai('une app qui ne relaie pas les outils : pas de bouton, aucun appel', await ouvrir({capacites: {}}) && (await montrer(res(EN_COURS, 'x')), await dans("d.getElementById('actualiser').hidden")) && await js('hote.etat.outils.length') === 0);
    await ouvrir();
    await montrer(res(POINT, 'x'));
    await js(`hote.intrus(${json({jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: res({...POINT, projet: {...POINT.projet, titre: 'INTRUS'}}, 'x')})})`);
    await dormir(400);
    essai('un message d’une autre fenêtre que l’app est ignoré', await un('#titre') === 'Japon en été', await un('#titre'));
    await js("hote.demander('p1', 'ping', {}); hote.demander('p2', 'ui/inconnue', {})");
    essai('elle répond à un signe de vie, et refuse une demande inconnue', await jusqua("hote.etat.messages.some((m) => m.id === 'p2')") && json(await js("hote.etat.messages.filter((m) => m.id === 'p1' || m.id === 'p2').map((m) => [m.id, m.result ?? null, m.error?.code ?? null])")) === json([['p1', {}, null], ['p2', null, -32601]]));
    await js("hote.demander('f1', 'ui/resource-teardown', {})");
    essai('à la fermeture, elle répond', await jusqua("hote.etat.messages.some((m) => m.id === 'f1' && m.result)"));
    await montrer(res(TERMINE, 'x'));
    essai('et n’écoute plus rien ensuite', await un('#titre') === 'Japon en été', await un('#titre'));

    essai('une app qui ne répond pas : la vue ne dit pas « prête » et ne demande rien', await ouvrir({muet: true}) && (await dormir(600), json(await js("hote.etat.messages.map((m) => m.method).filter((m) => m !== 'ui/notifications/size-changed')")) === json(['ui/initialize'])), await js("hote.etat.messages.map((m) => m.method)"));

    titre('11. Dans un bac à sable, comme chez une vraie app');
    essai('sans aucun droit que celui de lancer son script, elle se présente', await ouvrir({bac: true}));
    await js(`hote.notifier('ui/notifications/tool-result', ${json(res(ANALYSE, 'x'))})`);
    essai('elle affiche et dit sa hauteur', await jusqua("hote.etat.messages.some((m) => m.method === 'ui/notifications/size-changed' && m.params.height > 300)"), await recus('ui/notifications/size-changed'));
    await js(`hote.etat.reponses.lire_analyse_reseaux = ${json(res(ANALYSE, 'x'))}`);

    titre('12. Sur tout le parcours');
    essai('aucune règle de la politique stricte n’a été enfreinte', json(await js('hote.etat.violations')) === '[]', await js('hote.etat.violations'));
    const errs = erreursPage.filter((e) => !/favicon/i.test(e));
    essai('aucune erreur dans la page', !errs.length, errs.slice(0, 5));
  }
} catch (e) {
  essai(`l’essai a pu aller au bout (${e.message})`, false, e.stack?.split('\n').slice(0, 4).join(' | '));
} finally {
  if (chrome) {
    // Chrome se ferme lui-même, avec ses onglets. Sous Windows, l'arrêter net laissait ses onglets tourner seuls : ils
    // tenaient le dossier d'essai, qui ne s'effaçait plus.
    const sorti = new Promise((ok) => { if (chrome.exitCode != null) ok(); else chrome.once('exit', ok); });
    try { await Promise.race([fermerChrome?.(), dormir(1500)]); } catch { /* il ne répond plus */ }
    await Promise.race([sorti, dormir(4000)]);
    arreterNet(chrome);
    await Promise.race([sorti, dormir(3000)]);
  }
  try { serveur?.close(); serveur?.closeAllConnections?.(); } catch { /* déjà fermé */ }
}
if (tombes.length) essai('aucune erreur perdue en route', false, tombes.map((e) => String(e?.message ?? e)).slice(0, 3));

console.log(`\n${bons} essais réussis sur ${total}`);
if (bons === total) {
  await dormir(300);
  try { fs.rmSync(T, {recursive: true, force: true, maxRetries: 10, retryDelay: 300}); }
  catch { console.log(`Dossier d’essai resté (un fichier encore tenu) : ${T}`); }
} else console.log(`Dossier d’essai gardé : ${T}`);
process.exit(bons === total ? 0 : 1);
