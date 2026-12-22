// Banc isolé. Aucune IA réelle. --interface pilote Chrome en mode sans fenêtre.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
const racine=fileURLToPath(new URL('../',import.meta.url));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-long-'));
const dir=nom=>{const d=path.join(T,nom);fs.mkdirSync(d,{recursive:true});return d;};
const env=process.env, envChrome={...env};
Object.assign(env,{DERUSH_SUPPORT:dir('support'),DERUSH_BIBLIOTHEQUE:dir('films'),DERUSH_DRIVE:dir('drive'),DERUSH_SONS:dir('sons'),
  DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1',DERUSH_VEILLE_HORS_LIGNE:'1',DERUSH_CLAUDE:path.join(T,'absent.cjs'),
  DERUSH_CODEX:path.join(T,'absent.cjs'),DERUSH_AGY:path.join(T,'absent.cjs'),APPDATA:dir('app'),LOCALAPPDATA:dir('local')});
env.HOME=env.USERPROFILE=dir('maison');env.TEMP=env.TMP=env.TMPDIR=dir('temp');
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const conseiller=process.argv.includes('--conseiller');
if(conseiller){
  env.DERUSH_CLAUDE=path.join(T,'conseiller film.cjs');
  fs.writeFileSync(env.DERUSH_CLAUDE,`
const fs=require('node:fs'),assert=require('node:assert/strict');
const args=process.argv.slice(2);
if(args.includes('--version')){console.log('2.2.1');process.exit(0);}
if(args[0]==='auth'){console.log(JSON.stringify({loggedIn:true}));process.exit(0);}
assert.ok(args.includes('--strict-mcp-config'));
assert.deepEqual(JSON.parse(args[args.indexOf('--mcp-config')+1]),{mcpServers:{}});
assert.ok(!args.includes('Bash')&&!process.env.ANTHROPIC_API_KEY&&!process.env.ELEVENLABS_API_KEY);
const d=JSON.parse(fs.readFileSync('matiere.json'));
assert.ok(!fs.existsSync('derush.json'));
const web=args.includes('WebSearch')&&args.includes('WebFetch');
const dire=x=>console.log(JSON.stringify(x));
dire({type:'system',subtype:'init',mcp_servers:[]});
let entree='';
process.stdin.on('data',x=>entree+=x);
process.stdin.on('end',()=>{
  let r;
  if(web){
    assert.deepEqual(Object.keys(d).sort(),['genre','sujet','veille']);
    assert.ok(!JSON.stringify(d).includes('Les deux gares'));
    assert.equal(d.sujet,'Transport en ville');
    const exemple={url:'https://www.youtube.com/watch?v=abcdefghijk',date:new Date().toISOString().slice(0,10),chaine:'Essai',duree_s:381,
      observation:'Deux arrêts au titre',titre:'Exemple simulé',piste:'Introduire une carte au changement de ligne.'};
    r={exemples:[exemple,{...exemple,url:'file:///essai'},{...exemple,duree_s:15}]};
  }else{
    assert.equal(d.script.duree_s,3750);
    assert.ok(d.script.parties[0].voix.includes('à cinq minutes'));
    const un=entree.includes('uniquement la partie numéro 2');
    r={parties:(un?[d.script.parties[1]]:d.script.parties).map(p=>({titre:p.titre,voix:'Allons au quai.',image:'Une horloge à la gare.',son:'Bruit du train.'})),
       invitation:'Ai-je le temps ?',mots_cles:'train, itinéraire'};
  }
  fs.writeFileSync('reponse.json',JSON.stringify(r));
  dire({type:'result',is_error:false,result:'Fait'});
});`);
}

// La fenêtre lit le même catalogue que pour une vraie sélection. Cette
// commande locale peut répondre sur son état, jamais lancer un montage.
if(process.argv.includes('--interface')){
  env.DERUSH_NPM=path.join(T,'absent.cjs');
  env.CODEX_HOME=dir('codex-vide');
  env.DERUSH_CODEX=path.join(T,'selection.cjs');
  const modele={slug:'modele-essai',display_name:'Modèle de démonstration',visibility:'list',
    input_modalities:['text','image','audio'],supported_reasoning_levels:['medium','high','max','persistent']};
  fs.writeFileSync(env.DERUSH_CODEX,`
const a=process.argv.slice(2);
if(a.includes('--version'))console.log('0.0.1');
else if(a.join(' ')==='login status')console.log('Logged in using ChatGPT');
else if(a.includes('models'))console.log(JSON.stringify([${JSON.stringify(modele)}]));
else process.exit(1);`);
  const {lireCatalogueCodex}=await import('../lib/modeles-ia.mjs');
  const le=new Date().toISOString();
  fs.writeFileSync(path.join(env.DERUSH_SUPPORT,'modeles-ia.json'),JSON.stringify({
    le,codex_verifie:le,codex:lireCatalogueCodex(JSON.stringify([modele])),
  }));
}
const {changerReglages}=await import('../lib/reglages.mjs');
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,ffmpeg,effacer,ecrireJson,lireJson}=await import('../lib/outils.mjs');
const {demarrerServeur}=await import('../lib/serveur.mjs');
const {cleProjetFenetre,GENRES_LONGS}=await import('../lib/commun.mjs');
const {exemplesEtudies,filmsMesures,quartsFilm}=await import('../public/etude-film.js');
const {seriesRythme}=await import('../public/rythme-film.js');
const {commandeRealisation}=await import('../lib/realisation.mjs');
const {premierScript,lireScript,minutageFilm,texteFilm,contexteFilm,dossierEcriture}=await import('../lib/ecriture-longue.mjs');
const {directionLongue,filmLong,guideFilm}=await import('../lib/video-longue.mjs');
const {reperesJeu,trameJeu,cartonsJeu,relireCartons}=await import('../lib/feat.mjs');
const {casesFilm,lireCases}=await import('../lib/suivi-film.mjs');
const {lectureParParties,AXES_FILM,detailsAnalyse,rapportMesuresFilm}=await import('../lib/lecture-longue.mjs');
const {actualiserVeille,lireVeille,exemplesPublics}=await import('../lib/veille-youtube.mjs');
const {creditsProjet,sourcesDuSon,editionYoutube,chapitresYoutube,completerYoutube,adresseCredit,tempsFilm}=await import('../lib/credits-film.mjs');
const {adresseExtrait,chercherCommons}=await import('../lib/extrait-source.mjs');
const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const {texteALire}=await import('../lib/voix-off.mjs');
const {dureeVisee,exporterPack}=await import('../lib/pack.mjs');
const {coupesLivrees,decoupeDuDossier}=await import('../lib/sequences.mjs');
const {sourcesDuRendu,ficheDuRendu,demandePublication,tableIA,livraisons,textesDesPlans}=await import('../lib/claude.mjs');
const {planLocalFilm,dossierPublication,etatAnalyse,mesurerVideo,fichierPlanche,etatPlan,enregistrerPlan,textesDuPlan,rapportPublication}=await import('../lib/publication.mjs');
const {selectionPourMontage}=await import('../lib/derushage.mjs');
const {ajouterMedia}=await import('../lib/medias.mjs');
const source={auteur:'Dérush (essai)',titre:'Traversée, 100 % [jour]',url:'https://example.org/ville',licence:'Essai interne'};
const debut={titre:'Récit',genre_long:'vlog',duree_visee:'1:02:30',objectif:'À travers la ville',public:'Voyageurs',plateformes:'YouTube'};
const sujet={auteur:'Archives',titre:'Comparaison',url:'https://example.org/archive'};
const fichier=path.join(T,'veille.json');
const file=new FileDAttente();
const ctx={P:null,file,natif:false,app:false,
  ouvrir(d,t){const P=new Projet(d);if(t){P.d.titre=t;P.sauver();}ctx.P=P;return P;},
  projetVivant:d=>ctx.P?.racine===path.resolve(d)?ctx.P:null,fermer(){ctx.P=null;}};
const commande=(P,action,params={})=>commandeRealisation(P,{projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence,action,...params},{file,actif:()=>P===ctx.P});
async function effectuer(P,action,params) {
  const {travail:id}=await commande(P,action,params);
  for(let n=0;n<600;n++) {
    const x=await commande(P,'suivre',{id});
    if(x.etat==='erreur')throw Error(x.erreur);
    if(x.etat==='fini')return x.resultat;
    await pause(50);
  }
  throw Error('Travail trop long.');
}
let serveur;

