// Les programmes ne lisent que les pixels du plan, dans un dossier de calcul neuf.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Readable} from 'node:stream';
import {FFMPEG,FFPROBE,lancer,effacer} from './outils.mjs';
import {verifierPlace} from './disque.mjs';
import {envSansSecrets} from './plateforme.mjs';
import {planchePlateau,colonnesPlanche,mesurerSonRendu} from './relecture-plateau.mjs';
import {empreinteFilm} from './rendu-plateau.mjs';
import {bruitage,frequenceAnime} from '../public/ponctuation-anime.js';
import {dossierAnime,programmeAnime,etatAnime,dessinPython} from './moteurs-anime.mjs';
import {largeur,hauteur,octets,durees,raisonInterdite} from '../public/poses-anime.js';

function atelier(){
  const place=verifierPlace(os.tmpdir());
  if(!place.ok)throw Error(place.texte);
  return fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'derush-anime-'));
}
export async function interpolerAnime(p,indice,prog,signal){
  const raison=raisonInterdite(p,indice);
  if(raison)throw Error(raison);
  if(!etatAnime().tooncrafter)throw Error('ToonCrafter n’est pas installé sur cet ordinateur.');
  const d=atelier();
  try{
    const {texte,graine,etapes,mouvement}=p;
    const sortie=path.join(d,'intervalles.rgb');
    fs.writeFileSync(path.join(d,'plan.json'),JSON.stringify({texte,graine,etapes,mouvement}),{flag:'wx'});
    for(const [k,n] of ['debut','fin'].entries())fs.writeFileSync(path.join(d,n+'.rgb'),p.dessins[indice+k].rvb,{flag:'wx'});
    prog(.02,'Chargement de ToonCrafter sur la carte graphique');
    let tampon='',mesure=null;
    const surStdout=b=>{
      const lignes=(tampon+b.toString()).split('\n');
      tampon=lignes.pop().slice(-150);
      for(const ligne of lignes){
        const m=ligne.match(/^ETAPE (\d+) (\d+)/);
        const fin=ligne.match(/^TERMINE (\d+(?:\.\d+)?) s (\d+) Mo/);
        if(fin)mesure={secondes:Number(fin[1]),memoire_mio:Number(fin[2])};
        if(m)prog(.16+.74*Number(m[1])/etapes,'ToonCrafter · étape '+m[1]+' sur '+etapes);
        if(ligne.startsWith('DECODAGE'))prog(.92,'Lecture des 14 intervalles');
      }
    };
    try{
      await lancer(programmeAnime('tooncrafter'),['-I','-u',dessinPython,d],{surStdout,signal,dureeMax:1200000,
        cwd:path.join(dossierAnime,'tooncrafter'),env:envSansSecrets()});
    }catch(e){
      signal?.throwIfAborted();
      if(/MEMOIRE_COURTE|out of memory/i.test(e.message))throw Error('Il reste trop peu de mémoire sur la carte. Libère au moins 7 Go et réessaie.');
      if(/CUDA_INDISPONIBLE/.test(e.message))throw Error('La carte NVIDIA ne répond pas. Vérifie le pilote et réessaie.');
      throw Error('ToonCrafter n’a pas fini ce plan. Les dessins sont conservés. '+e.message);
    }
    signal?.throwIfAborted();
    if(!fs.lstatSync(sortie,{throwIfNoEntry:false})?.isFile()||fs.statSync(sortie).size!==14*octets)
      throw Error('Il manque des dessins à la sortie du calcul.');
    const b=fs.readFileSync(sortie);
    const intervalles=Array.from({length:14},(_,i)=>b.subarray(i*octets,(i+1)*octets).toString('base64'));
    prog(1);
    return {intervalles,mesure};
  }finally{await effacer(d);}
}

// FFmpeg reçoit chaque pose pendant le nombre exact d’images prévu. Une coupe n’est jamais lissée.
function* suite(p,exposer){
  for(const d of p.dessins)for(let k=0;k<(exposer?d.duree:1);k++)yield d.rvb;
}
const pixels=p=>['-v','error','-nostdin','-f','rawvideo','-pixel_format','rgb24','-video_size',largeur+'x'+hauteur,
  '-framerate',String(p.fps),'-i','pipe:0','-an'];

export async function sortirDessins(p,d,signal){
  await lancer(FFMPEG,[...pixels(p),'-start_number','1','-c:v','png',path.join(d,'Dessin.%04d.png')],
    {entree:Readable.from(suite(p,false)),signal,dureeMax:60000});
}

export async function examinerAnime(fichier,p,signal){
  const {images}=durees(p.dessins);
  const {out}=await lancer(FFPROBE,['-v','error','-f','mov','-protocol_whitelist','file','-read_intervals','%+#2000','-select_streams','v:0','-show_entries',
    'stream=width,height,duration,codec_name,avg_frame_rate:frame=best_effort_timestamp_time','-of','json',fichier],
    {signal,dureeMax:120000});
  const {streams,frames}=JSON.parse(out),v=streams?.[0];
  const duree=images/p.fps;
  if(!v||v.codec_name!=='h264'||v.width!==p.largeur||v.height!==p.largeur*9/16||!Number.isFinite(Number(v.duration))||
      Math.abs(Number(v.duration)-duree)>.0001||frames?.length!==images||
      frames.some((x,i)=>!Number.isFinite(Number(x.best_effort_timestamp_time))||Math.abs(Number(x.best_effort_timestamp_time)-i/p.fps)>.0001))
    throw Error('Le fichier rendu ne respecte pas la taille ou le rythme des dessins. Il n’a pas été conservé.');
  return {images,duree,largeur:v.width,hauteur:v.height,fps:p.fps,anime4k:p.anime4k,octets:fs.statSync(fichier).size};
}

