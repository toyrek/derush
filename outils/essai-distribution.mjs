// Essais sans compte et sans accès réseau. Une copie jetable pour le premier projet.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {strict as verifier} from 'node:assert';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {VERSION, sequence} from '../lib/commun.mjs';
import {CIBLE, NOM_INSTALLATEUR, ANCIENS_NOMS, SCRIPT_LINUX, SCRIPT_MAC} from '../lib/plateforme.mjs';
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
const {liensAffilies, inscriptionHiggsfield} = await import('../lib/asso.mjs');
const {versionTelechargeable, lireNouveautes} = await import('../lib/maj.mjs');
const {FileDAttente} = await import('../lib/outils.mjs');
const {Projet} = await import('../lib/projet.mjs');
const {sourcesJapon, preparerJapon} = await import('../lib/demonstration.mjs');
const {preparationVideo, installerVideo} = await import('../lib/premier-lancement.mjs');
const {accompagnement} = await import('../public/pistes-texte.js');
const {machine, lignesMachine, commandeDerush, optionsMachine, lignesOptions} = await import('../lib/installation.mjs');
try {
  const partenaire = liensAffilies();
  verifier.deepEqual(partenaire, objet('asso.json').liensAffilies);
  verifier.equal(partenaire.treg, 'https://go.treg.to/yabai');
  for (const treg of ['http://go.treg.to/yabai', 'https://go.treg.to.example.org/yabai', 'https://go.treg.to@example.org/yabai',
    'https://partners.dub.co/programs/treg/links', 'https://treg.to/mcp/', 'https://go.treg.to/autre',
    partenaire.treg + '?source=essai', partenaire.treg + '#fragment', partenaire.treg + '/', true, [partenaire.treg], null]) {
    const sansTreg = {...partenaire};
    delete sansTreg.treg;
    verifier.deepEqual(liensAffilies({liensAffilies: {...partenaire, treg}}), sansTreg);
  }
  verifier.deepEqual(liensAffilies({liensAffilies: Object.create(partenaire)}), {});
  verifier.deepEqual(liensAffilies({liensAffilies: {treg: partenaire.treg}}), {treg: partenaire.treg});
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
  // Le lien de création de compte ne remplace ni la connexion ni la gestion de la clé.
  const adresses = html => [...html.matchAll(/data-lien="([^"]+)"/g)].map(m => m[1]);
  const siteHiggsfield = 'https://higgsfield.ai/';
  const sansLien = inscription('higgsfield', {}, {}, s => s);
  verifier.deepEqual(adresses(sansLien), [siteHiggsfield]);
  verifier.doesNotMatch(sansLien, /commission|affilié/);
  verifier.equal(inscriptionHiggsfield(siteHiggsfield), true);
  const lienEffets = partenaire.higgsfield;
  verifier.equal(lienEffets, 'https://higgsfield.ai?fpr=tarik-bcf3cc');
  // Les deux fichiers livrés sont ceux du dépôt officiel, sans requête à Higgsfield.
  verifier.equal(empreinte(path.join(depot, 'public/logos/higgsfield.svg')), '0cf0ea7b8365fef04d85cc43fb177fc79de8686b4d2192edf792ff93a164e9b1');
  verifier.equal(empreinte(path.join(depot, 'public/logos/higgsfield.png')), '2cf499154e52fcb197f36df4e3e04c965cc88015ddb6855aecc9e6412f3e858a');
  verifier.match(lire('public/logos/higgsfield-LICENCE.txt'), /MIT License[\s\S]+Copyright \(c\) 2026 Higgsfield AI/);
  const offreEffets = inscription('higgsfield', {}, partenaire, s => s);
  verifier.match(offreEffets, /Publicité · Lien affilié.*YABAÏ.*commission.*API/);
  verifier.ok(offreEffets.indexOf('commission') < offreEffets.indexOf('data-lien='));
  verifier.deepEqual(adresses(offreEffets), [lienEffets, siteHiggsfield]);
  verifier.doesNotMatch(offreEffets, /<(a |img|script|iframe)|href=|src=|onclick/);
  verifier.doesNotMatch(offreEffets, /\/logos\//);
  for (const etat of [{ok:true}, {attente:true}, {erreur:true}]) {
    verifier.equal(inscription('higgsfield', etat, partenaire, s => s), '');
  }
  for (const higgsfield of [siteHiggsfield, 'https://open.higgsfield.ai/api-keys', 'https://higgsfield.ai/affiliate',
    'https://higgsfield.ai.example.org/?fpr=test', 'https://higgsfield.ai@example.org/?fpr=test',
    'https://higgsfield.ai?fpr=autre', 'https://higgsfield.ai/?fpr=autre', 'http://higgsfield.ai/?fpr=test',
    lienEffets + '&autre=1', lienEffets + '#', lienEffets + '"', lienEffets + '\n', null, [lienEffets]]) {
    verifier.deepEqual(liensAffilies({liensAffilies:{higgsfield}}), {});
    if (higgsfield !== siteHiggsfield) verifier.equal(inscriptionHiggsfield(higgsfield), false);
  }
  verifier.ok(inscriptionHiggsfield(lienEffets));
  for (const guide of ['README.md', 'docs/HIGGSFIELD.md']) {
    const texte = lire(guide);
    const debut = texte.indexOf('**Publicité · Lien affilié Higgsfield.**');
    verifier.ok(debut >= 0);
    const offre = texte.slice(debut, debut + 600);
    verifier.ok(offre.includes('(' + lienEffets + ')') && offre.includes('(' + siteHiggsfield + ')'));
    verifier.match(offre, /commission.*API/);
  }
  const direct = inscription('treg', {}, {}, s => s);
  verifier.deepEqual(adresses(direct), ['https://treg.to']);
  verifier.doesNotMatch(direct, /affilié|commission/);
  const {treg} = partenaire;
  const proposer = etat => inscription('treg', etat, {treg}, s => s);
  const offre = proposer({});
  verifier.match(offre, /Publicité · Lien affilié.*Dub.*clics.*Treg.*YABAÏ.*commission.*recharges.*six mois.*premier paiement/);
  verifier.ok(offre.indexOf('commission') < offre.indexOf('data-lien='));
  verifier.deepEqual(adresses(offre), [treg, 'https://treg.to']);
  verifier.doesNotMatch(offre, /<(a |img|script|iframe)|href=|src=|onclick/);
  for (const etat of [{pret: true}, {jeton: true}, {connecteur: {etat: 'connecte'}}, {erreur: true}, {attente: true}]) {
    verifier.equal(proposer(etat), '');
  }
  verifier.equal(inscription('treg', {}, Object.create({treg}), s => s), direct);
  verifier.ok(lire('README.md').includes(lire('docs/message-d-installation.txt').trim()));
  verifier.ok(lire('README.md').includes('(' + partenaire.elevenlabs + ')'));
  verifier.ok(lire('README.md').includes('(' + partenaire.treg + ')'));
  for (const id of ['claude', 'codex', 'gemini']) verifier.match(renseignements(id), /data-lien="https:\/\//);
  for (const id of ['claude', 'codex', 'claude-code']) verifier.match(telechargement(id), /data-lien="https:\/\//);
  console.log('✓ Inscription facultative, information avant le clic, accès direct et comptes existants.');

  verifier.equal(objet('package.json').version, VERSION);
  verifier.equal(lire('README.md').match(/^\*\*Version ([\d.]+)\*\*/m)?.[1], VERSION, 'Version affichée sur GitHub');
  const note = lireNouveautes(lire('docs/NOUVEAUTES.md'), '0')[0];
  verifier.equal(note.version, VERSION);
  verifier.ok(note.titre && note.resume);
  const outils = objet('outils/distribution/versions.json');
  const video = objet('lib/ffmpeg-portable.json');
  // Un fichier par système : le même installateur pour tous les PC, la même image pour tous les Mac.
  verifier.equal(new Set(Object.values(NOM_INSTALLATEUR)).size, 4);
  verifier.equal(NOM_INSTALLATEUR['windows-x64'], NOM_INSTALLATEUR['windows-arm64']);
  verifier.equal(NOM_INSTALLATEUR['mac-arm64'], NOM_INSTALLATEUR['mac-x64']);
  const pages = ['README.md', 'docs/TELECHARGER.md', 'docs/DISTRIBUTION.md'];
  const lien = nom => 'https://github.com/toyrek/derush/releases/latest/download/' + nom;
  for (const fichier of pages) verifier.ok(lire(fichier).includes(lien(SCRIPT_LINUX)), fichier + ' · ' + SCRIPT_LINUX);
  for (const fichier of ['README.md', 'docs/PREMIER-MONTAGE.md']) {
    verifier.ok(lire(fichier).includes(lien('Derush-Japon-en-train.mp4')), fichier + ' doit proposer la démo de la dernière version.');
  }
  for (const fichier of pages) verifier.ok(lire(fichier).includes(lien(SCRIPT_MAC)), fichier + ' · ' + SCRIPT_MAC);
  for (const [cible, nom] of Object.entries(NOM_INSTALLATEUR)) {
    for (const fichier of pages) verifier.ok(lire(fichier).includes(lien(nom)), fichier + ' · ' + nom);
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
  console.log('✓ Versions, empreintes et sélection des quatre installateurs sur six machines.');

  // Les noms d’avant l’installateur commun restent publiés : une copie déjà installée cherche le sien.
  for (const [ancien, cible] of Object.entries(ANCIENS_NOMS)) {
    verifier.equal(NOM_INSTALLATEUR[cible], 'Derush-Windows.exe');
    for (const fichier of ['README.md', 'docs/TELECHARGER.md', 'docs/message-d-installation.txt', 'INSTALLER.md']) verifier.ok(!lire(fichier).includes(ancien), fichier + ' propose encore ' + ancien);
    verifier.ok(lire('docs/DISTRIBUTION.md').includes(ancien));
    const commun = {nom: 'Derush-Windows.exe', octets: 2048, sha256: 'a'.repeat(64)};
    verifier.equal(versionTelechargeable({version: VERSION, fichiers: [commun, {...commun, nom: ancien, copie_de: commun.nom}]}, ancien), VERSION);
  }
  const catalogue = lire('outils/distribution/catalogue.mjs');
  verifier.ok(catalogue.includes('ANCIENS_NOMS') && catalogue.includes('copie_de') && catalogue.includes('SCRIPT_LINUX'));
  // L’installateur de Windows porte les deux fichiers d’un PC ARM et choisit d’après le vrai processeur.
  const nsis = lire('outils/distribution/installer.nsi');
  for (const repere of ['${IsNativeARM64}', '${IsNativeAMD64}', 'arm64/uv.exe', 'arm64/distribution.json']) verifier.ok(nsis.includes(repere), repere);
  verifier.ok(!nsis.includes('${ARCH}'));
  const assembleur = lire('outils/distribution/assembler.mjs');
  verifier.ok(assembleur.includes("marque('windows-arm64')") && assembleur.includes("versions.uv.archives['windows-arm64']"));
  // Le script de Debian et Ubuntu : entier, sans fin de ligne de Windows, avec les deux paquets à leur nom publié.
  const script = lire('outils/distribution/installer-linux.sh');
  verifier.ok(script.startsWith('#!/bin/sh\n') && !script.includes('\r'));
  verifier.equal(script.trimEnd().split('\n').pop(), 'installer_derush "$@"');
  for (const repere of [NOM_INSTALLATEUR['linux-x64'], NOM_INSTALLATEUR['linux-arm64'], 'dpkg --print-architecture', 'SHA256SUMS.txt', 'sha256sum', '--telecharger']) verifier.ok(script.includes(repere), repere);
  verifier.ok(!/\bsudo\b[^\n]*\brm\b|curl[^\n]*\|\s*(sudo\s+)?(ba)?sh/.test(script.split('\n').filter(l => !l.startsWith('#')).join('\n')));
  // Le message à coller à son IA et son guide nomment les trois fichiers et le bilan.
  for (const fichier of ['docs/message-d-installation.txt', 'INSTALLER.md']) {
    for (const repere of ['Derush-Windows.exe', 'Derush-macOS.dmg', SCRIPT_LINUX, 'SHA256SUMS.txt', 'installer --bilan']) verifier.ok(lire(fichier).includes(repere), fichier + ' · ' + repere);
  }
  verifier.ok(lire('docs/message-d-installation.txt').includes('https://raw.githubusercontent.com/toyrek/derush/main/INSTALLER.md'));
  verifier.ok(lire('docs/DISTRIBUTION.md').includes('message-d-installation.txt'));
  console.log('✓ Un fichier par système, anciens noms gardés, script Linux et message pour l’IA.');

  // Le Mac. Tant qu’Apple n’a pas notarisé l’app, macOS refuse sa première ouverture après un téléchargement par
  // navigateur : la page, le guide et l’image disque disent quoi faire, et un script installe sans cette alerte.
  verifier.ok(catalogue.includes('SCRIPT_MAC') && catalogue.includes('installer-mac.sh'));
  const scriptMac = lire('outils/distribution/installer-mac.sh');
  verifier.ok(scriptMac.startsWith('#!/bin/sh\n') && !scriptMac.includes('\r'));
  verifier.equal(scriptMac.trimEnd().split('\n').pop(), 'installer_derush "$@"');
  for (const repere of [NOM_INSTALLATEUR['mac-arm64'], 'SHA256SUMS.txt', 'shasum -a 256', 'hdiutil attach', 'ditto ', 'distribution.json', '--telecharger', '--sans-ouvrir']) verifier.ok(scriptMac.includes(repere), repere);
  // Sur Mac, « sh » est un bash de 2007 : il prend le « … » collé à une variable pour la suite de son nom (vu sur
  // un Mac de contrôle : « destination… : unbound variable »). Devant un caractère accentué, le nom se met entre accolades.
  verifier.doesNotMatch(scriptMac, /\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7f]/);
  // Il ne demande aucun droit et ne touche à aucune protection du Mac : ni mot de passe, ni marque retirée, ni Gatekeeper.
  const gestes = scriptMac.split('\n').filter(l => !l.trimStart().startsWith('#')).join('\n');
  verifier.ok(!/\bsudo\b|\bxattr\b|\bspctl\b|\bcsrutil\b|\bdefaults\s+write\b|curl[^\n]*\|\s*(ba)?sh/.test(gestes));
  const rappel = lire('outils/distribution/premiere-ouverture-mac.html');
  for (const fichier of ['docs/TELECHARGER.md', 'docs/DISTRIBUTION.md', 'INSTALLER.md']) {
    for (const repere of ['Confidentialité et sécurité', 'Ouvrir quand même']) verifier.ok(lire(fichier).includes(repere), fichier + ' · ' + repere);
  }
  for (const repere of ['Confidentialité et sécurité', 'Ouvrir quand même', 'Terminé', lien(SCRIPT_MAC)]) verifier.ok(rappel.includes(repere), repere);
  verifier.ok(lire('docs/TELECHARGER.md').includes('https://support.apple.com/fr-fr/102445'));
  // Aucun texte lu par une personne ne lui fait retirer la marque d’un fichier ni couper Gatekeeper.
  for (const texte of [rappel, ...['README.md', 'docs/TELECHARGER.md', 'docs/NOUVEAUTES.md', 'docs/message-d-installation.txt'].map(lire)]) {
    verifier.doesNotMatch(texte, /xattr\s+-|spctl\s+--(master|global)-disable|csrutil/);
  }
  verifier.ok(assembleur.includes('premiere-ouverture-mac.html') && assembleur.includes('notariserImage') && assembleur.includes('-repetition.dmg'));
  // La signature : locale sans réglage, répétition sans certificat, et jamais de certificat sans notarisation.
  const {reglageSignature, estProgrammeMac, programmesNatifs} = await import('./distribution/signature-mac.mjs');
  const identite = 'Developer ID Application: Association (ABCDE12345)';
  verifier.deepEqual(reglageSignature({}), {mode: 'locale'});
  verifier.deepEqual(reglageSignature({DERUSH_SIGNATURE_MAC: ' repetition '}), {mode: 'repetition', identite: '-'});
  verifier.throws(() => reglageSignature({DERUSH_SIGNATURE_MAC: 'Apple Development: quelqu’un'}), /Developer ID Application/);
  verifier.throws(() => reglageSignature({DERUSH_SIGNATURE_MAC: '-'}), /Developer ID Application/);
  verifier.throws(() => reglageSignature({DERUSH_SIGNATURE_MAC: identite}), /notarisée/);
  verifier.throws(() => reglageSignature({DERUSH_SIGNATURE_MAC: identite, DERUSH_NOTARISATION_CLE: 'cle.p8', DERUSH_NOTARISATION_ID_CLE: 'K'}), /notarisée/);
  verifier.throws(() => reglageSignature({DERUSH_SIGNATURE_MAC: identite, DERUSH_NOTARISATION_CLE: path.join(t, 'absente.p8'), DERUSH_NOTARISATION_ID_CLE: 'K', DERUSH_NOTARISATION_EMETTEUR: 'E'}), /introuvable/);
  verifier.deepEqual(reglageSignature({DERUSH_SIGNATURE_MAC: identite, DERUSH_NOTARISATION_PROFIL: 'derush'}), {mode: 'apple', identite, acces: ['--keychain-profile', 'derush']});
  const cleApi = path.join(t, 'cle.p8');
  fs.writeFileSync(cleApi, 'clé de test');
  verifier.deepEqual(reglageSignature({DERUSH_SIGNATURE_MAC: identite, DERUSH_NOTARISATION_CLE: cleApi, DERUSH_NOTARISATION_ID_CLE: 'K', DERUSH_NOTARISATION_EMETTEUR: 'E'}),
    {mode: 'apple', identite, acces: ['--key', cleApi, '--key-id', 'K', '--issuer', 'E']});
  const octets = (marque, suite = 0) => { const b = Buffer.alloc(8); b.writeUInt32BE(marque, 0); b.writeUInt32BE(suite, 4); return b; };
  for (const marque of [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe]) verifier.ok(estProgrammeMac(octets(marque)));
  verifier.ok(estProgrammeMac(octets(0xcafebabe, 2)), 'Un programme universel, pour les deux puces.');
  verifier.ok(!estProgrammeMac(octets(0xcafebabe, 52)), 'Un fichier .class de Java n’est pas un programme du Mac.');
  verifier.ok(!estProgrammeMac(Buffer.from('#!/bin/sh\n')) && !estProgrammeMac(Buffer.alloc(4)) && !estProgrammeMac(octets(0x7f454c46)));
  // Les programmes natifs que le dépôt livre : chacun doit être signé à son tour. Un lien n’est jamais suivi.
  const natifs = [...programmesNatifs(path.join(depot, 'outils')), ...programmesNatifs(path.join(depot, 'bin'))].map(f => path.basename(f));
  verifier.deepEqual(natifs.sort(), ['coque-mac', 'derush-vision', 'lanceur-mac']);
  // Les droits demandés au runtime renforcé : du XML en ASCII (Apple refuse le reste), et jamais le droit de débogage.
  const droits = {app: lire('outils/distribution/droits-mac-app.plist'), node: lire('outils/distribution/droits-mac-node.plist')};
  for (const texte of Object.values(droits)) {
    verifier.ok(texte.startsWith('<?xml') && /^[\x09\x0a\x20-\x7e]+$/.test(texte) && !texte.includes('get-task-allow'));
  }
  verifier.deepEqual([...droits.app.matchAll(/<key>([^<]+)<\/key>/g)].map(m => m[1]), ['com.apple.security.device.audio-input', 'com.apple.security.device.camera']);
  verifier.deepEqual([...droits.node.matchAll(/<key>([^<]+)<\/key>/g)].map(m => m[1]),
    ['com.apple.security.cs.allow-jit', 'com.apple.security.cs.allow-unsigned-executable-memory', 'com.apple.security.cs.disable-library-validation']);
  // Le contrôle : une seule étape lit les secrets, celle qui pose le certificat sur le Mac de fabrication.
  const controle = lire('.github/workflows/distribution.yml');
  const etapes = controle.split(/\n {6}- /);
  const avecSecrets = etapes.filter(e => e.includes('secrets.'));
  verifier.equal(avecSecrets.length, 1);
  verifier.ok(avecSecrets[0].startsWith("if: matrix.cible == 'mac' && inputs.signature_mac == 'automatique'"));
  for (const repere of ['Derush-macOS.sh', '--lanceur --ouvrir', 'com.apple.quarantine', 'spctl --assess', 'stapler validate']) verifier.ok(controle.includes(repere), repere);
  console.log('✓ Mac : première ouverture expliquée, installation par commande, signature Apple prête et gardée.');

  // Le bilan réglé pour la machine : la formule selon la place et la mémoire, la carte graphique, les options.
  const Go = 1024 ** 3;
  verifier.equal(commandeDerush({telechargee: false}), 'node derush.mjs');
  const complete = commandeDerush({telechargee: true, programme: '/opt/x/node', racine: '/opt/x/app'});
  verifier.ok(complete === 'derush' || complete === '"/opt/x/node" "' + path.join('/opt/x/app', 'derush.mjs') + '"');
  const pc = machine({memoire: 32 * Go, libre: 400 * Go, arch: 'x64', mac: false, windows: false, telechargee: true, commande: 'derush', carte: {nom: 'NVIDIA GeForce RTX 4070', memoire_mo: 12282}});
  verifier.equal(pc.formule, 'derush installer');
  verifier.equal(pc.carte, 'carte NVIDIA GeForce RTX 4070 (12 Go)');
  verifier.equal(pc.puce, 'processeur Intel ou AMD (x64)');
  verifier.ok(pc.confortable && !pc.leger && !pc.bloque);
  verifier.ok(pc.conseils.some(c => c.startsWith('Carte NVIDIA')));
  const lignes = lignesMachine(pc);
  verifier.match(lignes[0], /^Cette machine : .+ · processeur Intel ou AMD \(x64\) · 32 Go de mémoire · 400 Go libres · carte NVIDIA GeForce RTX 4070 \(12 Go\)$/);
  verifier.ok(lignes[1].includes('l’application téléchargée') && lignes[1].endsWith('derush'));
  verifier.equal(lignes[2], 'Formule conseillée : derush installer');
  // Sous Windows, la commande de l’application commence par un guillemet : PowerShell veut « & » devant.
  const guillemets = '"C:\\x\\node.exe" "C:\\x\\app\\derush.mjs"';
  const surPc = machine({memoire: 16 * Go, libre: 100 * Go, arch: 'x64', mac: false, windows: true, telechargee: true, commande: guillemets, carte: null});
  verifier.equal(surPc.formule, guillemets + ' installer');
  verifier.ok(surPc.conseils[0].includes('PowerShell') && surPc.conseils[0].includes('&'));
  verifier.ok(!pc.conseils.some(c => c.includes('PowerShell')));
  verifier.ok(!machine({memoire: 16 * Go, libre: 100 * Go, arch: 'x64', mac: false, windows: true, telechargee: false, commande: 'node derush.mjs', carte: null}).conseils.some(c => c.includes('PowerShell')));
  const portable = machine({memoire: 8 * Go, libre: 100 * Go, arch: 'arm64', mac: false, windows: false, telechargee: false, commande: 'node derush.mjs', carte: null});
  verifier.equal(portable.formule, 'node derush.mjs installer --leger');
  verifier.equal(portable.puce, 'processeur ARM (arm64)');
  verifier.equal(portable.carte, null);
  verifier.ok(portable.leger && portable.conseils.some(c => c.startsWith('Pas de carte NVIDIA')));
  verifier.ok(!lignesMachine(portable)[0].includes('carte'));
  const plein = machine({memoire: 16 * Go, libre: 1.6 * Go, arch: 'arm64', mac: true, windows: false, telechargee: true, commande: 'derush', carte: null});
  verifier.ok(plein.bloque && plein.formule === null && plein.puce === 'puce Apple');
  verifier.ok(!plein.conseils.some(c => /NVIDIA/.test(c)), 'Un Mac n’a pas de conseil sur la carte NVIDIA.');
  verifier.match(lignesMachine(plein)[2], /aucune pour l’instant/);
  const etat = {
    outils: {ok: false, installable: true, nom: 'Python de Dérush'},
    whisper: {ok: false, installable: true, taille: '1,7 Go', nom: 'Whisper'},
    voix: {ok: true, nom: 'Demucs (htdemucs)', detail: 'Sur ton processeur.', accelerer: 'Utiliser la carte · 2,1 Go'},
    detourage: {ok: false, installable: true, taille: '2,2 Go', nom: 'Détourage', pourquoi: 'Pas encore installé.'},
    alignement: null,
    lourd: {ok: false, installable: true, taille: '44 Go', nom: 'Le plus lourd', pourquoi: 'Sur demande.'},
    sanscarte: {ok: false, installable: false, nom: 'Il faut une carte', pourquoi: 'Pas ici.'},
    pret: {ok: true, nom: 'Déjà là', detail: 'Prêt.'},
    vision: {ok: false, installable: true, taille: '2,2 Go', nom: 'Vision PC', pourquoi: 'Recadre au centre sans lui.'},
  };
  const options = await optionsMachine({etat, commande: 'derush', mac: false});
  verifier.deepEqual(options.map(o => o.cle), ['vision', 'voix', 'lourd']);
  verifier.deepEqual(options[0], {cle: 'vision', nom: 'Vision PC', poids: '2,2 Go', pourquoi: 'Recadre au centre sans lui.', commande: 'derush installer vision'});
  verifier.equal(options[1].poids, 'Utiliser la carte · 2,1 Go');
  verifier.deepEqual((await optionsMachine({etat, commande: 'derush', mac: true})).map(o => o.cle), ['vision', 'detourage', 'voix', 'lourd']);
  verifier.deepEqual((await optionsMachine({etat: {...etat, whisper: {ok: true, nom: 'Whisper', detail: 'Sur ton processeur.', accelerer: 'Utiliser la carte · 630 Mo'}}, commande: 'derush', mac: false})).map(o => o.cle), ['whisper', 'vision', 'voix', 'lourd']);
  const dites = lignesOptions(options);
  verifier.equal(dites.length, 1 + 2 * options.length);
  verifier.equal(dites[1], '· Vision PC — 2,2 Go : derush installer vision');
  verifier.deepEqual(lignesOptions([]), []);
  console.log('✓ Bilan réglé pour la machine : formule, carte graphique et options avec leur poids.');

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
