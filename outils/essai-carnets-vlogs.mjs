// « --ia » utilise les moteurs et le compte configurés avec deux mires créées pour cet essai.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as attendre} from 'node:timers/promises';
const choixIA=process.argv.find(a=>a==='--ia'||a.startsWith('--ia='));
const moteurReel=choixIA?.split('=')[1]||'claude',reel=!!choixIA;
if(reel&&!['claude','codex','gemini'].includes(moteurReel))throw Error('Choisis --ia=claude, --ia=codex ou --ia=gemini.');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-essai-vlogs-'));
process.env.DERUSH_BIBLIOTHEQUE=path.join(d,'bibliotheque');
if(!reel)process.env.DERUSH_SUPPORT=path.join(d,'support');
// sans « --ia », aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient
// essayées (AGENTS.md, « Les fausses commandes des essais »)
if(!reel)Object.assign(process.env,{DERUSH_CLAUDE:'sans-claude-pendant-l-essai',DERUSH_CODEX:'sans-codex-pendant-l-essai',DERUSH_AGY:'sans-agy-pendant-l-essai'});
const {ffmpeg}=await import('../lib/outils.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {creerCarnetsVlogs}=await import('../lib/vlogs.mjs');
const {revueReseaux}=await import('../lib/vlogs-montage.mjs');
const {plansVerifies,selectionnerPassages}=await import('../lib/vlogs-redaction.mjs');
const {estUnRush,ffmpegDuCarnet,empreinteVlog,signatureTournage}=await import('../lib/vlogs-reperage.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const {Projet}=await import('../lib/projet.mjs');
const repertoire=path.join(d,'tournage'),sous=path.join(repertoire,'suite');
fs.mkdirSync(sous,{recursive:true});
const a=path.join(repertoire,'matin.mp4'),b=path.join(sous,'soir.mp4');
const meta=['-metadata','com.apple.quicktime.creationdate=2026-11-04T08:30:00+09:00','-metadata','com.apple.quicktime.location.ISO6709=+34.84+135.47/','-movflags','use_metadata_tags'];
await ffmpeg(['-y','-f','lavfi','-i','testsrc2=size=480x270:rate=15:duration=2','-f','lavfi','-i','sine=frequency=880:duration=2','-c:v','libx264','-c:a','aac',...meta,a]);
await ffmpeg(['-y','-f','lavfi','-i','color=blue:size=180x320:rate=15:duration=2','-c:v','libx264','-metadata','creation_time=2026-11-04T01:20:00Z',b]);
// À côté des rushs, ce qu’une caméra ou un ordinateur y laisse : la copie basse définition d’une GoPro, une image animée,
// un fichier de code. Rien de cela n’est un rush. Un vrai flux MPEG en « .ts », lui, en est un.
const fauxRushs=[path.join(repertoire,'GL010001.LRV'),path.join(repertoire,'boucle.gif'),path.join(sous,'reglages.ts')];
fs.copyFileSync(a,fauxRushs[0]);fs.writeFileSync(fauxRushs[1],'GIF89a');fs.writeFileSync(fauxRushs[2],'export const reglages={};\n');
const fluxMpeg=path.join(d,'camescope.ts'),paquets=Buffer.alloc(564);
for(const position of [0,188,376])paquets[position]=0x47;
fs.writeFileSync(fluxMpeg,paquets);
assert.deepEqual(await Promise.all([a,fluxMpeg,...fauxRushs].map(f=>estUnRush(f))),[true,true,false,false,false]);
const racine=path.join(d,'carnets');let lancement=0,date=new Date(2026,11,3,14,30);
const etats=new Map();
const factice=({reperes,reponses,retouche})=>Promise.resolve({auteur:'Conseiller d’essai',questions:['Quelle découverte faut-il raconter ?'],
  idees:[{titre:retouche?'Version corrigée':Object.values(reponses)[0]||'Du matin au soir',angle:'Le fil de la journée',plans:reperes.map(r=>({...r, a:Math.min(r.de+(retouche?1:1.75),r.a)}))},
    {titre:'Le deuxième moment',angle:'Un plan court',plans:[reperes.at(-1)]}]});
const service={etatAnalyse(P,video){return etats.get(video)??{etat:'rien',axes:[]};},
  lancerAnalyse(P,video){lancement++;etats.set(video,{etat:'fini',axes:[],resultat:{score:82,verdict:'Lisible',priorites:[],axes:[],moteur:'claude'}});}};
const options={racine,maintenant:()=>new Date(date),...(!reel?{rediger:factice,revue:(P,a,l)=>revueReseaux(P,a,l,service)}:{})};

// ——— Les issues du carnet ———
// Chaque défaut corrigé a son essai. Le repérage, la rédaction, le rendu et la note y sont factices : seule la logique
// du carnet tourne, sans FFmpeg ni IA, et chaque panne se déclenche à la demande.
const NOTE_FINIE={etat:'fini',axes:[],resultat:{score:82,verdict:'Lisible',priorites:[],axes:[],moteur:'claude'}};
const HEURES={'a1.mp4':['2026-11-03','08:30'],'a2.mp4':['2026-11-03','10:00'],'b1.mp4':['2026-11-04','09:15']};
/** Un dossier de trois faux rushs sur deux journées, et les réglages du carnet qui le lira. */
function tournageFactice(nom) {
  const source=path.join(d,nom);fs.mkdirSync(source);
  for(const rush of Object.keys(HEURES))fs.writeFileSync(path.join(source,rush),'rush '+rush);
  return {source,espace:'neutre',ia:'auto',double:false,format:'horizontal'};
}
/**
 * Les carnets d’un essai : `pannes` règle ce qui tombe en panne, `vu` garde ce que les factices ont reçu.
 * Chaque essai a son dossier de carnets, pour qu’un redémarrage n’y réveille que les siens.
 */
function atelierFactice(nom) {
  const pannes={ia:false,rendu:false,note:null,montageLent:false,rushsAbimes:[]};
  const vu={appelsIA:0,demandes:[],rendus:[],analyses:0},notes=new Map();
  const atelier={pannes,vu,notes,date:new Date(2026,11,3,14,30)};
  async function reperer({base,exclure}) {
    const clips=fs.readdirSync(base).filter(n=>HEURES[n]).sort().map(rel=>{
      const st=fs.statSync(path.join(base,rel)),[jour,heure]=HEURES[rel],local=jour+'T'+heure+':00';
      return {id:empreinteVlog([rel,st.size,st.mtimeMs]),rel,nom:rel,dossier:'.',taille:st.size,modifie:st.mtimeMs,duree:20,resume:'',
        date:{jour,local,heure:true,source:'prise',sur:'prise',fuseau:'+01:00',gps:'48.85,2.35',instant:Date.parse(local+'Z')}};
    });
    return {clips,erreurs:[...pannes.rushsAbimes],modeles:[],total:clips.length,signature:await signatureTournage(base,exclure,()=>false)};
  }
  async function rediger(demande) {
    vu.appelsIA++;vu.demandes.push(demande);
    if(pannes.ia)throw Error(typeof pannes.ia==='string'?pannes.ia:'Le service ne répond pas.');
    const {reperes,jour,retouche}=demande,numero=vu.appelsIA;
    const plan=(repere,secondes=3)=>({id:repere.id,rush:repere.rush,de:repere.de,a:Math.min(repere.a,repere.de+secondes)});
    return {auteur:'Conseiller d’essai',questions:['Quelle scène compte ?'],idees:[
      {titre:'Récit '+jour+' A'+numero,angle:'Le début',plans:retouche?[plan(reperes[1],1)]:[plan(reperes[0]),plan(reperes[1])]},
      {titre:'Récit '+jour+' B'+numero,angle:'La fin',plans:[plan(reperes.at(-1))]}]};
  }
  async function rendre(P,plans,{nom,signal}) {
    const videos=path.join(P.racine,'vidéos');
    // « deja » : le MP4 de ce nom était là avant le rendu. Le vrai rendu le livrerait tel quel, sans monter les plans.
    vu.rendus.push({nom,plans:plans.length,deja:fs.existsSync(path.join(videos,nom))});
    // Un montage lent ne finit que si on l’arrête, comme un long encodage que la personne interrompt.
    if(pannes.montageLent)await new Promise((_,ko)=>{signal.throwIfAborted();signal.addEventListener('abort',()=>ko(signal.reason),{once:true});});
    if(pannes.rendu)throw Error('ffmpeg a échoué (code 1) : Invalid data found when processing input');
    fs.mkdirSync(videos,{recursive:true});
    fs.writeFileSync(path.join(videos,nom),'film '+nom);
    // La personne arrête à l’instant où le rendu finit : le MP4 est écrit, sa version n’est jamais livrée.
    if(pannes.arretApresRendu){pannes.arretApresRendu=false;atelier.c.agir(atelier.c.liste()[0].id,'arreter');}
    return fichierLivre(P,nom);
  }
  // pannes.note : « absente » quand aucune IA ne répond, « lente » quand l’analyse reste en cours.
  const notation={etatAnalyse:(P,video)=>notes.get(video)??{etat:'rien',axes:[]},
    lancerAnalyse(P,video){vu.analyses++;if(pannes.note!=='absente')notes.set(video,pannes.note==='lente'?{etat:'ia',axes:[]}:NOTE_FINIE);}};
  const reglages={racine:path.join(d,'carnets-'+nom),maintenant:()=>new Date(atelier.date),reperer,rediger,rendre,
    revue:(P,a,l)=>revueReseaux(P,a,l,notation)};
  atelier.racine=reglages.racine;
  atelier.c=creerCarnetsVlogs(reglages);
  atelier.redemarrer=()=>{atelier.c.fermer();atelier.c=creerCarnetsVlogs(reglages);};
  return atelier;
}
/**
 * Ouvre un carnet sur un tournage factice, lance l’essai avec ses gestes, et referme les carnets quoi qu’il arrive
 * (un montage factice resté en attente serait coupé).
 */
async function avecCarnet(nom,essai,espace='neutre') {
  const atelier=atelierFactice(nom),tournage=tournageFactice('Tournage '+nom);
  try {
    const {id}=atelier.c.creer({...tournage,espace});
    // Les gestes lisent atelier.c à chaque appel : après un redémarrage, ils parlent aux nouveaux carnets.
    const fini=()=>atelier.c.attendre(id), vue=()=>atelier.c.vue(id);
    const agir=(geste,a)=>atelier.c.agir(id,geste,a);
    const carte=i=>vue().idees.find(x=>x.id===i.id);
    const version=i=>({idee:i.id,revision:carte(i).version.revision});
    const mp4=i=>atelier.c.fichier(id,version(i)).chemin;
    const monter=async i=>{agir('retenir',{idee:i.id});agir('monter',{idee:i.id});await fini();};
    const passage=async()=>{atelier.c.verifierHorloge();await fini();};
    await fini();
    await essai({atelier,pannes:atelier.pannes,vu:atelier.vu,notes:atelier.notes,id,tournage,fini,vue,agir,carte,version,mp4,monter,passage});
  } finally { atelier.c.fermer(); }
}
async function essaiMp4Deplace() {
  await avecCarnet('mp4',async({atelier,agir,carte,version,mp4,monter,passage,fini,vue})=>{
    const [x,y,z]=vue().idees;
    // Deux vidéos livrées (x à la main, y par la cadence) ; z attend son tour dans la file.
    await monter(x);
    agir('retenir',{idee:y.id});agir('cadence',{active:true,heure:'09:00'});await passage();
    assert.equal(carte(y).etat,'livree');
    agir('retenir',{idee:z.id});
    const mp4X=mp4(x),sorti=path.join(d,'sorti-du-projet.mp4');
    // Le lendemain, Dérush redémarre : la personne a sorti le MP4 de y du projet pour le publier.
    fs.renameSync(mp4(y),path.join(d,'publie.mp4'));
    atelier.date=new Date(2026,11,4,14,30);atelier.redemarrer();await passage();
    assert.equal(carte(z).etat,'livree','Une vidéo déplacée ne doit pas arrêter la file quotidienne.');
    assert.equal(carte(y).libelle,'Vidéo introuvable');assert.equal(carte(y).version.absente,true);
    assert.match(carte(y).erreur,/déplacé ou supprimé/);
    assert.throws(()=>agir('note',version(y)),/MP4 de cette version/);
    // Première issue : la remonter, dans une nouvelle version.
    agir('monter',{idee:y.id});await fini();
    assert.equal(carte(y).etat,'livree');assert.equal(carte(y).version.numero,2);assert.equal(carte(y).version.absente,false);
    // Seconde issue : l’écarter. Remise dans les vidéos, elle retrouve sa revue dès que son MP4 revient.
    fs.renameSync(mp4X,sorti);
    agir('ecarter',{idee:x.id});assert.equal(carte(x).etat,'ecartee');
    agir('reouvrir',{idee:x.id});assert.equal(carte(x).etat,'livree','Une idée qui a une vidéo ne redevient pas une proposition.');
    fs.renameSync(sorti,mp4X);await passage();
    assert.equal(carte(x).libelle,'À revoir');assert.equal(agir('note',version(x)).etat,'fini');
  });
}
async function essaiSansNote() {
  await avecCarnet('note',async({pannes,agir,carte,version,mp4,monter,vue})=>{
    const [x]=vue().idees;
    pannes.note='absente';await monter(x);
    assert.equal(agir('note',version(x)).etat,'rien');
    assert.ok(fs.existsSync(mp4(x)),'Le MP4 se télécharge sans attendre de note.');
    assert.throws(()=>agir('valider',version(x)),/pas encore de note/);
    agir('valider',{...version(x),sans_note:true});
    assert.equal(carte(x).etat,'validee');assert.equal(carte(x).version.validee,true);
  });
}
async function essaiIdeesGardees() {
  await avecCarnet('idees',async({atelier,pannes,vu,agir,fini,vue})=>{
    const identifiants=()=>vue().idees.map(i=>i.id).join();
    const relire=async()=>{agir('actualiser');await fini();};
    const reproposer=async()=>{agir('proposer',{jour:'2026-11-03'});await fini();};
    const ecrites=identifiants(),appels=vu.appelsIA;
    assert.equal(appels,2,'Une rédaction par journée.');
    // Un seul rush abîmé dans le dossier : les journées déjà écrites ne sont pas réécrites à chaque lecture.
    pannes.rushsAbimes=[{nom:'abime.mp4',raison:'Aucune durée de vidéo lisible.'}];
    await relire();await relire();
    assert.equal(vu.appelsIA,appels);assert.equal(identifiants(),ecrites);assert.equal(vue().erreurs.length,1);
    // « Reproposer » pendant une panne de l’IA garde ses propositions, et le dit.
    pannes.ia=true;await reproposer();
    assert.equal(identifiants(),ecrites);assert.match(vue().avertissement,/propositions actuelles sont gardées/);
    // L’IA revenue, « Reproposer » remplace les propositions en attente de cette journée.
    pannes.ia=false;await reproposer();
    assert.notEqual(identifiants(),ecrites);assert.equal(vue().avertissement,null);
    // Un carnet né pendant la panne reçoit des ébauches dans l’ordre du tournage ; l’IA les réécrit à son retour.
    pannes.ia=true;
    const second=atelier.c.creer(tournageFactice('Tournage en panne')).id,auteurs=()=>atelier.c.vue(second).idees.map(i=>i.auteur);
    await atelier.c.attendre(second);
    assert.ok(auteurs().length && auteurs().every(auteur=>auteur==='Chronologie'));
    assert.match(atelier.c.vue(second).avertissement,/Rédaction IA indisponible/);
    pannes.ia=false;atelier.c.agir(second,'actualiser');await atelier.c.attendre(second);
    assert.ok(auteurs().every(auteur=>auteur==='Conseiller d’essai'));
  });
}
async function essaiRetouche() {
  await avecCarnet('retouche',async({pannes,vu,agir,carte,version,monter,fini,vue})=>{
    const [x]=vue().idees,appels=vu.appelsIA;
    await monter(x);
    // Sans demande de la personne, le montage suit les plans de la carte : l’IA n’est pas rappelée.
    assert.equal(vu.appelsIA,appels);assert.equal(vu.rendus.at(-1).plans,x.plans);
    agir('retoucher',{...version(x),texte:'Enlève le premier plan.'});await fini();
    const demande=vu.demandes.at(-1);
    assert.equal(demande.retouche,'Enlève le premier plan.');
    assert.equal(demande.actuel.titre,x.titre);assert.equal(demande.actuel.plans.length,x.plans,'La retouche part du montage actuel.');
    assert.equal(carte(x).version.numero,2);assert.equal(carte(x).plans,1);
    // Une retouche ratée garde la version livrée. Écartée puis remise, l’idée garde sa vidéo, même après « Reproposer ».
    pannes.ia=true;agir('retoucher',{...version(x),texte:'Encore plus court.'});await fini();pannes.ia=false;
    assert.equal(carte(x).etat,'erreur');assert.equal(carte(x).version.numero,2);
    agir('ecarter',{idee:x.id});agir('reouvrir',{idee:x.id});
    assert.equal(carte(x).etat,'livree');
    agir('proposer',{jour:x.jour});await fini();
    assert.equal(carte(x)?.version.numero,2,'Une idée livrée ne disparaît pas avec les propositions en attente.');
  });
}
async function essaiCarnetRecree() {
  await avecCarnet('recree',async({atelier,id,tournage,agir,vue})=>{
    const {jour,questions:[question]}=vue().jours[0];
    agir('repondre',{jour,question,texte:'La scène du marché.'});
    // Là où le disque ne distingue pas la casse, le même dossier écrit autrement rouvre le même carnet.
    const autreCasse=tournage.source.toUpperCase();
    if(fs.existsSync(autreCasse)){
      const retrouve=atelier.c.creer({...tournage,source:autreCasse});
      assert.equal(retrouve.id,id);assert.equal(retrouve.deja,true);assert.equal(atelier.c.liste().length,1);
    }
    // Le projet du carnet part à la corbeille : le carnet se recrée sur un projet neuf et garde les réponses.
    const {projet}=JSON.parse(fs.readFileSync(path.join(atelier.racine,id,'carnet.json'),'utf8'));
    fs.renameSync(projet,path.join(d,'corbeille'));
    assert.equal(atelier.c.liste().length,0);
    const recree=atelier.c.creer(tournage);await atelier.c.attendre(recree.id);
    assert.equal(recree.id,id);assert.equal(recree.recree,true);
    assert.equal(vue().jours[0].reponses[question],'La scène du marché.');
    // Une erreur se dit en clair, sans code ni chemin du PC.
    assert.throws(()=>atelier.c.creer({...tournage,source:path.join(d,'Absent')}),/introuvable sur le PC/);
    assert.throws(()=>agir('inconnu'),/n’existe pas dans cette version/);
  });
}
async function essaiCadenceEtArret() {
  await avecCarnet('cadence',async({atelier,pannes,vu,agir,carte,passage,fini,vue})=>{
    const [x,y]=vue().idees;
    agir('retenir',{idee:x.id});agir('cadence',{active:true,heure:'09:00'});
    // Le moteur vidéo échoue : la cause est dite sur la carte et gardée au journal, la journée n’est pas comptée.
    pannes.rendu=true;await passage();
    assert.equal(carte(x).etat,'erreur');assert.match(carte(x).erreur,/moteur vidéo/);assert.ok(!carte(x).erreur.includes('ffmpeg'));
    assert.equal(vue().cadence.dernier,null,'Un montage raté ne prend pas la place de la vidéo du jour.');
    assert.match(fs.readFileSync(path.join(process.env.DERUSH_SUPPORT,'journal-erreurs.jsonl'),'utf8'),/carnet de vlogs · montage/);
    // Deux essais par jour, pas plus : une panne qui dure n’use pas la file.
    await passage();await passage();
    assert.equal(vu.rendus.length,2);
    // Le lendemain, la même idée repart, et sa vidéo compte pour ce jour-là.
    pannes.rendu=false;atelier.date=new Date(2026,11,4,14,30);await passage();
    assert.equal(carte(x).etat,'livree');assert.equal(vue().cadence.dernier,'2026-12-04');
    // Un montage en cours s’arrête à la demande : l’idée retourne dans la file, sans erreur.
    pannes.montageLent=true;agir('retenir',{idee:y.id});agir('monter',{idee:y.id});
    for(let k=0;k<200&&vu.rendus.length<4;k++)await attendre(10);
    assert.equal(vu.rendus.length,4,'Le montage doit être en cours quand la personne l’arrête.');
    assert.equal(vue().occupation,'montage');
    assert.equal(agir('arreter').arret,true);await fini();
    assert.equal(carte(y).etat,'retenue');assert.equal(carte(y).erreur,null);assert.equal(vue().occupation,null);
  });
}
async function essaiRedemarrage() {
  await avecCarnet('redemarrage',async({atelier,id,pannes,vu,notes,carte,mp4,monter,passage,vue})=>{
    const [x,y]=vue().idees;
    // Deux vidéos livrées sans note : aucune IA ne répondait.
    pannes.note='absente';await monter(x);await monter(y);
    // Un arrêt brutal a laissé des dossiers provisoires dans le projet et dans le cache du carnet.
    const restes=[path.join(path.dirname(mp4(x)),'.vlog-reste'),path.join(atelier.racine,id,'redaction-reste')];
    for(const reste of restes){fs.mkdirSync(reste);fs.writeFileSync(path.join(reste,'plan.mp4'),'reste');}
    // Au redémarrage, les notes reprennent une par une : l’IA n’est pas appelée pour toutes les vidéos d’un coup.
    pannes.note='lente';vu.analyses=0;atelier.redemarrer();
    await passage();await passage();
    assert.equal(vu.analyses,1);
    notes.set(carte(x).version.nom,NOTE_FINIE);await passage();
    assert.equal(vu.analyses,2);
    for(let k=0;k<200&&restes.some(reste=>fs.existsSync(reste));k++)await attendre(25);
    assert.deepEqual(restes.filter(reste=>fs.existsSync(reste)),[],'Les restes d’un arrêt brutal sont rangés au lancement suivant.');
  });
}
async function essaiVersionAbandonnee() {
  await avecCarnet('abandon',async({pannes,vu,agir,carte,version,monter,fini,vue})=>{
    const [x]=vue().idees;
    await monter(x);
    // Une retouche arrêtée à l’instant où son rendu finit : son MP4 est écrit, la version 2 n’est pas livrée.
    pannes.arretApresRendu=true;agir('retoucher',{...version(x),texte:'Plus court.'});await fini();
    assert.equal(carte(x).etat,'livree');assert.equal(carte(x).version.numero,1);
    // La retouche suivante reprend le numéro 2 : elle ne doit pas trouver ce fichier, que le vrai rendu livrerait tel quel.
    agir('retoucher',{...version(x),texte:'Autre chose.'});await fini();
    assert.equal(carte(x).version.numero,2);
    assert.equal(vu.rendus.at(-1).deja,false,'Le MP4 d’une version abandonnée ne doit pas être repris pour de nouveaux plans.');
  });
}
async function essaiCheminDansUnePanne() {
  await avecCarnet('chemin',async({pannes,agir,fini,vue})=>{
    const {jour}=vue().jours[0];
    // L’erreur d’une IA cite un fichier de l’ordinateur entre apostrophes, comme Node l’écrit sur Mac et sous Linux.
    pannes.ia='Claude s’est arrêté sans répondre : ENOENT, open \'/Users/camille/Library/Application Support/Dérush/vlogs/jour.json\'.';
    agir('proposer',{jour});await fini();pannes.ia=false;
    assert.match(vue().avertissement,/propositions actuelles sont gardées/);
    assert.ok(!/Users|camille/.test(vue().avertissement),'Un chemin du PC ne part ni vers le téléphone ni vers l’IA.');
  });
}
const issues=[
  ['une version abandonnée après son rendu n’est pas reprise par la suivante',essaiVersionAbandonnee],
  ['un chemin du PC cité par une IA en panne ne quitte pas l’ordinateur',essaiCheminDansUnePanne],
  ['un MP4 déplacé n’arrête pas la file ; il se remonte ou s’écarte',essaiMp4Deplace],
  ['valider et télécharger sans note',essaiSansNote],
  ['un rush abîmé ou une IA en panne ne fait pas réécrire les idées',essaiIdeesGardees],
  ['la retouche part du montage actuel, une idée livrée garde sa vidéo',essaiRetouche],
  ['un carnet se retrouve ou se recrée, et ses erreurs se disent en clair',essaiCarnetRecree],
  ['la cadence ne compte qu’une vidéo livrée, un montage s’arrête à la demande',essaiCadenceEtArret],
  ['après un redémarrage, une note à la fois et les restes rangés',essaiRedemarrage]];

let carnet=creerCarnetsVlogs(options),ok=false;
try{
  const args={source:repertoire,espace:'neutre',ia:reel?moteurReel:'auto',double:true,format:'vertical'};
  const {id}=carnet.creer(args);assert.equal(carnet.creer(args).id,id);
  if(!reel){
    carnet.agir(id,'pause');await carnet.attendre(id);carnet.fermer();carnet=creerCarnetsVlogs(options);
    carnet.verifierHorloge();assert.equal(carnet.vue(id).phase,'pause');carnet.agir(id,'actualiser');
  }
  await carnet.attendre(id);let etat=carnet.vue(id);
  assert.equal(etat.phase,'pret',etat.avertissement);assert.equal(etat.jours.length,1);const j=etat.jours[0];
  assert.equal(j.nombre,2);assert.equal(j.moments[0].heure,'08:30');assert.equal(j.moments[0].gps,'34.84,135.47');assert.equal(j.moments[1].heure,'10:20');
  assert.equal(carnet.vue(id,{jour:j.jour,limite:1}).jours[0].moments.length,1);
  assert.deepEqual(etat.erreurs.filter(e=>fauxRushs.some(f=>path.basename(f)===e.nom)),[],'Un faux rush ne laisse aucun point à vérifier.');
  assert.ok(!JSON.stringify(etat).includes(repertoire));console.log('Chronologie, fuseau, GPS et sous-dossier vérifiés. Modèles : '+(etat.modeles.join(' + ')||'planches FFmpeg'));
  assert.ok(etat.idees.length);const question=j.questions[0];
  carnet.agir(id,'repondre',{jour:j.jour,question,texte:'Le passage du motif animé au plan bleu.'});
  assert.equal(carnet.vue(id).jours[0].reponses[question],'Le passage du motif animé au plan bleu.');
  if(!reel){carnet.agir(id,'proposer',{jour:j.jour});await carnet.attendre(id);}
  etat=carnet.vue(id);
  const i=etat.idees[0];console.log('Proposition : '+i.titre+' · '+i.auteur);
  if(reel)assert.notEqual(i.auteur,'Chronologie',etat.avertissement);
  assert.throws(()=>carnet.agir(id,'monter',{idee:i.id}));
  carnet.agir(id,'retenir',{idee:i.id});carnet.agir(id,'cadence',{active:true,heure:'14:00'});carnet.verifierHorloge();carnet.verifierHorloge();
  await carnet.attendre(id);let film=carnet.vue(id).idees.find(x=>x.id===i.id);assert.equal(film.etat,'livree',film.erreur||carnet.vue(id).avertissement);
  const rev={idee:i.id,revision:film.version.revision};
  const media=carnet.fichier(id,rev);const format=await sonder(media.chemin);assert.ok(format.audio);assert.equal(format.largeur,720);assert.equal(format.hauteur,1280);
  assert.deepEqual(fs.readdirSync(path.dirname(media.chemin)).filter(n=>n.startsWith('.vlog-')),[],'Le montage ne laisse aucun dossier provisoire.');
  assert.throws(()=>carnet.agir(id,'valider',{...rev,revision:'ancienne'}));
  let note=carnet.agir(id,'note',rev);
  if(reel){for(let k=0;k<200&&!['fini','erreur'].includes(note.etat);k++){await attendre(3000);note=carnet.agir(id,'note',rev);}}
  assert.equal(note.etat,'fini',note.erreur);assert.ok(Number.isFinite(note.score));carnet.agir(id,'valider',rev);
  console.log('MP4 '+format.largeur+' × '+format.hauteur+', '+format.duree+' s avec piste audio. Analyse '+note.moteur+' : '+note.score+'/100. Validation enregistrée.');
  if(!reel){
    assert.equal(lancement,1);
    const dernierAvis=revueReseaux(new Projet(path.dirname(path.dirname(media.chemin))),{video:film.version.nom,revision:rev.revision},false,{
      etatAnalyse:()=>({etat:'erreur',erreur:'out of usage credits',axes:[],precedent:{score:82,moteur:'claude',axes:[]}})});
    assert.equal(dernierAvis.quota,true);assert.equal(dernierAvis.etat,'fini');assert.equal(dernierAvis.score,82);
    carnet.agir(id,'analyse',{...rev,moteur:'claude',refaire:true});assert.equal(lancement,2);
    const copies=await Promise.all([carnet.copier(id,rev),carnet.copier(id,rev)]);
    assert.deepEqual(copies[0],copies[1]);
    const {listerProjets}=await import('../lib/bibliotheque.mjs');
    const projets=listerProjets().filter(p=>p.titre===copies[0].titre);
    assert.equal(projets.length,1);const copie=new Projet(projets[0].dossier);
    assert.equal(copie.d.montage.length,film.plans);assert.equal(copie.d.sortie.preset,'vertical');assert.equal(copie.d.espace,'neutre');
    assert.ok(copie.d.montage.every(p=>[a,b].includes(copie.media(p.media).chemin)&&p.sortie>p.entree));
    assert.ok(!JSON.stringify(carnet.vue(id)).includes(copie.racine));
    const {outilsServeur}=await import('../lib/porte-ia.mjs');
    const ouverts={P:new Projet(path.dirname(path.dirname(media.chemin))),carnetsVlogs:carnet};
    const mcp=outilsServeur(ouverts);assert.equal(mcp.lire_carnet_vlogs({}).donnees.id,id);
    assert.equal(mcp.analyser_vlog({...rev,action:'note'}).donnees.score,82);
    assert.throws(()=>mcp.preparer_vlog({...rev,action:'valider'}));ouverts.P=copie;
    assert.throws(()=>mcp.lire_carnet_vlogs({}));
    const visites=new Set(),nombre=971,passages=Array.from({length:nombre},(_,k)=>({id:String(k)}));
    const lecture={capacite:16,cache:d,cle:'essai',choisir:lot=>{lot.forEach(p=>visites.add(p.id));return [lot[0].id,lot.at(-1).id];}};
    const selection=await selectionnerPassages(passages,lecture);assert.ok(selection.length<=16);
    assert.equal(visites.size,nombre);assert.deepEqual(await selectionnerPassages(passages,{...lecture,choisir:()=>{throw Error('Lot relu');}}),selection);
    if(process.argv.includes('--interface')){const {essayerEcransVlogs}=await import('./essai-carnets-vlogs-interface.mjs');await essayerEcransVlogs({d,carnet,id,rev,source:repertoire});}
    const suite=etat.idees[1];carnet.agir(id,'retenir',{idee:suite.id});carnet.fermer();
    carnet=creerCarnetsVlogs(options);carnet.verifierHorloge();await carnet.attendre(id);assert.equal(carnet.vue(id).idees.find(x=>x.id===suite.id).etat,'retenue');
    date.setDate(date.getDate()+1);carnet.verifierHorloge();await carnet.attendre(id);assert.equal(carnet.vue(id).idees.find(x=>x.id===suite.id).etat,'livree');
    carnet.agir(id,'retoucher',{...rev,texte:'Un plan plus court.'});await carnet.attendre(id);film=carnet.vue(id).idees.find(x=>x.id===i.id);
    assert.equal(film.version.numero,2);assert.throws(()=>carnet.agir(id,'valider',rev));assert.ok(fs.existsSync(media.chemin));
    fs.copyFileSync(a,path.join(sous,'nouveau.mp4'));date.setMinutes(date.getMinutes()+16);
    carnet.verifierHorloge();
    for(let k=0;k<200&&carnet.vue(id).jours[0].nombre!==3;k++)await attendre(50);
    await carnet.attendre(id);assert.equal(carnet.vue(id).jours[0].nombre,3,'Le dossier programmé doit intégrer le nouveau rush.');
    const P=new Projet(path.dirname(path.dirname(media.chemin)));P.appliquer({espace:'moi'});assert.equal(carnet.liste().length,0);
    assert.deepEqual(plansVerifies([{id:'inventé',de:0,a:8}],[]),[]);
    console.log('971 passages, pause et reprise, nouveau rush détecté, cadence, correction, timeline, MCP et séparation des espaces vérifiés.');
    // FFmpeg lancé par le carnet se coupe quand la personne arrête, et il est arrêté s’il ne dit plus rien.
    const longue=['-loglevel','error','-re','-f','lavfi','-i','testsrc2=size=160x90:rate=5:duration=120','-f','null','-'];
    const arret=new AbortController(),debut=Date.now();
    setTimeout(()=>arret.abort(),300);
    await assert.rejects(ffmpegDuCarnet(longue,{signal:arret.signal}));
    await assert.rejects(ffmpegDuCarnet(['-stats_period','60',...longue],{silenceMax:1000}),/ne répondait plus/);
    assert.ok(Date.now()-debut<20000,'Deux minutes de vidéo ne doivent pas être encodées jusqu’au bout.');
    console.log('FFmpeg arrêté sur demande, puis sur un silence d’une seconde.');
    const {commandeMemoire}=await import('../lib/memoire-montage.mjs');
    const ouvert={d:{espace:'moi'}};
    commandeMemoire(ouvert,{action:'memoire-options',espace:'moi',suivre:true});
    await avecCarnet('memoire',async({vue,agir,version,monter,vu,fini})=>{
      const [x]=vue().idees;
      await monter(x);
      assert.equal(commandeMemoire(ouvert,{action:'memoire-etat'}).episodes.length,0);
      agir('valider',{...version(x),sans_note:true});
      const m=commandeMemoire(ouvert,{action:'memoire-etat'});
      assert.equal(m.episodes.length,1);
      assert.equal(m.episodes[0].plans,2);
      agir('proposer',{jour:x.jour});await fini();
      const dernier=vu.demandes.at(-1);
      assert.equal(dernier.jour,x.jour);
      assert.equal(dernier.reperes[0].de,3);
      commandeMemoire(ouvert,{action:'memoire-effacer',espace:'moi',revision:m.revision,confirme:true});
    },'moi');
    console.log('Le carnet mémorise uniquement les épisodes validés et écarte les intervalles utilisés.');
    for(const [titre,essai] of issues){await essai();console.log('Issue vérifiée : '+titre+'.');}
  }
  ok=true;
}finally{carnet.fermer();if(ok)await fs.promises.rm(d,{recursive:true,force:true,maxRetries:12,retryDelay:200});else console.error('Dossier d’essai conservé : '+d);}
