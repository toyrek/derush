// Les observations intégrales restent dans le cache de perception. Le carnet garde des repères répartis sur tout le rush.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {etatPerception, fichiersDeTournage, indexerMedia} from './perception.mjs';
import {dateDuNom, lirePrise, resoudreDates} from './drive-medias.mjs';
import {ecrireJson, lireJson, lancer, renommer, effacer, FFMPEG} from './outils.mjs';
import {EXT_VIDEOS} from './commun.mjs';

export const empreinteVlog = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24);
/**
 * FFmpeg pour le carnet : coupé net quand la personne met en pause ou arrête (signal), et arrêté s'il ne dit plus rien
 * pendant `silenceMax` : un disque qui ne répond plus ne doit pas retenir le carnet pour toujours.
 */
export function ffmpegDuCarnet(args,{signal,silenceMax=120000}={}) {
  return lancer(FFMPEG,['-hide_banner','-nostats','-progress','pipe:1',...args],{signal,silenceMax,surStdout:()=>{}});
}
export function repartis(liste,n) {
  if (liste.length <= n) return liste;
  return Array.from({length:n},(_,i)=>liste[Math.round(i*(liste.length-1)/Math.max(1,n-1))]);
}

export function fichierSource(base,rel) {
  const fichier=fs.realpathSync(path.resolve(base,rel));
  const reste=path.relative(base,fichier);
  if (!reste || reste==='..' || reste.startsWith('..'+path.sep) || path.isAbsolute(reste) || !fs.statSync(fichier).isFile())
    throw new Error('Ce rush a quitté le dossier choisi.');
  return fichier;
}
// À côté des rushs, une caméra pose des fichiers qui n'en sont pas : la copie basse définition d'une GoPro (.lrv), une
// image animée (.gif). Un « .ts » est soit une vidéo (flux MPEG), soit un fichier de code : ses premiers octets le disent.
const FAUX_RUSHS=/\.(lrv|gif)$/i;
/** Un flux MPEG répète l'octet 0x47 tous les 188 octets ; un fichier de code ne le fait pas. */
async function estFluxMpeg(fichier) {
  let ouvert;
  try {
    ouvert=await fs.promises.open(fichier,'r');
    const {bytesRead,buffer}=await ouvert.read(Buffer.alloc(377),0,377,0);
    return bytesRead===377 && [0,188,376].every(position=>buffer[position]===0x47);
  } catch { return false; }
  finally { await ouvert?.close().catch(()=>{}); }
}
export async function estUnRush(fichier) {
  if(!EXT_VIDEOS.test(fichier) || FAUX_RUSHS.test(fichier))return false;
  return !/\.ts$/i.test(fichier) || estFluxMpeg(fichier);
}
async function inventaireVideos(base,exclure,annule){
  const inventaire=await fichiersDeTournage(base,{annule,exclure});
  if(inventaire.erreurs.some(e=>!e.chemin))throw Error('Le dossier de tournage est indisponible. Vérifie que le disque est branché.');
  const fichiers=[];
  for(const f of inventaire.medias)if(await estUnRush(f))fichiers.push(f);
  return {fichiers,illisibles:inventaire.erreurs.map(e=>e.chemin).sort()};
}
/**
 * L'empreinte du dossier : ses vidéos, et ses sous-dossiers restés illisibles. Un sous-dossier que le système refuse
 * d'ouvrir ne change donc pas l'empreinte d'une fois sur l'autre : la surveillance continue de voir les nouveaux rushs.
 */
