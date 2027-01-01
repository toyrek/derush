// Atelier local des effets spéciaux. Ouvrir la feuille ne déclenche aucun accès au compte.
import path from 'node:path';
import fs from 'node:fs';
import {randomUUID, createHash} from 'node:crypto';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {cleProjetFenetre} from './commun.mjs';
import {ajouterMedia, sonder} from './medias.mjs';
import {ecrireJson, lireJson} from './outils.mjs';
import {exiger, RefusHiggsfield, modeles, photos, lireChoix} from './higgsfield-reglages.mjs';
import {preparerExtrait, retrouverExtrait, preparerPhotos, composerZone, reglagesRaccord, sourceActuelle, imageDuRush} from './higgsfield-media.mjs';
import * as services from './higgsfield-acces.mjs';
import {ideesHiggsfield} from './higgsfield-idees.mjs';
export {RefusHiggsfield,lireChoix};

function sousDossier(parent, nom) {
  const d = path.join(parent,nom);
  if (!fs.existsSync(d)) fs.mkdirSync(d,{mode:0o700});
  exiger(fs.lstatSync(d).isDirectory(),'Dossier de travail invalide.');
  return d;
}
function fichierSimple(f) {
  if (!fs.existsSync(f)) return false;
  const s = fs.lstatSync(f);
  return s.isFile() && s.nlink === 1 && s.size > 0;
}
const montant = n => Math.ceil((n * 1e6)-1e-8);
const idValide = id => typeof id === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const present = n => Number.isFinite(n) && n >= 0;

// Réservations du bac d’essai de 5 $ uniquement. Les montages ordinaires ont chacun leur devis.
// Une demande dont l’issue est inconnue reste comptée. Aucun débit automatique sur le compte de secours.
export function budget(racine) {
  const premier = path.join(racine,'essai-seedance.lock');
  const registre = path.join(racine,'budget-essai.json');
  exiger(!fs.existsSync(path.join(racine,'essai-seedance.json')) || fichierSimple(premier),'Réservation de l’exemple introuvable.');
  const actuel = fs.existsSync(registre) ? lireJson(registre) : {};
  const initial = fs.existsSync(premier) ? lireJson(premier)?.usd : 0;
  exiger(present(initial) && actuel && typeof actuel==='object' && !Array.isArray(actuel) &&
    Object.entries(actuel).every(([k,n])=>idValide(k) && Number.isSafeInteger(n) && n>=0),'Budget non vérifiable, envoi suspendu.');
  const utilise = montant(initial) + Object.values(actuel).reduce((s,n)=>s+n,0);
  return {reste:Math.max(0,5e6-utilise)/1e6, utilise:utilise/1e6};
}
export function reserver(racine, id, usd) {
  exiger(idValide(id) && present(usd),'Demande invalide.');
  const verrou=path.join(racine,'budget-en-cours.lock');
  const registre=path.join(racine,'budget-essai.json');
  try { fs.writeFileSync(verrou,id,{flag:'wx',mode:0o600}); }
  catch { throw new RefusHiggsfield('Une réservation est en cours. Vérifie le registre avant toute autre tentative.'); }
  try {
    exiger(montant(usd)<=montant(budget(racine).reste),'Le plafond de 5 $ serait dépassé.');
    const ancien=lireJson(registre,{});
    exiger(!Object.hasOwn(ancien,id),'Cette demande est déjà réservée.');
    ecrireJson(registre,{...ancien,[id]:montant(usd)});
  } finally { fs.unlinkSync(verrou); }
}

