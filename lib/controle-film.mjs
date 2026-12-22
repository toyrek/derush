import fs from 'node:fs';
import path from 'node:path';
import {FFMPEG,lancer} from './outils.mjs';
import {sonder} from './medias.mjs';
import {arrondi} from './commun.mjs';
import {tempsFilm} from './credits-film.mjs';

// Parcours indépendant de l’IA. Les alertes donnent les temps à revoir,
// sans faire d’un silence, d’un plan fixe ou d’un fondu un défaut certain.
const bornes=(d,de,a)=>({de:arrondi(Math.max(0,de),3),a:arrondi(Math.min(d,a),3)});
function intervalles(d,instants){
  const zones=[{nom:'Ouverture',...bornes(d,0,30)}];
  const ajouter=(nom,t)=>{
    const b=bornes(d,t-3,t+3);
    if(!zones.some(x=>x.de<=b.de&&x.a>=b.a))zones.push({nom,...b});
  };
  for(const t of instants)ajouter('Raccord',t);
  // Garder des témoins dans les longs chapitres, même sans minutage.
  for(const k of [.25,.5,.75])ajouter('Parcours',k*d);
  if(d>30)zones.push({nom:'Conclusion',...bornes(d,d-20,d)});
  return zones.sort((a,b)=>a.de-b.de);
}
function alertes(message,de,fin){
  const releve=[];
  const relever=(re,nom)=>{
    for(const m of message.matchAll(re)){
      const t=arrondi(Math.max(0,Number(m[1]))+de,2);
      if(t<fin)releve.push({instant:t,motif:nom});
    }
  };
  relever(/black_start:([\d.]+)/g,'Noir de plus de 0,5 s');
  relever(/freeze_start:\s*(-?[\d.]+)/g,'Image stable plus de 2 s');
  relever(/silence_start:\s*(-?[\d.]+)/g,'Son très faible plus de 1 s');
  return releve.sort((a,b)=>a.instant-b.instant);
}
function dossierNeuf(sortie){
  const morceaux=[];
  let ici=path.resolve(sortie);
  while(!fs.existsSync(ici)){
    if(path.dirname(ici)===ici) throw Error('Le disque de destination est introuvable.');
    morceaux.unshift(path.basename(ici));
    ici=path.dirname(ici);
  }
  for(let d=ici;d!==path.dirname(d);d=path.dirname(d)){
    if(!fs.lstatSync(d).isDirectory())throw Error('Choisis un dossier ordinaire pour les planches du film.');
  }
  for(const nom of morceaux){
    ici=path.join(ici,nom);
    fs.mkdirSync(ici);
  }
  return fs.mkdtempSync(path.join(ici,'film-'));
}
export async function controlerFilm(video,sortie,{instants,parties=[],sansVoix=false,sansMouvement=false}={}){
  const info=await sonder(video,{videoCourte:true});
  const duree=info.duree;
  if(info.type!=='video'||!Number.isFinite(duree)||duree<.2)throw Error('Il faut une vidéo lisible pour vérifier les chapitres.');
  const fournis=instants!=null;
  const temps=fournis?instants.split(',').map(x=>x.trim()?Number(x):NaN):
    (Array.isArray(parties)?parties.slice(0,80):[]).map(x=>x?.debut).filter(x=>Number.isFinite(x)&&x>0&&x<duree);
  if(temps.length>80||temps.some(x=>!Number.isFinite(x)||x<0||x>=duree))throw Error('Donne jusqu’à 80 instants en secondes dans le film, séparés par des virgules.');
  const zones=intervalles(duree,temps);
  const dossier=dossierNeuf(sortie);
  const planches=[],points=[];
  for(const [i,z] of zones.entries()){
    const longueur=z.a-z.de;
    const son=!!info.audio&&!sansVoix;
    const filtre=['setpts=PTS-STARTPTS','scale=480:270:force_original_aspect_ratio=decrease','setsar=1','pad=480:270:(ow-iw)/2:(oh-ih)/2',
      'blackdetect=d=0.5:pic_th=0.98',sansMouvement?'':'freezedetect=n=-50dB:d=2',
      'fps='+(6/longueur).toFixed(9),'tile=3x2'].filter(Boolean).join(',');
    // La sortie passe en mémoire. FFmpeg ne choisit aucun chemin d’écriture.
    const {out,err}=await lancer(FFMPEG,['-hide_banner','-nostdin','-threads','2','-ss',String(z.de),'-t',String(longueur),'-i',video,
      '-map','0:V:0','-an','-vf',filtre,'-frames:v','1','-c:v','mjpeg','-q:v','3','-f','image2pipe','pipe:1',
      ...(son?['-map','0:a:0','-vn','-af','asetpts=PTS-STARTPTS,silencedetect=n=-42dB:d=1,volumedetect','-f','null','-']:[])],
      {silenceMax:120000});
    if(!out.length||out[0]!==255||out[1]!==216)throw Error('Impossible de relire la vidéo à '+tempsFilm(z.de)+'.');
    const fichier=path.join(dossier,String(i+1).padStart(2,'0')+'.jpg');
    fs.writeFileSync(fichier,out,{flag:'wx'});
    const max=/max_volume:\s*(-?[\d.]+)\s*dB/.exec(err);
    planches.push({...z,fichier,...(max?{maximum_dbfs:Number(max[1])}:{})});
    points.push(...alertes(err,z.de,z.a));
  }
  const a_regarder=[...new Set(points.map(x=>tempsFilm(x.instant)+' · '+x.motif))];
  if(!info.audio)a_regarder.push('Le film ne contient pas de piste son. Vérifie que le silence est voulu.');
  const limites=['Lecture par échantillons. Regarde aussi les textes, animations et crédits à leur taille réelle.'];
  if(temps.length&&!fournis)limites.push('Les raccords sont estimés d’après le conducteur. Donne leurs temps réels avec --instants.');
  if(!temps.length)limites.push('Aucun raccord fourni. Indique les temps réels des chapitres avec --instants.');
  if(sansVoix&&info.audio)limites.push('Son non mesuré.');
  return {ok:true,film:true,duree,largeur:info.largeur,hauteur:info.hauteur,son:!!info.audio,
    bilan:planches.length+(planches.length>1?' passages échantillonnés. ':' passage échantillonné. ')+
      (a_regarder.length?a_regarder.length+(a_regarder.length>1?' repères':' repère')+' à examiner.':'Aucun repère signalé.'),
    a_corriger:[],a_regarder,limites,second_regard:{planches,
      consigne:'Lis les six cases de gauche à droite puis ligne suivante. Contrôle la promesse, les changements de chapitre et la réponse finale. Vérifie dans le MP4 les temps signalés, les choix de rythme, les voix, les raccords et les sources. Corrige seulement les problèmes confirmés. Revois chaque correction.'}};
}
