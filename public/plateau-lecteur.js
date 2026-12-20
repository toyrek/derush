// Garder les boutons sous le film. Sur un bandeau, les commandes natives
// masqueraient le texte précisément quand on veut le relire à l’arrêt.
export function commandesLecture(b){
  return `<div class="pl-transport">
    <input type="range" min="0" max="${b.images-1}" step="1" value="0" data-pl-lecture aria-label="Image du film">
    <div><button type="button" class="btn" data-pl-jouer>Lire</button>
      <button type="button" class="btn" data-pl-pas="-1" aria-label="Image précédente" title="Image précédente">−1</button>
      <button type="button" class="btn" data-pl-pas="1" aria-label="Image suivante" title="Image suivante">+1</button>
      <time data-pl-instant></time>
      <select aria-label="Vitesse de lecture" data-pl-vitesse>
        <option value=".25">× 0,25</option><option value=".5">× 0,5</option><option value="1" selected>× 1</option><option value="1.5">× 1,5</option>
      </select>
      ${b.audio?'<button type="button" class="btn" data-pl-son>Couper le son</button>':''}
      <button type="button" class="btn" data-pl-grand aria-pressed="false">Agrandir</button>
    </div>
  </div>`;
}

export function lecteurPlateau(o,b,{temps,voir,horloge}){
  const {lire,tous}=o;
  const video=lire('.pl-film'),cadre=lire('.pl-vision');
  const lecture=lire('[data-pl-jouer]'),curseur=lire('[data-pl-lecture]'),instant=lire('[data-pl-instant]');
  const son=lire('[data-pl-son]'),grand=lire('[data-pl-grand]');
  let rappel;
  function indiquer(n){
    curseur.value=n;
    instant.textContent=horloge(n,b.fps);
    curseur.setAttribute('aria-valuetext','Image '+n+' · '+instant.textContent);
  }
  function jouer(){
    if(!video.paused){video.pause();return;}
    if(video.ended||Number(curseur.value)>=b.images-1)video.currentTime=0;
    video.play().catch(()=>{if(o.actif()&&video.isConnected)o.statut('Lecture interrompue. Appuie sur Lire pour reprendre.');});
  }
  function suivre(){
    if(video.paused||!video.isConnected)return;
    const i=Math.floor(video.currentTime*b.fps+.001);
    if(i!==Number(curseur.value))temps(i);
    rappel=requestAnimationFrame(suivre);
  }
  video.addEventListener('play',()=>{
    lecture.textContent='Pause';
    cancelAnimationFrame(rappel);
    suivre();
  });
  video.addEventListener('pause',()=>{
    lecture.textContent='Lire';
    cancelAnimationFrame(rappel);
  });
  video.onclick=lecture.onclick=jouer;
  curseur.oninput=()=>voir(+curseur.value);
  for(const pas of tous('[data-pl-pas]'))pas.onclick=()=>voir(Math.min(b.images-1,Math.max(0,+curseur.value+Number(pas.dataset.plPas))));
  lire('[data-pl-vitesse]').onchange=e=>{video.playbackRate=Number(e.target.value);};
  if(son)son.onclick=()=>{
    video.muted=!video.muted;
    son.textContent=video.muted?'Rétablir le son':'Couper le son';
  };
  grand.onclick=()=>{
    const active=cadre.classList.toggle('pl-grand');
    grand.textContent=active?'Réduire':'Agrandir';
    grand.setAttribute('aria-pressed',String(active));
    cadre.scrollIntoView({block:'nearest'});
  };
  return {indiquer,fermer(){cancelAnimationFrame(rappel);}};
}
