// Un carnet par dossier et par espace. Les autorisations et la file quotidienne restent sur cet ordinateur.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {RACINE_BIBLIO, creerDossierProjet} from './bibliotheque.mjs';
import {Projet} from './projet.mjs';
import {ecrireJson,lireJson} from './outils.mjs';
import {apprend,espaceDuProjet,trouverEspace} from './espaces.mjs';
import {ajouterLecons} from './carnet.mjs';
import {creerFiche,enregistrerFiche,ficheDe} from './fiches.mjs';
import {QUOTA_ATTEINT} from './quotas.mjs';
import {empreinteVlog,repererVlogs,reperesJour,signatureTournage} from './vlogs-reperage.mjs';
import {redigerJour,ebauches,texteCourt} from './vlogs-redaction.mjs';
import {copierMontageVlog,monterVlog,preparerPlans,revueReseaux} from './vlogs-montage.mjs';
import {fichierLivre} from './livraison.mjs';

const nouvelleCle=()=>randomUUID().replaceAll('-','').slice(0,20);
const horaire=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const heureDe=d=>[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
const phaseIdee={idee:'Proposée',retenue:'Retenue',ecartee:'Écartée',montage:'Montage en cours',livree:'À revoir',validee:'Validée',erreur:'Montage à reprendre'};
const iaPermises=['auto','local','claude','codex','gemini'];
function messagePublic(e) {
  const message=texteCourt(e?.message,380);
  if(QUOTA_ATTEINT.test(message))return 'Cette IA a atteint son quota. Tu peux changer sa sélection dans « IA du carnet ».';
  if(e?.code || /[A-Za-z]:[\\/]|(?:^|\s)\/[^\s]+\/|\\\\[^ ]+\\/.test(message))
    return 'Le PC n’a pas pu lire un fichier ou lancer le moteur. Vérifie le dossier et les connexions.';
  return message || 'Cette opération a été interrompue.';
}
function groupes(clips) {
  const jours=new Map();
  for(const c of clips){if(!jours.has(c.date.jour))jours.set(c.date.jour,[]);jours.get(c.date.jour).push(c);}
  return jours;
}

export function creerCarnetsVlogs({racine=path.join(DOSSIER_SUPPORT,'vlogs'), vivant=()=>null, reperer=repererVlogs, rediger=redigerJour, rendre=monterVlog, revue=revueReseaux, maintenant=()=>new Date()}={}) {
  const carnets=new Map(), travaux=new Map(), copies=new Map(), surveilles=new Set(), derniersControles=new Map(), instance=nouvelleCle();
  const auditeurs=new Set();
  let ferme=false, horloge;
  const dossier=s=>path.join(racine,s.id);
  const exclusions=s=>[s.projet,RACINE_BIBLIO];
  const sauver=s=>ecrireJson(path.join(dossier(s),'carnet.json'),s);
  for(const id of fs.existsSync(racine)?fs.readdirSync(racine):[]) {
    if(!/^[a-f0-9]{24}$/.test(id))continue;
    const s=lireJson(path.join(racine,id,'carnet.json')); if(s?.id===id && s.projet && Array.isArray(s.idees))carnets.set(id,s);
  }
  function projet(s) {
    const fichier=path.join(s.projet,'derush.json');
    if(!fs.existsSync(fichier)) throw new Error('Le projet du carnet est indisponible sur le PC.');
    const actif=vivant(s.projet),P=actif??new Projet(s.projet);
    const meme=d=>d?.cree_le===s.origine && (d.espace||'moi')===s.espace && espaceDuProjet({d})?.id===s.espace;
    if(!meme(P.d) || (actif && !meme(lireJson(fichier))))throw new Error('Ce projet a changé d’espace ou a été remplacé.');
    return P;
  }
  const existe=s=>{try{projet(s);return true;}catch{return false;}};
  const obtenir=id=>{const s=carnets.get(id);if(!s)throw new Error('Carnet introuvable.');projet(s);return s;};
  const ideesJour=(s,jour)=>s.idees.filter(i=>i.jour===jour);
  const derniere=i=>i.versions?.at(-1);
  function liste() {
    return [...carnets.values()].filter(existe).map(s=>({id:s.id,titre:s.titre,espace:trouverEspace(s.espace)?.nom,phase:s.phase,
      a_revoir:s.idees.filter(i=>i.etat==='livree').length,livraison:s.derniere_livraison??null,retenues:s.idees.filter(i=>i.etat==='retenue').length}));
  }
  function vue(id,{jour:choisi,limite}={}) {
    const s=obtenir(id), jours=[], ensemble=groupes(s.clips);
    const courant=ensemble.has(choisi)?choisi:ensemble.keys().next().value;
    const nombre=Math.max(1,Math.floor(Number(limite))||80);
    for(const [jour,clips] of ensemble){
      jours.push({jour,nombre:clips.length,de:clips[0].date.local.slice(11,16),a:clips.at(-1).date.local.slice(11,16),
        moments:(jour===courant?clips.slice(0,nombre):[]).map(c=>({nom:c.nom,heure:c.date.heure?c.date.local.slice(11,16):null,source:c.date.source,certitude:c.date.sur,fuseau:c.date.fuseau,gps:c.date.gps,
          resume:c.resume||'',duree:c.duree})),questions:s.questions[jour]??[],reponses:s.reponses[jour]??{}});
    }
    return {id:s.id,titre:s.titre,phase:s.phase,espace:trouverEspace(s.espace)?.nom,espace_id:s.espace,progression:s.progression,modeles:s.modeles??[],erreurs:s.erreurs??[],avertissement:s.avertissement,
      cadence:s.cadence,format:s.format,ia:s.ia,double:s.double,apprentissage:apprend(trouverEspace(s.espace)),jours,occupation:travaux.get(id)?.type??null,
      idees:s.idees.map(i=>({id:i.id,jour:i.jour,titre:i.titre,angle:i.angle,etat:i.etat,libelle:phaseIdee[i.etat],auteur:i.auteur,plans:i.plans.length,
        duree:Math.round(i.plans.reduce((a,p)=>a+p.a-p.de,0)),version:versionPublique(derniere(i)),erreur:i.erreur??null}))};
  }
  function versionPublique(v){
    if(!v)return null;
    return {numero:v.numero,nom:v.nom,revision:v.revision,le:v.le,moteur:v.moteur,validee:!!v.validee};
  }
  function tache(s,type,faire) {
    if(ferme || travaux.has(s.id))throw new Error('Une opération est déjà en cours dans ce carnet.');
    const controle=new AbortController(), job={type,controle};
    travaux.set(s.id,job);
    job.fin=Promise.resolve().then(()=>faire(controle.signal)).catch(e=>{
      if(!controle.signal.aborted){s.avertissement=messagePublic(e);if(s.phase==='lecture'||s.phase==='redaction')s.phase='interrompu';}
    }).finally(()=>{travaux.delete(s.id);sauver(s);});
    return job;
  }
  async function proposer(s,jour,clips,signal,retouche='') {
    const reperes=reperesJour(dossier(s),clips), precedents=ideesJour(s,jour);
    let r;
    try {
      r=await rediger({cache:dossier(s),reperes,jour,espace:espaceDuProjet(projet(s)),reponses:s.reponses[jour]??{},ia:s.ia,retouche,signal,verifier:()=>projet(s),
        progres:(lot,total)=>{s.progression.courant=jour+' · sélection '+lot+' / '+total;},
        historique:s.idees.filter(i=>i.etat!=='idee').slice(-24).map(i=>({titre:i.titre,choix:phaseIdee[i.etat]}))});
    } catch(e) {
      if(signal.aborted || retouche)throw e;
      s.avertissement='Rédaction IA indisponible pour le '+jour+'. Les ébauches chronologiques restent disponibles. '+messagePublic(e);
      r={auteur:'Chronologie',idees:ebauches(jour,reperes),questions:[]};
    }
    signal.throwIfAborted();projet(s);
    const questions= r.questions.length?r.questions:['Qu’est-ce qui comptait pour toi pendant cette journée ?'];
    if(clips.some(c=>c.date.source==='fichier'||c.date.sur==='ordinateur'))questions.push('La date ou le fuseau de certains rushs est incertain. Quand les as-tu tournés ?');
    if(!clips.some(c=>c.date.gps))questions.push('Où ces scènes ont-elles été tournées ?');
    const ajoutees=r.idees.map(x=>({...x,id:nouvelleCle(),jour,auteur:r.auteur,etat:'idee',versions:[]}));
    if(retouche)return ajoutees[0];
    s.questions[jour]=[...new Set([...Object.keys(s.reponses[jour]??{}),...questions])];
    const gardees=precedents.filter(i=>i.etat!=='idee');
    s.idees=s.idees.filter(i=>i.jour!==jour || i.etat!=='idee');
    for(const i of ajoutees)if(!gardees.some(x=>x.titre===i.titre || JSON.stringify(x.plans)===JSON.stringify(i.plans)))s.idees.push(i);
    sauver(s);
  }

  function lecture(s) {
    if(travaux.has(s.id))throw new Error('Le carnet travaille déjà.');
    s.phase='lecture';s.avertissement=null;sauver(s);
    tache(s,'lecture',async signal=>{
      const r=await reperer({base:s.source,cache:dossier(s),exclure:exclusions(s),
        double:s.double,annule:()=>signal.aborted,noter:p=>{s.progression=p;}});
      if(!r||signal.aborted)return;
      projet(s);s.clips=r.clips;s.erreurs=r.erreurs;s.modeles=r.modeles;s.signature=r.signature;s.phase='redaction';s.progression={faits:r.total,total:r.total,courant:''};
      derniersControles.set(s.id,+maintenant());
      const jours=groupes(s.clips);
      s.idees=s.idees.filter(i=>i.etat!=='idee'||jours.has(i.jour));
      for(const [jour,clips] of jours) {
        const signature=empreinteVlog([s.ia,s.double,r.modeles,clips.map(c=>c.id),s.reponses[jour]??{}]);
        if(s.jours_faits[jour]===signature && ideesJour(s,jour).some(i=>i.auteur!=='Chronologie') && !r.erreurs.length)continue;
        signal.throwIfAborted();s.progression.courant=jour;sauver(s);
        await proposer(s,jour,clips,signal);s.jours_faits[jour]=r.erreurs.length?null:signature;sauver(s);
      }
      s.progression.courant='';s.phase='pret';sauver(s);
    });
  }
  function creer({source,espace='moi',ia='auto',double=true,format='horizontal'}) {
    if(typeof source!=='string'||!path.isAbsolute(source))throw new Error('Choisis le dossier de tournage sur le PC.');
    const base=fs.realpathSync(source);
    if(!fs.statSync(base).isDirectory()||!trouverEspace(espace)||!iaPermises.includes(ia)||!['horizontal','vertical'].includes(format))throw new Error('Vérifie le dossier et les réglages de ce carnet.');
    const id=empreinteVlog([base,espace]);
    if(carnets.has(id))return vue(id);
    const titre='Vlogs · '+(path.basename(base)||'Tournage'),P=new Projet(creerDossierProjet(titre));P.appliquer({espace});
    const s={id,titre,source:base,projet:P.racine,origine:P.d.cree_le,espace,ia,double:double===true,format,phase:'lecture',clips:[],idees:[],reponses:{},questions:{},jours_faits:{},
      cadence:{active:false,heure:'09:00',dernier:null},progression:{faits:0,total:0,courant:''}};
    carnets.set(id,s);sauver(s);lecture(s);return vue(id);
  }
  function analyser(s,v,moteur,lancer,refaire=false) {
    const r=revue(projet(s),{video:v.nom,revision:v.revision,moteur:moteur||v.moteur,refaire},lancer);
    if(lancer){if(r.lance && moteur)v.moteur=moteur;v.soumise=instance;sauver(s);}
    return r;
  }
  function montage(s,i,{auto=false,reprise=false,retouche=''}={}) {
    if(travaux.has(s.id))throw new Error('Le carnet travaille déjà.');
    if(!reprise && !['retenue','erreur','livree','validee'].includes(i.etat))throw new Error('Retiens d’abord cette idée.');
    const numero=(derniere(i)?.numero??0)+1;
    if(!reprise)i.en_cours={nom:'vlog-'+i.id+'-v'+numero+'.mp4',numero,retouche};
    if(auto)s.cadence.dernier=horaire(maintenant());
    i.etat='montage';i.erreur=null;sauver(s);
    tache(s,'montage',async signal=>{
      try {
        const cours=i.en_cours, P=projet(s);
        if(cours.retouche && !cours.plans){
          const clips=s.clips.filter(c=>c.date.jour===i.jour);
          const choix=await proposer(s,i.jour,clips,signal,'Reprends « '+i.titre+' ». '+cours.retouche);
          cours.plans=choix.plans;sauver(s);
        } else if(!cours.plans && Object.values(s.reponses[i.jour]??{}).some(Boolean)){
          const choix=await proposer(s,i.jour,s.clips.filter(c=>c.date.jour===i.jour),signal,'Conserve cet angle : '+i.angle+'. Applique les précisions de la personne.');
          cours.plans=choix.plans;sauver(s);
        }
        const projetValide=()=>{signal.throwIfAborted();projet(s);};
        const plans=cours.plans??i.plans;
        const revision=await rendre(P,preparerPlans(s,{plans}),{...cours,titre:i.titre,format:s.format,signal,progres:(faits,total)=>{s.progression={faits,total,courant:i.titre};projetValide();}});
        projetValide();
        const v={numero:cours.numero,nom:cours.nom,revision,le:maintenant().toISOString(),moteur:iaPermises.includes(s.ia)&&!['local','auto'].includes(s.ia)?s.ia:'auto'};
        i.versions.push(v);i.plans=plans;i.en_cours=null;i.etat='livree';s.derniere_livraison=revision;sauver(s);
        try {analyser(s,v,v.moteur,true);}catch{ s.avertissement='Relance l’analyse depuis la vidéo livrée.'; }
        for(const prevenir of auditeurs){try{prevenir();}catch{/* Le film est déjà livré. */}}
      } catch(e) {
        if(!signal.aborted){i.etat='erreur';i.erreur=messagePublic(e);}
        throw e;
      }
    });
  }
  function idee(s,id){const i=s.idees.find(x=>x.id===id);if(!i)throw new Error('Cette idée a changé. Actualise le carnet.');return i;}
  function film(s,a){const i=idee(s,a.idee),v=derniere(i);if(!v || !a.revision || a.revision!==v.revision || fichierLivre(projet(s),v.nom)!==v.revision)throw new Error('Rouvre la dernière version de la vidéo.');return {i,v};}
  function fichier(id,a){const s=obtenir(id),{v}=film(s,a);return {chemin:path.join(s.projet,'vidéos',v.nom),nom:v.nom};}
  async function copier(id,a){
    const s=obtenir(id),{i,v}=film(s,a);
    const existante=v.copie && lireJson(path.join(v.copie,'derush.json'));
    if(existante && existante.cree_le===v.copie_origine && espaceDuProjet({d:existante}).id===s.espace)return {titre:existante.titre};
    const cle=s.id+'/'+v.revision;
    if(!copies.has(cle)){
      const titre=i.titre+' · v'+v.numero;
      const creation=copierMontageVlog(preparerPlans(s,i),{titre,espace:s.espace,format:s.format},()=>film(obtenir(id),a))
        .then(P=>{v.copie=P.racine;v.copie_origine=P.d.cree_le;sauver(s);return {titre:P.d.titre};})
        .finally(()=>copies.delete(cle));
      copies.set(cle,creation);
    }
    return copies.get(cle);
  }
  function agir(id,action,a={}) {
    const s=obtenir(id);
    if(action==='analyse'||action==='note'){const {v}=film(s,a);return analyser(s,v,a.moteur,action==='analyse',a.refaire===true);}
    if(action==='cadence'){
      if(typeof a.active!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.heure))throw new Error('Choisis une heure du PC.');
      s.cadence.active=a.active;s.cadence.heure=a.heure;
    }else if(action==='pause'){
      if(travaux.get(id)?.type!=='lecture')throw new Error('Aucun dérushage en cours.');
      s.phase='pause';travaux.get(id).controle.abort();
    }else if(action==='actualiser'){lecture(s);}
    else if(action==='regler'){
      if(travaux.has(id))throw Error('Mets le dérushage en pause avant de changer d’IA.');
      if(!iaPermises.includes(a.ia)||typeof a.double!=='boolean')throw Error('Choisis les IA de ce carnet.');
      if(a.ia!==s.ia || a.double!==s.double){
        s.ia=a.ia;s.double=a.double;s.jours_faits={};lecture(s);
      }
    }
    else if(action==='repondre'){
      if(!s.questions[a.jour]?.includes(a.question))throw new Error('Cette question a changé.');
      const texte=texteCourt(a.texte,1500);if(!texte)throw new Error('Écris ta réponse.');
      (s.reponses[a.jour]??={})[a.question]=texte;
      if(a.memoriser===true)ajouterLecons([texte],{espace:s.espace,projet:s.titre,source:'personne'});
    }else if(action==='proposer'){
      const clips=s.clips.filter(c=>c.date.jour===a.jour);if(!clips.length)throw new Error('Choisis une journée.');
      tache(s,'redaction',signal=>proposer(s,a.jour,clips,signal));
    }else if(action==='valider'||action==='retoucher'){
      const {i,v}=film(s,a);
      if(action==='valider'){
        if(i.etat==='montage'||analyser(s,v,null,false).etat!=='fini')throw new Error('Attends la note de cette version avant de la valider.');
        const P=projet(s),espace=espaceDuProjet(P);
        if(!ficheDe(P,v.nom)){
          const meta=lireJson(path.join(P.racine,'vidéos',v.nom.replace(/\.mp4$/,'.json')),{});
          const fiche=creerFiche({P,espace,video:{...meta,nom:v.nom,titre:i.titre},version:{n:v.numero,moteur:i.auteur},
            table:{blocs:i.plans.map(()=>({piste:'plan'}))},reponse:i.angle});
          enregistrerFiche(P,fiche,espace);
        }
        v.validee=true;i.etat='validee';
      }else {
        const retouche=texteCourt(a.texte,1200);if(!retouche)throw new Error('Indique le changement souhaité.');
        montage(s,i,{retouche});
      }
    }else{
      const i=idee(s,a.idee);
      if(action==='monter'){
        if(i.etat==='montage')return vue(id);
        if(!['retenue','erreur'].includes(i.etat))throw new Error('Choisis une idée retenue à monter.');
        montage(s,i,{reprise:i.etat==='erreur'&&!!i.en_cours});
      }else if(['retenir','ecarter','reouvrir'].includes(action) && ['idee','retenue','ecartee','erreur'].includes(i.etat))
        i.etat={retenir:'retenue',ecarter:'ecartee',reouvrir:'idee'}[action];
      else throw new Error('Cette action ne correspond plus à la proposition.');
    }
    sauver(s);return vue(id);
  }
  async function surveiller(s){
    if(ferme||!s.cadence.active||s.phase!=='pret'||travaux.has(s.id)||surveilles.has(s.id))return;
    const heure=+maintenant();
    if(heure-(derniersControles.get(s.id)??0)<15*60000)return;
    derniersControles.set(s.id,heure);surveilles.add(s.id);
    try{
      const annule=()=>ferme||!s.cadence.active||s.phase!=='pret'||travaux.has(s.id);
      const marque=await signatureTournage(s.source,exclusions(s),annule);
      if(marque && marque!==s.signature && !annule() && existe(s))lecture(s);
    }catch{ /* Un disque débranché sera revérifié. */ }
    finally{surveilles.delete(s.id);}
  }
  function verifierHorloge() {
    if(ferme)return;
    for(const s of carnets.values()){
      if(travaux.has(s.id)||!existe(s))continue;
      try{
        const interrompue=s.idees.find(i=>i.etat==='montage'&&i.en_cours);
        if(interrompue){montage(s,interrompue,{reprise:true});continue;}
        if(['lecture','redaction'].includes(s.phase)){lecture(s);continue;}
        for(const i of s.idees){const v=derniere(i);if(v && !v.validee && v.soumise!==instance && i.etat==='livree'){
          const r=analyser(s,v,null,false);
          if(r.etat==='rien')analyser(s,v,null,true);
          else v.soumise=instance;
        }}
        const d=maintenant();
        if(s.phase==='pret' && s.cadence.active && s.cadence.dernier!==horaire(d) && heureDe(d)>=s.cadence.heure){
          const i=s.idees.find(x=>x.etat==='retenue');if(i){montage(s,i,{auto:true});continue;}
        }
        void surveiller(s);
      }catch{ /* Un disque débranché attend le prochain passage. */ }
    }
  }
  function demarrer(){if(!horloge){horloge=setInterval(verifierHorloge,30000);horloge.unref();verifierHorloge();}}
  function fermer(){ferme=true;clearInterval(horloge);for(const j of travaux.values())j.controle.abort();}
  function occupeProjet(chemin){
    for(const s of carnets.values()){
      if(s.projet!==chemin)continue;
      if(travaux.has(s.id))return true;
      for(const i of s.idees){
        const v=derniere(i);if(!v)continue;
        if(copies.has(s.id+'/'+v.revision))return true;
        try{if(['mesures','ia'].includes(analyser(s,v,null,false).etat))return true;}catch{/* Une livraison enlevée ne travaille plus. */}
      }
    }
    return false;
  }
  function carnetDuProjet(P){
    const s=[...carnets.values()].find(c=>c.projet===P.racine && c.origine===P.d.cree_le);
    if(!s || !existe(s))throw Error('Ouvre le projet du carnet de vlogs dans la bibliothèque de Dérush.');
    return s.id;
  }
  function ecouterLivraisons(fn){auditeurs.add(fn);return ()=>auditeurs.delete(fn);}
  return {creer,liste,vue,agir,fichier,copier,demarrer,fermer,verifierHorloge,carnetDuProjet,occupeProjet,ecouterLivraisons,occupe:()=>travaux.size>0||copies.size>0,attendre:id=>travaux.get(id)?.fin??Promise.resolve()};
}
