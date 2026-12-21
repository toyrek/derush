// Une toile immuable par dessin. Une retouche duplique seulement celui qu’on touche.
import {largeur,hauteur,octets,maximum,limitePlan,limiteReglages,reglerFeuille} from './poses-anime.js';
import {dessinerLanterne} from './exemple-lanterne.js';
import {dessinerEnvol} from './exemple-envol.js';

export function toile(original){
  const c=document.createElement('canvas');
  c.width=largeur;c.height=hauteur;
  const g=c.getContext('2d',{alpha:false,willReadFrequently:true});
  if(original)g.drawImage(original,0,0);
  else{g.fillStyle='#fff9eb';g.fillRect(0,0,largeur,hauteur);}
  return c;
}
export function premierEnvol(){
  const dessins=Array.from({length:16},(_,i)=>{
    const image=toile();
    dessinerEnvol(image,i/15);
    return {image,duree:2,coupe:false};
  });
  return {nom:'Premier envol',texte:'Un héron blanc abaisse ses ailes au-dessus du lac. Caméra fixe.',
    son:'envol',accent:7,fps:24,pas:2,largeur:1920,anime4k:false,etapes:16,mouvement:12,graine:148,dessins};
}
export function ventDuSoir(){
  const dessins=[0,1].map(t=>{
    const image=toile();
    dessinerLanterne(image,t);
    return {image,duree:3,coupe:false};
  });
  return {nom:'Vent du soir',texte:'Une lanterne en papier se balance doucement vers la droite. Caméra fixe, nuit de fête.',
    son:'carillon',accent:0,fps:24,pas:2,largeur:1920,anime4k:false,etapes:50,mouvement:10,graine:831,dessins};
}
function decoder(rvb){
  let s;
  try{
    if(typeof rvb!=='string'||rvb.length!==octets*4/3)throw Error();
    s=atob(rvb);
    if(s.length!==octets)throw Error();
  }catch{throw Error('Un dessin est incomplet. La feuille est intacte.');}
  const c=toile(),g=c.getContext('2d'),im=g.createImageData(largeur,hauteur),b=im.data;
  for(let i=0,k=0;i<octets;i+=3,k+=4){
    b[k]=s.charCodeAt(i);b[k+1]=s.charCodeAt(i+1);b[k+2]=s.charCodeAt(i+2);b[k+3]=255;
  }
  g.putImageData(im,0,0);return c;
}
function encoder(c){
  const b=c.getContext('2d').getImageData(0,0,largeur,hauteur).data;
  const p=new Uint8Array(octets);
  for(let i=0,k=0;i<octets;i+=3,k+=4){p[i]=b[k];p[i+1]=b[k+1];p[i+2]=b[k+2];}
  let texte='';
  for(let k=0;k<octets;k+=16384)texte+=String.fromCharCode(...p.subarray(k,k+16384));
  return btoa(texte);
}
export const lireFeuille=p=>reglerFeuille(p,d=>({image:decoder(d.rvb)}));
export const envoyerFeuille=p=>reglerFeuille(p,d=>({rvb:encoder(d.image)}));

export function avecIntervalles(p,indice,intervalles){
  if(intervalles.length!==14)throw Error('Il manque des intervalles.');
  const d=intervalles.map(rvb=>({image:decoder(rvb),duree:p.pas,coupe:false}));
  const dessins=p.dessins.slice();
  dessins.splice(indice+1,0,...d);
  return {...p,dessins,accent:p.accent>indice?p.accent+14:p.accent};
}
export function seulementLesCles(p){
  const dessins=[{...p.dessins[0],coupe:false},{...p.dessins.at(-1),coupe:false}];
  return {...p,dessins,accent:p.accent===0?0:1};
}

