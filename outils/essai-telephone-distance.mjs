// L'accès à distance du téléphone, sur deux projets jetables. Le relais est simulé, sauf avec DERUSH_ESSAI_RELAIS_PUBLIC=1.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import http2 from 'node:http2';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as attendre} from 'node:timers/promises';
import {test} from 'node:test';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});

const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-mobile-'));
process.env.DERUSH_SUPPORT=path.join(dossier,'support');
process.env.DERUSH_BIBLIOTHEQUE=path.join(dossier,'projets');
const {Projet}=await import('../lib/projet.mjs');
const {ffmpeg}=await import('../lib/outils.mjs');
const {sourceDerush}=await import('../lib/telephone.mjs');
const {creerTelephoneDistant}=await import('../lib/telephone-distance.mjs');
const parcoursPublic=process.env.DERUSH_ESSAI_RELAIS_PUBLIC==='1';

async function attendreEtat(lire,delai=5000) {
  const fin=Date.now()+delai;
  while (Date.now()<fin) { const valeur=lire(); if(valeur)return valeur; await attendre(50); }
  throw new Error('Délai dépassé.');
}

await test('Piloter un montage depuis un téléphone relié',async t=>{
  const ctx={P:null,porteTete:0};
  const film=new Projet(path.join(process.env.DERUSH_BIBLIOTHEQUE,'Montage A'));
  const suite=new Projet(path.join(process.env.DERUSH_BIBLIOTHEQUE,'Montage B'));
  const video=path.join(film.racine,'mire.mp4');
  await ffmpeg(['-y','-v','error','-f','lavfi','-i','testsrc2=size=480x270:rate=5:duration=2','-an','-c:v','libx264','-pix_fmt','yuv420p',video]);
  film.d.medias=[{id:'M1',nom:'Mire',chemin:video,type:'video',duree:2}];
  film.d.montage=[{type:'plan',id:'P1',media:'M1',entree:0,sortie:2}];
  film.sauver(); suite.sauver();
  const versions=path.join(film.racine,'vidéos');
  fs.mkdirSync(versions,{recursive:true});
  fs.copyFileSync(video,path.join(versions,'mire-finie.mp4'));
  const recus=[];
  const source=sourceDerush(ctx,{
    ouvrirProjet:d=>{ctx.P=d===film.racine?film:suite;},
    demander:async(p,options)=>{await attendre(50);recus.push(options.message);return {ok:true,moteur:'codex'};},
  });
  let origineLocale, clore, ouvertures=0;
  const hote='essai-telephone.trycloudflare.com';
  async function tunnel(origine) {
    origineLocale=origine; ouvertures++;
    const fermeture=new Promise(ok=>{clore=ok;});
    return {url:'https://'+hote,fermeture,arreter:clore};
  }
  const telephone=creerTelephoneDistant({source,tunnel:parcoursPublic?undefined:tunnel,eveil:()=>{}});
  t.after(async()=>{await telephone.fermer();fs.rmSync(dossier,{recursive:true,force:true});});
  let base,invitation,secret,etat;
  const moi=crypto.randomBytes(18).toString('base64url');
  const lire=(p,options={})=>fetch(base+p,{...options,signal:AbortSignal.timeout(20000),headers:{
    ...(!parcoursPublic?{Host:hote,'X-Forwarded-Proto':'https'}:{}),...(secret?{'X-Derush-Telephone':secret}:{}),...options.headers}});
  const poster=(p,corps)=>lire(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(corps)});
  await t.test('l’ouverture ne crée qu’un relais et le lien arrive après la connexion',async()=>{
    assert.equal(telephone.etat().phase,'ferme');
    await Promise.all([telephone.agir('allumer',{ecrire:true}),telephone.agir('allumer',{ecrire:true})]);
    invitation=await attendreEtat(()=>{const e=telephone.etat();if(e.erreur)throw Error(e.erreur);return e.jumelage;},160000);
    base=parcoursPublic?new URL(invitation.lien).origin:origineLocale;
    assert.equal(invitation.chiffres,undefined);
    assert.ok(invitation.qr?.taille>40);
    if(!parcoursPublic) assert.equal(ouvertures,1);
    assert.equal((await (await lire('/sante')).json()).service,'derush-mobile');
    assert.match(await (await lire('/')).text(),/<title>Dérush<\/title>/);
  });
  await t.test('le PC confirme le nombre avant que le chat et la bibliothèque soient accessibles',async()=>{
    assert.equal((await lire('/api/etat')).status,401);
    assert.equal((await lire('/api/projets')).status,401);
    assert.equal((await (await poster('/api/jumeler',{moi,chiffres:'123456'})).json()).etat,'inconnu');
    const code=new URLSearchParams(new URL(invitation.lien).hash.slice(1)).get('j');
    const demande=await (await poster('/api/jumeler',{moi,code})).json();
    const pc=telephone.etat().demandes[0];
    assert.equal(demande.etat,'attente');assert.equal(pc.nombre,demande.nombre);
    assert.equal((await lire('/api/etat')).status,401);
    await telephone.agir('repondre',{demande:pc.id,accepter:true});
    const reponse=await (await poster('/api/jumeler',{moi})).json();
    secret=reponse.jeton;assert.ok(secret);assert.equal(telephone.etat().jumelage,null);
    etat=await (await lire('/api/etat')).json();
    assert.equal(etat.projet,null);assert.equal(etat.peut.projets,true);
  });
  await t.test('la bibliothèque ouvre le projet demandé et le direct suit le curseur du PC',async()=>{
    const liste=await (await lire('/api/projets')).json();
    assert.equal(liste.projets.length,2);
    assert.ok(!JSON.stringify(liste).includes('dossier'));
    const premier=liste.projets.find(p=>p.titre==='Montage A');
    assert.equal((await poster('/api/ouvrir-projet',{id:premier.id,cible:null})).status,200);
    etat=await (await lire('/api/etat')).json();
    const image=async e=>{const r=await lire(e.moniteur.src+'?k='+e.billet);assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer());};
    const debut=await image(etat);
    assert.ok(debut.length>1000);assert.equal(debut.readUInt16BE(0),0xffd8);
    ctx.porteTete=1;
    etat=await (await lire('/api/etat')).json();
    assert.equal(etat.moniteur.temps,1);
    assert.ok(!debut.equals(await image(etat)));
    const r=await lire('/video/mire-finie.mp4?k='+etat.billet,{headers:{Range:'bytes=0-63'}});
    assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,64);
  });
  await t.test('une reconnexion en 5G ne redemande pas le même montage',async()=>{
    const donnees={message:'Raccourcis le premier plan.',id:crypto.randomUUID(),cible:etat.projet.cible};
    const reponses=await Promise.all([poster('/api/ecrire',donnees),poster('/api/ecrire',donnees)]);
    for (const r of reponses) assert.equal((await r.json()).lance,true);
    assert.deepEqual(recus,['Raccourcis le premier plan.']);
    ctx.P=suite;
    assert.equal((await poster('/api/ecrire',{...donnees,id:crypto.randomUUID()})).status,409);
    assert.equal((await poster('/api/arreter',{cible:donnees.cible})).status,409);
    assert.equal((await lire(etat.moniteur.src+'?k='+etat.billet)).status,404);
  });
  await t.test('le PC peut retirer le chat puis le téléphone, et fermer le relais',async()=>{
    await telephone.agir('regler',{ecrire:false});
    assert.equal((await lire('/api/projets')).status,403);
    assert.equal((await poster('/api/ecrire',{message:'Encore',id:crypto.randomUUID(),cible:etat.projet.cible})).status,403);
    assert.equal((await lire('/api/etat')).status,200);
    assert.equal((await lire('/api/telephone/distance')).status,404);
    assert.equal((await lire('/mcp')).status,404);
    await telephone.agir('retirer',{id:telephone.etat().appareils[0].id});
    assert.equal((await lire('/api/etat')).status,401);
    await telephone.agir('eteindre');assert.equal(telephone.etat().phase,'ferme');
    assert.equal(telephone.etat().appareils.length,0);
  });
});

