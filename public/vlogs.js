// Le carnet et la revue sont les mêmes sur l’ordinateur et sur le téléphone. Chaque écran garde son propre état.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bouton=(action,titre,attributs='',principal=false)=>'<button type="button" class="vg-btn'+(principal?' vg-principal':'')+'" data-vg="'+action+'" '+attributs+'>'+esc(titre)+'</button>';
const duree=s=>{const secondes=Math.round(s);return secondes<60?secondes+' s':Math.floor(secondes/60)+' min '+String(secondes%60).padStart(2,'0')+' s';};
/** « 1 rush », « 3 rushs » : le nom s’accorde avec le nombre. */
const pluriel=(n,mot)=>n+' '+mot+(n>1?'s':'');
const date=j=>new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(j+'T12:00:00'));
const moteurs={claude:'Claude',codex:'ChatGPT (Codex)',gemini:'Gemini',e4b:'Gemma E4B','12b':'Gemma 12B',qwen:'Qwen'};
const reseaux={tiktok:'TikTok',instagram:'Instagram',youtube:'YouTube'};
const optionsIA='<option value="auto">IA choisie dans Dérush</option><option value="claude">Claude</option><option value="codex">ChatGPT (Codex)</option><option value="gemini">Gemini</option>';
const champsIA='<label>Rédaction des idées<select name="ia">'+optionsIA+'<option value="local">Gemma sur cet ordinateur</option></select></label>'+
  '<label class="vg-case"><input type="checkbox" name="double" checked>Faire relire les rushs par un deuxième modèle local disponible</label>';