async function photo(f){
  if(f.size>32*1024*1024)throw Error('Une image dépasse 32 Mo. Réduis-la avant de la reprendre.');
  const b=new Uint8Array(await f.slice(0,16).arrayBuffer());
  const png=b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71;
  const jpg=b[0]===255&&b[1]===216&&b[2]===255;
  const webp=String.fromCharCode(...b.slice(0,4),...b.slice(8,12))==='RIFFWEBP';
  if(!png&&!jpg&&!webp)throw Error('Choisis des dessins en PNG, JPEG ou WebP.');
  let source;
  try{
    source=await createImageBitmap(f);
    if(!source.width||!source.height||source.width*source.height>50000000)throw Error();
    const c=toile(),g=c.getContext('2d'),rapport=Math.min(largeur/source.width,hauteur/source.height);
    const w=source.width*rapport,h=source.height*rapport;
    g.imageSmoothingQuality='high';
    g.drawImage(source,(largeur-w)/2,(hauteur-h)/2,w,h);
    return c;
  }catch{throw Error('Un dessin est trop grand ou illisible. La feuille est intacte.');}
  finally{source?.close();}
}

export async function importerDessins(p,fichiers,mode,indice){
  const liste=Array.from(fichiers);
  // La copie autonome ne contient que des pixels. Aucun fichier voisin n’est ouvert.
  const copie=liste.find(f=>/\.json$/i.test(f.name)&&!/^feuille\.json$/i.test(f.name));
  if(copie){
    if(mode!=='ouvrir'||liste.length!==1)throw Error('Ouvre le fichier Plan.derush.json seul.');
    if(copie.size>limitePlan)throw Error('Ce fichier dépasse la taille maximale d’un plan.');
    let x;
    try{x=JSON.parse(await copie.text());}catch{throw Error('Le fichier du plan est illisible.');}
    if(x?.format!=='derush-dessin'||x.version!==1)throw Error('Choisis le fichier Plan.derush.json du dessin animé.');
    return lireFeuille(x.plan);
  }
  const fiche=liste.find(f=>/^feuille\.json$/i.test(f.name));
  const images=liste.filter(f=>f!==fiche).sort((a,b)=>a.name.localeCompare(b.name,'fr',{numeric:true}));
  if(!images.length||images.length>maximum)throw Error('Sélectionne entre 1 et 32 images.');
  if(fiche){
    if(mode!=='ouvrir'||fiche.size>limiteReglages)throw Error('Pour restaurer le plan, ouvre ensemble Feuille.json et tous ses dessins.');
    let x;
    try{x=JSON.parse(await fiche.text());}catch{throw Error('Feuille.json est illisible.');}
    if(x?.version!==1||x.largeur!==largeur||x.hauteur!==hauteur||!Array.isArray(x.dessins)||x.dessins.length!==images.length)
      throw Error('Choisis Feuille.json et tous les PNG de cette série.');
    const plan=reglerFeuille({...x.reglages,dessins:x.dessins},(d,i)=>{
      const nom='Dessin.'+String(i+1).padStart(4,'0')+'.png';
      if(d.fichier!==nom||images[i].name.toLowerCase()!==nom.toLowerCase())throw Error('Il manque '+nom+'.');
      return {};
    });
    for(const [i,d] of plan.dessins.entries())d.image=await photo(images[i]);
    return plan;
  }
  if(mode==='ouvrir'){
    const dessins=[];
    for(const f of images)dessins.push({image:await photo(f),duree:p.pas,coupe:false});
    return {...p,nom:images[0].name.replace(/\.[^.]+$/,'').slice(0,70),dessins,texte:'',son:'silence',accent:0};
  }
  if(mode==='remplacer'&&images.length!==1)throw Error('Choisis un seul dessin pour remplacer la case.');
  const dessins=p.dessins.slice(),vus=new Set();
  for(const f of images){
    const numero=mode==='remplacer'?indice:Number(/^Dessin\.(\d{4})\.png$/i.exec(f.name)?.[1])-1;
    if(!dessins[numero]||vus.has(numero))throw Error('Garde les noms des PNG numérotés de ce plan, par exemple Dessin.0001.png.');
    vus.add(numero);dessins[numero]={...dessins[numero],image:await photo(f)};
  }
  return {...p,dessins};
}
