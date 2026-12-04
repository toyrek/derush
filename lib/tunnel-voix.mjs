import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import https from 'node:https';
import {Resolver} from 'node:dns/promises';
import {distributionTunnelVoix,dossierSupport,programmeLocal,envSansSecrets} from './plateforme.mjs';
import {lancer} from './outils.mjs';

const VERSION='2026.11.2';
const EMPREINTES={
  'cloudflared-darwin-amd64.tgz':'6153d9ec629174882a3adbff2f7dc5a24b4f3bdd7ccc38eaa84fba26eb890311',
  'cloudflared-darwin-arm64.tgz':'f6d58eeec91ad1ec5fd1f7e4a587303772929b2625be5d24068033851c36ff55',
  'cloudflared-linux-amd64':'56f13335143ec0e22772963290683a84a04114a35ec64cbc794a4d39ff9bb8cf',
  'cloudflared-linux-arm':'d219494581180764c6d2454409691bb06879d01b43cdeae12476070a7e4e4762',
  'cloudflared-linux-arm64':'04a7b7f08bce85d56b26ffe1fdbfbb21a074495a363d16f0783c40e25b5c5281',
  'cloudflared-windows-386.exe':'272154d4b8a83a2a9bd55502ab27e721838c42772396751eb5a5fc4739c9f23a',
  'cloudflared-windows-amd64.exe':'555b46c85582461d189cac30d14ad05480d612613801be9f110b8ce08c5b2113',
};
let installation;
async function dnsDuRelais(){
  try{
    const systeme=new Resolver({timeout:1800,tries:1});
    const noms=await systeme.resolveNs('trycloudflare.com');
    const adresses=await Promise.allSettled(noms.map(n=>systeme.resolve4(n)));
    const serveurs=adresses.filter(x=>x.status==='fulfilled').flatMap(x=>x.value);
    if(!serveurs.length)return null;
    const autorite=new Resolver({timeout:1800,tries:1});autorite.setServers(serveurs);return autorite;
  }catch{return null;}
}
// Attendre le vrai studio. Un nom consulté trop tôt peut rester « inconnu » dans le cache DNS du téléphone.
async function pageDisponible(url,autorite,service){
  try{
    const nom=new URL(url).hostname;
    let adresse;
    if(autorite){
      try{[adresse]=await autorite.resolve4(nom);}
      catch(e){if(e.code==='ENOTFOUND'||e.code==='ENODATA')return false;}
    }
    if(!adresse){
      const dns=await fetch('https://cloudflare-dns.com/dns-query?type=A&name='+encodeURIComponent(nom),{
        headers:{Accept:'application/dns-json'},signal:AbortSignal.timeout(4500)});
      adresse=(await dns.json()).Answer?.find(a=>a.type===1)?.data;
    }
    if(!adresse)return false;
    return await new Promise(resolve=>{
      const req=https.get(url+'/sante',{family:4,autoSelectFamily:false,lookup:(_nom,_options,cb)=>cb(null,adresse,4),
        signal:AbortSignal.timeout(6000)},res=>{
        let texte='';res.setEncoding('utf8');res.on('data',s=>{if(texte.length<500)texte+=s;});
        res.on('end',()=>{try{resolve(res.statusCode===200 && JSON.parse(texte).service===service);}catch{resolve(false);}});
        res.on('error',()=>resolve(false));
      });req.on('error',()=>resolve(false));
    });
  }catch{
    try{const r=await fetch(url+'/sante',{signal:AbortSignal.timeout(4500)});return r.ok && (await r.json()).service===service;}catch{return false;}
  }
}
async function installer(){
  if(process.env.DERUSH_CLOUDFLARED)return process.env.DERUSH_CLOUDFLARED;
  const nom=distributionTunnelVoix(), attendu=EMPREINTES[nom];
  if(!attendu)throw new Error('Choisis un relais HTTPS hébergé pour cette famille d’ordinateurs.');
  const d=path.join(dossierSupport(),'moteurs','studio-voix',VERSION), binaire=path.join(d,programmeLocal('cloudflared'));
  if(fs.existsSync(binaire))return binaire;
  fs.mkdirSync(d,{recursive:true});const tmp=fs.mkdtempSync(path.join(d,'.relais-'));
  try{
    const r=await fetch('https://github.com/cloudflare/cloudflared/releases/download/'+VERSION+'/'+nom,{signal:AbortSignal.timeout(120000)});
    if(!r.ok||+(r.headers.get('content-length')??0)>80*1024*1024)throw new Error('Téléchargement du relais HTTPS indisponible.');
    const morceaux=[];let taille=0;
    for await(const b of r.body){taille+=b.length;if(taille>80*1024*1024)throw new Error('Relais trop volumineux.');morceaux.push(b);}
    const data=Buffer.concat(morceaux);
    if(createHash('sha256').update(data).digest('hex')!==attendu)throw new Error('Le relais téléchargé ne correspond pas à la version vérifiée.');
    const brut=path.join(tmp,'distribution');fs.writeFileSync(brut,data,{mode:0o700});
    let exe=brut;
    if(nom.endsWith('.tgz')){await lancer('tar',['-xzf',brut,'-C',tmp],{dureeMax:60000});exe=path.join(tmp,'cloudflared');}
    fs.chmodSync(exe,0o700);
    try{fs.renameSync(exe,binaire);}catch(e){if(!fs.existsSync(binaire))throw e;}
    return binaire;
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
export const ouvrirTunnelVoix = origine => ouvrirTunnel(origine,'derush-voix');
export const ouvrirTunnelTelephone = (origine,signal) => ouvrirTunnel(origine,'derush-mobile',signal);

async function ouvrirTunnel(origine,service,signal){
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origine))throw new Error('Le relais attend une porte dédiée sur cet ordinateur.');
  const sante=await fetch(origine+'/sante',{signal:AbortSignal.timeout(5000),redirect:'error'});
  if(!sante.ok || (await sante.json()).service!==service)throw new Error('La porte dédiée ne répond pas.');
  installation??=installer().finally(()=>{installation=null;});
  const executable=await installation;
  signal?.throwIfAborted();
  const profil=path.join(dossierSupport(),'voix-invitees','profil-tunnel');
  fs.mkdirSync(profil,{recursive:true,mode:0o700});
  const env=envSansSecrets();
  for(const k of Object.keys(env))if(/^TUNNEL_/i.test(k))delete env[k];
  const proc=spawn(executable,['tunnel','--no-autoupdate','--protocol','http2','--metrics','127.0.0.1:0','--url',origine],{env:{...env,HOME:profil,USERPROFILE:profil},stdio:['ignore','pipe','pipe'],windowsHide:true});
  let url=null,connecte=false,fini=false;
  const arreter=()=>{if(!fini)proc.kill();};
  signal?.addEventListener('abort',arreter,{once:true});
  process.once('exit',arreter);
  const fermeture=new Promise(resolve=>{proc.once('close',()=>{fini=true;process.off('exit',arreter);signal?.removeEventListener('abort',arreter);resolve();});});
  try{
    await new Promise((ok,ko)=>{
      const limite=setTimeout(()=>ko(new Error('Le relais HTTPS ne répond pas. Vérifie la connexion et réessaie.')),45000);
      const finir=(erreur)=>{clearTimeout(limite);erreur?ko(erreur):ok();};
      let journal='';
      const lire=(b)=>{
        journal=(journal+b.toString()).slice(-12000);
        url??=journal.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0]??null;
        connecte||=/Registered tunnel connection/i.test(journal);
        if(url && connecte)finir();
      };
      proc.stdout.on('data',lire);proc.stderr.on('data',lire);
      proc.once('error',()=>finir(new Error('Dérush ne peut pas lancer le relais HTTPS.')));
      proc.once('close',()=>finir(new Error('Le relais HTTPS s’est arrêté avant la connexion.')));
    });
    const limite=Date.now()+110000,autorite=await dnsDuRelais();
    while(!fini && Date.now()<limite){
      if(await pageDisponible(url,autorite,service) && !fini && !signal?.aborted)return {url,arreter,fermeture,pid:proc.pid};
      await new Promise(ok=>setTimeout(ok,2500));
    }
    throw new Error('L’adresse HTTPS ne répond pas encore. Réessaie depuis Dérush.');
  }catch(e){arreter();throw e;}
}
