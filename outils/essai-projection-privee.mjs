// Relais en boucle locale uniquement. Aucun lien public ni invitation extérieure.
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {passagesSignales} from '../public/projection-privee.js';

const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-projection-'));
const env=process.env, envChrome={...env};
const dir=x=>{const d=path.join(T,x);fs.mkdirSync(d,{recursive:true});return d;};
env.DERUSH_SUPPORT=dir('support');env.DERUSH_BIBLIOTHEQUE=dir('films');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const {Projet}=await import('../lib/projet.mjs');
const {ffmpeg,effacer}=await import('../lib/outils.mjs');
const {creerProjectionPrivee}=await import('../lib/projection-privee.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const origine='https://projection-demo.trycloudflare.com';
let actif=true,appel=0,url,relais,maintenant=Date.now();
const salle=creerProjectionPrivee({actuel:()=>actif,maintenant:()=>maintenant,tunnel:async adresse=>{
  appel++;url=adresse;
  let arreter;
  const fermeture=new Promise(ok=>{arreter=ok;});
  return {url:origine,arreter,fermeture};
}});
try{
  const P=new Projet(dir('films/Projection'));
  P.sauver();
  const nom='original.mp4',f=path.join(dir('films/Projection/vidéos'),nom);
  await ffmpeg(['-f','lavfi','-i','testsrc2=s=480x270:r=24:d=7','-pix_fmt','yuv420p','-c:v','libx264',f]);
  const film={nom,revision:fichierLivre(P,nom)};
  let id;
  const agir=(nom,a={})=>salle.agir(P,{action:'projection-'+nom,film,salle:id,...a});
  const ouvrir=async()=>{id=(await agir('ouvrir',{minutes:60,accord:true})).salle.id;};
  await assert.rejects(agir('ouvrir',{minutes:60}),/Confirme/);
  await assert.rejects(agir('ouvrir',{minutes:0,accord:true}),/durée/);
  assert.equal(appel,0);
  assert.equal((await agir('etat')).salle,null);
  await ouvrir();
  assert.ok(salle.actif());
  await assert.rejects(ouvrir(),/Ferme/);
  const a=await agir('inviter',{nom:'Aki'}),b=await agir('inviter',{nom:'Saki'});
  assert.ok(a.qr.d.length);
  assert.notEqual(a.lien,b.lien);
  assert.ok(!JSON.stringify(await agir('etat')).includes(a.lien));
  async function visite(route,statut,{corps,acces,entetes={},methode}={}){
    const r=await fetch(url+route,{method:methode??(corps?'POST':'GET'),headers:{
      ...(corps?{Origin:origine,'Content-Type':'application/json'}:{}),...(acces?{Cookie:acces}:{}),...entetes},body:JSON.stringify(corps)});
    assert.equal(r.status,statut,route+' — '+r.status);
    assert.ok(r.headers.get('cache-control')?.includes('no-store'));
    return r;
  }
  const entrer=async x=>{
    const corps={code:new URL(x.lien).hash.slice(1)};
    const h=(await visite('/entrer',200,{corps})).headers.get('set-cookie');
    assert.match(h,/Secure; HttpOnly; SameSite=Strict/);
    await visite('/entrer',403,{corps});
    return h.split(';')[0];
  };
  await visite('/film',403);
  await visite('/entrer',403,{corps:{code:new URL(a.lien).hash.slice(1)},entetes:{Origin:'https://autre.invalid'}});
  const ca=await entrer(a),cb=await entrer(b);
  await visite('/api/projet',404,{acces:ca});
  await visite('/api/annoter',404,{acces:ca,corps:{texte:'message'}});
  const part=await visite('/film',206,{acces:ca,entetes:{Range:'bytes=10-85'}});
  assert.deepEqual(Buffer.from(await part.arrayBuffer()),fs.readFileSync(f).subarray(10,86));
  await visite('/film',416,{acces:ca,entetes:{Range:'bytes=200-10'}});
  await visite('/film',200,{acces:cb,methode:'HEAD'});
  const avis=(type,temps,texte='')=>({type,temps,texte,id:randomBytes(16).toString('hex')});
  const mesAvis=avis('decroche',.8);
  for(const corps of [mesAvis,mesAvis,avis('decroche',1.2)])await visite('/retour',200,{corps,acces:ca});
  await visite('/retour',400,{corps:avis('aime',8),acces:cb});
  const rapport=await (await visite('/moi',200,{acces:cb})).json();
  assert.equal(rapport.nom,'Saki');assert.deepEqual(rapport.reactions,[]);
  assert.ok(!JSON.stringify(rapport).includes(nom));
  await visite('/annuler',200,{acces:cb,corps:{id:mesAvis.id}});
  await visite('/retour',200,{acces:cb,corps:avis('decroche',1.3)});
  await visite('/retour',200,{acces:cb,corps:avis('note',6.2,'Qui parle ?')});
  const etat=await agir('etat');
  assert.equal(etat.reactions.length,4);
  const groupes=passagesSignales(etat.reactions);
  assert.equal(groupes.length,2);
  assert.equal(groupes[0].decroche.size,2);
  assert.equal(groupes[1].note.size,1);
  await visite('/annuler',200,{acces:ca,corps:{id:mesAvis.id}});
  assert.equal((await agir('etat')).reactions.length,3);
  await agir('retirer',{id:a.id});
  await visite('/film',403,{acces:ca});
  await visite('/retour',403,{acces:ca,corps:avis('note',.5,'Essai')});
  await visite('/moi',200,{acces:cb});
  console.log('✓ Deux personnes, liens individuels, lecture partielle exacte, confidentialité, réactions, décompte et révocation.');
  if(process.argv.includes('--interface')){
    // Le relais de test ne sort pas de la boucle locale. Il reproduit la valeur
    // d'Origin reçue par le serveur derrière le tunnel, sans changer l'application.
    const lien=await agir('inviter',{nom:'Yuki'});
    relais=http.createServer((req,res)=>{
      const headers={...req.headers,...(req.headers.origin?{origin:origine}:{})};
      const app=http.request(url+req.url,{method:req.method,headers},r=>{
        res.writeHead(r.statusCode,r.headers);r.pipe(res);
      });
      app.on('error',()=>res.destroy());req.pipe(app);
    });
    await new Promise(ok=>relais.listen(0,'127.0.0.1',ok));
    const adresse='http://127.0.0.1:'+relais.address().port+'/'+new URL(lien.lien).hash;
    const sortie=env.DERUSH_ESSAI_CAPTURES;
    if(sortie)fs.mkdirSync(sortie,{recursive:true});
    const clic=clic=>({clic}),voir=jusqua=>({jusqua,max:7000});
    const gestes=[
      // Chrome peut répondre avant que la page ait créé le bouton.
      voir('document.querySelector("#entrer")?.hidden === false'),clic('#entrer'),voir('document.querySelector("video").readyState>=1'),
      {js:'document.querySelector("video").currentTime=4.2'},voir('document.querySelector("video").readyState>=2'),
      clic('[data-avis=confus]'),voir('document.querySelectorAll("li").length===1'),
      clic('#commenter'),{js:'document.querySelector("textarea").value="Une précision sur ce lieu ?"'},
      clic('[type=submit]'),voir('document.querySelectorAll("li").length===2'),
      ...(sortie?[{capture:path.join(sortie,'invite.png')}]:[]),
      clic('li button:last-child'),voir('document.querySelectorAll("li").length===1'),{js:'true'}
    ];
    const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(gestes));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',adresse,fichier,'620','1000'],
      {env:{...envChrome,TMPDIR:T,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,timeout:60000});
    assert.doesNotMatch(stdout.replaceAll(new URL(lien.lien).hash,'[retiré]'),/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    const avis=(await agir('etat')).reactions.filter(x=>x.nom==='Yuki');
    assert.equal(avis.length,1);assert.equal(avis[0].type,'confus');assert.ok(Math.abs(avis[0].temps-4.2)<.15);
    console.log('✓ Entrée, recherche dans la vidéo, réaction et retrait sur Chrome.');
  }
  await assert.rejects(agir('effacer',{revision:etat.revision}),/Ferme/);
  const actuel=await agir('etat');
  await agir('fermer');
  assert.equal(salle.actif(),false);
  assert.deepEqual((await agir('etat')).reactions,actuel.reactions);
  await assert.rejects(agir('effacer',{revision:etat.revision}),/modification/);
  await agir('effacer',{revision:actuel.revision});
  assert.equal((await agir('etat')).reactions.length,0);
  await ouvrir();maintenant+=3600001;assert.equal(salle.actif(),false);
  await ouvrir();actif=false;assert.equal(salle.actif(),false);actif=true;
  await ouvrir();fs.appendFileSync(f,'changement');assert.equal(salle.actif(),false);
  await assert.rejects(agir('etat'),/changé/);
  console.log('✓ Fermeture, effacement explicite, expiration, changement de projet et remplacement du fichier.');
}finally{
  relais?.close();relais?.closeAllConnections();
  salle.fermer();
  await effacer(T);
}
