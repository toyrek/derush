// Essais locaux, sans montage réel ni connexion à une IA.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'derush-essai-finition-'));
Object.assign(process.env,{DERUSH_SUPPORT:path.join(tmp,'support'),DERUSH_BIBLIOTHEQUE:path.join(tmp,'bibliotheque'),
  DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1',DERUSH_CLAUDE:'sans-claude',DERUSH_CODEX:'sans-codex',DERUSH_AGY:'sans-agy'});
const {examinerRendu,relireMontage,peutRelire,mesurerPrise,silencesInterieurs,conseilsDeMontage}=await import('../lib/finition.mjs');
const {FFMPEG}=await import('../lib/outils.mjs');
const {effortMaximumCodex}=await import('../lib/ia.mjs');
const {profilMontage,retenirImpact,verifierRepliques}=await import('../lib/impact.mjs');
const {guidesDeMontage}=await import('../lib/recettes.mjs');
const {LOOKS,preparerEtat,transitionDuStyle}=await import('../public/moteur.js');
let n=0;
function egal(a,b,t){assert.deepEqual(a,b,t);console.log('✓ '+t);n++;}
try {
  egal(effortMaximumCodex(['ultra','max','high','persistent']),'max','le catalogue peut être dans le désordre');
  egal(effortMaximumCodex(['low','xhigh','ultra']),'xhigh','un niveau inférieur quand max est indisponible');
  egal(effortMaximumCodex(['ultra','persistent']),null,'aucun passage automatique à Ultra ou au mode persistant');
  const P={d:{sequence:'V1',espace:'moi',mode:'montage',brief:{}},racine:tmp,cache:tmp};
  egal(profilMontage(P,'Monte mon vlog au Japon').voix,'continue','un vlog garde ses voix dès le premier montage');
  egal(profilMontage(P,'Un vlog sans paroles').voix,'libre','un brief muet est prioritaire');
  egal(profilMontage(P,'Un documentaire long').voix,'naturelle','aucune densité imposée au documentaire');
  retenirImpact(P,{genre:'trend',reseau:'tiktok',voix:'naturelle'});
  egal(profilMontage(P,'Un vlog').voix,'naturelle','un réglage explicite reste prioritaire');
  const selection=guidesDeMontage({profil:{genre:'trend',voix:'continue'},voixOff:{mode:'invitee'}});
  egal(selection.includes('derush-voix-invitee')&&selection.includes('cutting-rhythm')&&!selection.includes('ig-dm'),true,'la sélection prépare un vlog sans mélanger montage et messages privés');
  egal(verifierRepliques([{debut:0,fin:1.75}],[[.6,1],[1.2,1.6]])[0]?.de,0,'le texte trop précoce est à vérifier');
  egal(verifierRepliques([{debut:.01,fin:1.2}],[[0,.42],[.8,1.55]])[0]?.de,.8,'un changement de texte au milieu du mot est signalé');
  egal(verifierRepliques([{debut:0,fin:1.2}],[]),[],'aucune synchronisation déduite quand la voix manque');
  const db=Array(240).fill(-72);db[1]=-10;db.fill(-21,45,165);db[199]=-3;
  const prise=mesurerPrise(db,{entree:0,sortie:2,debut_film:0,fin_film:1});
  egal(prise.entree>.28 && prise.entree<.45 && prise.sortie>1.65 && prise.sortie<1.88 && prise.allonger_plan,true,'deux clics écartés, marges de parole conservées');
  egal(mesurerPrise(db,{entree:2,sortie:2.4}),null,'aucun mot inventé pour une prise silencieuse');
  egal(silencesInterieurs(db),[],'les marges courtes ne déclenchent rien');
  const depart={ecoute:true,session:'fil-essai',qualite:'max',effort:'max',livraisons:[{}]};
  egal(peutRelire(depart),true,'un seul montage au niveau Maximum');
  for(const exception of [{ecoute:false},{qualite:'rapide'},{pub:true},{relais:true},{persistant:true},{credits:true},{session:null},{erreur:true},{livraisons:[]},{livraisons:[{},{}]}])
    egal(peutRelire({...depart,...exception}),false,'exclusion de la reprise pour '+JSON.stringify(exception));
  const dossier=path.join(tmp,'rendu');fs.mkdirSync(dossier);
  const fichier=path.join(dossier,'final.mp4');
  const rendre=(silence=false)=>execFileSync(FFMPEG,['-y','-loglevel','error','-f','lavfi','-i','testsrc2=size=240x426:duration=3:rate=25','-f','lavfi','-i','sine=frequency=550:duration=3:sample_rate=48000',
    '-af',silence?"volume=0:enable='between(t,0.8,1.9)'":'volume=1','-c:v','libx264','-preset','ultrafast','-c:a','aac',fichier],{windowsHide:true});
  rendre(true);
  const debut=new Date(),date=[debut.getFullYear(),debut.getMonth()+1,debut.getDate()].map(x=>String(x).padStart(2,'0'));
  const racine=path.join(tmp,'sessions',...date);
  fs.mkdirSync(racine,{recursive:true});
  const journal=path.join(racine,'session-fil-essai.jsonl');
  const profil={voix:'continue'};
  const preuve=async (nom,partiel=false)=>{
    const dir=path.join(tmp,nom);fs.mkdirSync(dir);
    const r=await examinerRendu(fichier,{journal,dossier:dir,profil,parole:true});
    const output=fs.readdirSync(dir).filter(x=>x.endsWith('.jpg') || (!partiel&&x.endsWith('.b64'))).map(x=>x.endsWith('.jpg')
      ? {type:'input_image',image_url:'data:image/jpeg;base64,'+fs.readFileSync(path.join(dir,x),'base64')}
      : {type:'input_audio',audio_url:'data:audio/mpeg;base64,'+fs.readFileSync(path.join(dir,x),'utf8').trim()});
    fs.appendFileSync(journal,JSON.stringify({payload:{type:'custom_tool_call_output',output}})+'\n');
    return r;
  };
  const b=await preuve('partiel',true);
  egal(b.silences.length===1 && b.silences[0].de<.9 && b.silences[0].a>1.8,true,'le passage muet est mesuré dans le MP4');
  let tours=0;
  const opts={atelier:tmp,livraison:{fichier},session:'fil-essai',home:tmp,depuis:+debut,profil,parole:true,
    temporaire:tmp,noter:()=>{},actif:()=>true,disponible:async()=>true,retrouver:()=>[{fichier}],
    reprendre:async t=>{tours++;assert.match(t,/presque inaudible/);assert.match(t,/son-00.b64/);rendre();await preuve('avec-son');return {result:'Raccord corrigé.'};}};
  const pause=await relireMontage({...opts,disponible:async()=>false});
  egal(!pause.bilan.lecture_complete && tours===0,true,'aucune écoute supposée et aucune reprise sans forfait confirmé');
  const r=await relireMontage(opts);
  egal([tours,r.bilan.lecture_complete,r.bilan.silences,r.reponse?.result],[1,true,[],'Raccord corrigé.'],'une correction, nouvelle écoute prouvée du bon fichier, silence disparu');
  const ok=await relireMontage(opts);
  egal([ok.bilan.reprise,tours],[false,1],'la livraison déjà contrôlée évite une nouvelle sollicitation');
  rendre(true);
  const avant=fs.readFileSync(fichier);
  const e=await relireMontage({...opts,reprendre:async()=>{fs.writeFileSync(fichier,'interrompu');throw new Error('Arrêt');}});
  egal(fs.readFileSync(e.secours.fichier).equals(avant),true,'la première version reste lisible après une interruption');
  await e.nettoyer();
  egal(conseilsDeMontage({profil,voixOff:{mode:'invitee'},prises:14}).includes('14 prises'),true,'la vérification doit couvrir les prises reçues');
  const coupe={sortie:{fps:25,largeur:1920,hauteur:1080},duree:25,coupes:[3,7,9,13]};
  const trend=LOOKS.trend.style;
  const avec=preparerEtat({...coupe,style:trend,effets:[{id:'I3',modele:'fondu',debut:6.7,fin:7.3}]});
  egal(avec.effets.filter(e=>e.auto).map(e=>e.pivot),[3,9,13],'le style épargne la coupe où un effet est déjà posé');
  egal(avec.sons.map(e=>e.fichier),Array(3).fill('passage.wav'),'trois zooms du style ajoutent trois passages sonores');
  egal(conseilsDeMontage({style:trend}).includes('Coup de zoom » avec bruitage'),true,'le monteur connaît les effets du style de départ');
  egal(transitionDuStyle({...trend,bruitages:false}).son,false,'pas de bruitage annoncé après désactivation');
  egal(transitionDuStyle({transition_auto:'constructor'}),null,'un nom de transition inconnu est ignoré');
  const reportage=preparerEtat({...coupe,style:LOOKS.reportage.style});
  egal([reportage.effets.length,reportage.sons.length],[0,0],'en vidéo longue les raccords du style Reportage restent francs');
  console.log(n+' vérifications réussies.');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
