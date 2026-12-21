// Relire le fichier livré, y compris les images entre les neuf vignettes.
// Une pause volontaire ou un fondu peut déclencher une invitation à regarder.
import fs from 'node:fs';
import {FFMPEG,FFPROBE,lancer} from './outils.mjs';
import {decoupage,modele} from '../modeles/toiles/plateau/partition.js';

export function neufInstants(images){
  return Array.from({length:9},(_,i)=>Math.round(i*(images-1)/8));
}
const arrondir=x=>Math.round(x*100)/100;
function verifier(test,quoi){
  if(!test)throw Error('Échec de la relecture du rendu. '+quoi);
}
const colonnesPour=n=>n===4?2:Math.min(3,n);
export async function planchePlateau(fichier,instants,largeur,hauteur,signal){
  const selection=instants.map(i=>'eq(n,'+i+')').join('+');
  const w=largeur>=hauteur?352:198,h=2*Math.round(w*hauteur/largeur/2);
  const colonnes=colonnesPour(instants.length),lignes=Math.ceil(instants.length/colonnes);
  // Laisser le filtre remplir la dernière ligne. Avec nb_frames égal au
  // nombre de vues, les cases restantes pouvaient apparaître vertes.
  const filtre="select='"+selection+"',scale="+w+":"+h+":flags=lanczos,tile="+colonnes+"x"+lignes+":color=0x161b23";
  const {out}=await lancer(FFMPEG,['-v','error','-xerror','-i',fichier,'-an','-vf',filtre,'-frames:v','1','-q:v','3','-c:v','mjpeg','-f','image2pipe','pipe:1'],{signal,dureeMax:240000});
  verifier(out.length>256,'La planche est incomplète.');
  return out;
}

async function lireSon(fichier,n,signal){
  let crete=0,somme=0,total=0,reste=null;
  await lancer(FFMPEG,['-v','error','-xerror','-i',fichier,'-vn','-map','0:a:0','-f','s16le','pipe:1'],{
    signal,dureeMax:120000,surStdout:b=>{
      if(reste)b=Buffer.concat([reste,b]);
      reste=b.length%2?b.subarray(-1):null;
      for(let i=0;i<b.length-1;i+=2){
        const x=b.readInt16LE(i)/32768;
        crete=Math.max(crete,Math.abs(x));somme+=x*x;total++;
      }
    },
  });
  // Un décodeur AAC complète parfois le dernier bloc de 1 024 échantillons.
  verifier(Math.abs(total/2-n)<=1024&&!reste,'Le son décodé n’a pas la longueur prévue.');
  const db=v=>arrondir(20*Math.log10(Math.max(v,1e-6)));
  return {echantillons:n,decodes:total/2,creteDb:db(crete),moyenneDb:db(Math.sqrt(somme/total))};
}

// Le banc de dessin utilise la même lecture du son décodé et la même disposition des vignettes.
export {lireSon as mesurerSonRendu,colonnesPour as colonnesPlanche};

