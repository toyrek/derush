// Une illustration demandée pour le film est un média à part entière.
// Les vidéos de référence de « Comme cette vidéo » restent à part.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {FFMPEG,FFPROBE,POLICE_GRAS,lancer,effacer} from './outils.mjs';
import {ajouterMedia,filtreSdr,sonder} from './medias.mjs';
import {cheminFiltre} from './couleurs.mjs';
import {adresseCredit,creditFilm} from './credits-film.mjs';
import {fichierLocal} from './cahier-realisation.mjs';
import {etatYtdlp,installerYtdlp,cheminYtdlp,argumentsYtdlp} from './lien-video.mjs';

const limite=500*1024*1024;
const pauseReseau=10*60*1000;
const agent={'User-Agent':'Derush (https://github.com/toyrek/derush; montage video)'};
const direct=new Set(['upload.wikimedia.org','videos.pexels.com','cdn.pixabay.com','images-assets.nasa.gov','assets.science.nasa.gov']);
const adresses=[
  ['www.youtube.com',/^\/watch$/],['vimeo.com',/^\/\d+\/?$/],['player.vimeo.com',/^\/video\/\d+\/?$/],
  ['www.dailymotion.com',/^\/video\/[a-z0-9]+\/?$/i],['dai.ly',/^\/[a-z0-9]+\/?$/i],
  ['www.tiktok.com',/^\/@[^/]+\/video\/\d+\/?$/],['vm.tiktok.com',/^\/[a-z0-9]+\/?$/i],['vt.tiktok.com',/^\/[a-z0-9]+\/?$/i],
  ['www.instagram.com',/^\/(?:reel|reels|tv|p)\/[\w-]+\/?$/],
];

export function adresseExtrait(s) {
  const net=adresseCredit(s);
  if(!net)throw Error('Indique le lien HTTPS public de la vidéo, sans compte ni clé.');
  const u=new URL(net);
  u.hash='';
  if (direct.has(u.hostname)&&/\.(?:webm|ogv|mp4|mov|m4v)$/i.test(u.pathname)&&!u.search) return {direct:true,url:u.href};
  if(['dailymotion.com','tiktok.com','instagram.com'].includes(u.hostname))u.hostname='www.'+u.hostname;
  if(adresses.some(([h,p])=>u.hostname===h&&p.test(u.pathname))&&
      (u.hostname!=='www.youtube.com'||/^\?v=[\w-]{11}$/.test(u.search))) {
    if(u.hostname!=='www.youtube.com')u.search='';
    return {direct:false,url:u.href};
  }
  throw Error('Choisis un lien de vidéo pris en charge ou importe ton fichier dans les médias. Tu peux toujours citer sa page d’origine.');
}

function sansHtml(s,n=160) {
  return typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"')
    .replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/gu,' ').trim().slice(0,n):'';
}
export async function chercherCommons(texte,{signal,appel=fetch}={}) {
  const sujet=sansHtml(texte,140).replace(/[|:]/g,' ').trim();
  if(!sujet)throw Error('Donne un mot ou un lieu à chercher sur Wikimedia Commons.');
  const q=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',
    gsrsearch:'filetype:video '+sujet,gsrnamespace:'6',gsrlimit:'4',prop:'imageinfo',
    iiprop:'url|extmetadata|size|mime'});
  const rep=await appel('https://commons.wikimedia.org/w/api.php?'+q,{headers:agent,redirect:'error',
    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)].filter(Boolean))});
  if(!rep.ok||!rep.body)throw Error('Wikimedia Commons ne répond pas pour le moment.');
  let n=0;
  const donnees=[];
  for await(const b of rep.body){
    n+=b.length;
    if(n>2000000)throw Error('Trop de résultats. Précise la recherche.');
    donnees.push(b);
  }
  const reponse=JSON.parse(Buffer.concat(donnees).toString());
  if(reponse.error)throw Error('La recherche Wikimedia est temporairement indisponible. Réessaie ou colle le lien direct d’une vidéo.');
  const pages=reponse.query?.pages;
  const liste=[];
  for(const p of (Array.isArray(pages)?pages:[])){
    const info=p?.imageinfo?.[0], e=info?.extmetadata;
    if(!info||!Number.isFinite(info.duration)||info.duration<=0||!(info.size>0&&info.size<=limite))continue;
    const url=adresseCredit(info.descriptionurl);
    if(!url.startsWith('https://commons.wikimedia.org/wiki/File:'))continue;
    let fichier;
    try{fichier=adresseExtrait(info.url).url;}catch{continue;}
    if(new URL(fichier).hostname!=='upload.wikimedia.org')continue;
    const licence=sansHtml(e?.LicenseShortName?.value,60);
    const conditions=adresseCredit(e?.LicenseUrl?.value);
    liste.push({auteur:sansHtml(e?.Artist?.value,100),titre:sansHtml(p.title,165).replace(/^File:/i,''),
      url,licence:[licence,conditions].filter(Boolean).join(' · '),fichier,duree:info.duration,taille:info.size});
  }
  return liste;
}

