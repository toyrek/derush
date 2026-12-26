// Dérush — retrouver un tournage sans donner à l’IA les chemins de l’ordinateur.
// Les numéros viennent de Drive. Un fichier et un dossier homonymes ne sont jamais interchangeables.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {dossierSupport, numeroFichierDrive, MAC} from './plateforme.mjs';
import {lireJson, ecrireJson} from './outils.mjs';
import {lireReglages} from './reglages.mjs';
import {listerProjets} from './bibliotheque.mjs';
import {dossiersDrive} from './drive.mjs';
import {genreDe, surLeDriveSeulement} from './drive-medias.mjs';

const MAX = 500;
const fichierSources = () => path.join(dossierSupport(), 'dossiers-rushes.json');
const empreinte = s => createHash('sha256').update(s).digest('hex').slice(0, 24);
const ranger = (a,b) => a.nom.localeCompare(b.nom, 'fr', {numeric:true});
const simple = nom => !!nom && !/[\\/\0:]/.test(nom) && !nom.startsWith('.') && !/[. ]$/.test(nom);
const sous = (racine,f) => {
  const d = path.relative(racine, f);
  return !!d && d !== '..' && !d.startsWith('..'+path.sep) && !path.isAbsolute(d);
};

export function lienGoogleDrive(lien) {
  let u;
  try { u = new URL(lien); } catch { return null; }
  if (u.protocol !== 'https:' || u.host !== 'drive.google.com' || u.username || u.password) return null;
  const dossier = u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,180})\/?$/);
  const fichier = u.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,180})(?:\/(?:view|preview|edit))?\/?$/);
  const id = dossier?.[1] ?? fichier?.[1] ?? (/^\/(?:open|uc)\/?$/.test(u.pathname) && u.searchParams.getAll('id').length === 1 ? u.searchParams.get('id') : null);
  return id && /^[\w-]{10,180}$/.test(id) ? {id, genre:dossier ? 'dossier' : fichier ? 'fichier' : null} : null;
}

function repertoire(d) {
  try {
    if (!d || !fs.lstatSync(d).isDirectory()) return null;
    return fs.realpathSync(d);
  } catch { return null; }
}

export function dossiersAutorises() {
  const liste = lireJson(fichierSources(), []);
  return Array.isArray(liste) ? liste.filter(d => typeof d === 'string').map(dossier => ({
    source:'pc-'+empreinte(dossier), dossier, nom:path.basename(dossier), disponible:repertoire(dossier) === dossier
  })) : [];
}

// Seule la fenêtre du PC peut changer cette liste, jamais un appel de la porte.
export function changerDossiersAutorises({ajouter, retirer}) {
  const liste = dossiersAutorises().filter(x => x.source !== retirer).map(x => x.dossier);
  if (ajouter) {
    const d = repertoire(ajouter);
    if (!d || !path.basename(d) || !simple(path.basename(d)) || d === dossierSupport() || sous(dossierSupport(), d))
      throw new Error('Choisis un dossier de tournage accessible et distinct du dossier de Dérush.');
    if (!liste.includes(d)) liste.push(d);
  }
  ecrireJson(fichierSources(), liste);
  return dossiersAutorises();
}

export function sourcesDuPC() {
  const liste = dossiersAutorises().filter(x=>x.disponible).map(x=>({...x, type:'dossier'}));
  for (const p of listerProjets()) {
    if (!p.dans_bibliotheque) continue;
    const base = repertoire(p.dossier);
    if (!base) continue;
    const dossier = repertoire(path.join(base,'rushes'));
    if (!dossier || !sous(base,dossier) || liste.some(x=>x.dossier===dossier)) continue;
    liste.push({source:'projet-'+empreinte(dossier),nom:p.titre || path.basename(base),type:'projet',dossier});
  }
  return liste;
}

export function catalogueDuPC() {
  return sourcesDuPC().map(({source,nom,type})=>({source,nom,type}));
}

