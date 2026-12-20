// Une bibliothèque et une maison d’essai, sans IA ni publication.
// --rendu calcule et relit de vrais fichiers. --interface pilote une fenêtre
// Chrome jetable. DERUSH_TOILE_LIBS peut nommer le node_modules du moteur.
// DERUSH_ESSAI_MOTEUR désigne un moteur de rendu installé pour tester aussi l’export natif.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {setTimeout as attendre} from 'node:timers/promises';

const base=fileURLToPath(new URL('../',import.meta.url));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-plateau-'));
const dossier=f=>{const d=path.join(T,f);fs.mkdirSync(d,{recursive:true});return d;};
const env=process.env,chrome={...env};
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete chrome[k];}
env.DERUSH_SUPPORT=dossier('support');env.DERUSH_BIBLIOTHEQUE=dossier('films');
env.DERUSH_DRIVE=dossier('drive');env.DERUSH_SONS=dossier('sons');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
// Chrome hérite des dossiers du système, son profil jetable est fourni par la toile.
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
delete env.DERUSH_RELAIS;delete env.DERUSH_RELAIS_BOITE;delete env.DERUSH_RELAIS_JETON;
const {Projet}=await import('../lib/projet.mjs');
const {cleProjetFenetre,sequence}=await import('../lib/commun.mjs');
const {FileDAttente,effacer,FFMPEG,FFPROBE,lancer}=await import('../lib/outils.mjs');
const {commandeRealisation,fichierApercu,retirerApercu}=await import('../lib/realisation.mjs');
const {retirerPlateau}=await import('../lib/studio-mouvement.mjs');
const {lireGlb,lirePly}=await import('../lib/plateau-objets.mjs');
const {lireIdees,lireAvisPlateau,consignePlateau}=await import('../lib/direction-plateau.mjs');
const {compositionPlateau}=await import('../lib/plateau-hyperframes.mjs');
const {neufInstants,planchePlateau}=await import('../lib/relecture-plateau.mjs');
const {composerSon}=await import('../lib/son-plateau.mjs');
const {partitionInitiale,planInitial,partitionPropre,decoupage,instant,dimensions,scenes}=await import('../modeles/toiles/plateau/partition.js');
const {ouvrirToile,DOSSIER_GABARITS,dossierBibliotheques,differenceRendus,memeRendu}=await import('../lib/toile.mjs');
const moteur=env.DERUSH_ESSAI_MOTEUR?fs.realpathSync(env.DERUSH_ESSAI_MOTEUR):null;
if(moteur&&!env.DERUSH_TOILE_LIBS)env.DERUSH_TOILE_LIBS=path.join(moteur,'node_modules');
const relief=fs.existsSync(path.join(dossierBibliotheques(),'three/build/three.module.js'));
const file=new FileDAttente(),ids=[];
let serveur;
function contexte(P){
  const cible={projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence};
  const action=(action,data={})=>commandeRealisation(P,{...cible,action,...data},{file});
  const demander=(a,data)=>action('plateau-'+a,data);
  async function attendreFin({travail:id},annuler=false){
    if(annuler)await action('arreter',{id});
    for(let i=0;i<2000;i++){
      const x=await action('suivre',{id});
      if(x.etat==='erreur')throw Error(x.erreur||'Arrêt demandé.');
      if(x.etat==='fini'){if(x.resultat.id)ids.push(x.resultat.id);return x.resultat;}
      await attendre(100);
    }
    throw Error('Rendu trop long.');
  }
  const rendre=async(revision,mode,indice=0,annuler=false)=>attendreFin(await demander('calculer',{revision,mode,indice}),annuler);
  return {demander,rendre,attendreFin};
}
function triangle(modifier=()=>{}){
  const b=Buffer.alloc(64);
  [0,0,0,1,0,0,0,1,0].forEach((v,i)=>b.writeFloatLE(v,4+Math.floor(i/3)*16+(i%3)*4));
  for(let i=0;i<3;i++)b.writeUInt16LE(i,52+2*i);
  const g={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{children:[1],translation:[4,0,0]},{mesh:0,scale:[2,1,1]}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:b.length}],
    bufferViews:[{buffer:0,byteOffset:4,byteLength:48,byteStride:16},{buffer:0,byteOffset:52,byteLength:6}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5123,count:3,type:'SCALAR'}]};
  modifier(g,b);
  const j=JSON.stringify(g),texte=Buffer.from(j.padEnd(Math.ceil(j.length/4)*4));
  const taille=28+texte.length+b.length,enTete=Buffer.alloc(20),bloc=Buffer.alloc(8);
  [0x46546c67,2,taille,texte.length,0x4e4f534a].forEach((n,i)=>enTete.writeUInt32LE(n,4*i));
  bloc.writeUInt32LE(b.length);bloc.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([enTete,texte,bloc,b]);
}
async function verifierDonnees(P){
  const {demander}=contexte(P);
  const p=partitionInitiale();
  assert.equal(scenes.length,9);
  const premier=await demander('etat');
  assert.equal(premier.relief,relief);
  assert.equal(premier.partition.plans[0].scene,relief?'traversee':'titre');
  for(const fps of [24,25,30,50,60])for(const repere of [.1,.5,.9]){
    const q=partitionPropre({...p,fps,plans:scenes.map((s,i)=>({...planInitial(s.id),repere,duree:1+i*.014,ralenti:.8}))});
    assert.deepEqual(partitionPropre(q),q);
    const coupe=decoupage(q);
    assert.equal(coupe.images*48000/fps,coupe.echantillons);
    for(const x of coupe.prises){
      const l=q.plans[x.i],t=(x.accent-x.debut)/fps;
      assert.ok(Math.abs(instant(l,t).geste-.5)<1e-10);
      let avant=-1;
      for(let i=0;i<=200;i++){
        const s=instant(l,l.duree*i/200);
        assert.ok(s.t>avant);avant=s.t;
      }
    }
  }
  assert.deepEqual(dimensions({...p,format:'vertical'}),[1080,1920]);
  assert.deepEqual(dimensions({...p,format:'carre',definition:2160}),[2160,2160]);
  assert.deepEqual(neufInstants(25),[0,3,6,9,12,15,18,21,24]);
  for(const champ of [{scene:'constructor'},{son:'__proto__'},{camera:'constructor'},{duree:Infinity},{repere:null},{ralenti:-1},{couleur:'red'},{piece:'../x',scene:'nuage'}])
    assert.throws(()=>partitionPropre({...p,plans:[{...planInitial(),...champ}]}));
  assert.throws(()=>partitionPropre({...p,plans:Array(17).fill(planInitial())}));
  assert.throws(()=>partitionPropre({...p,plans:Array(5).fill({...planInitial(),duree:20})}));
  assert.throws(()=>partitionPropre({...p,plans:[{...planInitial('chiffres'),lignes:['A -42','mercredi']}] }));
  const muet={...p,musique:'aucune',plans:[{...planInitial('titre'),son:'silence',duree:1}]};
  assert.equal(composerSon(muet),null);
  const v={...muet,plans:[{...planInitial('impact'),duree:1}]};
  const onde=composerSon(v);
  assert.ok(onde.equals(composerSon(v)));
  assert.equal(composerSon({...v,plans:[{...v.plans[0],niveauSon:0}]}),null);
  assert.equal(composerSon({...muet,musique:'douce',niveauMusique:0}),null);
  const suite={...v,plans:[...v.plans,...muet.plans]};
  const mix=composerSon(suite),fin=composerSon(suite,{indice:1});
  assert.ok(fin.subarray(44).equals(mix.subarray(44+48000*4)),'La résonance traverse la coupe du plan muet.');
  const debut=composerSon(suite,{indice:1,images:12});
  assert.ok(debut.subarray(44).equals(fin.subarray(44,44+48000*4*12/suite.fps)));
  const demi=composerSon({...v,plans:[{...v.plans[0],niveauSon:50}]});
  const crete=x=>{let m=0;for(let i=44;i<x.length;i+=2)m=Math.max(m,Math.abs(x.readInt16LE(i)));return m;};
  assert.ok(crete(demi)>0&&crete(demi)<crete(onde));
  assert.throws(()=>partitionPropre({...p,niveauMusique:-1}));
  assert.throws(()=>partitionPropre({...p,plans:[{...planInitial(),niveauSon:300}]}));
  assert.equal(onde.length,44+48000*4);
  assert.ok(onde.subarray(44,44+24000*4).every(n=>!n));
  assert.ok(onde.subarray(44+24000*4,44+24002*4).some(Boolean));
  assert.equal(composerSon({...v,plans:[{...v.plans[0],duree:20}]},{images:90}),null);
  console.log('✓ Neuf scènes, cinq cadences, ralenti sans dérive, silence et accent à l’échantillon prévu.');
  const maquette=lireGlb(triangle());
  assert.equal(maquette.triangles,1);
  assert.equal(Buffer.from(maquette.groupes[0].positions,'base64').readFloatLE(12),1.625);
  for(const changer of [g=>g.buffers[0].uri='file:///hors',g=>g.images=[{uri:'https://example.invalid'}],
    g=>g.nodes[1].children=[0],g=>g.accessors[0].count=700000,g=>g.accessors[0].sparse={},
    g=>g.accessors[0].bufferView='constructor',g=>g.bufferViews[0].byteStride=2,(_,b)=>b.writeUInt16LE(33,52),(_,b)=>b.writeFloatLE(Infinity,4)])
    assert.throws(()=>lireGlb(triangle(changer)));
  const entete=['ply','format ascii 1.0','element vertex 2','property float x','property float y','property float z','property uchar red','property uchar green','property uchar blue','end_header',''].join('\n');
  const ply=Buffer.from(entete+'1 0 0 255 0 0\n0 -2 0 0 0 255\n');
  const points=lirePly(ply);
  const binaire=Buffer.alloc(30);binaire.writeFloatLE(1);binaire[12]=255;binaire.writeFloatLE(-2,19);binaire[29]=255;
  assert.deepEqual(lirePly(Buffer.concat([Buffer.from(entete.replace('ascii','binary_little_endian')),binaire])),points);
  assert.throws(()=>lirePly(Buffer.from(entete+'NaN 1 1 0 0 0\n')));
  assert.throws(()=>lirePly(Buffer.from(entete.replace('vertex 2','vertex 999999'))));
  const fichier={scene:'nuage',format:'ply',contenu:ply.toString('base64')};
  const {piece}=await demander('piece',fichier);
  assert.equal((await demander('voir-piece',{scene:'nuage',piece})).piece.sommets,2);
  await assert.rejects(demander('voir-piece',{scene:'optique',piece}));
  await assert.rejects(demander('piece',{...fichier,format:'png'}));
  await assert.rejects(demander('piece',{...fichier,contenu:'aa'.repeat(3400000)}));
  const autre=new Projet(dossier('films/Autre'));
  await assert.rejects(contexte(autre).demander('voir-piece',{scene:'nuage',piece}));
  const manquant=await contexte(autre).demander('lire',{partition:{...p,plans:[{...planInitial('nuage'),piece}]}});
  assert.deepEqual(manquant.absentes,[1]);assert.equal(manquant.partition.plans[0].piece,null);
  console.log('✓ GLB avec hiérarchie et pas de lecture, PLY texte et binaire, refus des fichiers invalides et pièces isolées par projet.');
  const transfert=contexte(new Projet(dossier('films/Départ'))).demander;
  const modele=await transfert('piece',{scene:'optique',format:'glb',contenu:triangle().toString('base64')});
  await transfert('piece',fichier);
  const ensemble={...p,plans:[{...planInitial('nuage'),piece},{...planInitial('optique'),piece:modele.piece},{...planInitial('nuage'),piece:modele.piece}]};
  const depart=await transfert('enregistrer',{partition:ensemble});
  const choixDoc={revision:depart.revision,confirme:true,type:'complet'};
  await assert.rejects(transfert('document',{...choixDoc,confirme:false}));
  await assert.rejects(transfert('document',{...choixDoc,type:'constructor'}));
  await assert.rejects(transfert('document',{...choixDoc,type:'direction',texte:' '}));
  const destination=path.join(T,'films','Départ','exports'),ailleurs=dossier('ailleurs-document');
  fs.symlinkSync(ailleurs,destination,'junction');
  try{await assert.rejects(transfert('document',choixDoc),/remplacé/);assert.deepEqual(fs.readdirSync(ailleurs),[]);}
  finally{fs.unlinkSync(destination);}
  const doc=await transfert('document',choixDoc);
  assert.equal(doc.nom,'Decoupage-complet.json');assert.ok(doc.chemin.startsWith(destination+path.sep));
  const archive=JSON.parse(fs.readFileSync(doc.chemin,'utf8'));
  const doublon=await transfert('document',choixDoc);
  assert.notEqual(doublon.dossier,doc.dossier);
  assert.deepEqual(fs.readFileSync(doublon.chemin),fs.readFileSync(doc.chemin));
  assert.equal(Object.keys(archive.pieces).length,2);
  assert.ok(!JSON.stringify(archive).includes('films/'));
  const ouvrir=copie=>contexte(autre).demander('archive',{copie});
  for(const changer of [
    x=>{delete x.pieces[piece];},x=>{x.pieces.constructor='inconnu';},
    x=>{x.pieces[modele.piece].contenu.groupes[0].positions='dGVzdA==';},
    x=>{x.pieces[modele.piece].contenu.groupes[0].indices='////////////////';},
    x=>{x.pieces[modele.piece].contenu.groupes[0].metal=.73;},
    x=>{x.partition.plans[1].cible=5;},x=>{x.partition.plans[0].scene='signature';},
  ]){
    const copie=structuredClone(archive);changer(copie);
    await assert.rejects(ouvrir(copie));
    await assert.rejects(contexte(autre).demander('voir-piece',{scene:'nuage',piece}));
  }
  const importe=await ouvrir(JSON.parse(JSON.stringify(archive)));
  assert.deepEqual(importe.partition,depart.partition);
  assert.deepEqual((await contexte(autre).demander('voir-piece',{scene:'nuage',piece})).piece,points);
  assert.ok(!(await contexte(autre).demander('etat')).revision);
  console.log('✓ Transfert GLB et PLY entre projets, fichier commun dédoublonné, sept copies invalides refusées sans dépôt partiel.');
  const idees=lireIdees(p,{idees:[{plans:[{scene:'titre',piece:'inconnue',titre:'<b>exemple</b>'}]},{plans:[{scene:'constructor'}]}]});
  assert.equal(idees.length,1);assert.equal(idees[0].partition.plans[0].piece,null);
  assert.ok(!compositionPlateau(idees[0].partition,true).includes('exemple'));
  assert.equal(lireAvisPlateau({instants:neufInstants(25)},{points:[{case:2,raison:'Clair',geste:'Assombrir'}]}).points[0].image,3);
  assert.throws(()=>lireAvisPlateau({instants:[]},{points:[{case:10}]}));
  assert.match(consignePlateau(p),/48 kHz/);
  const {revision}=await demander('enregistrer',{partition:p});
  await assert.rejects(demander('enregistrer',{partition:p,revision:'ancienne'}));
  await assert.rejects(demander('enregistrer',{partition:p,revision,video_attendue:'V88'}));
  await assert.rejects(demander('idees',{revision}));
  await assert.rejects(demander('avis',{revision}));
  assert.equal((await demander('etat')).revision,revision);
  const choix=await demander('garder',{plan:p.plans[0]});
  await assert.rejects(demander('retirer',{id:choix.motifs[0].id,revisionMotifs:choix.revision}));
  assert.equal((await demander('retirer',{id:choix.motifs[0].id,revisionMotifs:choix.revision,confirme:true})).motifs.length,0);
  console.log('✓ Réponse simulée du conseiller, brouillon, modèles, changement de projet et concurrence.');
}