function fenetre(titre,retour) {
  const d=document.createElement('dialog');d.className='vg-fenetre';d.setAttribute('aria-label',titre);
  d.innerHTML='<header class="vg-entete"><img src="/icone.svg" width="36" height="36" alt=""><h2 tabindex="-1"></h2><button type="button" class="vg-fermer" aria-label="Fermer"><svg class="ic" aria-hidden="true"><use href="#i-fermer"/></svg></button></header><main class="vg-contenu"></main><p class="vg-message" role="status"></p>';
  const zone=d.querySelector('main'),message=d.querySelector('.vg-message'),titreEl=d.querySelector('h2');titreEl.textContent=titre;
  document.body.append(d);d.showModal();titreEl.focus();
  d.querySelector('.vg-fermer').onclick=()=>d.close();
  d.addEventListener('close',()=>{d.remove();retour?.();},{once:true});
  return {d,zone,message,titreEl};
}
export function ouvrirRevueVlog({titre,url,nom,consulter,lancer,valider,retoucher,copier,validee=false,retour}) {
  const {d,zone,message}=fenetre(titre||'Revue du montage',retour);
  zone.innerHTML='<video class="vg-film" controls playsinline preload="metadata"></video><div class="vg-validation"></div><div class="vg-note" aria-live="polite"></div><div class="vg-outils"><label>IA pour l’analyse<select name="moteur">'+optionsIA+'</select></label>'+bouton('analyser','Analyser pour les réseaux')+'</div><div class="vg-revision"></div>';
  zone.querySelector('video').src=url;
  const resultat=zone.querySelector('.vg-note'),outils=zone.querySelector('.vg-outils'),revision=zone.querySelector('.vg-revision');
  if(retoucher)revision.innerHTML='<details><summary>Demander une retouche</summary><form><label>Correction souhaitée<textarea name="correction" maxlength="1200" placeholder="Par exemple, raccourcis l’introduction."></textarea></label><button class="vg-btn" type="submit">Envoyer la demande</button></form></details>';
  const validation=zone.querySelector('.vg-validation');
  let enCours=null,minute,dernier,notePrete=false,priorites=[],boutonsAffiches=null;
  /**
   * Valider et télécharger ne dépendent pas de la note : si aucune IA ne répond, la personne garde la main sur sa vidéo.
   * La zone n’est réécrite que si elle change, pour ne pas retirer un bouton sous le doigt à chaque relecture de la note.
   */
  function montrerValidation(){
    const aValider=valider && !validee;
    const adresse=url+(url.includes('?')?'&':'?')+'dl=1';
    const telecharger='<a class="vg-btn'+(aValider?'':' vg-principal')+'" download="'+esc(nom)+'" href="'+esc(adresse)+'">Télécharger le MP4</a>';
    const validerIci=!aValider?'':notePrete?bouton('valider','Valider cette version','',true):bouton('valider','Valider sans note','data-sans-note="1"');
    const boutons=validerIci+telecharger+(copier?bouton('copier','Créer une copie de montage'):'');
    if(boutons!==boutonsAffiches){boutonsAffiches=boutons;validation.innerHTML=boutons;}
  }
  async function lire(action=false){
    // Une analyse demandée pendant une lecture de la note attend sa fin : ce clic ne faisait rien, sans un mot.
    if(enCours && action)await enCours;
    if(enCours || !d.open)return;
    let fin;enCours=new Promise(ok=>{fin=ok;});
    try{
      const e=await (action?lancer(zone.querySelector('[name=moteur]').value,notePrete):consulter());
      if(!d.open)return;
      const pret=e.etat==='fini',travail=['mesures','ia'].includes(e.etat);
      priorites=e.priorites??[];
      notePrete=pret;outils.hidden=travail;
      outils.querySelector('button').textContent=pret?'Demander un autre avis':'Analyser pour les réseaux';
      outils.querySelector('button').classList.toggle('vg-principal',!pret);
      if(JSON.stringify(e)!==dernier){
        dernier=JSON.stringify(e);
        resultat.innerHTML=pret ? '<div class="vg-score"><strong>'+esc(e.score)+'<small>/100</small></strong><div><h3>Analyse pour les réseaux</h3><span>'+esc(moteurs[e.moteur]||e.moteur||'IA de Dérush')+'</span></div></div><p>'+esc(e.verdict)+'</p>'+
          (e.reseaux?.length?'<div class="vg-reseaux">'+e.reseaux.map(x=>'<div><b>'+esc(reseaux[x.id]||x.id)+'</b><strong>'+esc(x.note)+'/10</strong></div>').join('')+'</div><details><summary>Avis par réseau</summary>'+e.reseaux.map(x=>'<p><b>'+esc(reseaux[x.id]||x.id)+'</b><br>'+esc(x.pourquoi)+'</p>').join('')+'</details>':'')+
          (priorites.length?'<h4>À améliorer en premier</h4><ol>'+priorites.map((p,k)=>'<li>'+esc(p.titre)+(p.demande?'<p>'+esc(p.demande)+'</p>'+(retoucher?bouton('conseil','Préparer cette retouche','data-conseil="'+k+'"'):''):'')+'</li>').join('')+'</ol>':'')+
          (e.axes?.length?'<details><summary>Détail des notes</summary>'+e.axes.map(x=>'<p><b>'+esc(x.nom)+' · '+esc(x.note)+'/10</b><br>'+esc(x.conseil)+'</p>').join('')+'</details>':'')+
          (e.erreur?'<p>'+esc(e.erreur)+' La dernière note obtenue reste affichée.</p>':'') :
          '<p>'+esc(e.erreur||({mesures:'Dérush mesure le rythme, le son et l’accroche…',ia:'L’IA regarde la vidéo et prépare sa note…',rien:'La vidéo est prête à être analysée.'}[e.etat])||'Lecture de l’analyse…')+'</p>';
      }
      montrerValidation();
      clearTimeout(minute);if(travail)minute=setTimeout(()=>lire(),2300);
    }catch(e){if(d.open)message.textContent=e.message;}finally{enCours=null;fin();}
  }
  zone.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-vg]');if(!b)return;
    b.disabled=true;message.textContent='';
    try{if(b.dataset.vg==='analyser')await lire(true);
      if(b.dataset.vg==='conseil'){revision.querySelector('details').open=true;const t=revision.querySelector('textarea');t.value=priorites[Number(b.dataset.conseil)]?.demande||'';t.focus();}
      if(b.dataset.vg==='copier'){const p=await copier();message.textContent='Tu peux ouvrir « '+p.titre+' » dans la bibliothèque pour modifier ses plans.';}
      if(b.dataset.vg==='valider'){await valider(b.dataset.sansNote==='1');validee=true;montrerValidation();message.textContent='Version validée.';}}
    catch(e){message.textContent=e.message;}finally{b.disabled=false;}
  });
  const form=revision.querySelector('form');
  if(form)form.onsubmit=async ev=>{ev.preventDefault();const texte=form.elements.correction.value.trim();if(!texte)return;
    const b=form.querySelector('button');b.disabled=true;try{await retoucher(texte);message.textContent='Correction transmise. Tu retrouveras le résultat dans Dérush.';form.reset();}
    catch(e){message.textContent=e.message;}finally{b.disabled=false;}};
  d.addEventListener('close',()=>clearTimeout(minute),{once:true});
  // Les boutons sont là avant la première lecture de la note : une note qui ne répond pas ne les retient pas.
  montrerValidation();lire();
}

