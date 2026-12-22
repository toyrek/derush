// Une bibliothèque neuve avec la démonstration et trois fichiers synthétiques.
// --interface ouvre Chrome sans fenêtre. Aucun compte, aucun envoi.
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';

const base=fileURLToPath(new URL('../',import.meta.url));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-real-'));
const env=process.env, envChrome={...env};
const dir=nom=>{const d=path.join(T,nom);fs.mkdirSync(d,{recursive:true});return d;};
env.DERUSH_SUPPORT=dir('support');env.DERUSH_BIBLIOTHEQUE=dir('films');
env.DERUSH_DRIVE=dir('drive');env.DERUSH_SONS=dir('sons');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
env.HOME=env.USERPROFILE=dir('maison');env.APPDATA=dir('app');env.LOCALAPPDATA=dir('local');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.TEMP=env.TMP=env.TMPDIR=dir('temp');
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const {changerReglages}=await import('../lib/reglages.mjs');
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,ffmpeg,effacer}=await import('../lib/outils.mjs');
const {demarrerServeur}=await import('../lib/serveur.mjs');
const {preparerJapon,sourcesJapon}=await import('../lib/demonstration.mjs');
const {cleProjetFenetre}=await import('../lib/commun.mjs');
const {commandeRealisation,suivreLesLivraisons}=await import('../lib/realisation.mjs');
const {lireConsignes,reglesBrief,comparerFilms}=await import('../lib/lecture-film.mjs');
const {lireAvisBrief}=await import('../lib/avis-realisation.mjs');
const {fichierLivre,signalerLivraison}=await import('../lib/livraison.mjs');
let serveur;
try{
  changerReglages({tuto_vu:true,accueil_vu:true});
  const file=new FileDAttente();
  const P=new Projet(dir('films/Japon'));
  await preparerJapon(P,sourcesJapon(),file);
  const contexte={file},cible={projet_attendu:cleProjetFenetre(P.racine),video_attendue:P.d.sequence};
  const action=(action,a={})=>commandeRealisation(P,{...cible,action,...a},contexte);
  await assert.rejects(action('etat',{video_attendue:'V88'}),/changé/);
  const sortie={largeur:640,hauteur:360,fps:25};
  const lignes=lireConsignes(reglesBrief({objectif:'Horizontal',duree_visee:'moins de 10 s'},sortie,'Dire : Kamakura\nSilence max 1 s\nAuthentique'),
    {...sortie,duree:10,son:{lufs:-15,silences:[[2,4]]},parole:{phrases:[{t:1,texte:'À Kamakura, il y a le train.'}]}},sortie);
  assert.deepEqual(lignes.map(l=>l.etat),['conforme','écart','conforme','conforme','écart','à vérifier']);
  const avis=lireAvisBrief(lignes,10,{controle:[{numero:1,avis:'manque',preuve:'X'},{numero:6,temps:55,preuve:'Impossible',avis:'conforme'}]});
  assert.equal(avis[0].etat,'conforme');assert.equal(avis.at(-1).temps,null);assert.equal(avis.at(-1).avis,'incertain');
  console.log('✓ Projet ouvert, MP4 et consignes. Un avis ne remplace jamais une mesure.');
  const d=dir('films/Japon/vidéos');
  const film=async(nom,effet,son)=>{
    await ffmpeg(['-y','-f','lavfi','-i','color=c=navy:s=320x180:r=30:d=4','-f','lavfi','-i','sine=frequency=550:duration=4',
      '-vf',effet,'-af',son,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',path.join(d,nom)]);
    return {nom,revision:fichierLivre(P,nom)};
  };
  const A=await film('base.mp4','null','anull');
  const B=await film('image.mp4',"drawbox=20:20:100:100:red:t=fill:enable='between(t,1,1.9)'",'anull');
  const C=await film('son.mp4','null',"volume=0:enable='between(t,2,2.9)'");
  const visuel=await comparerFilms(P,{avant:A,apres:B});
  const audio=await comparerFilms(P,{avant:A,apres:C});
  for(const [x,t,raison] of [[visuel,1,'Image'],[audio,2,'Son']]){
    assert.equal(x.plages.length,1,JSON.stringify(x));
    assert.equal(x.plages[0].raison,raison);
    assert.ok(Math.abs(x.plages[0].avant[0]-t)<.25,JSON.stringify(x));
  }
  await assert.rejects(comparerFilms(P,{avant:A,apres:{...C,revision:'ancienne'}}),/changé/);
  const fin=suivreLesLivraisons(file,p=>p===P);
  const annonce=(x,seq=P.d.sequence)=>signalerLivraison(P,seq,x.nom);
  annonce(C);
  assert.equal((await action('bilan',{film:C})).en_cours,false);
  const opt=await action('suivi-brief',{actif:true});
  annonce(C,'V888');
  assert.equal((await action('bilan',{film:C})).en_cours,false);
  annonce(C);annonce(C);
  assert.equal((await action('bilan',{film:C})).en_cours,true);
  await file.vide();
  const controle=(await action('bilan',{film:C})).bilan;
  assert.ok(controle.automatique&&controle.lignes.length);
  assert.equal(file.etat().recents.filter(t=>t.meta.type==='controle-brief').length,1);
  annonce(A);
  await action('suivi-brief',{actif:false,revision:opt.revision});
  await file.vide();
  assert.equal((await action('bilan',{film:A})).bilan,null);
  await assert.rejects(action('suivi-brief',{actif:true,revision:opt.revision}),/modification/);
  fin();
  console.log('✓ Suivi local de la livraison unique, choix de vidéo, retrait immédiat et refus d’une case périmée.');
  const {travail}=await action('brief',{film:B});
  await file.vide();
  const bilan=await action('suivre',{id:travail});
  assert.equal(bilan.etat,'fini',bilan.erreur);
  const choix={film:B,revision:bilan.resultat.revision,numero:2,choix:'à reprendre'};
  const maj=await action('viser',choix);
  assert.equal(maj.lignes[1].decision,'à reprendre');
  await assert.rejects(action('viser',choix),/changé/);
  console.log('✓ Écarts visuels et sonores isolés sur trois MP4, contrôle, décision et refus d’une révision périmée.');
  if(process.argv.includes('--interface')){
    // Une vidéo dont le son commence dans le plan précédent et déborde sur le suivant.
    const {sonder}=await import('../lib/medias.mjs');
    const chemin=path.join(P.racine,'rushes','train-avec-son.mp4');
    fs.copyFileSync(path.join(d,'base.mp4'),chemin);
    const m=P.d.medias[1];
    Object.assign(m,await sonder(chemin),{chemin});
    Object.assign(P.d.montage[1],{entree:1,sortie:3,son:{actif:true,avant_s:.6,apres_s:.6,gain_db:-3}});
    fs.writeFileSync(path.join(P.dossierMedia(m.id),'mots.json'),JSON.stringify({mots:[{t:'[rires]',d:1,f:1.6,ev:true}]}));
    P.sauver();
    P.appliquer({espace:'moi'});
    const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
    for(const f of [A,B,C])outilsEditoriaux(()=>P).commenter_livraison({video:f.nom,revision:f.revision,temps:.6,texte:'Relis cette zone',dessin:[[[100,200],[600,700],[860,190]]]});
    const cle=randomBytes(24).toString('hex');
    const ctx={P,file,natif:false,app:false,projetVivant:d=>P.racine===path.resolve(d)?P:null,fermer(){ctx.P=null;}};
    ({serveur}=await demarrerServeur(ctx,{port:0,cle}));
    const url='http://127.0.0.1:'+serveur.address().port+'/?c='+cle;
    const sortie=env.DERUSH_ESSAI_CAPTURES;
    if(sortie)fs.mkdirSync(sortie,{recursive:true});
    const capture=nom=>sortie?{capture:path.join(sortie,nom+'.png')}:{attendre:10};
    const clic=s=>({clic:s}),voir=s=>({jusqua:'!!document.querySelector('+JSON.stringify(s)+')',max:10000});
    const onglet=id=>clic('[data-onglet="'+id+'"]'),bouton=id=>clic('[data-real="'+id+'"]');
    const pointe=(x,y)=>'(()=>{const b=document.querySelector("[data-protection] canvas").getBoundingClientRect();return {x:b.x+b.width*'+x+',y:b.y+b.height*'+y+'}})()';
    const etapes=[
      voir('#ecran-montage:not(.cache)'),{attendre:800},
      {js:'derush.aller(2.6)'},{jusqua:'[...document.querySelectorAll("audio")].some(a=>a.dataset.media?.startsWith("M2:") && Math.abs(a.currentTime-.6)<.12 && !a.muted)',max:3000},
      {js:'derush.aller(5.2)'},{jusqua:'[...document.querySelectorAll("audio")].some(a=>a.dataset.media?.startsWith("M2:") && Math.abs(a.currentTime-3.2)<.12 && !a.muted)',max:3000},
      {js:'derush.aller(0)'},clic('#outils-editeur summary'),{attendre:240},clic('#b-debutant'),
      voir('#ecran-montage.debutant'),capture('simple'),clic('#b-real-rapide'),voir('[data-real=voir]'),
      {jusqua:'document.querySelector(".real-espace nav").scrollHeight<=document.querySelector(".real-espace nav").clientHeight+1'},
      capture('apercu'),onglet('retouches'),voir('[data-real=chercher]'),bouton('chercher'),voir('[data-real=tout]'),
      {jusqua:'[...document.querySelectorAll(".real-passages button")].some(b=>b.textContent.includes("de ")&&b.textContent.includes(" à "))'},capture('retouches'),
      bouton('tout'),{jusqua:'document.querySelector(".real-film")?.readyState>=2'},bouton('stop'),
      {jusqua:'document.querySelector(".real-film").paused && !document.querySelector("[data-ici]").textContent'},
      bouton('p0'),{jusqua:'document.querySelector("[data-ici]").textContent.startsWith("Après")'},bouton('stop'),
      onglet('brief'),voir('[data-real=controler]:enabled'),clic('[data-automatique]'),voir('[data-automatique]:checked:enabled'),clic('[data-automatique]'),voir('[data-automatique]:not(:checked):enabled'),
      // Un bilan précédent peut rester visible pendant la nouvelle lecture. Attendre la fin avant de changer d’onglet.
      bouton('controler'),voir('[data-real=controler]:enabled'),voir('[data-choix="0"]'),capture('controle'),
      onglet('diagnostic'),voir('[data-cache]'),capture('diagnostic'),
      onglet('tournage'),voir('[data-actif]'),bouton('suggerer'),voir('[data-prise]'),clic('[data-actif]'),bouton('sauver'),
      {jusqua:'document.querySelector(".real-etat").textContent.includes("Liste disponible")'},capture('tournage'),
      onglet('projection'),voir('[data-revoir]'),{jusqua:'document.querySelector("[data-projecteur] video").readyState>=2'},
      clic('[data-revoir]'),{attendre:350},voir('[data-projecteur] canvas:not([hidden])'),capture('projection'),
      clic('[data-resoudre]'),{jusqua:'document.querySelector("[data-resoudre]").textContent==="Rouvrir"'},
      onglet('protection'),voir('[data-protection] canvas'),{jusqua:'document.querySelector("[data-protection] video").readyState>=2'},
      {js:'document.querySelector("[data-protection]").scrollIntoView({block:"center"})'},
      {glisser:{de:pointe(.15,.1),vers:pointe(.45,.7)}},voir('[data-masquer]:checked'),capture('masque'),
      bouton('sauver'),{jusqua:'document.querySelector(".real-etat").textContent.includes("Masques enregistrés")'},clic('[data-confirme]'),voir('[data-confirme]:checked'),bouton('exporter'),{attendre:1800},capture('exportmasque'),{js:'document.querySelector(".real-etat").textContent',dire:'Masque'},voir('[data-resultat] video'),
      onglet('memoire'),voir('[data-observer]'),clic('[data-observer]'),clic('[data-suivre]'),bouton('options'),
      voir('[data-real=episode]'),bouton('episode'),voir('[data-fiche=episode0]'),capture('memoire'),
      bouton('comparer'),voir('[data-reprises] h5'),clic('[data-fiche=episode0] summary'),voir('[data-fiche=episode0][open]'),bouton('effacer0'),{jusqua:'!document.querySelector("[data-fiche=episode0]")'},
      onglet('reference'),voir('[data-real=analyser]'),bouton('analyser'),voir('[data-direction]'),capture('reference'),
      onglet('reactions'),voir('[data-real=chercher]'),bouton('chercher'),voir('[data-real=retenir]'),bouton('retenir'),voir('[data-choix] .real-ok'),
      onglet('scenario'),voir('[data-prop=voix]'),
      {js:`(()=>{const t=document.querySelector('[data-prop=voix]');t.value='En 1890 à Tokyo.';t.dispatchEvent(new Event('input',{bubbles:true}));})()`},
      bouton('valider'),voir('[data-real=texte]:enabled'),capture('scenario'),
      bouton('sources'),voir('[data-fait]'),capture('sources'),bouton('scenario'),voir('[data-real=texte]:enabled'),
      bouton('texte'),voir('[data-real=creer]:enabled'),
      onglet('carte'),voir('[data-lieu]'),
      {js:`[...document.querySelectorAll('[data-lieu]')].forEach((l,i)=>[...l.querySelectorAll('input')].forEach((e,j)=>{e.value=[['Tokyo',35.68,139.77],['Osaka',34.69,135.5]][i][j];e.dispatchEvent(new Event('input',{bubbles:true}));}))`},
      bouton('voir'),voir('[data-accord]'),{attendre:1800},capture('carte'),clic('[data-accord]'),bouton('poser'),voir('#voile.cache'),
      {js:'document.querySelector("#b-real-rapide").click()'},voir('[data-real=voir]'),
      clic('[data-fin]'),clic('#b-precis'),voir('#ecran-montage:not(.debutant)'),
      clic('#b-recherche'),voir('.recherche-projet input'),
      {js:'(()=>{const q=document.querySelector(".recherche-projet input");q.value="doublage";q.dispatchEvent(new Event("input",{bubbles:true}));})()'},
      voir('[data-choix="0"]'),clic('[data-choix="0"]'),voir('[data-onglet="international"][aria-current="true"]'),voir('[data-langue]'),
      clic('[data-fin]'),voir('#voile.cache'),
      ...[['GPS','carte','[data-lieu]'],['plaque','protection','[data-protection] canvas']].flatMap(([mot,nom,sel])=>[
        clic('#b-recherche'),voir('.recherche-projet input'),
        {js:`(()=>{const q=document.querySelector(".recherche-projet input");q.value="${mot}";q.dispatchEvent(new Event("input",{bubbles:true}));})()`},
        voir('[data-choix="0"]'),clic('[data-choix="0"]'),voir('[data-onglet="'+nom+'"][aria-current="true"]'),voir(sel),
        clic('[data-fin]'),voir('#voile.cache'),
      ]),
      {js:'document.querySelector("#voile").classList.contains("cache")',dire:'Terminé'}
    ];
    const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(etapes));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',url,fichier,'1280','840'],
      {env:{...envChrome,TMPDIR:env.TMPDIR,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:base,windowsHide:true,timeout:140000});
    assert.doesNotMatch(stdout,/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    assert.match(stdout,/Terminé : true/);
    console.log('✓ Parcours avec Chrome, du mode débutant au contrôle du MP4.');
  }
}finally{
  serveur?.close();serveur?.closeAllConnections();
  await effacer(T);
}
