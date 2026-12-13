// Essais sans compte et sans accès réseau. Une copie jetable pour le premier projet.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {strict as verifier} from 'node:assert';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {VERSION, sequence} from '../lib/commun.mjs';
import {CIBLE, NOM_INSTALLATEUR} from '../lib/plateforme.mjs';
import {inscription, renseignements, telechargement} from '../public/services.js';

const depot = fileURLToPath(new URL('../', import.meta.url));
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'essai-distribution-'));
process.env.DERUSH_SUPPORT = path.join(t, 'support');
process.env.DERUSH_BIBLIOTHEQUE = path.join(t, 'projets');
process.env.DERUSH_SANS_MAJ = '1';
process.env.DERUSH_CLAUDE = 'sans-claude-essai';
process.env.DERUSH_CODEX = 'sans-codex-essai';
process.env.DERUSH_AGY = 'sans-gemini-essai';
const lire = nom => fs.readFileSync(path.join(depot, nom), 'utf8');
const objet = nom => JSON.parse(lire(nom));
const empreinte = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const {liensAffilies} = await import('../lib/asso.mjs');
const {versionTelechargeable, lireNouveautes} = await import('../lib/maj.mjs');
const {FileDAttente} = await import('../lib/outils.mjs');
const {Projet} = await import('../lib/projet.mjs');
const {sourcesJapon, preparerJapon} = await import('../lib/demonstration.mjs');
const {preparationVideo, installerVideo} = await import('../lib/premier-lancement.mjs');
const {accompagnement} = await import('../public/pistes-texte.js');
try {
  const partenaire = liensAffilies();
  verifier.deepEqual(partenaire, objet('asso.json').liensAffilies);
  verifier.match(partenaire.elevenlabs, /^https:\/\/try\.elevenlabs\.io\/[a-zA-Z0-9_-]+$/);
  for (const valeur of ['http://try.elevenlabs.io/a', 'https://try.elevenlabs.io.exemple.fr/a', 'https://try.elevenlabs.io@example.invalid/a',
    partenaire.elevenlabs + '?x=2', partenaire.elevenlabs + '"', partenaire.elevenlabs + '#fragment', true, null]) {
    verifier.deepEqual(liensAffilies({liensAffilies:{elevenlabs:valeur}}), {});
  }
  const afficher = (etat, liens = partenaire) => inscription('elevenlabs', etat, liens, s => s);
  const annonce = afficher({});
  verifier.match(annonce, /Publicité · Lien affilié/);
  verifier.ok(annonce.includes('YABAÏ') && annonce.includes('commission') && annonce.includes('jeunes'));
  verifier.ok(annonce.indexOf('commission') < annonce.indexOf('data-lien='));
  verifier.deepEqual([...annonce.matchAll(/data-lien="([^"]+)"/g)].map(m => m[1]), [partenaire.elevenlabs, 'https://elevenlabs.io/fr']);
  verifier.doesNotMatch(annonce, /<(a |img|script|iframe)|href=|src=|onclick/);
  for (const etat of [{ok:true}, {attente:true}, {a_reconnecter:true}, {erreur:true}]) verifier.equal(afficher(etat), '');
  verifier.match(afficher({}, {}), /elevenlabs\.io\/fr/);
  verifier.doesNotMatch(afficher({}, {}), /affilié|try\./);
  verifier.equal(inscription('inconnu', {}, partenaire, s => s), '');
  verifier.match(inscription('treg', {}, partenaire, s => s), /data-lien="https:\/\/treg\.to"/);
  for (const etat of [{pret: true}, {jeton: true}, {connecteur: {etat: 'connecte'}}]) {
    verifier.equal(inscription('treg', etat, partenaire, s => s), '');
  }
  verifier.ok(lire('README.md').includes(lire('docs/message-d-installation.txt').trim()));
  verifier.ok(lire('README.md').includes('(' + partenaire.elevenlabs + ')'));
  for (const id of ['claude', 'codex', 'gemini']) verifier.match(renseignements(id), /data-lien="https:\/\//);
  for (const id of ['claude', 'codex', 'claude-code']) verifier.match(telechargement(id), /data-lien="https:\/\//);
  console.log('✓ Inscription facultative, information avant le clic, accès direct et comptes existants.');

  verifier.equal(objet('package.json').version, VERSION);
  const note = lireNouveautes(lire('docs/NOUVEAUTES.md'), '0')[0];
  verifier.equal(note.version, VERSION);
  verifier.ok(note.titre && note.resume);
  const outils = objet('outils/distribution/versions.json');
  const video = objet('lib/ffmpeg-portable.json');
  verifier.equal(new Set(Object.values(NOM_INSTALLATEUR)).size, 5);
  for (const [cible, nom] of Object.entries(NOM_INSTALLATEUR)) {
    for (const fichier of ['README.md', 'docs/TELECHARGER.md', 'docs/DISTRIBUTION.md']) {
      verifier.ok(lire(fichier).includes('https://github.com/toyrek/derush/releases/latest/download/' + nom), fichier + ' · ' + nom);
    }
    for (const source of [outils.node, outils.uv, video]) {
      const archive = source.archives[cible];
      verifier.match(archive.sha256, /^[0-9a-f]{64}$/);
      verifier.equal(path.basename(archive.fichier), archive.fichier);
    }
    const entree = {nom, octets: 1024, sha256: 'c'.repeat(64)};
    const index = {version: VERSION, fichiers: [entree]};
    verifier.equal(versionTelechargeable(index, nom), VERSION);
    verifier.equal(versionTelechargeable(index, 'autre.exe'), null);
    for (const version of ['../../', '0', '1.2.3/../abc', 1, null]) verifier.equal(versionTelechargeable({...index, version}, nom), null);
    for (const fichiers of [false, null, {}, [null], [{...entree, octets: -1}], [{...entree, sha256:'x'.repeat(64)}]]) {
      verifier.equal(versionTelechargeable({...index, fichiers}, nom), null);
    }
  }
  console.log('✓ Versions, empreintes et sélection des cinq installateurs sur six machines.');

  const file = new FileDAttente();
  const copie = path.join(t, 'incomplete');
  fs.writeFileSync(copie, 'archive de test incomplète');
  if (NOM_INSTALLATEUR[CIBLE]) await verifier.rejects(installerVideo(() => {}, copie), /ne correspond pas/);
  let appels = 0;
  const depart = preparationVideo(file, async prog => { appels++; prog(.3); if (appels === 1) throw new Error('Échec simulé'); });
  verifier.equal(depart.etat().etat, 'propose');
  verifier.equal(appels, 0);
  depart.lancer(); depart.lancer();
  await file.vide();
  verifier.equal(appels, 1);
  verifier.equal(depart.etat().etat, 'erreur');
  verifier.ok(!depart.etat().erreur.includes('simulé'));
  depart.lancer(); await file.vide(); depart.lancer();
  verifier.equal(appels, 2);
  verifier.equal(depart.etat(), null);
  console.log('✓ Archive refusée, double clic sans doublon et reprise après erreur.');

  const reperes = sourcesJapon();
  const avant = reperes.map(r => empreinte(r.fichier));
  const dossier = path.join(t, 'Japon en train');
  const projet = new Projet(dossier);
  const dejaFaites = file.recents.length;
  const debut = Date.now();
  await preparerJapon(projet, reperes, file);
  await file.vide();
  verifier.equal(file.recents.length, dejaFaites, 'L’exemple repasse par la file de préparation.');
  console.log('✓ Copie de la démo prête en ' + (Date.now() - debut) + ' ms. Aucune nouvelle analyse.');
  verifier.ok(fs.statSync(path.join(projet.cache, 'affiche.jpg')).size > 1000);
  const p = new Projet(dossier);
  verifier.equal(p.d.medias.length, 7);
  verifier.equal(p.d.montage.length, 5);
  verifier.equal(p.d.superpositions.length, 2);
  verifier.equal(p.d.marqueurs.length, 4);
  verifier.equal(sequence(p.d).duree, 16);
  verifier.equal(p.d.sortie.largeur, 1920);
  verifier.equal(p.d.sortie.hauteur, 1080);
  for (const m of p.d.medias) {
    verifier.equal(m.etat, 'pret');
    verifier.equal(path.dirname(m.chemin), path.join(dossier, 'rushes'));
    if (m.type === 'video') {
      verifier.equal(m.origine, 'illustration');
      verifier.deepEqual(m.mesures?.defauts, []);
      const mesure = JSON.parse(fs.readFileSync(path.join(p.cache, 'medias', m.id, 'mesures.json'), 'utf8'));
      verifier.ok(Number.isFinite(mesure.image.exposition));
      verifier.ok(fs.statSync(path.join(p.cache, 'medias', m.id, 'vignettes.jpg')).size > 1000);
    } else {
      verifier.ok(accompagnement(p.d.superpositions.find(s => s.media === m.id), m));
      const ondes = JSON.parse(fs.readFileSync(path.join(p.cache, 'medias', m.id, 'ondes.json'), 'utf8'));
      verifier.ok(ondes.niveaux.length >= 15 * ondes.pps);
    }
  }
  verifier.deepEqual(p.d.medias.map(m => empreinte(m.chemin)), avant);
  await verifier.rejects(preparerJapon(p, reperes, file), {code: 'EEXIST'});
  verifier.deepEqual(reperes.map(r => empreinte(r.fichier)), avant);
  // Deux plans de même durée intervertis. Les anciennes mesures ne correspondent plus.
  const autre = new Projet(path.join(t, 'Variante'));
  const variante = reperes.slice();
  [variante[0], variante[3]] = [variante[3], variante[0]];
  await preparerJapon(autre, variante, file);
  await file.vide();
  verifier.ok(file.recents.length > dejaFaites && autre.d.medias.every(m => m.etat === 'pret'));
  verifier.equal(empreinte(autre.d.medias[0].chemin), avant[3]);
  console.log('✓ Projet relu, cinq plans mesurés et deux pistes audio, sans effet sur les originaux.');
} finally {
  fs.rmSync(t, {recursive: true, force: true, maxRetries: 5});
}