// Ce que la fenêtre du PC montre pendant que l'accès s'ouvre, et quand le relais tombe en panne. Les relais sont
// tous faux : rien ne sort de cet ordinateur.
await test('L’ouverture de l’accès à distance : ses étapes, ses pannes', async (t) => {
  const source = sourceDerush({P: null, porteTete: 0}, {ouvrirProjet: () => {}, demander: async () => ({ok: true})});
  const adresse = 'https://essai-etapes.trycloudflare.com';
  const nouveau = (tunnel) => {
    const telephone = creerTelephoneDistant({source, tunnel, eveil: () => {}});
    t.after(() => telephone.fermer());
    return telephone;
  };
  const quand = (telephone, vrai) => attendreEtat(() => { const e = telephone.etat(); return vrai(e) ? e : null; });

  await t.test('la fenêtre du PC suit chaque étape, puis reçoit le lien', async () => {
    let avancer; // l'essai laisse passer le faux relais d'une étape à la suivante
    let clore;
    async function tunnel(origine, signal, surEtape) {
      for (const etape of ['installation', 'connexion', 'adresse']) {
        surEtape(etape);
        await new Promise((ok) => { avancer = ok; });
      }
      return {url: adresse, fermeture: new Promise((ok) => { clore = ok; }), arreter: () => clore()};
    }
    const telephone = nouveau(tunnel);
    const depart = await telephone.agir('allumer', {ecrire: true});
    assert.equal(depart.phase, 'ouverture');
    assert.equal(depart.etape, 'porte');
    assert.equal(depart.adresse, null);
    for (const etape of ['installation', 'connexion', 'adresse']) {
      const e = await quand(telephone, (x) => x.etape === etape);
      assert.equal(e.phase, 'ouverture');
      assert.equal(e.ecoute, false);
      avancer();
    }
    const ouvert = await quand(telephone, (x) => x.phase === 'ouvert' && x.jumelage);
    assert.equal(ouvert.etape, null);
    assert.equal(ouvert.adresse, adresse);
    assert.ok(ouvert.jumelage.lien.startsWith(`${adresse}/#j=`));

    // le relais s'arrête tout seul (Internet coupé, ordinateur en veille) : l'accès se ferme et dit pourquoi
    clore();
    const tombe = await quand(telephone, (x) => x.phase === 'erreur');
    assert.match(tombe.erreur, /s’est fermé tout seul/);
    assert.equal(tombe.adresse, null);
    assert.equal(tombe.appareils.length, 0);
  });

  await t.test('une panne dite par le relais s’affiche telle quelle, une erreur du système jamais', async () => {
    const panne = Object.assign(new Error('Le relais refuse pour le moment d’ouvrir un nouveau lien. Attends dix minutes, puis réessaie.'), {relais: true});
    const refuse = nouveau(async () => { throw panne; });
    await refuse.agir('allumer');
    assert.equal((await quand(refuse, (x) => x.phase === 'erreur')).erreur, panne.message);

    const casse = nouveau(async () => { throw new Error('spawn cloudflared ENOENT'); });
    await casse.agir('allumer');
    const e = await quand(casse, (x) => x.phase === 'erreur');
    assert.match(e.erreur, /n’a pas pu s’ouvrir/);
    assert.doesNotMatch(e.erreur, /ENOENT|spawn/);
  });

  await t.test('une adresse qui n’est pas celle du relais attendu est refusée, et le relais arrêté', async () => {
    let arrets = 0;
    const telephone = nouveau(async () => ({url: 'https://ailleurs.example.com', fermeture: new Promise(() => {}), arreter: () => { arrets++; }}));
    await telephone.agir('allumer');
    const e = await quand(telephone, (x) => x.phase === 'erreur');
    assert.match(e.erreur, /adresse inattendue/);
    assert.equal(e.adresse, null);
    assert.equal(arrets, 1);
  });

  await t.test('« Annuler l’ouverture » arrête le relais en route, sans message d’erreur', async () => {
    let recu = null; // le signal d'arrêt donné au relais
    const tunnel = (origine, signal) => new Promise((ok, ko) => {
      recu = signal;
      signal.addEventListener('abort', () => ko(new Error('arrêté')), {once: true});
    });
    const telephone = nouveau(tunnel);
    await telephone.agir('allumer');
    await attendreEtat(() => recu);
    assert.equal(telephone.etat().phase, 'ouverture');
    const e = await telephone.agir('eteindre');
    assert.equal(recu.aborted, true);
    assert.equal(e.phase, 'ferme');
    assert.equal(e.erreur, null);
    await attendre(50);
    assert.equal(telephone.etat().phase, 'ferme');
  });

  await t.test('tant que l’accès n’est pas ouvert, la fenêtre ne peut rien régler', async () => {
    const telephone = nouveau(async () => { throw new Error('jamais appelé'); });
    await assert.rejects(telephone.agir('jumelage'), /Ouvre d’abord l’accès à distance/);
    await assert.rejects(telephone.agir('regler', {ecrire: true}), /Ouvre d’abord l’accès à distance/);
  });

  // « recents » du résumé : ce que le serveur lit pour ne pas s'arrêter avec sa fenêtre (lib/serveur.mjs, doitQuitter)
  await t.test('un téléphone relié compte douze heures après son dernier signe : il retient Dérush, fenêtre fermée', async () => {
    let heure = Date.now(); // l'horloge de la porte, que l'essai avance
    let origine = null;
    const hote = 'essai-recents.trycloudflare.com';
    const telephone = creerTelephoneDistant({source, maintenant: () => heure, eveil: () => {},
      tunnel: async (o) => { origine = o; return {url: `https://${hote}`, fermeture: new Promise(() => {}), arreter: () => {}}; }});
    t.after(() => telephone.fermer());
    assert.deepEqual(telephone.resume(), {actif: false, en_ligne: 0, recents: 0});
    await telephone.agir('allumer');
    const invitation = (await quand(telephone, (x) => x.jumelage)).jumelage;
    // ouvert, mais personne n'est relié : rien ne retient Dérush
    assert.deepEqual(telephone.resume(), {actif: true, en_ligne: 0, recents: 0});

    const moi = crypto.randomBytes(18).toString('base64url');
    const demander = (chemin, corps = null, jeton = null) => fetch(origine + chemin, {
      method: corps ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), ...(corps ? {body: JSON.stringify(corps)} : {}),
      headers: {Host: hote, 'X-Forwarded-Proto': 'https', ...(corps ? {'Content-Type': 'application/json'} : {}), ...(jeton ? {'X-Derush-Telephone': jeton} : {})},
    });
    const code = new URLSearchParams(new URL(invitation.lien).hash.slice(1)).get('j');
    await demander('/api/jumeler', {moi, code});
    await telephone.agir('repondre', {demande: telephone.etat().demandes[0].id, accepter: true});
    const {jeton} = await (await demander('/api/jumeler', {moi})).json();
    assert.ok(jeton);
    assert.equal((await demander('/api/etat', null, jeton)).status, 200);
    assert.deepEqual(telephone.resume(), {actif: true, en_ligne: 1, recents: 1});

    // le téléphone part en veille dans une poche : plus « en ligne », mais l'accès sert encore
    heure += 3600e3;
    assert.deepEqual(telephone.resume(), {actif: true, en_ligne: 0, recents: 1});
    // treize heures sans un signe : il ne retient plus Dérush, et reste relié
    heure += 12 * 3600e3;
    assert.deepEqual(telephone.resume(), {actif: true, en_ligne: 0, recents: 0});
    assert.equal(telephone.etat().appareils.length, 1);
    // il revient : il compte de nouveau
    assert.equal((await demander('/api/etat', null, jeton)).status, 200);
    assert.equal(telephone.resume().recents, 1);

    await telephone.agir('eteindre');
    assert.deepEqual(telephone.resume(), {actif: false, en_ligne: 0, recents: 0});
  });
});

