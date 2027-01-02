// Connexion volontaire à Editing Room. Le jeton reste en mémoire dans le processus serveur.
// Ni proxy d'outils générique, ni nouvelle tentative de génération, ni repli sur la clé API.
import {createServer} from 'node:http';
import fs from 'node:fs';
import {randomBytes,createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {ouvrir} from './plateforme.mjs';
import {ecouterIci} from './outils.mjs';
import {choisirModele,exiger,RefusHiggsfield} from './higgsfield-reglages.mjs';
import {styleEffet} from './effets-catalogue.mjs';

const cible='https://mcp.higgsfield.ai/mcp',autorite='https://higgsfield.ai/_clerk/oauth/';
const version='2025-06-18';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const outils=['list_workspaces','get_profile','media_upload','media_confirm','estimate_video_cost','generate_video'];
const suivis=['jobs_wait','show_generation_by_ids'];
const alea=()=>randomBytes(32).toString('base64url');
const reponseInvalide='Réponse Editing Room incomplète. Aucun renvoi automatique.';

async function reponse(r,id=null) {
  exiger(r.ok&&r.body,r.status===401?'Reconnecte Editing Room dans Dérush.':reponseInvalide);
  const ligne=/text\/event-stream/i.test(r.headers.get('content-type')||'');
  const decoder=new TextDecoder();
  let total=0,s='';
  for await(const b of r.body) {
    total+=b.byteLength;
    exiger(total<=6*1024**2,reponseInvalide);
    s+=decoder.decode(b,{stream:true});
    if(ligne) {
      const blocs=s.replaceAll('\r\n','\n').split('\n\n');
      s=blocs.pop();
      for(const bloc of blocs) {
        const d=bloc.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');
        if(!d)continue;
        const x=JSON.parse(d);
        if(id===x?.id)return x;
      }
    }
  }
  exiger(!ligne,reponseInvalide);
  return JSON.parse(s+decoder.decode());
}
async function connecter(reseau,naviguer) {
  const etat=alea(),preuve=alea();
  let origine,termine=false,ok,ko;
  const retour=new Promise((res,rej)=>{ok=res;ko=rej;});
  const serveur=createServer((req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'none'");
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Type','text/plain; charset=utf-8');
    const rejeter=()=>{res.writeHead(400);res.end('Retour invalide.');};
    if(termine||!origine||req.method!=='GET'||req.headers.host!==origine.host||!req.url.startsWith('/retour?')||req.url.length>8192)return rejeter();
    const p=new URL(req.url,origine).searchParams;
    if(p.get('state')!==etat||p.getAll('state').length!==1)return rejeter();
    termine=true;
    const code=p.get('code');
    if(!code||p.has('error')||p.getAll('code').length!==1){
      res.end('Connexion interrompue. Reviens dans Dérush.');
      ko(new RefusHiggsfield('Connexion refusée ou interrompue.'));
      return;
    }
    res.end('Reviens dans Dérush pour vérifier ton compte. Tu peux fermer cet onglet.');
    ok(code);
  });
  let minuteur;
  const post=async(quoi,body,type)=>reponse(await reseau(autorite+quoi,{method:'POST',redirect:'error',
    headers:{Accept:'application/json','Content-Type':type},body,signal:AbortSignal.timeout(20000)}));
  try {
    const port=await ecouterIci(serveur);
    origine=new URL('http://127.0.0.1:'+port+'/retour');
    const info=await post('register',JSON.stringify({client_name:'Dérush · VFX',redirect_uris:[origine.href],
      token_endpoint_auth_method:'none',grant_types:['authorization_code'],response_types:['code'],scope:'openid email'}),'application/json');
    exiger(typeof info.client_id==='string'&&info.client_id.length>0&&info.client_id.length<512,'Higgsfield n’a pas reconnu cette application.');
    const args={client_id:info.client_id,redirect_uri:origine.href,resource:cible};
    const params=new URLSearchParams({...args,response_type:'code',scope:'openid email',state:etat,
      code_challenge_method:'S256',code_challenge:createHash('sha256').update(preuve).digest('base64url')});
    minuteur=setTimeout(()=>ko(new RefusHiggsfield('Délai de connexion dépassé.')),180000);
    exiger(naviguer(autorite+'authorize?'+params)!==false,'Navigateur indisponible.');
    const code=await retour;
    const r=await post('token',new URLSearchParams({...args,grant_type:'authorization_code',code,code_verifier:preuve}),
      'application/x-www-form-urlencoded');
    exiger(typeof r.access_token==='string'&&r.access_token.length>8&&/^bearer$/i.test(r.token_type),'Autorisation Editing Room absente.');
    return {jeton:r.access_token,expiration:Date.now()+1000*Math.min(86400,Number(r.expires_in)||3600)-15000};
  } finally {clearTimeout(minuteur);serveur.close();serveur.closeAllConnections();}
}

function dialogue(reseau,auth) {
  let session=null,protocole=version;
  const noms=new Map();
  async function envoyer(method,params,notification=false) {
    exiger(Date.now()<auth.expiration,'Reconnecte Editing Room.');
    const id=randomUUID(),headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+auth.jeton};
    if(session)headers['Mcp-Session-Id']=session;
    if(method!=='initialize')headers['MCP-Protocol-Version']=protocole;
    const r=await reseau(cible,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',...(!notification?{id}:{}),method,params}),
      redirect:'error',signal:AbortSignal.timeout(60000)});
    if(method==='initialize') {
      session=r.headers.get('Mcp-Session-Id');
      exiger(!session||/^[\x21-\x7e]{1,512}$/.test(session),reponseInvalide);
    }
    if(notification){exiger(r.ok,reponseInvalide);await r.body?.cancel();return;}
    const rep=await reponse(r,id);
    exiger(rep.id===id&&!rep.error&&rep.result,reponseInvalide);
    return rep.result;
  }
  async function demarrer() {
    const d=await envoyer('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'derush-vfx',version:'1.0.0'}});
    exiger([version,'2025-11-25','2025-03-26'].includes(d.protocolVersion),'Version MCP de Higgsfield non prise en charge.');
    protocole=d.protocolVersion;
    await envoyer('notifications/initialized',{},true);
    let cursor;
    for(let i=0;i<16;i++){
      const r=await envoyer('tools/list',cursor?{cursor}:{});
      exiger(Array.isArray(r.tools),reponseInvalide);
      for(const {name} of r.tools)if(typeof name==='string'){
        const court=name.replace(/^(?:higgsfield_|hf_)/,'');
        if(outils.includes(court)||suivis.includes(court))noms.set(court,name);
      }
      cursor=r.nextCursor;
      if(!cursor||outils.every(k=>noms.has(k))&&noms.has('jobs_wait'))break;
    }
    exiger(outils.every(k=>noms.has(k))&&suivis.some(k=>noms.has(k)),'Le compte ne propose pas toutes les opérations de devis et de suivi requises. Aucun envoi.');
  }
  async function appeler(nom,args={}) {
    if(nom==='jobs_wait'&&!noms.has(nom)) {
      nom='show_generation_by_ids';
      args={jobs:args.jobs};
    }
    exiger((outils.includes(nom)||suivis.includes(nom))&&noms.has(nom),'Opération Editing Room indisponible.');
    const r=await envoyer('tools/call',{name:noms.get(nom),arguments:args});
    exiger(!r.isError,reponseInvalide);
    const contenu=r.structuredContent??JSON.parse(r.content?.find(x=>x.type==='text')?.text??'null');
    exiger(contenu&&!contenu.error,reponseInvalide);
    return contenu;
  }
  return {demarrer,appeler};
}

