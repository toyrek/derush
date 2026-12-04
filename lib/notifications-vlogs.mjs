// Une notification anonyme par nouveau MP4 pour les appareils qui l’ont demandée dans cette session 5G.
import crypto from 'node:crypto';
import http2 from 'node:http2';
import {noterErreur} from './journal.mjs';

function abonnementSur(s) {
  try {
    const u=new URL(s.endpoint);
    const permis=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)
      || /\.(?:push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname);
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname==='/'||!permis||u.href.length>3000)throw Error();
    const cle=Buffer.from(s.keys.p256dh,'base64url'),auth=Buffer.from(s.keys.auth,'base64url');
    if(cle.length!==65||cle[0]!==4||auth.length!==16)throw Error();
    crypto.ECDH.convertKey(cle,'prime256v1');
    return {url:u,cle,auth};
  }catch{throw Error('Cet abonnement aux notifications est invalide pour ce téléphone.');}
}
function clePublique(cle) {
  const {x,y}=cle.export({format:'jwk'});
  return Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]);
}
// RFC 8291 et 8188. Le téléphone seul peut lire le contenu de ce message.
function corpsChiffre(a) {
  const ephemere=crypto.createECDH('prime256v1'),publique=ephemere.generateKeys(),sel=crypto.randomBytes(16);
  const contexte=Buffer.concat([Buffer.from('WebPush: info\0'),a.cle,publique]);
  const ikm=crypto.hkdfSync('sha256',ephemere.computeSecret(a.cle),a.auth,contexte,32);
  const deriver=(nom,n)=>Buffer.from(crypto.hkdfSync('sha256',ikm,sel,'Content-Encoding: '+nom+'\0',n));
  const chiffre=crypto.createCipheriv('aes-128-gcm',deriver('aes128gcm',16),deriver('nonce',12));
  const enTete=Buffer.alloc(5);enTete.writeUInt32BE(4096);enTete[4]=publique.length;
  return Buffer.concat([sel,enTete,publique,chiffre.update(Buffer.from('{"vlog":true}\x02')),chiffre.final(),chiffre.getAuthTag()]);
}
function autorisation(a,cles,contact) {
  const partie=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const message=partie({typ:'JWT',alg:'ES256'})+'.'+partie({aud:a.url.origin,exp:Math.floor(Date.now()/1000)+3600,sub:contact});
  const signature=crypto.sign('sha256',Buffer.from(message),{key:cles.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  return 'vapid t='+message+'.'+signature+', k='+clePublique(cles.publicKey).toString('base64url');
}
function transmettre(url,entetes,corps) {
  return new Promise((ok,ko)=>{
    const session=http2.connect(url.origin);
    const fin=(err,code)=>{session.destroy();if(err)ko(err);else ok(code);};
    session.once('error',e=>fin(e));
    session.setTimeout(8000,()=>fin(Error('Le service de notification ne répond plus.')));
    const req=session.request({':method':'POST',':path':url.pathname+url.search,...entetes});
    req.once('error',e=>fin(e));
    req.once('response',h=>fin(null,Number(h[':status'])));
    req.end(corps);
  });
}
/** Garde au journal de Dérush (« Signaler un bug ») une alerte qui n’est pas partie : sans cela, la panne reste invisible. */
function noterAlerteManquee(message) {
  noterErreur({source:'programme',message,ou:'notification de vlog'});
}
export function creerAlertesVlogs({envoyer=transmettre,signaler=noterAlerteManquee}={}) {
  const abonnements=new Map();
  let cles;
  const paire=()=>cles??=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  function etat(id){return {active:abonnements.has(id),cle:clePublique(paire().publicKey).toString('base64url')};}
  function regler(id,abonnement){
    if(abonnement===null)abonnements.delete(id);
    else abonnements.set(id,abonnementSur(abonnement));
    return etat(id);
  }
  /** Envoie l’alerte à un téléphone. Lève une erreur quand le service de notification la refuse. */
  async function prevenir(id,a,contact){
    const corps=corpsChiffre(a);
    const reponse=await envoyer(a.url,{authorization:autorisation(a,paire(),contact),'content-encoding':'aes128gcm',
      'content-type':'application/octet-stream','content-length':String(corps.length),ttl:'3600',urgency:'normal'},corps);
    // 404 ou 410 : ce téléphone s’est désabonné. Son abonnement est retiré, ce n’est pas une panne.
    if([404,410].includes(reponse)){if(abonnements.get(id)===a)abonnements.delete(id);return;}
    if(reponse>=400)throw Error('Le service de notification a refusé l’alerte du vlog (réponse '+reponse+').');
  }
  async function livrer(contact){
    await Promise.all([...abonnements].map(async([id,a])=>{
      try{ await prevenir(id,a,contact); }
      // La vidéo reste dans le carnet : seule l’alerte manque. Elle est notée au journal au lieu d’être tue.
      catch(e){ try{signaler(e?.message??String(e));}catch{ /* Le journal ne doit jamais empêcher les autres alertes. */ } }
    }));
  }
  return {etat,regler,livrer,active:id=>abonnements.has(id),retirer:id=>abonnements.delete(id),fermer:()=>abonnements.clear()};
}
