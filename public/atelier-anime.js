// Outils → Réalisation → Dessin animé. Un calcul ne déplace ni les clés ni le montage.
import {maximum,maximumImages,durees,raisonInterdite,retourPossible,allerRetour,reporterRemarques} from './poses-anime.js';
import {toile,premierEnvol,ventDuSoir,envoyerFeuille,lireFeuille,importerDessins,avecIntervalles,seulementLesCles} from './dessins-anime.js';
import {bancAnime} from './banc-anime.js';
import {panneauAnime} from './panneau-anime.js';
import {relectureAnime} from './relecture-anime.js';

export async function atelierAnime(o){
  const etat=await o.demander('anime-etat');
  if(!o.actif())return;
  const {moteurs}=etat,{lire,statut}=o;
  let revision=etat.revision,rendu=etat.rendu,proposition=null;
  let plan=etat.plan?lireFeuille(etat.plan):premierEnvol(),sauve=plan;
  let indice=0,page='dessin',occupe=false,modeFichier='',ferme=false;
  const historique=[],suite=[];
  o.zone.innerHTML=panneauAnime(o,moteurs);
  const cadre=lire('.an-atelier'),bande=lire('.an-bande'),regie=lire('.an-regie');
  const bouton=nom=>lire('[data-an='+nom+']'),champ=nom=>lire('[data-an-val='+nom+']');
  const present=()=>proposition?.essai??plan;
  const change=()=>sauve!==plan;
  const montrable=()=>rendu&&revision===rendu.revision&&!change()&&!proposition;
  const possible=()=>!ferme&&o.actif();
  const pinceau=()=>page==='dessin'&&!occupe&&!proposition;
  const banc=bancAnime(o,{plan:present,choisir:selection,peindre:pinceau,couleur:()=>lire('[data-an-teinte]').value,
    epaisseur:()=>Number(lire('[data-an-pointe]').value),teinter:()=>pinceau()&&lire('[data-an-voisins]').checked,
    modifier:(i,image)=>changerDessin({image},i)});
  o.garder(()=>change());
  o.nettoyer(()=>{ferme=true;banc.fermer();});

  async function agir(fn){
    if(occupe||!possible())return;
    statut();
    try{
      const t=fn();
      if(t?.then){
        occupe=true;cadre.inert=true;
        await t;
      }
    }catch(e){if(possible())statut(e.message,true);}
    finally{occupe=false;cadre.inert=false;}
  }
  function clic(nom,fn){
    const b=bouton(nom);
    if(b)b.onclick=()=>agir(fn);
  }
  function miniature(dessin){
    const c=document.createElement('canvas');
    c.width=192;c.height=108;c.getContext('2d').drawImage(dessin.image,0,0,c.width,c.height);
    return c;
  }
  function montrerPaire(){
    const zone=lire('[data-an-paire]'),raison=lire('[data-an-raison]');
    const choix=raisonInterdite(plan,indice);
    zone.replaceChildren();
    for(const k of [indice,indice+1]){
      const d=plan.dessins[k];
      if(!d)break;
      if(k>indice)zone.append('→');
      const c=miniature(d);c.title='Dessin '+(k+1);zone.append(c);
    }
    const absent=!moteurs.tooncrafter;
    bouton('animer').disabled=!!choix||absent;
    raison.textContent=choix||(absent?'ToonCrafter est absent. Tu peux toujours dessiner les intervalles à la main.':
      'Dessins '+(indice+1)+' et '+(indice+2)+' · calcul local. Tu pourras vérifier le résultat avant insertion.');
  }
  function selection(i,lecture){
    indice=i;
    const p=present(),n=p.dessins.length,d=p.dessins[i],dernier=i===n-1;
    lire('[data-an-numero]').textContent='Dessin '+(i+1);
    champ('duree').value=d.duree;
    champ('coupe').checked=d.coupe;champ('coupe').disabled=dernier;
    bouton('retirer').disabled=n===1;
    bouton('avant').disabled=i===0;bouton('apres').disabled=dernier;
    bouton('dupliquer').disabled=bouton('ajouter').disabled=n>=maximum;
    bouton('accent').disabled=p.son==='silence'||i===p.accent;
    lire('[data-an-synchro]').textContent=p.son==='silence'?'Aucune piste':'Son au dessin '+(p.accent+1);
    regie.classList.toggle('an-en-lecture',lecture);
    if(page==='mouvement'&&!proposition&&!lecture)montrerPaire();
  }
  function onglet(nom){
    page=nom;
    for(const b of cadre.querySelectorAll('[data-an-page]'))b.setAttribute('aria-pressed',String(b.dataset.anPage===nom));
    for(const x of cadre.querySelectorAll('[data-an-panneau]'))x.hidden=x.dataset.anPanneau!==nom;
    cadre.dataset.page=nom;banc.rafraichir();
  }
  function suivreRetouches(){
    const suivi=lire('[data-an-suivi]'),liste=lire('[data-an-liste]');
    const visibles=plan.dessins.flatMap((d,i)=>(d.rappels??[]).map((texte,k)=>({texte,i,k})));
    suivi.hidden=!!proposition||!visibles.length;
    liste.replaceChildren();
    if(suivi.hidden)return;
    const temps=durees(plan.dessins);
    suivi.querySelector('summary').textContent=visibles.length===1?'Une retouche à revoir':visibles.length+' retouches à revoir';
    for(const {texte,i,k} of visibles){
      const ligne=document.createElement('div');
      ligne.className='an-ligne';
      const position='Dessin '+(i+1)+' · '+o.temps(temps.debuts[i]/plan.fps);
      ligne.innerHTML=`<button class="an-note" type="button" data-an-revoir="${i}"><b>${position}</b></button>
        <button type="button" class="btn petit" data-an-fait title="Retirer ce point de la feuille">Fait</button>`;
      const note=ligne.querySelector('.an-note');
      note.append(texte);
      note.onclick=()=>agir(()=>{
        page='dessin';banc.arreter();onglet(page);banc.aller(i);
        lire('[data-an-cadre]').scrollIntoView({block:'nearest'});
      });
      const fait=ligne.querySelector('[data-an-fait]');
      fait.setAttribute('aria-label','Marquer comme fait · '+texte);
      fait.onclick=()=>agir(()=>{
        const dessin=plan.dessins[i];
        changerDessin({rappels:dessin.rappels.filter((_,j)=>j!==k)},i);
      });
      liste.append(ligne);
    }
  }
  function reporter(notes){
    const x=reporterRemarques(plan,notes);
    if(!x){statut('Ces remarques figurent déjà sur la feuille.');return;}
    revenir();page='dessin';
    appliquer(x.plan,x.premier);
    lire('[data-an-suivi]').open=true;
    statut('Retouches ajoutées. Enregistre la feuille pour les garder au prochain lancement.');
  }
  function afficher(i=indice){
    banc.arreter();
    const p=present(),n=p.dessins.length,d=durees(p.dessins);
    indice=Math.min(Math.max(0,i),n-1);
    const ancien=bande.scrollLeft;
    bande.replaceChildren();
    p.dessins.forEach((v,k)=>{
      const b=document.createElement('button');
      b.type='button';b.dataset.anIndex=k;
      b.title='Dessin '+(k+1)+' · '+v.duree+' image'+(v.duree>1?'s':'')+' · '+o.temps(d.debuts[k]/p.fps);
      if(v.rappels?.length){b.classList.add('an-a-revoir');b.title+=' · À revoir';}
      b.setAttribute('aria-label',b.title);
      const note=p.son!=='silence'&&p.accent===k;
      const ajout=proposition&&k>proposition.indice&&k<=proposition.indice+14;
      const repere=proposition?.controle.reperes.find(r=>k===r.indice+proposition.indice);
      if(repere){
        b.classList.add('an-ecart');b.title+=repere.raison==='ecart'?' · Écart marqué':' · Dessin presque immobile';
      }
      b.classList.toggle('an-nouveau',!!ajout);b.classList.toggle('an-coupe',v.coupe);
      const pied=document.createElement('span');
      pied.innerHTML=`<b>${String(k+1).padStart(2,'0')}</b>${note?o.ic('onde'):''}<span>×${v.duree}</span>`;
      b.append(miniature(v),pied);
      b.onclick=()=>banc.aller(k);bande.append(b);
    });
    bande.scrollLeft=ancien;
    suivreRetouches();
    for(const c of cadre.querySelectorAll('[data-an-val]')){
      const cle=c.dataset.anVal;
      if(Object.hasOwn(p,cle)){
        if(c.type==='checkbox')c.checked=p[cle];
        else c.value=p[cle];
      }
    }
    const traitement=p.largeur!==512;
    champ('anime4k').disabled=!traitement||!moteurs.anime4k&&!p.anime4k;
    lire('[data-an-finition]').textContent=!traitement?'Taille du dessin d’origine.':
      p.anime4k&&!moteurs.anime4k?'Anime4K est absent. Décoche cette option pour calculer.':
      p.anime4k?'Agrandissement sur la carte graphique.':'Agrandissement classique du 512 × 288.';
    bouton('calculer').disabled=p.anime4k&&!moteurs.anime4k;
    bouton('cles').disabled=n<=2||p.dessins.some(x=>x.coupe);
    bouton('cles').title='Ne garder que le premier et le dernier dessin d’un plan sans coupe';
    bouton('relire').hidden=!montrable();
    bouton('boucle').hidden=!!proposition||!retourPossible(p);
    bouton('annuler').disabled=!historique.length||!!proposition;
    bouton('refaire').disabled=!suite.length||!!proposition;
    bouton('enregistrer').disabled=!!proposition||!!revision&&!change();
    lire('[data-an-total]').textContent=n+' dessin'+(n>1?'s':'')+' · '+d.images+' im. · '+o.temps(d.images/p.fps);
    lire('[data-an-indication]').textContent=p.fps+' i/s · '+(p.son==='silence'?'muet':'stéréo');
    lire('[data-an-etat]').textContent=proposition?'Proposition à confirmer':change()?'Modifications en attente':revision?'Enregistré sur cette vidéo':'Exemple · Premier envol';
    lire('.an-proposition').hidden=!proposition;
    for(const el of [lire('.an-outils'),regie,lire('.an-pied'),champ('nom')])el.inert=!!proposition;
    cadre.classList.toggle('an-essai',!!proposition);
    banc.aller(indice);
    onglet(page);
  }

  function appliquer(nouveau,i=indice){
    if(proposition)return;
    if(nouveau.dessins.length>maximum||durees(nouveau.dessins).images>maximumImages)
      throw Error('Garde au maximum 32 dessins et 480 images sur ce plan.');
    historique.push({plan,indice});suite.length=0;
    // Un changement de couleur ne copie pas toute la feuille. Borne aussi les imports successifs.
    const distincts=new Set(nouveau.dessins.map(x=>x.image));
    for(let k=historique.length-1;k>=0;k--){
      for(const v of historique[k].plan.dessins)distincts.add(v.image);
      if(distincts.size>80||historique.length-k>40){historique.splice(0,k+1);break;}
    }
    plan=nouveau;afficher(i);
  }
  function reprendre(de,vers){
    if(!de.length||proposition)return;
    vers.push({plan,indice});const x=de.pop();plan=x.plan;afficher(x.indice);
  }
  function changerDessin(valeurs,i=indice){
    const dessins=plan.dessins.map((d,k)=>k===i?{...d,...valeurs}:d);
    appliquer({...plan,dessins},i);
  }
  function ajouter(image){
    const dessins=plan.dessins.slice(),d=dessins[indice];
    dessins[indice]={...d,coupe:false};
    dessins.splice(indice+1,0,{image,duree:plan.pas,coupe:d.coupe});
    appliquer({...plan,dessins,accent:plan.accent>indice?plan.accent+1:plan.accent},indice+1);
  }
  function retirer(){
    if(plan.dessins.length<2)return;
    const dessins=plan.dessins.slice(),[ancien]=dessins.splice(indice,1);
    if(indice&&(ancien.coupe||indice===dessins.length))dessins[indice-1]={...dessins[indice-1],coupe:indice<dessins.length};
    const accent=Math.min(dessins.length-1,plan.accent>indice?plan.accent-1:plan.accent);
    appliquer({...plan,dessins,accent});
  }
  function deplacer(sens){
    const i=indice+sens,actuel=plan.dessins[indice],voisin=plan.dessins[i];
    if(!voisin)return;
    const dessins=plan.dessins.slice();
    dessins[indice]={...voisin,coupe:actuel.coupe};dessins[i]={...actuel,coupe:voisin.coupe};
    const accent=plan.accent===indice?i:plan.accent===i?indice:plan.accent;
    appliquer({...plan,dessins,accent},i);
  }

  async function enregistrer(){
    if(revision&&!change())return;
    if(proposition)throw Error('Insère ou écarte les dessins proposés avant de continuer.');
    const x=await o.demander('anime-enregistrer',{plan:envoyerFeuille(plan),revision});
    if(!possible())throw Error('La rubrique a été fermée.');
    revision=x.revision;sauve=plan;rendu=null;afficher();
  }
  async function exporter(ouvrir=false){
    banc.arreter();
    await enregistrer();
    const x=await o.demander('anime-exporter',{revision,id:montrable()?rendu.id:null,confirme:true,ouvrir,montrer:!ouvrir});
    if(possible())statut((x.lance?'Ouverture demandée dans OpenToonz. ':'')+
      (montrable()?'Film et dessins conservés dans ':'Dessins conservés dans ')+x.dossier+'.');
  }
  async function proposer(x,decor=!!x.zone,position=x.indice+1){
    if(revision!==x.revision)throw Error('Ces dessins concernent une autre version.');
    const v=await o.demander('anime-proposition',{id:x.id,revision,decor});
    if(!possible())return;
    proposition={...x,controle:v.controle,decor:v.decor,essai:avecIntervalles(plan,x.indice,v.intervalles)};
    lire('[data-an-fond]').hidden=!x.zone;
    lire('[data-an-decor]').checked=v.decor;
    lire('[data-an-calcul]').textContent='14 dessins proposés'+(x.mesure?' · '+o.temps(x.mesure.secondes):'');
    const numeros=v.controle.reperes.map(r=>r.indice+x.indice+1);
    lire('[data-an-saute]').textContent=numeros.length?'Vérifie la transition vers '+(numeros.length>1?'les dessins ':'le dessin ')+numeros.join(', ')+'.':
      'Vérifie les silhouettes et les raccords en lecture.';
    page='mouvement';afficher(position);
    lire('.an-proposition').scrollIntoView({block:'nearest'});
  }
  function revenir(i){
    const zone=lire('[data-an-review]');
    zone.querySelector('video')?.pause();zone.replaceChildren();zone.hidden=true;
    cadre.classList.remove('an-revoir');
    if(i!=null){page='dessin';afficher(i);}
    o.zone.parentElement.scrollTop=0;
  }
  function relire(){
    if(!montrable())throw Error('Recalcule le film pour voir les dernières retouches.');
    banc.arreter();
    cadre.classList.add('an-revoir');
    relectureAnime(o,rendu,plan,{revenir,agir,exporter,reporter});
    o.zone.parentElement.scrollTop=0;
  }
  async function calculer(action,suivi=null){
    banc.arreter();
    if(!suivi)await enregistrer();
    const animer=action==='anime-intervalles';
    const x=await o.effectuer(action,{revision,indice,annulable:true},animer?'Calcul des intervalles':'Calcul du film',suivi);
    if(!possible())return;
    if(animer)await proposer(x);
    else{rendu=x;relire();}
  }

  const fichier=lire('[data-an-fichier]');
  for(const mode of ['ouvrir','remplacer','retour'])clic(mode,()=>{
    banc.arreter();modeFichier=mode;fichier.value='';
    fichier.multiple=mode!=='remplacer';
    fichier.accept=mode==='retour'?'.png':'.png,.jpg,.jpeg,.webp'+(mode==='ouvrir'?',.json':'');
    fichier.click();
  });
  fichier.onchange=()=>agir(async()=>{
    if(!fichier.files.length)return;
    const mode=modeFichier||'ouvrir';
    const p=await importerDessins(plan,fichier.files,mode,indice);
    if(!possible())return;
    appliquer(p,mode==='ouvrir'?0:indice);
    statut(mode==='retour'?'Les dessins corrigés ont repris leur place. Les durées sont conservées.':'Les dessins sont chargés. Tu peux annuler cette opération.');
  });
  for(const e of cadre.querySelectorAll('[data-an-page]'))e.onclick=()=>agir(()=>{
    banc.arreter();onglet(e.dataset.anPage);
  });
  for(const b of cadre.querySelectorAll('[data-an-encre]'))b.onclick=()=>{
    lire('[data-an-teinte]').value=b.dataset.anEncre;
  };
  lire('[data-an-pointe]').oninput=e=>{lire('[data-an-taille]').textContent=e.target.value+' px';};
  lire('[data-an-voisins]').onchange=()=>banc.rafraichir();
  for(const c of cadre.querySelectorAll('[data-an-val]'))c.onchange=()=>agir(()=>{
    if(proposition)return;
    const k=c.dataset.anVal;
    try{
      if(!c.checkValidity()||c.type==='number'&&!Number.isInteger(c.valueAsNumber))throw Error('Choisis un entier entre '+c.min+' et '+c.max+'.');
      const v=c.type==='checkbox'?c.checked:k==='nom'?c.value.trim()||'Dessin animé':['son','texte'].includes(k)?c.value.trim():Number(c.value);
      if(k==='duree'||k==='coupe'){changerDessin({[k]:v});return;}
      if(v!==plan[k])appliquer({...plan,[k]:v,...(k==='largeur'&&v===512?{anime4k:false}:{})});
    }catch(e){afficher();throw e;}
  });
  clic('enregistrer',async()=>{banc.arreter();await enregistrer();if(possible())statut('Feuille enregistrée sur cette vidéo.');});
  clic('debut',()=>banc.aller(0));
  clic('lire',()=>banc.basculer());
  clic('precedent',()=>banc.position(banc.image()-1));
  clic('suivant',()=>banc.position(banc.image()+1));
  clic('annuler',()=>reprendre(historique,suite));
  clic('refaire',()=>reprendre(suite,historique));
  lire('[data-an-exemple]').onchange=e=>agir(()=>{
    const choix=e.target.value;e.target.value='';
    if(!choix)return;
    page=choix==='vent'?'mouvement':'dessin';
    if(choix==='vide')appliquer({...plan,nom:'Dessin animé',texte:'',dessins:[{image:toile(),duree:plan.pas,coupe:false}],son:'silence',accent:0},0);
    else appliquer(choix==='vent'?ventDuSoir():premierEnvol(),0);
  });
  clic('boucle',()=>appliquer(allerRetour(plan),0));
  lire('[data-an-decor]').onchange=e=>agir(async()=>{
    banc.arreter();
    try{await proposer(proposition,e.target.checked,indice);}
    catch(err){e.target.checked=proposition.decor;throw err;}
  });
  clic('dupliquer',()=>ajouter(plan.dessins[indice].image));
  clic('ajouter',()=>ajouter(toile()));
  clic('retirer',retirer);
  clic('avant',()=>deplacer(-1));clic('apres',()=>deplacer(1));
  clic('cles',()=>appliquer(seulementLesCles(plan),0));
  clic('accent',()=>appliquer({...plan,accent:indice}));
  clic('animer',()=>calculer('anime-intervalles'));
  clic('ecarter',async()=>{
    const {id,indice:i}=proposition;
    await o.demander('anime-ecarter',{id,revision});
    if(possible()){proposition=null;afficher(i);}
  });
  clic('appliquer',()=>{
    const {essai,indice:i}=proposition;proposition=null;page='dessin';appliquer(essai,i+1);
    statut('Les deux clés sont intactes. Tu peux reprendre chaque dessin et enregistrer le plan.');
  });
  clic('calculer',()=>calculer('anime-calculer'));
  clic('relire',relire);
  clic('exporter',()=>exporter());
  clic('toonz',()=>exporter(true));
  bande.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight',' '].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key===' ')agir(()=>banc.basculer());
    else banc.aller(Math.max(0,Math.min(present().dessins.length-1,indice+(e.key==='ArrowRight'?1:-1))));
  };
  afficher();
  if(etat.enCours)await agir(()=>calculer(etat.enCours.action,etat.enCours.id));
  else if(etat.proposition)await agir(()=>proposer(etat.proposition));
}
