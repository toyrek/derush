// Les mesures de la régie sont communes à la fenêtre et aux commandes MCP.
const duree = t => Math.max(0,Number(t)||0).toFixed(1).replace('.',',')+' s';
const nombre = (n,t) => `${n} ${t}${n>1?'s':''}`;
const tag = (t) => `<svg aria-hidden="true" class="ic"><use href="#i-${t}"/></svg>`;
export function controleDesVoix({f,q,ici,commande,esc,etat,script,installer,montrerPhrases,oublierProposition,caler,note,fermerFeuille,urlMedia}) {
  const cadre=q('.studio-prises'), panneau=q('[data-calage]'), infos=q('[data-diagnostic]');
  const action=n=>q('[data-action="'+n+'"]');
  let delai, tour=0, diagnostic, controle, ancienne=null, confirme=null, verrou=false, retour, son, minuteur;
  const blocs=()=>[...f.querySelectorAll('[data-phrases] fieldset')];
  const choix=()=>[...panneau.querySelectorAll('.sv-prise input:checked')].map(e=>Number(e.value));
  const remplacer=()=>!!panneau.querySelector('[data-remplacer]')?.checked;
  function arreter() {
    clearInterval(minuteur);
    if(son) {son.pause();son.removeAttribute('src');son.load();son=null;}
    for(const b of panneau.querySelectorAll('[data-action=ecouter]')) {
      b.setAttribute('aria-pressed','false');
      b.innerHTML=tag('lire');
    }
  }
  const observation=new MutationObserver(()=>{
    if(!cadre.isConnected) {clearTimeout(delai);arreter();observation.disconnect();}
  });
  observation.observe(f.parentNode,{childList:true});
  observation.observe(f,{childList:true});
  f.avantFermeture=()=>!verrou;

  function afficherBilan(r) {
    diagnostic=r;
    const s=r.script, video=r.duree_s>0, titre=s.phrases.length ? nombre(s.phrases.length,'phrase') : 'Texte à préparer';
    const alerte=s.a_relire ? `<p class="sv-alerte">${nombre(s.a_relire,'phrase')} à vérifier</p>` : '';
    infos.innerHTML=`<h4>${tag('horloge')}Repères de lecture</h4>
      <dl><div><dt>${titre}</dt><dd>${s.lecture_s ? '≈ '+duree(s.lecture_s) : '–'}</dd></div>
        <div><dt>Vidéo ouverte</dt><dd>${video ? duree(r.duree_s) : 'Vide'}</dd></div>
        ${s.fin_s!=null ? `<div><dt>Fin du texte</dt><dd>${duree(s.fin_s)}</dd></div>` : ''}
        ${r.timeline.voix ? `<div><dt>Voix en place</dt><dd>${r.timeline.voix}</dd></div>` : ''}</dl>
        ${alerte}${r.avertissements.map(t=>`<p>${esc(t)}</p>`).join('')}`;
    action('timeline').hidden=!r.timeline.phrases.length || r.timeline.phrases.length>80;
    action('restaurer').hidden=!ancienne;
    if (q('[data-phrases]').hidden) return;
    const lignes=blocs();
    for(const [i,b] of lignes.entries()) {
      const phrase=s.phrases.length===lignes.length?s.phrases[i]:null, texte=b.querySelector('[data-debit]');
      const a=phrase?.alertes || [];
      texte.classList.toggle('sv-alerte',!!a.length);
      texte.textContent=phrase ? [`≈ ${duree(phrase.lecture_s)} à lire`,
        phrase.place_s!=null ? `${duree(phrase.debut)} – ${duree(phrase.fin)}` : 'Sans repère dans le film',...a].join(' · ') :
        'Le texte sera réparti pour la lecture sur téléphone.';
    }
  }
  function mesurer() {
    clearTimeout(delai);
    const cle=++tour;
    confirme=null;
    delai=setTimeout(async()=>{
      if(!ici())return;
      try {
        const a=script(), vide=a.texte!==undefined ? !a.texte.trim() : !a.phrases.length;
        const r=await commande('diagnostic_voix_off',vide?{}:a);
        if(ici() && cle===tour)afficherBilan(r);
      } catch(e) {
        if(ici() && cle===tour){
          infos.innerHTML=`<h4>Repères de lecture</h4><p class="sv-alerte">${esc(e.message)}</p>`;
          blocs().forEach(b=>b.querySelector('[data-debit]').textContent='');
        }
      }
    },220);
  }
  f.addEventListener('input',e=>{if(e.target.closest('[data-phrases],[data-source],[data-titre]'))mesurer();});
  async function pret(s,selection=false) {
    const depart=JSON.stringify(script());
    const r=await commande('diagnostic_voix_off',s);
    if(!ici())return false;
    if(depart!==JSON.stringify(script()))throw new Error('Ton texte vient de changer. Relis-le avant de créer le lien.');
    if(!selection) afficherBilan(r);
    const problemes=r.script.phrases.some(p=>p.alertes.some(t=>t!=='Lecture rapide'));
    const repriseConnue=selection && r.script.phrases.every(p=>r.timeline.phrases.some(t=>
      p.texte===t.texte && Math.abs(p.debut-t.debut)<.05 && Math.abs(p.fin-t.fin)<.05));
    if(!problemes && (!r.ecart || repriseConnue))return true;
    const marque=JSON.stringify([depart,r.duree_s,r.timeline.phrases]);
    if(confirme===marque){confirme=null;return true;}
    confirme=marque;
    etat('Le texte ou ses repères diffèrent du montage ouvert. Relis les avertissements. Si ce choix est volontaire, clique une seconde fois sur le bouton de création.');
    f.scrollTop=0;
    return false;
  }
  function changerTexte(s,message) {
    // Conserver aussi le texte brut que la personne n'a pas encore découpé.
    if(!ancienne)ancienne={source:script(),manuscrit:q('[data-texte]').value};
    oublierProposition();installer(s);
    action('restaurer').hidden=false;
    etat(message);
    f.scrollTop=0;
  }
  function revenir() {
    const a=ancienne;
    ancienne=null;
    if(!a)return;
    oublierProposition();action('restaurer').hidden=true;
    q('[data-texte]').value=a.manuscrit;
    if(a.source.phrases)installer(a.source);
    else {q('[data-titre]').value=a.source.titre;q('[data-phrases]').replaceChildren();montrerPhrases(false);}
    etat('Ton texte de départ est revenu dans l’éditeur.');
  }
  function selection() {
    const numeros=choix();
    const remplace=remplacer();
    const choisies=controle.prises.filter(p=>numeros.includes(p.numero));
    const verifiables=choisies.filter(p=>p.alertes.every(a=>remplace && p.ancienne && a==='Voix déjà placée')).length;
    const aRemplacer=remplace?choisies.filter(p=>p.ancienne).length:0;
    for (const p of controle.prises) {
      const ligne=panneau.querySelector('[data-statut="'+p.numero+'"]');
      if(!ligne || !p.ancienne) continue;
      const alertes=p.alertes.filter(t=>t!=='Voix déjà placée');
      ligne.textContent=alertes.join(' · ') || (remplace && numeros.includes(p.numero) ? 'Remplacer sur la copie' : 'Même phrase en place');
      ligne.className=alertes.length || !remplace ? 'sv-alerte' : 'sv-ok';
    }
    action('reprise').disabled=!numeros.length;
    action('caler').disabled=!numeros.length || verifiables!==numeros.length;
    q('[data-sv-nombre]').textContent=aRemplacer ? nombre(aRemplacer,'remplacement')+' sur la copie' :
      `${verifiables} sur ${numeros.length} ${verifiables>1?'prêtes':'prête'} à placer`;
  }
  panneau.addEventListener('change',e=>{if(e.target.matches('input[type=checkbox]'))selection();});
  function afficherPrises(c) {
    controle=c;
    panneau.innerHTML=`<div class="sv-titre"><button class="btn" data-action="quitter">${tag('retour')}Retour au texte</button>
      <h4>${esc(c.titre)}</h4></div>
      <p>Écoute les phrases et coche celles que tu veux placer ou reprendre. Le calage conserve le fichier complet dans tes médias.</p>
      <div class="sv-liste">${c.prises.map(p=>`<div class="sv-prise">
        <label><input type="checkbox" value="${p.numero}" checked aria-label="Phrase ${p.numero}"><span>${String(p.numero).padStart(2,'0')}</span></label>
        <button data-action="ecouter" data-num="${p.numero}" class="btn" aria-label="Écouter la prise ${p.numero}" aria-pressed="false">${tag('lire')}</button>
        <div><b>${esc(p.texte)}</b><small>${p.narrateur?esc(p.narrateur)+' · ':''}${duree(p.duree_s)} de son${p.place_s==null?'':' · '+duree(p.place_s)+' disponibles à '+duree(p.debut)}</small></div>
        <span data-statut="${p.numero}" class="${p.alertes.length?'sv-alerte':'sv-ok'}">${p.alertes.map(esc).join(' · ')||'Prête à placer'}</span></div>`).join('')}</div>
      ${c.prises.some(p=>p.ancienne) ? '<label class="sv-remplacer"><input type="checkbox" data-remplacer>Remplacer sur la copie les phrases cochées déjà présentes au même endroit</label>' : ''}
      <div class="sv-validation"><div><b data-sv-nombre></b><small>La vidéo ouverte reste intacte.</small></div>
      <button class="btn" data-action="reprise">Reprendre le texte choisi</button>
      <button class="btn principal" data-action="caler">${tag('plus')}Caler sur une copie</button></div>`;
    panneau.hidden=false;
    cadre.classList.add('sv-controle');
    selection();f.scrollTop=0;action('quitter').focus({preventScroll:true});
  }
  function fermer() {
    arreter();
    panneau.hidden=true;
    panneau.innerHTML='';
    cadre.classList.remove('sv-controle');
    retour?.focus();
    controle=null;
  }
  function ecouter(b) {
    const actif=b.getAttribute('aria-pressed')==='true';
    arreter();
    if(actif)return;
    const p=controle.prises.find(x=>x.numero===Number(b.dataset.num));
    if(!p)return;
    const audio=son=new Audio(urlMedia(encodeURIComponent(p.media),'lecture'));
    audio.currentTime=p.entree;
    b.setAttribute('aria-pressed','true');
    b.innerHTML=tag('pause');
    audio.onended=()=>{if(audio===son)arreter();};
    audio.play().catch(()=>{if(audio===son){arreter();etat('Impossible de lire la prise. Vérifie le média du projet.');}});
    minuteur=setInterval(()=>{if(!ici() || audio.currentTime>=p.sortie)arreter();},30);
  }
  async function geste(a,id,b) {
    if(a==='inspecter') {
      retour=b;
      etat('Mesure des prises et vérification du montage…');
      const r=await commande('diagnostic_voix_off',{seance:id});
      if(ici()) {etat('');afficherPrises(r.calage);}
    } else if(a==='quitter') fermer();
    else if(a==='ecouter') ecouter(b);
    else if(a==='restaurer') revenir();
    else if(a==='timeline' && diagnostic) {
      changerTexte({titre:script().titre||'Voix off',phrases:diagnostic.timeline.phrases},
        'Vérifie les titres et les temps repris de la timeline. Tu peux revenir à ton texte de départ.');
    } else if(a==='reprise' && controle) {
      arreter();
      const r=await commande('preparer_reprise_voix',{seance:controle.seance,numeros:choix()});
      if(ici()){
        fermer();
        changerTexte(r,'Seules les phrases choisies seront proposées à l’enregistrement. La première séance reste disponible.');
      }
    } else if(a==='caler' && controle) {
      arreter();verrou=true;
      const numeros=choix();
      panneau.inert=true;
      try {
        const remplace=remplacer();
        const r=await commande('diagnostic_voix_off',{seance:controle.seance,numeros,remplacer:remplace});
        if(!ici())return true;
        const memeChoix=r.calage.prises.every(p=>{
          const avant=controle.prises.find(x=>x.numero===p.numero);
          return avant && avant.media===p.media && avant.texte===p.texte && avant.debut===p.debut &&
            avant.ancienne?.id===p.ancienne?.id && avant.ancienne?.media===p.ancienne?.media;
        });
        if(!r.calage.reference || !memeChoix) {
          etat('Le montage a changé. Contrôle les prises avant de les caler.');
          const neuf=remplace?await commande('diagnostic_voix_off',{seance:controle.seance,numeros}):r;
          if(ici())afficherPrises(neuf.calage);
          return true;
        }
        const {donnees}=await caler(r.calage.reference);
        verrou=false;
        if(cadre.isConnected)fermerFeuille();
        note(`${donnees.resultat.nom} · ${nombre(donnees.resultat.voix,'prise')} sur une copie de ta vidéo. Réécoute les raccords.`);
      } finally {verrou=false;panneau.inert=false;}
    } else return false;
    return true;
  }
  return {mesurer,pret,geste};
}
