// Les intentions de la personne restent sur sa machine. Importer un projet,
// une légende ou un calendrier proposé ne peut jamais activer un envoi.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHmac} from 'node:crypto';
import {dossierSupport,programmeDuProcessus} from './plateforme.mjs';
import {empreinte} from './medias-calendrier.mjs';
import {exiger,ErreurCalendrier,verifierCle} from './instagram-calendrier.mjs';

export const identifiant=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
export const occupees=['programme','preparation','pret','envoi'];
export const interdites=[...occupees,'incertain','publie'];
const ferme='Le registre des publications est illisible. Aucun envoi. Vérifie le dossier du calendrier.';
const occupe='Le calendrier est occupé dans une autre fenêtre. Réessaie dans un instant.';
const espaceValide=id=>typeof id==='string'&&/^[a-z0-9-]{2,40}$/.test(id)&&!Object.hasOwn(Object.prototype,id);
function dossierSur(parent,nom){
  const d=path.join(parent,nom);
  try{fs.mkdirSync(d,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
  exiger(fs.lstatSync(d).isDirectory()&&fs.realpathSync(d)===d,ferme);
  return d;
}
function fichierSur(f){
  const st=fs.lstatSync(f,{throwIfNoEntry:false});
  exiger(!st||(st.isFile()&&st.nlink===1&&fs.realpathSync(f)===f),ferme);
  return st;
}
function ecrire(f,texte){
  fichierSur(f);
  const p=path.join(path.dirname(f),'.'+randomUUID()+'.tmp');
  const fd=fs.openSync(p,'wx',0o600);
  try{
    try{fs.writeFileSync(fd,texte);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(p,f);
  }catch(e){try{fs.unlinkSync(p);}catch{}throw e;}
}
export function registreCalendrier({support=dossierSupport(),cleGenerale=()=>process.env.TREG_TOKEN}={}){
  const racine=()=>{
    fs.mkdirSync(support,{recursive:true});
    return dossierSur(fs.realpathSync(support),'calendrier');
  };
  const fichier=()=>path.join(racine(),'publications.json');
  function lire(){
    let j;
    try{
      const f=fichier(),st=fichierSur(f);
      if(!st)return {version:1,revision:0,comptes:{},lignes:[]};
      exiger(st.size>0&&st.size<=32*1024*1024,ferme);
      j=JSON.parse(fs.readFileSync(f,'utf8'));
      exiger(j.version===1&&Number.isSafeInteger(j.revision)&&j.comptes&&typeof j.comptes==='object'
        &&!Array.isArray(j.comptes)&&Array.isArray(j.lignes),ferme);
      const ids=new Set();
      for(const x of j.lignes){
        exiger(identifiant(x.id)&&!ids.has(x.id)&&espaceValide(x.origine?.espace)&&Number.isSafeInteger(x.quand)
          &&typeof x.video==='string'&&typeof x.etat==='string',ferme);
        ids.add(x.id);
      }
    }catch{throw new ErreurCalendrier(ferme);}
    return j;
  }
  // Section synchrone et courte. Pas de lecture réseau ou de traitement vidéo
  // sous verrou. Deux fenêtres ne peuvent pas réserver le même départ.
  function changer(fn){
    const d=racine(),verrou=path.join(d,'.modification');
    let fd;
    try{fd=fs.openSync(verrou,'wx',0o600);}catch(e){
      if(e.code!=='EEXIST')throw e;
      const st=fichierSur(verrou);
      if(!st||Date.now()-st.mtimeMs<120000)throw new ErreurCalendrier(occupe);
      const pid=Number(fs.readFileSync(verrou,'utf8'));
      exiger(Number.isSafeInteger(pid)&&pid>0&&pid!==process.pid&&!programmeDuProcessus(pid),occupe);
      exiger(fichierSur(verrou)?.ino===st.ino,occupe);
      fs.unlinkSync(verrou);
      fd=fs.openSync(verrou,'wx',0o600);
    }
    try{
      fs.writeFileSync(fd,String(process.pid));
      const j=lire(),r=fn(j);
      exiger(!r?.then,ferme);
      j.revision++;
      const texte=JSON.stringify(j);
      exiger(Buffer.byteLength(texte)<32*1024*1024,'Le registre du calendrier est plein.');
      ecrire(fichier(),texte);
      return r;
    }finally{
      const st=fs.fstatSync(fd);
      fs.closeSync(fd);
      if(fichierSur(verrou)?.ino===st.ino)fs.unlinkSync(verrou);
    }
  }
  function fichierCle(espace){
    exiger(espaceValide(espace),ferme);
    return path.join(dossierSur(racine(),'compte-'+empreinte(espace).slice(0,32)),'.env.local');
  }
  function rangerCle(espace,cle){
    const f=fichierCle(espace);
    if(cle)ecrire(f,'TREG_TOKEN='+verifierCle(cle)+'\n');
    else if(fichierSur(f))fs.unlinkSync(f);
  }
  // La clé dédiée n'est jamais chargée dans process.env et ne peut donc pas
  // être transmise au monteur, à FFmpeg ou au programme de transfert.
  function cleDuCompte(espace,compte){
    exiger(compte&&['connexions','dediee'].includes(compte.source),'Relie Instagram dans le calendrier.');
    if(compte.source==='connexions')return verifierCle(cleGenerale());
    const f=fichierCle(espace);
    exiger(fichierSur(f)?.size<=640,'Relie à nouveau Instagram dans le calendrier.');
    return verifierCle(/^TREG_TOKEN=([^\r\n]+)\r?\n?$/.exec(fs.readFileSync(f,'utf8'))?.[1]);
  }
  // La marque est posée avant le dernier POST. Elle n’est jamais effacée
  // automatiquement, y compris si le programme s’arrête pendant ce POST.
  function fichierDepart(x){
    exiger(x.compte?.id&&x.sommes?.video,ferme);
    return path.join(dossierSur(racine(),'departs'),empreinte([x.compte.id,x.sommes.video])+'.json');
  }
  function dejaDemande(x){return !!fichierSur(fichierDepart(x));}
  function marquerDepart(x){
    exiger(!dejaDemande(x),'Cet envoi a déjà été demandé. Vérifie le compte avant toute autre action.');
    const fd=fs.openSync(fichierDepart(x),'wx',0o600);
    try{fs.writeFileSync(fd,JSON.stringify({id:x.id,conteneur:x.conteneur}));fs.fsyncSync(fd);}
    finally{fs.closeSync(fd);}
  }
  return {lire,changer,cleDuCompte,rangerCle,cleGenerale,dejaDemande,marquerDepart,
    transferts:()=>dossierSur(racine(),'transferts'),existe:()=>fs.existsSync(path.join(support,'calendrier','publications.json'))};
}

// L’accord de la personne est lié à une destination, des octets et une heure
// précises. Une modification, même locale, impose une nouvelle validation.
export function marqueAccord(x,cle){
  const {id,origine,video,revision,mode,legende,couverture,quand,local,fuseau,sommes,compte,titre,conteneur}=x;
  return createHmac('sha256',verifierCle(cle)).update(JSON.stringify(['derush-calendrier-v1',id,origine,video,revision,
    mode,legende,couverture,quand,local,fuseau,sommes,compte,titre,conteneur??null])).digest('hex');
}
