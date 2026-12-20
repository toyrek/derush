import {ecoutePlateau} from './plateau-audio.js';
import {connecterViseur} from './plateau-direct.js';

const formats={horizontal:'Paysage 16:9',vertical:'Portrait 9:16',carre:'Carré 1:1'};
const nombre=(cle,nom,v,min,max,pas=1)=>`<label class="pl-champ"><span>${nom}</span><input type="number" data-valeur="${cle}" min="${min}" max="${max}" step="${pas}" value="${v??''}"></label>`;
const glissiere=(cle,nom,v,min,max,pas,unite)=>`<label class="pl-glissiere"><span>${nom}</span><input type="range" min="${min}" max="${max}" step="${pas}" data-valeur="${cle}" value="${v}"><output data-unite="${unite}">${v}${unite}</output></label>`;
const select=(o,cle,nom,table,v)=>`<label class="pl-champ"><span>${nom}</span><select data-valeur="${cle}">${o.options(table,v)}</select></label>`;
const caseChoix=(cle,nom,v)=>`<label class="pl-coche"><input type="checkbox" data-valeur="${cle}" ${v?'checked':''}>${nom}</label>`;
function relier(o,cible,suite){
  for(const el of o.tous('[data-valeur]')){
    el.oninput=()=>{
      o.enregistrerGeste(el);
      const k=el.dataset.valeur;
      let v=el.value;
      if(el.type==='checkbox')v=el.checked;
      else if(el.type==='number'||el.type==='range'||['definition','fps','cible'].includes(k))v=v===''?null:Number(v);
      if(el.type==='range'){
        const sortie=el.nextElementSibling;
        sortie.textContent=v+sortie.dataset.unite;
        if(['ralenti','repere','zoom'].includes(k))v/=100;
      }
      if(k==='lignes')v=v.split(/\r?\n/);
      cible[k]=v;
      o.actualiser();suite?.(k);
    };
  }
}
function mettreEnPlace(o){
  const {film,etat,plan}=o,p=film();
  const choisir=(i)=>{etat.i=i;o.changer('plans');};
  function deplacer(i,j){
    if(i===j||!p.plans[i]||!p.plans[j])return;
    o.modifier(()=>{p.plans.splice(j,0,...p.plans.splice(i,1));etat.i=j;});
  }
  for(const b of o.tous('[data-pl-index]')){
    const i=+b.dataset.plIndex;
    b.onclick=()=>choisir(i);
    b.ondragstart=e=>{e.dataTransfer.setData('application/x-derush-plan',String(i));e.dataTransfer.effectAllowed='move';};
    b.ondragover=e=>{
      if(!e.dataTransfer.types.includes('application/x-derush-plan'))return;
      e.preventDefault();b.classList.add('pl-depot');
    };
    b.ondragleave=()=>b.classList.remove('pl-depot');
    b.ondrop=e=>{
      const de=e.dataTransfer.getData('application/x-derush-plan');
      if(!de)return;
      e.preventDefault();b.classList.remove('pl-depot');deplacer(+de,i);
    };
  }
  for(const el of o.tous('[data-pl-index] img')){
    const src=o.imagePlan(p.plans[+el.parentElement.dataset.plIndex]);
    if(src)el.src=src;
  }
  const caseActive=o.lire('[data-pl-index][aria-current=true]');
  const liste=caseActive.parentElement;
  liste.scrollLeft=Math.max(0,caseActive.offsetLeft-liste.clientWidth/2+caseActive.offsetWidth/2);
  o.cliquer('pl-ajouter',()=>{etat.choix='ajouter';o.changer('bibliotheque');});
  o.cliquer('pl-remplacer',()=>{etat.choix='remplacer';o.changer('bibliotheque');});
  o.cliquer('pl-copier',()=>o.ajouter(plan()));
  o.cliquer('pl-avant',()=>deplacer(etat.i,etat.i-1));
  o.cliquer('pl-apres',()=>deplacer(etat.i,etat.i+1));
  o.lire('[data-real="pl-avant"]').disabled=!etat.i;
  o.lire('[data-real="pl-apres"]').disabled=etat.i===p.plans.length-1;
  o.lire('[data-real="pl-supprimer"]').disabled=p.plans.length===1;
  o.cliquer('pl-supprimer',()=>{if(p.plans.length>1)o.modifier(()=>{p.plans.splice(etat.i,1);etat.i=Math.min(etat.i,p.plans.length-1);});});
}
function proprietes(o,p,s,rubrique){
  const {esc,etat,champTexte,bouton}=o;
  if(rubrique==='cadre'){
    return `${s.relief?select(o,'camera','Déplacement',etat.choixCamera,p.camera)+
      glissiere('angle','Angle',p.angle,-55,55,1,'°')+glissiere('roulis','Roulis',p.roulis,-15,15,1,'°')+
      glissiere('zoom','Zoom',Math.round(100*p.zoom),60,160,1,'%'):''}
      ${glissiere('ralenti','Ralenti',Math.round(100*p.ralenti),0,80,5,'%')}
      <small>Le ralenti rejoint le rythme initial après l’accent.</small>
      ${nombre('variation','Variation du dessin',p.variation,0,999999)}
      ${caseChoix('leger','Dessin allégé',p.leger)}`;
  }
  if(rubrique==='rythme'){
    return `${nombre('duree','Durée en secondes',p.duree==null?null:Math.round(1000*p.duree)/1000,1,20,.001)}
      ${select(o,'son','Son sur l’accent',etat.accents,p.son)}
      ${glissiere('niveauSon','Volume',p.niveauSon,0,150,1,'%')}
      ${glissiere('repere','Accent',Math.round(100*p.repere),10,90,1,'%')}
      <small data-position-accent></small>
      <div class="pl-outils">${bouton('pl-battement','Fin sur le temps') }${bouton('pl-temps-fort','Accent sur le temps')}</div>
      <small>Le temps le plus proche suit le tempo du film. « Lire » permet d’écouter le plan avec la musique du film.</small>`;
  }
  const format=s.logo?'PNG':s.id==='nuage'?'GLB ou PLY':'GLB';
  return `${champTexte('titre','Titre',p.titre)}${champTexte('sousTitre','Sous-titre',p.sousTitre,96)}
    ${s.relief?champTexte('legende','Repère sur le sujet',p.legende,24):''}
    ${s.id==='optique'&&p.piece?'<label class="pl-champ"><span>Élément suivi</span><select data-valeur="cible" disabled></select></label>':''}
    ${s.lignes?`<label class="pl-champ"><span>${s.id==='chiffres'?'Nom et valeur, 2 à 7 lignes':'Étapes, 2 à 4 lignes'}</span><textarea rows="${s.id==='chiffres'?5:4}" data-valeur="lignes" maxlength="280">${esc(p.lignes.join('\n'))}</textarea></label>`:''}
    <div class="pl-couleur"><label>Couleur <input type="color" data-valeur="couleur" value="${esc(p.couleur)}"></label>
      <code data-teinte>${esc(p.couleur)}</code>${etat.couleurs.map(c=>`<button type="button" class="pl-puce" data-couleur="${esc(c)}" style="background:${esc(c)}" aria-label="Couleur de référence ${esc(c)}" title="Vidéo de référence · ${esc(c)}"></button>`).join('')}</div>
    ${s.objet||s.logo?`<div class="pl-fichier"><input type="file" hidden data-piece accept="${s.logo?'.png':s.id==='nuage'?'.glb,.ply':'.glb'}">
      ${bouton('pl-piece',p.piece?'Changer le fichier':'Importer un '+format)}
      ${p.piece?bouton('pl-original','Réinitialiser'):''}
      <small>${s.logo?'Logo PNG':'Objet statique sans textures'+(s.id==='nuage'?' ou nuage de points':'')} · 5 Mo max.</small></div>`:''}`;
}
function caler(o,accent){
  const p=o.film(),plan=o.plan(),i=o.etat.i;
  const debut=p.plans.slice(0,i).reduce((n,l)=>n+Math.round(l.duree*p.fps),0);
  const n=Math.round(plan.duree*p.fps);
  const temps=60*p.fps/p.bpm;
  if(!Number.isFinite(temps)||!(n>=p.fps&&n<=p.fps*20&&p.bpm>=50&&p.bpm<=200))throw Error('Vérifie la durée et le tempo.');
  const cible=debut+(accent?n*plan.repere:n);
  const min=debut+(accent?Math.ceil(n*.1):p.fps),max=debut+(accent?Math.floor(n*.9):p.fps*20);
  const possibles=[];
  for(let k=Math.floor(min/temps);k<=Math.ceil(max/temps);k++){
    const image=Math.round(k*temps);
    if(image>=min&&image<=max)possibles.push(image);
  }
  possibles.sort((a,b)=>Math.abs(a-cible)-Math.abs(b-cible));
  if(!possibles.length)throw Error('Aucun temps dans cet intervalle. Allonge le plan.');
  o.modifier(()=>{if(accent)plan.repere=(possibles[0]-debut)/n;else plan.duree=(possibles[0]-debut)/p.fps;});
}
function chargerPiece(o){
  const champ=o.lire('[data-piece]');
  if(!champ)return;
  o.cliquer('pl-piece',()=>champ.click());
  if(o.plan().piece)o.cliquer('pl-original',()=>o.modifier(()=>{o.plan().piece=null;o.plan().cible=0;o.plan().legende=o.scene().plan.legende;}));
  champ.onchange=async()=>{
    const f=champ.files?.[0];if(!f)return;
    try{
      await o.bloquer(async()=>{
        if(f.size>o.etat.limitePiece)throw Error('Le fichier dépasse 5 Mo.');
        const format=f.name.split('.').pop().toLowerCase();
        if(!['glb','ply','png'].includes(format))throw Error('Choisis le format indiqué pour ce plan.');
        const contenu=await new Promise((ok,ko)=>{
          const lecteur=new FileReader();
          lecteur.onload=()=>ok(lecteur.result.split(',')[1]);
          lecteur.onerror=()=>ko(Error('Lecture du fichier impossible.'));
          lecteur.readAsDataURL(f);
        });
        if(!o.actif())return;
        const x=await o.demander('plateau-piece',{scene:o.plan().scene,format,contenu});
        o.modifier(()=>{o.plan().piece=x.piece;o.plan().cible=0;o.plan().legende='';});
        o.statut(x.groupes?x.groupes+' éléments · '+x.triangles.toLocaleString('fr-FR')+' triangles':x.sommets?x.sommets.toLocaleString('fr-FR')+' points':'Logo chargé.');
      });
    }catch(e){if(o.actif())o.statut(e.message,true);}
    champ.value='';
  };
}

