// Les commandes ne quittent pas l'espace de la vidéo ouverte.
export async function memoireMontage(o){
  const {esc,page,lire,cliquer,bouton,statut,temps,demander}=o;
  let m=await demander('memoire-etat'),sale=null;
  if(!o.actif())return;
  o.garder(()=>!!sale);
  const contexte=()=>({espace:m.espace,revision:m.revision});
  const cocher=oui=>oui?' checked':'';
  const date=d=>esc(new Date(d).toLocaleDateString('fr-FR'));
  async function changer(action,params={},info='',origine=null){
    if(sale&&sale!==origine)throw Error('Enregistre ou annule la fiche en cours.');
    m=await demander('memoire-'+action,{...contexte(),...params});
    if(!o.actif())return;
    sale=null;afficher();statut(info);
  }
  function edition(carte){
    const editeurs=carte.querySelectorAll('textarea,input');
    for(const input of editeurs)input.oninput=()=>{
      if(sale&&sale!==carte)return;
      sale=carte;
      for(const autre of o.zone.querySelectorAll('[data-fiche]'))if(autre!==carte)autre.inert=true;
      carte.querySelector('[data-annuler]')?.removeAttribute('hidden');
    };
    const annuler=carte.querySelector('[data-annuler]');
    if(annuler)o.agir(annuler,()=>{sale=null;afficher();});
  }
  const annuler='<button class="btn" data-annuler hidden>Annuler les changements</button>';
  function preference(p,i,proposee){
    const possible=m.autorise&&m.observer;
    const suffixe=(proposee?'suggestion':'choix')+i;
    const statut=proposee?p.observations+' corrections sur des éléments distincts':p.active?'Préférence acceptée':'Préférence écartée';
    return `<article class="real-fiche" data-fiche="${suffixe}">
      <h5>${esc(p.nom)}</h5><p>${esc(statut)}</p>
      ${possible?`<textarea rows="3" maxlength="400" aria-label="Préférence">${esc(p.texte)}</textarea>`:`<p>${esc(p.texte)}</p>`}
      <div class="real-ligne">
        ${possible?bouton('garder'+suffixe,proposee?'Retenir pour mes montages':p.active?'Enregistrer':'Réactiver',true):''}
        ${possible&&(proposee||p.active)?bouton('refuser'+suffixe,proposee?'Écarter':'Désactiver'):''}
        ${bouton('oublier'+suffixe,'Oublier')}${annuler}
      </div></article>`;
  }
  function lierPreference(p,i,proposee){
    const suffixe=(proposee?'suggestion':'choix')+i;
    const c=lire('[data-fiche="'+suffixe+'"]');
    edition(c);
    const choisir=oui=>changer(proposee?'choisir':'modifier',{texte:c.querySelector('textarea').value,id:p.id,type:p.type,
      accepter:oui,active:oui},oui?'Préférence active pour les prochains montages.':'Préférence écartée.',c);
    if(m.autorise&&m.observer){
      cliquer('garder'+suffixe,()=>choisir(true));
      if(proposee||p.active)cliquer('refuser'+suffixe,()=>choisir(false));
    }
    cliquer('oublier'+suffixe,()=>changer('oublier',{id:p.id,type:p.type},'Préférence et observations oubliées.',c));
  }
  function afficher(){
    const intro='Les corrections et épisodes de « '+m.nom+' » restent sur cet ordinateur. Les préférences acceptées et les résumés des épisodes peuvent guider le monteur de cet espace.';
    if(m.espace==='neutre')return page('L’espace « Personne » ne reçoit et ne conserve aucune préférence ni aucun épisode.','');
    const propositions=m.pistes.filter(x=>x.observations>=2);
    const unitaire=m.pistes.filter(x=>x.observations<2);
    const nom=o.P.sequences?.find(x=>x.id===o.v)?.nom;
    const titre=[o.P.titre,nom].filter(Boolean).join(' · ');
    const souvenir=m.autorise&&m.suivre;
    page(intro,
      `<div class="real-fiche" data-fiche="options">
        ${m.autorise?`<label class="real-option"><input data-observer type="checkbox"${cocher(m.observer)}> Me proposer mes habitudes après deux corrections similaires</label>
        <p>Les gestes sont comptés par élément. Seuls tes choix confirmés deviennent des préférences.</p>
        <label class="real-option"><input data-suivre type="checkbox"${cocher(m.suivre)}> Mémoriser les vlogs que je valide et éviter les répétitions</label>
        <p>Dérush retient leur titre, leur angle et les intervalles utilisés. Les fichiers sont reconnus par des échantillons, même après renommage.</p>
        <div class="real-ligne">${bouton('options','Enregistrer les choix',true)}${annuler}</div>
        <small>Décocher suspend la collecte et l’utilisation. Tu peux aussi tout oublier au bas de cette page.</small>`:
        '<p>L’apprentissage est suspendu pour cet espace. Tu peux le réactiver dans Mes espaces.</p>'}
      </div>
      <h5>Mes habitudes de montage</h5>
      ${!propositions.length&&!m.preferences.length?'<p>Aucune préférence pour le moment.</p>':''}
      ${propositions.map((p,i)=>preference(p,i,true)).join('')}
      ${m.preferences.map((p,i)=>preference(p,i,false)).join('')}
      ${unitaire.map((x,i)=>`<div class="real-ligne"><span>${esc(x.nom)} · 1 observation</span>${bouton('retirer'+i,'Oublier')}</div>`).join('')}
      <div class="real-trait"></div>
      <h5>Mes épisodes · ${m.episodes.length}</h5>
      ${souvenir?`<div class="real-fiche" data-fiche="video">
        <label class="champ"><span>Vidéo ouverte</span><input data-titre maxlength="150" value="${esc(titre.slice(0,150))}"></label>
        <label class="champ"><span>Anecdote ou angle du récit</span><textarea rows="3" data-recit maxlength="700" placeholder="Le train manqué à la gare d’Osaka, raconté par le groupe"></textarea></label>
        <div class="real-ligne">${bouton('comparer','Repérer les reprises')}${bouton('episode','Mémoriser cette vidéo',true)}${annuler}</div>
        <div data-reprises></div></div>`:''}
      ${m.episodes.map((v,i)=>`<details class="real-fiche" data-fiche="episode${i}"><summary>${esc(v.titre)} · ${date(v.le)}</summary>
        <p>${esc(v.origine)} · ${v.plans} extrait${v.plans>1?'s':''}</p>
        <textarea rows="3" aria-label="Anecdote" maxlength="700" ${souvenir?'':'readonly'}>${esc(v.anecdote)}</textarea>
        <div class="real-ligne">${souvenir?bouton('corriger'+i,'Enregistrer'):''}${bouton('effacer'+i,'Oublier cet épisode')}${annuler}</div></details>`).join('')}
      <details class="real-fiche"><summary>Effacer cette mémoire</summary>
      <p>Les préférences de montage, les observations et les épisodes mémorisés dans cet espace seront effacés. Les vidéos et les carnets d’origine resteront en place.</p>
      <label class="real-option"><input type="checkbox" data-accord> Oublier les choix et les épisodes de « ${esc(m.nom)} »</label>
      ${bouton('vider','Effacer et désactiver')}</details>`);
    if(m.autorise){
      const c=lire('[data-fiche="options"]');edition(c);
      cliquer('options',()=>changer('options',{observer:lire('[data-observer]').checked,suivre:lire('[data-suivre]').checked},'Choix enregistrés pour « '+m.nom+' ».',c));
    }
    propositions.forEach((p,i)=>lierPreference(p,i,true));
    m.preferences.forEach((p,i)=>lierPreference(p,i,false));
    unitaire.forEach((p,i)=>cliquer('retirer'+i,()=>changer('oublier',{type:p.type},'Observation oubliée.')));
    if(souvenir){
      const c=lire('[data-fiche="video"]');edition(c);
      const video=()=>({titre:lire('[data-titre]').value,anecdote:lire('[data-recit]').value});
      cliquer('episode',()=>changer('episode',video(),'Version actuelle de la vidéo mémorisée.',c));
      cliquer('comparer',async()=>{
        const x=await demander('memoire-verifier',{...contexte(),...video()});
        lire('[data-reprises]').innerHTML=`<h5>${x.total} reprise${x.total>1?'s':''} d’image</h5>
          ${x.reprises.map(p=>`<p>${esc(p.plan)} · ${temps(p.de)} à ${temps(p.a)} dans le rush · ${esc(p.titre)}</p>`).join('')}
          <p>${x.recit?'Anecdote proche de « '+esc(x.recit.titre)+' ». Compare les deux récits.':'Pas de récit proche repéré dans les résumés.'}</p>`;
      });
    }
    m.episodes.forEach((v,i)=>{
      const c=lire('[data-fiche="episode'+i+'"]');edition(c);
      if(souvenir)cliquer('corriger'+i,()=>changer('anecdote',{id:v.id,anecdote:c.querySelector('textarea').value},'Anecdote modifiée.',c));
      cliquer('effacer'+i,()=>changer('retirer',{id:v.id},'Épisode oublié.',c));
    });
    cliquer('vider',()=>changer('effacer',{confirme:lire('[data-accord]').checked},'Cette mémoire a été effacée et désactivée.'));
  }
  afficher();
}
