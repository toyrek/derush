// Relire une exportation depuis son dossier, après transport ou en dehors de la fenêtre.
// Ne jamais exécuter une scène reçue. Le rendu facultatif utilise une copie locale reconstruite.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {FFMPEG,FFPROBE,lancer,effacer} from './outils.mjs';
import {envSansSecrets} from './plateforme.mjs';
import {dossierAnime,programmeAnime,etatAnime} from './moteurs-anime.mjs';
import {projetToonz,parentToonz,sceneToonz} from './scene-toonz.mjs';
import {verifierFeuille,limiteFeuille} from './feuille-anime.mjs';
import {examinerAnime,plancheAnime,sortirDessins} from './film-anime.mjs';
import {empreinteFilm} from './rendu-plateau.mjs';
import {largeur,hauteur,durees,rappelsDessin,limiteReglages} from '../public/poses-anime.js';
import {bruitage,frequenceAnime} from '../public/ponctuation-anime.js';

const attendre={dureeMax:240000};
const empreinte=b=>createHash('sha256').update(b).digest('hex');
function exiger(ok,texte){if(!ok)throw Error(texte);}
function fichiers(dossier){
  const racine=fs.realpathSync(path.resolve(dossier));
  const chemin=(nom,max)=>{
    const f=path.join(racine,nom),st=fs.lstatSync(f,{throwIfNoEntry:false});
    exiger(st?.isFile()&&fs.realpathSync(f)===f&&st.size>0&&st.size<=max,'Vérifie le fichier « '+nom+' ».');
    return f;
  };
  const texte=(nom,max=64000)=>fs.readFileSync(chemin(nom,max),'utf8');
  function json(nom,max){
    const t=texte(nom,max);
    try{return JSON.parse(t);}catch{throw Error('Le fichier « '+nom+' » est illisible.');}
  }
  return {racine,chemin,texte,json};
}

// L’ordre et les poses se vérifient en RVB, avant tout agrandissement du dessin.
async function verifierSerie(motif,attendus){
  const entree=Buffer.isBuffer(motif)?motif:null;
  const source=entree?['-f','image2pipe','-c:v','png','-i','pipe:0']:['-f','image2','-start_number','1','-i',motif];
  const {out}=await lancer(FFMPEG,['-v','error','-xerror','-nostdin',...source,
    '-frames:v',String(attendus.length+1),'-pix_fmt','rgb24','-f','framehash','-hash','sha256','pipe:1'],{entree,...attendre});
  const codes=out.toString().split(/\r?\n/).filter(s=>/^\d/.test(s)).map(s=>s.split(',').at(-1).trim());
  exiger(codes.length===attendus.length,'La série contient un nombre inattendu de dessins.');
  codes.forEach((v,i)=>exiger(v===attendus[i],'Le dessin ou la pose '+(i+1)+' diffère de la feuille.'));
}
async function verifierToonz(plan,scene,poses){
  exiger(etatAnime().opentoonz,'Le contrôle natif demande OpenToonz.');
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-relecture-'));
  try{
    const rep=path.join(d,'Controle'),images=path.join(rep,'images'),scenes=path.join(rep,'scenes');
    for(const dir of [images,scenes])fs.mkdirSync(dir,{recursive:true});
    await sortirDessins(plan,images);
    const fichier=path.join(scenes,'Dessin.tnz');
    fs.writeFileSync(fichier,scene,{flag:'wx'});
    fs.writeFileSync(path.join(scenes,'scenes.xml'),parentToonz,{flag:'wx'});
    fs.writeFileSync(path.join(rep,'Controle_otprj.xml'),projetToonz,{flag:'wx'});
    await lancer(programmeAnime('opentoonz'),[fichier,'-o',path.join(d,'Controle.png'),'-range','1',String(poses.length),
      '-nthreads','1','-TOONZROOT',path.join(dossierAnime,'opentoonz','donnees')],{cwd:d,env:envSansSecrets(),...attendre});
    await verifierSerie(path.join(d,'Controle.%04d.png'),poses);
  }finally{await effacer(d);}
}

