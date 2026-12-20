// Les observations et les propositions restent distinctes, y compris après réouverture.
export async function inspiration(o){
  const {esc,page,lire,cliquer,bouton,statut,temps,demander}=o;
  const e=await demander('reference-etat');
  if(!o.actif())return;
  let r=e.reference,modifie=false;
  o.garder(()=>modifie);
  page('Mesure la cadence de montage, les couleurs et les cadrages d’une vidéo. Applique ce qui t’intéresse à tes propres images.',
    e.videos.length?`<label class="champ"><span>Fichier de référence ou vidéo du projet</span>
      <select data-modele>${e.videos.map(x=>`<option value="${esc(x.id)}"${x.id===r?.id?' selected':''}>${x.id.startsWith('R')?'Référence · ':''}${esc(x.nom)}</option>`).join('')}</select></label>
      <label class="real-option"><input data-avis type="checkbox"> Envoyer une planche de 24 images au maximum et les mesures à mon IA pour étudier le récit</label>
      ${bouton('analyser','Étudier la vidéo',true)}<div data-mesures></div>`:'<p>Ajoute une vidéo dans les références du projet ou dans Médias.</p>');
  if(!e.videos.length)return;
  cliquer('analyser',async()=>{
    if(modifie)throw Error('Enregistre ou annule les changements de direction avant une autre analyse.');
    r=await o.effectuer('reference-analyser',{id:lire('[data-modele]').value,revision:r?.revision,avis:lire('[data-avis]').checked},'Lecture de la référence…');
    afficher();
  });
  async function sauver(){
    r=await demander('reference-direction',{revision:r.revision,direction:lire('[data-direction]').value});
    modifie=false;
  }
  function afficher(){
    const c=lire('[data-mesures]');
    if(!r){c.innerHTML='';return;}
    const t=r.echelles;
    c.innerHTML=`<article class="real-fiche"><h5>${esc(r.nom)} · ${temps(r.duree)}</h5>
      <div class="real-ligne"><b>${r.plans===1?'1 plan estimé':r.plans+' plans estimés'}</b><span>Durée médiane ${temps(r.mediane)}</span></div>
      ${r.etapes.map(x=>`<p>${esc(x.role)} · ${temps(x.debut)} à ${temps(x.fin)} · ${x.plans===1?'1 plan visible':x.plans+' plans visibles'} · médiane ${temps(x.mediane)}</p>`).join('')}
      <small>Trois parties indicatives. Un plan peut traverser deux parties.</small>
      <div class="real-palette">${r.couleurs.filter(x=>/^#[0-9a-f]{6}$/.test(x)).map(x=>`<span><i style="background:${x}"></i>${x}</span>`).join('')}</div>
      <p>${Object.values(t).some(Boolean)?`Taille des visages sur ${r.echantillons} images · ${t.large} plans larges, ${t.moyen} moyens, ${t.rapproche} rapprochés, ${t.indetermine} indéterminés.`:'Cadrages non mesurés. Vérifie le moteur Vision pour les estimer.'}</p>
      ${r.avis?`<h5>Lecture du récit par l’IA</h5><p>${esc(r.avis.recit)}</p><p>${esc(r.avis.cadre)}</p>`:''}</article>
      <label class="champ"><span>Ma direction artistique</span><textarea rows="4" data-direction maxlength="1500">${esc(r.direction)}</textarea></label>
      <div class="real-ligne">${bouton('appliquer','Préparer mon scénario',true)}${bouton('sauver','Enregistrer')}${bouton('brouillon','Préparer la consigne')}${bouton('oublier','Oublier la référence')}</div>`;
    lire('[data-direction]').oninput=()=>{modifie=true;};
    cliquer('sauver',async()=>{await sauver();statut('Direction enregistrée pour cette vidéo.');});
    cliquer('appliquer',async()=>{await sauver();o.ouvrir('scenario');});
    cliquer('brouillon',async()=>{await sauver();o.fermer();o.brouillon('Avec mes propres images uniquement, suis cette direction artistique. '+r.direction);});
    cliquer('oublier',async()=>{await demander('reference-oublier',{revision:r.revision});r=null;modifie=false;afficher();});
  }
  afficher();
}

