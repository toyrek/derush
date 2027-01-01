// Extraits artificiels uniquement. Aucun accès à un compte, au réseau ou aux projets.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {FFMPEG, lancer} from '../lib/outils.mjs';
import {preparerExtrait, composerZone, zoneLocale} from '../lib/higgsfield-media.mjs';
import {sonder} from '../lib/medias.mjs';

test('La zone ne s’étend pas en dehors du choix', () => {
  const cadre = zoneLocale({x:.103,y:.151,w:.4,h:.6},1000,600);
  assert.deepEqual(cadre,{x:104,y:92,w:398,h:358});
  for (const z of [null,{x:0,y:0,w:1,h:1},{x:0,y:-1,w:.6,h:.5},{x:0,y:0,w:NaN,h:.5},{x:0,y:0,w:.5,h:.02}]) {
    assert.throws(() => zoneLocale(z,1000,600));
  }
});

test('Quatre secondes, référence nettoyée, son original et changement localisé', async t => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(),'derush-hf-media-'));
  t.after(() => fs.rmSync(dossier,{recursive:true,force:true}));
  const video = path.join(dossier,'source.mp4'), image = path.join(dossier,'produit.jpg');
  const resultat = path.join(dossier,'plan.mp4'), genere = path.join(dossier,'generation.mp4');
  const ff = async (...args) => (await lancer(FFMPEG,['-nostdin','-v','error','-n',...args],{cwd:dossier})).out;
  const mire = ['-f','lavfi','-i'];
  await ff(...mire,'color=c=white:size=640x360:r=30:d=6',...mire,'sine=frequency=300:duration=6',
    '-metadata','title=ne-pas-transmettre','-c:v','libx264','-c:a','aac',video);
  await ff(...mire,'color=c=red:size=384x216','-frames:v','1',image);
  const P = {d:{medias:[{id:'M1',type:'video',chemin:video},{id:'M2',type:'image',chemin:image}]}};
  const a = {media:'M1',image:'M2',debut:1,secondes:4,zone:{x:.25,y:.25,w:.5,h:.5}};
  await assert.rejects(preparerExtrait(P,{...a,debut:5},dossier), /fin du rush/);
  const extrait = await preparerExtrait(P,a,dossier);
  assert.equal(extrait.fichiers.length,2);
  assert.ok(!fs.readFileSync(extrait.fichiers[0]).includes('ne-pas-transmettre'));
  const info = await sonder(extrait.fichiers[0]);
  assert.deepEqual([info.largeur,info.hauteur,info.audio,info.duree],[320,180,null,4]);
  await ff(...mire,'color=c=black:size=640x360:r=24:d=4',...mire,'sine=frequency=1200:duration=4',
    '-c:v','libx264','-c:a','aac',genere);
  await composerZone(dossier,extrait,resultat);
  const blanc = await ff('-i',video,'-frames:v','1','-pix_fmt','gray','-f','rawvideo','-');
  const apres = await ff('-i',resultat,'-vf','fps=1','-pix_fmt','gray','-f','rawvideo','-');
  assert.equal(apres.length,4*640*360);
  for (let i=0;i<apres.length;i++) {
    const x=i%640, y=Math.floor(i/640)%360;
    if (x<158 || x>481 || y<88 || y>271) assert.ok(Math.abs(blanc[i%blanc.length]-apres[i])<=5);
    if (x===320 && y===180) assert.ok(apres[i]<8);
  }
  const son = await ff('-i',resultat,'-map','0:a:0','-ar','8000','-ac','1','-f','s16le','-');
  let cycles = 0;
  for(let i=2;i<son.length;i+=2) if(son.readInt16LE(i-2)<=0 && son.readInt16LE(i)>0) cycles++;
  assert.ok(Math.abs(cycles/4-300)<8, 'Le son devrait venir du rush initial.');
  fs.appendFileSync(extrait.fichiers[0],'modification');
  assert.equal(extrait.valide(),false);
});

