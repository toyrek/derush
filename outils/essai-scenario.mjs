// Scénario, référence, réactions, faits et carte sur des médias isolés. Aucune IA appelée.
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-scenario-'));
const env=process.env;
env.DERUSH_SUPPORT=path.join(T,'support');
env.DERUSH_BIBLIOTHEQUE=path.join(T,'projets');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
// Avec --conseiller, un programme de test reçoit exactement les arguments et les fichiers
// prévus pour le conseiller. Il n'y a ni modèle, ni compte, ni recherche sur Internet.
const avecConseiller=process.argv.includes('--conseiller');
if(avecConseiller){
  env.DERUSH_CLAUDE=path.join(T,'conseiller de test.cjs');
  fs.writeFileSync(env.DERUSH_CLAUDE,`
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const args=process.argv.slice(2);
if(args.includes('--version')){console.log('2.2.1');process.exit(0);}
if(args[0]==='auth'){console.log(JSON.stringify({loggedIn:true}));process.exit(0);}
assert.ok(args.includes('--strict-mcp-config'));
assert.deepEqual(JSON.parse(args[args.indexOf('--mcp-config')+1]),{mcpServers:{}});
assert.ok(!args.includes('Bash')&&!process.env.ANTHROPIC_API_KEY&&!process.env.ELEVENLABS_API_KEY);
const d=JSON.parse(fs.readFileSync('matiere.json'));
assert.ok(!JSON.stringify(d).includes(__dirname));
assert.ok(!fs.existsSync('derush.json'));
const web=args.includes('WebSearch')&&args.includes('WebFetch');
const dire=x=>console.log(JSON.stringify(x));
dire({type:'system',subtype:'init',mcp_servers:[]});
process.stdin.resume();
process.stdin.on('end',()=>{
  let r;
  const genre=d.action||(d.scenes?'scenario':d.observations?'tournage':d.phrases&&!d.lignes?'sources':d.code?'langue':d.lignes?'brief':d.passages?'reactions':'reference');
  assert.equal(web,genre==='sources');
  fs.appendFileSync(path.join(__dirname,'appels.jsonl'),JSON.stringify({dossier:process.cwd(),genre})+'\\n');
  if(genre==='attendre')return setTimeout(()=>{},60000);
  if(genre==='scenario')r={scenes:d.scenes.map(x=>({i:x.i,titre:'Un autre titre',voix:'Allons sur le quai.',intention:'Entrer dans le récit'}))};
  if(genre==='tournage')r={plans:['Filmer la pendule du quai']};
  if(genre==='sources')r={faits:d.phrases.map(x=>({numero:x.numero,avis:'à corriger',sources:[{url:'https://example.org/essai',justification:'Source fictive'}]}))};
  if(genre==='langue')r={lignes:d.lignes.map(x=>({id:x.id,texte:'Test',explication:'Proposition simulée'}))};
  if(genre==='reactions')r={reactions:[]};
  if(genre==='brief')r={controle:d.lignes.map(x=>({numero:x.numero,avis:'probable',preuve:'Indice simulé'}))};
  if(genre==='reference'){
    assert.ok(fs.statSync('planche-1.jpg').size>100);
    r={recit:'Deux images',direction:'Raconter le trajet en deux plans',cadre:'Plan général'};
  }
  fs.writeFileSync('reponse.json',JSON.stringify(r||{}));
  dire({type:'result',is_error:false,result:'Fait'});
});`);
}
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,ffmpeg,ecrireJson,effacer}=await import('../lib/outils.mjs');
const {commandeRealisation}=await import('../lib/realisation.mjs');
const {natureReaction}=await import('../lib/scenario.mjs');
const {cleProjetFenetre,sequence}=await import('../lib/commun.mjs');
const {preparerJapon,sourcesJapon}=await import('../lib/demonstration.mjs');
const {texteALire}=await import('../lib/voix-off.mjs');
const {adresseSource,examinerSources,repererFaits}=await import('../lib/sources-recit.mjs');
const {activerSequence}=await import('../lib/sequences.mjs');
const {tracePropre}=await import('../public/moteur.js');
const {tracerCarte}=await import('../lib/carte-trajet.mjs');
try{
  const P=new Projet(path.join(T,'Japon'));
  const file=new FileDAttente();
  await preparerJapon(P,sourcesJapon(),file);
  await file.vide();
  if(avecConseiller){
    const {etatIA}=await import('../lib/ia.mjs');
    const etat=await etatIA();
    assert.equal(etat.choisi,'claude');assert.equal(etat.claude.chemin,env.DERUSH_CLAUDE);
  }
  const origine=P.d.sequence,config=JSON.stringify(P.d.montage);
  const a=async(action,donnees={},options={})=>{
    const reponse=await commandeRealisation(P,{video_attendue:P.d.sequence,projet_attendu:cleProjetFenetre(P.racine),action,...donnees},{file,...options});
    if(!reponse.travail)return reponse;
    await file.vide();
    const suite=await a('suivre',{id:reponse.travail});
    if(suite.etat!=='fini')throw Error(suite.erreur||suite.etat);
    return suite.resultat;
  };
  const lieu=path.join(P.racine,'rushes','train-geolocalise.mp4');
  await ffmpeg(['-y','-f','lavfi','-i','color=blue:s=320x180:r=30:d=4','-vf',"drawbox=0:0:320:180:red:t=fill:enable='gte(t,2)'",
    '-metadata','location=+35.68+139.77/','-c:v','libx264','-pix_fmt','yuv420p',lieu]);
  const m=P.d.medias[1];
  Object.assign(m,{chemin:lieu,duree:4});
  P.d.references.push({id:'R12',nom:'Autre montage.mp4',chemin:lieu});
  P.sauver();
  const modele=await a('reference-analyser',{id:'R12'});
  assert.equal(modele.plans,2);assert.equal(modele.mediane,2);assert.equal(modele.couleurs.length,2);
  assert.ok(modele.direction.includes('2 s'));
  console.log('✓ Vidéo de référence, une coupe à 2 s et deux couleurs dominantes mesurées.');
  ecrireJson(path.join(P.dossierMedia(m.id),'mots.json'),{mots:[{t:'[rires]',d:.6,f:1,ev:true},{t:'euh',d:2,f:2.2},{t:'waouh',d:3,f:3.3}]});
  const reactions=await a('scenario-reactions',{medias:[m.id]});
  assert.equal(natureReaction('on hésite'),'Hésitation');
  for(const t of ['Rire','Surprise','Hésitation'])assert.ok(reactions.reactions.some(x=>x.categorie===t),JSON.stringify(reactions));
  const test=await a('scenario-retenir',{extrait:reactions.reactions[0]});
  assert.equal(test.scenes[0].essentiel,true);
  await a('scenario-oublier',{revision:test.revision});
  console.log('✓ Indices audio et mots horodatés. Seule la réaction retenue devient essentielle.');
  const scenario=await a('scenario-proposer',{mode:'visuel',duree:12,direction:true});
  assert.ok(scenario.scenes.length&&scenario.direction);
  scenario.scenes[0].voix='En 1890 à Tokyo, la gare a été construite.';
  let r=await a('scenario-enregistrer',{scenario});
  assert.equal(JSON.stringify(P.d.montage),config);
  await assert.rejects(a('scenario-enregistrer',{scenario}),/modification/);
  await assert.rejects(a('scenario-creer',{revision:r.revision}),/Valide/);
  const valider=async i=>r=await a('scenario-valider',{revision:r.revision,scenario:r,id:r.scenes[i].id,valider:true});
  for(let i=0;i<r.scenes.length;i++)await valider(i);
  r.scenes[0].intention='Faire entendre le bruit du train';
  await assert.rejects(a('scenario-texte',{revision:r.revision,scenario:r,valider:true}),/chaque scène/);
  await valider(0);
  r=await a('scenario-texte',{revision:r.revision,scenario:r,valider:true});
  const f=await a('sources-etat',{origine:'scenario'});
  assert.deepEqual(repererFaits(f.lignes[0].texte),['Date','Chiffre','Lieu','Histoire']);
  for(const url of ['http://example.org','https://a@b.fr','https://127.0.0.1/','https://[::1]/','javascript:void(0)'])assert.equal(adresseSource(url),'');
  const simule=examinerSources(f.lignes,{faits:[{numero:1,avis:'concorde',sources:[{url:'file:///x',justification:'texte'}]}]});
  assert.equal(simule[0].avis,'incertain');
  await assert.rejects(a('sources-lire',{origine:'scenario',signature:f.signature,numero:1,decision:'vérifié'}),/source/);
  await a('sources-lire',{origine:'scenario',signature:f.signature,numero:1,decision:'à reprendre',url:'https://example.org/date'});
  await assert.rejects(a('scenario-creer',{revision:r.revision},{occupe:()=>true}),/travail/);
  const d=await a('scenario-creer',{revision:r.revision});
  assert.notEqual(d.sequence,origine);
  assert.equal(texteALire(P).moments[0].texte,scenario.scenes[0].voix);
  assert.equal(texteALire(P).moments[0].fin,Math.round(sequence(P.d).segs[0].fin*100)/100);
  activerSequence(P,origine);assert.equal(texteALire(P),null);
  assert.equal(JSON.stringify(P.d.montage),config);
  console.log('✓ Scénario, révisions, vérification des sources, prompteur et création sur une autre vidéo.');
  if(avecConseiller){
    const journal=path.join(T,'appels.jsonl');
    const lireAppels=()=>fs.readFileSync(journal,'utf8').trim().split('\n').map(l=>JSON.parse(l));
    const ref=await a('reference-analyser',{id:'R12',revision:modele.revision,avis:true});
    assert.equal(ref.avis.recit,'Deux images');
    const real=await a('scenario-proposer',{mode:'visuel',duree:12,direction:true,avis:true});
    assert.equal(real.scenes[0].intention,'Entrer dans le récit');
    const liste=await a('tournage-proposer',{avis:true});
    assert.ok(liste.plans.some(p=>p.texte==='Filmer la pendule du quai'));
    const recherche=await a('sources-etat',{origine:'scenario'});
    const rep=await a('sources-rechercher',{origine:'scenario',numeros:[1],avis:true,signature:recherche.signature,revision:recherche.revision});
    assert.equal(rep.lignes[0].avis,'à corriger');
    assert.equal(rep.lignes[0].decision,'');
    const {source}=await a('international-etat');
    const traduction=await a('international-traduire',{langue:'en',signature:source.signature,accord:true,locale:true});
    assert.ok(!traduction.version.validee&&traduction.version.lignes.every(x=>x.texte==='Test'));
    const {avisRealisation}=await import('../lib/avis-realisation.mjs');
    const {fichierLivre}=await import('../lib/livraison.mjs');
    const films=path.join(P.racine,'vidéos');fs.mkdirSync(films,{recursive:true});
    const nom='controle.mp4';
    fs.copyFileSync(lieu,path.join(films,nom));
    const controle=await a('brief',{film:{nom,revision:fichierLivre(P,nom)},avis:true});
    assert.ok(controle.lignes.some(x=>x.avis==='probable'));
    assert.equal(controle.lignes[0].avis,undefined);
    await assert.rejects(avisRealisation({question:'Test',donnees:{action:'vide'},valider(){throw Error('Réponse incomplète.');}}),/incomplète/);
    const stop=new AbortController();
    const essai=assert.rejects(avisRealisation({question:'Test',donnees:{action:'attendre'},signal:stop.signal}),/arrêt|abort/i);
    for(let i=0;i<100&&!lireAppels().some(x=>x.genre==='attendre');i++)await new Promise(ok=>setTimeout(ok,50));
    stop.abort();await essai;
    const appels=lireAppels();
    assert.deepEqual(appels.map(x=>x.genre),['reference','scenario','tournage','sources','langue','brief','vide','attendre']);
    assert.ok(appels.every(x=>!fs.existsSync(x.dossier)));
    console.log('✓ Huit consultations simulées, Web réservé aux sources, aucun connecteur, rejet et arrêt, dossiers retirés.');
  }
  const gps=await a('carte-gps',{medias:[m.id]});
  assert.equal(gps.propositions[0].lat,35.68);
  const lieux=[{nom:'Tokyo',lat:35.68,lon:139.77},{nom:'Osaka',lat:34.69,lon:135.5}];
  const {trace,signature}=await a('carte-voir',{lieux});
  assert.ok(trace.terres.length&&tracePropre(trace));
  assert.equal(tracePropre({...trace,terres:[[1,2,-1,1,1,1]]}),null);
  assert.equal(tracePropre({...trace,terres:[Array(20004).fill(0)]}),null);
  const autre=tracerCarte([{nom:'A',lat:10,lon:179},{nom:'B',lat:12,lon:-179}],P.d.sortie);
  assert.ok(autre.points[1].x>autre.points[0].x);
  const carte={lieux,signature,debut:0,duree:3,texte:'Voyage'};
  await assert.rejects(a('carte-poser',carte),/confirme/);
  await assert.rejects(a('carte-poser',{...carte,confirme:true,lieux:[...lieux,...lieux]}),/confirme/);
  await a('carte-poser',{...carte,confirme:true});
  const effet=new Projet(P.racine).d.indications.at(-1);
  assert.equal(effet.modele,'itineraire');
  assert.deepEqual(effet.reglages.trace,trace);
  assert.ok(!JSON.stringify(effet).includes('"lat"'));
  console.log('✓ GPS QuickTime, antéméridien, aperçu, accord et carte projetée relue sur disque.');
  activerSequence(P,origine);
  const plan=r.scenes[0],source=P.media(plan.media);
  const remplace=path.join(T,'inconnu.mp4');
  fs.copyFileSync(source.chemin,remplace);source.chemin=remplace;
  await assert.rejects(a('scenario-creer',{revision:r.revision}),/changé/);
  console.log('✓ Un fichier remplacé oblige à choisir à nouveau le plan.');
}finally{await effacer(T);}
