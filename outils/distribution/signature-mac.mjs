// La signature de l’app Mac à télécharger, et sa notarisation par Apple.
//
// Sans rien régler, l’app garde sa signature locale (« ad hoc »). macOS refuse alors la première ouverture d’une app
// reçue par un navigateur (« Élément Dérush non ouvert ») : seule une app signée par un certificat « Developer ID
// Application » et notarisée par Apple s’ouvre sans cette alerte.
//
// Avec un certificat, chaque programme de l’app est signé de l’intérieur vers l’extérieur, avec le runtime renforcé
// et un horodatage. L’app, puis l’image disque, partent chez Apple (notarytool) ; le ticket reçu est agrafé aux deux
// (stapler) : la première ouverture marche même sans internet.
//
//   DERUSH_SIGNATURE_MAC          l’identité du trousseau : « Developer ID Application: Nom (IDENTIFIANT) »
//   DERUSH_NOTARISATION_CLE       le fichier .p8 d’une clé d’API App Store Connect
//   DERUSH_NOTARISATION_ID_CLE    l’identifiant de cette clé
//   DERUSH_NOTARISATION_EMETTEUR  l’identifiant de l’émetteur (Issuer ID)
//   DERUSH_NOTARISATION_PROFIL    à la place des trois lignes précédentes, sur un Mac : un profil gardé dans le
//                                 trousseau par « xcrun notarytool store-credentials »
//
// DERUSH_SIGNATURE_MAC=repetition : la même signature (runtime renforcé, mêmes droits), mais locale et sans Apple.
// Elle sert à essayer le runtime renforcé sur les Mac de contrôle avant d’avoir un certificat. Ce fichier-là porte
// un autre nom et ne se publie pas.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
// Les droits demandés au runtime renforcé, au plus juste. La fenêtre : le micro et la caméra, pour les prises faites
// dans Dérush. Node : la mémoire que son moteur JavaScript écrit puis exécute, et les modules natifs que le moteur
// de rendu télécharge chez la personne (ils ne sont pas signés par l’association).
const DROITS = {app: path.join(ici, 'droits-mac-app.plist'), node: path.join(ici, 'droits-mac-node.plist')};
const PREFIXE = 'fr.yabai.derush.';

/** Ce que les variables demandent : {mode: 'locale'}, {mode: 'repetition', identite}, ou {mode: 'apple', identite, acces}. */
export function reglageSignature(env = process.env) {
  const voulu = String(env.DERUSH_SIGNATURE_MAC ?? '').trim();
  if (!voulu) return {mode: 'locale'};
  if (voulu === 'repetition') return {mode: 'repetition', identite: '-'};
  if (!/^Developer ID Application: \S/.test(voulu)) throw new Error('DERUSH_SIGNATURE_MAC attend une identité « Developer ID Application: … », ou « repetition ».');
  const lu = nom => String(env[nom] ?? '').trim();
  const profil = lu('DERUSH_NOTARISATION_PROFIL');
  const cle = lu('DERUSH_NOTARISATION_CLE'), idCle = lu('DERUSH_NOTARISATION_ID_CLE'), emetteur = lu('DERUSH_NOTARISATION_EMETTEUR');
  if (profil) return {mode: 'apple', identite: voulu, acces: ['--keychain-profile', profil]};
  // Une app signée mais pas notarisée serait refusée comme une app sans signature : on ne la fabrique pas.
  if (!cle || !idCle || !emetteur) throw new Error('Une app signée pour être distribuée doit être notarisée : donne DERUSH_NOTARISATION_PROFIL, ou DERUSH_NOTARISATION_CLE, DERUSH_NOTARISATION_ID_CLE et DERUSH_NOTARISATION_EMETTEUR.');
  if (!fs.statSync(cle, {throwIfNoEntry: false})?.isFile()) throw new Error('La clé de notarisation est introuvable.');
  return {mode: 'apple', identite: voulu, acces: ['--key', cle, '--key-id', idCle, '--issuer', emetteur]};
}

const MARQUES = new Set([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe]);
const UNIVERSELS = new Set([0xcafebabe, 0xcafebabf]);
/** Un programme natif du Mac (Mach-O, d’une puce ou universel) ? Lu dans ses huit premiers octets. */
export function estProgrammeMac(debut) {
  if (debut.length < 8) return false;
  const marque = debut.readUInt32BE(0);
  if (MARQUES.has(marque)) return true;
  // Un fichier .class de Java commence comme un programme universel : celui-ci annonce peu d’architectures.
  return UNIVERSELS.has(marque) && debut.readUInt32BE(4) > 0 && debut.readUInt32BE(4) < 20;
}

/** Les programmes natifs d’un dossier, les plus profonds d’abord (on signe de l’intérieur vers l’extérieur). */
export function programmesNatifs(dossier) {
  const trouves = [];
  const debut = Buffer.alloc(8);
  const parcourir = d => {
    for (const e of fs.readdirSync(d, {withFileTypes: true})) {
      const f = path.join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { parcourir(f); continue; }
      if (!e.isFile()) continue;
      const fd = fs.openSync(f, 'r');
      let lus;
      try { lus = fs.readSync(fd, debut, 0, 8, 0); } finally { fs.closeSync(fd); }
      if (lus === 8 && estProgrammeMac(debut)) trouves.push(f);
    }
  };
  parcourir(dossier);
  const profondeur = f => f.split(path.sep).length;
  return trouves.sort((a, b) => profondeur(b) - profondeur(a) || a.localeCompare(b));
}