async function fichierDistant(lien,D,signal,prog) {
  const {direct,url}=adresseExtrait(lien);
  if(direct) {
    const arret=AbortSignal.any([signal,AbortSignal.timeout(pauseReseau)]);
    const rep=await fetch(url,{headers:agent,redirect:'error',signal:arret});
    const taille=Number(rep.headers.get('content-length'));
    if(!rep.ok||!rep.body||taille>limite){
      await rep.body?.cancel();
      throw Error(taille>limite?'La vidéo dépasse 500 Mo. Importe-la depuis ton disque.':'La vidéo est indisponible sur ce site.');
    }
    const fichier=path.join(D,'source'+path.extname(new URL(url).pathname).toLowerCase());
    let recus=0;
    const compter=new Transform({transform(bloc,_,suite){
      recus+=bloc.length;
      if(recus>limite)return suite(Error('Le téléchargement dépasse 500 Mo.'));
      if(taille>0)prog(.45*Math.min(1,recus/taille),'Téléchargement de la source');
      suite(null,bloc);
    }});
    await pipeline(Readable.fromWeb(rep.body),compter,fs.createWriteStream(fichier,{flags:'wx'}),{signal:arret});
    return fichier;
  }
  if(!etatYtdlp().ok){
    prog(.02,'Installation du téléchargeur vérifié');
    await installerYtdlp();
    signal.throwIfAborted();
  }
  const env={PATH:process.env.PATH??'',HOME:D,TMP:D,TEMP:D,LANG:'fr_FR.UTF-8'};
  prog(.12,'Téléchargement de la vidéo publique');
  try{
    await lancer(cheminYtdlp(),['--no-plugin-dirs','--playlist-items','1','--socket-timeout','25',
      ...argumentsYtdlp(url,'source.%(ext)s')],{cwd:D,env,signal,dureeMax:pauseReseau,silenceMax:3*60000});
  }catch{
    signal.throwIfAborted();
    throw Error('Téléchargement indisponible. Vérifie le lien et les conditions du site, ou utilise une copie autorisée dans les médias.');
  }
  const fichier=path.join(D,'source.mp4');
  const st=fs.lstatSync(fichier,{throwIfNoEntry:false});
  if(!st?.isFile()||st.size>limite)throw Error('Le téléchargement doit donner un seul MP4 de 500 Mo maximum.');
  return fichier;
}

// Pour les fichiers reçus du réseau, ni liste de lecture, ni protocole
// externe. Chaque chemin passé à FFmpeg est absolu.
const lecture=['-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,ogg,avi,mpegts,mpeg,mxf,asf,flv,dv,m4v'];
async function sonde(fichier,signal) {
  const r=await lancer(FFPROBE,['-v','error',...lecture,'-print_format','json','-show_format','-show_streams',fichier],{signal,dureeMax:30000});
  const j=JSON.parse(r.out.toString());
  const v=j.streams?.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  const duree=Number(v?.duration||j.format?.duration);
  if(!v||!(duree>0&&Number.isFinite(duree)))throw Error('Le fichier ne contient pas de vidéo lisible.');
  return {duree,hdr:['smpte2084','arib-std-b67'].includes(v.color_transfer)};
}

