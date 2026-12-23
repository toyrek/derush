// Dérush — « Enregistrer dans » (la fenêtre « Exporter ») : le dossier choisi par la personne reçoit une COPIE de ce qui
// vient d'être exporté. L'original reste dans « vidéos » du projet : la miniature, la note, les retouches et le partage
// s'en servent. Le dossier est vérifié avant le rendu, qui peut durer longtemps ; et une copie qui échoue après lui (disque
// plein, clé débranchée) ne fait jamais échouer l'export : la vidéo est déjà dans le projet, et la fenêtre dit pourquoi.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {tailleLisible, renommer} from './outils.mjs';
import {cloner} from './plateforme.mjs';

const MAX_FAT32 = 4 * 1024 ** 3; // un disque en FAT32 (souvent une clé USB) refuse un fichier plus gros
const nomDossier = (d) => `« ${path.basename(d) || d} »`; // « D:\ » n'a pas de nom : son chemin

/** Un disque réseau éteint peut faire attendre très longtemps : pas plus de `secondes`. */
function auPlus(secondes, promesse) {
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(Object.assign(new Error('Pas de réponse.'), {code: 'ETIMEDOUT'})), secondes * 1000);
    promesse.then(ok, ko).finally(() => clearTimeout(t));
  });
}
/** Ce dossier est-il là ? Trois secondes au plus : la fenêtre de choix, qui devait s'y ouvrir, s'ouvre alors ailleurs. */
export const dossierLa = (d) => auPlus(3, fs.promises.stat(d)).then((st) => st.isDirectory(), () => false);
/** Ce nom est-il pris (même par un lien qui ne mène nulle part) ? Sans bloquer Dérush si le disque tarde à répondre. */
const pris = (f) => fs.promises.lstat(f).then(() => true, () => false);

/** Pourquoi le système refuse, en une phrase ; le code brut seulement quand on ne sait pas le dire. */
function raison(e, {taille = 0, libre = null} = {}) {
  if (e.code === 'EFBIG' || (e.code === 'ENOSPC' && taille >= MAX_FAT32 && libre > taille)) return 'ce disque refuse les fichiers de plus de 4 Go (son format est FAT32).';
  if (['ENOSPC', 'EDQUOT'].includes(e.code)) return 'le disque est plein.';
  if (['EACCES', 'EPERM', 'EROFS'].includes(e.code)) return 'l’ordinateur refuse l’écriture (dossier protégé, ou disque en lecture seule).';
  if (['ENOENT', 'ENOTDIR', 'EIO', 'ENXIO', 'ENODEV', 'ETIMEDOUT'].includes(e.code)) return 'il ne répond plus (disque débranché, dossier déplacé ?).';
  return e.code ? `le système a refusé l’écriture (${e.code}).` : e.message;
}

/**
 * Le dossier où copier l'export, ou null si c'est « vidéos » du projet (l'original y est déjà). Une phrase claire quand on
 * ne peut pas y écrire : on y pose pour de vrai un fichier vide, aussitôt retiré (sous Windows, les droits annoncés ne
 * suffisent pas ; sur Mac, c'est aussi le moment où le système demande son accord pour le Bureau ou un disque externe).
 */
export async function verifierDossierExport(P, dossier) {
  if (dossier == null || dossier === '') return null;
  if (typeof dossier !== 'string' || dossier.includes('\0') || !path.isAbsolute(dossier)) throw new Error('Choisis un dossier de ton ordinateur.');
  const d = path.resolve(dossier);
  let st;
  try { st = await auPlus(10, fs.promises.stat(d)); } catch { throw new Error(`Le dossier ${nomDossier(d)} est introuvable (disque débranché, dossier déplacé ou renommé ?).`); }
  if (!st.isDirectory()) throw new Error(`${nomDossier(d)} n’est pas un dossier.`);
  const vrai = (x) => fs.promises.realpath(x).catch(() => x);
  if (path.relative(await vrai(path.join(P.racine, 'vidéos')), await vrai(d)) === '') return null;
  const temoin = path.join(d, `.derush-${randomUUID()}`);
  const essai = fs.promises.writeFile(temoin, '', {flag: 'wx'}).finally(() => fs.promises.rm(temoin, {force: true}).catch(() => {}));
  // une minute : sur Mac, l'écriture attend la réponse de la personne. « Introuvable » ici, alors que le dossier vient de
  // répondre : c'est la façon dont Windows refuse un dossier qu'il protège (« Accès contrôlé aux dossiers »)
  try { await auPlus(60, essai); } catch (e) { throw new Error(`Dérush ne peut pas écrire dans ${nomDossier(d)} : ${raison(e.code === 'ENOENT' ? {code: 'EACCES'} : e)}`); }
  return d;
}

/**
 * Copie ces fichiers dans le dossier, sans jamais remplacer ce qui s'y trouve : si un seul de leurs noms est pris, ils
 * prennent tous le même numéro (« film-2.mp4 » et « film-2.wav »). Chacun s'écrit sous un nom provisoire et ne prend le
 * sien qu'une fois complet. Renvoie {dossier, fichiers : les copies faites, erreur : null, ou ce qui a manqué} sans lever.
 */
export async function copierExport(dossier, sources, prog = () => {}) {
  const fichiers = [];
  let libre = null;
  let taille = 0;
  try {
    const liste = await Promise.all(sources.map(async (de) => ({de, taille: (await fs.promises.stat(de)).size})));
    const total = liste.reduce((n, x) => n + x.taille, 0);
    const cible = (de, k) => { const {name, ext} = path.parse(de); return path.join(dossier, `${name}${k > 1 ? `-${k}` : ''}${ext}`); };
    const unPris = async (n) => (await Promise.all(liste.map((x) => pris(cible(x.de, n))))).some(Boolean);
    let k = 1;
    while (await unPris(k)) k++;
    let avant = 0;
    for (const x of liste) {
      taille = x.taille;
      const part = path.join(dossier, `.derush-${randomUUID()}.part`);
      try {
        // un clone est immédiat et ne prend pas de place (Mac, Linux, sur le même disque) ; sinon une copie suivie
        if (!(await cloner(x.de, part))) {
          libre = await fs.promises.statfs(dossier).then((s) => Number(s.bavail) * Number(s.bsize), () => null);
          // 0 : plein, ou un disque qui ne sait pas le dire ; l'écriture tranchera
          if (libre && libre < total - avant) throw new Error(`il y reste ${tailleLisible(libre)}, et il faut ${tailleLisible(total - avant)}.`);
          let n = 0;
          const compter = new Transform({transform(morceau, _e, fini) { n += morceau.length; prog((avant + n) / total); fini(null, morceau); }});
          await pipeline(fs.createReadStream(x.de, {highWaterMark: 4 << 20}), compter, fs.createWriteStream(part, {flags: 'wx'}));
        }
        while (await pris(cible(x.de, k))) k++; // un autre programme a pris ce nom pendant la copie
        renommer(part, cible(x.de, k));
      } catch (e) {
        await fs.promises.rm(part, {force: true}).catch(() => {});
        throw e;
      }
      fichiers.push(cible(x.de, k));
      avant += x.taille;
      prog(total ? avant / total : 1);
    }
    return {dossier, fichiers, erreur: null};
  } catch (e) {
    return {dossier, fichiers, erreur: `La copie dans ${nomDossier(dossier)} ${fichiers.length ? 's’est arrêtée avant la fin' : 'n’a pas pu se faire'} : ${raison(e, {taille, libre})} Tout reste dans « vidéos » du projet.`};
  }
}
