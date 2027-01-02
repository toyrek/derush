// Connecteurs séparés. Aucune clé API dans l’app, ses IA ou ses projets.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {dossierSupport, programmeHiggsfield, montrer} from './plateforme.mjs';
import {lancer, lireJson} from './outils.mjs';
import {choisirModele, exiger, RefusHiggsfield} from './higgsfield-reglages.mjs';

import {ouvrirStudio} from './higgsfield-studio.mjs';
export const {etatStudio,connecterStudio,deconnecterStudio,compteStudio,consulterStudio,chargerStudio,
  prixStudio,creerStudio,suivreStudio}=ouvrirStudio();
export const moteur = () => path.resolve(process.env.DERUSH_HIGGSFIELD_MOTEUR || path.join(dossierSupport(),'moteurs','higgsfield'));
const local = () => path.join(moteur(),'.env.local');
const programme = () => path.join(moteur(),'dist','passerelle.js');
const solide = fichier => { try { const s=fs.lstatSync(fichier); return s.isFile() && s.nlink === 1; } catch { return false; } };
const environnement = () => Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  /^(PATH|PATHEXT|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|LANG|USER|USERNAME|XDG_(CONFIG|DATA|CACHE|RUNTIME)_(HOME|DIR)|DISPLAY|WAYLAND_DISPLAY|DBUS_SESSION_BUS_ADDRESS|HOMEDRIVE|HOMEPATH)$/i.test(k)));
export function installations() {
  const present=solide(programme());
  const api=present && solide(local()) && solide(path.join(moteur(),'dist','modeles.js')) &&
    lireJson(path.join(moteur(),'package.json'),{})?.version==='0.2.0';
  return {...etatStudio(),api, mise_a_jour:present && !api, cli:!!programmeHiggsfield(moteur()), installation:!!installation};
}
let installation;
export async function installer(acces) {
  exiger(['cli','api'].includes(acces),'Choisis un accès.');
  exiger(!installation,'Installation déjà en cours.');
  const outil=fileURLToPath(new URL('../outils/higgsfield.mjs',import.meta.url));
  try {
    installation=lancer(process.execPath,[outil,acces==='cli'?'installer-compte':'installer'],{
      cwd:path.dirname(outil),env:{...environnement(),DERUSH_HIGGSFIELD_MOTEUR:moteur()},dureeMax:600000});
    await installation;
    const etat=installations();
    exiger(etat[acces],'Installation non confirmée.');
    return {ok:true};
  } catch {
    throw new RefusHiggsfield('Installation interrompue. Vérifie npm, la connexion et les droits sur le dossier des moteurs.');
  } finally { installation=null; }
}
export function emplacementCle() {
  exiger(solide(local()),'Installe d’abord le moteur Higgsfield.');
  montrer(local());
  return {ok:true};
}
export function revisionCle() {
  exiger(solide(local()),'Fichier local absent.');
  const s=fs.statSync(local());
  return [s.ino,s.mtimeMs,s.ctimeMs].join('/');
}
export async function parApi(action, donnees) {
  exiger(installations().api,'Installe ou mets à jour le moteur API Higgsfield et configure la clé locale.');
  let valeur;
  try {
    const {out}=await lancer(process.execPath,[programme()],{cwd:moteur(),env:environnement(),entree:JSON.stringify({...donnees,action}),dureeMax:240000});
    valeur=JSON.parse(out);
  } catch { throw new RefusHiggsfield('Moteur Higgsfield indisponible. Vérifie le suivi avant de relancer.'); }
  exiger(!valeur.erreur,valeur.erreur);
  return valeur;
}

