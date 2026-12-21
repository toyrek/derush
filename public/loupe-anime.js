// Le dessin et le MP4 en pause sont cadrés sur la même zone. Le MP4 est lu dans le lecteur local.
import {largeur,hauteur} from './poses-anime.js';

export function loupeAnime(lire,film,original){
  const bouton=lire('[data-relire=loupe]'),cadre=lire('[data-an-loupe]'),details=lire('[data-an-details]');
  const avant=lire('[data-an-original]'),apres=lire('[data-an-final]');
  const borner=(v,min,max)=>Math.max(min,Math.min(v,max));
  let x=largeur/2,y=hauteur/2;
  const w=80,h=45;
  function centrer(){
    const a=borner(Math.round(x-w/2),0,largeur-w),b=borner(Math.round(y-h/2),0,hauteur-h);
    cadre.style.setProperty('--x',a/largeur*100+'%');
    cadre.style.setProperty('--y',b/hauteur*100+'%');
    cadre.style.setProperty('--w',w/largeur*100+'%');
    cadre.style.setProperty('--h',h/hauteur*100+'%');
    return [a,b];
  }
  function montrer(){
    if(cadre.hidden)return;
    const [a,b]=centrer();
    const pret=film.readyState>=2&&!film.seeking;
    details.classList.toggle('an-attente',!pret);
    if(!pret)return;
    const dessin=original();
    for(const [toile,image,echelle] of [[avant,dessin,1],[apres,film,film.videoWidth/largeur]]){
      const g=toile.getContext('2d',{alpha:false});
      g.imageSmoothingEnabled=toile===apres;
      g.drawImage(image,a*echelle,b*echelle,w*echelle,h*echelle,0,0,toile.width,toile.height);
    }
  }
  function activer(actif){
    if(actif)film.pause();
    bouton.setAttribute('aria-pressed',String(actif));
    bouton.textContent=actif?'Fermer la loupe':'Loupe';
    cadre.hidden=details.hidden=!actif;
    if(actif){montrer();cadre.focus({preventScroll:true});}
  }
  function viser(e){
    const r=cadre.getBoundingClientRect();
    x=borner((e.clientX-r.left)*largeur/r.width,w/2,largeur-w/2);
    y=borner((e.clientY-r.top)*hauteur/r.height,h/2,hauteur-h/2);
    montrer();
  }
  cadre.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    cadre.setPointerCapture(e.pointerId);viser(e);
  };
  cadre.onpointermove=e=>{if(cadre.hasPointerCapture(e.pointerId))viser(e);};
  cadre.onkeydown=e=>{
    const deltas={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
    if(!Object.hasOwn(deltas,e.key))return;
    e.preventDefault();e.stopPropagation();
    const [dx,dy]=deltas[e.key],pas=e.shiftKey?16:4;
    x=borner(x+dx*pas,w/2,largeur-w/2);y=borner(y+dy*pas,h/2,hauteur-h/2);
    montrer();
  };
  film.addEventListener('play',()=>{if(!cadre.hidden)activer(false);});
  for(const evenement of ['loadeddata','seeking','seeked','timeupdate'])film.addEventListener(evenement,montrer);
  bouton.onclick=()=>activer(cadre.hidden);
}
