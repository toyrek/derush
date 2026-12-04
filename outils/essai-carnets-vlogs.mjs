// « --ia » utilise les moteurs et le compte configurés avec deux mires créées pour cet essai.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as attendre} from 'node:timers/promises';
const choixIA=process.argv.find(a=>a==='--ia'||a.startsWith('--ia='));
const moteurReel=choixIA?.split('=')[1]||'claude',reel=!!choixIA;
if(reel&&!['claude','codex','gemini'].includes(moteurReel))throw Error('Choisis --ia=claude, --ia=codex ou --ia=gemini.');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-essai-vlogs-'));
process.env.DERUSH_BIBLIOTHEQUE=path.join(d,'bibliotheque');
if(!reel)process.env.DERUSH_SUPPORT=path.join(d,'support');
const {ffmpeg}=await import('../lib/outils.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {creerCarnetsVlogs}=await import('../lib/vlogs.mjs');
const {revueReseaux}=await import('../lib/vlogs-montage.mjs');
const {plansVerifies,selectionnerPassages}=await import('../lib/vlogs-redaction.mjs');
const {Projet}=await import('../lib/projet.mjs');
const repertoire=path.join(d,'tournage'),sous=path.join(repertoire,'suite');
fs.mkdirSync(sous,{recursive:true});
const a=path.join(repertoire,'matin.mp4'),b=path.join(sous,'soir.mp4');
const meta=['-metadata','com.apple.quicktime.creationdate=2026-11-04T08:30:00+09:00','-metadata','com.apple.quicktime.location.ISO6709=+34.84+135.47/','-movflags','use_metadata_tags'];
await ffmpeg(['-y','-f','lavfi','-i','testsrc2=size=480x270:rate=15:duration=2','-f','lavfi','-i','sine=frequency=880:duration=2','-c:v','libx264','-c:a','aac',...meta,a]);
await ffmpeg(['-y','-f','lavfi','-i','color=blue:size=180x320:rate=15:duration=2','-c:v','libx264','-metadata','creation_time=2026-11-04T01:20:00Z',b]);
const racine=path.join(d,'carnets');let lancement=0,date=new Date(2026,11,3,14,30);
const etats=new Map();
const factice=({reperes,reponses,retouche})=>Promise.resolve({auteur:'Conseiller d’essai',questions:['Quelle découverte faut-il raconter ?'],
  idees:[{titre:retouche?'Version corrigée':Object.values(reponses)[0]||'Du matin au soir',angle:'Le fil de la journée',plans:reperes.map(r=>({...r, a:Math.min(r.de+(retouche?1:1.75),r.a)}))},
    {titre:'Le deuxième moment',angle:'Un plan court',plans:[reperes.at(-1)]}]});
const service={etatAnalyse(P,video){return etats.get(video)??{etat:'rien',axes:[]};},
  lancerAnalyse(P,video){lancement++;etats.set(video,{etat:'fini',axes:[],resultat:{score:82,verdict:'Lisible',priorites:[],axes:[],moteur:'claude'}});}};
const options={racine,maintenant:()=>new Date(date),...(!reel?{rediger:factice,revue:(P,a,l)=>revueReseaux(P,a,l,service)}:{})};
let carnet=creerCarnetsVlogs(options),ok=false;
try{
  const args={source:repertoire,espace:'neutre',ia:reel?moteurReel:'auto',double:true,format:'vertical'};
  const {id}=carnet.creer(args);assert.equal(carnet.creer(args).id,id);
  if(!reel){
    carnet.agir(id,'pause');await carnet.attendre(id);carnet.fermer();carnet=creerCarnetsVlogs(options);
    carnet.verifierHorloge();assert.equal(carnet.vue(id).phase,'pause');carnet.agir(id,'actualiser');
  }
  await carnet.attendre(id);let etat=carnet.vue(id);
  assert.equal(etat.phase,'pret',etat.avertissement);assert.equal(etat.jours.length,1);const j=etat.jours[0];
  assert.equal(j.nombre,2);assert.equal(j.moments[0].heure,'08:30');assert.equal(j.moments[0].gps,'34.84,135.47');assert.equal(j.moments[1].heure,'10:20');
  assert.equal(carnet.vue(id,{jour:j.jour,limite:1}).jours[0].moments.length,1);
  assert.ok(!JSON.stringify(etat).includes(repertoire));console.log('Chronologie, fuseau, GPS et sous-dossier vérifiés. Modèles : '+(etat.modeles.join(' + ')||'planches FFmpeg'));
  assert.ok(etat.idees.length);const question=j.questions[0];
  carnet.agir(id,'repondre',{jour:j.jour,question,texte:'Le passage du motif animé au plan bleu.'});
  assert.equal(carnet.vue(id).jours[0].reponses[question],'Le passage du motif animé au plan bleu.');
  if(!reel){carnet.agir(id,'proposer',{jour:j.jour});await carnet.attendre(id);}
  etat=carnet.vue(id);
  const i=etat.idees[0];console.log('Proposition : '+i.titre+' · '+i.auteur);
  if(reel)assert.notEqual(i.auteur,'Chronologie',etat.avertissement);
  assert.throws(()=>carnet.agir(id,'monter',{idee:i.id}));
  carnet.agir(id,'retenir',{idee:i.id});carnet.agir(id,'cadence',{active:true,heure:'14:00'});carnet.verifierHorloge();carnet.verifierHorloge();
  await carnet.attendre(id);let film=carnet.vue(id).idees.find(x=>x.id===i.id);assert.equal(film.etat,'livree',film.erreur||carnet.vue(id).avertissement);
  const rev={idee:i.id,revision:film.version.revision};
  const media=carnet.fichier(id,rev);const format=await sonder(media.chemin);assert.ok(format.audio);assert.equal(format.largeur,720);assert.equal(format.hauteur,1280);
  assert.throws(()=>carnet.agir(id,'valider',{...rev,revision:'ancienne'}));
  let note=carnet.agir(id,'note',rev);
  if(reel){for(let k=0;k<200&&!['fini','erreur'].includes(note.etat);k++){await attendre(3000);note=carnet.agir(id,'note',rev);}}
  assert.equal(note.etat,'fini',note.erreur);assert.ok(Number.isFinite(note.score));carnet.agir(id,'valider',rev);
  console.log('MP4 '+format.largeur+' × '+format.hauteur+', '+format.duree+' s avec piste audio. Analyse '+note.moteur+' : '+note.score+'/100. Validation enregistrée.');
  if(!reel){
    assert.equal(lancement,1);
    const dernierAvis=revueReseaux(new Projet(path.dirname(path.dirname(media.chemin))),{video:film.version.nom,revision:rev.revision},false,{
      etatAnalyse:()=>({etat:'erreur',erreur:'out of usage credits',axes:[],precedent:{score:82,moteur:'claude',axes:[]}})});
    assert.equal(dernierAvis.quota,true);assert.equal(dernierAvis.etat,'fini');assert.equal(dernierAvis.score,82);
    carnet.agir(id,'analyse',{...rev,moteur:'claude',refaire:true});assert.equal(lancement,2);
    const copies=await Promise.all([carnet.copier(id,rev),carnet.copier(id,rev)]);
    assert.deepEqual(copies[0],copies[1]);
    const {listerProjets}=await import('../lib/bibliotheque.mjs');
    const projets=listerProjets().filter(p=>p.titre===copies[0].titre);
    assert.equal(projets.length,1);const copie=new Projet(projets[0].dossier);
    assert.equal(copie.d.montage.length,film.plans);assert.equal(copie.d.sortie.preset,'vertical');assert.equal(copie.d.espace,'neutre');
    assert.ok(copie.d.montage.every(p=>[a,b].includes(copie.media(p.media).chemin)&&p.sortie>p.entree));
    assert.ok(!JSON.stringify(carnet.vue(id)).includes(copie.racine));
    const {outilsServeur}=await import('../lib/porte-ia.mjs');
    const ouverts={P:new Projet(path.dirname(path.dirname(media.chemin))),carnetsVlogs:carnet};
    const mcp=outilsServeur(ouverts);assert.equal(mcp.lire_carnet_vlogs({}).donnees.id,id);
    assert.equal(mcp.analyser_vlog({...rev,action:'note'}).donnees.score,82);
    assert.throws(()=>mcp.preparer_vlog({...rev,action:'valider'}));ouverts.P=copie;
    assert.throws(()=>mcp.lire_carnet_vlogs({}));
    const visites=new Set(),nombre=971,passages=Array.from({length:nombre},(_,k)=>({id:String(k)}));
    const lecture={capacite:16,cache:d,cle:'essai',choisir:lot=>{lot.forEach(p=>visites.add(p.id));return [lot[0].id,lot.at(-1).id];}};
    const selection=await selectionnerPassages(passages,lecture);assert.ok(selection.length<=16);
    assert.equal(visites.size,nombre);assert.deepEqual(await selectionnerPassages(passages,{...lecture,choisir:()=>{throw Error('Lot relu');}}),selection);
    if(process.argv.includes('--interface')){const {essayerEcransVlogs}=await import('./essai-carnets-vlogs-interface.mjs');await essayerEcransVlogs({d,carnet,id,rev,source:repertoire});}
    const suite=etat.idees[1];carnet.agir(id,'retenir',{idee:suite.id});carnet.fermer();
    carnet=creerCarnetsVlogs(options);carnet.verifierHorloge();await carnet.attendre(id);assert.equal(carnet.vue(id).idees.find(x=>x.id===suite.id).etat,'retenue');
    date.setDate(date.getDate()+1);carnet.verifierHorloge();await carnet.attendre(id);assert.equal(carnet.vue(id).idees.find(x=>x.id===suite.id).etat,'livree');
    carnet.agir(id,'retoucher',{...rev,texte:'Un plan plus court.'});await carnet.attendre(id);film=carnet.vue(id).idees.find(x=>x.id===i.id);
    assert.equal(film.version.numero,2);assert.throws(()=>carnet.agir(id,'valider',rev));assert.ok(fs.existsSync(media.chemin));
    fs.copyFileSync(a,path.join(sous,'nouveau.mp4'));date.setMinutes(date.getMinutes()+16);
    carnet.verifierHorloge();
    for(let k=0;k<200&&carnet.vue(id).jours[0].nombre!==3;k++)await attendre(50);
    await carnet.attendre(id);assert.equal(carnet.vue(id).jours[0].nombre,3,'Le dossier programmé doit intégrer le nouveau rush.');
    const P=new Projet(path.dirname(path.dirname(media.chemin)));P.appliquer({espace:'moi'});assert.equal(carnet.liste().length,0);
    assert.deepEqual(plansVerifies([{id:'inventé',de:0,a:8}],[]),[]);
    console.log('971 passages, pause et reprise, nouveau rush détecté, cadence, correction, timeline, MCP et séparation des espaces vérifiés.');
  }
  ok=true;
}finally{carnet.fermer();if(ok)await fs.promises.rm(d,{recursive:true,force:true,maxRetries:12,retryDelay:200});else console.error('Dossier d’essai conservé : '+d);}
