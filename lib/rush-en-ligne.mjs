// Une vidéo partagée par un lien HTTPS direct. Aucun en-tête du navigateur ou du compte
// du PC. On ne télécharge ni page de connexion, ni liste de lecture, ni archive.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Transform, Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {placeLibre, GO} from './disque.mjs';
import {genreDe} from './drive-medias.mjs';

const types = new Map([
  ['video/mp4','.mp4'], ['video/quicktime','.mov'], ['video/webm','.webm'],
  ['audio/mpeg','.mp3'], ['audio/mp4','.m4a'], ['audio/wav','.wav'], ['audio/x-wav','.wav'],
  ['image/jpeg','.jpg'], ['image/png','.png'], ['image/webp','.webp']
]);
const LIMITE = 8*GO;
const verifierAdresse = adresse => {
  let u;
  try { u=new URL(adresse); } catch { throw new Error('Lien de rush invalide.'); }
  const h=u.hostname;
  const dropbox = h==='www.dropbox.com' || h==='dropbox.com';
  if (u.protocol!=='https:' || u.port || u.username || u.password || u.href.length>4096 ||
    !(dropbox || h==='dl.dropboxusercontent.com' || h.endsWith('.dl.dropboxusercontent.com') ||
      h==='storage.googleapis.com' || h==='ik.imagekit.io' || /^[a-z0-9.-]+\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/.test(h)))
    throw new Error('Utilise un lien Drive synchronisé ou un lien direct vers un seul média Dropbox, Google Cloud Storage, S3 ou ImageKit.');
  if (dropbox) {
    if (!/^\/(?:s|scl\/fi)\/[\w-]+\//.test(u.pathname)) throw new Error('Dans Dropbox, partage le fichier individuel.');
    u.searchParams.set('dl','1');
  }
  u.hash='';
  return u;
};

function nature(b) {
  const mot=(de,n)=>b.toString('latin1',de,de+n);
  if (mot(4,4)==='ftyp' || mot(4,4)==='moov' || mot(4,4)==='mdat') return ['.mp4','.mov','.m4a'];
  if (mot(0,4)==='RIFF' && mot(8,4)==='WAVE') return ['.wav'];
  if (mot(0,4)==='RIFF' && mot(8,4)==='WEBP') return ['.webp'];
  if (mot(0,3)==='ID3' || (b[0]===255 && (b[1]&224)===224 && b[1]!==216)) return ['.mp3'];
  if (b[0]===255 && b[1]===216 && b[2]===255) return ['.jpg','.jpeg'];
  if (mot(0,8)==='\x89PNG\r\n\x1a\n') return ['.png'];
  if (mot(0,4)==='\x1aE\xdf\xa3') return ['.webm'];
  return [];
}

async function lire(adresse, demander, signal) {
  let lien = verifierAdresse(adresse);
  for (let n=0;n<5;n++) {
    const rep = await demander(lien,{signal,redirect:'manual',credentials:'omit',headers:{'accept-encoding':'identity'}});
    if (rep.status===200 && rep.body) return rep;
    await rep.body?.cancel();
    if (![301,302,303,307,308].includes(rep.status) || !rep.headers.get('location')) break;
    lien = verifierAdresse(new URL(rep.headers.get('location'),lien));
  }
  throw new Error('Le lien ne donne pas accès au fichier.');
}

export async function selectionDistante(a,{signal,demander=fetch}={}) {
  if (a.source || a.fichiers || a.sous_dossiers || a.dossier_drive) throw new Error('Avec ce lien direct, indique uniquement le fichier à télécharger.');
  const u=verifierAdresse(a.lien);
  const acceder=async s=> {
    try { return await lire(u,demander,s); }
    catch { throw new Error('Le média est inaccessible. Vérifie le lien et sa date d’expiration.'); }
  };
  const rep=await acceder(AbortSignal.any([signal,AbortSignal.timeout(20000)].filter(Boolean)));
  const type=rep.headers.get('content-type')?.split(';')[0].toLowerCase();
  const taille=Number(rep.headers.get('content-length'));
  const empreinte=rep.headers.get('etag');
  await rep.body.cancel();
  if (taille>LIMITE || taille<0 || !Number.isSafeInteger(taille)) throw new Error('Choisis un fichier de 8 Go ou moins, ou passe par Google Drive pour ordinateur.');
  const ext=types.get(type) ?? (type==='application/octet-stream' ? path.extname(u.pathname).toLowerCase() : null);
  if (!ext || ![...types.values(),'.jpeg'].includes(ext)) throw new Error('Le lien doit donner le média lui-même, sans page web ni archive.');
  const nom='Rush partagé'+ext;
  const liste=[{nom,genre:genreDe(nom),taille}];
  async function copier(P,progression) {
    const dossier=path.join(P.racine,'rushes');
    await fs.promises.mkdir(dossier,{recursive:true});
    if (!(await fs.promises.lstat(dossier)).isDirectory()) throw new Error('Dossier des rushes indisponible.');
    const libre=placeLibre(dossier);
    const plafond=Math.min(LIMITE,libre==null ? LIMITE : libre-1.5*GO);
    if (taille>plafond) throw new Error('Place insuffisante pour ce média.');
    const cible=path.join(dossier,'Rush-'+randomUUID()+ext);
    const part=cible+'.part';
    const controle=AbortSignal.any([signal,AbortSignal.timeout(45*60000)].filter(Boolean));
    const r=await acceder(controle);
    const etag=r.headers.get('etag');
    if (empreinte && etag!==empreinte) { await r.body.cancel(); throw new Error('Le fichier partagé a changé. Vérifie le lien.'); }
    let n=0,entete=Buffer.alloc(0);
    const borne=new Transform({transform(b,enc,suite){
      n+=b.length;
      if (n>plafond || (taille && n>taille)) return suite(new Error('Fichier trop volumineux.'));
      if (entete.length<16) entete=Buffer.concat([entete,b.subarray(0,16-entete.length)]);
      if (entete.length>=16 && !nature(entete).includes(ext)) return suite(new Error('Format non reconnu.'));
      progression(n,taille);
      suite(null,b);
    }});
    try {
      await pipeline(Readable.fromWeb(r.body),borne,fs.createWriteStream(part,{flags:'wx',mode:0o600}),{signal:controle});
      if (n<16 || (taille && n!==taille)) throw new Error('Téléchargement incomplet.');
      await fs.promises.rename(part,cible);
      return cible;
    } catch {
      await fs.promises.rm(part,{force:true}).catch(()=>{});
      throw new Error('Le média reçu est incomplet, trop grand ou illisible. Aucun montage lancé.');
    }
  }
  return {nom,type:'lien',liste,copier,verifier:async()=>signal?.throwIfAborted(),autorise:()=>!signal?.aborted};
}
