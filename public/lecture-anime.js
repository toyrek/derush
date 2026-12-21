// Les boutons restent hors de l’image, même pendant la lecture. Le curseur compte à partir de 1.
export function lecteurAnime(cadre,{fps,images,audio},pointage=()=>{}){
  const film=cadre.querySelector('video');
  const commandes=document.createElement('div');
  commandes.className='an-commandes';
  commandes.setAttribute('role','group');
  commandes.setAttribute('aria-label','Lire le film');
  const bouton=(nom,titre,trace)=>`<button type="button" data-lecture="${nom}" title="${titre}" aria-label="${titre}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${trace}"/></svg></button>`;
  const depart='M6 4L20 12 6 20Z',pause='M8 5V19M16 5V19',rejouer='M3 4v6h6M3 10a9 9 0 1 1 1 7';
  const volume='M3 9h4l5-4v14l-5-4H3Z',ondes='M16 9q3 3 0 6M19 6q6 6 0 12';
  commandes.innerHTML=`${bouton('lire','Lire',depart)}
    <input type="range" min="1" value="1" step="1" aria-label="Image du film">
    <span data-compteur></span>
    ${bouton('boucle','Lire en boucle','M4 10V8a3 3 0 0 1 3-3h13l-3-3M20 5l-3 3M20 14v2a3 3 0 0 1-3 3H4l3 3M4 19l3-3')}
    ${bouton('son','Couper le son',volume+ondes)}
    ${bouton('plein','Plein écran','M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')}`;
  const lire=s=>commandes.querySelector(s),choix=nom=>lire('[data-lecture='+nom+']');
  const barre=lire('input'),compteur=lire('[data-compteur]');
  const jeu=choix('lire'),boucle=choix('boucle'),son=choix('son'),plein=choix('plein');
  const indice=()=>Math.min(images-1,Math.max(0,Math.floor(film.currentTime*fps+.00001)));
  let derniere=-1,rappel;
  function indiquer(n=indice()){
    if(n===derniere)return;
    derniere=n;
    barre.value=n+1;
    barre.setAttribute('aria-valuetext','Image '+(n+1)+' sur '+images);
    compteur.textContent=(n+1)+' / '+images;
    pointage(n);
  }
  function viser(n){
    film.pause();
    const i=Math.max(0,Math.min(images-1,n));
    film.currentTime=(i+.1)/fps;
    indiquer(i);
  }
  function titre(b,texte,trace){
    b.title=texte;b.setAttribute('aria-label',texte);
    if(trace)b.querySelector('path').setAttribute('d',trace);
  }
  function suivre(){
    if(film.paused||!film.isConnected)return;
    indiquer();rappel=requestAnimationFrame(suivre);
  }
  function afficher(){
    cancelAnimationFrame(rappel);
    if(film.ended)titre(jeu,'Revoir',rejouer);
    else if(film.paused)titre(jeu,'Lire',depart);
    else{titre(jeu,'Pause',pause);suivre();}
    indiquer();
  }
  function reglerSon(){
    titre(son,film.muted?'Rétablir le son':'Couper le son',volume+(film.muted?'M16 9l6 6M22 9l-6 6':ondes));
  }
  function regler(total,sonore){
    images=total;derniere=-1;
    barre.max=images;barre.disabled=images===1;
    son.hidden=!sonore;
    boucle.disabled=images===1;
    if(images===1)film.loop=false;
    boucle.setAttribute('aria-pressed',String(film.loop));
    reglerSon();afficher();
  }
  cadre.append(commandes);
  film.controls=false;
  film.onclick=jeu.onclick=async()=>{
    if(!film.paused){film.pause();return;}
    try{await film.play();}catch(e){
      if(e.name!=='AbortError'&&film.isConnected){film.controls=true;commandes.hidden=true;}
    }
  };
  boucle.onclick=()=>{
    film.loop=!film.loop;
    boucle.setAttribute('aria-pressed',String(film.loop));
  };
  son.onclick=()=>{film.muted=!film.muted;};
  plein.hidden=!document.fullscreenEnabled||!cadre.requestFullscreen;
  plein.onclick=async()=>{
    try{
      if(document.fullscreenElement===cadre)await document.exitFullscreen();
      else await cadre.requestFullscreen();
    }catch{plein.hidden=true;}
  };
  cadre.onfullscreenchange=()=>titre(plein,document.fullscreenElement===cadre?'Quitter le plein écran':'Plein écran');
  barre.oninput=()=>viser(Number(barre.value)-1);
  commandes.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key===' '&&e.target===barre){e.preventDefault();jeu.click();}
    if([' ','Enter','Home','End','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))e.stopPropagation();
  };
  for(const nom of ['play','pause','ended','loadedmetadata'])film.addEventListener(nom,afficher);
  for(const nom of ['seeked','timeupdate'])film.addEventListener(nom,()=>indiquer());
  film.addEventListener('volumechange',reglerSon);
  regler(images,audio);
  return {indice,viser,regler};
}
