// Une vraie porte HTTP et un projet jetable. Aucun navigateur, jeton du poste ou compte distant.
import {createServer} from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
const d=fs.mkdtempSync(path.join(os.tmpdir(),'dr-vfx-porte-'));
const dossier=nom=>{const p=path.join(d,nom);fs.mkdirSync(p,{recursive:true});return p;};
Object.assign(process.env,{DERUSH_SUPPORT:dossier('support'),DERUSH_HIGGSFIELD_MOTEUR:dossier('moteur'),
  DERUSH_BIBLIOTHEQUE:dossier('projets'),DERUSH_SONS:dossier('sons'),DERUSH_DRIVE:dossier('drive'),
  DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1'});
const {Projet}=await import('../lib/projet.mjs');
const {FileDAttente,FFMPEG,lancer,ecouterIci,effacer}=await import('../lib/outils.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {creerPorte,outilsServeur}=await import('../lib/porte-ia.mjs');
const {creerAtelierHiggsfield}=await import('../lib/higgsfield.mjs');
const {cleProjetFenetre}=await import('../lib/commun.mjs');

test('Porte MCP sur le réseau local de la machine, projet jetable, storyboard, calcul réel, import et refus',async t=>{
  const P=new Projet(dossier('projets/Canapé')),file=new FileDAttente(),ctx={P,file,fenetrePrincipale:'essai'};
  const cle=randomBytes(24).toString('hex');
  const porte=creerPorte(ctx,{cle,serveur:outilsServeur(ctx,{file})});
  const http=createServer((req,res)=>porte.traiter(req,res));
  const port=await ecouterIci(http);
  t.after(async()=>{
    http.close();http.closeAllConnections();
    for(let i=0;i<100&&(file.enCours||file.attente.length);i++)await new Promise(r=>setTimeout(r,150));
    await effacer(d);
  });
  const dir=P.racine;
  const source=path.join(dir,'extrait.mp4'),fond=path.join(dir,'chambre.png');
  const ff=(...args)=>lancer(FFMPEG,['-nostdin','-v','error','-n','-f','lavfi','-i',...args]);
  await ff('color=c=gray:size=640x360:r=24:d=3,drawbox=x=160:y=145:w=320:h=120:color=0x663333:t=fill',
    '-f','lavfi','-i','sine=frequency=340:duration=3','-c:a','aac','-c:v','libx264',source);
  await ff('color=c=0x4080ae:size=640x360','-frames:v','1',fond);
  for(const [i,chemin] of [source,fond].entries())P.d.medias.push({id:'M'+(1+i),nom:path.basename(chemin),chemin,...await sonder(chemin),
    etat:'pret',etapes:{},vignettes:null,analyse:null,transcription:null,erreur:null});
  P.d.compteurs.M=2;
  P.d.montage.push({id:'P1',type:'plan',media:'M1',entree:0,sortie:3,titre:'Prise',notes:'',tags:[],son:{actif:true,gain_db:0,version:'original',avant_s:0,apres_s:0}});
  P.d.compteurs.P=1;
  P.sauver();
  const headers={authorization:'Bearer '+cle,'Content-Type':'application/json',Accept:'application/json, text/event-stream'};
  let i=0;
  async function rpc(method,params){
    const r=await fetch('http://127.0.0.1:'+port+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',method,id:++i,params})});
    assert.equal(r.status,200);
    if(method==='initialize')headers['mcp-session-id']=r.headers.get('mcp-session-id');
    const rep=await r.json();
    assert.ok(!rep.error,rep.error?.message);
    return rep.result;
  }
  async function appeler(name,a={},erreur=false){
    const r=await rpc('tools/call',{name,arguments:a});
    if(erreur){assert.equal(r.isError,true);return;}
    assert.ok(!r.isError,r.content?.[0]?.text?.slice(0,160));
    assert.ok(r.structuredContent?.donnees);
    return r.structuredContent.donnees;
  }
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'essai',version:'1'}});
  const liste=(await rpc('tools/list',{})).tools.map(x=>x.name);
  for(const k of ['inventorier_effets','preparer_effets','suivre_effets','creer_effet_local','importer_effet_local','proposer_effet_higgsfield'])assert.ok(liste.includes(k),k);
  for(const k of ['devis','generer','regler_effets','valider_effet'])assert.ok(!liste.includes(k),k);
  const scene='Le bureau devient une chambre. Conserver le canapé et le jeune, changer la lumière au clic.';
  await appeler('ecrire_storyboard',{cartes:[{media:'M1',de:0,a:2,texte:scene}]});
  const etat=await appeler('faire_le_point');
  assert.ok(etat.effets.besoins.includes('decor'));
  const r=await appeler('preparer_effets',{essais:2});
  assert.equal(r.effets[0].qualite.estimation_totale,8);
  assert.equal(r.effets[0].origine,'Storyboard');
  const support=await appeler('inventorier_effets');
  assert.equal(support.budget.mode,'intelligent');
  const idee=await appeler('proposer_effet_higgsfield',{mode:'photo',modele:'fond-lite',consigne:'Chambre vide',secondes:1});
  assert.equal(idee.envoi,false);
  await appeler('proposer_effet_higgsfield',{...idee,confirmer:true},true);
  assert.equal((await appeler('faire_le_point')).effets.alerte.etat,'proposition');
  const fenetre=creerAtelierHiggsfield(ctx,file);
  const cible={projet_attendu:cleProjetFenetre(P.racine),espace_attendu:P.d.espace,video_attendue:P.d.sequence};
  await fenetre.agir('refuser-idee',{...cible,idee:idee.idee,confirmer:true});
  assert.equal((await appeler('suivre_effets',{id:idee.idee})).activite[0].etat,'refuse');
  const demande={effet:'decor',media:'M1',debut:0,secondes:2,fond:'M2',personne:false,
    objet:'forme',zone:{x:.24,y:.39,w:.52,h:.37},instant:.65,fondu:.4,ambiance:'ambre'};
  const photo=await rpc('tools/call',{name:'creer_effet_local',arguments:{...demande,apercu:true}});
  const vignette=photo.content.find(x=>x.type==='image');
  assert.equal(vignette?.mimeType,'image/jpeg');
  assert.equal(Buffer.from(vignette.data,'base64').readUInt16BE(0),0xffd8);
  assert.equal((await appeler('suivre_effets')).locaux.length,0);
  const {id}=await appeler('creer_effet_local',demande);
  let s;
  for(let n=0;n<10;n++){
    s=(await appeler('suivre_effets',{id,attendre_s:3})).locaux[0];if(s.etat!=='calcul')break;
  }
  assert.equal(s.etat,'fini',s.erreur);
  assert.equal(s.modifiable,true);
  const reprise=(await appeler('suivre_effets',{id,reglages:true})).reglages;
  for(const [k,v] of Object.entries(demande))assert.deepEqual(reprise[k],v);
  await appeler('suivre_effets',{reglages:true},true);
  assert.deepEqual(await fenetre.agir('suivre-local',{...cible,id,reglages:true}),reprise);
  const fichier=fenetre.fichier(id,'local');
  const controle=await sonder(fichier);
  assert.ok(controle.audio&&Math.abs(controle.duree-2)<.05);
  const preservation=await appeler('controler_effet',{id,zone:{x:.32,y:.47,w:.31,h:.1}});
  assert.equal(preservation.type,'protection');assert.equal(preservation.images,48);
  assert.ok(preservation.maximum<3&&preservation.son_present);
  const cadre=await appeler('controler_effet',{id});
  assert.ok(cadre.maximum>preservation.maximum+10);
  assert.equal(cadre.images_possiblement_figees,0);
  assert.ok((await fenetre.detail({...cible,id,instant:.5})).length>200);
  await appeler('controler_effet',{id,cache:true},true);
  const m=await appeler('importer_effet_local',{id});
  assert.equal(m.media,'M3');
  assert.equal(P.d.medias[2].effet_local,'decor');
  assert.equal(P.d.montage.length,1);assert.equal(P.d.montage[0].media,'M1');
  assert.equal((await appeler('suivre_effets')).budget.credits.engage,0);
  assert.equal((await appeler('importer_effet_local',{id})).media,'M3');
  assert.equal(P.d.medias.length,3);
  assert.ok(!fs.existsSync(path.join(process.env.DERUSH_HIGGSFIELD_MOTEUR,'travaux')));
});
