// Une scène à l'écran, avec toutes les vignettes dans l'ordre du récit.
const idScene=()=>crypto.randomUUID();
const option=(o,valeur,texte,oui=false)=>`<option value="${o.esc(valeur)}"${oui?' selected':''}>${o.esc(texte)}</option>`;
const lecteur=()=>'<video class="real-film" controls playsinline preload="metadata"></video>';
function lireExtrait(o,v,s,lecture=false){
  v.pause();v.onloadedmetadata=null;v.ontimeupdate=null;
  if(!s)return v.removeAttribute('src');
  v.onloadedmetadata=()=>{
    v.currentTime=s.entree;
    if(lecture)v.play().catch(()=>{});
  };
  v.ontimeupdate=()=>{if(v.currentTime>=s.sortie&&!v.paused)v.pause();};
  v.onplay=()=>{if(v.currentTime>=s.sortie||v.currentTime<s.entree-.01)v.currentTime=s.entree;};
  v.muted=s.son===false;
  v.src=o.urlMedia(encodeURIComponent(s.media),'lecture');
}
export function vignette(o,s,h=50){
  const m=o.P.medias.find(x=>x.id===s.media);
  const css=m&&o.styleVignette(m,(s.entree+s.sortie)/2,h);
  return css?`<span class="real-vignette"><i style="${o.esc(css)}"></i></span>`:'';
}
export async function realisateur(o){
  const {esc,page,lire,cliquer,bouton,statut,temps,demander}=o;
  const etat=await demander('scenario-etat');
  if(!o.actif())return;
  let r=etat.scenario,k=0,modifie=false,enCours=false,proposition=null;
  const videos=etat.medias.filter(m=>m.id!==etat.reference?.id);
  const fps=o.P.sortie.fps;
  const duree=s=>Math.max(1,Math.round((s.sortie-s.entree)*fps))/fps;
  const medias=s=>videos.map(m=>option(o,m.id,m.nom+' · '+temps(m.duree),m.id===s.media)).join('');
  const cocher=oui=>oui?' checked':'';
  const debut=i=>r.scenes.slice(0,i).reduce((a,s)=>a+duree(s),0);
  o.garder(()=>modifie||enCours);
  async function sauver(action='enregistrer',plus={}){
    if(enCours)throw Error('Enregistrement en cours.');
    enCours=true;o.zone.inert=true;
    try{
      r=await demander('scenario-'+action,{revision:r?.revision??null,scenario:r,...plus});
      modifie=false;
    }finally{enCours=false;o.zone.inert=false;}
  }
  function nouveau(m){
    return {id:idScene(),media:m.id,nom:m.nom,entree:0,sortie:Math.min(4,m.duree),titre:m.nom,son:!!m.audio,voix:'',intention:'',role:'Action'};
  }
  function afficher(){
    page('Prépare le film scène par scène. Le montage et le prompteur seront créés dans une nouvelle vidéo une fois le scénario approuvé.',
      `<details class="real-fiche" ${r?'':'open'}><summary>${r?'Proposer un autre scénario':'Partir de tes images'}</summary>
       <div class="real-ligne"><label>Approche <select data-mode>
       <option value="recit">Récit et dialogues</option><option value="visuel">Plans d’illustration</option><option value="chronologique">Chronologique</option>
       ${o.duree?'<option value="timeline">Plans de la timeline</option>':''}</select></label>
       <label>Cible (s) <input data-duree type="number" value="60" min="5" max="300"></label></div>
       <label class="champ"><span>Sujet, facultatif</span><input data-sujet maxlength="180" placeholder="Le premier trajet en train" value="${esc(r?.sujet||'')}"></label>
       ${etat.reference?`<label class="real-option"><input data-direction type="checkbox" checked> Suivre la direction de « ${esc(etat.reference.nom)} »</label>`:''}
       ${etat.episodes?'<label class="real-option"><input data-inedits type="checkbox" checked> Écarter les passages déjà utilisés dans les épisodes mémorisés, sauf pour la reprise de la timeline</label>':''}
       ${etat.prompteur?'<label class="real-option"><input data-texte type="checkbox"> Reprendre les phrases déjà calées du prompteur</label>':''}
       <label class="real-option"><input data-avis type="checkbox"> Confier les descriptions, les paroles et le sujet à mon IA pour écrire les intentions et la voix off</label>
       <div class="real-ligne">${bouton('proposer','Proposer un scénario',true)}${bouton('reference','Étudier une référence')}</div>
       <div data-proposition></div></details><div data-scenes></div>`);
    cliquer('reference',()=>o.ouvrir('reference'));
    cliquer('proposer',async()=>{
      if(modifie)await sauver();
      proposition=await o.effectuer('scenario-proposer',{mode:lire('[data-mode]').value,duree:+lire('[data-duree]').value,sujet:lire('[data-sujet]').value,
        inedits:lire('[data-inedits]')?.checked,direction:lire('[data-direction]')?.checked,texte:lire('[data-texte]')?.checked,avis:lire('[data-avis]').checked},'Lecture des rushes…');
      if(!r?.scenes.length)return adopter();
      lire('[data-proposition]').innerHTML=`<p>${proposition.scenes.length} scènes. Ton scénario enregistré reste en place jusqu’à ton choix.</p>
         <div class="real-rail">${proposition.scenes.map(s=>`<div>${vignette(o,s)}<small>${esc(s.titre)}</small></div>`).join('')}</div>
         ${bouton('adopter','Remplacer le scénario par cette proposition')}`;
      cliquer('adopter',adopter);
    });
    rendre();
  }
  async function adopter(){
    const limites=proposition.limites;
    r={...proposition,revision:r?.revision??null};modifie=true;
    await sauver();k=0;afficher();
    if(limites?.length)statut(limites.join(' '));
  }
  function rendre(){
    lire('.real-film')?.pause();
    const n=r?.scenes.length??0;
    k=Math.max(0,Math.min(n-1,k));
    const s=r?.scenes[k];
    const c=lire('[data-scenes]');
    const ajouter=videos.length?`<div class="real-ligne"><select aria-label="Nouveau plan" data-ajout>${medias({})}</select>${bouton('ajouter','Ajouter une scène')}</div>`:'<p>Importe tes rushes dans Médias pour ajouter une scène.</p>';
    c.innerHTML=!s?ajouter:`<div class="real-ligne"><input aria-label="Nom de la vidéo" data-nom value="${esc(r.nom)}" maxlength="80"><b>${temps(debut(n))}</b><span>${r.scenes.filter(x=>x.validee).length} / ${n} scènes validées</span></div>
      ${r.direction?`<details><summary>Direction artistique</summary><p>${esc(r.direction)}</p></details>`:''}
      <div class="real-rail">${r.scenes.map((x,i)=>`<button data-scene="${i}" aria-current="${i===k}" title="${esc(x.titre)}">${vignette(o,x)}<b>${x.validee?'✓ ':''}${i+1} · ${temps(debut(i))}</b><small>${esc(x.role)}</small></button>`).join('')}</div>
      <article class="real-fiche" data-active="${k}">
        <div class="real-ligne"><b>Scène ${k+1} · ${temps(debut(k))} → ${temps(debut(k+1))}</b>
          <select aria-label="Rôle" data-prop="role">${etat.roles.map(x=>option(o,x,x,x===s.role)).join('')}</select>
          ${k?bouton('monter','← Avant'):''}${k<n-1?bouton('descendre','Après →'):''}${bouton('retirer','Retirer')}</div>
        <div class="real-duo"><div>
          ${lecteur()}
          <label class="champ"><span>Plan retenu</span><select data-rush>${medias(s)}</select></label>
          <div class="real-ligne">${['entree','sortie'].map((a,i)=>`<label>${i?'À':'De'} (s) <input data-prop="${a}" type="number" step=".01" min="0" value="${Number(s[a])}"></label>`).join('')}</div>
          <label class="real-option"><input type="checkbox" data-prop="son"${cocher(s.son)}> Son du rush</label>
          <label class="real-option"><input type="checkbox" data-prop="essentiel"${cocher(s.essentiel)}> Passage essentiel</label>
        </div><div>
          <label class="champ"><span>Titre du plan</span><input data-prop="titre" maxlength="160" value="${esc(s.titre)}"></label>
          <label class="champ"><span>Intention</span><textarea rows="3" maxlength="500" data-prop="intention">${esc(s.intention)}</textarea></label>
          <label class="champ"><span>Voix off, si nécessaire</span><textarea rows="4" maxlength="1500" data-prop="voix" placeholder="Laisse vide pour le son direct.">${esc(s.voix)}</textarea></label>
          <small data-debit></small>
        </div></div>
        <div class="real-ligne">${bouton('valider',s.validee?'Rouvrir la scène':'Valider la scène',!s.validee)}${bouton('sauver','Enregistrer le scénario')}</div>
      </article>
      ${ajouter}
      <div class="real-fiche"><h5>Texte complet à approuver</h5>
      ${r.scenes.map((x,i)=>x.voix?`<p><b>${temps(debut(i))}</b> · ${esc(x.voix)}</p>`:'').join('')||'<p>Film sans voix off.</p>'}
      <div class="real-ligne">${bouton('sources','Vérifier les sources')}${bouton('texte',r.texte_valide?'Rouvrir le texte':r.scenes.some(x=>x.voix)?'Approuver la voix off':'Confirmer sans voix off',!r.texte_valide)}
      ${bouton('creer','Créer la vidéo modifiable',true)}</div></div>`;
    if(videos.length)cliquer('ajouter',async()=>{
      const m=videos.find(m=>m.id===lire('[data-ajout]').value);
      r??={nom:'Mon scénario',scenes:[]};
      if(r.scenes.length>=80)throw Error('Ce scénario compte déjà 80 scènes.');
      r.scenes.push(nouveau(m));k=r.scenes.length-1;modifie=true;
      await sauver();rendre();
    });
    if(!s)return;
    const active=lire('[data-scene][aria-current=true]');
    const barre=active.parentElement;
    barre.scrollLeft=Math.max(0,active.offsetLeft-barre.offsetLeft-barre.clientWidth/2+active.offsetWidth/2);
    const v=lire('video');
    lireExtrait(o,v,s);
    function etatVoix(){
      const dureeVoix=s.voix.trim()?s.voix.trim().split(/\s+/).length/2.5:0;
      const e=lire('[data-debit]');
      e.textContent=dureeVoix?`Lecture estimée ${temps(dureeVoix)} pour ${temps(duree(s))} d’image.`:'';
      e.classList.toggle('real-reserve',dureeVoix>duree(s));
      lire('[data-real="texte"]').disabled=!r.scenes.every(x=>x.validee);
      lire('[data-real="creer"]').disabled=!r.texte_valide;
    }
    function modifier(){
      modifie=true;s.validee=r.texte_valide=false;
      lire('[data-real="valider"]').textContent='Valider la scène';
      lire('[data-real="texte"]').textContent='Approuver le texte';
      etatVoix();
    }
    etatVoix();
    lire('[data-nom]').oninput=ev=>{modifie=true;r.nom=ev.target.value;};
    for(const el of c.querySelectorAll('[data-prop]')){
      const prop=el.dataset.prop;
      el.oninput=()=>{
        s[prop]=el.type==='number'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value;
        if(prop==='son')v.muted=!s.son;
        modifier();
      };
      if(el.type==='number')el.onchange=()=>{if(Number.isFinite(s.entree))v.currentTime=s.entree;};
    }
    lire('[data-rush]').onchange=ev=>{
      const m=videos.find(m=>m.id===ev.target.value);
      Object.assign(s,{media:m.id,nom:m.nom,entree:0,sortie:Math.min(duree(s),m.duree),signature:null,son:!!m.audio,titre:m.nom});
      modifier();rendre();
    };
    for(const b of c.querySelectorAll('[data-scene]'))o.agir(b,async()=>{
      if(modifie)await sauver();
      k=+b.dataset.scene;rendre();
    });
    function deplacer(i){
      return async()=>{
        const [plan]=r.scenes.splice(k,1);
        if(i!==null){r.scenes.splice(i,0,plan);k=i;}
        modifie=true;await sauver();rendre();
      };
    }
    if(k)cliquer('monter',deplacer(k-1));
    if(k<n-1)cliquer('descendre',deplacer(k+1));
    cliquer('retirer',deplacer(null));
    cliquer('sauver',async()=>{await sauver();rendre();statut('Scénario enregistré sur cet ordinateur.');});
    cliquer('valider',async()=>{
      const valider=!s.validee;
      await sauver('valider',{id:s.id,valider});
      if(valider){
        const suite=r.scenes.findIndex((x,i)=>i>k&&!x.validee);
        if(suite>=0)k=suite;
      }
      rendre();
      if(r.scenes.every(x=>x.validee))lire('[data-real="texte"]').scrollIntoView({block:'nearest'});
    });
    cliquer('sources',async()=>{if(modifie)await sauver();o.options.sources='scenario';await o.ouvrir('sources');});
    cliquer('texte',async()=>{await sauver('texte',{valider:!r.texte_valide});rendre();});
    cliquer('creer',async()=>{
      if(modifie)await sauver();
      const {donnees}=await o.changerVideo({action:'scenario-creer',revision:r.revision,...o.donnees()});
      o.fermer();
      o.note(donnees.resultat.moments?'Vidéo créée. Ton texte approuvé est dans le prompteur.':'Vidéo créée sans voix off.');
    });
  }
  afficher();
}

