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
const HEURE=3600000, DUREE=7*24*HEURE, idValide=/^[a-f0-9]{32}$/, hashValide=/^[a-f0-9]{64}$/;
// Une voix envoyée à temps ne doit pas se perdre parce que l’ordinateur de montage était éteint le jour de l’échéance :
// la collecte la garde encore ce délai. La personne invitée, elle, ne peut plus rien changer après l’envoi.
export const GRACE_VOIX=14*24*HEURE;
// Pourquoi la régie redemande une phrase. La page du téléphone traduit ces codes ; tout autre devient « refaire ».
const MOTIFS=new Set(['illisible','courte','longue']);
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
// Ce fichier tourne aussi seul chez un hébergeur : il garde sa propre petite boucle au lieu de dépendre du reste de Dérush.
// Un antivirus ou l’indexation retient parfois un fichier une fraction de seconde : on réessaie avant de renoncer.
const REFUS_PASSAGERS=new Set(['EBUSY','EPERM','EACCES']), ATTENTES=[15,40,90,180,300];
const patienter=(ms)=>{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);};
function renommer(de,vers){
  for(let k=0;;k++){
    try{fs.renameSync(de,vers);return;}
    catch(e){if(!REFUS_PASSAGERS.has(e.code)||k>=ATTENTES.length)throw e;patienter(ATTENTES[k]);}
  }
}
// Efface en laissant au système le temps de lâcher un fichier encore lu. Avec `exiger`, un reste est une erreur à dire.
async function oter(f,exiger=false){
  try{await fs.promises.rm(f,{recursive:true,force:true,maxRetries:6,retryDelay:80});}
  catch{if(exiger)refuser(503,'La collecte n’a pas pu tout effacer. Réessaie dans un instant.');}
}
// La fiche est écrite à côté puis renommée : jamais de fiche à moitié écrite. Un ménage raté ne cache pas l’erreur d’origine.
function ecrire(f,s){
  const t=f+'.'+randomUUID()+'.part';
  try{fs.writeFileSync(t,JSON.stringify(s),{flag:'wx',mode:0o600});renommer(t,f);}
  catch(e){void oter(t);throw e;}
}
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
  // Passé l’échéance, plus rien ne s’enregistre. Une voix déjà envoyée reste pourtant à prendre pendant le délai de grâce.
  const echeance=s=>s.expire+(s.etat==='envoyee'?GRACE_VOIX:0);
  const dureeDepassee=s=>echeance(s)<=heure();
  async function menage(){
    const restes=[];
    for(const id of fs.readdirSync(dossier).filter((n)=>idValide.test(n))){
      if(occupe.has(id))continue;
      let perime;
      try{perime=dureeDepassee(lire(id));}
      catch(e){
        // Fiche retenue un instant par un autre programme : la séance vit encore, avec ses prises. Le prochain passage la relira.
        if(REFUS_PASSAGERS.has(e.code))continue;
        // Pas de fiche lisible : une création est peut-être en cours. Au bout d’une heure, c’est un reste qui encombre.
        try{perime=Date.now()-fs.statSync(chemin(id)).mtimeMs>HEURE;}catch{continue;}
      }
      if(perime)restes.push(oter(chemin(id)));
    }
    await Promise.all(restes);
  }
  const menageDeFond=()=>{menage().catch(()=>{/* le prochain passage réessaiera */});};
  menageDeFond();
  const timer=setInterval(menageDeFond,HEURE);timer.unref();
  const resume=(s)=>({id:s.id,etat:s.etat,expire:s.expire,...(s.etat==='envoyee'?{garde_jusque:echeance(s)}:{}),prises:s.prises,
    ...(s.a_refaire&&Object.keys(s.a_refaire).length?{a_refaire:s.a_refaire}:{})});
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
      // Le ménage attend la fin des effacements : il passe donc avant le contrôle d’existence, qui doit rester d’un seul tenant avec la création.
      const pleine=()=>!fs.existsSync(chemin(id)) && fs.readdirSync(dossier).length>=256;
      if(pleine()){await menage();if(pleine())refuser(503,'La collecte est pleine.');}
      if(fs.existsSync(chemin(id))){const s=lire(id);if(s.invite!==a.invite||s.regie!==a.regie)refuser(409,'Identifiant déjà utilisé.');json(res,resume(s));return;}
      const phrases=a.phrases.map(({texte,ton,pause,duree})=>({texte,ton,pause,
        ...(Number.isFinite(duree)&&duree>=.3&&duree<=120?{duree:Math.round(duree*100)/100}:{})}));
      const s={id,titre:a.titre,...(a.narrateur?{narrateur:a.narrateur}:{}),phrases,invite:a.invite,regie:a.regie,expire:heure()+DUREE,etat:'ouverte',prises:{}};
      fs.mkdirSync(chemin(id),{mode:0o700});try{sauver(s);}catch(e){await oter(chemin(id));throw e;}
      json(res,resume(s),201);return;
    }
    const s=lire(id);autorise(req,regie?s.regie:s.invite);
    // Le relais ne garde plus les prises d’une voix déjà remise à Dérush : autant le dire à la personne qui revient.
    if(dureeDepassee(s))refuser(410,!regie&&s.etat==='recu'?'Ta voix off a bien été reçue. Ce lien ne sert plus.':'Cette invitation a expiré.');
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
      const fichierPrise=(i,t)=>path.join(chemin(id),i+'-'+t.hash);
      if(regie && !action && methode==='DELETE'){
        // Les voix d’abord, la fiche en dernier : si le système retient un fichier, la séance existe encore et la régie peut redemander l’effacement.
        for(const [i,t] of Object.entries(s.prises))await oter(fichierPrise(i,t),true);
        await oter(chemin(id),true);
        json(res,{fermee:true});return;
      }
      if(regie && action?.startsWith('reprendre/') && methode==='POST'){
        // La régie redemande une phrase. Avec l’empreinte de la prise jugée fautive (If-Match), elle peut en rouvrir plusieurs
        // de suite, et une prise déjà refaite entre-temps n’est pas touchée. Sans empreinte : une seule, juste après l’envoi.
        const attendue=req.headers['if-match'];
        if(s.etat!=='envoyee' && !(attendue && s.etat==='ouverte'))refuser(409,'La collecte n’attend pas de correction.');
        if(s.expire<=heure())refuser(410,'Cette invitation a expiré : la phrase ne peut plus être refaite.');
        let demande;
        try{demande=JSON.parse((await corps(req,2000)).toString()||'{}');}catch(e){if(e.statut)throw e;refuser(400,'Demande illisible.');}
        const prise=s.prises[n];
        if(prise && (!attendue || attendue===prise.hash)){
          delete s.prises[n];s.etat='ouverte';
          s.a_refaire={...s.a_refaire,[n]:MOTIFS.has(demande?.motif)?demande.motif:'refaire'};
          sauver(s);
          await oter(fichierPrise(n,prise));
        }
        json(res,resume(s));return;
      }
      if(regie && action==='recu' && methode==='POST'){
        if(!['envoyee','recu'].includes(s.etat))refuser(409,'La lecture continue.');
        s.etat='recu';delete s.a_refaire;sauver(s);
        // Un fichier retenu par le système fait échouer l’accusé : la régie le renverra, et l’effacement sera retenté.
        for(const [i,t] of Object.entries(s.prises))await oter(fichierPrise(i,t),true);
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
        if(b.length<128)refuser(415,'Cet enregistrement est vide. Refais la prise.');
        const format=formatPriseVoix(b);if(!format)refuser(415,'Ce fichier n’est pas reconnu. Utilise un enregistrement M4A, MP4, WebM, Ogg ou WAV.');
        const hash=empreinteVoix(b),ancien=s.prises[n];
        if(hash!==ancien?.hash){
          if((req.headers['if-match']??'')!==(ancien?.hash??'-'))refuser(409,'La prise de cette phrase a changé. Réessaie de la garder.');
          if(Object.values(s.prises).reduce((a,t)=>a+t.taille,0)-(ancien?.taille??0)+b.length>MAX_SEANCE)refuser(413,'Cette séance est trop volumineuse.');
          fs.writeFileSync(path.join(chemin(id),n+'-'+hash),b,{mode:0o600});
          s.prises[n]={hash,taille:b.length,mime:format.mime};
          if(s.a_refaire)delete s.a_refaire[n];
          sauver(s);
          if(ancien)await oter(fichierPrise(n,ancien));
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
