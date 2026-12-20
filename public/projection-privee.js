import {peindreTraits,traitsPropres} from './trace-revue.js';

const libelles={aime:'J’aime',decroche:'Je décroche',confus:'Pas clair',note:'Remarque'};
const heure=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
export function passagesSignales(retours,pas=5){
  const groupes=new Map();
  for(const x of retours){
    const t=Math.floor(x.temps/pas)*pas;
    if(!groupes.has(t))groupes.set(t,{t,aime:new Set(),decroche:new Set(),confus:new Set(),note:new Set()});
    const g=groupes.get(t);
    if(Object.hasOwn(libelles,x.type))g[x.type].add(x.invite);
  }
  return [...groupes.values()].sort((a,b)=>a.t-b.t);
}

export async function projectionPrivee(o){
  const {esc,page,lire,cliquer,bouton,statut,demander,etat}=o;
  if(!etat.films.length){
    page('La projection privée s’ouvre sur un MP4 terminé. Crée une vidéo pour la montrer à tes invités.',bouton('creer','Fermer et créer ma vidéo',true));
    return cliquer('creer',()=>{o.fermer();o.creation();});
  }
  let film,salle,etatFilm,invitation,delai,compteur=0,derniere='',chargement=false;
  const action=(nom,a={})=>demander('projection-'+nom,{film,salle:salle?.id,...a});
  const estIci=()=>salle?.film.revision===film.revision;
  const video=()=>lire('[data-projecteur] video');
  o.nettoyer(()=>{clearInterval(delai);compteur++;invitation=null;});
  function inviter(){
    const cadre=lire('[data-invitation]');
    cadre.innerHTML='';
    if(!invitation||!salle?.invites.some(i=>i.id===invitation.id&&!i.relie)){invitation=null;return;}
    const {nom,lien,qr}=invitation;
    cadre.innerHTML=`<div class="real-ligne real-invitation">
      <svg viewBox="0 0 ${Number(qr.taille)} ${Number(qr.taille)}" aria-label="Invitation de ${esc(nom)}"><path d="${esc(qr.d)}"/></svg>
      <div><h5>${esc(nom)}</h5><p>Une seule entrée. Partage ce lien en privé avant de créer le suivant.</p>
      <div class="real-ligne"><input readonly aria-label="Invitation" value="${esc(lien)}">${bouton('copier','Copier le lien')}</div></div></div>`;
    cliquer('copier',async()=>{
      try{await navigator.clipboard.writeText(lien);statut('Lien personnel copié.');}
      catch{cadre.querySelector('input').select();statut('Copie le lien sélectionné.');}
    });
  }
  function invites(){
    if(!salle?.prete||!estIci())return;
    const zone=lire('[data-invites]');
    zone.innerHTML=salle.invites.map((i,k)=>`<div class="real-ligne"><b>${esc(i.nom)}</b><span>${i.relie?'Lien utilisé':'En attente'}</span>
      <button class="btn petit" data-retirer="${k}">Retirer l’accès</button></div>`).join('');
    for(const b of zone.querySelectorAll('button')){
      const id=salle.invites[+b.dataset.retirer].id;
      o.agir(b,async()=>{await action('retirer',{id});await actualiser(true);});
    }
    inviter();
  }
  function partage(){
    const espace=lire('[data-partage]');
    if(!salle){
      espace.innerHTML=`<h5>Inviter à une projection privée</h5>
        <p>Un relais HTTPS temporaire de Cloudflare donne accès à ce seul MP4. Chaque lien est individuel et à usage unique. Un invité peut conserver une copie des images reçues. Retirer l’accès empêche les lectures suivantes.</p>
        <label class="real-option"><input type="checkbox" data-accord> Je confirme que je peux montrer « ${esc(film.nom)} » à mes invités.</label>
        <div class="real-ligne"><label>Durée en minutes <input type="number" min="5" max="240" value="60" data-min></label>${bouton('ouvrir','Ouvrir la projection',true)}</div>`;
      cliquer('ouvrir',async()=>{
        if(!lire('[data-accord]').checked)throw Error('Vérifie le film à partager avant d’ouvrir la projection.');
        const minutes=lire('[data-min]').valueAsNumber;
        statut('Ouverture du relais temporaire…');
        chargement=true;
        try{
          await action('ouvrir',{minutes,accord:true});
          if(o.actif())statut('Séance ouverte. Crée une invitation par personne.');
        }finally{chargement=false;await actualiser(true);}
      });
    }else{
      espace.innerHTML=`<div class="real-ligne"><b>${salle.prete?'Séance ouverte':'Ouverture en cours'} · ${esc(salle.film.nom)}</b>
       <small>Jusqu’à ${esc(new Date(salle.fin).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}))}</small>${bouton('fermer','Fermer la projection')}</div>
       ${!estIci()?'<p>Reviens au film en projection pour inviter et lire les réactions.</p>':salle.prete?`
       <p>La séance reste ouverte si tu fermes ce panneau. Un changement de projet ou de séquence la termine.</p>
       <div class="real-ligne"><input data-pseudo aria-label="Pseudo de l’invité" placeholder="Pseudo de l’invité" maxlength="36">
          ${bouton('inviter','Créer un lien personnel',true)}</div><div data-invitation></div><div data-invites></div>`:''}`;
      cliquer('fermer',async()=>{await action('fermer');invitation=null;await actualiser(true);statut('Séance terminée. Les retours restent sur ce PC.');});
      if(!salle.prete||!estIci())return;
      cliquer('inviter',async()=>{
        const nom=lire('[data-pseudo]').value;
        const r=await action('inviter',{nom});
        if(!o.actif())return;
        invitation=r;salle=r.salle;lire('[data-pseudo]').value='';invites();
      });
      invites();
    }
  }
  function viser(a){
    const v=video(),toile=lire('[data-projecteur] canvas');
    v.pause();v.currentTime=Math.max(0,Math.min(v.duration||Infinity,a.temps));
    toile.hidden=!a.dessin;
    if(a.dessin){
      toile.width=v.videoWidth||640;toile.height=v.videoHeight||360;
      peindreTraits(toile,traitsPropres(a.dessin));
      toile.dataset.instant=String(v.currentTime);
    }
    v.scrollIntoView({block:'nearest'});
  }
  function retours(){
    const r=etatFilm.reactions,notes=etatFilm.notes,n=new Set(r.map(x=>x.invite)).size;
    const groupes=passagesSignales(r);
    const zone=lire('[data-retours]');
    const tout=[...r,...notes].sort((a,b)=>a.temps-b.temps);
    zone.innerHTML=`<div class="real-ligne"><h5>Retours · ${r.length?`${r.length} ${r.length===1?'réaction':'réactions'} de ${n} ${n>1?'personnes':'personne'}`:'aucune réaction'}</h5>
      ${bouton('actualiser','Actualiser')}</div>
      ${r.length?`<p>Chaque barre compte les personnes ayant cliqué dans ces 5 secondes. Un même invité compte une fois par réaction et par passage. Aucune durée de visionnage n’est mesurée.</p>
      <div class="real-courbe">${groupes.map(g=>`<button data-instant="${g.t}" class="btn">
        <time>${heure(g.t)}</time><span>${Object.keys(libelles).filter(k=>g[k].size).map(k=>`<span class="real-avis-${k}" style="flex:${g[k].size}">${libelles[k]} · ${g[k].size}</span>`).join('')}</span>
        </button>`).join('')}</div>`:''}
      <h5>Commentaires et dessins · ${notes.length}</h5>
      <div class="real-liste-avis">${tout.map((x,k)=>`<div class="real-ligne">
        <button class="btn" data-revoir="${k}">${heure(x.temps)}${x.dessin?' · Voir le dessin':''}</button>
        <span><b>${x.type?esc(x.nom)+' · '+esc(libelles[x.type]):x.resolu?'Note traitée':'Note'}</b> ${esc(x.texte||'')}</span>
        ${x.type?'':`<button class="btn petit" data-resoudre="${k}">${x.resolu?'Rouvrir':'Résolu'}</button>`}</div>`).join('')||'<p>Les réactions des invités et les notes de ton téléphone apparaîtront ici.</p>'}</div>
      ${r.length&&!estIci()?`<details><summary>Effacer les réactions des invités</summary><p>Les notes du projet sont conservées.</p>${bouton('effacer','Confirmer la suppression des réactions')}</details>`:''}`;
    cliquer('actualiser',()=>actualiser(true));
    if(r.length&&!estIci())cliquer('effacer',async()=>{await action('effacer',{revision:etatFilm.revision});await actualiser(true);});
    for(const b of zone.querySelectorAll('[data-instant]'))o.agir(b,()=>viser({temps:+b.dataset.instant}));
    for(const b of zone.querySelectorAll('[data-revoir]'))o.agir(b,()=>viser(tout[+b.dataset.revoir]));
    for(const b of zone.querySelectorAll('[data-resoudre]')){
      const a=tout[+b.dataset.resoudre];
      o.agir(b,async()=>{await action('resoudre',{id:a.id,resolu:!a.resolu});await actualiser(true);});
    }
  }
  async function actualiser(force=false){
    if(!o.actif()||chargement)return;
    const c=++compteur;
    const r=await action('etat');
    if(!o.actif()||c!==compteur)return;
    const changement=salle?.id!==r.salle?.id||salle?.prete!==r.salle?.prete;
    const entrees=JSON.stringify(salle?.invites)!==JSON.stringify(r.salle?.invites);
    const cle=JSON.stringify([r.revision,r.notes,r.salle?.film.revision===film.revision]);
    etatFilm=r;salle=r.salle;
    if(changement||!lire('[data-partage]').firstChild)partage();
    else if(entrees)invites();
    if(force||changement||cle!==derniere)retours();
    derniere=cle;
  }
  async function ouvrir(i){
    film=etat.films[i];invitation=null;derniere='';compteur++;
    page('Choisis la version à revoir. Les dessins du téléphone et les retours des invités restent liés à cette version.',
      o.select('projection','Livraison',i)+`<div class="real-projecteur" data-projecteur>
      <video playsinline controls src="${esc(o.url(film))}"></video><canvas hidden></canvas></div>
      <div class="real-fiche" data-partage></div><div data-retours></div>`);
    const champ=lire('[data-film=projection]');
    champ.onchange=()=>ouvrir(+champ.value).catch(e=>statut(e.message,true));
    const v=video(),toile=lire('[data-projecteur] canvas');
    v.onplay=()=>{toile.hidden=true;};
    v.onseeking=()=>{if(Math.abs(Number(toile.dataset.instant)-v.currentTime)>.01)toile.hidden=true;};
    await actualiser(true);
  }
  const session=await action('session');
  if(!o.actif())return;
  await ouvrir(Math.max(0,etat.films.findIndex(x=>x.revision===session.salle?.film.revision)));
  if(o.actif())delai=setInterval(()=>{
    if(!o.actif())return clearInterval(delai);
    if(!document.hidden)actualiser().catch(e=>{clearInterval(delai);statut(e.message,true);});
  },4000);
}
