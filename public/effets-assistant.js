// Pilotage de l'atelier. Le navigateur explique les prix, le serveur applique les plafonds.
import {afficherCatalogue} from './effets-catalogue.js';
const noms={intelligent:'Intelligent',local:'Local uniquement',maximum:'Qualité maximale'};
const montant=n=>n==null?'au devis':n.toLocaleString('fr-FR',{maximumFractionDigits:6});
const unite=k=>k==='usd'?'$':'crédits';
const argent=(v,k)=>v==null?'sur devis':montant(v)+' '+(k==='credits'&&v<=1?'crédit':unite(k));
const entree={api:'API',cli:'Compte CLI',studio:'Editing Room'};
export const navigationEffets=`<nav class="fx-navigation" aria-label="Choix des effets">
  <button class="btn petit" data-assistant>Conseils</button>
  <button class="btn petit" data-catalogue>Catalogue</button>
  <button class="btn petit" data-local>Sur cet ordinateur</button>
  <button class="btn petit" data-distant>Higgsfield</button>
  <span class="hf-espace"></span><span data-mode-effets></span>
  <button class="btn petit" data-budget>Budget</button>
</nav><div class="fx-panneau" data-panneau hidden></div>`;
export function assistantEffets({f,etat,el,appel,esc,projet,actif,versLocal,versDistant,rafraichir,choix,option,cible}) {
  const contenu=el('panneau');
  let panneau='',diagnostic,travail=false,intentionPrecedente='',tentatives=1,retenus=new Map();
  const champ=nom=>contenu.querySelector('[name="'+nom+'"]');
  const statut=(texte,erreur=false)=>{
    if(!el('info-panel'))return;
    el('info-panel').textContent=texte;
    el('info-panel').classList.toggle('hf-erreur',erreur);
  };
  function naviguer(nom='') {
    panneau=nom;
    contenu.hidden=!nom;
    f.querySelector('.hf-colonnes').hidden=!!nom;
    f.querySelector('footer').hidden=!!nom;
    if(nom){contenu.scrollTop=0;f.querySelector('[data-video]').pause();}
    eclairer();
  }
  function eclairer() {
    const b=etat()?.suivi?.budget;
    if(!b)return;
    const local=choix();
    el('mode-effets').textContent=noms[b.mode];
    el('assistant').textContent='Conseils'+(diagnostic?.effets.length?' · '+diagnostic.effets.length:'');
    for(const [k,v] of Object.entries({local:!panneau&&local,distant:!panneau&&!local,assistant:panneau==='assistant',catalogue:panneau==='catalogue',budget:panneau==='budget'})) {
      el(k).setAttribute('aria-pressed',String(v));
    }
    el('budget').textContent=b.erreur?'Budget à vérifier':'Budget'+(b.usd.reste!=null?' · '+argent(b.usd.reste,'usd'):'')+
      (b.credits.reste!=null?' · '+argent(b.credits.reste,'credits'):'');
  }
  function verrou(occupe,brouillon) {
    for(const k of ['local','distant','assistant','catalogue','budget'])el(k).disabled=occupe||travail||brouillon;
    el('local').hidden=!projet;
    el('budget').hidden=!projet;
    el('distant').disabled||=etat()?.suivi?.budget.mode==='local';
    eclairer();
  }
  function fermer(){naviguer();}
  const entete=(titre,sous)=>`<div class="fx-titre"><div><h3>${titre}</h3><small>${sous}</small></div>
    <button class="btn petit" data-fin-panel>Retour à l’effet</button></div>`;
  function brancher() {
    el('fin-panel').onclick=fermer;
    contenu.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{
      const i=diagnostic.effets[Number(b.dataset.i)],k=b.dataset.option;
      fermer();
      if(k==='local')versLocal(i);else versDistant(i,i[k]);
    });
    contenu.querySelectorAll('[data-outil-local]').forEach(b=>b.onclick=()=>{fermer();versLocal({local:b.dataset.outilLocal});});
  }
  function budget() {
    const b=etat().suivi.budget;
    naviguer('budget');
    if(b.erreur) {
      contenu.innerHTML=entete('Budget à vérifier',esc(b.erreur));
      brancher();return;
    }
    const ligne=k=>{
      const v=b[k],titre=k==='usd'?'Clé API · dollars':'Compte et Editing Room · crédits';
      const saisir=(nom,label,n)=>`<label>${label}<input type="number" step=".0001" min="0" max="1000000" placeholder="Au devis" name="${nom}" value="${n===null?'':n}"></label>`;
      return `<article class="fx-carte"><h4>${titre}</h4>
        <div class="fx-champs">${saisir(k,'Plafond du projet',v.plafond)}${saisir('plan_'+k,'Par plan, essais compris',v.par_plan)}</div>
        <div class="fx-mesure"><span>Déjà engagé</span><strong>${argent(v.engage,k)}</strong></div>
        <div class="fx-jauge"><span style="width:${v.plafond?Math.min(100,v.engage*100/v.plafond):0}%"></span></div>
        <small>${argent(v.confirme,k)} confirmés · ${argent(v.en_attente,k)} en attente · ${argent(v.incertain,k)} à vérifier</small>
        <div class="fx-mesure"><span>Reste disponible dans le projet</span><strong>${v.reste===null?'Au devis':argent(v.reste,k)}</strong></div></article>`;
    };
    contenu.innerHTML=entete('Budget des effets','Toutes les vidéos et tous les espaces de ce projet sur cet ordinateur.')+`
      <div class="fx-modes">${Object.entries(noms).map(([id,titre],i)=>`<label class="fx-carte"><span><input type="radio" name="choixMode" value="${id}" ${id===b.mode?'checked':''}> ${titre}</span>
        <small>${['Essaie le local, puis compare le coût et le gain des modèles adaptés.','Aucun envoi à Higgsfield. Utilise les médias et les outils locaux.','Privilégie la haute qualité adaptée au plan. Les deux accords restent obligatoires.'][i]}</small></label>`).join('')}</div>
      <label class="fx-case"><input type="checkbox" name="suggestions" ${b.suggestions!==false?'checked':''}> Me prévenir des effets repérés dans le projet</label>
      <small>Si tu décoches, le monteur propose des effets sur demande. Les alertes sur un transfert ou un devis en cours restent actives.</small>
      <div class="fx-deux">${ligne('usd')}${ligne('credits')}</div>
      <p class="fx-avis">Laisse vide pour décider sur chaque devis. Saisis 0 pour bloquer cet accès. Le budget additionne les devis acceptés ici depuis l’activation du suivi. Ce suivi exclut les dépenses faites ailleurs et les taxes éventuelles.</p>
      <small>Pour chaque génération, tu vérifies la copie envoyée puis tu confirmes son prix. Un devis inconnu ou modifié bloque la commande. Un débit incertain reste réservé.</small>
      <div class="fx-titre"><div role="status" data-info-panel></div><button class="btn bleu" data-sauver-budget>Enregistrer pour ce projet</button></div>`;
    brancher();
    el('sauver-budget').onclick=()=>operation(async()=>{
      const limites={};
      for(const k of ['usd','credits','plan_usd','plan_credits']) {
        const c=champ(k);
        if(!c.checkValidity())throw new Error('Choisis un plafond positif ou nul avec quatre décimales au plus.');
        limites[k]=c.value===''?null:c.valueAsNumber;
      }
      const mode=contenu.querySelector('[name="choixMode"]:checked').value;
      const r=await appel('regler-effets',{revision:b.revision,mode,limites,suggestions:champ('suggestions').checked,confirmer:true});
      if(!actif())return;
      etat().suivi.budget=r;
      await rafraichir();
      if(!actif())return;
      diagnostic=etat().conseil;
      fermer();
      if(mode==='local')versLocal();else if(b.mode==='local')conseiller();
    });
  }
  async function operation(fn) {
    if(travail)return;
    travail=true;
    const boutons=[...f.querySelectorAll('.fx-navigation button,.fx-panneau button,[data-fermer]')].filter(e=>!e.disabled);
    boutons.forEach(e=>e.disabled=true);
    try {await fn();}catch(e){if(actif())statut(e.message,true);}
    finally{
      travail=false;boutons.forEach(e=>e.disabled=false);
      if(actif())verrou(false,false);
    }
  }
  function conseiller() {
    diagnostic??=etat().conseil;
    naviguer('assistant');
    const {effets,inventaire,budget:b,comparaison}=diagnostic;
    const loc=inventaire.local;
    const liste=[loc.ffmpeg&&'FFmpeg',loc.blender&&'Blender',loc.hyperframes&&'HyperFrames',loc.personne,loc.sam.pret&&'Meta SAM 2.1',loc.lama&&'LaMa',loc.relief&&'Relief',loc.rife&&'RIFE',loc.agrandissement&&'Real-ESRGAN'].filter(Boolean);
    const installes=Object.entries(inventaire.acces).map(([k,v])=>entree[k]+' · '+({verifie:'vérifié',a_verifier:'à vérifier',absent:'à connecter',indisponible:'indisponible'}[v.verification]));
    const variante=(x,k,i,nom)=>{
      const v=x[k];
      if(!v)return '';
      return `<button class="fx-variante" data-option="${k}" data-i="${i}" ${v.motif==='Plafond insuffisant'?'disabled':''}>
        <small>${nom} · ${entree[v.acces]}</small><b>${esc(v.nom)} · ${esc(v.qualite)}</b>
        <span>${v.prix===null?'Prix sur devis':'≈ '+argent(v.prix,v.unite)}${v.duree_envoi?' · '+montant(Math.round(v.duree_envoi*1000)/1000)+' s':''}</span>
        <small>Envoi · ${esc(v.envoi.join(', '))}</small>
        ${v.reste_plan!=null?'<small>Reste de ce plan · '+argent(v.reste_plan,v.unite)+'</small>':''}
        ${v.motif?'<small>'+esc(v.motif)+'</small>':''}${v.attention?'<small>'+esc(v.attention)+'</small>':''}</button>`;
    };
    const voie=x=>x.priorite==='local'?'local':b.mode==='maximum'?'qualite':'economie';
    const carte=(x,i)=>`<article class="fx-carte" data-carte-effet="${i}">
      <div class="fx-mesure">
        <label class="fx-case"><input type="checkbox" data-garder="${i}" checked> Inclure dans l’estimation</label>
        <select data-voie="${i}" aria-label="Option pour le calcul du plan ${i+1}">${option('local',x.local?'Option locale':'Prise réelle')}${x.economie?option('economie','Essai'):''}${x.qualite?option('qualite','Haute qualité'):''}</select>
      </div>
      <small>${esc(x.origine)}${x.numero?' · '+x.numero:''}${x.media?' · '+esc(x.media)+' · '+montant(x.debut)+' s → '+montant(x.debut+x.secondes)+' s':''}${x.manque?' · à tourner':''}</small>
      <h4>${esc(x.titre)}</h4><small class="fx-reco">Conseil · ${voie(x)==='local'?x.local?'Essayer sur cet ordinateur':'Chercher une prise réelle':esc(x[voie(x)].nom)}</small><p>${esc(x.pourquoi)}</p>
      ${x.alerte?`<p class="fx-avis">${esc(x.alerte)}</p>`:''}
      <div class="fx-choix">
      ${x.local&&projet?`<button class="fx-variante" data-option="local" data-i="${i}"><small>LOCAL · 0 CRÉDIT</small><b>${x.local_pret?'Essayer sur cet ordinateur':'Voir les moteurs requis'}</b><span>${esc(x.solution)}</span></button>`:`<small>${esc(x.solution)}</small>`}
      ${variante(x,'economie',i,'Essai')}${variante(x,'qualite',i,'Haute qualité')}</div>
      ${x.decouper?`<small>${esc(x.decouper)}</small>`:''}
      <small><b>Tournage</b> · ${esc(x.tournage)}<br><b>Contrôle</b> · ${esc(x.controle)}</small></article>`;
    const total=(k,nom)=>{
      const c=comparaison[k];
      return `<small>${nom} · ${argent(c.usd,'usd')} et ${argent(c.credits,'credits')}${c.sur_devis?' + '+c.sur_devis+' sur devis':''}${c.partiels?' · '+c.partiels+' partiels':''}${c.indisponibles?' · '+c.indisponibles+' indisponibles':''}${c.depassement.length?' · dépasse le budget':''}${c.groupes_en_depassement.length?' · dépasse un plafond par plan':''}</small>`;
    };
    contenu.innerHTML=entete('Préparer les effets','Brief, storyboard et montage de la vidéo active · analyse locale et gratuite.')+`
      <div class="fx-intention"><label>Décris une scène<input name="intentionEffet" type="text" maxlength="6000" placeholder="Le bureau devient une chambre. Garder le jeune et le canapé."></label>
      <button class="btn bleu" data-analyser-effets>Comparer</button></div><div role="status" data-info-panel></div>
      <small>Sur cet ordinateur · ${esc(liste.join(' · ')||'Aucun moteur détecté')}<br>${esc(installes.join('   /   '))}</small>
      ${effets.length&&b.mode!=='local'?`<div class="fx-simulation"><label>Essais par option<select name="nombreEssais">${Array.from({length:10},(_,i)=>option(String(i+1),String(i+1))).join('')}</select></label>
        <div><small>SIMULATION · AUCUN ENVOI</small><strong data-somme></strong><small data-reste-simulation></small></div></div>`:''}
      <div class="fx-cartes">${effets.length?effets.map(carte).join(''):`<div class="fx-carte"><h4>Choisir un premier effet</h4>
        <small>Aucun effet explicite trouvé dans cette vidéo. Décris la scène ou choisis un calcul local.</small><div class="fx-raccourcis">
        ${projet?etat().effetsLocaux.map(m=>`<button class="btn petit" data-outil-local="${m.id}">${esc(m.nom)}</button>`).join(''):''}</div></div>`}</div>
      ${effets.length&&b.mode!=='local'?`<div class="fx-carte"><h4>Comparaison indicative</h4>${total('economie','Essais')}${total('qualite','Haute qualité')}<small>${esc(diagnostic.indications)}</small></div>`:''}`;
    brancher();
    const actualiser=()=>{
      if(!el('somme'))return;
      tentatives=Number(champ('nombreEssais').value);
      const total={usd:0,credits:0},alertes=new Set(),cumul=new Map();
      let incomplets=0,plans=0;
      for(const [i,x] of effets.entries()) {
        const ligne=contenu.querySelector('[data-carte-effet="'+i+'"]');
        const inclure=ligne.querySelector('[data-garder]').checked;
        const cle=ligne.querySelector('[data-voie]').value;
        retenus.set(i,{inclure,cle});
        ligne.classList.toggle('fx-ecarte',!inclure);
        for(const v of ligne.querySelectorAll('[data-option]'))v.classList.toggle('fx-retenu',inclure&&v.dataset.option===cle);
        if(!inclure)continue;
        plans++;
        const o=x[cle];
        if(!o||cle==='local')continue;
        if(o.motif)alertes.add(o.motif);
        if(o.prix==null)incomplets+=tentatives;
        else {
          const prix=Math.round(o.prix*tentatives*1e6)/1e6;
          total[o.unite]+=prix;
          const groupe=x.groupe+'/'+o.unite;
          const micros=(cumul.get(groupe)??0)+Math.round(prix*1e6);
          cumul.set(groupe,micros);
          if(o.reste_plan!==null&&micros>Math.round(o.reste_plan*1e6))alertes.add('Dépasse le reste disponible pour un plan');
        }
        if(x.decouper)alertes.add('Passage à découper');
      }
      el('somme').textContent=plans+' effet'+(plans>1?'s':'')+' · '+argent(total.usd,'usd')+' et '+argent(total.credits,'credits')+
        (incomplets?' + '+incomplets+' sur devis':'');
      for(const k of ['usd','credits'])if(b[k].reste!==null&&Math.round(total[k]*1e6)>Math.round(b[k].reste*1e6))alertes.add('Dépasse le budget du projet en '+unite(k));
      el('reste-simulation').textContent=[...alertes].join(' · ')||'Choisis une carte pour préparer une seule tentative.';
      el('reste-simulation').classList.toggle('hf-erreur',!!alertes.size);
    };
    if(el('somme')) {
      champ('nombreEssais').value=String(tentatives);
      for(const [i,x] of effets.entries()) {
        const a=retenus.get(i),voieChoisie=contenu.querySelector('[data-voie="'+i+'"]');
        voieChoisie.value=a?.cle??voie(x);
        const garder=contenu.querySelector('[data-garder="'+i+'"]');
        garder.checked=a?.inclure??true;
        garder.onchange=voieChoisie.onchange=actualiser;
      }
      champ('nombreEssais').onchange=actualiser;actualiser();
    }
    champ('intentionEffet').value=intentionPrecedente;
    const analyser=()=>operation(async()=>{
      const intention=champ('intentionEffet').value;
      diagnostic=await appel('conseiller',{intention,...cible()});
      intentionPrecedente=intention;retenus.clear();
      if(!actif())return;
      conseiller();champ('intentionEffet').value=intention;
      statut(diagnostic.effets.length?'Choisis un essai à préparer. Rien n’a été envoyé.':'Aucun effet reconnu. Précise le changement voulu.');
    });
    el('analyser-effets').disabled=!projet;
    el('analyser-effets').onclick=analyser;
    champ('intentionEffet').onkeydown=ev=>{if(ev.key==='Enter'&&projet){ev.preventDefault();analyser();}};
  }
  el('catalogue').onclick=()=>{
    naviguer('catalogue');
    contenu.innerHTML=entete('Catalogue des effets','Outils locaux et modèles pris en charge par Dérush.')+'<div class="fx-cartes" data-recherche></div>';
    brancher();
    afficherCatalogue({boite:el('recherche'),etat:etat(),esc,projet,option,local:i=>{fermer();versLocal(i);},distant:(i,v)=>{fermer();versDistant(i,v);}});
  };
  el('budget').onclick=budget;
  el('assistant').onclick=conseiller;
  el('distant').onclick=()=>{fermer();versDistant();};
  el('local').onclick=()=>{fermer();versLocal();};
  return {fermer,conseiller,verrou,visible:()=>!!panneau,actualiser:()=>{diagnostic=etat().conseil;retenus.clear();intentionPrecedente='';eclairer();}};
}
