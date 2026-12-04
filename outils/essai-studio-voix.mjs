// Une invitation réelle par MCP, deux formats de téléphone et un import FFmpeg. --https ouvre le relais public avec un son synthétique.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {Resolver} from 'node:dns/promises';

const publicReel=process.argv.includes('--https');
const heberge=process.argv.includes('--heberge');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-studio-essai-'));
process.env.DERUSH_SUPPORT=path.join(d,'support');process.env.DERUSH_BIBLIOTHEQUE=path.join(d,'bibliotheque');
process.env.DERUSH_SANS_MAJ='1';process.env.DERUSH_SANS_NAVIGATEUR='1';
delete process.env.DERUSH_VOIX_RELAIS_URL;delete process.env.DERUSH_VOIX_RELAIS_CLE;
const {Projet}=await import('../lib/projet.mjs');
const {creerStudioVoix}=await import('../lib/seances-voix.mjs');
const {creerPorte,clePorte,outilsServeur}=await import('../lib/porte-ia.mjs');
const {creerCollecteVoix,empreinteVoix}=await import('../lib/studio-voix-web.mjs');
const {FFMPEG,FFPROBE,lancer}=await import('../lib/outils.mjs');
const {scriptPourVoix}=await import('../lib/script-voix.mjs');
const ouvre=(s)=>new Promise((ok,ko)=>{s.once('error',ko);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
const ferme=async s=>{if(s?.listening){s.closeAllConnections();await new Promise(ok=>s.close(ok));}};
const fauxTunnel=async url=>{let arreter;const fermeture=new Promise(ok=>{arreter=ok;});return {url,arreter,fermeture};};
const projet=new Projet(path.join(d,'Premier')), autre=new Projet(path.join(d,'Autre'));
const ctx={P:projet,file:{ajouter(){}}};
const nouveauStudio=()=>creerStudioVoix(ctx,{intervalle:600000,...(!publicReel?{tunnel:fauxTunnel}:{})});
ctx.studioVoix=nouveauStudio();
let porte=creerPorte(ctx,{serveur:outilsServeur(ctx)}), session=null,appel=0;
const serveur=http.createServer((q,s)=>porte.traiter(q,s)),base=await ouvre(serveur);
async function rpc(method,params){
  const r=await fetch(base+'/mcp',{method:'POST',headers:{Authorization:'Bearer '+clePorte(),'content-type':'application/json',Accept:'application/json, text/event-stream',...(session?{'mcp-session-id':session}:{})},
    body:JSON.stringify({jsonrpc:'2.0',id:++appel,method,params})});
  session=r.headers.get('mcp-session-id')??session;const j=await r.json();assert(!j.error,j.error?.message);return j.result;
}
const init=()=>rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'OpenBot',version:'essai'}});
async function outil(name,args={}){
  const r=await rpc('tools/call',{name,arguments:args});if(r.isError)throw new Error(r.content[0]?.text);
  return r.structuredContent?.donnees;
}
const creerBip=async(nom,codec,hz,temps)=>{
  const f=path.join(d,nom);await lancer(FFMPEG,['-y','-loglevel','error','-f','lavfi','-i','sine=frequency='+hz+':duration='+temps,'-ar','48000','-c:a',codec,f]);return fs.readFileSync(f);
};
// Un résolveur qui vient d’interroger un nom encore inconnu peut garder cette réponse. La requête reste en TLS avec le nom vérifié.
async function clientPublic(url,options){
  if(!publicReel)return fetch(url,options);
  try{return await fetch(url,{...options,signal:AbortSignal.timeout(10000)});}catch{
    const nom=new URL(url).hostname,systeme=new Resolver({timeout:2000,tries:1});
    let ip;
    try{
      const ns=await systeme.resolveNs('trycloudflare.com'),serveurs=await systeme.resolve4(ns[0]);
      const autorite=new Resolver({timeout:2000,tries:1});autorite.setServers(serveurs);[ip]=await autorite.resolve4(nom);
    }catch{const j=await(await fetch('https://cloudflare-dns.com/dns-query?type=A&name='+nom,{headers:{Accept:'application/dns-json'}})).json();ip=j.Answer?.find(x=>x.type===1)?.data;}
    assert(ip,'Le nom public du studio doit être résolu.');
    return new Promise((ok,ko)=>{const req=https.request(url,{...options,family:4,autoSelectFamily:false,lookup:(_n,_o,cb)=>cb(null,ip,4),signal:AbortSignal.timeout(12000)},res=>{
      const b=[];res.on('data',x=>b.push(x));res.on('error',ko);res.on('end',()=>ok(new Response(Buffer.concat(b),{status:res.statusCode,headers:res.headers})));
    });req.on('error',ko);req.end(options?.body);});
  }
}
let collecte,frontal,service;
try{
  if(heberge){
    const cle=randomBytes(32).toString('base64url'),cert=fs.readFileSync(process.env.DERUSH_ESSAI_VOIX_CERT),key=fs.readFileSync(process.env.DERUSH_ESSAI_VOIX_CERT_CLE);
    service=spawn(process.execPath,[fileURLToPath(new URL('./heberger-voix.mjs',import.meta.url))],{windowsHide:true,stdio:['ignore','pipe','inherit'],
      env:{...process.env,PORT:'0',DERUSH_VOIX_ECOUTE:'127.0.0.1',DERUSH_VOIX_RELAIS_CLE:cle,DERUSH_VOIX_DONNEES:path.join(d,'serveur-heberge')}});
    const [annonce]=await once(service.stdout,'data'),port=Number(String(annonce).match(/port (\d+)/)[1]);
    frontal=https.createServer({cert,key},(req,res)=>{const r=http.request({hostname:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},p=>{res.writeHead(p.statusCode,p.headers);p.pipe(res);});r.on('error',()=>res.destroy());req.pipe(r);});
    await ouvre(frontal);
    fs.mkdirSync(process.env.DERUSH_SUPPORT,{recursive:true});
    fs.writeFileSync(path.join(process.env.DERUSH_SUPPORT,'.env.local'),'DERUSH_VOIX_RELAIS_URL=https://127.0.0.1:'+frontal.address().port+'\nDERUSH_VOIX_RELAIS_CLE='+cle,{mode:0o600});
  }
  await init();
  const catalogue=await rpc('tools/list',{});
  for(const n of ['rediger_script_voix','reformuler_script_voix','lire_reformulation_voix','preparer_script_voix','apercu_script_voix','inviter_voix_off','lister_seances_voix','lire_seance_voix','lien_seance_voix','fermer_seance_voix'])assert(catalogue.tools.some(t=>t.name===n),n);
  const texte={titre:'Essai de lecture',phrases:[{texte:'Tu entends ce son ?',ton:'Avec curiosité',pause:'Écoute.',debut:3,fin:5},{texte:'Le voici une deuxième fois.',ton:'Plus doucement',debut:8,fin:11}]};
  const apercu=await outil('apercu_script_voix',texte);assert.equal(apercu.phrases.length,2);
  assert(scriptPourVoix({texte:'un '.repeat(33)}).phrases.every(x=>x.texte.split(' ').length<=18));
  assert.throws(()=>scriptPourVoix({texte:'a'.repeat(1600)}));
  const ecrit=await outil('preparer_script_voix',texte);assert.equal(ecrit.moments[0].pause,'Écoute.');assert.equal((await outil('lire_prompteur')).texte.moments[1].ton,'Plus doucement');
  const preference={preference:'Laisse respirer chaque question.'};
  assert.equal((await outil('retenir_preference_voix',preference)).ajoutee,true);assert.equal((await outil('retenir_preference_voix',preference)).ajoutee,false);
  projet.d.espace='neutre';await assert.rejects(outil('retenir_preference_voix',preference));delete projet.d.espace;
  const sequence=projet.d.sequence;projet.d.sequence='V2';assert.equal((await outil('lire_prompteur')).texte,null);projet.d.sequence=sequence;
  console.log('✓ Script par vidéo, ton, respiration, découpage et découverte par MCP.');
  const r=await outil('inviter_voix_off'),nom=r.seance;assert.equal((await outil('lister_seances_voix'))[0].seance,nom);
  assert.equal(r.hebergement,heberge?'permanent':'temporaire');
  let url=new URL(r.lien),invite=url.hash.slice(1).split('.')[1],origine=url.origin;
  const api=(suite='',method='GET',body,ancien)=>clientPublic(origine+'/seance/'+nom+suite,{method,headers:{Authorization:'Bearer '+invite,...(ancien?{'If-Match':ancien}:{})},body});
  assert.equal((await clientPublic(origine+'/sante',{})).status,200);
  assert.equal((await clientPublic(origine+'/api/etat',{})).status,404);
  assert.equal((await clientPublic(origine+'/seance/'+nom,{})).status,403);
  const lecture=await (await api()).json();assert.deepEqual(lecture.phrases[0],{texte:texte.phrases[0].texte,ton:texte.phrases[0].ton,pause:texte.phrases[0].pause});
  const q=await outil('lien_seance_voix',{seance:nom,qr:true});assert.equal(r.lien,q.lien);assert(q.qr.d.length>100);
  assert.equal((await api('/fin','POST')).status,409);
  fs.mkdirSync(autre.cache,{recursive:true});fs.copyFileSync(path.join(projet.cache,'studio-voix-id'),path.join(autre.cache,'studio-voix-id'));
  ctx.P=autre;assert.deepEqual(await outil('lister_seances_voix'),[]);await assert.rejects(outil('lire_seance_voix',{seance:nom}));ctx.P=projet;
  console.log('✓ Invitation, QR, portée du lien et séparation des projets'+(publicReel?' par HTTPS public.':'.'));
  const a=await creerBip('a.webm','libopus',440,'0.5'),b=await creerBip('b.m4a','aac',880,'0.9');
  const deposer=(n,b,h='-')=>api('/prise/'+n,'PUT',b,h);
  const premier=await(await deposer(0,a)).json();assert.equal(premier.prise.hash,empreinteVoix(a));
  assert.equal((await deposer(0,a)).status,200);assert.equal((await deposer(0,b)).status,409);
  assert.equal((await deposer(0,b,premier.prise.hash)).status,200);
  const casse=Buffer.alloc(500);casse.write('ftyp',4);
  assert.equal((await deposer(1,casse)).status,200);assert.equal((await api('/fin','POST')).status,200);
  const corrige=await outil('lire_seance_voix',{seance:nom});assert.equal(corrige.etat,'ouverte',corrige.message);assert.equal(corrige.recues,1);
  if(heberge)ctx.studioVoix.fermer();
  assert.equal((await deposer(1,a)).status,200);assert.equal((await api('/fin','POST')).status,200);
  ctx.P=autre;assert.equal(autre.d.medias.length,0);ctx.P=projet;
  if(!publicReel){
    ctx.studioVoix.fermer();ctx.studioVoix=nouveauStudio();porte=creerPorte(ctx,{serveur:outilsServeur(ctx)});session=null;await init();
    url=new URL((await outil('lien_seance_voix',{seance:nom})).lien);origine=url.origin;
  }
  const [recue,autreLecture]=await Promise.all([outil('lire_seance_voix',{seance:nom}),outil('lire_seance_voix',{seance:nom})]);
  assert.equal(recue.etat,'recue',recue.message);assert.equal(recue.media,autreLecture.media);assert.equal(projet.d.medias.length,1);
  const m=projet.media(recue.media);assert.equal(m.type,'audio');assert.equal(m.voix_invitee.sequence,sequence);
  const f=JSON.parse((await lancer(FFPROBE,['-v','error','-show_streams','-of','json',m.chemin])).out);
  assert.equal(f.streams.length,1);assert.equal(f.streams[0].codec_name,'aac');assert.equal(f.streams[0].sample_rate,'48000');
  assert(Math.abs(recue.passages[0].sortie-.9)<.05);assert.equal(recue.passages[1].entree,recue.passages[0].sortie);assert.equal(recue.passages[1].debut_film,8);
  assert.equal((await api('/prise/0')).status,404);assert.equal((await(await api()).json()).etat,'recu');
  if(heberge)console.log('✓ Relais permanent derrière HTTPS, prise enregistrée poste fermé et récupérée après réouverture.');
  assert.equal((await outil('lister_medias'))[0].voix_invitee.seance,nom);assert(!fs.readFileSync(projet.fichier,'utf8').includes(invite));
  const {installerVoixOff,rushesDuProjet}=await import('../lib/voix-off.mjs'),atelier=path.join(d,'montage');
  assert.equal(rushesDuProjet(projet).length,0);assert.equal(installerVoixOff(atelier,projet,{elevenlabs:false}).mode,'invitee');
  const repere=JSON.parse(fs.readFileSync(path.join(atelier,'contexte','voix-off','prises',m.id+'.json'),'utf8'));
  assert.equal(repere.passages[1].debut_film,8);assert.equal(repere.passages[0].ton,'Avec curiosité');
  await outil('fermer_seance_voix',{seance:nom});assert.equal((await api()).status,404);
  console.log('✓ Reprise, double envoi, phrase illisible à refaire, mix WebM/MP4, bornes du film, import unique et effacement des prises du relais.');
  const lignes=['Alors,  on y va\u202f?','J’arrive avec Zoé.','À très vite !'],original=lignes[0]+'\r\n\r\n'+lignes.slice(1).join('\n');
  const dialogue={titre:'Rendez-vous',texte:original,phrases:lignes.map((texte,i)=>({
    texte:texte.replace(/\s+/gu,' '),narrateur:i===1?'Sami':'Léa',debut:i*5,fin:i*5+4,ton:i===1?'Enjoué':'Doux'}))};
  const script=await outil('apercu_script_voix',dialogue);
  assert.equal(script.texte_original,original);assert.deepEqual(script.phrases.map(p=>p.texte),lignes);
  await assert.rejects(outil('apercu_script_voix',{...dialogue,texte:original.replace('Zoé','Jean')}));
  const avant=(await outil('lister_seances_voix')).length;
  await assert.rejects(outil('inviter_voix_off',{phrases:[{texte:'Un.',narrateur:'Léa'},{texte:'Deux.'}]}));
  assert.equal((await outil('lister_seances_voix')).length,avant);
  await outil('preparer_script_voix',dialogue);
  const conserve=(await outil('lire_prompteur')).texte;
  assert.equal(conserve.texte_original,original);assert.deepEqual(conserve.moments.map(p=>[p.texte,p.narrateur]),script.phrases.map(p=>[p.texte,p.narrateur]));
  const {validerReformulation}=await import('../lib/reformulation-voix.mjs');
  const variante=validerReformulation(script,{repliques:[{numero:2,texte:'Zoé vient avec moi.'},{numero:1,texte:'On part ?'},{numero:3,texte:'À bientôt !'}]});
  assert.equal(variante.texte_original,original);assert.equal(variante.phrases[1].narrateur,'Sami');assert.equal(variante.phrases[1].debut,5);
  assert.throws(()=>validerReformulation(script,{repliques:[1,1,3].map(numero=>({numero,texte:'Erreur.'}))}));
  assert.deepEqual((await outil('lire_prompteur')).texte,conserve);
  const [sortie,double]=await Promise.all([rpc('tools/call',{name:'inviter_voix_off',arguments:{inclure_texte:true}}),outil('inviter_voix_off')]);
  assert(!sortie.isError);
  const lot=sortie.structuredContent.donnees;
  assert.equal(double.lot,lot.lot);assert.equal(lot.invitations.length,2);
  assert.deepEqual(double.invitations.map(x=>x.lien),lot.invitations.map(x=>x.lien));
  const [lea,sami]=lot.invitations;
  assert.equal(lea.narrateur,'Léa');assert.equal(sami.narrateur,'Sami');assert.notEqual(lea.seance,sami.seance);
  const chat=sortie.content.find(c=>c.text?.startsWith('[Voix de'));
  assert(chat.text.includes(lea.lien)&&chat.text.includes(sami.lien)&&chat.text.includes(lignes[1]));
  const rappel=await outil('lien_seance_voix',{seance:lea.seance,inclure_texte:true});
  assert.equal(rappel.lien,lea.lien);assert.deepEqual(rappel.script.map(p=>[p.ordre_script,p.texte]),[[1,lignes[0]],[3,lignes[2]]]);
  assert.equal((await outil('lien_seance_voix',{seance:sami.seance})).script,undefined);
  const telephone=async(invitation,route='',options={})=>{
    const url=new URL(invitation.lien);
    return clientPublic(url.origin+'/seance/'+invitation.seance+route,{...options,headers:{Authorization:'Bearer '+url.hash.split('.')[1],...options.headers}});
  };
  const pourLea=await(await telephone(lea)).json(),pourSami=await(await telephone(sami)).json();
  assert.equal(pourLea.narrateur,'Léa');assert.deepEqual(pourLea.phrases.map(p=>p.texte),[lignes[0],lignes[2]]);
  assert.equal(pourSami.narrateur,'Sami');assert.deepEqual(pourSami.phrases.map(p=>p.texte),[lignes[1]]);
  assert(!JSON.stringify(pourLea).includes('Zoé'));assert(!JSON.stringify(pourSami).includes('Léa'));
  assert.equal((await telephone({...sami,lien:lea.lien})).status,403);
  async function envoyerPrises(invitation,prises){
    for(const [i,body] of prises.entries())assert.equal((await telephone(invitation,'/prise/'+i,{method:'PUT',body,headers:{'If-Match':'-'}})).status,200);
    assert.equal((await telephone(invitation,'/fin',{method:'POST'})).status,200);
    return outil('lire_seance_voix',{seance:invitation.seance});
  }
  const voixSami=await envoyerPrises(sami,[b]);
  const enCours=await outil('inviter_voix_off');
  assert.equal(enCours.invitations[0].lien,lea.lien);assert.equal(enCours.invitations[1].etat,'recue');assert(!enCours.invitations[1].lien);
  const voixLea=await envoyerPrises(lea,[a,b]);
  assert.notEqual(voixSami.media,voixLea.media);assert.equal(voixSami.passages[0].ordre_script,2);
  assert.deepEqual(voixLea.passages.map(p=>[p.ordre_script,p.debut_film,p.narrateur]),[[1,0,'Léa'],[3,10,'Léa']]);
  installerVoixOff(atelier,projet,{elevenlabs:false});
  const carteLea=JSON.parse(fs.readFileSync(path.join(atelier,'contexte','voix-off','prises',voixLea.media+'.json')));
  assert.equal(carteLea.passages[1].ordre_script,3);assert.equal(carteLea.passages[0].texte,lignes[0]);
  assert.equal(projet.media(voixSami.media).voix_invitee.narrateur,'Sami');
  console.log('✓ Texte original exact, proposition indépendante, liens cliquables en chat, reprises concurrentes, deux téléphones isolés et deux MP4 reçus dans l’ordre inverse du dialogue.');
  const cle=randomBytes(32).toString('hex'),ident=randomBytes(16).toString('hex');let date=Date.now();
  collecte=creerCollecteVoix({dossier:path.join(d,'permanent'),cle,heure:()=>date});const h=await ouvre(collecte);
  const centre='/regie/'+ident;const auth={Authorization:'Bearer '+cle};
  assert.equal((await fetch(h+centre,{method:'PUT',headers:auth,body:JSON.stringify({titre:'Test',invite:empreinteVoix(cle),regie:empreinteVoix(cle),phrases:lecture.phrases})})).status,201);
  date+=8*86400000;assert.equal((await fetch(h+centre,{headers:auth})).status,410);
  console.log('✓ Expiration du relais autonome.');
}finally{
  ctx.studioVoix.fermer();await ferme(serveur);await ferme(collecte);await ferme(frontal);
  if(service && service.exitCode===null){const arret=once(service,'exit');service.kill();await arret;}
  fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:120});
}