// Relire le MP4 déjà encodé. Chaque case renvoie à une image du film et à un dessin de la feuille.
export async function plancheAnime(fichier,p,signal){
  const {images,indice}=durees(p.dessins);
  const nombre=Math.min(9,images),colonnes=colonnesPlanche(nombre),lignes=Math.ceil(nombre/colonnes);
  const vues=Array.from({length:nombre},(_,k)=>{
    const image=Math.round(k*(images-1)/Math.max(1,nombre-1));
    return {image,dessin:indice(image)+1,seconde:image/p.fps};
  });
  const out=await planchePlateau(fichier,vues.map(x=>x.image),largeur,hauteur,signal);
  return {colonnes,lignes,vues,jpeg:out};
}

async function sonDuPlan(p,dossier,muet,fichier,signal){
  const piste=bruitage(p);
  if(!piste)return {};
  const son=path.join(dossier,'Ponctuation.wav');
  const brut=Buffer.alloc(piste.nombre*4);
  const amplitude=x=>Math.round(Math.max(-1,Math.min(1,x))*32767);
  for(let i=0;i<piste.nombre;i++){
    brut.writeInt16LE(amplitude(piste.gauche[i]),4*i);
    brut.writeInt16LE(amplitude(piste.droite[i]),4*i+2);
  }
  await lancer(FFMPEG,['-v','error','-f','s16le','-ar',String(frequenceAnime),'-ac','2','-i','pipe:0','-c:a','pcm_s16le',son],
    {signal,entree:brut,dureeMax:30000});
  await lancer(FFMPEG,['-v','error','-nostdin','-i',muet,'-i',son,'-map','0:v:0','-map','1:a:0','-c:v','copy',
    '-c:a','aac','-b:a','192k','-movflags','+faststart','-video_track_timescale','24000',fichier],{signal,dureeMax:60000});
  const {out}=await lancer(FFPROBE,['-v','error','-select_streams','a:0','-show_entries','stream=start_time,duration,sample_rate,channels','-of','json',fichier],
    {signal,dureeMax:30000});
  const a=JSON.parse(out).streams?.[0];
  if(a?.channels!==2||Number(a.start_time)!==0||Number(a.sample_rate)!==frequenceAnime||!Number.isFinite(Number(a.duration))||
      Math.abs(Number(a.duration)*frequenceAnime-piste.nombre)>48)throw Error('La durée du son ne correspond plus aux dessins.');
  const niveaux=await mesurerSonRendu(fichier,piste.nombre,signal);
  return {son,signatureSon:await empreinteFilm(son,signal),niveaux};
}

export async function rendreAnime(p,prog,signal){
  if(p.anime4k&&!etatAnime().anime4k)throw Error('Anime4K est absent. Choisis la finition classique ou installe le moteur.');
  const dossier=atelier(),fichier=path.join(dossier,'Film.mp4');
  try{
    prog(.05,'Préparation des poses');
    const muet=p.son==='silence'?fichier:path.join(dossier,'Muet.mp4');
    const source=p.anime4k?path.join(dossier,'source.mp4'):muet;
    // Une passe de 7,5× assombrit les ombres avec ce filtre. Rester à 3,75× dans les deux formats.
    // L’intermédiaire sans perte garde les couleurs des traits fins avant la réduction finale en 4:2:0.
    const w=p.anime4k?p.largeur*4/15:p.largeur;
    const echelle=`scale=${w}:${w*9/16}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=${p.anime4k?'yuv444p':'yuv420p'}`;
    const options=p.anime4k?['-qp','0','-preset','ultrafast']:['-crf','15','-preset','fast'];
    await lancer(FFMPEG,[...pixels(p),'-vf',echelle,'-c:v','libx264',...options,'-threads','4',
      '-video_track_timescale','24000','-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',
      '-movflags','+faststart',source],{signal,dureeMax:600000,entree:Readable.from(suite(p,true))});
    if(p.anime4k){
      prog(.32,'Anime4K · agrandissement du trait sur la carte graphique');
      const exe=programmeAnime('anime4k'),agrandi=path.join(dossier,'agrandi.mp4');
      await lancer(exe,['-i',source,'-o',agrandi,'-p','libplacebo','--libplacebo-shader','anime4k-v4-a+a','-w',String(p.largeur),
        '-h',String(p.largeur*9/16),'--no-progress','--pix-fmt','yuv420p','-c','libx264','--thread-count','4','-e','crf=14','-e','preset=fast'],
        {signal,env:envSansSecrets(),cwd:path.dirname(exe),dureeMax:900000});
      // Video2X peut décaler le premier horodatage d’une image. Remettre le début à zéro sans réencoder.
      await lancer(FFMPEG,['-v','error','-nostdin','-i',agrandi,'-map','0:v:0','-c','copy','-movflags','+faststart',
        '-video_track_timescale','24000',muet],{signal,dureeMax:120000});
      await effacer(source);
      await effacer(agrandi);
    }
    const son=await sonDuPlan(p,dossier,muet,fichier,signal);
    prog(.87,'Contrôle de la durée et de chaque image');
    const bilan=await examinerAnime(fichier,p,signal);
    prog(.94,'Préparation de la planche de relecture');
    const planche=await plancheAnime(fichier,p,signal);
    const signature=await empreinteFilm(fichier,signal);
    const muetSignature=muet===fichier?signature:await empreinteFilm(muet,signal);
    bilan.audio=!!son.son;
    if(son.niveaux)bilan.niveaux=son.niveaux;
    prog(1);
    return {fichier,dossier,bilan,signature,planche,notes:[],...son,prises:[{film:muet,signature:muetSignature}]};
  }catch(e){await effacer(dossier);throw e;}
}