export async function parCompte(args, duree=90000) {
  const binaire=programmeHiggsfield(moteur());
  exiger(binaire,'Installe le CLI officiel Higgsfield.');
  try {
    const {out}=await lancer(binaire,[...args,'--json','--no-color'],{cwd:moteur(),env:environnement(),dureeMax:duree});
    return JSON.parse(out);
  } catch { throw new RefusHiggsfield('Commande Higgsfield indisponible. Vérifie la connexion et les crédits du compte.'); }
}
export function decrireEspaces(liste) {
  exiger(Array.isArray(liste) && liste.length && liste.length<=200 &&
    liste.every(e=>typeof e?.id==='string' && /^[a-z0-9][a-z0-9-]{0,127}$/i.test(e.id)) &&
    new Set(liste.map(e=>e.id)).size===liste.length && liste.filter(e=>e.is_selected===true).length<=1,
  'Espaces de facturation indisponibles. Vérifie ta connexion Higgsfield.');
  return liste.map((e,i)=>({id:e.id,nom:typeof e.name==='string' && e.name.trim()?e.name.trim().slice(0,100):'Espace '+(i+1),
    actif:e.is_selected===true,credits:Number.isFinite(e.credits)?e.credits:null,forfait:typeof e.plan_type==='string'?e.plan_type:null}));
}
const listerEspaces = async () => decrireEspaces(await parCompte(['workspace','list']));
async function etatCompte(espaces) {
  const actif=espaces.find(e=>e.actif);
  exiger(actif,'Clique sur Vérifier, puis sélectionne un espace de facturation.');
  const a=await parCompte(['account','status']);
  exiger(typeof a?.email==='string' && a.email && Number.isFinite(actif.credits??a.credits),'Impossible de vérifier le compte et ses crédits.');
  return {espace:actif.id, nom:actif.nom, courriel:a.email, forfait:actif.forfait || a.subscription_plan_type,
    credits:actif.credits??a.credits};
}
export async function compte() {
  return etatCompte(await listerEspaces());
}
export async function consulterCompte() {
  const espaces=await listerEspaces();
  return {espaces,...(espaces.some(e=>e.actif)?await etatCompte(espaces):{})};
}
export async function choisirEspace(id) {
  const espaces=await listerEspaces();
  exiger(espaces.some(e=>e.id===id),'Cet espace de facturation est indisponible.');
  try {
    await lancer(programmeHiggsfield(moteur()),['workspace','set',id],{cwd:moteur(),env:environnement(),dureeMax:20000});
  } catch {throw new RefusHiggsfield('Changement refusé. Clique sur Vérifier pour relire le compte.');}
  const etat=await consulterCompte();
  exiger(etat.espace===id,'Espace de facturation non confirmé.');
  return etat;
}
let connexion;
export async function connecter() {
  const binaire=programmeHiggsfield(moteur());
  exiger(binaire,'Installe le CLI officiel Higgsfield.');
  exiger(!connexion,'Une connexion est en cours.');
  try {
    connexion=lancer(binaire,['auth','login'],{cwd:moteur(),env:environnement(),dureeMax:300000});
    await connexion;
    await listerEspaces();
    return {ok:true};
  } catch(e) {
    if(e instanceof RefusHiggsfield) throw e;
    throw new RefusHiggsfield('Connexion interrompue. Tu peux reprendre depuis « Se connecter ».');
  } finally { connexion=null; }
}

