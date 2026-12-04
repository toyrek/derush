import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {dossierSupport} from './plateforme.mjs';
import {FFMPEG,lancer,lireJson} from './outils.mjs';
import {slug} from './commun.mjs';
import {ajouterMedia} from './medias.mjs';
import {texteALire,ecrireTexte,redigerPourPrompteur} from './voix-off.mjs';
import {scriptPourVoix,repartirVoix} from './script-voix.mjs';
import {proposerReformulation,lireReformulation} from './reformulation-voix.mjs';
import {creerCollecteVoix,empreinteVoix,formatPriseVoix,MAX_PRISE} from './studio-voix-web.mjs';
import {ouvrirTunnelVoix} from './tunnel-voix.mjs';
import {cheminQr} from './qr.mjs';
import {ajouterLecons, leconsDe} from './carnet.mjs';
import {apprend, espaceDuProjet} from './espaces.mjs';

const secret=()=>randomBytes(32).toString('base64url');
const idNeuf=()=>randomBytes(16).toString('hex');
const valide=(s)=>typeof s==='string' && /^[a-f0-9]{32}$/.test(s);
const fProjet=(P)=>path.join(P.cache,'studio-voix-id');
function idProjet(P,creer=false){
  try{return fs.readFileSync(fProjet(P),'utf8').trim();}catch(e){if(e.code!=='ENOENT')throw e;}
  if(!creer)return null;
  const id=idNeuf();fs.mkdirSync(P.cache,{recursive:true});
  try{fs.writeFileSync(fProjet(P),id,{flag:'wx',mode:0o600});return id;}
  catch(e){if(e.code==='EEXIST')return idProjet(P);throw e;}
}
function sauver(f,donnees){
  const tmp=f+'.'+idNeuf()+'.part';
  try{fs.writeFileSync(tmp,JSON.stringify(donnees),{mode:0o600,flag:'wx'});fs.renameSync(tmp,f);}
  finally{fs.rmSync(tmp,{force:true});}
}
async function requete(base,route,cle,{methode='GET',donnees,binaire=false}={}){
  const r=await fetch(base+route,{method:methode,redirect:'error',headers:{Authorization:'Bearer '+cle,...(donnees?{'Content-Type':'application/json'}:{})},
    body:donnees?JSON.stringify(donnees):undefined,signal:AbortSignal.timeout(20000)});
  if(!r.ok){const m=await r.json().catch(()=>({}));throw Object.assign(new Error(m.erreur || 'Relais de voix indisponible ('+r.status+').'),{statut:r.status});}
  if(!binaire)return r.json();
  const morceaux=[];let taille=0;
  for await(const b of r.body){taille+=b.length;if(taille>MAX_PRISE)throw new Error('La prise dépasse la taille permise.');morceaux.push(b);}
  return Buffer.concat(morceaux);
}
function adresseRelais(url){
  const u=new URL(url);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw new Error('Indique l’origine HTTPS du relais, sans chemin.');
  return u.origin;
}