function ligneCourte(texte,largeur,taille) {
  // Garder le détail complet pour la description. Le cartouche reste lisible
  // même sur une image verticale et pour des titres de plusieurs lignes.
  let avance=0,r='';
  for(const c of texte) {
    avance+=taille*(/[il.,:; !'|]/.test(c)?.36:/[^\u0000-\u024f]|[MW@%]/u.test(c)?1.05:/[A-Z]/.test(c)?.79:.65);
    if(avance>largeur*.88-taille)return r.trimEnd()+'…';
    r+=c;
  }
  return r;
}
export async function fabriquerExtrait({fichier,dossier,source,debut,fin,sortie,muet=false,signal,prog=()=>{}}) {
  const credit=creditFilm(source);
  if(!credit)throw Error('Renseigne l’auteur, le titre et la page publique à citer.');
  if(!path.isAbsolute(fichier)||!fs.lstatSync(fichier).isFile())throw Error('Source vidéo absente.');
  if(![debut,fin].every(Number.isFinite)||debut<0||debut>=fin)throw Error('Indique le début et la fin de l’extrait dans la vidéo source.');
  const info=await sonde(fichier,signal);
  if(fin>info.duree+.001)throw Error('La fin demandée dépasse la durée de la source ('+info.duree.toFixed(2)+' s).');
  if(!POLICE_GRAS)throw Error('Aucune police disponible pour afficher la source.');
  const pair=(x)=>Math.max(2,Math.round(x/2)*2);
  const w=Number(sortie.largeur),h=Number(sortie.hauteur);
  if(!(w>=64&&w<=16384&&h>=64&&h<=16384))throw Error('Choisis un format pour le film.');
  const facteur=Math.min(1,4096/Math.max(w,h));
  const l=pair(w*facteur), hauteur=pair(h*facteur);
  const taille=Math.max(9,Math.round(Math.min(l,hauteur)*.031));
  const domaine=new URL(credit.url).hostname.replace(/^www\./,'');
  const titre=credit.titre.replace(/\.(?:mp4|webm|mov|m4v|ogv|avi|mkv)$/i,'');
  const texte=['Source · '+credit.auteur+' · '+domaine,titre].map(t=>ligneCourte(t,l,taille)).join('\n');
  fs.writeFileSync(path.join(dossier,'credit.txt'),texte,{flag:'wx'});
  const filtre=[
    await filtreSdr(info),
    'scale='+l+':'+hauteur+':force_original_aspect_ratio=decrease:force_divisible_by=2',
    'pad='+l+':'+hauteur+':(ow-iw)/2:(oh-ih)/2:black','setsar=1',
    'drawtext=fontfile='+cheminFiltre(POLICE_GRAS)+':textfile=credit.txt:expansion=none:fontsize='+taille+
      ':fontcolor=white:line_spacing='+Math.round(taille*.24)+':box=1:boxcolor=black@0.74:boxborderw='+Math.round(taille*.42)+
      ':x=w*0.055:y=h*0.944-th:fix_bounds=1',
    'format=yuv420p',
  ].filter(Boolean).join(',');
  const resultat=path.join(dossier,'extrait.mp4');
  const duree=fin-debut;
  let ancien=0;
  await lancer(FFMPEG,['-hide_banner','-nostdin','-v','error','-n','-progress','pipe:1','-ss',String(debut),
    ...lecture,'-i',fichier,'-t',String(duree),'-map','0:V:0',...(muet?['-an']:['-map','0:a:0?','-c:a','aac','-b:a','192k']),
    '-map_metadata','-1','-map_chapters','-1','-vf',filtre,'-c:v','libx264','-preset','veryfast','-crf','16','-movflags','+faststart',resultat],
    {signal,cwd:dossier,silenceMax:120000,surStdout:bloc=>{
      const t=Number(/out_time_us=(\d+)/.exec(bloc)?.[1])/1000000;
      if(t>ancien){ancien=t;prog(.48+.48*Math.min(1,t/duree),'Incrustation de la source');}
    }});
  const fait=await sonder(resultat,{videoCourte:true});
  if(fait.type!=='video'||Math.abs(fait.duree-duree)>Math.max(.15,2/(fait.fps||25)))throw Error('L’extrait ne couvre pas le passage demandé. Vérifie ses temps.');
  return {fichier:resultat,texte,duree:fait.duree};
}

export async function ajouterExtrait(P,a,{prog,signal,file,verifier}){
  const credit=creditFilm(a.source);
  if(!credit)throw Error('Indique un titre, un auteur et une page HTTPS publique pour cette illustration.');
  if(![a.debut,a.fin].every(Number.isFinite)||a.debut<0||a.fin<=a.debut) throw Error('Indique les temps de début et de fin de l’extrait.');
  const media=a.media?P.d.medias.find(m=>m.id===a.media&&/^M\d+$/.test(m.id)):null;
  if(a.media&&!media)throw Error('Média absent du projet.');
  const local=media?fichierLocal(media):null;
  const verifierAvant=()=>{
    signal.throwIfAborted();verifier();
    if(local&&(!P.d.medias.includes(media)||fichierLocal(media).signature!==local.signature))throw Error('Le média a changé depuis la demande.');
  };
  verifierAvant();
  const D=fs.mkdtempSync(path.join(os.tmpdir(),'derush-source-'));
  let copie=null;
  try {
    const fichier=local?.chemin??await fichierDistant(a.lien||credit.url,D,signal,prog);
    verifierAvant();
    prog(.48,'Préparation du crédit à l’écran');
    const extrait=await fabriquerExtrait({fichier,dossier:D,source:credit,debut:a.debut,fin:a.fin,muet:a.muet===true,sortie:P.d.sortie,signal,prog});
    verifierAvant();
    const cible=path.join(P.racine,'illustrations');
    if(!fs.existsSync(cible))fs.mkdirSync(cible);
    if(!fs.lstatSync(cible).isDirectory()||fs.realpathSync(cible)!==path.join(fs.realpathSync(P.racine),'illustrations'))throw Error('Le dossier des illustrations a été déplacé ou remplacé.');
    copie=path.join(cible,'extrait-'+randomUUID()+'.mp4');
    fs.copyFileSync(extrait.fichier,copie,fs.constants.COPYFILE_EXCL);
    const m=await ajouterMedia(P,copie,file,{nom:'Extrait · '+credit.titre+'.mp4',origine:'illustration',credit_video:credit,
      contexte_extrait:sansHtml(a.contexte,600),debut_source:a.debut,fin_source:a.fin},()=>{verifierAvant();return true;});
    if(!m)throw Error('La vidéo a changé. Recommence l’import.');
    return {id:m.id,nom:m.nom,duree:m.duree,texte:extrait.texte,source:credit};
  }finally{
    if(copie&&!P.d.medias.some(m=>m.chemin===copie)&&fs.lstatSync(path.dirname(copie),{throwIfNoEntry:false})?.isDirectory())fs.rmSync(copie,{force:true});
    await effacer(D);
  }
}
