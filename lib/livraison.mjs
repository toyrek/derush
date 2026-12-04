import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {pipeline} from 'node:stream/promises';

/** Les mêmes MP4 sur la carte de la bibliothèque et dans la revue du projet. */
export function nomsLivraisons(racine) {
  const dossier = path.join(racine, 'vidéos');
  try {
    if (!fs.lstatSync(dossier).isDirectory()) return [];
    return fs.readdirSync(dossier, {withFileTypes:true})
      .filter(f=>f.isFile() && !f.name.startsWith('.') && /\.mp4$/i.test(f.name)).map(f=>f.name);
  } catch { return []; }
}

export function fichierLivre(P, nom) {
  if (typeof nom !== 'string' || /[\\/\x00-\x1f]/.test(nom) || !/^[^.].*\.mp4$/i.test(nom)) throw new Error('Choisis le nom exact du MP4 dans lister_livraisons.');
  const dossier = path.join(P.racine, 'vidéos');
  const fichier = path.join(dossier, nom);
  const st = fs.lstatSync(fichier, {throwIfNoEntry: false});
  if (!st?.isFile() || fs.realpathSync(dossier) !== path.join(fs.realpathSync(P.racine), 'vidéos')) throw new Error('Cette livraison est absente du projet.');
  return createHash('sha256').update(JSON.stringify([P.racine, nom, st.size, st.mtimeMs, st.ctimeMs])).digest('hex').slice(0, 24);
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
