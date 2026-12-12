// Connexion optionnelle à une application ChatGPT privée. Le PC initie les échanges.
// Pas de port réseau, de commande arbitraire ou de route publique vers la porte locale.
import fs from 'node:fs';
import path from 'node:path';
import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {dossierSupport,secretDeSession} from './plateforme.mjs';
import {lireJson} from './outils.mjs';
import {lireReglages} from './reglages.mjs';
import {DEFINITIONS,OUTILS_DISTANCE} from './porte-ia-outils.mjs';

const emplacement=()=>path.join(dossierSupport(),'application-privee.json');
const origine=/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.chatgpt\.site$/;
const verifier=c=>{
  if (!origine.test(c?.site) || !/^[a-f0-9]{64}$/.test(c?.cle) || !/^[\w.-]{32,512}$/.test(c?.billet))
    throw new Error('Il faut les coordonnées de ton application privée.');
  return c;
};
function enregistrer(r) {
  const f=emplacement()+'.'+randomUUID();
  try {
    fs.writeFileSync(f,JSON.stringify(r),{flag:'wx',mode:0o600});
    fs.renameSync(f,emplacement());
  } finally { fs.rmSync(f,{force:true}); }
}
export function reglerPasserelle(active) {
  const etat=lireJson(emplacement());
  if (!etat?.secret) throw new Error('Aucune application privée reliée à ce PC.');
  enregistrer({...etat,active:active===true});
}
export function installerPasserelle({site,cle,billet}) {
  const reglage=verifier({site,cle,billet});
  const avant=lireJson(emplacement());
  if (avant?.secret && avant.site!==site) throw new Error('Une autre application est reliée. Déconnecte-la dans Dérush avant de continuer.');
  fs.mkdirSync(dossierSupport(),{recursive:true});
  const secret=secretDeSession(JSON.stringify(reglage));
  if (secretDeSession(secret,true)!==JSON.stringify(reglage)) throw new Error('Échec de la protection du billet.');
  enregistrer({site,secret,active:true});
}
const empreinte=(cle,s)=>createHmac('sha256',cle).update(s).digest('hex');
function verifie(cle,corps,signature) {
  if (typeof corps!=='string' || typeof signature!=='string' || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(empreinte(cle,corps)),Buffer.from(signature));
}
export async function contacter(config,action,donnees={},signal,envoyer=fetch) {
  const {site,billet,cle}=verifier(config);
  const nonce=randomUUID();
  const corps=JSON.stringify({action,donnees,nonce,le:Date.now()});
  const rep=await envoyer(site+'/pc',{method:'POST',redirect:'error',cache:'no-store',
    headers:{'OAI-Sites-Authorization':'Bearer '+billet,'Content-Type':'application/json','X-Signature-Derush':empreinte(cle,corps)},
    body:corps,signal:AbortSignal.any([signal,AbortSignal.timeout(18000)].filter(Boolean))});
  if (!rep.ok) throw new Error('Application privée inaccessible.');
  const message=await rep.json();
  if (!verifie(cle,message.corps,message.signature)) throw new Error('Réponse non reconnue.');
  const r=JSON.parse(message.corps);
  if (r.nonce!==nonce || !r.ok) throw new Error('Échange non confirmé.');
  return r.donnees;
}

