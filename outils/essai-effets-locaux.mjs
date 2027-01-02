// Extraits synthétiques et véritables calculs locaux. Aucun compte, aucune installation implicite.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {FFMPEG,lancer} from '../lib/outils.mjs';
import {atelierLocal,rendreEffetLocal} from '../lib/effets-locaux.mjs';
import {effetsLocaux,choixLocal} from '../lib/effets-filtres.mjs';
import {relireEffet} from '../lib/effets-controle.mjs';
import {preparerExtrait,composerClip,normaliserPhoto} from '../lib/higgsfield-media.mjs';
import {etatSam} from '../lib/effets-sam.mjs';
import {etatEffaceur} from '../lib/effaceur.mjs';
import {sonder} from '../lib/medias.mjs';

const ff=async(...args)=>(await lancer(FFMPEG,['-nostdin','-v','error','-n',...args])).out;
const entree=['-f','lavfi','-i'];
const zone={x:.25,y:.25,w:.5,h:.5};
const choix={media:'M1',debut:0,secondes:1,zone,fond:'M2'};
async function decor(t) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-effets-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  const video=path.join(d,'source.mp4'),image=path.join(d,'fond.png');
  await ff(...entree,'color=c=0x00ff00:size=480x270:r=24:d=2,drawbox=x=135:y=78:w=210:h=112:color=0xff0000:t=fill',
    ...entree,'sine=frequency=300:duration=2','-metadata','title=ne-pas-transmettre','-c:v','libx264','-c:a','aac',video);
  await ff(...entree,'color=c=blue:size=480x270','-frames:v','1',image);
  const P={racine:d,d:{sequence:'V1',medias:[{id:'M1',type:'video',duree:2,chemin:video},{id:'M2',type:'image',chemin:image}]}};
  const sortie=()=>fs.mkdtempSync(path.join(d,'calcul-'));
  return {P,d,video,image,sortie};
}
async function pixels(f,instant=.6) {
  const b=await ff(...(instant>0?['-ss',String(instant)]:[]),'-i',f,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1');
  return (x,y)=>[...b.subarray((y*480+x)*3,(y*480+x)*3+3)];
}
const rouge=p=>p[0]>210&&p[1]<40&&p[2]<40,bleu=p=>p[2]>210&&p[0]<40&&p[1]<40;
test('Les réglages ne contiennent ni chemin, ni expression, ni transparence sur un cache',()=>{
  for(const a of [{effet:'lumiere',force:'0.3'},{effet:'cache',zone:{...zone,y:-1}},{effet:'vert',fond:'C:\\test.txt'},
    {effet:'decor',objet:'sam',points:[[.2,.2,9]]},{effet:'camera',style:'constructor'},{effet:'camera',style:'1,eval=frame'}])
    assert.throws(()=>choixLocal({...choix,...a}));
});
test('Le contrôle compare les couleurs affichées entre une source SD et un export BT.709',async t=>{
  const {P,d,video}=await decor(t),copie=path.join(d,'conversion.mp4');
  await ff('-i',video,'-vf','scale=in_color_matrix=bt601:out_color_matrix=bt709','-colorspace','bt709',
    '-t','1','-c:v','libx264','-crf','8','-c:a','aac',copie);
  const r=await relireEffet(P,{...choix,complet:true},copie,{zone:{x:.4,y:.4,w:.2,h:.2}},()=>true);
  assert.equal(r.images,24);
  assert.ok(r.son_present);
  assert.ok(r.maximum<3,r.texte);
  assert.ok(r.couleur.maximum<3,r.texte);
});
test('Un produit rouge devenu vert à luminosité égale reste détectable par le contrôle RVB',async t=>{
  const {P,d}=await decor(t),copie=path.join(d,'autre-couleur.mp4');
  await ff(...entree,'color=c=0x008200:s=480x270:r=24:d=1','-c:v','libx264',copie);
  const r=await relireEffet(P,{...choix,complet:true},copie,{zone:{x:.4,y:.4,w:.2,h:.2}},()=>true);
  assert.ok(r.maximum<4,r.texte);
  assert.ok(r.couleur.maximum>110,r.texte);
  assert.equal(r.son_present,false);
  assert.match(r.texte,/Vérifie le son/);
});
test('Les recettes FFmpeg gardent le son, la durée et les pixels attendus',async t=>{
  const {P,sortie}=await decor(t);
  for(const f of effetsLocaux.filter(x=>!['decor','copie','retour'].includes(x.id)))await t.test(f.nom,async()=>{
    const d=sortie();
    const r=await rendreEffetLocal(P,{...choix,effet:f.id,fondu:.2,finZone:f.fixe?null:{x:.16,y:.2,w:.54,h:.57}},d);
    assert.ok(r.controle.audio);
    if(f.id==='fluidite')assert.equal(r.controle.fps,50);
    if(f.id==='recadrer')assert.ok(r.controle.largeur<r.controle.hauteur);
    if(['cache','incruster','vert','effacer'].includes(f.id)) {
      const px=await pixels(path.join(d,'effet.mp4'));
      if(f.id==='cache')assert.ok(px(240,130).every(x=>x<8));
      if(f.id==='incruster')assert.ok(bleu(px(240,130)));
      if(f.id==='effacer')assert.ok(px(240,130)[1]>200);
      if(f.id==='vert')assert.ok(bleu(px(12,12))&&rouge(px(240,130)));
    }
  });
});
test('LaMa retire un objet fixe tout en préservant le reste du plan et le son',{skip:!(await etatEffaceur()).ok},async t=>{
  const {P,sortie}=await decor(t),d=sortie();
  const a={...choix,effet:'effacer',style:'lama'};
  const r=await rendreEffetLocal(P,a,d);
  assert.ok(r.controle.audio);
  for(const instant of [.01,.88]) {
    const p=await pixels(path.join(d,'effet.mp4'),instant);
    const centre=p(242,136);
    assert.ok(centre[1]>centre[0]+70,JSON.stringify(centre));
    assert.ok(p(33,50)[1]>230);
  }
  assert.throws(()=>choixLocal({...a,finZone:zone}),/fixe/);
  assert.throws(()=>choixLocal({...a,zone:{x:0,y:.25,w:.45,h:.45}}),/fond/);
});
test('Palette locale stable sur une image de référence, force nulle neutre',async t=>{
  const {P,sortie}=await decor(t);
  const prendre=async force=>{
    const d=sortie();
    await rendreEffetLocal(P,{...choix,effet:'palette',force},d);
    const p=await pixels(path.join(d,'effet.mp4'),.5);
    return p(190,130);
  };
  const avant=await prendre(0),apres=await prendre(100);
  assert.ok(rouge(avant));
  assert.ok(apres[0]<avant[0]-10,JSON.stringify([avant,apres]));
});
test('Prise vide sur trépied, sans modèle. Le meuble fixe est protégé en plus du sujet mobile',async t=>{
  const {P,d,sortie}=await decor(t);
  const piece=path.join(d,'vide.png');
  await ff(...entree,'color=c=0x00ff00:size=480x270','-frames:v','1',piece);
  P.d.medias.push({id:'M3',type:'image',chemin:piece});
  const a={...choix,effet:'decor',personne:false,fond_initial:'M3'};
  const r=sortie();
  await rendreEffetLocal(P,a,r);
  const resultat=path.join(r,'effet.mp4'),fin=await pixels(resultat,.82);
  assert.ok(rouge(fin(190,123))&&bleu(fin(45,34))&&bleu(fin(125,75)));
  assert.ok((await sonder(resultat)).audio);
  const acteur=path.join(d,'acteur.mp4');
  await ff('-i',P.d.medias[0].chemin,...entree,'color=c=yellow:size=60x40:r=24:d=2',
    '-filter_complex','[0:v][1:v]overlay=x=30+90*t:y=22:shortest=1','-c:v','libx264',acteur);
  P.d.medias.push({id:'M4',type:'video',duree:2,chemin:acteur});
  const s=sortie();
  await rendreEffetLocal(P,{...a,media:'M4',fond_initial:'M1',objet:'forme',zone:{x:.28,y:.29,w:.44,h:.41}},s);
  const debut=await pixels(path.join(s,'effet.mp4'),.05),apres=await pixels(path.join(s,'effet.mp4'),.82);
  const jaune=p=>p[0]>210&&p[1]>210&&p[2]<40;
  assert.ok(jaune(debut(65,40))&&bleu(debut(145,40)));
  assert.ok(jaune(apres(145,40))&&bleu(apres(65,40))&&rouge(apres(230,136)));
  assert.throws(()=>choixLocal({...a,fond_initial:'M1'}));
  assert.throws(()=>choixLocal({...a,suivi:true}));
});
test('Un cadre entier est distinct de la zone. La copie envoyable est muette, le retour récupère le son',async t=>{
  const {P,image,sortie}=await decor(t),d=sortie();
  const a={mode:'clip',debut:.2,media:'M1',secondes:1};
  await assert.rejects(preparerExtrait(P,a,d));
  const e=await preparerExtrait(P,{...a,plan_complet:true},d);
  const f=e.fichiers[0];
  assert.ok(!(await sonder(f)).audio);
  fs.copyFileSync(f,path.join(d,'generation.mp4'));
  const r=path.join(d,'retour.mp4');
  await composerClip(d,e,r,'relight','16:9');
  assert.ok((await sonder(r)).audio);
  await normaliserPhoto(image,path.join(d,'fond.jpg'),'png','16:9');
});
// Vision et le navigateur de contrôle peuvent calculer en même temps que cet essai.
async function attendreEffet(local,P,id) {
  const fin=Date.now()+60_000;
  for(;;) {
    const r=local.fiche(P,id);
    if(r.etat!=='calcul')return r;
    if(Date.now()>=fin)assert.fail('Calcul local bloqué pendant une minute · '+r.effet);
    await new Promise(ok=>setTimeout(ok,50));
  }
}
test('Aller-retour externe sans transfert. Le rectangle protégé et le son reviennent du rush',async t=>{
  const {P,d}=await decor(t),ctx={P},local=atelierLocal(ctx,null,d);
  const calcul=a=>attendreEffet(local,P,local.creer(P,a).id);
  const passage={media:'M1',debut:.125,secondes:1.25};
  assert.throws(()=>local.creer(P,{...passage,effet:'copie'}));
  assert.throws(()=>local.creer(P,{...passage,effet:'copie',integral:true,zone}));
  const r=await calcul({...passage,effet:'copie',zone:{...zone,y:.17,h:.66},protection:{x:.45,y:.37,w:.1,h:.28}});
  assert.equal(r.etat,'fini',r.erreur);
  const f=local.fichier(P,r.id),info=await sonder(f);
  assert.equal(info.largeur,240);assert.equal(info.duree,1.25);assert.equal(!!info.audio,false);
  const pix=await ff('-i',f,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1');
  const centre=(info.largeur*Math.floor(info.hauteur/2)+120)*3;
  assert.ok(pix.subarray(centre,centre+3).every(n=>n<10));
  await assert.rejects(local.importer(P,r.id),/muette/);
  const chemin=path.join(d,'modification.mp4');
  await ff(...entree,'color=c=blue:size=240x'+info.hauteur+':r=24:d=1.25','-c:v','libx264',chemin);
  P.d.medias.push({id:'M3',type:'video',chemin});
  const retour={...passage,effet:'retour',copie:r.id,fond:'M3'};
  const g=await calcul(retour);
  assert.equal(g.etat,'fini',g.erreur);
  const produit=local.fichier(P,g.id),p=await pixels(produit);
  assert.ok((await sonder(produit)).audio && rouge(p(240,135)) && bleu(p(165,135)) && p(15,100)[1]>210);
  assert.equal((await calcul({...retour,debut:0})).etat,'echec');
  const plein=await calcul({...passage,effet:'copie',integral:true});
  assert.equal(plein.integral,true);
  assert.equal((await calcul({...retour,copie:plein.id})).etat,'echec');
  P.d.medias.push({id:'M4',type:'video',chemin:local.fichier(P,plein.id)});
  const retourPlein=await calcul({...retour,copie:plein.id,fond:'M4'});
  assert.equal(retourPlein.etat,'fini',retourPlein.erreur);
  P.d.sequence='V2';
  assert.throws(()=>local.creer(P,retour));
});
test('Un changement de vidéo arrête le calcul. Un rendu appartient à sa seule vidéo',async t=>{
  const {P,d}=await decor(t),ctx={P},local=atelierLocal(ctx,null,d);
  const lire=id=>attendreEffet(local,P,id);
  const a={...choix,effet:'camera'},premier=local.creer(P,a);
  assert.throws(()=>local.creer(P,a));
  P.d.revision=2;
  assert.equal((await lire(premier.id)).etat,'echec');
  const {id}=local.creer(P,a);
  assert.equal((await lire(id)).etat,'fini');
  assert.ok(fs.existsSync(local.fichier(P,id)));
  P.d.sequence='V2';
  assert.throws(()=>local.fichier(P,id));
  assert.throws(()=>local.fichier(P,'../'));
});
test('L’aperçu montre le masque avant la transition puis disparaît sans créer de film',async t=>{
  const {P,d}=await decor(t),ctx={P},local=atelierLocal(ctx,null,d);
  const a={...choix,effet:'decor',objet:'forme',personne:false,instant:.6,fondu:.2};
  const jpeg=await local.apercu(P,a);
  assert.equal(jpeg.readUInt16BE(0),0xffd8);
  const f=path.join(d,'essai.jpg');
  fs.writeFileSync(f,jpeg);
  const p=await pixels(f,0);
  assert.ok(rouge(p(189,131))&&bleu(p(410,21)),JSON.stringify([p(189,131),p(410,21)]));
  assert.deepEqual(local.historique(P),[]);
  await assert.rejects(local.apercu(P,{...a,effet:'copie'}));
  await assert.rejects(local.apercu(P,a,()=>false));
  assert.deepEqual(fs.readdirSync(path.join(d,'locaux')),[]);
});
test('Deux contours gardent une partie du rush et retirent une autre, y compris sans IA',async t=>{
  const {P,sortie}=await decor(t),d=sortie();
  const garder={action:'garder',contour:[[.03,.04],[.18,.04],[.17,.23],[.04,.23]]};
  const retirer={action:'retirer',contour:[[.36,.4],[.59,.4],[.59,.6],[.36,.6]]};
  const a={...choix,effet:'decor',objet:'forme',personne:false,corrections:[garder,retirer]};
  await rendreEffetLocal(P,a,d);
  for(const instant of [.01,.88]) {
    const ech=await pixels(path.join(d,'effet.mp4'),instant);
    assert.ok(ech(50,30)[1]>210);
    assert.ok(bleu(ech(220,133)));
    assert.ok(rouge(ech(305,130)));
    assert.ok(bleu(ech(424,75)));
  }
  for(const corrections of [[{action:'garder',contour:[[.9,.8]]}],[{...retirer,action:'url'}],
    [retirer,{...garder,contour:[[.2,.3],[1.3,1],[0,1]]}],Array(13).fill(garder),
    Array(5).fill({...garder,contour:Array(14).fill(garder.contour).flat()})])
    assert.throws(()=>choixLocal({...a,corrections}),/corrections/);
});
test('Même sans Vision, le vrai meuble demeure pendant un changement de fond au clic',async t=>{
  const {P,sortie}=await decor(t),d=sortie();
  const polygone=[[.26,.26],[.74,.26],[.74,.74],[.26,.74]];
  await rendreEffetLocal(P,{...choix,effet:'decor',objet:'forme',personne:false,instant:.4,fondu:.2,ambiance:'ambre',polygone},d);
  const resultat=path.join(d,'effet.mp4');
  const debut=await pixels(resultat,.22),fin=await pixels(resultat,.86);
  assert.ok(debut(45,34)[1]>200);
  assert.ok(rouge(fin(190,123)));
  assert.ok(fin(45,34)[2]>165&&fin(45,34)[1]<70);
  assert.ok(fin(128,74)[1]>190);
  assert.throws(()=>choixLocal({...choix,effet:'decor',instant:.5,fondu:.6}));
});
test('Le suivi optique refuse une surface sans points et suit une plaque texturée',{skip:!etatSam().vision},async t=>{
  const {P,sortie}=await decor(t);
  await assert.rejects(rendreEffetLocal(P,{...choix,effet:'cache',suivi:true,zone:{x:.4,y:.4,w:.15,h:.15}},sortie()),/Suivi perdu/);
  const d=sortie(),source=path.join(d,'plaque.mp4');
  await ff(...entree,'color=c=white:size=480x270:r=24:d=1',...entree,'testsrc2=s=120x54:r=24:d=1',
    '-filter_complex',"[0:v][1:v]overlay=x='100+140*t':y=100",'-c:v','libx264',source);
  P.d.medias[0].chemin=source;
  await rendreEffetLocal(P,{...choix,effet:'cache',suivi:true,zone:{x:.20,y:.35,w:.267,h:.23}},d);
  const brut=await ff('-i',path.join(d,'effet.mp4'),'-pix_fmt','gray','-f','rawvideo','pipe:1');
  assert.equal(brut.length,480*270*24);
  for(let i=0;i<24;i++)for(let y=107;y<145;y+=8)for(let x=112;x<207;x+=9)
    assert.ok(brut[i*480*270+y*480+x+Math.floor(i*140/24)]<22,'Plaque visible à l’image '+i);
});
test('SAM 2.1, silhouette fixe et changement progressif derrière le sujet',{skip:!etatSam().pret},async t=>{
  const {P,sortie}=await decor(t),d=sortie();
  await rendreEffetLocal(P,{...choix,effet:'decor',objet:'sam',personne:false,points:[[.45,.5,1]],fondu:.4},d);
  const resultat=path.join(d,'effet.mp4');
  const debut=await pixels(resultat,0),fin=await pixels(resultat,.8);
  assert.ok(debut(45,34)[1]>200);
  assert.ok(rouge(fin(190,123)));
  assert.ok(bleu(fin(45,34))&&bleu(fin(125,75)));
});
