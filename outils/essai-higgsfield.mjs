// Connecteurs simulés. Le test ne sait ni accéder à un compte ni télécharger un fichier.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {budget, creerAtelierHiggsfield, lireChoix, reserver} from '../lib/higgsfield.mjs';
import {decrireEspaces, parametresCompte} from '../lib/higgsfield-acces.mjs';
import {ideesHiggsfield, proposerHiggsfield} from '../lib/higgsfield-idees.mjs';
import {reglagesRaccord} from '../lib/higgsfield-media.mjs';
import {cibleHiggsfield} from '../public/higgsfield.js';
import {cleProjetFenetre} from '../lib/commun.mjs';
import {guidesDeMontage} from '../lib/recettes.mjs';

test('Le monteur reconnaît les demandes de trucage dictées sans confondre les sous-titres',()=>{
  const choisir=demande=>guidesDeMontage({demande},new Set(['derush-higgsfield'])).includes('derush-higgsfield');
  for (const demande of ['X fields','Higgsfield','X-shields','Genzutsu','un effet spécial','Ajoute un sac sur son dos','remplacer le décor']) {
    assert.ok(choisir(demande),demande);
  }
  for (const demande of ['Incrustation des sous-titres','enlève les silences','vidéo produit avec mon logo']) assert.equal(choisir(demande),false);
});

