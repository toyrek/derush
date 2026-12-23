// Les trois assistants sont simulés. Les images des rushes sont réellement extraites avec FFmpeg.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {register} from 'node:module';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

if (process.argv[2] === '--simuler') {
  const [moteur, dossier] = process.argv.slice(3, 5);
  const fin = {claude: {type: 'result', result: 'Fini.'}, codex: {type: 'turn.completed', usage: {}}, gemini: {type: 'result', status: 'success'}};
  if (fs.existsSync('decor.png') && !fs.existsSync('brief.json')) {
    const controle = {examine: true, visage_ou_personne: false, logo_ou_marque: false, texte_ou_filigrane: fs.existsSync(path.join(dossier, 'decor-marque')), decor_seul: true};
    fs.appendFileSync(path.join(dossier, 'controles'), JSON.stringify({moteur, fichiers: fs.readdirSync('.')}) + '\n');
    fs.writeFileSync('reponse.json', JSON.stringify(controle));
    console.log(JSON.stringify(fin[moteur])); process.exit(0);
  }
  const brief = JSON.parse(fs.readFileSync('brief.json'));
  fs.appendFileSync(path.join(dossier, 'appels'), JSON.stringify({moteur, brief, fichiers: fs.readdirSync('.'), args: process.argv.slice(5)}) + '\n');
  const maquette = (nom, source) => ({nom, fond: '#183e32', accent: '#e5c084', decor: 'cuisine', calques: [
    {type: 'image', source, x: 45, y: 0, l: 55, h: 100}, {type: 'texte', texte: 'À table', x: 3, y: 8, l: 39, h: 50}
  ]});
  const image = Object.keys(brief.images)[0];
  fs.writeFileSync('reponse.json', JSON.stringify({propositions: [maquette('Le geste', image), maquette('À table', fs.existsSync(path.join(dossier, 'invalide')) ? 'inconnue' : image)]}));
  console.log(JSON.stringify(fin[moteur])); process.exit(0);
}

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-miniatures-'));
process.env.DERUSH_SUPPORT = path.join(T, 'support');
process.env.DERUSH_BIBLIOTHEQUE = path.join(T, 'bibliotheque');
process.env.DERUSH_SANS_MAJ = '1';
const fichier = fileURLToPath(import.meta.url);
const original = (m) => new URL('../lib/' + m + '.mjs', import.meta.url).href;
const ecrire = (nom, texte) => fs.writeFileSync(path.join(T, nom), texte);
const reel = (m) => JSON.stringify(original(m) + '?original');
ecrire('ia.mjs', `export * from ${reel('ia')};
export const etatIA = async () => ({...Object.fromEntries(['claude','codex','gemini'].map(k => [k,{ok:true,chemin:k,modeles:[]}])),choisi:'claude'});
export const commandeLancement = (m) => ({cmd:process.execPath,prefixe:[${JSON.stringify(fichier)},'--simuler',m,${JSON.stringify(T)}]});`);
ecrire('graphiste.mjs', `export * from ${reel('graphiste')}; import {consigneCodex} from ${reel('graphiste')}; import fs from 'node:fs';
export async function dessiner(d) {
  fs.appendFileSync(${JSON.stringify(path.join(T, 'dessins'))},JSON.stringify({prompt:consigneCodex(d),refs:d.refs})+'\\n');
  if(fs.existsSync(${JSON.stringify(path.join(T, 'refus'))})) throw new Error('Dessin indisponible.');
  fs.copyFileSync(${JSON.stringify(path.join(T, 'logo.png'))},d.sortie);
}`);
const remplaces = Object.fromEntries(['ia', 'graphiste'].map((m) => [original(m), pathToFileURL(path.join(T, m + '.mjs')).href]));
ecrire('crochets.mjs', `const R=${JSON.stringify(remplaces)}; export async function resolve(s,c,suite){const r=await suite(s,c);return R[r.url]?{...r,url:R[r.url],shortCircuit:true}:r;}`);
register(pathToFileURL(path.join(T, 'crochets.mjs')));

