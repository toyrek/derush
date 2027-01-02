// Rendu sur une copie de travail. Le MCP et la fenêtre ne donnent que des médias du projet.
// Les découpes, les repères et le film muet de calcul s'effacent à la fin du calcul.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {FFMPEG,lancer,lireJson,ecrireJson} from './outils.mjs';
import {MAC,envSansSecrets} from './plateforme.mjs';
import {sonder,filtreSdr,ajouterMedia} from './medias.mjs';
import {lancerPython,etatMoteurs,etatVisionPC} from './moteurs.mjs';
import {source,sourceActuelle,retrouverExtrait} from './higgsfield-media.mjs';
import {exiger,RefusHiggsfield} from './higgsfield-reglages.mjs';
import {moteur} from './higgsfield-acces.mjs';
import {echangerExtrait} from './effets-echange.mjs';
import {dossierSam,verifierSam} from './effets-sam.mjs';
import {cheminModele,etatEffaceur,MODELE_EFFACEUR} from './effaceur.mjs';
import {effetsLocaux,choixLocal,filtresLocaux,couvrir} from './effets-filtres.mjs';

const cle=a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
const lieu=P=>cle([path.resolve(P.racine),P.d.espace??null,P.d.sequence]);
const revision=P=>cle([lieu(P),P.d.revision,P.d.montage,P.d.superpositions,P.d.sortie,P.d.protections]);
const idValide=id=>typeof id==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const simple=f=>{const s=fs.lstatSync(f,{throwIfNoEntry:false});return s?.isFile()&&s.nlink===1&&s.size>0;};
const entree=f=>['-protocol_whitelist','file','-threads','4','-i',f];
const neutre=['-sn','-dn','-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1'];
const encoder=(d,args,signal,prog=()=>{})=>lancer(FFMPEG,['-nostdin','-v','error','-n','-filter_threads','3','-filter_complex_threads','3',
  '-nostats','-progress','pipe:1',...args],{cwd:d,signal,dureeMax:1800000,env:envSansSecrets(),surStdout:s=>{
    const t=/out_time_us=(\d+)/.exec(s);
    if(t)prog(Number(t[1])/1e6);
  }});
