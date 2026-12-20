import {modele,planPropre,instant} from './partition.js';
import {atelierGraphique} from './graphisme.js';

// Même cadre et mêmes calculs dans le viseur et à l’export.
export async function dessinerScene({plan:source,fps,graine:base,alpha:transparent,largeur,hauteur,donnees,logoPng,rendu}){
  const plan=planPropre(source,fps),scene=modele(plan.scene);
  const alpha=!!(scene.alpha&&transparent);
  const graine=base+plan.variation*101;
  const toile=document.querySelector('canvas'),L=toile.width=largeur,H=toile.height=hauteur;
  const facteur=Math.min(L,H)/1000,w=L/facteur,h=H/facteur;
  const c=toile.getContext('2d',{alpha:true});
  await Promise.all(['Geist','Gras','Mono','Affiche','Roman'].map(police=>document.fonts.load('40px '+police)));
  const contexte={rendu,donnees,plan,scene,c,L,H,w,h,facteur,alpha,graine,debout:H>L};
  if(plan.piece&&scene.logo){
    const logo=new Image();
    logo.src=logoPng??'./logo.png';
    await logo.decode();
    contexte.logo=logo;
  }
  const graphisme=atelierGraphique(contexte);
  const relief=scene.relief?await (await import('./relief.js')).preparerRelief(contexte):null;
  window.bilanPlateau=null;
  window.mesuresPlateau=null;
  const image=t=>{
    const temps=instant(plan,t);
    c.resetTransform();c.clearRect(0,0,L,H);
    c.save();
    c.scale(facteur,facteur);
    const position=relief?.(temps);
    graphisme(temps,position);
    c.restore();
    const valeurs=window.mesuresPlateau??{};
    const max=window.bilanPlateau??={triangles:0,points:0,appels:0,texte:null};
    for(const k of ['triangles','points','appels'])max[k]=Math.max(max[k],valeurs[k]??0);
    if(window.plusPetitTexte!=null)max.texte=Math.min(max.texte??Infinity,window.plusPetitTexte);
  };
  return {image,plan,relief};
}
