// Vérifie le message que recevrait le service de notification. Aucun abonnement réel n’est utilisé.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {test} from 'node:test';
import {creerAlertesVlogs} from '../lib/notifications-vlogs.mjs';

await test('Seul le téléphone abonné peut lire l’alerte, même quand sa page est fermée',async()=>{
  const appareil=crypto.createECDH('prime256v1'),cle=appareil.generateKeys(),auth=crypto.randomBytes(16);
  const a={endpoint:'https://web.push.apple.com/essai',keys:{auth:auth.toString('base64url'),p256dh:cle.toString('base64url')}};
  const recus=[];let code=201;
  const alertes=creerAlertesVlogs({envoyer:async(url,h,b)=>{recus.push({url,h,b});return code;}});
  const contact='https://derush-essai.trycloudflare.com';
  assert.throws(()=>alertes.regler('moi',{...a,endpoint:'https://example.com/'}));
  await alertes.livrer(contact);assert.equal(recus.length,0);
  assert.equal(alertes.regler('moi',a).active,true);
  await alertes.livrer(contact);const {url,h,b}=recus[0];
  const [,jeton,pub]=/^vapid t=([.\w-]+), k=([\w-]+)$/.exec(h.authorization);
  const parties=jeton.split('.'),publique=Buffer.from(pub,'base64url');
  const jwk={kty:'EC',crv:'P-256',x:publique.subarray(1,33).toString('base64url'),y:publique.subarray(33).toString('base64url')};
  assert.ok(crypto.verify('sha256',Buffer.from(parties.slice(0,2).join('.')),{key:crypto.createPublicKey({key:jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(parties[2],'base64url')));
  const claims=JSON.parse(Buffer.from(parties[1],'base64url'));
  assert.equal(claims.aud,url.origin);assert.equal(claims.sub,contact);assert.ok(claims.exp>Date.now()/1000);
  assert.equal(b.readUInt32BE(16),4096);assert.equal(b[20],65);
  const emetteur=b.subarray(21,86),sel=b.subarray(0,16),chiffre=b.subarray(86,-16),tag=b.subarray(-16);
  assert.notDeepEqual(emetteur,publique);
  const hmac=(cle,...v)=>{const h=crypto.createHmac('sha256',cle);v.forEach(x=>h.update(x));return h.digest();};
  const ikm=hmac(hmac(auth,appareil.computeSecret(emetteur)),'WebPush: info\0',cle,emetteur,Buffer.from([1]));
  const deriver=(nom,n)=>hmac(hmac(sel,ikm),'Content-Encoding: '+nom+'\0',Buffer.from([1])).subarray(0,n);
  const gcm=crypto.createDecipheriv('aes-128-gcm',deriver('aes128gcm',16),deriver('nonce',12));gcm.setAuthTag(tag);
  assert.equal(Buffer.concat([gcm.update(chiffre),gcm.final()]).toString(),'{"vlog":true}\x02');
  code=410;await alertes.livrer(contact);assert.equal(alertes.active('moi'),false);
  alertes.regler('moi',a);alertes.retirer('moi');await alertes.livrer(contact);assert.equal(recus.length,2);
});

await test('Une alerte refusée ou perdue est signalée, l’abonnement reste et les autres téléphones sont prévenus',async()=>{
  const abonnement=chemin=>{
    const appareil=crypto.createECDH('prime256v1');
    return {endpoint:'https://web.push.apple.com/'+chemin,keys:{auth:crypto.randomBytes(16).toString('base64url'),p256dh:appareil.generateKeys().toString('base64url')}};
  };
  const contact='https://derush-essai.trycloudflare.com',telephones=['refuse','coupe','accepte'];
  const signales=[],servis=[];
  const envoyer=async url=>{
    if(url.pathname==='/coupe')throw Error('Le service de notification ne répond plus.');
    servis.push(url.pathname);
    return url.pathname==='/refuse'?403:201;
  };
  const alertes=creerAlertesVlogs({envoyer,signaler:message=>signales.push(message)});
  for(const nom of telephones)alertes.regler(nom,abonnement(nom));
  await alertes.livrer(contact);
  assert.deepEqual(servis.sort(),['/accepte','/refuse']);
  assert.equal(signales.length,2);
  assert.ok(signales.some(m=>m.includes('403')),'Le refus du service doit être dit avec sa réponse.');
  assert.ok(signales.some(m=>m.includes('ne répond plus')),'Une panne du réseau doit être dite.');
  // Un refus n’est pas un désabonnement : ces téléphones seront prévenus au prochain vlog.
  for(const nom of telephones)assert.equal(alertes.active(nom),true);
  // Un journal en panne ne prive pas les autres téléphones de leur alerte.
  const sansJournal=creerAlertesVlogs({envoyer,signaler:()=>{throw Error('Journal indisponible.');}});
  for(const nom of ['refuse','accepte'])sansJournal.regler(nom,abonnement(nom));
  servis.length=0;await sansJournal.livrer(contact);
  assert.deepEqual(servis.sort(),['/accepte','/refuse']);
});