export function editerPlan(corps,o){
  const {esc,etat,bouton,cliquer,actionRendu,secondes,miniature,lire}=o;
  const p=o.film(),plan=o.plan(),s=o.scene();
  const panneaux={texte:'Contenu',cadre:s.relief?'Caméra':'Mouvement',rythme:'Rythme'};
  const vue=etat.panneau;
  const index=etat.i;
  corps.innerHTML=`<div class="pl-bande"><div class="pl-bobine" aria-label="Ordre des plans">
    ${p.plans.map((l,i)=>`<button type="button" draggable="true" data-pl-index="${i}" aria-current="${index===i}" title="${esc(l.titre||o.modele(l.scene).nom)}">
      ${miniature(o.modele(l.scene))}<span><b>${i+1} · ${esc(l.titre||o.modele(l.scene).nom)}</b><small>${secondes(l.duree)}</small></span></button>`).join('')}
    </div>${bouton('pl-ajouter','＋ Ajouter un plan')}</div>
    <div class="pl-grille">
      <div class="pl-scene"><div class="pl-vitre">
        <div class="pl-toile pl-${p.format}" style="background-image:url('/plateau/${esc(s.id)}.webp')">
          <iframe title="Aperçu du plan en cours" data-viseur sandbox="allow-scripts" referrerpolicy="no-referrer" tabindex="-1"></iframe>
        </div></div>
        <div class="pl-lecture"><button class="btn" type="button" data-lire-plan title="Écouter le plan avec la musique du film" aria-pressed="false">Lire</button>
          <input type="range" min="0" step="1" value="0" data-temps-plan aria-label="Image du plan">
          <time data-compteur-plan></time><button type="button" class="btn" data-accent-plan title="Aller à l’accent du plan">Accent</button><button type="button" class="btn" aria-pressed="false" data-agrandir>Agrandir</button></div>
        <small data-etat-viseur>Préparation du dessin…</small>
        <div class="pl-outils">${bouton('pl-avant','←') }${bouton('pl-apres','→')}${bouton('pl-copier','Dupliquer')}${bouton('pl-supprimer','Retirer')}${bouton('pl-modele','Garder ce modèle')}</div>
      </div>
      <div class="pl-inspecteur"><div class="pl-ligne"><h5>${esc(s.nom)}</h5>${bouton('pl-remplacer','Changer')}</div>
        <div class="pl-options">${Object.entries(panneaux).map(([id,t])=>`<button type="button" data-pl-vue="${id}" aria-pressed="${id===vue}">${t}</button>`).join('')}</div>
        <div class="pl-reglages">${proprietes(o,plan,s,vue)}</div>
      </div>
    </div>
    <div class="pl-actions">
      ${actionRendu('essai','Essai · 3 s')}${actionRendu('plan','Ce plan')}
      ${s.alpha?actionRendu('alpha','Calque transparent'):''}<i></i>
      ${actionRendu('maquette','Brouillon du film')}
    </div>
    <details class="pl-explication"><summary>Formats et fichiers</summary>
      <p>L’essai prend au plus les trois premières secondes. Le brouillon assemble tous les plans. Les deux utilisent 432 pixels sur le petit côté. Le plan et le film suivent la définition choisie, ici ${p.definition} px. Le rendu enregistre le découpage.</p>
      ${s.alpha?'<p>Le calque est un MOV ProRes 4444 transparent, sans son. Tu peux l’exporter ou le poser sur une copie de ton montage.</p>':''}</details>`;
  for(const [k,t] of [['pl-avant','Déplacer le plan vers le début'],['pl-apres','Déplacer le plan vers la fin']]){
    const b=lire('[data-real="'+k+'"]');b.title=t;b.setAttribute('aria-label',t);
  }
  mettreEnPlace(o);
  for(const b of o.tous('[data-pl-vue]'))b.onclick=()=>{etat.panneau=b.dataset.plVue;o.changer('plans');};
  const viseur=connecterViseur(o,()=>({plan,format:p.format,graine:p.graine,fps:p.fps}));
  o.quandFerme(viseur.fermer);
  const grand=lire('[data-agrandir]');
  grand.onclick=()=>{
    const active=lire('.pl-grille').classList.toggle('agrandie');
    grand.textContent=active?'Réduire':'Agrandir';
    grand.setAttribute('aria-pressed',String(active));
    lire('.pl-scene').scrollIntoView({block:'nearest'});
  };
  const suivi=k=>{
    const inf=lire('[data-position-accent]');
    if(inf){
      const debut=p.plans.slice(0,index).reduce((n,l)=>n+Math.round(l.duree*p.fps),0);
      const image=Math.round(plan.repere*Math.round(plan.duree*p.fps));
      inf.textContent='Image '+image+' du plan · '+secondes((debut+image)/p.fps)+' dans le film · '+p.bpm+' BPM';
    }
    const actif=lire('[data-pl-index][aria-current=true]');
    actif.querySelector('b').textContent=(index+1)+' · '+(plan.titre||s.nom);
    actif.querySelector('small').textContent=secondes(plan.duree);
    const couleur=lire('[data-teinte]');if(couleur)couleur.textContent=plan.couleur;
    if(k)viseur.ajuster();
    if(k==='repere')viseur.repere();
  };
  relier(o,plan,suivi);suivi();
  for(const b of o.tous('[data-couleur]'))b.onclick=()=>{
    const el=lire('[data-valeur=couleur]');el.value=b.dataset.couleur;el.dispatchEvent(new Event('input'));
  };
  if(vue==='rythme'){
    cliquer('pl-battement',()=>caler(o,false));cliquer('pl-temps-fort',()=>caler(o,true));
  }
  chargerPiece(o);
  cliquer('pl-modele',()=>o.bloquer(async()=>{
    etat.bibliotheque=await o.demander('plateau-garder',{plan,nom:plan.titre||s.nom,revisionMotifs:etat.bibliotheque.revision});
    o.statut('Modèle disponible dans la bibliothèque des vidéos de ce projet.');
  }));
}

