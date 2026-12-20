const $=s=>document.querySelector(s),tous=s=>document.querySelectorAll(s);
const video=$('video'),form=$('form'),avis={aime:'J’aime',decroche:'Je décroche',confus:'Pas clair',note:'Remarque'};
let code=location.hash.slice(1),temps=0,prochain=null,fin;
if(code)history.replaceState(null,'','/');
const heure=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const cle=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
function statut(texte,erreur=false){
  $('#statut').textContent=texte;$('#statut').classList.toggle('erreur',erreur);
}
function fermer(){
  video.pause();video.removeAttribute('src');video.load();
  $('#salle').hidden=$('#historique').hidden=$('#entrer').hidden=true;
  $('#accueil').hidden=false;clearInterval(fin);
}
async function appel(url,d){
  const res=await fetch(url,d?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}:{});
  if(res.status===403)fermer();
  const r=await res.json();
  if(!res.ok)throw Error(r.erreur||'Réessaie dans un instant.');
  return r;
}
function agir(b,fn){
  b.onclick=async ev=>{
    b.disabled=true;
    try{await fn(ev);}catch(e){statut(e.message||'La séance est indisponible.',true);}
    finally{b.disabled=false;}
  };
}
function relire(r){
  const liste=$('ol');
  liste.replaceChildren();$('#historique').hidden=!r.reactions.length;
  for(const a of r.reactions.slice().reverse()){
    const li=document.createElement('li'),lire=document.createElement('button'),texte=document.createElement('span'),retirer=document.createElement('button');
    lire.textContent=heure(a.temps);lire.title='Revoir cet instant';texte.textContent=a.texte||avis[a.type];
    retirer.textContent='Retirer';
    agir(lire,()=>{video.pause();video.currentTime=a.temps;video.scrollIntoView({block:'center'});});
    agir(retirer,async()=>{relire(await appel('/annuler',{id:a.id}));statut('Retour retiré.');});
    li.append(lire,texte,retirer);liste.append(li);
  }
}
async function entrer(){
  if(code){await appel('/entrer',{code});code='';}
  const r=await appel('/moi');
  $('#nom').textContent=r.nom;
  $('#fin').textContent='Fin prévue à '+new Date(r.fin).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  $('#accueil').hidden=true;$('#salle').hidden=false;
  video.src='/film';relire(r);
  statut('Un clic sur une réaction l’envoie à cet instant du film.');
  // Ne transmet ni l’instant, ni le volume, ni l’état du lecteur.
  fin=setInterval(async()=>{
    try{await appel('/moi');}
    catch{fermer();statut('Séance interrompue. Rouvre la page pour réessayer.',true);}
  },30000);
}
video.ontimeupdate=()=>{$('#horloge').textContent=heure(video.currentTime);};
video.onerror=()=>{if(video.hasAttribute('src'))statut('Film indisponible. Vérifie la connexion ou la fin de la séance.',true);};
async function envoyer(type,t,texte=''){
  if(video.readyState<1)throw Error('Attends le chargement du film.');
  const marque=JSON.stringify([type,t,texte]);
  if(prochain?.marque!==marque)prochain={marque,id:cle()};
  relire(await appel('/retour',{type,temps:t,texte,id:prochain.id}));
  prochain=null;
  statut(avis[type]+' · retour envoyé à '+heure(t)+'.');
}
for(const b of tous('[data-avis]'))agir(b,()=>envoyer(b.dataset.avis,video.currentTime));
agir($('#commenter'),()=>{
  video.pause();temps=video.currentTime;
  $('#instant').textContent=heure(temps);
  $('#commenter').hidden=true;form.hidden=false;$('#texte').focus();
});
function annuler(){form.reset();form.hidden=true;$('#commenter').hidden=false;}
agir($('#annuler'),annuler);
form.onsubmit=async ev=>{
  ev.preventDefault();
  form.inert=true;
  try{
    if(!$('#texte').value.trim())throw Error('Écris un commentaire.');
    await envoyer('note',temps,$('#texte').value.trim());annuler();
  }catch(e){statut(e.message,true);}finally{form.inert=false;}
};
if(code){$('#entrer').hidden=false;agir($('#entrer'),entrer);}
else entrer().catch(()=>statut('Ouvre le lien reçu pour rejoindre la séance.',true));