const a = {mode:'plan',acces:'api',secondes:4,cadre:'16:9',qualite:'1080p',consigne:'Un train devant la montagne'};
function atelier(t,P=null) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'derush-hf-essai-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  fs.writeFileSync(path.join(d,'essai-seedance.lock'),JSON.stringify({usd:1.3235}));
  const traces=[],ctx={P}, regles={prix:2.6072,cle:1,credits:10};
  const services={moteur:()=>d, installations:()=>({api:true,cli:true}),revisionCle:()=>regles.cle,
    compte:async()=>({espace:'essai',courriel:'test@example.invalid',forfait:'free',credits:regles.credits}),
    prixCompte:async()=>35,creerCompte:async()=>{traces.push('creation-cli');return randomUUID();},
    suivreCompte:async()=>({url:'simulation'}),
    parApi:async(action,donnees)=>{
      traces.push(action);
      if(action==='devis')return {usd:regles.prix};
      if(action==='creer')return {id:randomUUID()};
      if(action==='etat')return {url:'simulation'};
      throw new Error('Transfert non prévu.');
    }};
  const ouvrir=(essai=true)=>creerAtelierHiggsfield(ctx,null,services,async(url,f)=>fs.writeFileSync(f,'résultat simulé'),{essai});
  return {...ouvrir(),ouvrir,d,ctx,traces,regles,services};
}
const devis=async(h,a)=>{
  const {id}=await h.agir('preparer',a);
  const {bon,prix,suffisant}=await h.agir('devis',{id,autoriser:true});
  return {id,bon,prix,suffisant,confirmer:true};
};
test('Ouverture locale et refus d’une commande arbitraire',async t=>{
  const h=atelier(t);
  const e=await h.agir('etat');
  assert.equal(e.reste,3.6765);
  assert.deepEqual(h.traces,[]);
  for(const consigne of ['--image','@fichier','', 'file://exemple', 'x'.repeat(1501)]) assert.throws(()=>lireChoix({...a,consigne}));
  assert.throws(()=>lireChoix({...a,acces:'inconnu'}));
  assert.throws(()=>h.fichier('../autre','plan'));
  assert.throws(()=>parametresCompte({...a,video:'../autre'}));
  await assert.rejects(h.agir('preparer',{...a,mode:'zone'}), /projet/);
});
test('Deux clics, une seule création et consultation sans nouvelle dépense',async t=>{
  const h=atelier(t);
  const b=await devis(h,a);
  assert.equal(b.suffisant,true);
  await assert.rejects(h.agir('generer',{...b,confirmer:false}));
  await assert.rejects(h.agir('generer',{...b,bon:'invalide'}));
  await assert.rejects(h.agir('generer',{...b,prix:0}));
  const resultats=await Promise.allSettled([h.agir('generer',b),h.agir('generer',b)]);
  assert.equal(resultats.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await h.agir('suivre',b)).pret,true);
  assert.equal((await h.agir('suivre',b)).pret,true);
  assert.equal(h.traces.filter(s=>s==='creer').length,1);
  assert.equal(budget(h.d).reste,1.0693);
  assert.deepEqual((await h.agir('etat')).resultats,[b.id]);
  assert.throws(()=>reserver(h.d,b.id,0.2));
  assert.throws(()=>reserver(h.d,randomUUID(),1.0694));
  reserver(h.d,randomUUID(),1.0693);
  assert.equal(budget(h.d).reste,0);
});
test('Budget corrompu ou dépassé, compte différent et changement de prix',async t=>{
  const h=atelier(t);
  const b=await devis(h,a);
  h.regles.prix=3.1;
  await assert.rejects(h.agir('generer',b),/tarif/);
  h.regles.cle++;
  await assert.rejects(h.agir('generer',b),/clé/);
  h.regles.prix=3.929;
  const c=await devis(h,a);
  assert.equal(c.suffisant,false);
  await assert.rejects(h.agir('generer',c));
  fs.writeFileSync(path.join(h.d,'budget-essai.json'),'{');
  assert.throws(()=>budget(h.d));
  assert.ok(!h.traces.includes('creer'));
});
test('Rejet d’une vidéo remplacée et d’un devis périmé',async t=>{
  const P={d:{sequence:'V1'},racine:'exemple'},h=atelier(t,P);
  const b=await devis(h,{...a,projet_attendu:cleProjetFenetre(P.racine),video_attendue:'V1'});
  h.ctx.P=null;
  await assert.rejects(h.agir('generer',b),/changé/);
  const c=await devis(h,a);
  const maintenant=Date.now;
  t.mock.method(Date,'now',()=>maintenant()+11*60000);
  await assert.rejects(h.agir('generer',c),/expiré/);
  assert.equal(fs.existsSync(path.join(h.d,'travaux',c.id)),false);
  assert.ok(!h.traces.includes('creer'));
});
test('Crédits insuffisants, aucune bascule vers la clé',async t=>{
  const h=atelier(t);
  const b=await devis(h,{...a,acces:'cli'});
  assert.equal(b.suffisant,false);
  await assert.rejects(h.agir('generer',b));
  assert.deepEqual(h.traces,[]);
  h.regles.credits=40;
  const c=await devis(h,{...a,acces:'cli'});
  await h.agir('generer',c);
  await h.agir('suivre',c);
  assert.deepEqual(h.traces,['creation-cli']);
  assert.equal(budget(h.d).reste,3.6765);
});
test('Un choix explicite lie le devis au bon espace de facturation du CLI',async t=>{
  const h=atelier(t), normal=h.ouvrir(false),acces='cli';
  const liste=[{id:'p1',name:'Perso',is_selected:true,credits:55},{id:'a2',name:'Atelier',credits:120}];
  assert.equal(decrireEspaces(liste)[0].nom,'Perso');
  for (const v of [[...liste,liste[0]], [{}], [{id:'--help'}],[],null]) assert.throws(()=>decrireEspaces(v));
  let espace='p1',modifications=0;
  h.services.compte=async()=>({espace,nom:liste.find(e=>e.id===espace).name,courriel:'essai@example.invalid',credits:55});
  h.services.consulterCompte=async()=>({espaces:decrireEspaces(liste),...await h.services.compte()});
  h.services.choisirEspace=async id=>{modifications++;espace=id;return h.services.compte();};
  assert.equal((await normal.agir('verifier',{acces})).espaces.length,2);
  const choix={acces,espace:'a2',confirmer:true};
  await assert.rejects(normal.agir('espace',{...choix,confirmer:false}));
  assert.equal(modifications,0);
  await normal.agir('espace',choix);
  assert.equal(modifications,1);
  const {id}=await normal.agir('preparer',{...a,acces});
  await assert.rejects(normal.agir('devis',{id,autoriser:true,espace_facturation:'p1'}),/espace/);
  const b=await normal.agir('devis',{id,autoriser:true,espace_facturation:'a2'});
  assert.equal(b.espace,'Atelier');
  await assert.rejects(normal.agir('espace',{...choix,espace:'p1'}),/devis/);
  espace='p1';
  await assert.rejects(normal.agir('generer',{...b,id,confirmer:true}),/espace/);
  assert.deepEqual(h.traces,[]);
  await normal.agir('abandonner',{id});
  assert.equal(fs.existsSync(path.join(h.d,'travaux',id)),false);
});
test('Les propositions sont locales, limitées au bon fichier et jamais transformées en ordres',async t=>{
  const h=atelier(t),support=process.env.DERUSH_SUPPORT;
  process.env.DERUSH_SUPPORT=h.d;
  t.after(()=>{if(support===undefined)delete process.env.DERUSH_SUPPORT;else process.env.DERUSH_SUPPORT=support;});
  const P={racine:h.d,d:{espace:'japon',sequence:'V4',montage:[],medias:[
    {id:'M1',type:'video',duree:8,chemin:'source.mp4'},{id:'M2',type:'image',chemin:'produit.jpg'}]}};
  const zone={x:.25,y:.2,w:.5,h:.6};
  const idee={media:'M1',debut:3,secondes:1.75,images:['M2'],modele:'genjutsu',zone,consigne:'Retoucher le sac'};
  const resultat=proposerHiggsfield(P,{...idee,confirmer:true,autoriser:true});
  assert.equal(resultat.donnees.generation,false);
  proposerHiggsfield(P,idee);
  assert.equal(ideesHiggsfield(P).length,1);
  assert.equal(ideesHiggsfield(P)[0].confirmer,undefined);
  for(const essai of [{images:['M1']},{images:['M2','M2']},{debut:7},{zone:{...zone,x:.8}},
    {consigne:'https://exemple.invalid/image'},{protection:{...zone,h:-1}},{zone:null,finZone:zone}]){
    assert.throws(()=>proposerHiggsfield(P,{...idee,...essai}));
  }
  P.d.sequence='V7';assert.deepEqual(ideesHiggsfield(P),[]);
  P.d.sequence='V4';P.d.medias[1].chemin='autre.jpg';assert.deepEqual(ideesHiggsfield(P),[]);
  for (let i=0;i<14;i++) proposerHiggsfield(P,{consigne:'Plan de coupe '+i,secondes:5});
  assert.equal(ideesHiggsfield(P).length,12);
  assert.deepEqual(P.d.montage,[]);assert.deepEqual(h.traces,[]);
});
test('Le raccord refuse des positions ou réglages impossibles',()=>{
  assert.deepEqual(reglagesRaccord().points,[[0,0],[0,0],[0,0]]);
  for (const r of [{lumiere:NaN},{saturation:200},{force:-2},{fondu:40},{retrait:100},
    {points:[[0,0],[0,0]]},{points:[[101,0],[0,0],[0,0]]},{points:[[1,0],[.5,0],[0,0]]}]) {
    assert.throws(()=>reglagesRaccord(r));
  }
});

