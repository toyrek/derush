// Essai hors ligne dans un projet temporaire. --moteurs <dossier> utilise les moteurs réellement installés.
// --source <extrait> et --mot <mot prononcé> permettent aussi de vérifier la recherche dans un enregistrement connu.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : null; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-perception-'));
process.env.DERUSH_SUPPORT = path.join(tmp, 'support');
fs.mkdirSync(process.env.DERUSH_SUPPORT);
const lien = path.join(process.env.DERUSH_SUPPORT, 'moteurs');
const moteurs = arg('--moteurs');
if (moteurs) fs.symlinkSync(fs.realpathSync(moteurs), lien, 'junction');
const {ffmpeg, lancer, FFPROBE} = await import('../lib/outils.mjs');
const {ouvrirRelais} = await import('../lib/relais.mjs');
const {outilsServeur} = await import('../lib/porte-ia.mjs');
const {Projet} = await import('../lib/projet.mjs');
const {moteursVoix} = await import('../lib/voix-locale.mjs');
const {derusherDossier, chercherCatalogue, reperesLocaux, etatPerception, reglerPerception, preparerRegardLocal} = await import('../lib/perception.mjs');
const script = fileURLToPath(new URL('./derush-son.mjs', import.meta.url));
const h = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
let relais;
try {
  const disque = path.join(tmp, 'tournage été'), atelier = path.join(tmp, 'atelier');
  fs.mkdirSync(disque); fs.mkdirSync(atelier);
  const source = path.join(disque, 'prise.mp4');
  if (arg('--source')) fs.copyFileSync(arg('--source'), source);
  else await ffmpeg(['-f', 'lavfi', '-i', 'color=red:s=128x72:d=3', '-f', 'lavfi', '-i', 'sine=440:d=3', '-c:v', 'libx264', '-c:a', 'aac', source]);
  const originale = h(source);
  const P = new Projet(atelier);
  const {out: longueur} = await lancer(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', source]);
  const m = {id: 'M1', type: 'video', nom: 'Prise', chemin: source, duree: Number(longueur), audio: true, etat: 'pret'};
  P.d.medias = [m]; P.sauver();
  const porte = outilsServeur({P});
  const engine = moteurs && moteursVoix().maxine ? 'maxine' : 'classique';
  const demande = {media: m.id, moteur: engine, force: 'normal'};
  const [un, deux] = await Promise.all([porte.clarifier_voix(demande), porte.clarifier_voix(demande)]);
  assert.deepEqual(un, deux);
  const memoire = m.clair.cree_le;
  await porte.clarifier_voix(demande);
  assert.equal(m.clair.cree_le, memoire);
  assert.ok(fs.statSync(path.join(P.dossierMedia(m.id), 'clair.flac')).size > 100);
  console.log('Porte IA et cache de la piste · ' + un.donnees.moteur);
  relais = await ouvrirRelais(atelier, {boite: true});
  for (const transport of ['http', 'boite']) {
    const sortie = path.join(atelier, transport + '.flac');
    const choix = moteurs && transport === 'boite' && moteursVoix().broadcast ? 'broadcast' : engine;
    const env = {...process.env, DERUSH_RELAIS_ATELIER: atelier, DERUSH_RELAIS_JETON: relais.jeton, DERUSH_RELAIS: relais.url};
    if (transport === 'boite') env.DERUSH_RELAIS_BOITE = relais.boite; else delete env.DERUSH_RELAIS_BOITE;
    const {out} = await lancer(process.execPath, [script, 'clair', source, sortie, '--moteur', choix, '--force', 'normal', '--duree', '2'], {cwd: atelier, env, dureeMax: 180000});
    const bilan = JSON.parse(out);
    const duree = await lancer(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', sortie]);
    assert.ok(Math.abs(Number(duree.out) - 2) < 0.003);
    assert.equal(bilan.sortie, sortie);
    console.log(transport + ' · ' + bilan.moteur + ' · ' + duree.out.toString().trim() + ' s');
  }
  assert.throws(() => reglerPerception({nom: 'personnel', personnel: {modele: source, projecteur: source}}));
  if (!moteurs) {
    // Un catalogue abîmé ne bloque ni la recherche (refusée en clair) ni le dérushage du dossier (qui repart de zéro).
    // De faux fichiers suffisent pour que le modèle compte comme installé : rien n'est lancé, le dérushage est annulé.
    const faux = path.join(process.env.DERUSH_SUPPORT, 'moteurs', 'perception');
    for (const f of ['llama-b12910/llama-server', 'llama-b12910/llama-server.exe', 'e4b/gemma-4-E4B_q4_0-it.gguf', 'e4b/gemma-4-E4B-it-mmproj.gguf']) {
      fs.mkdirSync(path.dirname(path.join(faux, f)), {recursive: true});
      fs.writeFileSync(path.join(faux, f), 'faux');
    }
    const id = createHash('sha256').update(JSON.stringify([fs.realpathSync(disque), 'e4b'])).digest('hex');
    const catalogue = path.join(process.env.DERUSH_SUPPORT, 'index-local', 'catalogues', id + '.json');
    fs.mkdirSync(path.dirname(catalogue), {recursive: true});
    fs.writeFileSync(catalogue, JSON.stringify({dossier: disque, modele: 'e4b', medias: {abime: true}}));
    await assert.rejects(chercherCatalogue(id, 'prise'), /Catalogue introuvable/);
    assert.equal((await derusherDossier(disque, {nom: 'e4b', annule: () => true})).termine, false);
    fs.rmSync(faux, {recursive: true, force: true});
    console.log('Catalogue abîmé · recherche refusée en clair, dérushage du dossier repris.');
  }
  if (moteurs && etatPerception().disponibles.includes('e4b')) {
    const d = await derusherDossier(disque);
    assert.equal(d.analyses, 1); assert.deepEqual(d.erreurs, []);
    const id = path.basename(d.catalogue, '.json');
    const avant = reperesLocaux(source);
    assert.ok((await chercherCatalogue(id, arg('--mot') || 'prise')).length);
    assert.ok(avant[0].a > avant[0].de);
    await derusherDossier(disque, {annule: () => true});
    assert.deepEqual(reperesLocaux(source), avant);
    assert.equal((await derusherDossier(disque)).analyses, 1);
    assert.equal(await preparerRegardLocal(P, atelier), 1);
    const notes = JSON.parse(fs.readFileSync(path.join(atelier, 'contexte', 'perception', m.id + '.json'), 'utf8'));
    assert.deepEqual(notes.reperes, avant);
    assert.match(fs.readFileSync(path.join(atelier, 'contexte', 'perception', 'INDEX.md'), 'utf8'), /M1/);
    console.log('Catalogue, recherche et reprise · ' + avant.length + ' passage(s)');
    const {redigerPourPrompteur, etatVoixOff, texteALire} = await import('../lib/voix-off.mjs');
    let redaction = redigerPourPrompteur(P, {demande: 'Une voix off TikTok fidèle à ce rush.'});
    for (let i = 0; i < 300 && redaction?.etat === 'en_cours'; i++) {
      await new Promise((ok) => setTimeout(ok, 500));
      redaction = etatVoixOff(P).redaction;
    }
    assert.equal(redaction?.etat, 'fini', redaction?.erreur);
    assert.equal(redaction.moteur, 'local');
    const moment = texteALire(P).moments[0];
    assert.equal(moment.media, m.id);
    assert.ok(moment.texte && moment.source_s < m.duree);
    console.log('Prompteur local · ' + moment.texte);
  }
  assert.equal(h(source), originale);
  assert.ok(!fs.readdirSync(atelier).some((n) => n.startsWith('.derush-voix-')));
  console.log('Original identique et fichiers de transfert nettoyés.');
} finally {
  relais?.fermer();
  if (moteurs) fs.unlinkSync(lien);
  fs.rmSync(tmp, {recursive: true, force: true});
}