const mp4=['-c:v','libx264','-threads','6','-pix_fmt','yuv420p','-preset','fast','-crf','14','-movflags','+faststart'];
const paire=v=>Math.max(2,Math.floor(v/2)*2);
async function autreMedia(P,id) {
  const type=P.d.medias.find(x=>x.id===id)?.type;
  exiger(['image','video'].includes(type),'Ce décor ou cette référence ne figure pas dans les médias.');
  const autre=source(P,id,type),info=await sonder(autre.chemin);
  exiger(info.type===type&&info.largeur*info.hauteur<=50000000,'Média de référence invalide.');
  const sdr=type==='video'?await filtreSdr(info):'';
  exiger(!info.hdr || sdr,'Le décor HDR demande une conversion en SDR.');
  const filtres=[sdr,autre.filtre].filter(Boolean);
  return {...autre,type,rapport:info.largeur/info.hauteur,couleur:filtres.length?filtres.join(',')+',':''};
}
// Une découpe fixe reste possible sans Vision, sans Python et sans carte graphique.
// Remplissage pair-impair aux centres des pixels, puis léger lissage sur la seule bordure.
function remplirContour(m,l,h,points,valeur) {
  const contour=points.map(([x,y])=>[x*l,y*h]);
  for(let ligne=0;ligne<h;ligne++) {
    const y=ligne+.5,coupes=[];
    for(const [i,[x1,y1]] of contour.entries()) {
      const [x2,y2]=contour[(i+1)%contour.length];
      if((y1>y)!==(y2>y))coupes.push(Math.max(0,Math.min(l,Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)))));
    }
    coupes.sort((a,b)=>a-b);
    for(let i=1;i<coupes.length;i+=2)m.fill(valeur,ligne*l+coupes[i-1],ligne*l+coupes[i]);
  }
}
function deposerContour(d,m,l,h,fps,nom) {
  fs.writeFileSync(path.join(d,nom),Buffer.concat([Buffer.from('P5\n'+l+' '+h+'\n255\n'),m]),{flag:'wx',mode:0o600});
  return ['-loop','1','-framerate',String(fps),...entree(nom)];
}
function contourFixe(c) {
  const z=c.zone;
  return c.polygone.length?c.polygone:[[z.x,z.y],[z.x+z.w,z.y],[z.x+z.w,z.y+z.h],[z.x,z.y+z.h]];
}
function formeFixe(d,c,l,h,fps) {
  const m=Buffer.alloc(l*h);
  remplirContour(m,l,h,contourFixe(c),255);
  exiger(m.includes(255),'Contour vide. Écarte les points du meuble.');
  return {fixe:true,args:deposerContour(d,m,l,h,fps,'forme.pgm')};
}
function retoucherMasque(d,c,l,h,fps) {
  const m=Buffer.alloc(l*h,128);
  for(const x of c.corrections)remplirContour(m,l,h,x.contour,x.action==='garder'?255:0);
  return deposerContour(d,m,l,h,fps,'corrections.pgm');
}
// Une correction commune au plan évite que l'exposition ne suive chaque geste.
async function tonsDeReference(e,fond,signal) {
  const N=96*96;
  async function lire(args,couleur) {
    const {out}=await lancer(FFMPEG,['-nostdin','-v','error','-filter_threads','2',...args,'-map','0:v:0','-an',...neutre,
      '-vf',couleur+'scale=96:96:flags=area,format=yuv444p','-frames:v','1','-f','rawvideo','pipe:1'],
      {env:envSansSecrets(),signal,dureeMax:60000});
    exiger(out.length===N*3,'Impossible de lire la première image pour la palette.');
    return [0,1,2].map(k=>{
      const valeurs=out.subarray(k*N,(k+1)*N).sort();
      const niveau=q=>valeurs[Math.floor(q*N)];
      const centre=(niveau(.25)+niveau(.5)*2+niveau(.75))/4;
      return {centre,largeur:niveau(.9)-niveau(.1)};
    });
  }
  const prise=await lire(e.depart,e.couleur),guide=await lire(entree(fond.chemin),fond.couleur);
  return prise.map(({centre,largeur},i)=>{
    const ecartMax=i?18:38;
    return {centre,ecart:Math.max(-ecartMax,Math.min(ecartMax,guide[i].centre-centre)),
      gain:largeur<12?1:Math.max(.78,Math.min(1.24,guide[i].largeur/largeur))};
  });
}
async function morceauDeDecor(d,e,c,fps,signal) {
  const modele=cheminModele();
  exiger((await etatEffaceur()).ok&&simple(modele)&&fs.statSync(modele).size===MODELE_EFFACEUR.taille,
    'Installe l’effaceur de texte dans Connexions ou choisis Couleurs voisines.');
  await encoder(d,[...e.depart,'-vf',e.couleur+'setsar=1','-map','0:v:0','-an',...neutre,'-frames:v','1','-update','1','depart.png'],signal);
  await lancerPython('effets_locaux.py',[d,modele,JSON.stringify({effacer:true,zone:c.zone})],()=>{},{horsLigne:true,signal,dureeMax:120000});
  exiger(simple(path.join(d,'morceau.png')),'Le morceau de décor est incomplet.');
  return ['-loop','1','-framerate',String(fps),...entree('morceau.png')];
}
async function fabriquerMasque(d,e,c,fps,images,temoin,signal,prog) {
  if(c.objet==='forme'&&!c.personne&&!c.suivi)return formeFixe(d,c,e.info.largeur,e.info.hauteur,fps);
  if(c.objet==='sam')await verifierSam();
  const mac=MAC && c.objet==='aucun'&&!c.suivi&&c.personne;
  if(mac)exiger((await etatMoteurs()).detourage.ok,'Installe le détourage de personne de Dérush.');
  else exiger(etatVisionPC().pret,'Active Vision sur ce PC pour le détourage ou le suivi. Sinon, utilise un fond vert ou une trajectoire manuelle.');
  const {largeur,hauteur}=e.info,rapport=Math.min(1,1920/Math.max(largeur,hauteur));
  const l=paire(largeur*rapport),h=paire(hauteur*rapport);
  const lecture=path.join(d,'lecture.mp4');
  const vf=e.couleur+'setpts=PTS-STARTPTS,fps='+fps+',tpad=stop_mode=clone:stop_duration=0.25,scale='+l+':'+h+':flags=lanczos,setsar=1';
  await encoder(d,[...e.depart,'-vf',vf,'-frames:v',String(images),'-map','0:v:0','-an',...neutre,...mp4,lecture],signal);
  if(temoin)await encoder(d,[...entree(temoin.chemin),'-vf',temoin.couleur+couvrir(l,h),'-map','0:v:0','-an',...neutre,
    '-frames:v','1',path.join(d,'temoin.png')],signal);
  const param={images,zone:c.zone,suivi:c.suivi,objet:c.objet,personne:c.personne,points:c.points,polygone:c.polygone,
    douceur:c.douceur,cache:c.cache,temoin:!!temoin};
  const options={horsLigne:true,signal,dureeMax:1800000};
  try {
    if(mac)await lancerPython('detourer.py',['decoupes',lecture,d,'0',String(images-1),'1920',String(fps)],prog,options);
    else await lancerPython('effets_locaux.py',[d,dossierSam,JSON.stringify(param)],prog,options);
  } catch(e) {
    if(e.message.includes('suivi_perdu'))throw new RefusHiggsfield('Suivi perdu. Resserre la zone autour de repères contrastés ou coupe le plan en passages plus courts.');
    if(e.message.includes('objet_perdu'))throw new RefusHiggsfield('Objet mal isolé. Ajuste le cadre et les points ou trace son contour.');
    throw e;
  }
  const motif=mac?'d_%05d.webp':'masque-%05d.png';
  for(let i=0;i<images;i++)exiger(simple(path.join(d,motif.replace('%05d',String(i).padStart(5,'0')))),'Masque incomplet. Aucun film créé.');
  return {mac,args:['-framerate',String(fps),'-start_number','0',...entree(motif)]};
}

