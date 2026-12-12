// Essai du studio invité, sur le serveur de collecte local et le faux micro de Chrome.
// Aucun lien public. DERUSH_ESSAI_CAPTURES garde les écrans de la séance fictive.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {creerCollecteVoix, empreinteVoix} from '../lib/studio-voix-web.mjs';
import {diagnosticPrise} from '../public/studio-voix/signal.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-mobile-'));
const photos = process.env.DERUSH_ESSAI_CAPTURES;
const cle = () => randomBytes(32).toString('base64url');
const hote = cle(), participant = cle(), id = randomBytes(16).toString('hex');
const serveur = creerCollecteVoix({dossier: path.join(tmp, 'prises'), cle: hote});
const largeur = Number(process.env.DERUSH_ESSAI_LARGEUR) || 390;
const hauteur = Number(process.env.DERUSH_ESSAI_HAUTEUR) || 844;
const simple = process.argv.includes('--apercu');
const echec = process.argv.includes('--coupure');
const conflit = process.argv.includes('--conflit') || process.argv.includes('--remplacer');
const remplacer = process.argv.includes('--remplacer');
// Une deuxième voix dépose un son différent entre l'ouverture et l'envoi.
const autre = Buffer.alloc(44 + 16000);
autre.write('RIFF',0); autre.writeUInt32LE(autre.length - 8,4); autre.write('WAVEfmt ',8);
autre.writeUInt32LE(16,16); autre.writeUInt16LE(1,20); autre.writeUInt16LE(1,22);
autre.writeUInt32LE(16000,24); autre.writeUInt32LE(32000,28); autre.writeUInt16LE(2,32);
autre.writeUInt16LE(16,34); autre.write('data',36); autre.writeUInt32LE(16000,40);
for(let i=0; i<8000; i++) autre.writeInt16LE(9000 * Math.sin(i / 5),44+i*2);
const analyser = (v) => diagnosticPrise({getChannelData: () => v, sampleRate: 16000, numberOfChannels: 1, length: v.length});
const canal = new Float32Array(16000);
assert.match(analyser(canal).alerte, /aucun son/);
assert.match(analyser(canal.fill(.01)).alerte, /faible/);
assert.match(analyser(canal.fill(1)).alerte, /saturer/);
assert.deepEqual(analyser(canal.fill(0).fill(.25, 3200, 9600)), {audible: .4, alerte: ''});
let tentatives = 0;
const [traiter] = serveur.listeners('request');
serveur.removeListener('request', traiter);
serveur.on('request', async (req, res) => {
  if (req.method === 'PUT' && req.url.includes('/prise/') && !req.headers['x-essai-second']) {
    tentatives++;
    if (echec && tentatives === 1) {
      req.resume();
      res.writeHead(503, {'content-type': 'application/json'}).end('{}');
      return;
    }
    if (conflit && tentatives === (echec ? 2 : 1)) {
      const r = await fetch('http://127.0.0.1:' + serveur.address().port + req.url, {
        method: 'PUT', headers: {authorization: 'Bearer ' + participant, 'If-Match': '-', 'X-Essai-Second': '1'}, body: autre,
      });
      assert.equal(r.status, 200);
      await r.json();
    }
  }
  traiter(req, res);
});
const phrases = [
  {texte: 'On pensait avoir six heures d’avance. Et là, on a vu la file.', ton: 'Raconte-le à un ami', pause: 'Marque une pause après « avance ».', duree: 4.8},
  {texte: 'Tu vois sa tête ?', ton: 'Avec le sourire', pause: '', duree: 1.65},
  {texte: 'On a fini par arriver juste à temps.', ton: '', pause: '', duree: 3},
];
const voir = (nom) => photos ? {capture: path.resolve(photos, nom + '.png')} : {};
try {
  if (photos) fs.mkdirSync(photos, {recursive: true});
  await new Promise((ok, ko) => serveur.once('error', ko).listen(0, '127.0.0.1', ok));
  const adresse = 'http://127.0.0.1:' + serveur.address().port;
  const r = await fetch(adresse + '/regie/' + id, {method: 'PUT', headers: {authorization: 'Bearer ' + hote}, body: JSON.stringify({
    invite: empreinteVoix(participant), regie: empreinteVoix(cle()), titre: 'Dernier appel pour Osaka', narrateur: 'Camille', phrases,
  })});
  assert.equal(r.status, 201);
  const etapes = [
    {jusqua: "location.origin===" + JSON.stringify(adresse) + " && document.readyState==='complete' && !!document.querySelector('#phrase')"},
    {js: "setTimeout(()=>location.replace(" + JSON.stringify(adresse+'/#'+id+'.'+participant) + "),10);true"},
    {attendre: 300},
    {jusqua: "document.querySelector('#lecture:not([hidden]) #phrase')?.textContent.includes('six heures')"},
    {js: "!location.hash && !!sessionStorage.getItem('derush-invitation')",dire:'Invitation à l’abri dans cet onglet'},
    {attendre: 380}, voir('01-lecture'),
    {js: "document.documentElement.scrollWidth <= innerWidth+1 && innerWidth===" + largeur, dire: 'Largeur'},
    {clic: '#sommaire'}, {attendre: 200}, voir('01b-liste'),
    {clic: '#liste button:last-child'}, {jusqua: "document.querySelector('#phrase')?.textContent.includes('arriver') && !document.querySelector('#sommaire').disabled"},
    {clic: '#sommaire'}, {attendre: 200}, {clic: '#liste button:first-child'},
    {jusqua: "document.querySelector('#phrase')?.textContent.includes('six heures') && !document.querySelector('#micro').disabled"},
  ];
  if (!simple) {
    etapes.push({clic: '#micro'}, {jusqua: "document.querySelector('#console')?.dataset.phase==='direct'"}, {attendre: 1450},
      voir('02-enregistrement'), {clic: '#micro'}, {jusqua: "!!document.querySelector('#garder:not([hidden]):enabled')"},
      {attendre: 300}, voir('03-ecoute'), {clic: '#garder'});
    if (!conflit || echec) etapes.push({jusqua: "document.querySelector('#phrase')?.textContent.includes('sa tête')"}, voir('04-suite'));
    if (echec) etapes.push(
      {jusqua: "!!document.querySelector('#reprise:not([hidden]) #synchroniser:enabled')"},
      {js: 'setTimeout(()=>location.reload(),20);true'}, {attendre: 450},
      {jusqua: "!!document.querySelector('#reprise:not([hidden]) #synchroniser:enabled')"},
      {js: "document.querySelector('#terminer').hidden && document.querySelector('#progression').value===0", dire: 'En attente'},
      {clic: '#synchroniser'});
    if (conflit) etapes.push(
      {jusqua: "!!document.querySelector('#comparaison:not([hidden])') && document.querySelector('#autre').readyState >= 1 && !document.querySelector('#garder').disabled"},
      {js: "document.querySelector('#progression').value===1 && document.querySelector('#synchroniser').hidden && document.querySelector('#terminer').hidden && document.querySelector('#audio').src !== document.querySelector('#autre').src",dire:'Comparaison des deux prises'},
      {attendre: 200}, voir('06-comparaison'), {clic: remplacer ? '#garder' : '#jeter'},
      {jusqua: "document.querySelector('#comparaison').hidden && !document.querySelector('#sommaire').disabled"});
    if (echec || conflit) etapes.push({jusqua: "document.querySelector('#progression')?.value===1 && document.querySelector('#reprise').hidden"},
      {attendre: 200}, voir('05-reprise'));
  }
  const f = path.join(tmp, 'etapes.json');
  fs.writeFileSync(f, JSON.stringify(etapes), {mode: 0o600});
  const script = fileURLToPath(new URL('./essai-interface.mjs', import.meta.url));
  const {stdout} = await promisify(execFile)(process.execPath, [script, adresse + '/?c=essai', f, String(largeur), String(hauteur)], {
    env: {...process.env, DERUSH_ESSAI_TACTILE: '1', TMPDIR: tmp, TEMP: tmp, TMP: tmp}, windowsHide: true, timeout: 85000,
  });
  assert.doesNotMatch(stdout, /⚠|ERREURS DE LA PAGE|: false/);
  assert.equal(tentatives, simple ? 0 : 1 + Number(echec) + Number(remplacer));
  const fiche = await (await fetch(adresse + '/seance/' + id, {headers: {authorization: 'Bearer ' + participant}})).json();
  assert.equal(Object.keys(fiche.prises).length, simple ? 0 : 1);
  assert.equal(fiche.etat, 'ouverte');
  if (!simple) assert(fiche.prises[0].taille > 128);
  if (!simple && conflit) assert.equal(fiche.prises[0].hash === empreinteVoix(autre), !remplacer);
  console.log('Studio voix · ' + largeur + ' × ' + hauteur + ' · ' + (simple ? 'ouverture' : 'enregistrement, écoute et dépôt') + ' vérifiés.');
} finally {
  serveur.closeAllConnections();
  serveur.close();
  fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 8, retryDelay: 150});
}
