// Pendant le transfert, seules les copies exactes relues dans le calendrier
// sont accessibles à des adresses temporaires. Aucun chemin de projet en ligne.
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {fichierLivre} from './livraison.mjs';
import {fichierCouverture,nomVideo} from './couverture.mjs';
import {ecouterIci,lireJson} from './outils.mjs';
import {ouvrirTunnelPublication} from './tunnel-voix.mjs';
import {espaceDuProjet} from './espaces.mjs';
import {exiger,ErreurCalendrier} from './instagram-calendrier.mjs';

const changer='Le MP4 ou sa couverture a changé. Relis les fichiers avant de programmer.';
const deplace='Le projet a été déplacé ou a changé d’espace. Ouvre-le à nouveau.';
const probleme='Le transfert privé n’est pas disponible. Aucun ordre de publication envoyé.';
const nomPrive=()=>randomBytes(32).toString('hex');
export const empreinte=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function originePublication(P){
  const racine=fs.realpathSync(P.racine),espace=espaceDuProjet(P)?.id;
  exiger(espace&&typeof P.d.cree_le==='string'&&P.d.cree_le.length>0,deplace);
  exiger(espace!=='neutre','Pour garder un calendrier, choisis « Moi » ou un client. L’espace « Personne » ne mémorise aucun compte.');
  return {racine,espace,cree:P.d.cree_le};
}
export function projetPublication(origine){
  const {racine,espace,cree}=origine;
  exiger(path.isAbsolute(racine)&&fs.realpathSync(racine)===racine,deplace);
  const f=path.join(racine,'derush.json');
  exiger(fs.lstatSync(f,{throwIfNoEntry:false})?.isFile(),deplace);
  const d=lireJson(f),P={racine,d,cache:path.join(racine,'.derush')};
  exiger(d?.cree_le===cree&&espaceDuProjet(P)?.id===espace,deplace);
  return P;
}
function fichierSur(P,nom){
  const dir=path.join(P.racine,'vidéos'),f=path.join(dir,nom);
  const st=fs.lstatSync(f,{throwIfNoEntry:false});
  exiger(st?.isFile()&&fs.realpathSync(f)===f&&path.dirname(f)===dir&&st.nlink===1,changer);
  return {f,st};
}
export function piecesPublication(P,video,revision,couverture){
  nomVideo(video);
  exiger(fichierLivre(P,video)===revision,changer);
  const film=fichierSur(P,video);
  exiger(film.st.size>12&&film.st.size<=1000000000,'Choisis une vidéo MP4 de 1 Go au maximum.');
  const pieces={video:film};
  if(couverture){
    const image=fichierSur(P,path.basename(fichierCouverture(P,video)));
    exiger(image.st.size>=4&&image.st.size<=8000000,'Choisis une image JPEG de 8 Mo au maximum.');
    pieces.couverture=image;
  }
  return pieces;
}
function identique(a,b){
  return a.isFile()&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
}
// Chaque lecture a sa position. Une requête interrompue ne peut ni fermer le
// fichier des autres requêtes ni faire passer une lecture manquante pour complète.
async function* octets(fichier,debut,fin,signal){
  for(let position=debut;position<=fin;){
    signal?.throwIfAborted();
    const b=Buffer.allocUnsafe(Math.min(fin-position+1,256*1024));
    const {bytesRead}=await fichier.read(b,0,b.length,position);
    exiger(bytesRead>0,changer);
    signal?.throwIfAborted();
    position+=bytesRead;
    yield b.subarray(0,bytesRead);
  }
}
// Un seul descripteur sert à la lecture et au contrôle. À l'envoi, on copie
// pendant le calcul afin de ne jamais servir une modification faite en cours de route.
async function empreintePiece({f,st},image,copie,signal){
  const entree=await fs.promises.open(f,'r');
  try{
    exiger(identique(await entree.stat(),st)&&identique(fs.lstatSync(f),st)&&fs.realpathSync(f)===f,changer);
    const tete=Buffer.alloc(12);
    await entree.read(tete,0,12,0);
    exiger(image?tete[0]===255&&tete[1]===216&&tete[2]===255:tete.toString('ascii',4,8)==='ftyp',
      image?'La couverture n’est pas une image JPEG.':'Le fichier n’est pas une vidéo MP4 lisible.');
    const somme=createHash('sha256');
    let position=0;
    for await(const b of octets(entree,0,st.size-1,signal)){
      somme.update(b);
      if(copie){
        let ecrit=0;
        while(ecrit<b.length){
          const n=await copie.write(b,ecrit,b.length-ecrit,position+ecrit);
          exiger(n.bytesWritten>0,probleme);
          ecrit+=n.bytesWritten;
        }
      }
      position+=b.length;
    }
    exiger(position===st.size&&identique(await entree.stat(),st)&&identique(fs.lstatSync(f),st)&&fs.realpathSync(f)===f,changer);
    return somme.digest('hex');
  }finally{await entree.close();}
}
export async function relirePieces(fiche,{copies,signal}={}){
  const P=projetPublication(fiche.origine);
  const pieces=piecesPublication(P,fiche.video,fiche.revision,fiche.couverture);
  const sommes={};
  for(const [nom,piece] of Object.entries(pieces)){
    sommes[nom]=await empreintePiece(piece,nom==='couverture',copies?.[nom],signal);
    if(fiche.sommes)exiger(sommes[nom]===fiche.sommes[nom],changer);
  }
  exiger(!fiche.sommes||Object.keys(sommes).length===Object.keys(fiche.sommes).length,changer);
  piecesPublication(P,fiche.video,fiche.revision,fiche.couverture);
  return sommes;
}
function plageOctets(texte,taille){
  if(texte==null)return [0,taille-1];
  const m=/^bytes=(\d{0,12})-(\d{0,12})$/.exec(texte);
  if(!m||(!m[1]&&!m[2]))return null;
  const debut=m[1]?Number(m[1]):Math.max(0,taille-Number(m[2]));
  const fin=m[1]&&m[2]?Math.min(taille-1,Number(m[2])):taille-1;
  return debut<=fin&&debut<taille?[debut,fin]:null;
}
// Les lectures par plages peuvent se recouvrir. Compter une seule fois
// chaque octet permet de refuser un transfert incomplet, même après reprise.
function noterPlage(s,debut,fin){
  const nouveau=[];
  for(const [a,b] of s.plages){
    if(b+1<debut||fin+1<a)nouveau.push([a,b]);
    else{debut=Math.min(debut,a);fin=Math.max(fin,b);}
  }
  s.plages=[...nouveau,[debut,fin]];
}
export async function ouvrirAccesPublication(fiche,dossier,{signal,tunnel=ouvrirTunnelPublication}={}){
  const copies={},routes=new Map(),temporaires=[],controle=new AbortController();
  let relais,ouvert=true,fermeture;
  const serveur=createServer({maxHeaderSize:8192,requestTimeout:30000},(req,res)=>{
    const finir=code=>{res.writeHead(code,{'Content-Length':0});res.end();};
    res.setHeader('Cache-Control','private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    if(!ouvert||!['GET','HEAD'].includes(req.method))return finir(404);
    if(req.url==='/sante'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'application/json'});res.end('{"service":"derush-publication"}');return;
    }
    const s=routes.get(req.url);
    if(!s)return finir(404);
    const plage=plageOctets(req.headers.range,s.taille);
    if(!plage){res.setHeader('Content-Range','bytes */'+s.taille);return finir(416);}
    const [debut,fin]=plage;
    if(req.headers.range)res.setHeader('Content-Range','bytes '+debut+'-'+fin+'/'+s.taille);
    res.writeHead(req.headers.range?206:200,{'Content-Type':s.mime,'Content-Length':fin-debut+1,'Accept-Ranges':'bytes','Content-Disposition':'inline'});
    if(req.method==='HEAD')return res.end();
    pipeline(({signal})=>octets(s.copie,debut,fin,signal),res,{signal:controle.signal})
      .then(()=>{if(ouvert&&res.writableFinished)noterPlage(s,debut,fin);})
      .catch(()=>res.destroy());
  });
  const arreter=()=>{
    if(ouvert){ouvert=false;controle.abort();}
    // L'annulation peut avoir eu lieu pendant l'ouverture du port ou du relais.
    // En fin d'ouverture, fermer aussi ce qui vient seulement d'être disponible.
    if(relais){relais.arreter();relais=null;}
    if(serveur.listening)serveur.close();
    serveur.closeAllConnections();
  };
  const limite=setTimeout(arreter,12*60000);
  const fermer=()=>fermeture??=(async()=>{
    signal?.removeEventListener('abort',arreter);
    clearTimeout(limite);
    arreter();
    for(const c of Object.values(copies))await c.close().catch(()=>{});
    for(const nom of temporaires)await fs.promises.unlink(nom).catch(()=>{});
  })();
  try{
    signal?.throwIfAborted();
    signal?.addEventListener('abort',arreter,{once:true});
    exiger(fs.lstatSync(dossier).isDirectory()&&fs.realpathSync(dossier)===dossier,probleme);
    const sujets=fiche.couverture?['video','couverture']:['video'];
    for(const nom of sujets){
      const f=path.join(dossier,'transfert-'+randomUUID()+'.tmp');
      copies[nom]=await fs.promises.open(f,'wx+',0o600);
      temporaires.push(f);
    }
    await relirePieces(fiche,{copies,signal:controle.signal});
    controle.signal.throwIfAborted();
    const port=await ecouterIci(serveur);
    controle.signal.throwIfAborted();
    relais=await tunnel('http://127.0.0.1:'+port,controle.signal);
    exiger(/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(relais.url),probleme);
    const adresses={};
    for(const nom of sujets){
      const copie=copies[nom],image=nom==='couverture';
      const route='/'+nomPrive()+(image?'.jpg':'.mp4');
      const st=await copie.stat();
      routes.set(route,{copie,st,mime:image?'image/jpeg':'video/mp4',taille:st.size,plages:[]});
      adresses[nom]=relais.url+route;
    }
    controle.signal.throwIfAborted();
    return {...adresses,fermer,complet:()=>ouvert&&[...routes.values()].every(s=>
      identique(fs.fstatSync(s.copie.fd),s.st)&&s.plages.length===1&&s.plages[0][0]===0&&s.plages[0][1]===s.taille-1)};
  }catch(e){
    await fermer();
    if(e instanceof ErreurCalendrier)throw e;
    throw new ErreurCalendrier(probleme);
  }
}
