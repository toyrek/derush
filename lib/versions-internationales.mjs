// Une version internationale est une vidéo ordinaire du même projet. Les
// brouillons et les prises de travail restent privés avant la validation du lot.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {nouvelId,sequence} from './commun.mjs';
import {repereDePiste} from './chapitres.mjs';
import {versionsPreparees} from './sequences.mjs';
import {avecPrompteurs} from './voix-off.mjs';
import {fichierSon} from './medias.mjs';
import {phrase,liste} from './avis-realisation.mjs';
import {aJour,fiche,retenir,oublier,verifierDepart,reponseVideo,empreinte} from './cahier-realisation.mjs';
import {languesVersion,languePropre,textesDuFilm,consignesVersion,verifierTraductions,traduireVersion} from './texte-version.mjs';
import {choixVoix,phrasesVersion,preparerDoublage,relireDoublage,fichierDoublage,oublierDoublage} from './doublage-version.mjs';
import {accompagnement,pistePropre,repliquesCorrigees} from '../public/pistes-texte.js';
import {styleComplet,STYLES_SOUS_TITRES} from '../public/moteur.js';

const nomFiche=code=>'international-'+languePropre(code);
function verifierSource(P,signature){
  const source=textesDuFilm(P);
  if(signature!==source.signature)throw Error('La piste, la voix ou le montage a changé. Rouvre les versions internationales.');
  return source;
}
function verifierVersion(P,source,ref){
  const v=aJour(P,nomFiche(ref.langue),ref.revision);
  if(!v||v.langue!==ref.langue||v.signature!==source.signature)throw Error('Relis la traduction sur le montage actuel.');
  if(!v.validee)throw Error('Valide cette traduction avant de continuer.');
  verifierTraductions(source.lignes,v.lignes,v.langue);
  return v;
}
function sauverVersion(P,source,a,lignes,ancienne,validee){
  const langue=languePropre(a.langue);
  const lecture=a.lecture==='repliques'&&source.sous?'repliques':source.voix?'narration':'repliques';
  const style=typeof a.style==='string'&&Object.hasOwn(STYLES_SOUS_TITRES,a.style)?a.style:'phrase';
  const mixage=['conserver','retirer','attenuer','fond'].includes(a.mixage)?a.mixage:'conserver';
  const textes=verifierTraductions(source.lignes,lignes,langue,{brouillon:!validee});
  const v={langue,signature:source.signature,...consignesVersion(a),lecture,style,mixage,validee,
    lignes:textes.map((x,k)=>({...x,source:empreinte(source.lignes[k].original)}))};
  if(ancienne?.doublage&&ancienne.signature===source.signature&&
    empreinte(phrasesVersion(source,v))===empreinte(phrasesVersion(source,ancienne)))v.doublage=ancienne.doublage;
  return retenir(P,nomFiche(langue),a.revision,v);
}
function resume(P,source){
  return Object.keys(languesVersion).flatMap(langue=>{
    const v=fiche(P,nomFiche(langue));
    if(!v)return [];
    return [{langue,revision:v.revision,actuelle:v.signature===source.signature,validee:!!v.validee,
      prete:v.doublage?.prete===true,mixage:v.mixage,voix:v.doublage?.nom??null}];
  });
}
function brouillon(P,source,langue){
  const v=fiche(P,nomFiche(langue));
  if(v?.signature===source.signature)return v;
  const anciennes=new Map(liste(v?.lignes).map(x=>[x?.id,x]));
  return {langue,signature:source.signature,revision:v?.revision??null,perime:!!v,validee:false,
    lecture:source.voix?'narration':'repliques',mixage:'conserver',style:'phrase',...consignesVersion(v??{}),
    lignes:source.lignes.map(s=>{
      const avant=anciennes.get(s.id);
      if(avant?.source===empreinte(s.original))return avant;
      return {id:s.id,texte:'',explication:'',alertes:[]};
    })};
}
function poserTextes(P,copie,source,v){
  const lignes=source.lignes,traduit=new Map(v.lignes.map(l=>[l.id,l.texte])),sous=[];
  for(const l of lignes){
    const t=traduit.get(l.id);
    if(l.type==='titre'){
      const i=copie.indications[l.indice];
      i.reglages={...i.reglages,[l.champ]:t};
    }else if(l.type==='lieu')copie.indications[l.indice].reglages.trace.points[l.etape].nom=t;
    else if(l.type==='sous-titre')sous.push({debut:l.debut,fin:l.fin,texte:t});
  }
  if(!sous.length)return;
  const piste=pistePropre(sous,source.duree),etat=P.d.textes_par_sequence?.[copie.id];
  const langues={};
  if(etat)for(const l of Object.keys(etat.langues??{})){
    if(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(l)&&l!==v.langue&&Array.isArray(etat.langues[l]))
      langues[l]=repliquesCorrigees(etat,l);
  }
  langues[v.langue]=piste;
  const reperes={...etat?.reperes,[v.langue]:repereDePiste({...P.d,...copie,sequence:copie.id},piste)};
  P.d.textes_par_sequence={...P.d.textes_par_sequence,[copie.id]:{active:v.langue,langues,glossaire:[],reperes}};
  copie.sortie.sous_titres_version=v.style;
}

