// Plafonds communs à toutes les vidéos et à tous les espaces du même projet.
// Le registre appartient au logiciel, hors du dossier de montage. Rien dans le brief
// ni dans une réponse MCP ne vaut accord. On compte les envois incertains une seule fois.
import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {exiger, RefusHiggsfield} from './higgsfield-reglages.mjs';

const empreinte = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const cle = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const numero = x => typeof x==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
export const modesEffets = ['local','intelligent','maximum'];
const champs = ['usd','credits','plan_usd','plan_credits'];
const erreur = 'Le budget des effets est illisible. Aucun envoi payant possible. Vérifie le registre dans le dossier du moteur.';
const montant = n => Number.isSafeInteger(n) && n>=0;
const echelle = 1e6;
const unites = v => {
  exiger(Number.isFinite(v) && v>=0 && v<=1e7,'Montant du devis incorrect.');
  const n=Math.round(v*echelle);
  // Les tarifs à plus de six décimales sont arrondis vers le haut, jamais à zéro.
  return Math.max(v>0?1:0,n/echelle<v ? n+1 : n);
};
const prix = n => n==null ? null : n/echelle;
const objet = a => !!a && typeof a==='object' && !Array.isArray(a);
export const deviseEffet = acces => acces==='api'?'usd':'credits';

// Pour l'affichage et la préparation locale uniquement. Les validations de transfert
// et les réservations lisent toujours le vrai registre, sans cette valeur de secours.
export function consulterPlafonds(racine,P) {
  try {return caisseEffets(racine,P).consulter();}
  catch(e) {
    if(!(e instanceof RefusHiggsfield))throw e;
    const ferme=()=>({plafond:null,par_plan:0,reste:0,engage:null,en_attente:null,incertain:null,confirme:null});
    return ()=>({mode:'local',revision:null,erreur:'Budget illisible. Les effets locaux restent disponibles. Les transferts et les achats sont bloqués.',
      credits:ferme(),usd:ferme()});
  }
}

export function clePlanEffet(P,a) {
  const media=['photo','plan'].includes(a.mode)?null:a.media;
  const cible = media && P?.d.montage?.filter(p=>p?.type==='plan' && p.media===a.media &&
    p.entree<=a.debut+.001 && p.sortie>=a.debut+a.secondes-.001);
  // Un même rush, même sans plan posé, garde son compteur entre les essais.
  const plan=Array.isArray(cible) && cible.length===1 && /^P\d+$/.test(cible[0].id) ? cible[0].id : null;
  return empreinte([P?.d.espace??null,P?.d.sequence??null,media||'creation',plan]);
}

