// Un carnet par dossier et par espace. Les autorisations et la file quotidienne restent sur cet ordinateur.
// Dans l'ordre du fichier : ce qu'on dit à la personne, les propositions d'une journée, la lecture du dossier,
// le montage, les vidéos livrées, les gestes de la personne (agir), puis l'horloge qui reprend un travail coupé
// et tient la cadence.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {RACINE_BIBLIO, creerDossierProjet} from './bibliotheque.mjs';
import {Projet} from './projet.mjs';
import {ecrireJson,lireJson,effacer} from './outils.mjs';
import {noterErreur} from './journal.mjs';
import {apprend,espaceDuProjet,trouverEspace} from './espaces.mjs';
import {ajouterLecons} from './carnet.mjs';
import {creerFiche,enregistrerFiche,ficheDe} from './fiches.mjs';
import {QUOTA_ATTEINT} from './quotas.mjs';
import {memoriserVlog,memoireDe,filtreEpisodes,passagesInedits,consignesDeMemoire} from './memoire-montage.mjs';
import {fichierSource,empreinteVlog,repererVlogs,reperesJour,signatureTournage} from './vlogs-reperage.mjs';
import {redigerJour,ebauches,texteCourt,jourEnClair} from './vlogs-redaction.mjs';
import {copierMontageVlog,monterVlog,preparerPlans,revueReseaux} from './vlogs-montage.mjs';
import {fichierLivre} from './livraison.mjs';
import {creerExplorations} from './histoires-vlogs.mjs';