function reglerMixage(P,copie,v,prises){
  if(v.mixage==='conserver')return;
  copie.superpositions=copie.superpositions.filter(x=>!x.voix_off);
  if(v.mixage==='retirer')return;
  function regler(it,debut,fin){
    const m=P.media(it.media);
    if(!m?.audio||it.son?.actif===false||accompagnement(it,m)||it.son?.version==='fond'||
        !prises.some(x=>x.debut<fin&&x.fin>debut))return;
    if(v.mixage==='fond'){
      it.son=fichierSon(P,m,'fond')?{...it.son,version:'fond'}:{...it.son,actif:false};
      return;
    }
    const baisser=db=>Math.max(-60,(Number(db)||0)-15);
    it.son={...it.son,gain_db:baisser(it.son?.gain_db)};
    if(Array.isArray(it.cles?.gain))for(const p of it.cles.gain)p.valeur=baisser(p.valeur);
  }
  for(const x of sequence(copie).segs)if(x.it.type==='plan')regler(x.it,x.debut,x.fin);
  for(const x of copie.superpositions)regler(x,x.debut,x.debut+x.sortie-x.entree);
}

function dossierPrises(P){
  const d=path.join(P.racine,'enregistrements');
  if(!fs.existsSync(d))fs.mkdirSync(d);
  if(!fs.lstatSync(d).isDirectory()||fs.realpathSync(d)!==path.join(fs.realpathSync(P.racine),'enregistrements'))
    throw Error('Le dossier des enregistrements a changé. Rouvre le projet.');
  return d;
}
// Les fichiers d'une prise n'écrasent jamais un ancien dossier de média.
// Préparer la courbe localement évite d’envoyer une voix au dérushage en fond.
function poserCourbe(P,ondes,crees){
  let racine=P.racine;
  for(const etape of ['.derush','medias']){
    const d=path.join(racine,etape);
    if(!fs.existsSync(d))fs.mkdirSync(d);
    if(!fs.lstatSync(d).isDirectory()||fs.realpathSync(d)!==path.join(fs.realpathSync(racine),etape))
      throw Error('Le dossier des médias a changé. Rouvre le projet.');
    racine=d;
  }
  for(let i=0;i<10000;i++){
    const id=nouvelId(P.d,'M');
    if(!/^M[1-9]\d{0,8}$/.test(id))throw Error('Le numéro de la prise est invalide.');
    const d=path.join(racine,id);
    if(P.media(id)||fs.lstatSync(d,{throwIfNoEntry:false}))continue;
    fs.mkdirSync(d);
    const st=fs.lstatSync(d);
    if(!st.isDirectory()||fs.realpathSync(d)!==path.join(fs.realpathSync(racine),id))
      throw Error('Le dossier de cette prise a changé.');
    crees.push({f:d,st});
    const f=path.join(d,'ondes.json');
    const fd=fs.openSync(f,'wx');
    try{
      crees.push({f,st:fs.fstatSync(fd)});
      fs.writeFileSync(fd,JSON.stringify(ondes));
    }finally{fs.closeSync(fd);}
    return id;
  }
  throw Error('Impossible de trouver un numéro libre pour cette prise.');
}
function poserPrises(P,copie,version,prises,crees,medias){
  for(const [k,x] of prises.entries()){
    if(!medias.has(x.cle)){
      const nom='voix-'+version.langue+'-'+randomUUID()+'.wav',chemin=path.join(dossierPrises(P),nom);
      fs.copyFileSync(fichierDoublage(P,x.cle,version.langue),chemin,fs.constants.COPYFILE_EXCL);
      crees.push({f:chemin,st:fs.lstatSync(chemin)});
      const id=poserCourbe(P,x.ondes,crees);
      const m={...x.info,id,chemin,nom,ajoute_le:new Date().toISOString(),etat:'pret',etapes:{ondes:true,proxy:false,vignettes:false,texte:false},
        vignettes:null,analyse:null,transcription:null,erreur:null,origine:'doublage'};
      P.d.medias.push(m);medias.set(x.cle,m);
    }
    const m=medias.get(x.cle);
    const it=P.nettoyerSuperposition({id:nouvelId(P.d,'S'),media:m.id,entree:0,sortie:m.duree,debut:x.debut,
      titre:x.texte,notes:'Version '+languesVersion[version.langue]+' · phrase '+(k+1),voix_off:true,
      son:{actif:true,gain_db:0,version:'original'}});
    if(!it)throw Error('Impossible de placer la prise '+(k+1)+'.');
    copie.superpositions.push(it);
  }
}

