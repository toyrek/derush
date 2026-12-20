// Le découpage est un brouillon par vidéo. On l’enregistre avant chaque calcul.
// La pose sur la timeline est un geste distinct, réservé au film entier.
import {editerPlan,bibliothequePlans,reglerFilm} from './plateau-plans.js';
import {afficherRelecture,afficherDirection} from './plateau-relecture.js';

// Garder seulement les identifiants. Le calcul peut finir entre la fermeture
// de la feuille et sa réouverture dans la même fenêtre.
const aRevoir=new Map();

export async function studioMouvement(o){
  const {esc,lire,demander,effectuer,bouton,cliquer,statut}=o;
  const initial=await demander('plateau-etat');
  if(!o.actif())return;
  const etat={...initial,i:0,page:'plans',panneau:'texte',actuel:initial.rendus[0],avant:[],apres:[],idees:[],choix:'ajouter'};
  const cle=JSON.stringify([o.c,o.v]);
  const suivi=aRevoir.get(cle);
  if(!initial.renduActif&&suivi){
    aRevoir.delete(cle);
    if(etat.actuel&&etat.actuel.revision===suivi.revision&&etat.actuel.id!==suivi.avant)etat.page='relecture';
  }
  const instantane=()=>structuredClone({partition:etat.partition,i:etat.i});
  const film=()=>etat.partition,plan=()=>film().plans[etat.i];
  const modele=id=>initial.scenes.find(s=>s.id===id);
  const scene=()=>modele(plan().scene);
  const tous=s=>[...o.zone.querySelectorAll(s)];
  const secondes=t=>Number(t).toLocaleString('fr-FR',{maximumFractionDigits:2})+' s';
  let propre=JSON.stringify(film()),detacher=null,occupe=false,champ=null;
  const change=()=>JSON.stringify(film())!==propre;
  o.garder(change);
  function fermer(){detacher?.();detacher=null;}
  o.nettoyer(fermer);
  const quandFerme=fn=>{detacher=fn;};
  const options=(table,v)=>Object.entries(table).map(([k,nom])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(nom)}</option>`).join('');
  const champTexte=(cle,nom,valeur,max=64)=>`<label class="pl-champ"><span>${esc(nom)}</span><input data-valeur="${cle}" maxlength="${max}" value="${esc(valeur)}"></label>`;
  const miniature=(s,classe='')=>`<img draggable="false" class="${classe}" src="/plateau/${esc(s.id)}.webp" alt="">`;
  // Une image du viseur ou du dernier calcul remplace la vignette générique.
  // La clé suit le dessin dans les déplacements et les annulations.
  const vignettes=new Map();
  const cleDessin=l=>JSON.stringify([film().format,film().graine,film().fps,l]);
  function illustrerPlan(i,src){
    vignettes.set(cleDessin(film().plans[i]),src);
    if(vignettes.size>48)vignettes.delete(vignettes.keys().next().value);
    const img=lire('[data-pl-index="'+i+'"] img');
    if(img)img.src=src;
  }
  function illustrerFilm(){
    const x=etat.rendus.find(x=>x.accents&&x.revision===etat.revision);
    if(!x||change())return;
    const grille=new Image();
    grille.onload=()=>{
      if(!o.actif()||change()||x.revision!==etat.revision)return;
      const n=film().plans.length,colonnes=x.bilan.colonnesAccents,lignes=Math.ceil(n/colonnes);
      const w=grille.width/colonnes,h=grille.height/lignes;
      const toile=document.createElement('canvas');toile.width=144;toile.height=96;
      const c=toile.getContext('2d'),f=Math.min(144/w,96/h);
      for(let i=0;i<n;i++){
        c.fillStyle='#0b0c0f';c.fillRect(0,0,144,96);
        c.drawImage(grille,i%colonnes*w,Math.floor(i/colonnes)*h,w,h,(144-w*f)/2,(96-h*f)/2,w*f,h*f);
        illustrerPlan(i,toile.toDataURL('image/jpeg',.88));
      }
    };
    grille.src='data:image/jpeg;base64,'+x.accents;
  }
  const imagePlan=l=>vignettes.get(cleDessin(l));
  function enregistrerGeste(el=null){
    if(el&&el===champ)return;
    champ=el;
    etat.avant.push(instantane());
    if(etat.avant.length>40)etat.avant.shift();
    etat.apres.length=0;
  }
  function actualiser(){
    if(!o.actif())return;
    const p=film();
    const images=p.plans.reduce((n,l)=>n+Math.round((l.duree||0)*p.fps),0);
    const resume=lire('[data-resume-plateau]');
    if(!resume)return;
    resume.textContent=p.plans.length+(p.plans.length>1?' plans':' plan')+' · '+secondes(images/p.fps)+' · '+p.fps+' i/s';
    const b=lire('[data-real="pl-sauver"]');
    b.textContent=change()||!etat.revision?'Enregistrer':'Enregistré';
    b.disabled=!change()&&!!etat.revision;
    lire('[data-real="pl-annuler"]').disabled=!etat.avant.length;
    lire('[data-real="pl-retablir"]').disabled=!etat.apres.length;
  }
  function historique(retour){
    const de=retour?etat.avant:etat.apres,vers=retour?etat.apres:etat.avant;
    if(!de.length)return;
    vers.push(instantane());Object.assign(etat,de.pop());afficher('plans');
  }
  async function bloquer(fn){
    if(occupe)throw Error('Attends la fin du calcul.');
    occupe=true;
    const element=lire('[data-plateau]');
    if(element)element.inert=true;
    try{return await fn();}
    finally{
      occupe=false;
      if(element)element.inert=false;
      if(o.actif()){const courant=lire('[data-plateau]');if(courant)courant.inert=false;actualiser();}
    }
  }
  async function sauver(){
    if(!change()&&etat.revision)return;
    const x=await demander('plateau-enregistrer',{partition:film(),revision:etat.revision});
    if(!o.actif())return;
    // Une tentative de rendu peut échouer après l’enregistrement. Les champs
    // visibles restent reliés au même objet pour la correction qui suit.
    const {plans,brief,...reglages}=x.partition;
    Object.assign(film(),reglages);Object.assign(film().brief,brief);
    plans.forEach((v,i)=>Object.assign(film().plans[i],v));
    etat.revision=x.revision;propre=JSON.stringify(film());
    actualiser();
  }
  function modifier(fn,page='plans'){
    enregistrerGeste();fn();afficher(page);
  }
  function ajouter(l,remplacer=false){
    if(!remplacer&&film().plans.length>=16)throw Error('Le film contient déjà seize plans.');
    modifier(()=>{
      if(remplacer)film().plans[etat.i]=structuredClone(l);
      else film().plans.splice(++etat.i,0,structuredClone(l));
      etat.panneau='texte';
    });
  }
  async function calculer(mode,suivi=null){
    return bloquer(async()=>{
      if(!suivi)await sauver();
      if(!o.actif())return;
      aRevoir.set(cle,{revision:etat.revision,avant:etat.rendus[0]?.id});
      if(aRevoir.size>32)aRevoir.delete(aRevoir.keys().next().value);
      let r;
      try{
        r=await effectuer('plateau-calculer',{mode,indice:etat.i,revision:etat.revision,annulable:true},'Dessin et relecture',suivi);
      }finally{if(o.actif())aRevoir.delete(cle);}
      if(!o.actif())return;
      etat.memoire=r.memoire;etat.actuel=r;
      const compte=[0,0];
      etat.rendus=[r,...etat.rendus].filter(x=>++compte[Number(x.indice===null)]<=2);
      afficher('relecture');illustrerFilm();
    });
  }
  function brancherRendus(){
    for(const b of tous('[data-calcul]'))o.agir(b,()=>calculer(b.dataset.calcul));
  }
  const actionRendu=(mode,nom,principal=false)=>`<button type="button" class="btn${principal?' principal':''}" data-calcul="${mode}">${esc(nom)}</button>`;
  const u={...o,etat,tous,secondes,modele,plan,film,scene,quandFerme,modifier,enregistrerGeste,actualiser,ajouter,changer:afficher,
    options,miniature,illustrerPlan,imagePlan,champTexte,bloquer,sauver,change,actionRendu};
  function afficher(page=etat.page){
    if(!o.actif())return;
    fermer();champ=null;etat.page=page;
    o.zone.parentElement.scrollTop=0;
    statut();
    const onglets={plans:'Plans',bibliotheque:'Bibliothèque',direction:'Brief',film:'Format et son',relecture:'Relecture'};
    o.zone.innerHTML=`<section data-plateau>
      <div class="pl-entete"><h4>Studio mouvement</h4>
        <span data-resume-plateau></span><i></i>
        <button class="btn" type="button" data-real="pl-annuler" title="Annuler la dernière modification" aria-label="Annuler">↶</button>
        <button class="btn" type="button" data-real="pl-retablir" title="Rétablir la modification" aria-label="Rétablir">↷</button>
        ${bouton('pl-sauver','Enregistrer')}${page==='plans'?actionRendu('film','Calculer le film',true):''}</div>
      <div class="pl-onglets" aria-label="Studio mouvement">${Object.entries(onglets).map(([id,t])=>
        `<button type="button" data-pl-page="${id}" aria-current="${page===id}">${t}${id==='relecture'&&etat.rendus.length?'<b>'+etat.rendus.length+'</b>':''}</button>`).join('')}</div>
      <div class="pl-page"></div></section>`;
    const corps=lire('.pl-page');
    for(const b of tous('[data-pl-page]'))b.onclick=()=>{
      if(b.dataset.plPage==='bibliotheque')etat.choix='ajouter';
      afficher(b.dataset.plPage);
    };
    cliquer('pl-annuler',()=>historique(true));
    cliquer('pl-retablir',()=>historique(false));
    cliquer('pl-sauver',()=>bloquer(async()=>{
      await sauver();afficher();
      statut('Découpage enregistré pour cette vidéo.');
    }));
    ({plans:editerPlan,bibliotheque:bibliothequePlans,direction:afficherDirection,film:reglerFilm,relecture:afficherRelecture})[page](corps,u);
    brancherRendus();actualiser();
  }
  afficher();illustrerFilm();
  // Fermer la fenêtre de Réalisation n’interrompt pas la file de calcul.
  if(initial.renduActif)await calculer(null,initial.renduActif);
}