test('Le mode courant ne confond pas le budget du pilote avec le solde de l’API',async t=>{
  const h=atelier(t), normal=h.ouvrir(false);
  reserver(h.d,randomUUID(),3.6765);
  h.regles.prix=6.518;
  const x={...a,modele:'seedance26',secondes:10};
  const {id}=await normal.agir('preparer',x);
  await assert.rejects(normal.agir('devis',{id}),/autorise/);
  assert.deepEqual(h.traces,[]);
  const b=await normal.agir('devis',{id,autoriser:true});
  assert.equal(b.disponible,null);assert.equal(b.suffisant,true);
  await assert.rejects(normal.agir('generer',{...b,id,confirmer:false}));
  await normal.agir('generer',{...b,id,confirmer:true});
  const redemarre=h.ouvrir(false);
  assert.equal((await redemarre.agir('etat')).historique[0].etat,'attente');
  assert.equal((await redemarre.agir('suivre',{id})).pret,true);
  await assert.rejects(redemarre.agir('generer',{...b,id,confirmer:true}));
  assert.equal(h.traces.filter(op=>op==='creer').length,1);
  assert.equal(budget(h.d).reste,0);
  const recu=fs.readFileSync(path.join(h.d,'travaux',id,'demande.json'),'utf8');
  assert.ok(!recu.includes(x.consigne) && !recu.includes(b.bon) && !recu.includes('https:'));
});
test('Un montage modifié retire l’autorisation. Le reçu appartient au projet, à son espace et à sa vidéo',async t=>{
  const P={d:{sequence:'V1',espace:'E3',montage:[]},racine:'Projet témoin'};
  const h=atelier(t,P),ancre={projet_attendu:cleProjetFenetre(P.racine),espace_attendu:'E3',video_attendue:'V1'};
  const b=await devis(h,{...a,...ancre});
  P.d.montage.push({id:'B1'});
  await assert.rejects(h.agir('generer',b),/changé/);
  const c=await devis(h,{...a,...ancre});
  await h.agir('generer',c);
  const suite=()=>h.ouvrir().agir('suivre',{...ancre,id:c.id});
  P.d.sequence='V2';
  await assert.rejects(suite());
  assert.equal((await h.agir('etat')).historique.length,0);
  P.d.sequence='V1';
  await suite();
  for (const [objet,champ,valeur] of [[P.d,'espace','E5'],[P.d,'sequence','V2'],[P,'racine','Autre']]) {
    const avant=objet[champ];
    objet[champ]=valeur;
    assert.equal((await h.agir('etat')).resultats.length,0);
    assert.throws(()=>h.fichier(c.id,'plan'));
    objet[champ]=avant;
  }
  assert.ok(fs.existsSync(h.fichier(c.id,'plan')));
});
test('La perte de la réponse à une création ne permet jamais une nouvelle soumission',async t=>{
  const h=atelier(t),b=await devis(h,a),origine=h.services.parApi;
  let creations=0;
  h.services.parApi=async(act,param)=>{
    if (act==='creer') {creations++;throw new Error('Coupure simulée');}
    return origine(act,param);
  };
  await assert.rejects(h.agir('generer',b));
  await assert.rejects(h.agir('generer',b));
  const nouveau=h.ouvrir();
  assert.equal((await nouveau.agir('etat')).historique[0].etat,'envoi');
  await assert.rejects(nouveau.agir('suivre',b),/Envoi non confirmé/);
  assert.equal(creations,1);
});
test('Annulation, échec et modération sont des états terminaux sans import',async t=>{
  for (const [statut,attendu] of [['canceled','annule'],['failed','echec'],['nsfw','modere'],['moderated','modere']]) {
    const h=atelier(t),b=await devis(h,a);
    await h.agir('generer',b);
    h.services.parApi=async()=>({statut,url:'résultat non autorisé'});
    const r=await h.agir('suivre',b);
    assert.ok(r.arrete && !r.pret);
    assert.throws(()=>h.fichier(b.id,'plan'));
    const o=await h.agir('etat');
    assert.equal(o.resultats.length,0);
    assert.equal(o.historique[0].etat,attendu);
    await assert.rejects(h.ouvrir().agir('suivre',b));
  }
});
test('Paramètres des cinq modèles dans le CLI et validation stricte des choix',()=>{
  const video=randomUUID(),images=[randomUUID(),randomUUID()];
  for (const [modele,cli] of [['genjutsu','hf_mult_replace_object'],['genjutsu-light','hf_mult_replace_object_flash'],['seedance26','seedance_2_6'],['flash','seedance_2_6_flash'],['seedance25','seedance_2_5']]) {
    const cmd=parametresCompte({...a,modele,video,images});
    assert.equal(cmd[0],cli);
    assert.equal(cmd.filter(x=>x==='--image-references').length,2);
    assert.ok(cmd.includes(video) && cmd.includes(images[0]) && cmd.includes(images[1]));
    assert.equal(cmd.includes('video_edit'),!modele.startsWith('gen'));
    assert.equal(cmd.includes('--generate_audio'),!modele.startsWith('gen'));
  }
  assert.ok(parametresCompte({...a,modele:'flash',images}).includes('omni_reference'));
  assert.ok(parametresCompte({...a,modele:'seedance26'}).includes('t2v'));
  for(const choix of [{modele:'constructor'},{modele:'genjutsu',mode:'zone'},{modele:'seedance25',images:['M1']},
    {secondes:11},{secondes:3},{images:['M2','M2']},{images:['../secret']},{qualite:'toString'}]) {
    assert.throws(()=>lireChoix({...a,...choix}));
  }
});
test('Aucun calque automatique sur un mauvais passage, une lecture inversée ou à une autre vitesse',()=>{
  const it={id:'P3',type:'plan',media:'M3',entree:12,sortie:19};
  const segment={it,debut:1,fin:8}, passage={media:'M3',debut:13,secondes:2};
  assert.equal(cibleHiggsfield([segment],passage).debut,2);
  assert.equal(cibleHiggsfield([segment,segment],passage),null);
  assert.equal(cibleHiggsfield([segment],passage,'P1'),null);
  assert.equal(cibleHiggsfield([segment],{...passage,debut:18}),null);
  for(const changement of [{envers:true},{transition:{type:'fondu'}},{vitesse:.5},{cles:{zoom:[1,2]}}]) {
    assert.equal(cibleHiggsfield([{...segment,it:{...it,...changement}}],passage),null);
  }
});