async function unites(){
  assert.equal(dureeVisee('1:02:30'),3750);
  assert.equal(dureeVisee('1 h 20'),4800);
  assert.equal(dureeVisee('1 heure 20 minutes 12 secondes'),4812);
  assert.equal(dureeVisee('1h2min9s'),3729);
  assert.equal(dureeVisee('1h 30 s'),3630);
  assert.equal(dureeVisee('12 min'),720);
  assert.equal(tempsFilm(3750),'1:02:30');
  for(const genre_long of Object.keys(GENRES_LONGS)){
    const exemples=exemplesEtudies(genre_long);
    assert.ok(exemples.length>0&&exemples.every(x=>x.titre&&x.observation&&x.piste&&/watch\?v=[\w-]{11}(?:&t=\d+s)?$/.test(x.url)));
    if(genre_long!=='libre')assert.notEqual(exemples[0].url,exemplesEtudies('libre')[0].url);
    const s=lireScript(premierScript({titre:'Une journée',brief:{...debut,genre_long}}));
    assert.equal(s.genre,genre_long);
    assert.equal(s.parties.length,genre_long==='feat'?6:5);
    assert.ok(directionLongue({genre_long}).conseil);
    assert.equal(minutageFilm(s).duree_s,3750);
  }
  assert.equal(directionLongue({genre_long:'constructor'}).genre,'libre');
  for(const n of [1,2,4,12])for(const d of [30,600,2701,43200]){
    const p=trameJeu(d,n);
    assert.equal(p.filter(x=>x.jeu).length,n);
    assert.equal(p.reduce((a,x)=>a+x.duree,0),d);
    assert.ok(p.every(x=>x.duree>0));
  }
  assert.throws(()=>trameJeu(180,1.5),/manches/);
  const plateau=premierScript({titre:'Deux bruits',brief:{genre_long:'feat'}});
  plateau.parties[1].jeu.verdict='La boîte bleue';
  plateau.plateau.regard='complice';
  plateau.parties[1].voix='Quel bruit as-tu reconnu ?';
  assert.doesNotMatch(JSON.stringify(texteFilm(plateau)),/boîte bleue/);
  assert.match(guideFilm({genre_long:'feat'},plateau),/public connaît le secret/);
  const carteJeu=editionYoutube({mode:'longue',medias:[],brief:{}},{duree:300},{script:lireScript(plateau)});
  assert.equal(carteJeu.regard,'complice');
  assert.doesNotMatch(JSON.stringify(carteJeu),/boîte bleue/);
  assert.throws(()=>lireScript({...plateau,plateau:{regard:'constructor'}}),/public/);
  const jeu=reperesJeu(['La règle du jeu','Deuxième','manche','Avant de voter', 'Levez la main !','[Rires]','[Rires]'].map((texte,i)=>({texte,t:i*4})),120);
  assert.deepEqual(jeu.map(x=>x.type),['Règle','Manche','Choix','Révélation','Réaction']);
  assert.equal(jeu[1].t,4);
  const cartons=cartonsJeu([{modele:'indice-film',debut:3,fin:7,reglages:{repere:'choix',texte:'Ne pas reprendre'}},
    {modele:'score-film',debut:8,fin:12}],5,4,25);
  assert.deepEqual(cartons,[{t:0,fin:3,role:'choix'},{t:4,fin:5,role:'score'}]);
  assert.deepEqual(reperesJeu(null,5,cartons).map(x=>x.type),['Choix de l’invité','Score']);
  assert.deepEqual(relireCartons([{role:'constructor',t:1,fin:3},{role:'score',t:-1,fin:3},{role:'choix',t:2,fin:7}],5),[]);
  const suivi=casesFilm('b'.repeat(24),5);
  const atelier=dir('suivi'),avancement=path.join(atelier,'rendu','avancement.md');
  fs.mkdirSync(path.dirname(avancement));
  const note=suivi.modele.replace('[ ] 3','[x] 3 Notes de montage').replace('[ ] 4','[>] 4');
  fs.writeFileSync(avancement,note);
  assert.deepEqual(lireCases(atelier,suivi),{total:5,montees:[3],en_cours:4});
  assert.equal(lireCases(atelier,casesFilm('a'.repeat(24),5)),null);
  assert.equal(lireCases(atelier,suivi,Date.now()+1000),null);
  for(const invalide of [note.slice(0,-7),note+'\n- [x] 3',note.replace('[ ] 1','[>] 1'),note.replace('[ ] 1','[ ] 6')]){
    fs.writeFileSync(avancement,invalide);assert.equal(lireCases(atelier,suivi),null);
  }
  console.log('✓ Feat and fun, de 1 à 12 manches, notes hors prompteur et description, repères de jeu et réactions.');
  assert.equal(filmLong({mode:'montage'},{duree:180}),false);
  assert.equal(filmLong({mode:'montage'},{duree:180.1}),true);
  assert.equal(filmLong({mode:'longue'},{duree:90}),true);
  assert.equal(filmLong({mode:'extraits'},{duree:75}),false);
  assert.equal(AXES_FILM.reduce((n,x)=>n+x.poids,0),100);
  const script=premierScript({brief:debut});
  script.parties[0].voix='Une phrase pour poser une question. '.repeat(122).trim();
  const texte=texteFilm(script);
  assert.equal(texte.moments.map(x=>x.texte).join(' '),script.parties[0].voix);
  assert.ok(texte.moments.every(x=>x.texte.length<=1500&&x.repere==='estime'));
  const m=lectureParParties({duree:7200,son:{silences:[[148,153]]},coupes:{instants:[1,149,150,7180]},
    parole:{phrases:[{t:0,texte:'Une expérience.'},{t:3500,texte:'Dites-moi ce que vous voyez.'},{t:7100,texte:'Abonnez-vous pour la prochaine.'}]}});
  assert.equal(m.parties.length,48);assert.equal(m.parties.at(-1).a,7200);
  assert.deepEqual(quartsFilm(m.parties,7200),[3,0,0,1]);
  assert.equal(quartsFilm([{coupes:2}],60),null);
  assert.equal(filmsMesures.length,8);
  assert.equal(filmsMesures.reduce((n,x)=>n+x[3].reduce((a,b)=>a+b),0),1275);
  assert.equal(m.parties[0].silence_s,2);assert.equal(m.parties[1].silence_s,3);
  assert.equal(m.parties[1].coupes,1);assert.equal(m.appels.length,2);
  const releve={duree:7200,film:m,largeur:640,hauteur:360,fps:24,silence_mesure:true};
  const series=seriesRythme(releve);
  assert.deepEqual(series.map(x=>x.nom),['Changements','Silences']);
  assert.equal(series[0].valeurs[0],.8);assert.equal(series[1].valeurs[1],2);
  assert.equal(seriesRythme({...releve,silence_mesure:false}).length,1);
  assert.equal(seriesRythme({...releve,duree:7202}).length,0);
  assert.equal(seriesRythme({duree:1,film:{parties:[{de:0,a:1,coupes:-1}]}}).length,0);
  assert.match(rapportMesuresFilm(releve),/58:20 · commentaire.*\n- 1:58:20 · abonnement/);
  assert.doesNotMatch(rapportMesuresFilm(releve),/Dites-moi|Abonnez-vous|expérience/);
  assert.equal(detailsAnalyse({moments:[{debut:3,fin:4,constat:'OK'},{debut:120,fin:130,constat:'Hors film'}]},100,false).moments.length,1);
  console.log('✓ Seize genres, 1 h 02 min 30 s, conducteur, voix et repères du film de deux heures.');
  const chapitres=[{debut:0,titre:'Le départ'},{debut:20,titre:'Le trajet'},{debut:60,titre:'La fin'}];
  assert.equal(chapitresYoutube(chapitres,70).length,3);
  for(const x of [[0,20],[0,9,20],[0,80,40],[1,20,40],[0,20,61],[0,20,20]])assert.deepEqual(chapitresYoutube(x.map(debut=>({debut,titre:'Titre'})),70),[]);
  for(const l of ['https://127.0.0.1/a','https://x.local/h','https://example.org/?token=prive','https://a:b@example.org','file:///c:/film.mp4','http://example.org','https://[::1]/a'])assert.equal(adresseCredit(l),'');
  for(const l of ['https://www.youtube.com/redirect?q=url','https://example.org/film.mp4','https://upload.wikimedia.org.example.org/a.mp4','https://vimeo.com/private'])assert.throws(()=>adresseExtrait(l));
  assert.equal(adresseExtrait('https://youtu.be/ABCDEFGHIJK?si=abc').url,'https://www.youtube.com/watch?v=ABCDEFGHIJK');
  assert.ok(adresseExtrait('https://upload.wikimedia.org/wikipedia/commons/1/11/Test.webm').direct);
  const credits=sourcesDuSon('- « Chant » de Lina, licence CC BY (https://creativecommons.org/licenses/by/4.0/) — https://example.org/son');
  assert.equal(credits[0].auteur,'Lina');
  const y=completerYoutube({titre:'Mon film',legende:'Découvrir. #Shorts',chapitres,hashtags:['#Shorts','#vlog']},{duree:70,sources:[source,source,...credits]});
  assert.equal(y.sources.length,2);assert.doesNotMatch(y.legende,/Shorts/i);
  assert.match(y.legende,/00:00 Le départ/);
  const retouche=completerYoutube(y,{duree:70,sources:y.sources,conserver:true});
  assert.equal(retouche.legende,y.legende);
  const bizarre=completerYoutube({...y,legende:'00:00 A\n00:10 B\n00:20 C\n00:77 Fin'},{duree:70,conserver:true});
  assert.equal(bizarre.chapitres.length,0);assert.ok(bizarre.chapitres_invalides);
  const dense=completerYoutube({...y,legende:'Une journée. '.repeat(380)+'\n'+y.legende},{duree:70,sources:y.sources});
  assert.ok(dense.legende.length<5000&&dense.legende.includes(source.url)&&dense.legende.includes(credits[0].url));
  assert.ok(dense.abrege);
  const fonds=Array.from({length:60},(_,i)=>({auteur:'Les archives de la ville',titre:'Passage '+i,
    licence:'CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',url:'https://example.org/archives/'+i+'.mp4'}));
  const reperes=Array.from({length:80},(_,i)=>({debut:i*90,titre:'Le quartier de la gare et ses voyageurs '+i}));
  const doc=completerYoutube({titre:'Une ville',legende:'Une enquête en archives.'},{duree:7200,sources:fonds,reperes});
  assert.ok(doc.legende.length<5000&&doc.legende.includes(fonds[0].licence));
  assert.ok(fonds.every(s=>doc.legende.includes(s.url)&&doc.legende.includes(s.titre)));
  assert.equal(doc.chapitres.length,0);assert.deepEqual(doc.chapitres_a_inserer,reperes);
  assert.equal(completerYoutube(doc,{duree:7200,sources:fonds,conserver:true}).legende,doc.legende);
  const impossibles=fonds.map((s,i)=>({...s,auteur:'Musée '+i}));
  assert.throws(()=>completerYoutube(doc,{duree:7200,sources:impossibles}),/les crédits complets/);
  assert.throws(()=>completerYoutube({...y,legende:'a'.repeat(5000)},{duree:70,sources:y.sources,conserver:true}));
  console.log('✓ Temps YouTube, sources uniques, limites de description, crédits des sons et liens de vidéo.');
  const maintenant=Date.UTC(2026,11,22,12);
  let appels=0,version=1;
  const appel=async url=>{
    appels++;
    assert.ok(url.startsWith('https://support.google.com/youtube/answer/'));
    const texte='Les vidéos longues et le classement, le visionnage absolu, les mots clés, les 30 premières secondes, les sept jours et la durée de visionnage, 00:00. '+version;
    return new Response('<article><h1>Aide</h1><p>'+texte+'</p><p>'+texte+'</p><script>ne pas lire</script></article>',{headers:{'content-type':'text/html'}});
  };
  const [a,b]=await Promise.all([actualiserVeille({maintenant,appel,fichier}),actualiserVeille({maintenant,appel,fichier})]);
  assert.deepEqual(a,b);assert.equal(appels,7);
  assert.ok(a.every(x=>x.etat==='a_jour'&&x.passages.length));
  assert.doesNotMatch(JSON.stringify(a),/ne pas lire/);
  await actualiserVeille({fichier,maintenant:maintenant+3600000,appel});assert.equal(appels,7);
  version++;
  const modifie=await actualiserVeille({fichier,maintenant:maintenant+86400000,appel});
  assert.ok(modifie.every(x=>x.modification_constatee));
  const panne=await actualiserVeille({fichier,maintenant:maintenant+2*86400000,appel:async()=>{throw Error('Hors ligne');}});
  assert.ok(panne.every(x=>x.etat==='cache'&&x.lu_le===modifie[0].lu_le));
  assert.ok(lireVeille({fichier,maintenant:maintenant+33*86400000}).every(x=>!x.passages));
  const reference={titre:'Essai',url:'https://youtu.be/ABCDEFGHIJK',date:'2026-11-01',duree_s:621,observation:'Geste',piste:'Détailler'};
  assert.equal(exemplesPublics([{...reference,date:'2026-02-31'},{...reference,duree_s:60},{...reference,url:'https://example.org'},{...reference,date:'2026-12-30'}],maintenant).length,0);
  assert.equal(exemplesPublics([reference,reference],maintenant).length,1);
  const reponse=await chercherCommons('train',{appel:async()=>new Response(JSON.stringify({query:{pages:[{title:'File:Train.webm',imageinfo:[{
    size:1000,duration:20,url:'https://upload.wikimedia.org/train.webm',descriptionurl:'https://commons.wikimedia.org/wiki/File:Train.webm',
    extmetadata:{Artist:{value:'<b>Alex</b>'},LicenseShortName:{value:'CC0'}}}]}]}}))});
  assert.equal(reponse[0].auteur,'Alex');
  console.log('✓ Veille en double, actualisation, changement de page, échec réseau, date limite et filtre des exemples publics.');
}
async function nombreuxPlans(){
  const P=ctx.ouvrir(dir('montage-long'),'Une journée');
  const atelier=dir('montage-long/atelier'),rendu=dir('montage-long/atelier/rendu/livraison');
  P.d.mode='longue';
  const n=3600;
  P.d.medias=[{type:'video',nom:'Balade',id:'M1',duree:7200},{type:'video',nom:'Archives',id:'M2',duree:3,credit_video:source}];
  const coupes=Array.from({length:n},(_,i)=>({plan:i===n-1?'M2':'M1',de:i===n-1?0:i*2,a:i===n-1?2:i*2+2}));
  const montage=coupes.map((c,i)=>({id:'P'+(i+1),type:'plan',source:{id:c.plan,type:'video',entree:{s:c.de},sortie:{s:c.a}}}));
  const blocs=coupes.map((c,i)=>({id:'plan',piste:'plan',debut_s:i*2,duree_s:2,source:c.plan,video:'jour.mp4'}));
  ecrireJson(path.join(atelier,'montage.json'),{decoupe:'ia',montage});
  ecrireJson(path.join(atelier,'rendu','timeline.json'),{blocs});
  ecrireJson(path.join(rendu,'livraison.json'),{videos:[{fichier:'jour.mp4',coupes}]});
  fs.writeFileSync(path.join(rendu,'jour.mp4'),Buffer.alloc(11000));
  const table=tableIA(atelier,0,P.d.mode);
  assert.equal(table.duree_s,7200);
  assert.equal(table.blocs.length,n);
  assert.equal(table.blocs.at(-1).source,'M2');
  assert.equal(new Set(table.blocs.map(x=>x.id)).size,n);
  const recu=livraisons(atelier,0,P.d.mode)[0];
  const passages=coupesLivrees(atelier,recu.coupes,P);
  assert.equal(passages.length,n);assert.equal(passages.at(-1).media,'M2');
  assert.equal(decoupeDuDossier(atelier,P).length,n);
  const edition=editionYoutube(P.d,{duree:7200},{ids:passages.map(x=>x.media)});
  assert.equal(edition.sources[0].url,source.url);
  const mots=Array.from({length:7200},(_,i)=>({t:'mot'+i,d:i,f:i+.3}));
  ecrireJson(path.join(dir('montage-long/.derush/medias/M1'),'mots.json'),{mots});
  const paroles=textesDesPlans(P,passages);
  assert.equal(paroles[0],'mot0 mot1');assert.equal(paroles.at(-1),'mot7196 mot7197');
  assert.equal(livraisons(atelier,0,'montage')[0].coupes.length,300);
  console.log('✓ Livraison de 3 600 plans, dernière illustration créditée, transcriptions, identifiants distincts et limites des formats courts.');
}
async function nombreuxRushes(){
  const {selectionPourMontage}=await import('../lib/derushage.mjs');
  const P=ctx.ouvrir(dir('plusieurs-jours'),'Le retour');
  const chemin=path.join(P.racine,'tournage.mp4');
  fs.writeFileSync(chemin,Buffer.alloc(64));
  P.d.mode='longue';
  P.d.medias=Array.from({length:600},(_,i)=>({id:'M'+(i+1),type:'video',nom:'Prise '+(i+1),chemin,duree:18,etat:'pret',audio:true,fps:25}));
  P.d.medias.push({...P.d.medias[0],id:'M601',origine:'export'});
  const dernier=dir('plusieurs-jours/.derush/medias/M600');
  const mots=['Enfin','de','retour.'].map((t,i)=>({t,d:i,f:i+.8,p:1}));
  ecrireJson(path.join(dernier,'mots.json'),{mots});
  const longue=lireScript({genre:'feat',parties:Array.from({length:80},(_,i)=>({
    titre:'Séquence '+i,duree:120,voix:'Début '+'x'.repeat(3100)+' fin '+i,
    image:'i'.repeat(1400),son:'s'.repeat(600),jeu:{choix:'a'.repeat(480),verdict:'b'.repeat(450)},
  }))});
  const donnees=dossierEcriture(P,longue,62),ex=donnees.echantillons;
  assert.equal(ex.length,100);
  assert.equal(ex[0].media,'M1');assert.equal(ex.at(-1).media,'M600');
  assert.match(ex.at(-1).points[0].texte,/Enfin de retour/);
  assert.equal(donnees.script.parties[62].voix,longue.parties[62].voix);
  assert.match(donnees.script.parties[61].voix,/^Début .*\[…\].*fin 61$/);
  assert.ok(JSON.stringify(donnees).length<200000&&!longue.parties[61].voix.includes('…'));
  const lot=await selectionPourMontage(P,P.d.medias,9600);
  const vus=lot.film.parcours.map(x=>Number(x.media.slice(1)));
  assert.equal(vus.length,500);
  assert.equal(vus[0],1);assert.equal(vus.at(-1),600);
  assert.ok(vus.every((x,i)=>i===0||x>vus[i-1]&&x-vus[i-1]<=2));
  assert.ok(lot.limites.some(t=>t.includes('500')&&t.includes('600')));
  assert.ok(lot.film.parcours.at(-1).plages[0].reperes.some(p=>p.texte.includes('retour')));
  console.log('✓ 600 prises simulées, la dernière réplique arrive à l’écriture et au montage. Sur 80 parties, celle à développer reste entière.');
}
async function deuxHeures(){
  const P=ctx.ouvrir(dir('deux-heures'),'Deux heures de mires');
  const nom='documentaire.mp4',video=path.join(P.racine,'vidéos',nom);
  fs.mkdirSync(path.dirname(video),{recursive:true});
  // Une mire bicolore par tranche de 10 min. Un changement supplémentaire
  // juste avant la fin permet de repérer une lecture arrêtée prématurément.
  await ffmpeg(['-n','-f','lavfi','-i','color=black:s=160x90:r=2:d=7200',
    '-vf',"drawbox=c=white:t=fill:enable='eq(mod(floor(t/600),2),1)*lt(t,7197)'",
    '-c:v','libx264','-preset','ultrafast','-threads','2','-g','20',video]);
  // Un ancien export sans fiche ne donne sa durée qu'au premier sondage.
  const mcp=(await import('../lib/publication-porte.mjs')).outilsPublication(()=>P);
  const ancien={video:nom,revision:fichierLivre(P,nom),local:true};
  assert.equal(mcp.lire_plan_partage(ancien).donnees.longue,false);
  const brouillon=(await mcp.preparer_plan_partage(ancien)).donnees;
  assert.equal(brouillon.longue,true);
  assert.deepEqual(Object.keys(brouillon.plan.reseaux),['youtube']);
  assert.equal(brouillon.plan.duree,7200);
  const avance=[];
  const m=await mesurerVideo(P,nom,(_,t)=>avance.push(t));
  const releveMcp=mcp.lire_rapport_publication({...ancien,mesures_seules:true}).texte;
  assert.match(releveMcp,/12 changements détectés sur 48 intervalles/);
  assert.match(releveMcp,/2:00:00.*partie-12 · 4/);
  assert.match(releveMcp,/Silences non mesurés/);
  assert.doesNotMatch(releveMcp,/Description YouTube|Plan de partage/);
  assert.equal(m.longue,true);
  assert.equal(m.duree,7200);
  assert.deepEqual(m.coupes.instants,[600,1200,1800,2400,3000,3600,4200,4800,5400,6000,6600,7197]);
  assert.equal(m.film.planches.length,15);
  assert.equal(m.film.parties.length,48);
  assert.ok(m.mouvement.ensemble.paires>14000);
  assert.equal(m.film.parties.at(-1).coupes,1);
  assert.equal(m.film.parties.at(-1).a,7200);
  for(const planche of m.film.planches)assert.ok(fs.statSync(fichierPlanche(P,nom,planche)).size>500);
  assert.ok(avance.some(t=>t.includes('100 %')));
  const garde=await mesurerVideo(P,nom,()=>assert.fail('Les planches de deux heures sont déjà prêtes.'));
  assert.equal(garde.mesure_le,m.mesure_le);
  const {controlerFilm}=await import('../lib/controle-film.mjs');
  const releve=await controlerFilm(video,fs.realpathSync(dir('controle-deux-heures')),{instants:'600,3000,7197'});
  assert.equal(releve.duree,7200);
  assert.ok(releve.second_regard.planches.some(p=>p.de===597));
  assert.ok(releve.second_regard.planches.some(p=>p.a===7200));
  // La sélection éditoriale plafonne à 2 500 passages. L'index de travail
  // doit garder les paroles du dernier chapitre, même après cette limite.
  const {selectionPourMontage}=await import('../lib/derushage.mjs');
  P.d.mode='longue';
  P.d.medias=[{id:'M1',type:'video',nom:'rush.mp4',chemin:video,duree:7200,etat:'pret',audio:true,fps:25}];
  const mots=Array.from({length:3600},(_,i)=>
    ['Une','halte','au','kilomètre',(i+1)+'.'].map((t,j)=>({t,d:i*2+j*.25,f:i*2+j*.25+.2,p:.98}))).flat();
  fs.mkdirSync(P.dossierMedia('M1'),{recursive:true});
  ecrireJson(path.join(P.dossierMedia('M1'),'mots.json'),{mots});
  const lot=await selectionPourMontage(P,P.d.medias,7200);
  const plages=lot.film.parcours[0].plages;
  assert.equal(plages.length,60);
  assert.ok(plages.every(p=>p.reperes.length&&p.reperes.length<=2));
  assert.equal(plages.at(-1).a,7200);
  assert.ok(plages.at(-1).reperes.some(p=>p.entree>=7080&&p.texte.includes('kilomètre')));
  console.log('✓ 3 600 phrases simulées sur une prise de deux heures, 60 plages et des paroles au dernier chapitre.');
  console.log('✓ MP4 de deux heures à 2 images/s, coupe à 1:59:57, quinze planches, 48 intervalles et contrôles de raccords.');
}
async function film(){
  const P=ctx.ouvrir(dir('films/Les deux gares'),'Les deux gares');
  P.appliquer({mode:'longue',brief:debut,sortie:{preset:'horizontal',auto:false},espace:'moi'});
  Object.assign(P.d.sortie,{largeur:640,hauteur:360});
  P.sauver();
  const e=await commande(P,'longue-etat');
  assert.equal(e.mode,'longue');assert.equal(e.script.genre,'vlog');assert.equal(e.revision,null);
  const script={...e.script,action:'partage',invitation:'Partage ton meilleur souvenir.',sources:[sujet]};
  script.parties[0].voix='Les deux gares sont à cinq minutes de marche.';
  const {revision}=await commande(P,'longue-enregistrer',{script});
  await assert.rejects(commande(P,'longue-exporter',{script,revision}),/action/);
  const doc=await commande(P,'longue-exporter',{script,revision,confirme:true});
  const copie=JSON.parse(fs.readFileSync(doc.chemin,'utf8'));
  assert.equal(path.dirname(path.dirname(doc.chemin)),P.racine);
  assert.equal(copie.script.parties[0].voix,script.parties[0].voix);
  assert.deepEqual(Object.keys(copie),['format','script']);
  const imprime=fs.readFileSync(path.join(P.racine,doc.dossier,'Conducteur.txt'),'utf8');
  assert.ok(imprime.includes(sujet.url)&&imprime.includes('1:02:30')&&imprime.includes(script.parties[0].voix));
  const retour=await commande(P,'longue-ouvrir',{copie,revision});
  assert.deepEqual(retour.proposition,lireScript(script));
  await assert.rejects(commande(P,'longue-ouvrir',{copie:{...copie,format:'bidon'},revision}),/Script.json/);
  await assert.rejects(commande(P,'longue-ouvrir',{copie:{...copie,script:{...script,genre:'constructor'}},revision}),/genre/);
  await assert.rejects(commande(P,'longue-ouvrir',{copie:{...copie,script:{...script,sources:[{...sujet,url:'file:///test'}]}},revision}),/chaque source/);
  assert.deepEqual((await commande(P,'longue-etat')).revision,revision);
  console.log('✓ Conducteur texte et JSON du script, contrôle avant reprise et absence d’écriture sur le brouillon.');
  await assert.rejects(commande(P,'longue-enregistrer',{script}),/modification/);
  await assert.rejects(commande(P,'longue-enregistrer',{script,revision,video_attendue:'V2'}),/changé/);
  await assert.rejects(commande(P,'longue-enregistrer',{script,revision,projet_attendu:'ailleurs'}),/changé/);
  await assert.rejects(commande(P,'longue-etude',{revision,web:false,avis:true}),/action/);
  assert.deepEqual(contexteFilm(P).script.sources,[{...sujet,licence:''}]);
  assert.equal(contexteFilm(P,'V2').script,null);
  if(conseiller){
    const {etatIA}=await import('../lib/ia.mjs');
    const ia=await etatIA();
    assert.equal(ia.choisi,'claude');assert.equal(ia.claude.chemin,env.DERUSH_CLAUDE);
    const proposer=(indice=null)=>effectuer(P,'longue-ecrire',{revision,script,avis:true,indice});
    const {proposition}=await proposer();
    assert.equal(proposition.invitation,script.invitation);
    assert.equal(proposition.mots_cles,'train, itinéraire');
    assert.equal(proposition.parties.length,5);
    assert.equal(proposition.parties[0].voix,'Allons au quai.');
    const seule=await proposer(1);
    assert.equal(seule.proposition.parties[1].voix,'Allons au quai.');
    assert.deepEqual(seule.proposition.parties[0],script.parties[0]);
    assert.deepEqual(contexteFilm(P).script.parties[0].voix,script.parties[0].voix);
    const r=await effectuer(P,'longue-etude',{revision,web:true,avis:true,genre:'vlog',sujet:'Transport en ville'});
    assert.equal(r.etude.exemples.length,1);
    assert.equal((await commande(P,'longue-etat')).etude.exemples[0].titre,'Exemple simulé');
    console.log('✓ Conseiller simulé, script global ou isolé sans écrasement et comparaison sans contenu privé du projet.');
  }
  const m=await commande(P,'longue-prompteur',{revision});
  assert.ok(m.mots>0);
  await assert.rejects(commande(P,'longue-prompteur',{revision}),/prompteur/);
  assert.equal(texteALire(P).moments[0].repere,'estime');
  assert.ok(texteALire(P).moments[0].texte.startsWith('Les deux gares'));
  const pack=await exporterPack(P,()=>{},{pourIA:true});
  const dossier=lireJson(path.join(pack.dossier,'montage.json'));
  assert.equal(dossier.film.script.duree_s,3750);
  assert.equal(dossier.recette.type,'longue');
  assert.match(fs.readFileSync(path.join(pack.dossier,'MOTION.md'),'utf8'),/avancement\.md/);
  assert.equal(pack.duree,3750);
  console.log('✓ Écriture avant import, isolation des vidéos, concurrence, prompteur et dossier IA de 1 h 02 min 30 s.');
  const nom='Gares.mp4', chemin=path.join(dir('films/Les deux gares/vidéos'),nom);
  await ffmpeg(['-y','-f','lavfi','-i','testsrc2=s=320x180:r=10:d=70','-f','lavfi','-i','sine=frequency=220:duration=70',
    '-vf',"drawbox=enable='between(t,39,41)':t=fill:color=black",'-af',"volume=0:enable='between(t,40,42)'",
    '-c:v','libx264','-preset','ultrafast','-c:a','aac','-shortest',chemin]);
  assert.match(fs.readFileSync(path.join(pack.dossier,'CLAUDE.md'),'utf8'),/--film/);
  const outil=path.join(racine,'outils','derush-controle.mjs');
  const {relireEffets,effetsDuFichier}=await import('../lib/table-montage.mjs');
  const plans=[0,5,10,15,20,25].map(debut_s=>({piste:'plan',nom:'Le train',video:nom,debut_s,duree_s:5}));
  const zooms=[5,10,15].map(t=>({piste:'effet',nom:'Zoom',video:nom,debut_s:t-.1,duree_s:.25}));
  const textes=['texte','sous-titres'].map(piste=>({piste,texte:'À la gare.',video:nom,debut_s:20,duree_s:2}));
  const blocs=[...plans,...zooms,...textes];
  assert.deepEqual(relireEffets(blocs,70).map(x=>x.instant),[5,20]);
  assert.deepEqual(relireEffets([...plans,...zooms.slice(0,2),{...zooms[2],debut_s:25}],70),[]);
  assert.deepEqual(relireEffets([...plans,...zooms.map(z=>({...z,duree_s:3})),...textes.map(t=>({...t,texte:t.piste}))],70),[]);
  assert.deepEqual(relireEffets([...plans,...zooms.map(z=>({...z,piste:'son',nom:'Whoosh'}))],70).map(x=>x.instant),[5]);
  fs.mkdirSync(path.join(pack.dossier,'rendu'),{recursive:true});
  ecrireJson(path.join(pack.dossier,'rendu','timeline.json'),{blocs});
  assert.deepEqual(effetsDuFichier(pack.dossier,'absent.mp4',70,true),[]);
  const {stdout}=await promisify(execFile)(process.execPath,[outil,chemin,'--instants','40'],{cwd:pack.dossier,windowsHide:true});
  const controle=JSON.parse(stdout);
  assert.ok(controle.film&&controle.son&&controle.ok);
  assert.ok(controle.second_regard.planches.every(p=>fs.statSync(p.fichier).size>500));
  assert.ok(controle.second_regard.planches.some(p=>p.nom==='Raccord'&&p.de===37&&p.a===43));
  assert.match(controle.a_regarder.join(' '),/00:05 · 3 raccords/);
  assert.match(controle.a_regarder.join(' '),/00:20 · Même texte/);
  assert.match(controle.a_regarder.join(' '),/00:39 · Noir/);
  assert.match(controle.a_regarder.join(' '),/00:4[01] · Son/);
  await assert.rejects(promisify(execFile)(process.execPath,[outil,chemin,'--film','--instants','200'],{cwd:pack.dossier,windowsHide:true}));
  console.log('✓ Chapitres, noir et silence du MP4, zooms répétés à trois raccords et double texte repérés dans la table.');
  const rush=path.join(P.racine,'train.mp4');fs.copyFileSync(chemin,rush);
  const media=await ajouterMedia(P,rush,file);await file.vide();
  const demande={media:media.id,source,revision,contexte:'Un exemple de trajet en train.',debut:3,fin:6};
  await assert.rejects(effectuer(P,'longue-extrait',{...demande,fin:71}),/dépasse/);
  await assert.rejects(effectuer(P,'longue-extrait',{...demande,media:'M99'}),/absent/);
  const x=await effectuer(P,'longue-extrait',demande);
  await file.vide();
  assert.equal(P.d.medias.length,2);
  assert.ok(x.texte.includes(new URL(source.url).hostname));
  assert.equal(x.id,'M2');assert.match(x.texte,/100 %/);
  assert.ok(Math.abs(x.duree-3)<.12);assert.ok(P.media(x.id).audio);
  assert.equal(new Projet(P.racine).media(x.id).credit_video.url,source.url);
  const edition=outilsEditoriaux(()=>P);
  assert.equal(edition.lire_credit_media({media:x.id}).donnees.auteur,source.auteur);
  edition.crediter_media({media:media.id,source:'https://example.org/camera',auteur:'Caméra 2',licence:'CC0'});
  const registre=creditsProjet(P);
  const sans=editionYoutube(P.d,{duree:70},{ids:['M1'],registre});
  assert.equal(sans.sources.length,1);assert.equal(sans.sources[0].auteur,'Caméra 2');
  const D=dir('atelier/rendu');
  const nomIA='final.mp4';
  ecrireJson(path.join(D,'sources.json'),[{...source,video:nomIA},{...sujet,video:'autre.mp4'}]);
  assert.deepEqual(sourcesDuRendu(path.dirname(D),0,nomIA),[source]);
  assert.deepEqual(sourcesDuRendu(path.dirname(D),Date.now()+1000,nomIA),[]);
  const marqueurs=[{t:0,nom:'Départ',chapitre_youtube:true},{t:6,nom:'Note privée'},{t:20,nom:'Le train',chapitre_youtube:true},
    {t:35,nom:'Information privée',chapitre_youtube:'true'},{t:52,nom:'Arrivée',chapitre_youtube:true}].map((x,i)=>({...x,id:'K'+(i+1)}));
  P.appliquer({marqueurs});P.sauver();
  const marques=new Projet(P.racine).d.marqueurs;
  assert.equal(marques.filter(x=>x.chapitre_youtube).length,3);
  const edition_youtube=editionYoutube(P.d,{duree:70},{ids:['M2'],registre,script,sources:[source],marqueurs:marques});
  assert.equal(edition_youtube.chapitres.length,3);
  assert.ok(!JSON.stringify(edition_youtube).includes('privée'));
  const faux={video:nomIA,titre:'Le voyage du matin',description:'En train avant le lever du soleil.',chapitres:edition_youtube.chapitres,sources:[source]};
  ecrireJson(path.join(D,'fiche-youtube.json'),[faux,{...faux,video:'autre.mp4',titre:'Autre vidéo'}]);
  assert.equal(ficheDuRendu(path.dirname(D),Date.now()+1000,nomIA),null);
  const fiche=ficheDuRendu(path.dirname(D),0,nomIA);
  assert.equal(fiche.titre,faux.titre);
  const autreFiche=editionYoutube(P.d,{duree:70},{fiche,script});
  assert.equal(autreFiche.sources.length,2);
  assert.deepEqual(autreFiche.chapitres,edition_youtube.chapitres);
  const autreNom='Marqueurs.mp4',autreMp4=path.join(P.racine,'vidéos',autreNom);
  fs.copyFileSync(chemin,autreMp4);
  ecrireJson(autreMp4.replace(/\.mp4$/,'.json'),{duree:70,largeur:320,hauteur:180,revision:fichierLivre(P,autreNom),edition_youtube:autreFiche,sequence:{id:P.d.sequence}});
  assert.equal(edition_youtube.sources.length,2);
  const rev=fichierLivre(P,nom);
  ecrireJson(chemin.replace(/\.mp4$/,'.json'),{duree:70,largeur:320,hauteur:180,revision:rev,edition_youtube,sequence:{id:P.d.sequence}});
  await assert.rejects(planLocalFilm(P,nom,'autre livraison'),/changé/);
  const mcp=(await import('../lib/publication-porte.mjs')).outilsPublication(()=>P);
  const cibleMcp={video:nom,revision:rev,local:true};
  assert.throws(()=>mcp.preparer_plan_partage({...cibleMcp,refaire:true}),/brouillon/);
  const local=(await mcp.preparer_plan_partage(cibleMcp)).donnees.plan;
  assert.equal((await mcp.preparer_plan_partage(cibleMcp)).donnees.plan.cree_le,local.cree_le);
  assert.equal(local.moteur,'local');assert.equal(local.web,false);
  assert.ok(local.reseaux.youtube.legende.includes('00:20 Le train')&&local.reseaux.youtube.legende.includes(source.url));
  assert.doesNotMatch(local.reseaux.youtube.legende,/privée/);
  await assert.rejects(planLocalFilm(P,nom,rev),/existe déjà/);
  console.log('✓ Chapitres choisis, notes privées exclues, brouillon sans IA, reprise du bon fichier et plan existant préservé.');
  const pub=demandePublication(P,{}, {video:nom,reseaux:['youtube']});
  assert.match(pub.texte,/Vidéo longue/); assert.match(pub.texte,/example.org\/archive/);
  const passages=await selectionPourMontage(P,P.d.medias,3750);
  assert.equal(passages.film.duree_visee_s,3750);
  assert.ok(passages.film.parcours.length);
  console.log('✓ Extrait de 3 s, son, crédit au registre, contrôle de la durée et des sources utilisées par vidéo.');
  const seul=new AbortController();
  const interrompu=mesurerVideo(P,nom,()=>{},seul.signal);
  seul.abort();
  await assert.rejects(interrompu);
  assert.equal(etatAnalyse(P,nom).mesures,null);
  const a=new AbortController(),progres=[];
  const lecture=mesurerVideo(P,nom,()=>{},a.signal);
  const autre=mesurerVideo(P,nom,(i,t)=>progres.push(t));
  a.abort();await assert.rejects(lecture);
  const mesures=await autre;
  assert.ok(progres.at(-1)&&progres.some(x=>x.includes('100 %')));
  assert.equal(mesures.film.planches.length,4);
  const localMcp=mcp.analyser_pour_reseaux(cibleMcp);
  assert.ok(localMcp.donnees.mesures_pretes&&localMcp.donnees.resultat===null);
  assert.equal(mcp.lire_analyse_reseaux(cibleMcp).donnees.mesures.film.parties.length,4);
  const releve=mcp.lire_rapport_publication({...cibleMcp,mesures_seules:true}).texte;
  assert.match(releve,/Mesures du film/);assert.match(releve,/01:10.*partie-01 · 4/);
  assert.doesNotMatch(releve,/https:|Description YouTube|Le train|\.mp4|rétention/);
  assert.throws(()=>mcp.lire_rapport_publication({...cibleMcp,mesures_seules:'non'}),/vrai ou faux/);
  assert.ok(mcp.voir_planche_analyse({...cibleMcp,planche:'partie-01'}).image.data.length>100);
  assert.throws(()=>mcp.analyser_pour_reseaux({...cibleMcp,local:'oui'}),/vrai ou faux/);
  assert.ok(mesures.mouvement.ensemble.paires>=100&&mesures.mouvement.ensemble.ecart>0);
  assert.ok(mesures.film.parties.every(p=>p.variation.paires>0));
  assert.ok(mesures.coupes.instants.some(t=>t>=39&&t<40));
  console.log('✓ Coupes et variation des images, arrêt et maintien des mesures partagées.');
  assert.ok(fichierPlanche(P,nom,'partie-01'));assert.equal(fichierPlanche(P,nom,'../sortie'),null);
  const fiches=dossierPublication(P,nom);
  const donnees={v:3,longue:true,duree:70,video:nom,taille:mesures.taille,modifie_ms:mesures.modifie_ms,cree_le:new Date().toISOString(),web:false,
    veille:lireVeille(),moteur:'claude',modele:'Essai'};
  const axes=AXES_FILM.map(a=>({id:a.id,note:8,constat:'Une ouverture sur le quai.'}));
  ecrireJson(path.join(fiches,'viralite.json'),{...donnees,axes,score:80,verdict:'Le voyage est clair.',reseaux:{youtube:{note:8}},tendances:[],priorites:[],
    moments:[{debut:13,fin:21,constat:'Un arrêt sur le trajet',conseil:'Laisser entendre l’ambiance du quai.'}]});
  assert.equal(etatAnalyse(P,nom).resultat.score,80);
  const y=completerYoutube({titre:'Deux gares',legende:'Une promenade.',hashtags:[],chapitres:[{debut:0,titre:'Matin'},{debut:10,titre:'Train'},{debut:45,titre:'Arrivée'}],
    variantes:[{titre:'Une journée en train',miniature:'Un train sur le viaduc',angle:'Le trajet'}],moment:{},couverture:{},conseils:[]},{duree:70,sources:edition_youtube.sources});
  ecrireJson(path.join(fiches,'partage.json'),{...donnees,reseaux:{youtube:y},strategie:{resume:'Montrer le trajet',ordre:['youtube'],apres:[]},a_eviter:[]});
  const {lireCourbeFilm,pourAnalyse}=await import('../lib/courbe-film.mjs');
  const points=[{temps:0,pourcent:100},{temps:30,pourcent:107},{temps:45,pourcent:65},{temps:68,pourcent:72}];
  const importer=points=>edition.importer_retention({video:nom,revision:rev,duree:70,points});
  importer(points);
  assert.equal(etatAnalyse(P,nom).courbe,undefined);
  const c=etatAnalyse(P,nom,{courbe:true}).courbe;
  assert.equal(c.resume.a_30_s,107);assert.equal(c.resume.baisses[0].variation,-42);
  assert.equal(c.resume.hausses[0].variation,7);
  assert.equal(lireCourbeFilm(P,nom,75),null);
  assert.equal(pourAnalyse(P,nom,70,null),'');
  assert.match(pourAnalyse(P,nom,70,c.cle),/-42/);
  importer(points.filter(p=>p.temps!==30));
  assert.equal(lireCourbeFilm(P,nom,70).resume.a_30_s,null);
  assert.throws(()=>pourAnalyse(P,nom,70,c.cle),/a changé/);
  importer(points);
  console.log('✓ Courbe de la bonne livraison, relectures au-delà de 100 %, aucune interpolation ni transmission par défaut.');
  const avant=etatPlan(P,nom);
  assert.equal(avant.reseaux_possibles.youtube.nom,'YouTube · Vidéo longue');
  assert.ok(avant.credits.length===2&&avant.credits.some(l=>l.includes(source.url)));
  const retouche=enregistrerPlan(P,nom,{youtube:{legende:'Mon texte.\n\n00:00 A\n00:10 B\n00:45 C',sources:[]}});
  assert.equal(retouche.reseaux.youtube.sources.length,2);
  assert.equal(retouche.reseaux.youtube.chapitres.length,3);
  assert.throws(()=>enregistrerPlan(P,nom,{youtube:{legende:'Autre version'}},{revision:'ancien MP4'}),/a changé/);
  assert.throws(()=>enregistrerPlan(P,nom,{youtube:{legende:'Autre version'}},{cree_le:'ancienne version'}),/a changé/);
  const rendu=textesDuPlan(P,nom,['youtube']).youtube.legende;
  assert.ok(rendu.includes(source.url)&&rendu.includes(sujet.url));
  assert.match(rapportPublication(P,nom),/00:13/);
  assert.throws(()=>enregistrerPlan(P,nom,{youtube:{legende:'a'.repeat(5001)}}));
  assert.equal(textesDuPlan(P,nom,['youtube']).youtube.legende,rendu);
  console.log('✓ Analyse du MP4, plan de partage, retouches et aucune perte des crédits.');
  return {P,nom};
}


