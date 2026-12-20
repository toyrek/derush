// Les pièces arrivent par le sélecteur de fichiers de la fenêtre. La toile ne voit
// que des nombres et des couleurs ou un PNG réencodé, jamais le fichier d’origine.
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {identiteProjet} from './cahier-realisation.mjs';
import {FFMPEG,lancer} from './outils.mjs';
import {modele} from '../modeles/toiles/plateau/partition.js';

export const limitePiece=5_000_000;
const empreinte=b=>createHash('sha256').update(b).digest('hex');
const base64=t=>Buffer.from(t.buffer,t.byteOffset,t.byteLength).toString('base64');
const valide=(ok,raison='Ce fichier 3D est incomplet ou illisible.')=>{if(!ok)throw Error(raison);};
const entier=(v,max=limitePiece)=>Number.isInteger(v)&&v>=0&&v<=max;
const nombre=x=>Number.isFinite(x)&&Math.abs(x)<1e12;
const unitaire=x=>Number.isFinite(x)&&x>=0&&x<=1;
const vecteur=(v,n)=>{valide(Array.isArray(v)&&v.length===n&&v.every(nombre));return v;};
const lire=(table,i)=>{valide(Array.isArray(table)&&entier(i,table.length-1)&&table[i]&&typeof table[i]==='object');return table[i];};

// Les axes, l’origine et les dimensions sont communs à toutes les pièces du modèle.
function cadrer(jeux){
  const bas=[Infinity,Infinity,Infinity],haut=[-Infinity,-Infinity,-Infinity];
  for(const a of jeux)for(let i=0;i<a.length;i++){
    const j=i%3,n=a[i];
    valide(nombre(n),'Un sommet de la maquette est hors limites.');
    bas[j]=Math.min(bas[j],n);haut[j]=Math.max(haut[j],n);
  }
  const taille=Math.max(...haut.map((n,j)=>n-bas[j]));
  valide(taille>1e-12,'La maquette est vide ou trop petite.');
  const centre=haut.map((n,j)=>(n+bas[j])*.5);
  for(const a of jeux)for(let i=0;i<a.length;i++)a[i]=(a[i]-centre[i%3])*3.25/taille;
}

const identite=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function matrice(noeud){
  if(noeud.matrix!=null){
    const m=vecteur(noeud.matrix,16);
    valide(!noeud.rotation&&!noeud.translation&&!noeud.scale&&m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1);
    return m;
  }
  const [x,y,z,w]=vecteur(noeud.rotation??[0,0,0,1],4);
  valide(Math.abs(x*x+y*y+z*z+w*w-1)<.01);
  const [a,b,c]=vecteur(noeud.scale??[1,1,1],3);
  const [u,v,t]=vecteur(noeud.translation??[0,0,0],3);
  return [
    (1-2*(y*y+z*z))*a,2*(x*y+w*z)*a,2*(x*z-w*y)*a,0,
    2*(x*y-w*z)*b,(1-2*(x*x+z*z))*b,2*(y*z+w*x)*b,0,
    2*(x*z+w*y)*c,2*(y*z-w*x)*c,(1-2*(x*x+y*y))*c,0,
    u,v,t,1,
  ];
}
function composer(a,b){
  const m=Array(16).fill(0);
  for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)m[j*4+i]+=a[k*4+i]*b[j*4+k];
  valide(m.every(nombre));
  return m;
}
function matiere(g,i){
  const m=i==null?{}:lire(g.materials,i),base=m.pbrMetallicRoughness??{};
  const rgba=vecteur(base.baseColorFactor??[.68,.74,.78,1],4);
  const metal=base.metallicFactor??.22,rugosite=base.roughnessFactor??.55;
  valide(rgba.every(unitaire)&&unitaire(metal)&&unitaire(rugosite));
  const srgb=v=>Math.round(255*(v<.0031308?v*12.92:1.055*v**(1/2.4)-.055)).toString(16).padStart(2,'0');
  return {couleur:'#'+rgba.slice(0,3).map(srgb).join(''),metal,rugosite:Math.max(.05,rugosite)};
}

