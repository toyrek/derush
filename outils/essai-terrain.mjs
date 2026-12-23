// Vrai téléphone local simulé sur 127.0.0.1. Le monteur est une fonction de test.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-terrain-'));
const env=process.env, envChrome={...env};
function dossier(nom){const d=path.join(T,nom);fs.mkdirSync(d,{recursive:true});return d;}
env.DERUSH_SUPPORT=dossier('support');env.DERUSH_BIBLIOTHEQUE=dossier('films');
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_DRIVE=dossier('drive');env.DERUSH_SONS=dossier('sons');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_/i.test(k)){delete env[k];delete envChrome[k];}
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,ffmpeg,effacer,lancer,FFMPEG}=await import('../lib/outils.mjs');
const {creerTelephone,sourceDerush}=await import('../lib/telephone.mjs');
const {commandeTournage,tournageMobile}=await import('../lib/assistant-tournage.mjs');
const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
const {piece}=await import('../lib/pieces.mjs');
const {fichierLivre}=await import('../lib/livraison.mjs');
let tel;
try{
  const P=new Projet(dossier('films/Tournage'));
  P.sauver();
  const nom='essai.mp4', film=path.join(dossier('films/Tournage/vidéos'),nom);
  await ffmpeg(['-f','lavfi','-i','color=blue:s=480x270:r=25:d=4','-pix_fmt','yuv420p','-c:v','libx264',film]);
  const revision=fichierLivre(P,nom);
  const ctx={P,file:new FileDAttente()},demandes=[];
  const source=sourceDerush(ctx,{demander:async(projet,args)=>{
    assert.equal(projet,P);assert.ok(args.projetCourant());demandes.push(args);
    return {etat:'en_cours',moteur:'codex'};
  }});
  const cartes=()=>({en0:[{address:'192.168.1.23',family:'IPv4',internal:false}]});
  tel=creerTelephone({source,fichier:path.join(T,'telephone.json'),port:0,hote:'127.0.0.1',cartes,eveil:()=>({kill(){},once(){}})});
  await tel.allumer();
  const url='http://127.0.0.1:'+tel.port;
  let jeton;
  async function requete(route,donnees,statut=200){
    const reponse=await fetch(url+'/api/'+route,{method:donnees?'POST':'GET',headers:{
      ...(jeton?{'x-derush-telephone':jeton}:{}),'content-type':'application/json'},body:JSON.stringify(donnees)});
    const r=await reponse.json();
    assert.equal(reponse.status,statut,route+' — '+reponse.status+' '+(r.erreur??''));
    return r;
  }
  const code=new URL((await tel.ouvrirJumelage()).jumelage.lien).hash.slice(3),moi=randomBytes(15).toString('base64url');
  await requete('jumeler',{code,moi});
  tel.repondre(tel.etat().demandes[0].id,true);
  jeton=(await requete('jumeler',{moi})).jeton;
  assert.ok(jeton);
  const enregistrer=(plans,actif=true)=>commandeTournage(P,{action:'tournage-enregistrer',revision:tournageMobile(P)?.revision,actif,plans},{});
  const r=enregistrer([{texte:'Un plan large de la gare'},{texte:'Le panneau des départs',origine:film}]);
  const lecture=await requete('etat');
  assert.ok(!lecture.tournage);
  const cible=lecture.projet.cible;
  const cocher={id:r.plans[0].id,revision:r.revision,cible,fait:true};
  const dessin=[[[100,200],[500,500],[900,800]]];
  const a={id:randomUUID(),video:nom,revision,temps:.6,texte:'Masque la plaque',dessin,cible};
  await requete('tournage',cocher,403);
  await requete('annoter',a,403);
  tel.regler({ecrire:true});
  const pilote=await requete('etat');
  assert.equal(pilote.peut.annoter,true);
  assert.equal(pilote.tournage.plans.length,2);
  assert.ok(!JSON.stringify(pilote.tournage).includes(nom));
  assert.equal(pilote.videos[0].revision,revision);
  assert.ok((await requete('tournage',cocher)).plans[0].fait);
  assert.ok(tournageMobile(P).plans[0].fait);
  await requete('tournage',cocher,409);
  await requete('annoter',{...a,id:randomUUID(),dessin:[[[1001,500],[1000,0]]]},409);
  await requete('annoter',{...a,id:randomUUID(),revision:'inconnue'},409);
  await requete('annoter',{...a,id:randomUUID(),cible:'changement'},409);
  await requete('commenter',a);
  const notes=outilsEditoriaux(()=>P).lire_commentaires(a).donnees;
  assert.deepEqual(notes[0].dessin,dessin);
  assert.equal(demandes.length,0);
  await Promise.all([requete('annoter',a),requete('annoter',a)]);
  await requete('annoter',{...a,texte:'Autre consigne'},409);
  assert.equal(demandes.length,1);
  assert.match(demandes[0].message,/0\.600 s.*image jointe.*\nMasque la plaque/);
  const image=piece(P,demandes[0].pieces[0]);
  assert.ok(fs.statSync(image.chemin).size);
  const {out}=await lancer(FFMPEG,['-v','error','-i',image.chemin,'-pix_fmt','rgb24','-f','rawvideo','-']);
  let rouges=0;
  for(let i=0;i<out.length;i+=3)if(out[i]>175&&out[i+1]<100&&out[i+2]<135)rouges++;
  assert.ok(rouges>120,rouges+' pixels rouges');
  console.log('✓ Jumelage, deux prises, conflit, note distincte, demande unique et JPEG contrôlé sur les pixels.');
  if(process.argv.includes('--interface')){
    const cap=env.DERUSH_ESSAI_CAPTURES;
    if(cap)fs.mkdirSync(cap,{recursive:true});
    const capture=nom=>cap?{capture:path.join(cap,nom+'.png')}:{attendre:10};
    const js=js=>({js}),clic=clic=>({clic}),voir=jusqua=>({jusqua,max:12000});
    const pointe=(x,y)=>'(()=>{const b=document.querySelector("#m-trace").getBoundingClientRect();return {x:b.x+b.width*'+x+',y:b.y+b.height*'+y+'}})()';
    const gestes=[
      // la page d'abord : juste après l'ouverture, Chrome refuse le stockage d'un document encore vide
      voir('location.protocol==="http:"&&document.readyState==="complete"'),
      js('localStorage.setItem("derush.telephone",'+JSON.stringify(jeton)+'); setTimeout(()=>location.reload(),100);true'),
      {attendre:300},voir('!!document.querySelector("#m-tournage input")'),
      js('document.querySelector("#m-tournage").scrollIntoView({block:"center"})'),capture('terrain'),
      clic('#m-tournage input:not(:checked)'),voir('document.querySelector("#m-tournage progress").value===2'),
      voir('!!document.querySelector("#m-video:not([hidden])")'),
      js('let v=document.querySelector("#m-video");v.muted=true;v.play();true'),
      voir('document.querySelector("#m-video").readyState>=2'),
      js('document.querySelector("#m-video").pause();document.querySelector("#m-video").currentTime=.45'),
      voir('(v=>v.paused&&!v.seeking&&v.readyState>=2)(document.querySelector("#m-video"))'),clic('#m-commentaire summary'),clic('#m-dessiner'),
      voir('!document.querySelector("#m-trace").hidden'),
      js('document.querySelector("#m-trace").scrollIntoView({block:"center"})'),{attendre:350},
      {glisser:{de:pointe(.32,.23),vers:pointe(.56,.75)}},voir('!document.querySelector("#m-retoucher").hidden'),
      js('document.querySelector("#m-revue [name=texte]").value="Réduis ce reflet"'),capture('dessin-mobile'),
      clic('#m-retoucher'),voir('document.querySelector("#m-revue small").textContent.includes("transmise")'),
      js('true')
    ];
    const fichier=path.join(T,'gestes.json');fs.writeFileSync(fichier,JSON.stringify(gestes));
    const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',url+'/',fichier,'390','844'],
      {env:{...envChrome,TMPDIR:T,DERUSH_SUPPORT:env.DERUSH_SUPPORT},cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,timeout:60000});
    assert.doesNotMatch(stdout.replaceAll(jeton,'[retiré]'),/jamais vrai|introuvable|ERREURS DE LA PAGE/);
    assert.equal(demandes.length,2);
    assert.ok(tournageMobile(P).plans[1].fait);
    console.log('✓ Télécommande sur Chrome, coche, pause, trait puis remise de la seconde image.');
  }
  const nb=demandes.length;
  enregistrer(tournageMobile(P).plans,false);
  assert.ok(!(await requete('etat')).tournage);
  tel.regler({ecrire:false});
  await requete('annoter',{...a,id:randomUUID()},403);
  assert.equal(demandes.length,nb);
  console.log('✓ Retrait du partage et du pilotage.');
}finally{await tel?.eteindre();await effacer(T);}
