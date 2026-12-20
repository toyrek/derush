// Une projection = un fichier et une révision. Ce petit serveur ne donne accès
// ni au montage, ni au téléphone, ni au monteur. Seuls les clics d'un invité
// authentifié deviennent des retours. Aucun suivi de sa lecture en arrière-plan.
import http from 'node:http';
import fs from 'node:fs';
import {pipeline} from 'node:stream';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {ouvrirTunnelProjection} from './tunnel-voix.mjs';
import {garderEveille} from './plateforme.mjs';
import {verifierFilm} from './lecture-film.mjs';
import {sonderVideo} from './publication.mjs';
import {fiche,retenir,oublier} from './cahier-realisation.mjs';
import {outilsEditoriaux} from './atelier-editorial.mjs';
import {phrase} from './avis-realisation.mjs';
import {cheminQr} from './qr.mjs';
import {traitsPropres} from '../public/trace-revue.js';

const ressources=new Map([
  ['/', ['index.html','text/html']],
  ['/salle.js',['salle.js','text/javascript']],
  ['/salle.css',['salle.css','text/css']]
]);
const cle=()=>randomBytes(32).toString('base64url');
const empreinte=mot=>createHash('sha256').update(mot).digest('hex');
const cookie='__Host-derush_projection';
const types=new Set(['aime','decroche','confus','note']);
const carnet=film=>'projection-'+film.revision;
const memeFichier=(a,b)=>a.isFile()&&a.ino===b.ino&&a.dev===b.dev&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const json=(res,code,r)=>{
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(r));
};
const refus=(res,code=403,erreur='Cet accès est fermé ou le lien a déjà servi.')=>json(res,code,{erreur});
const donnees=(P,film)=>fiche(P,carnet(film))??{revision:null,reactions:[]};
function notes(P,film){
  const a={video:film.nom,revision:film.revision};
  const liste=outilsEditoriaux(()=>P).lire_commentaires(a).donnees;
  return liste.filter(n=>n&&typeof n.id==='string'&&Number.isFinite(n.temps)).map(n=>{
    let dessin;
    try{if(n.dessin)dessin=traitsPropres(n.dessin);}catch{/* une ancienne note reste lisible */}
    return {id:n.id,temps:n.temps,fin:Number.isFinite(n.fin)?n.fin:null,texte:phrase(n.texte,1500),resolu:n.resolu===true,dessin};
  });
}
async function lire(req){
  let n=0;const liste=[];
  for await (const b of req){
    if((n+=b.length)>6000)throw Error('Retour trop long.');
    liste.push(b);
  }
  const r=JSON.parse(Buffer.concat(liste).toString('utf8'));
  if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Retour illisible.');
  return r;
}

function filmPourInvite(s,invite,req,res){
  const taille=s.stat.size;
  const plage=req.headers.range;
  const m=/^bytes=(\d*)-(\d*)$/.exec(plage??'');
  let debut=0,fin=taille-1;
  if(m){
    debut=m[1]?Number(m[1]):Math.max(0,taille-Number(m[2]));
    if(m[1]&&m[2])fin=Math.min(fin,Number(m[2]));
  }
  if(debut>fin||!Number.isSafeInteger(debut)||!Number.isSafeInteger(fin)||(plage&&!m)){
    res.writeHead(416,{'Content-Range':'bytes */'+taille});res.end();return;
  }
  // Vérifier le fichier effectivement ouvert, y compris si un autre programme
  // a posé un homonyme juste après le contrôle de la révision.
  const fd=fs.openSync(s.fichier,'r');
  let flux=null;
  try{
    if(!memeFichier(fs.fstatSync(fd),s.stat))return refus(res);
    res.writeHead(m?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':fin-debut+1,
      'Content-Disposition':'inline',...(m?{'Content-Range':'bytes '+debut+'-'+fin+'/'+taille}:{})});
    if(req.method==='HEAD')return res.end();
    flux=fs.createReadStream(null,{fd,start:debut,end:fin});
    invite.lectures.add(res);
    pipeline(flux,res,()=>invite.lectures.delete(res));
  }finally{if(!flux)fs.closeSync(fd);}
}

