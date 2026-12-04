// Le monteur prépare les phrases. Seul « Créer le lien » ouvre la collecte.
export async function ouvrirStudioVoix({api, feuille, fermerFeuille, esc, copierTexte, projet, video}) {
  const origine=projet(), sequence=video();
  const f=feuille(`<section class="studio-prises" role="dialog" aria-modal="true" aria-labelledby="titre-studio-voix">
    <header class="studio-entete"><span class="studio-signe"><svg class="ic" aria-hidden="true"><use href="#i-micro"/></svg></span>
      <h3 id="titre-studio-voix">Studio voix</h3><button class="btn studio-principal studio-inviter" data-action="inviter" hidden>Créer le lien d’enregistrement</button>
      <button class="icone-btn studio-fermer" data-fermer aria-label="Fermer le studio voix"><svg class="ic" aria-hidden="true"><use href="#i-fermer"/></svg></button></header>
    <div class="studio-corps"><p data-etat role="status" aria-live="polite"></p>
    <section data-partage hidden><h4>Liens d’enregistrement</h4><div data-cartes></div></section>
    <div data-editeur><h4 data-etape>Préparer le texte</h4><label>Titre visible sur le téléphone<input data-titre maxlength="120" value="Voix off"></label>
      <label data-source>Texte à lire tel quel<textarea data-texte rows="4" placeholder="Écris ou colle les mots à dire."></textarea></label>
      <datalist id="studio-narrateurs"></datalist>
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
        <button class="btn" data-action="utiliser">Utiliser cette version</button> <button class="btn" data-action="conserver">Garder mon texte</button></div></details>
      <details data-original hidden><summary>Relire mon texte original</summary><pre data-verbatim></pre></details>
      <details><summary>Préférence pour les prochains scripts</summary><label>Consigne à garder dans le carnet de cet espace<input data-preference maxlength="260" placeholder="Par exemple, laisser respirer la fin de chaque question"></label><button class="btn" data-action="retenir">Mémoriser</button></details>
    </div><div data-seances></div></div></section>`,true);
  f.classList.add('feuille-voix');
  const q=(sel)=>f.querySelector(sel);
  const ici=()=>f.isConnected && !!q('.studio-prises') && origine===projet() && sequence===video();
  const commande=async(n,a={})=>{
    if(!ici())throw new Error('Rouvre le studio dans la vidéo choisie.');
    return (await api('POST','/api/studio-voix/'+n,{...a,video_attendue:sequence,projet_attendu:origine})).donnees;
  };
  const etat=(s)=>{if(ici())q('[data-etat]').textContent=s;};
  let attendRedaction=false,occupe=false,rafraichit=false,texteOriginal,revision=null,proposition=null,versionLiens=0;
  function ligne(p={}){
    const bloc=document.createElement('fieldset');
    bloc.innerHTML=`<legend>Phrase</legend><label>À dire<textarea rows="2" data-dit></textarea></label>
      <label>Narrateur<input data-narrateur list="studio-narrateurs" maxlength="80" placeholder="Nom ou rôle, si plusieurs voix"></label>
      <details class="studio-indications"${p.ton||p.pause?' open':''}><summary>Ton et respiration</summary>
      <div class="studio-direction"><label>Ton<input data-ton maxlength="200" placeholder="Comme une confidence"></label>
      <label>Respiration<input data-pause maxlength="120" placeholder="Pause avant le dernier mot"></label></div></details>
      <button class="btn petit" data-action="retirer">Retirer la phrase</button>`;
    bloc.querySelector('[data-dit]').value=p.texte??'';bloc.querySelector('[data-ton]').value=p.ton??'';bloc.querySelector('[data-pause]').value=p.pause??'';
    bloc.querySelector('[data-narrateur]').value=p.narrateur??'';
    if(Number.isFinite(p.debut)&&Number.isFinite(p.fin)){bloc.dataset.debut=p.debut;bloc.dataset.fin=p.fin;}
    q('[data-phrases]').append(bloc);
  }
  function narrateurs(){
    const noms=[...new Set([...f.querySelectorAll('[data-narrateur]')].map(e=>e.value.trim()).filter(Boolean))];
    q('#studio-narrateurs').replaceChildren(...noms.map(nom=>new Option(nom,nom)));
    q('[data-action="inviter"]').textContent=noms.length>1?'Créer les liens des narrateurs':'Créer le lien d’enregistrement';
  }
  f.addEventListener('change',e=>{if(e.target.matches('[data-narrateur]'))narrateurs();});
  function numeroter(){f.querySelectorAll('fieldset legend').forEach((l,i)=>{l.textContent='Phrase '+(i+1);});q('[data-action="inviter"]').disabled=!q('[data-phrases] fieldset');narrateurs();}
  function montrerPhrases(oui){
    q('[data-etape]').textContent=oui?'Répartir les phrases':'Préparer le texte';
    q('[data-source]').hidden=oui;q('[data-action="decouper"]').hidden=oui;q('[data-action="revenir"]').hidden=oui||!q('[data-phrases] fieldset');
    q('[data-phrases]').hidden=!oui;
    for(const action of ['ajouter','sauver','coller','inviter'])q('[data-action="'+action+'"]').hidden=!oui;
    q('[data-assistant]').hidden=oui;
    q('[data-original]').hidden=!oui||!texteOriginal;
  }
  function installer(s){
    q('[data-titre]').value=s.titre || 'Voix off';q('[data-phrases]').replaceChildren();s.phrases.forEach(ligne);numeroter();
    texteOriginal=s.texte_original;
    montrerPhrases(true);
    q('[data-verbatim]').textContent=texteOriginal??'';
  }
  function script(){
    const titre=q('[data-titre]').value;
    if(!q('[data-source]').hidden)return {titre,texte:q('[data-texte]').value};
    const phrases=[...f.querySelectorAll('fieldset')].map(b=>({texte:b.querySelector('[data-dit]').value,narrateur:b.querySelector('[data-narrateur]').value,ton:b.querySelector('[data-ton]').value,pause:b.querySelector('[data-pause]').value,
      ...(b.dataset.debut!==undefined?{debut:Number(b.dataset.debut),fin:Number(b.dataset.fin)}:{})}));
    return {titre,phrases,texte_original:texteOriginal};
  }
  async function montrerLiens(ids){
    const version=++versionLiens;
    const fiches=await Promise.all(ids.map(seance=>commande('lien_seance_voix',{seance,qr:true})));
    if(!ici()||version!==versionLiens)return;
    const cartes=fiches.map(r=>{
      const carte=document.createElement('div');carte.className='studio-partage';carte.dataset.carte=r.seance;
      carte.innerHTML=`<div data-qr><svg viewBox="0 0 ${r.qr.taille} ${r.qr.taille}" aria-label="QR du lien" role="img"><path d="${esc(r.qr.d)}"/></svg></div>
        <div><b data-voix></b><input data-lien aria-label="Lien privé à transmettre" readonly><button class="btn principal" data-action="copier">Copier le lien</button>
        <p data-hebergement></p></div>`;
      carte.querySelector('[data-voix]').textContent=r.narrateur||r.titre;
      carte.querySelector('[data-lien]').value=r.lien;
      carte.querySelector('[data-hebergement]').textContent=(r.hebergement==='temporaire'?'Garde Dérush ouvert et cet ordinateur éveillé. ':'')+'Valable jusqu’au '+new Date(r.expire).toLocaleDateString('fr-FR')+'.';
      return carte;
    });
    q('[data-cartes]').replaceChildren(...cartes);q('[data-partage]').hidden=!cartes.length;
    if(cartes.length){
      q('[data-partage]').scrollIntoView({block:'start'});
      q('[data-carte] [data-action="copier"]').focus({preventScroll:true});
    }
  }
  async function actualiser(){
    if(!ici()||rafraichit)return;
    rafraichit=true;
    const version=versionLiens;
    try{
      const toutes=await commande('lister_seances_voix');if(!ici())return;
      const seances=toutes.filter(s=>s.sequence===sequence), zone=q('[data-seances]');
      if(version===versionLiens)for(const carte of f.querySelectorAll('[data-carte]'))if(!seances.some(s=>s.seance===carte.dataset.carte&&s.etat==='ouverte'))carte.remove();
      q('[data-partage]').hidden=!q('[data-carte]');
      const noms={ouverte:'Enregistrement ouvert',envoyee:'Voix envoyée, import en cours',recue:'Voix reçue',fermee:'Lien fermé',expiree:'Lien expiré'};
      zone.innerHTML=seances.length?'<h4>Séances de cette vidéo</h4>'+seances.map(s=>`<div class="studio-seance" data-id="${esc(s.seance)}">
        <b>${esc(s.narrateur?s.narrateur+' · '+s.titre:s.titre)}</b><span>${esc(noms[s.etat]??s.etat)} · ${s.recues}/${s.phrases}${s.media?' · '+esc(s.media):''}</span>
        ${s.message?`<small>${esc(s.message)}</small>`:''}
        ${s.etat==='ouverte'?'<button class="btn petit" data-action="lien">Voir le lien</button><button class="btn petit" data-action="fermer">Fermer le lien</button>':''}</div>`).join(''):'';
      if(attendRedaction){
        const r=(await api('POST','/api/atelier-editorial/lire_prompteur',{})).donnees;
        if(!ici()||!attendRedaction)return;
        if(r.texte){const s=await commande('apercu_script_voix');if(ici()){installer(s);etat('Relis les phrases avant de créer le lien.');}attendRedaction=false;}
        else if(r.redaction?.etat==='erreur'){attendRedaction=false;etat(r.redaction.erreur || 'La rédaction a échoué.');}
      }
      if(revision && !proposition){
        const attendue=revision,r=await commande('lire_reformulation_voix',{reference:attendue.reference});
        if(!ici()||revision!==attendue)return;
        if(r.etat==='fini'){
          proposition=r.reponse;q('[data-proposition]').textContent=proposition.phrases.map(p=>(p.narrateur?p.narrateur+' — ':'')+p.texte).join('\n\n');
          q('[data-variante]').hidden=false;etat('La proposition est prête à relire.');
        }else if(r.etat!=='en_cours'){revision=null;etat(r.erreur||'La reformulation a été arrêtée.');}
      }
    }finally{rafraichit=false;}
  }
  f.addEventListener('click',async e=>{
    if(e.target.closest('[data-fermer]'))return fermerFeuille();
    const b=e.target.closest('[data-action]');if(!b||occupe||!ici())return;
    const action=b.dataset.action, id=b.closest('[data-id]')?.dataset.id;
    occupe=true;b.disabled=true;
    try{
      if(action==='coller'){
        revision=proposition=null;q('[data-variante]').hidden=true;q('[data-texte]').value='';
        montrerPhrases(false);q('[data-texte]').focus();
      }
      if(action==='revenir'){revision=proposition=null;q('[data-variante]').hidden=true;montrerPhrases(true);}
      if(action==='decouper'){const s=await commande('apercu_script_voix',script());if(ici())installer(s);}
      if(action==='ajouter'){ligne();numeroter();q('fieldset:last-child textarea').focus();}
      if(action==='retirer'){b.closest('fieldset').remove();numeroter();}
      if(action==='sauver'){await commande('preparer_script_voix',script());etat('Le prompteur de cette vidéo est enregistré.');}
      if(action==='retenir'){const r=await commande('retenir_preference_voix',{preference:q('[data-preference]').value});etat(r.ajoutee?'Préférence enregistrée pour les prochains scripts de cet espace.':'Cette préférence figure déjà dans le carnet.');}
      if(action==='rediger'){await commande('rediger_script_voix',{demande:q('[data-brief]').value});attendRedaction=true;etat('Ton IA écrit le texte de la vidéo…');}
      if(action==='reformuler'){
        const s=script(),r=await commande('reformuler_script_voix',{...s,demande:q('[data-souhait]').value});if(!ici())return;
        revision={reference:r.reference,source:JSON.stringify(s)};proposition=null;q('[data-variante]').hidden=true;etat('Ton IA prépare une proposition.');await actualiser();
      }
      if(action==='utiliser' && proposition){
        if(JSON.stringify(script())!==revision.source)throw new Error('Ton texte ou la répartition des voix a changé. Redemande la proposition pour ces répliques.');
        installer(proposition);revision=proposition=null;q('[data-variante]').hidden=true;etat('La version choisie est prête à partager.');
      }
      if(action==='conserver'){revision=proposition=null;q('[data-variante]').hidden=true;etat('Ton texte est prêt à partager.');}
      if(action==='inviter'){
        const s=await commande('apercu_script_voix',script());if(!ici())return;
        etat('Ouverture du studio sur le web…');
        const r=await commande('inviter_voix_off',s);if(!ici())return;
        const ids=(r.invitations??[r]).filter(i=>i.lien).map(i=>i.seance);
        await montrerLiens(ids);etat(ids.length>1?'Chaque narrateur a son propre lien.':ids.length?'Le lien est prêt à transmettre.':'Les prises ont déjà été envoyées.');await actualiser();
      }
      if(action==='lien')await montrerLiens([id]);
      if(action==='copier'){await copierTexte(b.closest('[data-carte]').querySelector('[data-lien]').value);etat('Lien copié.');}
      if(action==='fermer'){
        b.dataset.action='confirmer';b.textContent='Confirmer la fermeture';etat('Les prises encore sur le relais seront effacées.');
      }
      if(action==='confirmer'){await commande('fermer_seance_voix',{seance:id});await actualiser();etat('Lien fermé.');}
    }catch(err){etat(err.message);}
    finally{occupe=false;if(b.isConnected)b.disabled=false;}
  });
  try{
    const r=(await api('POST','/api/atelier-editorial/lire_prompteur',{})).donnees;
    if(!ici())return;
    if(r.texte){const s=await commande('apercu_script_voix');if(ici())installer(s);}
    else if(r.redaction?.etat==='en_cours'){attendRedaction=true;etat('Ton IA écrit le texte de la vidéo…');}
    await actualiser();
  }catch(e){etat(e.message);}
  const timer=setInterval(()=>{if(!ici())clearInterval(timer);else if(!occupe&&!q('[data-action="confirmer"]'))actualiser().catch(e=>etat(e.message));},4500);
}
