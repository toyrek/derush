'use strict';
const q=id=>document.getElementById(id);
const film=q('film'), reseau=q('reseau');
function garder(k,v) { try { sessionStorage.setItem(k,v); } catch { /* onglet privé */ } }
function lire(k) { try { return sessionStorage.getItem(k)||''; } catch { return ''; } }
const nouveau=location.hash.slice(1);
const billet=nouveau||lire('projection');
if (nouveau) {
  history.replaceState(null,'','/');
  if (nouveau!==lire('projection')) garder('retouches','');
  garder('projection',billet);
}
let cle=lire('retouches'),dernier=null,minuteur,demande=0,modeFilm=false,sourceFilm=null;
let photo='',objet=null,litImage=false,edite=false,position=0,envoi=null,ferme=false;
function horloge(s) {
  const cent=Math.max(0,Math.floor((Number(s)||0)*100));
  const deux=n=>String(n).padStart(2,'0');
  return deux(Math.floor(cent/6000))+':'+deux(Math.floor(cent/100)%60)+','+deux(cent%100);
}
async function appeler(route,corps) {
  const r=await fetch(route,{method:corps?'POST':'GET',headers:{'X-Derush-Projection':billet,'X-Derush-Retouches':cle,
    ...(corps?{'Content-Type':'application/json'}:{})},body:corps?JSON.stringify(corps):null,
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(corps?45000:15000)});
  if (!r.ok) {
    const e=await r.json().catch(()=>({}));
    throw Object.assign(new Error(e.erreur||'Lien indisponible.'),{code:r.status});
  }
  return r;
}
function interrompre(raison) {
  ferme=true;clearTimeout(minuteur);demande++;
  film.pause();film.removeAttribute('src');film.load();sourceFilm=null;
  if (objet) URL.revokeObjectURL(objet);
  objet=null;photo='';q('image').removeAttribute('src');q('image').hidden=true;
  q('studio').hidden=true;q('alerte').hidden=false;
  reseau.className='';reseau.textContent='Hors ligne';
  q('raison').textContent=raison;
}
function instant() {
  const t=modeFilm?film.currentTime:dernier?.image?.temps;
  return Number.isFinite(t)?t:null;
}
function marquer() {
  const t=instant();
  if (t==null) return;
  position=Math.floor(t*100)/100;
  q('marquer').textContent=horloge(position);
}
function choisirInstant() {
  if (modeFilm) film.pause();
  q('cibler').checked=true;edite=true;marquer();
  q('message').focus({preventScroll:true});
}
q('marquer').onclick=choisirInstant;
q('cibler').onchange=()=>{if(q('cibler').checked) choisirInstant();else edite=false;};
q('message').onfocus=()=>{if (!edite && instant()!=null) choisirInstant();};
film.ontimeupdate=()=>{if (!edite && modeFilm)marquer();};
film.onseeked=()=>{if (modeFilm && !q('message').value.trim())marquer();};
film.onerror=()=>{if (sourceFilm && !ferme) q('affichage').textContent='Vidéo indisponible. Réessaie dans un instant.';};
async function afficherImage(r) {
  if (!r.image || litImage || photo===r.image.cle || modeFilm) return;
  litImage=true;
  try {
    const image=await (await appeler('/image')).blob();
    if (ferme || modeFilm || !image.type.startsWith('image/')) return;
    if (objet) URL.revokeObjectURL(objet);
    objet=URL.createObjectURL(image);
    q('image').src=objet;q('image').hidden=false;q('attente').hidden=true;
    photo=r.image.cle;
  } catch { /* le prochain état relira une image */ }
  finally { litImage=false; }
}
function support(r,forcer=false) {
  if (modeFilm && !r.film) modeFilm=false;
  if (modeFilm && sourceFilm?.id!==r.film?.id && (forcer || !sourceFilm) && r.film) {
    sourceFilm=r.film;
    film.src=sourceFilm.src;
    film.load();
  }
  film.hidden=!modeFilm;
  if (!modeFilm) film.pause();
  q('image').hidden=modeFilm || !objet;
  q('attente').hidden=modeFilm || !!objet;
  q('basculer').hidden=!r.film || (!r.image && sourceFilm?.id===r.film.id && modeFilm);
  q('basculer').textContent=!modeFilm?'Voir le film':sourceFilm?.id!==r.film?.id?'Voir la nouvelle version':'Suivre en direct';
  q('affichage').textContent=modeFilm?'Film'+(sourceFilm?.version?' · '+sourceFilm.version:''):
    r.image?.rendu?'Image du rendu':r.image?'Timeline · '+horloge(r.image.temps):'En attente d’images';
  const date=instant()!=null;
  q('cibler').disabled=q('marquer').disabled=!date;
  if (!date) {q('cibler').checked=false;q('marquer').textContent='Sans repère';}
  else if (!edite) marquer();
  if (!modeFilm) afficherImage(r);
}
q('basculer').onclick=()=>{
  if (!dernier) return;
  modeFilm=!modeFilm||sourceFilm?.id!==dernier.film?.id;
  edite=false;q('cibler').checked=modeFilm;
  support(dernier,true);
};
function montrer(r) {
  q('studio').hidden=false;q('alerte').hidden=true;
  reseau.className='ok';reseau.textContent='PC connecté';
  q('titre').textContent=r.titre;
  const t=r.travail, i=r.importation;
  const importe=i?.etat==='import';
  const etape=importe?'Import des rushes':t?.rendu!=null?'Export en cours':t?'Montage en cours':
    i?.etat==='erreur'?'Import à vérifier':i?.etat==='quota_atteint'?'Forfait épuisé':r.film?'Film disponible':r.preparation?'Préparation des rushes':r.plans?'Montage ouvert':'Projet ouvert';
  const pc=importe?i.pct:t?.rendu??t?.pct??(r.film?100:r.preparation?.pct);
  q('mode').textContent=[t?.ia||'Suivi du montage',t?.niveau].filter(Boolean).join(' · ');
  q('etape').textContent=etape;
  q('pourcent').textContent=pc!=null?Math.round(pc)+' %':'';
  q('progression').hidden=pc==null;
  if (pc!=null) q('progression').value=pc;
  q('chiffres').textContent=[r.rushes+' rush'+(r.rushes!==1?'es':''),r.plans+' plan'+(r.plans!==1?'s':''),
    r.duree>0?horloge(r.duree):'',r.preparation?.attente?r.preparation.attente+' en attente':''].filter(Boolean).join(' · ');
  q('validite').textContent='Lien valable jusqu’à '+new Date(r.fin).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+' tant que Dérush reste ouvert.';
  q('actions').hidden=!r.retouches;q('lecture').hidden=r.retouches;
  q('deverrouiller').hidden=r.debloque;q('corriger').hidden=!r.debloque;
  q('delai').textContent=importe?'Ta consigne rejoindra le brief avant le montage.':t?.ecoute?'Le monteur peut recevoir ton message pendant son travail.':t?'Le monteur le lira à la fin de son travail actuel.':'L’envoi lance une retouche avec l’IA réglée sur ton PC.';
  if (r.film && !t && !importe && !edite && (!dernier?.film || !sourceFilm && !r.image)) {
    modeFilm=true;q('cibler').checked=true;support(r,true);
  } else support(r);
  dernier=r;
}
async function actualiser() {
  clearTimeout(minuteur);
  if (!billet || !/^[\w-]{43}$/.test(billet)) return interrompre('Ouvre le lien complet reçu dans ta conversation.');
  const n=++demande;
  try {
    const r=await (await appeler('/etat')).json();
    if (n!==demande) return;
    montrer(r);
  } catch(e) {
    if (n!==demande) return;
    reseau.className='';reseau.textContent='Reconnexion…';
    if ([403,410].includes(e.code)) return interrompre('Le lien a expiré ou le projet a changé. Demande à ton IA un nouveau lien de suivi.');
    if (!dernier) { q('alerte').hidden=false;q('raison').textContent='Connexion au PC interrompue. Nouvelle tentative en cours.'; }
  }
  if (n===demande && !ferme) minuteur=setTimeout(actualiser,document.hidden?15000:dernier?.travail||dernier?.importation?.etat==='import'?1800:3800);
}
q('deverrouiller').onsubmit=async e=>{
  e.preventDefault();
  try {
    const rep=await (await appeler('/autoriser',{code:q('code').value})).json();
    cle=rep.cle;garder('retouches',cle);
    q('code').value='';q('recu').textContent='';
    await actualiser();
  } catch(e) {q('recu').textContent=e.code?e.message:'Connexion interrompue.';}
};
q('corriger').onsubmit=async e=>{
  e.preventDefault();
  const consigne=q('message').value.trim();
  if (!consigne || q('envoyer').disabled) return;
  const texte=JSON.stringify({consigne,temps:q('cibler').checked?position:null,film:modeFilm?sourceFilm?.id:null});
  if (envoi?.texte!==texte) envoi={texte,identifiant:crypto.randomUUID()};
  q('envoyer').disabled=q('message').disabled=true;
  q('recu').textContent='Envoi en cours…';
  try {
    const rep=await (await appeler('/retouche',{...JSON.parse(texte),identifiant:envoi.identifiant})).json();
    q('recu').textContent=rep.texte;
    if (rep.accepte) {q('message').value='';edite=false;envoi=null;}
    await actualiser();
  } catch(e) {q('recu').textContent=e.code?e.message:'Réception non confirmée. Réessaie sans modifier le texte pour éviter un doublon.';}
  finally {q('envoyer').disabled=q('message').disabled=false;}
};
q('reessayer').onclick=()=>{ferme=false;actualiser();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden && !ferme)actualiser();});
window.addEventListener('online',()=>{if(!ferme)actualiser();});
actualiser();
