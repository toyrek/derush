// Meta SAM 2.1 Hiera Tiny, conversion ONNX de la communauté ONNX (Apache 2.0).
// Les quatre fichiers indissociables sont vérifiés avant publication dans le moteur.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DOSSIER_VISION, etatVisionPC, telechargerVerifie} from './moteurs.mjs';
import {exiger} from './higgsfield-reglages.mjs';

export const revisionSam='b9034919d2d898944252ac8984061e0efa48ed21';
const origine='https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX/resolve/'+revisionSam+'/onnx/';
const fichiers=[
  ['prompt_encoder_mask_decoder.onnx',213114,'874414704c5d686db7d206a35f6e15d26563d50c8c4468fccc6739bd7e491dcf'],
  ['prompt_encoder_mask_decoder.onnx_data',20958208,'e9874d900dd4134ed60eab1e97910327c2419e0b2954485d8fd6e7f1a1470f47'],
  ['vision_encoder.onnx',354238,'4f30aacd3aaefbca81a0b7fe4c1fc96345570ea0a6f80ced599493d1b3be2e8c'],
  ['vision_encoder.onnx_data',134084864,'e83df9866a5afe68ea7f0f721f18f65137fc3acbf0da1c74e946d363e09c69cc']
];
export const dossierSam=path.join(DOSSIER_VISION,'sam-2.1-tiny-'+revisionSam.slice(0,8));
function presents(dossier) {
  try {
    return fs.lstatSync(dossier).isDirectory() && fichiers.every(([nom,octets])=>{
      const s=fs.lstatSync(path.join(dossier,nom));
      return s.isFile()&&s.nlink===1&&s.size===octets;
    });
  } catch{return false;}
}
const octets=fichiers.reduce((a,x)=>a+x[1],0);
let installation=null;
export function etatSam() {
  const vision=etatVisionPC().pret;
  return {vision,pret:vision&&presents(dossierSam),en_cours:!!installation,octets};
}
export async function verifierSam(dossier=dossierSam) {
  exiger(presents(dossier),'Installe le masque Meta SAM 2.1 dans les effets locaux.');
  for(const [nom,,attendu] of fichiers) {
    const h=createHash('sha256');
    for await(const b of fs.createReadStream(path.join(dossier,nom)))h.update(b);
    exiger(h.digest('hex')===attendu,'Un fichier du masque SAM 2.1 a changé. Vérifie le moteur.');
  }
}
async function installer(copie) {
  exiger(etatSam().vision,'Installe d’abord le moteur Vision de Dérush sur cet ordinateur.');
  if(etatSam().pret){await verifierSam();return;}
  exiger(fs.lstatSync(DOSSIER_VISION).isDirectory()&&!fs.lstatSync(dossierSam,{throwIfNoEntry:false}),
    'Le dossier du masque est déjà utilisé. Vérifie le moteur Vision.');
  const d=fs.mkdtempSync(path.join(DOSSIER_VISION,'sam-temp-'));
  try {
    for(const [nom,taille,sha256] of fichiers) {
      await telechargerVerifie(origine+nom,path.join(d,nom),{octets:taille,sha256},undefined,copie?path.join(copie,nom):null);
    }
    await verifierSam(d);
    fs.writeFileSync(path.join(d,'SOURCE.md'),'Meta SAM 2.1 Hiera Tiny · Apache-2.0\nhttps://github.com/facebookresearch/sam2\n'+origine+'\n',{flag:'wx'});
    fs.renameSync(d,dossierSam);
  } finally {
    if(fs.lstatSync(d,{throwIfNoEntry:false})?.isDirectory()) {
      for(const [nom] of fichiers)fs.rmSync(path.join(d,nom),{force:true});
      try{fs.rmdirSync(d);}catch{/* un fichier inconnu reste en place */}
    }
  }
}
export async function installerSam(copie=null) {
  installation??=installer(copie).finally(()=>{installation=null;});
  await installation;
  return etatSam();
}