function valider(a,definition) {
  if (!a || typeof a!=='object' || Array.isArray(a)) return false;
  const {properties,required=[]}=definition.inputSchema;
  if (required.some(k=>!Object.hasOwn(a,k))) return false;
  for (const [k,v] of Object.entries(a)) {
    if (!Object.hasOwn(properties,k)) return false;
    const spec=properties[k];
    if (spec.type==='array') {
      if (!Array.isArray(v) || v.length>500 || v.some(s=>typeof s!=='string' || s.length>512)) return false;
    } else if (spec.type==='integer' ? !Number.isSafeInteger(v) : typeof v!==spec.type) return false;
    if (spec.enum && !spec.enum.includes(v)) return false;
    if (typeof v==='string' && v.length>(spec.maxLength??6000)) return false;
  }
  return true;
}
const echec=texte=>({isError:true,content:[{type:'text',text:texte}]});
/** Liste positive commune au plugin et au PC. L’app ne reçoit pas pour autant les 150 gestes du monteur. */
export async function jouerCommande(porte,commande) {
  const {outil,arguments:a}=commande;
  const d=DEFINITIONS.find(d=>d.name===outil);
  if (!OUTILS_DISTANCE.includes(outil) || !d || !valider(a,d)) return echec('Commande non prévue par la connexion privée.');
  if (outil==='ouvrir_suivi_montage' && !a.reference) return echec('Demande d’abord la référence à etat_montage_distance.');
  const r=await porte.appelerOutil(outil,a,{nom:'ChatGPT à distance',protocole:'2025-11-25'});
  if (r.isError) {
    const t=String(r.content?.[0]?.text??'').slice(0,480);
    // Les erreurs des pilotes ou des outils du système restent sur le PC.
    if (!t || /[\\\/]|https?:|@|[A-Za-z0-9_-]{45,}/i.test(t)) return echec('La demande a échoué. Vérifie les accès et le projet sur le PC.');
    return echec(t);
  }
  if (!r.structuredContent) return echec('Dérush n’a pas confirmé le résultat.');
  return {content:[{type:'text',text:JSON.stringify(r.structuredContent)}]};
}

export function creerPasserelle({porte,regie,fermee=()=>!!lireReglages().porte_fermee,echange=contacter,configuration}={}) {
  let connexion=null,etat='absente',dernier=0,site,active=false;
  const faits=new Map();
  function resume() {
    return {installee:!!site,site,active,etat,dernier:dernier||null};
  }
  function fermer() {
    const c=connexion;
    connexion=null;
    if (c) {clearTimeout(c.horloge);c.controle.abort();}
    etat=site?'arretee':'absente';
  }
  async function relever(c) {
    if (c!==connexion) return;
    if (fermee()) {fermer();return;}
    const encore=()=>c===connexion && !fermee() && !c.controle.signal.aborted;
    let suite=5200;
    try {
      const rep=await echange(c.config,'relever',{},c.controle.signal);
      if (!encore()) return;
      etat='reliee';dernier=Date.now();c.erreurs=0;
      const q=rep?.commande;
      if (q && /^[a-f0-9-]{36}$/.test(q.id) && Number.isFinite(q.le) && Math.abs(dernier-q.le)<90000) {
        etat='travail';
        const reponse=faits.get(q.id)??await jouerCommande(porte,q).catch(()=>echec('Le PC n’a pas pu effectuer cette demande.'));
        faits.set(q.id,reponse);
        if (faits.size>100) faits.delete(faits.keys().next().value);
        if (!encore()) return;
        await echange(c.config,'repondre',{id:q.id,reponse},c.controle.signal);
        if (!encore()) return;
        etat='reliee';dernier=Date.now();suite=400;
      }
    } catch {
      if (!encore()) return;
      etat='reconnexion';suite=Math.min(90000,3000*2**Math.min(5,c.erreurs++));
    }
    if (encore()) c.horloge=setTimeout(()=>relever(c),suite).unref();
  }
  function ouvrir() {
    fermer();
    const r=configuration??lireJson(emplacement());
    site=origine.test(r?.site)?r.site:undefined;
    active=!!site && r?.active===true;
    if (!active || fermee()) {etat=site?'arretee':'absente';return;}
    try {
      const config=verifier(configuration??JSON.parse(secretDeSession(r.secret,true)));
      if (config.site!==site) throw new Error();
      const c=connexion={config,controle:new AbortController(),erreurs:0};
      etat='connexion';
      void relever(c);
    } catch { etat='inaccessible'; }
  }
  function agir(action) {
    if (action==='oublier') {
      fermer();regie.fermer();faits.clear();
      fs.rmSync(emplacement(),{force:true});site=undefined;active=false;etat='absente';
    } else if (action==='couper' || action==='relier') {
      reglerPasserelle(action==='relier');
      if (action==='couper') {fermer();regie.fermer();faits.clear();}
      ouvrir();
    } else throw new Error('Action inconnue.');
    return resume();
  }
  return {ouvrir,fermer,resume,agir};
}
