// Exécuter avec Node. Dossiers temporaires, MP4 synthétique, aucun compte ni réseau.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
const T=fs.mkdtempSync(path.join(os.tmpdir(),'derush-reels-'));
const maison=os.homedir(),personnel=path.join(T,'maison');
fs.mkdirSync(personnel);
Object.assign(process.env,{HOME:personnel,USERPROFILE:personnel,APPDATA:path.join(personnel,'Roaming'),
  DERUSH_DRIVE:path.join(T,'drive'),CODEX_HOME:path.join(personnel,'.codex'),XDG_CONFIG_HOME:path.join(personnel,'.config')});
Object.assign(process.env,{DERUSH_CLAUDE:'sans-claude-pendant-l-essai',DERUSH_CODEX:'sans-codex-pendant-l-essai',
  DERUSH_AGY:'sans-agy-pendant-l-essai',DERUSH_SUPPORT:path.join(T,'support'),DERUSH_BIBLIOTHEQUE:path.join(T,'bibliotheque'),
  DERUSH_SONS:path.join(T,'sons'),DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1'});
for(const k of ['TREG_TOKEN','ELEVENLABS_API_KEY','ANTHROPIC_API_KEY','OPENAI_API_KEY','GEMINI_API_KEY'])delete process.env[k];
const {Projet}=await import('../lib/projet.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const {creerClient,changerEspace}=await import('../lib/espaces.mjs');
const {planReels,bilanEssais,nettoyerReleve,historiqueReels,resultatEssai,lienReel}=await import('../lib/reels-instagram.mjs');
const {preparerEssais,enregistrerEssais,reperesReels}=await import('../lib/reels-essai.mjs');
const {creerVarianteReel}=await import('../lib/variante-reel.mjs');
const {serviceEssaisInstagram}=await import('../lib/instagram-essai.mjs');
const {outilsPublication}=await import('../lib/publication-porte.mjs');
const {ouJouer,definitionsPour,CONSIGNES_ESSENTIEL}=await import('../lib/porte-ia-outils.mjs');
const {demandePublication}=await import('../lib/claude.mjs');
const {changerReglages}=await import('../lib/reglages.mjs');
const {validerProfil}=await import('../lib/createur.mjs');
const {FFMPEG}=await import('../lib/outils.mjs');
const lien=n=>'https://www.instagram.com/reel/Film_'+n+'/';
const reels=Array.from({length:16},(_,i)=>({lien:lien(i),titre:'Privé '+i,vues:i*10,portee:100,partages:5,
  media_url:'https://exemple.invalid/prive',idees:{titre:'Autre début '+i,secret:'jeton'}}));
reels.push({lien:lien(16),vues:null});
const releve={compte:'@cinema',lu_le:'2027-01-01T10:00:00Z',abonnes:540,reels};

function calculs(){
  const p=planReels(releve,{debut:'2027-03-22',heure:'18:30'});
  assert.equal(p.nombre,17);
  assert.equal(p.mesures,16);
  assert.equal(p.mediane,75);
  assert.deepEqual(p.selection.map(x=>x.vues),[150,140,130,120,110,100,90]);
  assert.equal(p.calendrier.length,28);
  assert.equal(p.calendrier[7].date,'2027-03-29');
  assert.equal(p.calendrier[27].code,'G4');
  assert.equal(p.calendrier[27].date,'2027-04-18');
  assert.equal(p.calendrier[27].heure,'18:30');
  assert.equal(p.programme,false);
  assert.equal(p.selection[0].partages_pour_mille,50);
  assert.equal(p.selection[0].abonnements_pour_mille,null);
  assert.equal(p.selection[0].idees.titre,'Autre début 15');
  assert(!/jeton|exemple\.invalid/.test(JSON.stringify(p)));
  const deux=planReels(releve,{seuil:140,debut:'2028-02-22'});
  assert.equal(deux.calendrier.length,8);
  assert.equal(deux.calendrier[2].date,'2028-02-29');
  assert.equal(planReels(null).calendrier.length,0);
  assert.equal(planReels({compte:'ex',reels:[{lien:lien(1),vues:0}]}).mesures,1);
  assert.throws(()=>planReels(releve,{debut:'2027-02-29'}));
  assert.throws(()=>planReels(releve,{heure:'25:00'}));
  assert.throws(()=>planReels(releve,{seuil:-1}));
  assert.equal(lienReel('https://instagram.com.evil.example/reel/Film_10/'),null);
  assert.equal(lienReel('https://pirate@instagram.com/reel/Film_10/'),null);
  assert.equal(lienReel('https://instagram.com/compte/reels/Film_1/?source=abc#p'),lien(1));
  assert.equal(nettoyerReleve({...releve,reels:[...reels,reels[3],{lien:'javascript:alert(1)'}]}).reels.length,17);
  const a={lien:lien(20),source:lien(1),angle:'fin',heures:24,portee:300,abonnements:4};
  assert.equal(resultatEssai(a).abonnements_pour_mille,13.33);
  assert.equal(resultatEssai({...a,abonnements:0}).abonnements_pour_mille,0);
  assert.equal(resultatEssai({...a,abonnements:0,portee:0}).abonnements_pour_mille,null);
  for(const erreur of [{angle:'constructor'},{angle:['titre']},{source:a.lien},{heures:23},{abonnements:-1},{abonnements:301},{abonnements:null,portee:null}])
    assert.throws(()=>resultatEssai({...a,...erreur}));
  const bilans=bilanEssais([a,a,{...a,heures:72,abonnements:12},{...a,lien:lien(21),abonnements:null},null]);
  assert.deepEqual(bilans.map(x=>x.abonnements),[4,12]);
  assert.equal(bilans[0].essais.length,2);
  assert.equal(bilans[0].mesures,1);
  const ancien=nettoyerReleve(releve);
  const dernier=nettoyerReleve({...releve,lu_le:'2027-01-10T10:00:00Z',reels:[{lien:reels[15].lien,vues:179}]});
  const complete=historiqueReels(ancien,dernier);
  assert.equal(complete.reels.length,17);
  assert.equal(complete.complement.nombre,16);
  assert.equal(complete.reels[0].vues,179);
  assert.equal(complete.reels[0].idees.titre,'Autre début 15');
  assert.equal(complete.reels[0].portee,null);
  assert.equal(historiqueReels(ancien,{...dernier,compte:'client'}).reels.length,1);
  assert.equal(nettoyerReleve({...releve,lu_le:'2027-02-29T12:00:00Z'}).lu_le,null);
  const suivant={...a,lien:lien(22),angle:'son',abonnements:2,portee:100};
  assert.equal(bilanEssais([a,suivant])[0].comparaisons[0].angle,'son');
  assert.equal(bilanEssais([a,{...suivant,portee:150}])[0].comparaisons[0].egalite,true);
  for(const x of [{heures:72},{source:lien(4)},{angle:'fin'},{portee:null},{portee:0,abonnements:0}]){
    for (const h of bilanEssais([a,{...suivant,...x}])) assert.equal(h.comparaisons.length,0);
  }
  console.log('✓ Sélection, dates, doublons, liens, taux et valeurs manquantes');
}

function historique(P){
  const profil=validerProfil({resume:'Cinéma',comptes:[{nom:'@cinema',reseau:'instagram'}],reels_instagram:releve});
  assert.equal(profil.reels_instagram.reels.length,17);
  assert(!validerProfil({...profil,comptes:[{nom:'@autre',reseau:'instagram'}]}).reels_instagram);
  assert(!validerProfil({...profil,comptes:[{nom:'autre',reseau:'instagram'}]}).reels_instagram);
  assert(validerProfil({...profil,comptes:[{nom:'Studio (@Cinema)',reseau:'instagram'}]}).reels_instagram);
  const initial=preparerEssais(P);
  enregistrerEssais(P,{...initial,resultat:{lien:lien(50),angle:'fin',heures:72,abonnements:3}});
  const a=preparerEssais(P);
  assert.equal(a.bilan[1].abonnements,3);
  assert.equal(a.import_possible,true);
  enregistrerEssais(P,{...a,releve});
  const b=preparerEssais(P);
  assert.equal(b.compte,'cinema');
  assert.equal(b.bilan[1].abonnements,null);
  assert.equal(b.calendrier.length,28);
  assert.throws(()=>enregistrerEssais(P,{...a,releve}),/changé/);
  assert.throws(()=>enregistrerEssais(P,{...b,releve:{...releve,compte:'client'}}),/autre compte/);
  assert.throws(()=>enregistrerEssais(P,{...b,releve:{...releve,lu_le:'2020-01-01T00:00:00Z'}}),/plus récent/);
  assert(reperesReels(P).includes('Privé 15'));
  const resultat={lien:lien(42),source:lien(1),angle:'titre',heures:24,abonnements:7,portee:200};
  enregistrerEssais(P,{...b,resultat});
  assert.throws(()=>enregistrerEssais(P,{...b,resultat}),/changé/);
  const c=preparerEssais(P);
  assert.equal(c.bilan[0].essais[0].abonnements_pour_mille,35);
  assert.throws(()=>enregistrerEssais(P,{...c,resultat}),/existe/);
  enregistrerEssais(P,{...c,resultat:{...resultat,abonnements:0},corriger:true});
  assert.equal(preparerEssais(P).bilan[0].abonnements,0);
  enregistrerEssais(P,{...preparerEssais(P),resultat:{...resultat,lien:lien(46),angle:'son'}});
  assert.equal(preparerEssais(P).bilan[0].comparaisons[0].angle,'son');
  assert(reperesReels(P).includes('"angle":"son"'));
  changerReglages({createur_ia:false});
  assert.equal(preparerEssais(P).nombre,0); assert.equal(reperesReels(P),'');
  assert.equal(preparerEssais(P).bilan[1].abonnements,3);
  assert.equal(preparerEssais(P).bilan[0].essais.length,0);
  changerReglages({createur_ia:true});
  const client=creerClient({nom:'Autre'});
  for(const e of [client.id,'neutre','inconnu']){
    P.d.espace=e;
    const autre=preparerEssais(P);
    assert.equal(autre.nombre,0); assert.equal(autre.bilan[0].essais.length,0);
    assert.equal(autre.import_possible,false);assert.equal(reperesReels(P),'');
    assert.throws(()=>enregistrerEssais(P,{...autre,releve}),/réservé/);
    if(e!==client.id)assert.throws(()=>enregistrerEssais(P,{...autre,resultat}),/désactivé/);
  }
  P.d.espace='moi';
  changerEspace('moi',{apprendre:false});
  assert.equal(preparerEssais(P).suivi,false);
  changerEspace('moi',{apprendre:true});
  assert.equal(preparerEssais(P).mesures,16);
  console.log('✓ Import privé, correction, concurrence, cloisonnement des espaces');
}

async function montage(P){
  const rep=path.join(P.racine,'vidéos'), video='Répétition.mp4', mp4=path.join(rep,video);
  fs.mkdirSync(rep,{recursive:true});
  execFileSync(FFMPEG,['-v','error','-f','lavfi','-i','testsrc2=s=180x320:r=30:d=6',
    '-f','lavfi','-i','sine=frequency=250:duration=6','-c:v','libx264','-preset','ultrafast','-threads','2','-c:a','aac',mp4]);
  const original=fs.readFileSync(mp4);
  const api=outilsPublication(()=>P);
  const a=api.preparer_reels_essai({video}).donnees;
  assert.equal(a.revision,fichierLivre(P,video));
  assert.equal(a.proposition.variantes.length,4);
  assert.throws(()=>api.preparer_reels_essai({video,revision:'autre'}),/changé/);
  const {planLocalReel,etatPlan,generiqueIsole}=await import('../lib/publication.mjs');
  const paroles=(...repliques)=>({phrases:repliques.map(texte=>({texte}))});
  assert(generiqueIsole(paroles("Sous-titrage ST'501")));
  assert(generiqueIsole(paroles('Sous-titrage Société Radio-Canada.')));
  assert(!generiqueIsole(paroles('Le sous-titrage est important.')));
  assert(!generiqueIsole(paroles('Bonjour !','Sous-titrage Société Radio-Canada.')));
  await assert.rejects(planLocalReel(P,video,'ancienne'),/changé/);
  let controle=0;
  await assert.rejects(planLocalReel(P,video,a.revision,()=>++controle===1),/changé/);
  assert.equal(etatPlan(P,video).etat,'rien');
  const cible={video,revision:a.revision,local:true,reseaux:['instagram'],legende_instagram:'La recette du quartier.\n\n#cuisine'};
  assert.throws(()=>api.preparer_plan_partage({...cible,local:false}),/brouillon/);
  assert.throws(()=>api.preparer_plan_partage({...cible,legende_instagram:'a'.repeat(2201)}),/2 200/);
  const premiere=await api.preparer_plan_partage(cible);
  assert.equal(premiere.donnees.plan.moteur,'local');
  assert.equal(premiere.donnees.plan.web,false);
  assert.equal(premiere.donnees.plan.reseaux.instagram.legende,cible.legende_instagram);
  assert(premiere.donnees.essai_instagram);
  const deuxieme=await api.preparer_plan_partage({...cible,legende_instagram:'Ne doit rien remplacer'});
  assert.equal(deuxieme.donnees.plan.reseaux.instagram.legende,cible.legende_instagram);
  await assert.rejects(planLocalReel(P,video,a.revision),/existe déjà/);
  assert.equal(ouJouer('creer_variante_reel'),'fenetre');
  assert.equal(ouJouer('preparer_reels_essai'),'serveur');
  assert(!definitionsPour('2025-11-25',true).some(x=>x.name==='creer_variante_reel'));
  assert(CONSIGNES_ESSENTIEL.length<=2000);
  const creer=(modifs={},actif)=>creerVarianteReel(P,{reference:a.reference,video,revision:a.revision,
    angle:'ouverture',passages:[{de:3,a:5},{de:0,a:2}],confirmer:true,...modifs},actif);
  for (const [o,m] of [[{confirmer:false},/accord/],[{revision:''},/changé/],[{reference:''},/changé/],
    [{angle:'constructor'},/changement/],[{angle:'son'},/mixé/],[{angle:'titre'},/titre/],
    [{angle:'son',voix_claire:true,musique:'M9'},/mixé/],[{voix_claire:true},/voix claire/],
    [{video:'../ailleurs.mp4'},/MP4/],[{passages:[{de:5,a:8}]},/passage/],
    [{passages:[{de:.001,a:5.999}]},/début/],[{passages:[{de:1,a:2}]},/3 secondes/]])
    await assert.rejects(creer(o),m);
  let appels=0;
  await assert.rejects(creer({},()=>++appels<3),/projet/);
  assert.equal(P.d.medias.length,0);
  assert.equal(P.d.sequences.length,1);
  assert(!fs.existsSync(path.join(P.racine,'rushes')) || !fs.readdirSync(path.join(P.racine,'rushes')).length);
  const r=await creer({titre:'Une autre entrée',fin:'La suite ?'});
  assert.equal(r.duree_s,4); assert.equal(r.publie,false);
  assert.deepEqual(P.d.montage.map(x=>x.entree),[3,0]);
  assert.equal(P.d.indications.length,2);
  assert(P.d.indications.every(i=>i.reglages.fond==='cartouche'));
  assert(P.d.indications[0].fin<=P.d.indications[1].debut);
  assert.deepEqual(fs.readFileSync(mp4),original);
  assert.notEqual(P.d.medias[0].chemin,mp4);
  assert.equal(P.d.medias[0].nom,r.nom+' · '+video);
  assert.deepEqual(fs.readFileSync(P.d.medias[0].chemin),original);
  await assert.rejects(creer(),/changé/);
  const sauvegarde=structuredClone(P.d.montage);
  for (const id of ['M21','M22'])P.d.medias.push({id,type:'audio',duree:10,nom:id+'.wav',chemin:path.join(T,id+'.wav')});
  P.d.superpositions=[P.nettoyerSuperposition({id:'S1',debut:0,entree:0,sortie:4,media:'M21',son:{actif:true}})];
  assert(P.d.superpositions[0]?.son?.actif);
  const son=()=>({...preparerEssais(P),angle:'son',confirmer:true,piste:P.d.superpositions[0].id});
  assert.equal(son().pistes.length,1);
  await assert.rejects(creerVarianteReel(P,{...son(),musique:'M21'}),/autre musique/);
  P.d.superpositions[0].voix_off=true;
  await assert.rejects(creerVarianteReel(P,son()),/piste/);
  delete P.d.superpositions[0].voix_off;
  await creerVarianteReel(P,{...son(),musique:'M22'});
  assert.equal(P.d.superpositions[0].media,'M22');
  assert.equal(P.d.sequences.find(s=>s.id===r.sequence).superpositions[0].media,'M21');
  await creerVarianteReel(P,son());
  assert.equal(P.d.superpositions[0].son.actif,false);
  assert.deepEqual(P.d.sequences.find(s=>s.id===r.sequence).montage,sauvegarde);
  const suivi=preparerEssais(P);
  await creerVarianteReel(P,{...suivi,angle:'titre',titre:'La nouvelle version',confirmer:true});
  const titres=d=>d.indications.map(i=>i.reglages.texte);
  assert.deepEqual(titres(P.d),['La nouvelle version','La suite ?']);
  const origine=P.d.sequences.find(s=>s.id===suivi.sequence);
  assert.deepEqual(titres(origine),['Une autre entrée','La suite ?']);
  const style=d=>d.indications.map(({debut,fin,reglages:{texte,...apparence}})=>({debut,fin,apparence}));
  assert.deepEqual(style(P.d),style(origine));
  const meme=preparerEssais(P);
  await assert.rejects(creerVarianteReel(P,{...meme,angle:'titre',titre:'La nouvelle version',confirmer:true}),/déjà présent/);
  assert.equal(P.d.sequence,meme.sequence);
  await creerVarianteReel(P,{...meme,angle:'fin',fin:'Où tester le prototype ?',confirmer:true});
  assert.deepEqual(titres(P.d),['La nouvelle version','Où tester le prototype ?']);
  assert.deepEqual(style(P.d),style(origine));
  assert.equal(new Projet(P.racine).d.sequence,P.d.sequence);
  const clair={...preparerEssais(P,{video}),angle:'son',confirmer:true,voix_claire:true};
  const ancienne=P.d.sequence, nb=P.d.medias.length;
  const travail=await creerVarianteReel(P,clair);
  assert(travail.voix_claire);
  const copie=new Projet(P.racine);
  const prise=copie.media(copie.d.montage[0].media);
  assert.notEqual(copie.d.sequence,ancienne);
  assert.equal(copie.d.medias.length,nb+1);
  assert.equal(copie.d.montage[0].son.version,'clair');
  assert(prise.clair.moteur && fs.statSync(path.join(copie.dossierMedia(prise.id),'clair.flac')).size>100);
  assert.deepEqual(fs.readFileSync(prise.chemin),original);
  assert.deepEqual(fs.readFileSync(mp4),original);
  console.log('✓ Porte MCP, copie de la livraison, voix et pistes, refus périmés et reprise sur disque');
  return video;
}

async function transmission(P,video) {
  const x = preparerEssais(P,{video});
  const base={mode:'essai',partage_auto:false,video,revision:x.revision,reference:x.reference,
    jeton:'simulationlocalejamaisenvoyee',legende:'La légende relue.'};
  const pub={video,reseaux:['instagram']};
  assert.throws(()=>demandePublication(P,{},pub),/explicitement/);
  assert.throws(()=>demandePublication(P,{},{...pub,mode_instagram:'essai'}),/aucune/i);
  assert.throws(()=>demandePublication(P,{},{...pub,mode_instagram:'classique',consigne:'Reel d’essai'}));
  assert(demandePublication(P,{},{...pub,mode_instagram:'classique'}).texte.includes('classique'));
  let appels=[], temps=0,etat='FINISHED',panne='',projet=true;
  const requete=async (url,options)=>{
    const u=new URL(url);
    const envoi=u.hostname==='rupload.facebook.com';
    const j=options.body&&!envoi?JSON.parse(options.body):null;
    appels.push({url,redirect:options.redirect,auth:options.headers.Authorization,method:options.method,corps:j});
    if (u.pathname.endsWith('/me'))return Response.json({user_id:'12345',username:'cinema'});
    if (u.pathname.endsWith('/media')){
      if(panne==='refus')return Response.json({error:base.jeton},{status:403});
      if(panne==='projet')projet=false;
      return Response.json({id:'76543',uri:'https://tiers.invalid'});
    }
    if (envoi){
      let octets=0;
      for await (const morceau of options.body)octets+=morceau.length;
      appels.at(-1).octets=octets;
      return Response.json({success:panne!=='transfert'});
    }
    if (u.pathname.endsWith('/76543'))return Response.json({status_code:etat});
    if (u.pathname.endsWith('/media_publish')){
      if(panne==='apres')throw Error(base.jeton);
      return Response.json({id:'6789'});
    }
    throw Error('Route imprévue');
  };
  const nouveau=()=>serviceEssaisInstagram({requete,pause:async()=>{},maintenant:()=>temps});
  let service=nouveau();
  const envoyer=a=>service(P,{...base,...a},()=>projet);
  const verifier=()=>envoyer({action:'verifier'});
  const publier=(b,extras={})=>envoyer({action:'publier',...b,confirmer:true,...extras});
  await assert.rejects(envoyer({action:'publier',confirmer:true}),/nouveau/);
  await assert.rejects(envoyer({action:'verifier',partage_auto:true}),/partage automatique/);
  assert.equal(appels.length,0);
  const billet=await verifier();
  assert.equal(billet.compte,'cinema');
  assert(!JSON.stringify(billet).includes(base.jeton));
  assert.equal(appels.length,1);
  await assert.rejects(publier(billet,{confirmer:false}),/nouveau/);
  await assert.rejects(publier(billet),/nouveau/);
  await assert.rejects(publier(await verifier(),{legende:'Différente'}),/nouveau/);
  await assert.rejects(publier(await verifier(),{compte:'autre'}),/nouveau/);
  await assert.rejects(publier(await verifier(),{jeton:'uneautreconnexionlocale'}),/nouveau/);
  const vieilli=await verifier();
  temps+=300001;
  await assert.rejects(publier(vieilli),/nouveau/);
  assert(appels.every(x=>!x.corps));
  for (panne of ['refus','projet','transfert','traitement','attente','apres']){
    appels=[];projet=true;service=nouveau();
    etat=panne==='traitement'?'ERROR':panne==='attente'?'IN_PROGRESS':'FINISHED';
    await assert.rejects(publier(await verifier()),e=>!e.message.includes(base.jeton));
    assert.equal(appels.filter(x=>x.url.endsWith('/media')).length,1);
    assert.equal(appels.filter(x=>x.url.endsWith('/media_publish')).length,panne==='apres'?1:0);
    if(panne==='apres')await assert.rejects(publier(await verifier()),/déjà/);
  }
  appels=[];panne='';service=nouveau();
  const recu=await publier(await verifier());
  assert.deepEqual(recu,{publie:true,mode:'essai',compte:'cinema',id:'6789',partage_auto:false});
  assert.equal(appels.length,5);
  assert.deepEqual(appels[1].corps,{media_type:'REELS',upload_type:'resumable',caption:base.legende,trial_params:{graduation_strategy:'MANUAL'}});
  assert.equal(appels[2].octets,fs.statSync(path.join(P.racine,'vidéos',video)).size);
  assert.equal(appels[2].auth,'OAuth '+base.jeton);
  assert.equal(appels[4].corps.creation_id,'76543');
  assert(appels.every(x=>x.redirect==='error'&&!x.url.includes(base.jeton)&&['graph.instagram.com','rupload.facebook.com'].includes(new URL(x.url).hostname)));
  await assert.rejects(publier(await verifier()),/déjà/);
  console.log('✓ Simulation Meta, fichier exact, mode manuel, refus et protection contre le double envoi');
}

// Avec --interface, ouvre uniquement le projet temporaire dans un Chrome sans fenêtre.
async function interfaceReels(P,video,maison){
  const chrome=process.env.DERUSH_CHROME;
  if(!chrome || !fs.existsSync(chrome))throw Error('Indique le programme Chrome dans DERUSH_CHROME.');
  const {spawn}=await import('node:child_process');
  const {setTimeout:dormir}=await import('node:timers/promises');
  const {arreterNet}=await import('../lib/plateforme.mjs');
  const {portLibreIci,FileDAttente}=await import('../lib/outils.mjs');
  const {demarrerServeur}=await import('../lib/serveur.mjs');
  const {dossierPublication,etatPlan}=await import('../lib/publication.mjs');
  changerReglages({tuto_vu:true,accueil_vu:true});
  const essai=new Projet(path.join(T,'bibliotheque','Fenêtre'));
  essai.d.brief.plateformes='Instagram';
  essai.sauver();
  const mp4=path.join(essai.racine,'vidéos',video);
  fs.mkdirSync(path.dirname(mp4),{recursive:true});
  fs.copyFileSync(path.join(P.racine,'vidéos',video),mp4);
  const court='Autre idée.mp4';
  fs.copyFileSync(mp4,path.join(path.dirname(mp4),court));
  const a=preparerEssais(essai,{video});
  await creerVarianteReel(essai,{...a,angle:'titre',titre:'La première version',confirmer:true});
  const dossier=dossierPublication(essai,video);
  fs.mkdirSync(dossier,{recursive:true});
  const st=fs.statSync(mp4);
  fs.writeFileSync(path.join(dossier,'partage.json'),JSON.stringify({
    video,taille:st.size,modifie_ms:Math.round(st.mtimeMs),cree_le:new Date().toISOString(),longue:false,duree:6,
    strategie:{resume:'Une rencontre.',ordre:['instagram'],premier_reseau:'instagram',apres:[]},a_eviter:[],
    reseaux:{instagram:{legende:'Une rencontre en cuisine',hashtags:['#recette'],moment:{},couverture:{},conseils:[]}}}));
  const ctx={P:essai,app:false,natif:false,file:new FileDAttente(),projetVivant:d=>path.resolve(d)===essai.racine?essai:null};
  const {creerCalendrier}=await import('../lib/calendrier-publication.mjs');
  const recuDiffere=process.argv.includes('--recu-differe');
  let horloge,transferts=0,lectures=0;
  const departs=[];
  const calendrier=creerCalendrier({support:path.join(T,'dates'),maintenant:()=>horloge??Date.now(),connexion:()=>({
    profil:async()=>({id:'123456789012345',nom:'atelier.test'}),quota:async()=>({utilise:0,limite:50}),
    confirmerCompte:async()=>{},verifierAbsence:async()=>{},
    preparer:async x=>{assert.equal(x.mode,'essai');transferts++;return '17911111111111111';},
    etat:async()=>departs.length?'PUBLISHED':'FINISHED',
    publier:async x=>{assert.equal(x.mode,'essai');departs.push(horloge);return '18111111111111111';},
    recu:async()=>{
      if(++lectures===1&&recuDiffere)throw Error('La lecture du reçu a été interrompue.');
      return {fil:false,publie_le:new Date(horloge).toISOString(),lien:'https://www.instagram.com/reel/Exemple/'};
    }
  }),ouvrir:async()=>({complet:()=>true,fermer:async()=>{}}),inscrire:()=>{}});
  const {serveur}=await demarrerServeur(ctx,{port:0,calendrier:{...calendrier,signe:()=>{}}});
  const base='http://127.0.0.1:'+serveur.address().port;
  const port=await portLibreIci();
  const fenetre=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
    '--window-size=1380,940','--user-data-dir='+path.join(T,'chrome'),'--remote-debugging-port='+port,base],
  {stdio:'ignore',windowsHide:true,env:{...process.env,HOME:maison,USERPROFILE:maison}});
  let appeler,ws;
  const erreurs=[];
  try {
    let url;
    for(let i=0;i<140&&!url;i++){
      try{url=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page' && x.url.startsWith(base+'/'))?.webSocketDebuggerUrl;}
      catch{/* démarrage */}
      if(!url)await dormir(200);
    }
    assert(url,'Chrome inaccessible');
    ws=new WebSocket(url);
    await new Promise((ok,ko)=>{ws.onopen=ok;ws.onerror=ko;});
    let id=0;
    const attente=new Map();
    ws.onmessage=m=>{
      const r=JSON.parse(m.data);
      if(r.id){attente.get(r.id)?.(r);attente.delete(r.id);}
      if(r.method==='Runtime.exceptionThrown')erreurs.push(r.params.exceptionDetails.exception?.description??r.params.exceptionDetails.text);
    };
    appeler=(method,params={})=>new Promise((ok,ko)=>{
      attente.set(++id,r=>r.error?ko(Error(r.error.message)):ok(r.result));
      ws.send(JSON.stringify({id,method,params}));
    });
    const js=async expression=>{
      const r=await appeler('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result.value;
    };
    const attendre=async condition=>{
      const fin=Date.now()+35000;
      do{if(await js('!!('+condition+')'))return;await dormir(120);}while(Date.now()<fin);
      throw Error('Attente de '+condition+' · '+erreurs.join(' ')+' · '+await js('document.body.innerText.slice(-480)'));
    };
    const q=s=>'document.querySelector('+JSON.stringify(s)+')';
    const clic=async s=>{await attendre(q(s));await js(q(s)+'.click()');};
    const saisir=async (s,v)=>js(`(()=>{const e=${q(s)};e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    const capture=async n=>{
      const d=process.env.DERUSH_ESSAI_CAPTURES;
      if(!d)return;
      fs.mkdirSync(d,{recursive:true});
      await dormir(450);
      const img=await appeler('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(d,n+'.png'),Buffer.from(img.data,'base64'));
    };
    await appeler('Runtime.enable');
    await attendre('window.derush?.projet()?.sequence');
    await js(`window.envois=[];const normal=window.fetch.bind(window);window.fetch=(u,o)=>{
      if(/instagram-essai|claude\\/(demander|ajouter)/.test(u)){window.envois.push(u);return Promise.reject(Error('Envoi bloqué pendant le test'));}
      return normal(u,o);
    };true`);
    const ouvrir=onglet=>js('window.derush.publication('+JSON.stringify(video)+','+JSON.stringify(onglet)+')');
    const onglet=nom=>clic('.re-essai [data-onglet="'+nom+'"]');
    const action=nom=>clic('.re-essai [data-action="'+nom+'"]');
    await ouvrir('analyse');
    await clic('[data-pa="variante-reel"]');
    await attendre(q('.re-montage video')+'?.duration>4');
    await capture('reel-montage');
    await clic('.re-angles [data-angle="son"]');
    assert.match(await js(q('.re-actions')+'.innerText'),/voix claire/i);
    await onglet('calendrier');
    await capture('reel-agenda');
    assert.equal(await js('document.querySelectorAll(".re-grille [data-case]").length'),28,erreurs.join(' ') || await js('document.querySelector(".re-corps")?.innerText.slice(0,200)'));
    await saisir('#re-seuil','140');await action('calculer');
    await attendre('document.querySelectorAll(".re-grille [data-case]").length===8');
    await clic('[data-case="A2"]');
    await action('reprendre');
    assert.equal(await js(q('#re-texte')+'.value'),'Autre début 15');
    await attendre(q('.re-montage video')+'?.duration>4');
    await saisir('#re-de','1');await saisir('#re-a','3');await action('passage');
    await onglet('calendrier');await clic('[data-case="B2"]');
    assert.equal(await js(q('#re-texte')+'.value'),'');
    assert.equal(await js('!!'+q('[data-ecouter="0"]')),false);
    await action('reprendre');
    assert.equal(await js(q('#re-texte')+'.value'),'Autre début 14');
    await onglet('calendrier');await clic('[data-case="A2"]');
    assert.equal(await js(q('#re-texte')+'.value'),'Autre début 15');
    await clic('[data-retirer="0"]');
    await onglet('resultats');
    await saisir('#re-lien',lien(79));await saisir('#re-portee','400');await saisir('#re-abonnements','7');
    await action('enregistrer');
    await attendre(q('[role=status].re-erreur')+'||'+q('.re-grille table')+'?.innerText.includes("17,5")');
    assert.equal(await js(q('.re-erreur')+'?.innerText||""'),'');
    await capture('reel-releves');
    const ligneEssai='.re-essai tr:has([data-lien="'+lien(79)+'"])';
    await clic(ligneEssai+' [data-suite]');
    assert.equal(await js(q('#re-heures')+'.value'),'72');
    assert.equal(await js(q('#re-lien')+'.value'),lien(79));
    assert.equal(await js(q('#re-angle')+'.value'),'titre');
    assert.equal(await js(q('#re-portee')+'.value'),'');
    assert.equal(await js(q('#re-abonnements')+'.value'),'');
    await saisir('#re-portee','1200');
    await onglet('calendrier');await onglet('resultats');
    assert.equal(await js(q('#re-portee')+'.value'),'1200');
    assert.equal(await js(q('#re-heures')+'.value'),'72');
    await saisir('#re-abonnements','12');
    await action('enregistrer');
    await attendre('document.querySelectorAll('+JSON.stringify(ligneEssai)+').length===2');
    assert.equal(await js('!!'+q(ligneEssai+' [data-suite]')),false);
    await clic(ligneEssai+' [data-releve^="0-"]');
    assert.equal(await js(q('#re-abonnements')+'.value'),'7');
    await onglet('variante');
    await attendre(q('.re-montage video')+'?.duration>4');
    await saisir('#re-de','1');await saisir('#re-a','5');
    const avant=essai.d.sequence;
    await action('creer');
    await attendre(q('.re-essai .re-erreur')+'?.innerText.includes("Ajouter le passage")');
    assert.equal(avant,essai.d.sequence);
    await action('passage');
    await clic('[data-ecouter="0"]');
    await attendre(q('.re-montage video')+'?.currentTime>=1');
    await action('creer');
    await attendre('window.derush.projet().sequence!=='+JSON.stringify(avant));
    assert.equal(essai.d.montage[0].entree,1);
    assert.equal(essai.d.montage[0].sortie,5);
    assert.equal(essai.d.indications[0].reglages.texte,'Autre début 15');
    await clic('#b-impact');await clic('#imp-essai');
    await attendre(q('.re-source'));await capture('reel-impact');await action('fermer');
    await js('window.derush.publication('+JSON.stringify(court)+',"partage")');
    await clic('[data-pa="plan-reel"]');
    await attendre(q('[data-pa="diffusion-reel"]'));
    assert.equal(etatPlan(essai,court).plan.moteur,'local');
    await saisir('[data-champ="legende"]','Mon texte sans IA');
    await clic('[data-pa="diffusion-reel"]');
    await attendre(q('#re-legende'));
    assert.equal(await js(q('#re-legende')+'.value'),'Mon texte sans IA');
    assert.equal(etatPlan(essai,court).plan.reseaux.instagram.legende,'Mon texte sans IA');
    await action('fermer');
    await ouvrir('partage');
    await attendre(q('[data-pa="diffusion-reel"]'));
    assert.equal(await js('!!'+q('[data-pa="publier"]')),false);
    await clic('[data-pa="mode-reel"]');
    assert.equal(await js('!!'+q('[data-pa="publier"]')),true);
    await clic('[data-pa="mode-reel"]');
    await saisir('[data-champ="legende"]','Mes dernières corrections');
    await clic('[data-pa="diffusion-reel"]');
    await attendre(q('#re-legende'));
    assert.equal(await js(q('#re-legende')+'.value'),'Mes dernières corrections\n\n#recette');
    await capture('reel-diffusion');
    // Même avec un faux compte, aucun clic ne peut atteindre la route d’envoi.
    // Le premier barrage ci-dessus reste en place pour tout autre appel.
    await js(`window.simulation=[];const sansEnvoi=window.fetch;window.fetch=async(u,o)=>{
      if(u!=='/api/publication/instagram-essai')return sansEnvoi(u,o);
      const {action,mode,partage_auto,compte,billet,legende,confirmer}=JSON.parse(o.body);
      window.simulation.push({action,mode,partage_auto,compte,billet,legende,confirmer});
      return Response.json(action==='verifier'
        ?{compte:'atelier',billet:'verification-'+window.simulation.length,publie:false}
        :{compte:'atelier',id:'essai-simule',publie:true,mode:'essai',partage_auto:false});
    };true`);
    await clic('.re-essai details summary');
    await saisir('#re-jeton','simulation-localement');
    await action('verifier');
    await attendre(q('#re-accord'));
    await action('publier-essai');
    assert.equal(await js('window.simulation.length'),1);
    await clic('#re-accord');
    await saisir('#re-legende','Nouvelle légende');
    assert.equal(await js('!!'+q('#re-accord')),false);
    await action('verifier');
    await clic('#re-accord');
    await onglet('calendrier');
    await onglet('diffusion');
    assert.equal(await js(q('#re-jeton')+'.value'),'');
    assert.equal(await js('!!'+q('#re-accord')),false);
    await clic('.re-essai details summary');
    await saisir('#re-jeton','autre-simulation');
    await action('verifier');
    await clic('#re-accord');
    await action('publier-essai');
    await attendre(q('.re-corps')+'.innerText.includes("essai-simule")');
    assert.equal(await js('!!'+q('#re-jeton')),false);
    assert.deepEqual(await js('window.simulation.map(x=>x.action)'),['verifier','verifier','verifier','publier']);
    assert.deepEqual(await js('window.simulation.at(-1)'),{action:'publier',mode:'essai',partage_auto:false,
      compte:'atelier',billet:'verification-3',legende:'Nouvelle légende',confirmer:true});
    await action('fermer');
    await ouvrir('partage');
    await attendre(q('[data-pa="dater-reel"]'));
    await clic('[data-pa="dater-reel"]');
    const boutonDate=n=>'[data-calpub="'+n+'"]';
    const commande=n=>clic(boutonDate(n));
    const dates=()=>calendrier.consulter(essai,{details:false}).lignes;
    await attendre(q('#calpub-mode'));
    assert.equal(await js(q('#calpub-mode')+'.value'),'essai');
    assert.equal(await js(q('#calpub-legende')+'.value'),'Mes dernières corrections\n\n#recette');
    await commande('enregistrer');
    await attendre(q('[data-choix]:checked'));
    assert.equal(dates().length,1);assert.equal(dates()[0].etat,'brouillon');
    await commande('relire');await attendre(q('#calpub-cle'));
    await saisir('#calpub-cle','mot-de-test-local-calendrier');
    await commande('verifier');await attendre(q('#calpub-accord-cle'));
    await commande('relier');
    assert.equal(dates()[0].etat,'brouillon');
    assert.equal(calendrier.consulter(essai,{details:false}).compte,null);
    await clic('#calpub-accord-cle');await commande('relier');
    await attendre(q('[data-choix]:checked'));
    await commande('relire');await attendre(q('#calpub-accord'));
    assert.match(await js(q('#calpub-accord')+'.parentElement.textContent'),/cette vidéo, sa légende et sa date/);
    assert(await js(q(boutonDate('programmer'))+'.disabled'));
    assert.equal(dates()[0].etat,'brouillon');
    await clic('#calpub-accord');await commande('programmer');
    await attendre(q('[data-etat="programme"]'));
    assert.equal(dates()[0].etat,'programme');
    await commande('deprogrammer-lot');
    assert(await js(q(boutonDate('confirmer-retrait'))+'.disabled'));
    await commande('cocher-retrait');await commande('confirmer-retrait');
    await attendre(q('[data-etat="brouillon"]'));
    assert.equal(dates()[0].etat,'brouillon');
    assert.equal(transferts,0);
    await commande('essais-visibles');await commande('relire');await attendre(q('#calpub-accord'));
    await clic('#calpub-accord');await commande('programmer');
    await attendre(q('[data-etat="programme"]'));
    assert.equal(await js(q('#calpub-filtre')+'.value'),'prevu');
    const heure=dates()[0].quand;
    horloge=heure-600000;await calendrier.examiner();
    assert.equal(dates()[0].etat,'pret',dates()[0].message);
    assert.equal(transferts,1);
    horloge=heure-1;calendrier.signe();
    assert.deepEqual(departs,[]);
    horloge=heure;calendrier.signe();
    if(recuDiffere){
      await attendre(q('[data-etat="incertain"]'));
      assert.equal(await js(q('#calpub-filtre')+'.value'),'alerte');
      await commande('detail');await commande('recu');
      console.log('✓ Une coupure montre « À vérifier ». La nouvelle lecture ne republie rien.');
    }
    await attendre(q('[data-etat="publie"]'));
    assert.deepEqual(departs,[heure]);
    assert.equal(lectures,recuDiffere?2:1);
    assert.equal(await js(q('#calpub-filtre')+'.value'),'publie');
    assert.match(await js(q('.calpub-pied [role=status]')+'.textContent'),/Publié sur @atelier\.test/);
    await commande('detail');await attendre(q(boutonDate('lien')));
    assert.equal(dates()[0].lien,'https://www.instagram.com/reel/Exemple/');
    console.log('✓ Départ simulé au premier signe de vie à l’heure prévue et reçu visible après le dernier envoi.');
    await commande('fermer');
    await clic('#b-calendrier');await attendre(q(boutonDate('serie')));
    await commande('serie');
    assert.equal(await js('document.querySelectorAll("[data-version]").length'),4);
    await commande('fermer');
    console.log('✓ Calendrier dans la fenêtre, conservation du texte, deux accords, déprogrammation et série.');
    assert.equal(await js('window.envois.length'),0);
    assert.deepEqual(erreurs,[]);
    console.log('✓ Fenêtre, calendrier, suivi, création réelle, Impact et diffusion sans envoi');
  } finally {
    const sortie=new Promise(ok=>{if(fenetre.exitCode!=null)ok();else fenetre.once('exit',ok);});
    try{await Promise.race([appeler?.('Browser.close'),dormir(1500)]);}catch{/* fermé */}
    ws?.close();
    await Promise.race([sortie,dormir(4000)]);
    arreterNet(fenetre);
    await Promise.race([sortie,dormir(3000)]);
    serveur.closeAllConnections();serveur.close();
  }
}

try {
  calculs();
  const P=new Projet(path.join(T,'bibliotheque','Essai'));
  historique(P);
  const video=await montage(P);
  await transmission(P,video);
  if(process.argv.includes('--interface'))await interfaceReels(P,video,maison);
  console.log('Tous les essais Instagram ont réussi sans compte.');
} finally {
  await fs.promises.rm(T,{recursive:true,force:true,maxRetries:8,retryDelay:350})
    .catch(()=>console.warn('Le navigateur tient encore son dossier temporaire',T));
}