async function creerCopies(P,a,ctx,source){
  const choix=liste(a.versions);
  if(!source.duree||!choix.length||choix.length>Object.keys(languesVersion).length||new Set(choix.map(x=>x?.langue)).size!==choix.length)
    throw Error('Choisis au moins une langue différente pour cette vidéo.');
  const verifier=()=>verifierDepart(P,a,ctx,{ecrire:true});
  verifier();
  const versions=[];
  for(const ref of choix){
    const v=verifierVersion(P,source,ref);
    const prises=ref.doubler===true?await relireDoublage(P,source,v):[];
    if(!prises.length&&['attenuer','fond'].includes(v.mixage))throw Error('Ajoute la voix prévue ou choisis un mixage sans doublage.');
    if(prises.length&&v.mixage==='conserver')throw Error('Choisis le mixage du doublage avant de créer cette version.');
    const titre=v.lignes.find(x=>x.id==='nom')?.texte||source.nom;
    const nom=phrase(titre,68)+' · '+v.langue.toUpperCase();
    versions.push({v,nom,prises});
  }
  verifier();verifierSource(P,source.signature);
  for(const ref of choix)verifierVersion(P,source,ref);
  const crees=[],medias=new Map();
  let copies;
  try{
    copies=avecPrompteurs(P,deposer=>versionsPreparees(P,versions,(copie,{v,prises})=>{
      poserTextes(P,copie,source,v);
      const moments=phrasesVersion(source,v);
      if(prises.length||v.mixage==='retirer')reglerMixage(P,copie,v,prises);
      poserPrises(P,copie,v,prises,crees,medias);
      deposer(copie.id,moments.length&&moments.length<=80?{titre:copie.nom,moments}:null);
    }));
  }catch(e){
    for(const {f,st} of crees.reverse())try{
      const actuel=fs.lstatSync(f);
      if(actuel.ino!==st.ino||actuel.dev!==st.dev||
         fs.realpathSync(f)!==path.join(fs.realpathSync(P.racine),path.relative(P.racine,f)))continue;
      if(st.isFile()&&actuel.isFile())fs.unlinkSync(f);
      if(st.isDirectory()&&actuel.isDirectory())fs.rmdirSync(f);
    }catch{/* ne toucher à aucun autre fichier */}
    throw e;
  }
  return reponseVideo(P,{copies,prises:versions.reduce((n,x)=>n+x.prises.length,0)});
}

export function lirePriseVersion(P,langue,revision,cle){
  const v=fiche(P,nomFiche(langue));
  if(!v?.validee||v.revision!==revision||!v.doublage?.prises?.some(p=>p.cle===cle))return null;
  verifierSource(P,v.signature);
  return fichierDoublage(P,cle,langue);
}
export async function commandeInternationale(P,a,ctx){
  if(a.action==='international-etat'){
    const source=textesDuFilm(P);
    const style=styleComplet(P.d.style,P.d.sortie).sous_titres.style;
    return {source,langues:languesVersion,versions:resume(P,source),style};
  }
  const source=verifierSource(P,a.signature);
  if(a.action==='international-creer')return creerCopies(P,a,ctx,source);
  const langue=languePropre(a.langue),nom=nomFiche(langue);
  if(a.action==='international-lire')return brouillon(P,source,langue);
  if(a.action==='international-voix')return {voix:await choixVoix(langue,a.en_ligne===true)};
  const avant=aJour(P,nom,a.revision);
  const verifier=()=>{
    verifierDepart(P,a,ctx);
    aJour(P,nom,a.revision);
  };
  switch(a.action){
    case 'international-effacer':
      verifier();
      oublierDoublage(P,langue);
      oublier(P,nom,a.revision);
      return {versions:resume(P,source)};
    case 'international-garder':{
      const version=sauverVersion(P,source,a,a.lignes,avant,a.valider===true);
      return {version,versions:resume(P,source)};
    }
    case 'international-traduire':
      if(a.accord!==true)throw Error('Confirme les textes à traduire et la langue choisie.');
      return ctx.lancer('Traduction · '+languesVersion[langue],async(prog,signal)=>{
        verifier();verifierSource(P,a.signature);
        const lignes=await traduireVersion(source,langue,a,prog,signal);
        verifier();signal.throwIfAborted();verifierSource(P,a.signature);
        const version=sauverVersion(P,source,a,lignes,avant,false);
        return {version,versions:resume(P,source)};
      });
    case 'international-doubler':{
      const v=verifierVersion(P,source,a);
      if(v.mixage==='conserver')throw Error('Choisis un mixage pour préparer la voix.');
      return ctx.lancer('Voix · '+languesVersion[langue],async(prog,signal)=>{
        verifier();verifierSource(P,a.signature);
        const doublage=await preparerDoublage(P,source,v,a,{prog,signal,verifier});
        verifier();signal.throwIfAborted();verifierSource(P,a.signature);
        const version=retenir(P,nom,a.revision,{...v,doublage});
        return {version,versions:resume(P,source)};
      });
    }
  }
  throw Error('Commande de traduction inconnue.');
}
