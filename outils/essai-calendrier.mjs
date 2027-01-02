// Calendrier natif. Horloge simulée, compte inventé et lecture sur 127.0.0.1.
// Aucun accès à Instagram, à Treg, à la bibliothèque ou aux clés de la personne.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
const base=fs.mkdtempSync(path.join(os.tmpdir(),'derush-dates-'));
const maison=path.join(base,'maison');
fs.mkdirSync(maison);
Object.assign(process.env,{TZ:'Europe/Paris',HOME:maison,USERPROFILE:maison,APPDATA:maison,
  XDG_CONFIG_HOME:maison,CODEX_HOME:path.join(maison,'.codex'),DERUSH_SUPPORT:path.join(base,'support'),
  DERUSH_DRIVE:path.join(base,'drive'),DERUSH_BIBLIOTHEQUE:path.join(base,'projets'),DERUSH_SONS:path.join(base,'sons'),
  DERUSH_CLAUDE:'sans-claude',DERUSH_CODEX:'sans-codex',DERUSH_AGY:'sans-agy',DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1'});
for(const k of Object.keys(process.env))if(/(?:_TOKEN|_SECRET|_API_KEY|_APIKEY|_ACCESS_KEY)$/.test(k))delete process.env[k];
const {Projet}=await import('../lib/projet.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const {cleVideo}=await import('../lib/fiches.mjs');
const {enregistrerPublication}=await import('../lib/suivi.mjs');
const {planLocalReel}=await import('../lib/publication.mjs');
const {FFMPEG}=await import('../lib/outils.mjs');
const {connexionInstagram}=await import('../lib/instagram-calendrier.mjs');
const {creerCalendrier,rendezVous}=await import('../lib/calendrier-publication.mjs');
const {ouvrirAccesPublication}=await import('../lib/medias-calendrier.mjs');
const {registreCalendrier}=await import('../lib/registre-calendrier.mjs');
const {outilsCalendrier}=await import('../lib/calendrier-porte.mjs');
const {outilsPublication}=await import('../lib/publication-porte.mjs');
const {definitionsPour,ouJouer,CONSIGNES_ESSENTIEL}=await import('../lib/porte-ia-outils.mjs');
const zone='Europe/Paris',test='cle-inventee-pour-ces-essais',compte='studio.exemple';
const pro='123456789123456',conteneur='2345678912345678',media='3456789123456789';
const reqLocale=fetch;
const obtenir=(url,options)=>{
  assert.match(String(url),/^http:\/\/127\.0\.0\.1:\d+\//);
  return reqLocale(url,{...options,redirect:'error'});
};
globalThis.fetch=()=>{throw Error('Accès extérieur inattendu.');};
const synthese=path.join(base,'bobine.mp4'),image=path.join(base,'image.jpg');
function produire(){
  execFileSync(FFMPEG,['-v','error','-f','lavfi','-i','testsrc2=s=180x320:r=30:d=4',
    '-f','lavfi','-i','sine=frequency=250:duration=4','-c:v','libx264','-preset','ultrafast','-threads','2','-c:a','aac',synthese]);
  execFileSync(FFMPEG,['-v','error','-i',synthese,'-frames:v','1',image]);
}
let numero=0;
function contexte(){
  const numeroLocal=++numero;
  const P=new Projet(path.join(base,'projets','Film '+numeroLocal));
  P.sauver();
  const dossier=path.join(P.racine,'vidéos'),video='Répétition.mp4';
  fs.mkdirSync(dossier,{recursive:true});
  const mp4=path.join(dossier,video),jpg=path.join(dossier,'Répétition-couverture.jpg');
  fs.copyFileSync(synthese,mp4);fs.copyFileSync(image,jpg);
  const local='2030-01-19T13:15',heure=Date.parse(local),legende='Un déjeuner et un départ. @demo #voyage';
  const d={P,heure,t:heure-3600000,appels:[],postes:[],receptions:[],video,mp4,jpg,legende,
    fenetre:'ma-fenetre',actif:true,parti:false,mode:'essai',sourceLocale:'',charge:0};
  const support=path.join(base,'support','situation-'+numeroLocal);
  const registre=registreCalendrier({support});
  const ok=objet=>new Response(JSON.stringify(objet),{status:200});
  async function requete(u,o){
    const url=new URL(u),action=url.pathname.replace('/call/instagram/','');
    assert.equal(url.origin,'https://treg.to');assert.equal(o.redirect,'error');
    assert(!u.includes(test));assert(!o.headers.Authorization);
    assert.equal(o.headers['X-Treg-Token'],test);
    const corps=o.body?JSON.parse(o.body):null;
    d.appels.push(action);
    if(action==='me')return ok({user_id:pro,username:d.autre?'autre':compte,account_type:'BUSINESS'});
    if(action===pro+'/content_publishing_limit')return ok({data:[{quota_usage:d.plein?50:0,config:{quota_total:50}}]});
    if(action===pro+'/media'&&!corps)return ok({data:d.doublon?[{media_product_type:'REELS',caption:legende,timestamp:new Date(d.t-65000).toISOString()}]:[]});
    if(action===pro+'/media'&&corps){
      d.charge++;
      assert.equal(corps.media_type,'REELS');assert.equal(corps.caption,legende);
      if(d.mode==='essai'){
        assert.deepEqual(corps.trial_params,{graduation_strategy:'MANUAL'});assert.equal(corps.share_to_feed,false);
      }else{assert(!Object.hasOwn(corps,'trial_params'));assert.equal(corps.share_to_feed,true);}
      if(d.refus)return new Response('refus',{status:400});
      const adresse=s=>d.sourceLocale+new URL(s).pathname;
      for(const [nom,f] of [['video_url',mp4],['cover_url',jpg]]){
        if(!corps[nom]){assert.equal(nom,'cover_url');continue;}
        const chemin=adresse(corps[nom]);
        assert(!chemin.includes('Répétition'));
        for(const [lien,init,statut] of [[d.sourceLocale+'/',{},404],[chemin+'?f=x',{},404],[chemin,{method:'POST'},404],
          [chemin,{headers:{Range:'bytes=3000000000-'}},416],[chemin,{method:'HEAD'},200]]){
          const r=await obtenir(lien,init);assert.equal(r.status,statut);
        }
        const original=fs.readFileSync(f);
        const premier=await obtenir(chemin,{headers:{Range:'bytes=0-2047'}});
        assert.equal(premier.status,206);
        assert.deepEqual(Buffer.from(await premier.arrayBuffer()),original.subarray(0,2048));
        if(!d.incomplet){
          const reste=await obtenir(chemin,{headers:{Range:'bytes=2048-'}});
          assert.deepEqual(Buffer.from(await reste.arrayBuffer()),original.subarray(2048));
        }
      }
      return ok({id:conteneur});
    }
    if(action===conteneur){
      if(d.progression){d.progression--;return ok({id:conteneur,status_code:'IN_PROGRESS'});}
      return ok({id:conteneur,status_code:d.parti?'PUBLISHED':d.expire?'EXPIRED':'FINISHED'});
    }
    if(action===pro+'/media_publish'){
      assert(d.t>=heure);
      assert.deepEqual(corps,{creation_id:conteneur});
      d.postes.push(d.t);d.parti=true;
      if(d.coupure)throw Error('coupure');
      return ok({id:media});
    }
    if(action===media)return ok({id:media,username:compte,media_product_type:'REELS',media_type:'VIDEO',is_shared_to_feed:!!d.fil,
      permalink:'https://www.instagram.com/reel/Exemple/',caption:legende,timestamp:new Date(d.t).toISOString()});
    throw Error('Route imprévue');
  }
  const opts={registre,maintenant:()=>d.t,connexion:cle=>connexionInstagram(cle,{requete}),
    inscrire:x=>d.receptions.push(x),pause:async()=>{if(d.pendant)await d.pendant();d.t+=60000;},
    ouvrir:(x,dir,o)=>ouvrirAccesPublication(x,dir,{...o,tunnel:async locale=>{
      d.sourceLocale=locale;
      const s=await obtenir(locale+'/sante');assert.equal((await s.json()).service,'derush-publication');
      return {url:'https://test-local.trycloudflare.com',arreter(){d.ferme=true;}};
    }})};
  d.registre=registre;
  d.autreFenetre=()=>creerCalendrier(opts);
  d.service=creerCalendrier(opts);
  d.redemarrer=()=>{d.service.fermer();d.service=creerCalendrier(opts);};
  d.voir=()=>d.service.consulter(P,{details:false});
  d.ligne=()=>d.voir().lignes[0];
  d.agir=(action,corps={})=>d.service.agir(P,{action,revision:d.voir().revision,...corps},{fenetre:d.fenetre,actif:()=>d.actif});
  d.proposition={video,revision:fichierLivre(P,video),mode:'essai',titre:'Une journée',legende,couverture:true,local,fuseau:zone};
  d.lier=async()=>{
    const r=await d.agir('verifier-compte',{cle:test,source:'dediee'});
    assert.equal(r.nom,compte);assert(!JSON.stringify(r).includes(test));
    await d.agir('relier',{billet:r.billet,confirmer:true,compte,cle:test});
    assert.equal(process.env.TREG_TOKEN,undefined);
    assert(!JSON.stringify(d.voir()).includes(test));
  };
  d.prevoir=async()=>{
    await d.lier();
    const r=await d.agir('proposer',{lignes:[{...d.proposition,mode:d.mode}]});
    assert.equal(r.programme,false);
    d.ids=r.ids;
    assert.equal(d.ligne().etat,'brouillon');
    return d.relire();
  };
  d.relire=async()=>{
    const b=await d.agir('relire',{ids:d.ids,mode:d.mode});
    assert(!JSON.stringify(b).includes(base));assert(!JSON.stringify(b).includes(test));
    return {billet:b.billet,mode:d.mode,ids:d.ids,compte,partage_auto:false,confirmer:true,transfert:true,public:d.mode==='classique'};
  };
  d.valider=async()=>{const c=await d.prevoir();await d.agir('programmer',c);assert.equal(d.ligne().etat,'programme');};
  d.point=async(date)=>{d.t=date;await d.service.examiner();return d.ligne().etat;};
  return d;
}

async function essais(){
  produire();
  assert.throws(()=>rendezVous('2027-03-28T02:05',zone,0),/n’existe pas/);
  assert.throws(()=>rendezVous('2027-10-31T02:15',zone,0),/deux fois/);
  assert.throws(()=>rendezVous('2027-02-29T12:15',zone,0));
  assert.throws(()=>rendezVous('2027-02-20T12:15','UTC',0));
  assert.equal(new Date(rendezVous('2027-03-28T20:10',zone,0).quand).toISOString(),'2027-03-28T18:10:00.000Z');
  console.log('✓ Heures civiles, heure inexistante ou ambiguë et fuseau modifié.');
  {
    const d=contexte(),autre=contexte(),api=outilsCalendrier(()=>d.P,d.service);
    const lire='lire_calendrier_publication',ajouter='proposer_calendrier_publication';
    assert.deepEqual(Object.keys(api),[lire,ajouter]);
    assert(CONSIGNES_ESSENTIEL.length<=2000&&CONSIGNES_ESSENTIEL.includes(ajouter));
    for(const profil of ['essentiel','complet'])for(const interne of [true,false]){
      const def=definitionsPour('2025-11-25',interne,{profil});
      for(const nom of [lire,ajouter]){
        assert.equal(ouJouer(nom),'serveur');
        assert.equal(typeof outilsPublication(()=>d.P)[nom],'function');
        const x=def.find(v=>v.name===nom);
        assert(x);assert.equal(x.annotations.readOnlyHint,nom===lire);
        assert.equal(x.annotations.openWorldHint,false);
        assert(!Object.keys(x.inputSchema.properties).some(p=>['cle','action','confirmer','compte','billet'].includes(p)));
      }
    }
    const vide=api[lire]().donnees;
    assert(!vide.peut_publier&&vide.validation_dans_derush);
    assert(!JSON.stringify(vide).includes(base));
    assert.throws(()=>api[lire]({projet:'autre'}));
    const {video,revision,local}=d.proposition;
    const proposition={reference:vide.reference,lignes:[{video,revision,local}]};
    assert.throws(()=>api[ajouter]({...proposition,action:'programmer'}));
    for(const extra of [{confirmer:true},{cle:test},{couverture:'oui'},{id:'a'},{revision:'périmée'},{mode:'public'},{video:'../ailleurs.mp4'}])
      assert.throws(()=>api[ajouter]({...proposition,lignes:[{...proposition.lignes[0],...extra}]}));
    assert.throws(()=>api[ajouter]({...proposition,lignes:[...proposition.lignes,...proposition.lignes]}));
    assert.equal(d.voir().lignes.length,0);
    const voisin=outilsCalendrier(()=>autre.P,d.service);
    assert.throws(()=>voisin[ajouter](proposition),/Relis/);
    await planLocalReel(d.P,video,revision,()=>true,{legende:d.legende});
    const x=api[ajouter](proposition).donnees;
    assert.equal(x.brouillons,1);assert(!x.programme&&!x.publie);
    assert.equal(d.ligne().legende,d.legende);assert(d.ligne().couverture);
    assert.equal(api[lire]().donnees.lignes[0].mode,'essai');
    assert.equal(voisin[lire]().donnees.lignes.length,0);
    assert.throws(()=>api[ajouter](proposition),/Relis/);
    assert.equal(await d.point(d.heure),'brouillon');
    assert(!d.appels.length&&!d.postes.length);
  }
  console.log('✓ MCP complet et essentiel, cloisonnement des projets, lot atomique et brouillons sans départ.');
  {
    const d=contexte();
    await planLocalReel(d.P,d.video,d.proposition.revision,()=>true,{legende:d.legende,moment:{jour:'2030-01-19',heure:'13:15'}});
    const v=d.service.consulter(d.P).videos[0];assert.equal(v.plans.instagram.local,d.proposition.local);
    assert.equal(v.plans.instagram.legende,d.legende);assert(v.couverture);
    const r=await d.agir('proposer',{lignes:[d.proposition]});
    assert.equal(r.ids.length,1);assert.equal(await d.point(d.heure),'brouillon');assert.equal(d.appels.length,0);
    await assert.rejects(()=>d.agir('programmer',{ids:r.ids,confirmer:true}));
    await assert.rejects(()=>d.agir('proposer',{lignes:[{...d.proposition,video:'../ailleurs.mp4'}]}));
    await assert.rejects(()=>d.agir('proposer',{lignes:[{...d.proposition,local:'2030-01-20T17:00'}]}));
    assert.equal(d.voir().lignes.length,1);assert(!d.postes.length);
  }
  {
    const d=contexte(),b=await d.prevoir();
    await assert.rejects(()=>d.agir('programmer',{...b,mode:'classique'}));
    await assert.rejects(()=>d.agir('programmer',b));
    const b2=await d.relire();d.fenetre='autre';
    await assert.rejects(()=>d.agir('programmer',b2));
    const b3=await d.relire();d.t+=11*60000;await assert.rejects(()=>d.agir('programmer',b3));
    const b4=await d.relire();fs.appendFileSync(d.jpg,'x');await assert.rejects(()=>d.agir('programmer',b4));
    assert.equal(d.ligne().etat,'brouillon');assert(!d.postes.length);
  }
  console.log('✓ Projet, version, couverture, compte, fenêtre, accord unique et expiration.');
  {
    const d=contexte();await d.valider();d.redemarrer();d.progression=1;
    assert.equal(await d.point(d.heure-610000),'programme');
    assert.equal(await d.point(d.heure-600000),'pret',d.ligne().message);
    assert.equal(d.charge,1);assert(d.ferme);assert.equal(d.postes.length,0);
    assert.equal(fs.readdirSync(d.registre.transferts()).length,0);
    assert.equal(await d.point(d.heure-1),'pret');assert(!d.postes.length);d.redemarrer();
    assert.equal(await d.point(d.heure),'publie',d.ligne().message);
    assert.deepEqual(d.postes,[d.heure]);assert.equal(d.receptions.length,1);
    assert.equal(d.ligne().lien,'https://www.instagram.com/reel/Exemple/');
    assert.equal(await d.point(d.heure+10000),'publie');assert.equal(d.postes.length,1);
    assert(!JSON.stringify(d.registre.lire()).includes('trycloudflare'));
    assert(!JSON.stringify(d.registre.lire()).includes(test));
  }
  console.log('✓ Relecture des octets, fermeture du relais, reprise, envoi à la seconde prévue et reçu.');
  {
    const d=contexte();await d.valider();
    const autre=d.autreFenetre();
    d.t=d.heure-40000;
    await Promise.all([d.service.examiner(),autre.examiner()]);
    assert.equal(d.ligne().etat,'pret');assert.equal(d.charge,1);
    d.t=d.heure;
    await Promise.all([d.service.examiner(),autre.examiner()]);
    assert.equal(d.receptions.length,1);assert.deepEqual(d.postes,[d.heure]);assert.equal(d.ligne().etat,'publie');
    autre.fermer();
  }
  {
    const d=contexte();await d.valider();
    assert.equal(await d.point(d.heure-120000),'pret');
    // Une publication à la main, après la programmation, a été rattachée au MP4.
    const lien='https://www.instagram.com/reel/DejaEnLigne/';
    assert(enregistrerPublication('moi',{lien,cle_fiche:cleVideo(d.P,d.video),titre:'Déjà publié',
      projet:d.P.d.titre,legende:d.legende,etat:'publie',publie_le:new Date(d.t).toISOString()}));
    assert.equal(await d.point(d.heure),'bloque');assert.equal(d.postes.length,0);
    assert.match(d.ligne().message,/suivi Instagram/);
  }
  {
    const d=contexte();await d.valider();
    const x=d.registre.lire().lignes[0],annuler=new AbortController();
    let accueil='',ferme=false;
    await assert.rejects(ouvrirAccesPublication(x,d.registre.transferts(),{
      signal:annuler.signal,tunnel:async racine=>{
        accueil=racine+'/sante';annuler.abort();
        return {url:'https://test-local.trycloudflare.com',arreter(){ferme=true;}};
      },
    }));
    assert(ferme);await assert.rejects(()=>obtenir(accueil));
    assert.equal(fs.readdirSync(d.registre.transferts()).length,0);
  }
  {
    const d=contexte();
    fs.appendFileSync(d.mp4,Buffer.alloc(5000000,8));
    d.proposition.revision=fichierLivre(d.P,d.video);
    d.proposition.couverture=false;
    await d.valider();
    const x=d.registre.lire().lignes[0];
    let locale;
    const acces=await ouvrirAccesPublication(x,d.registre.transferts(),{
      tunnel:async racine=>{locale=racine;return {url:'https://test-local.trycloudflare.com',arreter(){}};}
    });
    try{
      const url=locale+new URL(acces.video).pathname;
      const interrompu=await obtenir(url,{headers:{Range:'bytes=0-4500000'}});
      await interrompu.body.cancel();
      const b=fs.readFileSync(d.mp4);
      assert(!acces.complet());
      await Promise.all([[3000000,b.length-1],[0,2000000],[1000000,3000000]].map(async([de,a])=>{
        const r=await obtenir(url,{headers:{Range:'bytes='+de+'-'+a}});
        assert.equal(r.status,206);assert.deepEqual(Buffer.from(await r.arrayBuffer()),b.subarray(de,a+1));
      }));
      assert(acces.complet());
    }finally{await acces.fermer();}
    assert.equal(fs.readdirSync(d.registre.transferts()).length,0);
  }
  console.log('✓ Deux fenêtres, publication manuelle intercalée, coupure du relais et reprise par plages simultanées.');
  {
    const d=contexte();d.mode='classique';
    const b=await d.prevoir();await assert.rejects(()=>d.agir('programmer',{...b,public:false}));
    await d.agir('programmer',await d.relire());
    d.fil=true;assert.equal(await d.point(d.heure),'publie',d.ligne().message);
  }
  for(const erreur of ['autre','doublon','plein','refus','incomplet','expire','coupure','fil','retard','cle','couverture','legende']){
    const d=contexte();await d.valider();d[erreur]=true;
    if(erreur==='cle')d.registre.rangerCle('moi',test+'-autre');
    if(erreur==='couverture')fs.appendFileSync(d.jpg,'x');
    if(erreur==='legende')d.registre.changer(j=>{j.lignes[0].legende='Contenu remplacé';});
    const etat=await d.point(d.heure+(erreur==='retard'?300001:0)),inconnu=['coupure','fil'].includes(erreur);
    assert.equal(etat,erreur==='retard'?'manque':inconnu?'incertain':'bloque',erreur+' '+d.ligne().message);
    d.redemarrer();await d.point(d.heure+3600000);
    assert.equal(d.postes.length,inconnu?1:0,erreur);assert(d.charge<=1);
    if(erreur==='fil'){
      d.fil=false;await d.agir('recu',{id:d.ids[0]});
      assert.equal(d.ligne().etat,'publie');assert.equal(d.postes.length,1);
    }
  }
  console.log('✓ Aucun repli ni doublon après refus, transfert incomplet, incident ou modification des éléments validés.');
  for(const action of ['annuler','oublier']){
    const d=contexte();await d.valider();
    d.pendant=async()=>{await d.agir(action,{ids:d.ids,compte,confirmer:true});};d.progression=1;
    assert.equal(await d.point(d.heure-120000),'brouillon');assert(d.ferme);
    assert.equal(await d.point(d.heure),'brouillon');assert(!d.postes.length);
  }
  console.log('✓ Annulation et retrait de la connexion pendant le transfert.');
  {
    const d=contexte();
    d.P.d.espace='neutre';d.P.sauver();
    assert.throws(()=>d.voir(),/Personne/);assert(!d.appels.length);
  }
  {
    const d=contexte();
    for(const mode of ['youtube','tiktok','linkedin']){
      const r=await d.agir('proposer',{lignes:[{...d.proposition,mode}]});
      await assert.rejects(()=>d.agir('relire',{ids:r.ids,mode}));
    }
    assert.equal(d.voir().lignes.length,3);await d.point(d.heure);
    assert(!d.appels.length);assert(d.voir().lignes.every(x=>x.etat==='brouillon'));
  }
  console.log('✓ Espace neutre et dates manuelles des trois autres réseaux.');
}
try{await essais();}finally{await fs.promises.rm(base,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