export function lireGlb(b){
  valide(Buffer.isBuffer(b)&&b.length>=40&&b.length<=limitePiece&&b.toString('latin1',0,4)==='glTF'&&b.readUInt32LE(4)===2&&b.readUInt32LE(8)===b.length,'Choisis une maquette GLB 2.0 de 5 Mo au plus.');
  const fin=20+b.readUInt32LE(12);
  valide(fin%4===0&&fin<=1_000_020&&fin+8<=b.length&&b.readUInt32LE(16)===0x4e4f534a&&b.readUInt32LE(fin+4)===0x004e4942);
  let g;
  try{g=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(20,fin)));}catch{throw Error('La description du GLB est illisible.');}
  const longueur=b.readUInt32LE(fin),debut=fin+8;
  valide(longueur%4===0&&debut+longueur===b.length&&g?.asset?.version==='2.0');
  const tampon=lire(g.buffers,0);
  valide(g.buffers.length===1&&!Object.hasOwn(tampon,'uri')&&entier(tampon.byteLength,longueur)&&longueur-tampon.byteLength<4,
    'Le GLB doit contenir sa géométrie dans un seul bloc interne.');
  valide(!g.images?.length&&!g.textures?.length&&!g.animations?.length&&!g.skins?.length&&!g.extensionsRequired?.length,
    'Exporte un GLB statique sans images, textures, animation ni compression. Les couleurs de base sont conservées.');
  let sommets=0,triangles=0;
  function donnees(num,indice){
    const a=lire(g.accessors,num),v=lire(g.bufferViews,a.bufferView);
    const n=a.count,octets=indice?({5121:1,5123:2,5125:4})[Number.isInteger(a.componentType)?a.componentType:0]:12;
    valide(octets&&v.buffer===0&&!v.extensions&&!a.sparse&&!a.normalized&&entier(n,600000)&&n>0&&
      (indice?a.type==='SCALAR':a.type==='VEC3'&&a.componentType===5126),'Exporte des positions non compressées et des faces triangulées.');
    const d=v.byteOffset??0,x=a.byteOffset??0,pas=v.byteStride??octets;
    valide(entier(d)&&entier(v.byteLength)&&d+v.byteLength<=tampon.byteLength&&entier(x)&&entier(pas,252)&&pas>=octets&&
      (v.byteStride==null||pas%4===0)&&x+(n-1)*pas+octets<=v.byteLength);
    return {n,pas,depart:debut+d+x,octets};
  }
  const groupes=[],vus=new Set();
  function visiter(num,parent,profondeur){
    valide(profondeur<48&&!vus.has(num)&&vus.size<1024,'Vérifie la hiérarchie des objets de la maquette.');
    vus.add(num);
    const noeud=lire(g.nodes,num),m=composer(parent,matrice(noeud));
    if(noeud.mesh!=null){
      const maillage=lire(g.meshes,noeud.mesh);
      valide(Array.isArray(maillage.primitives)&&maillage.primitives.length>0&&noeud.skin==null);
      for(const prim of maillage.primitives){
        valide(groupes.length<128,'Regroupe les éléments de la maquette en 128 pièces au plus.');
        valide(prim&&(prim.mode??4)===4&&!prim.targets&&!prim.extensions,'Le studio attend des triangles statiques.');
        const pos=donnees(prim.attributes?.POSITION,false);
        const ind=prim.indices==null?null:donnees(prim.indices,true);
        const total=ind?.n??pos.n;
        valide(total%3===0);
        sommets+=pos.n;triangles+=total/3;
        valide(sommets<=250000&&triangles<=200000,'Réduis la maquette à 250 000 sommets et 200 000 triangles au plus.');
        const positions=new Float32Array(pos.n*3);
        for(let i=0,k=pos.depart;i<pos.n;i++,k+=pos.pas){
          const x=b.readFloatLE(k),y=b.readFloatLE(k+4),z=b.readFloatLE(k+8);
          for(let j=0;j<3;j++)positions[i*3+j]=x*m[j]+y*m[4+j]+z*m[8+j]+m[12+j];
        }
        const nom=typeof noeud.name==='string'?noeud.name:typeof maillage.name==='string'?maillage.name:'';
        const item={nom:nom.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,64),positions,...matiere(g,prim.material)};
        if(ind){
          const indices=new Uint32Array(total);
          for(let i=0,k=ind.depart;i<total;i++,k+=ind.pas){
            const index=b.readUIntLE(k,ind.octets);
            valide(index<pos.n);indices[i]=index;
          }
          item.indices=base64(indices);
        }
        groupes.push(item);
      }
    }
    const enfants=noeud.children??[];
    valide(Array.isArray(enfants));
    for(const j of enfants)visiter(j,m,profondeur+1);
  }
  const racines=lire(g.scenes,g.scene??0).nodes;
  valide(Array.isArray(racines));
  for(const j of racines)visiter(j,identite,0);
  cadrer(groupes.map(item=>item.positions));
  for(const item of groupes)item.positions=base64(item.positions);
  return {groupes,triangles,sommets};
}

