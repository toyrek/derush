// Installation locale explicite. L’atelier, le dessin manuel et les échanges PNG fonctionnent sans elle.
import path from 'node:path';
import fs from 'node:fs';
import {CIBLE,carteNvidia,envSansSecrets} from '../lib/plateforme.mjs';
import {telechargerVerifie,uv,envUv,RACINE_APP} from '../lib/moteurs.mjs';
import {lireEntree,sourceFichier,tableZip} from '../lib/zip-distant.mjs';
import {projetToonz,parentToonz,sceneToonz} from '../lib/scene-toonz.mjs';
import {lancer,effacer,FFMPEG} from '../lib/outils.mjs';
import {verifierPlace} from '../lib/disque.mjs';
import {dossierAnime,versionsAnime,programmeAnime,dessinPython,etatAnime} from '../lib/moteurs-anime.mjs';

const ref='b0c47ff339c5e5ec45b84d0c6587850f242d41ef';
const archives={
  'ToonCrafter.zip':['https://codeload.github.com/Doubiiu/ToonCrafter/zip/'+ref,12159100,'7cfc9addd668795be6c7f04332b80d01202f2a5c3c0c33972c90dfb4b4ff8b32'],
  'model.ckpt':['https://huggingface.co/Doubiiu/ToonCrafter/resolve/7c56c5a23d9f8a9d99398e2a2491fff4bd6cffaf/model.ckpt?download=true',10502492136,'e4df5aecd9919af2f41a92912bb6391e03531b269785a7448d87e964462edf53'],
  'video2x-windows-amd64.zip':['https://github.com/k4yt3x/video2x/releases/download/6.4.0/video2x-windows-amd64.zip',196989277,'0337b6dcae2bad2fd13e43fbdb73ef728d2f6289f37cc3617e87ac3a1a5cf793'],
  'OpenToonzSetup.exe':['https://github.com/opentoonz/opentoonz/releases/download/v1.8.0/OpenToonzSetup.exe',59788942,'bd678a03d2725522346bf5a055a7bc44ded6537957efb0026bfd875d3ac061d0'],
  'inno.zip':['https://github.com/dscharrer/innoextract/releases/download/1.9/innoextract-1.9-windows.zip',520705,'6989342c9b026a00a72a38f23b62a8e6a22cc5de69805cf47d68ac2fec993065'],
};

async function extraire(fichier,dossier,choisir){
  const source=sourceFichier(fichier);
  for(const entree of await tableZip(source)){
    const nom=choisir(entree.nom);
    if(!nom||nom.endsWith('/'))continue;
    if(!/^[a-zA-Z0-9._+/-]+$/.test(nom)||nom.startsWith('/')||nom.split('/').some(s=>!s||s==='..'||s==='.'))throw Error('Nom inattendu dans l’archive.');
    const cible=path.join(dossier,nom);
    fs.mkdirSync(path.dirname(cible),{recursive:true});
    fs.writeFileSync(cible,await lireEntree(source,entree),{flag:'wx'});
  }
}

