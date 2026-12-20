// Avec --rendu, utiliser DERUSH_SUPPORT d'essai et le moteur déjà installé (voir AGENTS.md).
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
const avecRendu=process.argv.includes('--rendu');
if(avecRendu && !process.env.DERUSH_SUPPORT) throw Error('Donne un dossier DERUSH_SUPPORT d’essai, avec son moteur.');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fragments-'));
process.env.DERUSH_SUPPORT ||= path.join(tmp,'support');
process.env.DERUSH_CLAUDE=process.env.DERUSH_CODEX=process.env.DERUSH_AGY=path.join(tmp,'absent.cjs');
const {decouperRendu,fragmentsDuProjet}=await import('../lib/fragments-rendu.mjs');
const {effacer,FFPROBE,lancer}=await import('../lib/outils.mjs');
const m={sortie:{fps:30,images:361,largeur:640,hauteur:360},style:{},montage:[0,6].map((s,i)=>({
  debut:{s},fin:{s:s+6},id:'P'+(i+1),fichier:{chemin:'plans/'+i},son:{}})),superpositions:[],habillage:{effets:[]}};
const plans=new Map([['plans/0','a'],['plans/1','b']]);
const cles=()=>decouperRendu(m,[],{plans,fixes:[]},1).map(x=>x.cle);
try {
  const avant=cles();
  assert.equal(avant.length,2);
  plans.set('plans/0','c');
  assert.equal(cles()[1],avant[1]);
  assert.notEqual(cles()[0],avant[0]);
  m.montage[0].son.apres_s=1;
  assert.notEqual(cles()[1],avant[1]);
  delete m.montage[0].son.apres_s;
  m.montage[0].transition_apres_s=.1;
  assert.notEqual(cles()[1],avant[1]);
  m.habillage.effets.push({modele:'titre',reglages:{texte:'A'},debut:{s:5.8},fin:{s:7}});
  const titre=cles();
  m.habillage.effets[0].reglages.texte='B';
  assert.ok(cles().every((c,i)=>c!==titre[i]));
  console.log('✓ Bornes à l’image, rush modifié, son qui déborde, transition et titre à cheval.');
  if(avecRendu){
    const {creerVideo,etatRendu}=await import('../lib/rendu.mjs');
    const {Projet}=await import('../lib/projet.mjs');
    const {preparerJapon,sourcesJapon}=await import('../lib/demonstration.mjs');
    assert.ok(etatRendu().ok,'Moteur de rendu manquant');
    const P=new Projet(path.join(tmp,'train'));
    await preparerJapon(P,sourcesJapon());
    const rendre=async()=>{
      const r=await creerVideo(P,{reutiliser:true,echelle:.25,lufs:null});
      console.log(r.nom,r.fragments);
      const {out}=await lancer(FFPROBE,['-v','error','-show_streams','-of','json',r.video]);
      const pistes=JSON.parse(out).streams;
      assert.equal(Number(pistes[0].nb_frames),480);
      assert.ok(Math.abs(Number(pistes[1].duration)-16)<.03);
      return r;
    };
    const r=await rendre();
    assert.equal(r.fragments.calculees,480);
    P.d.montage[0].couleur={exposition:25};
    const b=await rendre();
    assert.equal(b.fragments.reprises,300);
    const c=await rendre();
    assert.equal(c.fragments.reprises,480);
    assert.ok((await fragmentsDuProjet(P)).nombre>=3);
    const {commandeRealisation,fichierApercu}=await import('../lib/realisation.mjs');
    const {FileDAttente}=await import('../lib/outils.mjs');
    const {cleProjetFenetre}=await import('../lib/commun.mjs');
    const file=new FileDAttente();
    const demander=a=>commandeRealisation(P,{video_attendue:P.d.sequence,projet_attendu:cleProjetFenetre(P.racine),...a},{file});
    const {travail}=await demander({action:'apercu',de:2.5,a:3.5});
    await file.vide();
    const etat=await demander({action:'suivre',id:travail});
    assert.equal(etat.etat,'fini',etat.erreur);
    const film=fichierApercu(P,etat.resultat.apercu);
    assert.ok(film&&fs.statSync(film).size>5000);
    assert.equal(fichierApercu(P,'../autre'),null);
    const {out}=await lancer(FFPROBE,['-v','error','-show_streams','-of','json',film]);
    assert.equal(Number(JSON.parse(out).streams[0].nb_frames),30);
    assert.equal(fs.readdirSync(path.join(P.racine,'vidéos')).filter(x=>x.endsWith('.mp4')).length,3);
    await effacer(path.dirname(film));
    console.log('✓ Aperçu de 30 images autour de la coupe, sans créer de livraison.');
    const lieux=[{nom:'Osaka',lat:34.69,lon:135.5},{nom:'Tokyo',lat:35.68,lon:139.77}];
    const carte=await demander({action:'carte-voir',lieux});
    await demander({action:'carte-poser',lieux,signature:carte.signature,confirme:true,debut:0,duree:2});
    const pre=await demander({action:'apercu',de:0,a:1});
    await file.vide();
    const calcule=await demander({action:'suivre',id:pre.travail});
    assert.equal(calcule.etat,'fini',calcule.erreur);
    const carteMp4=fichierApercu(P,calcule.resultat.apercu);
    const {FFMPEG}=await import('../lib/outils.mjs');
    const images=await lancer(FFMPEG,['-v','error','-i',carteMp4,'-vf','fps=2,scale=256:144','-pix_fmt','rgb24','-f','rawvideo','-']);
    const pixels=images.out;
    assert.equal(pixels.length,2*256*144*3);
    let fond=0,changements=0;
    for(let i=0;i<pixels.length/2;i+=3){
      if(Math.hypot(pixels[i]-10,pixels[i+1]-31,pixels[i+2]-44)<12)fond++;
      if(Math.abs(pixels[i]-pixels[pixels.length/2+i])>60)changements++;
    }
    assert.ok(fond>2000&&changements>15,JSON.stringify({fond,changements}));
    console.log('✓ La carte du Japon est bien animée dans le MP4.',{fond,changements});
    await effacer(path.dirname(carteMp4));
    const vide=await fragmentsDuProjet(P,{vider:true});
    assert.equal(vide.nombre,0);
    console.log('✓ Trois exports du film de 16 s, son, images, retouche puis réemploi complet et nettoyage.');
  }
} finally {
  if(process.env.DERUSH_GARDER_RENDU==='1')console.log(tmp);
  else await effacer(tmp);
}