export async function rendreEffetLocal(P,a,d,{actuel=()=>true,signal,prog=()=>{},copie,imageSeule=false}={}) {
  const c=choixLocal(a);
  if(imageSeule) {
    exiger(['decor','vert','effacer','palette'].includes(c.effet),'Cet aperçu sert aux fonds, aux corrections fixes et aux palettes.');
    // Pour juger la découpe avant le calcul long, même si le décor n'arrive que plus tard.
    c.instant=0;c.fondu=0;c.suivi=false;
  }
  if(MAC&&c.objet==='forme'&&c.personne&&!c.suivi) {
    // Le moteur Mac détoure la personne. Le masque fixe du meuble est ajouté ensuite.
    c.corrections=[{action:'garder',contour:contourFixe(c)},...c.corrections];
    c.objet='aucun';
  }
  exiger(Number.isFinite(a.secondes)&&a.secondes>=.5&&a.secondes<=30,'Choisis de 0,5 à 30 secondes.');
  if(['copie','retour'].includes(c.effet))return echangerExtrait(P,a,d,{actuel,signal,prog,copie});
  const e=await retrouverExtrait(P,a,true,30);
  exiger(e.info.largeur*e.info.hauteur<=4096*2160,'Dérush traite ici des extraits jusqu’en 4K.');
  const fond=c.fond?await autreMedia(P,c.fond):null;
  const temoin=c.temoin?await autreMedia(P,c.temoin):null;
  const vide=c.vide?await autreMedia(P,c.vide):null;
  exiger(!vide||Math.abs(vide.rapport/(e.info.largeur/e.info.hauteur)-1)<.01,'Le fond témoin doit avoir le même cadre que le rush.');
  const verifier=()=>exiger(actuel()&&e.valide()&&(!fond||fond.valide())&&(!temoin||temoin.valide())&&(!vide||vide.valide()),'Le passage a changé. Aucun import.');
  verifier();
  const fps=Math.min(120,Math.max(1,e.info.fps||24)),images=imageSeule?1:Math.max(1,Math.round(a.secondes*fps));
  if(c.effet==='fluidite')exiger(Number(c.style)>fps,'Cette cadence est déjà atteinte par le rush.');
  const resultat=path.join(d,'effet.mp4');
  const actifs=[...e.depart];
  const palette=c.effet==='palette'?await tonsDeReference(e,fond,signal):null;
  if(c.effet==='effacer'&&c.style==='lama')actifs.push(...await morceauDeDecor(d,e,c,fps,signal));
  if(fond&&!palette)actifs.push(...(fond.type==='image'?['-loop','1','-framerate',String(fps)]:['-stream_loop','-1']),...entree(fond.chemin));
  prog(.02);
  let filtre=filtresLocaux(c,e,fps,images,fond?.couleur,vide?.couleur,palette);
  if(c.masque) {
    const m=await fabriquerMasque(d,e,c,fps,images,temoin,signal,p=>prog(.03+p*.71));
    actifs.push(...m.args);
    if(m.fixe&&c.douceur>0)filtre=filtre.replace('[2:v:0]format=gray','[2:v:0]format=gray,gblur=sigma='+Math.max(.05,c.douceur*e.info.largeur/1920).toFixed(3));
    if(m.mac)filtre=filtre.replace('[2:v:0]format=gray','[2:v:0]alphaextract,format=gray');
  }
  if(vide)actifs.push(...entree(vide.chemin));
  if(c.corrections.length)actifs.push(...retoucherMasque(d,c,e.info.largeur,e.info.hauteur,fps));
  verifier();
  const debut=c.masque ? .75 : .05;
  if(imageSeule) {
    const image=path.join(d,'essai.jpg');
    await encoder(d,[...actifs,'-filter_complex',filtre,'-map','[sortie]','-an',...neutre,
      '-frames:v','1','-q:v','2','-update','1',image],signal);
    verifier();
    exiger(simple(image)&&fs.statSync(image).size<=20*1024**2,'Aperçu de la découpe indisponible.');
    return fs.readFileSync(image);
  }
  await encoder(d,[...actifs,'-filter_complex',filtre,'-map','[sortie]','-map','0:a:0?',...neutre,
    '-t',String(a.secondes),...mp4,'-c:a','aac','-b:a','256k',resultat],signal,t=>prog(Math.min(.97,debut+t/a.secondes*(.98-debut))));
  const controle=await sonder(resultat);
  verifier();
  exiger(controle.type==='video' && !!controle.audio===!!e.info.audio && Math.abs(controle.duree-a.secondes)<.15 &&
    (c.effet==='recadrer'||(controle.largeur===e.info.largeur&&controle.hauteur===e.info.hauteur)),
    'La durée, le son ou le cadrage du résultat est incorrect. Aucun import.');
  return {source:e.rappel,effet:c.effet,nom:c.nom,secondes:a.secondes,controle};
}

