// Un cadre isolé sans jeton, sans clé ni lecture du projet. Les seules
// ressources possibles sont les dessins de Dérush, leurs polices et ces
// quatre modules du moteur déjà installé. Le plan arrive sur un MessagePort.
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import {DOSSIER_GABARITS,DOSSIER_POLICES,dossierBibliotheques} from './toile.mjs';
import {RACINE_APP} from './moteurs.mjs';

const toile=path.join(DOSSIER_GABARITS,'plateau');
const modules=['build/three.module.js','build/three.core.js','examples/jsm/geometries/RoundedBoxGeometry.js','examples/jsm/environments/RoomEnvironment.js'];
const polices=['geist-600.woff2','geist-900.woff2','geist-mono-500.woff2','anton-400.woff2','playfair-display-800.woff2'];

export function reliefDisponible(){
  const moteur=path.join(dossierBibliotheques(),'three');
  return modules.every(n=>fs.lstatSync(path.join(moteur,n),{throwIfNoEntry:false})?.isFile());
}
export function servirViseur(req,res,nom,envoyerFichier){
  if(nom==='cadre'){
    const nonce=randomBytes(18).toString('base64');
    const page=fs.readFileSync(path.join(toile,'index.html'),'utf8')
      .replace(/<script>[\s\S]*?<\/script>/,'')
      .replace('<script type="importmap">','<script nonce="'+nonce+'" type="importmap">')
      .replaceAll('/lib/three/','/viseur-plateau/three/').replaceAll('/polices/','/viseur-plateau/')
      .replace('./plateau.js','./viseur.js');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'; base-uri 'none'; default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src data:; script-src 'self' 'nonce-"+nonce+"'"});
    return res.end(page);
  }
  let f;
  if(nom==='viseur.js')f=path.join(RACINE_APP,'public','plateau',nom);
  else if(['dessin.js','graphisme.js','relief.js','partition.js','son.js'].includes(nom))f=path.join(toile,nom);
  else if(polices.includes(nom))f=path.join(DOSSIER_POLICES,nom);
  else if(modules.some(m=>nom==='three/'+m))f=path.join(dossierBibliotheques(),nom);
  if(!f||!fs.lstatSync(f,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);return res.end();}
  // Origine opaque du cadre sans allow-same-origin.
  res.setHeader('Access-Control-Allow-Origin','null');
  res.setHeader('X-Content-Type-Options','nosniff');
  return envoyerFichier(req,res,f);
}
