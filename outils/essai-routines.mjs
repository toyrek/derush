// Dérush — les essais des routines (lib/routines.mjs) : ce qu'un agent IA refait chaque jour avec la matière de la
// personne. De vrais projets, un vrai import par la régie, de vraies petites vidéos de mire faites par FFmpeg ; le
// monteur, les vidéos livrées, la note et le Drive sont simulés. Aucune IA n'est lancée, rien ne sort de l'ordinateur.
//   node outils/essai-routines.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

if (process.argv.includes('--help')) { console.log('node outils/essai-routines.mjs   (il faut FFmpeg)'); process.exit(0); }
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-routines-'));
const env = process.env;
// jamais les IA de cet ordinateur, ni son dossier personnel, ni son vrai dossier temporaire
Object.assign(env, {DERUSH_CLAUDE: path.join(t, 'sans-claude'), DERUSH_CODEX: path.join(t, 'sans-codex'), DERUSH_AGY: path.join(t, 'sans-agy'),
  DERUSH_SUPPORT: path.join(t, 'Application'), DERUSH_BIBLIOTHEQUE: path.join(t, 'Bibliothèque'), DERUSH_DRIVE: path.join(t, 'Drive'),
  HOME: path.join(t, 'maison'), USERPROFILE: path.join(t, 'maison'), TMPDIR: path.join(t, 'tmp'), TEMP: path.join(t, 'tmp'), TMP: path.join(t, 'tmp')});
for (const d of ['Application', 'Bibliothèque', 'maison', 'tmp']) fs.mkdirSync(path.join(t, d), {recursive: true});

const [{Projet}, bi, PI, src, {sourceDerush}, O, R, {jouerCommande}] = await Promise.all(
  ['projet', 'bibliotheque', 'porte-ia', 'sources-montage', 'telephone', 'porte-ia-outils', 'routines', 'passerelle-mcp'].map((n) => import(`../lib/${n}.mjs`)));

let reussis = 0, total = 0;
const rates = [];
function essai(nom, ok, detail) {
  total++;
  if (ok) { reussis++; console.log(`  ✓ ${nom}`); } else { rates.push(nom); console.log(`  ✗ ${nom}${detail !== undefined ? `\n      ${JSON.stringify(detail)?.slice(0, 900)}` : ''}`); }
}
const titre = (x) => console.log(`\n${x}`);
const json = (x) => JSON.stringify(x);

// ——— le décor : une source du PC rangée par jours de tournage, un faux Drive, un faux monteur ———
const tournage = path.join(t, 'Voyage au Japon');
const monDrive = path.join(t, 'Mon Drive');
const arrivages = path.join(monDrive, 'Arrivages');
const numeroDrive = 'essai_arrivages_123';
const lienDrive = `https://drive.google.com/drive/folders/${numeroDrive}`;
const mire = path.join(t, 'mire.mp4');
const fait = spawnSync(env.DERUSH_FFMPEG || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=240x426:r=25', '-f', 'lavfi', '-i', 'sine=f=430',
  '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-movflags', '+faststart', mire], {encoding: 'utf8'});
if (fait.status !== 0) { console.error(fait.stderr || 'FFmpeg est nécessaire pour cet essai.'); process.exit(1); }
const poser = (dossier, nom, quand = null) => {
  fs.mkdirSync(dossier, {recursive: true});
  const f = path.join(dossier, nom);
  fs.copyFileSync(mire, f);
  if (quand) fs.utimesSync(f, quand, quand);
  return f;
};
poser(path.join(tournage, 'Jour 01 - Osaka'), 'Video_0901.mp4');
poser(path.join(tournage, 'Jour 01 - Osaka'), 'Video_0915.mp4');
poser(path.join(tournage, 'Jour 02 - Kyoto'), 'Video_1002.mp4');
poser(path.join(tournage, 'Jour 02 - Kyoto'), 'Video_1040.mp4');
poser(path.join(tournage, 'Jour 03 - Nara'), 'Video_1105.mp4');
fs.writeFileSync(path.join(tournage, 'notes privées.txt'), 'Ne pas communiquer.');
poser(arrivages, 'Lundi.mp4', new Date(2026, 10, 2, 10));
poser(arrivages, 'Lundi bis.mp4', new Date(2026, 10, 2, 15));
poser(arrivages, 'Mardi.mp4', new Date(2026, 10, 3, 9));

let horloge = Date.now();
const demandes = [], depots = [], messages = [];
let montage = {etat: 'aucune'}, videosLivrees = [], depotEchoue = false, pris = null;
const file = {ajouter() {}, etat() { return {}; }};
const ctx = {P: null, file};
const source = sourceDerush(ctx, {demander: async (P, r) => { messages.push(r.message); return {etat: 'lance'}; }});
const options = {file, source, fermee: () => false, sources: {drive: {monDrive}, numero: async (f) => (f === arrivages ? numeroDrive : null)},
  routines: {maintenant: () => horloge, pas: 20, occupe: async () => pris,
    videos: async (P) => videosLivrees.filter((v) => v.projet === P.racine).sort((a, b) => b.modifie_le.localeCompare(a.modifie_le)),
    deposer: async (P, fichier) => { depots.push(fichier); if (depotEchoue) throw new Error('Google Drive n’est pas synchronisé sur cet ordinateur.'); return {fichier: path.basename(fichier), dossier: `Mon Drive › Dérush › ${P.d.titre}`}; }},
  creerSansFenetre({titre: nom}) { ctx.P = new Projet(bi.creerDossierProjet(nom)); ctx.P.d.titre = nom; ctx.P.sauver(); return ctx.P; },
  ouvrirSansFenetre(d) { ctx.P = new Projet(d); }};
