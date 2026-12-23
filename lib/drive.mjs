// Dérush — Google Drive, et les connecteurs que l'IA a le droit de voir.
// Le Drive passe par deux chemins qui se complètent :
// - le connecteur « claude.ai Google Drive » de ton compte Claude (chercher, lire les Google Docs, Sheets et Slides,
//   créer un document) : pour Claude seulement ;
// - le dossier Google Drive synchronisé sur l'ordinateur (Google Drive pour ordinateur) : les gros fichiers s'y lisent
//   directement, et Dérush y dépose les vidéos que tu envoies sur ton Drive. Pour Claude comme pour Codex.
//   « Depuis mon Drive » (lib/drive-medias.mjs) y retrouve des rushes et les importe dans un projet.
// Claude Code charge tous les connecteurs de ton compte (messagerie, agenda, Notion…) : Dérush ne lui laisse que ceux que
// tu lui donnes (Drive, Treg). Les autres sont refusés, et une garde arrête Claude dès son démarrage s'il en voit un
// autre (il est relancé aussitôt, sans lui).
import fs from 'node:fs';
import path from 'node:path';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {dossiersGoogleDrive, lier, delier, SYSTEME, gardeLesDroits} from './plateforme.mjs';
import {lireReglages, changerReglages} from './reglages.mjs';
import {etatTreg, NOMS_TREG, configTregClaude} from './treg.mjs';

export const NOM_CONNECTEUR = 'claude.ai Google Drive';
export const PREFIXE_OUTILS = 'mcp__claude_ai_Google_Drive__';
/** Les outils du Drive qui modifient, partagent ou suppriment l'existant : jamais donnés à l'IA. */
const OUTILS_INTERDITS = ['share_file', 'trash_file', 'update_file', 'delete_file', 'move_file', 'rename_file'];

/**
 * Le dossier Google Drive de l'ordinateur : {compte, monDrive, partages} ou null.
 * DERUSH_DRIVE (pour les essais) remplace le vrai Drive par un dossier donné, qui joue « Mon Drive » : un essai ne lit
 * jamais le vrai Drive de la personne. Un dossier qui n'existe pas veut dire « pas de Drive sur cet ordinateur ».
 */
export function dossiersDrive() {
  const essai = process.env.DERUSH_DRIVE;
  if (essai) return fs.existsSync(essai) ? {compte: 'essai', monDrive: path.resolve(essai), partages: null} : null;
  return dossiersGoogleDrive();
}

/** Le lien officiel de Google Drive pour ordinateur, et ce qu'il faut dire quand il manque (selon le système). */
export const LIEN_DRIVE_ORDINATEUR = 'https://www.google.com/drive/download/';
export function aideInstallationDrive(systeme = SYSTEME) {
  if (systeme === 'linux') {
    return {lien: LIEN_DRIVE_ORDINATEUR, texte: 'Google ne fait pas « Google Drive pour ordinateur » sous Linux. Monte ton Drive avec rclone ou Insync dans un dossier « GoogleDrive » de ton dossier personnel, puis rouvre cette fenêtre.'};
  }
  return {lien: LIEN_DRIVE_ORDINATEUR, texte: 'Installe Google Drive pour ordinateur (gratuit, sur le site de Google), connecte ton compte, puis rouvre cette fenêtre : Dérush verra ton Drive comme un dossier, sans rien télécharger d’avance.'};
}

/** Où en est le Drive pour Dérush : réglage, dossier synchronisé, dernier état connu du connecteur. */
export function etatDrive() {
  const r = lireReglages();
  const d = dossiersDrive();
  return {
    actif: r.drive_claude !== false,
    synchronise: !!d, dossier: d ? path.basename(d.monDrive) : null, partages: !!d?.partages,
    connecteur: r.drive_connecteur ?? null, // {etat: 'connecte' | 'a_autoriser' | 'echec', le}
    ...(d ? {} : {installer: aideInstallationDrive()}),
  };
}
export const changerDrive = (actif) => { changerReglages({drive_claude: !!actif}); return etatDrive(); };
export function noterConnecteur(etat) {
  const r = lireReglages();
  if (r.drive_connecteur?.etat !== etat) changerReglages({drive_connecteur: {etat, le: new Date().toISOString()}});
}

