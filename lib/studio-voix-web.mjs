// Collecte indépendante. Elle ne connaît que les phrases partagées et les prises de cette invitation.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {MAX_PHRASES} from './script-voix.mjs';

const DOSSIER_PUBLIC=fileURLToPath(new URL('../public/',import.meta.url));
// Le relais partage seulement la page du studio et les éléments de marque qu’elle utilise.
const FICHIERS_PUBLICS=new Map([
  ['/', ['studio-voix/index.html','text/html; charset=utf-8']],
  ['/studio.js', ['studio-voix/studio.js','text/javascript; charset=utf-8']],
  ['/signal.js', ['studio-voix/signal.js','text/javascript; charset=utf-8']],
  ['/studio.css', ['studio-voix/studio.css','text/css; charset=utf-8']],
  ['/derush.png', ['marque/derush-128.png','image/png']],
  ['/anton.woff2', ['polices/anton-400.woff2','font/woff2']],
  ['/geist-mono.woff2', ['polices/geist-mono-500.woff2','font/woff2']],
]);
export const MAX_PRISE=8*1024*1024, MAX_SEANCE=96*1024*1024;
const DUREE=7*24*3600000, idValide=/^[a-f0-9]{32}$/, hashValide=/^[a-f0-9]{64}$/;
export const empreinteVoix=(v)=>createHash('sha256').update(v).digest('hex');
function refuser(statut,message){throw Object.assign(new Error(message),{statut});}
const jeton=(req)=>(/^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(req.headers.authorization ?? '') ?? [])[1];
function autorise(req,h){
  const t=jeton(req);
  if(!t || !timingSafeEqual(Buffer.from(empreinteVoix(t),'hex'),Buffer.from(h,'hex')))refuser(403,'Ce lien ne donne pas accès à la séance.');
}
async function corps(req,max){
  if(Number(req.headers['content-length'])>max)refuser(413,'Cette prise est trop volumineuse.');
  const morceaux=[];let taille=0;
  for await(const b of req){taille+=b.length;if(taille>max)refuser(413,'Cette prise est trop volumineuse.');morceaux.push(b);}
  return Buffer.concat(morceaux);
}
const ecrire=(f,s)=>{const t=f+'.'+randomUUID()+'.part';try{fs.writeFileSync(t,JSON.stringify(s),{flag:'wx',mode:0o600});fs.renameSync(t,f);}finally{fs.rmSync(t,{force:true});}};
const json=(res,s,statut=200)=>{res.writeHead(statut,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(s));};
const formats=[
  {mime:'audio/mp4',demux:'mov',reconnait:b=>b.toString('ascii',4,8)==='ftyp'},
  {mime:'audio/webm',demux:'matroska',reconnait:b=>b.length>=4 && b.readUInt32BE(0)===0x1a45dfa3},
  {mime:'audio/ogg',demux:'ogg',reconnait:b=>b.toString('ascii',0,4)==='OggS'},
  {mime:'audio/wav',demux:'wav',reconnait:b=>b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE'},
];
export const formatPriseVoix=(b)=>formats.find((f)=>f.reconnait(b));

export function creerCollecteVoix({dossier,cle,heure=Date.now}){
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(cle))throw new Error('La collecte demande une clé privée d’au moins 32 caractères.');
  fs.mkdirSync(dossier,{recursive:true,mode:0o700});
  const occupe=new Set(), hote=empreinteVoix(cle);
  let entrees=0;
  const chemin=(id)=>path.join(dossier,id);
  function lire(id){
    try{return JSON.parse(fs.readFileSync(path.join(chemin(id),'fiche.json'),'utf8'));}
    catch(e){if(e.code==='ENOENT')refuser(404,'Cette invitation est fermée ou inconnue.');throw e;}
  }
  const sauver=(s)=>ecrire(path.join(chemin(s.id),'fiche.json'),s);
  const dureeDepassee=s=>s.expire<=heure();
  function menage(){
    for(const id of fs.readdirSync(dossier).filter((n)=>idValide.test(n))){
      if(occupe.has(id))continue;
      try{if(dureeDepassee(lire(id)))fs.rmSync(chemin(id),{recursive:true,force:true});}catch{/* une création peut être en cours */}
    }
  }
  menage();
  const timer=setInterval(menage,3600000);timer.unref();
  const resume=(s)=>({id:s.id,etat:s.etat,expire:s.expire,prises:s.prises});
  async function servir(req,res){
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','microphone=(self), camera=(), geolocation=()');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const p=(req.url??'').split('?')[0], methode=req.method;
    const asset=FICHIERS_PUBLICS.get(p);
    if(asset && (methode==='GET'||methode==='HEAD')){
      const contenu=methode==='HEAD'?undefined:fs.readFileSync(path.join(DOSSIER_PUBLIC,asset[0]));
      res.writeHead(200,{'Content-Type':asset[1]});res.end(contenu);return;
    }
    if(p==='/sante'&&methode==='GET'){json(res,{service:'derush-voix',version:1});return;}
    const m=/^\/(regie|seance)\/([a-f0-9]{32})(?:\/((?:prise|reprendre)\/([0-9]{1,2})|fin|recu))?$/.exec(p);
    if(!m)refuser(404,'Page inconnue.');
    const [,role,id,action,index]=m, regie=role==='regie',n=index===undefined?null:Number(index);
    if(regie && !action && methode==='PUT'){
      autorise(req,hote);
      let a;try{a=JSON.parse((await corps(req,800000)).toString());}catch(e){if(e.statut)throw e;refuser(400,'Script illisible.');}
      if(!a || !hashValide.test(a.invite)||!hashValide.test(a.regie)||typeof a.titre!=='string'||a.titre.length>120||!Array.isArray(a.phrases)||!a.phrases.length||a.phrases.length>MAX_PHRASES
        ||(a.narrateur!==undefined && (typeof a.narrateur!=='string'||a.narrateur.length>80))||a.phrases.some(x=>!x || typeof x.texte!=='string'||!x.texte.trim()||x.texte.length>1200||typeof x.ton!=='string'||x.ton.length>200||typeof x.pause!=='string'||x.pause.length>120))refuser(400,'Vérifie les phrases et leurs indications.');
      if(fs.existsSync(chemin(id))){const s=lire(id);if(s.invite!==a.invite||s.regie!==a.regie)refuser(409,'Identifiant déjà utilisé.');json(res,resume(s));return;}
      if(fs.readdirSync(dossier).length>=256){menage();if(fs.readdirSync(dossier).length>=256)refuser(503,'La collecte est pleine.');}
      const s={id,titre:a.titre,...(a.narrateur?{narrateur:a.narrateur}:{}),phrases:a.phrases.map(({texte,ton,pause})=>({texte,ton,pause})),invite:a.invite,regie:a.regie,expire:heure()+DUREE,etat:'ouverte',prises:{}};
      fs.mkdirSync(chemin(id),{mode:0o700});try{sauver(s);}catch(e){fs.rmdirSync(chemin(id));throw e;}
      json(res,resume(s),201);return;
    }
    const s=lire(id);autorise(req,regie?s.regie:s.invite);
    if(dureeDepassee(s))refuser(410,'Cette invitation a expiré.');
    if(!action && methode==='GET'){json(res,{...resume(s),titre:s.titre,...(s.narrateur?{narrateur:s.narrateur}:{}),phrases:s.phrases});return;}
    if(n!==null && (!Number.isInteger(n)||n>=s.phrases.length))refuser(404,'Phrase inconnue.');
    if(action?.startsWith('prise/') && methode==='GET'){
      const t=s.prises[n];if(!t || s.etat==='recu')refuser(404,'Prise indisponible.');
      const f=path.join(chemin(id),n+'-'+t.hash);const stat=await fs.promises.stat(f);
      res.writeHead(200,{'Content-Type':t.mime,'Content-Length':stat.size});
      const flux=fs.createReadStream(f);res.once('close',()=>flux.destroy());flux.on('error',()=>res.destroy());flux.pipe(res);return;
    }
    if(occupe.has(id))refuser(409,'Un envoi est déjà en cours. Réessaie dans un instant.');
    occupe.add(id);
    try{
      if(regie && !action && methode==='DELETE'){fs.rmSync(chemin(id),{recursive:true,force:true});json(res,{fermee:true});return;}
      if(regie && action?.startsWith('reprendre/') && methode==='POST'){
        if(s.etat!=='envoyee')refuser(409,'La collecte n’attend pas de correction.');
        const prise=s.prises[n];delete s.prises[n];s.etat='ouverte';sauver(s);
        if(prise)fs.rmSync(path.join(chemin(id),n+'-'+prise.hash),{force:true});
        json(res,resume(s));return;
      }
      if(regie && action==='recu' && methode==='POST'){
        if(!['envoyee','recu'].includes(s.etat))refuser(409,'La lecture continue.');
        s.etat='recu';sauver(s);
        for(const [i,t] of Object.entries(s.prises))fs.rmSync(path.join(chemin(id),i+'-'+t.hash),{force:true});
        json(res,resume(s));return;
      }
      if(!regie && action==='fin' && methode==='POST'){
        if(Object.keys(s.prises).length!==s.phrases.length)refuser(409,'Il reste des phrases à enregistrer.');
        if(s.etat==='ouverte'){s.etat='envoyee';sauver(s);}
        json(res,resume(s));return;
      }
      if(!regie && action?.startsWith('prise/') && methode==='PUT'){
        if(s.etat!=='ouverte')refuser(409,'La voix off a déjà été envoyée.');
        if(entrees>=8)refuser(429,'Plusieurs enregistrements arrivent. Réessaie dans un instant.');
        let b;entrees++;try{b=await corps(req,MAX_PRISE);}finally{entrees--;}
        const format=formatPriseVoix(b);if(!format||b.length<128)refuser(415,'Utilise une prise MP4, WebM, Ogg ou WAV.');
        const hash=empreinteVoix(b),ancien=s.prises[n];
        if(hash!==ancien?.hash){
          if((req.headers['if-match']??'')!==(ancien?.hash??'-'))refuser(409,'La prise de cette phrase a changé. Recharge la séance.');
          if(Object.values(s.prises).reduce((a,t)=>a+t.taille,0)-(ancien?.taille??0)+b.length>MAX_SEANCE)refuser(413,'Cette séance est trop volumineuse.');
          fs.writeFileSync(path.join(chemin(id),n+'-'+hash),b,{mode:0o600});
          s.prises[n]={hash,taille:b.length,mime:format.mime};sauver(s);
          if(ancien)fs.rmSync(path.join(chemin(id),n+'-'+ancien.hash),{force:true});
        }
        json(res,{prise:s.prises[n]});return;
      }
      refuser(405,'Cette action est indisponible.');
    }finally{occupe.delete(id);}
  }
  const serveur=http.createServer({requestTimeout:120000,headersTimeout:15000},(req,res)=>{servir(req,res).catch(e=>{
    if(res.headersSent){res.destroy();return;}json(res,{erreur:e.statut?e.message:'La collecte n’a pas pu terminer. Réessaie.'},e.statut??500);
  });});
  serveur.on('close',()=>clearInterval(timer));
  return serveur;
}