function racinesDrive(d) {
  if (!d) throw new Error('Connecte Google Drive pour ordinateur, puis rends ce tournage accessible dans Mon Drive ou un Drive partagé.');
  return [d.monDrive,d.partages].filter(Boolean).map(abs=>({abs:repertoire(abs),rel:path.basename(abs)})).filter(r=>r.abs);
}

const connus = new Map();
async function lireDossier(dossier) {
  try { return await fs.promises.readdir(dossier,{withFileTypes:true}); } catch { return []; }
}
async function vraiChemin(racine,f,dossier) {
  try {
    const st = await fs.promises.lstat(f);
    if (st.isSymbolicLink() || !(dossier ? st.isDirectory() : st.isFile())) return null;
    const abs = await fs.promises.realpath(f);
    return sous(racine,abs) ? {abs,st} : null;
  } catch { return null; }
}

/** Comparaison avec le vrai numéro, aussi quand le client connaît déjà le dossier parent.
 * Recherche bornée en largeur. Ne sonde ni les images ni le son des autres tournages. */
export async function chercherLienDrive(lien,{dossier='',drive=dossiersDrive(),numero=numeroFichierDrive,signal,delai=18000}={}) {
  const cible = lienGoogleDrive(lien);
  if (!cible) throw new Error('Il faut le lien Google Drive du dossier de tournage ou d’un fichier vidéo, photo ou audio.');
  const racines = racinesDrive(drive);
  const cle = racines.map(x=>x.abs).join('\n')+'\n'+cible.id;
  const limite = Date.now()+delai;
  const encore = () => { signal?.throwIfAborted(); return Date.now() < limite; };
  async function bon(x) {
    if (!encore() || (cible.genre && (cible.genre==='dossier') !== x.dossier)) return false;
    const r=await vraiChemin(x.racine,x.abs,x.dossier);
    if (!r || await numero(r.abs) !== cible.id) return false;
    if (connus.size>=300) connus.delete(connus.keys().next().value);
    connus.set(cle,x);
    return true;
  }
  const deja=connus.get(cle);
  if (deja && await bon(deja)) return deja;
  const file = [];
  if (dossier) {
    const morceaux = String(dossier).replace(/\/$/,'').split('/');
    const r = racines.find(x=>x.rel===morceaux[0]);
    if (!r || !morceaux.every(simple)) throw new Error('Donne un dossier relatif de parcourir_drive, avec sa racine.');
    let x = {...r,racine:r.abs,dossier:true};
    for (const nom of morceaux.slice(1)) {
      const rep = await vraiChemin(r.abs,path.join(x.abs,nom),true);
      if (!rep) throw new Error('Dossier indicatif introuvable sur le Drive. Vérifie-le ou enlève-le.');
      x = {abs:rep.abs,rel:x.rel+'/'+nom,racine:r.abs,dossier:true};
    }
    if (x.abs!==r.abs && await bon(x)) return x;
    file.push(x);
  } else for (const r of racines) file.push({...r,racine:r.abs,dossier:true});
  const fichiers = [];
  const largeur = MAC ? 3 : 12;
  let lus=0;
  async function chercher(candidats) {
    for (let i=0;i<candidats.length && encore();i+=largeur) {
      const lot=candidats.slice(i,i+largeur);
      const n=(await Promise.all(lot.map(bon))).indexOf(true);
      if (n>=0) return lot[n];
    }
    return null;
  }
  for (let i=0;i<file.length && i<4500 && lus<65000 && encore();i++) {
    const parent=file[i];
    const entrees=await lireDossier(parent.abs);
    const enfants=[], medias=[];
    for (const e of entrees) {
      if (++lus>65000 || !simple(e.name) || e.isSymbolicLink()) continue;
      const x={abs:path.join(parent.abs,e.name),rel:parent.rel+'/'+e.name,racine:parent.racine,dossier:e.isDirectory()};
      if (x.dossier) enfants.push(x);
      else if (cible.genre!=='dossier' && e.isFile() && genreDe(e.name)) medias.push(x);
    }
    enfants.sort((a,b)=>Number(path.basename(b.abs)==='Dérush')-Number(path.basename(a.abs)==='Dérush'));
    const rep=await chercher(enfants);
    if (rep) return rep;
    if (medias.length && (dossier || /[\\/]Dérush([\\/]|$)/i.test(parent.abs) || i<2)) {
      const rep=await chercher(medias);
      if (rep) return rep;
    } else fichiers.push(...medias);
    for (const x of enfants) if (x.rel.split('/').length<14 && file.length<4500) file.push(x);
  }
  const f=await chercher(fichiers);
  if (f) return f;
  throw new Error('Le numéro du lien n’a pas été retrouvé sur ce Drive. Vérifie la synchronisation, ajoute le dossier parent avec dossier_drive ou utilise le chemin confirmé par parcourir_drive. Aucun autre dossier n’a été sélectionné.');
}