// Une commande qui échoue ne redit pas ses arguments : l’identité, la clé et l’émetteur n’ont rien à faire dans un journal.
function outil(commande, args, quoi, {lire = false} = {}) {
  try {
    return execFileSync(commande, args, {encoding: 'utf8', stdio: ['ignore', lire ? 'pipe' : 'inherit', 'inherit'], maxBuffer: 64 * 1024 * 1024});
  } catch (e) {
    const erreur = new Error(quoi + ' a échoué' + (e.status != null ? ' (code ' + e.status + ')' : '') + '.');
    erreur.sortie = typeof e.stdout === 'string' ? e.stdout : '';
    throw erreur;
  }
}

/** Signe l’app : chaque programme d’abord, l’app ensuite (elle scelle le reste), puis une relecture stricte. */
export function signerApp(app, reglage) {
  if (reglage.mode === 'locale') throw new Error('La signature locale se fait avec l’app (construire-app.mjs).');
  const principal = path.join(app, 'Contents', 'MacOS', 'Derush');
  const commun = ['--force', '--sign', reglage.identite, '--options', 'runtime', ...(reglage.mode === 'apple' ? ['--timestamp'] : [])];
  const natifs = programmesNatifs(app);
  if (!natifs.includes(principal)) throw new Error('La fenêtre native de l’app est introuvable.');
  for (const f of natifs) {
    if (f === principal) continue; // signé avec l’app, juste après
    const droits = path.basename(f) === 'node' ? ['--entitlements', DROITS.node] : [];
    outil('codesign', [...commun, '--prefix', PREFIXE, ...droits, f], 'La signature de ' + path.relative(app, f));
  }
  outil('codesign', [...commun, '--entitlements', DROITS.app, app], 'La signature de l’app');
  outil('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], 'La relecture de la signature');
  for (const f of natifs) outil('codesign', ['--verify', '--strict', f], 'La relecture de ' + path.relative(app, f));
  console.log('App signée (' + (reglage.mode === 'apple' ? 'certificat Developer ID, horodatage' : 'répétition, sans certificat') + ', runtime renforcé) : ' + natifs.length + ' programmes.');
}

function notarytool(args, reglage, quoi) {
  return outil('xcrun', ['notarytool', ...args, ...reglage.acces], quoi, {lire: true});
}
/** La réponse de notarytool : un objet JSON, parfois précédé de lignes de suivi. */
function reponseJson(texte) {
  const propre = String(texte ?? '').trim();
  const debut = propre.startsWith('{') ? 0 : propre.lastIndexOf('\n{') + 1;
  return JSON.parse(propre.slice(debut));
}
/** L’avis de Gatekeeper sur la machine qui fabrique : montré, jamais bloquant (les Mac de contrôle tranchent). */
function avis(args, quoi) {
  try { outil('spctl', args, quoi); } catch (e) { console.warn(e.message + ' Les Mac de contrôle le rediront.'); }
}

/** Envoie un fichier (.zip ou .dmg) à Apple et attend sa réponse. Un refus montre le journal d’Apple. */
function soumettre(fichier, reglage) {
  const nom = path.basename(fichier);
  console.log('Notarisation de ' + nom + ' : envoi à Apple, puis attente de sa réponse (quelques minutes).');
  let reponse;
  try {
    reponse = reponseJson(notarytool(['submit', fichier, '--wait', '--timeout', '25m', '--output-format', 'json'], reglage, 'L’envoi de ' + nom + ' à Apple'));
  } catch (e) {
    try { reponse = reponseJson(e.sortie); } catch { throw e; }
  }
  const identifiant = /^[0-9a-f-]{36}$/i.test(String(reponse?.id)) ? reponse.id : null;
  let journal = '';
  if (identifiant) { try { journal = notarytool(['log', identifiant], reglage, 'La lecture du journal d’Apple'); } catch { /* le verdict suffit */ } }
  if (reponse?.status !== 'Accepted') {
    throw new Error('Apple n’a pas notarisé ' + nom + ' (' + String(reponse?.status ?? 'réponse illisible').slice(0, 80) + ').\n' + journal.slice(0, 8000));
  }
  // Un fichier accepté peut porter des remarques : elles se lisent ici, avant de devenir des refus.
  let remarques = [];
  try { remarques = JSON.parse(journal).issues ?? []; } catch { /* journal absent */ }
  for (const r of remarques.slice(0, 20)) console.warn('Remarque d’Apple : ' + String(r.severity) + ' · ' + String(r.path) + ' · ' + String(r.message));
  console.log(nom + ' notarisé par Apple.');
}

/** Notarise l’app (dans une archive, Apple ne reçoit pas un dossier) et agrafe le ticket à l’app. */
export function notariserApp(app, reglage, travail) {
  const archive = path.join(travail, 'Derush-notarisation.zip');
  outil('ditto', ['-c', '-k', '--keepParent', app, archive], 'L’archive de l’app');
  try { soumettre(archive, reglage); } finally { fs.rmSync(archive, {force: true}); }
  outil('xcrun', ['stapler', 'staple', app], 'L’agrafage du ticket à l’app');
  outil('xcrun', ['stapler', 'validate', app], 'La relecture du ticket de l’app');
  avis(['--assess', '--type', 'execute', '--verbose=4', app], 'L’avis de Gatekeeper sur l’app');
}

/** Signe l’image disque, la notarise et agrafe son ticket. */
export function notariserImage(image, reglage) {
  outil('codesign', ['--force', '--sign', reglage.identite, '--timestamp', '--identifier', PREFIXE + 'image', image], 'La signature de l’image disque');
  soumettre(image, reglage);
  outil('xcrun', ['stapler', 'staple', image], 'L’agrafage du ticket à l’image disque');
  outil('xcrun', ['stapler', 'validate', image], 'La relecture du ticket de l’image disque');
  avis(['--assess', '--type', 'open', '--context', 'context:primary-signature', '--verbose=4', image], 'L’avis de Gatekeeper sur l’image disque');
}