// Du relevé PLY, on garde les centres et éventuellement leur couleur.
// Les faces, les normales et les paramètres des ellipsoïdes ne servent pas à cet effet.
const formatsPly={float:[4,'readFloatLE'],double:[8,'readDoubleLE'],uchar:[1,'readUInt8'],char:[1,'readInt8'],
  short:[2,'readInt16LE'],ushort:[2,'readUInt16LE'],int:[4,'readInt32LE'],uint:[4,'readUInt32LE']};
export function lirePly(b){
  valide(Buffer.isBuffer(b)&&b.length<=limitePiece);
  const debut=/^ply\r?\n[\s\S]*?\nend_header\r?\n/.exec(b.subarray(0,16384).toString('latin1'))?.[0];
  valide(debut,'Le fichier PLY doit commencer par un en-tête lisible.');
  const lignes=debut.trim().split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/^(comment|obj_info) /.test(x));
  const binaire=lignes[1]==='format binary_little_endian 1.0';
  valide(binaire||lignes[1]==='format ascii 1.0','Choisis un PLY en texte ou en binaire petit-boutiste.');
  const n=Number(/^element vertex (\d+)$/.exec(lignes[2])?.[1]);
  valide(entier(n,100000)&&n>0,'Le relevé PLY doit commencer par 1 à 100 000 points.');
  let pas=0;
  const colonnes=new Map();
  for(const ligne of lignes.slice(3)){
    if(!ligne.startsWith('property '))break;
    const [,type,nom]=/^property (\w+) (\w+)$/.exec(ligne)??[];
    valide(Object.hasOwn(formatsPly,type)&&!colonnes.has(nom)&&colonnes.size<80,'Le format des colonnes du relevé PLY est inconnu.');
    const [taille,fonction]=formatsPly[type];
    colonnes.set(nom,{place:colonnes.size,decalage:pas,fonction});
    pas+=taille;
  }
  const axes=['x','y','z'],rgb=['red','green','blue'],dc=['f_dc_0','f_dc_1','f_dc_2'];
  const complet=champs=>champs.every(k=>colonnes.has(k));
  valide(complet(axes),'Il manque des coordonnées dans le relevé PLY.');
  const couleur=complet(rgb)?rgb:complet(dc)?dc:null;
  const positions=new Float32Array(3*n),teintes=couleur?new Float32Array(3*n):null;
  let depart=debut.length;
  if(binaire)valide(depart+n*pas<=b.length);
  for(let i=0;i<n;i++){
    let champs;
    if(!binaire){
      const retour=b.indexOf(10,depart);
      const fin=retour<0?b.length:retour;
      valide(fin>depart&&fin-depart<8192);
      champs=b.toString('latin1',depart,fin).trim().split(/\s+/);
      valide(champs.length===colonnes.size);
      depart=fin+1;
    }
    const valeur=k=>{
      const c=colonnes.get(k);
      const x=binaire?b[c.fonction](depart+pas*i+c.decalage):Number(champs[c.place]);
      valide(nombre(x));return x;
    };
    for(let j=0;j<3;j++){
      positions[3*i+j]=valeur(axes[j]);
      if(teintes){
        const x=valeur(couleur[j]);
        teintes[3*i+j]=Math.max(0,Math.min(1,couleur===dc?.5+.28209479*x:x/255));
      }
    }
  }
  cadrer([positions]);
  return {points:base64(positions),teintes:teintes?base64(teintes):undefined,sommets:n};
}