function dossiers(racine,id=null,creer=false) {
  exiger(id===null||idValide(id),'Identifiant de rendu local invalide.');
  let d=racine;
  if(creer)fs.mkdirSync(d,{recursive:true,mode:0o700});
  for(const morceau of ['', 'locaux',...(id?[id]:[])]) {
    d=path.join(d,morceau);
    let s=fs.lstatSync(d,{throwIfNoEntry:false});
    if(!s&&!creer)return null;
    if(!s){fs.mkdirSync(d,{mode:0o700});s=fs.lstatSync(d);}
    exiger(s.isDirectory(),'Le dossier des effets locaux est invalide.');
  }
  return d;
}
function enleverCalcul(d,ok) {
  for(const nom of fs.readdirSync(d)) {
    if(!/^(?:(?:extrait|lecture)\.mp4|(?:depart|morceau|temoin)\.png|essai\.jpg|(?:forme|corrections)\.pgm|masque-\d{5}\.png|d_\d{5}\.webp)$/.test(nom)&&(nom!=='effet.mp4'||ok))continue;
    const f=path.join(d,nom);
    if(fs.lstatSync(f).isFile())fs.unlinkSync(f);
  }
  if(!ok&&!fs.readdirSync(d).length)fs.rmdirSync(d);
}
// Un rendu du MCP doit pouvoir être repris et corrigé à la main. Le reçu privé ne
// garde que les nombres, les formes et les identifiants validés dans cette recette.
function reglagesLocaux(c) {
  if(['copie','retour'].includes(c.effet))return null;
  const {objet,personne,style,zone,force,douceur,instant,fondu,ambiance,suivi,polygone,points,fond,temoin}=c;
  return {objet,personne,style,zone,force,douceur,instant,fondu,ambiance,suivi,polygone,points,fond,temoin,
    fond_initial:c.vide,finZone:suivi||['decor','effacer'].includes(c.effet)?null:c.finZone,
    corrections:c.corrections.map(({action,contour})=>({action,contour}))};
}
const ateliers=new WeakMap();
export function atelierLocal(ctx,file=ctx.file,racine=moteur()) {
  if(ateliers.has(ctx))return ateliers.get(ctx);
  const etats=new Map(),enCours=new Map();
  function lire(P,id,rappel=false) {
    const d=dossiers(racine,id);
    if(!d)return null;
    const f=path.join(d,'local.json');
    if(!simple(f)||fs.statSync(f).size>40000||!simple(path.join(d,'effet.mp4')))return null;
    const r=lireJson(f),s=r?.source,e=effetsLocaux.find(x=>x.id===r?.effet);
    if(!e||r.lieu!==lieu(P)||!/^M\d+$/.test(s?.media)||!Number.isFinite(s.debut)||!Number.isFinite(s.secondes)||
      !Number.isSafeInteger(r.date)||!sourceActuelle(P,s))return null;
    if(rappel==='source')return !['copie','recadrer'].includes(e.id)?s:null;
    if(rappel==='reglages') {
      if(!r.reglages||['copie','retour'].includes(e.id))return null;
      const base={media:s.media,debut:s.debut,secondes:s.secondes,effet:e.id};
      const valeurs=reglagesLocaux(choixLocal({...r.reglages,...base}));
      for(const id of [valeurs.temoin,valeurs.fond,valeurs.fond_initial])if(id)
        exiger(P.d.medias.some(m=>m.id===id&&['image','video'].includes(m.type)),'Un média nécessaire à cette reprise manque dans le projet.');
      return {...base,...valeurs};
    }
    if(rappel)return e.id==='copie'?s:null;
    return {id,etat:'fini',date:r.date,effet:e.id,nom:e.nom,progression:1,media:s.media,debut:s.debut,secondes:s.secondes,
      ...(r.reglages?{modifiable:true}:{}),...(e.id==='copie'?{integral:!!s.complet,protection:!!s.protection}: {})};
  }
  function fiche(P,id) {
    exiger(P && idValide(id),'Rouvre la vidéo du rendu local.');
    const t=etats.get(id);
    if(t&&t.lieu===lieu(P)&&t.fiche.etat!=='fini')return {...t.fiche};
    const r=lire(P,id);
    exiger(r,'Ce rendu local ou sa source ne sont plus disponibles.');
    return r;
  }
  function fichier(P,id) {
    exiger(fiche(P,id).etat==='fini','Attends la fin du calcul local.');
    return path.join(dossiers(racine,id),'effet.mp4');
  }
  function historique(P) {
    if(!P)return [];
    const d=dossiers(racine),ids=new Set([...etats.keys(),...(d?fs.readdirSync(d).filter(idValide):[])]);
    const liste=[];
    for(const id of ids)try{liste.push(fiche(P,id));}catch{/* autre film ou rendu incomplet */}
    return liste.sort((a,b)=>b.date-a.date).slice(0,30);
  }
  async function apercu(P,a,autorise=()=>true) {
    exiger(P&&ctx.P===P&&!enCours.size,'Vérifie le projet et attends la fin du calcul local en cours.');
    const id=randomUUID(),avant=revision(P),d=dossiers(racine,id,true);
    const arret=new AbortController(),delai=setTimeout(()=>arret.abort(),120000);
    const actuel=()=>ctx.P===P&&avant===revision(P)&&autorise()&&!arret.signal.aborted&&dossiers(racine,id)===d;
    enCours.set(id,arret);
    try {
      return await rendreEffetLocal(P,a,d,{imageSeule:true,actuel,signal:arret.signal});
    } finally {
      clearTimeout(delai);
      enCours.delete(id);
      try{if(dossiers(racine,id)===d)enleverCalcul(d,false);}catch{/* un fichier temporaire peut être encore ouvert */}
    }
  }
  function creer(P,a,autorise=()=>true) {
    exiger(P&&ctx.P===P&&!enCours.size,'Vérifie le projet et attends la fin du rendu local en cours.');
    exiger(typeof a.media==='string'&&/^M\d+$/.test(a.media)&&P.d.medias.some(x=>x.id===a.media&&x.type==='video')&&
      Number.isFinite(a.debut)&&a.debut>=0&&Number.isFinite(a.secondes)&&a.secondes>=.5&&a.secondes<=30,'Vérifie le rush et le passage de 0,5 à 30 s.');
    const c=choixLocal(a),id=randomUUID(),avant=revision(P),sur=()=>ctx.P===P&&avant===revision(P)&&autorise();
    const copie=c.effet==='retour'&&idValide(a.copie)?lire(P,a.copie,true):null;
    exiger(c.effet!=='retour'||copie,'Copie muette introuvable pour cette vidéo.');
    const d=dossiers(racine,id,true),signal=new AbortController();
    const r={id,etat:'calcul',date:Date.now(),progression:0,nom:c.nom,effet:c.effet,media:a.media,debut:a.debut,secondes:a.secondes};
    etats.set(id,{lieu:lieu(P),fiche:r});
    if(etats.size>60)etats.delete(etats.keys().next().value);
    enCours.set(id,signal);
    const actuel=()=>sur()&&!signal.signal.aborted&&dossiers(racine,id)===d;
    rendreEffetLocal(P,a,d,{actuel,copie,signal:signal.signal,prog:n=>{r.progression=Math.min(.99,Math.max(r.progression,n));}})
      .then(({source})=>{
        exiger(actuel(),'Le projet a changé pendant le calcul.');
        ecrireJson(path.join(d,'local.json'),{lieu:lieu(P),source,effet:c.effet,date:r.date,reglages:reglagesLocaux(c)});
        r.etat='fini';r.progression=1;
      }).catch(e=>{
        r.etat=signal.signal.aborted?'annule':'echec';
        r.erreur=signal.signal.aborted?'Calcul local arrêté.':e instanceof RefusHiggsfield?e.message:'Calcul local interrompu. Vérifie le média, les moteurs et la place disponible.';
      }).finally(()=>{
        enCours.delete(id);
        try{if(dossiers(racine,id)===d)enleverCalcul(d,r.etat==='fini');}catch{/* fichier provisoire encore tenu */}
      });
    return {...r};
  }
  function arreter(P,id) {
    exiger(fiche(P,id).etat==='calcul'&&enCours.has(id),'Aucun calcul en cours pour ce plan.');
    enCours.get(id).abort();
    return {ok:true};
  }
  async function importer(P,id,autorise=()=>true) {
    const r=fiche(P,id),chemin=fichier(P,id),avant=revision(P);
    const actuel=()=>ctx.P===P&&avant===revision(P)&&autorise()&&lire(P,id);
    exiger(actuel(),'Le film a changé.');
    exiger(r.effet!=='copie','Cette copie muette sert uniquement à préparer une retouche. Importe le résultat avec Retour.');
    const nom=r.nom+' · '+r.media+' · '+id.slice(0,6)+'.mp4';
    const m=await ajouterMedia(P,chemin,file,{nom,effet_local:r.effet},actuel);
    exiger(m&&ctx.P===P&&autorise(),'Import interrompu. Rouvre la vidéo du passage.');
    return {media:m.id,source:true};
  }
  function reglages(P,id) {
    exiger(fiche(P,id).modifiable,'Aucun réglage local à reprendre pour ce rendu.');
    const r=lire(P,id,'reglages');
    exiger(r,'Les réglages ne sont plus disponibles.');
    return r;
  }
  const api={creer,fiche,arreter,historique,importer,fichier,apercu,reglages,source:(P,id)=>lire(P,id,'source')};
  ateliers.set(ctx,api);
  return api;
}
