// Une date proposée ne suffit pas à lancer un envoi. Chaque sélection passe
// par une relecture des MP4 puis une confirmation distincte du compte cible.
const destinations={essai:'Reel d’essai',classique:'Reel classique',youtube:'YouTube',tiktok:'TikTok',linkedin:'LinkedIn'};
const etats={brouillon:'À valider',programme:'Programmé',preparation:'Transfert',pret:'Prêt chez Meta',envoi:'Envoi en cours',
  publie:'Publié',manque:'Heure dépassée',bloque:'Bloqué',incertain:'À vérifier'};
const actifs=['programme','preparation','pret','envoi'],alertes=['manque','bloque','incertain'];
const modifiable=x=>['brouillon','bloque','manque'].includes(x.etat);
const annulable=x=>['programme','preparation','pret'].includes(x.etat);
const instagram=mode=>['essai','classique'].includes(mode);
const minute=n=>String(n).padStart(2,'0');
const iso=d=>[d.getFullYear(),minute(d.getMonth()+1),minute(d.getDate())].join('-');
const debutMois=s=>new Date(s.slice(0,7)+'-01T12:00');
const surSeptJours=(s,i)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+i*7);return iso(d);};
const jour=s=>new Date(s+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const heureLocale=(x,z)=>new Date(x.quand).toLocaleString('fr-FR',{timeZone:z,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const libelleTitre=x=>x.titre||x.video.replace(/\.mp4$/i,'');
const serie=['Ouverture','Titre','Son','Fin'];
const reseau=m=>instagram(m)?'instagram':m;
const pluriel=(n,s,p=s+'s')=>n+' '+(n>1?p:s);

export async function ouvrirCalendrierPublication(o){
  const {cible,esc,ic,options,actif}=o;
  const appel=(action,params={})=>o.api('POST','/api/publication/calendrier',{action,...params,
    projet_attendu:cible.projet_attendu,video_attendue:cible.video_attendue});
  let donnees=await appel('lire');
  if(!actif()||o.feuilleOuverte())return;
  if(cible.video&&!donnees.videos.some(x=>x.nom===cible.video&&x.revision===cible.revision))throw Error('La livraison a changé. Relis le MP4.');
  const f=o.feuille(`<header class="calpub-tete"><div><h3>Calendrier de publication</h3><span data-calpub-zone></span></div>
    <div class="calpub-compte"></div><button class="icone-btn" data-calpub="fermer" aria-label="Fermer">${ic('fermer')}</button></header>
    <main class="calpub-corps"></main><footer class="calpub-pied"><button class="btn" data-calpub="retour">Retour</button>
    <div role="status" aria-live="polite"></div><div class="calpub-actions"></div></footer>`,true);
  f.classList.add('calpub-dates');
  const $=s=>f.querySelector(s),corps=$('.calpub-corps'),actions=$('.calpub-actions'),statut=$('[role=status]');
  const ouvert=()=>f.isConnected&&corps.isConnected&&o.feuilleOuverte();
  const selection=new Set();
  const visible=() => choisi?donnees.lignes.filter(l=>l.local.slice(0,10)===choisi):donnees.lignes;
  const edition=()=>actif()&&ouvert();
  const cibleMP4=()=>donnees.videos.find(v=>v.nom===cible.video)??donnees.videos[0];
  const info=id=>donnees.lignes.find(x=>x.id===id);
  const aVoir=()=>donnees.lignes.filter(x=>selection.has(x.id));
  const preciser=(texte='',erreur=false)=>{statut.textContent=texte;statut.classList.toggle('calpub-erreur',erreur);};
  const bouton=(action,nom,style='',attributs='')=>`<button type="button" class="btn ${style}" data-calpub="${action}" ${attributs}>${nom}</button>`;
  const option=(val,nom,sel)=>`<option value="${esc(val)}"${val===sel?' selected':''}>${esc(nom)}</option>`;
  const courant=()=>iso(new Date(donnees.instant));
  const parDefaut=()=>{const d=new Date(courant()+'T12:00');d.setDate(d.getDate()+1);return (choisi||iso(d))+'T'+(options.heure||'18:00');};
  const prochain=()=>donnees.lignes.find(t=>t.quand>=donnees.instant&&t.etat!=='publie')?.local??courant();
  let jourMois=debutMois(prochain()),choisi='',filtre='tous',ecran='',occupe=false,form=null,preuve=null;
  let lecture=null,controle=null,decision=null,derniereLecture=0;
  function entete(){
    $('[data-calpub-zone]').textContent=donnees.fuseau+' · Heure de cet ordinateur';
    $('.calpub-compte').innerHTML=bouton('connexion',ic('publier')+esc(donnees.compte?'@'+donnees.compte:'Relier Instagram'),'petit',
      ecran==='connexion'?'disabled':'');
  }
  function page(nom,html,pied='',texte=''){
    corps.querySelectorAll('video').forEach(t=>t.pause());
    if($('#calpub-cle'))$('#calpub-cle').value='';
    ecran=nom;
    if(nom!=='connexion')controle=null;
    if(nom!=='confirmation')preuve=null;
    if(nom!=='decider')decision=null;
    corps.innerHTML=html;actions.innerHTML=pied;
    $('[data-calpub="retour"]').textContent=nom==='liste'&&!cible.video?'Fermer':'Retour';
    entete();preciser(texte);corps.scrollTop=0;
  }
  async function charger(details=false){
    const r=await appel('lire',{details});
    if(!edition())return;
    donnees={...donnees,...r};
    for(const id of selection){const t=info(id);if(!t||!modifiable(t))selection.delete(id);}
  }
  function mois(){
    const t=jourMois,annee=t.getFullYear(),m=t.getMonth();
    const debut=(t.getDay()+6)%7,aujourdhui=courant();
    const cases=Array.from({length:42},(_,i)=>{
      const d=new Date(annee,m,i+1-debut,12),id=iso(d);
      const n=donnees.lignes.filter(x=>x.local.slice(0,10)===id);
      const ton=n.some(x=>alertes.includes(x.etat))?'incident':n.some(x=>actifs.includes(x.etat))?'actif':n.some(x=>x.etat==='brouillon')?'propose':'fait';
      return `<button data-calpub="jour" data-date="${id}" class="${m===d.getMonth()?'':'calpub-hors'}" aria-pressed="${choisi===id}"
        ${id===aujourdhui?'aria-current="date"':''} aria-label="${jour(id)}${n.length?', '+pluriel(n.length,'publication'):''}">${d.getDate()}
        ${n.length?`<i class="calpub-${ton}"></i>`:''}</button>`;
    }).join('');
    return `<aside class="calpub-mois"><div class="calpub-mois-tete"><button data-calpub="mois-avant" aria-label="Mois précédent">‹</button>
      <b>${t.toLocaleDateString('fr-FR',{month:'long',year:'numeric'})}</b><button data-calpub="mois-apres" aria-label="Mois suivant">›</button></div>
      <div class="calpub-grille">${['L','M','M','J','V','S','D'].map(j=>'<span>'+j+'</span>').join('')}${cases}</div>
      <div class="calpub-legende"><span><i class="calpub-propose"></i>À valider</span><span><i class="calpub-actif"></i>Programmé</span>
      <span><i class="calpub-fait"></i>Publié</span><span><i class="calpub-incident"></i>À vérifier</span></div>
      <div class="calpub-raccourcis">${bouton('aujourdhui','Aujourd’hui','petit')}${bouton('tous','Toutes les dates','petit')}</div>
      <div class="calpub-rythme"><b>Quatre semaines d’essais</b><p>Un sujet, quatre versions. Garde le même jour et la même heure pour les comparer.</p>
      ${bouton('serie','Placer les variantes','petit') }${bouton('essais','Choisir mes sujets','petit lien')}</div></aside>`;
  }
  function etiquette(x){
    return `<span class="calpub-etat" data-etat="${esc(x.etat)}">${esc(!instagram(x.mode)&&x.etat==='brouillon'?'Manuel':etats[x.etat]??'À vérifier')}</span>`;
  }
  function couverture(x){
    return x.couverture?`<img src="${esc(o.apercu(x.id,'couverture'))}" loading="lazy" alt="">`:ic('film');
  }
  function affichees(){
    return visible().filter(x=>filtre==='tous'||(filtre==='valider'&&modifiable(x)&&instagram(x.mode))
      ||(filtre==='prevu'&&actifs.includes(x.etat))||(filtre==='publie'&&x.etat==='publie')
      ||(filtre==='alerte'&&alertes.includes(x.etat))||(filtre==='manuel'&&!instagram(x.mode)));
  }
  function ligne(x){
    return `<div class="calpub-ligne" data-ligne="${x.id}">${modifiable(x)&&instagram(x.mode)?
      `<input type="checkbox" data-choix="${x.id}" aria-label="Sélectionner ${esc(libelleTitre(x))}" ${selection.has(x.id)?'checked':''}>`:'<span></span>'}
      <button data-calpub="detail" data-id="${x.id}"><time>${esc(x.local.slice(11))}</time>
        <span class="calpub-image">${couverture(x)}</span><span class="calpub-sujet"><b>${esc(libelleTitre(x))}</b>
          <small>${esc(destinations[x.mode])} · ${esc(x.projet)}${x.compte?' · @'+esc(x.compte):''}</small>
          ${x.fuseau!==donnees.fuseau?`<small>${esc(x.fuseau)} · Ici ${esc(heureLocale(x,donnees.fuseau))}</small>`:''}
        </span>${etiquette(x)}<span aria-hidden="true">›</span></button></div>`;
  }
  function pied(){
    const n=selection.size;
    actions.innerHTML=(n?bouton('vider','Désélectionner','petit'):'')+bouton('relire',n?'Relire '+pluriel(n,'vidéo'):'Relire la sélection','principal',n?'':'disabled');
    const programmes=donnees.lignes.filter(x=>actifs.includes(x.etat)).length;
    preciser(n?pluriel(n,'vidéo sélectionnée','vidéos sélectionnées')+' · Aucun envoi avant confirmation':
      programmes?pluriel(programmes,'envoi programmé','envois programmés')+' · Garde Dérush ouvert et l’ordinateur éveillé.':
      filtre==='publie'&&affichees().length?'Ouvre une publication pour consulter son reçu.':
      filtre==='alerte'&&affichees().length?'Ouvre une publication pour voir ce qui reste à vérifier.':
      'Aucun envoi programmé.');
  }
  // Quand le dernier envoi quitte « Programmés », garder son résultat sous
  // les yeux. Un autre jour ou une autre sélection ne doit pas bouger.
  async function actualiser(manuel=false){
    const revision=donnees.revision,avant=filtre,date=choisi;
    const suivis=new Set(affichees().filter(x=>actifs.includes(x.etat)||x.etat==='incertain').map(x=>x.id));
    await charger(manuel);
    if(!edition()||(!manuel&&(ecran!=='liste'||revision===donnees.revision)))return;
    let resultat;
    if(avant===filtre&&date===choisi&&['prevu','alerte'].includes(filtre)&&!affichees().length){
      const fins=visible().filter(x=>suivis.has(x.id)&&(x.etat==='publie'||alertes.includes(x.etat)));
      if(fins.length){
        const incidents=fins.filter(x=>alertes.includes(x.etat));
        filtre=incidents.length===0?'publie':incidents.length===fins.length?'alerte':'tous';
        resultat=incidents[0]??fins.at(-1);
      }
    }
    liste({garder:true});
    if(resultat){
      const ligne=Array.from(corps.querySelectorAll('[data-ligne]')).find(el=>el.dataset.ligne===resultat.id);
      ligne?.scrollIntoView({block:'nearest'});
      const erreur=resultat.etat!=='publie';
      preciser(libelleTitre(resultat)+' · '+etats[resultat.etat]+(erreur?' · Ouvre la ligne pour vérifier.':
        resultat.compte?' sur @'+resultat.compte:''),erreur);
    }
  }
  function liste({garder=false}={}){
    const defilement=garder?$('.calpub-flux')?.scrollTop??0:0;
    const lignes=affichees(),libres=lignes.filter(x=>modifiable(x)&&x.mode==='essai'&&x.quand>donnees.instant);
    let hier='',contenu='';
    for(const x of lignes){
      const j=x.local.slice(0,10);
      if(hier!==j){contenu+=`<h5>${j===courant()?'Aujourd’hui · ':''}${jour(j)} ${j.slice(0,4)}</h5>`;hier=j;}
      contenu+=ligne(x);
    }
    const titre=choisi?jour(choisi):'Toutes les dates';
    page('liste',`<div class="calpub-vue">${mois()}<section class="calpub-programme"><div class="calpub-barre">
      <div><h4>${esc(titre)}</h4><small>${pluriel(lignes.length,'publication')}</small></div>
      ${bouton('ajouter',ic('plus')+'Ajouter une vidéo','principal petit',donnees.videos.length?'':'disabled')}</div>
      <div class="calpub-outils"><select aria-label="Filtrer les publications" id="calpub-filtre">${Object.entries({tous:'Tout afficher',valider:'À valider',prevu:'Programmés',
        publie:'Publiés',alerte:'À vérifier',manuel:'À faire manuellement'}).map(([v,n])=>option(v,n,filtre)).join('')}</select>
        ${libres.length?bouton('essais-visibles',libres.length>50?'Sélectionner les 50 premiers essais':'Sélectionner les essais','petit'):''}
        ${filtre==='prevu'&&lignes.some(annulable)?bouton('deprogrammer-lot','Déprogrammer plusieurs dates','petit'):''}
        ${bouton('actualiser',ic('horloge')+'Actualiser','petit lien')}</div>
      <div class="calpub-flux">${contenu||`<div class="calpub-vide">${ic('horloge')}<h4>${choisi?'Aucune publication ce jour':'Aucune publication ici'}</h4>
        <p>${!donnees.videos.length?'Exporte ton montage pour le placer ici. Tu peux déjà choisir tes idées d’essai.':
          'Ajoute une vidéo ou place quatre variantes du même sujet. Les dates restent à valider.'}</p>
        ${bouton('essais','Préparer mes Reels d’essai')}</div>`}</div>
      </section></div>`);
    pied();$('.calpub-flux').scrollTop=defilement;
  }
  function detail(x){
    let bas='';
    if(x.etat==='incertain'&&x.recu_a_verifier)bas=bouton('recu','Vérifier le reçu','principal');
    if(x.etat==='publie'&&x.lien)bas=bouton('lien','Voir le Reel','principal');
    if(annulable(x))bas=bouton('annuler','Déprogrammer');
    if(modifiable(x)){
      bas=bouton('retirer','Retirer la date','petit');
      if(x.ici)bas+=bouton('modifier','Modifier');
      if(instagram(x.mode))bas+=bouton('relire-une','Relire avant envoi','principal');
    }
    lecture=x;
    page('detail',`<div class="calpub-edition"><aside>${lecteur(x)}</aside><section>
      ${etiquette(x)}<h4>${esc(libelleTitre(x))}</h4><p>${esc(x.projet)} · ${esc(x.video)}</p>
      <div class="calpub-bloc"><b>${esc(destinations[x.mode])}${x.compte?' · @'+esc(x.compte):''}</b>
      <p>${esc(jour(x.local.slice(0,10)))} à ${esc(x.local.slice(11))} · ${esc(x.fuseau)}</p>
      <p>${explication(x.mode)}</p></div><div class="calpub-texte">${esc(x.legende||'Sans légende')}</div>
      ${x.couverture?'Couverture JPEG choisie':'Image choisie par la plateforme'}
      ${x.etat==='publie'&&x.publie_le?`<p>Publié le ${esc(heureLocale({quand:Date.parse(x.publie_le)},donnees.fuseau))} · ${esc(donnees.fuseau)}</p>`:''}
      ${x.message?`<p class="calpub-erreur">${esc(x.message)}</p>`:''}</section></div>`,bas,!x.ici?'Pour changer le montage, rouvre son projet.':'');
  }
  function explication(mode){
    return mode==='essai'?'Essai auprès de non-abonnés. Aucun partage automatique à tous ni sur le fil. Un abonné peut le découvrir par un partage.':
      mode==='classique'?'Publication classique sur Instagram, visible sur ton profil et dans le fil de tes abonnés.':
        'Date de préparation uniquement. Tu termines la publication sur ce réseau.';
  }
  function lecteur(x){
    return `<video controls playsinline preload="metadata" ${x.couverture?'poster="'+esc(o.apercu(x.id,'couverture'))+'"':''}
      src="${esc(o.apercu(x.id,'video'))}"></video>`;
  }
  function champsDate(local){
    return `<div class="calpub-date"><label>Jour<input id="calpub-jour" type="date" min="${courant()}" value="${esc(local.slice(0,10))}"></label>
      <label>Heure<input id="calpub-heure" type="time" value="${esc(local.slice(11,16))}"></label></div>`;
  }
  function videosDisponibles(nom='',mode='essai',excepte=''){
    const options=donnees.videos.filter(v=>!instagram(mode)||!v.publie&&!donnees.lignes.some(t=>
      t.id!==excepte&&t.ici&&t.video===v.nom&&t.revision===v.revision&&instagram(t.mode)));
    return option('','Choisir un MP4 livré',nom)+options.map(v=>option(v.nom,v.nom,nom)).join('');
  }
  function editer(x=null,v=null,mode='essai',local=null){
    if(x){mode=x.mode;v=donnees.videos.find(t=>t.nom===x.video&&t.revision===x.revision);
      if(!v)throw Error('La livraison a changé. Retire cette date et choisis le nouveau MP4.');}
    const k=reseau(mode),plan=v?.plans[k];
    const instant=local??x?.local??(v?.nom===cible.video&&options.local?options.local:null)??
      (choisi?parDefaut():plan?.local&&Date.parse(plan.local)>donnees.instant?plan.local:parDefaut());
    const texte=x?.legende??(k==='instagram'&&v?.nom===cible.video?options.legende:undefined)??plan?.legende??'';
    const titre=x?.titre??(plan?.titre||v?.nom.replace(/\.mp4$/i,'')||'');
    form=x;
    page('editer',`<div class="calpub-edition"><aside>
      ${v?`<video src="${esc(o.urlVideo(v.nom))}" preload="metadata" playsinline controls
      ${v.couverture?'poster="'+esc(o.urlVideo(v.nom.replace(/\.mp4$/i,'-couverture.jpg')))+'"':''}></video>
      <small>${esc(v.taille)}${v.duree?' · '+Math.round(v.duree)+' s':''}</small>`:ic('film')}</aside>
      <section><h4>${x?'Modifier la date':'Ajouter une vidéo'}</h4>
        <label>Destination<select id="calpub-mode"${x?' disabled':''}>${Object.entries(destinations).map(([v,n])=>option(v,
          instagram(v)?'Instagram · '+n:n+' · Manuel',mode)).join('')}</select></label>
        <p>${explication(mode)}</p>
        <label>Vidéo<select id="calpub-video"${x?' disabled':''}>${videosDisponibles(v?.nom??'',mode,x?.id)}</select></label>
        <label>Nom dans le calendrier<input id="calpub-titre" maxlength="160" value="${esc(titre)}"></label>
        ${champsDate(instant)}<label>Légende et hashtags<textarea id="calpub-legende" rows="5" maxlength="${{instagram:2200,youtube:5000,linkedin:3000,tiktok:2200}[k]}">${esc(texte)}</textarea></label>
        ${v?.couverture?`<label class="calpub-case"><input id="calpub-image" type="checkbox"${(x?.couverture??true)?' checked':''}>Utiliser la couverture JPEG choisie</label>`:
          '<p>Aucune couverture JPEG choisie.</p>'}</section></div>`,
        bouton('enregistrer',x?'Enregistrer la modification':'Ajouter au calendrier','principal'),
        'Cette date sera à valider avant tout envoi.');
    if(v&&!$('#calpub-video').value)preciser('Ce MP4 est déjà prévu ou publié. Choisis une autre vidéo.',true);
  }
  const valeurDate=()=>$('#calpub-jour').value+'T'+$('#calpub-heure').value;
  function saisirDate(){
    const nom=$('#calpub-video').value,v=donnees.videos.find(y=>y.nom===nom);
    if(!v)throw Error('Choisis une vidéo livrée.');
    return {id:form?.id,video:nom,revision:v.revision,mode:$('#calpub-mode').value,local:valeurDate(),fuseau:donnees.fuseau,
      titre:$('#calpub-titre').value,legende:$('#calpub-legende').value,couverture:!!$('#calpub-image')?.checked};
  }
  function variantes(){
    const local=options.debut?options.debut+'T'+(options.heure||'18:00'):parDefaut();
    page('serie',`<div class="calpub-contenu"><h4>Un sujet sur quatre semaines</h4>
      <p>Choisis les MP4 d’un même sujet. Les semaines sans vidéo restent libres. Chaque fichier conserve sa légende et sa couverture.</p>
      ${champsDate(local)}
      <div class="calpub-serie">${serie.map((nom,i)=>`<label><span><b>${i+1} · ${nom}</b><small data-semaine="${i}"></small></span>
        <select data-version="${i}">${videosDisponibles()}</select></label>`).join('')}</div>
      <p>Tu pourras encore modifier chaque date avant la validation des Reels d’essai.</p></div>`,
      bouton('essais','Préparer une variante','petit')+bouton('enregistrer-serie','Ajouter les dates','principal'),
      'Instagram · Reels d’essai uniquement');
    datesSerie();
  }
  function datesSerie(){
    const j=$('#calpub-jour').value;
    serie.forEach((v,i)=>{$('[data-semaine="'+i+'"]').textContent=j?jour(surSeptJours(j,i))+' · '+$('#calpub-heure').value:'';});
  }
  function saisirSerie(){
    const j=$('#calpub-jour').value,h=$('#calpub-heure').value;
    if(!j||!h)throw Error('Choisis le premier jour et l’heure.');
    const lignes=serie.flatMap((angle,i)=>{
      const v=donnees.videos.find(y=>y.nom===$('[data-version="'+i+'"]').value);
      if(!v)return [];
      return [{video:v.nom,revision:v.revision,titre:v.nom.slice(0,-4),mode:'essai',couverture:v.couverture,
        legende:v.plans.instagram?.legende??'',local:surSeptJours(j,i)+'T'+h,fuseau:donnees.fuseau}];
    });
    if(!lignes.length)throw Error('Choisis au moins un MP4 ou prépare une variante.');
    if(new Set(lignes.map(t=>t.video)).size!==lignes.length)throw Error('Utilise un MP4 différent pour chaque semaine.');
    return lignes;
  }
  function connexion(){
    controle=null;
    const relie=donnees.compte;
    page('connexion',`<section class="calpub-contenu">
      <h4>Instagram avec Treg</h4>
      <p>Dérush utilise la connexion professionnelle Instagram que tu as autorisée chez Treg.</p>
      ${relie?`<div class="calpub-bloc"><b>@${esc(relie)}</b> · ${donnees.source==='dediee'?'Clé réservée au calendrier':'Clé de Connexions'}
        <div class="calpub-raccourcis">${bouton('tester','Vérifier l’accès','petit')}${bouton('oublier','Déconnecter','petit')}</div></div>`:''}
      <p>La clé dédiée reste sur cet ordinateur, en dehors des projets et des conversations avec les IA.</p>
      <details class="calpub-aide"><summary>Comment obtenir la clé du calendrier ?</summary>
      <ol><li>Dans Treg, relie le compte Instagram professionnel destiné à cet espace. Vérifie le nom du compte.</li>
        <li>Choisis <b>Team → Members → Add agent</b>. Nomme la clé, puis sélectionne <b>Choose tools</b> et <b>instagram</b> uniquement.</li>
        <li>Laisse le catalogue désactivé. Choisis une limite d’appels adaptée à tes envois. Treg affiche la clé une seule fois.</li>
        <li>Colle-la dans le champ ci-dessous. Relis le compte trouvé avant de le relier. Ne transmets jamais la clé à une IA.</li></ol>
      </details>
      ${bouton('treg','Ouvrir Treg','petit')}
      ${donnees.cle_connexions?`<label>Connexion<select id="calpub-source"><option value="connexions">Clé Treg de Connexions</option><option value="dediee">Clé dédiée au calendrier</option></select></label>`:''}
      <label id="calpub-etiquette-cle" ${donnees.cle_connexions?'hidden':''}>Clé Treg du calendrier
        <input type="password" id="calpub-cle" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="600" placeholder="Colle ta clé Treg ici"></label>
      <div id="calpub-profil"></div></section>`,bouton('verifier','Vérifier le compte','principal'),'La vérification n’envoie aucune vidéo.');
  }
  const sourceCle=()=>$('#calpub-source')?.value??'dediee';
  const texteCle=()=>sourceCle()==='dediee'?$('#calpub-cle').value.trim():undefined;
  async function verifier(test){
    const source=test?'courante':sourceCle(),cle=test?undefined:texteCle();
    if(source==='dediee'&&!cle)throw Error('Colle la clé de ton compte Treg.');
    const r=await appel('verifier-compte',{revision:donnees.revision,cle,source});
    if(!edition()||ecran!=='connexion'||!test&&(source!==sourceCle()||cle!==texteCle()))return;
    controle=test?null:r;
    $('#calpub-profil').innerHTML=`<div class="calpub-bloc"><b>@${esc(r.nom)}</b><p>Compte professionnel reconnu. Instagram a confirmé l’accès au quota de publication.</p>
      ${test?'':`<label class="calpub-case"><input type="checkbox" id="calpub-accord-cle">Je choisis ce compte pour les publications de cet espace.</label>`}</div>`;
    if(!test)actions.innerHTML=bouton('relier','Relier @'+esc(r.nom),'principal');
    $('#calpub-profil').scrollIntoView({block:'nearest'});
    preciser('Accès vérifié. Aucune vidéo envoyée.');
  }
  async function enregistrer(lignes){
    const r=await appel('proposer',{lignes,revision:donnees.revision});
    await charger();
    if(!edition())return;
    filtre='tous';choisi='';selection.clear();
    jourMois=debutMois(lignes[0].local);
    for(const id of r.ids)if(instagram(info(id).mode))selection.add(id);
    liste();
    $('[data-ligne="'+r.ids[0]+'"]')?.scrollIntoView({block:'nearest'});
    preciser(pluriel(r.ids.length,'date enregistrée','dates enregistrées')+' · Aucun envoi activé.');
  }
  function relecture(r){
    preuve=r;
    const essai=r.mode==='essai';
    const seul=r.lignes.length===1;
    const nom=seul?destinations[r.mode]:essai?'Reels d’essai':'Reels classiques';
    page('confirmation',`<div class="calpub-contenu calpub-relecture">
      <h4>${nom} · @${esc(r.compte)}</h4><p>${explication(r.mode)}</p>
      <div class="calpub-a-relire">${r.lignes.map((x,i)=>`<details ${r.lignes.length===1?'open':''}>
        <summary><span class="calpub-image">${couverture(x)}</span><span><b>${esc(libelleTitre(x))}</b>
          <small>${esc(jour(x.local.slice(0,10)))} ${esc(x.local.slice(0,4))} à ${esc(x.local.slice(11))} · ${esc(x.fuseau)}</small></span></summary>
        <div class="calpub-revoir"><div data-lecteur="${i}"></div><div><b>${esc(x.video)}</b>
          <p>${x.couverture?'Avec la couverture JPEG':'Sans couverture personnalisée'}</p>
          <div class="calpub-texte">${esc(x.legende||'Sans légende')}</div></div></div></details>`).join('')}</div>
      <div class="calpub-bloc"><b>Garde Dérush ouvert, l’ordinateur éveillé et connecté à Internet.</b>
        <p>Le transfert peut commencer 10 min avant l’heure. Si Dérush a plus de 5 min de retard, tu devras choisir un nouveau créneau. Tu peux déprogrammer jusqu’à la demande finale de publication.</p>
        <p>${r.relais?'':'Dérush téléchargera le relais Cloudflare au premier transfert. '}Meta récupérera le MP4 et sa couverture par des liens temporaires transmis à Treg et Meta via Cloudflare. Toute personne disposant d’un lien peut lire ce fichier pendant le transfert.</p></div>
      <label class="calpub-case"><input type="checkbox" id="calpub-accord">Je valide le compte @${esc(r.compte)}, ${seul?'cette vidéo, sa légende et sa date':'les '+r.lignes.length+' vidéos, leurs légendes et leurs dates'}. J’autorise le transfert.
      ${essai?'Je choisis le mode Essai sans partage automatique à tous.':'Je choisis une publication classique dans le fil de mes abonnés.'}</label></div>`,
      bouton('programmer',essai?'Programmer '+pluriel(r.lignes.length,'essai'):'Programmer '+pluriel(r.lignes.length,'Reel classique','Reels classiques'),'principal','disabled'),
      seul?'La confirmation activera cet envoi.':'La confirmation activera les envois.');
    const montrer=(el,i)=>{const zone=$('[data-lecteur="'+i+'"]');if(el.open){if(!zone.querySelector('video'))zone.innerHTML=lecteur(r.lignes[i]);}
      else{zone.querySelector('video')?.pause();zone.replaceChildren();}};
    f.querySelectorAll('.calpub-a-relire details').forEach((el,i)=>{el.addEventListener('toggle',()=>montrer(el,i));if(el.open)montrer(el,i);});
  }
  function decider(type){
    const t=lecture;
    const phrases={
      retirer:['Retirer cette date ?', 'La vidéo et le plan de partage restent dans le projet.','Retirer la date'],
      annuler:['Déprogrammer cet envoi ?', 'La date repassera dans les brouillons. Une copie déjà transférée chez Meta expirera sans publication.','Déprogrammer'],
      oublier:['Déconnecter Instagram ?', 'Les envois de cet espace seront déprogrammés. La connexion chez Treg et les publications déjà en ligne resteront intactes.','Déconnecter']
    }[type];
    decision=type;
    page('decider',`<section class="calpub-contenu"><h4>${phrases[0]}</h4><p>${esc(type==='oublier'?'@'+donnees.compte:libelleTitre(t))}</p>
      <p>${phrases[1]}</p></section>`,bouton('accepter',phrases[2],'principal'));
  }
  function deprogrammerLot(){
    const lot=affichees().filter(annulable);
    if(!lot.length)throw Error('Actualise les dates programmées.');
    page('retrait',`<section class="calpub-contenu">
      <h4>Déprogrammer des envois</h4>
      <p>Coche jusqu’à 50 dates à remettre en brouillon. Une copie déjà envoyée à Meta expirera sans publication.</p>
      ${bouton('cocher-retrait',lot.length>50?'Cocher les 50 premières dates':'Tout cocher','petit')}
      ${lot.map(x=>`<label class="calpub-case"><input type="checkbox" data-retrait="${x.id}"><span>${esc(libelleTitre(x))}<small>
        @${esc(x.compte)} · ${esc(heureLocale(x,x.fuseau))} · ${esc(x.fuseau)}</small></span></label>`).join('')}</section>`,
      bouton('confirmer-retrait','Déprogrammer la sélection','principal','disabled'));
  }
  const retraits=()=>[...corps.querySelectorAll('[data-retrait]:checked')].map(e=>e.dataset.retrait);
  function recompter(){
    const n=retraits().length;
    $('[data-calpub="confirmer-retrait"]').disabled=n===0||n>50;
    preciser(n>50?'Choisis au maximum 50 dates.':pluriel(n,'date à déprogrammer','dates à déprogrammer'),n>50);
  }
  async function agir(action,b){
    const i=info(b.dataset.id);
    if(action==='fermer'||action==='retour'&&ecran==='liste'){
      o.fermerFeuille();
      if(action==='retour')return o.retour();
      return;
    }
    if(!actif())throw Error('Le projet a changé. Ferme et rouvre le calendrier.');
    if(action==='retour'){
      if(ecran==='decider')return decision==='oublier'?connexion():detail(lecture);
      return liste();
    }
    if(action==='jour'||action==='aujourdhui'||action==='tous'){
      selection.clear();
      choisi=action==='tous'?'':action==='jour'?b.dataset.date:courant();
      if(choisi)jourMois=debutMois(choisi);
      filtre='tous';return liste();
    }
    if(action==='mois-avant'||action==='mois-apres'){
      selection.clear();
      jourMois.setMonth(jourMois.getMonth()+(action==='mois-avant'?-1:1));choisi='';return liste();
    }
    if(action==='essais'){o.fermerFeuille();return o.essais();}
    if(action==='ajouter')return editer(null,cibleMP4());
    if(action==='serie')return variantes();
    if(action==='detail')return detail(i);
    if(action==='modifier')return editer(lecture);
    if(action==='enregistrer')return enregistrer([saisirDate()]);
    if(action==='enregistrer-serie')return enregistrer(saisirSerie());
    if(action==='lien'&&/^https:\/\/www\.instagram\.com\/reel\/[A-Za-z0-9_-]+\/?$/.test(lecture.lien))return o.lien(lecture.lien);
    if(action==='actualiser'||action==='recu'){
      if(action==='recu')await appel('recu',{id:lecture.id});
      return actualiser(true);
    }
    if(action==='vider'||action==='essais-visibles'){
      selection.clear();
      if(action==='essais-visibles'){
        const lignes=affichees().filter(x=>modifiable(x)&&x.mode==='essai'&&x.quand>donnees.instant);
        for(const x of lignes.slice(0,50))selection.add(x.id);
      }
      return liste({garder:true});
    }
    if(action==='connexion')return connexion();
    if(action==='treg')return o.lien('https://treg.to/app');
    if(action==='verifier'||action==='tester')return verifier(action==='tester');
    if(action==='relier'){
      if(!controle||!$('#calpub-accord-cle')?.checked)throw Error('Confirme le compte qui recevra les publications.');
      await appel('relier',{billet:controle.billet,compte:controle.nom,confirmer:true,cle:texteCle()});
      $('#calpub-cle').value='';
      await charger();if(edition()){liste();preciser('Instagram relié · @'+donnees.compte+' · Aucun envoi activé.');}
      return;
    }
    if(action==='deprogrammer-lot')return deprogrammerLot();
    if(action==='cocher-retrait'&&ecran==='retrait'){
      const cocher=!retraits().length;
      corps.querySelectorAll('[data-retrait]').forEach((el,i)=>el.checked=cocher&&i<50);
      b.textContent=cocher?'Tout décocher':'Cocher jusqu’à 50 dates';
      return recompter();
    }
    if(action==='confirmer-retrait'&&ecran==='retrait'){
      const ids=retraits();
      if(!ids.length||ids.length>50||!ids.every(id=>annulable(info(id))))throw Error('Relis les dates à déprogrammer.');
      await appel('annuler',{revision:donnees.revision,ids,confirmer:true});
      selection.clear();filtre='valider';await charger(true);
      if(edition()){liste();preciser(pluriel(ids.length,'date remise en brouillon','dates remises en brouillon'));}
      return;
    }
    if(['annuler','retirer','oublier'].includes(action))return decider(action);
    if(action==='accepter'){
      if(decision==='oublier')await appel('oublier',{revision:donnees.revision,compte:donnees.compte,confirmer:true});
      else await appel('annuler',{revision:donnees.revision,ids:[lecture.id],retirer:decision==='retirer',confirmer:true});
      selection.clear();await charger(true);if(edition())liste();return;
    }
    if(action==='relire-une'||action==='relire'){
      if(action==='relire-une'){selection.clear();selection.add(lecture.id);}
      const lignes=aVoir(),mode=lignes[0]?.mode;
      if(!donnees.compte){connexion();return preciser('Relie le compte avant de valider tes dates.');}
      if(!lignes.length||lignes.some(x=>x.mode!==mode))throw Error('Sélectionne les essais et les Reels classiques séparément.');
      preciser('Vérification des MP4, des couvertures et du compte…');
      const r=await appel('relire',{ids:lignes.map(x=>x.id),mode,revision:donnees.revision});
      if(edition())relecture(r);
      return;
    }
    if(action==='programmer'){
      if(!preuve||!$('#calpub-accord')?.checked)throw Error('Relis et confirme ta sélection.');
      const {lignes,mode,compte,billet}=preuve;
      preuve=null;
      b.disabled=true;$('#calpub-accord').disabled=true;
      preciser('Dernière vérification des fichiers et de la connexion…');
      const r=await appel('programmer',{ids:lignes.map(x=>x.id),mode,compte,billet,
        confirmer:true,partage_auto:false,public:mode==='classique',transfert:true});
      selection.clear();filtre='prevu';choisi='';await charger();
      if(edition()){liste();preciser(pluriel(r.nombre,'envoi programmé','envois programmés')+' sur @'+r.compte+' · Garde Dérush ouvert.');}
      return;
    }
  }
  async function garder(fn){
    if(occupe||!ouvert())return;
    occupe=true;f.setAttribute('aria-busy','true');
    try{await fn();}catch(e){if(ouvert())preciser(e.connexionInterrompue?'Connexion interrompue. Actualise le calendrier avant toute autre action.':e.message,true);}
    finally{occupe=false;f.removeAttribute('aria-busy');}
  }
  f.addEventListener('click',e=>{
    const b=e.target.closest('button[data-calpub]');if(!b||b.disabled||occupe)return;
    const action=b.dataset.calpub;
    if(action==='fermer'||action==='essais'||action==='retour'&&ecran==='liste'){
      if(action==='essais'&&!actif())return;
      agir(action,b).catch(e=>o.note(e.message,true));return;
    }
    garder(()=>agir(action,b));
  });
  f.addEventListener('input',e=>{
    if(['calpub-cle','calpub-source'].includes(e.target.id)){
      controle=null;$('#calpub-profil').replaceChildren();
      $('#calpub-etiquette-cle').hidden=sourceCle()!=='dediee';
      actions.innerHTML=bouton('verifier','Vérifier le compte','principal');
    }
    if(e.target.id==='calpub-accord')$('[data-calpub="programmer"]').disabled=!e.target.checked||!preuve;
  });
  f.addEventListener('change',e=>{
    if(occupe||!edition())return;
    const t=e.target;
    if(t.dataset.retrait&&ecran==='retrait'){
      $('[data-calpub="cocher-retrait"]').textContent=retraits().length?'Tout décocher':'Cocher jusqu’à 50 dates';
      return recompter();
    }
    if(t.dataset.choix){
      if(t.checked&&selection.size>=50){t.checked=false;preciser('Choisis au maximum 50 vidéos par validation.',true);return;}
      if(t.checked)selection.add(t.dataset.choix);else selection.delete(t.dataset.choix);
      pied();return;
    }
    if(t.id==='calpub-filtre'){filtre=t.value;selection.clear();return liste();}
    if(ecran==='serie'&&['calpub-jour','calpub-heure'].includes(t.id))return datesSerie();
    if(t.id==='calpub-mode'||t.id==='calpub-video'){
      const v=donnees.videos.find(y=>y.nom===$('#calpub-video').value);
      const instant=valeurDate();
      return editer(null,v??null,$('#calpub-mode').value,t.id==='calpub-mode'?instant:null);
    }
  });
  // Réafficher les statuts, sans jamais cliquer sur un bouton ni rejouer un envoi.
  const suivi=setInterval(()=>{
    if(!ouvert()){clearInterval(suivi);return;}
    if(!edition()||occupe||ecran!=='liste'||!donnees.lignes.some(x=>actifs.includes(x.etat)))return;
    if(Date.now()-derniereLecture<4000)return;
    derniereLecture=Date.now();
    garder(()=>actualiser());
  },5000);
  f.avantFermeture=()=>{
    if(occupe){preciser('Attends la fin de la vérification.');return false;}
    clearInterval(suivi);if($('#calpub-cle'))$('#calpub-cle').value='';
    f.querySelectorAll('video').forEach(t=>t.pause());
    controle=preuve=null;
  };
  if(options.composer&&cible.video){
    const deja=donnees.lignes.find(t=>t.ici&&instagram(t.mode)&&t.video===cible.video&&t.revision===cible.revision);
    if(deja)detail(deja);
    else editer(null,cibleMP4(),options.mode==='classique'?'classique':'essai');
  }
  else if(options.serie&&donnees.videos.length)variantes();
  else liste();
}
