// Chaque plan est un travail indépendant. Un changement de musique, de brief
// ou d’ordre ne demande jamais de redessiner les images d’un autre plan.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {identiteProjet,empreinte} from './cahier-realisation.mjs';
import {FFMPEG,lancer,effacer,lireJson} from './outils.mjs';
import {dossierBibliotheques,DOSSIER_GABARITS,DOSSIER_POLICES,copierGabarit,rendreToile} from './toile.mjs';
import {modele,decoupage,dimensions,partitionPropre} from '../modeles/toiles/plateau/partition.js';
import {piecePlateau} from './plateau-objets.mjs';
import {composerSon} from './son-plateau.mjs';
import {reliefDisponible} from './viseur-plateau.mjs';
import {relirePlateau} from './relecture-plateau.mjs';

const cache=P=>path.join(DOSSIER_SUPPORT,'realisation','plans-plateau',identiteProjet(P));
const fichierNormal=f=>fs.lstatSync(f,{throwIfNoEntry:false})?.isFile();
export async function empreinteFilm(f,signal){
  if(!fichierNormal(f))throw Error('Le rendu a disparu. Relance le calcul.');
  const h=createHash('sha256');
  for await(const b of fs.createReadStream(f,{signal}))h.update(b);
  return h.digest('hex');
}
function versionImage(){
  const h=createHash('sha256').update('1');
  for(const nom of ['index.html','plateau.js','dessin.js','graphisme.js','relief.js','partition.js'])
    h.update(fs.readFileSync(path.join(DOSSIER_GABARITS,'plateau',nom)));
  for(const nom of ['geist-600','geist-900','geist-mono-500','anton-400','playfair-display-800'])
    h.update(fs.readFileSync(path.join(DOSSIER_POLICES,nom+'.woff2')));
  h.update(lireJson(path.join(dossierBibliotheques(),'three','package.json'))?.version??'');
  return h.digest('hex');
}
function mesuresPropres(m){
  if(!m||!['triangles','appels','points'].every(k=>Number.isSafeInteger(m[k])&&m[k]>=0)||
    (m.texte!==null&&!Number.isFinite(m.texte)))throw Error('Le dessin n’a pas rendu ses mesures.');
  const {triangles,points,appels,texte}=m;
  return {triangles,points,appels,texte:texte===null?null:Math.round(100*texte)/100};
}
async function reprendre(dossier,cle,destination,signal){
  const film=path.join(dossier,cle+'.mp4'),info=path.join(dossier,cle+'.json');
  try{
    if(!fichierNormal(film)||!fichierNormal(info))return null;
    const x=lireJson(info),mesures=mesuresPropres(x?.mesures);
    await fs.promises.copyFile(film,destination,fs.constants.COPYFILE_EXCL);
    if(await empreinteFilm(destination,signal)===x.signature)return {mesures,signature:x.signature};
  }catch{signal?.throwIfAborted();}
  await fs.promises.rm(destination,{force:true});
  return null;
}
async function garder(dossier,cle,film,trace){
  const tmp=path.join(dossier,randomUUID());
  try{
    fs.mkdirSync(dossier,{recursive:true});
    await fs.promises.copyFile(film,tmp+'.mp4',fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(tmp+'.json',JSON.stringify(trace),{flag:'wx'});
    fs.renameSync(tmp+'.mp4',path.join(dossier,cle+'.mp4'));
    fs.renameSync(tmp+'.json',path.join(dossier,cle+'.json'));
  }finally{
    for(const ext of ['.mp4','.json'])fs.rmSync(tmp+ext,{force:true});
  }
}

export function memoirePlateau(P,{vider=false,limiter=false}={}){
  const d=cache(P);
  if(!fs.lstatSync(d,{throwIfNoEntry:false})?.isDirectory())return {octets:0,plans:0};
  const films=fs.readdirSync(d).filter(n=>/^[a-f0-9]{64}\.mp4$/.test(n)).map(nom=>({
    f:path.join(d,nom),st:fs.lstatSync(path.join(d,nom),{throwIfNoEntry:false}),
  })).filter(x=>x.st?.isFile()).sort((a,b)=>b.st.mtimeMs-a.st.mtimeMs);
  let octets=0,plans=0;
  for(const {f,st} of films){
    if(vider||(limiter&&(plans>=128||octets+st.size>2e9))){
      fs.unlinkSync(f);
      const info=f.slice(0,-4)+'.json';
      if(fichierNormal(info))fs.unlinkSync(info);
    }else{plans++;octets+=st.size;}
  }
  return {octets,plans};
}

async function calculerPlan(P,{plan,largeur,hauteur,fps,images,graine,alpha,version,dossier,indice,signal,prog}){
  const element=piecePlateau(P,plan);
  const nom='plan-'+indice+(alpha?'.mov':'.mp4'),film=path.join(dossier,nom);
  const {son,niveauSon,...dessin}=plan;
  const cle=empreinte([version,dessin,largeur,hauteur,fps,images,graine]);
  const stock=cache(P);
  const reprise=!alpha&&await reprendre(stock,cle,film,signal);
  if(reprise)return {nom,film,images,...reprise,repris:true};
  if(modele(plan.scene).relief&&!reliefDisponible())throw Error('Pour les plans 3D, vérifie « Fabriquer la vidéo » dans Réglages.');
  const toile=path.join(dossier,'dessin-'+indice);
  copierGabarit('plateau',toile);
  fs.writeFileSync(path.join(toile,'plan.json'),JSON.stringify({plan,fps,graine,alpha}));
  if(element)fs.writeFileSync(path.join(toile,element.nom),element.octets);
  signal?.throwIfAborted();
  let mesures;
  const r=await rendreToile({page:path.join(toile,'index.html'),sortie:film,largeur,hauteur,fps,duree:plan.duree,
    a:images/fps,transparent:alpha,requete:'source=plan',
    prog:({image,total})=>{signal?.throwIfAborted();prog(image/total);},
    mesurer:async t=>{mesures=mesuresPropres(await t.evaluer('window.bilanPlateau'));},
  });
  signal?.throwIfAborted();
  if(r.images!==images||r.erreurs.length||r.manquants.length||r.refus.length)
    throw Error('Le dessin du plan '+(indice+1)+' est incomplet. '+(r.erreurs[0]??r.manquants[0]??'Vérifie le moteur de rendu.'));
  const signature=await empreinteFilm(film,signal);
  if(!alpha)try{await garder(stock,cle,film,{signature,mesures});}catch{/* Un cache plein ne doit pas faire perdre le plan. */}
  await effacer(toile);
  return {nom,film,images,signature,mesures,repris:false};
}
async function assembler(dossier,prises,son,fps,signal){
  const liste=path.join(dossier,'plans.ffconcat');
  const film=path.join(dossier,'film.mp4');
  const lignes=prises.flatMap(x=>['file '+x.nom,'duration '+(x.images/fps).toFixed(9)]);
  fs.writeFileSync(liste,lignes.join('\n')+'\n');
  await lancer(FFMPEG,['-v','error','-xerror','-f','concat','-safe','1','-i',liste,
    ...(son?['-i',son,'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','256k']:['-an']),
    '-c:v','copy','-movflags','+faststart','-video_track_timescale','48000',film],{signal,dureeMax:240000});
  return film;
}

export async function rendrePlateau(P,donnees,{mode='film',indice=0,signal,prog=()=>{}}={}){
  const originale=partitionPropre(donnees);
  const une=['essai','plan','alpha'].includes(mode);
  if(!une&&!['film','maquette'].includes(mode))throw Error('Choisis un type de rendu du studio.');
  if(une&&(!Number.isInteger(indice)||!originale.plans[indice]))throw Error('Choisis un plan de ce film.');
  const p=une?{...originale,plans:[originale.plans[indice]]}:originale;
  const alpha=mode==='alpha';
  if(alpha&&!modele(p.plans[0].scene).alpha)throw Error('Cette scène demande un fond plein.');
  const [largeur,hauteur]=dimensions(p,['essai','maquette'].includes(mode)?432:p.definition);
  const {fps,graine}=p;
  const coupe=decoupage(p),images=mode==='essai'?Math.min(3*fps,coupe.images):coupe.images;
  const version=versionImage(),dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-plateau-'));
  const prises=[];
  try{
    for(const x of coupe.prises){
      signal?.throwIfAborted();
      const n=Math.min(images,x.images);
      const detail=une?'Dessin du plan '+(indice+1):'Dessin du plan '+(x.i+1)+' sur '+coupe.prises.length;
      const avancer=u=>prog(.86*(x.debut+u*n)/images,detail);
      avancer(0);
      const prise=await calculerPlan(P,{plan:p.plans[x.i],largeur,hauteur,fps,images:n,graine,alpha,version,dossier,
        indice:x.i,signal,prog:avancer});
      prises.push(prise);avancer(1);
    }
    signal?.throwIfAborted();
    prog(.86,alpha?'Préparation du calque':'Assemblage des images et du son');
    const mix=alpha?null:composerSon(originale,{images,indice:une?indice:null});
    const son=mix?path.join(dossier,'mix.wav'):null;
    if(son)fs.writeFileSync(son,mix);
    const fichier=alpha?prises[0].film:await assembler(dossier,prises,son,fps,signal);
    prog(.9,alpha?'Vérification de la transparence':'Relecture du film');
    const {planche,accents,bilan}=await relirePlateau(fichier,p,{largeur,hauteur,images,alpha,son:!!son,
      mesures:prises.map(t=>t.mesures),signal,prog:u=>prog(.9+.095*u)});
    const signature=alpha?prises[0].signature:await empreinteFilm(fichier,signal);
    const signatureSon=son?await empreinteFilm(son,signal):null;
    signal?.throwIfAborted();
    try{memoirePlateau(P,{limiter:true});}catch{/* Le ménage peut attendre. */}
    prog(1);
    return {fichier,dossier,mode,indice:une?indice:null,prises,son,signature,signatureSon,
      bilan:{...bilan,reprises:prises.filter(x=>x.repris).length,plans:prises.length},planche,accents};
  }catch(e){
    await effacer(dossier);
    if(signal?.aborted)throw Error('Rendu arrêté. Les plans déjà calculés restent disponibles.');
    throw e;
  }
}
