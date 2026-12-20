// Une prise par phrase. Les pistes audio préparées restent dans le dossier
// de Dérush jusqu’à la création explicite de la version.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {voixDuSysteme,lireAvecVoixDuSysteme} from './plateforme.mjs';
import {FFMPEG,lancer,effacer} from './outils.mjs';
import {direReplique,listerVoix} from './elevenlabs.mjs';
import {sonder,mesurerOndes} from './medias.mjs';
import {identiteProjet,empreinte} from './cahier-realisation.mjs';

// Un dossier par brouillon. Son effacement ne retire jamais les prises d’une autre vidéo.
function depot(P,langue){
  const racine=path.join(DOSSIER_SUPPORT,'realisation','doublages');
  const nom=empreinte([identiteProjet(P),P.d.sequence,langue]);
  const d=path.join(racine,nom);
  if(fs.existsSync(d)&&(!fs.lstatSync(d).isDirectory()||fs.realpathSync(d)!==path.join(fs.realpathSync(racine),nom)))
    throw Error('Le dossier des voix a été remplacé.');
  return d;
}
export function oublierDoublage(P,langue){
  const d=depot(P,langue);
  if(!fs.existsSync(d))return;
  for(const f of fs.readdirSync(d,{withFileTypes:true})){
    if(f.isFile()&&/^[a-f0-9]{64}\.wav$/.test(f.name))fs.unlinkSync(path.join(d,f.name));
  }
}
const cache=(P,id,langue)=>{
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw Error('Prise de voix introuvable.');
  return path.join(depot(P,langue),id+'.wav');
};
export function fichierDoublage(P,id,langue){
  const fichier=cache(P,id,langue);
  const st=fs.lstatSync(fichier,{throwIfNoEntry:false});
  if(!st?.isFile()||fs.realpathSync(fichier)!==path.join(fs.realpathSync(depot(P,langue)),id+'.wav'))
    throw Error('Cette voix doit être préparée de nouveau.');
  return fichier;
}
export async function choixVoix(langue,enLigne,signal){
  if(enLigne)return (await listerVoix()).map(({nom,id})=>({nom,id}));
  const prefixe=langue.split('-')[0];
  return (await voixDuSysteme(lancer,signal)).filter(x=>x.langue.split('-')[0].toLowerCase()===prefixe)
    .sort((a,b)=>Number(b.langue===langue)-Number(a.langue===langue));
}
export function phrasesVersion(source,version){
  const textes=new Map(version.lignes.map(x=>[x.id,x.texte]));
  const voix=source.lignes.filter(l=>version.lecture==='repliques'?l.type==='sous-titre':l.narration)
    .map(l=>({id:l.id,debut:l.debut,fin:l.fin,texte:textes.get(l.id)}));
  return voix;
}
const temps=t=>Math.round(t*1000)/1000;
const calculerCle=(x,choix)=>empreinte([2,choix.moteur,choix.voix,choix.langue,x.texte,x.fin-x.debut]);
async function adapter(fichier,cible,place,dossier,signal,verifier){
  const naturel=path.join(dossier,'naturel-'+randomUUID()+'.wav');
  const normaliser=['-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-ac','1','-ar','48000','-c:a','pcm_s16le'];
  const demarrer=(f,filtres,sortie)=>lancer(FFMPEG,['-nostdin','-v','error','-i',f,...normaliser,
    '-af',filtres,'-n',sortie],{signal,dureeMax:90000});
  // Les silences du début et de la fin de la synthèse ne doivent pas accélérer la diction.
  const couper='silenceremove=start_periods=1:start_duration=0.01:start_threshold=-55dB:start_silence=0.035';
  await demarrer(fichier,couper+',areverse,'+couper+',areverse,loudnorm=I=-17:TP=-2:LRA=10',naturel);
  const originale=(await sonder(naturel)).duree;
  let vitesse=Math.max(1,originale/Math.max(.05,place-.035));
  const sortie=path.join(dossier,'cale-'+randomUUID()+'.wav');
  let lu;
  for(let i=0;i<3;i++){
    signal.throwIfAborted();
    if(vitesse>1.3)return {originale,place,tropLongue:true,vitesse:temps(vitesse)};
    if(i)fs.rmSync(sortie,{force:true});
    await demarrer(naturel,'atempo='+vitesse.toFixed(6),sortie);
    lu=await sonder(sortie);
    if(lu.duree<=place+.001)break;
    vitesse*=lu.duree/Math.max(.05,place-.03);
  }
  if(lu.duree>place+.001)return {originale,place,tropLongue:true,vitesse:temps(vitesse)};
  verifier();signal.throwIfAborted();
  // La destination n'est lisible qu'une fois le dernier échantillon écrit.
  const tmp=cible+'.'+randomUUID()+'.tmp';
  try{
    fs.copyFileSync(sortie,tmp,fs.constants.COPYFILE_EXCL);
    fs.renameSync(tmp,cible);
  }finally{fs.rmSync(tmp,{force:true});}
  return {originale,place,duree:lu.duree,tropLongue:false,vitesse:temps(vitesse)};
}

