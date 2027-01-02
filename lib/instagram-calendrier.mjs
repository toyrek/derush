// Connexion REST du calendrier. Ni appel d’IA ni accès aux outils MCP.
// Les paramètres d’audience font partie du conteneur, jamais du dernier geste.
const racine='https://treg.to/call/instagram/';
const nombre=s=>typeof s==='string' && /^\d{6,32}$/.test(s);
export const modesReel=['essai','classique'];
export class ErreurCalendrier extends Error {}
export function exiger(ok,phrase='Le calendrier a changé. Rouvre-le pour vérifier les publications.') {
  if(!ok)throw new ErreurCalendrier(phrase);
}
export const messageCalendrier=e=>e instanceof ErreurCalendrier?e.message:'Impossible de terminer cette opération. Vérifie les fichiers et la connexion dans le calendrier.';
export function verifierCle(cle){
  exiger(typeof cle==='string'&&/^[a-zA-Z0-9_.:~+/=-]{16,600}$/.test(cle)&&!/^https?:/i.test(cle),
    'Colle la clé Treg complète. Ne donne jamais ton mot de passe Instagram.');
  return cle;
}
const texte=s=>String(s??'').normalize('NFC').replaceAll('@','').replace(/\s+/g,' ').trim();
const refus='Instagram ou Treg a refusé la demande. Vérifie la connexion et les droits de publication. Aucun autre mode ne sera essayé.';
const lien=s=>typeof s==='string'&&/^https:\/\/www\.instagram\.com\/reel\/[A-Za-z0-9_-]+\/?$/.test(s);
const limite='Vérifie la limite quotidienne des publications de ce compte dans Instagram.';

export function connexionInstagram(cle,{requete=fetch}={}){
  verifierCle(cle);
  // Aucune adresse de fournisseur ne vient du client ni du fichier de projet.
  async function appeler(chemin,question={},corps=null){
    exiger(/^(?:me|\d{6,32})(?:\/(?:media|media_publish|content_publishing_limit))?$/.test(chemin));
    const u=new URL(racine+chemin);
    u.search=new URLSearchParams(question).toString();
    let r,j;
    try{
      r=await requete(u.href,{method:corps?'POST':'GET',headers:{'X-Treg-Token':cle,Accept:'application/json',
        ...(corps?{'Content-Type':'application/json'}:{})},...(corps?{body:JSON.stringify(corps)}:{}),
        redirect:'error',signal:AbortSignal.timeout(30000)});
      if(r.ok)j=await r.json();
    }catch{throw new ErreurCalendrier('Treg ne répond pas. Vérifie Internet et la connexion du calendrier.');}
    exiger(r.status!==401 && r.status!==403,'La clé Treg ne permet pas cet accès à Instagram. Vérifie le compte et ses droits.');
    exiger(r.status!==429,'Le nombre de demandes autorisées est atteint. Vérifie les limites du compte.');
    exiger(r.ok&&j&&typeof j==='object'&&!j.error,refus);
    return j;
  }
  async function profil(){
    const brut=await appeler('me',{fields:'user_id,username,account_type'});
    const t=Array.isArray(brut.data)&&brut.data.length===1?brut.data[0]:brut;
    exiger(nombre(t?.user_id)&&typeof t.username==='string'&&/^[\w.]{1,30}$/.test(t.username)
      &&['BUSINESS','MEDIA_CREATOR','CREATOR'].includes(t.account_type),
      'Ce compte professionnel Instagram n’a pas pu être identifié.');
    return {id:t.user_id,nom:t.username};
  }
  async function quota(id){
    exiger(nombre(id));
    const j=await appeler(id+'/content_publishing_limit',{fields:'quota_usage,config'});
    const t=j?.data?.[0],n=t?.quota_usage,max=t?.config?.quota_total;
    exiger(Number.isSafeInteger(n)&&n>=0,refus);
    exiger(max==null||(Number.isSafeInteger(max)&&max>n),limite);
    return {utilise:n,limite:max??null};
  }
  async function confirmerCompte(c){
    const p=await profil();
    exiger(c?.id===p.id&&c?.nom===p.nom,'Le compte Instagram a changé. Vérifie-le avant de reprogrammer.');
    await quota(c.id);
  }
  async function verifierAbsence(fiche,instant){
    const {compte,legende}=fiche;
    await confirmerCompte(compte);
    const depuis=instant-24*3600000;
    const j=await appeler(compte.id+'/media',{fields:'id,caption,media_product_type,timestamp',since:String(Math.floor(depuis/1000)),limit:'100'});
    exiger(Array.isArray(j.data),refus);
    exiger(!j.data.some(x=>x.media_product_type==='REELS'&&!(Date.parse(x.timestamp)<depuis)&&
      texte(legende)&&texte(x.caption)===texte(legende)),
      'Un Reel reprend déjà cette légende depuis moins de 24 h. Vérifie les doublons sur Instagram.');
  }
  async function preparer(fiche,acces){
    const {compte,legende,mode}=fiche;
    exiger(nombre(compte?.id)&&modesReel.includes(mode)&&typeof legende==='string'&&legende.length<=2200);
    const essai=mode==='essai';
    const j=await appeler(compte.id+'/media',{},{
      media_type:'REELS',video_url:acces.video,caption:legende,
      ...(acces.couverture?{cover_url:acces.couverture}:{}),
      share_to_feed:!essai,...(essai?{trial_params:{graduation_strategy:'MANUAL'}}:{})
    });
    exiger(nombre(j.id),refus);
    return j.id;
  }
  async function etat(id){
    exiger(nombre(id));
    const j=await appeler(id,{fields:'status_code'});
    exiger(j.id===id&&typeof j.status_code==='string',refus);
    return j.status_code;
  }
  async function publier(fiche){
    exiger(nombre(fiche.compte?.id)&&nombre(fiche.conteneur)&&modesReel.includes(fiche.mode));
    // Un seul appel. En cas de coupure, la réponse perdue peut cacher un succès.
    const j=await appeler(fiche.compte.id+'/media_publish',{},{creation_id:fiche.conteneur});
    exiger(nombre(j.id),refus);
    return j.id;
  }
  async function recu(fiche){
    exiger(nombre(fiche.media));
    const j=await appeler(fiche.media,{fields:'id,username,media_type,media_product_type,permalink,caption,is_shared_to_feed,timestamp'});
    exiger(j.id===fiche.media&&j.username===fiche.compte.nom&&j.media_product_type==='REELS'&&j.media_type==='VIDEO'
      &&lien(j.permalink)&&Number.isFinite(Date.parse(j.timestamp))&&texte(j.caption)===texte(fiche.legende)
      &&(fiche.mode!=='essai'||j.is_shared_to_feed===false),
      'La publication est à vérifier dans Instagram. Aucun second envoi.');
    return {lien:j.permalink,publie_le:new Date(j.timestamp).toISOString(),fil:j.is_shared_to_feed??null};
  }
  return {profil,quota,confirmerCompte,verifierAbsence,preparer,etat,publier,recu};
}