async function verifierImages(){
  const page=path.join(DOSSIER_GABARITS,'plateau','index.html');
  for(const s of scenes){
    if(s.relief&&!relief)continue;
    const requete='scene='+s.id+'&roulis=6'+(s.id==='titre'?'&titre='+encodeURIComponent('Équinoxe'):'');
    const vue=await ouvrirToile({page,largeur:640,hauteur:360,requete});
    try{
      const image=async t=>{await vue.rendre(t);return vue.capturer();};
      const repere=await image(2.15);
      const autre=await image(.36);
      assert.ok(!memeRendu(await differenceRendus(repere,autre)),'Un mouvement est attendu pour '+s.id);
      await image(3.9);
      const bis=await image(2.15);
      const ecart=await differenceRendus(repere,bis);
      if(ecart.points)console.log('  Écart de dessin · '+s.id,ecart);
      assert.ok(memeRendu(ecart),'Un saut direct doit retrouver la même image pour '+s.id);
      assert.equal(vue.erreurs.length+vue.refus.length+vue.manquants.length,0);
      if(s.id==='titre'){
        // La hauteur visible doit inclure l’accent du É et la queue du Q.
        const difference=await vue.evaluer(`(()=>{
          const c=document.querySelector('canvas').getContext('2d');
          const texte='ÉQUINOXE';
          c.textBaseline='middle';c.font='400px Affiche';
          const taille=Math.min(400,400*.84*1000*16/9/c.measureText(texte).width);
          c.font=taille+'px Affiche';
          const r=c.measureText(texte),hauteur=(r.actualBoundingBoxAscent+r.actualBoundingBoxDescent)*.36;
          const pixels=c.getImageData(0,0,640,280).data;
          let haut=280,bas=0;
          for(let i=0;i<pixels.length;i+=4)if(pixels[i]>218&&pixels[i+1]>218&&pixels[i+2]>218){
            const y=Math.floor(i/2560);
            haut=Math.min(haut,y);bas=Math.max(bas,y);
          }
          return Math.abs(hauteur-(bas-haut+1));
        })()`);
        assert.ok(difference<4,'Le masque coupe une partie du titre français.');
      }
      if(s.relief)assert.ok(await vue.evaluer('window.mesuresPlateau.triangles + window.mesuresPlateau.points > 0'));
      console.log('✓ Même image après une lecture dans le désordre · '+s.nom);
    }finally{await vue.fermer();}
  }
  if(!relief)console.log('  Scènes 3D non exécutées. Indique DERUSH_TOILE_LIBS pour les inclure.');
}
async function verifierRendu(P){
  const {demander,rendre}=contexte(P);
  const modeles=(await demander('etat')).exemples;
  assert.equal(modeles.length,3);
  await assert.rejects(demander('exemple',{exemple:'constructor',format:'horizontal'}));
  for(const {id} of modeles){
    const {partition:p}=await demander('exemple',{exemple:id,format:'vertical'});
    assert.equal(p.format,'vertical');
    assert.equal(decoupage(p).duree,id==='equinoxe'?30:12);
    if(id!=='equinoxe')continue;
    assert.equal(p.plans.length,9);
    const {empaqueter,ouvrirCopie}=await import('../lib/transfert-plateau.mjs');
    const vide=new Projet(dossier('films/Copie équinoxe'));
    const archive=empaqueter(P,p);
    const abimee=structuredClone(archive);
    abimee.pieces[p.plans[8].piece].contenu='dGVzdA==';
    await assert.rejects(ouvrirCopie(vide,abimee,()=>{}));
    const recu=await ouvrirCopie(vide,JSON.parse(JSON.stringify(archive)),()=>{});
    assert.equal(recu.pieces,2);assert.deepEqual(recu.partition,p);
    assert.deepEqual((await contexte(vide).demander('voir-piece',p.plans[8])).piece,(await demander('voir-piece',p.plans[8])).piece);
    const coupe=decoupage(p);
    assert.deepEqual(coupe.prises.map(x=>x.echantillon%30000),Array(9).fill(0));
    const {piece:sonde}=await demander('voir-piece',p.plans[6]);
    assert.equal(sonde.triangles,4820);
    assert.equal(sonde.groupes[p.plans[6].cible].nom,'Antenne');
    assert.equal(p.plans[7].lignes.reduce((n,x)=>n+Number(x.split(' ').at(-1)),0),sonde.triangles);
    await assert.rejects(demander('voir-piece',{...p.plans[6],cible:99}),/élément/);
  }
  console.log('✓ Trois exemples, 64 pièces de la sonde, repères calés sur la musique et graphique issu de la maquette.');
  const logo=(await lancer(FFMPEG,['-v','error','-f','lavfi','-i','color=orange:s=48x32:d=0.1','-frames:v','1','-c:v','png','-f','image2pipe','pipe:1'])).out;
  const {piece}=await demander('piece',{scene:'signature',format:'png',contenu:logo.toString('base64')});
  const p={...partitionInitiale(),definition:720,fps:24,plans:[
    {...planInitial('signature'),piece,duree:1},{...planInitial('impact'),duree:25/24},{...planInitial('titre'),duree:26/24}]};
  const sauver=async()=>demander('enregistrer',{partition:p,revision:(await demander('etat')).revision});
  let {revision}=await sauver();
  await assert.rejects(rendre(revision,'film',0,true));
  const premier=await rendre(revision,'film');
  assert.equal(premier.bilan.images,75);assert.equal(premier.bilan.dates,75);
  assert.equal(premier.bilan.audio.echantillons,150000);
  assert.equal(premier.bilan.instants.length,9);assert.equal(premier.bilan.reprises,0);
  assert.equal(premier.bilan.remarques.filter(x=>x.raison.startsWith('Moins de deux')).length,3);
  assert.ok(fichierApercu(P,premier.id));assert.equal(fichierApercu(P,'../../x'),null);
  for(const n of [4,5]){
    const instants=Array.from({length:n},(_,i)=>6+12*i);
    const entree=await planchePlateau(fichierApercu(P,premier.id),instants,1280,720);
    const {out}=await lancer(FFMPEG,['-v','error','-i','pipe:0','-an','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{entree});
    const largeur=n===4?704:1056;
    assert.equal(out.length,largeur*396*3);
    if(n===5){
      const debut=(largeur*300+900)*3;
      const rgb=out.subarray(debut,debut+3);
      assert.ok(Math.max(...rgb)<54&&Math.max(...rgb)-Math.min(...rgb)<24,'La case vide de la planche doit rester sombre.');
    }
  }
  console.log('✓ Quatre vues sur deux colonnes et fond de la case vide avec cinq vues.');
  const autre=new Projet(dossier('films/Autre'));
  assert.equal(fichierApercu(autre,premier.id),null);
  const bis=await rendre(revision,'film');
  assert.equal(bis.bilan.reprises,3);
  assert.ok(fs.readFileSync(fichierApercu(P,premier.id)).equals(fs.readFileSync(fichierApercu(P,bis.id))));
  console.log('✓ Calcul, arrêt, 75 images, neuf vues, 150 000 échantillons, reprise à l’identique.');
  p.plans[1].titre='Éclats';p.plans[0].son='silence';p.musique='rythmee';
  ({revision}=await sauver());
  await assert.rejects(demander('poser',{id:bis.id,confirme:true,revision}),/précède/);
  const film=await rendre(revision,'film');
  assert.equal(film.bilan.reprises,2);
  const alpha=await rendre(revision,'alpha',1);
  assert.equal(alpha.bilan.codec,'prores');assert.equal(alpha.bilan.audio,null);
  assert.ok(alpha.bilan.plage[0]<254&&alpha.bilan.plage[1]>0);
  await assert.rejects(demander('poser',{id:alpha.id,confirme:true,revision}),/entier/);
  await assert.rejects(demander('notes',{id:film.id,notes:[{image:75,raison:'hors film'}]}));
  await demander('notes',{id:film.id,notes:[{image:16,raison:'Réduire',geste:'Une ligne'}]});
  assert.match((await demander('brief',{id:film.id,revision})).texte,/Réduire/);
  const copie=await demander('conserver',{id:film.id,confirme:true,hyperframes:true});
  const destination=path.join(P.racine,copie.dossier);
  assert.match(fs.readFileSync(path.join(destination,'index.html'),'utf8'),/data-composition-id/);
  assert.equal(fs.readdirSync(path.join(destination,'assets')).length,4);
  assert.ok(fs.readFileSync(path.join(destination,'Temps-forts.jpg')).equals(Buffer.from(film.accents,'base64')));
  assert.equal(JSON.parse(fs.readFileSync(path.join(destination,'Relecture.json'))).notes[0].image,16);
  console.log('✓ Un seul dessin recalculé, export transparent, avis daté et composition HyperFrames locale.');
  const poser=()=>demander('poser',{id:film.id,confirme:true,revision});
  await assert.rejects(demander('poser',{id:film.id,revision}));
  P.d.montage.push({id:'B1',type:'bloc',duree:1});
  await assert.rejects(poser(),/changé/);P.d.montage.length=0;
  const vide=structuredClone(P.d);
  // Une jonction à la place du dossier ne doit jamais recevoir une prise.
  const hors=dossier('ailleurs'),lien=path.join(P.racine,'rushes');
  fs.symlinkSync(hors,lien,'junction');
  try{await assert.rejects(poser(),/remplacé/);assert.deepEqual(fs.readdirSync(hors),[]);}
  finally{fs.unlinkSync(lien);}
  const sauverNormal=P.sauver;
  P.sauver=()=>{throw Error('Écriture de test refusée');};
  try{await assert.rejects(poser(),/refusée/);assert.deepEqual(P.d,vide);assert.equal(fs.existsSync(lien),false);}
  finally{P.sauver=sauverNormal;}
  const pose=await poser();
  assert.equal(pose.sequence,'V2');assert.equal(fichierApercu(P,film.id),null);
  const relu=new Projet(P.racine);
  assert.equal(relu.d.montage.length,3);assert.equal(relu.d.superpositions.length,1);assert.equal(relu.d.marqueurs.length,3);
  assert.equal(relu.d.medias.length,4);assert.equal(sequence(relu.d).duree,75/24);
  assert.equal(relu.d.sequences.find(s=>s.id==='V1').montage.length,0);
  assert.ok(relu.d.medias.every(m=>fs.existsSync(m.chemin)));
  assert.equal((await contexte(relu).demander('etat')).partition.plans[1].titre,'Éclats');
  assert.equal((await contexte(relu).demander('vider',{confirme:true})).octets,0);
  assert.ok(relu.d.medias.every(m=>fs.existsSync(m.chemin)));
  console.log('✓ Changement de montage, jonction et panne d’écriture refusés. Réouverture de la copie et de sa partition.');
  const surFilm=contexte(relu);
  const x=await surFilm.demander('etat');
  const calque=await surFilm.rendre(x.revision,'alpha',1);
  const choix={revision:x.revision,id:calque.id,image:20,confirme:true};
  await assert.rejects(surFilm.demander('superposer',choix),/Prépare/);
  await assert.rejects(surFilm.demander('preparer-calque',{...choix,image:51}),/tenir/);
  assert.deepEqual(await surFilm.attendreFin(await surFilm.demander('preparer-calque',choix)),{pret:true});
  const lienCalque=path.join(P.racine,'animations');
  let extrait;
  await assert.rejects(surFilm.demander('essayer-calque',{...choix,image:-1}),/tenir/);
  if(moteur){
    const avant=fs.readFileSync(relu.fichier),memoire=structuredClone(relu.d);
    const essai=await surFilm.attendreFin(await surFilm.demander('essayer-calque',choix));
    assert.equal(essai.de,20/24);assert.equal(essai.a,45/24);
    try{
      const f=fichierApercu(relu,essai.apercu);
      assert.ok(f);assert.equal(fichierApercu(P,essai.apercu),null);
      extrait=(await lancer(FFMPEG,['-v','error','-i',f,'-an','-vf','scale=160:90,format=gray','-fps_mode','passthrough',
        '-f','rawvideo','pipe:1'])).out;
      assert.equal(extrait.length,25*14400);
      assert.deepEqual(relu.d,memoire);assert.deepEqual(fs.readFileSync(relu.fichier),avant);
      assert.equal(fs.existsSync(lienCalque),false);
    }finally{await retirerApercu(essai.apercu);}
    assert.equal(fichierApercu(relu,essai.apercu),null);
    console.log('✓ Essai sur les images du montage, projet et compteurs inchangés, accès réservé à la vidéo ouverte.');
  }
  fs.symlinkSync(hors,lienCalque,'junction');
  try{await assert.rejects(surFilm.demander('superposer',choix),/remplacé/);assert.deepEqual(fs.readdirSync(hors),[]);}
  finally{fs.unlinkSync(lienCalque);}
  const initial=structuredClone(relu.d);
  relu.sauver=()=>{throw Error('Écriture de test refusée');};
  try{await assert.rejects(surFilm.demander('superposer',choix),/refusée/);assert.deepEqual(relu.d,initial);assert.ok(!fs.existsSync(lienCalque));}
  finally{relu.sauver=sauverNormal;}
  const poseCalque=await surFilm.demander('superposer',choix);
  assert.equal(poseCalque.sequence,'V3');
  const v3=new Projet(relu.racine).d;
  assert.equal(v3.sequences.find(s=>s.id==='V2').indications.length,0);
  assert.equal(v3.indications.length,1);assert.equal(v3.montage.length,3);assert.equal(v3.superpositions.length,1);
  const effet=v3.indications[0];
  assert.equal(effet.modele,'animation');assert.equal(effet.debut,20/24);assert.equal(effet.fin,45/24);
  assert.equal(effet.animation.images,25);
  const fichiers=fs.readdirSync(path.join(lienCalque,effet.animation.id));
  assert.equal(fichiers.filter(f=>f.endsWith('.webp')).length,25);
  assert.ok(fichiers.includes('animation.json'));assert.ok(!fichiers.includes('source.tsx'));
  console.log('✓ Calque de 25 images sur une troisième vidéo, durée et son d’origine conservés.');
  if(moteur)await verifierExportNatif(relu,initial,extrait);
}

async function verifierExportNatif(P,initial,extrait){
    const {creerVideo,etatRendu}=await import('../lib/rendu.mjs');
    if(!etatRendu().ok)throw Error('Indique le moteur de rendu complet et à jour dans DERUSH_ESSAI_MOTEUR.');
    async function rendre(id,donnees){
      const fichier=path.join(T,id+'.mp4');
      await creerVideo(P,{donnees,essai:{id,fichier},echelle:.5,passage:{de:0,a:sequence(donnees).duree},lufs:-16});
      const {out}=await lancer(FFPROBE,['-v','error','-show_streams','-of','json',fichier]);
      const pistes=JSON.parse(out).streams;
      const audio=pistes.find(s=>s.codec_type==='audio'),video=pistes.find(s=>s.codec_type==='video');
      assert.equal(Number(video.nb_frames),75);
      assert.equal(Math.round(Number(audio.duration)*48000),150000);
      const images=(await lancer(FFMPEG,['-v','error','-i',fichier,'-an','-vf','scale=160:90,format=gray','-fps_mode','passthrough',
        '-f','rawvideo','pipe:1'])).out;
      assert.equal(images.length,75*160*90);
      return images;
    }
    const avant=await rendre('sans-calque',initial);
    const apres=await rendre('avec-calque',P.d);
    const ecarts=Array(75).fill(0);
    for(let i=0;i<avant.length;i++)ecarts[Math.floor(i/14400)]+=Math.abs(avant[i]-apres[i])/14400;
    const dehors=ecarts.filter((_,i)=>i<20||i>=45);
    assert.ok(Math.max(...dehors)<3,'Un plan éloigné du calque a changé.');
    assert.ok(Math.max(...ecarts.slice(20,45))>5,'Le calque est absent du rendu.');
    console.log('✓ Deux exports natifs de 75 images et 150 000 échantillons par canal. Le calque apparaît sur la plage prévue.');
    const delta=Array(25).fill(0);
    for(let i=0;i<extrait.length;i++)delta[Math.floor(i/14400)]+=Math.abs(extrait[i]-apres[i+20*14400])/14400;
    assert.ok(Math.max(...delta)<3,'L’aperçu du calque diffère du montage final.');
    console.log('✓ Les 25 images de l’aperçu correspondent au même passage exporté. Écart maximal moyen par image',Math.max(...delta).toFixed(2),'/ 255.');
}

async function verifierFenetre(){
  const {changerReglages}=await import('../lib/reglages.mjs');
  const {demarrerServeur}=await import('../lib/serveur.mjs');
  changerReglages({tuto_vu:true,accueil_vu:true});
  const P=new Projet(dossier('films/Fenêtre'));
  P.sauver();
  const partition=partitionInitiale();
  partition.plans=[{...planInitial('titre'),titre:'<img src=x onerror=alert(1)>',duree:1}];
  partition.definition=720;partition.fps=24;
  await contexte(P).demander('enregistrer',{partition});
  const cle=randomBytes(24).toString('hex');
  const ctx={P,file,natif:false,app:false,projetVivant:x=>P.racine===path.resolve(x)?P:null,fermer(){ctx.P=null;}};
  ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
  const origine='http://127.0.0.1:'+serveur.address().port;
  const cadre=await fetch(origine+'/viseur-plateau/cadre');
  assert.match(cadre.headers.get('content-security-policy'),/sandbox allow-scripts;/);
  assert.ok(!(await cadre.text()).includes(cle));
  assert.equal((await fetch(origine+'/viseur-plateau/plan.json')).status,404);
  assert.equal((await fetch(origine+'/apercu-realisation?id=faux')).status,403);
  const clic=s=>({clic:s}),voir=s=>({jusqua:'!!document.querySelector('+JSON.stringify(s)+')',max:12000});
  const b=s=>clic('[data-real="pl-'+s+'"]'),page=s=>clic('[data-pl-page="'+s+'"]');
  const capture=nom=>env.DERUSH_ESSAI_CAPTURES?{capture:path.join(env.DERUSH_ESSAI_CAPTURES,'studio-'+nom+'.png')}:{attendre:20};
  if(env.DERUSH_ESSAI_CAPTURES)fs.mkdirSync(env.DERUSH_ESSAI_CAPTURES,{recursive:true});
  const saisir=(k,v)=>({js:'(()=>{const b=document.querySelector("[data-valeur='+k+']");b.value='+JSON.stringify(v)+';b.dispatchEvent(new Event("input",{bubbles:true}))})()'});
  let copie;
  if(relief){
    const {empaqueter}=await import('../lib/transfert-plateau.mjs');
    const autre=new Projet(dossier('films/Source pour la fenêtre'));
    const exemple=await contexte(autre).demander('exemple',{exemple:'equinoxe',format:partition.format});
    copie=JSON.stringify(empaqueter(autre,exemple.partition));
  }
  const etapes=[
    voir('#ecran-montage:not(.cache)'),{attendre:850},{js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=plateau]'),
    clic('[data-onglet=plateau]'),voir('[data-viseur][data-etat=pret]'),
    {jusqua:'!document.querySelector(".pl-page img[src=x]")'},
    clic('[data-lire-plan]'),voir('[data-lire-plan][data-son=actif]'),clic('[data-lire-plan]'),
    ...(relief?[
      page('bibliotheque'),clic('[data-exemple=equinoxe]'),voir('[data-real=pl-essayer]'),capture('exemples'),b('essayer'),
      voir('[data-pl-index="8"]'),page('direction'),voir('[data-real=pl-complet]'),
      b('complet'),voir('[data-real=pl-montrer]'),capture('document'),
      {js:`(()=>{
        const champ=document.querySelector('[data-fichier-pl]'),d=new DataTransfer();
        d.items.add(new File([${JSON.stringify(copie)}],'Reprise.json'));champ.files=d.files;champ.dispatchEvent(new Event('change'));
      })()`},voir('[data-pl-index="8"]'),b('annuler'),voir('[data-pl-index="8"]'),clic('[data-pl-index="6"]'),voir('[data-viseur][data-etat=pret]'),
      {jusqua:'document.querySelector("[data-valeur=cible]")?.options.length===64'},capture('sonde'),
      saisir('cible','15'),saisir('legende','Lentille'),{attendre:750},capture('suivi'),
      {js:`(()=>{
        const champ=document.querySelector('[data-piece]'),d=new DataTransfer();
        const octets=Uint8Array.from(atob('${triangle().toString('base64')}'),c=>c.charCodeAt(0));
        d.items.add(new File([octets],'Triangle.glb'));champ.files=d.files;champ.dispatchEvent(new Event('change'));
      })()`},
      {jusqua:'document.querySelector("[data-valeur=cible]")?.options.length===1'},voir('[data-viseur][data-etat=pret]'),
      b('annuler'),{jusqua:'document.querySelector("[data-valeur=cible]")?.options.length===64'},
      b('annuler'),b('annuler'),b('annuler'),voir('[data-viseur][data-etat=pret]'),
      {jusqua:'document.querySelectorAll("[data-pl-index]").length===1'},
    ]:[]),
    saisir('titre','En altitude'),b('ajouter'),voir('[data-scene=impact]'),capture('bibliotheque'),
    clic('[data-scene=impact]'),voir('[data-viseur][data-etat=pret]'),
    clic('[data-pl-vue=rythme]'),voir('[data-valeur=duree]'),saisir('duree','1'),b('temps-fort'),
    b('modele'),{jusqua:'document.querySelector(".real-etat").textContent.includes("Modèle disponible")'},
    b('avant'),b('annuler'),b('retablir'),b('apres'),
    page('film'),saisir('format','horizontal'),saisir('niveauMusique','62'),b('ecouter'),
    {jusqua:'document.querySelector("[data-pl-position]").textContent.length>0'},b('ecouter'),page('direction'),b('consigne'),voir('[data-message-pl] textarea'),capture('brief'),
    b('texte'),{jusqua:'document.querySelector("[data-document-pl] b")?.textContent==="Direction.txt"'},
    b('exporter'),{jusqua:'document.querySelector("[data-document-pl] b")?.textContent==="Decoupage.json"'},
    page('plans'),voir('[data-viseur][data-etat=pret]'),capture('plan'),
    clic('[data-calcul=film]'),{jusqua:'document.querySelector(".real-etat").textContent.includes("Dessin du plan")'},
    clic('.realisation [data-fin]'),voir('#voile.cache'),
    {js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=plateau]'),clic('[data-onglet=plateau]'),
    {jusqua:'document.querySelector(".real-etat").textContent.includes("Dessin du plan")||document.querySelector(".pl-film")?.readyState>=2'},
    {jusqua:'document.querySelector(".pl-film")?.readyState>=2',max:90000},
    {jusqua:'document.querySelector("[data-pl-version]")?.options.length===1'},
    {jusqua:'document.querySelectorAll(".pl-neuf [data-image]").length===9'},
    clic('[data-pl-vues=forts]'),{jusqua:'document.querySelectorAll(".pl-neuf [data-image]").length===2'},
    clic('.pl-neuf button:nth-child(2)'),{jusqua:'document.querySelector(".pl-film").currentTime>=1'},capture('forts'),
    clic('[data-pl-vues=regulier]'),{jusqua:'document.querySelectorAll(".pl-neuf [data-image]").length===9'},
    clic('.pl-neuf button:nth-child(4)'),{jusqua:'document.querySelector(".pl-film").currentTime>.4'},
    clic('[data-pl-pas="1"]'),{jusqua:'Number(document.querySelector("[data-pl-lecture]").value)===1+Number(document.querySelector(".pl-neuf button:nth-child(4)").dataset.image)'},
    clic('[data-pl-pas="-1"]'),voir('.pl-neuf button:nth-child(4).choisie'),
    clic('[data-pl-son]'),{jusqua:'document.querySelector(".pl-film").muted'},clic('[data-pl-son]'),
    {js:'(()=>{const e=document.querySelector("[data-pl-vitesse]");e.value=".5";e.dispatchEvent(new Event("change"))})()'},
    {jusqua:'document.querySelector(".pl-film").playbackRate===.5'},
    clic('[data-pl-grand]'),voir('.pl-vision.pl-grand'),capture('grand'),clic('[data-pl-grand]'),
    clic('[data-pl-jouer]'),{jusqua:'!document.querySelector(".pl-film").paused'},clic('[data-pl-jouer]'),
    page('plans'),voir('[data-viseur][data-etat=pret]'),
    {jusqua:'[...document.querySelectorAll("[data-pl-index] img")].filter(e=>e.src.startsWith("data:image/jpeg;")&&e.naturalWidth===144).length===2'},capture('vignettes'),
    page('relecture'),{jusqua:'document.querySelector(".pl-film")?.readyState>=2'},
    clic('.pl-neuf button:nth-child(4)'),{jusqua:'document.querySelector(".pl-film").currentTime>.4'},
    {js:'document.querySelector("[data-noter-pl]").value="À revoir"'},
    b('noter'),voir('[data-real="pl-regler-0"]'),
    {jusqua:'document.querySelector(".pl-point [data-image]").dataset.image===document.querySelector(".pl-neuf button:nth-child(4)").dataset.image'},
    b('regler-0'),voir('.pl-point.regle'),capture('relecture'),
    b('poser'),voir('[data-real=pl-confirmer]'),b('confirmer'),
    {jusqua:'derush.projet().sequence==="V2"&&derush.projet().superpositions.length===1&&derush.projet().marqueurs.length===2'},
    {attendre:500},capture('timeline'),{js:'derush.projet().montage.length',dire:'Plans posés'},
    {js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=plateau]'),clic('[data-onglet=plateau]'),
    voir('[data-viseur][data-etat=pret]'),clic('[data-calcul=alpha]'),
    {jusqua:'document.querySelector(".real-etat").textContent.includes("Dessin du plan")'},
    clic('.realisation [data-fin]'),voir('#voile.cache'),{attendre:8500},
    {js:'document.querySelector("#b-realisation").click()'},voir('[data-onglet=plateau]'),clic('[data-onglet=plateau]'),
    {jusqua:'!!document.querySelector("[data-real=pl-calque]")',max:90000},b('calque'),voir('[data-pl-depart]'),
    {js:'(()=>{const e=document.querySelector("[data-pl-depart]");e.value="0.5";e.dispatchEvent(new Event("input"))})()'},
    capture('calque'),
    ...(moteur?[
      b('essayer-calque'),{jusqua:'document.querySelector(".pl-film")?.readyState>=2',max:90000},
      {jusqua:'derush.projet().sequence==="V2"&&derush.projet().indications.length===0'},capture('apercu-calque'),
      clic('[data-pl-pas="1"]'),clic('[data-pl-jouer]'),{jusqua:'!document.querySelector(".pl-film").paused'},clic('[data-pl-jouer]'),
      {js:'document.querySelector("[data-pl-depart]").dispatchEvent(new Event("input"))'},voir('.pl-cinema[hidden]'),
    ]:[]),
    b('confirmer'),{jusqua:'derush.projet().sequence==="V3"',max:30000},{attendre:500},capture('effets'),
  ];
  const f=path.join(T,'gestes.json');fs.writeFileSync(f,JSON.stringify(etapes));
  const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',origine+'/?c='+cle,f,'1280','920'],
    {env:{...chrome,TMPDIR:env.TMPDIR,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:base,windowsHide:true,timeout:240000});
  assert.doesNotMatch(stdout,/jamais vrai|introuvable|ERREURS DE LA PAGE/);
  assert.match(stdout,/Plans posés : 2/);
  const exports=path.join(P.racine,'exports');
  const documents=fs.readdirSync(exports).map(n=>path.join(exports,n,fs.readdirSync(path.join(exports,n))[0]));
  const trouver=nom=>fs.readFileSync(documents.find(f=>path.basename(f)===nom),'utf8');
  assert.match(trouver('Direction.txt'),/En altitude/);
  assert.equal(JSON.parse(trouver('Decoupage.json')).plans.length,2);
  if(relief)assert.deepEqual(JSON.parse(trouver('Decoupage-complet.json')),JSON.parse(copie));
  assert.equal(P.d.sequence,'V3');assert.equal(P.d.montage[0].titre,'En altitude');
  assert.equal(P.d.indications[0].debut,.5);assert.equal(P.d.indications[0].fin,1.5);
  console.log('✓ Viseur isolé, modèle, historique, direction, vignettes, neuf images, lecture image par image, son, note et calque dans Chrome.');
}
const lienMoteur=path.join(dossier('support/moteurs'),'rendu');
if(moteur)fs.symlinkSync(moteur,lienMoteur,'junction');
try{
  const P=new Projet(dossier('films/Source'));
  P.sauver();
  await verifierDonnees(P);
  if(process.argv.includes('--rendu')){await verifierImages();await verifierRendu(P);}
  if(process.argv.includes('--interface'))await verifierFenetre();
}finally{
  serveur?.close();serveur?.closeAllConnections();
  for(const id of ids)await retirerPlateau(id);
  if(moteur)fs.unlinkSync(lienMoteur);
  await effacer(T);
}