export async function nettoyerPng(b){
  valide(b.length>33&&b.subarray(0,16).toString('hex')==='89504e470d0a1a0a0000000d49484452','Choisis un logo au format PNG.');
  const largeur=b.readUInt32BE(16),hauteur=b.readUInt32BE(20);
  valide(largeur>0&&hauteur>0&&largeur<=4096&&hauteur<=4096&&largeur*hauteur<=9000000,'Réduis le PNG à 4 096 pixels de côté et 9 millions de pixels au plus.');
  const {out}=await lancer(FFMPEG,['-v','error','-xerror','-protocol_whitelist','pipe','-f','image2pipe','-c:v','png','-max_pixels','9000000','-i','pipe:0',
    '-map_metadata','-1','-frames:v','1','-vf','scale=min(2048\\,iw):min(2048\\,ih):force_original_aspect_ratio=decrease,format=rgba','-c:v','png','-f','image2pipe','pipe:1'],{dureeMax:15000,entree:b});
  valide(out.length>33,'Le décodeur ne reconnaît pas le PNG.');
  return out;
}
const racine=P=>path.join(DOSSIER_SUPPORT,'realisation','pieces-plateau',identiteProjet(P));
export function formatAccepte(scene,format){
  const s=modele(scene);
  return !!s&&(format==='png'&&s.logo||format==='glb'&&s.objet||format==='ply'&&s.id==='nuage');
}
export async function importerPiece(P,{scene,format,contenu}){
  valide(formatAccepte(scene,format),'Cette scène ne prend pas ce format de fichier.');
  valide(typeof contenu==='string'&&contenu.length<=Math.ceil(limitePiece/3)*4&&contenu.length%4===0&&!/[^a-zA-Z0-9+/=]/.test(contenu),'Choisis un fichier de 5 Mo au plus.');
  const b=Buffer.from(contenu,'base64');
  valide(b.length<=limitePiece&&b.toString('base64')===contenu,'Le transfert de ce fichier est incomplet.');
  const objet=format==='png'?null:format==='glb'?lireGlb(b):lirePly(b);
  const octets=objet?Buffer.from(JSON.stringify(objet)):await nettoyerPng(b);
  const piece=rangerPiece(P,octets);
  return {piece,format,octets:b.length,sommets:objet?.sommets,triangles:objet?.triangles,groupes:objet?.groupes?.length};
}

// Appelé uniquement avec les octets reconstruits par les lecteurs du studio.
export function rangerPiece(P,octets){
  const cle=empreinte(octets),dossier=racine(P);
  fs.mkdirSync(dossier,{recursive:true});
  const tmp=path.join(dossier,randomUUID()+'.part');
  try{
    fs.writeFileSync(tmp,octets,{flag:'wx'});
    fs.renameSync(tmp,path.join(dossier,cle));
  }finally{fs.rmSync(tmp,{force:true});}
  return cle;
}
export function piecePlateau(P,{scene,piece,cible}){
  if(piece==null)return null;
  valide(typeof piece==='string'&&/^[a-f0-9]{64}$/.test(piece));
  const f=path.join(racine(P),piece);
  const st=fs.lstatSync(f,{throwIfNoEntry:false});
  valide(st?.isFile()&&st.size<=20_000_000,'Cette pièce manque dans le projet. Choisis de nouveau son fichier.');
  const octets=fs.readFileSync(f);
  valide(empreinte(octets)===piece,'Cette pièce a changé. Choisis de nouveau son fichier.');
  const format=octets[0]===137?'png':octets.subarray(0,10).toString().startsWith('{"points"')?'ply':'glb';
  valide(formatAccepte(scene,format),'Cette pièce ne convient pas à la scène.');
  if(scene==='optique'&&cible!=null)valide(entier(cible,JSON.parse(octets).groupes.length-1),'Choisis un élément présent dans la maquette.');
  return {nom:format==='png'?'logo.png':'objet.json',octets,format};
}