export async function relirePlateau(fichier,p,{largeur,hauteur,images,alpha,son,mesures,signal,prog=()=>{}}){
  const {fps}=p;
  const {out}=await lancer(FFPROBE,['-v','error','-show_entries','stream=codec_type,codec_name,start_time,width,height,pix_fmt,duration,channels,sample_rate,nb_frames','-of','json',fichier],{signal,dureeMax:30000});
  const pistes=JSON.parse(out).streams;
  const v=pistes.find(s=>s.codec_type==='video'),a=pistes.find(s=>s.codec_type==='audio');
  const duree=images/fps,echantillons=Math.round(48000*duree);
  verifier(v?.width===largeur&&v.height===hauteur&&Number(v.nb_frames)===images,'Le nombre d’images ou le format a changé.');
  verifier(Math.abs(Number(v.duration)-duree)<.002&&Math.abs(Number(v.start_time))<.002,'La vidéo ne part pas de zéro ou finit trop tôt.');
  verifier(alpha?v.codec_name==='prores'&&v.pix_fmt.startsWith('yuva'):v.codec_name==='h264','Le codec ou le canal de transparence manque.');
  verifier(son?a?.channels===2&&Number(a.sample_rate)===48000&&Math.abs(Number(a.start_time))<.002&&Math.abs(Number(a.duration)-duree)<.002:!a,
    'Le son stéréo et l’image ne couvrent pas les mêmes instants.');
  const audio=son?await lireSon(fichier,echantillons,signal):null;
  const {prises}=decoupage(p);
  const remarques=[];
  function noter(image,raison,geste){
    if(image<images&&remarques.length<30){
      const i=prises.findIndex(x=>image>=x.debut&&image<x.fin);
      remarques.push({image,plan:i+1,raison,geste});
    }
  }
  if(audio?.creteDb>=-.2)noter(0,'La crête audio est proche du maximum.','Écoute les impacts forts au casque.');
  for(const x of prises){
    const l=p.plans[x.i],m=mesures[x.i];
    if(l.duree<2&&(l.titre||l.sousTitre||l.lignes.length))noter(x.debut,'Moins de deux secondes pour lire ce plan.','Essaie une durée plus longue ou un texte plus court.');
    if(m?.texte!=null&&m.texte<9.5)noter(x.debut,'Le plus petit texte ferait '+arrondir(m.texte)+' px sur 390 px de large.','Raccourcis la ligne ou essaie le format vertical.');
    if(m?.triangles>200000||m?.appels>120)noter(x.debut,'Scène 3D chargée.','Essaie le dessin allégé ou une maquette plus simple.');
  }

  const coupes=new Set(prises.map(x=>x.debut));
  let precedent=null,compte=0,dates=0,erreurHorloge=false,fragment='';
  let sombre=0,immobile=0,min=255,max=0;
  const pixels=96*54;
  let reste=Buffer.alloc(0);
  function examiner(b){
    let somme=0,difference=0;
    for(let i=0;i<pixels;i++){
      const n=b[i];
      somme+=n;
      if(precedent)difference+=Math.abs(n-precedent[i]);
    }
    const moyenne=somme/pixels;
    min=Math.min(min,moyenne);max=Math.max(max,moyenne);
    const ecart=difference/pixels,coupe=coupes.has(compte);
    if(!alpha){
      sombre=moyenne<3?(coupe?1:sombre+1):0;
      if(sombre===Math.ceil(fps*.3))noter(compte-sombre+1,'Passage presque noir.','Vérifie la lumière ou le fondu.');
      if(!coupe&&ecart>66)noter(compte,'Changement de lumière marqué.','Vérifie si cet éclat est voulu.');
      immobile=!coupe&&ecart<.065?immobile+1:0;
      const i=prises.findIndex(x=>compte<x.fin);
      if(immobile===fps&&modele(p.plans[i]?.scene)?.relief)noter(compte-fps,'Mouvement presque arrêté pendant une seconde.','Relis la caméra et le ralenti à vitesse normale.');
    }
    precedent=b;
    compte++;
    if(compte%fps===0)prog(.16+.65*compte/images);
  }
  // showinfo donne les dates avant tout rééchantillonnage. Les octets sortent
  // dans le même ordre, sans duplication des images qui viendrait masquer un trou.
  const filtre=(alpha?'alphaextract,':'')+'scale=96:54:flags=area,format=gray,showinfo';
  await lancer(FFMPEG,['-v','info','-nostats','-xerror','-i',fichier,'-an','-vf',filtre,'-fps_mode','passthrough','-pix_fmt','gray','-f','rawvideo','pipe:1'],{
    signal,dureeMax:480000,surStdout:b=>{
      const suite=reste.length?Buffer.concat([reste,b]):b;
      let i=0;
      for(;i+pixels<=suite.length;i+=pixels)examiner(suite.subarray(i,i+pixels));
      reste=suite.subarray(i);
    },
    surStderr:texte=>{
      const lignes=(fragment+texte).split(/\r?\n/);
      fragment=lignes.pop().slice(-1024);
      for(const ligne of lignes){
        const r=/\bn:\s*(\d+)\s+pts:\s*\S+\s+pts_time:\s*(\S+)/.exec(ligne);
        if(!r)continue;
        if(+r[1]!==dates||!Number.isFinite(+r[2])||Math.abs(+r[2]-dates/fps)>.001)erreurHorloge=true;
        dates++;
      }
    },
  });
  verifier(compte===images&&dates===images&&!erreurHorloge&&!reste.length,'Il manque une image ou un horodatage régulier.');
  if(alpha)verifier(min<254&&max>.05,'La transparence est absente ou le dessin est vide.');
  if(!alpha)verifier(max>2,'La vidéo est entièrement noire.');
  prog(.84);
  const instants=neufInstants(images);
  const planche=await planchePlateau(fichier,instants,largeur,hauteur,signal);
  prog(.93);
  const forts=prises.map(x=>x.accent).filter(n=>n<images);
  const accents=forts.length>1?await planchePlateau(fichier,forts,largeur,hauteur,signal):null;
  prog(1);
  remarques.sort((a,b)=>a.image-b.image);
  return {planche,accents,bilan:{images,dates,fps,duree,largeur,hauteur,codec:v.codec_name,octets:fs.statSync(fichier).size,
    alpha,audio,instants,mesures,remarques,colonnesAccents:colonnesPour(forts.length),plage:[arrondir(min),arrondir(max)],
    reperes:prises.filter(x=>x.accent<images).map(({i,accent,echantillon,son})=>({plan:i+1,image:accent,echantillon,son}))}};
}
