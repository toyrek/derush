// Une ligne par extrait, trois instants par ligne. On décode uniquement les
// passages confirmés. Les images et le son ne passent jamais par un site tiers.
import fs from 'node:fs';
import path from 'node:path';
import {FFMPEG, POLICE_GRAS, lancer, lireJson} from './outils.mjs';
import {cheminFiltre} from './couleurs.mjs';
import {fichierLecture} from './medias.mjs';
import {extraitsConfirmes,selectionPourMontage} from './derushage.mjs';

const FREQUENCE=16000, PAR_PAGE=6, SON_MAX=36;
const encours=new WeakSet();
const sec=s=>Math.round(s*1000)/1000;
const nombre=(n,min,max)=>{
  if (!Number.isInteger(n) || n<min || n>max) throw new Error('Choisis une page comprise dans la coupe.');
  return n;
};
const convertir=(args,signal,entree=null)=>lancer(FFMPEG,['-hide_banner','-v','error','-nostdin',...args],{signal,entree,dureeMax:10000});

// À l’intérieur du passage, pour éviter de montrer un mot ou un plan du rush d’à côté.
function instants(p) {
  const d=p.sortie-p.entree, marge=Math.min(.18,d*.20);
  return [p.entree+marge,p.entree+d/2,p.sortie-marge].map(sec);
}

async function extraire(f,t,fin,{largeur,hauteur},signal) {
  const filtre=`scale=${largeur}:${hauteur}:force_original_aspect_ratio=decrease,setsar=1,pad=${largeur}:${hauteur}:(ow-iw)/2:(oh-ih)/2:color=0x141519`;
  const {out}=await convertir(['-threads','1','-ss',String(t),'-protocol_whitelist','file','-i',f,
    '-map','0:v:0','-an','-sn','-t',String(fin-t),'-frames:v','1','-vf',filtre,
    '-pix_fmt','rgb24','-f','rawvideo','pipe:1'],signal);
  if (out.length!==largeur*hauteur*3) throw new Error('Image absente.');
  return out;
}

async function assembler(cases,lignes,{largeur,hauteur},signal) {
  const entree=Buffer.concat(cases);
  const textes=cases.map((_,k)=>{
    const l=lignes[Math.floor(k/3)], t=l.temps_source[k%3];
    // Ni titre ni texte dicté dans la commande FFmpeg.
    const repere=String(l.numero).padStart(2,'0')+'   '+l.media+'   '+(t===null?'image indisponible':t.toFixed(2).replace('.',',')+' s');
    return `drawtext=fontfile=${cheminFiltre(POLICE_GRAS)}:text='${repere}':fontsize=14:fontcolor=white:box=1:boxcolor=black@0.74:boxborderw=4:x=${largeur*(k%3)+9}:y=${hauteur*(1+Math.floor(k/3))-23}`;
  });
  const faire=async titres=>{
    const filtre=[`tile=3x${lignes.length}:nb_frames=${cases.length}:margin=0:padding=0`,...(titres?textes:[])].join(',');
    const {out}=await convertir(['-f','rawvideo','-pix_fmt','rgb24','-s',largeur+'x'+hauteur,
      '-i','pipe:0','-vf',filtre,'-frames:v','1','-q:v','4','-c:v','mjpeg','-f','image2pipe','pipe:1'],signal,entree);
    if(!out.length) throw new Error('Planche vide.');
    return {image:out,legendes:!!titres};
  };
  if (POLICE_GRAS) try { return await faire(true); } catch { signal.throwIfAborted(); }
  return faire(false);
}

function wav(pcm) {
  const entete=Buffer.alloc(44);
  entete.write('RIFF',0); entete.writeUInt32LE(pcm.length+36,4); entete.write('WAVEfmt ',8);
  entete.writeUInt32LE(16,16); entete.writeUInt16LE(1,20); entete.writeUInt16LE(1,22);
  entete.writeUInt32LE(FREQUENCE,24); entete.writeUInt32LE(FREQUENCE*2,28);
  entete.writeUInt16LE(2,32); entete.writeUInt16LE(16,34);
  entete.write('data',36); entete.writeUInt32LE(pcm.length,40);
  return Buffer.concat([entete,pcm]);
}

