// Une seule échelle à la fois. Une barre permet de relire son intervalle
// dans le lecteur existant. Les résultats d'un autre film ne sont pas repris.
export function seriesRythme(m) {
  const parties=m?.film?.parties;
  if(!Array.isArray(parties)||!parties.length||parties.length>48||
     !(Number.isFinite(m.duree)&&m.duree>0))return [];
  const changements=[],variations=[],silences=[];
  let fin=0;
  for(const p of parties){
    if(!Number.isFinite(p?.de)||!Number.isFinite(p.a)||p.de!==fin||p.a<=p.de||
       p.a>m.duree+.01||!Number.isSafeInteger(p.coupes)||p.coupes<0)return [];
    fin=p.a;
    const d=p.a-p.de,v=p.variation?.ecart;
    changements.push(p.coupes*60/d);
    variations.push(Number.isFinite(v)&&v>=0&&v<=255?v:null);
    silences.push(Number.isFinite(p.silence_s)&&p.silence_s>=0?Math.min(100,p.silence_s*100/d):null);
  }
  if(Math.abs(m.duree-fin)>.01)return [];
  const series=[{nom:'Changements',unite:'changements par minute',valeurs:changements,
    aide:'Les changements francs peuvent venir d’une coupe ou d’un changement de lumière.'}];
  if(variations.some(v=>v!==null))series.push({nom:'Variation',unite:'sur 255',valeurs:variations,
    aide:'Écart médian de luminosité à une demi-seconde, hors coupes. Le mouvement, l’éclairage et le grain y contribuent.'});
  if(m.silence_mesure===true&&silences.some(v=>v!==null))series.push({
    nom:'Silences',unite:'% du temps',valeurs:silences,maximum:100,
    aide:'Part de chaque intervalle occupée par les silences détectés. Écoute la scène avant de raccourcir une pause.'});
  return series;
}

export function tracerRythme(el,m,temps){
  const lecteur=el.querySelector('#pa-lecteur');
  lecteur.ontimeupdate=null;
  const zone=el.querySelector('[data-rythme-film]');
  if(!zone)return;
  const series=seriesRythme(m);
  if(!series.length)return;
  const parties=m.film.parties;
  zone.innerHTML=`<div class="pa-cadence-tete"><div class="segmente" role="group" aria-label="Mesure affichée"></div><span></span></div>
    <div class="pa-barres" role="group" aria-label="Revoir le passage"></div>
    <div class="pa-bornes" aria-hidden="true"></div><div class="pa-intervalle"></div><small></small>`;
  const barre=zone.querySelector('.pa-barres'),choix=zone.querySelector('.segmente');
  const valeur=zone.querySelector('.pa-intervalle');
  const chiffre=x=>x==null?'non mesuré':x.toLocaleString('fr-FR',{maximumFractionDigits:2});
  const journal=parties.map((p,i)=>{
    const b=document.createElement('button');
    b.type='button';b.dataset.pa='voir-couverture';b.dataset.t=String(p.de);b.tabIndex=i? -1:0;
    b.onpointerenter=()=>indiquer(i);
    b.onfocus=()=>indiquer(i);
    b.onkeydown=e=>{
      const cible=e.key==='Home'?0:e.key==='End'?parties.length-1:e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:null;
      if(cible===null)return;
      e.stopPropagation();e.preventDefault();
      journal[cible]?.focus({preventScroll:true});
    };
    barre.append(b);
    return b;
  });
  for(const t of [0,m.duree/2,m.duree]){
    const s=document.createElement('span');s.textContent=temps(t);zone.querySelector('.pa-bornes').append(s);
  }
  let actuel=-1;
  function indiquer(i){valeur.textContent=journal[i].getAttribute('aria-label');}
  function suivre(){
    const t=lecteur.currentTime||0;
    const i=parties.findLastIndex(p=>p.de<=t);
    if(i===actuel||i<0)return;
    const ancien=journal[actuel];
    if(ancien){ancien.removeAttribute('aria-current');ancien.tabIndex=-1;}
    journal[i].setAttribute('aria-current','time');journal[i].tabIndex=0;
    actuel=i;
    if(!barre.matches(':hover')&&!barre.contains(document.activeElement))indiquer(i);
  }
  function dessiner(s){
    [...choix.children].forEach((b,i)=>{
      b.classList.toggle('actif',s===series[i]);b.setAttribute('aria-pressed',String(s===series[i]));
    });
    const maximum=s.maximum??Math.max(0,...s.valeurs);
    zone.querySelector('.pa-cadence-tete span').textContent=(s.maximum?'Échelle de 0 à ':'Pic de ')+chiffre(maximum)+' '+s.unite;
    zone.querySelector('small').textContent=s.aide;
    s.valeurs.forEach((v,i)=>{
      const b=journal[i],p=parties[i];
      b.style.setProperty('--niveau',maximum&&v!=null?100*v/maximum+'%':'0%');
      b.classList.toggle('absent',v==null);
      b.setAttribute('aria-label',temps(p.de)+' – '+temps(p.a)+' · '+chiffre(v)+(v==null?'':' '+s.unite));
    });
    indiquer(Math.max(0,actuel));
  }
  for(const s of series){
    const b=document.createElement('button');b.type='button';b.textContent=s.nom;b.onclick=()=>dessiner(s);choix.append(b);
  }
  barre.onpointerleave=barre.onfocusout=()=>indiquer(Math.max(0,actuel));
  lecteur.ontimeupdate=suivre;
  dessiner(series[0]);suivre();
}