// Mesurer chaque instant du MP4 contre le dessin attendu. Les poses tenues sont volontaires.
// Une moyenne sur des carrés de quatre pixels tolère l’encodage vidéo et la finition du trait.
function reduire(b){
  const petit=new Uint8Array(largeur*hauteur*3/16);
  for(let y=0,k=0;y<hauteur;y+=4)for(let x=0;x<largeur;x+=4)for(let c=0;c<3;c++){
    let somme=0;
    for(let i=y;i<y+4;i++)for(let j=x;j<x+4;j++)somme+=b[3*(i*largeur+j)+c];
    petit[k++]=Math.round(somme/16);
  }
  return petit;
}
async function mesurerEcart(film,p,temps){
  const dessins=p.dessins.map(x=>reduire(x.rvb)),taille=dessins[0].length;
  const {out}=await lancer(FFMPEG,['-v','error','-xerror','-nostdin','-f','mov','-i',film,'-an','-map','0:v:0',
    '-vf','scale=128:72:out_range=full:flags=area,format=rgb24','-fps_mode','passthrough',
    '-frames:v',String(temps.images+1),'-f','rawvideo','pipe:1'],attendre);
  exiger(out.length===temps.images*taille,'Le film décodé ne contient plus le nombre prévu d’images.');
  let pire=0,maximum=-1;
  for(let i=0;i<temps.images;i++){
    const dessin=dessins[temps.indice(i)];
    let somme=0;
    for(let j=0;j<taille;j++)somme+=Math.abs(dessin[j]-out[i*taille+j]);
    if(somme/taille>maximum){maximum=somme/taille;pire=i;}
  }
  return {image:pire,dessin:temps.indice(pire)+1,ecart:Math.round(maximum*100)/100};
}

// Vérifier la position de l’accent et comparer les deux canaux du film à la piste non compressée.
async function verifierPiste(chemin,film,repereSon,p,temps){
  const {out}=await lancer(FFPROBE,['-v','error','-f','mov','-select_streams','a','-show_entries',
    'stream=channels,sample_rate,codec_name,start_time,duration','-of','json',film],attendre);
  const pistes=JSON.parse(out).streams,son=bruitage(p);
  if(!son){
    exiger(!pistes.length&&repereSon===null,'La feuille prévoyait un film muet.');
    return null;
  }
  exiger(isDeepStrictEqual(repereSon,{dessin:p.accent+1,image:temps.debuts[p.accent],echantillon:son.point}),
    'Le repère du son ne correspond plus au dessin.');
  const a=pistes[0];
  exiger(pistes.length===1&&a.codec_name==='aac'&&Number(a.start_time)===0&&Number(a.sample_rate)===frequenceAnime&&a.channels===2&&
    Math.abs(Number(a.duration)*frequenceAnime-son.nombre)<=48,'Le format ou la durée du son a changé.');
  const piste=chemin('Ponctuation.wav',5000000);
  const decoder=async(f,format)=>(await lancer(FFMPEG,['-v','error','-xerror','-nostdin','-f',format,'-i',f,
    '-vn','-map','0:a:0','-ac','2','-ar',String(frequenceAnime),'-t','21','-f','s16le','pipe:1'],attendre)).out;
  const wav=await decoder(piste,'wav'),aac=await decoder(film,'mov');
  exiger(wav.length===son.nombre*4&&aac.length>=wav.length&&aac.length-wav.length<=4096,'Le son décodé a changé de durée.');
  const accords=[];
  for(const [canal,tableau] of [son.gauche,son.droite].entries()){
    let xy=0,xx=0,yy=0;
    for(let i=0;i<son.nombre;i++){
      const n=i*4+canal*2,x=wav.readInt16LE(n),y=aac.readInt16LE(n);
      exiger(Math.abs(x-Math.round(Math.max(-1,Math.min(1,tableau[i]))*32767))<=1,'Le son séparé ne correspond plus à la feuille.');
      xy+=x*y;xx+=x*x;yy+=y*y;
    }
    const accord=xy/Math.sqrt(xx*yy);
    exiger(accord>.7,'Le son du film ne suit plus la piste séparée. Vérifie le calage.');
    accords.push(Math.round(1000*accord)/1000);
  }
  return {echantillons:son.nombre,point:son.point,correlations:accords};
}

