import fs from 'node:fs';
import path from 'node:path';
import {ffmpeg, ffmpegH264, ecrireJson} from './outils.mjs';
import {sonder, filtreSdr} from './medias.mjs';
import {fichierLivre} from './livraison.mjs';
import {creerDossierProjet} from './bibliotheque.mjs';
import {Projet} from './projet.mjs';
import {nouvelId} from './commun.mjs';
import {QUOTA_ATTEINT} from './quotas.mjs';
import {fichierSource, empreinteVlog} from './vlogs-reperage.mjs';
import * as publication from './publication.mjs';

export function preparerPlans(carnet,idee) {
  const sources=new Map(carnet.clips.map(c=>[c.id,c]));
  return idee.plans.map(p=>{
    const c=sources.get(p.rush);
    if(!c)throw new Error('Un passage manque. Actualise le dossier et redemande une proposition.');
    const fichier=fichierSource(carnet.source,c.rel), st=fs.statSync(fichier);
    if(empreinteVlog([c.rel,st.size,st.mtimeMs])!==c.id || !(p.de>=0 && p.a>p.de && p.a<=c.duree+.01))
      throw new Error('Un rush a changé. Actualise le dossier avant le montage.');
    return {fichier,de:p.de,a:p.a};
  });
}
export async function monterVlog(P,plans,{nom,titre,format,signal,progres=()=>{}}) {
  const dossier=path.join(P.racine,'vidéos');
  fs.mkdirSync(dossier,{recursive:true});
  if(fs.realpathSync(dossier)!==path.join(fs.realpathSync(P.racine),'vidéos')) throw new Error('Le dossier des vidéos a été déplacé.');
  const destination=path.join(dossier,nom);
  if(fs.existsSync(destination))return fichierLivre(P,nom);
  const tmp=fs.mkdtempSync(path.join(dossier,'.vlog-')), infos=new Map(), morceaux=[];
  const [largeur,hauteur]=format==='vertical'?[720,1280]:[1280,720];
  try {
    for(const plan of plans) {
      signal.throwIfAborted();
      if(!infos.has(plan.fichier)) infos.set(plan.fichier,await sonder(plan.fichier));
      const m=infos.get(plan.fichier);
      if(m.type!=='video')throw new Error('Ce passage ne contient aucune piste vidéo.');
      const duree=Math.max(.04,Math.min(m.duree,plan.a)-plan.de).toFixed(3);
      const sortie=String(morceaux.length).padStart(3,'0')+'.mp4';
      const source=['-ss',String(plan.de),'-i',plan.fichier];
      if(!m.audio)source.push('-f','lavfi','-i','anullsrc=r=48000:cl=stereo');
      const filtres=[await filtreSdr(m),'scale='+largeur+':'+hauteur+':force_original_aspect_ratio=decrease:force_divisible_by=2','pad='+largeur+':'+hauteur+':(ow-iw)/2:(oh-ih)/2','setsar=1','fps=30','format=yuv420p'].filter(Boolean).join(',');
      await ffmpegH264(enc=>['-y','-loglevel','error',...source,'-map','0:v:0','-map',m.audio?'0:a:0':'1:a:0','-t',duree,'-vf',filtres,'-af','aresample=48000,apad','-ac','2','-ar','48000',...enc,'-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-map_metadata','-1',path.join(tmp,sortie)],{crf:18,preset:'fast',largeur,hauteur});
      morceaux.push(sortie);progres(morceaux.length,plans.length);
    }
    signal.throwIfAborted();
    if(!morceaux.length)throw new Error('Choisis au moins un passage.');
    fs.writeFileSync(path.join(tmp,'plans.txt'),morceaux.map(n=>"file '"+n+"'").join('\n'));
    const film=path.join(tmp,'film.mp4');
    await ffmpeg(['-y','-loglevel','error','-f','concat','-safe','1','-i',path.join(tmp,'plans.txt'),'-c','copy','-movflags','+faststart',film]);
    signal.throwIfAborted();
    const meta=await sonder(film);
    ecrireJson(path.join(dossier,nom.replace(/\.mp4$/,'.json')),{origine:'vlog',titre,largeur,hauteur,duree:meta.duree});
    fs.renameSync(film,destination);
    return fichierLivre(P,nom);
  } finally {fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});}
}
/** Prépare la timeline avec les sources et les coupes de cette version. Les médias seront préparés à son ouverture. */
export async function copierMontageVlog(plans,{titre,format,espace},verifier) {
  const medias=new Map();
  for(const {fichier} of plans)if(!medias.has(fichier))medias.set(fichier,await sonder(fichier));
  verifier();
  const P=new Projet(creerDossierProjet(titre));
  for(const [chemin,info] of medias){
    const m={id:nouvelId(P.d,'M'),chemin,nom:path.basename(chemin),...info,ajoute_le:new Date().toISOString(),
      etat:'a reprendre',etapes:{},vignettes:null,analyse:null,transcription:null,erreur:null};
    P.d.medias.push(m);
    medias.set(chemin,m);
  }
  const montage=plans.map(p=>({id:nouvelId(P.d,'P'),type:'plan',media:medias.get(p.fichier).id,entree:p.de,sortie:p.a}));
  P.appliquer({titre,espace,sortie:{preset:format,auto:false,fps:30},montage});
  return P;
}

// Le téléphone et le carnet lisent la même note que la fenêtre « Avant de publier ».
export function revueReseaux(P,{video,revision,moteur,refaire=false},lancer=false,service=publication) {
  if(fichierLivre(P,video)!==revision) throw new Error('La vidéo a changé. Rouvre sa dernière version.');
  if(moteur && !['claude','codex','gemini','auto'].includes(moteur)) throw new Error('Choisis une IA du PC.');
  let e=service.etatAnalyse(P,video);
  const lance=lancer && (['rien','erreur'].includes(e.etat) || (refaire===true && e.etat==='fini'));
  if(lance){
    service.lancerAnalyse(P,video,{moteur:moteur==='auto'?null:moteur,qualite:'soigne',web:false,moteurImpose:!!moteur && moteur!=='auto'});
    e=service.etatAnalyse(P,video);
  }
  const r=e.resultat??e.precedent;
  const quota=e.etat==='erreur' && QUOTA_ATTEINT.test(e.erreur??'');
  const erreur=quota?'Cette IA a atteint son quota. Choisis une autre IA connectée ci-dessous pour noter ce même MP4, ou réessaie après la recharge.':
    /incomplète|réponse lisible/i.test(e.erreur??'')?'L’IA a renvoyé une analyse incomplète. Tu peux reprendre avec la même IA ou en choisir une autre.':
    'L’analyse a échoué. Vérifie l’IA dans Connexions, puis réessaie.';
  const reseaux=Object.entries(r?.reseaux??{}).filter(([,v])=>Number.isFinite(v?.note)).map(([id,v])=>({id,note:v.note,pourquoi:v.pourquoi}));
  return {etat:e.precedent && e.etat==='erreur'?'fini':e.etat,lance,revision,moteur:r?.moteur||e.nom_ia||null,score:r?.score??null,verdict:r?.verdict??'',priorites:r?.priorites?.map(x=>({titre:x.titre,demande:x.demande}))??[],
    reseaux,
    axes:r?.axes?.filter(x=>x.note!=null).map(x=>({nom:e.axes.find(a=>a.id===x.id)?.nom??x.id,note:x.note,conseil:x.conseil}))??[],
    quota,erreur:e.etat==='erreur'?erreur:null};
}
