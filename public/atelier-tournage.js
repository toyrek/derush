export async function tourner(nom, contexte) {
  const {p, zone, info, el, esc, bouton, select, actions, api, commande, geste, urlMedia, actif}=contexte;
  const medias=p.medias.filter((m)=>m.type==='video' || m.type==='audio');
  if(nom==='Collecte') {
    const c=await commande('lire_collecte');
    if(!actif())return;
    zone.innerHTML='<label>Dossier synchronisé <input data-dossier placeholder="Mon Drive/Tournage" value="'+esc(c?.dossier??'')+'"></label><label>Lien du dossier sur Google Drive <input data-lien type="url" value="'+esc(c?.lien??'')+'"></label>'+bouton('associer','Associer le dossier')+(c?' '+bouton('arrivees','Voir les prises arrivées')+' '+bouton('retirer','Détacher'):'')+'<div data-arrivees></div>';
    actions.associer=async()=>{await commande('associer_collecte',{dossier:el('[data-dossier]').value,lien:el('[data-lien]').value});return tourner(nom,contexte);};
    actions.retirer=async()=>{await commande('associer_collecte',{retirer:true});return tourner(nom,contexte);};
    actions.arrivees=async()=>{
      const r=await commande('lister_prises_collecte',{rafraichir:true});if(!actif())return;
      el('[data-arrivees]').innerHTML=(c.notes??[]).map((n)=>'<p>'+esc(n.nom+' · '+n.texte)+'</p>').join('')+(r.fichiers??[]).map((m,i)=>'<label><input type="checkbox" data-prise="'+i+'">'+esc(m.nom+' · '+(m.date?.quand??m.genre))+'</label>').join('')+(r.fichiers?.length?bouton('importer','Importer les prises cochées'):esc(r.texte??'Aucune prise disponible dans le dossier synchronisé.'));
      actions.importer=async()=>{const fichiers=[...zone.querySelectorAll('[data-prise]:checked')].map((x)=>r.fichiers[Number(x.dataset.prise)].rel);
        if(!fichiers.length)throw new Error('Choisis au moins une prise.');
        await api('POST','/api/drive/importer',{fichiers});info.textContent='Import demandé pour '+fichiers.length+' prise(s).';};
    };return;
  }
  if(!medias.length){zone.textContent='Importe un rush avec du son.';return;}
  if(nom==='Voix'){
    zone.innerHTML=select('rush',medias.map((m)=>[m.id,m.nom]))+' <label>Voix attendues <input data-nombre type="number" min="1" max="8" value="2"></label> '+bouton('distinguer','Distinguer les voix')+'<label>Filtrer par nom <input data-filtre></label><div data-voix></div><audio controls data-ecouter hidden></audio>';
    const rush=el('[data-rush]'),filtre=el('[data-filtre]');
    const montrer=async()=>{const id=rush.value,nom=filtre.value.trim(),r=await commande('lire_intervenants',{media:id,nom});
      if(!actif()||id!==rush.value||nom!==filtre.value.trim())return;
      el('[data-voix]').innerHTML=r.map((v,i)=>'<div><p>'+esc(v.de.toFixed(2)+' s · '+v.texte)+'</p>'+bouton('ecouter'+i,'Écouter')+' <input aria-label="Intervenant" data-nom="'+i+'" value="'+esc(v.voix)+'"> '+bouton('nommer'+i,'Garder le nom')+'</div>').join('') || 'Aucune réplique pour cette sélection.';
      r.forEach((v,i)=>{actions['ecouter'+i]=()=>{const a=el('[data-ecouter]');a.hidden=false;a.src=urlMedia(id,'lecture')+'#t='+v.de+','+v.a;return a.play();};
        actions['nommer'+i]=async()=>{await commande('nommer_intervenant',{media:id,de:v.de,a:v.a,nom:el('[data-nom="'+i+'"]').value});await montrer();};});};
    rush.onchange=filtre.onchange=()=>montrer().catch(e=>{info.textContent=e.message;});
    actions.distinguer=async()=>{info.textContent='Écoute des voix sur cet ordinateur…';await commande('distinguer_intervenants',{media:rush.value,nombre:Number(el('[data-nombre]').value)});if(actif()){info.textContent='Vérifie les attributions à l’écoute.';await montrer();}};
    await montrer();return;
  }
  const videos=medias.filter((m)=>m.type==='video');
  if(videos.length<2){zone.textContent='Importe au moins deux caméras du même tournage, avec leur son témoin.';return;}
  zone.innerHTML='<label>Son maître '+select('maitre',videos.map((m)=>[m.id,m.nom]))+'</label>'+videos.map((m,i)=>'<label><input type="checkbox" data-angle="'+esc(m.id)+'" '+(i<2?'checked':'')+'>'+esc(m.nom)+'</label>').join('')+bouton('mesurer','Synchroniser les caméras')+'<div data-mosaique></div>';
  actions.mesurer=async()=>{
    const maitre=el('[data-maitre]').value,ids=[maitre,...[...zone.querySelectorAll('[data-angle]:checked')].map((b)=>b.dataset.angle).filter((id)=>id!==maitre)];
    const r=await commande('synchroniser_cameras',{medias:ids});if(!actif())return;
    const reference=videos.find((m)=>m.id===maitre);
    el('[data-mosaique]').innerHTML='<div class="at-angles">'+r.map((v,i)=>'<div><video data-v="'+i+'" playsinline muted preload="metadata"></video>'+bouton('angle'+i,(i+1)+' · '+v.nom)+'<label>Décalage (s) <input data-offset="'+i+'" type="number" step=".01" value="'+v.decalage+'"></label><label>Dérive (ms/min) <input data-derive="'+i+'" type="number" value="0"></label><small>'+esc(v.fiable?'Son synchronisé':'Décalage à vérifier à l’écoute')+'</small></div>').join('')+'</div><label>Instant du son maître <input data-t type="range" min="0" max="'+reference.duree+'" value="0" step="'+1/p.sortie.fps+'"></label><label>Durée à monter (s) <input type="number" data-duree value="'+reference.duree+'" min=".1" step=".01"></label><p data-coupes></p>'+bouton('jouer','Lire / pause')+' '+bouton('monter','Poser les angles au montage');
    const ecran=r.map((v,i)=>{const a=el('[data-v="'+i+'"]');a.src=urlMedia(v.media,'lecture');return a;});
    ecran[0].muted=false;
    const curseur=el('[data-t]'),coupes=new Map([[0,maitre]]);
    const angles=()=>r.map((v,i)=>({media:v.media,decalage:i?Number(el('[data-offset="'+i+'"]').value):0,derive_ms_min:i?Number(el('[data-derive="'+i+'"]').value):0}));
    // une caméra partie après le son maître, ou arrêtée avant lui, n'a pas d'image à tous les instants
    const sansImage=(a,ts)=>ts<0 || ts>=videos.find((m)=>m.id===a.media).duree;
    const caler=()=>{const t=Number(curseur.value);angles().forEach((a,i)=>{const taux=1+a.derive_ms_min/60000,ts=(t-a.decalage)*taux,v=ecran[i];
      if(!Number.isFinite(taux)||taux<.95||taux>1.05)return;
      v.style.visibility=sansImage(a,ts)?'hidden':'visible';
      v.playbackRate=taux;if(Math.abs(v.currentTime-Math.max(0,ts))>.1)v.currentTime=Math.max(0,ts);});};
    curseur.oninput=caler;ecran[0].ontimeupdate=()=>{if(!ecran[0].paused){curseur.value=ecran[0].currentTime;caler();}};
    actions.jouer=()=>{if(!ecran[0].paused){ecran.forEach(v=>v.pause());return;}return Promise.all(ecran.map(v=>v.play()));};
    const enOrdre=()=>[...coupes].sort((a,b)=>a[0]-b[0]);
    // chaque coupe se retire d'un clic, sauf la première : la prise commence toujours par une caméra
    const afficher=()=>{el('[data-coupes]').innerHTML=enOrdre().map(([t,id],i)=>{
      const texte=t.toFixed(2)+' s · '+videos.find((m)=>m.id===id).nom;
      if(!i)return esc(texte);
      actions['coupe'+i]=()=>{coupes.delete(t);afficher();};
      return bouton('coupe'+i,texte+' · retirer');
    }).join(' / ');};
    r.forEach((v,i)=>{actions['angle'+i]=()=>{
      const t=Number(curseur.value),a=angles()[i];
      if(sansImage(a,(t-a.decalage)*(1+a.derive_ms_min/60000)))throw new Error(v.nom+' n’a pas d’image à cet instant : choisis une autre caméra, ou corrige son décalage.');
      coupes.set(t,v.media);afficher();
    };});
    zone.tabIndex=0;zone.onkeydown=(e)=>{if(!actif() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const i=Number(e.key)-1;if(!r[i])return;
      e.preventDefault();try{actions['angle'+i]();}catch(err){info.textContent=err.message;}};
    el('[data-mosaique]').onchange=caler;afficher();zone.focus();
    let pose=null; // la prise qui vient d'être posée : un second clic ne doit pas en poser une deuxième copie
    actions.monter=async()=>{
      const demande={maitre,duree:Number(el('[data-duree]').value),angles:angles(),coupes:enOrdre().map(([temps,media])=>({temps,media}))};
      const dejaPosee=pose && pose.demande===JSON.stringify(demande) && pose.plans===p.montage.length;
      if(dejaPosee)throw new Error('Ces angles sont déjà posés au montage. Change une coupe ou un réglage pour les poser encore.');
      await geste('appliquer_gestes',await geste('preparer_multicam',demande));
      pose={demande:JSON.stringify(demande),plans:p.montage.length};
      info.textContent='Angles posés. Le son maître reste continu.';
    };
  };
}
