// Envoi direct d’un seul Reel en essai, sans hébergeur intermédiaire.
// Aucun jeton dans un fichier, une adresse, la réponse, le journal ou les outils MCP.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID, createHash} from 'node:crypto';
import {setTimeout as attendre} from 'node:timers/promises';
import {verifierReference} from './reels-essai.mjs';

const version = 'v27.0';
const graphe = 'https://graph.instagram.com/'+version+'/';
const videoMeta = 'https://rupload.facebook.com/ig-api-upload/'+version+'/';
const id = s => typeof s === 'string' && /^\d{1,32}$/.test(s);
const empreinte = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const refus = 'Instagram a refusé la demande ou ne répond pas. Vérifie le compte, ses droits et la disponibilité des essais. Aucun envoi classique.';
const incertain = 'Envoi demandé à Instagram, résultat inconnu. Vérifie les Reels d’essai du compte avant toute nouvelle tentative.';

async function appeler(requete,url,options,delai=20000) {
  try {
    const rep = await requete(url,{...options,redirect:'error',signal:AbortSignal.timeout(delai)});
    if (!rep.ok) throw Error();
    const j = await rep.json();
    if (!j || j.error) throw Error();
    return j;
  } catch { throw Error(refus); }
}

// Le client relit le nom du compte avant de confirmer. Le billet à usage unique
// lie cette vérification au fichier, à la légende et à la même connexion.
export function serviceEssaisInstagram({requete=fetch,pause=attendre,maintenant=Date.now}={}) {
  const billets = new Map(), enCours = new Set(), demandes = new Map();
  function purger(){
    for(const [cle,b] of billets)if(b.fin<=maintenant())billets.delete(cle);
    for(const [cle,fin] of demandes)if(fin<=maintenant())demandes.delete(cle);
  }
  async function agir(P,a,actif) {
    purger();
    if(!['verifier','publier'].includes(a?.action) || a.mode !== 'essai' || a.partage_auto !== false)
      throw Error('Seul un Reel d’essai sans partage automatique à tous est accepté ici.');
    if(typeof a.jeton!=='string' || !/^[a-zA-Z0-9._~+\/=-]{20,4096}$/.test(a.jeton))
      throw Error('Utilise un jeton Instagram professionnel valide. Ne saisis jamais ton mot de passe.');
    if(typeof a.legende!=='string' || a.legende.length>2200 || !a.video)throw Error('Choisis le MP4 et vérifie la légende de 2 200 caractères maximum.');
    const verifier=()=>{
      if (!actif()) throw Error('Le projet a changé ou la fenêtre est fermée. Envoi interrompu.');
      verifierReference(P,a);
    };
    verifier();
    const autorisation={Authorization:'Bearer '+a.jeton};
    const lire=s=>appeler(requete,graphe+s,{headers:autorisation});
    const envoyer=(s,corps)=>appeler(requete,graphe+s,{method:'POST',headers:{...autorisation,'Content-Type':'application/json'},body:JSON.stringify(corps)});
    const preuve=empreinte([a.reference,a.video,a.revision,a.legende,a.jeton]);
    if(a.action==='verifier'){
      const j=await lire('me?fields=user_id,username');
      verifier();
      const compte=Array.isArray(j.data) && j.data.length===1 ? j.data[0] : j;
      if(!id(compte?.user_id) || typeof compte.username!=='string' || !/^[\w.]{1,30}$/.test(compte.username))
        throw Error('Impossible de confirmer le compte Instagram professionnel.');
      if(billets.size>=40)billets.delete(billets.keys().next().value);
      const billet=randomUUID();
      billets.set(billet,{id:compte.user_id,nom:compte.username,preuve,fin:maintenant()+300000});
      return {billet,compte:compte.username,publie:false};
    }
    const b=billets.get(a.billet);
    billets.delete(a.billet);
    if(!b || b.preuve!==preuve || b.nom!==a.compte || a.confirmer!==true)
      throw Error('Vérifie à nouveau le compte, la légende et la vidéo avant de confirmer l’essai.');
    const cle=empreinte([b.id,a.revision]);
    if(enCours.has(cle) || demandes.has(cle))throw Error('Un envoi a déjà été demandé pour cette vidéo. Vérifie ton compte Instagram.');
    enCours.add(cle);
    let fichier;
    try {
      const chemin=path.join(P.racine,'vidéos',a.video);
      fichier=await fs.promises.open(chemin,'r');
      const st=await fichier.stat();
      const courant=fs.lstatSync(chemin);
      verifier();
      if(!st.isFile() || st.ino!==courant.ino || st.dev!==courant.dev || st.size<=0 || st.size>1000000000)
        throw Error('Le fichier vidéo est absent, trop grand ou a changé.');
      // Le mode Essai fait partie de la création du conteneur. Aucune seconde
      // tentative sans ce paramètre, même si le compte ou le format est refusé.
      const conteneur=await envoyer(b.id+'/media',{media_type:'REELS',upload_type:'resumable',caption:a.legende,
        trial_params:{graduation_strategy:'MANUAL'}});
      verifier();
      if(!id(conteneur.id))throw Error(refus);
      const transfert=await appeler(requete,videoMeta+conteneur.id,{method:'POST',duplex:'half',
        headers:{Authorization:'OAuth '+a.jeton,offset:'0',file_size:String(st.size),'Content-Length':String(st.size),'Content-Type':'application/octet-stream'},
        body:fichier.createReadStream({autoClose:false,start:0,end:st.size-1})},180000);
      verifier();
      if(transfert.success!==true)throw Error(refus);
      for(let n=0;n<5;n++){
        if(n)await pause(60000);
        verifier();
        const etat=await lire(conteneur.id+'?fields=status_code');
        verifier();
        if(etat.status_code==='IN_PROGRESS')continue;
        if(etat.status_code!=='FINISHED')throw Error('Instagram n’a pas confirmé le traitement. Vérifie le compte. Aucun nouvel envoi.');
        // Une coupure après le dernier POST peut cacher un succès. Ne jamais le rejouer.
        demandes.set(cle,maintenant()+24*3600000);
        const j=await envoyer(b.id+'/media_publish',{creation_id:conteneur.id}).catch(()=>{throw Error(incertain);});
        if(!id(j.id))throw Error(incertain);
        return {publie:true,mode:'essai',compte:b.nom,id:j.id,partage_auto:false};
      }
      throw Error('La vidéo est encore en traitement. Aucune commande de publication envoyée.');
    } finally {
      enCours.delete(cle);
      if(fichier)await fichier.close().catch(()=>{});
    }
  }
  return agir;
}
