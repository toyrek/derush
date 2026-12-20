// Une pancarte de test, une zone en mouvement et un son synthétique. Rien ne sort du PC.
// --vision lit aussi la pancarte avec le moteur du dossier ESSAI_VISION_SUPPORT.
// --visage <image> ajoute le test sur la photo fixe astronaut.png de scikit-image.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-protection-'));
const env=process.env,vision=process.argv.includes('--vision');
if(vision&&!env.ESSAI_VISION_SUPPORT)throw Error('Indique le dossier de test ESSAI_VISION_SUPPORT.');
env.DERUSH_SUPPORT=vision?env.ESSAI_VISION_SUPPORT:path.join(T,'support');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_BIBLIOTHEQUE=path.join(T,'bibliotheque');
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,FFMPEG,lancer,effacer}=await import('../lib/outils.mjs');
const {positionMasque,corrigerPoint,lireMasques}=await import('../public/masques.js');
const {natureSensible,assemblerMasques}=await import('../lib/suivi-masques.mjs');
const {commandeRealisation}=await import('../lib/realisation.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
const {cleProjetFenetre}=await import('../lib/commun.mjs');
try{
  const P=new Projet(path.join(T,'essai'));P.sauver();
  const file=new FileDAttente();
  const nom='panneau.mp4',dossier=path.join(P.racine,'vidéos'),fichier=path.join(dossier,nom);
  fs.mkdirSync(dossier,{recursive:true});
  const etiquette=vision?",drawtext=fontcolor=black:fontsize=39:text='TEST@EXAMPLE.ORG':x=68:y=235,drawtext=fontcolor=black:fontsize=44:text='AA-123-BB':x=330:y=26":'';
  await lancer(FFMPEG,['-v','error','-nostdin','-f','lavfi','-i','color=white:size=640x360:rate=25:d=3',
    '-f','lavfi','-i','color=red:size=80x80:rate=25:d=3,drawgrid=width=20:height=20:color=black:thickness=4',
    '-f','lavfi','-i','sine=frequency=445:duration=3','-filter_complex',"[0:v][1:v]overlay=x='40+100*t':y=80"+etiquette,
    '-map','2:a','-c:a','aac','-c:v','libx264','-pix_fmt','yuv420p',fichier]);
  const film={nom,revision:fichierLivre(P,nom)};
  const action=async(geste,donnees={})=>{
    const reponse=await commandeRealisation(P,{video_attendue:P.d.sequence,projet_attendu:cleProjetFenetre(P.racine),film,action:'protection-'+geste,...donnees},{file});
    if(!reponse.travail)return reponse;
    await file.vide();
    const suite=await commandeRealisation(P,{video_attendue:P.d.sequence,projet_attendu:cleProjetFenetre(P.racine),action:'suivre',id:reponse.travail},{file});
    if(suite.etat!=='fini')throw Error(suite.erreur||suite.etat);
    return suite.resultat;
  };
  assert.equal(natureSensible('AA-123-BB'),'Plaque');
  assert.equal(natureSensible('Adresse à cacher'),'Adresse');
  assert.equal(natureSensible('test@example.org'),'Adresse');
  assert.equal(natureSensible('35.697, 139.712'),'Coordonnées');
  assert.equal(natureSensible('06 00 00 00 00'),'Numéro');
  assert.equal(natureSensible('Le train de 16 h 30'),null);
  const reperes=assemblerMasques([0,.02,.05,.07].map(t=>({visages:[[.1+t,.1,.1,.1,.9],[.7,.45,.2,.26,.95]],
    lignes:[{t:'test@example.org',x:.1,y:.7,l:.4,h:.1}]})),{debut:0,fin:1,ips:4});
  assert.equal(reperes.length,3);assert.equal(reperes[0].points.length,4);
  assert.ok(!JSON.stringify(reperes).includes('example.org'));
  assert.ok(!reperes.some(p=>p.retenu));
  assert.deepEqual(lireMasques(reperes,3).map(m=>m.type),['Visage','Visage','Adresse']);
  console.log('✓ Association de deux visages simulés, plaques, coordonnées et textes. Aucune chaîne lue dans les masques.');
  const depart={x:.045,y:.19,l:.16,h:.31};
  const suivi=await action('suivre',{debut:0,fin:2.9,boite:depart});
  assert.ok(suivi.points.length>=18,JSON.stringify(suivi));
  assert.ok(suivi.points.at(-1).x>.36,JSON.stringify(suivi));
  const masque={type:'Zone libre',marge:.15,retenu:true,style:'opaque',debut:0,fin:3,points:suivi.points};
  corrigerPoint(masque,1.5,{...depart,x:.28});
  assert.equal(positionMasque(masque,1.5,false).x,.28);
  assert.throws(()=>lireMasques([{...masque,points:[{...depart,x:NaN,t:0}]}],3));
  const second={...masque,style:'flou',points:[{t:0,x:0,y:.62,l:.99,h:.22}]};
  const r=await action('enregistrer',{masques:[masque,second]});
  await assert.rejects(action('exporter',{revision:r.revision}),/Vérifie/);
  const copie=await action('exporter',{revision:r.revision,confirme:true});
  assert.equal(fichierLivre(P,nom),film.revision);
  assert.equal(fs.readdirSync(dossier).length,2);
  assert.notEqual(copie.revision,film.revision);
  const {out}=await lancer(FFMPEG,['-v','error','-i',path.join(dossier,copie.nom),'-vf','fps=4,scale=160:90','-pix_fmt','gray','-f','rawvideo','-']);
  assert.equal(out.length,160*90*12);
  for(let i=0;i<12;i++){
    const valeur=(x,y)=>out[i*160*90+y*160+x];
    assert.ok(valeur(20+Math.floor((i+.5)*6.25),30)<10,'Masque absent à l’image '+i);
    assert.ok(valeur(150,30)>240);
  }
  console.log('✓ Suivi du panneau, correction manuelle, relecture sur 12 images, deux styles de masques et piste sonore sur le MP4 distinct.');
  if(vision){
    const resultat=await action('detecter',{revision:r.revision,debut:0,fin:2});
    assert.equal(resultat.images,8);
    assert.ok(resultat.masques.some(m=>m.type==='Adresse'),JSON.stringify(resultat).slice(0,600));
    assert.ok(!JSON.stringify(resultat).includes('EXAMPLE'));
    assert.ok(resultat.masques.some(m=>m.type==='Plaque'),JSON.stringify(resultat).slice(0,600));
    assert.ok(!JSON.stringify(resultat).includes('123-BB'));
    console.log('✓ Moteur Vision hors ligne. Adresse et plaque fictives repérées sur le film synthétique.');
    if(process.argv.includes('--visage')){
      const {analyserProtection}=await import('../lib/protection-film.mjs');
      const photo=path.resolve(process.argv[process.argv.indexOf('--visage')+1]);
      const {masques,images}=await analyserProtection(photo,{debut:0,fin:.2},()=>{},new AbortController().signal);
      assert.equal(images,1);
      const visage=masques.find(m=>m.type==='Visage');
      assert.ok(visage&&!visage.retenu);
      const {x,y,l,h}=visage.points[0];
      assert.ok(x<.44&&x+l>.44&&y<.22&&y+h>.22);
      console.log('✓ La détection retrouve le visage sur la photo fixe de référence. Le masque reste à valider.');
    }
  }
}finally{await effacer(T);}