// ——— les connecteurs autorisés et refusés (Claude) ———
const fichierRefuses = () => path.join(DOSSIER_SUPPORT, 'connecteurs-refuses.json');
export const refuses = () => { try { return JSON.parse(fs.readFileSync(fichierRefuses(), 'utf8')).noms ?? []; } catch { return []; } };
/** Les connecteurs que l'IA a le droit de voir, selon ce que tu lui as donné. */
export function autorises() {
  return [...(etatDrive().actif ? [NOM_CONNECTEUR] : []), ...(etatTreg().actif ? NOMS_TREG : [])];
}
export function refuser(noms) {
  const ok = new Set(autorises());
  const tous = [...new Set([...refuses(), ...noms.filter((n) => n && !ok.has(n))])].sort();
  fs.mkdirSync(DOSSIER_SUPPORT, {recursive: true});
  fs.writeFileSync(fichierRefuses(), JSON.stringify({noms: tous}, null, 1));
  return tous.length;
}
/** Les connecteurs vus au démarrage de Claude qui ne devraient pas être là (ceux qui n'ont pas d'outils ne comptent pas). */
export function intrus(serveurs) {
  const ok = new Set(autorises());
  // « derush » : la porte de Dérush lui-même (12.0), donnée par Dérush quand l'IA monte dans la timeline
  return (serveurs ?? []).filter((s) => !ok.has(s.name) && s.name !== 'derush' && !['needs-auth', 'failed', 'disabled'].includes(s.status)).map((s) => s.name);
}
/**
 * Les options de Claude Code pour les connecteurs : aucun si rien n'est donné ; sinon les connecteurs refusés (par nom, et
 * leurs outils), écrits dans un fichier de réglages du dossier de travail, plus Treg par la clé s'il y en a une.
 */
export function argsConnecteursClaude(atelier, autres = null) {
  const ok = autorises();
  // `autres` : des serveurs donnés en plus par Dérush (la porte des IA, 12.1 : l'IA monte dans la timeline)
  if (!ok.length) return ['--strict-mcp-config', '--mcp-config', JSON.stringify({mcpServers: {...(autres ?? {})}})];
  const noms = refuses().filter((n) => !ok.includes(n) && !(autres && n in autres));
  const reglages = {
    deniedMcpServers: noms.map((n) => ({serverName: n})),
    permissions: {deny: [...OUTILS_INTERDITS.map((o) => `${PREFIXE_OUTILS}${o}`), ...noms.map((n) => `mcp__${n.replace(/[^a-zA-Z0-9_-]/g, '_')}`)]},
  };
  const f = path.join(atelier, '.derush', 'reglages-claude.json');
  fs.mkdirSync(path.dirname(f), {recursive: true});
  fs.writeFileSync(f, JSON.stringify(reglages, null, 1));
  const treg = configTregClaude(atelier);
  if (!autres) return ['--settings', f, ...(treg ? ['--mcp-config', treg] : [])];
  // un seul fichier de serveurs : Treg (s'il est là) et ceux de Dérush
  const tous = {mcpServers: {...(treg ? JSON.parse(fs.readFileSync(treg, 'utf8')).mcpServers ?? {} : {}), ...autres}};
  const fm = path.join(atelier, '.derush', 'serveurs-claude.json');
  fs.writeFileSync(fm, JSON.stringify(tous, null, 1));
  return ['--settings', f, '--mcp-config', fm];
}

/** Installe le Drive dans le dossier de travail de l'IA : des liens vers le dossier synchronisé (rien n'est copié). */
export function installerDrive(atelier) {
  for (const n of ['drive', 'drive-partages']) {
    const c = path.join(atelier, n);
    try { if (fs.lstatSync(c).isSymbolicLink()) delier(c); } catch { /* absent */ }
  }
  const e = etatDrive();
  const d = e.actif ? dossiersDrive() : null;
  if (!d) return e;
  lier(d.monDrive, path.join(atelier, 'drive'));
  if (d.partages) lier(d.partages, path.join(atelier, 'drive-partages'));
  return e;
}

