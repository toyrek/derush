// Le lien de téléchargement reste distinct de la page publique à citer.
export function panneauExtraits(o,c){
  const {P,lire,esc,cliquer,bouton,agir,statut,effectuer,actif}=o;
  const {etat,params,onglet,lien,temps,duree,b,champ,toucher,estSale}=c;
  const zone=onglet('sources');
  const videos=P.medias.filter(m=>m.type==='video'&&!m.credit_video&&/^M\d+$/.test(m.id));
  const k=nom=>zone.querySelector('[data-vl="'+nom+'"]');
  zone.innerHTML=`
    <h5>Illustrer un passage</h5>
    <p>Pour une illustration, importe une copie que tu peux utiliser. Le crédit n’accorde aucun droit et ne garantit pas l’absence de blocage. Vérifie la licence et les conditions du site.</p>
    <div class="vl-recherche">
      <input data-commons maxlength="140" placeholder="Lieu ou sujet public à chercher" aria-label="Recherche publique sur Wikimedia Commons">
      ${bouton('chercher-commons','Chercher sur Wikimedia Commons')}
    </div>
    <div data-resultats-commons></div>
    <div class="vl-edition">
      <label class="champ"><span>Vidéo source</span>
        <select data-media><option value="">Télécharger une vidéo publique</option>${videos.map(m=>`<option value="${esc(m.id)}">${esc(m.nom)} · ${temps(m.duree)}</option>`).join('')}</select>
      </label>
      <div data-lien-extrait>${champ('lien','Lien de téléchargement ou de la vidéo','',700,'https://…')}
      <p><small>YouTube, Vimeo, Dailymotion, Instagram, TikTok ou fichier direct de Wikimedia, Pexels, Pixabay ou NASA. 500 Mo maximum. Certains sites nécessitent l’installation de yt-dlp au premier téléchargement. Aucun cookie de compte.</small></p></div>
      <div class="real-duo">${champ('titre','Titre de la source','',160)}${champ('auteur','Auteur ou organisme','',100)}</div>
      <div class="real-duo">${champ('url','Page à citer dans la description','',700,'https://…')}${champ('licence','Licence et conditions éventuelles','',160,'Ex. CC BY 4.0 et son lien')}</div>
      <div class="real-ligne">${bouton('ajouter-credit','Citer dans la description sans extrait')}</div>
      <div class="vl-decoupe">
        ${champ('debut','Début source','00:00',16)}${champ('fin','Fin source','00:05',16)}
        ${champ('contexte','Quel propos illustre cet extrait ?','',600,'Ex. le flux de piétons au carrefour')}
      </div>
      <div class="real-ligne">
        <label><input type="checkbox" data-muet>Couper le son de l’extrait</label><span class="espace"></span>
        ${bouton('extraire-film','Créer l’extrait crédité',true)}
      </div>
      <small>Temps en secondes ou heures:minutes:secondes. L’extrait sera ajouté aux médias avec son crédit en bas de l’image. L’original est conservé.</small>
    </div>
    <div data-dernier-extrait></div>
    <h5>Sources jointes à la description</h5>
    <p>Toutes les références ajoutées ici seront citées. Pour les extraits, Dérush reprend les crédits des médias identifiés dans le montage livré.</p>
    <div data-sources-film></div>
    <div data-suggestions></div>
    <div data-extraits-film></div>`;
  const media=zone.querySelector('[data-media]');
  media.onchange=()=>{
    zone.querySelector('[data-lien-extrait]').hidden=!!media.value;
    const m=videos.find(m=>m.id===media.value);
    if(m){
      if(!k('titre').value)k('titre').value=m.nom.replace(/\.[^.]+$/,'').slice(0,160);
      k('fin').value=String(Math.min(m.duree,5));
    }
  };
  k('lien').onchange=()=>{
    if(!k('url').value)k('url').value=k('lien').value;
  };
  const page=()=>({titre:k('titre').value.trim(),auteur:k('auteur').value.trim(),url:k('url').value.trim()||(!media.value?k('lien').value.trim():''),licence:k('licence').value.trim()});
  function remplir(x){
    media.value='';media.onchange();
    for(const nom of ['titre','auteur','url','licence'])k(nom).value=x[nom]??'';
    k('lien').value=x.fichier??'';
    k('debut').value='00:00';k('fin').value=String(Math.min(x.duree??5,5));
    k('titre').focus();k('titre').scrollIntoView({block:'center'});
  }
  cliquer('chercher-commons',async()=>{
    const r=await effectuer('longue-commons',{...params(),web:true,sujet:lire('[data-commons]').value,annulable:true},'Recherche sur Wikimedia Commons…');
    if(!actif())return;
    const z=lire('[data-resultats-commons]');
    z.innerHTML=r.resultats.map((x,i)=>`<article class="vl-resultat"><div>${lien(x.url,x.titre)}
      <small>${esc(x.auteur)} · ${temps(x.duree)} · ${Math.ceil(x.taille/1048576)} Mo · ${esc(x.licence||'Licence à vérifier')}</small></div>
      ${b('prendre-'+i,'Utiliser la fiche')}</article>`).join('')||'<p>Aucun fichier compatible dans les premiers résultats. Essaie un terme plus précis.</p>';
    r.resultats.forEach((x,i)=>cliquer('prendre-'+i,()=>{remplir(x);statut('Vérifie l’auteur et la licence sur la page source avant utilisation.');}));
  });
  function sources(){
    const liste=etat.script.sources;
    lire('[data-sources-film]').innerHTML=liste.map((x,i)=>`<article class="vl-resultat"><div>${lien(x.url,x.titre)}
      <small>${esc(x.auteur)} · ${esc(x.licence||'Conditions à vérifier')}</small></div>
      ${b('modifier-source-'+i,'Modifier')}${b('retirer-source-'+i,'Retirer')}</article>`).join('')||'<p>Aucune référence ajoutée manuellement.</p>';
    liste.forEach((x,i)=>{
      cliquer('retirer-source-'+i,()=>{liste.splice(i,1);toucher();sources();});
      cliquer('modifier-source-'+i,()=>{remplir(x);statut('Le même lien mettra à jour cette source.');});
    });
    const suggestions=etat.suggestions.filter(x=>!liste.some(s=>s.url===x.url));
    lire('[data-suggestions]').innerHTML=suggestions.length?`<h5>Références relues dans Sources du récit</h5>${suggestions.map((x,i)=>`<div class="vl-resultat">${lien(x.url,x.titre)}${b('suggerer-'+i,'Compléter et citer')}</div>`).join('')}`:'';
    suggestions.forEach((x,i)=>cliquer('suggerer-'+i,()=>remplir(x)));
    lire('[data-extraits-film]').innerHTML=etat.extraits.length?`<h5>Extraits dans les médias</h5>${etat.extraits.map((x,i)=>`<article class="vl-resultat"><div>${esc(x.media)} · ${lien(x.source.url,x.source.titre)}
      <small>${esc(x.source.auteur)} · ${esc(x.contexte)}</small></div>${b('revoir-'+i,'Revoir')}</article>`).join('')}`:'';
    etat.extraits.forEach((x,i)=>cliquer('revoir-'+i,()=>revoir(x)));
  }
  cliquer('ajouter-credit',()=>{
    const x=page();
    if(!x.auteur||!x.titre||!lien(x.url,x.titre))throw Error('Ajoute un auteur, un titre et le lien public HTTPS de la source.');
    const liste=etat.script.sources;
    const i=liste.findIndex(y=>y.url===x.url);
    if(i===-1)liste.push(x);else liste[i]=x;
    toucher();sources();
    statut('Source ajoutée à la description. Enregistre le script pour la garder.');
  });
  function revoir(x){
    if(!/^M\d+$/.test(x.media))return;
    const z=lire('[data-dernier-extrait]');
    z.innerHTML=`<div class="vl-avis"><h5>${esc(x.media)} · ${esc(x.source.titre)}</h5>
      <video class="real-film" controls playsinline preload="metadata" src="${esc(o.urlMedia(x.media,'lecture'))}"></video>
      <div class="real-ligne">${lien(x.source.url,x.source.auteur)}<span class="espace"></span>
      ${bouton('poser-extrait',o.duree?'Poser par-dessus au curseur':'Poser dans le montage')}</div>
      ${o.duree?`<small>Au curseur · ${temps(o.lecture)}. Le son de la superposition sera coupé. Tu peux le régler dans le montage.</small>`:''}</div>`;
    cliquer('poser-extrait',()=>{
      if(estSale())throw Error('Termine la relecture et enregistre ton script avant de revenir au montage.');
      if(o.duree&&o.lecture>=o.duree)throw Error('Place le curseur avant la fin du film.');
      o.fermer();o.poserExtrait(x.media,!!o.duree);
    });
    z.scrollIntoView({block:'nearest'});
  }
  cliquer('extraire-film',async()=>{
    const contexte=k('contexte').value.trim(),debut=duree(k('debut').value),fin=duree(k('fin').value);
    if(!(Number.isFinite(debut)&&Number.isFinite(fin)&&fin>debut))throw Error('Vérifie les temps de début et de fin.');
    const r=await effectuer('longue-extrait',{...params(),source:page(),lien:media.value?'':k('lien').value.trim(),media:media.value,
      contexte,debut,fin,muet:lire('[data-muet]').checked,annulable:true},'Création de l’extrait crédité…');
    if(!actif())return;
    const x={media:r.id,source:r.source,contexte};
    etat.extraits.push(x);sources();revoir(x);
    await o.rafraichirMedias();
    if(actif())statut('Extrait ajouté aux médias. Vérifie son cadrage et la lisibilité du crédit.');
  });
  return {sources};
}