export function parametresStudio(c) {
  const m=choisirModele(c.modele),images=c.images??[],style=styleEffet(m.id,c.style);
  exiger(m.mcp&&uuid(c.video)&&Array.isArray(images)&&images.every(uuid)&&images.length>=(m.minPhotos??0)&&
    images.length<=(m.maxPhotos??0)&&Object.hasOwn(m.clip,c.qualite),'Vérifie le modèle et les médias Editing Room.');
  const params={model:m.mcp,resolution:c.qualite,count:1,prompt:c.consigne,
    medias:[{role:'video',value:c.video},...images.map(value=>({role:'image',value}))],
    use_credits:true,use_unlim:false,use_free_gens:false,use_free_upscale:false};
  if(m.id==='relight') {
    exiger(style,'Choisis une lumière.');
    params.relight={preset:style.id,lights:style.lights};
  } else if(m.id==='angle') {
    exiger(style,'Choisis un angle.');
    params.mode='angles';params.render='edit';
    params.angle={preset:style.id,azimuth:style.azimuth,elevation:style.elevation,shot:'auto'};
  } else if(m.id==='mouvement') {
    exiger(style,'Choisis un mouvement.');
    params.mode='move';params.move_id=style.id;
  }
  return params;
}

export function ouvrirStudio({reseau=fetch,naviguer=ouvrir}={}) {
  let courant=null,occupe=false;
  // La référence du fournisseur ne quitte jamais le serveur. Elle appartient à la
  // demande qui vient d’être chiffrée, pour cette session et cet espace seulement.
  const devis=new WeakMap();
  const actif=()=>!!courant&&Date.now()<courant.expiration;
  const etatStudio=()=>({studio:actif(),studio_connexion:occupe});
  function deconnecterStudio() {
    exiger(!occupe,'Termine la connexion en cours.');
    courant=null;
    return etatStudio();
  }
  async function compteStudio() {
    exiger(actif(),'Connecte Editing Room dans Dérush.');
    const ref=courant;
    const {workspaces}=await ref.appeler('list_workspaces');
    exiger(ref===courant&&Array.isArray(workspaces),'Espace de facturation indisponible.');
    const disponibles=workspaces.filter(x=>x.is_billing_eligible!==false);
    const choix=disponibles.filter(x=>x.is_selected===true);
    const espace=choix.length===1?choix[0]:disponibles.length===1&&!workspaces.some(x=>x.is_selected)?disponibles[0]:null;
    exiger(uuid(espace?.id)&&Number.isFinite(espace.credits)&&espace.credits>=0,
      'Sélectionne un seul espace de facturation sur ton compte Higgsfield puis vérifie-le ici.');
    return {espace:espace.id,nom:typeof espace.name==='string'?espace.name.slice(0,100):'Mon espace',
      courriel:ref.identifiant,credits:espace.credits};
  }
  async function consulterStudio() {
    const {espace,nom,credits}=await compteStudio();
    return {espace,nom,credits,ok:true};
  }
  async function connecterStudio() {
    exiger(!occupe,'Connexion déjà en cours.');
    occupe=true;
    try {
      const auth=await connecter(reseau,naviguer);
      const {demarrer,appeler}=dialogue(reseau,auth);
      await demarrer();
      const p=await appeler('get_profile');
      exiger(typeof p.id==='string'&&p.id.length>0&&p.id.length<=256,reponseInvalide);
      courant={expiration:auth.expiration,appeler,identifiant:p.id};
      return await consulterStudio();
    } finally {occupe=false;}
  }
  async function appeler(nom,params,espace) {
    exiger(actif()&&uuid(espace),'Connexion Editing Room expirée.');
    const reference=courant;
    const r=await reference.appeler(nom,params);
    exiger(courant===reference,'La connexion a changé. Vérifie ton compte avant tout nouvel envoi.');
    return r;
  }
  async function chargerStudio(f,espace) {
    const photo=f.endsWith('.jpg'),type=photo?'image':'video',mime=photo?'image/jpeg':'video/mp4';
    const s=fs.lstatSync(f);
    exiger(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=220*1024**2,'Média invalide pour Editing Room.');
    const {uploads}=await appeler('media_upload',{filename:'derush-'+randomUUID()+(photo?'.jpg':'.mp4'),content_type:mime,
      method:'upload_url',workspace_id:espace},espace);
    const [u]=uploads??[];
    exiger(uploads?.length===1&&uuid(u?.media_id)&&(!u.workspace_id||u.workspace_id===espace)&&u.content_type===mime,reponseInvalide);
    const url=new URL(u.upload_url);
    exiger(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
      /^(?:[a-z0-9.-]+\.higgsfield\.(?:ai|io)|[a-z0-9-]+\.cloudfront\.net|[a-z0-9.-]+\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com|[a-z0-9.-]+\.r2\.cloudflarestorage\.com)$/.test(url.hostname),
      'Adresse de transfert non reconnue.');
    const retour=await reseau(url,{method:'PUT',redirect:'error',headers:{'Content-Type':mime,'Content-Length':String(s.size)},
      body:fs.createReadStream(f),duplex:'half',signal:AbortSignal.timeout(180000)});
    await retour.body?.cancel();
    exiger(retour.status===200,'Transfert Editing Room interrompu.');
    const {results}=await appeler('media_confirm',{media_id:u.media_id,workspace_id:espace,type},espace);
    exiger(results?.length===1&&results[0].media_id===u.media_id&&/^(confirmed|completed|success|ok|ready|uploaded|already_confirmed)$/i.test(results[0].status),
      'Transfert non confirmé. Aucune génération lancée.');
    return u.media_id;
  }
  async function prixStudio(c,espace) {
    const precedent=devis.get(c);
    devis.delete(c);
    const params=parametresStudio(c),r=await appeler('estimate_video_cost',{params},espace);
    const validation=r.input_check,propose=r.prepared_params;
    exiger(!Object.keys(r.adjustments??{}).length&&(!validation||validation.required_media_present===true&&!validation.missing_roles?.length)&&
      (!propose||['model','resolution','count','mode','render','move_id','use_credits','use_free_gens','use_unlim','use_free_upscale','relight','angle','prompt'].every(k=>
        !Object.hasOwn(propose,k)||isDeepStrictEqual(propose[k],params[k]))&&
        (!propose.medias||Array.isArray(propose.medias)&&propose.medias.length===params.medias.length&&propose.medias.every((v,i)=>
          v?.role===params.medias[i].role&&v.value===params.medias[i].value))),
      'Higgsfield propose des paramètres différents ou demande un autre média. Aucun rendu lancé.');
    const n=r.cost?.credits_exact;
    exiger(Number.isFinite(n)&&n>=0,'Devis exact Editing Room indisponible.');
    const ref=r.quote_ref;
    exiger(ref==null?!precedent?.ref:typeof ref==='string'&&ref.trim().length>0&&ref.length<=8192,
      'Référence du devis Editing Room indisponible. Reprends le devis.');
    devis.set(c,{session:courant,espace,ref,params:structuredClone(params)});
    return n;
  }
  async function creerStudio(c,espace) {
    const params=parametresStudio(c);
    const bon=devis.get(c);
    devis.delete(c);
    exiger(bon&&bon.session===courant&&bon.espace===espace&&isDeepStrictEqual(bon.params,params),
      'La session, le devis ou les paramètres ont changé. Aucun rendu lancé.');
    const r=await appeler('generate_video',{params:bon.ref?{ref:bon.ref}:params},espace),resultat=r.results?.[0];
    exiger(r.results?.length===1&&uuid(resultat?.id)&&resultat.type==='video'&&resultat.model===params.model&&
      !Object.keys(r.adjustments??{}).length,'Réponse de génération incertaine. Vérifie le compte, ne relance pas.');
    return resultat.id;
  }
  async function suivreStudio(id,espace) {
    exiger(uuid(id),'Rendu Editing Room inconnu.');
    const r=await appeler('jobs_wait',{jobs:[{index:0,job_id:id}],timeout_seconds:0},espace);
    const j=r.jobs?.[0];
    exiger(r.jobs?.length===1&&j?.job_id===id&&(!j.type||j.type==='video')&&
      ['pending','waiting','queued','dna','script','visuals','vision','flow','in_progress','ip_detect','completed','canceled','failed','nsfw','ip_detected','moderated','blocked','rejected','cancelled'].includes(j.status),reponseInvalide);
    if(j.status==='completed'){
      exiger(typeof j.result_url==='string'&&j.result_url,reponseInvalide);
      return {url:j.result_url};
    }
    return {statut:j.status==='ip_detected'?'blocked':j.status};
  }
  return {etatStudio,connecterStudio,deconnecterStudio,compteStudio,consulterStudio,chargerStudio,prixStudio,creerStudio,suivreStudio};
}
