// Les rushs et leur lecteur restent sur le PC. Les idées enregistrées rejoignent
// le carnet commun à l'ordinateur et au téléphone.
const attendre=ms=>new Promise(ok=>setTimeout(ok,ms));
const dateCourte=j=>new Date(j+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});
const seconde=n=>Number(n.toFixed(3));
export function ouvrirHistoires({s,fenetre,esc,post,extrait,retour}){
  const {d,zone,message}=fenetre('Histoires du voyage',()=>retour(ajoute));
  d.classList.add('vg-histoires');
  const $=sel=>zone.querySelector(sel);
  const clic=(el,fn)=>{
    el.onclick=async ev=>{
      ev.preventDefault();message.textContent='';el.disabled=true;
      try{await fn();}catch(e){if(d.open)message.textContent=e.message;}finally{el.disabled=false;}
    };
  };
  let numero=0,cle=null,ajoute=false,sale=false,actif=-1,reponse=null,courant=0;
  const appel=(action,a={})=>post(s.id,'histoires',{action,cle,...a});
  const lien=(p,suffixe)=>extrait(s.id,cle,p.id,suffixe);
  let detacher=()=>{};
  const quitter=()=>{detacher();numero++;if(cle)appel('fermer').catch(()=>{});cle=null;};
  d.addEventListener('close',quitter,{once:true});
  const aConfirmer=fn=>{
    if(!sale)return fn();
    message.textContent='Ce récit a des changements en attente. ';
    const b=document.createElement('button');b.className='vg-btn';b.textContent='Continuer sans les garder';
    b.onclick=()=>{sale=false;message.textContent='';fn();};message.appendChild(b);
  };
  d.querySelector('.vg-fermer').onclick=()=>aConfirmer(()=>d.close());
  d.addEventListener('cancel',e=>{e.preventDefault();aConfirmer(()=>d.close());});
  zone.innerHTML=`<p>Parcours le dossier du carnet à travers ses journées. Cherche les détours, les coulisses, les regards des jeunes, le groupe et les petits moments, ou propose ton propre sujet.</p>
    <div class="vg-recherche">
      <label>Sujet libre<input data-theme maxlength="150" placeholder="Ex. les premiers trajets en train"></label>
      <label>Du<input data-debut type="date" value="${esc(s.jours[0]?.jour)}"></label>
      <label>Au<input data-fin type="date" value="${esc(s.jours.at(-1)?.jour)}"></label>
      <label>Durée visée (s)<input data-duree type="number" min="10" max="300" value="60"></label>
    </div>
    <div class="vg-choix-histoires">
      <label class="vg-case"><input data-inedits type="checkbox" checked>Écarter les passages déjà montés dans le carnet ou mémorisés dans cet espace</label>
      <label class="vg-case"><input data-avis type="checkbox">${s.ia==='local'?'Faire proposer d’autres récits par Gemma sur ce PC':'Confier à l’IA du carnet une sélection de descriptions et de planches, avec dates, lieux disponibles et profil, pour d’autres récits'}</label>
    </div>
    <div class="vg-ligne"><button class="vg-btn vg-principal" data-chercher>Chercher des histoires</button><button class="vg-btn" data-arreter hidden>Arrêter</button><small data-progression></small></div>
    <div data-resultats></div>`;
  async function chercher(){
    quitter();
    const id=numero;
    const bouton=$('[data-chercher]'),stop=$('[data-arreter]'),prog=$('[data-progression]');
    bouton.disabled=true;prog.textContent='Lecture des journées…';$('[data-resultats]').innerHTML='';
    try{
      const r=await appel('chercher',{theme:$('[data-theme]').value,debut:$('[data-debut]').value,fin:$('[data-fin]').value,
        duree:$('[data-duree]').valueAsNumber,avis:$('[data-avis]').checked,inedits:$('[data-inedits]').checked});
      if(!d.open||id!==numero){appel('fermer',{cle:r.cle}).catch(()=>{});return;}
      cle=r.cle;stop.hidden=false;
      while(d.open&&id===numero){
        const {progression:p,resultat}=await appel('suivre');
        if(!d.open||id!==numero)return;
        if(!resultat){prog.textContent=p.texte||p.faits+' / '+p.total+' rushs';await attendre(550);continue;}
        const {stats,histoires,avertissement}=resultat;
        prog.textContent=stats.rushs+' rushs sur '+stats.jours+' journées · '+stats.decrits+' décrits';
        reponse=histoires;
        $('[data-resultats]').innerHTML=`<p>${stats.passages} extraits disponibles · ${stats.ecartes} passages raccourcis ou écartés · ${stats.absents} fichiers à retrouver.</p>
          ${avertissement?'<p>'+esc(avertissement)+'</p>':''}
          <div class="vg-pistes">${histoires.map((h,i)=>`<button class="vg-btn" data-piste="${i}">
          <img loading="lazy" src="${esc(lien(h.plans[0],'jpg'))}" alt="">
          <span>${esc(h.titre)}<small>${h.jours.length} jours · ${h.plans.length} plans</small></span></button>`).join('')}</div>
          <div data-recit></div>`;
        for(const b of zone.querySelectorAll('[data-piste]'))b.onclick=()=>aConfirmer(()=>choisir(+b.dataset.piste));
        if(histoires.length)choisir(0);
        return;
      }
    }catch(e){if(id===numero){prog.textContent='';message.textContent=e.message;}}
    finally{if(id===numero){stop.hidden=true;bouton.disabled=false;}}
  }
  $('[data-chercher]').onclick=()=>aConfirmer(chercher);
  $('[data-arreter]').onclick=()=>{quitter();$('[data-arreter]').hidden=true;$('[data-chercher]').disabled=false;$('[data-progression]').textContent='Recherche arrêtée.';};
  function choisir(k){
    detacher();
    const h=structuredClone(reponse[k]);
    actif=k;courant=0;sale=false;message.textContent='';
    for(const b of zone.querySelectorAll('[data-piste]'))b.setAttribute('aria-pressed',String(+b.dataset.piste===k));
    $('[data-recit]').innerHTML=`<div class="vg-recit">
      <div class="vg-vision"><video controls playsinline preload="metadata"></video>
        <div class="vg-ligne"><button class="vg-btn" data-enchainer>Lire le récit</button><span data-total></span></div>
        <p data-observation></p></div>
      <div class="vg-fil">
        <small>${esc(h.auteur)} · Proposition à vérifier</small>
        <label>Titre<input maxlength="100" data-titre value="${esc(h.titre)}"></label>
        <label>Intention<textarea rows="2" data-angle maxlength="400">${esc(h.angle)}</textarea></label>
        <p>Les dates incertaines sont signalées. Les mots repérés donnent des pistes à vérifier à l’image.</p>
        <div data-plans></div><div class="vg-ligne"><select aria-label="Autre extrait" data-autres></select><button class="vg-btn" data-ajout>Ajouter l’extrait</button></div>
      </div></div>
      ${h.deja?`<p>Angle proche de « ${esc(h.deja)} ».</p>`:''}
      <label class="vg-case"><input type="checkbox" data-reprise>Accepter une anecdote déjà mémorisée si l’angle est proche</label>
      <div class="vg-ligne"><button class="vg-btn" data-garder>Ajouter aux idées</button><button class="vg-btn vg-principal" data-retenir>Retenir pour le montage</button></div>
      <small>Une idée retenue rejoint la file. Si la cadence est active, elle pourra être montée automatiquement.</small>`;
    const lecteur=$('video'),plans=h.plans;
    let suite=false,charge=0,image=0;
    detacher=()=>{
      ++charge;cancelAnimationFrame(image);suite=false;
      lecteur.onloadedmetadata=lecteur.onended=lecteur.onerror=lecteur.onplay=lecteur.onpause=null;
      lecteur.pause();lecteur.removeAttribute('src');lecteur.load();
    };
    for(const e of [$('[data-titre]'),$('[data-angle]')])e.oninput=()=>{sale=true;};
    function compter(){
      const n=new Set(plans.map(p=>p.jour)).size;
      const total=plans.reduce((s,p)=>s+p.a-p.de,0);
      $('[data-total]').textContent=n+' jours · '+plans.length+' plans · '+total.toFixed(1)+' s';
    }
    function arreter(){
      cancelAnimationFrame(image);suite=false;lecteur.pause();$('[data-enchainer]').textContent='Lire le récit';
    }
    function lire(i,lancer=false){
      if(!plans[i])return arreter();
      courant=i;const p=plans[i],tour=++charge;
      cancelAnimationFrame(image);
      lecteur.onended=lecteur.onplay=lecteur.onpause=null;
      lecteur.pause();
      const debut=Math.max(0,p.de-p.min),fin=p.a-p.min;
      function surveiller(){
        if(tour!==charge||lecteur.paused)return;
        if(lecteur.currentTime>=fin-.01){
          if(suite)suivant(tour);
          else lecteur.pause();
          return;
        }
        image=requestAnimationFrame(surveiller);
      }
      lecteur.onloadedmetadata=()=>{
        if(tour!==charge)return;
        lecteur.currentTime=debut;
        lecteur.onplay=()=>{
          if(tour!==charge)return;
          if(lecteur.currentTime<debut||lecteur.currentTime>=fin-.01)lecteur.currentTime=debut;
          cancelAnimationFrame(image);surveiller();
        };
        lecteur.onpause=()=>{if(lecteur.paused)cancelAnimationFrame(image);};
        lecteur.onended=()=>{if(lecteur.ended)suivant(tour);};
        if(lancer)lecteur.play().catch(()=>{if(tour===charge)arreter();});
      };
      lecteur.onerror=()=>{if(tour!==charge)return;arreter();message.textContent='Extrait indisponible. Relance la recherche après avoir vérifié le dossier.';};
      lecteur.src=lien(p,'mp4');lecteur.load();
      $('[data-observation]').textContent=dateCourte(p.jour)+' · '+p.nom+' — '+p.observation+(p.controle?' · Deuxième lecture « '+p.controle+' »':'');
      for(const row of zone.querySelectorAll('[data-plan]'))row.setAttribute('aria-current',String(+row.dataset.plan===i));
    }
    function suivant(tour){
      if(!suite||tour!==charge)return;
      if(courant+1<plans.length)lire(courant+1,true);else arreter();
    }
    function mettreEnOrdre(){
      arreter();compter();
      const autres=new Map(reponse.flatMap(r=>r.plans).map(p=>[p.id,p]));
      for(const p of plans)autres.delete(p.id);
      const choix=$('[data-autres]');
      choix.parentElement.hidden=!autres.size;
      choix.innerHTML=[...autres.values()].map(p=>`<option value="${esc(p.id)}">${esc(dateCourte(p.jour)+' · '+p.nom+' · '+seconde(p.de)+' s')}</option>`).join('');
      $('[data-ajout]').onclick=()=>{
        if(plans.length>=40){message.textContent='Garde jusqu’à 40 extraits.';return;}
        const p=autres.get(choix.value);
        if(p){plans.push({...p});sale=true;courant=plans.length-1;mettreEnOrdre();}
      };
      $('[data-plans]').innerHTML=plans.map((p,i)=>`<article data-plan="${i}">
        <button class="vg-vignette-recit" data-lire aria-label="Lire le plan ${i+1}"><img loading="lazy" src="${esc(lien(p,'jpg'))}" alt=""></button>
        <div><b>${i+1} · ${esc(dateCourte(p.jour))}${p.incertain?' · date à vérifier':''}</b>
          <small>${esc(p.nom)} · ${esc(p.heure||'Heure inconnue')}</small>
          <div class="vg-ligne">${['de','a'].map(b=>`<label>${b==='de'?'De':'À'} (s)
          <input type="number" step="any" min="${p.min}" max="${p.max}" value="${p[b]}" data-borne="${b}"></label>`).join('')}</div>
          <div class="vg-ligne"><button class="vg-btn" data-monter ${i?'':'disabled'}>Monter</button><button class="vg-btn" data-baisser ${i+1<plans.length?'':'disabled'}>Descendre</button>
          <button class="vg-btn" data-enlever ${plans.length<=2?'disabled':''}>Retirer</button></div></div></article>`).join('');
      for(const row of zone.querySelectorAll('[data-plan]')){
        const i=+row.dataset.plan,p=plans[i];
        row.querySelector('[data-lire]').onclick=()=>{arreter();lire(i,true);};
        for(const b of row.querySelectorAll('[data-borne]'))b.onchange=()=>{
          arreter();
          const t=b.valueAsNumber,champ=b.dataset.borne;
          if(!b.checkValidity()||!Number.isFinite(t)||(champ==='de'?p.a-t:t-p.de)<.12){
            b.value=p[champ];message.textContent='Garde au moins 0,12 s dans l’extrait de '+seconde(p.min)+' à '+seconde(p.max)+' s.';return;
          }
          p[champ]=t;sale=true;compter();lire(i);
        };
        function deplacer(j){plans.splice(i,1);if(j!==null)plans.splice(j,0,p);sale=true;courant=j??Math.min(i,plans.length-1);mettreEnOrdre();}
        row.querySelector('[data-monter]').onclick=()=>deplacer(i-1);
        row.querySelector('[data-baisser]').onclick=()=>deplacer(i+1);
        row.querySelector('[data-enlever]').onclick=()=>deplacer(null);
      }
      lire(courant);
    }
    mettreEnOrdre();
    $('[data-enchainer]').onclick=()=>{
      if(suite)return arreter();
      suite=true;$('[data-enchainer]').textContent='Arrêter le récit';lire(0,true);
    };
    for(const retenir of [true,false]){
      clic($(retenir?'[data-retenir]':'[data-garder]'),async()=>{
        arreter();
        zone.inert=true;
        try{
          await appel('ajouter',{numero:actif,retenir,titre:$('[data-titre]').value,angle:$('[data-angle]').value,
            reprise:$('[data-reprise]').checked,plans:plans.map(({id,de,a})=>({id,de,a}))});
          ajoute=true;sale=false;d.close();
        }finally{zone.inert=false;}
      });
    }
  }
  chercher();
}
