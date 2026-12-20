// Exemples conçus pour Dérush. Ils entrent dans le brouillon sur un clic.
// Les fichiers viennent du logiciel, jamais d’un chemin donné par la fenêtre.
import fs from 'node:fs';
import path from 'node:path';
import {RACINE_APP} from './moteurs.mjs';
import {importerPiece,piecePlateau} from './plateau-objets.mjs';
import {planInitial,partitionInitiale,partitionPropre} from '../modeles/toiles/plateau/partition.js';

export const exemples=[
  {id:'equinoxe',nom:'Équinoxe',apercu:'sonde',description:'9 plans · 30 s · 24 i/s. De la montagne à la sonde en orbite.'},
  {id:'carnet',nom:'Carnet de voyage',apercu:'traversee',description:'3 plans · 12 s · 30 i/s. Ouvrir un carnet avec un lieu et un trajet.'},
  {id:'lancement',nom:'Fiche produit',apercu:'optique',description:'4 plans · 12 s · 30 i/s. Révéler les pièces puis présenter la marque.'},
];
const plan=(id,duree,titre,sousTitre,options={})=>({...planInitial(id),duree,titre,sousTitre,...options});
async function equinoxe(P){
  const piece=async(scene,format,...chemin)=>(
    await importerPiece(P,{scene,format,contenu:fs.readFileSync(path.join(RACINE_APP,...chemin)).toString('base64')})
  ).piece;
  const sonde=await piece('optique','glb','modeles','studio-mouvement','sonde.glb');
  const marque=await piece('signature','png','public','marque','derush-512.png');
  const modele=JSON.parse(piecePlateau(P,{scene:'optique',piece:sonde}).octets);
  const cible=modele.groupes.findIndex(x=>x.nom==='Antenne');
  // Les quantités du graphique proviennent du GLB construit par sonde.py.
  const noms={'#ecf2f7':'Céramique','#bfcbd8':'Aluminium','#284286':'Silicium','#fdad37':'Or','#14263a':'Joint','#27a6c5':'Verre'};
  const parMatiere=new Map();
  for(const g of modele.groupes){
    const nom=Object.hasOwn(noms,g.couleur)?noms[g.couleur]:'Autre';
    const n=g.indices?Buffer.from(g.indices,'base64').length/12:Buffer.from(g.positions,'base64').length/36;
    parMatiere.set(nom,(parMatiere.get(nom)??0)+n);
  }
  const lignes=[...parMatiere].sort((a,b)=>a[1]-b[1]).map(([nom,n])=>nom+' '+n);
  return {
    fps:24,bpm:96,
    brief:{
      histoire:'À la tombée du jour, une cabine au-dessus des sapins envoie la dernière lumière de la vallée à une sonde.',
      sensation:'Commencer en glissant, comme suspendu à un fil. Faire claquer le départ du rayon au milieu du film. Revenir au calme au moment où on découvre la sonde.',
      image:'Soleil orange, métal satiné, nuit bleu encre. La lumière se transforme en points turquoise. La sonde reste reconnaissable une fois ses pièces séparées.',
      limites:'Trente secondes. Utiliser uniquement les formes dessinées ici, la maquette de la sonde et la marque de Dérush.',
      controle:'Retrouver la cabine, le rayon puis la sonde. Vérifier la rencontre du rayon et du son. Relire les chiffres du modèle et la signature sur petit écran.',
    },
    plans:[
      plan('traversee',3.75,'Le dernier départ','À la tombée du jour',{legende:'',ralenti:.18}),
      plan('titre',2.5,'Équinoxe','De la vallée à l’orbite',{couleur:'#ff8745',son:'pulse',repere:.25,niveauSon:75}),
      plan('optique',3.75,'Capter la lumière','Dans l’objectif',{couleur:'#ff8745',ralenti:.28}),
      plan('etapes',3.75,'Le voyage du signal','Une image entre terre et ciel',{lignes:['Capter','Transmettre','Recevoir'],couleur:'#086a74',niveauSon:60}),
      plan('impact',2.5,'Transmission','Un faisceau dans la nuit',{couleur:'#ff783a',ralenti:.68}),
      plan('nuage',3.75,'Premier contact','La silhouette se précise',{piece:sonde,legende:'',couleur:'#33f2e8',zoom:1.13,camera:'glisser',angle:5}),
      plan('optique',3.75,'La sonde Équinoxe',modele.groupes.length+' pièces en mouvement',{piece:sonde,legende:'Antenne',cible,zoom:1.12,ralenti:.29}),
      plan('chiffres',3.75,modele.triangles.toLocaleString('fr-FR')+' triangles','La maquette, matière par matière',{lignes,couleur:'#086a74',niveauSon:60}),
      plan('signature',2.5,'Dérush','Studio mouvement',{piece:marque,repere:.25,niveauSon:80}),
    ],
  };
}
function carnet(){
  return {fps:30,bpm:120,plans:[
    plan('traversee',5,'Entre deux sommets','Carnet de voyage',{legende:'',camera:'approcher',couleur:'#ee5532'}),
    plan('etapes',4,'Par où commencer ?','Les trois haltes du jour',{lignes:['Le lac','La forêt','Le col'],couleur:'#086a74'}),
    plan('titre',3,'Au grand air','Jour 01',{couleur:'#ffa160',son:'silence'}),
  ]};
}
function lancement(){
  return {fps:30,bpm:120,musique:'rythmee',plans:[
    plan('titre',2,'Focale','Un regard de près',{couleur:'#fbae52'}),
    plan('optique',4,'50 mm','Chaque pièce trouve sa place',{couleur:'#fbae52'}),
    plan('etapes',3,'Faire le point','Trois gestes',{lignes:['Cadrer','Régler','Déclencher'],couleur:'#283460'}),
    plan('signature',3,'Focale','Atelier photo',{couleur:'#fbae52'}),
  ]};
}
export async function exemplePlateau(P,{exemple,format}){
  const exempleChoisi=exemples.find(x=>x.id===exemple);
  if(!exempleChoisi)throw Error('Choisis un exemple de la bibliothèque.');
  const contenu=exemple==='equinoxe'?await equinoxe(P):exemple==='carnet'?carnet():lancement();
  return partitionPropre({...partitionInitiale(),...contenu,format,nom:exempleChoisi.nom});
}