const nouvelleCle=()=>randomUUID().replaceAll('-','').slice(0,20);
const horaire=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const heureDe=d=>[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
const phaseIdee={idee:'Proposée',retenue:'Retenue',ecartee:'Écartée',montage:'Montage en cours',livree:'À revoir',validee:'Validée',erreur:'Montage à reprendre'};
const iaPermises=['auto','local','claude','codex','gemini'];
/** Deux montages automatiques ratés dans la journée : la cadence attend le lendemain au lieu d'user toute la file. */
const ESSAIS_CADENCE_PAR_JOUR=2;
/** Une idée que la cadence n'a pas pu monter est retentée les jours suivants, trois fois en tout. */
const ESSAIS_PAR_IDEE=3;

// ——— ce qu'on dit à la personne ———
const FICHIER_INTROUVABLE='Un fichier est introuvable : déplacé, supprimé, ou sur un disque débranché. Vérifie le dossier de tournage, puis actualise le carnet.';
const FICHIER_TENU='Un fichier est protégé ou tenu par un autre programme. Ferme ce programme, puis réessaie.';
const DISQUE_PLEIN='Le disque est plein. Libère de la place, puis réessaie.';
const MESSAGES_DU_SYSTEME={ENOENT:FICHIER_INTROUVABLE,ENOTDIR:FICHIER_INTROUVABLE,EACCES:FICHIER_TENU,EPERM:FICHIER_TENU,EBUSY:FICHIER_TENU,
  ENOSPC:DISQUE_PLEIN,EDQUOT:DISQUE_PLEIN};
const QUOTA='Cette IA a atteint son quota. Sur le PC, choisis-en une autre dans « Options du carnet », ou réessaie après sa recharge.';
const MOTEUR_ABSENT='Le moteur vidéo (FFmpeg) est introuvable. Relance l’installation de Dérush, puis réessaie.';
const MOTEUR_MUET='Le moteur vidéo ne répondait plus : Dérush l’a arrêté. Vérifie que le disque des rushs répond, puis relance.';
const MOTEUR_EN_ECHEC='Le moteur vidéo n’a pas pu lire ou encoder un rush : fichier abîmé, format inattendu ou disque plein. '+
  'Vérifie le dossier de tournage, puis réessaie.';
const PANNE_DU_PC='Le PC n’a pas pu lire un fichier ou lancer le moteur vidéo. Vérifie le dossier de tournage et les connexions.';
// Un chemin Unix se reconnaît aussi entre apostrophes ou parenthèses (« open '/Users/…' », comme l'écrit Node) : il
// passait sinon dans l'avertissement du carnet, que lisent le téléphone et l'IA de la porte.
const CHEMIN_DU_PC=/[A-Za-z]:[\\/]|(?<![\w/:.])\/[^\s]+\/|\\\\[^ ]+\\/;
const LIVRAISON_ABSENTE='Le MP4 de cette version n’est plus dans le projet : il a été déplacé ou supprimé. '+
  'Remets-le dans le dossier « vidéos » du projet, remonte la vidéo, ou écarte l’idée.';
const ATTENTE_DU_DOSSIER='Le montage du jour attend le dossier de tournage : rebranche son disque, le montage partira tout seul.';
/** Ce qu'on dit à la personne quand une opération échoue : la cause et le geste à faire, jamais un code ni un chemin du PC. */
function messagePublic(e) {
  const message=texteCourt(e?.message,380);
  if(QUOTA_ATTEINT.test(message))return QUOTA;
  if(MESSAGES_DU_SYSTEME[e?.code])return MESSAGES_DU_SYSTEME[e.code];
  if(/^Fichier introuvable \(/.test(message))return FICHIER_INTROUVABLE;
  if(/Impossible de lancer ff(mpeg|probe)/i.test(message))return MOTEUR_ABSENT;
  if(/ne répondait plus/.test(message))return MOTEUR_MUET;
  if(/a échoué \(code/.test(message))return MOTEUR_EN_ECHEC;
  if(e?.code || CHEMIN_DU_PC.test(message))return PANNE_DU_PC;
  return message || 'Cette opération a été interrompue.';
}
/** Garde l'erreur au journal de Dérush (« Signaler un bug »), où noterErreur retire ce qui est personnel. */
function journaliser(e,ou,source='programme') {
  noterErreur({source,message:e?.message??String(e),detail:typeof e?.code==='string'?e.code:null,ou:'carnet de vlogs · '+ou});
}
/** Une erreur du système (un code, un chemin) devient une phrase pour l'écran ; le détail reste au journal. */
function erreurPublique(e,ou) {
  if(typeof e?.code!=='string')return e;
  journaliser(e,ou);
  return new Error(messagePublic(e));
}
/** Ce que le carnet rend à ses écrans (PC, téléphone, IA) ne laisse jamais passer une erreur brute du système. */
function enClair(ou,geste) {
  return (...args)=>{
    try {
      const r=geste(...args);
      return r instanceof Promise ? r.catch(e=>{throw erreurPublique(e,ou);}) : r;
    } catch(e) { throw erreurPublique(e,ou); }
  };
}

// ——— les idées et les dossiers ———
function groupes(clips) {
  const jours=new Map();
  for(const c of clips){if(!jours.has(c.date.jour))jours.set(c.date.jour,[]);jours.get(c.date.jour).push(c);}
  return jours;
}
const derniere=i=>i.versions?.at(-1);
/** Une proposition que la personne n'a pas encore triée. Une idée qui a une vidéo n'en est plus jamais une. */
const enAttente=i=>!i.jours&&i.etat==='idee' && !i.versions?.length;
/** Où retourne une idée qui a déjà une vidéo : validée si sa dernière version l'est, sinon à revoir. */
const etatLivre=i=>derniere(i).validee?'validee':'livree';
/** La vidéo de cette idée attend-elle d'être revue ou gardée alors que son MP4 a quitté le projet ? */
const videoPerdue=i=>['livree','validee'].includes(i.etat) && !!derniere(i)?.absente;
/** Le vrai chemin d'un dossier, avec la casse du disque : « c:\rushs » et « C:\Rushs » sont le même tournage. */
function cheminReel(chemin) {
  let reel;
  try { reel=fs.realpathSync(chemin); } catch { return chemin; }
  // La lecture native rend la casse du disque, mais aussi l'adresse réseau d'un lecteur monté : on ne lui prend que la casse.
  try {
    const natif=fs.realpathSync.native(chemin);
    return natif.toLowerCase()===reel.toLowerCase() ? natif : reel;
  } catch { return reel; }
}
/** Deux chemins mènent-ils au même dossier du disque (une autre casse, un raccourci vers le même endroit) ? */
function memeDossier(a,b) {
  if(a===b)return true;
  try { return fs.realpathSync.native(a)===fs.realpathSync.native(b); } catch { return false; }
}
function sousDossiers(parent,debut) {
  try { return fs.readdirSync(parent,{withFileTypes:true}).filter(e=>e.isDirectory() && e.name.startsWith(debut)).map(e=>path.join(parent,e.name)); }
  catch { return []; }
}
/** Un carnet écrit par une version précédente : une idée qui a une vidéo ne reste pas rangée parmi les propositions. */
function remettreEnOrdre(s) {
  for(const i of s.idees){
    i.versions??=[];
    if(i.etat==='idee' && i.versions.length)i.etat=etatLivre(i);
  }
  return s;
}

export function creerCarnetsVlogs({racine=path.join(DOSSIER_SUPPORT,'vlogs'), vivant=()=>null, reperer=repererVlogs, rediger=redigerJour,
  rendre=monterVlog, revue=revueReseaux, maintenant=()=>new Date()}={}) {
  const carnets=new Map(), travaux=new Map(), copies=new Map(), surveilles=new Set(), derniersControles=new Map(), instance=nouvelleCle();
  const auditeurs=new Set(), ranges=new Set(), incidents=new Map();
  let ferme=false, horloge, noteAuto=null;
  const dossier=s=>path.join(racine,s.id);
  // Le projet du carnet et la bibliothèque ne sont jamais lus comme des rushs, quelle que soit l'écriture de leur chemin.
  const exclusions=s=>[...new Set([s.projet,RACINE_BIBLIO].flatMap(c=>[c,cheminReel(c)]))];
  const sauver=s=>ecrireJson(path.join(dossier(s),'carnet.json'),s);
  /** Garde au journal une panne qui se répète (l'horloge repasse toutes les trente secondes) : une ligne par cause. */
  function noterIncident(cle,e,ou,source) {
    const cause=String(e?.message??e);
    if(incidents.get(cle)===cause)return;
    incidents.set(cle,cause);journaliser(e,ou,source);
  }
  /** Enregistre sans interrompre ce qui suit : un refus du disque va au journal, le prochain changement réessaie. */
  function sauverSansRisque(s){try{sauver(s);}catch(e){noterIncident(s.id+'/disque',e,'enregistrement du carnet');}}
  for(const id of fs.existsSync(racine)?fs.readdirSync(racine):[]) {
    if(!/^[a-f0-9]{24}$/.test(id))continue;
    const s=lireJson(path.join(racine,id,'carnet.json')); if(s?.id===id && s.projet && Array.isArray(s.idees))carnets.set(id,remettreEnOrdre(s));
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
  const explorations=creerExplorations({obtenir,dossier,espace:s=>espaceDuProjet(projet(s)),rediger,sauver,travaille:id=>ferme||travaux.has(id),erreur:messagePublic});
  const ideesJour=(s,jour)=>s.idees.filter(i=>!i.jours&&i.jour===jour);
  function liste() {
    return [...carnets.values()].filter(existe).map(s=>({id:s.id,titre:s.titre,espace:trouverEspace(s.espace)?.nom,phase:s.phase,
      a_revoir:s.idees.filter(i=>i.etat==='livree').length,livraison:s.derniere_livraison??null,retenues:s.idees.filter(i=>i.etat==='retenue').length}));
  }
  function vue(id,{jour:choisi,limite}={}) {
    const s=obtenir(id), jours=[], ensemble=groupes(s.clips), travail=travaux.get(id);
    const courant=ensemble.has(choisi)?choisi:ensemble.keys().next().value;
    const nombre=Math.max(1,Math.floor(Number(limite))||80);
    for(const [jour,clips] of ensemble){
      jours.push({jour,nombre:clips.length,de:clips[0].date.local.slice(11,16),a:clips.at(-1).date.local.slice(11,16),
        moments:(jour===courant?clips.slice(0,nombre):[]).map(c=>({nom:c.nom,heure:c.date.heure?c.date.local.slice(11,16):null,
          source:c.date.source,certitude:c.date.sur,fuseau:c.date.fuseau,gps:c.date.gps,resume:c.resume||'',duree:c.duree})),
        questions:s.questions[jour]??[],reponses:s.reponses[jour]??{}});
    }
    return {id:s.id,titre:s.titre,phase:s.phase,espace:trouverEspace(s.espace)?.nom,espace_id:s.espace,progression:s.progression,
      modeles:s.modeles??[],erreurs:s.erreurs??[],avertissement:s.avertissement,
      cadence:s.cadence,format:s.format,ia:s.ia,double:s.double,apprentissage:apprend(trouverEspace(s.espace)),jours,
      occupation:travail?.type??null,arret:!!travail?.arret,idees:s.idees.map(ideePublique)};
  }
  function ideePublique(i) {
    // Une vidéo à revoir dont le MP4 a disparu le dit sur sa carte, avec ce que la personne peut faire.
    const sansFichier=i.etat==='livree' && videoPerdue(i);
    return {id:i.id,jour:i.jour,...(i.jours?{jours:i.jours}:{}),titre:i.titre,angle:i.angle,etat:i.etat,libelle:sansFichier?'Vidéo introuvable':phaseIdee[i.etat],auteur:i.auteur,
      plans:i.plans.length,duree:Math.round(i.plans.reduce((a,p)=>a+p.a-p.de,0)),version:versionPublique(derniere(i)),
      erreur:i.erreur??(sansFichier?LIVRAISON_ABSENTE:null)};
  }
  function versionPublique(v){
    if(!v)return null;
    return {numero:v.numero,nom:v.nom,revision:v.revision,le:v.le,moteur:v.moteur,validee:!!v.validee,absente:!!v.absente};
  }
  /** Lance un travail de fond pour ce carnet : un seul à la fois, que son `controle` peut arrêter. */
  function tache(s,type,faire) {
    if(ferme || travaux.has(s.id))throw new Error('Une opération est déjà en cours dans ce carnet.');
    const controle=new AbortController(), job={type,controle};
    travaux.set(s.id,job);
    job.fin=Promise.resolve().then(()=>faire(controle.signal)).catch(e=>{
      if(controle.signal.aborted)return;
      journaliser(e,type);
      s.avertissement=messagePublic(e);
      if(s.phase==='lecture'||s.phase==='redaction')s.phase='interrompu';
    }).finally(()=>{travaux.delete(s.id);sauverSansRisque(s);});
    return job;
  }

  // ——— les propositions d'une journée ———
  /** Interroge l'IA du carnet sur une journée. Lève une erreur si elle ne répond pas : l'appelant choisit le repli. */
  function demanderRecits(s,jour,reperes,signal,{reponses,retouche='',actuel=null,histoire=null}) {
    const dejaTriees=s.idees.filter(i=>i.etat!=='idee').slice(-24).map(i=>({titre:i.titre,choix:phaseIdee[i.etat]}));
    return rediger({cache:dossier(s),reperes,jour,espace:espaceDuProjet(projet(s)),reponses,ia:s.ia,retouche,actuel,signal,histoire,historique:dejaTriees,
      verifier:()=>projet(s),
      progres:(lot,total)=>{s.progression.courant=jourEnClair(jour)+' · sélection '+lot+' / '+total;}});
  }
  /** Les questions d'une journée : celles déjà répondues, celles de l'IA, puis ce que les rushs ne disent pas. */
  function poserQuestions(s,jour,clips,deLIA=[]) {
    const questions=deLIA.length?[...deLIA]:['Qu’est-ce qui comptait pour toi pendant cette journée ?'];
    const dateIncertaine=clips.some(c=>c.date.source==='fichier'||c.date.sur==='ordinateur');
    if(dateIncertaine)questions.push('La date ou le fuseau de certains rushs est incertain. Quand les as-tu tournés ?');
    if(!clips.some(c=>c.date.gps))questions.push('Où ces scènes ont-elles été tournées ?');
    s.questions[jour]=[...new Set([...Object.keys(s.reponses[jour]??{}),...questions])];
  }
  /** Remplace les propositions en attente d'une journée. Une idée retenue, écartée ou montée ne bouge jamais. */
  function remplacerPropositions(s,jour,r,reponsesVues) {
    const gardees=ideesJour(s,jour).filter(i=>!enAttente(i));
    const doublon=x=>gardees.some(g=>g.titre===x.titre || JSON.stringify(g.plans)===JSON.stringify(x.plans));
    s.idees=s.idees.filter(i=>i.jour!==jour || !enAttente(i));
    for(const x of r.idees){
      if(!doublon(x))s.idees.push({...x,id:nouvelleCle(),jour,auteur:r.auteur,etat:'idee',versions:[],reponses_vues:reponsesVues});
    }
  }
  /**
   * Écrit les propositions d'une journée et rend true quand l'IA les a écrites. Si elle ne répond pas, ses propositions
   * précédentes restent telles quelles ; une journée qui n'en a pas reçoit des ébauches dans l'ordre du tournage.
   */
  async function proposer(s,jour,clips,signal) {
    const e=espaceDuProjet(projet(s)), bruts=reperesJour(dossier(s),clips), reponses={...(s.reponses[jour]??{})};
    const fichiers=new Map(clips.map(c=>[c.id,c.rel]));
    const reperes=passagesInedits(e,bruts,id=>fichierSource(s.source,fichiers.get(id)));
    if(bruts.length&&!reperes.length){
      s.avertissement='Les extraits du '+jourEnClair(jour)+' figurent déjà dans les épisodes mémorisés.';
      remplacerPropositions(s,jour,{idees:[]},empreinteVlog(reponses));
      sauver(s);return true;
    }
    let r, parIA=true;
    try { r=await demanderRecits(s,jour,reperes,signal,{reponses}); }
    catch(e) {
      if(signal.aborted)throw e;
      noterIncident(s.id+'/ia',e,'rédaction d’une journée','ia');
      parIA=false;
      const date=jourEnClair(jour);
      if(ideesJour(s,jour).some(i=>enAttente(i) && i.auteur!=='Chronologie')){
        s.avertissement='L’IA n’a pas répondu pour le '+date+' : tes propositions actuelles sont gardées. '+messagePublic(e);
        sauver(s);return false;
      }
      s.avertissement='Rédaction IA indisponible pour le '+date+'. Dérush propose des ébauches dans l’ordre du tournage. '+messagePublic(e);
      r={auteur:'Chronologie',idees:ebauches(jour,reperes),questions:[]};
    }
    signal.throwIfAborted();projet(s);
    poserQuestions(s,jour,clips,r.questions);
    const filtre=filtreEpisodes(e);
    const idees=r.idees.filter(i=>!filtre.recit(i.titre,i.angle));
    if(idees.length!==r.idees.length)s.avertissement='Une anecdote proche d’un épisode mémorisé a été écartée. Tu peux modifier sa fiche dans Réalisation → Ma mémoire.';
    remplacerPropositions(s,jour,{...r,idees},empreinteVlog(reponses));
    sauver(s);
    return parIA;
  }

  // ——— la lecture du dossier ———
  /**
   * Ce dont dépendent les propositions d'une journée : l'IA choisie, ses rushs, leur lecture tant qu'elle reste
   * incomplète, et les réponses de la personne. Un rush illisible ailleurs dans le dossier ne touche pas cette journée.
   */
  function signatureJournee(s,jour,clips) {
    const base=[s.ia,s.double,s.modeles,clips.map(c=>c.id),s.reponses[jour]??{}];
    const consignes=consignesDeMemoire(trouverEspace(s.espace));
    if(consignes)base.push(empreinteVlog(consignes));
    const incompletes=clips.filter(c=>c.avertissements?.length).map(c=>[c.id,c.avertissements]);
    return empreinteVlog(incompletes.length?[...base,incompletes]:base);
  }
  /** Une journée est à rédiger quand ses rushs ou ses réponses ont changé, ou tant que l'IA n'a pas pu l'écrire. */
  const journeeARediger=(s,jour,signature)=>s.jours_faits[jour]!==signature || !ideesJour(s,jour).some(i=>i.auteur!=='Chronologie');
  function lecture(s) {
    if(travaux.has(s.id))throw new Error('Le carnet travaille déjà.');
    s.phase='lecture';s.avertissement=null;sauver(s);
    tache(s,'lecture',async signal=>{
      const r=await reperer({base:s.source,cache:dossier(s),exclure:exclusions(s),double:s.double,signal,
        annule:()=>signal.aborted,noter:p=>{s.progression=p;}});
      if(!r||signal.aborted)return;
      projet(s);
      Object.assign(s,{clips:r.clips,erreurs:r.erreurs,modeles:r.modeles,signature:r.signature,phase:'redaction',
        progression:{faits:r.total,total:r.total,courant:''}});
      derniersControles.set(s.id,+maintenant());
      const jours=groupes(s.clips);
      s.idees=s.idees.filter(i=>!enAttente(i)||jours.has(i.jour));
      for(const [jour,clips] of jours) {
        const signature=signatureJournee(s,jour,clips);
        if(!journeeARediger(s,jour,signature))continue;
        signal.throwIfAborted();s.progression.courant=jourEnClair(jour);sauver(s);
        const parIA=await proposer(s,jour,clips,signal);
        s.jours_faits[jour]=parIA?signature:null;sauver(s);
      }
      s.progression.courant='';s.phase='pret';sauver(s);
    });
  }
  function creer({source,espace='moi',ia='auto',double=true,format='horizontal'}) {
    if(typeof source!=='string'||!path.isAbsolute(source))throw new Error('Choisis le dossier de tournage sur le PC.');
    if(!fs.existsSync(source))throw new Error('Ce dossier est introuvable sur le PC. Vérifie son chemin, ou rebranche son disque.');
    const base=cheminReel(source);
    const reglagesValides=trouverEspace(espace) && iaPermises.includes(ia) && ['horizontal','vertical'].includes(format);
    if(!fs.statSync(base).isDirectory() || !reglagesValides)throw new Error('Vérifie le dossier et les réglages de ce carnet.');
    const id=empreinteVlog([base,espace]);
    // Le même dossier écrit autrement (une autre casse, un raccourci) retrouve son carnet au lieu d'en ouvrir un second.
    const ancien=carnets.get(id)??[...carnets.values()].find(c=>c.espace===espace && memeDossier(c.source,base));
    if(ancien && existe(ancien))return {...vue(ancien.id),deja:true};
    if(ancien && travaux.has(ancien.id))throw new Error('Ce carnet termine une opération. Réessaie dans un instant.');
    // Le projet de l'ancien carnet est parti (corbeille, autre espace) : on repart d'un projet neuf. Ses vidéos vivaient
    // dans ce projet ; les réponses de la personne et la lecture des rushs, elles, servent encore.
    const titre='Vlogs · '+(path.basename(base)||'Tournage'),P=new Projet(creerDossierProjet(titre));P.appliquer({espace});
    const s={id:ancien?.id??id,titre,source:base,projet:P.racine,origine:P.d.cree_le,espace,ia,double:double===true,format,phase:'lecture',clips:[],idees:[],
      reponses:ancien?.reponses??{},questions:{},jours_faits:{},
      cadence:{active:false,heure:'09:00',dernier:null},progression:{faits:0,total:0,courant:''}};
    carnets.set(s.id,s);sauver(s);lecture(s);
    return ancien?{...vue(s.id),recree:true}:vue(s.id);
  }

  // ——— le montage ———
  function analyser(s,v,moteur,lancer,refaire=false) {
    const r=revue(projet(s),{video:v.nom,revision:v.revision,moteur:moteur||v.moteur,refaire},lancer);
    if(lancer){if(r.lance && moteur)v.moteur=moteur;v.soumise=instance;sauver(s);}
    return r;
  }
  /** La personne a-t-elle précisé quelque chose depuis que cette idée a été écrite ? */
  function precisionsNouvelles(s,i) {
    if(i.jours)return false;
    const reponses=s.reponses[i.jour]??{};
    return Object.values(reponses).some(Boolean) && i.reponses_vues!==empreinteVlog(reponses);
  }
  /**
   * Fait reprendre une idée par l'IA à partir de son montage actuel (titre, angle, plans), pour qu'elle n'y change que
   * ce qui est demandé. Sans `demande`, elle l'ajuste seulement aux réponses de la personne. Rend les nouveaux plans.
   */
  async function reprendrePlans(s,i,signal,demande='') {
    const jours=i.jours??[i.jour],clips=s.clips.filter(c=>jours.includes(c.date.jour));
    const reponses=i.jours?Object.fromEntries(jours.map(j=>[j,s.reponses[j]??{}])):{...(s.reponses[i.jour]??{})};
    const actuel={titre:i.titre,angle:i.angle,plans:i.plans.map(p=>({id:p.id,de:p.de,a:p.a}))};
    const histoire=i.jours?{theme:i.titre,duree_s:i.plans.reduce((n,x)=>n+x.a-x.de,0)}:null;
    let reperes=reperesJour(dossier(s),clips);
    if(histoire){
      const dates=new Map(clips.map(c=>[c.id,c.date.jour]));
      reperes=reperes.map(r=>({...r,jour:dates.get(r.rush)}));
      const gardes=i.plans.map(p=>{
        const source=reperes.find(x=>p.rush===x.rush&&p.de>=x.de&&p.a<=x.a);
        if(!source)throw Error('Un extrait du récit a changé. Vérifie le dossier.');
        return {...source,...p};
      });
      const ids=new Set(gardes.map(p=>p.id));
      reperes=[...gardes,...reperes.filter(r=>!ids.has(r.id))];
    }
    const r=await demanderRecits(s,histoire?'Plusieurs journées':i.jour,reperes,signal,{reponses,retouche:demande,actuel,histoire});
    signal.throwIfAborted();projet(s);
    const plans=r.idees[0]?.plans;
    if(!plans?.length)throw new Error('L’IA n’a proposé aucun passage vérifiable.');
    if(histoire&&new Set(plans.map(p=>clips.find(c=>c.id===p.rush)?.date.jour)).size<2)
      throw Error('La retouche a perdu les autres journées. Le dernier film est conservé.');
    i.en_cours.reponses_vues=empreinteVlog(reponses);
    return plans;
  }
  /**
   * Les plans du montage. Sans demande de la personne, ce sont ceux de la proposition : la vidéo dure ce que sa carte
   * annonçait. L'IA n'est rappelée que pour une retouche, ou si la personne a répondu à une question depuis ; dans ce
   * second cas, une IA en panne n'empêche pas le montage.
   */
  async function plansAMonter(s,i,signal) {
    if(i.en_cours.retouche)return reprendrePlans(s,i,signal,i.en_cours.retouche);
    if(!precisionsNouvelles(s,i))return i.plans;
    try { return await reprendrePlans(s,i,signal); }
    catch(e) {
      if(signal.aborted)throw e;
      noterIncident(s.id+'/ia',e,'précisions avant le montage','ia');
      s.avertissement='L’IA n’a pas pu appliquer tes dernières précisions : le montage suit les plans de la proposition. '+messagePublic(e);
      return i.plans;
    }
  }
  /** La cadence compte une journée comme servie : une vidéo livrée, ou un montage que la personne a arrêté elle-même. */
  function servirCadence(s,jour){if(jour && !(s.cadence.dernier>jour))s.cadence.dernier=jour;}
  /** Range le MP4 fini dans l'idée, demande sa note et prévient les écrans qui attendent une livraison. */
  function livrer(s,i,revision) {
    const cours=i.en_cours;
    const v={numero:cours.numero,nom:cours.nom,revision,le:maintenant().toISOString(),moteur:['claude','codex','gemini'].includes(s.ia)?s.ia:'auto'};
    i.versions.push(v);i.plans=cours.plans;i.en_cours=null;i.etat='livree';
    if(i.jours){
      i.jours=[...new Set(i.plans.map(p=>s.clips.find(c=>c.id===p.rush)?.date.jour).filter(Boolean))].sort();
      i.jour=i.jours[0]??i.jour;
    }
    if(cours.reponses_vues)i.reponses_vues=cours.reponses_vues;
    // La cadence ne compte sa journée qu'ici : un montage raté ne prend pas la place de la vidéo du jour.
    servirCadence(s,cours.auto);
    // Le film est livré : un disque qui refuse d'enregistrer le carnet ne doit pas le faire passer pour un échec.
    s.derniere_livraison=revision;sauverSansRisque(s);
    try { analyser(s,v,v.moteur,true); }
    catch(e) { journaliser(e,'note après la livraison');s.avertissement='La note n’a pas pu démarrer. Relance l’analyse depuis la vidéo livrée.'; }
    for(const prevenir of auditeurs){try{prevenir();}catch{/* Le film est déjà livré. */}}
  }
  /** Le montage d'une idée, du choix des plans à la livraison du MP4 dans le projet du carnet. */
  async function monterIdee(s,i,signal) {
    const cours=i.en_cours, P=projet(s);
    if(!cours.plans){cours.plans=await plansAMonter(s,i,signal);sauver(s);}
    const projetValide=()=>{signal.throwIfAborted();projet(s);};
    const suivre=(faits,total)=>{s.progression={faits,total,courant:i.titre};projetValide();};
    const revision=await rendre(P,preparerPlans(s,{plans:cours.plans}),{...cours,titre:i.titre,format:s.format,signal,progres:suivre});
    projetValide();
    livrer(s,i,revision);
  }
  /** Un montage qui n'aboutit pas : la cause est dite sur la carte de l'idée, ou l'idée retourne d'où elle venait. */
  function finirMontageRate(s,i,e,job) {
    if(!job.controle.signal.aborted){
      // L'idée garde son montage en cours : « Réessayer » repart des mêmes plans et du même nom de fichier.
      i.etat='erreur';i.erreur=messagePublic(e);journaliser(e,'montage','rendu');
    }else if(job.arret){
      // La personne a arrêté ce montage : la cadence n'insiste pas aujourd'hui.
      servirCadence(s,i.en_cours?.auto);
      i.en_cours=null;i.etat=derniere(i)?etatLivre(i):'retenue';
    }
    // Sinon Dérush se ferme : l'idée reste « en montage » et reprendra au prochain lancement.
  }
  /** `auto` est le jour de la cadence qui lance ce montage (« 2026-12-04 ») ; rien quand la personne le demande. */
  function montage(s,i,{auto=null,reprise=false,retouche=''}={}) {
    if(travaux.has(s.id))throw new Error('Le carnet travaille déjà.');
    if(!reprise && !['retenue','erreur','livree','validee'].includes(i.etat))throw new Error('Retiens d’abord cette idée.');
    if(!reprise){
      const numero=(derniere(i)?.numero??0)+1, nom='vlog-'+i.id+'-v'+numero+'.mp4';
      // Une version arrêtée ou tombée en panne juste après son rendu a pu laisser son MP4 dans le projet. Jamais livré,
      // il n'est pas repris à la place des plans de cette nouvelle version : une retouche livrait l'ancienne vidéo.
      fs.rmSync(path.join(s.projet,'vidéos',nom),{force:true});
      i.en_cours={nom,numero,retouche};
    }
    if(auto)Object.assign(i.en_cours,{auto,essais:(i.en_cours.essais??0)+1});
    i.etat='montage';i.erreur=null;sauver(s);
    const job=tache(s,'montage',signal=>monterIdee(s,i,signal).catch(e=>finirMontageRate(s,i,e,job)));
  }

  // ——— les vidéos livrées ———
  /**
   * Compare la dernière version d'une idée avec son MP4 sur le disque. La personne peut l'avoir déplacé, supprimé ou
   * remis : le carnet le note (version.absente) au lieu de se bloquer, et reprend l'empreinte d'un fichier revenu ou
   * modifié, dont la note est alors à refaire. Rend true quand la version a changé.
   */
  function controlerLivraison(s,i,P) {
    const v=derniere(i);
    if(!v || i.etat==='montage')return false;
    let actuelle=null;
    try { actuelle=fichierLivre(P??projet(s),v.nom); } catch { /* Le MP4 n'est plus à sa place. */ }
    if(!actuelle){
      if(v.absente)return false;
      v.absente=true;return true;
    }
    if(!v.absente && actuelle===v.revision)return false;
    delete v.absente;
    if(actuelle!==v.revision){v.revision=actuelle;delete v.soumise;}
    return true;
  }
  function idee(s,id){const i=s.idees.find(x=>x.id===id);if(!i)throw new Error('Cette idée a changé. Actualise le carnet.');return i;}
  /** La version que l'écran a sous les yeux : la dernière de l'idée, avec son MP4 inchangé dans le projet. */
  function film(s,a){
    const i=idee(s,a.idee),v=derniere(i);
    if(!v || !a.revision || a.revision!==v.revision)throw new Error('Rouvre la dernière version de la vidéo.');
    if(controlerLivraison(s,i))sauver(s);
    if(v.absente)throw new Error(LIVRAISON_ABSENTE);
    if(a.revision!==v.revision)throw new Error('Cette vidéo a changé sur le disque. Rouvre-la depuis le carnet.');
    return {i,v};
  }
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
  const noteFinie=(s,v)=>{try{return analyser(s,v,null,false).etat==='fini';}catch{return false;}};
  /** La fiche de la vidéo validée : ce que l'espace retient de ce film pour les suivants. */
  function garderFiche(s,i,v) {
    const P=projet(s),espace=espaceDuProjet(P);
    if(ficheDe(P,v.nom))return;
    const meta=lireJson(path.join(P.racine,'vidéos',v.nom.replace(/\.mp4$/,'.json')),{});
    const fiche=creerFiche({P,espace,video:{...meta,nom:v.nom,titre:i.titre},version:{n:v.numero,moteur:i.auteur},
      table:{blocs:i.plans.map(()=>({piste:'plan'}))},reponse:i.angle});
    enregistrerFiche(P,fiche,espace);
  }

  // ——— les gestes de la personne ———
  // Chaque geste modifie le carnet ; agir() l'enregistre et rend la vue. Seule la note rend autre chose : son état.
  const lireNote=lancer=>(s,a)=>{const {v}=film(s,a);return analyser(s,v,a.moteur,lancer,a.refaire===true);};
  function reglerCadence(s,a) {
    if(typeof a.active!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(a.heure))throw new Error('Choisis une heure du PC.');
    Object.assign(s.cadence,{active:a.active,heure:a.heure});
    delete s.cadence.essais;
  }
  /** Le dérushage s'arrête après le rush en cours ; les rushs déjà lus restent en mémoire pour la reprise. */
  function mettreEnPause(s) {
    const job=travaux.get(s.id);
    if(job?.type!=='lecture')throw new Error('Aucun dérushage en cours.');
    s.phase='pause';job.arret=true;job.controle.abort();
  }
  /** Arrête ce que le carnet est en train de faire : le dérushage (mis en pause), une rédaction ou un montage. */
  function arreterTravail(s) {
    const job=travaux.get(s.id);
    if(!job)throw new Error('Le carnet ne travaille pas en ce moment.');
    if(job.type==='lecture')return mettreEnPause(s);
    job.arret=true;job.controle.abort();
  }
  function reglerIA(s,a) {
    if(travaux.has(s.id))throw new Error('Attends la fin du travail en cours, ou arrête-le, avant de changer d’IA.');
    if(!iaPermises.includes(a.ia)||typeof a.double!=='boolean')throw new Error('Choisis les IA de ce carnet.');
    if(a.ia===s.ia && a.double===s.double)return;
    s.ia=a.ia;s.double=a.double;s.jours_faits={};lecture(s);
  }
  function repondre(s,a) {
    if(!s.questions[a.jour]?.includes(a.question))throw new Error('Cette question a changé.');
    const texte=texteCourt(a.texte,1500);if(!texte)throw new Error('Écris ta réponse.');
    (s.reponses[a.jour]??={})[a.question]=texte;
    if(a.memoriser===true)ajouterLecons([texte],{espace:s.espace,projet:s.titre,source:'personne'});
  }
  function reproposer(s,a) {
    const clips=s.clips.filter(c=>c.date.jour===a.jour);if(!clips.length)throw new Error('Choisis une journée.');
    // Une journée que l'IA vient d'écrire n'est pas réécrite à la prochaine lecture du dossier.
    const signature=signatureJournee(s,a.jour,clips);
    tache(s,'redaction',async signal=>{if(await proposer(s,a.jour,clips,signal))s.jours_faits[a.jour]=signature;});
    s.avertissement=null;
  }
  function valider(s,a) {
    const {i,v}=film(s,a);
    if(i.etat==='montage')throw new Error('Une nouvelle version de cette vidéo est en cours de montage. Attends-la pour la valider.');
    // La note aide à décider, elle ne bloque pas : sans IA disponible, la personne valide quand même sa vidéo.
    if(a.sans_note!==true && !noteFinie(s,v))throw new Error('Cette version n’a pas encore de note. Attends-la, ou valide sans note.');
    garderFiche(s,i,v);
    v.validee=true;i.etat='validee';i.en_cours=null;i.erreur=null;
  }
  function retoucher(s,a) {
    const {i}=film(s,a);
    const retouche=texteCourt(a.texte,1200);if(!retouche)throw new Error('Indique le changement souhaité.');
    montage(s,i,{retouche});
  }
  function monter(s,a) {
    const i=idee(s,a.idee);
    if(i.etat==='montage')return;
    controlerLivraison(s,i);
    // Une vidéo dont le MP4 a disparu se remonte avec les mêmes plans, dans une nouvelle version.
    if(!['retenue','erreur'].includes(i.etat) && !videoPerdue(i))throw new Error('Choisis une idée retenue à monter.');
    montage(s,i,{reprise:i.etat==='erreur'&&!!i.en_cours});
  }
  /** Retenir, écarter ou remettre une idée. Une idée qui a déjà une vidéo la garde : elle retourne à sa revue. */
  const trier=choix=>(s,a)=>{
    const i=idee(s,a.idee);
    controlerLivraison(s,i);
    const triable=['idee','retenue','ecartee','erreur'].includes(i.etat);
    if(!triable && !(choix==='ecartee' && videoPerdue(i)))throw new Error('Cette action ne correspond plus à la proposition.');
    i.en_cours=null;i.erreur=null;
    i.etat=choix==='ecartee'||!derniere(i)?choix:etatLivre(i);
  };
  const gestes={analyse:lireNote(true),note:lireNote(false),cadence:reglerCadence,pause:mettreEnPause,arreter:arreterTravail,actualiser:lecture,
    regler:reglerIA,repondre,proposer:reproposer,valider,retoucher,monter,retenir:trier('retenue'),ecarter:trier('ecartee'),reouvrir:trier('idee')};
  function agir(id,action,a={}) {
    const s=obtenir(id);
    if(!Object.hasOwn(gestes,action))throw new Error('Cette action n’existe pas dans cette version de Dérush. Recharge la page.');
    const note=gestes[action](s,a??{});
    if(note)return note;
    sauver(s);
    if(action==='valider'){
      try{
        const e=trouverEspace(s.espace);
        if(apprend(e)&&memoireDe(e).suivre){
          const i=idee(s,a.idee);
          memoriserVlog(s.espace,s.id,i,preparerPlans(s,i));
        }
      }catch(e){noterIncident(s.id+'/memoire',e,'mémoire des épisodes');s.avertissement='Vidéo validée. La mémoire des épisodes n’a pas pu être complétée.';}
    }
    return vue(id);
  }

  // ——— l'horloge : reprendre, contrôler, tenir la cadence ———
  /**
   * Efface ce qu'un arrêt brutal a laissé : les plans encodés d'un montage coupé (« .vlog-… » dans les vidéos du projet)
   * et les dossiers remis à l'IA (« redaction-… »). La liste est prise avant toute reprise : rien de neuf n'y figure.
   */
  function rangerRestes(s) {
    const restes=[...sousDossiers(path.join(s.projet,'vidéos'),'.vlog-'),...sousDossiers(dossier(s),'redaction-')];
    return Promise.all(restes.map(reste=>effacer(reste)));
  }
  /** L'analyse que l'horloge a lancée tourne-t-elle encore ? */
  function noteAutoEnCours() {
    if(!noteAuto)return false;
    try { if(['mesures','ia'].includes(analyser(noteAuto.s,noteAuto.v,null,false).etat))return true; }
    catch { /* La vidéo a changé ou son projet est parti : la place est libre. */ }
    noteAuto=null;return false;
  }
  /**
   * Après un redémarrage, redonne une note aux vidéos livrées qui n'en ont pas : une seule analyse à la fois sur le PC,
   * pour ne pas dépenser le quota d'IA d'un coup. Une vidéo en échec n'arrête jamais les suivantes.
   */
  function relancerNotes(s) {
    for(const i of s.idees){
      const v=derniere(i);
      if(i.etat!=='livree' || !v || v.validee || v.absente || v.soumise===instance)continue;
      try {
        if(analyser(s,v,null,false).etat!=='rien'){v.soumise=instance;continue;}
        if(noteAutoEnCours())return;
        analyser(s,v,null,true);noteAuto={s,v};
      } catch(e) { v.soumise=instance;journaliser(e,'note d’une vidéo livrée'); }
    }
  }
  /** Chaque vidéo livrée est contrôlée pour elle-même : celle dont le MP4 a disparu est signalée, les autres avancent. */
  function controlerLivraisons(s) {
    const P=projet(s);
    let change=false;
    for(const i of s.idees){
      try { change=controlerLivraison(s,i,P)||change; }
      catch(e) { noterIncident(s.id+'/'+i.id,e,'contrôle d’une vidéo livrée'); }
    }
    if(change)sauverSansRisque(s);
    relancerNotes(s);
  }
  /** L'heure du montage quotidien est-elle passée sans vidéo livrée ? Deux essais ratés suffisent pour la journée. */
  function cadenceDue(s,d) {
    const c=s.cadence, jour=horaire(d);
    if(s.phase!=='pret' || !c.active || c.dernier===jour || heureDe(d)<c.heure)return false;
    return !(c.essais?.jour===jour && c.essais.nombre>=ESSAIS_CADENCE_PAR_JOUR);
  }
  /**
   * La prochaine idée de la file : d'abord celle que la cadence n'a pas pu monter un autre jour, puis une idée retenue,
   * et seulement s'il n'y a rien d'autre, celle qu'elle vient de rater aujourd'hui.
   */
  function ideeDuJour(s,jour) {
    const ratees=s.idees.filter(i=>i.etat==='erreur' && i.en_cours?.auto && (i.en_cours.essais??1)<ESSAIS_PAR_IDEE);
    return ratees.find(i=>i.en_cours.auto!==jour)??s.idees.find(i=>i.etat==='retenue')??ratees[0];
  }
  /** Lance le montage du jour. Sans le dossier de tournage (disque débranché), il attend sans rien compter. */
  function monterIdeeDuJour(s,d) {
    const jour=horaire(d), i=ideeDuJour(s,jour);
    if(!i)return false;
    if(!fs.existsSync(s.source)){
      if(s.avertissement!==ATTENTE_DU_DOSSIER){s.avertissement=ATTENTE_DU_DOSSIER;sauverSansRisque(s);}
      return false;
    }
    if(s.avertissement===ATTENTE_DU_DOSSIER)s.avertissement=null;
    s.cadence.essais={jour,nombre:(s.cadence.essais?.jour===jour?s.cadence.essais.nombre:0)+1};
    montage(s,i,{auto:jour,reprise:i.etat==='erreur'});
    return true;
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
  /** Ce que l'horloge fait pour un carnet au repos, dans cet ordre : un travail coupé d'abord, la cadence ensuite. */
  function passageDuCarnet(s) {
    if(!ranges.has(s.id)){ranges.add(s.id);void rangerRestes(s);}
    const interrompue=s.idees.find(i=>i.etat==='montage'&&i.en_cours);
    if(interrompue){montage(s,interrompue,{reprise:true});return;}
    if(['lecture','redaction'].includes(s.phase)){lecture(s);return;}
    controlerLivraisons(s);
    const d=maintenant();
    if(cadenceDue(s,d) && monterIdeeDuJour(s,d))return;
    void surveiller(s);
  }
  function verifierHorloge() {
    if(ferme)return;
    for(const s of carnets.values()){
      if(travaux.has(s.id)||!existe(s))continue;
      // Un carnet en échec n'arrête pas les autres, et sa panne va au journal au lieu d'être tue.
      try { passageDuCarnet(s); } catch(e) { noterIncident(s.id,e,'passage de l’horloge'); }
    }
  }
  function demarrer(){if(!horloge){horloge=setInterval(verifierHorloge,30000);horloge.unref();verifierHorloge();}}
  function fermer(){ferme=true;explorations.fermer();clearInterval(horloge);for(const j of travaux.values())j.controle.abort();}
  function occupeProjet(chemin){
    for(const s of carnets.values()){
      if(s.projet!==chemin)continue;
      if(travaux.has(s.id)||explorations.occupe(s.id))return true;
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
  return {creer:enClair('création du carnet',creer),liste,vue:enClair('lecture du carnet',vue),agir:enClair('geste dans le carnet',agir),
    histoires:enClair('recherche sur plusieurs journées',explorations.commande),extrait:enClair('extrait du carnet',explorations.extrait),
    fichier:enClair('lecture d’une vidéo',fichier),copier:enClair('copie de montage',copier),
    demarrer,fermer,verifierHorloge,carnetDuProjet,occupeProjet,ecouterLivraisons,
    occupe:()=>travaux.size>0||copies.size>0||explorations.occupe(),attendre:id=>travaux.get(id)?.fin??Promise.resolve()};
}