// Huit téléphones au plus : le neuvième prend la place du plus ancien, qui n'est plus relié. Ses alertes de vlogs
// doivent s'arrêter avec lui. Le service de notification est remplacé par un faux : rien ne sort de cet ordinateur.
await test('À neuf téléphones, le plus ancien laisse sa place et ne reçoit plus d’alerte de vlog', async (t) => {
  const envois = [];
  const vraieConnexion = http2.connect;
  http2.connect = (origine) => Object.assign(new EventEmitter(), {destroy() {}, setTimeout() {}, request(entetes) {
    envois.push(origine + entetes[':path']);
    const demande = new EventEmitter();
    demande.end = () => setImmediate(() => demande.emit('response', {':status': 201}));
    return demande;
  }});
  t.after(() => { http2.connect = vraieConnexion; });
  let livrer = null; // ce que les carnets appellent quand un vlog est livré
  const source = {...sourceDerush({P: null, porteTete: 0}, {ouvrirProjet: () => {}, demander: async () => ({ok: true})}),
    vlogs: {ecouter: (fn) => { livrer = fn; return () => { livrer = null; }; }, sommaire: () => ({nombre: 0, a_revoir: 0, dernieres: []}), liste: () => []}};
  const hote = 'essai-alertes.trycloudflare.com';
  let origine = null;
  const telephone = creerTelephoneDistant({source, eveil: () => {}, tunnel: async (o) => { origine = o; return {url: `https://${hote}`, fermeture: new Promise(() => {}), arreter: () => {}}; }});
  t.after(() => telephone.fermer());
  await telephone.agir('allumer', {ecrire: true});
  await attendreEtat(() => telephone.etat().jumelage);
  const demander = (chemin, corps = null, jeton = null) => fetch(origine + chemin, {
    method: corps ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), ...(corps ? {body: JSON.stringify(corps)} : {}),
    headers: {Host: hote, 'X-Forwarded-Proto': 'https', ...(corps ? {'Content-Type': 'application/json'} : {}), ...(jeton ? {'X-Derush-Telephone': jeton} : {})},
  });
  async function relier() {
    await telephone.agir('jumelage');
    const code = new URLSearchParams(new URL(telephone.etat().jumelage.lien).hash.slice(1)).get('j');
    const moi = crypto.randomBytes(18).toString('base64url');
    await demander('/api/jumeler', {moi, code});
    await telephone.agir('repondre', {demande: telephone.etat().demandes[0].id, accepter: true});
    return (await (await demander('/api/jumeler', {moi})).json()).jeton;
  }
  const abonnement = (nom) => ({endpoint: `https://web.push.apple.com/${nom}`, keys: {p256dh: crypto.createECDH('prime256v1').generateKeys().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url')}});
  const premier = await relier();
  assert.equal((await demander('/api/alerte-vlogs', {abonnement: abonnement('premier')}, premier)).status, 200);
  let dernier = null;
  for (let k = 0; k < 8; k++) dernier = await relier();
  assert.equal((await demander('/api/alerte-vlogs', {abonnement: abonnement('dernier')}, dernier)).status, 200);
  assert.equal(telephone.etat().appareils.length, 8);
  assert.equal((await demander('/api/etat', null, premier)).status, 401);
  livrer();
  await attendreEtat(() => envois.length);
  await attendre(100);
  assert.deepEqual(envois, ['https://web.push.apple.com/dernier']);
});

// Le lien de suivi (lib/projection.mjs) est ouvert depuis une conversation : certaines apps lui ajoutent leur
// paramètre (« ?utm_source=… ») avant le « # ». La page doit s'ouvrir quand même, sans rien ouvrir de plus.
await test('Le lien de suivi s’ouvre même quand l’app de discussion lui ajoute un paramètre', async (t) => {
  const {creerProjection} = await import('../lib/projection.mjs');
  const hote = 'essai-projection.trycloudflare.com';
  let origine = null;
  const projection = creerProjection({source: {etat: async () => ({projet: null})}, actuelle: () => true, retoucher: async () => ({}),
    tunnel: async (o) => { origine = o; return {url: `https://${hote}`, fermeture: new Promise(() => {}), arreter: () => {}}; }});
  t.after(() => projection.fermer());
  const invitation = await projection.ouvrir({id: 'c'.repeat(24), titre: 'Essai', P: {d: {montage: [], sortie: {fps: 30}}}}, {minutes: 5});
  assert.ok(invitation.lien.startsWith(`https://${hote}/#`));
  const lire = (chemin) => fetch(origine + chemin, {signal: AbortSignal.timeout(20000), headers: {Host: hote}});
  for (const chemin of ['/', '/?utm_source=chatgpt.com', '/?fbclid=abc']) {
    const r = await lire(chemin);
    assert.equal(r.status, 200, chemin);
    assert.match(await r.text(), /<title>Le montage en direct · Dérush<\/title>/);
  }
  // le paramètre n'ouvre rien de plus : l'état demande toujours le billet du lien
  assert.equal((await lire('/etat?utm_source=chatgpt.com')).status, 403);
});