async function installer(nom,cache){
  if(etatAnime()[nom])return console.log(nom+' est déjà installé.');
  const dossier=path.join(dossierAnime,nom);
  if(fs.existsSync(dossier))throw Error('Le dossier de '+nom+' existe déjà. Conserve-le ailleurs avant de relancer.');
  const place=verifierPlace(dossierAnime,{mini:nom==='tooncrafter'?22*1024**3:1024**3});
  if(!place.ok)throw Error(place.texte);
  if(nom==='tooncrafter'&&(!uv()||!(carteNvidia()?.memoire_mo>=8000)))throw Error('ToonCrafter demande uv et une carte NVIDIA de 8 Go ou plus.');
  const temporaire=fs.mkdtempSync(path.join(dossierAnime,'.reception-'));
  const sources=[];
  async function recevoir(fichier){
    const [url,octets,sha256]=archives[fichier],f=path.join(temporaire,fichier);
    sources.push({url,octets,sha256});
    let dernier=0;
    await telechargerVerifie(url,f,{octets,sha256},p=>{
      if(Math.floor(p*4)>dernier){dernier=Math.floor(p*4);console.log(fichier+' · '+dernier*25+' %');}
    },cache?path.join(cache,fichier):null);
    return f;
  }
  let cree=false;
  try{
    fs.mkdirSync(dossier);cree=true;
    const exe=programmeAnime(nom),options={cwd:dossier,env:envSansSecrets(),dureeMax:240000};
    if(nom==='anime4k'){
      const archive=await recevoir('video2x-windows-amd64.zip');
      await extraire(archive,dossier,n=>/^[\w.-]+\.dll$/i.test(n)||n==='video2x.exe'||n==='models/libplacebo/anime4k-v4-a+a.glsl'?n:null);
      const cartes=await lancer(exe,['--list-devices'],options);
      if(!/Vulkan API Version/i.test(cartes.out.toString()+cartes.err))throw Error('Video2X ne trouve pas de carte Vulkan.');
    }else if(nom==='opentoonz'){
      await extraire(await recevoir('inno.zip'),temporaire,n=>n==='innoextract.exe'?n:null);
      await lancer(path.join(temporaire,'innoextract.exe'),['--silent','-d',dossier,await recevoir('OpenToonzSetup.exe')],options);
      fs.renameSync(path.join(dossier,'code$GetGeneralDir'),path.join(dossier,'donnees'));
      // Les options -version et -help rendent le code 1. Un vrai dessin vérifie aussi la lecture de la scène.
      const projet=path.join(temporaire,'Controle');
      for(const rep of ['scenes','images'])fs.mkdirSync(path.join(projet,rep),{recursive:true});
      const scene=path.join(projet,'scenes','Essai.tnz');
      fs.writeFileSync(path.join(projet,'Controle_otprj.xml'),projetToonz);
      fs.writeFileSync(path.join(projet,'scenes','scenes.xml'),parentToonz);
      fs.writeFileSync(scene,sceneToonz({largeur:128,hauteur:72,fps:24,expositions:[1]}));
      await lancer(FFMPEG,['-v','error','-f','lavfi','-i','color=orange:s=128x72','-frames:v','1',path.join(projet,'images','Dessin.0001.png')],options);
      await lancer(exe,[scene,'-o',path.join(projet,'Essai.png'),'-range','1','1','-nthreads','1','-TOONZROOT',path.join(dossier,'donnees')],options);
      if(!fs.existsSync(path.join(projet,'Essai.0001.png')))throw Error('OpenToonz n’a pas rendu le dessin de contrôle.');
    }else{
      const opt={...options,env:envSansSecrets(envUv()),dureeMax:3600000};
      await lancer(uv(),['venv','--no-config','--python','3.12',path.join(dossier,'python')],opt);
      console.log('Environnement Python et calcul sur la carte graphique…');
      await lancer(uv(),['pip','install','--no-config','--python',exe,'--require-hashes','--no-deps','-r',
        path.join(RACINE_APP,'outils','tooncrafter-windows.txt')],opt);
      await extraire(await recevoir('ToonCrafter.zip'),path.join(dossier,'source-toon'),n=>{
        const prefixe='ToonCrafter-'+ref+'/';
        if(!n.startsWith(prefixe))return null;
        const f=n.slice(prefixe.length);
        return /^(?:(?:lvdm|utils|scripts\/evaluation)\/[\w/]+\.py|configs\/inference_512_v1\.0\.yaml|LICENSE|README\.md)$/.test(f)?f:null;
      });
      fs.renameSync(await recevoir('model.ckpt'),path.join(dossier,'model.ckpt'));
      console.log('Contrôle hors ligne du chargement sur la carte…');
      await lancer(exe,['-I','-u',dessinPython],options);
    }
    fs.writeFileSync(path.join(dossier,'sources.json'),JSON.stringify(sources,null,2));
    fs.writeFileSync(path.join(dossier,'version.txt'),versionsAnime[nom]);
    if(!etatAnime()[nom])throw Error('Il manque des fichiers à '+nom+'.');
    console.log(nom+' est prêt.');
  }catch(e){if(cree)await effacer(dossier);throw e;}
  finally{await effacer(temporaire);}
}

async function principal(){
  const choix=process.argv.slice(2);
  if(!choix.length||choix.includes('--etat')){
    console.log('Pour installer un ou plusieurs outils sous Windows x64, ajoute --anime4k, --opentoonz ou --tooncrafter (22 Go libres, carte NVIDIA et uv).');
    const etat=etatAnime();
    for(const nom of Object.keys(versionsAnime))console.log(nom,etat[nom]?'prêt':'absent');
    return;
  }
  if(CIBLE!=='windows-x64')throw Error('Les moteurs facultatifs de ce lot sont prévus pour Windows x64.');
  if(choix.some(s=>!s.startsWith('--')||!Object.hasOwn(versionsAnime,s.slice(2))))throw Error('Choix inconnu. Relance sans argument pour lire les possibilités.');
  fs.mkdirSync(dossierAnime,{recursive:true});
  for(const s of choix)await installer(s.slice(2),process.env.DERUSH_ESSAI_ARCHIVES_ANIME);
}
principal().catch(e=>{console.error(e.message);process.exitCode=1;});