async function preleverSon(m,p,n,signal) {
  // Son du fichier d’origine, aux bornes de la phrase. La musique ajoutée au montage reste à part.
  const {out}=await convertir(['-threads','1','-ss',String(p.entree),'-protocol_whitelist','file','-i',m.chemin,
    '-map','0:a:0','-vn','-sn','-t',String(n/FREQUENCE),'-ac','1','-ar',String(FREQUENCE),'-f','s16le','pipe:1'],signal);
  return out.subarray(0,n*2);
}

/** Le son est facultatif. En lecture simple, seule la planche quitte ce module. */
export async function plancheCoupe(P,choix,{delai=35000,annule=()=>false}={}) {
  const extraits=extraitsConfirmes(P,choix);
  const debut=nombre(choix.debut ?? 0,0,extraits.length-1);
  const limite=nombre(choix.limite ?? PAR_PAGE,1,PAR_PAGE);
  const lot=extraits.slice(debut,debut+limite);
  if(encours.has(P)) throw new Error('Une planche est déjà en préparation pour ce projet.');
  encours.add(P);
  const signal=AbortSignal.timeout(delai);
  try {
    const portrait=lot.filter(p=>{const m=P.media(p.media);return m.hauteur>m.largeur;}).length>lot.length/2;
    const taille=portrait?{largeur:240,hauteur:320}:{largeur:384,hauteur:216};
    const lignes=[],cases=[],sons=[];
    let echantillons=0,imagesLues=0;
    for(const [j,p] of lot.entries()) {
      if(annule())throw new Error('Lecture interrompue.');
      signal.throwIfAborted();
      const m=P.media(p.media);
      if(!m)throw new Error('Relance le dérushage après la modification des rushes.');
      const ligne={numero:debut+j+1,reference:p.reference,media:p.media,entree:p.entree,sortie:p.sortie,temps_source:[]};
      const fichier=fichierLecture(P,m);
      const images=await Promise.all(instants(p).map(async t=>{
        try { return {t,image:await extraire(fichier,t,p.sortie,taille,signal)}; }
        catch {
          if(fichier!==m.chemin && !signal.aborted) {
            try {return {t,image:await extraire(m.chemin,t,p.sortie,taille,signal)};} catch { /* indiquer la case vide */ }
          }
          return {t:null,image:Buffer.alloc(taille.largeur*taille.hauteur*3,26)};
        }
      }));
      for(const {t,image} of images) {
        cases.push(image);
        ligne.temps_source.push(t);
        if(t!==null)imagesLues++;
      }
      if(choix.son===true) {
        const duree=Math.max(1,Math.floor((p.sortie-p.entree)*FREQUENCE));
        const place=SON_MAX*FREQUENCE-echantillons;
        if(!p.son || !m.audio) ligne.ecoute='muet';
        else if(place<=0)ligne.ecoute='limite';
        else {
          const s=await preleverSon(m,p,Math.min(place,duree),signal).catch(()=>null);
          if(!s?.length) ligne.ecoute='indisponible';
          else {
            const depart=echantillons;
            sons.push(s);
            echantillons+=s.length/2;
            ligne.ecoute={debut:sec(depart/FREQUENCE),fin:sec(echantillons/FREQUENCE),incomplete:s.length/2<duree-.025*FREQUENCE};
          }
        }
      }
      lignes.push(ligne);
    }
    signal.throwIfAborted();
    if(!imagesLues) throw new Error('Les images des rushes sont illisibles. Vérifie les fichiers ou leurs aperçus.');
    const {image,legendes}=await assembler(cases,lignes,taille,signal).catch(()=>{throw new Error('La planche n’a pas pu être assemblée. Essaie moins de plans.');});
    if(annule()) throw new Error('Lecture interrompue.');
    extraitsConfirmes(P,choix);
    const fin=debut+lignes.length;
    return {image,son:sons.length?wav(Buffer.concat(sons)):null,
      donnees:{debut,suivant:fin<extraits.length?fin:null,total:extraits.length,colonnes:3,case:taille,legendes,
        images_absentes:cases.length-imagesLues,lignes,...(choix.son===true?{son_s:sec(echantillons/FREQUENCE)}:{})}};
  } catch(e) {
    if(signal.aborted) throw new Error('La lecture des rushes prend trop de temps. Essaie avec moins de plans.');
    throw e;
  } finally { encours.delete(P); }
}

