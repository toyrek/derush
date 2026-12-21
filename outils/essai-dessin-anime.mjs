// Exercices sur une bibliothèque jetable, hors compte. --rendu décode le MP4, le son et les PNG.
// --interface ouvre Chrome sans fenêtre. --moteurs prend en plus les trois moteurs locaux installés.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {setTimeout as attendre} from 'node:timers/promises';

const base=fileURLToPath(new URL('../',import.meta.url));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-dessin-'));
function dossier(nom){
  const d=path.join(T,nom);fs.mkdirSync(d,{recursive:true});return d;
}
const env=process.env,avecMoteurs=process.argv.includes('--moteurs');
const fenetreEquipee=process.argv.includes('--interface-moteurs');
if((avecMoteurs||fenetreEquipee)&&!env.DERUSH_ESSAI_ANIME)throw Error('Indique le dossier des moteurs dans DERUSH_ESSAI_ANIME.');
const moteurs=avecMoteurs||fenetreEquipee?fs.realpathSync(env.DERUSH_ESSAI_ANIME):null;
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_|DERUSH_RELAIS/i.test(k))delete env[k];
env.DERUSH_SUPPORT=dossier('support');env.DERUSH_BIBLIOTHEQUE=dossier('films');
env.DERUSH_DRIVE=dossier('drive');env.DERUSH_SONS=dossier('sons');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
const {Projet}=await import('../lib/projet.mjs');
const {cleProjetFenetre,sequence}=await import('../lib/commun.mjs');
const {FileDAttente,effacer,FFMPEG,lancer}=await import('../lib/outils.mjs');
const {commandeRealisation,fichierApercu}=await import('../lib/realisation.mjs');
const {retirerAnime}=await import('../lib/atelier-anime.mjs');
const {dossierAnime,etatAnime,programmeAnime}=await import('../lib/moteurs-anime.mjs');
const {sauverAnime,feuilleAnime,feuilleDisque,feuilleFenetre,verifierFeuille,limiteFeuille}=await import('../lib/feuille-anime.mjs');
const {bruitage}=await import('../public/ponctuation-anime.js');
const {durees,octets,raisonInterdite,allerRetour,retourPossible,reporterRemarques}=await import('../public/poses-anime.js');
const {verifierIntervalles,cadreMobile,protegerDecor}=await import('../lib/controle-anime.mjs');
const {verifierExportAnime}=await import('../lib/verification-anime.mjs');
const {examinerAnime}=await import('../lib/film-anime.mjs');
const file=new FileDAttente(),ids=[];
let serveur;
function projet(nom){
  const P=new Projet(dossier('films/'+nom));P.sauver();return P;
}
function contexte(P){
  const cible={projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence};
  const action=(action,data={},ctx={})=>commandeRealisation(P,{...cible,action,...data},{file,...ctx});
  const demander=(nom,data,ctx)=>action('anime-'+nom,data,ctx);
  async function resultat({travail:id}){
    for(let i=0;i<7500;i++){
      const x=await action('suivre',{id});
      if(x.etat==='erreur')throw Error(x.erreur||'Lecture interrompue.');
      if(x.etat==='fini'){if(x.resultat.id)ids.push(x.resultat.id);return x.resultat;}
      await attendre(100);
    }
    throw Error('Calcul trop long.');
  }
  return {action,demander,resultat};
}