export function bibliothequePlans(corps,o){
  const {esc,etat,miniature,bouton,cliquer}=o;
  const changer=etat.choix==='remplacer',gardes=etat.bibliotheque.motifs;
  const nom=changer?'Remplacer le plan '+(etat.i+1):'Ajouter après le plan '+(etat.i+1);
  corps.innerHTML=`<div class="pl-ligne"><h5>${nom}</h5>${bouton('pl-retour','Retour au plan')}</div>
    ${gardes.length?`<h5>Modèles du projet</h5><div class="pl-motifs">${gardes.map((x,i)=>`<div>${bouton('pl-garder-'+i,'＋ '+x.nom)}<button type="button" data-oter="${i}" aria-label="Retirer ce modèle" title="Retirer ce modèle">×</button></div>`).join('')}</div>`:''}
    ${etat.relief?'':'<p>Pour les trois scènes 3D et les films d’exemple, installe « Fabriquer la vidéo » dans Réglages. Les six autres scènes sont disponibles.</p>'}
    <div class="pl-galerie">${etat.scenes.map(s=>`<button type="button" data-scene="${s.id}" title="${esc(s.aide)}">
      ${miniature(s)}<span><b>${esc(s.nom)}</b><small>${s.groupe}</small></span></button>`).join('')}</div>
    <p class="pl-description" data-conseil>Choisis un dessin puis adapte ses textes, sa couleur et son mouvement.</p>
    <div class="pl-ligne"><h5>Films à personnaliser</h5><small>${esc(formats[o.film().format])}</small></div>
    <div class="pl-exemples">${etat.exemples.map(x=>`<button type="button" data-exemple="${esc(x.id)}">
      ${miniature({id:x.apercu})}<span><b>${esc(x.nom)}</b><small>${esc(x.description)}</small></span></button>`).join('')}</div>
    <div data-essayer-exemple></div>`;
  cliquer('pl-retour',()=>o.changer('plans'));
  for(const el of o.tous('[data-exemple]'))el.onclick=()=>{
    const x=etat.exemples.find(x=>x.id===el.dataset.exemple);
    const zone=o.lire('[data-essayer-exemple]');
    zone.innerHTML=`<div class="pl-confirmation"><p>Essayer « ${esc(x.nom)} » à la place du découpage actuel ? Tu pourras annuler le changement.</p>
      <div class="pl-outils">${bouton('pl-annuler-exemple','Annuler')}${bouton('pl-essayer','Ouvrir l’exemple',true)}</div></div>`;
    zone.scrollIntoView({block:'nearest'});
    cliquer('pl-annuler-exemple',()=>zone.replaceChildren());
    cliquer('pl-essayer',()=>o.bloquer(async()=>{
      const choix=await o.demander('plateau-exemple',{exemple:x.id,format:o.film().format});
      if(!o.actif())return;
      o.modifier(()=>{etat.partition=choix.partition;etat.i=0;etat.panneau='texte';});
      o.statut('Découpage ouvert. Choisis un plan pour le modifier ou calcule le brouillon pour voir le film.');
    }));
  };
  for(const b of o.tous('[data-scene]')){
    const s=o.modele(b.dataset.scene);
    b.onfocus=b.onmouseenter=()=>{o.lire('[data-conseil]').textContent=s.aide;};
    o.agir(b,()=>o.ajouter(s.plan,changer));
  }
  gardes.forEach((m,i)=>cliquer('pl-garder-'+i,()=>o.ajouter(m.plan,changer)));
  for(const b of o.tous('[data-oter]'))o.agir(b,async()=>{
    if(!b.dataset.ok){b.textContent='Retirer ?';b.dataset.ok=1;return;}
    const m=gardes[+b.dataset.oter];
    etat.bibliotheque=await o.demander('plateau-retirer',{id:m.id,confirme:true,revisionMotifs:etat.bibliotheque.revision});
    o.changer('bibliotheque');
  });
}

