// Trois journées, deux sous-dossiers, de vrais rushs de mire et une lecture simulée.
// Aucun compte, aucun service de publication.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {setTimeout as attendre} from 'node:timers/promises';
import {randomBytes} from 'node:crypto';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-histoires-'));
const dossier=n=>{const f=path.join(T,n);fs.mkdirSync(f,{recursive:true});return f;};
const env=process.env, envChrome={...env};
env.DERUSH_BIBLIOTHEQUE=dossier('films');env.DERUSH_SUPPORT=dossier('support');
env.DERUSH_DRIVE=dossier('drive');env.DERUSH_SONS=dossier('sons');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const {changerReglages}=await import('../lib/reglages.mjs');
const {ffmpeg,FileDAttente,effacer}=await import('../lib/outils.mjs');
const {creerCarnetsVlogs}=await import('../lib/vlogs.mjs');
const {repererVlogs}=await import('../lib/vlogs-reperage.mjs');
const {demarrerServeur}=await import('../lib/serveur.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {Projet}=await import('../lib/projet.mjs');
let carnet,serveur;
try{
  changerReglages({tuto_vu:true,accueil_vu:true});
  const source=dossier('prises'),fichiers=[];
  const observations=['Les élèves préparent une caméra. Rires du groupe dans le train. On a raté le train.',
    'Un jeune demande son chemin près du train. Le groupe rit pendant les préparatifs du tournage.',
    'Les amis se retrouvent, une étudiante sourit. Le groupe fait une dernière répétition. Petits rires.'];
  for(const [k,couleur] of ['red','blue','green'].entries()){
    const f=path.join(dossier('prises/'+(k%2?'matin':'soir')),'scene'+k+'.mp4');
    await ffmpeg(['-f','lavfi','-i','color='+couleur+':s=320x180:r=25:d=2.4','-f','lavfi','-i','sine=frequency='+(330+k*220)+':duration=2.4',
      '-c:v','libx264','-c:a','aac','-metadata','creation_time=2026-11-0'+(3+k)+'T09:00:00Z',f]);
    fichiers.push(f);
  }
  const reperer=o=>repererVlogs({...o,perception:()=>({autorise:true,nom:'e4b',disponibles:['e4b']}),
    indexer:async f=>[{de:0,a:2.4,texte:observations[Number(path.basename(f)[5])]}]});
  let appels=0;
  const rediger=async({reperes,histoire,actuel})=>{
    if(histoire)appels++;
    return {auteur:'Conseiller d’essai',questions:[],idees:[{titre:histoire?'À travers les journées':'La journée',angle:'Le fil du voyage',
      plans:(actuel?.plans??reperes).map(p=>({...p,rush:p.rush??reperes.find(r=>r.id===p.id)?.rush}))}]};
  };
  const options={racine:dossier('carnets'),reperer,rediger,revue:()=>({etat:'fini',lance:false})};
  carnet=creerCarnetsVlogs(options);
  const {id}=carnet.creer({source,espace:'neutre',ia:'local'});
  await carnet.attendre(id);
  const vue=()=>carnet.vue(id);
  assert.equal(vue().jours.length,3,JSON.stringify(vue().jours));
  const suivre=async(o={})=>{
    const {cle}=carnet.histoires(id,{action:'chercher',...o});
    for(let i=0;i<80;i++){
      await attendre(30);
      const {resultat}=carnet.histoires(id,{action:'suivre',cle});
      if(resultat)return {...resultat,cle};
    }
    throw Error('Aucun résultat.');
  };
  let r=await suivre();
  assert.equal(appels,0);
  assert.deepEqual(r.stats,{rushs:3,decrits:3,jours:3,passages:3,absents:0,ecartes:0});
  assert.deepEqual(r.histoires.map(i=>i.theme),['regards','detours','groupe','coulisses','instants','chronologie']);
  assert.ok(!JSON.stringify(r).includes(T));
  const p=r.histoires[0].plans[0];
  const photo=await carnet.extrait(id,r.cle,p.id,true);
  assert.equal(fs.readFileSync(photo).subarray(0,2).toString('hex'),'ffd8');
  const media=await carnet.extrait(id,r.cle,p.id,false);
  const info=await sonder(media);assert.ok(info.audio&&Math.abs(info.duree-2.4)<.1);
  assert.ok(!fichiers.includes(media));
  await assert.rejects(carnet.extrait(id,r.cle,'inconnu',false),/indisponible/);
  const cible={cle:r.cle,action:'ajouter',numero:0,titre:'Sur la route',angle:'Trois journées',plans:r.histoires[0].plans};
  assert.throws(()=>carnet.histoires(id,{...cible,plans:[p]}),/deux journées/);
  assert.throws(()=>carnet.histoires(id,{...cible,plans:[p,p]}),/répété/);
  assert.throws(()=>carnet.histoires(id,{...cible,plans:[{...p,de:-2},...cible.plans.slice(1)]}),/bornes/);
  let court=await suivre({debut:'2026-11-05',fin:'2026-11-05'});assert.equal(court.histoires.length,0);
  assert.throws(()=>carnet.histoires(id,cible),/recherche/);
  r=await suivre({theme:'Les trains',avis:true});
  assert.equal(appels,1);assert.ok(r.histoires.some(i=>i.theme==='ia'));
  console.log('✓ Trois dates réelles, cinq sujets locaux, conseil simulé, bornes, renouvellement, image et extrait avec son.');
  assert.ok(r.histoires.some(i=>i.theme==='libre'));
  if(process.argv.includes('--interface')){
    const cle=randomBytes(24).toString('hex');
    const ctx={P:null,file:new FileDAttente(),app:false,natif:false,carnetsVlogs:{...carnet,demarrer(){},fermer(){}},
      ouvrir(chemin){return ctx.P=new Projet(chemin);},fermer(){ctx.P=null;}};
    ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
    const base='http://127.0.0.1:'+serveur.address().port;
    assert.equal((await fetch(base+'/vlog-extrait/'+id+'/'+r.cle+'/'+p.id+'.mp4')).status,403);
    const cap=env.DERUSH_ESSAI_CAPTURES;
    if(cap)fs.mkdirSync(cap,{recursive:true});
    const capture=nom=>cap?{capture:path.join(cap,nom+'.png')}:{attendre:10};
    const clic=clic=>({clic}),voir=jusqua=>({jusqua,max:12000});
    const gestes=[
      voir('!!document.querySelector("[data-b=vlogs]")'),clic('[data-b=vlogs]'),voir('!!document.querySelector("[data-carnet]")'),clic('[data-carnet]'),
      voir('!!document.querySelector("[data-vg=histoires]")'),clic('[data-vg=histoires]'),
      voir('document.querySelectorAll("[data-piste]").length===6'),voir('document.querySelector("[data-plan] img").naturalWidth>0'),
      capture('histoires'),clic('[data-piste="2"]'),voir('document.querySelector(".vg-vision video").readyState>=1'),
      {js:'document.querySelector(".vg-vision video").muted=true;document.querySelector("[data-recit]").scrollIntoView()'},
      clic('[data-enchainer]'),voir('document.querySelector(".vg-vision video").currentTime>.08'),capture('recit'),
      voir('document.querySelector(\'[data-plan="1"]\').getAttribute("aria-current")==="true"'),
      clic('[data-enchainer]'),clic('[data-plan="0"] [data-baisser]'),
      {js:'document.querySelector("[data-titre]").value="Les amis du train"'},
      clic('[data-garder]'),voir('document.querySelector(".vg-idee h3")?.textContent==="Les amis du train"'),{js:'true'}
    ];
    const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(gestes));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',base+'/?c='+cle,fichier,'1280','920'],
      {env:{...envChrome,TMPDIR:T,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,timeout:90000});
    assert.doesNotMatch(stdout.replaceAll(cle,'[retiré]'),/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    const i=vue().idees.find(x=>x.titre==='Les amis du train');assert.equal(i?.etat,'idee');
    carnet.agir(id,'proposer',{jour:i.jour});await carnet.attendre(id);
    assert.ok(vue().idees.some(x=>x.id===i.id));
    console.log('✓ Écran du PC, vignettes, lecture, changement d’ordre, idée conservée à la réécriture du jour.');
  }
  r=await suivre({theme:'Les trains'});
  const recit=r.histoires.find(i=>i.theme==='libre');
  assert.equal(recit.jours.length,2);
  const a={...cible,cle:r.cle,numero:r.histoires.indexOf(recit),plans:recit.plans,retenir:true};
  const {idee}=carnet.histoires(id,a);
  assert.throws(()=>carnet.histoires(id,a),/déjà/);
  const relire=()=>vue().idees.find(x=>x.id===idee);
  carnet.agir(id,'monter',{idee});await carnet.attendre(id);
  assert.equal(relire().etat,'livree',relire().erreur);
  const v={idee,revision:relire().version.revision};
  const rendu=await sonder(carnet.fichier(id,v).chemin);
  assert.equal(rendu.largeur,1280);assert.ok(rendu.audio&&Math.abs(rendu.duree-4.8)<.2);
  const copie=await carnet.copier(id,v);assert.ok(copie.titre);
  carnet.agir(id,'retoucher',{...v,texte:'Garde cet ordre.'});await carnet.attendre(id);
  assert.equal(relire().version.numero,2,relire().erreur);assert.equal(appels,2);
  const nouveau=await suivre();
  assert.equal(nouveau.stats.ecartes,2);assert.equal(nouveau.histoires.length,0);
  const tous=await suivre({inedits:false});
  assert.equal(tous.histoires.length,6);
  carnet.fermer();carnet=creerCarnetsVlogs(options);
  assert.equal(relire().jours.length,2);
  const cloture=await suivre({inedits:false});
  fs.appendFileSync(fichiers[0],'modifié');
  await assert.rejects(carnet.extrait(id,cloture.cle,p.id,false),/changé/);
  assert.equal((await suivre()).stats.absents,1);
  console.log('✓ Montage sur deux jours, MP4 de 4,8 s, copie éditable, retouche, inédits, reprise et refus d’un fichier modifié.');
}finally{
  serveur?.close();serveur?.closeAllConnections();
  carnet?.fermer();await effacer(T);
}
