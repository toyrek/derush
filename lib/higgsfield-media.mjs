// Les rushs ne quittent pas le poste. Seuls l’extrait vérifié et les photos choisies peuvent être envoyés.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {FFMPEG, lancer} from './outils.mjs';
import {sonder, filtreSdr} from './medias.mjs';
import {lutDe, filtreCube} from './couleurs.mjs';
import {exiger, photos, dureeEnvoi} from './higgsfield-reglages.mjs';
export {exiger, RefusHiggsfield} from './higgsfield-reglages.mjs';

const pair = n => Math.floor(n / 2) * 2;
const pairSup = n => 2 * Math.ceil(n / 2);
const entree = chemin => ['-protocol_whitelist','file','-threads','4','-i',chemin];
const neutre = ['-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1','-sn','-dn'];
const mp4 = ['-c:v','libx264','-threads','6','-preset','fast','-crf','13','-pix_fmt','yuv420p','-movflags','+faststart'];
const encoder = (dossier, args, flux=null,signal) => lancer(FFMPEG, ['-nostdin','-v','error','-n','-filter_threads','3','-filter_complex_threads','3',...args], {cwd:dossier,dureeMax:360000,entree:flux,signal});

function verifierFichier(fichier) {
  const stat = fs.lstatSync(fichier);
  exiger(stat.isFile() && stat.size > 0, 'Ce fichier de travail n’est plus disponible.');
  return createHash('sha256').update([fichier,stat.dev,stat.ino,stat.size,stat.mtimeMs,stat.ctimeMs].join('/')).digest('hex');
}
export function source(P, id, type) {
  exiger(typeof id==='string' && /^M\d+$/.test(id), 'Choisis un média du projet.');
  const m = P.d.medias.find(x => x.id === id && x.type === type);
  exiger(m && typeof m.chemin === 'string' && path.isAbsolute(m.chemin), 'Ce média est introuvable.');
  const chemin = fs.realpathSync(m.chemin);
  exiger(type === 'video' ? /\.(mov|mp4|m4v|mkv|webm)$/i.test(chemin) : /\.(jpeg|jpg|png|webp)$/i.test(chemin), 'Format de média non pris en charge.');
  // La même conversion Log que dans le lecteur Dérush, jamais une seconde correction au retour.
  const identifier=()=>{
    const original=verifierFichier(chemin);
    const lut=type==='video' && lutDe(m);
    if (!lut) {
      exiger(type!=='video' || m.couleur?.profil!=='lut','Le fichier de couleurs de la caméra est introuvable.');
      return {empreinte:original,filtre:''};
    }
    exiger(path.isAbsolute(lut) && /\.cube$/i.test(lut),'Fichier de couleurs invalide.');
    return {empreinte:createHash('sha256').update(original+verifierFichier(lut)).digest('hex'),filtre:filtreCube(lut)};
  };
  const {empreinte,filtre}=identifier();
  return {chemin,empreinte,filtre,valide:() => P.d.medias.includes(m) && chemin===fs.realpathSync(m.chemin) && empreinte===identifier().empreinte};
}
export function sourceActuelle(P,a) {
  try {return a.empreinte===source(P,a.media,'video').empreinte;} catch {return false;}
}
function rectangle(rect) {
  const {x,y,w,h} = rect ?? {};
  exiger([x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0 && x+w<=1.0000001 && y+h<=1.0000001 && w*h<=0.85,
    'Choisis une zone précise et laisse les visages en dehors du cadre.');
  return {x,y,w,h};
}
export function zoneLocale(zone, largeur, hauteur) {
  // On arrondit vers l’intérieur pour ne jamais dévoiler les pixels voisins.
  const {x,y,w,h} = rectangle(zone);
  const gauche=pairSup(x*largeur), haut=pairSup(y*hauteur);
  const l=pair((x+w)*largeur+1e-7)-gauche, h2=pair((y+h)*hauteur+1e-7)-haut;
  exiger(Math.min(l,h2)>=128 && Math.max(l,h2)/Math.min(l,h2)<=2.4, 'Choisis un cadre plus large ou moins allongé.');
  return {x:gauche,y:haut,w:l,h:h2};
}
function cadrage(a,info) {
  const {largeur:L,hauteur:H}=info;
  const debut=zoneLocale(a.zone,L,H), fin=a.finZone ? zoneLocale(a.finZone,L,H) : debut;
  const x=Math.min(debut.x,fin.x),y=Math.min(debut.y,fin.y);
  const w=Math.max(debut.x+debut.w,fin.x+fin.w)-x, h=Math.max(debut.y+debut.h,fin.y+fin.h)-y;
  exiger(w*h<=L*H*.85 && Math.max(w,h)<=Math.min(w,h)*2.4,'Le mouvement couvre trop d’image. Rapproche les deux cadres ou choisis un passage plus court.');
  const forme=a.forme ?? 'rectangle', fondu=a.fondu ?? 6;
  exiger(['ellipse','rectangle'].includes(forme) && Number.isFinite(fondu) && fondu>=0 && fondu<=30,'Raccord de masque invalide.');
  let protection=null;
  if (a.protection) {
    // Une zone protégée est également masquée dans la copie muette, avant tout redimensionnement.
    const r=rectangle(a.protection);
    const gauche=Math.max(x,pair(r.x*L)-4),haut=Math.max(y,pair(r.y*H)-4);
    const droite=Math.min(x+w,pairSup((r.x+r.w)*L)+4),bas=Math.min(y+h,pairSup((r.y+r.h)*H)+4);
    exiger(droite>gauche && bas>haut && (droite-gauche)*(bas-haut)<w*h,'La protection doit recouvrir une partie du cadre.');
    protection={x:gauche-x,y:haut-y,w:droite-gauche,h:bas-haut};
  }
  return {zone:{x,y,w,h},debut,fin,forme,fondu,protection};
}
function okCopie(f) {
  const etat=verifierFichier(f);
  exiger(fs.lstatSync(f).nlink===1 && fs.lstatSync(f).size<=80*1024**2,'Extrait trop volumineux. Raccourcis le passage ou réduis son cadre.');
  return ()=>fs.lstatSync(f).nlink===1 && etat===verifierFichier(f);
}

export async function preparerPhotos(P, a, dossier) {
  const fichiers=[],verifications=[];
  for (const id of photos(a)) {
    const photo=source(P,id,'image');
    const f=path.join(dossier,'reference-'+(fichiers.length+1)+'.jpg');
    await encoder(dossier,[...entree(photo.chemin),'-map','0:v:0','-an',...neutre,'-frames:v','1','-vf',
      "scale='min(2560,iw)':'min(2560,ih)':force_original_aspect_ratio=decrease,setsar=1",'-q:v','2',f]);
    fichiers.push(f); verifications.push(photo.valide,okCopie(f));
  }
  const valide=()=>verifications.every(fn=>fn());
  exiger(valide(),'Une photo a changé pendant la préparation.');
  return {fichiers,valide};
}

// Les reçus ne contiennent ni chemin, ni argument de commande. Pour reprendre après fermeture,
// on retrouve le média par son identifiant et on recalcule tout à partir du projet et de la sonde.
export async function retrouverExtrait(P,a,complet=false,maxSecondes=10) {
  const video=source(P,a.media,'video');
  exiger(!a.empreinte || a.empreinte===video.empreinte,'Le fichier source a changé depuis la préparation.');
  const info=await sonder(video.chemin);
  const {debut,secondes}=a;
  exiger(info.type==='video' && info.largeur%2===0 && info.hauteur%2===0,'Choisis une vidéo aux dimensions paires.');
  exiger(Number.isFinite(debut) && debut>=0 && Number.isFinite(secondes) && secondes>=.5 && secondes<=maxSecondes && debut+secondes<=info.duree+.0001,'Le passage dépasse la fin du rush.');
  const sdr=await filtreSdr(info);
  exiger(!info.hdr || sdr,'Cet extrait HDR demande FFmpeg avec le filtre zscale.');
  const conversion=[sdr,video.filtre].filter(Boolean).join(',');
  const couleur=conversion ? conversion+',format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709,' : '';
  const masque=complet ? {zone:{x:0,y:0,w:info.largeur,h:info.hauteur}} : cadrage(a,info);
  const rappel=complet ? {media:a.media,debut,secondes,empreinte:video.empreinte,complet:true} :
    {media:a.media,debut,secondes,empreinte:video.empreinte,zone:rectangle(a.zone),
    finZone:a.finZone ? rectangle(a.finZone) : null,protection:a.protection ? rectangle(a.protection) : null,forme:masque.forme,fondu:masque.fondu};
  const depart=['-ss',String(debut),...entree(video.chemin)];
  return {zone:masque.zone,masque,depart,secondes,envoi:dureeEnvoi(secondes),info,rappel,couleur,valide:video.valide};
}

export async function preparerExtrait(P,a,dossier,{dureeSource=false,signal}={}) {
  const complet=a.mode==='clip' && a.plan_complet===true;
  exiger(!complet || (!a.zone&&!a.finZone&&!a.protection),'Retire les cadres avant de travailler sur le plan entier.');
  const precise=dureeSource||a.acces==='studio';
  const e=await retrouverExtrait(P,a,complet,precise?30:10);
  if(precise)e.envoi=dureeEnvoi(e.secondes,'studio');
  const {x,y,w,h}=e.zone;
  // Genjutsu exige au moins 409 600 pixels. On agrandit la copie, jamais la zone transmise.
  const minimal=a.modele ? Math.sqrt(420000/(w*h)) : 0;
  const facteur=Math.max(minimal,Math.min(1,1920/Math.max(w,h),1080/Math.min(w,h)));
  const f=path.join(dossier,'extrait.mp4');
  const p=e.masque.protection;
  const protection=p ? ',drawbox=x='+p.x+':y='+p.y+':w='+p.w+':h='+p.h+':color=black:t=fill' : '';
  // Couper d’abord. Le changement de cadence ne doit jamais inclure les images du passage suivant.
  const vf='trim=duration='+e.secondes+',settb=AVTB,setpts=(PTS-STARTPTS)*'+(e.envoi/e.secondes)+','+e.couleur+
    'crop='+[w,h,x,y].join(':')+protection+',scale='+pair(w*facteur)+':'+pair(h*facteur)+':flags=lanczos,setsar=1,'+
    'fps=24,tpad=stop_mode=clone:stop_duration='+Math.max(.15,2*e.envoi/e.secondes/(e.info.fps || 24));
  await encoder(dossier,[...e.depart,'-map','0:v:0','-an',...neutre,'-vf',vf,'-frames:v',String(Math.round(e.envoi*24)),...mp4,f],null,signal);
  const controle=await sonder(f);
  exiger(!controle.audio && (precise?Math.abs(controle.duree-e.envoi)<.003:controle.duree===e.envoi),'La durée exacte de l’extrait muet n’a pas pu être vérifiée.');
  const controleFichier=okCopie(f);
  const refs=await preparerPhotos(P,a,dossier);
  const valide=()=>e.valide() && controleFichier() && refs.valide();
  exiger(valide(),'Le rush a changé pendant la préparation.');
  return {...e,fichiers:[f,...refs.fichiers],valide};
}

// Une photo de décor ne transporte ni données annexes ni adresse du fournisseur.
export async function normaliserPhoto(fichier,resultat,codec,cadre) {
  exiger(['mjpeg','png','webp'].includes(codec),'Format de photo non pris en charge.');
  await encoder(path.dirname(resultat),['-max_alloc','180000000','-f','image2','-pattern_type','none','-c:v',codec,
    '-max_pixels','20000000',...entree(fichier),'-map','0:v:0','-an',...neutre,'-frames:v','1','-q:v','2',resultat]);
  const info=await sonder(resultat),ratio=cadre==='16:9'?16/9:cadre==='9:16'?9/16:1;
  exiger(info.type==='image' && info.largeur*info.hauteur<=20000000 && Math.abs(info.largeur/info.hauteur/ratio-1)<.06,
    'Vérifie le format de la photo reçue.');
}

// Le cadre entier a sa propre voie. Un résultat n'y entre jamais par absence de zone.
export async function composerClip(dossier,e,resultat,modele,cadre,{retour,signal}={}) {
  const genere=retour??path.join(dossier,'generation.mp4'),recu=await sonder(genere);
  const ratio=modele==='reframe'?(cadre==='16:9'?16/9:cadre==='9:16'?9/16:1):e.info.largeur/e.info.hauteur;
  exiger(e.rappel.complet===true && e.valide() && recu.type==='video' && Math.abs(recu.duree-e.envoi)<.16 &&
    Math.abs(recu.largeur/recu.hauteur/ratio-1)<.06,'Le clip reçu ne correspond pas au passage choisi.');
  const fps=Math.min(120,Math.max(1,(modele==='fluidite-hf'?recu:e.info).fps||24));
  const vf='settb=AVTB,setpts=(PTS-STARTPTS)*'+(e.secondes/recu.duree)+',fps='+fps+',tpad=stop_mode=clone:stop_duration=0.25,setsar=1';
  await encoder(dossier,[...e.depart,...entree(genere),'-vf',vf,'-map','1:v:0','-map','0:a:0?',...neutre,
    '-t',String(e.secondes),...mp4,'-c:a','aac','-b:a','256k',resultat],null,signal);
  const controle=await sonder(resultat);
  exiger(e.valide()&&!!controle.audio===!!e.info.audio&&Math.abs(controle.duree-e.secondes)<.15,
    'La durée ou le son du rush ne correspond plus.');
}

// À l'arrêt, comparer le résultat à une image du rush en pleine définition plutôt qu'au proxy de lecture.
// L’image passe directement du décodeur à la fenêtre locale. Aucune copie sur disque.
export async function imageDuRush(P,rappel,instant) {
  exiger(Number.isFinite(instant) && instant>=0 && instant<rappel.secondes,'Image hors du passage.');
  const e=await retrouverExtrait(P,rappel,rappel.complet===true,30);
  const cadence=Math.max(1,Math.min(120,e.info.fps || 24));
  const debut=rappel.debut+Math.floor(instant*cadence+1e-6)/cadence;
  const filtre=e.couleur+"scale='min(3840,iw)':'min(3840,ih)':force_original_aspect_ratio=decrease:flags=lanczos,setsar=1";
  const {out}=await lancer(FFMPEG,['-nostdin','-v','error','-filter_threads','3','-ss',String(debut),...e.depart.slice(2),
    '-map','0:v:0','-an',...neutre,'-vf',filtre,'-frames:v','1','-c:v','mjpeg','-q:v','2','-threads','3',
    '-pix_fmt','yuvj444p','-f','image2pipe','pipe:1'],{dureeMax:45000});
  exiger(out.length>2 && out[0]===255 && out[1]===216 && e.valide(),'Image du rush indisponible.');
  return out;
}

export function reglagesRaccord(a={},fondu=6) {
  function valeur(k,min,max,defaut) {
    const n=a[k] ?? defaut;
    exiger(Number.isFinite(n) && n>=min && n<=max,'Réglage de raccord hors limites.');
    return n;
  }
  const points=a.points ?? [[0,0],[0,0],[0,0]];
  exiger(Array.isArray(points) && points.length===3 && points.every(p=>Array.isArray(p) && p.length===2 &&
    p.every(x=>Number.isInteger(x) && Math.abs(x)<=100)),'Positions de raccord incorrectes.');
  return {fondu:valeur('fondu',0,30,fondu),retrait:valeur('retrait',0,30,0),
    lumiere:valeur('lumiere',-20,20,0),saturation:valeur('saturation',50,150,100),force:valeur('force',1,100,100),points};
}

// Les décalages sont exprimés en millièmes du cadre. On les interpole sur les trois repères du geste.
function deplacements(points,zone) {
  return points.map(([x,y])=>[Math.round(x*zone.w/1000),Math.round(y*zone.h/1000)]);
}
function deplacerEffet(m,duree) {
  const max=Math.max(...m.decalages.flat().map(Math.abs));
  if (!max) return '';
  const bord=pairSup(max+2);
  const axe=i=>{
    const [a,b,c]=m.decalages.map(p=>p[i]);
    const k='(2*t/'+duree+')';
    return "'"+(bord-a)+'-('+ (b-a)+')*clip('+k+',0,1)-('+ (c-b)+')*clip('+k+"-1,0,1)'";
  };
  return 'format=yuv444p,pad=iw+'+2*bord+':ih+'+2*bord+':'+bord+':'+bord+',crop='+m.zone.w+':'+m.zone.h+':'+axe(0)+':'+axe(1)+':exact=1,';
}

// Masque local à deux positions. La transparence décroît à l’intérieur du bord.
// On alimente FFmpeg en niveaux de gris. Aucun masque ni chemin source n’est envoyé au service.
function imageMasque(m,t,L,H) {
  const b=Buffer.alloc(L*H);
  const a=prop=>m.debut[prop]+(m.fin[prop]-m.debut[prop])*t;
  const w=a('w')*(.5-m.retrait/100),h=a('h')*(.5-m.retrait/100),cx=a('x')-m.zone.x+a('w')/2,cy=a('y')-m.zone.y+a('h')/2;
  const douceur=Math.max(1,m.fondu*Math.min(w,h)/50), p=m.protection;
  const dx=m.zone.w/L,dy=m.zone.h/H, rond=m.forme==='ellipse';
  const glissement=i=>{
    const [p,q,r]=m.decalages.map(z=>z[i]);
    return p+(q-p)*Math.min(1,2*t)+(r-q)*Math.max(0,2*t-1);
  };
  const gx=glissement(0),gy=glissement(1);
  const l=Math.max(0,Math.floor((cx-w)/dx)), r=Math.min(L,Math.ceil((cx+w)/dx));
  const haut=Math.max(0,Math.floor((cy-h)/dy)),bas=Math.min(H,Math.ceil((cy+h)/dy));
  for (let j=haut;j<bas;j++) {
    const y=(j+.5)*dy, v=Math.abs(y-cy);
    const v2=(v/h)**2;
    for (let i=l;i<r;i++) {
      const x=(i+.5)*dx,u=Math.abs(x-cx);
      let distance=rond ? (1-Math.sqrt((u/w)**2+v2))*Math.min(w,h) : Math.min(w-u,h-v);
      if (m.bouge) distance=Math.min(distance,x-gx-2*dx,y-gy-2*dy,m.zone.w+gx-x-2*dx,m.zone.h+gy-y-2*dy);
      if (p) distance=Math.min(distance,Math.max(p.x-x,x-p.x-p.w,p.y-y,y-p.y-p.h)-2*Math.max(dx,dy));
      if (p && m.bouge) distance=Math.min(distance,Math.max(p.x+gx-x,x-p.x-gx-p.w,p.y+gy-y,y-p.y-gy-p.h)-2*Math.max(dx,dy));
      if (distance<=0) continue;
      const k=Math.min(1,distance/douceur);
      b[j*L+i]=Math.round(2.55*m.force*k*k*(3-2*k));
    }
  }
  return b;
}
function* masques(m,n,L,H) {
  const fixe=m.debut===m.fin && !m.bouge ? imageMasque(m,0,L,H) : null;
  for (let i=0;i<n;i++) yield fixe || imageMasque(m,i/Math.max(1,n-1),L,H);
}

export async function composerZone(dossier, extrait, resultat, reglage={},{retour,signal}={}) {
  const {zone:{x,y,w,h},depart,secondes,info,envoi,couleur}=extrait;
  const options=reglagesRaccord(reglage,extrait.masque.fondu);
  const decalages=deplacements(options.points,extrait.zone);
  const masque={...extrait.masque,...options,decalages,bouge:decalages.flat().some(Boolean)};
  exiger(extrait.valide(),'Le rush a changé. Aucun remplacement n’a été effectué.');
  const genere=retour??path.join(dossier,'generation.mp4');
  const recu=await sonder(genere);
  exiger(recu.type==='video' && Math.abs(recu.duree-envoi)<.16 && Math.abs((recu.largeur/recu.hauteur)/(w/h)-1)<.05,
    'Le format du résultat diffère trop de l’extrait. Le rush reste intact.');
  const fps=Math.max(1,Math.min(120,info.fps || 24));
  const cadence=/^\d+\/[1-9]\d*$/.test(info.fps_txt) && fps===info.fps ? info.fps_txt : String(fps);
  const n=Math.max(1,Math.ceil(secondes*fps));
  const facteur=Math.min(1,768/Math.max(w,h)),L=pair(w*facteur),H=pair(h*facteur);
  const raccord=deplacerEffet(masque,secondes)+(options.lumiere || options.saturation!==100 ?
    'eq=brightness='+(options.lumiere/100)+':saturation='+(options.saturation/100)+',' : '');
  const filtre=[
    '[0:v:0]setpts=PTS-STARTPTS,'+couleur+'format=yuv420p[base]',
    '[1:v:0]settb=AVTB,setpts=(PTS-STARTPTS)*'+(secondes/recu.duree)+',fps='+cadence+
      ',tpad=stop_mode=clone:stop_duration=0.15,scale='+w+':'+h+':flags=lanczos,setsar=1,'+raccord+'format=yuv420p[effet]',
    '[2:v:0]scale='+w+':'+h+':flags=bilinear,format=gray[masque]',
    '[effet][masque]alphamerge[retouche]',
    '[base][retouche]overlay='+x+':'+y+':format=yuv420[image]'
  ].join(';');
  const flux=Readable.from(masques(masque,n,L,H),{objectMode:false});
  await encoder(dossier,[...depart,...entree(genere),'-f','rawvideo','-pixel_format','gray','-video_size',L+'x'+H,'-framerate',cadence,'-i','pipe:0',
    '-filter_complex',filtre,'-map','[image]','-map','0:a:0?',...neutre,'-t',String(secondes),...mp4,'-c:a','aac','-b:a','256k',resultat],flux,signal);
  const final=await sonder(resultat);
  exiger(extrait.valide() && final.largeur===info.largeur && final.hauteur===info.hauteur && !!final.audio===!!info.audio && Math.abs(final.duree-secondes)<.15,
    'Vérifie le cadrage, le son ou la durée avant l’import.');
}