const signatureDossier=(marques,illisibles)=>empreinteVlog(illisibles.length?[marques,illisibles]:marques);
/** La surveillance lit uniquement les noms, tailles et dates de modification. */
export async function signatureTournage(base,exclure,annule){
  const {fichiers,illisibles}=await inventaireVideos(base,exclure,annule);
  if(annule())return null;
  const marques=[];
  for(const f of fichiers){
    if(annule())return null;
    // Un fichier parti entre la liste et sa lecture ne compte pas, comme pendant le dérushage.
    const st=await fs.promises.stat(f).catch(()=>null);
    if(st)marques.push([path.relative(base,f),st.size,st.mtimeMs]);
  }
  return signatureDossier(marques,illisibles);
}
/** Une planche de huit images sur toute la durée du rush : ce que le conseiller regarde quand aucun modèle local ne l'a décrit. */
async function fabriquerPlanche(rush,duree,planche,signal) {
  fs.mkdirSync(path.dirname(planche),{recursive:true});
  const temp=planche+'.part.jpg';
  const cases='fps=8/'+Math.max(.05,duree)+':start_time=0,scale=240:160:force_original_aspect_ratio=decrease,pad=240:160:(ow-iw)/2:(oh-ih)/2,tile=4x2';
  try {
    await ffmpegDuCarnet(['-y','-loglevel','error','-i',rush,'-an','-vf',cases,'-frames:v','1',temp],{signal,silenceMax:60000});
    if (fs.existsSync(temp)) renommer(temp,planche);
  } finally { await effacer(temp); }
}
export async function repererVlogs({base,cache,exclure,double,annule,noter,signal,indexer=indexerMedia,perception=etatPerception}) {
  const etat=perception(), modeles=[];
  if (etat.autorise && etat.disponibles.length) {
    modeles.push(etat.disponibles.includes(etat.nom) ? etat.nom : etat.disponibles[0]);
    const second=['qwen','12b','e4b','personnel'].find(n=>n!==modeles[0] && etat.disponibles.includes(n));
    if (double && second) modeles.push(second);
  }
  const inventaire=await inventaireVideos(base,exclure,annule);
  const fichiers=inventaire.fichiers,marques=[];
  const erreurs=inventaire.illisibles.map(chemin=>({nom:path.basename(chemin),raison:'Dossier illisible.'}));
  const dates={}, clips=[];
  for (const [i,f] of fichiers.entries()) {
    if (annule()) break;
    const rel=path.relative(base,f), nom=path.basename(f);
    noter({faits:i,total:fichiers.length,courant:nom});
    try {
      const st=fs.statSync(fichierSource(base,rel)), id=empreinteVlog([rel,st.size,st.mtimeMs]);
      marques.push([rel,st.size,st.mtimeMs]);
      const memo=path.join(cache,'rushs',id+'.json');
      let fiche=lireJson(memo);
      if (fiche?.version!==2 || fiche.signature!==JSON.stringify(modeles) || fiche.avertissements?.length) {
        const prise=await lirePrise(f,'video');
        if (!(prise?.d>0)) throw new Error('Aucune durée de vidéo lisible.');
        const analyses=[], avertissements=[];
        for (const modele of modeles) {
          if (annule()) break;
          noter({faits:i,total:fichiers.length,courant:nom+' · '+modele});
          try {
            const suivre=(de,total)=>noter({faits:i,total:fichiers.length,courant:nom+' · '+modele+' · '+Math.floor(100*de/total)+' %'});
            const passages=await indexer(f,{nom:modele,annule,progres:suivre});
            if (passages.length) analyses.push({modele,total:passages.length,passages:passages.map(p=>({de:p.de,a:p.a,texte:String(p.texte).slice(0,1400)}))});
            else if (!annule()) avertissements.push(modele+' : aucun passage décrit.');
          } catch { avertissements.push(modele+' : lecture à reprendre.'); }
        }
        if (annule()) break;
        // Une planche de toute la durée donne aussi des images au conseiller quand le PC n’a aucun modèle local.
        const planche=path.join(cache,'rushs',id+'.jpg');
        if (!analyses.length && !fs.existsSync(planche)) {
          try { await fabriquerPlanche(f,prise.d,planche,signal); }
          catch { avertissements.push('La planche de repérage est indisponible.'); }
        }
        if (annule()) break;
        fiche={version:2,prise,analyses,avertissements,signature:JSON.stringify(modeles),planche:fs.existsSync(planche)};
        ecrireJson(memo,fiche);
      }
      const resume=fiche.analyses[0]?.passages[0]?.texte?.split('\n').find(x=>x.startsWith('Image')) ?? fiche.analyses[0]?.passages[0]?.texte ?? '';
      const entree={id,rel,nom,dossier:path.dirname(rel),taille:st.size,modifie:st.mtimeMs,nom_date:dateDuNom(nom),duree:fiche.prise.d,resume:resume.slice(0,320)};
      // Une lecture restée incomplète suit le rush : le carnet ne réécrit sa journée que le jour où elle progresse.
      if (fiche.avertissements.length) entree.avertissements=fiche.avertissements;
      dates[[rel,st.size,Math.round(st.mtimeMs)].join('\n')]=fiche.prise;
      clips.push(entree);
      erreurs.push(...fiche.avertissements.map(raison=>({nom,raison})));
    } catch(e) { erreurs.push({nom,raison:e.code ? 'Fichier indisponible.' : e.message}); }
  }
  if (annule()) return null;
  resoudreDates(clips,{cache:dates});
  clips.sort((a,b)=>a.date.instant-b.date.instant || a.rel.localeCompare(b.rel,'fr'));
  noter({faits:fichiers.length,total:fichiers.length,courant:''});
  return {clips,erreurs,modeles,total:fichiers.length,signature:signatureDossier(marques,inventaire.illisibles)};
}

export function reperesJour(cache,clips) {
  return clips.flatMap(c=>{
    const f=lireJson(path.join(cache,'rushs',c.id+'.json'));
    const [primaire,second]=f?.analyses ?? [];
    const n=Math.min(4,Math.max(1,Math.ceil(c.duree/8)));
    const liste=primaire?.passages?.length ? primaire.passages : Array.from({length:n},(_,i)=>{
      const de=i*c.duree/n; return {de,a:(i+1)*c.duree/n,texte:f?.planche ? 'Planche disponible' : 'Métadonnées seules'};
    });
    const contreLecture=new Map((second?.passages??[]).map(x=>[x.de,x]));
    return liste.map(r=>{
      const controle=contreLecture.get(r.de);
      return {id:c.id+'-'+Math.round(1000*r.de),rush:c.id,nom:c.nom,heure:c.date.heure?c.date.local.slice(11,16):null,date_source:c.date.source,lieu:c.date.gps,
        de:r.de,a:Math.min(c.duree,r.a),observation:r.texte,controle:controle?.texte ?? null,planche:!!f?.planche};
    }).filter(x=>x.a>x.de);
  });
}