function echantillon(){
  // Un disque orange se déplace devant un trait bleu. Les trois cases sont toutes différentes.
  const dessins=[2,1,3].map((duree,i)=>{
    const b=Buffer.alloc(octets);
    for(let y=0,k=0;y<288;y++)for(let x=0;x<512;x++,k+=3){
      b.writeUIntBE((x-140-i*48)**2+(y-115)**2<72**2?0xf08a44:y>202&&y<209?0x204566:0xfff3d9,k,3);
    }
    return {duree,coupe:i===1,rvb:b.toString('base64')};
  });
  return {nom:'Le disque et le trait',fps:24,largeur:512,anime4k:false,son:'encre',accent:1,pas:2,texte:'Orange circle, slow movement to the right, fixed camera.',
    mouvement:12,graine:148,etapes:16,dessins};
}
function verifierDonnees(){
  const p=echantillon(),x=verifierFeuille(p);
  assert.deepEqual(feuilleFenetre(verifierFeuille(feuilleDisque(x),true)),p);
  const c=durees(x.dessins);
  assert.deepEqual(c.debuts,[0,2,3]);assert.equal(c.images,6);
  assert.deepEqual([0,1,2,3,4,5].map(c.indice),[0,0,1,2,2,2]);
  assert.match(raisonInterdite(p,1),/coupe/);
  assert(!retourPossible(x));assert.throws(()=>allerRetour(x),/sans coupe/);
  const sansCoupe={...x,dessins:x.dessins.map(d=>({...d,coupe:false}))};
  assert.deepEqual(allerRetour(sansCoupe).dessins.map(d=>d.duree),[2,1,3,1]);
  const notes=[{image:1,texte:'Relire.'},{image:2,texte:'Revoir le reflet.'},{image:2,texte:'Revoir le reflet.'}];
  const suivi=reporterRemarques(sansCoupe,notes);
  assert.equal(suivi.premier,0);assert.equal(reporterRemarques(suivi.plan,notes),null);
  assert.deepEqual(allerRetour(suivi.plan).dessins.map(d=>d.rappels),[['Relire.'],['Revoir le reflet.'],undefined,undefined]);
  assert.deepEqual(verifierFeuille(feuilleDisque(suivi.plan),true),suivi.plan);
  assert.throws(()=>reporterRemarques(sansCoupe,[{image:6,texte:'Hors plan.'}]),/correspond/);
  const a=x.dessins[0].rvb,b=x.dessins[2].rvb,zone=cadreMobile(a,b);
  assert(zone&&zone.x0>0&&zone.x1<460);assert.equal(cadreMobile(a,a),null);
  const poses=[a,Buffer.alloc(octets,12),b],calme=protegerDecor(poses,zone);
  assert.equal(calme[0],a);assert.equal(calme[2],b);assert.equal(calme[1][0],a[0]);
  assert.equal(calme[1][3*(120*512+213)],12);assert.equal(poses[1][0],12);
  const test=Array.from({length:16},(_,i)=>Buffer.alloc(octets,3*i+(i>=12?40:0)));
  assert.deepEqual(verifierIntervalles(test).reperes,[{indice:12,raison:'ecart'}]);
  assert.match(raisonInterdite(p,-1),/premier/);
  assert.match(raisonInterdite({...p,dessins:Array(19).fill(p.dessins[0])},0),/18/);
  for(const fps of [24,25,30,50,60]){
    const s=bruitage({...p,fps});
    assert.equal(s.point,2*48000/fps);assert.equal(s.nombre,6*48000/fps);
    assert.deepEqual(s.gauche,bruitage({...p,fps}).gauche);
    assert(s.gauche.some(v=>Math.abs(v)>.08));assert(s.gauche.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
  }
  assert.equal(bruitage({...p,son:'silence'}),null);
  const d=p.dessins[0];
  for(const modif of [{fps:'24'},{largeur:4096},{anime4k:true},{anime4k:1},{mouvement:31},{etapes:12},{graine:-1},{pas:0},
    {accent:3},{son:'constructor'},{dessins:[]},{dessins:[null]},{dessins:[{...d,rvb:'xxx'}]},{dessins:[{...d,duree:0}]},
    {dessins:Array(33).fill(d)},{dessins:Array(6).fill({...d,duree:96})}])assert.throws(()=>verifierFeuille({...p,...modif}));
  const disque=feuilleDisque(x);disque.dessins[1].z='erreur';assert.throws(()=>verifierFeuille(disque,true),/illisible/);
  for(const rappels of [null,'constructor',[''],[{}],['r'.repeat(321)],Array(481).fill('À voir')])
    assert.throws(()=>verifierFeuille({...p,dessins:[{...d,rappels}],accent:0}),/retouche/);
  const maxi={...p,dessins:Array.from({length:32},()=>({...d,rappels:Array.from({length:15},(_,j)=>String(j)+'夜'.repeat(317))}))};
  verifierFeuille(maxi);
  const trop=structuredClone(maxi);trop.dessins[3].rappels.push('Encore une.');
  assert.throws(()=>verifierFeuille(trop),/480 retouches/);
  assert(Buffer.byteLength(JSON.stringify(maxi))<limiteFeuille);
  console.log('✓ Poses, coupes, cadence et son à 48 kHz. Feuilles incomplètes ou trop longues refusées.');
}
async function verifierCommandes(){
  const P=projet('Commandes'),{demander}=contexte(P),plan=echantillon();
  assert.equal((await demander('etat')).plan,null);
  await assert.rejects(demander('etat',{projet_attendu:'ailleurs'}),/changé/);
  await assert.rejects(demander('etat',{video_attendue:'V6'}),/changé/);
  const {revision}=await demander('enregistrer',{revision:null,plan});
  assert.deepEqual((await demander('etat')).plan,plan);
  await assert.rejects(demander('enregistrer',{revision:null,plan}),/autre modification/);
  await assert.rejects(demander('calculer',{}),/Enregistre/);
  await assert.rejects(demander('intervalles',{revision,indice:1}),/coupe/);
  await assert.rejects(demander('poser',{revision}),/Confirme/);
  await assert.rejects(demander('exporter',{revision}),/Confirme/);
  await assert.rejects(demander('poser',{revision,id:'constructor',confirme:true}),/expiré/);
  const autre=projet('Indépendant');
  assert.equal(feuilleAnime(autre).plan,null);
  assert.equal(P.d.sequence,'V1');assert.equal(P.d.medias.length,0);
  if(!moteurs){
    await assert.rejects(demander('intervalles',{revision,indice:0}),/installé/);
    await assert.rejects(demander('exporter',{revision,confirme:true,ouvrir:true}),/OpenToonz/);
  }
  console.log('✓ Une feuille par vidéo, révision et confirmation obligatoires.');
}

async function verifierRendu(){
  const P=projet('Rendu'),{demander,resultat}=contexte(P),plan=echantillon();
  plan.dessins[1].rappels=['Vérifier le bleu <ici>.'];
  const {revision}=await demander('enregistrer',{plan,revision:null});
  const travail=await demander('calculer',{revision});
  assert.equal((await demander('etat')).enCours.id,travail.travail);
  await assert.rejects(demander('enregistrer',{plan,revision}),/en cours/);
  const x=await resultat(travail),id=x.id,confirmation={revision,id,confirme:true};
  const f=fichierApercu(P,id),autre=projet('Autre vidéo');
  assert(f&&fs.existsSync(f));assert.equal(fichierApercu(autre,id),null);
  assert.equal(x.bilan.audio,true);assert.equal(x.bilan.images,6);
  assert.equal(x.planche.vues.length,6);assert.ok(x.planche.jpeg.length>100);
  await assert.rejects(examinerAnime(f,{...plan,largeur:3840}),/rythme/);
  await assert.rejects(demander('annoter',{revision,id,image:6,texte:'Hors du film'}),/image/);
  const note=await demander('annoter',{revision,id,image:2,texte:'Le trait.'});
  assert.deepEqual(note.notes,[{image:2,dessin:2,seconde:2/24,texte:'Le trait.'}]);
  await assert.rejects(demander('poser',confirmation,{occupe:()=>true}),/Attends/);
  const dehors=dossier('ailleurs'),lien=path.join(P.racine,'exports');
  assert(!fs.existsSync(lien)||fs.readdirSync(lien).length===0);
  if(fs.existsSync(lien))fs.rmdirSync(lien);
  fs.symlinkSync(dehors,lien,'junction');
  try{await assert.rejects(demander('exporter',confirmation),/remplacé/);}
  finally{fs.unlinkSync(lien);}
  assert.deepEqual(fs.readdirSync(dehors),[]);
  const copie=await demander('exporter',confirmation);
  const d=path.join(P.racine,copie.dossier);
  const lire=nom=>fs.readFileSync(path.join(d,nom));
  const autonome=JSON.parse(lire('Plan.derush.json'));
  assert.equal(autonome.format,'derush-dessin');assert.equal(autonome.version,1);
  assert.deepEqual(autonome.plan,plan);
  assert.deepEqual(feuilleFenetre(verifierFeuille(autonome.plan)),plan);
  assert.equal(x.bilan.niveaux.echantillons,12000);assert(x.bilan.niveaux.creteDb<0);
  assert.deepEqual(lire('Film.mp4'),fs.readFileSync(f));
  assert.deepEqual(lire('Relecture.jpg'),Buffer.from(x.planche.jpeg,'base64'));
  const relecture=JSON.parse(lire('Relecture.json'));
  assert.equal(relecture.sha256,createHash('sha256').update(lire('Film.mp4')).digest('hex'));
  assert.equal(relecture.repereSon.echantillon,4000);assert.deepEqual(relecture.remarques,note.notes);
  assert.deepEqual(JSON.parse(lire('Feuille.json')).dessins.map(d=>d.duree),[2,1,3]);
  const decoder=async motif=>(await lancer(FFMPEG,['-v','error','-start_number','1','-i',motif,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'])).out;
  const pixels=verifierFeuille(plan).dessins.map(x=>x.rvb);
  const serie=await decoder(path.join(d,'images','Dessin.%04d.png'));
  assert(serie.equals(Buffer.concat(pixels)),'Les PNG ont changé de couleur.');
  if(avecMoteurs){
    // Forcer un déplacement pour prouver que les chemins de la scène sont bien relatifs.
    const dest=path.join(dossier('autre maison'),'nouveau nom');
    fs.cpSync(d,dest,{recursive:true});
    const cible=dossier('calcul');
    await lancer(programmeAnime('opentoonz'),[path.join(dest,'scenes','Dessin.tnz'),'-o',path.join(cible,'Controle.png'),
      '-range','1','6','-nthreads','1','-TOONZROOT',path.join(dossierAnime,'opentoonz','donnees')],{dureeMax:120000});
    const suite=await decoder(path.join(cible,'Controle.%04d.png'));
    assert(suite.equals(Buffer.concat([0,0,1,2,2,2].map(i=>pixels[i]))),'Les six poses rendues par OpenToonz doivent être identiques.');
    console.log('✓ OpenToonz restitue six images identiques aux trois dessins après déplacement du dossier.');
  }
  const son=(await lancer(FFMPEG,['-v','error','-i',path.join(d,'Ponctuation.wav'),'-f','s16le','pipe:1'])).out;
  assert.equal(son.length,12000*4);
  const {gauche,droite}=bruitage(plan);
  for(let i=0;i<12000;i++){
    assert.equal(son.readInt16LE(i*4),Math.round(gauche[i]*32767)||0);
    assert.equal(son.readInt16LE(i*4+2),Math.round(droite[i]*32767)||0);
  }
  const fiche=path.join(d,'Feuille.json'),contenu=lire('Feuille.json'),alteree=JSON.parse(contenu);
  assert.deepEqual(alteree.dessins[1].rappels,plan.dessins[1].rappels);
  alteree.dessins[1].rappels=['Autre remarque'];
  fs.writeFileSync(fiche,JSON.stringify(alteree));
  try{await assert.rejects(verifierExportAnime(d),/exposition du dessin 2/);}
  finally{fs.writeFileSync(fiche,contenu);}
  const bilan=await verifierExportAnime(d);
  assert.equal(bilan.dessins,3);assert.equal(bilan.film.vues,6);
  assert(bilan.film.audio.correlations.every(c=>c>.7));assert.equal(bilan.film.remarques,1);
  const c1=path.join(d,'images','Dessin.0001.png'),sauvegarde=fs.readFileSync(c1);
  try{
    fs.copyFileSync(path.join(d,'images','Dessin.0002.png'),c1);
    await assert.rejects(verifierExportAnime(d),/pose 1 diffère/);
  }finally{fs.writeFileSync(c1,sauvegarde);}
  const rapport=path.join(d,'Relecture.json');
  fs.writeFileSync(rapport,JSON.stringify({...relecture,sha256:'incomplet'}));
  await assert.rejects(verifierExportAnime(d),/compte rendu/);
  fs.writeFileSync(rapport,JSON.stringify(relecture));
  console.log('✓ Copie relue hors projet, PNG substitué et empreinte de film incorrecte détectés.');
  const memoire=P.d.sortie;
  P.d.sortie={...memoire,fps:50};
  await assert.rejects(demander('poser',confirmation),/changé/);P.d.sortie=memoire;
  const avant=JSON.stringify(P.d.montage);
  let essai=0;
  await assert.rejects(demander('poser',confirmation,{occupe:()=>++essai>1}),/Attends/);
  assert.equal(P.d.sequence,'V1');assert.equal(P.d.medias.length,0);
  const nouvelle=await demander('poser',confirmation);
  assert.equal(nouvelle.sequence,'V2');assert.equal(fichierApercu(P,id),null);
  assert.equal(P.d.montage.length,1);assert.equal(P.d.medias.length,2);
  assert.equal(P.d.superpositions.length,1);assert.equal(P.d.marqueurs.length,3);
  assert(Math.abs(sequence(P.d).duree-.25)<.00001);
  const relu=new Projet(P.racine);
  assert.equal(relu.d.sequence,'V2');
  assert.deepEqual(feuilleFenetre(feuilleAnime(relu).plan),plan);
  assert.equal(JSON.stringify(relu.d.sequences.find(s=>s.id==='V1').montage),avant);
  await assert.rejects(demander('poser',confirmation),/changé/);
  console.log('✓ MP4 décodé, PNG sans perte, WAV comparé échantillon par échantillon, repères, export protégé et nouvelle vidéo relue.');
}

async function verifierUneImage(){
  const P=projet('Une image'),{demander,resultat}=contexte(P);
  const plan=echantillon();
  Object.assign(plan,{dessins:[{...plan.dessins[0],duree:1}],fps:60,son:'silence',accent:0});
  const {revision}=await demander('enregistrer',{plan,revision:null});
  const document=await demander('exporter',{revision,confirme:true});
  assert.equal((await verifierExportAnime(path.join(P.racine,document.dossier))).film,null);
  const r=await resultat(await demander('calculer',{revision}));
  const film=await demander('exporter',{revision,id:r.id,confirme:true});
  assert.equal((await verifierExportAnime(path.join(P.racine,film.dossier))).film.audio,null);
  assert.equal(r.planche.vues.length,1);assert.equal(r.bilan.audio,false);
  const x=await demander('poser',{revision,id:r.id,confirme:true});
  assert.equal(x.sequence,'V2');assert.equal(P.d.superpositions.length,0);
  assert(Math.abs(sequence(P.d).duree-1/60)<.000001);
  console.log('✓ Une image muette à 60 i/s sans allongement.');
}

async function verifierInterruption(){
  const P=projet('Reprise'),{demander,resultat,action}=contexte(P),plan=echantillon();
  const {revision}=await demander('enregistrer',{plan,revision:null});
  const journal=console.error,messages=[];
  try{
    console.error=(...args)=>messages.push(args.join(' '));
    const t=await demander('calculer',{revision});
    await action('arreter',{id:t.travail});
    await assert.rejects(resultat(t));
    assert.equal((await demander('etat')).rendu,null);
    assert.deepEqual((await demander('etat')).plan,plan);
    const autre=await demander('calculer',{revision});
    // Simuler le second enregistrement d’une autre instance pendant la première lecture FFmpeg.
    const suivant=sauverAnime(P,revision,{...plan,nom:'Autre version'});
    await assert.rejects(resultat(autre),/modification/);
    const etat=await demander('etat');
    assert.equal(etat.revision,suivant.revision);assert.equal(etat.rendu,null);assert.equal(etat.enCours,null);
    const fin=await demander('calculer',suivant);
    const r=await resultat(fin);
    const chemin=fichierApercu(P,r.id);
    assert(chemin);
    const espace=P.d.espace;
    P.d.espace='autre';
    try{
      assert.equal(fichierApercu(P,r.id),null);
      await assert.rejects(action('suivre',{id:fin.travail}),/disponible/);
    }finally{P.d.espace=espace;}
    assert.equal(fichierApercu(P,r.id),chemin);
    await retirerAnime(r.id);
    assert(!fs.existsSync(path.dirname(chemin)));
  }finally{console.error=journal;}
  assert.equal(messages.length,2);
  assert.equal(P.d.sequence,'V1');assert.equal(P.d.medias.length,0);
  console.log('✓ Arrêt, révision changée pendant le calcul, reprise et isolement des espaces vérifiés.');
}

async function verifierMoteurs(){
  const etat=etatAnime();
  assert(etat.tooncrafter&&etat.opentoonz&&etat.anime4k,'Il manque un des trois moteurs. Vérifie DERUSH_ESSAI_ANIME.');
  const P=projet('Moteurs'),{demander,resultat}=contexte(P);
  const plan=echantillon();
  plan.dessins.splice(1,1);plan.largeur=3840;plan.anime4k=true;
  const depart=await demander('enregistrer',{plan,revision:null});
  const travail=await demander('intervalles',{...depart,indice:0});
  const proposition=await resultat(travail);
  const propositionLue=await demander('proposition',{...depart,id:proposition.id});
  const x=await demander('etat');
  assert.deepEqual(x.proposition,proposition);assert.deepEqual(x.plan,plan);
  assert.equal(propositionLue.intervalles.length,14);
  const intervalles=propositionLue.intervalles.map(rvb=>({duree:plan.pas,coupe:false,rvb}));
  const nouveau={...plan,dessins:[plan.dessins[0],...intervalles,plan.dessins[1]],accent:8};
  const {revision}=await demander('enregistrer',{plan:nouveau,...depart});
  await assert.rejects(demander('proposition',{...depart,id:proposition.id}),/modification/);
  const apres=await demander('etat');
  assert.equal(apres.plan.dessins[0].rvb,plan.dessins[0].rvb);
  assert.equal(apres.plan.dessins.at(-1).rvb,plan.dessins[1].rvb);
  assert.equal(apres.proposition,null);
  const r=await resultat(await demander('calculer',{revision}));
  assert.equal(r.bilan.images,33);assert(r.bilan.anime4k);assert.equal(r.bilan.largeur,3840);
  assert.equal(r.planche.vues.length,9);assert.equal(r.planche.vues[8].image,32);
  console.log('✓ ToonCrafter conserve les deux clés, 14 propositions révisables, Anime4K en 3840 × 2160 et neuf vues du MP4 sonore.');
}

async function verifierTeintes(){
  const P=projet('Teintes'),{demander,resultat}=contexte(P);
  const gris=Buffer.alloc(octets);
  for(let y=0;y<288;y++)for(let n=0;n<16;n++){
    const i=3*(y*512+n*32);gris.fill(n*17,i,i+96);
  }
  const plan={...echantillon(),dessins:[{duree:2,coupe:false,rvb:gris.toString('base64')}],son:'silence',accent:0,anime4k:true};
  let revision=null;
  for(const [largeur,fps] of [[1920,25],[3840,60]]){
    const cible={...plan,largeur,fps};
    ({revision}=await demander('enregistrer',{revision,plan:cible}));
    const r=await resultat(await demander('calculer',{revision}));
    const {out}=await lancer(FFMPEG,['-v','error','-i',fichierApercu(P,r.id),'-vf','scale=512:288:flags=area:out_range=full,format=rgb24',
      '-frames:v','1','-f','rawvideo','pipe:1']);
    assert.equal(out.length,octets);
    for(let n=0;n<16;n++){
      const i=3*(144*512+n*32+16);
      for(const canal of out.subarray(i,i+3))assert(Math.abs(canal-n*17)<5,'Les gris ont changé dans le film de largeur '+largeur+'.');
    }
    assert.equal(r.bilan.images,2);assert.equal(r.bilan.fps,fps);
  }
  console.log('✓ Seize gris conservés à quatre niveaux près, avec Anime4K en Full HD et en 4K à 60 i/s.');
}
async function verifierFenetre(){
  const {changerReglages}=await import('../lib/reglages.mjs');
  const {demarrerServeur}=await import('../lib/serveur.mjs');
  changerReglages({tuto_vu:true,accueil_vu:true});
  const P=projet('Atelier du lac');
  const cle=randomBytes(24).toString('hex');
  const ctx={P,file,natif:false,app:false,projetVivant:x=>P.racine===path.resolve(x)?P:null,fermer(){ctx.P=null;}};
  ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
  const origine='http://127.0.0.1:'+serveur.address().port;
  const clic=s=>({clic:s}),voir=s=>({jusqua:'!!document.querySelector('+JSON.stringify(s)+')',max:10000});
  const b=s=>clic('[data-an='+s+']'),page=s=>clic('[data-an-page='+s+']');
  const preuve=nom=>env.DERUSH_ESSAI_CAPTURES?{capture:path.join(env.DERUSH_ESSAI_CAPTURES,nom+'.png')}:{attendre:30};
  if(env.DERUSH_ESSAI_CAPTURES)fs.mkdirSync(env.DERUSH_ESSAI_CAPTURES,{recursive:true});
  const debut=[voir('#ecran-montage:not(.cache)'),{attendre:800},{js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=anime]'),
    clic('[data-onglet=anime]'),voir('[data-an-index="15"]'),{attendre:250}];
  async function essayer(nom,largeur,hauteur,gestes){
    const f=path.join(T,nom+'.json');fs.writeFileSync(f,JSON.stringify([...debut,...gestes]));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',origine+'/?c='+cle,f,String(largeur),String(hauteur)],
      {env:{...env,TMPDIR:dossier('profil-'+nom),DERUSH_ESSAI_TACTILE:'1'},cwd:base,windowsHide:true,timeout:240000});
    console.log(stdout.trim());assert.doesNotMatch(stdout,/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    return stdout;
  }
  const tailles={js:'[innerWidth,innerHeight,...[".realisation",".real-corps",".an-atelier"].map(s=>{const b=document.querySelector(s);return b&&[b.clientWidth,b.scrollWidth,b.clientHeight,b.scrollHeight]})]',dire:'Dimensions'};
  const verif=(s,nom)=>({js:'(()=>{if(!('+s+'))throw Error('+JSON.stringify(nom)+')})()'});
  const pret={jusqua:'!document.querySelector(".an-atelier")?.inert',max:30000};
  const source='document.querySelector("[data-an-cadre]")';
  const changer=(k,v)=>({js:`(()=>{const e=document.querySelector('[data-an-val="${k}"]');e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`});
  const chercher=s=>'document.querySelector('+JSON.stringify(s)+')';
  const valeur=s=>chercher(s)+'.value';
  const repere=(x,y)=>`(()=>{const z=${source}.getBoundingClientRect();return {x:z.left+z.width*${x},y:z.top+z.height*${y}}})()`;
  const relire=k=>clic('[data-relire='+k+']');
  const controlerLargeur=verif('document.querySelector(".real-corps").scrollWidth<=document.querySelector(".real-corps").clientWidth','Débordement sur la droite');
  await essayer('petit',390,844,[tailles,controlerLargeur,preuve('04-etroit'),
    verif(chercher('.an-bande')+'.getBoundingClientRect().bottom<innerHeight','Impossible de sélectionner un dessin.'),
    page('mouvement'),controlerLargeur,page('sortie'),controlerLargeur,
    changer('largeur',512),b('calculer'),voir('.an-film'),pret,{jusqua:'document.querySelector(".an-film")?.readyState>=2'},
    controlerLargeur,preuve('05-etroit'),clic('[data-lecture=lire]'),{jusqua:'document.querySelector(".an-film").ended'}]);
  const gestes=[
    tailles,controlerLargeur,preuve('01-dessin'),
    {js:'window.avant='+source+'.toDataURL();void 0'},
    {glisser:{de:repere(.15,.16),vers:repere(.35,.34)}},
    verif('avant!=='+source+'.toDataURL()','Le trait est absent.'),
    b('annuler'),verif('avant==='+source+'.toDataURL()','Le trait est resté.'),
    b('refaire'),verif('avant!=='+source+'.toDataURL()','Le trait n’est pas revenu.'),b('annuler'),
    changer('duree',5),clic('[data-an-val=coupe]'),page('mouvement'),
    verif(chercher('[data-an=animer]')+'.disabled&&'+chercher('[data-an-raison]')+'.textContent.includes("coupe")','Une coupe n’est pas protégée.'),
    page('dessin'),clic('[data-an-val=coupe]'),b('dupliquer'),voir('[data-an-index="16"]'),
    b('retirer'),b('debut'),verif(valeur('[data-an-val=duree]')+'==="5"','Mauvaise durée de la première pose.'),
    {js:`(async()=>{
      const f=document.querySelector('[data-an-fichier]');f.click=()=>{};
      document.querySelector('[data-an=retour]').click();
      const c=document.createElement('canvas');c.width=512;c.height=288;
      const g=c.getContext('2d');g.drawImage(${source},0,0);g.fillStyle='#ff0000';g.fillRect(10,10,5,5);
      const liste=new DataTransfer();
      liste.items.add(new File([await new Promise(ok=>c.toBlob(ok))],'Dessin.0001.png',{type:'image/png'}));
      f.files=liste.files;f.dispatchEvent(new Event('change'));
    })()`},pret,
    verif(`${source}.getContext("2d").getImageData(11,11,1,1).data[0]===255&&${valeur('[data-an-val=duree]')}==="5"`,'Retour numéroté incorrect.'),
    b('annuler'),
    {js:`(()=>{
      const f=document.querySelector('[data-an-fichier]');
      window.ouvrirPlan=(rvb)=>{
        document.querySelector('[data-an=ouvrir]').click();
        const plan={nom:'Ma reprise',fps:25,largeur:512,anime4k:false,son:'carillon',accent:0,pas:2,texte:'',
          mouvement:12,graine:148,etapes:16,dessins:[{duree:7,coupe:false,rvb}]};
        const liste=new DataTransfer();
        liste.items.add(new File([JSON.stringify({format:'derush-dessin',version:1,plan})],'Plan.derush.json',{type:'application/json'}));
        f.files=liste.files;f.dispatchEvent(new Event('change'));
      };
      ouvrirPlan('AAAA'.repeat(512*288));
    })()`},pret,
    verif(`document.querySelectorAll('[data-an-index]').length===1&&${valeur('[data-an-val=duree]')}==='7'&&${valeur('[data-an-val=nom]')}==='Ma reprise'`,'La feuille autonome n’a pas été lue.'),
    {js:`ouvrirPlan('incomplet')`},pret,
    verif(`document.querySelectorAll('[data-an-index]').length===1&&${valeur('[data-an-val=duree]')}==='7'`,'Un fichier incomplet a changé le plan.'),
    b('annuler'),verif('avant==='+source+'.toDataURL()','Les dessins ne sont pas revenus après annulation de la reprise.'),
    changer('duree',2),page('mouvement'),b('cles'),
    verif('document.querySelectorAll("[data-an-index]").length===2','Il faut garder les deux extrémités.'),
    preuve('02-animer'),b('annuler'),page('dessin'),clic('[data-an-index="7"]'),b('apres'),
    verif(chercher('[data-an-index="8"] .ic')+'!==null','Le repère n’a pas suivi le dessin.'),b('annuler'),
    b('debut'),b('lire'),{attendre:350},
    verif(chercher('[data-an=lire]')+'.title==="Pause"&&'+valeur('[data-an-tete]')+'>0','La lecture ne progresse pas.'),
    b('lire'),b('debut'),page('sortie'),preuve('03-sortie'),
    changer('nom','Premier envol <test>'),changer('largeur',512),
    b('calculer'),voir('.an-film'),pret,{jusqua:'document.querySelector(".an-film")?.readyState>=2'},
    preuve('04-film'),verif('document.querySelectorAll("[data-an-vue]").length===9&&!document.querySelector(".an-atelier test")','Planche ou titre incorrect.'),
    clic('[data-lecture=boucle]'),clic('[data-lecture=son]'),clic('[data-lecture=lire]'),
    {jusqua:'document.querySelector(".an-film").currentTime>.18'},
    verif('document.querySelector(".an-film").loop&&document.querySelector(".an-film").muted&&Number(document.querySelector(".an-commandes input").value)>1','Boucle, compteur ou sourdine incorrects.'),
    clic('[data-lecture=boucle]'),clic('[data-lecture=son]'),
    {js:`(()=>{const e=document.querySelector('.an-commandes input');e.value='6';e.dispatchEvent(new Event('input'))})()`},
    {jusqua:'document.querySelector(".an-film").paused&&!document.querySelector(".an-film").seeking'},
    verif('document.querySelector("[data-indice-film]").textContent.startsWith("Image 6 ·")','Le curseur ne retrouve pas la bonne image.'),
    relire('loupe'),
    {js:`(()=>{const e=document.querySelector('[data-an-loupe]');
      window.grosPlan=()=>document.querySelector('[data-an-original]').toDataURL();
      window.premierDetail=grosPlan();e.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',shiftKey:true}));
    })()`},
    verif('premierDetail!==grosPlan()','Loupe immobile.'),
    {js:`window.detailSuivant=document.querySelector('[data-an-final]').toDataURL();void 0`},
    clic('[data-an-vue="16"]'),{attendre:250},
    {jusqua:`!document.querySelector('.an-film').seeking&&detailSuivant!==document.querySelector('[data-an-final]').toDataURL()`,max:5000},
    verif('document.querySelector(".an-film").paused&&!document.querySelector(".an-film").controls','Le lecteur de la loupe reste actif.'),
    controlerLargeur,preuve('04-detail'),relire('loupe'),
    verif('!document.querySelector(".an-film").controls&&document.querySelector("[data-lecture=lire]").offsetWidth>0','Les commandes de lecture sont absentes.'),
    {js:`document.querySelector('[data-annotation]').value='Vérifier <test> les ailes'`},relire('noter'),pret,voir('[data-debut="16"]'),
    verif('!document.querySelector(".an-atelier test")','Une note est devenue une balise.'),
    preuve('05-relecture'),relire('reporter'),voir('[data-an-revoir="8"]'),
    verif('!document.querySelector(".an-atelier test")&&document.querySelector("[data-an-revoir]").textContent.includes("<test>")','La retouche de la feuille est mal échappée.'),
    b('apres'),voir('[data-an-revoir="9"]'),b('debut'),clic('[data-an-revoir="9"]'),
    verif(chercher('[data-an-index="9"]')+'.getAttribute("aria-current")==="true"','Le point de reprise a perdu le dessin.'),
    clic('[data-an-fait]'),verif('document.querySelector("[data-an-suivi]").hidden','La retouche validée est toujours affichée.'),
    b('annuler'),voir('[data-an-revoir="9"]'),b('annuler'),voir('[data-an-revoir="8"]'),
    b('enregistrer'),pret,clic('[data-fin]'),{attendre:350},{js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=anime]'),
    clic('[data-onglet=anime]'),voir('[data-an-revoir="8"]'),clic('[data-an-revoir="8"]'),controlerLargeur,preuve('05-rappel'),
    page('sortie'),b('calculer'),voir('.an-film'),pret,{jusqua:'document.querySelector(".an-film")?.readyState>=2'},
    verif('!document.querySelector("[data-debut]")','Une retouche est devenue une preuve de relecture du nouveau rendu.'),
    clic('[data-an-vue="16"]'),relire('dessin'),
    verif(chercher('[data-an-index="8"]')+'.getAttribute("aria-current")==="true"','Le pointage ne retrouve pas le dessin.'),
    page('sortie'),b('relire'),relire('poser'),voir('[data-an-confirmation]:not([hidden])'),relire('non'),
    verif('derush.projet().sequence==="V1"','Vidéo modifiée avant confirmation.'),
    relire('poser'),relire('oui'),{jusqua:'derush.projet().sequence==="V2"',max:30000},
    {attendre:600},preuve('06-montage')
  ];
  await essayer('grand',1440,900,gestes);
  assert.equal(P.d.sequence,'V2');assert.equal(P.d.medias.length,2);
  assert.equal(P.d.montage[0].titre,'Premier envol <test>');
  assert.equal(P.d.superpositions.length,1);
  assert.equal(feuilleAnime(P).plan.dessins.length,16);
  assert.deepEqual(feuilleAnime(new Projet(P.racine)).plan.dessins[8].rappels,['Vérifier <test> les ailes']);
  console.log('✓ Les retouches suivent leur dessin après déplacement, annulation, réouverture et pose sur une nouvelle vidéo.');
  if(fenetreEquipee){
    const select={js:`(()=>{const e=document.querySelector('[data-an-exemple]');e.value='vent';e.dispatchEvent(new Event('change'))})()`};
    const retour=await essayer('moteurs',1440,900,[
      select,voir('[data-an-page=mouvement][aria-pressed=true]'),preuve('07-lanterne'),
      b('animer'),{attendre:3500},preuve('08-calcul'),
      clic('[data-fin]'),{attendre:800},{js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=anime]'),
      clic('[data-onglet=anime]'),
      {jusqua:'!!document.querySelector(".an-proposition:not([hidden])")',max:165000},pret,
      verif('document.querySelectorAll(".an-nouveau").length===14','Proposition incomplète.'),
      {js:`(()=>{const c=document.querySelector('[data-an-index="8"]');c.click();window.protege=${source}.toDataURL()})()`},
      verif(chercher('[data-an-decor]')+'.checked','Le décor doit rester fixe par défaut sur cet exemple.'),
      clic('[data-an-decor]'),pret,verif('protege!=='+source+'.toDataURL()','La protection du fond n’a pas changé.'),
      clic('[data-an-decor]'),pret,verif('protege==='+source+'.toDataURL()','La protection n’est pas reproductible.'),
      preuve('09-choix'),b('appliquer'),b('boucle'),voir('[data-an-index="29"]'),
      verif('document.querySelectorAll("[data-an-index]").length===30','L’aller-retour doit avoir 30 poses.'),
      page('sortie'),changer('largeur',3840),clic('[data-an-val=anime4k]'),preuve('10-4k'),
      b('calculer'),{jusqua:'document.querySelector(".an-film")?.readyState>=2',max:90000},pret,
      {js:'document.querySelector(".an-film").videoWidth',dire:'Largeur du rendu'},
      clic('[data-lecture=lire]'),{jusqua:'document.querySelector(".an-film").ended',max:12000},
      {js:'(()=>{const q=document.querySelector(".an-film").getVideoPlaybackQuality();return [q.totalVideoFrames,q.droppedVideoFrames]})()',dire:'Images du lecteur et images sautées'},
      verif('document.querySelector("[data-lecture=lire]").title==="Revoir"','La fin du film manque.'),
      clic('[data-lecture=lire]'),{attendre:980},preuve('11-lecture'),
      clic('[data-an-vue="31"]'),{attendre:350},preuve('12-relecture'),
      relire('loupe'),{attendre:150},controlerLargeur,preuve('12-detail-4k'),relire('loupe'),
      relire('poser'),relire('oui'),{jusqua:'derush.projet().sequence==="V3"',max:30000},{attendre:850},preuve('13-montage')
    ]);
    assert.match(retour,/Largeur du rendu : 3840/);
    const fin=feuilleAnime(P).plan;
    assert.equal(fin.dessins.length,30);assert.equal(fin.son,'carillon');assert.equal(fin.largeur,3840);
    assert.equal(P.d.sequence,'V3');
    assert.equal(fin.dessins[0].duree,3);assert.equal(fin.dessins[15].duree,3);
    for(let i=1;i<15;i++)assert(fin.dessins[i].rvb.equals(fin.dessins[30-i].rvb));
    console.log('✓ Calcul retrouvé après fermeture de la rubrique, comparaison du décor, aller-retour, lecture de la 4K et vidéo V3.');
  }
  console.log('✓ Dessin et reprise PNG, coupe, lecture, 9 vues, annotation, nouvelle vidéo dans Chrome à 1440 et contrôle à 390 pixels.');
}


if(moteurs){
  dossier('support/moteurs');fs.symlinkSync(moteurs,dossierAnime,'junction');
}
try{
  verifierDonnees();
  await verifierCommandes();
  if(avecMoteurs||process.argv.includes('--rendu')){
    await verifierRendu();
    await verifierUneImage();
    await verifierInterruption();
  }
  if(avecMoteurs){await verifierMoteurs();await verifierTeintes();}
  if(fenetreEquipee||process.argv.includes('--interface'))await verifierFenetre();
}finally{
  serveur?.close();serveur?.closeAllConnections();
  for(const id of ids)await retirerAnime(id);
  if(moteurs)fs.unlinkSync(dossierAnime);
  await effacer(T);
}
