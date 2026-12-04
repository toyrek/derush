// Une session 5G et deux projets jetables. Le relais est simulé, sauf avec DERUSH_ESSAI_RELAIS_PUBLIC=1.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as attendre} from 'node:timers/promises';
import {test} from 'node:test';

const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-mobile-'));
process.env.DERUSH_SUPPORT=path.join(dossier,'support');
process.env.DERUSH_BIBLIOTHEQUE=path.join(dossier,'projets');
const {Projet}=await import('../lib/projet.mjs');
const {ffmpeg}=await import('../lib/outils.mjs');
const {sourceDerush}=await import('../lib/telephone.mjs');
const {creerTelephoneDistant}=await import('../lib/telephone-distance.mjs');
const parcoursPublic=process.env.DERUSH_ESSAI_RELAIS_PUBLIC==='1';

async function attendreEtat(lire,delai=5000) {
  const fin=Date.now()+delai;
  while (Date.now()<fin) { const valeur=lire(); if(valeur)return valeur; await attendre(50); }
  throw new Error('Délai dépassé.');
}

await test('Piloter un montage depuis un téléphone relié',async t=>{
  const ctx={P:null,porteTete:0};
  const film=new Projet(path.join(process.env.DERUSH_BIBLIOTHEQUE,'Montage A'));
  const suite=new Projet(path.join(process.env.DERUSH_BIBLIOTHEQUE,'Montage B'));
  const video=path.join(film.racine,'mire.mp4');
  await ffmpeg(['-y','-v','error','-f','lavfi','-i','testsrc2=size=480x270:rate=5:duration=2','-an','-c:v','libx264','-pix_fmt','yuv420p',video]);
  film.d.medias=[{id:'M1',nom:'Mire',chemin:video,type:'video',duree:2}];
  film.d.montage=[{type:'plan',id:'P1',media:'M1',entree:0,sortie:2}];
  film.sauver(); suite.sauver();
  const versions=path.join(film.racine,'vidéos');
  fs.mkdirSync(versions,{recursive:true});
  fs.copyFileSync(video,path.join(versions,'mire-finie.mp4'));
  const recus=[];
  const source=sourceDerush(ctx,{
    ouvrirProjet:d=>{ctx.P=d===film.racine?film:suite;},
    demander:async(p,options)=>{await attendre(50);recus.push(options.message);return {ok:true,moteur:'codex'};},
  });
  let origineLocale, clore, ouvertures=0;
  const hote='essai-telephone.trycloudflare.com';
  async function tunnel(origine) {
    origineLocale=origine; ouvertures++;
    const fermeture=new Promise(ok=>{clore=ok;});
    return {url:'https://'+hote,fermeture,arreter:clore};
  }
  const telephone=creerTelephoneDistant({source,tunnel:parcoursPublic?undefined:tunnel,eveil:()=>{}});
  t.after(async()=>{await telephone.fermer();fs.rmSync(dossier,{recursive:true,force:true});});
  let base,invitation,secret,etat;
  const moi=crypto.randomBytes(18).toString('base64url');
  const lire=(p,options={})=>fetch(base+p,{...options,signal:AbortSignal.timeout(20000),headers:{
    ...(!parcoursPublic?{Host:hote,'X-Forwarded-Proto':'https'}:{}),...(secret?{'X-Derush-Telephone':secret}:{}),...options.headers}});
  const poster=(p,corps)=>lire(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corps)});
  await t.test('l’ouverture ne crée qu’un relais et le lien arrive après la connexion',async()=>{
    assert.equal(telephone.etat().phase,'ferme');
    await Promise.all([telephone.agir('allumer',{ecrire:true}),telephone.agir('allumer',{ecrire:true})]);
    invitation=await attendreEtat(()=>{const e=telephone.etat();if(e.erreur)throw Error(e.erreur);return e.jumelage;},160000);
    base=parcoursPublic?new URL(invitation.lien).origin:origineLocale;
    assert.equal(invitation.chiffres,undefined);
    assert.ok(invitation.qr?.taille>40);
    if(!parcoursPublic) assert.equal(ouvertures,1);
    assert.equal((await (await lire('/sante')).json()).service,'derush-mobile');
    assert.match(await (await lire('/')).text(),/<title>Dérush<\/title>/);
  });
  await t.test('le PC confirme le nombre avant que le chat et la bibliothèque soient accessibles',async()=>{
    assert.equal((await lire('/api/etat')).status,401);
    assert.equal((await lire('/api/projets')).status,401);
    assert.equal((await (await poster('/api/jumeler',{moi,chiffres:'123456'})).json()).etat,'inconnu');
    const code=new URLSearchParams(new URL(invitation.lien).hash.slice(1)).get('j');
    const demande=await (await poster('/api/jumeler',{moi,code})).json();
    const pc=telephone.etat().demandes[0];
    assert.equal(demande.etat,'attente');assert.equal(pc.nombre,demande.nombre);
    assert.equal((await lire('/api/etat')).status,401);
    await telephone.agir('repondre',{demande:pc.id,accepter:true});
    const reponse=await (await poster('/api/jumeler',{moi})).json();
    secret=reponse.jeton;assert.ok(secret);assert.equal(telephone.etat().jumelage,null);
    etat=await (await lire('/api/etat')).json();
    assert.equal(etat.projet,null);assert.equal(etat.peut.projets,true);
  });
  await t.test('la bibliothèque ouvre le projet demandé et le direct suit le curseur du PC',async()=>{
    const liste=await (await lire('/api/projets')).json();
    assert.equal(liste.projets.length,2);
    assert.ok(!JSON.stringify(liste).includes('dossier'));
    const premier=liste.projets.find(p=>p.titre==='Montage A');
    assert.equal((await poster('/api/ouvrir-projet',{id:premier.id,cible:null})).status,200);
    etat=await (await lire('/api/etat')).json();
    const image=async e=>{const r=await lire(e.moniteur.src+'?k='+e.billet);assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer());};
    const debut=await image(etat);
    assert.ok(debut.length>1000);assert.equal(debut.readUInt16BE(0),0xffd8);
    ctx.porteTete=1;
    etat=await (await lire('/api/etat')).json();
    assert.equal(etat.moniteur.temps,1);
    assert.ok(!debut.equals(await image(etat)));
    const r=await lire('/video/mire-finie.mp4?k='+etat.billet,{headers:{Range:'bytes=0-63'}});
    assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,64);
  });
  await t.test('une reconnexion en 5G ne redemande pas le même montage',async()=>{
    const donnees={message:'Raccourcis le premier plan.',id:crypto.randomUUID(),cible:etat.projet.cible};
    const reponses=await Promise.all([poster('/api/ecrire',donnees),poster('/api/ecrire',donnees)]);
    for (const r of reponses) assert.equal((await r.json()).lance,true);
    assert.deepEqual(recus,['Raccourcis le premier plan.']);
    ctx.P=suite;
    assert.equal((await poster('/api/ecrire',{...donnees,id:crypto.randomUUID()})).status,409);
    assert.equal((await poster('/api/arreter',{cible:donnees.cible})).status,409);
    assert.equal((await lire(etat.moniteur.src+'?k='+etat.billet)).status,404);
  });
  await t.test('le PC peut retirer le chat puis le téléphone, et fermer le relais',async()=>{
    await telephone.agir('regler',{ecrire:false});
    assert.equal((await lire('/api/projets')).status,403);
    assert.equal((await poster('/api/ecrire',{message:'Encore',id:crypto.randomUUID(),cible:etat.projet.cible})).status,403);
    assert.equal((await lire('/api/etat')).status,200);
    assert.equal((await lire('/api/telephone/distance')).status,404);
    assert.equal((await lire('/mcp')).status,404);
    await telephone.agir('retirer',{id:telephone.etat().appareils[0].id});
    assert.equal((await lire('/api/etat')).status,401);
    await telephone.agir('eteindre');assert.equal(telephone.etat().phase,'ferme');
    assert.equal(telephone.etat().appareils.length,0);
  });
});