async function renduNatif(P){
  const moteur=fs.realpathSync(env.DERUSH_ESSAI_MOTEUR);
  const lien=path.join(dir('support/moteurs'),'rendu');
  fs.symlinkSync(moteur,lien,'junction');
  try{
    const {creerVideo,etatRendu}=await import('../lib/rendu.mjs');
    assert.ok(etatRendu().ok,'Donne une copie du moteur à jour à DERUSH_ESSAI_MOTEUR.');
    const d=structuredClone(P.d);
    d.montage=[P.nettoyerItem({id:'P1',type:'plan',media:'M2',entree:0,sortie:3,son:{actif:true}})];
    const exporte=await creerVideo(P,{donnees:d,plateforme:'youtube'});
    const carte=lireJson(exporte.video.replace(/\.mp4$/i,'.json'));
    assert.equal(carte.revision,fichierLivre(P,exporte.nom));
    assert.ok(carte.edition_youtube.longue);
    assert.deepEqual(carte.edition_youtube.sources.map(s=>s.url).sort(),[source.url,sujet.url].sort());
    assert.equal(carte.passages[0].media,'M2');
    assert.ok(Math.abs(carte.duree-3)<.1);
    const n=await mesurerVideo(P,exporte.nom);
    assert.ok(n.longue&&n.son.lufs>-60&&n.film.planches.length===4);
    if(env.DERUSH_ESSAI_CAPTURES){
      fs.mkdirSync(env.DERUSH_ESSAI_CAPTURES,{recursive:true});
      await ffmpeg(['-y','-ss','1','-i',exporte.video,'-frames:v','1',path.join(env.DERUSH_ESSAI_CAPTURES,'longue-natif.png')]);
    }
    await habillageNatif(P,creerVideo);
    console.log('✓ Export natif avec son et extrait crédité, deux sources dans la fiche du rendu et analyse du fichier final.');
  }finally{
    fs.unlinkSync(lien);
  }
}

