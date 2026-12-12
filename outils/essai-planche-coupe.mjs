// Planches de lecture, extraits sonores et sélection pour le monteur.
// Seules les mires de ce dossier d’essai sont ouvertes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const racine=fs.mkdtempSync(path.join(os.tmpdir(),'derush-planche-'));
Object.assign(process.env,{DERUSH_SUPPORT:path.join(racine,'support'),DERUSH_BIBLIOTHEQUE:path.join(racine,'bibliotheque'),
  DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1',DERUSH_CLAUDE:'sans',DERUSH_CODEX:'sans',DERUSH_AGY:'sans'});
const {Projet}=await import('../lib/projet.mjs');
const {ffmpeg,FFMPEG,lancer}=await import('../lib/outils.mjs');
const {analyserRushes}=await import('../lib/derushage.mjs');
const {plancheCoupe,voirPlanche,preparerPassages,retirerAnciensPassages}=await import('../lib/planche-coupe.mjs');
const P=new Projet(path.join(racine,'projet'));
const projet=()=>fs.readFileSync(P.fichier);
try {
  const mire=path.join(racine,'mire.mp4');
  await ffmpeg(['-v','error','-f','lavfi','-i','color=orange:s=240x134:r=25:d=9','-f','lavfi','-i','sine=frequency=467:duration=9',
    '-c:v','libx264','-preset','ultrafast','-c:a','aac',mire]);
  const ids=[];
  for(let n=1;n<=7;n++){
    const id='M'+n, chemin=path.join(racine,'Été d’essai '+n+'.mp4');
    fs.copyFileSync(mire,chemin);
    const m={id,chemin,type:'video',nom:path.basename(chemin),largeur:240,hauteur:134,duree:9,fps:25,etat:'pret',audio:n<7};
    P.d.medias.push(m);ids.push(id);
    fs.writeFileSync(path.join(P.dossierMedia(id),'gemini.json'),JSON.stringify({
      index:{repliques:[{de:.3,a:8.7,texte:'Ce trajet prend '+n+' heures à pied.'}],
        moments:n===7?[{de:0,a:8,image:'La rue orange de nuit.'}]:[]}}));
  }
  P.sauver();
  const intact=projet();
  const r=await analyserRushes(P,{duree:90,limite:60});
  const passages=ids.map(media=>r.passages.find(p=>p.media===media && (media==='M7'?p.role==='illustration':p.texte))?.reference);
  assert(passages.every(Boolean));
  const choix={reference:r.reference,passages};
  await assert.rejects(plancheCoupe(P,{...choix,debut:-1}),/page/);
  await assert.rejects(plancheCoupe(P,{...choix,debut:7}),/page/);
  await assert.rejects(plancheCoupe(P,{...choix,limite:7}),/page/);
  await assert.rejects(plancheCoupe(P,{...choix,passages:[passages[0],passages[0]]}),/différents/);
  await assert.rejects(plancheCoupe(P,{...choix,passages:['R0']}),/sélection/);
  await assert.rejects(plancheCoupe(P,choix,{annule:()=>true}),/interrompue/);
  const premier=plancheCoupe(P,{...choix,son:true});
  await assert.rejects(plancheCoupe(P,choix),/déjà/);
  const {image,son,donnees}=await premier;
  assert.equal(image.readUInt16BE(0),0xffd8);
  assert.equal(donnees.suivant,6);assert.equal(donnees.total,7);
  assert.equal(donnees.lignes.length,6);
  assert.equal(donnees.images_absentes,0);
  assert(donnees.lignes.every(p=>p.temps_source.length===3 && p.temps_source.every(t=>t>p.entree && t<p.sortie)));
  assert(!JSON.stringify(donnees).includes(racine));
  assert.equal(son.toString('ascii',0,4),'RIFF');assert.equal(son.readUInt32LE(40),36*32000);
  assert.equal(donnees.son_s,36);
  assert.equal(donnees.lignes[4].ecoute.incomplete,true);
  assert.equal(donnees.lignes[5].ecoute,'limite');
  const pixels=await lancer(FFMPEG,['-v','error','-i','pipe:0','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{entree:image});
  assert.equal(pixels.out.length,donnees.case.largeur*3*donnees.case.hauteur*6*3);
  const centre=(donnees.case.largeur*3*(donnees.case.hauteur/2)+donnees.case.largeur/2)*3;
  assert(pixels.out[centre]>210 && pixels.out[centre+2]<30);
  console.log('✓ Six extraits, dix-huit images, 36 secondes maximum, bornes source, ordre, limite et interruption.');
  const fin=await plancheCoupe(P,{...choix,debut:donnees.suivant,son:true});
  assert.equal(fin.donnees.lignes.length,1);assert.equal(fin.donnees.suivant,null);
  assert.equal(fin.donnees.lignes[0].media,'M7');assert.equal(fin.donnees.lignes[0].ecoute,'muet');
  assert.equal(fin.son,null);
  const local=await voirPlanche(P,{...choix,son:true,limite:1});
  assert(local.jpeg.startsWith('/9j/') && !('son_s' in local));
  const dossier=path.join(racine,'atelier');
  fs.mkdirSync(dossier);
  fs.writeFileSync(path.join(dossier,'montage.json'),JSON.stringify({sources:[{id:'M2',type:'video'}]}));
  const fiche=await preparerPassages(P,dossier,{duree:22,ecoute:false});
  assert(fiche?.apercu?.lignes.length>0 && fiche.apercu.lignes.every(p=>p.media==='M2'));
  assert(!fiche.apercu.son && !fiche.reference);
  assert.deepEqual(fs.readdirSync(path.join(dossier,'contexte')).sort(),['derush-extraits.jpg','passages.json']);
  retirerAnciensPassages(dossier);
  assert.deepEqual(fs.readdirSync(path.join(dossier,'contexte')),[]);
  const joint=path.join(dossier,'contexte','derush-extraits.wav');
  fs.writeFileSync(joint,'enregistrement de la personne');
  const partiel=await preparerPassages(P,dossier,{duree:22,ecoute:true});
  assert(partiel && !partiel.apercu);
  retirerAnciensPassages(dossier);
  assert.equal(fs.readFileSync(joint,'utf8'),'enregistrement de la personne');
  const autre=path.join(dossier,'contexte','passages.json');
  fs.writeFileSync(autre,'{"autre":1}');
  retirerAnciensPassages(dossier);
  assert.equal(await preparerPassages(P,dossier,{duree:22,ecoute:true}),null);
  assert.equal(fs.readFileSync(autre,'utf8'),'{"autre":1}');
  console.log('✓ Les pièces jointes de même nom sont conservées.');
  const brut=P.media('M1');
  fs.renameSync(brut.chemin,brut.chemin+'.deplace');
  await assert.rejects(plancheCoupe(P,{...choix,limite:1,son:true}),/déplacé/);
  assert.deepEqual(intact,projet());
  console.log('✓ Page suivante, plan muet, aperçu sans son, dossier de montage limité à ses sources et rush déplacé.');
} finally {
  if(path.dirname(racine)===path.resolve(os.tmpdir()) && path.basename(racine).startsWith('derush-planche-'))
    fs.rmSync(racine,{recursive:true,force:true,maxRetries:5});
}