export async function ouvrirCarnetsVlogs({api,film,extrait,mobile=false,alerte,espaces=[],espace='moi',majBibliotheque,choisirNatif}) {
  const {d,zone,message,titreEl}=fenetre('Carnets de vlogs',majBibliotheque);
  let page='liste',s=null,tab='journal',jour=null,limite=80,minute,signature='',numero=0,occupe=false;
  const brouillons=new Map();
  const cleQuestion=q=>JSON.stringify([s.id,jour,q]);
  const setMessage=t=>{if(d.open)message.textContent=t??'';};
  const get=id=>api('GET','/api/vlogs/'+id+'?limite='+limite+(jour?'&jour='+encodeURIComponent(jour):''));
  const post=(id,a,data={})=>api('POST','/api/vlogs/'+id+'/'+a,data);
  function entete(t){titreEl.textContent=t;d.setAttribute('aria-label',t);zone.scrollTop=0;titreEl.focus({preventScroll:true});setMessage('');}
  function changer(n){clearTimeout(minute);page=n;signature='';numero++;zone.scrollTop=0;}
  function attendre(){clearTimeout(minute);if(d.open&&page==='carnet')minute=setTimeout(actualiser,3200);}
  async function actualiser(){
    if(!d.open||page!=='carnet')return;
    if(occupe||zone.querySelector('textarea:focus,input:focus,select:focus')||document.querySelectorAll('.vg-fenetre[open]').length>1){attendre();return;}
    const v=numero;
    try{const x=await get(s.id);if(v===numero&&d.open){s=x;dessiner();}}catch(e){setMessage(e.message);}finally{attendre();}
  }
  async function liste(){
    changer('liste');entete('Carnets de vlogs');const v=numero;
    const r=await api('GET','/api/vlogs');if(v!==numero||!d.open)return;
    zone.innerHTML=(r.carnets.length?'<div class="vg-liste">'+r.carnets.map(c=>'<button class="vg-carte" data-carnet="'+esc(c.id)+'"><span><b>'+esc(c.titre)+'</b><small>'+esc(c.espace)+(c.a_revoir?' · '+c.a_revoir+' à revoir':c.retenues?' · '+c.retenues+' en file de montage':'')+'</small></span><i aria-hidden="true">›</i></button>').join('')+'</div>':
      '<p class="vg-vide">'+(mobile?'Crée ton premier carnet depuis la bibliothèque du PC.':'Choisis un dossier de rushs. Dérush reconstitue les journées et te propose des histoires à monter.')+'</p>')+
      '<div class="vg-ligne vg-commandes">'+(mobile?'':bouton('nouveau','Choisir un dossier de rushs','',true))+
      (alerte?.changer?bouton('alerte',alerte.active?'Désactiver les notifications de livraison':'Me prévenir quand un vlog est prêt'):alerte?.guide?'<small>'+esc(alerte.guide)+'</small>':'')+'</div>';
  }
  function nouveau(){
    changer('nouveau');entete('Nouveau carnet');
    zone.innerHTML='<form class="vg-form" data-nouveau><label>Dossier de tournage<div class="vg-ligne"><input name="source" placeholder="Chemin du dossier sur le PC" required>'+bouton('parcourir','Parcourir')+'</div></label><div data-explorateur></div>'+
      '<label>Espace<select name="espace">'+espaces.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.nom)+'</option>').join('')+'</select></label>'+
      '<label>Format du vlog<select name="format"><option value="horizontal">Horizontal · 16:9</option><option value="vertical">Vertical · 9:16</option></select></label><details><summary>Choix des IA</summary><div class="vg-reglages">'+champsIA+'</div></details>'+
      '<small>Dérush lit aussi les sous-dossiers. Tu peux mettre le dérushage en pause.</small>'+
      '<div class="vg-ligne"><button class="vg-btn vg-principal">Commencer le dérushage</button>'+bouton('liste','Retour')+'</div></form>';
    const f=zone.querySelector('form');f.elements.espace.value=espace;
  }
  async function parcourir(chemin=''){
    const f=zone.querySelector('[data-nouveau]');if(!f)return;
    if(choisirNatif){const c=await choisirNatif();if(c)f.elements.source.value=c;return;}
    const x=await api('GET','/api/parcourir'+(chemin?'?dossier='+encodeURIComponent(chemin):''));if(!f.isConnected)return;
    const aller=(titre,cible)=>bouton('dossier',titre,'data-chemin="'+esc(cible)+'"');
    // Les raccourcis mènent d’un clic au Bureau, aux Vidéos ou aux Téléchargements, où attendent le plus souvent les rushs.
    // Le projet ouvert dans Dérush n’est pas un dossier de tournage : son raccourci n’a pas sa place ici.
    const raccourcis=(x.raccourcis??[]).filter(r=>r.nom!=='Projet').map(r=>aller(r.nom,r.chemin)).join('');
    const sousDossiers=x.entrees.filter(e=>e.type==='dossier').map(e=>aller(e.nom,e.chemin)).join('');
    f.querySelector('[data-explorateur]').innerHTML='<section class="vg-dossiers">'+(raccourcis?'<div class="vg-ligne">'+raccourcis+'</div>':'')+
      '<b>'+esc(x.dossier)+'</b><div class="vg-ligne">'+(x.parent?aller('Dossier parent',x.parent):'')+
      bouton('utiliser','Choisir ce dossier','data-chemin="'+esc(x.dossier)+'"',true)+'</div>'+
      (sousDossiers||'<small>Ce dossier n’a pas de sous-dossier.</small>')+'</section>';
  }
  async function ouvrir(id){
    changer('carnet');jour=null;limite=80;const v=numero;const r=await get(id);
    if(v!==numero || !d.open)return;
    s=r;tab='journal';jour=null;entete(s.titre);dessiner();attendre();
  }
  /** Sans journée à montrer, dire pourquoi : lecture en cours, dérushage arrêté, rushs illisibles ou dossier sans vidéo. */
  function journalVide(){
    if(s.occupation||['lecture','redaction'].includes(s.phase))return 'La chronologie apparaîtra après la lecture des rushs.';
    if(s.phase!=='pret')return 'Le dérushage n’est pas terminé. '+(mobile?'Reprends-le depuis le PC.':'Clique sur « Reprendre le dérushage ».');
    if(s.erreurs.length)return 'Aucun rush de ce dossier n’a pu être lu. Regarde les points à vérifier, juste au-dessus.';
    return 'Dérush n’a trouvé aucune vidéo dans ce dossier ni dans ses sous-dossiers. Ajoute des rushs, puis '+
      (mobile?'actualise le carnet depuis le PC.':'clique sur « Actualiser le dossier » dans les options du carnet.');
  }
  /** Un rush dans la chronologie : son heure, d’où vient sa date, et ce que Dérush y a vu. */
  function moment(m){
    const origine=({prise:'Date de prise',nom:'Date du nom',fichier:'Date du fichier, à confirmer'})[m.source];
    const fuseau=m.certitude==='ordinateur'?' · fuseau du PC, à confirmer':m.fuseau?' · '+(m.certitude==='deduit'?'fuseau déduit ':'')+esc(m.fuseau):'';
    return '<li><time>'+esc(m.heure||'—')+'</time><div><b>'+esc(m.nom)+'</b><small>'+esc(origine)+fuseau+(m.gps?' · GPS '+esc(m.gps):'')+'</small>'+
      (m.resume?'<p>'+esc(m.resume)+'</p>':'')+'</div></li>';
  }
  function formulaireQuestion(q,k,reponses){
    const texte=brouillons.get(cleQuestion(q))??reponses[q]??'';
    return '<form class="vg-question" data-question="'+k+'"><label>'+esc(q)+'<textarea name="texte" maxlength="1500" rows="2" required>'+esc(texte)+'</textarea></label>'+
      (s.apprentissage?'<label class="vg-case"><input type="checkbox" name="memoriser">Garder aussi cette réponse dans la mémoire de cet espace</label>':'')+
      '<button class="vg-btn">Enregistrer la réponse</button></form>';
  }
  function contenuJournal(){
    const j=s.jours.find(x=>x.jour===jour)??s.jours[0];
    if(!j)return '<p>'+esc(journalVide())+'</p>';
    jour=j.jour;
    const optionDuJour=x=>'<option value="'+esc(x.jour)+'" '+(x.jour===jour?'selected':'')+'>'+esc(date(x.jour))+' · '+pluriel(x.nombre,'rush')+'</option>';
    const choixDuJour=s.jours.map(optionDuJour).join('');
    const titreDesRushs=j.nombre>1?'Voir les '+j.nombre+' rushs dans l’ordre':'Voir le rush de cette journée';
    return '<label class="vg-jour">Journée<select data-jour>'+choixDuJour+'</select></label>'+
      '<details data-volet="rushs"><summary>'+titreDesRushs+'</summary><ol class="vg-chronologie">'+j.moments.map(moment).join('')+'</ol>'+
      (j.moments.length<j.nombre?bouton('suivants','Afficher les rushs suivants'):'')+'</details>'+
      (j.questions.length?'<h3>Précisions sur le tournage</h3>'+j.questions.map((q,k)=>formulaireQuestion(q,k,j.reponses)).join(''):'')+
      bouton('proposer','Reproposer des idées pour cette journée',s.occupation?'disabled':'');
  }
  /**
   * Les gestes d’une carte suivent l’état de l’idée et ce que son MP4 est devenu : aucun état ne reste sans issue.
   * `revue` vaut true dans l’onglet des vidéos, où l’on regarde le film quand il est encore dans le projet.
   */
  function gestesDeLaCarte(i,revue){
    const attrs='data-idee="'+esc(i.id)+'"',libre=attrs+(s.occupation?' disabled':'');
    const filmPresent=i.version && !i.version.absente;
    const voir=revue && filmPresent?bouton('film','Voir la vidéo et sa note',attrs,true):'';
    const ecarter=bouton('ecarter','Écarter',attrs);
    if(i.etat==='idee')return bouton('retenir','Retenir',attrs,true)+ecarter;
    if(i.etat==='retenue')return bouton('monter','Monter maintenant',libre,true)+ecarter;
    if(i.etat==='montage')return voir;
    if(i.etat==='erreur')return voir+bouton('monter','Réessayer le montage',libre,!voir)+
      (filmPresent?bouton('reouvrir','Garder la version actuelle',attrs):'')+ecarter;
    if(i.etat==='ecartee')return bouton('reouvrir',i.version?'Remettre dans les vidéos':'Remettre dans les idées',attrs);
    // Une vidéo livrée ou validée se regarde ; si son MP4 a quitté le projet, on la remonte ou on écarte l’idée.
    return filmPresent?voir:bouton('monter','Remonter cette vidéo',libre,true)+ecarter;
  }
  function carte(i,revue){
    const validePuisDeplacee=i.etat==='validee' && i.version?.absente;
    const precision=i.erreur||(validePuisDeplacee?'Le MP4 de cette vidéo n’est plus dans le dossier « vidéos » du projet.':'');
    return '<article class="vg-idee"><small>'+esc(i.jours?.length?i.jours.length+' journées · '+date(i.jours[0])+' au '+date(i.jours.at(-1)):date(i.jour))+' · '+esc(i.libelle)+'</small><h3>'+esc(i.titre)+'</h3><p>'+esc(i.angle)+'</p>'+
      '<small>'+pluriel(i.plans,'plan')+' · '+duree(i.duree)+' · '+esc(i.auteur)+'</small>'+(precision?'<p>'+esc(precision)+'</p>':'')+
      '<div class="vg-ligne">'+gestesDeLaCarte(i,revue)+'</div></article>';
  }
  function cadence(){
    const c=s.cadence;
    return '<details class="vg-cadence" data-volet="cadence"><summary>'+esc(c.active?'Un montage par jour à '+c.heure:'Programmer un montage par jour')+'</summary>'+
      '<form data-cadence><label class="vg-case"><input name="active" type="checkbox" '+(c.active?'checked':'')+'>Monter une idée retenue par jour</label>'+
      '<label>Heure du PC<input type="time" name="heure" value="'+esc(c.heure)+'" required></label>'+
      '<p>Garde Dérush ouvert sur le PC. Il repère les nouveaux rushs toutes les 15 minutes. Tu valides chaque vidéo après l’avoir vue.</p>'+
      '<button class="vg-btn">Enregistrer la cadence</button></form></details>';
  }
  function idees(){
    const actives=s.idees.filter(i=>['idee','retenue','montage','erreur'].includes(i.etat)),ecartees=s.idees.filter(i=>i.etat==='ecartee');
    const rien=s.occupation?'Dérush travaille : les propositions arrivent.':s.phase==='pret'?'Aucune proposition en attente.':
      'Le dérushage n’est pas terminé : les propositions arriveront à sa reprise.';
    const voletDesEcartees=ecartees.length?'<details data-volet="ecartees"><summary>Idées écartées ('+ecartees.length+')</summary>'+
      ecartees.map(i=>carte(i,false)).join('')+'</details>':'';
    return cadence()+(actives.length?actives.map(i=>carte(i,false)).join(''):'<p>'+rien+'</p>')+voletDesEcartees;
  }
  /** L’onglet des vidéos : chaque idée qui a un film, sauf celles que la personne a écartées. */
  function videos(){
    const livrees=s.idees.filter(i=>i.version && i.etat!=='ecartee');
    return livrees.length?livrees.map(i=>carte(i,true)).join(''):'<p>Les montages terminés arriveront ici avec leur analyse.</p>';
  }
  /**
   * Le bouton qui arrête ou relance le travail du carnet. Le téléphone arrête un montage ou une rédaction qu’il a pu
   * lancer lui-même ; la pause et la reprise du dérushage restent sur le PC, où se trouve le dossier de tournage.
   */
  function commandeDuTravail(){
    if(s.arret)return '';
    if(s.occupation==='montage')return bouton('arreter','Arrêter le montage');
    if(s.occupation==='redaction')return bouton('arreter','Arrêter la rédaction');
    if(mobile)return '';
    if(s.occupation==='lecture')return bouton('pause','Mettre en pause');
    return ['pause','interrompu'].includes(s.phase)?bouton('actualiser','Reprendre le dérushage','',true):'';
  }
  /** Ce que fait le carnet en ce moment, où il en est, et le moyen de l’arrêter. */
  function bandeau(){
    const traite=s.progression??{},action=s.occupation;
    const statut={lecture:'Lecture des rushs',redaction:'Rédaction des idées',pause:'Dérushage en pause',interrompu:'Dérushage interrompu',pret:'Dérushage terminé'}[s.phase]??'Carnet';
    const titre=s.arret?'Arrêt en cours…':action==='montage'?'Montage de la vidéo':action==='redaction'?'Rédaction des idées':statut;
    const fini=!action&&s.phase==='pret',nbRushs=s.jours.reduce((n,j)=>n+j.nombre,0);
    const compteur=fini?pluriel(nbRushs,'rush')+' · '+pluriel(s.jours.length,'journée'):Number(traite.faits||0)+' / '+Number(traite.total||0);
    const moteursLus=s.modeles.map(n=>moteurs[n]||n).join(' + ');
    return '<div class="vg-bande">'+bouton('liste','Tous les carnets')+'<span>'+esc(s.espace)+'</span></div>'+
      '<div class="vg-progres"><div><b>'+esc(titre)+'</b><small>'+esc(fini?moteursLus:traite.courant||moteursLus)+'</small></div><span>'+esc(compteur)+'</span></div>'+
      commandeDuTravail();
  }
  function optionsDuCarnet(){
    if(mobile||s.occupation)return '';
    const arrete=['pause','interrompu'].includes(s.phase);
    return '<details class="vg-options" data-volet="options"><summary>Options du carnet</summary>'+(arrete?'':bouton('actualiser','Actualiser le dossier'))+
      '<form data-regler>'+champsIA+'<button class="vg-btn">Appliquer le choix des IA</button></form></details>';
  }
  function alertes(){
    const points=s.erreurs.map(e=>'<p>'+esc(e.nom)+' · '+esc(e.raison)+'</p>').join('');
    return (s.avertissement?'<p class="vg-gris">'+esc(s.avertissement)+'</p>':'')+
      (points?'<details data-volet="erreurs"><summary>'+pluriel(s.erreurs.length,'point')+' à vérifier</summary>'+points+'</details>':'');
  }
  function onglets(){
    const titres=[['journal','Journal'],['idees','Idées'],['videos','Vidéos']];
    const boutonOnglet=([k,t])=>'<button data-onglet="'+k+'" aria-pressed="'+(k===tab)+'">'+t+'</button>';
    const histoires=!mobile&&extrait&&s.jours.length>=2?bouton('histoires','Histoires du voyage',s.occupation?'disabled':'',true):'';
    return '<nav class="vg-onglets" aria-label="Carnet">'+titres.map(boutonOnglet).join('')+histoires+'</nav>';
  }
  // Un volet ouvert se retrouve par son nom, pas par sa place : la page change de forme dès qu’un avertissement apparaît.
  const voletsOuverts=()=>new Set([...zone.querySelectorAll('details[open][data-volet]')].map(x=>x.dataset.volet));
  const rouvrirVolets=ouverts=>zone.querySelectorAll('details[data-volet]').forEach(x=>{x.open=ouverts.has(x.dataset.volet);});
  function dessiner(force=false){
    const cle=JSON.stringify([s,tab,jour]);if(signature===cle&&!force)return;
    const ouverts=voletsOuverts(),defilement=zone.scrollTop;
    const contenu=tab==='journal'?contenuJournal():tab==='idees'?idees():videos();
    zone.innerHTML=bandeau()+optionsDuCarnet()+alertes()+onglets()+'<div class="vg-page">'+contenu+'</div>';
    const reglage=zone.querySelector('[data-regler]');if(reglage){reglage.elements.ia.value=s.ia;reglage.elements.double.checked=s.double;}
    if(!force){rouvrirVolets(ouverts);zone.scrollTop=defilement;}
    signature=JSON.stringify([s,tab,jour]);
  }
  zone.addEventListener('change',async ev=>{
    if(!ev.target.matches('[data-jour]'))return;
    jour=ev.target.value;limite=80;const v=++numero;
    try{const x=await get(s.id);if(v===numero&&d.open){s=x;dessiner(true);}}catch(e){setMessage(e.message);}
  });
  zone.addEventListener('input',ev=>{
    const f=ev.target.closest('form[data-question]');
    if(f && ev.target.name==='texte'){
      const q=s.jours.find(x=>x.jour===jour)?.questions[Number(f.dataset.question)];
      if(q)brouillons.set(cleQuestion(q),ev.target.value);
    }
  });
  zone.addEventListener('click',async ev=>{
    const b=ev.target.closest('button');if(!b||occupe)return;
    const a=b.dataset.vg;setMessage('');
    if(b.dataset.onglet){tab=b.dataset.onglet;dessiner(true);zone.querySelector('.vg-onglets [aria-pressed=true]').focus({preventScroll:true});return;}
    if(!a&&!b.dataset.carnet)return;
    occupe=true;b.disabled=true;
    try{
      if(b.dataset.carnet)await ouvrir(b.dataset.carnet);
      else if(a==='liste')await liste();
      else if(a==='nouveau')nouveau();
      else if(a==='alerte'&&alerte?.changer){const active=!alerte.active;await alerte.changer(active);alerte.active=active;await liste();setMessage(active?'Les livraisons seront signalées sur ce téléphone.':'Notifications désactivées.');}
      else if(a==='suivants'){limite+=80;s=await get(s.id);dessiner();}
      else if(a==='parcourir'||a==='dossier')await parcourir(b.dataset.chemin);
      else if(a==='utiliser'){zone.querySelector('[name=source]').value=b.dataset.chemin;zone.querySelector('[data-explorateur]').replaceChildren();}
      else if(a==='histoires'&&!mobile&&extrait){
        const {ouvrirHistoires}=await import('./histoires-vlogs.js');
        if(d.open)ouvrirHistoires({s,fenetre,esc,post,extrait,retour:ajoute=>{if(ajoute)tab='idees';actualiser();}});
      }
      else if(a==='film'){
        const i=s.idees.find(i=>i.id===b.dataset.idee),v=i.version,id=s.id;
        const args={idee:i.id,revision:v.revision},commande=(a,x)=>post(id,a,{...args,...x});
        ouvrirRevueVlog({titre:i.titre,url:film(id,i.id,v.revision),nom:v.nom,consulter:()=>commande('note'),lancer:(moteur,refaire)=>commande('analyse',{moteur,refaire}),copier:mobile?null:()=>commande('copie'),
          valider:sansNote=>commande('valider',sansNote?{sans_note:true}:{}),validee:v.validee,retoucher:texte=>commande('retoucher',{texte}),retour:actualiser});
      }else{await post(s.id,a,{idee:b.dataset.idee,jour});s=await get(s.id);dessiner();attendre();}
    }catch(e){setMessage(e.message);}finally{occupe=false;b.disabled=false;}
  });
  zone.addEventListener('submit',async ev=>{
    ev.preventDefault();if(occupe)return;const f=ev.target,b=f.querySelector('button[type=submit],button:not([type])');occupe=true;if(b)b.disabled=true;
    try{
      if(f.hasAttribute('data-nouveau')){
        const r=await api('POST','/api/vlogs/creer',{source:f.elements.source.value,ia:f.elements.ia.value,espace:f.elements.espace.value,double:f.elements.double.checked,format:f.elements.format.value});
        await ouvrir(r.id);
        // Le serveur a pu rendre un carnet qui existait déjà pour ce dossier, ou le refaire sur un projet neuf : on le dit.
        if(r.deja)setMessage('Ce dossier a déjà son carnet dans cet espace : le voici.');
        else if(r.recree)setMessage('Le projet de l’ancien carnet n’existe plus : Dérush repart d’un projet neuf. '+
          'Tes réponses sont gardées, pas les vidéos de l’ancien projet.');
      }else if(f.hasAttribute('data-regler')){
        await post(s.id,'regler',{ia:f.elements.ia.value,double:f.elements.double.checked});s=await get(s.id);dessiner();
        setMessage('Choix des IA enregistré.'+(s.occupation==='lecture'?' Dérush relit le dossier et réécrit les propositions en attente.':''));
      }
      else if(f.hasAttribute('data-cadence')){await post(s.id,'cadence',{active:f.elements.active.checked,heure:f.elements.heure.value});s=await get(s.id);dessiner();setMessage('Cadence enregistrée.');}
      else if(f.hasAttribute('data-question')){
        const j=s.jours.find(x=>x.jour===jour),question=j.questions[Number(f.dataset.question)];
        await post(s.id,'repondre',{jour,question,texte:f.elements.texte.value,memoriser:!!f.elements.memoriser?.checked});
        brouillons.delete(cleQuestion(question));s=await get(s.id);dessiner();
        setMessage('Réponse enregistrée. Pour que les idées en tiennent compte tout de suite, clique sur « Reproposer des idées pour cette journée ».');
      }
    }catch(e){setMessage(e.message);}finally{occupe=false;if(b)b.disabled=false;}
  });
  d.addEventListener('close',()=>{numero++;clearTimeout(minute);},{once:true});
  try{await liste();}catch(e){setMessage(e.message);}
}
