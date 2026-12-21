// Le dessin courant est immuable tant que le trait n’est pas terminé.
// Le son et l’affichage lisent la même horloge, même après un ralentissement de la fenêtre.
import {largeur,hauteur,durees} from './poses-anime.js';
import {bruitage,frequenceAnime} from './ponctuation-anime.js';
import {toile} from './dessins-anime.js';

export function bancAnime(o,{plan,choisir,couleur,epaisseur,modifier,peindre,teinter}){
  const cadre=o.lire('[data-an-cadre]'),g=cadre.getContext('2d',{alpha:false});
  const tete=o.lire('[data-an-tete]'),compteur=o.lire('[data-an-compteur]'),lire=o.lire('[data-an=lire]');
  const pellicule=o.lire('.an-bande');
  let horloge,son,numero=0,tour=0,lecture=false,trait=null,debut=null;
  const maintenant=()=>horloge?.state==='running'?horloge.currentTime:performance.now()/1000;
  function montrer(n,defiler=false){
    const p=plan(),d=durees(p.dessins);
    numero=Math.max(0,Math.min(d.images-1,n));
    const i=d.indice(numero);
    const dessin=p.dessins[i];
    g.drawImage(trait?.toile??dessin.image,0,0);
    if(!lecture&&teinter()){
      g.save();g.globalAlpha=.24;
      if(i&&!p.dessins[i-1].coupe)g.drawImage(p.dessins[i-1].image,0,0);
      if(!dessin.coupe&&p.dessins[i+1])g.drawImage(p.dessins[i+1].image,0,0);
      g.restore();
    }
    tete.max=d.images-1;tete.value=numero;
    tete.setAttribute('aria-valuetext','Image '+(numero+1)+' sur '+d.images);
    compteur.textContent=String(numero+1).padStart(2,'0')+' / '+String(d.images).padStart(2,'0');
    const ancien=pellicule.querySelector('[aria-current=true]'),b=pellicule.children[i];
    if(ancien!==b||defiler){
      ancien?.removeAttribute('aria-current');b?.setAttribute('aria-current','true');
      if(b){
        const x=b.getBoundingClientRect(),r=pellicule.getBoundingClientRect();
        if(x.left<r.left||x.right>r.right)pellicule.scrollLeft+=x.left-r.left-(r.width-x.width)/2;
      }
    }
    choisir(i,lecture);
  }
  function arreter(){
    tour++;lecture=false;debut=null;
    if(son){son.stop();son.disconnect();son=null;}
    lire.innerHTML=o.ic('lire');lire.title='Lire';lire.setAttribute('aria-label','Lire');
  }
  function position(n){
    arreter();montrer(n,true);
  }
  async function basculer(){
    if(lecture){position(numero);return;}
    const p=plan(),d=durees(p.dessins),piste=bruitage(p);
    if(numero===d.images-1)numero=0;
    const jeton=++tour;
    if(piste){
      horloge??=new AudioContext({sampleRate:frequenceAnime});
      await horloge.resume();
      if(jeton!==tour||!o.actif())return;
      const tampon=horloge.createBuffer(2,piste.nombre,frequenceAnime);
      tampon.copyToChannel(piste.gauche,0);tampon.copyToChannel(piste.droite,1);
      son=horloge.createBufferSource();son.buffer=tampon;son.loop=true;son.connect(horloge.destination);
    }
    lecture=true;
    lire.innerHTML=o.ic('pause');lire.title='Pause';lire.setAttribute('aria-label','Pause');
    const depart=maintenant();
    debut=depart-numero/p.fps;
    son?.start(depart,numero/p.fps);
    montrer(numero);
    function avancer(){
      if(jeton!==tour)return;
      if(!o.actif()){arreter();return;}
      const n=Math.floor(Math.max(0,maintenant()-debut)*p.fps)%d.images;
      if(n!==numero)montrer(n);
      requestAnimationFrame(avancer);
    }
    requestAnimationFrame(avancer);
  }
  const aller=i=>position(durees(plan().dessins).debuts[i]??0);
  tete.oninput=()=>position(Number(tete.value));
  const point=e=>{
    const r=cadre.getBoundingClientRect();
    return [(e.clientX-r.left)*largeur/r.width,(e.clientY-r.top)*hauteur/r.height];
  };
  cadre.onpointerdown=e=>{
    if(!peindre()||e.button!==0||trait||lecture)return;
    const p=plan(),indice=durees(p.dessins).indice(numero);
    const t=toile(p.dessins[indice].image),c=t.getContext('2d');
    const [x,y]=point(e);
    cadre.setPointerCapture(e.pointerId);
    c.lineCap=c.lineJoin='round';c.lineWidth=epaisseur();c.fillStyle=c.strokeStyle=couleur();
    c.beginPath();c.arc(x,y,c.lineWidth/2,0,Math.PI*2);c.fill();
    c.beginPath();c.moveTo(x,y);
    trait={id:e.pointerId,toile:t,c,indice};
    montrer(numero);
  };
  cadre.onpointermove=e=>{
    if(trait?.id!==e.pointerId)return;
    const {c}=trait;
    for(const ev of e.getCoalescedEvents?.()||[e])c.lineTo(...point(ev));
    c.lineTo(...point(e));c.stroke();
    c.beginPath();c.moveTo(...point(e));montrer(numero);
  };
  cadre.onpointerup=e=>{
    if(trait?.id!==e.pointerId)return;
    const t=trait;trait=null;
    if(peindre())modifier(t.indice,t.toile);
    else montrer(numero);
  };
  cadre.onlostpointercapture=cadre.onpointercancel=e=>{
    if(trait&&trait.id===e.pointerId){trait=null;montrer(numero);}
  };
  const suspendre=()=>{
    if(document.hidden&&lecture)position(numero);
  };
  document.addEventListener('visibilitychange',suspendre);
  return {aller,position,basculer,arreter,rafraichir:()=>montrer(numero),image:()=>numero,
    fermer(){document.removeEventListener('visibilitychange',suspendre);arreter();horloge?.close().catch(()=>{});}};
}
