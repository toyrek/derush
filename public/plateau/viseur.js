// Ce petit cadre sans accès à la fenêtre reçoit seulement le plan choisi.
// Une horloge absolue permet de sauter directement à l’image demandée.
import {dessinerScene} from './dessin.js';
import {dimensions} from './partition.js';

let canal,dessin,enAttente,occupe=false,jeton=0,rendu,leger;
function vignette(){
  const source=document.querySelector('canvas'),v=document.createElement('canvas');
  v.width=144;v.height=96;
  const c=v.getContext('2d'),f=Math.min(v.width/source.width,v.height/source.height);
  const w=Math.round(f*source.width),h=Math.round(f*source.height);
  c.fillStyle='#0b0c0f';c.fillRect(0,0,v.width,v.height);
  c.drawImage(source,(v.width-w)/2,(v.height-h)/2,w,h);
  return v.toDataURL('image/jpeg',.88);
}
function montrer(x){
  if(!dessin)return;
  try{
    dessin.image(x.t);
    const apercu=x.plan?vignette():null;
    canal.postMessage({id:jeton,texte:window.plusPetitTexte,mesures:window.mesuresPlateau,apercu});
  }catch{canal.postMessage({id:jeton,erreur:'Aperçu indisponible pour cette image.'});}
}
async function construire(){
  if(occupe)return;
  occupe=true;
  while(enAttente){
    const x=enAttente;enAttente=null;
    jeton=x.id;
    try{
      dessin?.relief?.liberer();dessin=null;
      if(rendu&&leger!==x.plan.leger){rendu.dispose();rendu.forceContextLoss();rendu=null;}
      leger=x.plan.leger;
      const [largeur,hauteur]=dimensions(x,432);
      const opts={largeur,hauteur,rendu};
      if(x.plan.piece){
        if(!x.piece)throw Error('Choisis de nouveau la pièce du plan.');
        if(x.plan.scene==='signature')opts.logoPng='data:image/png;base64,'+x.piece;
        else opts.donnees=x.piece;
      }
      dessin=await dessinerScene({...x,...opts});
      rendu=dessin.relief?.rendu??rendu;
      montrer(x);
    }catch(e){
      canal.postMessage({id:x.id,erreur:/^(Vérifie|Choisis|Prépare|Pour chaque|Chaque |Le dessin)/.test(e.message)?e.message:'Aperçu indisponible. Vérifie le moteur de rendu ou essaie le calcul du plan.'});
    }
  }
  occupe=false;
}
window.addEventListener('message',e=>{
  if(e.source!==window.parent||canal||!e.ports[0])return;
  canal=e.ports[0];
  canal.onmessage=({data:x})=>{
    if(x.plan){enAttente=x;construire();}
    else if(x.id===jeton)montrer(x);
  };
  canal.postMessage({pret:true});
});
