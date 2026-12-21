// Les programmes restent dans le dossier de Dérush, jamais dans les projets ni dans le serveur.
import path from 'node:path';
import fs from 'node:fs';
import {DOSSIER_SUPPORT,RACINE_APP} from './moteurs.mjs';
import {CIBLE,pythonIsole,programmeLocal} from './plateforme.mjs';

export const dossierAnime=path.join(DOSSIER_SUPPORT,'moteurs','anime');
export const versionsAnime={tooncrafter:'b0c47ff3-1',anime4k:'video2x-6.4.0-1',opentoonz:'1.8.0-1'};
export const dessinPython=path.join(RACINE_APP,'outils','intervalles-anime.py');
export function programmeAnime(nom){
  if(!Object.hasOwn(versionsAnime,nom))throw Error('Moteur de dessin inconnu.');
  const d=path.join(dossierAnime,nom);
  if(nom==='tooncrafter')return pythonIsole(path.join(d,'python'));
  if(nom==='opentoonz')return path.join(d,'app',programmeLocal('tcomposer'));
  return path.join(d,programmeLocal('video2x'));
}
export function etatAnime(){
  const existe=(f,n=0)=>{
    try{const st=fs.lstatSync(f);return st.isFile()&&(!n||st.size===n);}catch{return false;}
  };
  const moteurs={};
  for(const [nom,version] of Object.entries(versionsAnime)){
    const d=path.join(dossierAnime,nom);
    try{
      moteurs[nom]=CIBLE==='windows-x64'&&existe(programmeAnime(nom))&&
        fs.readFileSync(path.join(d,'version.txt'),'utf8').trim()===version&&
        (nom!=='tooncrafter'||existe(path.join(d,'model.ckpt'),10502492136)&&existe(dessinPython)&&
          existe(path.join(d,'source-toon','configs','inference_512_v1.0.yaml'))&&existe(path.join(d,'source-toon','scripts','evaluation','funcs.py')))&&
        (nom!=='opentoonz'||existe(path.join(d,'app',programmeLocal('OpenToonz')))&&existe(path.join(d,'donnees','config','batches.xml')))&&
        (nom!=='anime4k'||existe(path.join(d,'models','libplacebo','anime4k-v4-a+a.glsl')));
    }catch{moteurs[nom]=false;}
  }
  return {...moteurs,installable:CIBLE==='windows-x64'};
}