export async function reactions(o){
  const {esc,page,lire,cliquer,bouton,statut,temps,demander}=o;
  let revision=(await demander('scenario-etat')).scenario?.revision;
  if(!o.actif())return;
  page('Retrouve les réactions dans les paroles, les descriptions et les événements sonores déjà analysés. Regarde et écoute chaque piste avant de la retenir.',
    `<div class="real-ligne">${bouton('chercher','Repérer les réactions',true)}${bouton('ouvrir','Voir mon scénario')}</div>
    <label class="real-option"><input data-avis type="checkbox"> Demander aussi à mon IA de relire les descriptions et répliques</label>
    <div data-resultat></div>`);
  cliquer('ouvrir',()=>o.ouvrir('scenario'));
  cliquer('chercher',async()=>{
    const r=await o.effectuer('scenario-reactions',{avis:lire('[data-avis]').checked},'Recherche des réactions…');
    lire('[data-resultat]').innerHTML=`<p>${r.bilan.examinees} vidéos examinées · ${r.total} pistes · ${r.bilan.transcriptions_manquantes} transcriptions manquantes.</p>
    ${r.total?`<div class="real-ligne"><label>Filtrer <select data-filtre><option value="">Tous les indices</option>${[...new Set(r.reactions.map(x=>x.categorie))].map(x=>option(o,x,x)).join('')}</select></label></div>
    <div class="real-duo"><div><div class="real-passages" data-liste></div></div><div>${lecteur()}<div data-choix></div></div></div>`:'<p>Pas de réaction repérée. Prépare les transcriptions et les descriptions des rushes dans Médias.</p>'}`;
    if(!r.total)return;
    const choix=s=>{
      lireExtrait(o,lire('video'),s);
      lire('[data-choix]').innerHTML=`<h5>${esc(s.categorie)} · ${temps(s.entree)} → ${temps(s.sortie)}</h5>
      <p>${esc(s.description)}</p><p>${esc(s.indice)}</p>${bouton('retenir','Garder dans mon scénario',true)}`;
      cliquer('retenir',async()=>{
        const x=await demander('scenario-retenir',{revision,extrait:s});revision=x.revision;
        statut('Passage ajouté comme scène essentielle. Valide-le dans Réalisateur.');
        lire('[data-choix]').innerHTML='<p class="real-ok">Ajouté au scénario</p>';
      });
    };
    function filtrer(){
      const categorie=lire('[data-filtre]').value;
      const selection=r.reactions.filter(s=>!categorie||categorie===s.categorie);
      const zone=lire('[data-liste]');
      zone.innerHTML=selection.map((s,i)=>`<button class="btn" data-piste="${i}">${vignette(o,s,36)}<span>${esc(s.categorie)} · ${temps(s.entree)}<br><small>${esc(s.nom)}</small></span></button>`).join('');
      for(const b of zone.querySelectorAll('button'))o.agir(b,()=>choix(selection[+b.dataset.piste]));
      choix(selection[0]);
    }
    lire('[data-filtre]').onchange=filtrer;filtrer();
  });
}