let n = 0;
const verifier = (message, valeur) => { assert.ok(valeur, message); console.log('✓ ' + message); n++; };
const journal = (nom) => fs.existsSync(path.join(T, nom)) ? fs.readFileSync(path.join(T, nom), 'utf8').trim().split('\n').map((x) => JSON.parse(x)) : [];
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
try {
  const {Projet} = await import('../lib/projet.mjs');
  const {ffmpeg} = await import('../lib/outils.mjs');
  const {ajouterMedia, ajouterMedias} = await import('../lib/medias.mjs');
  const {creerClient, changerEspace, trouverEspace, poserLogo} = await import('../lib/espaces.mjs');
  const {ajouterSequence} = await import('../lib/sequences.mjs');
  const {etatMiniatures, proposerMiniatures, reglerImport, imageMiniature, choisirMiniature} = await import('../lib/miniatures.mjs');
  const {fichierChoisi, dossierPublication, dossierMiniatures} = await import('../lib/couverture.mjs');
  const {creerPorte, outilsServeur} = await import('../lib/porte-ia.mjs');
  const cacheEssai = path.join(T, 'cache-essai'), refuse = (f) => { try { f(); return false; } catch { return true; } };
  verifier('une vidéo au nom fait de points ne range rien hors de son dossier du cache',
    dossierPublication({cache: cacheEssai}, 'film.mp4') === path.join(cacheEssai, 'publication', 'film')
    && ['..mp4', '...mp4', '.film.mp4'].every((nom) => refuse(() => dossierPublication({cache: cacheEssai}, nom)) && refuse(() => dossierMiniatures({cache: cacheEssai}, {video: nom}))));
  const {navigateurToile} = await import('../lib/toile.mjs');
  const {souhaitMiniature} = await import('../public/miniatures.js');
  verifier('la conversation reconnaît une demande de miniature seule et garde les demandes de montage complètes',
    souhaitMiniature('Fais-moi la miniature de ma vidéo') === '' && souhaitMiniature('Miniature : Le marché !') === 'Le marché !'
    && souhaitMiniature('Peux-tu me créer une miniature pour cette vidéo avec le bol à gauche ?') === 'avec le bol à gauche ?'
    && souhaitMiniature('Je voudrais une miniature dans ma DA') === 'dans ma DA'
    && souhaitMiniature('Crée une miniature et monte ma vidéo') === null && souhaitMiniature('Fais-moi la miniature et la vidéo') === null
    && souhaitMiniature('Ne fais pas de miniature.') === null);
  const P = new Projet(path.join(T, 'Série')), cible = {sequence: P.d.sequence};
  const etat = () => etatMiniatures(P, cible);
  const options = (plus) => ({contexte: etat().contexte, format: 'paysage', mode: 'libre', moteur: 'claude', ...plus});
  const attendre = async (condition) => {
    const debut = Date.now();
    for (;;) { const s = etat(); if (condition(s)) return s; if (Date.now() - debut > 20000) throw new Error('Attente dépassée. ' + JSON.stringify(s)); await pause(80); }
  };
  const fini = () => attendre((s) => !s.etape);
  const simuler = async (plus) => { proposerMiniatures(P, cible, options(plus)); return fini(); };
  const rush = path.join(T, 'table.mp4'), logo = path.join(T, 'logo.png'), ref = path.join(T, 'reference.jpg');
  await ffmpeg(['-y', '-f', 'lavfi', '-i', 'testsrc2=s=240x160:r=12:d=1.5', '-c:v', 'libx264', rush]);
  await ffmpeg(['-y', '-f', 'lavfi', '-i', 'color=green:s=1280x720', '-frames:v', '1', logo]);
  await ffmpeg(['-y', '-i', logo, '-frames:v', '1', ref]);
  const image = 'data:image/jpeg;base64,' + fs.readFileSync(ref).toString('base64');
  const file = {ajouter: () => {}};
  const me = await ajouterMedia(P, rush, file);
  verifier('un import simple garde l’IA au repos par défaut', !etat().automatique && !etat().etape && !journal('appels').length);
  const client = creerClient({nom: 'La table'}); P.d.espace = client.id; P.sauver();
  poserLogo(client.id, logo);
  changerEspace('moi', {marque: {miniatures: 'CHARTE PERSONNELLE CONFIDENTIELLE'}});
  for (const moteur of ['claude', 'codex', 'gemini']) {
    const s = await simuler({moteur, format: 'portrait', mode: 'personnelle', direction: 'Encre de thé', references: [image], memoriser: true});
    const appel = journal('appels').at(-1);
    verifier(moteur + ' reçoit les vraies images, le logo du client et la référence de style et rend deux propositions',
      !s.erreur && s.propositions.variantes.length === 2 && appel.moteur === moteur && appel.fichiers.includes('F1.jpg') && appel.fichiers.includes('reference-1.jpg')
      && appel.brief.images.logo && appel.brief.images.F1.media === me.id && s.propositions.dimensions.join('x') === '720x1280');
    verifier(moteur + ' compose sans génération ni transfert de la charte de Moi', !journal('dessins').length && !JSON.stringify(appel.brief).includes('CONFIDENTIELLE') && !s.propositions.variantes.some((p) => p.decor));
  }
  verifier('la charte choisie reste dans le bon espace', trouverEspace(client.id).marque.miniatures === 'Encre de thé' && trouverEspace('moi').marque.miniatures.includes('CONFIDENTIELLE'));
  const suivant = new Projet(path.join(T, 'Deuxième vidéo'));
  suivant.d.espace = client.id; suivant.sauver();
  const nouvelleVideo = etatMiniatures(suivant, {sequence: suivant.d.sequence});
  verifier('un autre projet du même client retrouve sa direction artistique et commence avec ses propres images', nouvelleVideo.direction === 'Encre de thé' && !nouvelleVideo.propositions && !nouvelleVideo.choisie);
  const s = await simuler({avec_decor: true, souhait: 'SOUHAIT PRIVÉ', mode: 'personnelle', direction: 'CHARTE PRIVÉE', references: [image]});
  const dessin = journal('dessins').at(-1);
  const controle = journal('controles').at(-1);
  verifier('le second regard du monteur examine le seul décor', controle?.moteur === 'claude'
    && controle.fichiers.filter((f) => /\.(png|jpe?g|svg|webp|json)$/i.test(f)).join() === 'decor.png');
  verifier('le graphiste reçoit seulement la description culinaire prévue et deux couleurs, sans photos, titre ou charte',
    s.propositions.decor === 'decor.png' && dessin.refs.length === 0 && /culinaire/.test(dessin.prompt) && /visage.*logo.*texte/.test(dessin.prompt)
    && !/SOUHAIT|CHARTE|F1\.jpg|À table/.test(dessin.prompt));
  const lot = s.propositions.lot;
  verifier('les pixels du logo sont exactement ceux du fichier original', fs.readFileSync(imageMiniature(P, cible, lot, 'logo')).equals(fs.readFileSync(logo)));
  verifier('les références de style restent hors des calques utilisables', !s.propositions.assets['reference-1'] && !s.propositions.assets.decor);
  const choix = await choisirMiniature(P, cible, {contexte: etat().contexte, lot, indice: 0, textes: ['À Kyoto'], image});
  verifier('le choix garde le texte édité et le JPEG au format demandé', choix.textes[0] === 'À Kyoto' && fs.readFileSync(fichierChoisi(P, cible)).equals(fs.readFileSync(ref)));
  ecrire('decor-marque', '');
  const marque = await simuler({avec_decor: true, moteur: 'gemini'});
  verifier('le décor avec une inscription signalée est retiré de toutes les propositions', journal('controles').at(-1)?.moteur === 'gemini'
    && !marque.erreur && /contrôle visuel/.test(marque.propositions.avis) && !marque.propositions.decor
    && marque.propositions.variantes.every((v) => !v.decor) && marque.choisie.lot === lot);
  assert.throws(() => imageMiniature(P, cible, marque.propositions.lot, 'decor'), /Image inconnue/);
  fs.unlinkSync(path.join(T, 'decor-marque'));
  ecrire('refus', '');
  const repli = await simuler({avec_decor: true});
  verifier('un décor indisponible garde deux compositions en code et le choix précédent', !repli.erreur && !repli.propositions.decor && !!repli.propositions.avis && repli.choisie.lot === lot);
  ecrire('invalide', '');
  const invalide = await simuler({});
  verifier('un calque inconnu garde le dernier lot utilisable', !!invalide.erreur && invalide.propositions.lot === repli.propositions.lot && invalide.choisie.lot === lot);
  fs.unlinkSync(path.join(T, 'invalide'));
  const stale = await choisirMiniature(P, cible, {contexte: etat().contexte, lot, indice: 0, image}).then(() => false, () => true);
  verifier('une ancienne proposition ne remplace pas le choix', stale);
  const autre = ajouterSequence(P, {nom: 'Autre', ouvrir: false});
  verifier('une autre vidéo du projet a ses propres propositions et son choix', !etatMiniatures(P, {sequence: autre.id}).choisie && !etatMiniatures(P, {sequence: autre.id}).propositions);
  reglerImport(P, cible, options({actif: true}));
  const nb = journal('appels').length, nbDessins = journal('dessins').length;
  await ajouterMedias(P, [logo, ref], file);
  const automatique = await attendre((x) => x.propositions?.lot !== repli.propositions.lot && !x.etape);
  verifier('deux nouveaux rushes déclenchent une seule demande qui utilise la charte du client, sans décor généré',
    journal('appels').length === nb + 1 && journal('appels').at(-1).brief.direction === 'Encre de thé'
    && journal('appels').at(-1).brief.images.F1.nom === 'logo.png' && automatique.choisie.lot === lot && journal('dessins').length === nbDessins);
  reglerImport(P, cible, options({actif: false}));
  const ctx = {P}, porte = creerPorte(ctx, {serveur: outilsServeur(ctx)});
  const outil = (nom, a) => porte.appelerOutil(nom, a, {nom: 'Un agent'});
  const donnees = (r) => JSON.parse(r.content.at(-1).text.split('\n').at(-1));
  const initial = donnees(await outil('etat_miniatures', {})), identite = {sequence: initial.sequence, contexte: initial.contexte};
  verifier('MCP : l’agent reçoit la charte du client, le logo et les identifiants de la vidéo', initial.direction === 'Encre de thé' && initial.marque.logo && initial.sequence === cible.sequence && initial.choisie.lot === lot);
  const ecrit = {photos: [{media: me.id, temps: .6}], propositions: ['Thé à Kyoto', 'Le marché'].map((nom) => ({nom, fond: '#183e32', calques: [
    {type: 'image', source: 'F1', x: 45, y: 0, l: 55, h: 100}, {type: 'texte', texte: nom, x: 4, y: 12, l: 38, h: 76}]}))};
  const nbAppels = journal('appels').length;
  const direct = donnees(await outil('composer_miniatures', {...identite, ...ecrit, format: 'carre'}));
  const toutes = await fini();
  verifier('MCP : un agent écrit ses propres calques sans appeler une autre IA, à l’instant demandé', toutes.propositions.lot === direct.demande && toutes.propositions.assets.F1.t === .6
    && toutes.propositions.format === 'carre' && journal('appels').length === nbAppels && toutes.choisie.lot === lot);
  const prise = {...identite, lot: direct.demande, numero: 2, textes: ['Kyoto au réveil']};
  if (navigateurToile()) {
    const apercu = await outil('voir_miniature', prise);
    verifier('MCP : la proposition sans fenêtre revient en vrai JPEG au client', !apercu.isError && apercu.content[0].mimeType === 'image/jpeg' && Buffer.from(apercu.content[0].data, 'base64').readUInt16BE() === 0xffd8);
    const selection = await outil('choisir_miniature', prise), imageGardee = await outil('voir_miniature', identite);
    verifier('MCP : le titre corrigé et le JPEG vu par l’agent correspondent au choix de l’atelier', !selection.isError && etat().choisie.textes[0] === prise.textes[0] && imageGardee.content[0].data === apercu.content[0].data);
  }
  verifier('MCP : un ancien lot ou le contexte d’une autre cible ne peut remplacer la couverture', (await outil('choisir_miniature', {...prise, lot})).isError
    && (await outil('composer_miniatures', {...identite, contexte: 'déplacé', ...ecrit})).isError);
  const invalideAgent = donnees(await outil('composer_miniatures', {...identite, ...ecrit, photos: [{media: 'M9999'}]}));
  const refusMedia = await fini();
  verifier('MCP : un rush absent rend une erreur et conserve les dernières propositions', !!invalideAgent.demande && /média visuel/.test(refusMedia.erreur) && refusMedia.propositions.lot === direct.demande);
  const rep = donnees(await outil('proposer_miniatures', {...identite, ia: 'chatgpt', references: [P.d.medias.find((m) => m.nom === 'logo.png').id]}));
  const confie = await fini();
  verifier('MCP : une demande confiée au moteur choisi utilise sa référence de style', confie.propositions.lot === rep.demande && journal('appels').at(-1).moteur === 'codex' && journal('appels').at(-1).fichiers.includes('reference-1.jpg'));
  await outil('regler_miniatures_apres_import', {...identite, actif: true, format: 'portrait'});
  verifier('MCP : le réglage pour les prochains imports est celui de l’atelier', etat().automatique && etat().format_automatique === 'portrait');
  await outil('regler_miniatures_apres_import', {...identite, actif: false});
  P.d.espace = 'neutre'; P.sauver();
  verifier('Personne ne récupère ni la miniature, ni les propositions, ni la charte du client', !etat().choisie && !etat().direction && !etat().propositions && !etat().memorisable);
  console.log('\n' + n + ' essais réussis sur ' + n);
} finally {
  fs.rmSync(T, {recursive: true, force: true, maxRetries: 3});
}
