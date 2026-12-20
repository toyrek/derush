// Les horodatages se lisent sur le film affiché, à sa propre cadence.
import {commandesLecture,lecteurPlateau} from './plateau-lecteur.js';

const modes={film:'Film',maquette:'Brouillon',plan:'Plan',essai:'Essai',alpha:'Calque transparent'};
const courant=(o,r)=>r?.revision===o.etat.revision&&!o.change();
const complet=o=>o.etat.rendus.find(x=>x.indice===null&&courant(o,x));
const horloge=(n,fps)=>Math.floor(n/fps/60)+':'+String(Math.floor(n/fps)%60).padStart(2,'0')+'.'+String(n%fps).padStart(2,'0');
export function afficherDirection(corps,o){
  const {etat,bouton,cliquer,esc,lire,demander,secondes}=o;
  const p=o.film();
  let depart=0;
  corps.innerHTML=`<div class="pl-direction"><div>
    ${etat.champsBrief.map(([k,nom,aide])=>`<label class="pl-champ"><span>${nom}</span><textarea rows="2" data-brief-pl="${k}" placeholder="${esc(aide)}" maxlength="650">${esc(p.brief[k])}</textarea></label>`).join('')}
    </div><div><h5>${esc(p.nom)}</h5>
      <div class="pl-conducteur">${p.plans.map((l,i)=>{
        const debut=depart;depart+=Math.round(l.duree*p.fps);
        return `<button type="button" data-conducteur="${i}"><time>${horloge(debut,p.fps)}</time><span>${esc(l.titre||o.modele(l.scene).nom)}<small>${esc(l.scene&&o.modele(l.scene).relief?etat.choixCamera[l.camera]:o.modele(l.scene).nom)} · ${esc(etat.accents[l.son])} · ${secondes(l.duree)}</small></span></button>`;
      }).join('')}</div>
      <div class="pl-outils">${bouton('pl-consigne','Préparer le message')}${bouton('pl-exporter','Exporter le JSON')}${bouton('pl-importer','Ouvrir un JSON')}</div>
      <input hidden data-fichier-pl type="file" accept=".json,application/json">
      <small>Le JSON contient le brief et les réglages. La copie complète inclut les objets et logos du dessin pour les retrouver sur un autre ordinateur (24 Mo au maximum).</small>
      ${p.plans.some(l=>l.piece)?`<div class="pl-outils">${bouton('pl-complet','Exporter avec les pièces')}</div>`:''}
      <div class="pl-ia"><h5>Pistes de réalisation</h5><p>Si tu le demandes, l’IA reçoit le brief, le format et la liste des scènes. Cette demande utilise ton forfait. Tu choisis ensuite le découpage à essayer.</p>
        ${bouton('pl-idees','Demander des idées à l’IA')}</div>
      <div class="pl-idees">${etat.idees.map((x,i)=>`<div><b>${esc(x.partition.nom)}</b><p>${esc(x.effet)}</p>
        <small>${x.partition.plans.map(l=>esc(o.modele(l.scene).nom)).join(' · ')}</small>${bouton('pl-idee-'+i,'Essayer ce découpage')}</div>`).join('')}</div>
    </div></div><div data-message-pl></div><div data-document-pl></div>`;
  function enregistrer(type,texte){
    return o.bloquer(async()=>{
      await o.sauver();
      const doc=await demander('plateau-document',{type,texte,revision:etat.revision,confirme:true});
      if(!o.actif()||!corps.isConnected)return;
      const zone=lire('[data-document-pl]');
      zone.innerHTML=`<div class="pl-confirmation"><div><b>${esc(doc.nom)}</b><br><small>${esc(doc.dossier)}</small></div>
        ${bouton('pl-montrer','Afficher le fichier')}</div>`;
      cliquer('pl-montrer',()=>o.api('POST','/api/ouvrir',{chemin:doc.chemin}));
      o.statut(doc.nom+' enregistré dans le projet.');
      zone.scrollIntoView({block:'nearest'});
    });
  }
  for(const el of o.tous('[data-brief-pl]'))el.oninput=()=>{
    o.enregistrerGeste(el);o.film().brief[el.dataset.briefPl]=el.value;o.actualiser();
    lire('[data-message-pl]').replaceChildren();
  };
  for(const b of o.tous('[data-conducteur]'))b.onclick=()=>{etat.i=+b.dataset.conducteur;o.changer('plans');};
  cliquer('pl-consigne',()=>o.bloquer(async()=>{
    await o.sauver();
    const r=await demander('plateau-brief',{revision:etat.revision,id:complet(o)?.id});
    if(!o.actif())return;
    const vue=lire('[data-message-pl]');
    vue.innerHTML=`<h5>Message à relire</h5><textarea rows="10" aria-label="Message pour le monteur"></textarea>
      <div class="pl-outils">${bouton('pl-placer','Ajouter au brouillon du monteur',true)}${bouton('pl-texte','Enregistrer le texte')}</div>
      <small>Tu pourras encore modifier le message avant de l’envoyer.</small>`;
    const el=vue.querySelector('textarea');el.value=r.texte;
    cliquer('pl-placer',()=>{if(!el.value.trim())throw Error('Écris un message.');o.fermer();o.brouillon(el.value);});
    cliquer('pl-texte',()=>enregistrer('direction',el.value));
    vue.scrollIntoView({block:'nearest'});
  }));
  cliquer('pl-exporter',()=>enregistrer('reglages'));
  if(lire('[data-real=pl-complet]'))cliquer('pl-complet',()=>enregistrer('complet'));
  const champ=lire('[data-fichier-pl]');
  cliquer('pl-importer',()=>champ.click());
  champ.onchange=async()=>{
    const f=champ.files?.[0];if(!f)return;
    try{
      await o.bloquer(async()=>{
        if(f.size>etat.limiteTransfert)throw Error('Le fichier dépasse 24 Mo.');
        let partition;
        try{partition=JSON.parse(await f.text());}catch{throw Error('Choisis un découpage JSON du Studio mouvement.');}
        if(!o.actif())return;
        const copie=partition?.format==='derush-mouvement-1';
        if(!copie&&f.size>150000)throw Error('Ce fichier dépasse la taille d’un découpage.');
        const x=copie?await demander('plateau-archive',{copie:partition}):await demander('plateau-lire',{partition});
        o.modifier(()=>{etat.partition=x.partition;etat.i=0;});
        if(x.pieces)return o.statut('Découpage ouvert avec ses objets et logos. Enregistre-le pour le garder.');
        o.statut(x.absentes.length?'Pièces à recharger sur les plans '+x.absentes.join(', ')+'. Les dessins intégrés les remplacent en attendant.':'Découpage ouvert. Enregistre-le pour le garder.',!!x.absentes.length);
      });
    }catch(e){if(o.actif())o.statut(e.message,true);}
    champ.value='';
  };
  cliquer('pl-idees',()=>o.bloquer(async()=>{
    await o.sauver();
    const x=await o.effectuer('plateau-idees',{revision:etat.revision,avis:true},'Recherche de découpages');
    etat.idees=x.idees;
    o.changer('direction');lire('.pl-idees')?.scrollIntoView({block:'nearest'});
  }));
  etat.idees.forEach((x,i)=>cliquer('pl-idee-'+i,()=>o.modifier(()=>{
    etat.partition={...o.film(),nom:x.partition.nom,plans:structuredClone(x.partition.plans)};etat.i=0;etat.panneau='texte';
  })));
}