export async function sourcesRecit(o){
  const {esc,page,lire,cliquer,bouton,statut,demander}=o;
  let origine=o.options.sources||'scenario',x=await demander('sources-etat',{origine}),sale=new Set();
  if(!x.lignes.length&&origine==='scenario'){origine='voix';x=await demander('sources-etat',{origine});}
  if(!o.actif())return;
  o.garder(()=>sale.size>0);
  const contexte=()=>({origine,revision:x.revision,signature:x.signature});
  const lien=(url,libelle)=>{
    try{
      const u=new URL(url);
      if(u.protocol!=='https:'||u.port||u.username||u.password)return '';
      return `<a rel="noopener noreferrer" target="_blank" title="${esc(u.href)}" href="${esc(u.href)}">${esc(libelle||'Source')} · ${esc(u.hostname)}</a>`;
    }catch{return '';}
  };
  function ligne(l){
    return `<article class="real-fiche" data-fait="${l.numero}">
    <label class="real-option"><input data-inclure type="checkbox" ${l.indice.length&&!l.decision&&!l.recherche_le?'checked':''}>
      <span><b>${o.temps(l.debut)} · ${esc(l.indice.join(' / ')||'Autre phrase')}</b><br>${esc(l.texte)}</span></label>
    ${l.avis?`<h5>Lecture de l’IA · ${esc(l.avis)}</h5><p>${esc(l.explication)}</p>
      ${l.sources.map(s=>`<div>${lien(s.url,s.titre)} <small>${esc(s.date)}</small><p>${esc(s.justification)}</p></div>`).join('')||'<p class="real-reserve">Aucune source consultable. À vérifier.</p>'}
      ${l.proposition?`<p>Suggestion · ${esc(l.proposition)}</p>`:''}`:''}
    <details ${l.avis||l.decision?'open':''}><summary>${esc(l.decision||'Donner mon avis ou ajouter une source')}</summary>
      ${l.url?lien(l.url,'Ma source'):''}
      <label class="champ"><span>Adresse HTTPS de ma source</span><input type="url" data-url value="${esc(l.url||'')}" maxlength="1500"></label>
      <label class="champ"><span>Note ou correction à apporter</span><textarea rows="2" data-note maxlength="600">${esc(l.note||'')}</textarea></label>
      <div class="real-ligne"><select aria-label="Ma décision" data-decision>${['','vérifié','à reprendre','témoignage'].map(v=>`<option value="${v}"${l.decision===v?' selected':''}>${v||'À relire'}</option>`).join('')}</select>
      <button class="btn" data-sauver>Enregistrer ma relecture</button></div>
    </details></article>`;
  }
  function lier(c){
    const numero=+c.dataset.fait;
    for(const el of c.querySelectorAll('details input,details textarea,select'))el.oninput=()=>sale.add(numero);
    o.agir(c.querySelector('[data-sauver]'),async()=>{
      const champ=s=>c.querySelector(s).value.trim();
      x=await demander('sources-lire',{...contexte(),numero,url:champ('[data-url]'),note:champ('[data-note]'),decision:champ('[data-decision]')});
      sale.delete(numero);
      c.outerHTML=ligne(x.lignes.find(t=>t.numero===numero));
      lier(lire('[data-fait="'+numero+'"]'));
      statut('Décision enregistrée. Le texte reste intact.');
    });
  }
  function afficher(){
    page('Repère les dates, les lieux, l’histoire et les chiffres à vérifier. Lis chaque source avant de marquer une phrase comme vérifiée.',
      `<div class="real-ligne"><label>Texte <select data-origine><option value="scenario">Scénario</option><option value="voix">Prompteur</option></select></label>${bouton('scenario','Retour au scénario')}</div>
      ${x.lignes.length?`<p>Seules les phrases cochées passent à ton IA avec la recherche web, par lots de 16 maximum. Une nouvelle recherche rouvre leur relecture.</p>
      <div class="real-ligne">${bouton('chercher','Rechercher des sources sur le web',true)}${bouton('aucun','Tout décocher')}</div>
      ${x.lignes.map(ligne).join('')}`:'<p>Ajoute du texte au scénario ou au prompteur pour le relire.</p>'}`);
    cliquer('scenario',()=>o.ouvrir('scenario'));
    const choix=lire('[data-origine]');choix.value=origine;
    choix.onchange=async()=>{
      if(sale.size){choix.value=origine;return statut('Enregistre tes notes avant de changer de texte.');}
      try{x=await demander('sources-etat',{origine:choix.value});origine=x.origine;if(o.actif())afficher();}
      catch(e){statut(e.message,true);}
    };
    if(!x.lignes.length)return;
    const cases=()=>[...o.zone.querySelectorAll('[data-inclure]:checked')];
    cliquer('aucun',()=>cases().forEach(b=>b.checked=false));
    cliquer('chercher',async()=>{
      if(sale.size)throw Error('Enregistre les relectures avant de chercher.');
      const numeros=cases().map(b=>+b.closest('[data-fait]').dataset.fait);
      if(!numeros.length||numeros.length>16)throw Error('Coche entre 1 et 16 phrases.');
      o.zone.inert=true;
      try{x=await o.effectuer('sources-rechercher',{...contexte(),numeros,avis:true},'Recherche sur le web…');afficher();}
      finally{o.zone.inert=false;}
    });
    for(const c of o.zone.querySelectorAll('[data-fait]'))lier(c);
  }
  afficher();
}