export function creerStudioVoix(ctx,{support=dossierSupport(),tunnel=ouvrirTunnelVoix,intervalle=10000}={}){
  const racine=path.join(support,'voix-invitees'),registre=path.join(racine,'seances');
  const fiche=(id)=>path.join(registre,id+'.json');
  let local=null,ouverture=null,partage=null,demarrage=null,ferme=false,sonde=false,creations=0;
  let fileCreations=Promise.resolve();
  const travaux=new Map(), annonces=new Map(), recusEnCours=new Set();
  const ajouterEtat=(s)=>{fs.mkdirSync(registre,{recursive:true,mode:0o700});sauver(fiche(s.id),s);};
  const toutes=()=>fs.existsSync(registre)?fs.readdirSync(registre).filter(n=>/^[a-f0-9]{32}\.json$/.test(n)).map(n=>lireJson(path.join(registre,n))).filter(Boolean):[];
  // Deux copies d'un projet peuvent partager le même cache. Une invitation appartient au dossier où elle a été créée.
  const appartient=(P,s,id=idProjet(P))=>!!id && s.projet===id && s.racine===P.racine && s.espace===(P.d.espace??'moi');
  function seance(P,id){
    const s=valide(id)?lireJson(fiche(id)):null;
    if(!s||!appartient(P,s))throw new Error('Séance inconnue pour ce projet.');
    return s;
  }
  async function localPret(){
    if(ferme)throw new Error('Dérush ferme le studio.');
    if(local)return local;
    ouverture??=(async()=>{
      const cle=secret(),serveur=creerCollecteVoix({dossier:path.join(racine,'collecte'),cle});
      await new Promise((ok,ko)=>{serveur.once('error',ko);serveur.listen(0,'127.0.0.1',ok);});
      if(ferme){serveur.close();throw new Error('Le studio est fermé.');}
      return local={base:'http://127.0.0.1:'+serveur.address().port,cle,serveur};
    })().finally(()=>{ouverture=null;});
    return ouverture;
  }
  async function publique(s){
    if(s.hote)return s.hote;
    if(!partage){
      demarrage??=(async()=>{
        const l=await localPret(), t=await tunnel(l.base);
        if(ferme){t.arreter();throw new Error('Le studio est fermé.');}
        partage=t;t.fermeture.then(()=>{if(partage===t)partage=null;});return t;
      })().finally(()=>{demarrage=null;});
      await demarrage;
    }
    return partage.url;
  }
  const cible=async(s)=>s.hote || (await localPret()).base;
  function etat(s){
    return {seance:s.id,titre:s.titre,sequence:s.sequence,etat:s.etat,expire:s.expire,phrases:s.phrases.length,
      ...(s.narrateur?{narrateur:s.narrateur}:{}),...(s.lot?{lot:s.lot}:{}),
      recues:s.recues??0,media:s.media??null,passages:s.passages??[],hebergement:s.hote?'permanent':'temporaire',
      ...(annonces.get(s.id)||s.etat==='ouverte'&&s.aRefaire?{message:annonces.get(s.id)||s.aRefaire}:{})};
  }
  function repliques(s){
    return s.phrases.map(({ordre_script,texte,ton,pause},i)=>({ordre_script:ordre_script??i+1,texte,ton,pause}));
  }
  async function lien(s,inclureTexte=false){
    if(s.expire<=Date.now()||s.etat!=='ouverte')throw new Error('Cette séance est terminée.');
    const url=(await publique(s))+'/#'+s.id+'.'+s.invite;
    return {...etat(s),lien:url,...(inclureTexte?{script:repliques(s)}:{})};
  }
  async function distribuer(P,script,groupes,sequence,espace,inclureTexte){
    const verifierProjet=()=>{
      if(ferme || ctx.P!==P || sequence!==P.d.sequence || espace!==(P.d.espace??'moi'))throw new Error('Le projet a changé pendant la préparation. Rouvre le studio dans la vidéo choisie.');
    };
    verifierProjet();
    const projet=idProjet(P,true), precedentes=toutes().filter(s=>appartient(P,s,projet));
    const signature=groupes[0].narrateur?createHash('sha256').update(JSON.stringify([sequence,script.titre,groupes])).digest('hex'):null;
    const memes=signature?precedentes.filter(s=>s.distribution===signature).sort((a,b)=>b.creation-a.creation):[];
    let lot=memes[0]?.lot;
    const anciennes=memes.filter(s=>s.lot===lot);
    const ouverte=s=>s.expire>Date.now() && ['ouverte','envoyee'].includes(s.etat);
    const reprendre=anciennes.some(ouverte)||anciennes.some(s=>s.expire>Date.now())&&anciennes.length<groupes.length;
    if(signature && !reprendre)lot=idNeuf();
    const deja=new Map((reprendre?anciennes:[]).map(s=>[s.narrateur,s]));
    if(precedentes.filter(ouverte).length+groupes.length-deja.size>30)throw new Error('Ferme une ancienne séance avant d’en ouvrir une nouvelle (30 séances ouvertes par projet).');
    let reglages={};
    try{reglages=parseEnv(fs.readFileSync(path.join(support,'.env.local'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
    const urlConfiguree=process.env.DERUSH_VOIX_RELAIS_URL||reglages.DERUSH_VOIX_RELAIS_URL;
    const hote=urlConfiguree?adresseRelais(urlConfiguree):null;
    const serveur=hote?{base:hote,cle:process.env.DERUSH_VOIX_RELAIS_CLE||reglages.DERUSH_VOIX_RELAIS_CLE}:await localPret();
    if(!/^[A-Za-z0-9_-]{32,128}$/.test(serveur.cle??''))throw new Error('Renseigne la clé privée de création du relais hébergé.');
    const invitations=[];
    for(const groupe of groupes){
      verifierProjet();
      let s=deja.get(groupe.narrateur);
      if(!s){
        s={id:idNeuf(),projet,racine:P.racine,sequence,espace,hote,invite:secret(),regie:secret(),etat:'ouverte',
          creation:Date.now(),expire:Date.now()+7*86400000,titre:script.titre,phrases:groupe.phrases,
          ...(signature?{narrateur:groupe.narrateur,lot,distribution:signature}:{})};
        await publique(s);
        verifierProjet();
        const r=await requete(serveur.base,'/regie/'+s.id,serveur.cle,{methode:'PUT',donnees:{
          invite:empreinteVoix(s.invite),regie:empreinteVoix(s.regie),titre:s.titre,narrateur:groupe.narrateur,
          phrases:s.phrases.map(({texte,ton,pause})=>({texte,ton,pause}))}});
        s.expire=r.expire;
        try{ajouterEtat(s);}catch(e){await requete(serveur.base,'/regie/'+s.id,s.regie,{methode:'DELETE'}).catch(()=>{});throw e;}
      }
      const fiche=s.etat==='ouverte' && s.expire>Date.now()?await lien(s,inclureTexte)
        :{...etat(s),...(inclureTexte?{script:repliques(s)}:{})};
      invitations.push(fiche);
    }
    verifierProjet();
    return invitations.length===1?invitations[0]:{titre:script.titre,sequence,lot,invitations};
  }
  const estIci=(P,s)=>!ferme && ctx.P===P && appartient(P,s);
  async function importer(P,s,base,prises){
    const d=path.join(P.racine,'enregistrements','voix-invitees',s.id);
    fs.mkdirSync(d,{recursive:true});
    const nom=(slug(s.titre,55)||'voix-off')+'.mp4',audio=path.join(d,nom),carte=path.join(d,'phrases.json');
    let passages=lireJson(carte)?.passages;
    if(!passages || !fs.existsSync(audio)){
      const tmp=fs.mkdtempSync(path.join(d,'.prise-'));
      try{
        const assemble=path.join(tmp,'sequence.pcm');let total=0;passages=[];
        for(const [i,p] of s.phrases.entries()){
          const b=await requete(base,'/regie/'+s.id+'/prise/'+i,s.regie,{binaire:true});
          const format=formatPriseVoix(b);
          if(!format||empreinteVoix(b)!==prises[i]?.hash)throw new Error('La prise de la phrase '+(i+1)+' est incomplète.');
          const brut=path.join(tmp,'entree'),pcm=path.join(tmp,'phrase.pcm');fs.writeFileSync(brut,b);
          try{await lancer(FFMPEG,['-nostdin','-v','error','-y','-protocol_whitelist','file,pipe','-f',format.demux,'-i',brut,'-map','0:a:0','-vn','-sn','-dn','-t','121','-ac','1','-ar','48000','-f','s16le',pcm],{dureeMax:45000});}
          catch(e){
            if(/Impossible de lancer/.test(e.message))throw new Error('FFmpeg est nécessaire pour récupérer la voix.');
            if(!/invalid data|moov atom|stream map|matches no streams|invalid .*header|end of file|error.*decod|ebml header|could not find codec parameters/i.test(e.message))throw new Error('Dérush n’a pas pu convertir la prise. Vérifie FFmpeg et la place libre avant de réessayer.');
            throw Object.assign(new Error('La phrase '+(i+1)+' est à réenregistrer.'),{phrase:i});
          }
          const longueur=fs.statSync(pcm).size, duree=longueur/96000;
          if(duree<0.08||duree>120)throw Object.assign(new Error('La phrase '+(i+1)+' est à refaire, entre 0,08 et 120 secondes.'),{phrase:i});
          if(!estIci(P,s))throw new Error('La voix sera récupérée à la prochaine ouverture du projet.');
          fs.appendFileSync(assemble,fs.readFileSync(pcm));
          passages.push({numero:i+1,ordre_script:p.ordre_script??i+1,...(s.narrateur?{narrateur:s.narrateur}:{}),texte:p.texte,ton:p.ton,pause:p.pause,entree:total/96000,sortie:(total+longueur)/96000,debut_film:p.debut,fin_film:p.fin});total+=longueur;
        }
        const mp4=path.join(tmp,'voix.mp4');
        await lancer(FFMPEG,['-nostdin','-v','error','-y','-f','s16le','-ar','48000','-ac','1','-i',assemble,'-c:a','aac','-b:a','160k','-movflags','+faststart',mp4],{dureeMax:120000});
        if(!estIci(P,s))throw new Error('Le projet sera synchronisé à sa prochaine ouverture.');
        fs.renameSync(mp4,audio);sauver(carte,{sequence:s.sequence,titre:s.titre,passages});
      }finally{fs.rmSync(tmp,{recursive:true,force:true});}
    }
    if(!estIci(P,s))return;
    const m=await ajouterMedia(P,audio,ctx.file,{voix_invitee:{seance:s.id,sequence:s.sequence,...(s.narrateur?{narrateur:s.narrateur,lot:s.lot}:{})},nom:['Voix off',s.narrateur,s.titre].filter(Boolean).join(' · ')},()=>estIci(P,s));
    if(!m)return;
    s.media=m.id;s.passages=passages;s.etat='recue';s.accuse=false;ajouterEtat(s);
    ctx.porte?.annoncer?.({type:'medias'});
  }
  async function synchroniser(P,s){
    if(travaux.has(s.id))return travaux.get(s.id);
    const t=(async()=>{
      if(s.etat==='fermee'||s.etat==='expiree'||(s.etat==='recue'&&s.accuse))return;
      if(s.expire<=Date.now()){if(s.etat!=='recue')s.etat='expiree';s.accuse=true;ajouterEtat(s);return;}
      const base=await cible(s);
      if(s.etat!=='recue'){
        const r=await requete(base,'/regie/'+s.id,s.regie);
        if(s.recues!==Object.keys(r.prises).length || s.etat!==r.etat){s.recues=Object.keys(r.prises).length;s.etat=r.etat;ajouterEtat(s);}
        if(r.etat==='envoyee' && estIci(P,s)){
          try{await importer(P,s,base,r.prises);}
          catch(e){
            if(Number.isInteger(e.phrase)){
              const corrige=await requete(base,'/regie/'+s.id+'/reprendre/'+e.phrase,s.regie,{methode:'POST'});
              s.recues=Object.keys(corrige.prises).length;s.etat=corrige.etat;s.aRefaire=e.message;ajouterEtat(s);
            }
            throw e;
          }
        }
      }
      if(s.etat==='recue' && !s.accuse){await requete(base,'/regie/'+s.id+'/recu',s.regie,{methode:'POST'});s.accuse=true;ajouterEtat(s);}
      annonces.delete(s.id);
    })().catch(e=>{annonces.set(s.id,e.message);if(e.statut===410||e.statut===404){s.etat=s.media?'recue':'expiree';s.accuse=true;ajouterEtat(s);}}).finally(()=>travaux.delete(s.id));
    travaux.set(s.id,t);return t;
  }
  async function fermerSeance(P,id){
    if(recusEnCours.has(id))throw new Error('La fermeture est en cours.');
    recusEnCours.add(id);
    try{
      if(travaux.has(id))await travaux.get(id);
      const s=seance(P,id);
      if(s.etat!=='fermee'&&s.etat!=='expiree'){
        try{await requete(await cible(s),'/regie/'+s.id,s.regie,{methode:'DELETE'});}catch(e){if(![404,410].includes(e.statut))throw e;}
        s.etat='fermee';delete s.invite;delete s.regie;ajouterEtat(s);
      }
      return etat(s);
    }finally{recusEnCours.delete(id);}
  }
  async function relever(){
    if(sonde||ferme)return;
    sonde=true;try{
      const P=ctx.P,id=P&&idProjet(P);
      if(id)for(const s of toutes().filter(s=>appartient(P,s,id) && !recusEnCours.has(s.id)))await synchroniser(P,s);
      if(partage && !creations && !toutes().some(s=>!s.hote && !['recue','fermee','expiree'].includes(s.etat)&&s.expire>Date.now())){const t=partage;partage=null;t.arreter();}
    }finally{sonde=false;}
  }
  const timer=setInterval(()=>relever().catch(()=>{}),intervalle);timer.unref();
  return {async creer(P,a={}){
      const script=scriptPourVoix(a,texteALire(P)),groupes=repartirVoix(script.phrases),sequence=P.d.sequence,espace=P.d.espace??'moi';
      creations++;
      const demande=fileCreations.then(()=>distribuer(P,script,groupes,sequence,espace,a.inclure_texte===true));
      fileCreations=demande.catch(()=>{});
      try{return await demande;}finally{creations--;}
    },
    occupe:()=>Boolean(creations||partage||travaux.size),
    async lire(P,id){const s=seance(P,id);if(!recusEnCours.has(id))await synchroniser(P,s);return etat(seance(P,id));},
    liste(P){const id=idProjet(P);return toutes().filter(s=>appartient(P,s,id)).sort((a,b)=>b.expire-a.expire).map(etat);},
    lien(P,id,inclureTexte){return lien(seance(P,id),inclureTexte);},fermerSeance,
    fermer(){ferme=true;clearInterval(timer);partage?.arreter();local?.serveur.close();local?.serveur.closeAllConnections();},
  };
}

export function outilsVoixInvitees(projet,studio,{source='ia'}={}){
  const outils=()=>{if(!studio)throw new Error('Ouvre Dérush pour relier le studio de voix.');return studio;};
  return {
    apercu_script_voix(a){return {donnees:scriptPourVoix(a,texteALire(projet()))};},
    reformuler_script_voix(a={}){const P=projet();return {donnees:proposerReformulation(P,scriptPourVoix(a,texteALire(P)),a.demande)};},
    lire_reformulation_voix({reference}){return {donnees:lireReformulation(projet(),reference)};},
    rediger_script_voix({demande}={}){return {donnees:redigerPourPrompteur(projet(),{demande,pourStudio:true})};},
    preparer_script_voix(a){
      const P=projet(),precedent=texteALire(P),script=scriptPourVoix(a,precedent);
      const moments=script.phrases.map(p=>{
        const origine=precedent?.moments.find(m=>m.debut<=p.debut && m.fin>=p.fin && m.texte.includes(p.texte));
        return origine?{plans:origine.plans,media:origine.media,source_s:origine.source_s,...p}:p;
      });
      return {donnees:ecrireTexte(P,{titre:script.titre,moments,texte_original:script.texte_original},{parSequence:true,source})};
    },
    retenir_preference_voix({preference}){
      const P=projet(),espace=espaceDuProjet(P);
      if(!apprend(espace))throw new Error('L’apprentissage est désactivé pour cet espace.');
      if(typeof preference!=='string'||!preference.trim()||preference.length>260)throw new Error('Décris la préférence de voix en 260 caractères au plus.');
      const lecons=leconsDe('- Préférence de voix off : '+preference.replace(/\s+/g,' ').trim());
      if(!lecons.length)throw new Error('Garde une consigne générale de lecture dans le carnet.');
      const nouvelles=ajouterLecons(lecons,{espace:espace.id,projet:P.d.titre,source:'avis'});
      return {donnees:{espace:espace.id,ajoutee:nouvelles.length>0}};
    },
    async inviter_voix_off(a){return reponseInvitation(await outils().creer(projet(),a));},
    lister_seances_voix(){return {donnees:outils().liste(projet())};},
    async lire_seance_voix({seance}){return {donnees:await outils().lire(projet(),seance)};},
    async lien_seance_voix({seance,qr=false,inclure_texte=false}){const r=await outils().lien(projet(),seance,inclure_texte===true);return reponseInvitation({...r,...(qr?{qr:cheminQr(r.lien,4,9)}:{})});},
    async fermer_seance_voix({seance}){return {donnees:await outils().fermerSeance(projet(),seance)};},
  };
}

function reponseInvitation(donnees){
  const proteger=t=>t.replace(/[\\`*_{}\[\]()<>#!|~]/gu,c=>'\\'+c);
  const message_chat=(donnees.invitations??[donnees]).map(inv=>{
    const nom=inv.narrateur?'Voix de '+proteger(inv.narrateur):'Enregistrer la voix off';
    const ligne=inv.lien?'['+nom+']('+inv.lien+')':nom+' ('+inv.etat+')';
    const mots=(inv.script??[]).map(p=>'> '+proteger(p.texte));
    return [ligne,...mots].join('\n\n');
  }).join('\n\n');
  return {donnees,message_chat};
}