function tableau(r,forts=false){
  const b=r.bilan,instants=forts?b.reperes.map(x=>x.image):b.instants;
  const cols=forts?b.colonnesAccents:3,lignes=Math.ceil(instants.length/cols);
  const coord=i=>(i%cols)*100/(cols-1)+'% '+Math.floor(i/cols)*100/Math.max(1,lignes-1)+'%';
  return `<div class="pl-neuf${b.hauteur>b.largeur?' pl-portrait':''}" aria-label="${forts?'Temps forts des plans':'Neuf images du rendu'}"
    style="--colonnes:${cols}">${instants.map((n,i)=>{
      const titre=(forts?'Plan '+(i+1)+' · ':'')+'Image '+n;
      return `<button type="button" data-image="${n}" title="${titre}" aria-label="${titre}">
        <span style="aspect-ratio:${b.largeur}/${b.hauteur};background-size:${cols*100}% ${lignes*100}%;background-position:${coord(i)}"></span>
        <time>${horloge(n,b.fps)}</time></button>`;
    }).join('')}</div>`;
}
const versPlan=(r,n)=>{
  if(r.indice!==null)return r.indice;
  return n-1;
};
function signalement(o,r,n,i,groupe){
  const {esc,bouton}=o;
  return `<div class="pl-point ${n.reglee?'regle':''}">
    <button class="btn" type="button" data-image="${n.image}">${horloge(n.image,r.bilan.fps)}</button>
    <div><b>${esc(n.raison)}</b> <span>${esc(n.geste)}</span></div>
    ${groupe==='note'?bouton('pl-regler-'+i,n.reglee?'Rouvrir':'Réglé'):''}
    ${n.plan&&courant(o,r)?`<button type="button" class="btn" data-revoir-plan="${versPlan(r,n.plan)}">Plan ${versPlan(r,n.plan)+1}</button>`:''}</div>`;
}
export function afficherRelecture(corps,o){
  const {etat,bouton,cliquer,lire,esc,actionRendu,secondes}=o;
  const r=etat.actuel;
  if(!r){
    corps.innerHTML=`<div class="pl-invite"><h5>Voir le film avec le son</h5>
      <p>Le brouillon permet de revoir les enchaînements à petite taille. Pour poser les plans sur une nouvelle vidéo, calcule le film.</p>
      <div class="pl-outils">${actionRendu('maquette','Brouillon du film')}${actionRendu('film','Calculer le film',true)}</div></div>`;
    return;
  }
  const b=r.bilan,alpha=b.alpha,actif=courant(o,r);
  const position=etat.rendus.indexOf(r);
  const autre=etat.rendus.find(x=>x!==r&&x.indice===r.indice&&!x.bilan.alpha);
  const source=x=>'/apercu-realisation?id='+encodeURIComponent(x.id)+'&j='+encodeURIComponent(o.jeton);
  const choix=Object.fromEntries(etat.rendus.map((x,i)=>[i,modes[x.mode]+(x.indice!==null?' '+(x.indice+1):'')+' · '+x.nom+' · '+secondes(x.bilan.duree)+(i===0?' · récent':'')]));
  const poser=r.mode==='film'&&actif;
  const limite=Math.round(o.duree*b.fps)-b.images;
  const raison=alpha&&(!actif?'Le plan a changé. Recalcule le calque.':
    !o.duree?'Place un plan sur la vidéo ouverte pour pouvoir y superposer le calque.':
    o.P.sortie.preset!==o.film().format||o.P.sortie.fps!==b.fps?
      'Pour superposer le calque, choisis le format de la vidéo ouverte ('+esc(o.P.sortie.preset)+', '+esc(o.P.sortie.fps)+' i/s) et recalcule-le.':
    limite<0?'Ce calque est plus long que le montage. Raccourcis-le pour le superposer.':'');
  const superposer=alpha&&!raison;
  const aide=alpha?'Calque ProRes 4444 sans son. '+(raison||'Pose-le dans la piste des effets sur une copie de la vidéo ouverte.'):
    !actif?'Ancienne version. Recalcule le film pour poser les changements.':
    poser?'La pose crée une vidéo séparée. Le montage ouvert reste intact.':'Calcule le film entier pour le poser sur une nouvelle vidéo.';
  corps.innerHTML=`<div class="pl-version"><select aria-label="Version à voir" data-pl-version>${o.options(choix,position)}</select>
    ${autre&&!alpha?bouton('pl-comparer','Comparer'):''}${bouton('pl-conserver','Garder une copie')}${r.mode==='film'?bouton('pl-hyperframes','Exporter HyperFrames'):''}${superposer?bouton('pl-calque','Superposer au montage',true):poser?bouton('pl-poser','Poser sur une nouvelle vidéo',true):actionRendu('film','Calculer le film',true)}</div>
    <div class="pl-vision ${alpha?'pl-alpha':''}">
      ${!alpha||superposer?`<div class="pl-cinema" ${alpha?'hidden':''}>
        ${alpha?'<small data-pl-temoin>Extrait du montage avec le calque</small>':''}
        <video playsinline class="pl-film" aria-label="Film du studio" preload="auto"></video>
        <div class="pl-double" hidden><video playsinline muted></video><small data-autre></small></div>
        ${commandesLecture(alpha?{...b,audio:true}:b)}
      </div>`:''}
      <div class="pl-planche">${r.accents?`<div class="pl-options">
        <button type="button" aria-pressed="true" data-pl-vues="regulier">Neuf vues</button>
        <button type="button" aria-pressed="false" data-pl-vues="forts">Temps forts · ${b.reperes.length}</button>
      </div>`:''}<div data-pl-grille>${tableau(r)}</div></div></div>
    <div class="pl-stat"><b>${b.largeur} × ${b.hauteur}</b><span>${b.images} images · ${b.fps} i/s</span>
      <span>${b.audio?'Stéréo 48 kHz · crête '+b.audio.creteDb+' dBFS':'Sans son'}</span><span>${(b.octets/1e6).toFixed(1)} Mo</span>
      <span>${b.reprises}/${b.plans} plans réutilisés</span></div>
    <p class="pl-legende">${aide}</p>
    <div data-confirmation-pl></div>
    <div class="pl-ligne"><h5>Notes de lecture</h5><time data-image-lue>${horloge(0,b.fps)}</time></div>
    <div class="pl-annotation"><input data-noter-pl maxlength="260" placeholder="Point à revoir ici" aria-label="Point à revoir">
      <input data-geste-pl maxlength="260" placeholder="Correction envisagée" aria-label="Correction envisagée">${bouton('pl-noter','Noter ici')}</div>
    <div data-notes-pl></div>
    <small>Les rendus et notes restent disponibles une heure dans cette session. « Garder une copie » range le film, les notes, la planche et le découpage dans le dossier exports du projet.</small>
    <h5>Contrôles locaux</h5>
    <p>${b.dates} horodatages vérifiés au décodage. ${b.remarques.length?'Ces passages méritent un regard.':'Aucune anomalie technique signalée.'} ${alpha?'Vérifie le calque sur tes images.':'Vérifie le rythme et le son à vitesse normale.'}</p>
    ${b.remarques.map((n,i)=>signalement(o,r,n,i,'mesure')).join('')}
    <details class="pl-explication"><summary>Repères, charge 3D et lisibilité</summary>
      ${b.mesures.map((m,i)=>{
        const x=b.reperes.find(x=>x.plan===i+1);
        return `<div class="pl-mesure"><b>Plan ${(r.indice??i)+1}</b>
          ${x?`<button class="btn" type="button" data-image="${x.image}">${horloge(x.image,b.fps)} · ${alpha?'Accent':esc(etat.accents[x.son])}</button>`:'Accent hors extrait'}
          ${m.appels?`<span>${m.triangles.toLocaleString('fr-FR')} triangles · ${m.points.toLocaleString('fr-FR')} points · ${m.appels} appels</span>`:''}
          ${m.texte!=null?`<span>Texte min. ${m.texte} px sur 390 px</span>`:''}</div>`;
      }).join('')}</details>
    ${actif?`<div class="pl-ia"><h5>Un autre regard</h5><p>Sur demande, l’IA reçoit les neuf vues à intervalles réguliers, leurs temps et le brief. Elle peut proposer trois corrections visuelles. Elle ne reçoit pas le son. Cette demande utilise ton forfait.</p>
      ${bouton('pl-avis','Demander un avis sur la planche')}
      ${r.avis?`<p>${esc(r.avis.ensemble)}</p>${r.avis.points.map((n,i)=>signalement(o,r,n,i,'avis')).join('')}`:''}</div>`:''}`;
  function illustrer(planche){
    for(const image of o.tous('.pl-neuf span'))image.style.backgroundImage='url("data:image/jpeg;base64,'+planche+'")';
  }
  illustrer(r.planche);
  const vues=o.tous('[data-pl-vues]');
  for(const vue of vues)vue.onclick=()=>{
    const forts=vue.dataset.plVues==='forts';
    const grille=lire('[data-pl-grille]');
    for(const el of vues)el.setAttribute('aria-pressed',el===vue);
    grille.innerHTML=tableau(r,forts);illustrer(forts?r.accents:r.planche);
    lierImages(grille);temps(image);
  };
  const video=lire('.pl-film'),bis=lire('.pl-double video');
  let image=0,lecteur;
  function temps(n){
    image=Math.max(0,Math.min(b.images-1,n));
    lire('[data-image-lue]').textContent=horloge(image,b.fps);
    lecteur?.indiquer(image);
    for(const el of o.tous('.pl-neuf [data-image]'))el.classList.toggle('choisie',+el.dataset.image===image);
  }
  function caler(){
    if(!bis?.src||!video)return;
    const t=Math.min(video.currentTime,Math.max(0,autre.bilan.duree-1/autre.bilan.fps));
    if(Math.abs(bis.currentTime-t)>(video.paused?.001:.08))bis.currentTime=t;
  }
  function voir(n){
    if(video?.getAttribute('src')){video.pause();video.currentTime=(n+.05)/b.fps;}
    temps(n);caler();
  }
  if(video){
    lecteur=lecteurPlateau(o,b,{temps,voir,horloge});
    if(!alpha)video.src=source(r);
    video.ontimeupdate=()=>{temps(Math.floor(video.currentTime*b.fps+.001));caler();};
    video.onseeked=caler;
    video.onplay=()=>{if(bis.src){caler();bis.play().catch(()=>{});}};
    video.onpause=()=>{bis.pause();caler();};
    video.onratechange=()=>{bis.playbackRate=video.playbackRate;};
    video.onerror=()=>{if(video.isConnected&&video.getAttribute('src'))o.statut('Cette vidéo est illisible ou a expiré. Recalcule-la.',true);};
    o.quandFerme(()=>{lecteur.fermer();for(const v of [video,bis]){v.onplay=v.ontimeupdate=v.onpause=v.onseeked=v.onerror=v.onratechange=v.onloadedmetadata=null;v.pause();v.removeAttribute('src');v.load();}});
  }
  if(autre&&!alpha)cliquer('pl-comparer',()=>{
    const double=lire('.pl-double'),b=lire('[data-real="pl-comparer"]');
    double.hidden=!double.hidden;
    lire('.pl-vision').classList.toggle('compare',!double.hidden);
    if(double.hidden){
      bis.pause();bis.removeAttribute('src');bis.load();b.textContent='Comparer';
    }else{
      b.textContent='Fermer la comparaison';
      lire('[data-autre]').textContent=modes[autre.mode]+' · '+autre.nom+' · '+secondes(autre.bilan.duree)+' · sans son';
      bis.muted=true;bis.src=source(autre);bis.onloadedmetadata=()=>{bis.playbackRate=video.playbackRate;caler();};
      if(!video.paused)bis.play().catch(()=>{});
    }
  });
  const choixVersion=lire('[data-pl-version]');
  choixVersion.onchange=()=>{etat.actuel=etat.rendus[+choixVersion.value];o.changer('relecture');};
  function lierImages(zone){
    for(const el of zone.querySelectorAll('[data-image]'))el.onclick=()=>{
      voir(+el.dataset.image);lire('.pl-vision').scrollIntoView({block:'nearest'});
    };
  }
  lierImages(corps);
  for(const el of o.tous('[data-revoir-plan]'))el.onclick=()=>{etat.i=+el.dataset.revoirPlan;o.changer('plans');};
  function remplirNotes(){
    const liste=lire('[data-notes-pl]');
    liste.innerHTML=r.notes.map((n,i)=>signalement(o,r,n,i,'note')).join('');
    lierImages(liste);
    r.notes.forEach((n,i)=>cliquer('pl-regler-'+i,()=>mettreAJour(r.notes.map((x,j)=>i===j?{...x,reglee:!x.reglee}:x))));
  }
  async function mettreAJour(notes){
    const x=await o.demander('plateau-notes',{id:r.id,notes});
    r.notes=x.notes;
    if(o.actif()&&listeActive())remplirNotes();
  }
  const listeActive=()=>corps.isConnected&&r===etat.actuel;
  remplirNotes();temps(0);
  cliquer('pl-noter',async()=>{
    const raison=lire('[data-noter-pl]'),geste=lire('[data-geste-pl]');
    if(!raison.value.trim())throw Error('Indique le point à revoir à cet instant.');
    if(video?.getAttribute('src')){video.pause();temps(Math.floor(video.currentTime*b.fps+.001));}
    await mettreAJour([...r.notes,{image,raison:raison.value,geste:geste.value}]);
    raison.value='';geste.value='';
  });
  const conserver=hyperframes=>o.bloquer(async()=>{
    const x=await o.demander('plateau-conserver',{id:r.id,confirme:true,montrer:true,hyperframes});
    o.statut((hyperframes?'Composition HyperFrames':'Copie')+' enregistrée dans '+x.dossier+'.');
  });
  cliquer('pl-conserver',()=>conserver(false));
  if(r.mode==='film')cliquer('pl-hyperframes',()=>conserver(true));
  if(actif)cliquer('pl-avis',()=>o.bloquer(async()=>{
    video?.pause();
    const x=await o.effectuer('plateau-avis',{avis:true,revision:etat.revision,id:r.id},'Lecture des neuf vues');
    r.avis=x.avis;o.changer('relecture');lire('.pl-ia')?.scrollIntoView({block:'nearest'});
  }));
  if(superposer)cliquer('pl-calque',()=>{
    const zone=lire('[data-confirmation-pl]');
    if(lire('[data-pl-depart]')){zone.scrollIntoView({block:'nearest'});return;}
    const tete=Math.max(0,Math.round(o.lecture*b.fps)),debut=Math.min(tete,limite);
    zone.innerHTML=`<div class="pl-confirmation">
      <div><p>Créer une copie avec le calque de ${secondes(b.duree)} sur la piste des effets ?</p>
        <label class="pl-depart">Début en secondes <input data-pl-depart type="number" min="0" max="${limite/b.fps}" step="any"
          value="${Math.round(1000*debut/b.fps)/1000}"><time data-pl-plage></time></label>
        ${tete>limite?'<small>Le calque dépasserait la fin à la tête de lecture. Le dernier départ possible est proposé.</small>':''}</div>
      <div class="pl-outils">${bouton('pl-renoncer','Annuler')}${bouton('pl-essayer-calque','Voir sur mes images')}${bouton('pl-confirmer','Créer la copie',true)}</div></div>`;
    const champ=lire('[data-pl-depart]'),confirmer=lire('[data-real=pl-confirmer]');
    const essayer=lire('[data-real=pl-essayer-calque]'),cadre=lire('.pl-vision'),cinema=lire('.pl-cinema');
    function masquer(){
      if(cinema.hidden)return;
      video.pause();video.onloadedmetadata=null;video.removeAttribute('src');video.load();
      if(cadre.classList.contains('pl-grand'))lire('[data-pl-grand]').click();
      cadre.classList.add('pl-alpha');cinema.hidden=true;
    }
    function position(){
      const n=Math.round(champ.valueAsNumber*b.fps);
      essayer.disabled=confirmer.disabled=!Number.isFinite(n)||n<0||n>limite;
      lire('[data-pl-plage]').textContent=confirmer.disabled?'Hors du montage':horloge(n,b.fps)+' → '+horloge(n+b.images,b.fps);
      return n;
    }
    champ.oninput=()=>{masquer();position();};position();
    zone.scrollIntoView({block:'nearest'});
    cliquer('pl-renoncer',()=>{masquer();zone.replaceChildren();});
    cliquer('pl-essayer-calque',()=>o.bloquer(async()=>{
      const n=position();
      if(confirmer.disabled)return;
      masquer();
      const x=await o.effectuer('plateau-essayer-calque',
        {revision:etat.revision,id:r.id,confirme:true,image:n,annulable:true},'Aperçu sur les images du montage');
      if(!o.actif()||!zone.isConnected||n!==position())return;
      cinema.hidden=false;cadre.classList.remove('pl-alpha');
      lire('[data-pl-temoin]').textContent='Sur le montage à '+horloge(n,b.fps)+' · son de l’extrait';
      video.onloadedmetadata=()=>voir(b.reperes[0]?.image??0);
      video.src=source({id:x.apercu});
      cadre.scrollIntoView({block:'nearest'});
    }));
    cliquer('pl-confirmer',()=>o.bloquer(async()=>{
      const choix={revision:etat.revision,id:r.id,confirme:true,image:position()};
      if(confirmer.disabled)return;
      video.pause();
      await o.effectuer('plateau-preparer-calque',{...choix,annulable:true},'Préparation du calque');
      if(!o.actif())return;
      await o.changerVideo({action:'plateau-superposer',...choix,...o.donnees()});
      o.fermer();o.note('Le calque se trouve sur la piste des effets de la copie.');
    }));
  });
  if(poser)cliquer('pl-poser',()=>{
    const zone=lire('[data-confirmation-pl]');
    zone.innerHTML=`<div class="pl-confirmation"><p>Créer « ${esc(r.nom)} » avec ${b.plans} plan${b.plans>1?'s':''}${b.audio?', une piste son':''} et les repères d’accent ?</p>
      <div class="pl-outils">${bouton('pl-renoncer','Annuler')}${bouton('pl-confirmer','Créer la vidéo',true)}</div></div>`;
    zone.scrollIntoView({block:'nearest'});
    cliquer('pl-renoncer',()=>zone.replaceChildren());
    cliquer('pl-confirmer',()=>o.bloquer(async()=>{
      video.pause();
      await o.changerVideo({action:'plateau-poser',revision:etat.revision,id:r.id,confirme:true,...o.donnees()});
      o.fermer();o.note('Le film est ouvert sur une nouvelle vidéo.');
    }));
  });
}