/** Le lieu d'un tournage : ce que désigne le lien Drive (son numéro vérifié), ou une source du PC encore autorisée. */
async function lieuDuTournage(a,{signal,numero,drive,reglages=lireReglages,pc=sourcesDuPC}={}) {
  const google=!!a.lien;
  if (google===!!a.source) throw new Error('Indique soit le lien du tournage, soit une source de lister_sources_montage.');
  if (google) {
    if (reglages().drive_claude===false) throw new Error('L’accès de l’IA au Drive est coupé dans Connexions.');
    const x=await chercherLienDrive(a.lien,{dossier:a.dossier_drive,numero,drive,signal});
    return {google,x,nom:path.basename(x.abs)};
  }
  const lieu=pc().find(x=>x.source===a.source);
  if (!lieu) throw new Error('Cette source du PC est absente ou n’est plus autorisée. Relis lister_sources_montage.');
  return {google,nom:lieu.nom,x:{abs:lieu.dossier,racine:lieu.dossier,rel:lieu.source,dossier:true}};
}

/**
 * Le plan d'un tournage, pour une routine (lib/routines.mjs) : chaque média rangé sous la source, avec son nom relatif,
 * sa taille et sa date, sans rien ouvrir ni rien importer. Une source garde souvent tout un voyage : pas de limite à
 * 500 médias ici, la lecture s'arrête à `max` et le dit (`tronque`). Un fichier vide ou illisible n'y figure pas.
 */
export async function planSource(a,{max=6000,...o}={}) {
  const {google,x,nom}=await lieuDuTournage(a,o);
  const base=x.dossier?x.abs:path.dirname(x.abs);
  const liste=[];
  let visites=0,tronque=false;
  const prendre=async(abs,rel)=>{
    const genre=genreDe(abs);
    if (!genre) return;
    if (liste.length>=max) {tronque=true;return;}
    const f=await vraiChemin(base,abs,false);
    if (!f || !f.st.size) return;
    liste.push({nom:rel,genre,taille:f.st.size,modifie:f.st.mtimeMs,local:!google || !surLeDriveSeulement(f.st)});
  };
  if (!x.dossier) await prendre(x.abs,path.basename(x.abs));
  else {
    const suite=[x.abs];
    while (suite.length && !tronque) {
      o.signal?.throwIfAborted();
      const dossier=suite.shift();
      for (const e of await lireDossier(dossier)) {
        if (++visites>40000) {tronque=true;break;}
        if (!simple(e.name) || e.isSymbolicLink()) continue;
        const abs=path.join(dossier,e.name), rel=path.relative(base,abs).split(path.sep).join('/');
        if (e.isFile()) await prendre(abs,rel);
        else if (e.isDirectory() && rel.split('/').length<=8 && await vraiChemin(base,abs,true)) suite.push(abs);
      }
    }
  }
  return {nom,type:google?'drive':'pc',liste:liste.sort(ranger),tronque};
}