const uuid = v => typeof v==='string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
// Une entrée de catalogue renseigne la recherche. Elle ne devient jamais une commande.
export function filtrerCatalogue(modeles,parcours) {
  exiger(Array.isArray(modeles)&&Array.isArray(parcours),'Catalogue du compte indisponible.');
  const objets=[];
  for(const [liste,workflow] of [[modeles,false],[parcours,true]]) {
    for(const x of liste.slice(0,600)) {
      const id=x?.job_type;
      if(typeof id!=='string'||!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id))continue;
      const nom=typeof x.display_name==='string'&&/^[\p{L}\d +_/():.&-]{1,90}$/u.test(x.display_name)?x.display_name:id.replaceAll('_',' ');
      const type=['video','image','audio','text','3d','data'].includes(x.type)?x.type:'autre';
      objets.push({id,nom,type,workflow});
    }
  }
  exiger(objets.length,'Catalogue du compte vide.');
  return objets;
}
export async function catalogueCompte() {
  const [modeles,parcours]=await Promise.all([parCompte(['model','list']),parCompte(['workflow','list'])]);
  return filtrerCatalogue(modeles,parcours);
}
export function parametresCompte(c,devis=false) {
  const m=choisirModele(c.modele);
  const images=c.images ?? (c.reference?[c.reference]:[]);
  exiger(Array.isArray(images) && images.length<=8 && images.every(uuid) && (!c.video || uuid(c.video)),
    'Référence média Higgsfield non reconnue.');
  exiger(m.cli && m.acces.includes('cli') && (m.plan || m.photo || c.video) &&
    images.length>=(m.minPhotos??0) && images.length<=(m.maxPhotos??8),'Ce modèle demande un autre accès ou des références différentes.');
  const args=[m.cli],duree=String(c.secondes),def=['--resolution',c.qualite],format=['--aspect_ratio',c.cadre];
  const texte=['--prompt',c.consigne],muet=['--generate_audio','false'];
  // Les workflows ont des paramètres de coût distincts. Aucune adresse de fichier
  // ne peut être interprétée par le CLI, les médias sont déjà des UUID confirmés.
  if(m.workflow&&devis)return ['workflow',m.cli,'--duration',duree,...def];
  switch(m.id) {
    case 'fond-photo':case 'fond-lite':args.push(...texte,...format,...def);break;
    case 'magi25':case 'wan':case 'muse':
      args.push(...texte,'--mode',c.video?'video_edit':m.id==='magi25'?(images.length?'omni_reference':'t2v'):'generate');
      if(m.id!=='muse')args.push(...muet);
      if(m.id!=='muse')args.push(...def);
      if(!c.video)args.push('--duration',duree,...format);
      break;
    case 'flux-video':args.push(...texte);break;
    case 'kling-edit':args.push(...texte,'--mode',c.qualite);break;
    case 'cinema':args.push(...texte,...def,...format,...muet,'--duration',duree,'--mode','t2v');break;
    case 'dessin':return [...args,...texte,...def,...muet,'--duration',duree,'--video',c.video,'--sketch',images[0]];
    case 'reframe':return [...args,...def,...format,'--duration',duree,'--video',c.video];
    case 'deflicker':return [...args,'--duration',duree,'--input-video',c.video];
    case 'masque':break;
    case 'sam3':args.push(...texte,'--apply_mask','true');break;
    case 'profondeur':args.push(...def,'--colormap','grayscale','--side_by_side','false');break;
    case 'fluidite-hf':args.push('--variant','bytedance','--fps',c.qualite);break;
    case 'agrandir':case 'topaz':args.push(...def);break;
    default:
      args.push(...texte,...def);
      if(m.plan) {
        args.push('--mode',c.video?'video_edit':images.length?'omni_reference':'t2v','--bitrate_mode','high',...muet);
        if(!c.video)args.push('--duration',duree,...format);
      }
  }
  if(c.video)args.push('--video-references',c.video);
  for(const id of images)args.push('--image-references',id);
  return args;
}
export async function chargerCompte(fichier) {
  const brut=await parCompte(['upload','create',fichier],240000);
  const r=Array.isArray(brut)?brut[0]:brut;
  const id=r?.id ?? r?.upload_id ?? r?.upload?.id;
  exiger(uuid(id),'Transfert sans identifiant utilisable. Aucune génération lancée.');
  return id;
}
export async function prixCompte(c) {
  const {credits}=await parCompte(['generate','cost',...parametresCompte(c,true)]);
  exiger(Number.isFinite(credits) && credits>=0,'Prix en crédits indisponible.');
  return credits;
}
export async function creerCompte(c) {
  const brut=await parCompte(['generate',choisirModele(c.modele).workflow?'workflow':'create',...parametresCompte(c)]);
  const r=Array.isArray(brut)?brut[0]:brut;
  const id=r?.id ?? r?.job_id ?? r?.jobs?.[0]?.id;
  exiger(uuid(id),'Envoi sans identifiant reconnu. Vérifie le compte avant toute autre tentative.');
  return id;
}
export async function suivreCompte(id) {
  exiger(uuid(id),'Demande introuvable.');
  const r=await parCompte(['generate','get',id]);
  const etat=String(r?.status).toLowerCase();
  if (['failed','canceled','cancelled','nsfw','moderated','blocked','rejected'].includes(etat)) return {statut:etat};
  if (['queued','pending','in_progress','processing','running','created'].includes(etat)) return {};
  exiger(etat==='completed' && typeof r.result_url==='string','Rendu non confirmé. Consulte les demandes de ton compte Higgsfield.');
  return {url:r.result_url};
}