export async function verifierExportAnime(dossier,{opentoonz=false}={}){
  const {racine,chemin,texte,json}=fichiers(dossier);
  const copie=json('Plan.derush.json',limiteFeuille),feuille=json('Feuille.json',limiteReglages);
  exiger(copie?.format==='derush-dessin'&&copie.version===1&&feuille?.version===1,'Format de dessin inconnu.');
  const p=verifierFeuille(copie.plan),{dessins,...reglages}=p,temps=durees(dessins);
  exiger(isDeepStrictEqual(reglages,feuille.reglages)&&feuille.images===temps.images&&feuille.largeur===largeur&&
    feuille.hauteur===hauteur&&feuille.dessins?.length===dessins.length,'Les réglages des deux feuilles diffèrent.');
  const codes=[],poses=[],png=[];
  for(const [i,d] of dessins.entries()){
    const nom='Dessin.'+String(i+1).padStart(4,'0')+'.png';
    exiger(isDeepStrictEqual(feuille.dessins[i],{fichier:nom,debut:temps.debuts[i]+1,duree:d.duree,coupe:d.coupe,...rappelsDessin(d)}),
      'L’exposition du dessin '+(i+1)+' a changé.');
    const b=fs.readFileSync(chemin('images/'+nom,1000000));
    exiger(b.length>24&&b.readUInt32BE(0)===0x89504e47&&b.readUInt32BE(16)===largeur&&b.readUInt32BE(20)===hauteur,
      'Vérifie la taille de '+nom+'.');
    png.push(b);
    const code=empreinte(d.rvb);
    codes.push(code);
    for(let k=0;k<d.duree;k++)poses.push(code);
  }
  const projets=fs.readdirSync(racine).filter(f=>f.endsWith('_otprj.xml'));
  const scene=sceneToonz({largeur,hauteur,fps:p.fps,expositions:dessins.map(x=>x.duree)});
  exiger(projets.length===1&&texte(projets[0])===projetToonz&&texte('scenes/scenes.xml')===parentToonz&&texte('scenes/Dessin.tnz')===scene,
    'La scène diffère de l’export initial. Reprends les corrections dans Dérush avant un nouveau contrôle.');
  await verifierSerie(Buffer.concat(png),codes);
  if(opentoonz)await verifierToonz(p,scene,poses);
  const bilan={dessins:dessins.length,images:temps.images,fps:p.fps,opentoonz,film:null};
  if(feuille.rendu===null){
    exiger(!['Film.mp4','Relecture.json','Relecture.jpg','Ponctuation.wav'].some(f=>fs.existsSync(path.join(racine,f))),
      'Des pièces de rendu sont présentes sur une feuille sans film.');
    return bilan;
  }
  const r=json('Relecture.json',1024*1024),film=chemin('Film.mp4',2**31);
  exiger(r?.version===1&&r.film==='Film.mp4'&&r.premiereImage===0&&r.premierDessin===1&&
    r.sha256===await empreinteFilm(film)&&isDeepStrictEqual(r.controle,feuille.rendu),'Le film ou son compte rendu a changé.');
  const mesure=await examinerAnime(film,p);
  for(const [k,v] of Object.entries(mesure))exiger(r.controle[k]===v,'Le contrôle ne correspond plus au MP4.');
  const {jpeg,...planche}=await plancheAnime(film,p);
  exiger(isDeepStrictEqual(r.planche,planche),'Les instants de la planche ne correspondent plus au film.');
  const jointe=fs.readFileSync(chemin('Relecture.jpg',2000000));
  if(!jointe.equals(jpeg)){
    // Deux versions de FFmpeg peuvent produire des JPEG différents de la même vue.
    const miniature=async entree=>(await lancer(FFMPEG,['-v','error','-xerror','-f','mjpeg','-i','pipe:0',
      '-vf','scale=144:81:flags=area','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{entree,...attendre})).out;
    const a=await miniature(jpeg),b=await miniature(jointe);
    exiger(a.length===b.length&&a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)<3*a.length,'La planche ne correspond plus au film.');
  }
  exiger(Array.isArray(r.remarques)&&r.remarques.length<=temps.images&&r.remarques.every((m,k,l)=>
    Number.isInteger(m?.image)&&m.image>=0&&m.image<temps.images&&(!k||l[k-1].image<m.image)&&
    m.dessin===temps.indice(m.image)+1&&m.seconde===m.image/p.fps&&typeof m.texte==='string'&&m.texte.length<=320),
    'Une remarque renvoie à une image ou à un dessin incorrect.');
  const audio=await verifierPiste(chemin,film,r.repereSon,p,temps);
  exiger(!!audio===r.controle.audio&&(audio?audio.echantillons===r.controle.niveaux?.echantillons:!fs.existsSync(path.join(racine,'Ponctuation.wav'))),'Le compte rendu du son est incomplet.');
  const pire=await mesurerEcart(film,p,temps);
  return {...bilan,film:{...mesure,sha256:r.sha256,vues:planche.vues.length,remarques:r.remarques.length,audio,pire}};
}
