// Les observations intégrales restent dans le cache de perception. Le carnet garde des repères répartis sur tout le rush.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {etatPerception, fichiersDeTournage, indexerMedia} from './perception.mjs';
import {dateDuNom, lirePrise, resoudreDates} from './drive-medias.mjs';
import {ecrireJson, lireJson, ffmpeg} from './outils.mjs';
import {EXT_VIDEOS} from './commun.mjs';

export const empreinteVlog = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,24);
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
async function inventaireVideos(base,exclure,annule){
  const inventaire=await fichiersDeTournage(base,{annule,exclure});
  if(inventaire.erreurs.some(e=>!e.chemin))throw Error('Le dossier de tournage est indisponible. Vérifie que le disque est branché.');
  return {fichiers:inventaire.medias.filter(f=>EXT_VIDEOS.test(f)),erreurs:inventaire.erreurs};
}
/** La surveillance lit uniquement les noms, tailles et dates de modification. */
export async function signatureTournage(base,exclure,annule){
  const {fichiers,erreurs}=await inventaireVideos(base,exclure,annule);
  if(erreurs.length || annule())return null;
  const marques=[];
  for(const f of fichiers){
    if(annule())return null;
    const st=await fs.promises.stat(f);
    marques.push([path.relative(base,f),st.size,st.mtimeMs]);
  }
  return empreinteVlog(marques);
}
export async function repererVlogs({base,cache,exclure,double,annule,noter,indexer=indexerMedia,perception=etatPerception}) {
  const etat=perception(), modeles=[];
  if (etat.autorise && etat.disponibles.length) {
    modeles.push(etat.disponibles.includes(etat.nom) ? etat.nom : etat.disponibles[0]);
    const second=['qwen','12b','e4b','personnel'].find(n=>n!==modeles[0] && etat.disponibles.includes(n));
    if (double && second) modeles.push(second);
  }
  const inventaire=await inventaireVideos(base,exclure,annule);
  const fichiers=inventaire.fichiers,marques=[];
  const erreurs=inventaire.erreurs.map(e=>({nom:path.basename(e.chemin),raison:'Dossier illisible.'}));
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
            const passages=await indexer(f,{nom:modele,annule,progres:(de,total)=>noter({faits:i,total:fichiers.length,courant:nom+' · '+modele+' · '+Math.floor(100*de/total)+' %'})});
            if (passages.length) analyses.push({modele,total:passages.length,passages:passages.map(p=>({de:p.de,a:p.a,texte:String(p.texte).slice(0,1400)}))});
            else if (!annule()) avertissements.push(modele+' : aucun passage décrit.');
          } catch { avertissements.push(modele+' : lecture à reprendre.'); }
        }
        if (annule()) break;
        // Une planche de toute la durée donne aussi des images au conseiller quand le PC n’a aucun modèle local.
        const planche=path.join(cache,'rushs',id+'.jpg');
        if (!analyses.length && !fs.existsSync(planche)) {
          fs.mkdirSync(path.dirname(planche),{recursive:true});
          const temp=planche+'.part.jpg';
          try {
            await ffmpeg(['-y','-loglevel','error','-i',f,'-an','-vf','fps=8/'+Math.max(.05,prise.d)+':start_time=0,scale=240:160:force_original_aspect_ratio=decrease,pad=240:160:(ow-iw)/2:(oh-ih)/2,tile=4x2','-frames:v','1',temp]);
            if (fs.existsSync(temp)) fs.renameSync(temp,planche);
          } catch { avertissements.push('La planche de repérage est indisponible.'); }
          finally { fs.rmSync(temp,{force:true}); }
        }
        if (annule()) break;
        fiche={version:2,prise,analyses,avertissements,signature:JSON.stringify(modeles),planche:fs.existsSync(planche)};
        ecrireJson(memo,fiche);
      }
      const resume=fiche.analyses[0]?.passages[0]?.texte?.split('\n').find(x=>x.startsWith('Image')) ?? fiche.analyses[0]?.passages[0]?.texte ?? '';
      const entree={id,rel,nom,dossier:path.dirname(rel),taille:st.size,modifie:st.mtimeMs,nom_date:dateDuNom(nom),duree:fiche.prise.d,resume:resume.slice(0,320)};
      dates[[rel,st.size,Math.round(st.mtimeMs)].join('\n')]=fiche.prise;
      clips.push(entree);
      erreurs.push(...fiche.avertissements.map(raison=>({nom,raison})));
    } catch(e) { erreurs.push({nom,raison:e.code ? 'Fichier indisponible.' : e.message}); }
  }
  if (annule()) return null;
  resoudreDates(clips,{cache:dates});
  clips.sort((a,b)=>a.date.instant-b.date.instant || a.rel.localeCompare(b.rel,'fr'));
  noter({faits:fichiers.length,total:fichiers.length,courant:''});
  return {clips,erreurs,modeles,total:fichiers.length,signature:empreinteVlog(marques)};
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