export function creerProjectionPrivee({actuel,tunnel=ouvrirTunnelProjection,maintenant=Date.now}={}){
  let salle=null;
  function valide(s){
    if(!s||salle!==s||maintenant()>=s.fin||!actuel(s.P)||s.P.d.sequence!==s.sequence||s.P.d.espace!==s.espace)return false;
    try{return verifierFilm(s.P,s.film)===s.fichier&&memeFichier(fs.lstatSync(s.fichier),s.stat);}
    catch{return false;}
  }
  function retirer(s,id){
    const i=s.invites.get(id);
    if(!i)return;
    for(const res of i.lectures)res.destroy();
    s.invites.delete(id);
  }
  function fermer(s=salle){
    if(!s||s!==salle)return;
    salle=null;
    clearInterval(s.minuteur);
    s.controle.abort();
    for(const id of s.invites.keys())retirer(s,id);
    s.serveur?.close();s.serveur?.closeAllConnections();
    s.relais?.arreter();
  }
  function actif(){
    if(!valide(salle))fermer();
    return !!salle;
  }
  function resume(P){
    if(!actif()||salle.P!==P)return null;
    return {id:salle.id,film:salle.film,fin:salle.fin,prete:!!salle.url,
      invites:[...salle.invites.values()].map(({id,nom,acces})=>({id,nom,relie:!!acces}))};
  }
  function publier(s,invite,a){
    const r=donnees(s.P,s.film),tous=r.reactions;
    const message=phrase(a.texte,400);
    if(!types.has(a.type)||!Number.isFinite(a.temps)||a.temps<0||a.temps>s.duree+.05||
      !/^[a-f0-9]{32}$/.test(a.id)||typeof a.id!=='string'||(a.type==='note'&&!message))throw Error('Vérifie le retour.');
    const deja=tous.find(x=>x.invite===invite.id&&x.id===a.id);
    if(deja)return;
    if(tous.length>=1500||tous.filter(x=>x.invite===invite.id).length>=100)throw Error('Trop de retours.');
    const reaction={id:a.id,invite:invite.id,nom:invite.nom,type:a.type,temps:Math.min(s.duree,Math.round(a.temps*1000)/1000),texte:message};
    retenir(s.P,carnet(s.film),r.revision,{reactions:[...tous,reaction]});
  }
  async function traiter(req,res,s){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(!valide(s)||!s.url)return refus(res);
    const p=req.url;
    if(req.method==='GET'&&ressources.has(p)){
      const [f,type]=ressources.get(p);
      const b=fs.readFileSync(new URL('../public/projection-privee/'+f,import.meta.url));
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(b);
    }
    const post=req.method==='POST';
    if((post&&(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??'')||req.headers.origin!==s.url))||
      (req.headers.origin&&req.headers.origin!==s.url)||req.headers['sec-fetch-site']==='cross-site')return refus(res);
    if(post&&p==='/entrer'){
      const {code}=await lire(req);
      if(!valide(s)||typeof code!=='string'||!/^[\w-]{43}$/.test(code))return refus(res);
      const invitation=empreinte(code);
      const i=[...s.invites.values()].find(x=>x.invitation===invitation);
      if(!i)return refus(res);
      const acces=cle();
      i.acces=empreinte(acces);i.invitation=null;
      res.setHeader('Set-Cookie',cookie+'='+acces+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.ceil((s.fin-maintenant())/1000));
      return json(res,200,{ok:true});
    }
    const billet=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
    const invite=billet&&[...s.invites.values()].find(i=>i.acces===empreinte(billet));
    if(!invite)return refus(res);
    if(p==='/film'&&['GET','HEAD'].includes(req.method))return filmPourInvite(s,invite,req,res);
    const repondre=()=>{
      const reactions=donnees(s.P,s.film).reactions.filter(x=>x.invite===invite.id).map(({temps,id,type,texte})=>({temps,id,type,texte}));
      return json(res,200,{nom:invite.nom,fin:s.fin,reactions});
    };
    if(p==='/moi'&&req.method==='GET')return repondre();
    if(post&&(p==='/retour'||p==='/annuler')){
      const a=await lire(req);
      if(!valide(s)||s.invites.get(invite.id)!==invite)return refus(res);
      if(p==='/retour')publier(s,invite,a);
      else{
        const r=donnees(s.P,s.film),reactions=r.reactions.filter(x=>x.invite!==invite.id||x.id!==a.id);
        if(reactions.length!==r.reactions.length)retenir(s.P,carnet(s.film),r.revision,{reactions});
      }
      return repondre();
    }
    return refus(res,404,'Page inconnue.');
  }
  async function ouvrir(P,film,minutes){
    if(actif())throw Error('Ferme la projection en cours avant d’en ouvrir une autre.');
    if(!Number.isInteger(minutes)||minutes<5||minutes>240)throw Error('Choisis une durée de 5 à 240 minutes.');
    const fichier=verifierFilm(P,film);
    const s=salle={P,film:{nom:film.nom,revision:film.revision},fichier,stat:fs.lstatSync(fichier),
      id:randomUUID(),fin:maintenant()+minutes*60000,sequence:P.d.sequence,espace:P.d.espace,
      invites:new Map(),controle:new AbortController()};
    try{
      const info=await sonderVideo(fichier);
      if(!valide(s)||!(info.duree>0&&info.hauteur&&info.largeur))throw Error('Cette livraison est indisponible.');
      s.duree=info.duree;
      s.serveur=http.createServer({requestTimeout:12000,headersTimeout:10000},(req,res)=>{
        traiter(req,res,s).catch(()=>{if(!res.headersSent)refus(res,400,'Vérifie ton retour ou réessaie.');else res.destroy();});
      });
      s.minuteur=setInterval(()=>{if(!valide(s))fermer(s);},1000).unref();
      await new Promise((ok,ko)=>{s.serveur.once('error',ko);s.serveur.listen(0,'127.0.0.1',ok);});
      const r=await tunnel('http://127.0.0.1:'+s.serveur.address().port,s.controle.signal,()=>{});
      if(!valide(s)||!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(r.url)){
        r.arreter();throw Error('La projection a été interrompue.');
      }
      s.url=r.url;s.relais=r;
      if(r.pid)garderEveille(r.pid);
      r.fermeture.then(()=>fermer(s),()=>fermer(s));
      return resume(P);
    }catch(e){fermer(s);throw e;}
  }
  async function agir(P,a){
    const film=a.film;
    if(a.action==='projection-session')return {salle:resume(P)};
    if(a.action==='projection-fermer'){
      if(resume(P)?.id!==a.salle||!a.salle)throw Error('La séance a changé.');
      fermer();return {ok:true};
    }
    verifierFilm(P,film);
    if(a.action==='projection-ouvrir'){
      if(a.accord!==true)throw Error('Confirme le film et le partage à distance.');
      return {salle:await ouvrir(P,film,a.minutes)};
    }
    if(a.action==='projection-etat')return {salle:resume(P),...donnees(P,film),notes:notes(P,film)};
    if(a.action==='projection-effacer'){
      if(actif()&&salle.film.revision===film.revision)throw Error('Ferme d’abord la projection.');
      oublier(P,carnet(film),a.revision);return {ok:true};
    }
    if(a.action==='projection-resoudre'){
      outilsEditoriaux(()=>P).resoudre_commentaire({video:film.nom,revision:film.revision,id:a.id,resolu:a.resolu});
      return {ok:true};
    }
    if(!a.salle||resume(P)?.id!==a.salle||!salle.url||salle.film.revision!==film.revision)throw Error('La séance a changé.');
    if(a.action==='projection-retirer'){
      retirer(salle,a.id);return {salle:resume(P)};
    }
    if(a.action==='projection-inviter'){
      const nom=phrase(a.nom,36);
      if(!nom||[...salle.invites.values()].some(i=>i.nom.toLowerCase()===nom.toLowerCase()))throw Error('Choisis un pseudo distinct pour chaque invité.');
      if(salle.invites.size>=24)throw Error('Cette séance accepte jusqu’à 24 invités à la fois.');
      const code=cle(),id=randomUUID(),lien=salle.url+'/#'+code;
      const qr=cheminQr(lien,4,9);
      salle.invites.set(id,{id,nom,invitation:empreinte(code),lectures:new Set()});
      return {salle:resume(P),id,nom,lien,qr};
    }
    throw Error('Commande de projection inconnue.');
  }
  return {actif,fermer:()=>fermer(),agir};
}
