// Une analyse et une coupe sur des rushes de test. Chaque fichier vit dans le dossier jetable.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const rep = fs.mkdtempSync(path.join(os.tmpdir(),'derush-reperes-'));
Object.assign(process.env, {DERUSH_SUPPORT:path.join(rep,'support'), DERUSH_BIBLIOTHEQUE:path.join(rep,'bibliotheque'),
  DERUSH_CLAUDE:'sans-claude', DERUSH_CODEX:'sans-codex', DERUSH_AGY:'sans-agy', DERUSH_SANS_MAJ:'1', DERUSH_SANS_NAVIGATEUR:'1'});
const {Projet} = await import('../lib/projet.mjs');
const {analyserRushes, extraitsConfirmes, selectionPourMontage} = await import('../lib/derushage.mjs');
const {creerPremiereCoupe, activerSequence, listerSequences} = await import('../lib/sequences.mjs');
const {outilsServeur} = await import('../lib/porte-ia.mjs');
const {ouJouer, definitionsPour, enLecture} = await import('../lib/porte-ia-outils.mjs');
const {nouvelId, sequence} = await import('../lib/commun.mjs');
const base = path.join(rep,'projet');
const P = new Projet(base);
const phrases = (texte, debut = .4) => texte.split(' ').map((t,i) => ({t,d:debut + i*.27,f:debut + i*.27 + .24,p:.89}));
function rush(nom, mots, date = '2026-10-17', params={}) {
  const id = nouvelId(P.d,'M'), chemin = path.join(rep,id+'.mp4');
  fs.writeFileSync(chemin,'média de test '+id);
  const media = {id,nom,chemin,type:'video',duree:12,fps:30,audio:true,etat:'pret',tournage:{date},...params};
  P.d.medias.push(media);
  if (mots) fs.writeFileSync(path.join(P.dossierMedia(id),'mots.json'),JSON.stringify({mots}));
  return media;
}
try {
  assert.equal((await analyserRushes(P)).bilan.examinees,0);
  const a = rush('Départ.mp4',[...phrases('On est arrivés six heures en avance.'),...phrases('Incroyable !',4),
    ...phrases('Sous-titrage ST 501',6),...phrases('Merci merci merci merci.',8)]);
  const b = rush('Terminal.mp4',phrases('Tu as vu la file ?'), '2026-10-17T17:20:00Z', {mesures:{defauts:[{court:'Écho'}]}});
  const c = rush('Train.mp4',phrases('Dernier train pour le centre.'),'2026-10-18');
  const d = rush('Un autre tournage',phrases('Ce gâteau coûte dix euros.'),'2025-08-03');
  const e = rush('Plan de coupe.mp4',null);
  fs.writeFileSync(path.join(P.dossierMedia(e.id),'ia.json'),JSON.stringify({moments:[{debut:3,fin:5.5,quoi:'Panneau bleu du quai',force:4}]}));
  const f = rush('Visage',[]);
  fs.writeFileSync(path.join(P.dossierMedia(f.id),'gemini.json'),JSON.stringify({index:{moments:[{de:0,a:2,image:'Le quai du métro'}],
    repliques:[{de:3,a:4.7,texte:'Qui a la carte ?'}],problemes:[{de:1,a:2,quoi:'Un câble'}]}}));
  const absent = rush('Absent',null);
  fs.unlinkSync(absent.chemin);
  rush('Voix',phrases('Prise de voix.'),undefined,{voix_invitee:{sequence:P.d.sequence},type:'audio'});
  rush('V1-20261212-120000.mp4',phrases('Déjà livré.'));
  P.d.montage = [{id:nouvelId(P.d,'P'),type:'plan',media:b.id,entree:0,sortie:4,son:{actif:false}}];
  P.sauver();
  const etat = JSON.stringify(P.d), fichier = fs.readFileSync(P.fichier);
  const suggestion = await analyserRushes(P,{duree:18,limite:1});
  assert.equal(suggestion.suivant,1);
  assert.equal(suggestion.bilan.videos,7);
  assert.equal(suggestion.bilan.examinees,6);
  assert.equal(suggestion.bilan.avec_paroles,5);
  assert.equal(suggestion.bilan.transcriptions_manquantes,1);
  assert.equal(suggestion.bilan.indisponibles,1);
  assert.equal(suggestion.bilan.autres_medias,2);
  assert(suggestion.limites.some(t=>t.includes('tournages')));
  assert(!JSON.stringify(suggestion).includes(rep));
  const {reference,premiere_coupe:coupe} = suggestion;
  const {passages} = await analyserRushes(P,{reference,limite:100});
  assert.deepEqual((await analyserRushes(P,{reference,debut:1,limite:2})).passages,passages.slice(1,3));
  assert.equal(coupe.plans[0].media,a.id);
  assert(coupe.accroches.length > 1);
  assert.deepEqual(coupe.accroches[0].passages,coupe.plans.map(p=>p.reference));
  assert.equal(new Set(coupe.accroches.map(x=>x.angle)).size,coupe.accroches.length);
  for (const variante of coupe.accroches) {
    assert.equal(variante.passages.at(-1),coupe.plans.at(-1).reference);
    assert.deepEqual([...variante.passages].sort(),coupe.plans.map(p=>p.reference).sort());
    assert.equal(extraitsConfirmes(P,{reference,passages:variante.passages})[0].reference,variante.passages[0]);
  }
  assert(coupe.duree_s<=18 && coupe.duree_s>4);
  assert(coupe.plans.every(p=>p.media!==d.id && p.son));
  assert(passages.some(p=>p.texte==='Incroyable!' && p.role==='reaction'));
  assert(passages.some(p=>p.media===b.id && p.etat==='muet' && p.alerte.includes('Écho')));
  assert(passages.every(p=>p.entree>=0&&p.entree<p.sortie&&p.sortie<=12));
  assert(!passages.some(p=>p.texte?.includes('501') || p.texte?.includes('merci merci')));
  assert(passages.some(p=>p.origine==='ecoute' && p.texte==='Qui a la carte ?'));
  assert(passages.some(p=>p.origine==='analyse' && p.entree===3 && p.sortie===5.5));
  assert(passages.some(p=>p.origine==='regard' && p.alerte.includes('Un câble')));
  assert.deepEqual((await analyserRushes(P,{sujet:'QUAI',mode:'visuel'})).passages.map(p=>p.media).sort(),[e.id,f.id]);
  assert((await analyserRushes(P,{jours:['2025-08-03']})).premiere_coupe.plans.every(p=>p.media===d.id));
  assert.equal((await analyserRushes(P,{sujet:'inexistant'})).total,0);
  assert.equal((await analyserRushes(P,{mode:'chronologique'})).premiere_coupe.plans[0].media,d.id);
  assert.deepEqual((await analyserRushes(P,{mode:'chronologique'})).premiere_coupe.accroches,[]);
  for (const demande of [{medias:['M150']},{medias:[]},{duree:-2},{duree:Infinity},{limite:900},{debut:-1},{jours:['../../ignore']},{mode:'faux'}])
    await assert.rejects(analyserRushes(P,demande));
  console.log('✓ Réactions, phrases, illustrations, périodes, recherche, minutages, filtres et pagination.');
  const selection = await selectionPourMontage(P,[b,c],30);
  assert(selection.reactions_a_ecouter.some(x=>x.media===b.id));
  assert(selection.premiere_coupe.plans.every(x=>[b.id,c.id].includes(x.media)));
  assert.equal(enLecture('analyser_rushes'),true);
  assert.equal(ouJouer('creer_premiere_coupe'),'fenetre');
  assert(!definitionsPour('2025-11-25',true).some(t=>t.name==='creer_premiere_coupe'));
  const r = (await outilsServeur({P}).analyser_rushes({duree:18,limite:2})).donnees;
  assert.equal(r.reference,reference);
  assert.equal(JSON.stringify(P.d),etat);
  assert.deepEqual(fs.readFileSync(P.fichier),fichier);
  assert.throws(()=>extraitsConfirmes(P,{reference,passages:[]}),/1 à 80/);
  assert.throws(()=>extraitsConfirmes(P,{reference,passages:['R0']}),/sélection/);
  const premier = coupe.plans[0].reference;
  assert.throws(()=>extraitsConfirmes(P,{reference,passages:[premier,premier]}),/différents/);
  assert.throws(()=>extraitsConfirmes(new Projet(base),{reference}),/expiré/);
  const ancienne = P.d.sequence;
  const sauver = P.sauver;
  const lot={reference,variantes:true,passages:coupe.accroches[1].passages};
  assert.throws(()=>creerPremiereCoupe(P,{...lot,passages:lot.passages.slice(1)}),/débuts proposés/);
  const nettoyer=P.nettoyerItem;
  let lus=0;
  P.nettoyerItem=function(...args) {
    if (++lus>coupe.plans.length) throw new Error('Second début impossible');
    return nettoyer.apply(this,args);
  };
  assert.throws(()=>creerPremiereCoupe(P,lot),/Second début/);
  assert.equal(JSON.stringify(P.d),etat);
  assert.deepEqual(fs.readFileSync(P.fichier),fichier);
  P.nettoyerItem=nettoyer;
  P.sauver = () => {throw new Error('Disque plein');};
  assert.throws(()=>creerPremiereCoupe(P,{reference}),/Disque plein/);
  assert.throws(()=>creerPremiereCoupe(P,lot),/Disque plein/);
  assert.equal(JSON.stringify(P.d),etat);
  assert.deepEqual(fs.readFileSync(P.fichier),fichier);
  P.sauver = sauver;
  const repere = creerPremiereCoupe(P,{reference,nom:'Essai du départ'});
  assert.equal(P.d.sequence,repere.id);
  assert.equal(P.d.montage.length,coupe.plans.length);
  assert(Math.abs(sequence(P.d).duree-coupe.duree_s)<.001);
  assert.throws(()=>creerPremiereCoupe(P,{reference}),/changé/);
  const copie = new Projet(base);
  assert.equal(listerSequences(copie).length,2);
  assert.equal(copie.d.montage.length,coupe.plans.length);
  activerSequence(copie,ancienne);
  assert.equal(copie.d.montage.length,1);
  assert.equal(copie.d.montage[0].son.actif,false);
  assert.equal(copie.d.montage[0].media,b.id);
  activerSequence(P,ancienne);
  const inverse = coupe.plans.map(p=>p.reference).reverse();
  assert.equal(extraitsConfirmes(P,{reference,passages:inverse})[0].reference,inverse[0]);
  let ecritures=0;
  P.sauver=function(){ecritures++;return sauver.call(this);};
  const choix=creerPremiereCoupe(P,lot);
  assert.equal(ecritures,1);
  P.sauver=sauver;
  const relu=new Projet(base);
  assert.equal(relu.d.sequence,choix.id);
  assert(choix.nom.startsWith('B · '));
  const ajouts=relu.d.sequences.slice(2);
  assert.equal(ajouts.length,coupe.accroches.length);
  const ids=new Set();
  for (const [k,v] of ajouts.entries()) {
    const debut=coupe.accroches[k];
    assert(v.nom.startsWith(debut.variante+' · '+debut.angle));
    activerSequence(relu,v.id);
    for (const [i,it] of relu.d.montage.entries()) {
      assert(!ids.has(it.id));
      ids.add(it.id);
      const source=coupe.plans.find(p=>p.reference===debut.passages[i]);
      assert.equal(it.media,source.media);
      assert.equal(it.entree,source.entree);
    }
  }
  activerSequence(P,ancienne);
  fs.appendFileSync(a.chemin,'modifié');
  assert.throws(()=>creerPremiereCoupe(P,{reference}),/modifié/);
  assert.equal(P.d.sequences.length,2+ajouts.length);
  console.log('✓ Débuts groupés, ouverture du choix, écriture unique et annulation de tout le lot en cas de panne.');
  console.log('✓ Porte MCP, contexte du monteur, échec de sauvegarde, nouvelle séquence, relecture et fichier modifié.');
} finally {
  fs.rmSync(rep,{recursive:true,force:true,maxRetries:5});
}
