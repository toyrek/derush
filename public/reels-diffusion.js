// Le parcours manuel reste disponible sans compte développeur. La connexion
// directe est éphémère. Le jeton ne rejoint jamais le brouillon de l’IA.
export function panneauDiffusion(o) {
  const {esc,corps,actions,changer,dire,bouton,api,valide}=o;
  const $=s=>corps.querySelector(s);
  let legende=o.legende || '', controle=null, publie=null, incertain=false;
  const route='/api/publication/instagram-essai';
  function oublier(){
    controle=null;
    const jeton=$('#re-jeton');
    if(jeton)jeton.value='';
  }
  function dessiner(){
    actions.innerHTML=bouton('copier-legende','Copier la légende');
    corps.innerHTML=`<div class="re-montage">
      <aside><video src="${esc(o.urlVideo(o.cible.video))}" playsinline controls preload="metadata"></video>
        <p>Relis la vidéo et sa légende. Un essai est une publication. Il peut aussi être vu par un abonné via un partage.</p></aside>
      <section><h4>Publier en Reel d’essai</h4>
        <label>Légende et hashtags<textarea id="re-legende" maxlength="2200" rows="8">${esc(legende)}</textarea></label>
        <p id="re-longueur"></p>
        <b>Dans l’app Instagram</b>
        <ol><li>Crée un Reel avec ce MP4 et vérifie le compte.</li>
          <li>Colle la légende et active « Essai » sur l’écran de partage.</li>
          <li>Laisse le partage automatique à tous désactivé. Si « Essai » est absent, garde le brouillon.</li></ol>
        ${publie?`<p>Instagram a confirmé la publication sur @${esc(publie.compte)}. Référence ${esc(publie.id)}.</p>`:
          incertain?'<p>Vérifie le résultat dans Instagram avant tout nouvel envoi.</p>':
          `<details><summary>Envoi direct avec l’API Instagram professionnelle</summary>
          <p>Ce mode demande ton propre jeton Instagram Login avec les droits de base et de publication. Il est distinct de Treg. Le jeton reste en mémoire pour cet envoi. Ne saisis jamais ton mot de passe.</p>
          <label>Jeton Meta temporaire<input id="re-jeton" type="password" spellcheck="false" autocomplete="off"></label>
          <div class="re-boutons">${bouton('verifier','Vérifier le compte')}</div>
          <p>La vérification lit le compte auprès de Meta sans envoyer la vidéo. L’envoi direct transmet ensuite le MP4 et la légende à Meta, sans hébergeur intermédiaire.</p>
          <div id="re-confirmation"></div></details>`}
        </section></div>`;
    longueur();
    dire(publie?'Publication confirmée.':'Instagram uniquement · Partage à tous désactivé');
  }
  function longueur(){
    $('#re-longueur').textContent=legende.length+' / 2 200 caractères';
  }
  function modifier(champ){
    if(champ.id==='re-legende'){
      legende=champ.value;
      longueur();
    }
    if(['re-jeton','re-legende'].includes(champ.id)){
      controle=null;
      if($('#re-confirmation'))$('#re-confirmation').replaceChildren();
    }
  }
  async function agir(a){
    if(a==='copier-legende'){
      if(!legende.trim())throw Error('Écris la légende à copier.');
      await o.copierTexte(legende);
      dire('Légende copiée.');
    }
    if(!['verifier','publier-essai'].includes(a) || publie || incertain)return;
    const jeton=$('#re-jeton').value.trim();
    if(!jeton)throw Error('Utilise ton jeton Meta ou passe par l’app Instagram.');
    if(legende.length>2200)throw Error('Raccourcis la légende à 2 200 caractères.');
    const params={...changer(),mode:'essai',partage_auto:false,jeton,legende};
    if(a==='verifier'){
      controle=null;
      $('#re-confirmation').replaceChildren();
      dire('Lecture du compte Instagram…');
      const r=await api('POST',route,{...params,action:'verifier'});
      if(!valide() || legende!==params.legende || jeton!==$('#re-jeton').value.trim()) return;
      controle=r;
      $('#re-confirmation').innerHTML=`<p><b>@${esc(r.compte)}</b> · ${esc(o.cible.video)}</p>
        <label class="re-corriger"><input id="re-accord" type="checkbox">Je confirme ce compte, ce Reel d’essai et cette légende. Aucun partage automatique à tous.</label>
        ${bouton('publier-essai','Publier l’essai sur @'+esc(r.compte),true)}`;
      $('#re-confirmation').scrollIntoView({block:'nearest'});
      dire('Compte vérifié · Aucun envoi de vidéo');
      return;
    }
    if(!controle || !$('#re-accord')?.checked)throw Error('Confirme le compte et l’envoi de ce Reel d’essai.');
    const {billet,compte}=controle;
    oublier();
    $('#re-confirmation').replaceChildren();
    $('#re-legende').disabled=true;
    dire('Transfert et traitement par Instagram. Garde cette fenêtre ouverte.');
    try{
      publie=await api('POST',route,{...params,action:'publier',compte,billet,confirmer:true});
      if(valide())dessiner();
    }catch(e){
      incertain=true;
      if(valide())dessiner();
      if(e.connexionInterrompue)throw Error('Connexion interrompue. Vérifie les Reels d’essai dans Instagram avant de recommencer.');
      throw e;
    }
  }
  return {dessiner,agir,modifier,oublier};
}
