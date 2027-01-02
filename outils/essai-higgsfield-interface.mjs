// Test de l’app dans le navigateur jetable de Dérush, sans connexion ni génération.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import assert from 'node:assert/strict';
const base=fileURLToPath(new URL('../',import.meta.url));
const T=fs.mkdtempSync(path.join(os.tmpdir(),'dr-hf-ui-'));
const dossier=f=>{const d=path.join(T,f);fs.mkdirSync(d,{recursive:true});return d;};
const env=process.env;
for(const k of Object.keys(env))if(/TOKEN|PASSW|ELEVENLABS|PRIVATE|TREG_|API_KEY|SECRET|OPENAI_|ANTHROPIC_|HF_|DERUSH_RELAIS/i.test(k))delete env[k];
env.DERUSH_SUPPORT=dossier('support');env.DERUSH_BIBLIOTHEQUE=dossier('films');
env.DERUSH_DRIVE=dossier('drive');env.DERUSH_SONS=dossier('sons');
env.DERUSH_SANS_MAJ=env.DERUSH_SANS_NAVIGATEUR='1';
env.DERUSH_HIGGSFIELD=process.argv.includes('--accueil')?'1':'0';
env.DERUSH_CLAUDE=env.DERUSH_CODEX=env.DERUSH_AGY=path.join(T,'absent.cjs');
env.DERUSH_HIGGSFIELD_MOTEUR=dossier('moteur');
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,FFMPEG,lancer,portLibreIci,effacer}=await import('../lib/outils.mjs');
const {changerReglages}=await import('../lib/reglages.mjs');
const {demarrerServeur}=await import('../lib/serveur.mjs');
const {sonder}=await import('../lib/medias.mjs');
const file=new FileDAttente();
const accueil=process.argv.includes('--accueil'),montage=process.argv.includes('--montage'),compact=process.argv.includes('--compact');
const intelligent=montage&&process.argv.includes('--intelligent');
const origineFetch=globalThis.fetch;
let idee;
let serveur;
try {
  changerReglages({tuto_vu:true,accueil_vu:true,porte_fermee:true});
  const P=new Projet(dossier('films/Projet test'));
  const video=path.join(T,'Mire.mp4');
  await lancer(FFMPEG,['-nostdin','-v','error','-n','-f','lavfi','-i','testsrc2=size=640x360:rate=24:duration=5','-c:v','libx264',video]);
  P.d.medias.push({id:'M1',nom:'Mire',chemin:video,...await sonder(video),etat:'pret',etapes:{},vignettes:null,analyse:null,transcription:null,erreur:null});
  P.d.compteurs.M=1;
  if (montage) {
    // Moteur jetable sans SDK et sans clé. Le seul téléchargement autorisé est la mire fabriquée ci-dessous.
    const dist=dossier('moteur/dist'),moteur=env.DERUSH_HIGGSFIELD_MOTEUR;
    fs.writeFileSync(path.join(moteur,'.env.local'),'');
    fs.writeFileSync(path.join(moteur,'package.json'),JSON.stringify({name:'derush-higgsfield',version:'0.2.0',type:'module'}));
    fs.writeFileSync(path.join(dist,'modeles.js'),'');
    fs.writeFileSync(path.join(dist,'passerelle.js'),[
      "import fs from 'node:fs';",
      "const r=JSON.parse(fs.readFileSync(0,'utf8'));",
      "fs.appendFileSync('operations.txt',r.action+'\\n');",
      "if(['devis','creer'].includes(r.action) && (!r.video || r.modele!=='genjutsu' || r.images?.length!==1 || r.secondes!==4)) throw Error('Paramètres');",
      "const t={fichier:{url:'https://test.cloudfront.net/objet'},devis:{usd:3.3384,bareme:true},creer:{id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'},etat:{url:'https://test.cloudfront.net/video.mp4',statut:'completed'}};",
      "process.stdout.write(JSON.stringify(t[r.action]));"
    ].join('\n'));
    const photo=path.join(T,'Exemple.jpg'),genere=path.join(T,'Retour.mp4');
    const creer=(entree,...reste)=>lancer(FFMPEG,['-nostdin','-v','error','-n','-f','lavfi','-i',entree,...reste]);
    await creer('color=c=red:size=512x512','-frames:v','1',photo);
    await creer('color=c=royalblue:size=640x360:r=24:d=4','-c:v','libx264',genere);
    globalThis.fetch=async (url,options)=>{
      if (String(url)==='https://test.cloudfront.net/video.mp4') return new Response(fs.readFileSync(genere),{headers:{'content-type':'video/mp4'}});
      if (new URL(url).hostname==='127.0.0.1') return origineFetch(url,options);
      throw new Error('Réseau coupé pour le test.');
    };
    P.d.medias.push({id:'M2',nom:'Objet',chemin:photo,...await sonder(photo),etat:'pret',etapes:{},vignettes:null,analyse:null,transcription:null,erreur:null});
    P.d.compteurs.M=2;
    P.d.montage.push({id:'P1',type:'plan',media:'M1',entree:.5,sortie:2.5,titre:'Prise',notes:'',tags:[],son:{actif:true,gain_db:0,version:'original',avant_s:0,apres_s:0}});
    P.d.compteurs.P=1;
    const {outilsServeur}=await import('../lib/porte-ia.mjs');
    const {ideesHiggsfield}=await import('../lib/higgsfield-idees.mjs');
    const r=await outilsServeur({P}).proposer_effet_higgsfield({media:'M1',images:['M2'],modele:'genjutsu',debut:.5,secondes:2,
      consigne:'Remplacer la tache du centre et préserver les autres couleurs.',zone:{x:.13,y:.13,w:.62,h:.62}});
    assert.equal(r.donnees.generation,false);
    assert.equal(fs.existsSync(path.join(moteur,'operations.txt')),false);
    idee=ideesHiggsfield(P)[0].id;
  }
  P.sauver();
  fs.copyFileSync(video,path.join(dossier('moteur/plans'),'Coucher-de-soleil.mp4'));
  const cle=randomBytes(24).toString('hex');
  const ctx={P:accueil?null:P,file,natif:false,app:false,projetVivant:x=>P.racine===path.resolve(x)?P:null,fermer(){ctx.P=null;}};
  ({serveur}=await demarrerServeur(ctx,{port:await portLibreIci(),cle}));
  const origine='http://127.0.0.1:'+serveur.address().port;
  assert.equal((await fetch(origine+'/api/higgsfield/etat',{method:'POST'})).status,403);
  const clic=clic=>({clic});
  const voir=(jusqua,max=15000)=>({jusqua,max});
  const voirExtrait=voir('document.querySelector(".hf-pilote [data-accord]")?.hidden===false',45000);
  const capture=nom=>env.DERUSH_ESSAI_CAPTURES?{capture:path.join(env.DERUSH_ESSAI_CAPTURES,'hf-'+nom+'.png')}:{attendre:10};
  const valeur=(nom,v)=>({js:'(()=>{const e=document.querySelector(".hf-pilote [name='+nom+']");e.value='+JSON.stringify(v)+';e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}))})()'});
  const coord=p=>'(()=>{const r=document.querySelector(".hf-pilote video")?.getBoundingClientRect();return r&&{x:r.x+r.width*'+p+',y:r.y+r.height*'+p+'}})()';
  const triangle={js:'(()=>{const e=document.querySelector(".hf-pilote [data-surface]"),r=e.getBoundingClientRect();for(const [x,y] of [[.33,.25],[.52,.25],[.46,.57]])e.dispatchEvent(new PointerEvent("pointerdown",{clientX:r.x+r.width*x,clientY:r.y+r.height*y,button:0,bubbles:true}))})()'};
  // Toutes les sorties sont interceptées dans la fenêtre jetable, y compris le lien direct et la console API.
  const intercepterLiens={js:`(() => {
    const origine=window.fetch;
    window.sortiesEffets=[];
    window.fetch=async (url,options)=>{
      const chemin=new URL(url,location.href).pathname;
      if (chemin==='/api/lien' || chemin==='/api/higgsfield/console') {
        window.sortiesEffets.push(chemin==='/api/lien' ? JSON.parse(options.body).url : 'console');
        return Response.json({ok:true});
      }
      const r=await origine(url,options);
      if (chemin!=='/api/higgsfield/etat' || !r.ok) return r;
      const etat=await r.clone().json();
      window.offreEffets=etat.liensAffilies.higgsfield;
      return r;
    };
  })()`};
  const etapes=accueil ? [
    voir('document.querySelector(".hf-pilote video")?.readyState>=2'),
    capture('accueil'),{js:'document.querySelector(".hf-pilote [data-importer]")?.hidden',dire:'Transfert verrouillé'},
    clic('.hf-pilote [data-fermer]'),voir('!!document.querySelector("#voile.cache")')
  ] : intelligent ? [
    voir('window.derush?.projet()?.medias?.length===2'),{attendre:750},
    {js:'window.derush.aller(.75);window.derush.selectionner("P1")'},
    voir('document.querySelector("[data-act=higgsfield] .l-higgsfield img")?.naturalWidth>0'),
    {js:'document.querySelector("[data-act=higgsfield]").click()'},
    voir('document.querySelector(".hf-pilote video")?.readyState>=2 && document.querySelector(".hf-pilote [name=secondes]")?.value==="2"'),
    voir('document.querySelector(".hf-pilote [data-mode-effets]").textContent==="Intelligent" && document.querySelector(".hf-pilote [data-assistant]").getAttribute("aria-pressed")==="true"'),capture('intelligent'),
    clic('.hf-pilote [data-catalogue]'),
    valeur('filtrerEffets','Genjutsu'),
    voir('document.querySelectorAll(".hf-pilote [data-modele-catalogue]").length>=5'),capture('catalogue'),
    valeur('filtrerAcces','liste'),voir('document.querySelector(".hf-pilote [data-nombre-modeles]").textContent.includes("Vérifier")'),
    valeur('filtrerAcces','zone'),valeur('filtrerEffets','lumière'),
    clic('.hf-pilote [data-modele-catalogue="lumiere-photo"]'),
    voir('document.querySelector(".hf-pilote [name=modele]").value==="lumiere-photo" && !document.querySelector(".hf-pilote [data-references]").hidden'),
    clic('.hf-pilote [data-assistant]'),
    valeur('intentionEffet','Le bureau devient une chambre, garder le canapé et le jeune. Modifier la lumière.'),
    clic('.hf-pilote [data-analyser-effets]'),
    voir('document.querySelectorAll(".hf-pilote [data-option=local]").length===2'),capture('conseils'),
    {js:'(()=>{const choix=document.querySelector(".hf-pilote [data-voie]");choix.value="qualite";choix.dispatchEvent(new Event("change"))})()'},
    valeur('nombreEssais',2),voir('document.querySelector(".hf-pilote [data-somme]").textContent.includes("8 crédits")'),
    clic('.hf-pilote [data-garder]'),voir('document.querySelector(".hf-pilote [data-somme]").textContent.includes("1 effet")&&!document.querySelector(".hf-pilote [data-somme]").textContent.includes("8 crédits")'),
    clic('.hf-pilote [data-budget]'),capture('budget'),
    voir('document.querySelector(".hf-pilote [name=suggestions]").checked'),
    clic('.hf-pilote [name=suggestions]'),
    valeur('usd','2.50'),valeur('plan_usd','1.75'),valeur('credits','0'),valeur('plan_credits','0'),
    clic('.hf-pilote [data-sauver-budget]'),
    voir('document.querySelector(".hf-pilote [data-budget]").textContent.includes("2,5") && document.querySelector(".hf-pilote [data-panneau]").hidden'),
    valeur('mode','clip'),valeur('modele','angle'),
    voir('document.querySelector(".hf-pilote [name=styleHf]").options.length===16 && document.querySelector(".hf-pilote [name=acces]").value==="studio"'),
    {js:'document.querySelector(".hf-pilote [data-action]")?.disabled',dire:'Transfert verrouillé'},
    valeur('modele','relight'),
    voir('document.querySelector(".hf-pilote [name=styleHf]").options.length===16'),capture('eclairage'),
    clic('.hf-pilote [data-budget]'),voir('!document.querySelector(".hf-pilote [name=suggestions]").checked'),
    clic('.hf-pilote [name=choixMode][value=local]'),
    clic('.hf-pilote [data-sauver-budget]'),
    voir('document.querySelector(".hf-pilote [data-distant]")?.disabled && !document.querySelector(".hf-pilote [data-atelier-local]").hidden'),
    valeur('effetLocal','copie'),voir('document.querySelector(".hf-pilote [data-action]").disabled'),
    clic('.hf-pilote [name=integral]'),clic('.hf-pilote [data-action]'),
    voir('document.querySelector(".hf-pilote [data-fichier]")?.hidden===false && document.querySelector(".hf-pilote video")?.duration===2',35000),
    voir('document.querySelector(".hf-pilote [data-poser]").hidden && document.querySelector(".hf-pilote [data-importer]").hidden'),
    clic('.hf-pilote [data-modifier]'),valeur('effetLocal','retour'),
    voir('document.querySelector(".hf-pilote [name=copieLocale]")?.options.length===2'),capture('retour'),
    valeur('effetLocal','decor'),valeur('fondLocal','M2'),valeur('objetLocal','forme'),
    voir('document.querySelector(".hf-pilote video")?.readyState>=2'),
    {glisser:{de:coord(.16),vers:coord(.79),pas:6}},
    valeur('outilPoint','garder'),triangle,voir('!document.querySelector(".hf-pilote [data-fin-contour]").disabled'),
    clic('.hf-pilote [data-fin-contour]'),valeur('outilPoint','retirer'),triangle,clic('.hf-pilote [data-fin-contour]'),
    voir('document.querySelectorAll(".hf-pilote [data-points-locaux] polygon").length===2 && document.querySelector(".hf-pilote [data-points-locaux] polygon").getBoundingClientRect().width>12'),capture('contours'),
    clic('.hf-pilote [data-defaire-contour]'),voir('document.querySelectorAll(".hf-pilote [data-points-locaux] polygon").length===1'),
    valeur('effetLocal','effacer'),voir('document.querySelector(".hf-pilote [data-outil=fin]").hidden && document.querySelector(".hf-pilote [name=styleLocal]").value==="voisins"'),
    clic('.hf-pilote [data-verifier-decoupe]'),voir('!document.querySelector(".hf-pilote [data-decoupe]").hidden'),
    clic('.hf-pilote [data-verifier-decoupe]'),valeur('effetLocal','palette'),valeur('fondLocal','M2'),
    clic('.hf-pilote [data-verifier-decoupe]'),voir('!document.querySelector(".hf-pilote [data-decoupe]").hidden'),
    clic('.hf-pilote [data-verifier-decoupe]'),
    valeur('effetLocal','vert'),valeur('fondLocal','M2'),valeur('arrivee',.5),
    voir('!document.querySelector(".hf-pilote [data-action]").disabled && document.querySelector(".hf-pilote [data-paiement]").hidden'),capture('local'),
    clic('.hf-pilote [data-verifier-decoupe]'),
    voir('document.querySelector(".hf-pilote [data-decoupe]")?.hidden===false && document.querySelector(".hf-pilote [data-decoupe]").naturalWidth>0',15000),capture('decoupe'),
    valeur('ambianceFond','ambre'),voir('document.querySelector(".hf-pilote [data-decoupe]").hidden'),
    clic('.hf-pilote [data-action]'),voir('document.querySelector(".hf-pilote [data-poser]")?.hidden===false',35000),
    voir('document.querySelector(".hf-pilote video")?.duration===2 && document.querySelector(".hf-pilote [data-avant]")?.readyState>=2'),capture('local-compare'),
    clic('.hf-pilote [data-controle-effet]'),voir('document.querySelector(".hf-pilote [data-message]")?.textContent.includes("images comparées")',35000),
    valeur('mesure','debut'),voir('document.querySelector(".hf-pilote [data-controle-effet]").disabled'),
    {glisser:{de:coord(.23),vers:coord(.64),pas:6}},
    voir('!document.querySelector(".hf-pilote [data-mesure]").hidden && !document.querySelector(".hf-pilote [name=mesure] [value=fin]").disabled'),
    valeur('mesure','fin'),{glisser:{de:coord(.35),vers:coord(.73),pas:6}},
    clic('.hf-pilote [data-controle-effet]'),
    voir('document.querySelector(".hf-pilote [data-message]")?.textContent.includes("Écart RVB maximal") && document.querySelector(".hf-pilote [data-message]").textContent.includes("Zone à préserver")',35000),
    capture('zone-controle'),
    valeur('mesure','cache'),clic('.hf-pilote [data-controle-effet]'),
    voir('document.querySelector(".hf-pilote [data-message]")?.textContent.includes("Part claire maximale")',35000),
    valeur('mesure','auto'),voir('document.querySelector(".hf-pilote [data-mesure]").hidden'),
    clic('.hf-pilote [data-modifier]'),
    voir('document.querySelector(".hf-pilote [data-message]")?.textContent.includes("variante") && document.querySelector(".hf-pilote [name=ambianceFond]").value==="ambre" && document.querySelector(".hf-pilote [name=arrivee]").value==="0.5" && document.querySelector(".hf-pilote [name=fondLocal]").value==="M2"'),
    {js:'(()=>{const e=document.querySelector(".hf-pilote [name=plan]");e.selectedIndex=1;e.dispatchEvent(new Event("change"))})()'},
    voir('document.querySelector(".hf-pilote [data-poser]")?.hidden===false && !document.querySelector(".hf-pilote [data-poser]").disabled'),
    clic('.hf-pilote [data-poser]'),voir('window.derush.projet().superpositions.length===1 && !!document.querySelector("#voile.cache")'),
    {js:'(()=>{const p=window.derush.projet(),s=p.superpositions[0];return s?.media==="M3" && !s.son.actif && s.debut===0 && s.sortie===2 && p.montage[0].media==="M1"})()',dire:'Calque et source'},
    {attendre:1200}
  ] : montage ? [
    voir('window.derush?.projet()?.medias?.length===2'),{attendre:750},
    {js:'document.querySelector(".carte-media[data-id=M1] .nom").click()'},
    voir('document.querySelector("[data-a=higgsfield] .l-higgsfield img")?.naturalWidth>0'),capture('rush'),
    {js:'document.querySelector("[data-a=higgsfield]").click()'},
    voir('document.querySelector(".hf-pilote video")?.readyState>=2 && document.querySelector(".hf-pilote [name=media]")?.value==="M1"'),
    clic('.hf-pilote [data-fermer]'),
    {js:'window.derush.aller(.75);window.derush.selectionner("P1")'},
    voir('document.querySelector("[data-act=higgsfield] .l-higgsfield img")?.naturalWidth>0'),capture('inspecteur'),
    {js:'document.querySelector("[data-act=higgsfield]").click()'},
    voir('document.querySelector(".hf-pilote video")?.readyState>=2 && document.querySelector(".hf-pilote [name=secondes]")?.value==="2"'),
    clic('.hf-pilote [data-distant]'),
    voir('[...document.querySelectorAll(".hf-pilote,.hf-option,.hf-visuel")].every(e=>e.scrollWidth<=e.clientWidth+1)'),
    clic('.hf-pilote [data-voir-acces]'),voir('document.activeElement?.name==="acces" && document.activeElement.getBoundingClientRect().bottom<=document.querySelector(".hf-option").getBoundingClientRect().bottom+1'),
    {js:'document.querySelector(".hf-option").scrollTop=0'},
    valeur('proposition',idee),voir('document.querySelector(".hf-pilote [name=modele]")?.value==="genjutsu"'),
    voir('document.querySelector(".hf-pilote video")?.readyState>=2'),{attendre:350},capture('proposition'),
    clic('.hf-pilote [data-action]'),voirExtrait,
    voir('document.querySelector(".hf-pilote video")?.duration===4 && document.querySelector(".hf-pilote [data-photos] img")?.naturalWidth>0 && !document.querySelector(".hf-pilote [name=accord]").disabled'),
    {js:'document.querySelector(".hf-pilote [data-action]")?.disabled',dire:'Transfert verrouillé'},
    clic('.hf-pilote [name=accord]'),clic('.hf-pilote [data-action]'),
    voir('document.querySelector(".hf-pilote [data-action]")?.textContent.includes("3,3384")'),capture('devis'),
    clic('.hf-pilote [data-action]'),
    voir('document.querySelector(".hf-pilote [data-poser]")?.hidden===false',60000),
    voir('document.querySelector(".hf-pilote video")?.duration===2 && document.querySelector(".hf-pilote [data-avant]")?.readyState>=2'),
    valeur('part','38'),clic('.hf-pilote [data-lire]'),{attendre:490},capture('avant-apres'),
    valeur('temps',0),clic('.hf-pilote [data-pas="1"]'),
    voir('Math.floor(document.querySelector(".hf-pilote video").currentTime*24)===1'),
    clic('.hf-pilote [data-pas="-1"]'),voir('document.querySelector(".hf-pilote video").currentTime===0'),
    clic('.hf-pilote [data-pas="1"]'),voir('Math.floor(document.querySelector(".hf-pilote video").currentTime*24)===1'),
    valeur('zoom','4'),voir('document.querySelector(".hf-pilote [data-surface]").classList.contains("hf-deplacer")'),
    {glisser:{de:coord(.47),vers:coord(.53),pas:6}},
    voir('document.querySelector(".hf-pilote [data-surface]").style.transform.includes("scale(4)") && !document.querySelector(".hf-pilote [data-surface]").style.transform.includes("translate(0px")'),
    clic('.hf-pilote [data-detail]'),voir('document.querySelector(".hf-pilote [data-image-hd]")?.naturalWidth===640 && !document.querySelector(".hf-pilote [data-image-hd]").hidden',30000),
    capture('detail'),
    clic('.hf-pilote [data-point="1"]'),valeur('xLocal','15'),valeur('lumiereLocal','6'),valeur('retraitLocal','12'),
    voir('document.querySelector(".hf-pilote [data-image-hd]")?.hidden===true'),
    clic('.hf-pilote [data-affiner]'),
    voir('document.querySelector(".hf-pilote [data-estimation]")?.textContent.includes("Raccord local")',45000),
    voir('document.querySelector(".hf-pilote video")?.readyState>=2 && !document.querySelector(".hf-pilote [data-poser]").disabled'),
    voir('document.querySelector(".hf-pilote [name=zoom]").value==="4" && document.querySelector(".hf-pilote [name=part]").value==="38"'),
    voir('[...document.querySelectorAll(".hf-pilote,.hf-option,.hf-visuel")].every(e=>e.scrollWidth<=e.clientWidth+1)'),
    voir('document.querySelector(".hf-pilote [data-fichier]")?.hidden===false'),
    {attendre:420},capture('raccord'),
    clic('.hf-pilote [data-poser]'),voir('window.derush.projet().superpositions.length===1 && !!document.querySelector("#voile.cache")'),
    {js:'(()=>{const p=window.derush.projet(),s=p.superpositions[0];return s?.media==="M3" && !s.son.actif && s.debut===0 && s.sortie===2 && p.montage[0].media==="M1"})()',dire:'Calque et source'},
    {js:'document.querySelector("[data-a=annuler]").click()'},voir('window.derush.projet().superpositions.length===0'),
    {js:'document.querySelector("[data-a=refaire]").click()'},voir('window.derush.projet().superpositions.length===1'),{attendre:1700},capture('pose')
  ] : [
    voir('window.derush?.projet()?.medias?.length===1 && document.querySelector("#b-connexions")?.offsetWidth>0'),{attendre:800},
    intercepterLiens,clic('[data-panneau=habiller]'),voir('document.querySelector("[data-hab=effets]")?.offsetWidth>0'),
    clic('[data-hab=effets]'),voir('document.querySelector("#p-effets [data-higgsfield] .l-higgsfield img")?.naturalWidth>0'),
    // La barre des catégories ne doit pas recouvrir le bas du bouton, même dans une petite fenêtre.
    voir(`(() => {
      const b=document.querySelector('#p-effets [data-higgsfield]'), rect=b.getBoundingClientRect();
      return rect.width>0 && b.scrollWidth<=b.clientWidth+1 &&
        rect.bottom<=document.querySelector('#p-effets .nav-effets').getBoundingClientRect().top+1 &&
        b.contains(document.elementFromPoint(rect.left+rect.width/2,rect.bottom-2));
    })()`),capture('habiller'),clic('#p-effets [data-higgsfield]'),
    voir('document.querySelector(".hf-entete img.hf-marque")?.naturalWidth===3995 && window.sortiesEffets.length===0'),
    clic('.hf-pilote [data-fermer]'),voir('!!document.querySelector("#voile.cache")'),
    {js:'document.querySelector("#b-connexions").click()'},
    voir('!!document.querySelector("[data-cx-higgsfield]")',15000),{attendre:350},capture('connexions'),clic('[data-cx-higgsfield]'),
    voir('document.querySelector(".hf-pilote [name=modele]")?.options.length>1'),
    voir('document.querySelector(".hf-entete img.hf-marque")?.naturalWidth===3995 && document.querySelector(".hf-entete img.hf-marque")?.alt==="Higgsfield"'),
    voir('document.querySelector(".hf-entete").scrollWidth<=document.querySelector(".hf-entete").clientWidth+1'),
    {attendre:400},capture('plan'),
    voir('window.sortiesEffets.length===0 && document.querySelectorAll(".hf-pilote [data-inscription] [data-lien]").length===2'),
    voir('document.querySelector(".hf-pilote [data-inscription]").getBoundingClientRect().bottom<=document.querySelector(".hf-option").getBoundingClientRect().bottom+1'),
    {js:'document.querySelectorAll(".hf-pilote [data-inscription] [data-lien]").forEach(b=>b.click())'},
    voir('window.sortiesEffets.length===0'),
    clic('.hf-pilote [data-inscription] [data-lien]'),
    clic('.hf-pilote [data-inscription] .service-lien'),
    valeur('acces','api'),clic('.hf-pilote [data-console]'),
    voir('JSON.stringify(window.sortiesEffets)===JSON.stringify([window.offreEffets,"https://higgsfield.ai/","console"])'),
    valeur('acces','cli'),voir('document.querySelector(".hf-pilote [data-connexion]")?.hidden===false || document.querySelector(".hf-pilote [data-installer]:not([hidden])")?.textContent.includes("CLI")'),
    voir('window.sortiesEffets.length===3 && document.querySelector(".hf-option").scrollWidth<=document.querySelector(".hf-option").clientWidth+1'),
    valeur('acces','api'),valeur('mode','zone'),valeur('media','M1'),valeur('consigne','Ajouter un nuage'),
    voir('document.querySelector(".hf-pilote video")?.readyState>=2'),{attendre:250},
    {glisser:{de:coord(.15),vers:coord(.8),pas:12}},voir('!document.querySelector(".hf-pilote [data-action]")?.disabled'),capture('cadre'),
    clic('.hf-pilote [data-action]'),voirExtrait,
    voir('document.querySelector(".hf-pilote video")?.duration===4'),capture('extrait'),
    {js:'document.querySelector(".hf-pilote [data-action]")?.disabled',dire:'Transfert verrouillé'},
    clic('.hf-pilote [data-modifier]'),clic('.hf-pilote [data-fermer]'),voir('!!document.querySelector("#voile.cache")')
  ];
  if(env.DERUSH_ESSAI_CAPTURES)fs.mkdirSync(env.DERUSH_ESSAI_CAPTURES,{recursive:true});
  const f=path.join(T,'gestes.json');fs.writeFileSync(f,JSON.stringify(etapes));
  const {stdout}=await promisify(execFile)(process.execPath,['outils/essai-interface.mjs',origine+'/?c='+cle,f,...(compact?['1280','768']:['1380','900'])],
    {env:{...env,TMPDIR:dossier('chrome')},cwd:base,windowsHide:true,timeout:220000});
  assert.doesNotMatch(stdout,/jamais vrai|introuvable|ERREURS DE LA PAGE/);
  assert.match(stdout,/Transfert verrouillé.*true/);
  if(intelligent){
    assert.match(stdout,/Calque et source.*true/);
    assert.ok(!fs.existsSync(path.join(env.DERUSH_HIGGSFIELD_MOTEUR,'operations.txt')));
    assert.equal(P.d.medias[2].effet_local,'vert');
    assert.equal(P.d.superpositions[0]?.son.actif,false);
    assert.equal(P.d.montage[0].media,'M1');
  } else if (montage) {
    assert.match(stdout,/Calque et source.*true/);
    assert.deepEqual(fs.readFileSync(path.join(env.DERUSH_HIGGSFIELD_MOTEUR,'operations.txt'),'utf8').trim().split(/\s+/),['fichier','fichier','devis','devis','creer','etat']);
    assert.equal(P.d.superpositions[0]?.son.actif,false);
    assert.equal(P.d.montage[0].media,'M1');
    assert.equal(P.d.medias[2].origine_higgsfield,true);
    assert.match(P.d.medias[2].nom,/Raccord/);
    const d=path.join(env.DERUSH_HIGGSFIELD_MOTEUR,'travaux');
    assert.ok(!fs.readdirSync(d).some(id=>fs.readdirSync(path.join(d,id)).some(n=>/^(extrait\.mp4|reference-\d\.jpg)$/.test(n))));
  }
  assert.equal(P.d.medias.length,montage?3:1);
  assert.equal(fs.existsSync(path.join(env.DERUSH_HIGGSFIELD_MOTEUR,'budget-essai.json')),false);
  console.log(intelligent?'Mode Intelligent, budget, styles, mode local, rendu et pose vérifiés dans la fenêtre.':montage?'Dérush en mode normal, proposition du monteur, devis simulé, retour, comparaison, calque et annulation vérifiés.':accueil?'Démarrage du pilote sans projet vérifié.':'Fenêtre, accès, vidéo, rectangle, extrait muet et refus du transfert sans accord vérifiés.');
} catch(e) {
  console.error((String(e.stdout??'')+' '+String(e.message)).replace(/https?:\/\/\S+|\w{32,}/g,'…').slice(0,1200));process.exitCode=1;
} finally {
  globalThis.fetch=origineFetch;
  serveur?.closeAllConnections();
  serveur?.close();
  await effacer(T);
}
