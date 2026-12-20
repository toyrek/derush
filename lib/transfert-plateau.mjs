// Une copie modifiable et autonome. Chaque pièce apparaît une seule fois.
// Le document transporte les données du dessin, sans chemin ni fichier source.
import {createHash} from 'node:crypto';
import {partitionPropre} from '../modeles/toiles/plateau/partition.js';
import {piecePlateau,rangerPiece,formatAccepte,nettoyerPng} from './plateau-objets.mjs';

export const limiteTransfert=24_000_000;
const format='derush-mouvement-1';
const empreinte=b=>createHash('sha256').update(b).digest('hex');
function exiger(test,raison='Une pièce du découpage est incomplète ou illisible.'){
  if(!test)throw Error(raison);
}
function taille(n){
  exiger(n<=limiteTransfert,'Le découpage complet dépasse 24 Mo. Exporte les réglages seuls et joins les fichiers séparément.');
}
export function empaqueter(P,p){
  const partition=partitionPropre(p);
  const x={format,partition,pieces:{}};
  let octets=Buffer.byteLength(JSON.stringify(x));
  for(const plan of partition.plans){
    if(!plan.piece)continue;
    const piece=piecePlateau(P,plan);
    if(Object.hasOwn(x.pieces,plan.piece))continue;
    const {format,octets:b}=piece;
    const contenu=format==='png'?b.toString('base64'):JSON.parse(b);
    const valeur={format,contenu};
    octets+=Buffer.byteLength(JSON.stringify(valeur))+68;
    taille(octets);
    x.pieces[plan.piece]=valeur;
  }
  taille(Buffer.byteLength(JSON.stringify(x)));
  return x;
}

// Un identifiant ne suffit pas à vérifier les formes, une autre personne a pu
// fabriquer tout le document. Reconstruire seulement les champs attendus.
function decoder(s,max){
  exiger(typeof s==='string'&&s.length>0&&s.length<=4*Math.ceil(max/3));
  const b=Buffer.from(s,'base64');
  exiger(b.length<=max&&b.toString('base64')===s);
  return b;
}
function triplets(s,max,couleur=false){
  const b=decoder(s,12*max);
  exiger(b.length%12===0);
  for(let i=0;i<b.length;i+=4){
    const x=b.readFloatLE(i);
    exiger(couleur?x>=0&&x<=1:Math.abs(x)<=1.626);
  }
  return b.length/12;
}
const unitaire=x=>Number.isFinite(x)&&x>=0&&x<=1;
function geometrie(format,o){
  if(format==='ply'){
    const sommets=triplets(o?.points,100000);
    if(o.teintes!==undefined)exiger(triplets(o.teintes,sommets,true)===sommets);
    return {points:o.points,teintes:o.teintes,sommets};
  }
  exiger(format==='glb'&&Array.isArray(o?.groupes)&&o.groupes.length>0&&o.groupes.length<=128);
  let sommets=0,triangles=0;
  const groupes=o.groupes.map(g=>{
    const {nom,positions,couleur,metal,rugosite,indices}=g??{};
    exiger(typeof nom==='string'&&nom.length<=64&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(nom));
    exiger(typeof couleur==='string'&&/^#[a-f0-9]{6}$/.test(couleur)&&unitaire(metal)&&unitaire(rugosite)&&rugosite>=.05);
    const n=triplets(positions,250000-sommets);
    let total=n;
    if(indices!==undefined){
      const b=decoder(indices,12*(200000-triangles));
      exiger(b.length%12===0);
      for(let i=0;i<b.length;i+=4)exiger(b.readUInt32LE(i)<n);
      total=b.length/4;
    }
    exiger(total%3===0);
    sommets+=n;triangles+=total/3;
    exiger(triangles<=200000);
    return {nom,positions,couleur,metal,rugosite,indices};
  });
  return {groupes,triangles,sommets};
}

export async function ouvrirCopie(P,x,verifier){
  exiger(x?.format===format&&x.pieces&&typeof x.pieces==='object'&&!Array.isArray(x.pieces),'Choisis un découpage du Studio mouvement.');
  const partition=partitionPropre(x.partition);
  const attendues=new Set(partition.plans.map(l=>l.piece).filter(Boolean));
  exiger(Object.keys(x.pieces).length===attendues.size,'Le nombre de pièces diffère du découpage.');
  const jeu=new Map();
  let poids=0;
  for(const cle of attendues){
    exiger(Object.hasOwn(x.pieces,cle));
    const {format,contenu}=x.pieces[cle]??{};
    const objet=format==='png'?null:geometrie(format,contenu);
    let octets=objet?Buffer.from(JSON.stringify(objet)):decoder(contenu,18_000_000);
    poids+=octets.length;
    taille(poids);
    exiger(empreinte(octets)===cle,'Une pièce du découpage a changé.');
    for(const l of partition.plans.filter(l=>l.piece===cle)){
      exiger(formatAccepte(l.scene,format));
      if(l.scene==='optique')exiger(l.cible<objet.groupes.length,'Le repère vise une pièce inconnue.');
    }
    if(!objet){
      // La copie vient du studio, son logo a déjà été limité à 2 048 px.
      exiger(octets.length>33&&octets.readUInt32BE(16)<=2048&&octets.readUInt32BE(20)<=2048);
      octets=await nettoyerPng(octets);
      verifier();
    }
    jeu.set(cle,octets);
  }
  // Rien n’est posé avant d’avoir relu la dernière pièce et revérifié la vidéo.
  verifier();
  const cles=new Map();
  for(const [cle,b] of jeu)cles.set(cle,rangerPiece(P,b));
  for(const plan of partition.plans)if(plan.piece)plan.piece=cles.get(plan.piece);
  return {partition,absentes:[],pieces:jeu.size};
}
