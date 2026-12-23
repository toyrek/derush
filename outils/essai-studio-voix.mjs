// Une invitation réelle par MCP, deux formats de téléphone et un import FFmpeg. --https ouvre le relais public avec un son synthétique.
// Sans option, le banc joue aussi les pannes : relais coupé ou muet, lien qui change d'adresse, import qui échoue, séance
// fermée pendant une relève, projet déplacé. Tout reste sur cet ordinateur (faux relais HTTPS, dossiers jetables).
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
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const publicReel=process.argv.includes('--https');
const heberge=process.argv.includes('--heberge');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-studio-essai-'));
process.env.DERUSH_SUPPORT=path.join(d,'support');process.env.DERUSH_BIBLIOTHEQUE=path.join(d,'bibliotheque');
process.env.DERUSH_SANS_MAJ='1';process.env.DERUSH_SANS_NAVIGATEUR='1';
delete process.env.DERUSH_VOIX_RELAIS_URL;delete process.env.DERUSH_VOIX_RELAIS_CLE;
const {Projet}=await import('../lib/projet.mjs');
const {creerStudioVoix,outilsVoixInvitees}=await import('../lib/seances-voix.mjs');
const {creerPorte,clePorte,outilsServeur}=await import('../lib/porte-ia.mjs');
const {creerCollecteVoix,empreinteVoix,GRACE_VOIX}=await import('../lib/studio-voix-web.mjs');
const {FFMPEG,FFPROBE,lancer,renommer}=await import('../lib/outils.mjs');
const {scriptPourVoix}=await import('../lib/script-voix.mjs');
const ouvre=(s)=>new Promise((ok,ko)=>{s.once('error',ko);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
const ferme=async s=>{if(s?.listening){s.closeAllConnections();await new Promise(ok=>s.close(ok));}};
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
// Attend qu'une chose devienne vraie, sans dormir plus que nécessaire. Passé le délai, l'essai échoue en disant quoi.
async function attendre(pret,quoi,delai=20000){
  for(const limite=Date.now()+delai;!(await pret());await pause(10))if(Date.now()>limite)assert.fail(quoi);
}
// Le faux relais HTTPS : une porte de plus devant la collecte de cet ordinateur. Comme le vrai, il reçoit une adresse
// neuve à chaque ouverture, et cette adresse ne répond plus dès qu'il s'arrête.
const adressesDonnees=new Set(),fauxRelais=[];
async function fauxTunnel(cible){
  const vers=new URL(cible);
  const passer=(req,res)=>{
    const r=http.request({hostname:vers.hostname,port:vers.port,path:req.url,method:req.method,headers:req.headers},p=>{res.writeHead(p.statusCode,p.headers);p.pipe(res);});
    r.on('error',()=>res.destroy());req.pipe(r);
  };
  let relais,url;
  do{await ferme(relais);relais=http.createServer(passer);url=await ouvre(relais);}while(adressesDonnees.has(url));
  adressesDonnees.add(url);fauxRelais.push(relais);
  let finir;const fermeture=new Promise(ok=>{finir=ok;});
  return {url,arreter(){ferme(relais).then(finir);},fermeture};
}
const projet=new Projet(path.join(d,'Premier')), autre=new Projet(path.join(d,'Autre'));
const ctx={P:projet,file:{ajouter(){}}};
const nouveauStudio=()=>creerStudioVoix(ctx,{intervalle:600000,...(!publicReel?{tunnel:fauxTunnel}:{})});
// Pour le premier lien simulé, rendre la main avant que le nom soit publié. La suite passe par le vrai MCP.
let publier, ouvertures=0;
const premierRelais=async(base,signal,etape)=>{
  ouvertures++;
  etape('publication');
  await new Promise(ok=>{publier=ok;});
  signal.throwIfAborted();
  return fauxTunnel(base);
};
ctx.studioVoix=!publicReel&&!heberge?creerStudioVoix(ctx,{tunnel:premierRelais,intervalle:600000}):nouveauStudio();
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
// Pour jouer les pannes du relais, le banc se glisse entre Dérush et sa collecte : `panne` reçoit chaque appel et peut
// le laisser passer (rien à rendre), le retenir, lever une erreur ou répondre à la place du relais.
const ateliers=[],vraiFetch=globalThis.fetch;let panne=null;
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
  for(const n of ['diagnostic_voix_off','preparer_reprise_voix','caler_voix_off'])assert(catalogue.tools.some(t=>t.name===n),n);
  for(const n of ['rediger_script_voix','reformuler_script_voix','lire_reformulation_voix','preparer_script_voix','apercu_script_voix','inviter_voix_off','lister_seances_voix','lire_seance_voix','lien_seance_voix','fermer_seance_voix'])assert(catalogue.tools.some(t=>t.name===n),n);
  // Les deux commandes de l'écran du studio ne sont pas offertes aux IA.
  for(const n of ['suivre_ouverture_voix','oublier_seance_voix'])assert(!catalogue.tools.some(t=>t.name===n),n);
  const texte={titre:'Essai de lecture',phrases:[{texte:'Tu entends ce son ?',ton:'Avec curiosité',pause:'Écoute.',debut:3,fin:5},{texte:'Le voici une deuxième fois.',ton:'Plus doucement',debut:8,fin:11}]};
  const apercu=await outil('apercu_script_voix',texte);assert.equal(apercu.phrases.length,2);
  assert(scriptPourVoix({texte:'un '.repeat(33)}).phrases.every(x=>x.texte.split(' ').length<=18));
  // Une longue phrase se partage en morceaux voisins (19 mots : 10 et 9, plus 16 et 3), un titre vide prend le titre par défaut,
  // et un repère que Dérush a dû calculer est marqué comme tel.
  const longue=scriptPourVoix({titre:'  ',texte:Array.from({length:19},(_,i)=>'mot'+i).join(' ')+'.'});
  assert.deepEqual(longue.phrases.map(x=>x.texte.split(' ').length),[10,9]);assert.equal(longue.titre,'Voix off');
  assert.deepEqual(longue.phrases.map(x=>x.repere),['estime','estime']);assert.equal(apercu.phrases[0].repere,undefined);
  assert.throws(()=>scriptPourVoix({phrases:[{texte:'Un.',debut:5,fin:3}]}),/fin doit venir après/);
  assert.throws(()=>scriptPourVoix({texte:'a'.repeat(1600)}));
  const ecrit=await outil('preparer_script_voix',texte);assert.equal(ecrit.moments[0].pause,'Écoute.');assert.equal((await outil('lire_prompteur')).texte.moments[1].ton,'Plus doucement');
  const preference={preference:'Laisse respirer chaque question.'};
  assert.equal((await outil('retenir_preference_voix',preference)).ajoutee,true);assert.equal((await outil('retenir_preference_voix',preference)).ajoutee,false);
  projet.d.espace='neutre';await assert.rejects(outil('retenir_preference_voix',preference));delete projet.d.espace;
  const sequence=projet.d.sequence;projet.d.sequence='V2';assert.equal((await outil('lire_prompteur')).texte,null);projet.d.sequence=sequence;
  console.log('✓ Script par vidéo, ton, respiration, découpage et découverte par MCP.');
  if(!publicReel&&!heberge){
    const bilan=async()=> (await rpc('tools/call',{name:'lister_seances_voix',arguments:{}})).structuredContent;
    for(let i=0;i<2;i++){
      const attente=await outil('inviter_voix_off',{inclure_texte:true});
      assert.equal(attente.en_attente,true);assert.equal(attente.etape,'publication');
      assert(!('lien' in attente||'script' in attente||'seance' in attente));
      assert.match(attente.message,/lister_seances_voix/);
    }
    assert.equal(ouvertures,1);assert.equal(ctx.studioVoix.occupe(),true);
    const vide=await bilan();assert.deepEqual(vide.donnees,[]);assert.match(vide.texte,/publier/);
    publier();
    await attendre(()=>ctx.studioVoix.ouverture().etape==='pret','Le relais doit rester disponible sans créer de séance.');
    const pret=await bilan();assert.deepEqual(pret.donnees,[]);assert.match(pret.texte,/répond en HTTPS/);
    assert(!pret.texte.includes('://'));
  }
  let r=await outil('inviter_voix_off');
  if(publicReel&&r.en_attente){
    // Sur option explicite uniquement, garder le relais existant et attendre son verdict.
    while(ctx.studioVoix.ouverture().en_cours)await pause(5000);
    assert.equal(ctx.studioVoix.ouverture().etape,'pret',ctx.studioVoix.ouverture().message);
    r=await outil('inviter_voix_off');
  }
  const nom=r.seance;assert.equal((await outil('lister_seances_voix'))[0].seance,nom);
  if(!publicReel&&!heberge){
    assert.equal(ouvertures,1);assert.deepEqual(ctx.studioVoix.ouverture(),{en_cours:false});
    console.log('✓ Publication tardive par MCP, aucune invitation en arrière-plan, un seul relais repris sur demande.');
  }
  assert.equal(r.hebergement,heberge?'permanent':'temporaire');
  let url=new URL(r.lien),invite=url.hash.slice(1).split('.')[1],origine=url.origin;
  const api=(suite='',method='GET',body,ancien)=>clientPublic(origine+'/seance/'+nom+suite,{method,headers:{Authorization:'Bearer '+invite,...(ancien?{'If-Match':ancien}:{})},body});
  assert.equal((await clientPublic(origine+'/sante',{})).status,200);
  assert.equal((await clientPublic(origine+'/api/etat',{})).status,404);
  assert.equal((await clientPublic(origine+'/seance/'+nom,{})).status,403);
  const lecture=await (await api()).json();assert.deepEqual(lecture.phrases[0],{texte:texte.phrases[0].texte,ton:texte.phrases[0].ton,pause:texte.phrases[0].pause,duree:2});
  assert(!lecture.phrases.some(p=>'debut' in p || 'fin' in p || 'ordre_script' in p));
  const q=await outil('lien_seance_voix',{seance:nom,qr:true});assert.equal(r.lien,q.lien);assert(q.qr.d.length>100);
  // Redemander le lien d'une voix sans nom rend la même séance, au lieu d'en ouvrir une à chaque demande.
  const redemande=await outil('inviter_voix_off');assert.equal(redemande.seance,nom);assert.equal(redemande.lien,r.lien);
  assert.equal((await outil('lister_seances_voix')).length,1);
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
  // Le motif suit la phrase jusqu'au téléphone : la personne invitée sait laquelle refaire, et pourquoi.
  assert.match(corrige.message,/^La phrase 2 est à refaire \(prise illisible\)\./);assert.deepEqual((await(await api()).json()).a_refaire,{1:'illisible'});
  if(heberge)ctx.studioVoix.fermer();
  assert.equal((await deposer(1,a)).status,200);assert.equal((await api('/fin','POST')).status,200);
  ctx.P=autre;assert.equal(autre.d.medias.length,0);ctx.P=projet;
  if(!publicReel){
    const ancienne=origine;
    ctx.studioVoix.fermer();ctx.studioVoix=nouveauStudio();porte=creerPorte(ctx,{serveur:outilsServeur(ctx)});session=null;await init();
    if(!heberge){
      // Dérush a redémarré : le lien temporaire ne répond plus, et la liste le dit avant qu'on l'attende en vain.
      const hors=(await outil('lister_seances_voix')).find(s=>s.seance===nom);
      assert.equal(hors.en_ligne,false);assert.match(hors.message,/ne répond plus/);await assert.rejects(fetch(ancienne+'/sante'));
    }
    const remis=await rpc('tools/call',{name:'lien_seance_voix',arguments:{seance:nom}});assert(!remis.isError);
    url=new URL(remis.structuredContent.donnees.lien);origine=url.origin;
    // Remis en ligne, il a une autre adresse : la réponse et le message du chat demandent de le renvoyer.
    if(!heberge){
      assert.notEqual(origine,ancienne);
      assert.equal(remis.structuredContent.donnees.adresse_changee,true);assert.equal(remis.structuredContent.donnees.en_ligne,true);
      assert(remis.content.some(c=>/nouvelle adresse/.test(c.text??'')));
    }
  }
  const [recue,autreLecture]=await Promise.all([outil('lire_seance_voix',{seance:nom}),outil('lire_seance_voix',{seance:nom})]);
  assert.equal(recue.etat,'recue',recue.message);assert.equal(recue.media,autreLecture.media);assert.equal(projet.d.medias.length,1);
  const m=projet.media(recue.media);assert.equal(m.type,'audio');assert.equal(m.voix_invitee.sequence,sequence);
  const f=JSON.parse((await lancer(FFPROBE,['-v','error','-show_streams','-of','json',m.chemin])).out);
  assert.equal(f.streams.length,1);assert.equal(f.streams[0].codec_name,'aac');assert.equal(f.streams[0].sample_rate,'48000');
  assert(Math.abs(recue.passages[0].sortie-.9)<.05);assert.equal(recue.passages[1].entree,recue.passages[0].sortie);assert.equal(recue.passages[1].debut_film,8);
  assert.equal(recue.passages[1].repere,undefined);assert.equal(recue.media_nom,m.nom);
  const controle=await outil('diagnostic_voix_off',{seance:nom});
  assert.equal(controle.sequence,sequence);assert.equal(controle.calage.prises.length,2);
  assert(controle.calage.prises[0].duree_s>.75 && controle.calage.prises[0].duree_s<1);
  assert(!controle.calage.reference);assert(controle.calage.prises[0].alertes.includes('Montage vide'));
  const reprise=await outil('preparer_reprise_voix',{seance:nom,numeros:[2]});
  assert.equal(reprise.phrases.length,1);assert.equal(reprise.phrases[0].texte,texte.phrases[1].texte);
  assert.equal(reprise.phrases[0].ton,'Plus doucement');assert.equal(reprise.phrases[0].debut,8);
  assert(!JSON.stringify(reprise).includes(invite));assert(!JSON.stringify(controle).includes(invite));
  assert.equal((await outil('lister_seances_voix')).length,1);
  await assert.rejects(outil('preparer_reprise_voix',{seance:nom,numeros:[1,1]}));
  await assert.rejects(outil('preparer_reprise_voix',{seance:nom,numeros:[3]}));
  console.log('✓ Diagnostic des prises et reprise ciblée par MCP sans nouveau partage.');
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
  // Une IA rend parfois les numéros en texte : la proposition reste lisible.
  assert.equal(validerReformulation(script,{repliques:['1','2','3'].map(numero=>({numero,texte:'Réplique '+numero+'.'}))}).phrases[2].texte,'Réplique 3.');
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
  // La réponse compte les narrateurs sans lien et les nomme, au lieu de laisser croire que tout le monde en a un.
  assert.equal(enCours.liens,1);assert.equal(enCours.sans_lien,1);assert.match(enCours.message,/1 narrateur sur 2 sans nouveau lien : Sami \(voix déjà reçue\)/);
  const voixLea=await envoyerPrises(lea,[a,b]);
  assert.notEqual(voixSami.media,voixLea.media);assert.equal(voixSami.passages[0].ordre_script,2);
  assert.deepEqual(voixLea.passages.map(p=>[p.ordre_script,p.debut_film,p.narrateur]),[[1,0,'Léa'],[3,10,'Léa']]);
  installerVoixOff(atelier,projet,{elevenlabs:false});
  const carteLea=JSON.parse(fs.readFileSync(path.join(atelier,'contexte','voix-off','prises',voixLea.media+'.json')));
  assert.equal(carteLea.passages[1].ordre_script,3);assert.equal(carteLea.passages[0].texte,lignes[0]);
  assert.equal(projet.media(voixSami.media).voix_invitee.narrateur,'Sami');
  console.log('✓ Texte original exact, proposition indépendante, liens cliquables en chat, reprises concurrentes, deux téléphones isolés et deux MP4 reçus dans l’ordre inverse du dialogue.');
  if(!publicReel&&!heberge){
    // — Les pannes, sur un second projet et un dossier de Dérush à part. —
    const pannes=new Projet(path.join(d,'Pannes')),ctxP={P:pannes,file:{ajouter(){}}};
    const supportP=path.join(d,'support-pannes'),registreP=path.join(supportP,'voix-invitees','seances');
    const dossierVoix=path.join(pannes.racine,'enregistrements','voix-invitees');
    const ouvrirAtelier=(options={})=>{const s=creerStudioVoix(ctxP,{support:supportP,tunnel:fauxTunnel,intervalle:600000,...options});ateliers.push(s);return s;};
    globalThis.fetch=async(adresse,options)=>(panne&&await panne(String(adresse),options??{}))||vraiFetch(adresse,options);
    const une=(titre)=>({titre,phrases:[{texte:'Une phrase à dire.',debut:0,fin:2}]});
    const garder=async(inv,prises)=>{for(const [i,body] of prises.entries())if(body)assert.equal((await telephone(inv,'/prise/'+i,{method:'PUT',body,headers:{'If-Match':'-'}})).status,200);};
    const envoyer=async inv=>assert.equal((await telephone(inv,'/fin',{method:'POST'})).status,200);
    let studio=ouvrirAtelier();
    const fiche=(P,id)=>studio.liste(P).find(s=>s.seance===id);

    // Constat 4 — le lien d'un narrateur fermé par erreur se recrée seul, sans toucher à ceux des autres.
    const trio={titre:'Trois voix',phrases:['Ana','Bob','Cléo'].map((narrateur,i)=>({texte:'Réplique de '+narrateur+'.',narrateur,debut:i*4,fin:i*4+3}))};
    const tous=await studio.creer(pannes,trio),[ana,bob,cleo]=tous.invitations;
    assert.equal(tous.liens,3);assert.equal(tous.sans_lien,0);assert.equal(tous.message,undefined);
    assert.equal(studio.occupe(),true); // un lien de voix est ouvert : Dérush ne se met pas à jour et ne se ferme pas
    await studio.fermerSeance(pannes,cleo.seance);assert.equal((await telephone(cleo)).status,404);
    const repris=await studio.creer(pannes,trio),cleo2=repris.invitations[2];
    assert.equal(repris.lot,tous.lot);assert.deepEqual(repris.invitations.slice(0,2).map(i=>i.lien),[ana.lien,bob.lien]);
    assert.equal(cleo2.narrateur,'Cléo');assert.equal(cleo2.lot,tous.lot);assert.notEqual(cleo2.seance,cleo.seance);
    assert.equal(repris.liens,3);assert.equal((await telephone(cleo2)).status,200);

    // Constat 5 — toutes les prises fautives sont redemandées d'un coup, chacune avec son motif ; un autre texte sur
    // la même vidéo prévient que les anciens liens marchent encore.
    const court=Buffer.alloc(244);court.write('RIFF',0);court.writeUInt32LE(236,4);court.write('WAVEfmt ',8);court.writeUInt32LE(16,16);court.writeUInt16LE(1,20);court.writeUInt16LE(1,22);
    court.writeUInt32LE(48000,24);court.writeUInt32LE(96000,28);court.writeUInt16LE(2,32);court.writeUInt16LE(16,34);court.write('data',36);court.writeUInt32LE(200,40); // un WAV de deux millièmes de seconde
    const recit={titre:'Trois phrases',phrases:['Première phrase.','Deuxième phrase.','Troisième phrase.'].map((texte,i)=>({texte,debut:i*4,fin:i*4+3}))};
    const solo=await studio.creer(pannes,recit);
    assert.equal(solo.anciens_liens,3);assert.match(solo.message,/3 anciens liens de cette vidéo restent ouverts avec un autre texte/);
    await garder(solo,[casse,a,court]);await envoyer(solo);
    const fautive=await studio.lire(pannes,solo.seance);
    assert.equal(fautive.etat,'ouverte');assert.equal(fautive.recues,1);
    assert.match(fautive.message,/^Phrases à refaire : 1 \(prise illisible\), 3 \(prise trop courte\)\. /);
    const redemandee=await(await telephone(solo)).json();
    assert.deepEqual(redemandee.a_refaire,{0:'illisible',2:'courte'});assert.deepEqual(Object.keys(redemandee.prises),['1']);
    await garder(solo,[a,null,b]);await envoyer(solo);
    const refaite=await studio.lire(pannes,solo.seance);
    assert.equal(refaite.etat,'recue',refaite.message);assert.equal(refaite.passages.length,3);assert.equal(refaite.message,undefined);

    // Constats 5 et 8 — un import qui échoue pour une raison durable (ici le dossier de la voix, occupé par un fichier)
    // est retenté quelques fois, puis Dérush s'arrête et le dit. Le problème réglé, lire la séance relance l'import,
    // qui enlève au passage un vieux dossier provisoire laissé par un arrêt brutal.
    const vieux=path.join(dossierVoix,solo.seance,'.prise-vieux'),recent=path.join(dossierVoix,solo.seance,'.prise-recent');
    for(const reste of [vieux,recent]){fs.mkdirSync(reste);fs.writeFileSync(path.join(reste,'phrase.pcm'),'son');}
    const ilYAVingtMinutes=new Date(Date.now()-20*60000);fs.utimesSync(vieux,ilYAVingtMinutes,ilYAVingtMinutes);
    const bouchon=path.join(dossierVoix,ana.seance);fs.writeFileSync(bouchon,'pris');
    await garder(ana,[a]);await envoyer(ana);
    const essais=[];for(let k=0;k<5;k++)essais.push(await studio.lire(pannes,ana.seance));
    assert(essais.every(e=>e.etat==='envoyee'&&/n.a pas pu ranger cette voix dans le projet/.test(e.message)));
    assert.equal(essais[0].a_recuperer_avant,essais[0].expire+GRACE_VOIX); // la date jusqu'à laquelle le relais garde la voix
    assert.deepEqual(essais.map(e=>e.import_arrete===true),[false,false,false,false,true]);
    assert.match(essais[3].message,/Dérush réessaiera tout seul\.$/);assert.match(essais[4].message,/a essayé 5 fois et s.arrête là/);
    fs.rmSync(bouchon);
    const relancee=await studio.lire(pannes,ana.seance);
    assert.equal(relancee.etat,'recue',relancee.message);assert.equal(relancee.import_arrete,undefined);assert.equal(relancee.message,undefined);
    assert(!fs.existsSync(vieux)&&fs.existsSync(recent));

    // Constats 7 et 10 — relais coupé, page d'erreur d'un hébergeur, réponse illisible : toujours une phrase en
    // français, et jamais de séance fermée sur la foi d'une page qui ne vient pas du relais.
    const versBob=u=>u.includes('/regie/'+bob.seance);
    for(const [reponse,attendu] of [
      [()=>{throw new TypeError('fetch failed');},/^Le studio voix de cet ordinateur ne répond pas\./],
      [()=>new Response('<html>Bad Gateway</html>',{status:502}),/^Le relais de voix ne répond pas comme prévu \(502\)\./],
      [()=>new Response('<html>Not Found</html>',{status:404}),/^Le relais de voix ne répond pas comme prévu \(404\)\./],
      [()=>new Response('<html>Portail</html>'),/^Le relais de voix a rendu une réponse illisible\./],
    ]){
      panne=u=>versBob(u)?reponse():undefined;
      const vue=await studio.lire(pannes,bob.seance);
      assert.equal(vue.etat,'ouverte');assert.match(vue.message,attendu);assert.match(vue.message,/Dérush réessaiera tout seul\.$/);
      assert(!/fetch failed|unexpected|token/i.test(vue.message));
    }
    panne=u=>{if(versBob(u))throw new TypeError('fetch failed');};
    await assert.rejects(studio.fermerSeance(pannes,bob.seance),/La séance n.est pas fermée : réessaie quand le relais répondra\./);
    panne=null;
    const retablie=await studio.lire(pannes,bob.seance);assert.equal(retablie.etat,'ouverte');assert.equal(retablie.message,undefined);

    // Constat 1 — l'état du relais est traduit, jamais recopié : « recu » sans fichier dans le projet se dit en clair.
    // Et quand c'est bien le relais qui dit ne plus avoir la séance, elle est close, avec la raison.
    const remise=await studio.creer(pannes,une('Déjà remise')),effacee=await studio.creer(pannes,une('Effacée du relais'));
    panne=(u,o)=>u.endsWith('/regie/'+remise.seance)&&(o.method??'GET')==='GET'?Response.json({id:remise.seance,etat:'recu',expire:remise.expire,prises:{}}):undefined;
    const traduite=await studio.lire(pannes,remise.seance);panne=null;
    assert.equal(traduite.etat,'recue');assert.match(traduite.message,/a déjà été remise à Dérush, mais son fichier n.est plus dans le projet/);
    fs.rmSync(path.join(supportP,'voix-invitees','collecte',effacee.seance),{recursive:true});
    const videe=await studio.lire(pannes,effacee.seance);
    assert.equal(videe.etat,'expiree');assert.match(videe.message,/^Le relais ne connaît plus cette séance/);
    // Une séance terminée se retire de la liste ; une séance dont le lien marche encore, non.
    await assert.rejects(studio.oublier(pannes,bob.seance),/Ferme d.abord cette séance/);
    assert.deepEqual(await studio.oublier(pannes,remise.seance),{seance:remise.seance,retiree:true});assert.equal(fiche(pannes,remise.seance),undefined);

    // Constat 2 — une voix envoyée à temps n'est pas perdue quand l'échéance passe avant que Dérush la range : le
    // relais fait foi, et il la garde encore quatorze jours. Une séance jamais envoyée, elle, expire bien.
    const vieillir=(id,jours)=>{for(const f of [path.join(registreP,id+'.json'),path.join(supportP,'voix-invitees','collecte',id,'fiche.json')]){
      const s=JSON.parse(fs.readFileSync(f,'utf8'));s.expire-=jours*86400000;fs.writeFileSync(f,JSON.stringify(s));}};
    const tardive=await studio.creer(pannes,une('Voix tardive')),jamais=await studio.creer(pannes,une('Jamais envoyée'));
    await garder(tardive,[a]);await envoyer(tardive);
    vieillir(tardive.seance,8);vieillir(jamais.seance,8);
    const sauvee=await studio.lire(pannes,tardive.seance);
    assert.equal(sauvee.etat,'recue',sauvee.message);assert.equal(pannes.media(sauvee.media).voix_invitee.seance,tardive.seance);
    const tropTard=await telephone(tardive);assert.equal(tropTard.status,410);assert.match((await tropTard.json()).erreur,/bien été reçue/);
    const perdue=await studio.lire(pannes,jamais.seance);assert.equal(perdue.etat,'expiree');assert.equal(perdue.message,undefined);
    await assert.rejects(studio.lien(pannes,jamais.seance),/Ce lien a expiré/);
    const relance=await studio.creer(pannes,une('Jamais envoyée'));assert.notEqual(relance.seance,jamais.seance);assert(relance.lien);
    console.log('✓ Narrateur fermé recréé seul, prises fautives redemandées d’un coup, import calé puis relancé, relais muet ou vidé dit en clair, voix envoyée à temps rangée après l’échéance.');

    // — Dérush redémarre : le relais HTTPS rouvre sous une autre adresse, et la relève tourne (toutes les 15 ms ici). —
    // Constat 22 — au passage, le registre oublie une séance fermée depuis plus d'un mois et une écriture restée en plan.
    const perimee=path.join(registreP,randomBytes(16).toString('hex')+'.json'),ecritureCoupee=path.join(registreP,'coupee.json.1.tmp');
    fs.writeFileSync(perimee,JSON.stringify({id:path.basename(perimee,'.json'),projet:'ailleurs',etat:'fermee',expire:Date.now()-31*86400000,phrases:[]}));
    fs.writeFileSync(ecritureCoupee,'{');const ilYADeuxHeures=new Date(Date.now()-2*3600000);fs.utimesSync(ecritureCoupee,ilYADeuxHeures,ilYADeuxHeures);
    studio.fermer();
    let publierDeNouveau;
    studio=ouvrirAtelier({intervalle:15,tunnel:async(base,_signal,etape)=>{
      if(publierDeNouveau)return fauxTunnel(base);
      etape('publication');
      await new Promise(ok=>{publierDeNouveau=ok;});
      return fauxTunnel(base);
    }});
    const ouvertes=()=>studio.liste(pannes).filter(s=>s.etat==='ouverte');
    // Constats 3 et 6 — les liens déjà envoyés ne répondent plus, et la liste le dit sans attendre qu'on les redemande.
    assert.deepEqual(ouvertes().map(s=>s.seance).sort(),[bob.seance,cleo2.seance,relance.seance].sort());
    assert(ouvertes().every(s=>s.en_ligne===false&&/ne répond plus/.test(s.message)));
    await assert.rejects(telephone(bob));
    await attendre(()=>!fs.existsSync(perimee)&&!fs.existsSync(ecritureCoupee),'Le registre devait oublier la vieille séance et l’écriture restée en plan.');
    assert(fs.existsSync(path.join(registreP,cleo.seance+'.json'))); // fermée il y a un instant : elle reste visible
    // Tant que l'on ne reprend pas expressément le lien, aucune ancienne adresse n'est remplacée.
    const commandes=outilsVoixInvitees(()=>pannes,studio);
    const adresses=()=>ouvertes().map(s=>JSON.parse(fs.readFileSync(path.join(registreP,s.seance+'.json'),'utf8')).adresse);
    const avant=adresses();
    const attenteLien=await commandes.lien_seance_voix({seance:bob.seance,qr:true,inclure_texte:true});
    assert(attenteLien.donnees.en_attente&&!attenteLien.donnees.qr&&!attenteLien.donnees.lien&&!attenteLien.donnees.script);
    assert(adresses().every((a,i)=>a===avant[i]));
    publierDeNouveau();
    await attendre(()=>studio.ouverture().etape==='pret','Le relais doit attendre une demande avant toute mise à jour.');
    await pause(65); // plusieurs relèves, sans invitation automatique ni réécriture des adresses
    assert(adresses().every((a,i)=>a===avant[i]));assert(ouvertes().every(s=>!s.en_ligne));
    // Un seul lien redemandé rouvre le relais : tous les liens ouverts retiennent la nouvelle adresse et la signalent,
    // jusqu'à ce que la personne invitée s'en serve.
    const bobVif=await studio.lien(pannes,bob.seance);
    assert.equal(bobVif.adresse_changee,true);assert.equal(bobVif.en_ligne,true);assert.notEqual(new URL(bobVif.lien).origin,new URL(bob.lien).origin);
    assert(ouvertes().every(s=>s.en_ligne===true&&s.adresse_changee===true&&/a changé d.adresse le /.test(s.message)));
    const cleoVif=await studio.lien(pannes,cleo2.seance),relanceVif=await studio.lien(pannes,relance.seance);
    for(const inv of [bobVif,cleoVif,relanceVif])await garder(inv,[a]);
    await attendre(()=>ouvertes().every(s=>s.recues===1),'La relève devait compter les phrases gardées.');
    assert(ouvertes().every(s=>s.adresse_changee===undefined&&s.message===undefined));

    // Constat 1 — la relève relit chaque fiche à son tour. Pendant qu'elle importe une voix (retenue ici par le banc),
    // une autre est rangée par une lecture et une troisième est fermée : aucune des deux ne doit être réécrite
    // d'après une copie périmée, ni rangée deux fois.
    const ordre=fs.readdirSync(registreP),rang=inv=>ordre.indexOf(inv.seance+'.json');
    const [retenue,rangee,fermee]=[bobVif,cleoVif,relanceVif].sort((x,y)=>rang(x)-rang(y));
    let liberer,arrive=false;const feuVert=new Promise(ok=>{liberer=ok;});
    panne=async u=>{if(u.endsWith('/regie/'+retenue.seance+'/prise/0')){arrive=true;await feuVert;}};
    await envoyer(retenue);await attendre(()=>arrive,'La relève devait commencer l’import de la première voix.');
    await envoyer(rangee);const ailleurs=await studio.lire(pannes,rangee.seance);assert.equal(ailleurs.etat,'recue',ailleurs.message);
    await studio.fermerSeance(pannes,fermee.seance);
    liberer();
    // La relève finit sa tournée par fermer le lien temporaire, que plus aucune de ces trois séances n'attend : à cet
    // instant, elle est passée sur chacune d'elles (et le lien public ne répond plus : on ne passe pas par lui).
    await attendre(()=>!studio.occupe(),'La relève devait finir sa tournée et fermer le lien devenu inutile.');
    assert.equal(fiche(pannes,retenue.seance).etat,'recue');
    const apres=fiche(pannes,rangee.seance);assert.equal(apres.etat,'recue');assert.equal(apres.media,ailleurs.media);assert.equal(apres.passages.length,1);
    assert.equal(fiche(pannes,fermee.seance).etat,'fermee');
    const gardes=JSON.parse(fs.readFileSync(path.join(registreP,fermee.seance+'.json'),'utf8'));assert(!('invite' in gardes)&&!('regie' in gardes));
    assert.equal(new Set(pannes.d.medias.map(m=>m.voix_invitee.seance)).size,pannes.d.medias.length);
    panne=null;

    // Constat 5 — après un import raté, la relève attend avant de recommencer, au lieu de tout retélécharger à chaque passage.
    const calee=await studio.creer(pannes,une('Import calé')),bouchonCale=path.join(dossierVoix,calee.seance);
    assert.equal(studio.occupe(),true);
    fs.writeFileSync(bouchonCale,'pris');
    let appels=0;panne=u=>{if(u.includes('/regie/'+calee.seance))appels++;};
    await garder(calee,[a]);await envoyer(calee);
    await attendre(()=>/réessaiera tout seul/.test(fiche(pannes,calee.seance).message??''),'La relève devait tenter l’import.');
    const apresEchec=appels;await pause(300);assert.equal(appels,apresEchec); // vingt relèves plus tard, pas un appel de plus
    fs.rmSync(bouchonCale);panne=null;
    assert.equal((await studio.lire(pannes,calee.seance)).etat,'recue');
    // Toutes les voix sont rangées : le lien temporaire se ferme de lui-même, et Dérush peut de nouveau se mettre à jour.
    await attendre(()=>!studio.occupe(),'Le lien temporaire devait se fermer une fois toutes les voix rangées.');
    assert.equal(ouvertes().length,0);
    console.log('✓ Redémarrage : liens hors ligne puis nouvelle adresse signalée, relève sans copie périmée ni acharnement, lien refermé quand il ne sert plus.');

    // — Encore un redémarrage, sans relève, pour le relais qui ne s'ouvre pas et le projet qui change de place. —
    studio.fermer();
    let relaisDuJour=async()=>{throw Object.assign(new Error('getaddrinfo ENOTFOUND relais.invalid'),{code:'ENOTFOUND'});};
    studio=ouvrirAtelier({tunnel:(...args)=>relaisDuJour(...args)});
    assert.equal(studio.occupe(),false);
    // Constat 21 — un identifiant de projet resté vide (écriture coupée) est refait au lieu de cacher les séances.
    const coupure=new Projet(path.join(d,'Coupure'));ctxP.P=coupure;
    fs.mkdirSync(coupure.cache,{recursive:true});fs.writeFileSync(path.join(coupure.cache,'studio-voix-id'),'');
    // Constat 7 — une erreur du système ne s'affiche pas telle quelle ; un message du relais, si. Rien n'est créé.
    await assert.rejects(studio.creer(coupure,une('Après la coupure')),/Dérush n.a pas pu ouvrir le lien HTTPS\. Vérifie la connexion Internet/);
    relaisDuJour=async()=>{throw Object.assign(new Error('Le relais HTTPS n’a pas répondu. Réessaie dans un instant.'),{relais:true});};
    await assert.rejects(studio.creer(coupure,une('Après la coupure')),/Le relais HTTPS n.a pas répondu\. Réessaie dans un instant\./);
    assert.deepEqual(studio.liste(coupure),[]);assert.equal(studio.occupe(),false);
    // Un échec après le retour de la commande reste lisible et ne crée aucune séance.
    let refuser;
    relaisDuJour=async(_base,_signal,etape)=>{
      etape('publication');
      await new Promise((ok,ko)=>{refuser=ko;});
    };
    await assert.rejects(studio.creer(coupure,une('Différée')),e=>e.publication);
    refuser(Object.assign(new Error('détail confidentiel'),{code:'ENOTFOUND'}));
    await attendre(()=>!studio.occupe(),'Le relais défaillant devait être libéré.');
    assert.equal(studio.ouverture().etape,'echec');assert.doesNotMatch(studio.ouverture().message,/confidentiel/);
    assert.deepEqual(studio.liste(coupure),[]);
    let coupe=false;
    const interrompu=ouvrirAtelier({tunnel:async(_base,signal,etape)=>{
      etape('publication');
      await new Promise((ok,ko)=>signal.addEventListener('abort',()=>{coupe=true;ko(signal.reason);},{once:true}));
    }});
    await assert.rejects(interrompu.creer(coupure,une('Fermeture')),e=>e.publication);
    interrompu.fermer();
    await attendre(()=>coupe&&!interrompu.occupe(),'La fermeture doit interrompre le relais.');
    assert.deepEqual(interrompu.liste(coupure),[]);
    let reservationsFermees=0;
    const sansSuite=ouvrirAtelier({dureeReserve:50,tunnel:async(_base,_signal,etape)=>{
      etape('publication');
      return {url:'https://relais.invalid',arreter(){reservationsFermees++;}};
    }});
    await assert.rejects(sansSuite.creer(coupure,une('Sans suite')),e=>e.publication);
    await attendre(()=>!sansSuite.occupe(),'Un relais qui ne sert pas doit se refermer.');
    assert.equal(reservationsFermees,1);assert.deepEqual(sansSuite.liste(coupure),[]);
    assert.equal(sansSuite.ouverture().etape,'echec');
    let couper;
    const perdu=ouvrirAtelier({tunnel:async(_base,_signal,etape)=>{
      etape('publication');
      return {url:'https://relais.invalid',arreter(){},fermeture:new Promise(ok=>{couper=ok;})};
    }});
    await assert.rejects(perdu.creer(coupure,une('Coupée')),e=>e.publication);
    await attendre(()=>perdu.ouverture().etape==='pret','La réservation doit apparaître.');
    couper();
    await attendre(()=>!perdu.occupe(),'La réservation doit disparaître après la coupure.');
    assert.deepEqual(perdu.liste(coupure),[]);assert.equal(perdu.ouverture().etape,'echec');
    console.log('✓ Échec tardif, fermeture, attente sans suite et relais coupé, aucune séance ni accès privé.');
    // Pendant l'ouverture, l'écran sait où elle en est (ici, le premier téléchargement du relais).
    let annonce;relaisDuJour=(base,_signal,surEtape)=>{surEtape('installation');annonce=studio.ouverture();return fauxTunnel(base);};
    const reprise=await studio.creer(coupure,une('Après la coupure'));
    assert.equal(annonce.en_cours,true);assert.equal(annonce.etape,'installation');assert.match(annonce.message,/télécharge son relais HTTPS/);
    assert.deepEqual(studio.ouverture(),{en_cours:false});
    assert.match(fs.readFileSync(path.join(coupure.cache,'studio-voix-id'),'utf8'),/^[a-f0-9]{32}$/);
    assert.deepEqual(studio.liste(coupure).map(s=>s.seance),[reprise.seance]);
    // Le même dossier ouvert sous une autre écriture (ici par un lien ; sous Windows, « c:\ » pour « C:\ ») garde ses
    // séances. Une copie du projet, autre dossier au même identifiant, ne les voit toujours pas.
    const parLien=path.join(d,'Coupure par un lien'),copie=path.join(d,'Coupure copiée');
    let lie=true;try{fs.symlinkSync(coupure.racine,parLien,'junction');}catch{lie=false;} // un disque sans liens : la copie seule est essayée
    if(lie){
      assert.deepEqual(studio.liste(new Projet(parLien)).map(s=>s.seance),[reprise.seance]);
      try{fs.unlinkSync(parLien);}catch{fs.rmdirSync(parLien);}
    }
    fs.cpSync(coupure.racine,copie,{recursive:true});
    assert.deepEqual(studio.liste(new Projet(copie)),[]);
    // Constat 9 — le dossier du projet change de nom, puis le projet d'espace : ses séances le suivent.
    const nouveauNom=path.join(d,'Coupure déplacée');renommer(coupure.racine,nouveauNom);
    const deplace=new Projet(nouveauNom);ctxP.P=deplace;deplace.d.espace='clients';
    assert.deepEqual(studio.liste(deplace).map(s=>s.seance),[reprise.seance]);
    assert.equal((await studio.lire(deplace,reprise.seance)).etat,'ouverte');
    assert.equal(JSON.parse(fs.readFileSync(path.join(registreP,reprise.seance+'.json'),'utf8')).racine,deplace.racine);
    assert.equal((await studio.fermerSeance(deplace,reprise.seance)).etat,'fermee');
    console.log('✓ Relais qui ne s’ouvre pas, étapes de l’ouverture, identifiant de projet refait, projet déplacé puis rangé ailleurs.');
  }
  const cle=randomBytes(32).toString('hex'),ident=randomBytes(16).toString('hex');let date=Date.now();
  // Constat 22 — un dossier de séance sans fiche depuis plus d'une heure est un reste : la collecte l'enlève en démarrant.
  // Un dossier tout récent est peut-être une création en cours : elle n'y touche pas.
  const permanent=path.join(d,'permanent'),reste=path.join(permanent,randomBytes(16).toString('hex')),creation=path.join(permanent,randomBytes(16).toString('hex'));
  fs.mkdirSync(reste,{recursive:true});fs.mkdirSync(creation);const hier=new Date(Date.now()-86400000);fs.utimesSync(reste,hier,hier);
  collecte=creerCollecteVoix({dossier:permanent,cle,heure:()=>date});const h=await ouvre(collecte);
  await attendre(()=>!fs.existsSync(reste),'La collecte devait enlever le dossier sans fiche.');assert(fs.existsSync(creation));
  const centre='/regie/'+ident;const auth={Authorization:'Bearer '+cle};
  const carte={titre:'Test',invite:empreinteVoix(cle),regie:empreinteVoix(cle),phrases:lecture.phrases};
  assert.equal((await fetch(h+centre,{method:'PUT',headers:auth,body:JSON.stringify(carte)})).status,201);
  // Constat 2 — une seconde séance, dont la voix est envoyée à temps : la collecte la garde quatorze jours de plus.
  const gardee=randomBytes(16).toString('hex'),chezElle=suite=>h+'/seance/'+gardee+suite,enRegie=suite=>h+'/regie/'+gardee+suite;
  assert.equal((await fetch(enRegie(''),{method:'PUT',headers:auth,body:JSON.stringify({...carte,phrases:lecture.phrases.slice(0,1)})})).status,201);
  assert.equal((await fetch(chezElle('/prise/0'),{method:'PUT',headers:{...auth,'If-Match':'-'},body:a})).status,200);
  // Une fiche retenue un instant par un autre programme (sauvegarde, antivirus) pendant le ménage n'est pas une fiche
  // absente : la séance, qui n'a pas bougé depuis hier, garde sa prise. Un dossier sans fiche du même âge part bien.
  const dossierGardee=path.join(permanent,gardee),ficheGardee=path.join(dossierGardee,'fiche.json'),temoin=path.join(permanent,randomBytes(16).toString('hex'));
  fs.mkdirSync(temoin);fs.utimesSync(temoin,hier,hier);fs.utimesSync(dossierGardee,hier,hier);
  const lireVraiment=fs.readFileSync;let passage;
  fs.readFileSync=(f,...reste)=>{if(f===ficheGardee)throw Object.assign(new Error('EBUSY: resource busy or locked'),{code:'EBUSY'});return lireVraiment(f,...reste);};
  try{
    passage=creerCollecteVoix({dossier:permanent,cle,heure:()=>date});
    await attendre(()=>!fs.existsSync(temoin),'Le ménage devait enlever le dossier sans fiche.');await pause(80);
  }finally{fs.readFileSync=lireVraiment;passage?.close();}
  assert.equal((await(await fetch(enRegie('/prise/0'),{headers:auth})).arrayBuffer()).byteLength,a.length);
  const envoyee=await(await fetch(chezElle('/fin'),{method:'POST',headers:auth})).json();
  assert.equal(envoyee.etat,'envoyee');assert.equal(envoyee.garde_jusque,envoyee.expire+GRACE_VOIX);
  date+=8*86400000;assert.equal((await fetch(h+centre,{headers:auth})).status,410);
  // Huit jours plus tard, la voix envoyée attend encore la régie ; mais plus rien ne peut y être changé ni refait.
  const attendue=await fetch(enRegie(''),{headers:auth});assert.equal(attendue.status,200);assert.equal((await attendue.json()).etat,'envoyee');
  assert.equal((await(await fetch(enRegie('/prise/0'),{headers:auth})).arrayBuffer()).byteLength,a.length);
  assert.equal((await fetch(chezElle('/prise/0'),{method:'PUT',headers:{...auth,'If-Match':empreinteVoix(a)},body:b})).status,409);
  assert.equal((await fetch(enRegie('/reprendre/0'),{method:'POST',headers:{...auth,'If-Match':empreinteVoix(a)},body:'{}'})).status,410);
  date+=14*86400000;assert.equal((await fetch(enRegie(''),{headers:auth})).status,410);
  console.log('✓ Relais autonome : expiration d’un lien jamais envoyé, délai de grâce d’une voix envoyée, ménage des dossiers sans fiche.');
}finally{
  globalThis.fetch=vraiFetch;
  for(const s of [ctx.studioVoix,...ateliers])s.fermer();
  await ferme(serveur);await ferme(collecte);await ferme(frontal);for(const s of fauxRelais)await ferme(s);
  if(service && service.exitCode===null){const arret=once(service,'exit');service.kill();await arret;}
  // La préparation d'un média tout juste ajouté finit parfois après le ménage et recrée le dossier d'essai : on repasse.
  for(let k=0;k<4;k++){
    try{fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:120});}catch(e){if(k===3)throw e;}
    await pause(250);if(!fs.existsSync(d))break;
  }
}