async function recevoir(lien, fichier, attendu) {
  const url = new URL(lien);
  exiger(url.protocol==='https:' && !url.port && !url.username && !url.password &&
    /^([a-z0-9-]+\.cloudfront\.net|[a-z0-9.-]+\.higgsfield\.(ai|io))$/.test(url.hostname),'Hébergeur du résultat non reconnu.');
  const r = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(180000)});
  exiger(r.ok && r.body && /^(video\/|application\/octet-stream)/i.test(r.headers.get('content-type')||''),'Vidéo indisponible.');
  let taille=0;
  const borne=new Transform({transform(b,enc,suite) {
    taille+=b.length;
    if (taille>220*1024**2) suite(new RefusHiggsfield('Vidéo trop volumineuse.'));
    else suite(null,b);
  }});
  const provisoire=fichier+'.'+randomUUID()+'.mp4';
  try {
    await pipeline(Readable.fromWeb(r.body),borne,fs.createWriteStream(provisoire,{flags:'wx',mode:0o600}));
    const fd=fs.openSync(provisoire,'r'),entete=Buffer.alloc(12);
    try {fs.readSync(fd,entete,0,12,0);} finally {fs.closeSync(fd);}
    exiger(entete.toString('ascii',4,8)==='ftyp','Le résultat n’est pas une vidéo MP4.');
    const info=await sonder(provisoire);
    exiger(info.type==='video' && Math.abs(info.duree-attendu.secondes)<.16 && info.largeur*info.hauteur<=4096*2160,
      'Le résultat reçu n’a pas la durée ou le format attendu.');
    if (!attendu.source && attendu.cadre) {
      const ratio=attendu.cadre==='16:9'?16/9:attendu.cadre==='9:16'?9/16:1;
      exiger(Math.abs(info.largeur/info.hauteur/ratio-1)<.05,'Le résultat reçu n’a pas le cadrage attendu.');
    }
    fs.renameSync(provisoire,fichier);
  } finally {if (fichierSimple(provisoire)) fs.unlinkSync(provisoire);}
}

// Une génération est toujours précédée d’un transfert explicite et d’un devis à usage unique.
// Les reçus locaux permettent de reprendre une demande, jamais de la soumettre une seconde fois.
const empreinte = objet => createHash('sha256').update(JSON.stringify(objet)).digest('hex');
const lieu = P => empreinte(P ? [path.resolve(P.racine),P.d.espace??null,P.d.sequence] : ['sans-projet']);
const revision = P => P ? empreinte([P.d.revision,P.d.montage,P.d.superpositions,P.d.indications,P.d.protections,P.d.sortie]) : '';
const etats=new Set(['envoi','attente','fini','echec','annule','modere']);
const raisons={
  echec:'Génération refusée ou échouée.',
  annule:'Génération annulée.',
  modere:'Génération arrêtée par la modération.',
  envoi:'Envoi non confirmé. Consulte tes demandes Higgsfield avant de recommencer.'
};