export function reglerFilm(corps,o){
  const {etat,bouton,cliquer,champTexte,actionRendu}=o;
  const p=o.film(),cadences={24:'24 i/s',25:'25 i/s',30:'30 i/s',50:'50 i/s',60:'60 i/s'};
  corps.innerHTML=`<div class="pl-formes">
    <div>${champTexte('nom','Nom de la vidéo',p.nom,70)}
      ${select(o,'format','Format',formats,p.format)}
      ${select(o,'definition','Petit côté du fichier rendu',{720:'720 px',1080:'1 080 px',2160:'2 160 px'},p.definition)}
      ${select(o,'fps','Cadence',cadences,p.fps)}</div>
    <div>${select(o,'musique','Composition locale',etat.musiques,p.musique)}
      ${glissiere('niveauMusique','Musique',p.niveauMusique,0,150,1,'%')}
      ${nombre('bpm','Tempo en battements par minute',p.bpm,50,200)}
      ${nombre('graine','Graine du dessin',p.graine,0,999999)}
      <small>La graine fixe le décor et les particules. Les sons des plans restent actifs sans musique. Le mix stéréo suit les accents à 48 kHz.</small></div>
    </div>
    <div class="pl-actions">${bouton('pl-ecouter','Écouter le mix')}<time data-pl-position></time>${bouton('pl-muet','Couper tous les sons')}<i></i>${actionRendu('maquette','Brouillon du film')}${actionRendu('film','Calculer le film',true)}</div>
    <details class="pl-explication"><summary>Réutilisation des plans · ${etat.memoire.plans} en mémoire</summary>
      <p>Les images inchangées servent au prochain calcul, même si tu déplaces un plan ou changes la musique. Le cache de ce projet occupe ${(etat.memoire.octets/1e6).toFixed(1)} Mo. Le vider conserve les modèles et les médias du montage.</p>
      ${bouton('pl-vider','Vider le cache du studio')}</details>`;
  const ecoute=ecoutePlateau(o),lecture=o.lire('[data-real=pl-ecouter]'),position=o.lire('[data-pl-position]');
  let enLecture=false,raf;
  function arreter(){
    enLecture=false;cancelAnimationFrame(raf);ecoute.arreter();
    lecture.textContent='Écouter le mix';lecture.setAttribute('aria-pressed','false');
    position.textContent='';
  }
  cliquer('pl-ecouter',()=>{
    if(enLecture)return arreter();
    enLecture=true;
    lecture.textContent='Préparation…';lecture.setAttribute('aria-pressed','true');
    ecoute.lire({
      debute:horloge=>{
        if(!horloge){arreter();o.statut('Ce montage est silencieux.');return;}
        lecture.textContent='Arrêter le mix';
        const avancer=()=>{
          if(!o.actif()||!enLecture)return;
          position.textContent=o.secondes(horloge());raf=requestAnimationFrame(avancer);
        };
        avancer();
      },
      erreur:raison=>{arreter();o.statut(raison,true);},termine:arreter,
    });
  });
  o.quandFerme(()=>{arreter();ecoute.fermer();});
  relier(o,p,arreter);
  cliquer('pl-muet',()=>o.modifier(()=>{p.musique='aucune';p.plans.forEach(l=>{l.son='silence';});},'film'));
  cliquer('pl-vider',async e=>{
    const b=o.lire('[data-real="pl-vider"]');
    if(!b.dataset.ok){b.textContent='Confirmer le vidage';b.dataset.ok=1;return;}
    etat.memoire=await o.demander('plateau-vider',{confirme:true});
    o.changer('film');o.statut('Cache du studio vidé.');
  });
}