/**
 * L'IA peut-elle déposer une vidéo dans « Dérush » du Drive ? Claude et Gemini : oui. Codex travaille dans un bac à
 * sable : sous Windows, il ne peut pas écrire sur un disque qui ne garde pas de droits d'accès, et le lecteur de
 * « Google Drive pour ordinateur » en est un (FAT32). Lui donner ce dossier l'empêchait de lancer la moindre commande
 * (gardeLesDroits, lib/plateforme.mjs) : il ne le reçoit donc pas, et sa consigne dit de passer par Dérush.
 */
export function depotDrive(moteur = 'claude') {
  if (moteur !== 'codex') return true;
  const d = dossiersDrive();
  return !d || gardeLesDroits(d.monDrive);
}

/** La consigne Drive donnée à l'IA, selon l'assistant et ce qui est disponible (`depot` : depotDrive). */
export function consigneDrive(moteur = 'claude', {depot = true} = {}) {
  const e = etatDrive();
  if (!e.actif) return '- Google Drive : l’humain ne te l’a pas donné. N’y cherche rien.';
  if (moteur !== 'claude' && !e.synchronise) return '- Google Drive : le dossier Drive n’est pas synchronisé sur cet ordinateur. N’y cherche rien.';
  const L = ['- Google Drive de l’humain (il te l’a donné) :'];
  if (moteur === 'claude') L.push(`  • le connecteur \`${PREFIXE_OUTILS}*\` : \`search_files\` pour trouver un fichier (par nom ou par contenu), \`read_file_content\` pour lire un Google Doc, Sheet ou Slides (un brief, un script, un planning), \`get_file_metadata\` pour savoir où il est. \`create_file\` crée un nouveau document (par exemple un script ou une légende en Google Doc) seulement s’il le demande ;`);
  if (e.synchronise) L.push(`  • son dossier synchronisé est lié ici : \`drive/\` (« ${e.dossier} »)${e.partages ? ' et `drive-partages/` (les Drive partagés)' : ''}. Pour une vidéo, un son ou une image précis qu’il te nomme, copie-le depuis \`drive/\` (des rushes en nombre : « Depuis mon Drive », plus bas). Ne parcours pas tout le Drive : ${moteur === 'claude' ? 'cherche d’abord avec le connecteur ou avec' : 'cherche avec'} \`find drive/<dossier> -maxdepth 2\`.`);
  L.push(depot
    ? '  • Tu peux tout lire, mais ne modifie, ne déplace, ne renomme et ne supprime jamais un fichier existant du Drive, et ne partage rien. Si l’humain veut ses vidéos sur le Drive, dépose-les dans `drive/Dérush/<titre du projet>/` (crée ce dossier), puis dis-le.'
    : '  • Tu peux tout lire, mais tu ne peux rien y écrire : sur cet ordinateur, ton bac à sable n’a pas le droit d’écrire sur le disque du Drive (n’essaie pas, et ne demande pas d’autorisation). Ne partage rien. Si l’humain veut ses vidéos sur le Drive, livre-les comme d’habitude, puis dis-lui de choisir « Envoyer sur mon Google Drive » dans le menu de la vidéo, dans Dérush.');
  return L.join('\n');
}

/** « Envoyer sur mon Drive » : copie une vidéo dans Mon Drive › Dérush › <titre du projet>. */
export function envoyerSurDrive(P, fichier) {
  const d = dossiersDrive();
  if (!d) throw new Error('Google Drive n’est pas synchronisé sur cet ordinateur (application « Google Drive » pour ordinateur).');
  // sans point ni espace à la fin (« Interview de M. », ou un titre coupé à 80 signes) : sous Windows, l'Explorateur,
  // FFmpeg et la corbeille ne voient plus un dossier qui finit ainsi
  const titre = String(P.d.titre || 'Projet').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 80).replace(/[.\s]+$/, '') || 'Projet';
  const dossier = path.join(d.monDrive, 'Dérush', titre);
  fs.mkdirSync(dossier, {recursive: true});
  const {name, ext} = path.parse(path.basename(fichier));
  let cible = path.join(dossier, `${name}${ext}`);
  for (let k = 2; fs.existsSync(cible); k++) cible = path.join(dossier, `${name}-${k}${ext}`);
  fs.copyFileSync(fichier, cible);
  return {fichier: path.basename(cible), dossier: `${path.basename(d.monDrive)} › Dérush › ${titre}`};
}