export async function voirPlanche(P,choix) {
  const {image,donnees}=await plancheCoupe(P,{...choix,son:false});
  return {...donnees,jpeg:image.toString('base64')};
}

const IMAGE='derush-extraits.jpg', SON='derush-extraits.wav', FICHE='passages.json';

// Quand le monteur reprend son dossier, ne pas laisser la sélection précédente,
// même si le nouveau lot est vide ou si le modèle choisi ne peut plus écouter.
export function retirerAnciensPassages(atelier) {
  const rep=path.join(atelier,'contexte');
  if (!fs.existsSync(rep)) return;
  if (!fs.lstatSync(rep).isDirectory()) throw new Error('Dossier de contexte inaccessible.');
  if (!fs.lstatSync(path.join(rep,FICHE),{throwIfNoEntry:false})?.isFile()) return;
  const fiche=lireJson(path.join(rep,FICHE));
  if (!Array.isArray(fiche?.premiere_coupe?.plans) || !fiche.bilan || !Array.isArray(fiche.reactions_a_ecouter)) return;
  const fichiers=[];
  if (fiche.apercu?.image===IMAGE) fichiers.push(IMAGE);
  if (fiche.apercu?.son===SON) fichiers.push(SON);
  fichiers.push(FICHE);
  for (const nom of fichiers) {
    const fichier=path.join(rep,nom);
    if (fs.lstatSync(fichier,{throwIfNoEntry:false})?.isFile()) fs.unlinkSync(fichier);
  }
}

/** Un seul aperçu léger, sur les sources autorisées du pack. Le JSON reste
 * utile même si le poste ne sait pas décoder une vidéo. */
export async function preparerPassages(P,atelier,{duree,ecoute,annule=()=>false}) {
  const sources=lireJson(path.join(atelier,'montage.json'))?.sources;
  const selection=await selectionPourMontage(P,sources,duree,{avecReference:true});
  if(!selection || annule() || P.d.sequence!==selection.sequence) return null;
  const {reference,...fiche}=selection;
  const rep=path.join(atelier,'contexte');
  fs.mkdirSync(rep,{recursive:true});
  if(!fs.lstatSync(rep).isDirectory()) throw new Error('Dossier de contexte inaccessible.');
  const existe=nom=>!!fs.lstatSync(path.join(rep,nom),{throwIfNoEntry:false});
  if (existe(FICHE)) return null;
  // Ne jamais écraser une pièce jointe homonyme. Si le disque se remplit,
  // retirer uniquement les fichiers créés ici pendant cette préparation.
  const nouveaux=[];
  function ecrire(nom,contenu) {
    const f=path.join(rep,nom), fd=fs.openSync(f,'wx');
    nouveaux.push(f);
    try {fs.writeFileSync(fd,contenu);} finally {fs.closeSync(fd);}
  }
  try {
    if(fiche.premiere_coupe.plans.length && !existe(IMAGE) && !existe(SON)) {
      const planche=await plancheCoupe(P,{reference,son:!!ecoute},{delai:12000,annule}).catch(()=>null);
      if(annule() || P.d.sequence!==fiche.sequence) return null;
      if(planche) {
        fiche.apercu={...planche.donnees,image:IMAGE,...(planche.son?{son:SON}:{})};
        ecrire(IMAGE,planche.image);
        if(planche.son) ecrire(SON,planche.son);
      }
    }
    ecrire(FICHE,JSON.stringify(fiche,null,2));
    return fiche;
  } catch(e) {
    for (const f of nouveaux) try { fs.unlinkSync(f); } catch { /* fichier déjà absent ou pris */ }
    throw e;
  }
}
