import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {lireJson, ecrireJson} from './outils.mjs';

/** Les mêmes MP4 sur la carte de la bibliothèque et dans la revue du projet. */
export function nomsLivraisons(racine) {
  const dossier = path.join(racine, 'vidéos');
  try {
    if (!fs.lstatSync(dossier).isDirectory()) return [];
    return fs.readdirSync(dossier, {withFileTypes:true})
      .filter(f=>f.isFile() && !f.name.startsWith('.') && /\.mp4$/i.test(f.name)).map(f=>f.name);
  } catch { return []; }
}

/** Le MP4 d'une livraison tel qu'il est sur le disque : un nom simple, un vrai fichier, rangé dans « vidéos ». */
function etatLivre(P, nom) {
  const nomSimple = typeof nom === 'string' && !/[\\/\x00-\x1f]/.test(nom) && /^[^.].*\.mp4$/i.test(nom);
  if (!nomSimple) throw new Error('Choisis le nom exact du MP4 dans lister_livraisons.');
  const dossier = path.join(P.racine, 'vidéos');
  const st = fs.lstatSync(path.join(dossier, nom), {throwIfNoEntry: false});
  const range = st?.isFile() && fs.realpathSync(dossier) === path.join(fs.realpathSync(P.racine), 'vidéos');
  if (!range) throw new Error('Cette livraison est absente du projet.');
  return st;
}
const condenser = (...parties) => createHash('sha256').update(JSON.stringify(parties)).digest('hex').slice(0, 24);

/**
 * La révision d'une livraison : une empreinte qui ne change que si le MP4 change (son nom, sa taille, sa date de
 * modification à la milliseconde). Elle ne tient ni à l'emplacement du projet ni à la date où ses attributs ont changé :
 * déplacer le dossier, une sauvegarde, une synchronisation ou un antivirus ne font plus « changer » la vidéo.
 */
export function fichierLivre(P, nom) {
  const st = etatLivre(P, nom);
  return condenser(nom, st.size, Math.round(st.mtimeMs));
}

/**
 * L'empreinte que Dérush donnait avant, et qui changeait toute seule. Elle ne sert plus qu'à reconnaître ce qui a été
 * enregistré sous elle pour ce même MP4 (retours, courbe de rétention, carte, carnets), tant qu'elle se recalcule.
 */
export function ancienneRevision(P, nom) {
  const st = etatLivre(P, nom);
  return condenser(P.racine, nom, st.size, st.mtimeMs, st.ctimeMs);
}

/**
 * Remet la carte d'une livraison (le .json rangé à côté du MP4 : ses passages, ses contrôles) sous la révision actuelle
 * quand elle porte encore l'ancienne. Sans cela, la carte d'une vidéo faite avant ce changement ne serait plus reconnue.
 */
export function reprendreCarte(P, nom, ancienne, actuelle) {
  const fichier = path.join(P.racine, 'vidéos', nom.replace(/\.mp4$/i, '.json'));
  const carte = lireJson(fichier);
  if (carte?.revision === ancienne) ecrireJson(fichier, {...carte, revision: actuelle});
}

const copiesEnCours = new Map();
/** Fige le rendu du monteur encore actif. Le projet détermine le fichier à chaque vérification. */
export async function copierCandidatDeRevue(P, candidatActuel) {
  const source = candidatActuel();
  const empreinte = (stat) => JSON.stringify([stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs]);
  const avant = empreinte(await fs.promises.stat(source));
  const cle = createHash('sha256').update(source+'\n'+avant).digest('hex').slice(0,20);
  const dossier = path.join(P.racine, 'vidéos'), video = 'revue-'+cle+'.mp4';
  const copie = path.join(dossier, video);
  async function copier() {
    await fs.promises.mkdir(dossier, {recursive:true});
    if (fs.realpathSync(dossier) !== path.join(fs.realpathSync(P.racine),'vidéos')) throw new Error('Le dossier des livraisons a changé.');
    if (!fs.existsSync(copie)) {
      const tmp = path.join(dossier, '.revue-'+randomUUID()+'.part');
      try {
        const fichier = await fs.promises.open(source,fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
        try {
          const lu = await fichier.stat(), actuel = await fs.promises.lstat(source);
          if (!lu.isFile() || !actuel.isFile() || avant !== empreinte(lu) || empreinte(actuel) !== avant || candidatActuel() !== source) throw new Error('Le fichier du monteur a changé.');
          await pipeline(fichier.createReadStream(),fs.createWriteStream(tmp,{flags:'wx'}));
        } finally { await fichier.close(); }
        if (candidatActuel() !== source || avant !== empreinte(await fs.promises.stat(source))) throw new Error('Le rendu a changé pendant la copie. Réessaie après la fin.');
        try { await fs.promises.link(tmp,copie); }
        catch (e) {
          if (['ENOSYS','EOPNOTSUPP','EPERM','ENOTSUP'].includes(e.code)) {
            if (!fs.existsSync(copie)) await fs.promises.rename(tmp,copie);
          } else if (e.code !== 'EEXIST') throw e;
        }
      } finally { await fs.promises.rm(tmp,{force:true}); }
    }
    return {video,revision:fichierLivre(P,video)};
  }
  if (!copiesEnCours.has(copie)) copiesEnCours.set(copie,copier().finally(()=>copiesEnCours.delete(copie)));
  return copiesEnCours.get(copie);
}

// Prévenir la fenêtre après une vraie livraison. Sans fenêtre, aucun travail en fond.
// Un défaut du suivi ne remet jamais en cause une vidéo qui vient d’être livrée.
const aLaLivraison=new Set();
export function lorsDuneLivraison(fn){
  aLaLivraison.add(fn);
  return ()=>aLaLivraison.delete(fn);
}
export function signalerLivraison(P,sequence,nom){
  if(!aLaLivraison.size||!sequence||sequence!==P.d.sequence)return;
  for(const fn of aLaLivraison){
    try{fn(P,sequence,{nom,revision:fichierLivre(P,nom)});}catch{/* la livraison est déjà faite */}
  }
}