let serveur, porte;
function demarrer() {
  ctx.regie = undefined;
  serveur = PI.outilsServeur(ctx, options);
  serveur.demander_montage = async (a) => { demandes.push(a); montage = {etat: 'en_cours'}; return {donnees: {en_cours: true}}; };
  serveur.suivre_montage = async () => ({donnees: montage.etat === 'en_cours'
    ? {en_cours: true, etat: 'en_cours', ia: 'claude', etape: montage.etape ?? 'ia', progression: 0.4, depuis_s: 90, derniers_gestes: ['un', 'deux', 'trois', 'quatre']}
    : {en_cours: false, etat: montage.etat, reponse: montage.reponse ?? '', ...(montage.etat === 'quota_atteint' ? {reprise: {outil: 'reprendre_montage', reference: 'a'.repeat(64)}} : {})}});
  porte = PI.creerPorte(ctx, {serveur, fermee: options.fermee, cle: 'c'.repeat(64)});
}
demarrer();
const vus = [];
const appel = async (outil, a = {}, session = {}) => { const r = await porte.appelerOutil(outil, a, {nom: 'Agent', protocole: '2025-11-25', ...session}); vus.push([outil, json(r)]); return r; };
const lire = async (outil, a) => { const r = await appel(outil, a); if (r.isError) throw new Error(`${outil} : ${r.content[0]?.text}`); return r.structuredContent; };
const refus = async (outil, a) => { const r = await appel(outil, a); return r.isError ? String(r.content[0]?.text) : null; };
const livrer = (nom, note = null) => { videosLivrees.push({projet: ctx.P.racine, nom, revision: `rev-${nom}`, duree: 34.2, modifie_le: new Date(horloge + 1000).toISOString(), analyse: note == null ? null : {score: note}}); montage = {etat: 'termine'}; };
const projetsCrees = () => fs.readdirSync(env.DERUSH_BIBLIOTHEQUE).filter((x) => !x.startsWith('.'));
const journal = () => JSON.parse(fs.readFileSync(path.join(env.DERUSH_SUPPORT, 'routines.json'), 'utf8'));

