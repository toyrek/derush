// Le monteur prépare les phrases. Seul « Créer le lien » ouvre la collecte.
import {controleDesVoix} from './controle-voix.js';
export async function ouvrirStudioVoix({api, feuille, fermerFeuille, esc, copierTexte, projet, video, caler, note, urlMedia}) {
  const origine=projet(), sequence=video();
  const f=feuille(`<section class="studio-prises" role="dialog" aria-modal="true" aria-labelledby="titre-studio-voix">
    <header class="studio-entete"><span class="studio-signe"><svg class="ic" aria-hidden="true"><use href="#i-micro"/></svg></span>
      <h3 id="titre-studio-voix">Studio voix</h3><button class="btn studio-principal studio-inviter" data-action="inviter" hidden>Créer le lien d’enregistrement</button>
      <button class="icone-btn studio-fermer" data-fermer aria-label="Fermer le studio voix"><svg class="ic" aria-hidden="true"><use href="#i-fermer"/></svg></button></header>
    <div class="studio-corps"><p data-etat role="status" aria-live="polite"></p><p data-deja class="studio-deja" hidden></p>
    <section data-partage hidden><h4>Liens d’enregistrement</h4><div data-cartes></div></section>
    <div class="studio-poste">
    <div data-editeur><h4 data-etape>Préparer le texte</h4><label>Titre visible sur le téléphone<input data-titre maxlength="120" value="Voix off"></label>
      <label data-source>Texte à lire tel quel<textarea data-texte rows="4" placeholder="Écris ou colle les mots à dire."></textarea></label>
      <datalist id="studio-narrateurs"></datalist>
      <div class="sv-choix" hidden><label><input type="checkbox" data-toutes checked><span data-compte></span></label>
        <small>Seules les phrases cochées seront dans les liens.</small></div>
      <div data-phrases></div><div class="vo-act"><button class="btn studio-principal" data-action="decouper">Préparer les phrases</button>
        <button class="btn" data-action="ajouter" hidden>Ajouter une phrase</button><button class="btn" data-action="sauver" hidden>Garder dans le prompteur</button>
        <button class="btn" data-action="coller" hidden>Coller un autre texte</button><button class="btn" data-action="revenir" hidden>Revenir aux phrases</button></div>
      <details data-assistant><summary>Faire écrire le texte par mon IA</summary>
        <label>Brief<textarea data-brief rows="2" placeholder="Un TikTok de 30 secondes, raconté à un ami…"></textarea></label>
        <button class="btn" data-action="rediger">Écrire mon texte</button></details>
      <details data-revision><summary>Reformuler mon texte</summary>
        <label>Ce qui doit changer<input data-souhait maxlength="2000" placeholder="Par exemple, rendre les répliques plus orales"></label>
        <button class="btn" data-action="reformuler">Proposer une reformulation</button>
        <div data-variante hidden><h4>Proposition de ton IA</h4><pre data-proposition></pre>
        <button class="btn" data-action="utiliser">Utiliser cette version</button> <button class="btn" data-action="conserver">Garder mon texte</button> <button class="btn" data-action="autre">Autre proposition</button></div></details>
      <details data-original hidden><summary>Relire mon texte original</summary><pre data-verbatim></pre></details>
      <details><summary>Préférence pour les prochains scripts</summary><label>Consigne à garder dans le carnet de cet espace<input data-preference maxlength="260" placeholder="Par exemple, laisser respirer la fin de chaque question"></label><button class="btn" data-action="retenir">Mémoriser</button></details>
    </div>
    <aside class="studio-suivi">
      <div data-diagnostic></div>
      <button class="btn" data-action="timeline" hidden>Relire les phrases de la timeline</button>
      <button class="btn" data-action="restaurer" hidden>Revenir à mon texte</button>
      <div data-seances></div>
      <div class="studio-aide">Chaque personne reçoit ses phrases et ses indications de lecture. Tu choisis à qui transmettre le lien.</div>
    </aside></div>
    <div data-calage hidden></div></div></section>`,true);
  f.classList.add('feuille-voix');
  const q=(sel)=>f.querySelector(sel);
  const ici=()=>f.isConnected && !!q('.studio-prises') && origine===projet() && sequence===video();
  const commande=async(n,a={})=>{
    if(!ici())throw new Error('Rouvre le studio dans la vidéo choisie.');
    return (await api('POST','/api/studio-voix/'+n,{...a,video_attendue:sequence,projet_attendu:origine})).donnees;
  };
  const etat=(s)=>{if(ici())q('[data-etat]').textContent=s;};
  const jour=(t)=>new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
  let attendRedaction=false,occupe=false,rafraichit=false,texteOriginal,revision=null,proposition=null,versionLiens=0;
  let seances=[];       // les séances de cette vidéo, telles que Dérush vient de les décrire
  let rendu='';         // la liste telle qu'elle est affichée
  let aConfirmer=null;  // la fermeture qui attend sa confirmation : {id, depuis, minuteur}

  // — le texte et ses phrases —

  function ligne(p={}){
    const bloc=document.createElement('fieldset');
    bloc.innerHTML=`<legend>Phrase</legend><div class="studio-ligne"><label>À dire<textarea rows="2" data-dit></textarea></label>
      <label>Narrateur<input data-narrateur list="studio-narrateurs" maxlength="80" placeholder="Nom ou rôle, si plusieurs voix"></label>
      </div><div data-debit></div>
      <details class="studio-indications"${p.ton||p.pause?' open':''}><summary>Ton, respiration et repères</summary>
      <div class="studio-direction"><label>Ton<input data-ton maxlength="200" placeholder="Comme une confidence"></label>
      <label>Respiration<input data-pause maxlength="120" placeholder="Pause avant le dernier mot"></label>
      <label>Début dans le film (s)<input type="number" step="0.001" min="0" max="86400" placeholder="Facultatif" data-debut></label>
      <label>Fin dans le film (s)<input type="number" step="0.001" min="0" max="86400" placeholder="Facultatif" data-fin></label></div></details>
      <div class="sv-options"><label><input type="checkbox" data-a-dire checked>À enregistrer</label>
      <button class="btn petit" data-action="retirer">Retirer la phrase</button></div>`;
    bloc.querySelector('[data-dit]').value=p.texte??'';bloc.querySelector('[data-ton]').value=p.ton??'';bloc.querySelector('[data-pause]').value=p.pause??'';
    bloc.querySelector('[data-narrateur]').value=p.narrateur??'';
    // Seuls les vrais repères du film sont gardés. Un repère estimé par Dérush, renvoyé tel quel, passerait ensuite pour un vrai.
    if(Number.isFinite(p.debut)&&Number.isFinite(p.fin)&&p.repere!=='estime'){
      bloc.querySelector('[data-debut]').value=p.debut;bloc.querySelector('[data-fin]').value=p.fin;
    }
    q('[data-phrases]').append(bloc);
  }
  function narrateurs(){
    const blocs=[...f.querySelectorAll('[data-phrases] fieldset')],choisis=blocs.filter(b=>b.querySelector('[data-a-dire]').checked);
    const qui=liste=>[...new Set(liste.map(b=>b.querySelector('[data-narrateur]').value.trim()).filter(Boolean))];
    q('#studio-narrateurs').replaceChildren(...qui(blocs).map(nom=>new Option(nom,nom)));
    const inviter=q('[data-action="inviter"]'),n=choisis.length;
    inviter.textContent=qui(choisis).length>1?'Créer les liens des narrateurs':'Créer le lien d’enregistrement';
    inviter.disabled=!n || occupe;
    q('[data-toutes]').checked=n===blocs.length;
    q('[data-toutes]').indeterminate=n>0 && n<blocs.length;
    q('[data-compte]').textContent=n+' sur '+blocs.length+' à enregistrer';
    q('.sv-choix').hidden=q('[data-phrases]').hidden || !blocs.length;
  }
  f.addEventListener('change',e=>{
    if(e.target.matches('[data-toutes]')){
      for (const b of f.querySelectorAll('[data-a-dire]')) b.checked=e.target.checked;
      controle.mesurer();
    }
    if(e.target.matches('[data-narrateur],[data-toutes],[data-a-dire]'))narrateurs();
  });
  function numeroter(){f.querySelectorAll('fieldset legend').forEach((l,i)=>{l.textContent='Phrase '+(i+1);});q('[data-action="inviter"]').disabled=!q('[data-phrases] fieldset');narrateurs();controle.mesurer();}
  function montrerPhrases(oui){
    q('[data-etape]').textContent=oui?'Répartir les phrases':'Préparer le texte';
    q('[data-source]').hidden=oui;q('[data-action="decouper"]').hidden=oui;q('[data-action="revenir"]').hidden=oui||!q('[data-phrases] fieldset');
    q('[data-phrases]').hidden=!oui;
    for(const action of ['ajouter','sauver','coller','inviter'])q('[data-action="'+action+'"]').hidden=!oui;
    if(q('[data-phrases]').hasAttribute('data-reprise'))q('[data-action="sauver"]').hidden=true;
    q('[data-assistant]').hidden=oui;
    q('[data-original]').hidden=!oui||!texteOriginal;
    narrateurs();
    controle.mesurer();
  }
  function installer(s){
    q('[data-titre]').value=s.titre || 'Voix off';q('[data-phrases]').replaceChildren();s.phrases.forEach(ligne);numeroter();
    texteOriginal=s.texte_original;
    q('[data-phrases]').toggleAttribute('data-reprise',!!s.numeros);
    montrerPhrases(true);
    q('[data-verbatim]').textContent=texteOriginal??'';
  }
  function script(selection=false){
    const titre=q('[data-titre]').value;
    if(!q('[data-source]').hidden)return {titre,texte:q('[data-texte]').value};
    const blocs=[...f.querySelectorAll('[data-phrases] fieldset')];
    const phrases=blocs.map((b,i)=>{
      if(selection && !b.querySelector('[data-a-dire]').checked)return null;
      const debut=b.querySelector('[data-debut]'),fin=b.querySelector('[data-fin]');
      if (debut.validity.badInput || fin.validity.badInput || Boolean(debut.value)!==Boolean(fin.value))
        throw new Error('Phrase '+(i+1)+' · indique le début et la fin ou laisse les deux champs vides.');
      return {texte:b.querySelector('[data-dit]').value,narrateur:b.querySelector('[data-narrateur]').value,
        ton:b.querySelector('[data-ton]').value,pause:b.querySelector('[data-pause]').value,
        ...(debut.value?{debut:Number(debut.value),fin:Number(fin.value)}:{})};
    }).filter(Boolean);
    return {titre,phrases,...(phrases.length===blocs.length?{texte_original:texteOriginal}:{})};
  }
  function oublierProposition(){revision=proposition=null;q('[data-variante]').hidden=true;}

  // — les liens à transmettre —

  // Ouvrir le lien HTTPS peut prendre deux minutes, et bien plus la toute première fois (Dérush télécharge son relais) :
  // pendant ce temps, l'écran dit où en est l'ouverture au lieu d'une phrase figée.
  async function avecOuverture(travail){
    let fini=false;
    (async()=>{
      while(!fini&&ici()){
        await new Promise(ok=>setTimeout(ok,900));
        if(fini||!ici())return;
        try{const o=await commande('suivre_ouverture_voix');if(!fini&&o.en_cours)etat(o.message);}
        catch{/* la réponse attendue dira ce qui manque */}
      }
    })();
    try{return await travail();}finally{fini=true;}
  }
  // La carte d'un lien : son QR, l'adresse à copier, et ce qu'il faut savoir avant de la transmettre.
  function carteDuLien(r){
    const carte=document.createElement('div');carte.className='studio-partage';carte.dataset.carte=r.seance;
    carte.innerHTML=`<div data-qr></div>
      <div><b data-voix></b><input data-lien aria-label="Lien privé à transmettre" readonly><button class="btn principal" data-action="copier">Copier le lien</button>
      <p data-alerte class="studio-alerte" hidden></p><p data-hebergement></p></div>`;
    // Un lien trop long n'a pas de QR : la carte garde l'adresse à copier.
    if(r.qr)carte.querySelector('[data-qr]').innerHTML=`<svg viewBox="0 0 ${Number(r.qr.taille)} ${Number(r.qr.taille)}" aria-label="QR du lien" role="img"><path d="${esc(r.qr.d)}"/></svg>`;
    else carte.classList.add('studio-sans-qr');
    carte.querySelector('[data-voix]').textContent=r.narrateur||r.titre;
    carte.querySelector('[data-lien]').value=r.lien;
    // Ce que Dérush signale sur ce lien : une nouvelle adresse à renvoyer, une phrase redemandée…
    carte.querySelector('[data-alerte]').textContent=r.message??'';carte.querySelector('[data-alerte]').hidden=!r.message;
    carte.querySelector('[data-hebergement]').textContent=(r.hebergement==='temporaire'
      ?'Lien temporaire : garde Dérush ouvert et cet ordinateur allumé. Si Dérush redémarre, son adresse change et il faudra le renvoyer. ':'')
      +'Valable jusqu’au '+jour(r.expire)+'.';
    return carte;
  }
  // Affiche les cartes des séances demandées. Un lien qui ne peut plus être donné n'empêche pas de montrer les autres.
  async function montrerLiens(ids){
    const version=++versionLiens;
    const reponses=await avecOuverture(()=>Promise.all(ids.map(seance=>commande('lien_seance_voix',{seance,qr:true}).catch(erreur=>({erreur})))));
    const fiches=reponses.filter(r=>!r.erreur);
    if(!fiches.length&&reponses.length)throw reponses[0].erreur;
    if(!ici()||version!==versionLiens)return fiches;
    const cartes=fiches.map(carteDuLien);
    q('[data-cartes]').replaceChildren(...cartes);q('[data-partage]').hidden=!cartes.length;
    if(cartes.length){
      q('[data-partage]').scrollIntoView({block:'start'});
      q('[data-carte] [data-action="copier"]').focus({preventScroll:true});
    }
    return fiches;
  }

  // — les séances de cette vidéo —

  function libelle(s){
    if(s.etat==='ouverte')return s.en_ligne===false?'Lien hors ligne':'Enregistrement ouvert';
    if(s.etat==='envoyee')return s.import_arrete?'Voix envoyée, import arrêté':s.message?'Voix envoyée, pas encore rangée':'Voix envoyée, import en cours';
    return {recue:'Voix reçue',fermee:'Lien fermé',expiree:'Lien expiré'}[s.etat]??'Séance terminée';
  }
  function echeance(s){
    if(s.etat==='ouverte')return ' · jusqu’au '+jour(s.expire);
    // Une voix envoyée attend sur le relais : passé cette date, elle n'y serait plus.
    if(s.etat==='envoyee'&&s.a_recuperer_avant)return ' · à ranger avant le '+jour(s.a_recuperer_avant);
    return '';
  }
  const AVANT_DE_FERMER={ouverte:'Le lien ne marchera plus et les prises déjà gardées seront effacées.',envoyee:'La voix envoyée sera effacée sans être rangée dans le projet.'};
  function gestes(s){
    if(aConfirmer?.id===s.seance)return [['confirmer','Confirmer la fermeture'],['annuler','Annuler']];
    if(s.etat==='ouverte')return [s.en_ligne===false?['relancer','Remettre en ligne']:['lien','Voir le lien'],['fermer','Fermer le lien']];
    // Tant que l'import suit son cours, il n'y a rien à faire. S'il cale, on peut le relancer ou renoncer à cette voix.
    if(s.etat==='envoyee')return s.message||s.import_arrete?[['reessayer','Réessayer l’import'],['fermer','Fermer la séance']]:[];
    if(s.etat==='recue' && s.passages?.length)return [['inspecter','Écouter et caler'],['oublier','Retirer de la liste']];
    return [['oublier','Retirer de la liste']];
  }
  function rangee(s){
    const notes=[aConfirmer?.id===s.seance?AVANT_DE_FERMER[s.etat]??AVANT_DE_FERMER.ouverte:null,s.message].filter(Boolean);
    const resume=libelle(s)+' · '+s.recues+' / '+s.phrases+(s.phrases>1?' phrases':' phrase')+echeance(s)+(s.media?' · média « '+(s.media_nom??s.media)+' »':'');
    return `<div class="studio-seance" data-id="${esc(s.seance)}">
      <b>${esc(s.narrateur?s.narrateur+' · '+s.titre:s.titre)}</b><span>${esc(resume)}</span>
      ${gestes(s).map(([action,texte])=>`<button class="btn petit" data-action="${action}">${esc(texte)}</button>`).join('')}
      ${notes.map(n=>`<small class="studio-note">${esc(n)}</small>`).join('')}</div>`;
  }
  // La liste n'est refaite que si elle change : sinon le bouton qu'on s'apprête à toucher serait remplacé toutes les
  // quatre secondes. Quand elle change, le bouton qui avait la main la retrouve.
  function rendreSeances(){
    const zone=q('[data-seances]'), html=seances.length?'<h4>Séances de cette vidéo</h4>'+seances.map(rangee).join(''):'';
    if(html===rendu)return;
    const tenu=zone.contains(document.activeElement)?document.activeElement:null;
    const repere=tenu&&[tenu.closest('[data-id]')?.dataset.id,tenu.dataset.action];
    zone.innerHTML=html;rendu=html;
    if(!repere)return;
    const bloc=[...zone.querySelectorAll('[data-id]')].find(e=>e.dataset.id===repere[0]);
    (bloc?.querySelector('[data-action="'+repere[1]+'"]')??bloc?.querySelector('[data-action]'))?.focus({preventScroll:true});
  }
  function oublierConfirmation(){
    if(aConfirmer)clearTimeout(aConfirmer.minuteur);
    aConfirmer=null;
  }
  // « Fermer » demande d'abord confirmation, à la séance même, avec ce qui sera perdu. Sans réponse, la question se
  // retire au bout de dix secondes ; pendant ce temps la liste continue de se tenir à jour.
  function demanderFermeture(id){
    oublierConfirmation();
    const s=seances.find(x=>x.seance===id);
    aConfirmer={id,depuis:Date.now(),minuteur:setTimeout(()=>{aConfirmer=null;if(ici())rendreSeances();},10000)};
    rendreSeances();
    etat(AVANT_DE_FERMER[s?.etat]??AVANT_DE_FERMER.ouverte);
    [...f.querySelectorAll('[data-seances] [data-id]')].find(e=>e.dataset.id===id)?.querySelector('[data-action="confirmer"]')?.focus({preventScroll:true});
  }
  function direDejaOuvert(){
    const n=seances.filter(s=>s.etat==='ouverte').length, zone=q('[data-deja]');
    const texte=n>1?n+' liens sont déjà ouverts pour cette vidéo (liste plus bas). Le même texte redonne les mêmes liens ; un texte modifié en crée de nouveaux.'
      :n?'Un lien est déjà ouvert pour cette vidéo (liste plus bas). Le même texte redonne le même lien ; un texte modifié en crée un nouveau.':'';
    if(zone.textContent!==texte)zone.textContent=texte;
    zone.hidden=!n;
  }
  async function suivreRedaction(){
    const r=(await api('POST','/api/atelier-editorial/lire_prompteur',{})).donnees;
    if(!ici()||!attendRedaction)return;
    if(r.texte){const s=await commande('apercu_script_voix');if(ici()){installer(s);etat('Relis les phrases avant de créer le lien.');}attendRedaction=false;}
    else if(r.redaction?.etat==='erreur'){attendRedaction=false;etat(r.redaction.erreur || 'La rédaction a échoué.');}
  }
  async function suivreReformulation(){
    const attendue=revision;
    let r;
    try{r=await commande('lire_reformulation_voix',{reference:attendue.reference});}
    catch(e){
      // Dérush ne connaît plus cette proposition (il a redémarré, par exemple) : la redemander en boucle n'y changerait rien.
      if(ici()&&revision===attendue){revision=null;etat('La proposition n’est plus disponible : redemande-la. ('+e.message+')');}
      return;
    }
    if(!ici()||revision!==attendue)return;
    if(r.etat==='fini'){
      proposition=r.reponse;q('[data-proposition]').textContent=proposition.phrases.map(p=>(p.narrateur?p.narrateur+' — ':'')+p.texte).join('\n\n');
      q('[data-variante]').hidden=false;etat('La proposition est prête à relire.');
    }else if(r.etat!=='en_cours'){revision=null;etat(r.erreur||'La reformulation a été arrêtée.');}
  }
  async function actualiser(){
    if(!ici()||rafraichit)return;
    rafraichit=true;
    const version=versionLiens;
    try{
      const toutes=await commande('lister_seances_voix');if(!ici())return;
      seances=toutes.filter(s=>s.sequence===sequence);
      // Une carte ne reste que tant que son lien est à transmettre : fermé, envoyé ou hors ligne, il n'est plus bon à donner.
      if(version===versionLiens)for(const carte of f.querySelectorAll('[data-carte]'))if(!seances.some(s=>s.seance===carte.dataset.carte&&s.etat==='ouverte'&&s.en_ligne!==false))carte.remove();
      q('[data-partage]').hidden=!q('[data-carte]');
      if(aConfirmer&&!seances.some(s=>s.seance===aConfirmer.id&&['ouverte','envoyee'].includes(s.etat)))oublierConfirmation();
      rendreSeances();direDejaOuvert();
      if(attendRedaction)await suivreRedaction();
      if(revision && !proposition)await suivreReformulation();
    }finally{rafraichit=false;}
  }

  // — les gestes —

  const controle=controleDesVoix({f,q,ici,commande,esc,etat,script,installer,montrerPhrases,oublierProposition,caler,note,fermerFeuille,urlMedia});
  async function inviter(){
    const envoi=script(true);
    if(!envoi.phrases?.length) throw new Error('Choisis au moins une phrase à enregistrer.');
    const stable=()=>JSON.stringify(envoi)===JSON.stringify(script(true));
    const partiel=envoi.phrases.length!==f.querySelectorAll('[data-phrases] fieldset').length || q('[data-phrases]').hasAttribute('data-reprise');
    const s=await commande('apercu_script_voix',envoi);if(!ici())return;
    if(!stable()) throw new Error('Ta sélection a changé. Vérifie-la avant de créer les liens.');
    if(!await controle.pret(s,partiel) || !ici())return;
    if(!stable()) throw new Error('Ta sélection a changé. Vérifie-la avant de créer les liens.');
    etat('Création du lien…');
    const r=await avecOuverture(()=>commande('inviter_voix_off',s));if(!ici())return;
    const invitations=r.invitations??[r], ids=invitations.filter(i=>i.lien).map(i=>i.seance);
    await montrerLiens(ids);
    const bilan=ids.length>1?'Chaque narrateur a son propre lien.':ids.length?'Le lien est prêt à transmettre.'
      :invitations.length>1?'Aucun nouveau lien n’a été créé.':'Cette voix a déjà été envoyée : il n’y a pas de nouveau lien.';
    // Le message de Dérush dit ce qui demande un geste : un narrateur sans nouveau lien, un ancien lien resté ouvert, une adresse qui a changé.
    etat([bilan,r.message].filter(Boolean).join(' '));
    await actualiser();
  }
  async function reformuler(refaire){
    const s=script(),r=await commande('reformuler_script_voix',{...s,demande:q('[data-souhait]').value,...(refaire?{refaire:true}:{})});if(!ici())return;
    oublierProposition();revision={reference:r.reference,source:JSON.stringify(s)};
    etat(refaire?'Ton IA prépare une autre proposition.':'Ton IA prépare une proposition.');await actualiser();
  }
  // Le relais HTTPS sert tous les liens temporaires : en le rouvrant, chacun reçoit sa nouvelle adresse, à renvoyer.
  async function remettreEnLigne(id){
    const autres=seances.filter(s=>s.etat==='ouverte'&&s.en_ligne===false&&s.seance!==id).map(s=>s.seance);
    etat('Remise en ligne…');
    const fiches=await montrerLiens([id,...autres]);await actualiser();
    etat(fiches.length>1?'Les liens sont de nouveau en ligne, avec une nouvelle adresse : renvoie-les aux personnes invitées.'
      :'Le lien est de nouveau en ligne, avec une nouvelle adresse : renvoie-le à la personne invitée.');
  }
  async function reessayerImport(id){
    etat('Dérush réessaie de ranger cette voix…');
    const s=await commande('lire_seance_voix',{seance:id});await actualiser();
    etat(s.etat==='recue'?'La voix est rangée dans les médias du projet.':s.message||'La voix n’est pas encore rangée dans le projet.');
  }
  f.addEventListener('click',async e=>{
    if(e.target.closest('[data-fermer]'))return fermerFeuille();
    const b=e.target.closest('[data-action]');if(!b||occupe||!ici())return;
    const action=b.dataset.action, id=b.closest('[data-id]')?.dataset.id;
    occupe=true;b.disabled=true;
    try{
      if(await controle.geste(action,id,b))return;
      if(action==='coller'){oublierProposition();q('[data-texte]').value='';montrerPhrases(false);q('[data-texte]').focus();}
      if(action==='revenir'){oublierProposition();montrerPhrases(true);}
      if(action==='decouper'){const s=await commande('apercu_script_voix',script());if(ici())installer(s);}
      if(action==='ajouter'){ligne();numeroter();q('fieldset:last-child textarea').focus();}
      if(action==='retirer'){b.closest('fieldset').remove();numeroter();}
      if(action==='sauver' && !q('[data-phrases]').hasAttribute('data-reprise')){
        await commande('preparer_script_voix',script());etat('Toutes les phrases du prompteur de cette vidéo sont enregistrées.');
      }
      if(action==='retenir'){const r=await commande('retenir_preference_voix',{preference:q('[data-preference]').value});etat(r.ajoutee?'Préférence enregistrée pour les prochains scripts de cet espace.':'Cette préférence figure déjà dans le carnet.');}
      if(action==='rediger'){await commande('rediger_script_voix',{demande:q('[data-brief]').value});attendRedaction=true;etat('Ton IA écrit le texte de la vidéo…');}
      if(action==='reformuler'||action==='autre')await reformuler(action==='autre');
      if(action==='utiliser' && proposition){
        if(JSON.stringify(script())!==revision.source)throw new Error('Ton texte ou la répartition des voix a changé. Redemande la proposition pour ces répliques.');
        installer(proposition);oublierProposition();etat('La version choisie est prête à partager.');
      }
      if(action==='conserver'){oublierProposition();etat('Ton texte est prêt à partager.');}
      if(action==='inviter')await inviter();
      if(action==='lien')await montrerLiens([id]);
      if(action==='relancer')await remettreEnLigne(id);
      if(action==='reessayer')await reessayerImport(id);
      if(action==='copier'){await copierTexte(b.closest('[data-carte]').querySelector('[data-lien]').value);etat('Lien copié.');}
      if(action==='oublier'){await commande('oublier_seance_voix',{seance:id});await actualiser();etat('Séance retirée de la liste. Une voix déjà reçue reste dans les médias du projet.');}
      if(action==='fermer')demanderFermeture(id);
      if(action==='annuler'){oublierConfirmation();rendreSeances();etat('');}
      // Un double appui sur « Fermer » ne vaut pas confirmation : le second arrive avant qu'on ait pu lire la question.
      if(action==='confirmer' && aConfirmer && Date.now()-aConfirmer.depuis>=500){
        oublierConfirmation();await commande('fermer_seance_voix',{seance:id});await actualiser();etat('Séance fermée : son lien ne marche plus.');
      }
    }catch(err){etat(err.message);}
    finally{occupe=false;if(b.isConnected)b.disabled=false;if(ici())narrateurs();}
  });
  try{
    const r=(await api('POST','/api/atelier-editorial/lire_prompteur',{})).donnees;
    if(!ici())return;
    if(r.texte){const s=await commande('apercu_script_voix');if(ici())installer(s);}
    else if(r.redaction?.etat==='en_cours'){attendRedaction=true;etat('Ton IA écrit le texte de la vidéo…');}
  }catch(e){etat(e.message);}
  // Les séances déjà ouvertes se montrent même si le prompteur n'a pas pu être lu.
  controle.mesurer();
  try{await actualiser();}catch(e){etat(e.message);}
  const timer=setInterval(()=>{if(!ici())clearInterval(timer);else if(!occupe)actualiser().catch(e=>etat(e.message));},4500);
}