export async function preparerDoublage(P,source,version,a,{prog,signal,verifier}){
  if(!version.validee)throw Error('Valide le texte avant de préparer la voix.');
  const phrases=phrasesVersion(source,version);
  if(!phrases.length)throw Error('Choisis un texte à lire sur cette vidéo.');
  if(phrases.some(p=>!p.texte||p.texte.length>1500))throw Error('Vérifie les répliques avant de préparer la voix.');
  if(!['systeme','elevenlabs'].includes(a.moteur))throw Error('Choisis un lecteur de texte.');
  const distant=a.moteur==='elevenlabs';
  if(distant&&(a.accord!==true||a.caracteres!==phrases.reduce((n,x)=>n+x.texte.length,0)))
    throw Error('Confirme le nombre de caractères et l’utilisation de ton crédit ElevenLabs pour cette demande.');
  const choix={moteur:a.moteur,voix:a.voix,langue:version.langue};
  const autorise=(await choixVoix(version.langue,distant,signal)).find(v=>v.id===a.voix);
  if(!autorise)throw Error('Cette voix n’est pas disponible pour la langue choisie.');
  verifier();signal.throwIfAborted();
  const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-doublage-'));
  const prises=[];
  try{
    fs.mkdirSync(depot(P,version.langue),{recursive:true});
    const table=new Map();
    const manquantes=[];
    for(const x of phrases){
      const cle=calculerCle(x,choix);
      if(table.has(cle))continue;
      let info;
      if(fs.existsSync(cache(P,cle,version.langue))){
        const f=fichierDoublage(P,cle,version.langue);
        const m=await sonder(f).catch(()=>null);
        if(m?.type==='audio'&&m.duree<=x.fin-x.debut+.001)info={duree:m.duree,reprise:true};
      }
      table.set(cle,info||null);
      if(!info)manquantes.push(x);
    }
    const lot=distant?1:10;
    for(let i=0;i<manquantes.length;i+=lot){
      verifier();signal.throwIfAborted();
      const partie=manquantes.slice(i,i+lot);
      let entrees;
      if(distant){
        const f=path.join(dossier,'voix-'+i+'.mp3');
        const octets=await direReplique(partie[0].texte,choix.voix,choix.langue.split('-')[0]);
        fs.writeFileSync(f,octets,{flag:'wx'});entrees=[f];
      }else entrees=await lireAvecVoixDuSysteme(lancer,choix.voix,partie.map(p=>p.texte),dossier,signal);
      for(const [k,x] of partie.entries()){
        signal.throwIfAborted();
        const cle=calculerCle(x,choix);
        const info=await adapter(entrees[k],cache(P,cle,version.langue),x.fin-x.debut,dossier,signal,verifier);
        table.set(cle,info);
        prog((i+k+1)/manquantes.length);
      }
    }
    for(const x of phrases){
      const cle=calculerCle(x,choix),info=table.get(cle);
      prises.push({id:x.id,...info,...(info.tropLongue?{}:{cle})});
    }
    verifier();signal.throwIfAborted();
    return {...choix,nom:autorise.nom,prises,prete:prises.every(p=>!!p.cle)};
  }finally{await effacer(dossier);}
}

export async function relireDoublage(P,source,version){
  const d=version.doublage,phrases=phrasesVersion(source,version);
  if(!d?.prete||!phrases.length||phrases.length!==d.prises.length)throw Error('Prépare et réécoute les phrases de cette version.');
  const resultat=[],lus=new Map();
  for(const [k,x] of phrases.entries()){
    const prise=d.prises[k];
    if(prise.id!==x.id||prise.cle!==calculerCle(x,d))throw Error('Le texte ou la voix a changé. Reprends le doublage.');
    const fichier=fichierDoublage(P,prise.cle,version.langue);
    if(!lus.has(fichier)){
      const info=await sonder(fichier);
      if(info.type!=='audio'||info.duree>x.fin-x.debut+.001)throw Error('La phrase ne tient plus dans le temps prévu.');
      const ondes=await mesurerOndes({...info,chemin:fichier});
      if(!ondes?.niveaux?.length)throw Error('Impossible de relire la courbe de la prise.');
      lus.set(fichier,{info,ondes});
    }
    resultat.push({...x,cle:prise.cle,...lus.get(fichier)});
  }
  return resultat;
}