test('Passage court, rectangle mobile et protection masquée avant et après le transfert', async t=>{
  const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-hf-mouvement-'));
  t.after(()=>fs.rmSync(dossier,{recursive:true,force:true}));
  const video=path.join(dossier,'source.mp4'),retour=path.join(dossier,'generation.mp4'),plan=path.join(dossier,'plan.mp4');
  const ff=async(...args)=>(await lancer(FFMPEG,['-nostdin','-v','error','-n',...args],{cwd:dossier})).out;
  const mire=(couleur,taille,duree,f)=>ff('-f','lavfi','-i','color=c='+couleur+':size='+taille+':r=30:d='+duree,'-c:v','libx264',f);
  await mire('white','800x600',2,video);
  const a={modele:'genjutsu',media:'M1',debut:.25,secondes:1.5,zone:{x:.1,y:.15,w:.4,h:.6},
    finZone:{x:.5,y:.15,w:.4,h:.6},protection:{x:.44,y:.2,w:.12,h:.15},forme:'ellipse',fondu:5};
  const P={d:{medias:[{id:'M1',type:'video',chemin:video}]}};
  await assert.rejects(preparerExtrait(P,{...a,protection:{x:0,y:0,w:.05,h:.05}},dossier),/protection/);
  const extrait=await preparerExtrait(P,a,dossier);
  assert.deepEqual(extrait.zone,{x:80,y:90,w:640,h:360});
  const i=await sonder(extrait.fichiers[0]);
  assert.ok(i.largeur*i.hauteur>=409600);
  assert.equal(i.duree,4);
  const pixels=async (f,w,h)=>ff('-i',f,'-vf','scale='+w+':'+h+',fps=2','-pix_fmt','gray','-f','rawvideo','-');
  const muet=await pixels(extrait.fichiers[0],640,360);
  for (let k=0;k<8;k++) {
    assert.ok(muet[k*640*360+80*640+320]<10,'La protection doit cacher la région sur toutes les images envoyées');
    assert.ok(muet[k*640*360+80*640+40]>245);
  }
  await mire('black','640x360',4,retour);
  await composerZone(dossier,extrait,plan);
  const image=await pixels(plan,800,600);
  const sonde=(k,x,y)=>image[k*800*600+y*800+x];
  assert.equal(image.length,3*800*600);
  assert.ok(sonde(0,240,270)<8 && sonde(0,575,270)>247);
  assert.ok(sonde(2,240,270)>247 && sonde(2,575,270)<8);
  assert.ok(sonde(1,400,165)>247 && sonde(1,400,270)<8);
  assert.ok(sonde(1,258,109)>247,'Les coins de l’ellipse sont intacts');
  assert.equal((await sonder(plan)).duree,1.5);
});

test('Le profil de la caméra est conservé dans l’extrait et au retour, une modification invalide le devis',async t=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-hf-couleurs-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  const video=path.join(d,'source.mp4'),lut=path.join(d,'profil test.cube'),plan=path.join(d,'plan.mp4');
  const ff=async(...args)=>(await lancer(FFMPEG,['-nostdin','-v','error','-n',...args],{cwd:d})).out;
  await ff('-f','lavfi','-i','color=c=white:size=400x320:r=25:d=1','-c:v','libx264',video);
  const m={id:'M1',type:'video',chemin:video,couleur:{profil:'lut',lut_fichier:lut}};
  const P={d:{medias:[m]}};
  const a={modele:'seedance26',media:m.id,debut:0,secondes:.75,zone:{x:.2,y:.2,w:.6,h:.6}};
  await assert.rejects(preparerExtrait(P,a,d),/couleurs/);
  fs.writeFileSync(lut,'LUT_3D_SIZE 2\n1 1 1\n0 1 1\n1 0 1\n0 0 1\n1 1 0\n0 1 0\n1 0 0\n0 0 0\n');
  const extrait=await preparerExtrait(P,a,d);
  const noir=async f=>{
    const b=await ff('-i',f,'-vf','scale=32:32','-frames:v','1','-pix_fmt','gray','-f','rawvideo','-');
    assert.ok(b.length===1024 && Math.max(...b)<15);
  };
  await noir(extrait.fichiers[0]);
  fs.copyFileSync(extrait.fichiers[0],path.join(d,'generation.mp4'));
  await composerZone(d,extrait,plan);
  await noir(plan);
  assert.ok(extrait.valide());
  m.couleur={profil:'normal'};
  assert.equal(extrait.valide(),false);
});