export function creerAtelierHiggsfield(ctx,file,acces=services,charger=recevoir,{essai=false}={}) {
  const racine=acces.moteur(), essais=new Map();
  const validerRacine=(creer=false)=>{
    if (creer) fs.mkdirSync(racine,{recursive:true,mode:0o700});
    const s=fs.lstatSync(racine,{throwIfNoEntry:false});
    exiger(!s || s.isDirectory(),'Dossier de moteur non valide.');
    return !!s;
  };
  const repertoire=(nom,creer=false)=>{
    exiger(nom==='plans'||nom==='travaux','Dossier inconnu.');
    if (creer) return sousDossier(racine,nom);
    const d=path.join(racine,nom),s=fs.lstatSync(d,{throwIfNoEntry:false});
    exiger(!s || s.isDirectory(),'Dossier de travail invalide.');
    return d;
  };
  const dossier=(id,creer=false)=>{
    exiger(idValide(id),'Identifiant de plan invalide.');
    const d=repertoire('travaux',creer);
    if (creer) return sousDossier(d,id);
    const f=path.join(d,id);
    exiger(fs.lstatSync(f,{throwIfNoEntry:false})?.isDirectory(),'Travail introuvable.');
    return f;
  };
  const sortie=(id,creer=false)=>{
    exiger(idValide(id) || (essai && id==='exemple'),'Plan inconnu.');
    return path.join(repertoire('plans',creer),id==='exemple'?'Coucher-de-soleil.mp4':'Higgsfield-'+id+'.mp4');
  };
  const valide=(P,a)=> P===ctx.P && (P ?
    a.projet_attendu===cleProjetFenetre(P.racine) && a.video_attendue===P.d.sequence &&
    (a.espace_attendu??null)===(P.d.espace??null) : !a.projet_attendu && !a.video_attendue);
  const contexte=(P,a)=>{
    const avant=revision(P), scope=lieu(P), fenetre=ctx.fenetrePrincipale;
    return ()=>valide(P,a) && lieu(P)===scope && revision(P)===avant && fenetre===ctx.fenetrePrincipale;
  };
  function controler(t) {
    validerRacine();
    exiger(t.actuel() && dossier(t.id)===t.dossier && (!t.elements || t.elements.valide()),'La vidéo, le rush ou le projet a changé.');
    exiger(Date.now()<t.limite,'Ce devis a expiré.');
  }
  // Ne garder ni les photos détachées ni le recadrage une fois le devis abandonné ou l’envoi terminé.
  function oublier(id) {
    const t=essais.get(id);
    if (!t) return;
    clearTimeout(t.expiration);
    essais.delete(id);
    try {
      if (!validerRacine() || dossier(id)!==t.dossier) return;
      for (const nom of ['extrait.mp4',...Array.from({length:8},(_,k)=>'reference-'+(k+1)+'.jpg')]) {
        const f=path.join(t.dossier,nom);
        const s=fs.lstatSync(f,{throwIfNoEntry:false});
        if (s?.isFile() && s.nlink===1) fs.unlinkSync(f);
      }
      if (!fs.readdirSync(t.dossier).length) fs.rmdirSync(t.dossier);
    } catch { /* un aperçu encore tenu par le lecteur ne doit pas faire échouer le suivi */ }
  }
  // Fermer l’onglet sans passer par « Fermer » ne doit pas laisser une copie en attente indéfiniment.
  function limiter(t,minutes) {
    clearTimeout(t.expiration);
    t.limite=Date.now()+minutes*60000;
    t.expiration=setTimeout(()=>{if (!t.occupe) oublier(t.id);},minutes*60000);
    t.expiration.unref();
  }
  function retenir(t) {
    const fiche={version:1,lieu:t.lieu,acces:t.acces,compte:t.compte,modele:t.param.modele,etat:t.etat,
      prix:t.tarif.prix,date:t.date,demande:t.demande??null,source:t.extrait?.rappel??null,secondes:t.param.secondes,cadre:t.param.cadre};
    ecrireJson(path.join(dossier(t.id),'demande.json'),fiche);
  }
  function relire(id) {
    const f=path.join(dossier(id),'demande.json');
    if (!fichierSimple(f) || fs.statSync(f).size>8192) return null;
    const r=lireJson(f);
    if (r?.version!==1 || r.lieu!==lieu(ctx.P) || !etats.has(r.etat) || !['cli','api'].includes(r.acces) ||
        !modeles.some(m=>m.id===r.modele) || !present(r.prix) || !Number.isSafeInteger(r.date) ||
        !Number.isInteger(r.secondes) || r.secondes<4 || r.secondes>10) return null;
    if (r.original!=null) {
      if (r.etat!=='fini' || !idValide(r.original) || r.demande!=null || r.prix!==0) return null;
    } else if (r.etat!=='envoi' && !idValide(r.demande)) return null;
    return r;
  }
  function fiche(id,r) {
    const extrait=r.source;
    const passage=extrait && typeof extrait.media==='string' && /^M\d+$/.test(extrait.media) &&
      Number.isFinite(extrait.debut) && Number.isFinite(extrait.secondes) ? {media:extrait.media,debut:extrait.debut,secondes:extrait.secondes} : null;
    return {id,modele:r.modele,etat:r.etat,acces:r.acces,date:r.date,prix:r.prix,secondes:r.secondes,passage,local:!!r.original};
  }
  function historique() {
    const d=repertoire('travaux'),liste=[];
    if (fs.existsSync(d)) for (const id of fs.readdirSync(d).filter(idValide)) {
      try {
        const r=relire(id);
        if (!r || (r.etat==='fini' && !fichierSimple(sortie(id)))) continue;
        liste.push(fiche(id,r));
      } catch { /* un reçu invalide n’empêche pas de retrouver les autres */ }
    }
    return liste.sort((a,b)=>b.date-a.date);
  }
  async function identifier(accesChoisi) {
    if (accesChoisi==='api') return {compte:empreinte(['api',acces.revisionCle()])};
    const c=await acces.compte();
    return {compte:empreinte(['cli',c.espace,c.courriel]),credits:c.credits,espace:c.espace,nom:c.nom};
  }
  async function verifierCompte(t) {
    const c=await identifier(t.acces);
    exiger(c.compte===t.compte,t.acces==='api'?'La clé a changé. Vérifie le compte avant de poursuivre.':'Le compte ou l’espace de facturation a changé.');
    return c;
  }
  async function prix(t) {
    const c=await verifierCompte(t);
    const api=t.acces==='api';
    const devis=api ? await acces.parApi('devis',t.param) : {credits:await acces.prixCompte(t.param)};
    const n=api ? devis.usd : devis.credits;
    exiger(present(n),'Prix indisponible.');
    const disponible=api ? (essai ? budget(racine).reste : null) : c.credits;
    return {prix:n,disponible,suffisant:disponible===null || n<=disponible,unite:api?'$':'crédits',bareme:!!devis.bareme,
      ...(api?{}:{espace:c.nom})};
  }
  async function preparer(a) {
    const P=ctx.P,actuel=contexte(P,a),param=lireChoix(a);
    exiger(actuel(),'Le projet a changé.');
    exiger(P || (a.mode==='plan' && !photos(a).length),'Ouvre un projet pour choisir un rush ou une photo.');
    validerRacine(true);
    const id=randomUUID(), d=dossier(id,true);
    const t={id,dossier:d,acces:a.acces,param,actuel,lieu:lieu(P),etat:'local',occupe:true};
    limiter(t,30);
    for (const [k,v] of essais) if (v.limite<Date.now() && !v.occupe) oublier(k);
    essais.set(id,t);
    try {
      const extrait=a.mode==='zone' ? await preparerExtrait(P,a,d) : null;
      t.extrait=extrait;
      t.elements=extrait ?? await preparerPhotos(P,a,d);
      controler(t);
      return {id,extrait:!!extrait,reference:photos(a).length>0,photos:photos(a).length,zone:extrait?.zone,secondes:param.secondes,hdr:!!extrait?.info.hdr};
    } catch (e) {oublier(id);throw e;} finally {t.occupe=false;}
  }
  async function devis(t,a) {
    exiger(t.etat==='local','Ce brouillon a déjà été transmis.');
    controler(t);
    exiger(a.autoriser===true,'Vérifie les éléments et autorise leur transfert.');
    const c=await identifier(t.acces);
    if (t.acces==='cli') {
      exiger(!a.espace_facturation || a.espace_facturation===c.espace,'L’espace de facturation a changé. Vérifie le compte avant l’envoi.');
      exiger(c.credits>0,'Aucun crédit disponible.');
    }
    t.compte=c.compte;
    t.etat='transfert';
    t.param.images=[];
    for (const [i,f] of t.elements.fichiers.entries()) {
      if (i) await verifierCompte(t);
      controler(t);
      const photo=t.extrait ? i : i+1;
      const ref=t.acces==='api'?(await acces.parApi('fichier',{dossier:t.id,photo:photo||undefined})).url:await acces.chargerCompte(f);
      exiger(typeof ref==='string' && ref,'Transfert non confirmé.');
      if (photo) t.param.images.push(ref);
      else t.param.video=ref;
    }
    controler(t);
    const tarif=await prix(t);
    controler(t);
    t.etat='devis'; t.tarif=tarif; t.bon=randomUUID(); limiter(t,10);
    return {...tarif,bon:t.bon};
  }
  async function generer(t,a) {
    exiger(t.etat==='devis' && a.confirmer===true && a.bon===t.bon && a.prix===t.tarif.prix && t.tarif.suffisant,'Valide d’abord le devis de ce plan.');
    controler(t);
    const tarif=await prix(t);
    exiger(tarif.prix===a.prix && tarif.suffisant,'Le tarif ou le solde a changé.');
    await verifierCompte(t);
    controler(t);
    if (essai && t.acces==='api') reserver(racine,t.id,tarif.prix);
    t.etat='envoi'; t.date=Date.now(); t.bon=null;
    retenir(t);
    const demande=t.acces==='api'?(await acces.parApi('creer',{...t.param,prix:tarif.prix})).id:await acces.creerCompte(t.param);
    exiger(idValide(demande),'Identifiant de rendu absent. Consulte le compte avant de recommencer.');
    t.demande=demande;
    t.etat='attente';
    retenir(t);
    return {attente:true};
  }
  const suivis=new Map();
  function raccord(id) {
    const r=relire(id);
    exiger(r?.etat==='fini' && r.source && fichierSimple(sortie(id)),'Cette retouche n’est plus disponible.');
    const original=r.original??id,base=relire(original);
    exiger(!base?.original && base?.etat==='fini' && empreinte(base.source)===empreinte(r.source) &&
      fichierSimple(path.join(dossier(original),'generation.mp4')),'La génération d’origine est absente.');
    const reglages=reglagesRaccord(r.reglages,r.source.fondu);
    return {r,original,reglages};
  }
  let detailEnCours=false;
  async function detail(a) {
    const P=ctx.P,actuel=contexte(P,a);
    exiger(P && actuel() && !detailEnCours,'Vérifie la vidéo et attends la fin de la lecture en cours.');
    validerRacine();
    const {r}=raccord(a.id);
    detailEnCours=true;
    try {
      const image=await imageDuRush(P,r.source,a.instant);
      exiger(actuel(),'Le projet a changé.');
      return image;
    } finally {detailEnCours=false;}
  }
  async function affiner(a) {
    const P=ctx.P,actuel=contexte(P,a);
    exiger(P && actuel(),'Rouvre le projet et la vidéo du plan.');
    const {r,original}=raccord(a.id);
    exiger(sourceActuelle(P,r.source),'Le rush d’origine a changé. Vérifie le média avant de reprendre ce plan.');
    const options=reglagesRaccord(a.reglages,r.source.fondu);
    const extrait=await retrouverExtrait(P,r.source);
    exiger(actuel() && extrait.envoi===r.secondes,'Le passage a changé.');
    const id=randomUUID(),d=dossier(id,true),resultat=path.join(d,'resultat.mp4');
    await composerZone(dossier(original),extrait,resultat,options);
    exiger(actuel() && dossier(id)===d && fichierSimple(resultat),'Aucun import. Le projet a changé.');
    fs.renameSync(resultat,sortie(id,true));
    // Une variante pointe vers la génération initiale. Un raccord ne recompresse jamais le précédent.
    const fiche={version:1,lieu:r.lieu,acces:r.acces,modele:r.modele,etat:'fini',date:Date.now(),prix:0,
      source:extrait.rappel,secondes:r.secondes,original,reglages:options};
    ecrireJson(path.join(d,'demande.json'),fiche);
    return {id,pret:true};
  }
  async function suivre(id,a) {
    const P=ctx.P,actuel=contexte(P,a),r=relire(id);
    exiger(r && actuel(),'Retrouve cette demande dans son projet et sa vidéo.');
    if (r.etat==='fini') return {pret:fichierSimple(sortie(id))};
    exiger(r.etat==='attente',raisons[r.etat] || 'Aucun rendu à suivre.');
    const d=dossier(id),brut=path.join(d,'generation.mp4');
    const t={...r,id,dossier:d,param:{modele:r.modele,secondes:r.secondes,cadre:r.cadre},tarif:{prix:r.prix},extrait:r.source?{rappel:r.source}:null};
    if (!fichierSimple(brut)) {
      await verifierCompte(t);
      exiger(actuel(),'Le projet a changé.');
      const reponse=t.acces==='api'?await acces.parApi('etat',{id:t.demande}):await acces.suivreCompte(t.demande);
      const statut=reponse?.statut;
      if (['canceled','cancelled','nsfw','moderated','blocked','failed','rejected'].includes(statut)) {
        t.etat=['canceled','cancelled'].includes(statut)?'annule':['failed','rejected'].includes(statut)?'echec':'modere';
        retenir(t);
        return {arrete:true,message:raisons[t.etat]};
      }
      if (!reponse?.url) return {attente:true};
      exiger(actuel() && dossier(id)===d,'Le projet a changé. Reprends le suivi dans la vidéo d’origine.');
      await charger(reponse.url,brut,r);
    }
    exiger(actuel() && dossier(id)===d && fichierSimple(brut),'Vidéo reçue. Le projet a changé, aucun import.');
    const resultat=path.join(d,'resultat-'+randomUUID()+'.mp4');
    if (r.source) {
      exiger(P && /^[a-f0-9]{64}$/.test(r.source.empreinte),'Source absente ou invalide.');
      const extrait=await retrouverExtrait(P,r.source);
      exiger(extrait.envoi===r.secondes && actuel(),'Le passage a changé.');
      await composerZone(d,extrait,resultat);
    } else fs.copyFileSync(brut,resultat,fs.constants.COPYFILE_EXCL);
    exiger(actuel() && dossier(id)===d && fichierSimple(resultat),'Le projet a changé, aucun import.');
    const cible=sortie(id,true);
    if (!fichierSimple(cible)) fs.renameSync(resultat,cible);
    t.etat='fini'; retenir(t);
    return {pret:true};
  }
  function fichier(id,quoi) {
    validerRacine();
    if (quoi==='plan') {
      exiger((essai && id==='exemple') || relire(id)?.etat==='fini','Ce plan n’appartient pas à cette vidéo.');
      const f=sortie(id);
      exiger(fichierSimple(f),'Aucun rendu disponible.');
      return f;
    }
    const t=essais.get(id);
    exiger(t,'Ce brouillon a expiré. Prépare à nouveau le plan.');
    controler(t);
    const photo=quoi==='reference' ? 1 : Number(/^reference-([1-8])$/.exec(quoi)?.[1]);
    const f=t.elements.fichiers[quoi==='extrait' && t.extrait ? 0 : photo-(t.extrait?0:1)];
    exiger(f && fichierSimple(f),'Aperçu indisponible.');
    return f;
  }
  async function agir(action,a={}) {
    exiger(a && typeof a==='object' && !Array.isArray(a),'Demande invalide.');
    const installe=validerRacine();
    if (action==='etat') {
      const liste=installe?historique():[];
      return {...acces.installations(),modeles,idees:ideesHiggsfield(ctx.P),essai,...(essai ? budget(racine):{}),
        exemple:essai && fichierSimple(sortie('exemple')),historique:liste,resultats:liste.filter(r=>r.etat==='fini').map(r=>r.id)};
    }
    if (action==='installer') {
      exiger(a.confirmer===true,'Confirme l’installation du moteur choisi.');
      return acces.installer(a.acces);
    }
    if (action==='cle') return acces.emplacementCle();
    if (action==='connexion') {validerRacine(true);return acces.connecter();}
    if (action==='espace') {
      exiger(a.confirmer===true && a.acces==='cli','Confirme le changement d’espace de facturation.');
      exiger(![...essais.values()].some(t=>t.acces==='cli' && (t.occupe || t.etat==='devis')),
        'Termine ou abandonne le devis en cours avant de changer d’espace.');
      validerRacine(true);
      return acces.choisirEspace(a.espace);
    }
    if (action==='verifier') {
      if (a.acces==='cli') {
        validerRacine(true);
        return acces.consulterCompte();
      }
      exiger(a.acces==='api','Choisis un accès.');
      const {usd}=await acces.parApi('devis',{modele:'seedance26',consigne:'Un train traverse une vallée',secondes:4,qualite:'720p',cadre:'16:9'});
      exiger(present(usd),'Devis non vérifiable.');
      return {ok:true,usd};
    }
    if (action==='preparer') return preparer(a);
    if (action==='raccord') {
      exiger(valide(ctx.P,a),'Le projet a changé.');
      const {r,reglages}=raccord(a.id);
      return {reglages,source:sourceActuelle(ctx.P,r.source)};
    }
    if (action==='affiner') {
      exiger(!suivis.has(a.id),'Un raccord est déjà en cours.');
      suivis.set(a.id,true);
      try { return await affiner(a); } finally { suivis.delete(a.id); }
    }
    if (action==='importer') {
      const P=ctx.P, actuel=contexte(P,a);
      exiger(P && actuel(),'Choisis un projet avant l’import.');
      const chemin=fichier(a.id,'plan');
      const r=a.id==='exemple'?null:relire(a.id);
      const nom=(r?modeles.find(m=>m.id===r.modele).nom:'Seedance')+(r?.source?' · '+r.source.media:' · Plan')+
        (r?.original?' · Raccord':'')+' · '+a.id.slice(0,6)+'.mp4';
      const m=await ajouterMedia(P,chemin,file,{nom,origine_higgsfield:true,modele_higgsfield:r?.modele??'seedance25'},actuel);
      exiger(m && actuel(),'Le projet a changé.');
      return {media:m.id,source:!!r?.source && sourceActuelle(P,r.source)};
    }
    if (action==='suivre') {
      exiger(idValide(a.id) && valide(ctx.P,a),'Demande de suivi invalide.');
      if (suivis.has(a.id)) return {attente:true};
      suivis.set(a.id,true);
      try { return await suivre(a.id,a); }
      finally { suivis.delete(a.id); }
    }
    const t=essais.get(a.id);
    exiger(t,'Ce brouillon a expiré. Prépare à nouveau le plan.');
    exiger(!t.occupe,'Cette demande est déjà en cours.');
    t.occupe=true;
    try {
      if(action==='devis') return await devis(t,a);
      if(action==='generer') return await generer(t,a);
      if(action==='abandonner') {
        oublier(t.id);
        return {ok:true};
      }
      throw new RefusHiggsfield('Action inconnue.');
    } finally {
      t.occupe=false;
      if (['attente','envoi','transfert'].includes(t.etat) || Date.now()>=t.limite) oublier(t.id);
    }
  }
  return {agir,fichier,detail};
}
