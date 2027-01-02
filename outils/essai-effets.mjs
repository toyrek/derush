// Plafonds, double accord et MCP. Les moteurs distants ne quittent jamais ce processus d'essai.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {cleProjetFenetre} from '../lib/commun.mjs';
import {creerAtelierHiggsfield} from '../lib/higgsfield.mjs';
import {caisseEffets,clePlanEffet} from '../lib/effets-budget.mjs';
import {intentionsEffets,contraintesEffets} from '../lib/effets-intentions.mjs';
import {preparerEffets,prisesEffets,repereMonteur,signalEffets} from '../lib/effets-assistant.mjs';
import {pointEffets} from '../lib/effets-mcp.mjs';
import {outilsServeur} from '../lib/porte-ia.mjs';
import {lireChoix,modeles} from '../lib/higgsfield-reglages.mjs';
import {parametresCompte,filtrerCatalogue} from '../lib/higgsfield-acces.mjs';
import {stylesEffets} from '../lib/effets-catalogue.mjs';
import {FFMPEG,lancer} from '../lib/outils.mjs';

const a={mode:'plan',acces:'api',secondes:5,qualite:'720p',cadre:'16:9',modele:'flash',consigne:'Un train arrive au coucher du soleil'};
const reglage=(plafond,credits=20,parPlan=null,revision=0,mode='intelligent')=>({mode,revision,confirmer:true,limites:{usd:plafond,credits,plan_usd:parPlan,plan_credits:null}});
function atelier(t) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'dr-effets-test-'));
  const racine=path.join(d,'moteur'),cache=path.join(d,'essai','.derush');
  for(const dossier of [cache,racine])fs.mkdirSync(dossier,{recursive:true});
  const env={DERUSH_SUPPORT:path.join(d,'support'),DERUSH_HIGGSFIELD_MOTEUR:racine};
  const avant=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  t.after(()=>{
    for(const [k,v] of Object.entries(avant))if(v===undefined)delete process.env[k];else process.env[k]=v;
    fs.rmSync(d,{recursive:true,force:true});
  });
  const P={racine:path.dirname(cache),cache,d:{espace:'ici',sequence:'V1',revision:4,montage:[],medias:[{id:'M1',duree:10,type:'video',chemin:path.join(d,'rush.mp4')},{id:'M2',type:'image',chemin:path.join(d,'image.png')}]}};
  const ctx={P,fenetrePrincipale:'fenetre'};
  const attentes=()=>({projet_attendu:cleProjetFenetre(P.racine),espace_attendu:P.d.espace,video_attendue:P.d.sequence});
  const trace=[],etat={prix:1.75,credits:12,statut:'completed',demande:randomUUID()};
  const services={moteur:()=>racine,installations:()=>({api:true,cli:true}),revisionCle:()=>1,
    parApi:async (op)=>{
      trace.push(op);
      if(op==='devis')return {usd:etat.prix};
      if(op==='creer') {
        if(etat.panne)throw new Error('Retour perdu');
        return {id:etat.demande};
      }
      if(op==='fichier')return {url:'envoi-simule'};
      if(op==='etat')return {statut:etat.statut,rembourse:etat.rembourse,url:etat.statut==='completed'?'retour-simule':null};
      throw new Error('Opération inattendue');
    },
    compte:async()=>({credits:etat.credits,espace:'espace-prive',courriel:'confidentiel@example.invalid'}),
    prixCompte:async()=>6,creerCompte:async()=>{trace.push('creation-cli');return etat.demande;},
    suivreCompte:async()=>({url:'retour-simule'}),chargerCompte:async()=>randomUUID()};
  const ouvrir=()=>creerAtelierHiggsfield(ctx,null,services,async(url,f)=>fs.writeFileSync(f,'résultat simulé'));
  const h=ouvrir();
  const agir=(op,v={})=>h.agir(op,{...attentes(),...v});
  const devis=async (v={})=>{
    const {id}=await agir('preparer',{...a,...v});
    const r=await agir('devis',{id,autoriser:true});
    return {...r,id,confirmer:true};
  };
  return {d,ctx,P,racine,h,ouvrir,agir,devis,etat,trace,services,attentes,caisse:caisseEffets(racine,P)};
}
test('Détection de la scène, des moteurs locaux et des contraintes du storyboard',async t=>{
  const {P,racine}=atelier(t);
  const scene='Le bureau devient une chambre. Garder le canapé et le jeune. Modifier la lumière puis changer l’angle.';
  assert.deepEqual(intentionsEffets(scene),['decor','lumiere','angle']);
  assert.ok(contraintesEffets(scene).proteger);
  assert.deepEqual(intentionsEffets('Aucun effet spécial.'),[]);
  assert.deepEqual(intentionsEffets('Copie les couleurs de cette photo.'),['palette']);
  assert.deepEqual(intentionsEffets('Efface le câble dans le fond.'),['effacer']);
  assert.deepEqual(intentionsEffets('Supprimer un passant.'),['ajouter']);
  for(const s of ['Pas de service externe','Sans générer quoi que ce soit','Je refuse tout transfert',
    'Aucune IA payante','Ne jamais envoyer le rush','Rien ne doit quitter mon PC','aucune transmission'])
    assert.equal(contraintesEffets(s).sans_envoi,true,s);
  assert.deepEqual(intentionsEffets('Ne change pas l’angle, ajoute la pluie.'),['ajouter']);
  assert.deepEqual(intentionsEffets('Ne change pas le bureau mais allume la lampe.'),['lumiere']);
  assert.deepEqual(intentionsEffets('Modifier la plaque.'),['plaque']);
  assert.ok(contraintesEffets('Ne paie rien.').sans_envoi);assert.ok(contraintesEffets('Pas de dépenses.').sans_envoi);
  assert.deepEqual(intentionsEffets('Flouter la plaque d’immatriculation'),['plaque']);
  fs.writeFileSync(path.join(P.cache,'atelier-editorial.json'),JSON.stringify({storyboards:{
    V1:[{media:'M1',de:1,a:3.2,texte:scene},{manque:true,de:0,a:4,texte:'Un fond vert'}],
    V2:[{media:'M1',de:0,a:4,texte:'Remplacer le sac'}]}}));
  const options={racine,installations:{api:true,cli:true}};
  const r=await preparerEffets(P,{},options);
  assert.equal(r.budget.mode,'intelligent');
  assert.equal(r.effets.length,4);
  const x=r.effets[0];
  assert.equal(x.media,'M1');assert.equal(x.secondes,2.2);assert.equal(x.proteger,true);
  assert.ok(['sam','forme'].includes(x.parametres.objet));
  assert.match(x.description_proposee,/chambre/);
  const inverse=await preparerEffets(P,{intention:'Changer la chambre en bureau. Lieu privé de la Rosière.'},options);
  assert.match(inverse.effets[0].description_proposee,/bureau/);
  assert.doesNotMatch(inverse.effets[0].description_proposee,/Rosière/);
  assert.equal(x.qualite.mode,'photo');assert.equal(x.priorite,'local');
  assert.equal(r.effets[2].qualite,null);
  assert.ok(prisesEffets(P).some(x=>x.texte.includes('meuble')));
  const sans=await preparerEffets(P,{intention:'Uniquement en local. Remplacer un sac.'},options);
  assert.ok(sans.effets.every(x=>!x.economie&&!x.qualite));
  const n=await preparerEffets(P,{intention:'Remplace un sac',media:'M1',debut:3,secondes:.75},options);
  assert.equal(n.effets[0].economie.prix,.5884);
  assert.equal(n.effets[0].qualite.prix,3.3384);
  assert.equal(n.effets[0].economie.duree_envoi,4);
});
test('Estimation groupée, utilisations antérieures et nouveau décor au même plafond',async t=>{
  const {P,racine,caisse}=atelier(t);
  const plan=clePlanEffet(P,{mode:'photo'});
  caisse.regler({...reglage(20),limites:{usd:20,credits:20,plan_usd:null,plan_credits:9}});
  caisse.reserver({id:randomUUID(),plan,acces:'cli',cout:2,revision:1});
  fs.writeFileSync(path.join(P.cache,'atelier-editorial.json'),JSON.stringify({storyboards:{
    V1:[{media:'M1',de:1,a:3.2,texte:'Le bureau devient une chambre'},{media:'M1',de:5,a:8,texte:'Changer le décor en forêt'}]}}));
  const options={racine,installations:{api:true,cli:true}};
  const r=await preparerEffets(P,{},options);
  assert.equal(r.effets[0].qualite.reste_plan,7);
  assert.deepEqual(r.comparaison.qualite.groupes_en_depassement,[1]);
  assert.deepEqual(r.comparaison.economie.groupes_en_depassement,[]);
  assert.deepEqual(r.comparaison.qualite.depassement,[]);
  assert.equal(r.comparaison.qualite.credits,8);
});
test('Le budget commun respecte la devise, le projet, les essais du même plan et le dernier centime',t=>{
  const {P,racine,caisse}=atelier(t);
  P.d.montage=[{type:'plan',id:'P1',media:'M1',entree:0,sortie:4},{type:'plan',id:'P2',media:'M1',entree:4,sortie:8}];
  const cle=debut=>clePlanEffet(P,{media:'M1',debut,secondes:1,mode:'zone'});
  const p=cle(0),q=cle(5);
  assert.equal(p,cle(1.2));assert.notEqual(p,q);
  assert.throws(()=>caisse.regler(reglage(-1)));
  assert.throws(()=>caisse.regler(reglage('1')));
  caisse.regler(reglage(2,7,1.25));
  assert.throws(()=>caisse.regler(reglage(12)));
  const ajouter=(plan,cout,acces='api',id=randomUUID())=>{caisse.reserver({id,plan,acces,cout,revision:1});return id;};
  const id=ajouter(p,1.25);
  assert.throws(()=>ajouter(p,.000001),/plan/);
  assert.throws(()=>ajouter(q,.750001),/projet/);
  const second=ajouter(q,.75);ajouter(q,7,'cli');
  const bilan=caisse.bilanRendu(second,2.5);
  assert.equal(bilan.usd.par_seconde,.3);assert.equal(bilan.credits.par_seconde,2.8);
  assert.equal(bilan.credits.essais,1);assert.equal(bilan.credits.a_verifier,1);
  assert.equal(caisse.bilanRendu(randomUUID(),2.5),null);
  assert.equal(caisse.etat(p).usd.reste,0);
  assert.equal(caisse.etat(q).credits.reste,0);
  assert.throws(()=>ajouter(q,1,'studio'));
  caisse.classer(id,'incertain');assert.equal(caisse.etat().usd.incertain,1.25);
  P.d.sequence='V2';
  assert.equal(caisseEffets(racine,P).etat().usd.reste,0);
  caisse.classer(id,'rembourse');
  assert.equal(caisse.etat().usd.reste,1.25);
  assert.throws(()=>ajouter(p,.3,'api',id));
  const alt={...P,racine:path.join(P.racine,'autre')};
  assert.equal(caisseEffets(racine,alt).etat().usd.engage,0);
  const f=fs.readdirSync(racine).find(n=>/^effets-.*json$/.test(n));
  fs.writeFileSync(path.join(racine,f),'{');
  assert.throws(()=>caisse.etat(),/illisible/);
  assert.throws(()=>ajouter(q,0));
});
test('Conseils automatiques par défaut, sur demande au choix de la personne, validations toujours visibles',async t=>{
  const {P,ctx,agir,caisse}=atelier(t),api=outilsServeur(ctx);
  P.d.brief={objectif:'Transformer le bureau en chambre.'};
  assert.equal(caisse.etat().suggestions,true);
  assert.ok(pointEffets(P).besoins.includes('decor'));
  assert.ok(signalEffets(P));
  await agir('regler-effets',{...reglage(12),suggestions:false});
  assert.equal(signalEffets(P),null);
  assert.equal(await repereMonteur(P,'Monte les meilleures prises'), '');
  assert.equal(pointEffets(P).besoins.length,0);
  assert.ok(pointEffets(P,'Changer la lumière').besoins.includes('lumiere'));
  assert.equal((await api.preparer_effets({})).donnees.effets[0].besoin,'decor');
  await assert.rejects(api.preparer_effets({suggestions:true}),/MCP/);
  await api.proposer_effet_higgsfield(a);
  assert.equal(pointEffets(P).alerte.etat,'proposition');
  assert.equal(pointEffets(P).budget.suggestions,false);
});
test('Un registre illisible bloque les envois et garde les outils locaux accessibles',async t=>{
  const {ctx,agir,trace,racine,caisse}=atelier(t);
  caisse.regler(reglage(2));
  const registre=path.join(racine,fs.readdirSync(racine).find(n=>/^effets-.*json$/.test(n)));
  fs.writeFileSync(registre,'{');
  const etat=await agir('etat');
  assert.equal(etat.suivi.budget.mode,'local');
  assert.ok(etat.effetsLocaux.length);
  const resultat=(await outilsServeur(ctx).preparer_effets({intention:'Changer le décor'})).donnees;
  assert.equal(resultat.effets[0].qualite,null);
  assert.match(resultat.autorisation,/illisible/);
  const avant=fs.readdirSync(racine);
  await assert.rejects(agir('preparer',a),/illisible/);
  assert.deepEqual(fs.readdirSync(racine),avant);
  assert.deepEqual(trace,[]);
  assert.equal(fs.readFileSync(registre,'utf8'),'{');
});
test('Deux devis ouverts ensemble ne peuvent dépasser le plafond ni se rejouer',async t=>{
  const {agir,devis,caisse,trace}=atelier(t);
  await agir('regler-effets',reglage(2));
  const [un,deux]=await Promise.all([devis(),devis()]);
  assert.ok(un.suffisant&&deux.suffisant);
  const a=await Promise.allSettled([agir('generer',un),agir('generer',deux)]);
  assert.equal(a.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(caisse.etat().usd.en_attente,1.75);
  assert.equal(trace.filter(x=>x==='creer').length,1);
  await assert.rejects(agir('generer',un));
  await assert.rejects(agir('generer',deux));
  const b=await devis();
  assert.equal(b.suffisant,false);assert.equal(b.apres,3.5);
  assert.match(b.motif,/projet/);
});
test('Le budget est relu à chaque passage. Le mode local empêche le transfert, même après un devis',async t=>{
  const {agir,h,devis,trace,ctx}=atelier(t);
  await assert.rejects(h.agir('regler-effets',reglage(4)),/vidéo/);
  const r=await devis();
  await agir('regler-effets',reglage(9,20,null,0,'local'));
  await assert.rejects(agir('generer',r),/autorisations/);
  await assert.rejects(devis(),/local/);
  await assert.rejects(devis({acces:'cli'}),/local/);
  await assert.rejects(agir('verifier',{acces:'api'}),/local/);
  assert.deepEqual(trace,['devis']);
  await agir('regler-effets',reglage(9,0,null,1,'maximum'));
  await assert.rejects(devis({acces:'cli'}),/plafond/);
  const b=await devis();
  ctx.fenetrePrincipale='autre';
  await assert.rejects(agir('generer',b),/changé/);
  assert.ok(!trace.includes('creer'));
});
test('Une réponse perdue reste comptée. Seule une preuve de remboursement libère le montant',async t=>{
  const {agir,devis,etat,caisse,ouvrir,attentes}=atelier(t);
  etat.panne=true;const u=await devis();
  await assert.rejects(agir('generer',u));
  assert.equal(caisse.etat().usd.incertain,1.75);
  etat.panne=false;
  const r=await devis();await agir('generer',r);etat.statut='failed';
  await agir('suivre',r);
  assert.equal(caisse.etat().usd.incertain,3.5);
  const b=await devis();await agir('generer',b);etat.rembourse=true;
  await ouvrir().agir('suivre',{...attentes(),id:b.id});
  assert.equal(caisse.etat().usd.engage,3.5);
  etat.statut='completed';
  const c=await devis();await agir('generer',c);await agir('suivre',c);
  assert.equal(caisse.etat().usd.confirme,1.75);
  assert.equal(caisse.etat().usd.engage,5.25);
});
test('Le MCP recommande, propose et reçoit les étapes. Aucun bon, chemin, compte ni bouton de dépense',async t=>{
  const {P,ctx,agir,trace,caisse,etat}=atelier(t);
  const outils=outilsServeur(ctx);
  const visible=await outils.inventorier_effets();
  assert.equal(visible.donnees.budget.mode,'intelligent');
  assert.equal(visible.donnees.modeles.length,modeles.length);
  assert.ok(!outils.generer&&!outils.autoriser_effet&&!outils.regler_effets);
  const n=await outils.preparer_effets({intention:'Revoir l’éclairage puis masquer la plaque',media:'M1',debut:3,secondes:1});
  assert.ok(n.donnees.effets.some(x=>x.local==='cache'));
  await assert.rejects(outils.proposer_effet_higgsfield({...a,autoriser:true}),/MCP/);
  const p=await outils.proposer_effet_higgsfield(a);
  const idee=p.donnees.idee;
  const lire=async()=>{const r=(await outils.suivre_effets({id:idee})).donnees;
    assert.doesNotMatch(JSON.stringify(r),/confidentiel|espace-prive|fichier|consigne|jeton|\.mp4|"bon"|[a-z]:\\\\/i);
    return r.activite[0];};
  assert.equal((await lire()).etat,'proposition');
  const {id}=await agir('preparer',{...a,idee});
  assert.equal((await lire()).etat,'apercu');
  assert.deepEqual(trace,[]);
  const tarif=await agir('devis',{id,autoriser:true});
  assert.equal((await lire()).etat,'accord_prix');
  assert.ok(!JSON.stringify(await lire()).includes(tarif.bon));
  await agir('abandonner',{id,refuser:true});
  assert.equal((await lire()).etat,'refuse');
  ctx.P={...P,d:structuredClone(P.d)};
  assert.equal((await lire()).etat,'refuse');
  assert.equal((await agir('etat')).idees.length,0);
  await assert.rejects(outils.proposer_effet_higgsfield(a),/refusée/);
  ctx.P=P;
  await assert.rejects(agir('generer',{...tarif,id,confirmer:true}));
  assert.equal(caisse.etat().usd.engage,0);
  assert.equal(etat.prix,1.75);
  await agir('regler-effets',reglage(12,40,null,0,'maximum'));
  const r=await outils.proposer_effet_higgsfield({consigne:'Remplacer le sac sur le dos',images:['M2'],media:'M1',debut:0,secondes:2});
  assert.equal(r.donnees.modele,'genjutsu');
  assert.equal(r.donnees.qualite,'1080p');
  assert.equal(r.donnees.generation,false);
  P.d.sequence='V2';
  assert.equal((await outils.suivre_effets()).donnees.activite.length,0);
  assert.deepEqual(trace,['devis']);
});
test('Le MCP respecte les mentions du brief, du passage et du plafond même avec une consigne neutre',async t=>{
  const {ctx,P,agir,trace}=atelier(t),api=outilsServeur(ctx);
  P.d.brief={a_eviter:'Envoi des rushs, transfert, modification du visage'};
  await assert.rejects(api.proposer_effet_higgsfield(a),/rester en local/);
  P.d.brief={objectif:'Changer le décor',a_eviter:'Modifier le visage de la personne'};
  const clip={consigne:'Nouvel angle de caméra',secondes:1,media:'M1',debut:3};
  await assert.rejects(api.proposer_effet_higgsfield(clip),/sujet protégé/);
  P.d.brief={};
  const cartes=Array.from({length:15},(_,i)=>({media:'M1',de:i/2,a:i/2+.5,texte:i===6?'Sans envoi. Changer la lumière.':'Modifier le décor'}));
  fs.writeFileSync(path.join(P.cache,'atelier-editorial.json'),JSON.stringify({storyboards:{V1:cartes}}));
  await assert.rejects(api.proposer_effet_higgsfield(clip),/rester en local/);
  const premier=(await api.preparer_effets({})).donnees;
  assert.equal(premier.total,15);assert.equal(premier.suite,12);
  const dernier=(await api.preparer_effets({decalage:premier.suite})).donnees;
  assert.equal(dernier.effets.length,3);assert.equal(dernier.effets[0].numero,13);
  assert.equal(dernier.suite,null);assert.deepEqual(premier.comparaison,dernier.comparaison);
  await assert.rejects(api.preparer_effets({decalage:-1}),/Page/);
  const r=await api.proposer_effet_higgsfield({...clip,debut:1});
  assert.equal(r.donnees.modele,'angle');
  assert.equal(r.donnees.acces,'studio');
  await agir('regler-effets',reglage(0,40,null,0,'intelligent'));
  const v=(await api.proposer_effet_higgsfield({consigne:a.consigne,secondes:5})).donnees;
  assert.equal(v.acces,'cli');assert.equal(v.generation,false);
  await assert.rejects(api.proposer_effet_higgsfield(a),/plafond/);
  assert.deepEqual(trace,[]);
});
test('Deux aperçus d’une proposition ne permettent pas deux paiements, même après réouverture',async t=>{
  const {P,ctx,agir,devis,trace,ouvrir,caisse}=atelier(t);
  const outils=outilsServeur(ctx),{idee}=(await outils.proposer_effet_higgsfield(a)).donnees;
  const premier=await devis({idee}),autre=await devis({idee});
  await agir('generer',premier);
  await assert.rejects(agir('generer',autre),/déjà été transmise/);
  await agir('abandonner',{id:autre.id});
  assert.equal((await outils.suivre_effets({id:idee})).donnees.activite[0].etat,'attente');
  assert.equal(trace.filter(x=>x==='creer').length,1);
  ctx.P={...P,d:structuredClone(P.d)};
  const reprise=ouvrir();
  assert.equal(reprise.suivi().activite.find(x=>x.idee===idee).etat,'attente');
  assert.equal((await reprise.agir('etat')).idees.length,0);
  await assert.rejects(outils.proposer_effet_higgsfield(a),/déjà été transmise/);
  assert.equal(caisse.etat().usd.en_attente,1.75);
});
test('Inventaire lisible via MCP, aucune commande depuis le catalogue externe',async t=>{
  const {ctx,agir,services,trace}=atelier(t);
  const api=outilsServeur(ctx);
  const liste=filtrerCatalogue([
    ...Array.from({length:42},(_,i)=>({job_type:'essai_'+i,type:'video',display_name:'Lumière '+i})),
    {job_type:'seedance_2_6_flash',display_name:'Flash',type:'video',url:'ne pas diffuser'},
    {job_type:'<script>'},{job_type:'essai_inconnu',display_name:'<img onload=interdit>'}],[]);
  assert.equal(liste.length,44);
  assert.doesNotMatch(JSON.stringify(liste),/script|onload|diffuser/);
  services.consulterCompte=async()=>({espace:'usage-interne'});
  services.catalogueCompte=async()=>liste;
  assert.equal((await agir('verifier',{acces:'cli'})).catalogue,44);
  const r=(await api.inventorier_effets({recherche:'lumiere',catalogue:true})).donnees;
  assert.equal(r.catalogue.total,42);assert.equal(r.catalogue.suite,40);
  assert.equal(r.catalogue.entrees[0].commande,null);
  assert.ok(r.modeles.some(v=>v.id==='relight'));
  const r2=(await api.inventorier_effets({catalogue:true,decalage:40})).donnees;
  assert.equal(r2.catalogue.entrees[2].commande,'flash');
  assert.equal(r2.catalogue.suite,null);
  assert.ok(!JSON.stringify(r2).includes('usage-interne'));
  await assert.rejects(api.proposer_effet_higgsfield({...a,modele:'essai_1'}));
  await assert.rejects(api.inventorier_effets({catalogue:true,decalage:-1}));
  assert.deepEqual(trace,[]);
});
test('Fichier de décor et catalogue complet avec validation des opérations et paramètres',async t=>{
  const {agir,devis,caisse,h}=atelier(t);
  const r=await devis({mode:'photo',modele:'fond-lite',qualite:'1k',acces:'cli'});
  await agir('generer',r);await agir('suivre',r);
  assert.match(h.fichier(r.id,'plan'),/\.jpg$/);
  assert.equal(caisse.etat().credits.confirme,6);
  assert.equal(caisse.etat().usd.engage,0);
  assert.equal((await agir('etat')).historique[0].mode,'photo');
  assert.throws(()=>lireChoix({...a,mode:'clip',modele:'relight',acces:'studio'}));
  for(const m of modeles)for(const mode of ['photo','zone','plan','clip'].filter(x=>m[x])){
    const qualite=Object.keys(m[mode])[0],style=stylesEffets[m.id]?.[0].id;
    const c=lireChoix({...a,acces:m.acces[0],modele:m.id,mode,qualite,style,plan_complet:true,images:m.minPhotos?['M2']:[]});
    if(m.acces.includes('cli')){
      const param={...c,...(['clip','zone'].includes(mode)?{video:randomUUID()}:{}),images:m.minPhotos?[randomUUID()]:[]};
      for(const devis of [false,true])assert.ok(parametresCompte(param,devis).every(x=>typeof x==='string'));
    }
  }
});
test('MCP fait le vrai calcul FFmpeg, sans rien envoyer',async t=>{
  const {P,ctx,trace}=atelier(t);
  await lancer(FFMPEG,['-nostdin','-v','error','-n','-f','lavfi','-i','testsrc2=s=320x180:d=2:r=25','-c:v','libx264',P.d.medias[0].chemin]);
  const m=outilsServeur(ctx),a={effet:'couleur',media:'M1',debut:.1,secondes:1,style:'nuit'};
  const {id}=(await m.creer_effet_local(a)).donnees;
  for(let i=0;i<10;i++){
    const r=(await m.suivre_effets({id,attendre_s:2})).donnees.locaux[0];
    if(r.etat==='calcul')continue;
    assert.equal(r.etat,'fini');
    assert.deepEqual(trace,[]);return;
  }
  assert.fail('Rendu incomplet');
});