export async function selectionLocale(a,{signal,numero,drive,reglages=lireReglages,pc=sourcesDuPC}={}) {
  const {google,x,nom}=await lieuDuTournage(a,{signal,numero,drive,reglages,pc});
  const filtre=a.fichiers;
  if (filtre!=null && (!Array.isArray(filtre) || !filtre.length || filtre.length>MAX ||
    !filtre.every(t=>typeof t==='string' && t.split('/').every(simple)))) throw new Error('Choisis de 1 à 500 noms de fichiers du repérage, sans chemin absolu.');
  const retenus=filtre ? new Set(filtre) : null;
  const liste=[], base=x.dossier?x.abs:path.dirname(x.abs);
  let visites=0;
  const ajouter=async (abs,rel) => {
    const genre=genreDe(abs);
    if (!genre || (retenus && !retenus.has(rel))) return;
    if (liste.length>=MAX) throw new Error('Ce tournage dépasse 500 médias. Choisis une journée, un sous-dossier ou une liste de fichiers.');
    const f=await vraiChemin(base,abs,false);
    if (!f || !f.st.size) throw new Error('Un média est inaccessible ou vide. Vérifie la synchronisation avant de lancer le montage.');
    const r=x.dossier?x.rel+'/'+rel:x.rel;
    liste.push({nom:rel,genre,abs:f.abs,rel:r,dossier:path.posix.dirname(r),taille:f.st.size,modifie:f.st.mtimeMs,local:!google || !surLeDriveSeulement(f.st)});
  };
  if (!x.dossier) await ajouter(x.abs,path.basename(x.abs));
  else {
    const suite=[x.abs];
    while (suite.length) {
      signal?.throwIfAborted();
      const dossier=suite.shift();
      for (const e of await lireDossier(dossier)) {
        if (++visites>15000) throw new Error('Sélection trop vaste. Choisis un sous-dossier.');
        if (!simple(e.name) || e.isSymbolicLink()) continue;
        const abs=path.join(dossier,e.name), rel=path.relative(base,abs).split(path.sep).join('/');
        if (e.isFile()) await ajouter(abs,rel);
        else if (e.isDirectory() && (a.sous_dossiers===true || filtre?.some(n=>n.startsWith(rel+'/'))) && rel.split('/').length<=8 && await vraiChemin(base,abs,true)) suite.push(abs);
      }
    }
  }
  if (!liste.length || (retenus && liste.length!==retenus.size)) throw new Error('Aucun média exploitable ou sélection incomplète. Vérifie les noms et, pour les sous-dossiers, précise sous_dossiers.');
  const autorise=()=>google ? reglages().drive_claude!==false && racinesDrive(drive??dossiersDrive()).some(r=>r.abs===x.racine) : pc().some(s=>s.source===a.source && s.dossier===base);
  async function verifier() {
    signal?.throwIfAborted();
    if (!autorise() || (google && await (numero??numeroFichierDrive)(x.abs)!==lienGoogleDrive(a.lien).id))
      throw new Error('La source du tournage a changé ou son accès a été retiré.');
    for (const f of liste) await verifierFichier(f);
  }
  async function verifierFichier(f) {
    signal?.throwIfAborted();
    const lu=await vraiChemin(base,f.abs,false);
    if (!lu || lu.abs!==f.abs || lu.st.size!==f.taille || lu.st.mtimeMs!==f.modifie) throw new Error('Les rushes ont changé. Refais le repérage.');
  }
  return {nom, type:google?'drive':'pc',liste:liste.sort(ranger),verifier,verifierFichier,autorise};
}

export function resumeSource({nom,type,liste}) {
  return {nom,type,nombre:liste.length,octets:liste.reduce((t,f)=>t+(f.taille??0),0),
    videos:liste.filter(f=>f.genre==='video').length,photos:liste.filter(f=>f.genre==='photo').length,sons:liste.filter(f=>f.genre==='son').length,
    fichiers:liste.map(({nom,genre,taille})=>({nom,genre,octets:taille??null}))};
}