export function caisseEffets(racine,P) {
  const chemin=P && (fs.existsSync(P.racine)?fs.realpathSync(P.racine):path.resolve(P.racine));
  const nom='effets-'+empreinte(chemin??'hors-projet');
  const registre=path.join(racine,nom+'.json'),verrou=path.join(racine,nom+'.lock');
  function verifierRacine() {
    const s=fs.lstatSync(racine,{throwIfNoEntry:false});
    exiger(!s||s.isDirectory(),erreur);
  }
  function lire() {
    try {
      verifierRacine();
      const s=fs.lstatSync(registre,{throwIfNoEntry:false});
      if(!s)return {version:1,revision:0,mode:'intelligent',limites:Object.fromEntries(champs.map(k=>[k,null])),operations:{}};
      exiger(s.isFile()&&s.nlink===1&&s.size<=16*1024**2,erreur);
      const r=JSON.parse(fs.readFileSync(registre,'utf8'));
      exiger(r?.version===1 && montant(r.revision) && modesEffets.includes(r.mode) && objet(r.limites) &&
        (!Object.hasOwn(r,'suggestions')||typeof r.suggestions==='boolean') &&
        champs.every(k=>r.limites[k]===null || montant(r.limites[k])) && objet(r.operations),erreur);
      for(const [id,x] of Object.entries(r.operations)) {
        exiger(numero(id) && objet(x) && cle(x.plan) && ['usd','credits'].includes(x.unite) && montant(x.cout) &&
          ['reserve','confirme','incertain','rembourse'].includes(x.etat) && montant(x.date),erreur);
      }
      return r;
    } catch {throw new RefusHiggsfield(erreur);}
  }
  function ecrire(fn) {
    fs.mkdirSync(racine,{recursive:true,mode:0o700});
    verifierRacine();
    try {fs.writeFileSync(verrou,randomUUID(),{flag:'wx',mode:0o600});}
    catch {throw new RefusHiggsfield('Une réservation est en cours. Relis le budget avant de continuer.');}
    const tmp=registre+'.'+randomUUID();
    try {
      const r=lire(),res=fn(r);
      const texte=JSON.stringify(r);
      exiger(texte.length<16*1024**2,'Le registre des effets est plein.');
      const fd=fs.openSync(tmp,'wx',0o600);
      try {fs.writeFileSync(fd,texte); fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
      fs.renameSync(tmp,registre);
      return res;
    } finally {
      try {fs.unlinkSync(tmp);} catch { /* déjà renommé */ }
      fs.unlinkSync(verrou);
    }
  }
  function etat(r,plan) {
    const rep={revision:r.revision,mode:r.mode,suggestions:r.suggestions!==false};
    for (const unite of ['usd','credits']) {
      const plafond=r.limites[unite],parPlan=r.limites['plan_'+unite];
      let total=0,reserve=0,incertain=0,consomme=0;
      for(const x of Object.values(r.operations)) {
        if(x.unite!==unite||x.etat==='rembourse')continue;
        total+=x.cout;
        if(x.etat==='reserve')reserve+=x.cout;
        if(x.etat==='incertain')incertain+=x.cout;
        if(plan===x.plan)consomme+=x.cout;
      }
      exiger(montant(total),erreur);
      rep[unite]={plafond:prix(plafond),par_plan:prix(parPlan),engage:prix(total),en_attente:prix(reserve),
        incertain:prix(incertain),confirme:prix(total-reserve-incertain),
        reste:plafond===null?null:prix(Math.max(0,plafond-total)),
        ...(plan?{engage_plan:prix(consomme),reste_plan:parPlan===null?null:prix(Math.max(0,parPlan-consomme))}:{})};
    }
    return rep;
  }
  function regler(a) {
    exiger(a.confirmer===true && modesEffets.includes(a.mode) && objet(a.limites),'Confirme ton mode et tes plafonds.');
    exiger(a.suggestions===undefined||typeof a.suggestions==='boolean','Vérifie le réglage des suggestions.');
    const limites={};
    for(const k of champs) {
      const n=a.limites[k];
      exiger(n===null||(Number.isFinite(n) && n>=0 && n<=1e6 && n===Math.round(n*1e4)/1e4),'Choisis un plafond positif ou nul avec quatre décimales au plus. Laisse vide pour valider au devis.');
      limites[k]=n===null?null:unites(n);
    }
    return ecrire(r=>{
      exiger(a.revision===r.revision,'Les réglages des effets ont changé. Rouvre le budget.');
      r.mode=a.mode;r.limites=limites;r.revision++;
      if(a.suggestions!==undefined)r.suggestions=a.suggestions;
      return etat(r);
    });
  }
  function examiner(r,plan,acces,cout) {
    const budget=etat(r,plan),unite=deviseEffet(acces),ligne=budget[unite],v=unites(cout);
    let motif=null;
    if(r.mode==='local')motif='Mode local uniquement. Aucun transfert vers un service vidéo.';
    else if(ligne.reste!=null && v>unites(ligne.reste))motif='Le plafond du projet serait dépassé.';
    else if(ligne.reste_plan!=null && v>unites(ligne.reste_plan))motif='Le plafond de ce plan serait dépassé.';
    const apres=unites(ligne.engage)+v;
    exiger(montant(apres),erreur);
    return {budget,unite,apres:prix(apres),motif};
  }
  function reserver({id,plan,acces,cout,revision}) {
    exiger(numero(id)&&cle(plan),'Demande de réservation invalide.');
    return ecrire(r=>{
      exiger(!Object.hasOwn(r.operations,id),'Ce devis a déjà été utilisé.');
      exiger(r.revision===revision,'Les autorisations du projet ont changé. Vérifie à nouveau le plan.');
      const {motif,unite}=examiner(r,plan,acces,cout);
      exiger(!motif,motif);
      r.operations[id]={plan,unite,cout:unites(cout),date:Date.now(),etat:'reserve'};
      return etat(r,plan);
    });
  }
  function classer(id,statut) {
    exiger(numero(id)&&['rembourse','confirme','incertain'].includes(statut),'Statut de dépense invalide.');
    if(!Object.hasOwn(lire().operations,id))return; // anciens reçus, antérieurs au suivi
    return ecrire(r=>{
      const op=r.operations[id];
      exiger(op && (op.etat==='reserve'||op.etat==='incertain'||op.etat===statut),erreur);
      op.etat=statut;
    });
  }
  function consulter() {
    // Une seule lecture pour une simulation de tout le storyboard. Jamais utilisée pour une réservation.
    const releve=lire();
    return plan=>etat(releve,plan);
  }
  function bilanRendu(id,secondes) {
    if(!numero(id)||!Number.isFinite(secondes)||secondes<=0)return null;
    const r=lire(),o=r.operations[id];
    if(!o)return null;
    const lignes=Object.values(r.operations).filter(x=>x.plan===o.plan&&x.etat!=='rembourse');
    const parDevise=k=>{
      const tentatives=lignes.filter(x=>x.unite===k);
      const somme=tentatives.reduce((s,x)=>s+x.cout,0);
      exiger(montant(somme),erreur);
      return {essais:tentatives.length,engage:prix(somme),par_seconde:prix(Math.round(somme/secondes)),
        a_verifier:tentatives.filter(x=>x.etat!=='confirme').length};
    };
    const usd=parDevise('usd'),credits=parDevise('credits');
    const afficher=(v,u)=>v.engage.toLocaleString('fr-FR',{maximumFractionDigits:6})+' '+u+' soit '+
      v.par_seconde.toLocaleString('fr-FR',{maximumFractionDigits:6})+' '+u+'/s';
    const liste=[usd.essais?afficher(usd,'$'):null,credits.essais?afficher(credits,'crédits'):null].filter(Boolean);
    const n=lignes.length;
    return {secondes,usd,credits,texte:'Si tu retiens ce passage en entier, '+n+' essai'+(n>1?'s':'')+
      ' sur le même compteur · '+liste.join(' et ')+'.'+(usd.a_verifier+credits.a_verifier?' Dont des montants à vérifier.':'')};
  }
  return {etat:plan=>etat(lire(),plan),consulter,regler,reserver,classer,bilanRendu,examiner:(...args)=>examiner(lire(),...args)};
}
