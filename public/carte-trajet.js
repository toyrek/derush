import {dessinerItineraire} from './moteur.js';

export async function carteTrajet(o){
  const {esc,page,lire,cliquer,bouton,statut,demander}=o;
  const {medias}=await demander('carte-etat');
  if(!o.actif())return;
  const utilises=new Set(o.P.montage.map(x=>x.media));
  const duree=Math.max(.5,Math.min(5,o.duree)),debut=Math.max(0,Math.min(o.lecture,o.duree-duree));
  page('Relie les étapes du voyage sur une carte hors ligne. Les liaisons sont illustratives. Les noms et les positions relatives apparaîtront dans le film.',
    `<details class="real-fiche"><summary>Lire les coordonnées GPS des vidéos choisies</summary>
      <p>Les coordonnées restent sur l’ordinateur. Donne un nom aux étapes à conserver, puis vérifie la carte.</p>
      <div class="real-rushes">${medias.map((m,i)=>`<label class="real-option"><input type="checkbox" data-media="${i}" ${utilises.has(m.id)?'checked':''}> ${esc(m.nom)}</label>`).join('')}</div>
      ${bouton('gps','Lire les positions')}<div data-trouves></div></details>
    <div data-etapes></div><div class="real-ligne">${bouton('ajouter','Ajouter une étape')}</div>
    <div class="real-ligne"><label>Titre <input data-titre maxlength="80" placeholder="Sur la route"></label>
     <label>Couleurs <select data-theme><option value="nuit">Nuit</option><option value="papier">Papier</option></select></label></div>
    <div class="real-ligne"><label>Début (s) <input data-debut type="number" step=".1" value="${debut.toFixed(3)}" min="0"></label>
      <label>Durée (s) <input data-duree type="number" step=".1" value="${duree.toFixed(3)}" min=".5" max="90"></label>
      ${bouton('voir','Voir le trajet',true)}</div>
    <div data-carte></div><small>Fond de carte de Natural Earth · domaine public</small>`);
  let lieux=[],raf=0,sale=false;
  o.garder(()=>sale);
  function arreter(){cancelAnimationFrame(raf);raf=0;}
  o.nettoyer(arreter);
  function invalider(){
    sale=true;arreter();
    lire('[data-carte]').replaceChildren();
  }
  const vide=()=>({nom:'',lat:'',lon:''});
  const nombre=x=>x===''?null:Number(x);
  function valeurs(){
    return {lieux:lieux.map(x=>({nom:x.nom,lat:nombre(x.lat),lon:nombre(x.lon)})),
      texte:lire('[data-titre]').value,theme:lire('[data-theme]').value,
      debut:lire('[data-debut]').valueAsNumber,duree:lire('[data-duree]').valueAsNumber};
  }
  function afficher(){
    const zone=lire('[data-etapes]');
    zone.innerHTML=lieux.map((p,i)=>`<div class="real-lieu" data-lieu="${i}">
      <b>${i+1}</b><label>Lieu<input data-champ="nom" maxlength="45" placeholder="Nom public" value="${esc(p.nom)}"></label>
      <label>Latitude<input data-champ="lat" type="number" min="-90" max="90" step="any" value="${esc(p.lat)}"></label>
      <label>Longitude<input data-champ="lon" type="number" min="-180" max="180" step="any" value="${esc(p.lon)}"></label>
      <div class="real-ligne">${i?`<button class="btn" aria-label="Monter l’étape" data-monter>↑</button>`:''}<button class="btn" aria-label="Retirer l’étape" data-retirer>×</button></div>
      ${p.video?`<small>${esc(p.video)}</small>`:''}</div>`).join('');
    for(const ligne of zone.querySelectorAll('[data-lieu]')){
      const i=+ligne.dataset.lieu;
      for(const input of ligne.querySelectorAll('input')){
        input.oninput=()=>{lieux[i][input.dataset.champ]=input.value;invalider();};
      }
      if(i)o.agir(ligne.querySelector('[data-monter]'),()=>{lieux.splice(i-1,0,lieux.splice(i,1)[0]);invalider();afficher();});
      o.agir(ligne.querySelector('[data-retirer]'),()=>{lieux.splice(i,1);invalider();afficher();});
    }
  }
  function ajouter(p){
    if(lieux.length>=30)throw Error('Choisis au maximum 30 étapes.');
    lieux.push(p);invalider();afficher();
  }
  lieux=[vide(),vide()];afficher();
  cliquer('ajouter',()=>ajouter(vide()));
  for(const el of o.zone.querySelectorAll('[data-titre],[data-theme],[data-debut],[data-duree]'))el.oninput=invalider;
  cliquer('gps',async()=>{
    const ids=[...o.zone.querySelectorAll('[data-media]:checked')].map(b=>medias[+b.dataset.media].id);
    const r=await o.effectuer('carte-gps',{medias:ids},'Lecture locale des positions…');
    const zone=lire('[data-trouves]');
    zone.innerHTML=`<p>${r.localises} sur ${r.examines} avec GPS · ${r.absents} indisponibles</p>
      <div class="real-rushes">${r.propositions.map((p,i)=>`<button class="btn" data-gps="${i}">Ajouter · ${esc(p.video)} · ${p.lat}, ${p.lon}</button>`).join('')}</div>`;
    for(const b of zone.querySelectorAll('[data-gps]'))o.agir(b,()=>{
      const p=r.propositions[+b.dataset.gps];
      const i=lieux.findIndex(x=>!x.nom&&x.lat===''&&x.lon==='');
      if(i===-1)ajouter({...p});else{lieux[i]={...p};invalider();afficher();}
      b.textContent='Étape ajoutée · '+p.video;
    });
  });
  cliquer('voir',async()=>{
    const v=valeurs();
    if(!(v.duree>=.5&&v.duree<=90))throw Error('Indique une durée de 0,5 à 90 secondes.');
    const {trace,signature}=await demander('carte-voir',v);
    if(!o.actif()||JSON.stringify(v)!==JSON.stringify(valeurs()))return;
    arreter();
    const zone=lire('[data-carte]');
    zone.innerHTML=`<canvas class="real-film" aria-label="Carte du trajet"></canvas>
      <div class="real-ligne">${bouton('pause','Pause')}<input data-temps type="range" min="0" max="1" step=".001" value="0" aria-label="Parcourir la carte"></div>
      ${o.duree?`<label class="real-option"><input type="checkbox" data-accord> Je confirme les lieux et leur ordre</label>
      ${bouton('poser','Ajouter la carte à une copie de la vidéo',true)}`:'<p>Prépare un montage pour y placer la carte.</p>'}`;
    const toile=lire('canvas'),temps=lire('[data-temps]');
    const facteur=960/Math.max(o.P.sortie.largeur,o.P.sortie.hauteur);
    toile.width=Math.round(o.P.sortie.largeur*facteur);toile.height=Math.round(o.P.sortie.hauteur*facteur);
    const reglages={trace,texte:v.texte,theme:v.theme};
    const pause=lire('[data-real="pause"]');
    function jouer(){
      const depart=performance.now()-Number(temps.value)*1000*v.duree;
      function dessiner(t){
        if(!toile.isConnected)return;
        temps.value=((t-depart)/(1000*v.duree))%1;
        dessinerItineraire(toile,reglages,+temps.value);
        raf=requestAnimationFrame(dessiner);
      }
      pause.textContent='Pause';raf=requestAnimationFrame(dessiner);
    }
    cliquer('pause',()=>{if(raf){arreter();pause.textContent='Lire';}else jouer();});
    temps.oninput=()=>{arreter();pause.textContent='Lire';dessinerItineraire(toile,reglages,+temps.value);};
    jouer();
    toile.scrollIntoView({block:'nearest'});
    if(o.duree)cliquer('poser',async()=>{
      if(!lire('[data-accord]').checked)throw Error('Confirme les lieux et leur ordre.');
      await o.changerVideo({action:'carte-poser',...v,signature,confirme:true,...o.donnees()});
      sale=false;o.fermer();o.note('Carte ajoutée à une nouvelle vidéo.');
    });
  });
}
