// Traductions de test, aucune requête sortante. Avec --voix, un lecteur local
// anglais doit être installé. --rendu utilise le moteur du support d'essai.
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const rendu=process.argv.includes('--rendu'),voix=process.argv.includes('--voix'),interfacePc=process.argv.includes('--interface');
if(rendu&&!process.env.DERUSH_SUPPORT)throw Error('Indique le support de test avec le moteur de rendu.');
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-langue-'));
const env=process.env, envChrome={...env};
const dir=x=>{const d=path.join(T,x);fs.mkdirSync(d,{recursive:true});return d;};
if(!rendu)env.DERUSH_SUPPORT=dir('support');
env.DERUSH_BIBLIOTHEQUE=dir('films');
env.DERUSH_DRIVE=dir('drive');env.DERUSH_SONS=dir('sons');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const {changerReglages}=await import('../lib/reglages.mjs');
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,effacer,lancer,FFMPEG}=await import('../lib/outils.mjs');
const {preparerJapon,sourcesJapon}=await import('../lib/demonstration.mjs');
const {cleProjetFenetre,sequence}=await import('../lib/commun.mjs');
const {commandeRealisation}=await import('../lib/realisation.mjs');
const {texteALire,ecrireTexte}=await import('../lib/voix-off.mjs');
const {traduireVersion,verifierTraductions}=await import('../lib/texte-version.mjs');
const {lirePriseVersion}=await import('../lib/versions-internationales.mjs');
const {styleComplet}=await import('../public/moteur.js');
const {activerSequence}=await import('../lib/sequences.mjs');
const {choixVoix}=await import('../lib/doublage-version.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {creerVideo,etatRendu}=await import('../lib/rendu.mjs');
const {demarrerServeur}=await import('../lib/serveur.mjs');
let serveur;
try{
  changerReglages({tuto_vu:true,accueil_vu:true});
  const P=new Projet(dir('films/Versions')),file=new FileDAttente();
  await preparerJapon(P,sourcesJapon());
  const musique=P.d.superpositions.map(x=>({...x,son:{...x.son,actif:false}}));
  const trace={points:[{nom:'Tokyo',x:2000,y:5000},{nom:'Osaka',x:7000,y:3000}],terres:[]};
  P.appliquer({montage:P.d.montage.slice(0,3).map(p=>({...p,son:{...p.son,actif:false}})),langue:'fr',
    superpositions:musique,style:{sous_titres:{style:'aucun'}},compteurs:{I:2},indications:[
      {id:'I1',modele:'titre',reglages:{texte:'Un voyage',sous_titre:'3 étapes'},debut:0,fin:2.2},
      {id:'I2',modele:'itineraire',reglages:{texte:'Le trajet',trace},debut:7.3,fin:9}]});
  const moments=[{debut:.7,fin:3.4,texte:'En route pour la gare.'},{debut:4.2,fin:7.2,texte:'La mer est tout près.'}];
  ecrireTexte(P,{titre:'Le voyage',moments},{parSequence:true});
  const original=P.d.sequence;
  const commande=(action,a={})=>commandeRealisation(P,{action:'international-'+action,...a,projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence},{file});
  const {source}=await commande('etat');
  assert.equal(source.voix,2);assert.equal(source.sous,2);
  assert.ok(source.duree>7.3);assert.equal(source.lignes.filter(l=>l.type==='lieu').length,2);
  const traduction={en:['Journey','A journey','3 stops','The route','Tokyo','Osaka','Off to the station.','The sea is close by.'],
    ja:['旅','旅に出よう','3駅','ルート','東京','大阪','駅へ向かいます。','海はすぐそこです。']};
  const base={signature:source.signature,lecture:'narration',style:'phrase',valider:true};
  const traduire=langue=>traduireVersion(source,langue,{locale:true},()=>{},new AbortController().signal,async({donnees,valider})=>{
    assert.equal(donnees.code,langue);
    const lignes=donnees.lignes.map((l,i)=>({id:l.id,texte:traduction[langue][i],explication:i===1?'Expression adaptée au voyage.':'',debut:444}));
    return valider({lignes:lignes.reverse()});
  });
  const en=await traduire('en'),ja=await traduire('ja');
  assert.equal(en[1].texte,'A journey');assert.equal(en[1].debut,undefined);
  assert.throws(()=>verifierTraductions(source.lignes,[...en.slice(1),en[1]],'en'),/en double/);
  const autre=structuredClone(en);autre[2].texte='4 stops';
  assert.ok(verifierTraductions(source.lignes,autre,'en')[2].alertes.includes('Chiffres à vérifier'));
  await assert.rejects(commande('traduire',{...base,langue:'en'}),/Confirme/);
  await assert.rejects(commande('lire',{...base,langue:'constructor'}),/langue/);
  await assert.rejects(commande('garder',{...base,langue:'en',lignes:en.slice(1)}),/manque/);
  let anglais=(await commande('garder',{...base,langue:'en',lignes:en,mixage:'retirer'})).version;
  const japonais=(await commande('garder',{...base,langue:'ja',lignes:ja,mixage:'conserver'})).version;
  await assert.rejects(commande('garder',{...base,langue:'en',lignes:en}),/modification/);
  const fond=(await commande('garder',{...base,langue:'es',lignes:en,mixage:'fond'})).version;
  await assert.rejects(commande('creer',{...base,versions:[{langue:'es',revision:fond.revision}]}),/voix prévue/);
  await commande('effacer',{...base,langue:'es',revision:fond.revision});
  const duree=sequence(P.d).duree;
  const avant=JSON.stringify(P.d.montage);
  P.d.montage[0].entree+=.2;
  await assert.rejects(commande('lire',{...base,langue:'ja'}),/montage/);
  P.d.montage=JSON.parse(avant);
  console.log('✓ Titres et carte, traduction simulée, avertissement sur les chiffres, deux pistes, refus d’un changement concurrent.');
  if(voix){
    const locales=await choixVoix('en',false);
    assert.ok(locales.length,'Aucune voix locale anglaise.');
    const demander=async a=>{
      const {travail}=await commande('doubler',{...base,langue:'en',revision:anglais.revision,...a});
      await file.vide();
      return commandeRealisation(P,{action:'suivre',id:travail,projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence},{file});
    };
    assert.match((await demander({moteur:'elevenlabs',voix:'inconnue'})).erreur,/Confirme/);
    const t=await demander({moteur:'systeme',voix:locales[0].id});
    assert.equal(t.etat,'fini',t.erreur);
    anglais=t.resultat.version;
    assert.ok(anglais.doublage.prete,JSON.stringify(anglais.doublage.prises));
    const prise=anglais.doublage.prises[0];
    const f=lirePriseVersion(P,'en',anglais.revision,prise.cle);
    assert.ok((await sonder(f)).duree>0);
    assert.equal(lirePriseVersion(P,'ja',japonais.revision,prise.cle),null);
    console.log('✓ Deux prises anglaises du système, mesurées et calées, aucun appel ElevenLabs.');
  }
  const dossierCourbes=path.join(P.cache,'medias'),courbesAvant=fs.readdirSync(dossierCourbes).sort();
  const versions=[{langue:'en',revision:anglais.revision,doubler:voix},{langue:'ja',revision:japonais.revision}];
  const avantSauve=P.sauver.bind(P),compteurs=structuredClone(P.d.compteurs),nb=P.d.medias.length;
  P.sauver=()=>{throw Error('Écriture de test interrompue.');};
  await assert.rejects(commande('creer',{...base,versions}),/interrompue/);
  P.sauver=avantSauve;
  assert.equal(P.d.sequence,original);assert.equal(P.d.medias.length,nb);assert.deepEqual(P.d.compteurs,compteurs);
  assert.equal(P.d.sequences.length,1);assert.equal(texteALire(P).moments[0].texte,moments[0].texte);
  if(voix){
    assert.equal(fs.readdirSync(path.join(P.racine,'enregistrements')).length,0);
    assert.deepEqual(fs.readdirSync(dossierCourbes).sort(),courbesAvant);
  }
  let copies;
  if(interfacePc){
    const cle=randomBytes(24).toString('hex'),ctx={P,file,natif:false,app:false,projetVivant:d=>P.racine===path.resolve(d)?P:null,fermer(){ctx.P=null;}};
    ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
    const url='http://127.0.0.1:'+serveur.address().port+'/?c='+cle;
    const sortie=env.DERUSH_ESSAI_CAPTURES;
    if(sortie)fs.mkdirSync(sortie,{recursive:true});
    const capture=nom=>sortie?{capture:path.join(sortie,nom+'.png')}:{attendre:10};
    const clic=clic=>({clic}),voir=s=>({jusqua:'!!document.querySelector('+JSON.stringify(s)+')',max:10000});
    const gestes=[
      voir('#ecran-montage:not(.cache)'),{attendre:700},clic('#outils-editeur summary'),{attendre:240},clic('#b-realisation'),
      voir('[data-real=voir]'),clic('[data-onglet=international]'),voir('[data-langue]'),capture('international'),
      {js:'document.querySelector(".real-etat").textContent',dire:'Relecture'},voir('[data-version="1"]'),
      ...(voix?[voir('[data-son]'),clic('[data-son]'),{js:'document.querySelector(".real-traduction audio").load()'},
        {jusqua:'document.querySelector(".real-traduction audio").readyState>=1'}]:[]),
      clic('[data-version="1"] [data-inclure]'),{js:'document.querySelector("[data-copies]").scrollIntoView()'},capture('international-lot'),
      clic('[data-real=creer]'),{attendre:1300},{js:'document.querySelector(".real-etat")?.textContent',dire:'État'},
      voir('#voile.cache'),{js:'true'}
    ];
    const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(gestes));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',url,fichier,'1280','920'],
      {env:{...envChrome,TMPDIR:T,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,timeout:85000});
    assert.doesNotMatch(stdout.replaceAll(cle,'[retiré]'),/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    copies=P.d.sequences.slice(1);
    console.log('✓ Écran de traduction et création du lot sur Chrome.');
  }else copies=(await commande('creer',{...base,versions})).resultat.copies;
  assert.equal(copies.length,2);
  assert.equal(P.d.sequence,copies[0].id);
  const O=new Projet(P.racine);
  const verifier=(code,indice)=>{
    assert.equal(O.d.indications[0].reglages.texte,traduction[code][1]);
    assert.equal(O.d.indications[1].reglages.trace.points[1].nom,traduction[code][5]);
    assert.equal(texteALire(O).moments[0].texte,traduction[code][6]);
    assert.equal(texteALire(O).moments[1].debut,4.2);
    assert.equal(O.d.textes_par_sequence[copies[indice].id].active,code);
    assert.equal(sequence(O.d).duree,duree);
    assert.equal(styleComplet(O.d.style,O.d.sortie).sous_titres.style,'phrase');
    assert.equal(O.d.superpositions.filter(x=>x.voix_off).length,code==='en'&&voix?2:0);
  };
  verifier('en',0);
  async function exporter(code){
    assert.ok(etatRendu().ok);
    const r=await creerVideo(O,{echelle:.25,lufs:null,reutiliser:true});
    const info=await sonder(r.video);
    assert.ok(Math.abs(info.duree-duree)<.12);
    if(code==='en'&&voix){
      const {out}=await lancer(FFMPEG,['-v','error','-i',r.video,'-map','0:a:0','-ar','16000','-ac','1','-f','s16le','-']);
      const niveau=(de,a)=>{
        let somme=0;
        for(let i=de*16000;i<a*16000;i++)somme+=Math.abs(out.readInt16LE(2*i));
        return somme/((a-de)*16000);
      };
      assert.ok(niveau(0,.5)<20&&niveau(.8,2)>80&&niveau(3.5,4.1)<20&&niveau(4.3,5.4)>80);
    }
    const cap=env.DERUSH_ESSAI_CAPTURES;
    if(cap)fs.mkdirSync(cap,{recursive:true});
    if(cap)await lancer(FFMPEG,['-y','-v','error','-ss','1.4','-i',r.video,'-frames:v','1',path.join(cap,'version-'+code+'.png')]);
    console.log('✓ MP4 '+code+' · '+duree+' s'+(code==='en'&&voix?' · voix aux deux temps vérifiés sur le signal audio.':'.'));
  }
  if(rendu)await exporter('en');
  activerSequence(O,copies[1].id);verifier('ja',1);
  if(rendu)await exporter('ja');
  activerSequence(O,original);
  assert.equal(texteALire(O).moments[0].texte,moments[0].texte);
  assert.equal(O.d.indications[0].reglages.texte,'Un voyage');
  assert.equal(styleComplet(O.d.style,O.d.sortie).sous_titres.style,'aucun');
  assert.equal(O.d.textes_par_sequence[original],undefined);
  assert.equal(O.d.superpositions.length,musique.length);
  if(voix){
    const travail=lirePriseVersion(O,'en',anglais.revision,anglais.doublage.prises[0].cle);
    const copie=O.d.medias.find(m=>m.origine==='doublage');
    assert.ok(fs.existsSync(travail)&&fs.existsSync(copie.chemin));
    assert.ok(copie.etapes.ondes&&copie.etat==='pret');
    const courbe=JSON.parse(fs.readFileSync(path.join(dossierCourbes,copie.id,'ondes.json')));
    assert.ok(Math.max(...courbe.niveaux)>40&&courbe.niveaux.length>=Math.floor(copie.duree*100)-1);
    await commandeRealisation(O,{...base,action:'international-effacer',langue:'en',revision:anglais.revision,
      projet_attendu:cleProjetFenetre(O.racine),video_attendue:original},{file});
    assert.ok(!fs.existsSync(travail)&&fs.existsSync(copie.chemin));
    console.log('✓ L’oubli du brouillon de voix respecte les prises de la copie.');
  }
  console.log('✓ Deux copies réouvertes, prompteurs séparés, affichage indépendant, écriture interrompue annulée, original préservé.');
}finally{
  serveur?.close();serveur?.closeAllConnections();
  await effacer(T);
}
