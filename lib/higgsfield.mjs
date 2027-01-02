// Atelier local des effets spéciaux. Ouvrir la feuille ne déclenche aucun accès au compte.
import path from 'node:path';
import fs from 'node:fs';
import {randomUUID, createHash} from 'node:crypto';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {cleProjetFenetre} from './commun.mjs';
import {ajouterMedia, sonder} from './medias.mjs';
import {ecrireJson, lireJson} from './outils.mjs';
import {exiger, RefusHiggsfield, modeles, photos, lireChoix, dureeEnvoi} from './higgsfield-reglages.mjs';
import {preparerExtrait, retrouverExtrait, preparerPhotos, composerZone, composerClip, normaliserPhoto, reglagesRaccord, sourceActuelle, imageDuRush} from './higgsfield-media.mjs';
import * as services from './higgsfield-acces.mjs';
import {ideesHiggsfield} from './higgsfield-idees.mjs';
import {verifierIdee} from './effets-decisions.mjs';
import {relireEffet} from './effets-controle.mjs';
import {caisseEffets, clePlanEffet, deviseEffet} from './effets-budget.mjs';
import {temoinsEffets, observationEffets, suiviEffets} from './effets-suivi.mjs';
import {stylesEffets} from './effets-catalogue.mjs';
import {atelierLocal} from './effets-locaux.mjs';
import {effetsLocaux} from './effets-filtres.mjs';
import {installerSam} from './effets-sam.mjs';
import {preparerEffets,repertoireEffets,actualiserSignalEffets} from './effets-assistant.mjs';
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
  const photo=attendu.mode==='photo',mime=r.headers.get('content-type')||'';
  exiger(r.ok && r.body && (/^application\/octet-stream/i.test(mime)||(photo?/^image\/(jpeg|png|webp)/i:/^video\//i).test(mime)),'Média indisponible.');
  let taille=0;
  const borne=new Transform({transform(b,enc,suite) {
    taille+=b.length;
    if (taille>(photo?32:220)*1024**2) suite(new RefusHiggsfield('Vidéo trop volumineuse.'));
    else suite(null,b);
  }});
  const provisoire=fichier+'.'+randomUUID()+(photo?'.image':'.mp4');
  try {
    await pipeline(Readable.fromWeb(r.body),borne,fs.createWriteStream(provisoire,{flags:'wx',mode:0o600}));
    const fd=fs.openSync(provisoire,'r'),entete=Buffer.alloc(12);
    try {fs.readSync(fd,entete,0,12,0);} finally {fs.closeSync(fd);}
    if(photo) {
      const codec=entete.readUInt16BE()===0xffd8?'mjpeg':entete.readUInt32BE()===0x89504e47?'png':
        entete.toString('ascii',0,4)==='RIFF'&&entete.toString('ascii',8,12)==='WEBP'?'webp':null;
      const jpg=provisoire+'.jpg';
      try {await normaliserPhoto(provisoire,jpg,codec,attendu.cadre);fs.renameSync(jpg,fichier);}
      finally {if(fichierSimple(jpg))fs.unlinkSync(jpg);}
      return;
    }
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
  const locaux=atelierLocal(ctx,file,racine);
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
  const sortie=(id,creer=false,photo=null)=>{
    exiger(idValide(id) || (essai && id==='exemple'),'Plan inconnu.');
    return path.join(repertoire('plans',creer),id==='exemple'?'Coucher-de-soleil.mp4':'Higgsfield-'+id+((photo??(relire(id)?.mode==='photo'))?'.jpg':'.mp4'));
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
    verifierIdee(ctx.P,t.idee);
    const b=t.caisse.etat(t.plan),ligne=b[deviseEffet(t.acces)];
    exiger(b.revision===t.revision,'Les autorisations du projet ont changé. Prépare de nouveau ce plan.');
    exiger(b.mode!=='local','Le mode local interdit tout transfert vers Higgsfield.');
    exiger(ligne.reste!==0 && ligne.reste_plan!==0,'Le plafond des effets est atteint. Aucun transfert.');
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
      mode:t.param.mode,idee:t.idee,prix:t.tarif.prix,date:t.date,demande:t.demande??null,source:t.extrait?.rappel??null,secondes:t.param.secondes,cadre:t.param.cadre};
    ecrireJson(path.join(dossier(t.id),'demande.json'),fiche);
  }
  function relire(id) {
    const f=path.join(dossier(id),'demande.json');
    if (!fichierSimple(f) || fs.statSync(f).size>8192) return null;
    const r=lireJson(f);
    if (r?.version!==1 || r.lieu!==lieu(ctx.P) || !etats.has(r.etat) || !['cli','api','studio'].includes(r.acces) ||
        !modeles.some(m=>m.id===r.modele) || !present(r.prix) || !Number.isSafeInteger(r.date) ||
        !Number.isFinite(r.secondes) || (r.acces==='studio'?
          !r.source || r.secondes<.5 || r.secondes>30 || r.secondes!==dureeEnvoi(r.source.secondes,'studio'):
          !Number.isInteger(r.secondes) || (r.mode==='photo'?r.secondes!==1||r.source:r.secondes<4) || r.secondes>10) ||
        (r.mode!=null&&!['zone','photo','plan','clip'].includes(r.mode)) ||
        (r.mode==='clip')!==!!r.source?.complet || (r.idee!=null&&!/^[a-f0-9]{64}$/.test(r.idee))) return null;
    if (r.original!=null) {
      if (r.etat!=='fini' || !idValide(r.original) || r.demande!=null || r.prix!==0) return null;
    } else if (r.etat!=='envoi' && !idValide(r.demande)) return null;
    return r;
  }
  function fiche(id,r) {
    const extrait=r.source;
    const passage=extrait && typeof extrait.media==='string' && /^M\d+$/.test(extrait.media) &&
      Number.isFinite(extrait.debut) && Number.isFinite(extrait.secondes) ? {media:extrait.media,debut:extrait.debut,secondes:extrait.secondes} : null;
    return {id,mode:r.mode,idee:r.idee,modele:r.modele,etat:r.etat,acces:r.acces,date:r.date,prix:r.prix,secondes:r.secondes,passage,local:!!r.original};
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
    const c=accesChoisi==='studio'?await acces.compteStudio():await acces.compte();
    return {compte:empreinte([accesChoisi,c.espace,c.courriel]),credits:c.credits,espace:c.espace,nom:c.nom};
  }
  async function verifierCompte(t) {
    const c=await identifier(t.acces);
    exiger(c.compte===t.compte,t.acces==='api'?'La clé a changé. Vérifie le compte avant de poursuivre.':'Le compte ou l’espace de facturation a changé.');
    return c;
  }
  async function prix(t) {
    const c=await verifierCompte(t);
    const api=t.acces==='api';
    const devis=api ? await acces.parApi('devis',t.param) : {credits:t.acces==='studio'?await acces.prixStudio(t.param,c.espace):await acces.prixCompte(t.param)};
    const n=api ? devis.usd : devis.credits;
    exiger(present(n),'Prix indisponible.');
    const disponible=api ? (essai ? budget(racine).reste : null) : c.credits;
    const bilan=t.caisse.examiner(t.plan,t.acces,n);
    const motif=bilan.motif||(disponible!==null&&n>disponible?'Le solde disponible est insuffisant.':null);
    return {prix:n,disponible,budget:bilan.budget,apres:bilan.apres,motif,suffisant:!motif,unite:api?'$':'crédits',bareme:!!devis.bareme,
      ...(api?{}:{espace:c.nom})};
  }
  async function preparer(a) {
    const P=ctx.P,actuel=contexte(P,a),param=lireChoix(a);
    exiger(actuel(),'Le projet a changé.');
    exiger(P || (a.mode==='plan' && !photos(a).length),'Ouvre un projet pour choisir un rush ou une photo.');
    const caisse=caisseEffets(racine,P),plan=clePlanEffet(P,a);
    const idee=a.idee&&ideesHiggsfield(P).find(x=>x.id===a.idee)?.id||null;
    exiger(!a.idee||idee,'Cette proposition a changé ou a déjà été traitée.');
    const revisionBudget=caisse.etat().revision;
    validerRacine(true);
    const id=randomUUID(), d=dossier(id,true);
    const t={id,dossier:d,acces:a.acces,param,actuel,lieu:lieu(P),etat:'local',occupe:true,caisse,idee,plan,revision:revisionBudget};
    const noter=temoinsEffets(P);
    t.noter=(etat,detail={})=>noter(id,etat,{idee,modele:param.modele,media:a.media,acces:a.acces,...detail});
    limiter(t,30);
    for (const [k,v] of essais) if (v.limite<Date.now() && !v.occupe) oublier(k);
    essais.set(id,t);
    try {
      controler(t);
      const extrait=['zone','clip'].includes(a.mode) ? await preparerExtrait(P,a,d) : null;
      t.extrait=extrait;
      t.elements=extrait ?? await preparerPhotos(P,a,d);
      controler(t);
      t.noter('apercu',{limite:t.limite});
      return {id,budget:caisse.etat(plan),mode:a.mode,extrait:!!extrait,reference:photos(a).length>0,photos:photos(a).length,zone:extrait?.zone,secondes:param.secondes,hdr:!!extrait?.info.hdr};
    } catch (e) {oublier(id);throw e;} finally {t.occupe=false;}
  }
  async function devis(t,a) {
    exiger(t.etat==='local','Ce brouillon a déjà été transmis.');
    controler(t);
    exiger(a.autoriser===true,'Vérifie les éléments et autorise leur transfert.');
    const c=await identifier(t.acces);
    if (t.acces!=='api') {
      exiger(!a.espace_facturation || a.espace_facturation===c.espace,'L’espace de facturation a changé. Vérifie le compte avant l’envoi.');
      exiger(c.credits>0,'Aucun crédit disponible.');
    }
    t.compte=c.compte;
    t.espace=c.espace;
    controler(t);
    t.etat='transfert';
    t.noter('transfert');
    t.param.images=[];
    for (const [i,f] of t.elements.fichiers.entries()) {
      if (i) await verifierCompte(t);
      controler(t);
      const photo=t.extrait ? i : i+1;
      const ref=t.acces==='api'?(await acces.parApi('fichier',{dossier:t.id,photo:photo||undefined})).url:t.acces==='studio'?await acces.chargerStudio(f,c.espace):await acces.chargerCompte(f);
      exiger(typeof ref==='string' && ref,'Transfert non confirmé.');
      if (photo) t.param.images.push(ref);
      else t.param.video=ref;
    }
    controler(t);
    const tarif=await prix(t);
    controler(t);
    t.etat='devis'; t.tarif=tarif; t.bon=randomUUID(); limiter(t,10);
    observationEffets(t.acces,true);
    t.noter(tarif.suffisant?'accord_prix':'bloque',{prix:tarif.prix,motif:tarif.motif,limite:t.limite});
    return {...tarif,bon:t.bon};
  }
  async function generer(t,a) {
    exiger(t.etat==='devis' && a.confirmer===true && a.bon===t.bon && a.prix===t.tarif.prix && t.tarif.suffisant,'Valide d’abord le devis de ce plan.');
    controler(t);
    let tarif;
    try {
      tarif=await prix(t);
      await verifierCompte(t);
      controler(t);
    } catch (e) {
      t.invalide=true;
      t.noter('bloque',{motif:'Le compte, la vidéo ou le prix ne peut plus être vérifié.'});
      throw e;
    }
    if(tarif.prix!==a.prix || !tarif.suffisant || t.invalide) {
      t.invalide=true;
      t.noter('bloque',{motif:'Le tarif ou le solde a changé.'});
      throw new RefusHiggsfield('Le tarif ou le solde a changé. Reprends un devis.');
    }
    t.caisse.reserver({id:t.id,plan:t.plan,acces:t.acces,cout:tarif.prix,revision:t.revision});
    let transmis=false;
    try {
      t.etat='envoi'; t.date=Date.now(); t.bon=null;
      t.noter('envoi',{prix:tarif.prix});
      if (essai && t.acces==='api') reserver(racine,t.id,tarif.prix);
      retenir(t);
      transmis=true;
      const demande=t.acces==='api'?(await acces.parApi('creer',{...t.param,prix:tarif.prix})).id:
        t.acces==='studio'?await acces.creerStudio(t.param,t.espace):await acces.creerCompte(t.param);
      exiger(idValide(demande),'Identifiant de rendu absent. Consulte le compte avant de recommencer.');
      t.demande=demande;
      t.etat='attente';
      retenir(t);
      t.noter('attente',{prix:tarif.prix});
      return {attente:true};
    } catch(e) {
      t.caisse.classer(t.id,transmis?'incertain':'rembourse');
      throw e;
    }
  }
  const suivis=new Map();
  function raccord(id) {
    const r=relire(id);
    exiger(r?.etat==='fini' && r.source && fichierSimple(sortie(id)),'Cette retouche n’est plus disponible.');
    const original=r.original??id,base=relire(original);
    exiger(!base?.original && base?.etat==='fini' && empreinte(base.source)===empreinte(r.source) &&
      fichierSimple(path.join(dossier(original),'generation.mp4')),'La génération d’origine est absente.');
    const reglages=r.source.complet?null:reglagesRaccord(r.reglages,r.source.fondu);
    return {r,original,reglages};
  }
  let detailEnCours=false;
  async function detail(a) {
    const P=ctx.P,actuel=contexte(P,a);
    exiger(P && actuel() && !detailEnCours,'Vérifie la vidéo et attends la fin de la lecture en cours.');
    validerRacine();
    const source=locaux.source(P,a.id)??raccord(a.id).r.source;
    detailEnCours=true;
    try {
      const image=await imageDuRush(P,source,a.instant);
      exiger(actuel(),'Le projet a changé.');
      return image;
    } finally {detailEnCours=false;}
  }
  async function reconstituer(P,r) {
    const extrait=await retrouverExtrait(P,r.source,r.mode==='clip',r.acces==='studio'?30:10);
    extrait.envoi=dureeEnvoi(extrait.secondes,r.acces);
    exiger(extrait.envoi===r.secondes,'Le passage a changé.');
    return extrait;
  }
  async function affiner(a) {
    const P=ctx.P,actuel=contexte(P,a);
    exiger(P && actuel(),'Rouvre le projet et la vidéo du plan.');
    const {r,original}=raccord(a.id);
    exiger(!r.source.complet,'Le raccord de zone ne concerne pas un cadre entier.');
    exiger(sourceActuelle(P,r.source),'Le rush d’origine a changé. Vérifie le média avant de reprendre ce plan.');
    const options=reglagesRaccord(a.reglages,r.source.fondu);
    const extrait=await reconstituer(P,r);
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
    const photo=r.mode==='photo',d=dossier(id),brut=path.join(d,photo?'generation.jpg':'generation.mp4');
    const caisse=caisseEffets(racine,P),noter=temoinsEffets(P);
    const t={...r,id,dossier:d,param:{mode:r.mode,modele:r.modele,secondes:r.secondes,cadre:r.cadre},tarif:{prix:r.prix},extrait:r.source?{rappel:r.source}:null};
    if (!fichierSimple(brut)) {
      const compte=await verifierCompte(t);
      exiger(actuel(),'Le projet a changé.');
      const reponse=t.acces==='api'?await acces.parApi('etat',{id:t.demande}):t.acces==='studio'?
        await acces.suivreStudio(t.demande,compte.espace):await acces.suivreCompte(t.demande);
      const statut=reponse?.statut;
      if (['canceled','cancelled','nsfw','moderated','blocked','failed','rejected'].includes(statut)) {
        t.etat=['canceled','cancelled'].includes(statut)?'annule':['failed','rejected'].includes(statut)?'echec':'modere';
        // Un état terminal ne prouve pas qu'un compte a déjà été recrédité.
        caisse.classer(id,reponse.rembourse===true?'rembourse':'incertain');
        retenir(t);
        noter(id,t.etat,r);
        return {arrete:true,message:raisons[t.etat]};
      }
      if (!reponse?.url) return {attente:true};
      exiger(actuel() && dossier(id)===d,'Le projet a changé. Reprends le suivi dans la vidéo d’origine.');
      caisse.classer(id,'confirme');
      await charger(reponse.url,brut,r);
    }
    exiger(actuel() && dossier(id)===d && fichierSimple(brut),'Vidéo reçue. Le projet a changé, aucun import.');
    const resultat=path.join(d,'resultat-'+randomUUID()+(photo?'.jpg':'.mp4'));
    if (r.source) {
      exiger(P && /^[a-f0-9]{64}$/.test(r.source.empreinte),'Source absente ou invalide.');
      const extrait=await reconstituer(P,r);
      exiger(extrait.envoi===r.secondes && actuel(),'Le passage a changé.');
      if(r.mode==='clip')await composerClip(d,extrait,resultat,r.modele,r.cadre);
      else await composerZone(d,extrait,resultat);
    } else fs.copyFileSync(brut,resultat,fs.constants.COPYFILE_EXCL);
    exiger(actuel() && dossier(id)===d && fichierSimple(resultat),'Le projet a changé, aucun import.');
    const cible=sortie(id,true,photo);
    if (!fichierSimple(cible)) fs.renameSync(resultat,cible);
    t.etat='fini'; retenir(t);noter(id,'fini',r);
    return {pret:true};
  }
  function fichier(id,quoi) {
    validerRacine();
    if(quoi==='local')return locaux.fichier(ctx.P,id);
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
  async function examiner(P,a,autorise=()=>true) {
    exiger(idValide(a.id)&&P&&ctx.P===P,'Ouvre la vidéo du rendu à contrôler.');
    const avant=revision(P),verifier=()=>P===ctx.P&&revision(P)===avant&&autorise();
    const local=locaux.source(P,a.id);
    if(local)return relireEffet(P,local,locaux.fichier(P,a.id),a,verifier);
    exiger(validerRacine(),'Aucun rendu à vérifier.');
    const r=relire(a.id);
    exiger(r?.source&&r.etat==='fini'&&!['reframe','masque','sam3','profondeur'].includes(r.modele),'Choisis un résultat lié au rush et de même cadrage.');
    const resultat=await relireEffet(P,r.source,fichier(a.id,'plan'),a,verifier);
    try {
      const cout=caisseEffets(racine,P).bilanRendu(r.original??a.id,r.source.secondes);
      if(cout){resultat.cout=cout;resultat.texte+=' '+cout.texte;}
    }catch{resultat.texte+=' Coût des essais à vérifier.';}
    return resultat;
  }
  async function agir(action,a={}) {
    exiger(a && typeof a==='object' && !Array.isArray(a),'Demande invalide.');
    const installe=validerRacine();
    if (action==='etat') {
      const liste=installe?historique():[];
      const P=ctx.P,idees=ideesHiggsfield(P),installations=acces.installations();
      const actuel=lieu(P),conseil=await preparerEffets(P,{},{racine,installations});
      exiger(ctx.P===P&&lieu(P)===actuel,'Le projet a changé.');
      return {...installations,modeles,stylesEffets,idees,conseil,effetsLocaux,repertoire:repertoireEffets(),locaux:locaux.historique(P),
        suivi:suiviEffets(P,{racine,idees,historique:liste}),essai,...(essai ? budget(racine):{}),
        exemple:essai && fichierSimple(sortie('exemple')),historique:liste,resultats:liste.filter(r=>r.etat==='fini').map(r=>r.id)};
    }
    if(action==='controler') {
      const P=ctx.P,actuel=contexte(P,a);
      exiger(actuel(),'Le projet a changé.');
      return examiner(P,a,actuel);
    }
    if(action==='installer-sam') {
      exiger(a.confirmer===true&&valide(ctx.P,a),'Confirme le téléchargement du modèle local.');
      return installerSam();
    }
    if(['conseiller','calcul-local','suivre-local','arreter-local','importer-local','image-locale'].includes(action)) {
      const P=ctx.P,actuel=contexte(P,a);
      exiger(P&&actuel(),'Vérifie le projet et la vidéo avant de préparer cet effet.');
      if(action==='suivre-local')return a.reglages===true?locaux.reglages(P,a.id):locaux.fiche(P,a.id);
      if(action==='image-locale')return locaux.apercu(P,a,actuel);
      if(action==='arreter-local')return locaux.arreter(P,a.id);
      if(action==='importer-local')return locaux.importer(P,a.id,()=>valide(P,a));
      if(action==='calcul-local')return locaux.creer(P,a,()=>valide(P,a));
      const conseil=await preparerEffets(P,a,{racine,installations:acces.installations()});
      exiger(actuel(),'Le projet a changé.');
      return conseil;
    }
    if(action==='regler-effets') {
      exiger(ctx.P && valide(ctx.P,a),'Rouvre la vidéo avant de régler le budget.');
      const b=caisseEffets(racine,ctx.P).regler(a);
      actualiserSignalEffets(ctx.P);
      return b;
    }
    if(action==='refuser-idee') {
      exiger(ctx.P&&valide(ctx.P,a)&&a.confirmer===true,'Vérifie le projet et la proposition.');
      const idee=ideesHiggsfield(ctx.P).find(x=>x.id===a.idee);
      exiger(idee,'Proposition introuvable.');
      temoinsEffets(ctx.P)(idee.id,'refuse',{idee:idee.id,modele:idee.modele});
      return {ok:true};
    }
    if (action==='installer') {
      exiger(a.confirmer===true,'Confirme l’installation du moteur choisi.');
      return acces.installer(a.acces);
    }
    if (action==='cle') return acces.emplacementCle();
    if (action==='connexion') {validerRacine(true);return acces.connecter();}
    if(action==='connexion-studio'||action==='quitter-studio') {
      exiger(a.confirmer===true&&valide(ctx.P,a),'Confirme ton choix Editing Room dans la fenêtre active.');
      exiger(![...essais.values()].some(t=>t.acces==='studio'&&(t.occupe||t.etat==='devis')),
        'Termine ou abandonne le devis Editing Room avant de changer de compte.');
      if(action==='quitter-studio') {
        observationEffets('studio',false);
        return acces.deconnecterStudio();
      }
      exiger(caisseEffets(racine,ctx.P).etat().mode!=='local','Le mode local est activé pour ce projet.');
      const compte=await acces.connecterStudio();
      observationEffets('studio',true);
      return compte;
    }
    if (action==='espace') {
      exiger(a.confirmer===true && a.acces==='cli','Confirme le changement d’espace de facturation.');
      exiger(![...essais.values()].some(t=>t.acces==='cli' && (t.occupe || t.etat==='devis')),
        'Termine ou abandonne le devis en cours avant de changer d’espace.');
      validerRacine(true);
      return acces.choisirEspace(a.espace);
    }
    if (action==='verifier') {
      exiger(caisseEffets(racine,ctx.P).etat().mode!=='local','Le mode local est activé pour ce projet.');
      if(['cli','api','studio'].includes(a.acces))observationEffets(a.acces,false);
      if(a.acces==='studio') {
        const compte=await acces.consulterStudio();
        observationEffets('studio',true);
        return compte;
      }
      if (a.acces==='cli') {
        validerRacine(true);
        const compte=await acces.consulterCompte();
        const liste=acces.catalogueCompte?await acces.catalogueCompte().catch(()=>null):null;
        observationEffets('cli',true,liste);
        return {...compte,catalogue:liste?.length??null};
      }
      exiger(a.acces==='api','Choisis un accès.');
      const {usd}=await acces.parApi('devis',{modele:'seedance26',consigne:'Un train traverse une vallée',secondes:4,qualite:'720p',cadre:'16:9'});
      exiger(present(usd),'Devis non vérifiable.');
      observationEffets('api',true);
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
        (r?.original?' · Raccord':'')+' · '+a.id.slice(0,6)+(r?.mode==='photo'?'.jpg':'.mp4');
      const m=await ajouterMedia(P,chemin,file,{nom,origine_higgsfield:true,modele_higgsfield:r?.modele??'seedance25'},actuel);
      exiger(m && actuel(),'Le projet a changé.');
      if(r)temoinsEffets(P)(a.id,'importe',{...r,media:m.id});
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
        t.noter(a.refuser===true?'refuse':'abandonne');
        oublier(t.id);
        return {ok:true};
      }
      throw new RefusHiggsfield('Action inconnue.');
    } catch(e) {
      if(t.etat==='transfert')t.noter('erreur');
      throw e;
    } finally {
      t.occupe=false;
      if (['attente','envoi','transfert'].includes(t.etat) || Date.now()>=t.limite) oublier(t.id);
    }
  }
  return {agir,fichier,detail,examiner,suivi:()=>suiviEffets(ctx.P,{racine,idees:ideesHiggsfield(ctx.P),historique:validerRacine()?historique():[]})};
}