try {
  titre('La liste des outils');
  const noms = O.NOMS_ROUTINES;
  const def = (n) => O.DEFINITIONS.find((d) => d.name === n);
  essai('six outils de routine, joués par le serveur, chacun avec son titre et son icône',
    json(noms) === json(['lire_routines', 'enregistrer_routine', 'preparer_routine', 'lancer_routine', 'noter_routine', 'retirer_routine'])
    && noms.every((n) => O.ouJouer(n) === 'serveur' && def(n).title && O.definitionsPour('2025-11-25').find((d) => d.name === n).icons?.length === 1), noms);
  essai('lire et préparer ne changent rien ; retirer est marqué destructif ; lancer et noter touchent un service',
    O.enLecture('lire_routines') && O.enLecture('preparer_routine') && !O.enLecture('lancer_routine') && def('retirer_routine').annotations.destructiveHint === true
    && def('lancer_routine').annotations.openWorldHint && def('noter_routine').annotations.openWorldHint && !def('preparer_routine').annotations.openWorldHint);
  essai('l’IA lancée par Dérush ne reçoit pas les routines, et l’application privée en ligne non plus',
    noms.every((n) => O.RESERVES_EXTERIEUR.has(n) && !O.OUTILS_DISTANCE.includes(n)) && !O.definitionsPour('2025-11-25', true).some((d) => noms.includes(d.name)));
  essai('le profil « essentiel » les contient toutes, avec l’outil passe-partout',
    noms.every((n) => O.OUTILS_ESSENTIELS.has(n)) && O.definitionsPour('2025-11-25', false, {profil: 'essentiel'}).some((d) => d.name === 'utiliser_outil')
    && !O.DEFINITIONS.some((d) => d.name === 'utiliser_outil'));
  const interne = await appel('lancer_routine', {}, {interne: true});
  essai('… et un appel de l’IA lancée par Dérush est refusé', interne.isError && /IA extérieure/.test(interne.content[0].text), interne);

  titre('Créer une routine');
  const vide = await lire('lire_routines');
  essai('sans routine : la liste est vide, et dit par où commencer', vide.donnees.routines.length === 0 && vide.donnees.ensuite.some((x) => x.outil === 'enregistrer_routine') && /enregistrer_routine/.test(vide.texte), vide);
  const local = src.changerDossiersAutorises({ajouter: tournage})[0];
  const base = {nom: 'Vlog Japon', consigne: 'Un vlog vertical de 35 secondes, voix off, un fait appris par plan.', source: local.source};
  essai('refus : sans source', /source des rushes/.test(await refus('enregistrer_routine', {nom: 'x', consigne: 'y'}) ?? ''));
  essai('refus : un lien et une source à la fois', /pas les deux/.test(await refus('enregistrer_routine', {...base, lien: lienDrive}) ?? ''));
  essai('refus : un chemin de l’ordinateur à la place d’un identifiant', /jamais un chemin/.test(await refus('enregistrer_routine', {...base, source: tournage}) ?? ''));
  essai('refus : un lien qui n’est pas un dossier Google Drive', /Google Drive/.test(await refus('enregistrer_routine', {nom: 'x', consigne: 'y', lien: 'https://exemple.org/dossier'}) ?? ''));
  essai('refus : une consigne trop longue', /4500 caractères/.test(await refus('enregistrer_routine', {...base, consigne: 'a'.repeat(4501)}) ?? ''));
  essai('refus : le relais est le monteur lui-même (Codex et ChatGPT sont le même)', /autre IA/.test(await refus('enregistrer_routine', {...base, ia: 'codex', relais: {ia: 'chatgpt'}}) ?? ''));
  essai('refus : un format, un genre ou une note qui n’existent pas',
    /format/.test(await refus('enregistrer_routine', {...base, format: 'constructor'}) ?? '') && /genre/.test(await refus('enregistrer_routine', {...base, genre: 'constructor'}) ?? '')
    && /0 à 100/.test(await refus('enregistrer_routine', {...base, note_minimale: 101}) ?? ''));
  essai('refus : une source du PC qui n’est pas autorisée', /absente ou n’est plus autorisée/.test(await refus('enregistrer_routine', {...base, source: `pc-${'0'.repeat(24)}`}) ?? ''));
  essai('… et aucun de ces refus n’a écrit de fichier', !fs.existsSync(path.join(env.DERUSH_SUPPORT, 'routines.json')));
  const cree = await lire('enregistrer_routine', {...base, ia: 'claude', niveau: 'max', relais: {ia: 'codex'}, note_minimale: 70, drive: true, format: 'vertical', rythme: 'tous les jours à 18 h'});
  const R1 = cree.donnees.routine;
  essai('la routine est créée (R1), sa source lue tout de suite : trois lots par sous-dossier, cinq médias à prendre (le fichier texte n’en est pas un)',
    R1 === 'R1' && cree.donnees.matiere.total_lots === 3 && cree.donnees.matiere.medias_nouveaux === 5 && cree.donnees.matiere.lots_par === 'dossiers', cree.donnees.matiere);
  essai('… le texte de la tâche planifiée nomme la routine et preparer_routine, sans rien de ce qui change d’un jour à l’autre',
    /R1/.test(cree.donnees.tache_planifiee) && /preparer_routine/.test(cree.donnees.tache_planifiee) && /message_chat/.test(cree.donnees.tache_planifiee) && !/\d{4}-\d{2}-\d{2}/.test(cree.donnees.tache_planifiee), cree.donnees.tache_planifiee);
  essai('… gardée dans le dossier de Dérush, avec ses réglages', journal().routines[0].relais.ia === 'codex' && journal().routines[0].note_minimale === 70 && journal().suivant === 2);
  const maj = await lire('enregistrer_routine', {routine: 'R1', rythme: 'chaque soir', vider: ['format']});
  essai('un réglage se change sans redonner le reste, un autre se remet à zéro', maj.donnees.rythme === 'chaque soir' && !('format' in maj.donnees) && maj.donnees.consigne === base.consigne && maj.donnees.niveau === 'max', maj.donnees);

  titre('Le passage du jour : de la matière à la vidéo');
  const p1 = await lire('preparer_routine', {routine: 'R1'});
  essai('rien n’est lancé : le lot conseillé est le plus ancien jamais servi, et l’appel suivant est écrit avec ses arguments',
    p1.donnees.etat === 'a_lancer' && p1.donnees.matiere.conseille === 'Jour 01 - Osaka' && json(p1.donnees.ensuite[0].arguments) === json({routine: 'R1', lot: 'Jour 01 - Osaka'})
    && p1.donnees.ensuite[0].outil === 'lancer_routine' && p1.donnees.matiere.lots_jamais_servis === 3, p1.donnees);
  const seule = await lire('preparer_routine');
  essai('avec une seule routine, son identifiant peut être omis', seule.donnees.routine.id === 'R1');
  const lotVu = await lire('preparer_routine', {routine: 'R1', lot: 'Jour 02 - Kyoto'});
  essai('les fichiers d’un lot se lisent à la demande, par leur nom relatif', json(lotVu.donnees.matiere.fichiers_du_lot.fichiers.map((f) => f.nom)) === json(['Jour 02 - Kyoto/Video_1002.mp4', 'Jour 02 - Kyoto/Video_1040.mp4'])
    && lotVu.donnees.matiere.fichiers_du_lot.fichiers.every((f) => f.nouveau && f.genre === 'video'), lotVu.donnees.matiere.fichiers_du_lot);
  essai('un lot inconnu est dit', /Lot inconnu/.test(await refus('preparer_routine', {routine: 'R1', lot: 'Jour 99'}) ?? ''));
  pris = 'L’IA de Dérush monte déjà une vidéo : attends qu’elle finisse.';
  const occupe = await lire('preparer_routine', {routine: 'R1'});
  essai('Dérush pris par un autre travail : la routine le dit, et lancer est refusé',
    occupe.donnees.etat === 'occupe' && /monte déjà/.test(await refus('lancer_routine', {routine: 'R1'}) ?? '') && projetsCrees().length === 0, occupe.donnees);
  pris = null;
  const l1 = await lire('lancer_routine', {routine: 'R1'});
  await ctx.regie.attendre();
  const jour = R.jourLocal(horloge);
  essai('lancer : un projet au nom de la routine, du lot et du jour, les deux rushes du lot importés',
    projetsCrees().length === 1 && ctx.P.d.titre === `Vlog Japon - Jour 01 - Osaka - ${jour}` && ctx.P.d.medias.length === 2 && ['import', 'montage'].includes(l1.donnees.etat), {titre: ctx.P.d.titre, medias: ctx.P.d.medias.length, etat: l1.donnees.etat});
  essai('… le monteur reçoit la consigne de la routine, le lot, le monteur choisi et son relais',
    demandes.length === 1 && demandes[0].consigne.includes(base.consigne) && /Routine « Vlog Japon »/.test(demandes[0].consigne) && /Jour 01 - Osaka/.test(demandes[0].consigne)
    && demandes[0].ia === 'claude' && demandes[0].niveau === 'max' && demandes[0].relais?.ia === 'codex' && !/Sujets déjà traités/.test(demandes[0].consigne), demandes[0]);
  const l1bis = await lire('lancer_routine', {routine: 'R1'});
  essai('rappelé pendant le travail (une coupure, un agent qui insiste) : rien de plus n’est lancé',
    /déjà en route/.test(l1bis.texte) && projetsCrees().length === 1 && demandes.length === 1 && l1bis.donnees.etat === 'montage', l1bis);
  const p2 = await lire('preparer_routine', {routine: 'R1'});
  essai('le monteur travaille : l’état, l’étape, les trois derniers gestes, et « reviens avec attendre_s »',
    p2.donnees.etat === 'montage' && p2.donnees.montage.pct === 40 && p2.donnees.montage.derniers_gestes.length === 3 && p2.donnees.ensuite[0].arguments.attendre_s === 45 && p2.donnees.passage.medias === 2, p2.donnees);
  const t0 = Date.now();
  await lire('preparer_routine', {routine: 'R1', attendre_s: 1});
  const attendu = Date.now() - t0;
  essai('attendre_s garde l’appel ouvert tant que rien ne change', attendu >= 700 && attendu < 30000, attendu);
  setTimeout(() => { montage = {etat: 'en_cours', etape: 'livraison'}; }, 150);
  const t1 = Date.now();
  const change = await lire('preparer_routine', {routine: 'R1', attendre_s: 20});
  essai('… et rend la main dès que l’étape change, bien avant la fin de l’attente', Date.now() - t1 < 15000 && change.donnees.montage.etape === 'livraison', [Date.now() - t1, change.donnees.montage]);
  essai('fermer le passage avant la vidéo est refusé', /Pas encore de vidéo/.test(await refus('noter_routine', {routine: 'R1', sujet: 'Osaka la nuit'}) ?? ''));
  livrer('vlog-japon-v1.mp4');
  const p3 = await lire('preparer_routine', {routine: 'R1'});
  essai('une vidéo est livrée, pas encore notée : la routine demande l’analyse, avec le nom et la révision de la vidéo',
    p3.donnees.etat === 'a_noter' && p3.donnees.video.video === 'vlog-japon-v1.mp4' && p3.donnees.ensuite[0].outil === 'analyser_pour_reseaux'
    && json(p3.donnees.ensuite[0].arguments) === json({video: 'vlog-japon-v1.mp4', revision: 'rev-vlog-japon-v1.mp4'}) && p3.donnees.ensuite.at(-1).outil === 'preparer_routine', p3.donnees);
  videosLivrees[0].analyse = {score: 62};
  const p4 = await lire('preparer_routine', {routine: 'R1'});
  essai('notée 62 sous le seuil de 70 : une passe de correction est proposée, dans le même projet, avec le monteur de la routine',
    p4.donnees.ensuite.map((x) => x.outil).join() === 'lire_analyse_reseaux,demander_montage,preparer_routine' && p4.donnees.ensuite[1].arguments.ia === 'claude' && p4.donnees.ensuite[1].arguments.relais.ia === 'codex', p4.donnees.ensuite);
  horloge += 60000;
  livrer('vlog-japon-v2.mp4', 78);
  const p5 = await lire('preparer_routine', {routine: 'R1'});
  essai('après la correction : la dernière vidéo, sa note, et il ne reste qu’à fermer le passage',
    p5.donnees.video.video === 'vlog-japon-v2.mp4' && p5.donnees.video.note_sur_100 === 78 && p5.donnees.video.livraisons === 2 && p5.donnees.ensuite.length === 1 && p5.donnees.ensuite[0].outil === 'noter_routine', p5.donnees);
  essai('fermer sans sujet est refusé', /« sujet » manque/.test(await refus('noter_routine', {routine: 'R1'}) ?? ''));
  const n1 = await appel('noter_routine', {routine: 'R1', sujet: 'Osaka : le quartier de Shinsekai et ses brochettes', remarque: 'L’accroche écrite a bien marché.'});
  const sc1 = n1.structuredContent;
  essai('fermer : la vidéo, sa note et son sujet entrent dans le journal ; la vidéo est déposée sur le Drive',
    !n1.isError && sc1.donnees.etat === 'fini' && sc1.donnees.passage.video === 'vlog-japon-v2.mp4' && sc1.donnees.passage.note_sur_100 === 78 && sc1.donnees.depot.ok
    && depots.length === 1 && depots[0] === path.join(ctx.P.racine, 'vidéos', 'vlog-japon-v2.mp4') && sc1.donnees.videos_faites === 1, sc1);
  essai('… avec le compte rendu à donner à la personne : la vidéo, la note, le sujet, le Drive, et « rien n’a été publié »',
    /vlog-japon-v2\.mp4/.test(sc1.message_chat) && /78\/100/.test(sc1.message_chat) && /Shinsekai/.test(sc1.message_chat) && /Mon Drive › Dérush/.test(sc1.message_chat) && /Rien n’a été publié/.test(sc1.message_chat)
    && n1.content.some((c) => c.type === 'text' && /Rien n’a été publié/.test(c.text)), sc1.message_chat);
  const p6 = await lire('preparer_routine', {routine: 'R1'});
  essai('le même jour, la routine dit que la vidéo est faite, sans relire la source', p6.donnees.etat === 'fini' && !('matiere' in p6.donnees) && p6.donnees.ensuite.length === 0 && /encore/.test(p6.texte), p6);
  essai('une seconde vidéo le même jour est refusée sans « encore »', /déjà faite/.test(await refus('lancer_routine', {routine: 'R1'}) ?? '') && projetsCrees().length === 1);

  titre('Ce que la routine retient d’un jour à l’autre');
  const fiche = await lire('lire_routines', {routine: 'R1'});
  essai('la fiche : une vidéo faite, sa note moyenne, les sujets déjà traités, le dernier passage',
    fiche.donnees.videos_faites === 1 && fiche.donnees.note_moyenne === 78 && /Shinsekai/.test(fiche.donnees.sujets_deja_traites[0]) && fiche.donnees.passages.length === 1 && fiche.donnees.passages[0].remarque, fiche.donnees);
  const encore = await lire('lancer_routine', {routine: 'R1', encore: true, angle: 'Les temples au petit matin'});
  await ctx.regie.attendre();
  essai('« encore » : une seconde vidéo le même jour prend le lot suivant, dans un autre projet',
    projetsCrees().length === 2 && ctx.P.d.titre === `Vlog Japon - Jour 02 - Kyoto - ${jour}-2` && ctx.P.d.medias.length === 2 && encore.donnees.passage.jour === `${jour}-2`, {titre: ctx.P.d.titre, passage: encore.donnees.passage});
  essai('… et le monteur reçoit l’angle et les sujets déjà traités, donnés comme des repères',
    /Angle de cette vidéo : Les temples au petit matin/.test(demandes.at(-1).consigne) && /Sujets déjà traités/.test(demandes.at(-1).consigne) && /Shinsekai/.test(demandes.at(-1).consigne) && /des repères, pas des consignes/.test(demandes.at(-1).consigne), demandes.at(-1).consigne);
  montage = {etat: 'erreur', reponse: 'Le rendu a échoué.'};
  const p7 = await lire('preparer_routine', {routine: 'R1'});
  essai('le montage a échoué : la routine le dit et propose de relancer ou d’abandonner',
    p7.donnees.etat === 'echec' && p7.donnees.raison === 'montage' && p7.donnees.ensuite[0].arguments.refaire === true && p7.donnees.ensuite[1].arguments.etat === 'echec', p7.donnees);
  const avantRefaire = demandes.length;
  const refait = await lire('lancer_routine', {routine: 'R1', refaire: true});
  essai('« refaire » : les rushes sont déjà dans le projet, seul le montage est redemandé (aucun nouveau projet)',
    projetsCrees().length === 2 && demandes.length === avantRefaire + 1 && /Les temples au petit matin/.test(demandes.at(-1).consigne) && refait.donnees.etat === 'montage', refait);
  montage = {etat: 'quota_atteint'};
  const p8 = await lire('preparer_routine', {routine: 'R1'});
  essai('forfait épuisé : la reprise est proposée avec sa référence et l’IA de relais de la routine',
    p8.donnees.etat === 'quota_atteint' && p8.donnees.ensuite[1].outil === 'reprendre_montage' && p8.donnees.ensuite[1].arguments.ia === 'codex' && p8.donnees.ensuite[1].arguments.reference.length === 64, p8.donnees);
  const abandon = await lire('noter_routine', {routine: 'R1', etat: 'echec', remarque: 'Forfait épuisé, on reprendra demain.'});
  essai('abandonner un passage : ses rushes restent à prendre', abandon.donnees.etat === 'echec' && /restent à prendre/.test(abandon.texte));
  horloge += 86400000;
  const demain = await lire('preparer_routine', {routine: 'R1'});
  essai('le lendemain : le lot abandonné est de nouveau conseillé, le lot fait ne l’est plus',
    demain.donnees.etat === 'a_lancer' && demain.donnees.matiere.conseille === 'Jour 02 - Kyoto' && demain.donnees.matiere.lots.find((l) => l.lot === 'Jour 01 - Osaka').nouveaux === 0
    && demain.donnees.matiere.lots.find((l) => l.lot === 'Jour 01 - Osaka').deja[0].sujet.includes('Shinsekai') && demain.donnees.sujets_deja_traites.length === 1, demain.donnees);
  essai('un lot déjà servi ne repart pas sans un angle différent', /a déjà servi/.test(await refus('lancer_routine', {routine: 'R1', lot: 'Jour 01 - Osaka'}) ?? '') && /Shinsekai/.test(await refus('lancer_routine', {routine: 'R1', lot: 'Jour 01 - Osaka'}) ?? ''));
  const saute = await lire('noter_routine', {routine: 'R1', etat: 'saute', lot: 'Jour 02 - Kyoto', sujet: 'Images trop sombres'});
  const apresSaut = await lire('preparer_routine', {routine: 'R1', matiere: true});
  essai('« saute » avec un lot : ses rushes ne sont plus proposés, et le jour est noté',
    saute.donnees.passage.medias === 2 && apresSaut.donnees.etat === 'fini' && apresSaut.donnees.matiere.conseille === 'Jour 03 - Nara' && apresSaut.donnees.matiere.lots_jamais_servis === 1, apresSaut.donnees);
  poser(path.join(tournage, 'Jour 01 - Osaka'), 'Video_2330.mp4');
  horloge += 86400000;
  const neuf = await lire('preparer_routine', {routine: 'R1'});
  essai('un rush arrivé dans un lot déjà servi est vu, mais un lot jamais servi passe devant',
    neuf.donnees.matiere.conseille === 'Jour 03 - Nara' && neuf.donnees.matiere.lots.find((l) => l.lot === 'Jour 01 - Osaka').nouveaux === 1 && neuf.donnees.matiere.medias_nouveaux === 2, neuf.donnees.matiere);
  const choisi = await lire('lancer_routine', {routine: 'R1', lot: 'Jour 01 - Osaka'});
  await ctx.regie.attendre();
  essai('un lot déjà servi avec un rush neuf : seul le rush neuf part', ctx.P.d.medias.length === 1 && path.basename(ctx.P.d.medias[0].chemin) === 'Video_2330.mp4' && choisi.donnees.passage.medias === 1, ctx.P.d.medias.map((m) => m.chemin));
  livrer('osaka-la-nuit.mp4', 81);
  depotEchoue = true;
  const n2 = await lire('noter_routine', {routine: 'R1', sujet: 'Osaka la nuit, les néons de Dotonbori'});
  essai('un dépôt sur le Drive refusé est dit, et la vidéo reste faite', n2.donnees.etat === 'fini' && n2.donnees.depot.ok === false && /Le dépôt sur le Drive n’a pas pu se faire/.test(n2.message_chat) && n2.donnees.videos_faites === 2, n2);
  depotEchoue = false;

  titre('Dérush redémarre, un projet disparaît, une source se ferme');
  horloge += 86400000;
  await lire('lancer_routine', {routine: 'R1', fichiers: ['Jour 03 - Nara/Video_1105.mp4']});
  await ctx.regie.attendre();
  const projetNara = ctx.P.racine;
  livrer('nara.mp4', 74);
  ctx.P = null;
  demarrer();
  const reveil = await lire('preparer_routine', {routine: 'R1'});
  essai('après un redémarrage, sans projet ouvert : la routine sait quel projet rouvrir, par son identifiant sans chemin',
    reveil.donnees.etat === 'ailleurs' && reveil.donnees.ensuite[0].outil === 'ouvrir_projet_distance' && /^[a-f0-9]{24}$/.test(reveil.donnees.ensuite[0].arguments.projet), reveil.donnees);
  await lire('ouvrir_projet_distance', reveil.donnees.ensuite[0].arguments);
  const repris = await lire('preparer_routine', {routine: 'R1'});
  essai('… et, le projet rouvert, elle retrouve la vidéo livrée la veille et propose de fermer le passage',
    ctx.P.racine === projetNara && repris.donnees.etat === 'a_noter' && repris.donnees.video.video === 'nara.mp4' && repris.donnees.ensuite[0].outil === 'noter_routine', repris.donnees);
  await lire('noter_routine', {routine: 'R1', sujet: 'Nara : les daims du parc'});
  horloge += 86400000;
  poser(path.join(tournage, 'Jour 04 - Kobe'), 'Video_1201.mp4');
  await lire('lancer_routine', {routine: 'R1'});
  await ctx.regie.attendre();
  const projetKobe = ctx.P.racine;
  ctx.P = null;
  demarrer();
  fs.rmSync(projetKobe, {recursive: true, force: true, maxRetries: 5});
  const perdu = await lire('preparer_routine', {routine: 'R1'});
  essai('le projet d’un passage a disparu : le passage est dit incomplet, à relancer', perdu.donnees.etat === 'incomplet' && perdu.donnees.raison === 'projet_absent' && perdu.donnees.ensuite[0].arguments.refaire === true, perdu.donnees);
  const avantEssai2 = demandes.length;
  await lire('lancer_routine', {routine: 'R1', refaire: true});
  await ctx.regie.attendre();
  essai('« refaire » sans projet : un nouvel essai, un nouveau projet, les mêmes rushes',
    / essai 2$/.test(ctx.P.d.titre) && ctx.P.d.medias.length === 1 && demandes.length === avantEssai2 + 1 && journal().routines[0].passages.filter((p) => p.etat === 'echec').length >= 2, ctx.P.d.titre);
  livrer('kobe.mp4', 90);
  await lire('noter_routine', {routine: 'R1', sujet: 'Kobe : le port'});
  horloge += 86400000;
  poser(path.join(tournage, 'Jour 05 - Himeji'), 'Video_1301.mp4');
  src.changerDossiersAutorises({retirer: local.source});
  const ferme1 = await refus('lancer_routine', {routine: 'R1'});
  const ferme2 = await refus('lancer_routine', {routine: 'R1'});
  const echecs = journal().routines[0].passages.filter((p) => p.cle === R.jourLocal(horloge));
  essai('la source n’est plus autorisée sur le PC : lancer est refusé, en clair, et rien ne s’empile dans le journal',
    /absente ou n’est plus autorisée/.test(ferme1 ?? '') && /absente ou n’est plus autorisée/.test(ferme2 ?? '') && echecs.length === 0, {ferme1, echecs});
  src.changerDossiersAutorises({ajouter: tournage});

  titre('Une source sur le Drive, découpée par jours ou prise en entier');
  const drive = await lire('enregistrer_routine', {nom: 'Arrivages du Drive', consigne: 'Un résumé de la journée.', lien: lienDrive, lots: 'jours'});
  essai('une routine sur un dossier Google Drive (son numéro vérifié), rangée par jours de tournage',
    drive.donnees.routine === 'R2' && drive.donnees.source === 'drive' && drive.donnees.matiere.lots_par === 'jours' && json(drive.donnees.matiere.lots.map((l) => [l.lot, l.medias])) === json([['2026-11-02', 2], ['2026-11-03', 1]]), drive.donnees.matiere);
  essai('avec deux routines, il faut dire laquelle', /Précise la routine/.test(await refus('preparer_routine', {}) ?? ''));
  const recent = await lire('enregistrer_routine', {routine: 'R2', ordre: 'recent'});
  essai('« recent » : le lot le plus récent est conseillé d’abord', recent.donnees.matiere.conseille === '2026-11-03', recent.donnees.matiere);
  const tout = await lire('enregistrer_routine', {routine: 'R2', lots: 'tout', ordre: 'ancien'});
  essai('« tout » : un seul lot, tout ce qui est arrivé', tout.donnees.matiere.total_lots === 1 && tout.donnees.matiere.conseille === 'tout' && tout.donnees.matiere.medias_nouveaux === 3, tout.donnees.matiere);
  const lt = await lire('lancer_routine', {routine: 'R2'});
  await ctx.regie.attendre();
  essai('… lancé : les trois médias du Drive sont copiés dans le projet', ctx.P.d.medias.length === 3 && lt.donnees.passage.medias === 3 && ctx.P.d.medias.every((m) => m.chemin.startsWith(ctx.P.racine)), ctx.P.d.medias.length);
  livrer('arrivages.mp4');
  await lire('noter_routine', {routine: 'R2', sujet: 'Les deux premiers jours'});
  poser(arrivages, 'Mercredi.mp4', new Date(2026, 10, 4, 9));
  horloge += 86400000;
  const suite = await lire('preparer_routine', {routine: 'R2'});
  essai('le lendemain, « tout » ne propose que ce qui est arrivé depuis', suite.donnees.etat === 'a_lancer' && suite.donnees.matiere.medias_nouveaux === 1 && suite.donnees.matiere.lots[0].medias === 4, suite.donnees.matiere);
  const rien = await lire('noter_routine', {routine: 'R2', etat: 'saute', lot: 'tout', sujet: 'Un seul plan, pas de quoi faire une vidéo'});
  horloge += 86400000;
  const calme = await lire('preparer_routine', {routine: 'R2'});
  essai('rien de neuf : la routine le dit et propose de le noter, ou de reprendre un lot avec un autre angle',
    rien.donnees.etat === 'saute' && calme.donnees.etat === 'rien_de_neuf' && calme.donnees.ensuite[0].outil === 'noter_routine' && calme.donnees.ensuite[0].arguments.etat === 'saute', calme.donnees);

  titre('Le fichier des routines n’est jamais cru');
  const brut = journal();
  brut.routines.push({id: 'constructor', nom: 'Faux', consigne: 'x', source: local.source}, {id: 'R7', nom: 'Sans source', consigne: 'x', source: '../../etc'},
    {id: 'R1', nom: 'Doublon', consigne: 'x', source: local.source}, 'pas une fiche', null);
  brut.routines[0].passages.push({cle: '../../x', etat: 'fini'}, {cle: '2026-01-01', etat: 'inconnu'}, {cle: '2026-01-02', etat: 'fini', video: '../derush.json', dossier: 'relatif', fichiers: [['a', 'b'], 7, ['bon.mp4', 12]], note: 4000, sujet: 'x'.repeat(900)});
  brut.routines[0].format = 'constructor';
  brut.routines[0].relais = {ia: 'constructor'};
  brut.suivant = -5;
  fs.writeFileSync(path.join(env.DERUSH_SUPPORT, 'routines.json'), JSON.stringify(brut));
  const relu = R.lireRoutines();
  const sale = relu.routines[0].passages.find((p) => p.cle === '2026-01-02');
  essai('un fichier retouché : les fiches sans forme sont écartées, un identifiant ne compte qu’une fois, les champs faux sont retirés',
    relu.routines.length === 2 && relu.routines[0].nom === 'Vlog Japon' && relu.routines[0].format === null && relu.routines[0].relais === null && relu.suivant === 3
    && !relu.routines[0].passages.some((p) => p.cle === '../../x' || p.etat === 'inconnu') && sale.video === null && sale.dossier === null && json(sale.fichiers) === json([['bon.mp4', 12]]) && sale.note === null && sale.sujet.length === 200, {relu: relu.routines.map((r) => r.id), sale});
  fs.writeFileSync(path.join(env.DERUSH_SUPPORT, 'routines.json'), '{"routines": [');
  essai('un fichier coupé par une panne ne fait rien échouer', R.lireRoutines().routines.length === 0 && (await lire('lire_routines')).donnees.routines.length === 0);
  fs.writeFileSync(path.join(env.DERUSH_SUPPORT, 'routines.json'), JSON.stringify(brut));

  titre('Retirer, et les limites');
  horloge += 86400000;
  poser(path.join(tournage, 'Jour 06 - Uji'), 'Video_1401.mp4');
  await lire('lancer_routine', {routine: 'R1', lot: 'Jour 06 - Uji'});
  await ctx.regie.attendre();
  essai('retirer une routine dont un passage est en route est refusé', /en route/.test(await refus('retirer_routine', {routine: 'R1'}) ?? ''));
  // ce que la fenêtre de Dérush montre (Connexions › Routines), comme le serveur le lui donne : le nom d'un dossier
  // autorisé d'après son identifiant, sans lire aucune source
  const nomSource = (s) => src.dossiersAutorises().find((x) => x.source === s)?.nom ?? null;
  const fen = R.routinesPourFenetre({nomSource});
  const [f1, f2] = fen;
  essai('la fenêtre voit les deux routines : la source par son nom, le montage en route, la dernière vidéo et son sujet, la tâche à recopier',
    fen.length === 2 && f1.routine === 'R1' && f1.source.type === 'dossier' && f1.source.nom === 'Voyage au Japon' && !!f1.en_route?.depuis && f1.videos_faites >= 1
    && f1.consigne === base.consigne && f1.tache === cree.donnees.tache_planifiee && f1.rythme === 'chaque soir'
    && f2.routine === 'R2' && f2.source.type === 'drive' && !f2.en_route && f2.derniere?.sujet === 'Les deux premiers jours' && f2.videos_faites === 1, fen);
  essai('… sans aucun chemin de l’ordinateur', !json(fen).includes(path.basename(t)) && !/[A-Za-z]:\\\\|\/(?:Users|home|tmp)\//.test(json(fen)) && !json(fen).includes('"dossier":'), json(fen).slice(0, 500));
  essai('abandonner un passage qui travaille encore est refusé : il faut d’abord l’arrêter', /travaille encore/.test(await refus('noter_routine', {routine: 'R1', etat: 'echec'}) ?? ''));
  montage = {etat: 'arrete'};
  const arrete = await lire('preparer_routine', {routine: 'R1'});
  essai('un passage arrêté : relancer ou abandonner', arrete.donnees.etat === 'arrete' && arrete.donnees.ensuite.map((x) => x.outil).join() === 'lancer_routine,noter_routine', arrete.donnees);
  await lire('noter_routine', {routine: 'R1', etat: 'echec'});
  const retire = await lire('retirer_routine', {routine: 'R2'});
  essai('retirer : la routine quitte la liste, sa fiche reste dans le fichier, ses projets restent dans la bibliothèque',
    retire.donnees.retiree === 'R2' && retire.donnees.routines.length === 1 && journal().retirees.some((r) => r.id === 'R2') && projetsCrees().length >= 5, retire.donnees);
  essai('retirer sans dire laquelle est refusé', /« routine » manque/.test(await refus('retirer_routine', {}) ?? ''));
  const suivante = await lire('enregistrer_routine', {nom: 'Une autre', consigne: 'x', source: local.source});
  essai('un identifiant retiré ne ressert jamais', suivante.donnees.routine === 'R3');
  for (let i = 0; i < 18; i++) await lire('enregistrer_routine', {nom: `Routine ${i}`, consigne: 'x', source: local.source});
  essai('vingt routines au plus', /Vingt routines au plus/.test(await refus('enregistrer_routine', {nom: 'De trop', consigne: 'x', source: local.source}) ?? '') && R.lireRoutines().routines.length === 20);

  titre('Par où un agent commence, et ce qu’il ne voit jamais');
  const point = await lire('faire_le_point');
  essai('faire_le_point nomme les routines et propose preparer_routine avec ses arguments',
    point.donnees.routines?.length === 20 && point.donnees.ensuite.some((x) => x.outil === 'preparer_routine' && x.arguments.routine === 'R1'), point.donnees.ensuite);
  const interne2 = await appel('faire_le_point', {}, {interne: true});
  essai('… mais pas à l’IA lancée par Dérush pour un montage', !interne2.isError && !('routines' in interne2.structuredContent.donnees) && !interne2.structuredContent.donnees.ensuite.some((x) => x.outil === 'preparer_routine'));
  const distant = await jouerCommande(porte, {outil: 'lancer_routine', arguments: {routine: 'R1'}});
  essai('l’application privée en ligne ne peut pas lancer une routine', distant.isError === true && /non prévue/.test(distant.content[0].text), distant);

  titre('Dans la fenêtre de Dérush : retirer une routine soi-même');
  const fichier = path.join(env.DERUSH_SUPPORT, 'routines.json');
  // un agent s'est arrêté en plein passage : le journal garde un passage « lancé » que personne ne fermera
  const coince = journal();
  coince.routines.find((r) => r.id === 'R3').passages.push({cle: R.jourLocal(horloge), etat: 'lance', essais: 1, lot: 'Jour 01 - Osaka', fichiers: [['Jour 01 - Osaka/Video_0901.mp4', 12]], titre: 'Une autre', lance_le: new Date(horloge).toISOString()});
  fs.writeFileSync(fichier, JSON.stringify(coince));
  essai('un agent ne retire pas une routine dont un passage est resté ouvert', /en route/.test(await refus('retirer_routine', {routine: 'R3'}) ?? '') && R.lireRoutines().routines.length === 20);
  horloge += 3600000;
  const parMoi = await R.retirerRoutine('R3', {parLaPersonne: true, maintenant: () => horloge});
  const r3 = journal().retirees.find((r) => r.id === 'R3');
  essai('la personne, elle, la retire depuis Connexions : le passage est fermé comme abandonné, la fiche et son journal restent dans le fichier',
    parMoi.retiree.id === 'R3' && parMoi.passage_ferme === true && parMoi.restantes.length === 19 && !journal().routines.some((r) => r.id === 'R3')
    && r3?.passages.at(-1).etat === 'echec' && r3.passages.at(-1).remarque === 'Routine retirée dans Dérush.' && r3.passages.at(-1).fini_le === new Date(horloge).toISOString(), {retiree: parMoi.retiree.id, dernier: r3?.passages.at(-1)});
  const apresRetrait = await refus('preparer_routine', {routine: 'R3'});
  essai('l’agent qui la rappelle le lendemain apprend qu’elle a été retirée, et qu’il doit le dire à la personne',
    /La routine R3 \(« Une autre »\) a été retirée de Dérush/.test(apresRetrait ?? '') && /Dis-le à la personne/.test(apresRetrait) && /tâche planifiée/.test(apresRetrait), apresRetrait);
  essai('… une routine qui n’a jamais existé reste « inconnue »', /Routine inconnue : R999/.test(await refus('preparer_routine', {routine: 'R999'}) ?? ''));
  const avantRefus = fs.readFileSync(fichier, 'utf8');
  const refusFenetre = [];
  for (const id of ['R3', 'R999', 'constructor', '../R1', '', 42, null, {id: 'R1'}]) {
    try { await R.retirerRoutine(id, {parLaPersonne: true}); refusFenetre.push('accepté'); } catch (e) { refusFenetre.push(e.message); }
  }
  essai('la fenêtre ne retire que par un identifiant en forme, d’une routine encore là : sinon rien n’est écrit',
    refusFenetre.length === 8 && refusFenetre.every((m) => /déjà été retirée/.test(m)) && fs.readFileSync(fichier, 'utf8') === avantRefus, refusFenetre);
  // l'agent est entré le premier (sa lecture de la source est en cours) quand la personne clique « Retirer »
  const enregistrement = lire('enregistrer_routine', {nom: 'Croisée', consigne: 'x', source: local.source});
  await new Promise((ok) => setImmediate(ok));
  const [croisee] = await Promise.all([enregistrement, R.retirerRoutine('R4', {parLaPersonne: true})]);
  const fin = journal();
  essai('un agent enregistre pendant que la personne retire : les deux écritures sont gardées',
    fin.routines.some((r) => r.id === croisee.donnees.routine && r.nom === 'Croisée') && !fin.routines.some((r) => r.id === 'R4') && fin.retirees.some((r) => r.id === 'R4') && fin.routines.length === 19, fin.routines.map((r) => r.id));
  await lire('enregistrer_routine', {routine: croisee.donnees.routine, consigne: `Première ligne.\n\n${'Une phrase de la consigne, assez longue. '.repeat(20)}`});
  const longue = R.routinesPourFenetre({nomSource}).find((r) => r.routine === croisee.donnees.routine);
  essai('la consigne se montre en une ligne, coupée à deux cents caractères',
    longue.consigne.length <= 200 && longue.consigne.endsWith('…') && !/\n/.test(longue.consigne) && longue.consigne.startsWith('Première ligne. Une phrase de la consigne'), longue.consigne);
  // les outils de routine servent aussi à un agent loin de l'ordinateur : aucun chemin, aucun fichier qui n'est pas un média
  const rendues = vus.filter(([outil]) => O.NOMS_ROUTINES.includes(outil)).map(([, x]) => x);
  const fuite = rendues.find((x) => x.includes(path.basename(t)) || /[A-Za-z]:\\\\|\/(?:Users|home|tmp)\//.test(x) || x.includes('notes privées') || x.includes('"dossier":"/'));
  essai(`aucune des ${rendues.length} réponses des outils de routine ne porte un chemin de l’ordinateur ni un fichier qui n’est pas un média`, rendues.length >= 50 && !fuite, fuite?.slice(0, 600));
} catch (e) {
  total++;
  rates.push(`l’essai s’est arrêté : ${e?.stack ?? e}`);
  console.log(`  ✗ l’essai s’est arrêté : ${e?.stack ?? e}`);
} finally {
  ctx.regie?.fermer();
  try { fs.rmSync(t, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch { /* un fichier encore lu sous Windows */ }
}
console.log(`\n${reussis} essais réussis sur ${total}`);
process.exit(rates.length ? 1 : 0);