async function habillageNatif(P,creerVideo) {
  const {donneesComparaison,donneesScore,LOOKS}=await import('../public/moteur.js');
  const tableau={texte:'Manche 2',nom_a:'Kiwi',points_a:'2',nom_b:'Litchi',points_b:'1',nom_c:'Mangue',points_c:'0'};
  assert.deepEqual(donneesScore(tableau).map(x=>x.points),['2','1','0']);
  assert.equal(donneesScore({...tableau,nom_d:'Au bord de la mer',points_d:'19'}).length,4);
  for(const a of ['-2','neuf','2e4','1,2.4','9.0','',1000])assert.equal(donneesScore({...tableau,points_b:a}),null);
  assert.deepEqual(donneesComparaison({valeur_a:'1 250,5',valeur_b:'2501',unite:'m'}).map(x=>x.part),[.5,1]);
  assert.deepEqual(donneesComparaison({valeur_a:'0',valeur_b:'0'}).map(x=>x.part),[0,0]);
  for(const a of ['-2','neuf','2e4','1,2.4',''])assert.equal(donneesComparaison({valeur_a:a,valeur_b:'12'}),null);
  const d=structuredClone(P.d);
  d.montage=[P.nettoyerItem({id:'P1',type:'plan',media:'M1',entree:0,sortie:19,son:{actif:true}})];
  d.style={look:'reportage',...LOOKS.reportage.style};
  d.indications=[
    {id:'I1',modele:'chapitre-film',debut:0,fin:3.5,reglages:{etiquette:'Chapitre 01',texte:'Le premier train',sous_titre:'Kyoto, 5 h 20'}},
    {id:'I2',modele:'mention-film',debut:3.5,fin:7,reglages:{texte:'Bureau des archives',sous_titre:'La gare en 1972',url:'https://example.org/archives'}},
    {id:'I3',modele:'comparaison-film',debut:7,fin:12,reglages:{texte:'Temps de trajet',unite:'min',nom_a:'Train',nom_b:'Bus',valeur_a:'12,5',valeur_b:'25',auteur:'Données simulées',url:'https://example.org/trajets'}},
    {id:'I4',modele:'mention-film',debut:20,fin:22,reglages:{texte:'Hors du film',sous_titre:'Autre trajet',url:'https://example.org/exclu'}},
    {id:'I5',modele:'indice-film',debut:12,fin:15.5,reglages:{texte:'Écoutez le deuxième déclic.',repere:'indice',etiquette:'Indice de Miso'}},
    {id:'I6',modele:'score-film',debut:15.5,fin:19,reglages:tableau},
  ];
  const faire=()=>creerVideo(P,{donnees:d,plateforme:'youtube',suffixe:'-titres'});
  d.indications[2].reglages.valeur_a='?';
  await assert.rejects(faire,/deux nombres/);
  d.indications[2].reglages.valeur_a='12,5';
  d.indications[1].reglages.url='file:///prive';
  await assert.rejects(faire,/lien HTTPS/);
  d.indications[1].reglages.url='https://example.org/archives';
  tableau.points_a='';
  await assert.rejects(faire,/noms et leurs points/);
  tableau.points_a='2';
  d.indications[4].reglages.texte=' ';
  await assert.rejects(faire,/un indice/);
  d.indications[4].reglages.texte='Écoutez le deuxième déclic.';
  const rendu=await faire();
  const urls=rendu.edition_youtube.sources.map(s=>s.url);
  assert.deepEqual(rendu.edition_youtube.cartons.map(x=>x.role),['indice','score']);
  assert.ok(urls.includes('https://example.org/trajets')&&urls.includes('https://example.org/archives')&&!urls.includes('https://example.org/exclu'));
  assert.ok(Math.abs(rendu.duree-19)<.1);
  if(env.DERUSH_ESSAI_CAPTURES) {
    for(const [nom,t] of [['chapitre',2],['mention',5],['comparaison',10],['indice',14],['score',17]])await ffmpeg(['-y','-ss',String(t),'-i',rendu.video,'-frames:v','1',path.join(env.DERUSH_ESSAI_CAPTURES,'longue-'+nom+'.png')]);
  }
  console.log('✓ Cinq titres animés dans un MP4, chiffres à échelle commune, indice et score vérifiés, source hors champ écartée.');
}
async function interfaceFilm(P,nom){
  const cle=randomBytes(24).toString('hex');
  ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
  const plans=[];
  serveur.on('request',(req,res)=>{
    if(req.url?.split('?')[0]==='/api/publication/plan'&&req.method==='POST')res.once('finish',()=>plans.push(res.statusCode));
  });
  const url='http://127.0.0.1:'+serveur.address().port+'/?c='+cle;
  const sortie=env.DERUSH_ESSAI_CAPTURES;
  if(sortie)fs.mkdirSync(sortie,{recursive:true});
  const capture=nom=>sortie?{capture:path.join(sortie,nom+'.png')}:{attendre:10};
  const clic=s=>({clic:s}),test=jusqua=>({jusqua,max:6000});
  const q=s=>'document.querySelector('+JSON.stringify(s)+')',voir=s=>test('!!'+q(s));
  const remplir=(s,v)=>({js:`(()=>{const el=${q(s)};if(!el)return;el.value=${JSON.stringify(v)};for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}));})()`});
  const etapes=[
    voir('#ecran-montage:not(.cache)'),{attendre:700},
    {js:`derush.publication('Marqueurs.mp4','partage')`},voir('[data-pa="plan-local"]'),test(`${q('[data-pa="video"]')}?.value==='Marqueurs.mp4'`),// Le bouton arrive du bas. Mesurer sa position une fois le défilement terminé.
    {js:`${q('[data-pa="plan-local"]')}.scrollIntoView({block:'center',behavior:'instant'})`},
    test(`(()=>{const b=${q('[data-pa="plan-local"]')},r=b.getBoundingClientRect();return b.closest('.pa-vide').getAnimations().every(x=>x.playState==='finished')&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b})()`),
    clic('[data-pa="plan-local"]'),
    test(`${q('[data-champ="titre"]')}?.value==='Le voyage du matin'`),
    test(`${q('[data-champ="legende"]')}?.value.includes('00:52 Arrivée')&&${q('[data-champ="legende"]')}?.value.includes('https://example.org/ville')`),
    capture('longue-locale'),clic('.pa-onglets [data-onglet="analyse"]'),voir('[data-pa="mesurer-film"]'),
    clic('[data-pa="mesurer-film"]'),voir('[data-pa="copier-mesures"]'),
    {js:`Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.releveFilm=t;}}})`},
    clic('[data-pa="copier-mesures"]'),test('window.releveFilm?.includes("partie-01 · 4")&&!window.releveFilm.includes("Le voyage du matin")'),
    test('document.querySelectorAll(".pa-barres button").length===4'),clic('.pa-barres button:nth-child(3)'),
    test('Math.abs(document.querySelector("#pa-lecteur").currentTime-35)<.2&&!!document.querySelector(".pa-barres button:nth-child(3)[aria-current]")'),
    clic('.pa-cadence-tete button:nth-child(2)'),test('document.querySelector(".pa-intervalle").textContent.includes("sur 255")'),
    clic('.pa-cadence-tete button:nth-child(3)'),test('document.querySelector(".pa-intervalle").textContent.includes("% du temps")'),capture('longue-rythme'),
    voir('.pa-comparer-film summary'),clic('.pa-comparer-film summary'),
    test('document.querySelectorAll(".pa-table-film tbody tr").length===9'),
    {js:`${q('.pa-comparer-film')}.scrollIntoView({block:'start',behavior:'instant'})`},
    clic('.pa-table-film tr td:nth-child(3) button'),test('Math.abs(document.querySelector("#pa-lecteur").currentTime-17.5)<.2'),
    {attendre:350},capture('longue-comparer'),clic('[data-pa="fermer"]'),{attendre:250},
    {js:`derush.publication(${JSON.stringify(nom)},'analyse')`},voir('.pa-parcours'),{js:'document.querySelector("#pa-contenu").style.scrollBehavior="auto"'},capture('longue-analyse'),
    clic('.pa-temps-film [data-pa="voir-couverture"]'),test('Math.abs(document.querySelector("#pa-lecteur").currentTime-13)<.1'),
    clic('.pa-explorer summary'),test('document.querySelector(".pa-images-film img")?.naturalWidth>0'),capture('longue-planches'),
    clic('.pa-audience summary'),test('!!document.querySelector(".pa-audience details[open]")&&!!document.querySelector(".pa-audience svg")&&!document.querySelector("[data-pa-courbe]").checked'),
    clic('.pa-audience [data-pa="voir-couverture"]'),test('Math.abs(document.querySelector("#pa-lecteur").currentTime-27)<.1'),capture('longue-audience'),
    clic('.pa-onglets [data-onglet="partage"]'),voir('.pa-variantes-film'),clic('[data-pa="titre-film"]'),
    test(`${q('[data-champ="titre"]')}?.value==='Une journée en train'`),{attendre:800},capture('longue-partage'),
    remplir('[data-champ="legende"]','Balade.\n\n00:00 Départ\n00:10 Quai\n00:40 Arrivée'),
    test(`${q('[data-champ="legende"]')}?.value.includes(${JSON.stringify(source.url)})`),
    clic('[data-pa="fermer"]'),{attendre:300},
    clic('#outils-editeur summary'),clic('#b-realisation'),voir('[data-onglet="longue"]'),clic('[data-onglet="longue"]'),
    voir('[data-conducteur]'),test(`${q('[data-total]')}?.textContent==='1:02:30'`),capture('longue-script'),
    remplir('[data-vl="promesse"]','Pourquoi deux arrêts si proches ?'),test(`${q('[data-vl-etat]')}?.textContent==='Modifié'`),
    clic('.vl-options summary'),remplir('[data-vl="action"]','commentaire'),clic('[data-real="phrase-film"]'),
    test(`${q('[data-vl="invitation"]')}?.value.includes('chemin')`),remplir('[data-voix-action]','4'),clic('[data-real="inserer-invitation"]'),
    test(`${q('[data-chap="4"] [data-vl="voix"]')}?.value.includes('chemin')`),capture('longue-invitation'),
    clic('[data-real="sauver-film"]'),test(`${q('[data-vl-etat]')}?.textContent==='Enregistré'`),
    clic('[data-vue="sources"]'),voir('[data-real="revoir-0"]'),capture('longue-sources'),
    clic('[data-real="revoir-0"]'),test(`${q('[data-dernier-extrait] video')}?.readyState>0`),capture('longue-revoir'),
    clic('[data-vue="veille"]'),voir('[data-sujet]'),capture('longue-veille'),
    clic('.vl-etude>summary'),voir('.vl-etude .vl-exemple a'),
    test(`${q('.vl-etude .vl-exemple a')}?.href.endsWith('zTHXWPeJnNA')`),capture('longue-etude'),
    clic('.vl-etude [data-piste] summary'),remplir('.vl-etude [data-piste] textarea','Une carte avant le premier arrêt.'),
    remplir('.vl-etude [data-piste] select','1'),clic('.vl-etude [data-piste] button'),
    test(`${q('[data-chap="1"] [data-vl="image"]')}?.value.includes('Une carte avant')`),
    clic('[data-real="sauver-film"]'),test(`${q('[data-vl-etat]')}?.textContent==='Enregistré'`),
    clic('[data-vue="veille"]'),voir('[data-sujet]'),
    ...(conseiller?[clic('[data-piste="0"] summary'),remplir('[data-piste="0"] textarea','Relier les gares sur la carte.'),
      clic('[data-real="piste-0"]'),test(`${q('[data-chap="0"] [data-vl="image"]')}?.value.includes('Relier les gares')`),
      clic('[data-real="sauver-film"]'),test(`${q('[data-vl-etat]')}?.textContent==='Enregistré'`)]:[]),
    clic('[data-fin]'),{attendre:200},clic('#b-biblio'),voir('[data-b="nouveau"]'),clic('[data-b="nouveau"]'),
    voir('#np-modes'),clic('#np-modes [data-mode="longue"]'),voir('#np-longue:not(.cache)'),
    remplir('#np-titre','Les trains du monde'),remplir('#np-genre-long','documentaire'),remplir('#np-duree-longue','45 min'),
    {attendre:350},capture('longue-nouveau'),clic('[data-f="creer"]'),voir('[data-conducteur]'),
    test(`${q('[data-vl="genre"]')}?.value==='documentaire'&&${q('[data-total]')}?.textContent==='45:00'`),
    remplir('[data-vl="titre"]','À qui est ce bruit ?'),remplir('[data-vl="genre"]','feat'),voir('[data-manches]'),
    remplir('[data-plateau="invites"]','Lina et Samir contre Noé et Camille'),
    remplir('[data-plateau="regle"]','Retrouver un objet au seul bruit qu’il fait.'),
    remplir('[data-plateau="regard"]','complice'),remplir('[data-manches]','3'),clic('[data-real="manches-film"]'),
    voir('[data-real="garder-proposition"]'),clic('[data-real="garder-proposition"]'),
    test('document.querySelectorAll(".vl-manche").length===3'),
    {js:'document.querySelector(".real-page").scrollTop=0'},{attendre:250},capture('longue-feat'),
    clic('[data-chap="1"] summary'),remplir('[data-chap="1"] [data-manche="indice"]','Un double déclic, puis un souffle.'),
    remplir('[data-chap="1"] [data-manche="choix"]','Laisser chaque duo donner son choix.'),
    remplir('[data-chap="1"] [data-manche="verdict"]','Montrer le clapet du boîtier.'),
    remplir('[data-chap="1"] [data-manche="reaction"]','Garder les deux regards dans le même cadre.'),
    {js:'document.querySelector(".vl-manche").scrollIntoView({block:"center",behavior:"instant"})'},{attendre:250},capture('longue-manche'),
    clic('[data-real="sauver-film"]'),test(`${q('[data-vl-etat]')}?.textContent==='Enregistré'`),
    clic('[data-copie-film] summary'),clic('[data-real="exporter-film"]'),voir('[data-real="montrer-film"]'),
    {js:`(()=>{const t=new DataTransfer(),el=document.querySelector('[data-fichier-film]');
      t.items.add(new File([JSON.stringify({format:'derush-conducteur-1',script:{genre:'feat',titre:'Autre épisode',
      parties:[{titre:'Sons',duree:95,jeu:{verdict:'<img src=x> Le train'}}]}})],'Script.json',{type:'application/json'}));
      el.files=t.files;el.dispatchEvent(new Event('change'));})()`},
    voir('[data-real="laisser-proposition"]'),test(`${q('[data-proposition]')}?.textContent.includes('<img src=x> Le train')&&!${q('[data-proposition] img')}`),
    clic('[data-real="laisser-proposition"]'),test(`${q('[data-vl-etat]')}?.textContent==='Enregistré'&&${q('[data-vl="titre"]')}?.value==='À qui est ce bruit ?'`),
    clic('[data-vue="veille"]'),clic('.vl-etude>summary'),test('document.querySelectorAll(".vl-etude .vl-exemple a").length===3'),
    test(`${q('.vl-etude .vl-exemple a')}?.href.endsWith('&t=1038s')`),capture('longue-exemples'),
    clic('[data-fin]'),{attendre:350},
    {js:`if(!document.querySelector('.avec-claude'))document.querySelector('#b-claude').click()`},
    voir('button.ia-choix'),{attendre:400},clic('button.ia-choix'),
    voir('.choix-monteur [data-moteur="codex"]'),{attendre:320},clic('.choix-monteur [data-moteur="codex"]'),
    voir('.choix-monteur [data-persistant="240"]'),
    test(`${q('[data-persistant="0"]')}?.getAttribute('aria-pressed')==='true'`),
    clic('[data-persistant="240"]'),test(`${q('[data-persistant="240"]')}?.getAttribute('aria-pressed')==='true'`),
    {attendre:350},capture('longue-persistant'),clic('.choix-monteur [data-fermer]'),
    test(`${q('.cl-limite')}?.textContent.includes('4 h')`),
    {js:`derush.projet()?.mode==='longue'&&derush.projet().sortie.preset==='horizontal'&&derush.projet().style.look==='reportage'`,dire:'Terminé'}
  ];
  const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(etapes));
  const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',url,fichier,'1280','840'],
    {env:{...envChrome,TMPDIR:env.TMPDIR,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:racine,windowsHide:true,timeout:140000});
  assert.deepEqual(plans,[200],'Le clic doit préparer une seule fiche locale. Réponses du serveur '+JSON.stringify(plans)+' · '+stdout);
  assert.doesNotMatch(stdout,/jamais vrai|introuvable|ERREURS DE LA PAGE/);
  assert.match(stdout,/Terminé : true/);
  const emission=contexteFilm(ctx.P).script;
  assert.equal(emission.plateau.regard,'complice');
  assert.equal(emission.parties[1].jeu.verdict,'Montrer le clapet du boîtier.');
  assert.equal(emission.duree_s,2700);
  assert.equal(contexteFilm(P).script.promesse,'Pourquoi deux arrêts si proches ?');
  assert.match(contexteFilm(P).script.parties[4].voix,/chemin/);
  assert.match(contexteFilm(P).script.parties[1].image,/Une carte avant/);
  if(conseiller)assert.match(contexteFilm(P).script.parties[0].image,/Relier les gares/);
  const y=textesDuPlan(P,nom,['youtube']).youtube;
  assert.equal(y.titre,'Une journée en train');
  assert.ok(y.legende.includes('Balade.')&&y.legende.includes(sujet.url)&&y.legende.includes(source.url));
  console.log('✓ Chrome, du conducteur aux planches, extraits crédités, description et nouveau documentaire.');
}
try{
  changerReglages({tuto_vu:true,accueil_vu:true});
  await unites();
  await nombreuxPlans();
  await nombreuxRushes();
  if(process.argv.includes('--deux-heures'))await deuxHeures();
  const {P,nom}=await film();
  if(env.DERUSH_ESSAI_MOTEUR)await renduNatif(P);
  if(process.argv.includes('--interface'))await interfaceFilm(P,nom);
}finally{
  serveur?.close();serveur?.closeAllConnections();
  await file.vide();
  await effacer(T);
}
