// Une coupe avec voix, plans d’illustration et musique, de la mesure au pack de rendu. Aucun compte.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const rep=fs.mkdtempSync(path.join(os.tmpdir(),'derush-finir-'));
Object.assign(process.env,{DERUSH_SUPPORT:path.join(rep,'support'),DERUSH_BIBLIOTHEQUE:path.join(rep,'bibliotheque'),
  DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'1',DERUSH_CLAUDE:'sans-claude',DERUSH_CODEX:'sans-codex',DERUSH_AGY:'sans-agy'});
const {Projet}=await import('../lib/projet.mjs');
const {FFMPEG,lancer,lireJson}=await import('../lib/outils.mjs');
const {sonder}=await import('../lib/medias.mjs');
const {nouvelId,sequence}=await import('../lib/commun.mjs');
const {analyserRushes}=await import('../lib/derushage.mjs');
const {proposerFinition,relireFinition}=await import('../lib/finition-coupe.mjs');
const {creerPremiereCoupe,activerSequence}=await import('../lib/sequences.mjs');
const {exporterPack}=await import('../lib/pack.mjs');
const {repereDePiste}=await import('../lib/chapitres.mjs');
const {valeurCle}=await import('../public/moteur.js');
const {accompagnement,motsPourSousTitres,uneVoixALaFois}=await import('../public/pistes-texte.js');
const P=new Projet(path.join(rep,'projet')),d=P.d;
async function media(nom,hz,gain,audio=false) {
  const chemin=path.join(rep,nom+'.mp4');
  await lancer(FFMPEG,['-v','error','-nostdin',...(audio?[]:['-f','lavfi','-i','color=s=128x192:rate=30:color=blue:duration=12']),
    '-f','lavfi','-i','sine=frequency='+hz+':duration=12','-af','volume='+gain+'dB',...(audio?[]:['-c:v','libx264','-preset','ultrafast']),'-c:a','aac',chemin]);
  const m={id:nouvelId(d,'M'),nom,chemin,...await sonder(chemin),etat:'pret',tournage:{date:'2026-10-17'}};
  d.medias.push(m);return m;
}
function noter(m,mots) {
  const f=path.join(P.dossierMedia(m.id),'mots.json');
  fs.writeFileSync(f,JSON.stringify({mots}));
  m.transcription={moteur:'essai',mots:mots.length};
}
const phrase=(t,pas)=>t.split(' ').map((t,i)=>({t,d:.5+i*pas,f:.5+i*pas+pas-.04,p:i===2?.41:1}));
try {
  const a=await media('Sur le quai',510,-5),b=await media('Dans le train',390,9),
        c=await media('Plan large',310,0),son=await media('Musique instrumentale',220,-3,true);
  const x=phrase('On attend devant la grande gare et notre train arrive dans cinq minutes.',.36);
  noter(a,x);noter(b,phrase('On vient de monter ensemble dans le dernier wagon.',.34));
  noter(son,[{d:0,f:.8,t:'Musique'},{d:.8,f:11.4,t:'parasite'}]);
  const original=d.sequence;
  d.montage=[P.nettoyerItem({id:nouvelId(d,'P'),type:'plan',media:c.id,entree:1,sortie:9,titre:'La gare déserte',son:{actif:false}})];
  d.superpositions=[P.nettoyerSuperposition({id:nouvelId(d,'S'),media:son.id,entree:0,sortie:8,debut:0,titre:'Musique du départ',son:{actif:true}})];
  d.langue='fr';
  P.sauver();
  const avant=structuredClone(d.montage);
  const {reference,passages:pris}=await analyserRushes(P,{filtre:'parole',limite:40});
  const selection={reference,passages:[a.id,b.id].map(id=>pris.find(p=>p.media===id).reference)};
  const r=await proposerFinition(P,selection);
  assert(!JSON.stringify(r).includes(rep));
  assert.equal(r.niveaux.length,2);
  assert(r.niveaux[0].gain_db>0 && r.niveaux[1].gain_db<0);
  assert.equal(r.images.length,1);assert.equal(r.images[0].mot,'gare');assert.equal(r.images[0].media,c.id);
  assert.equal(r.musique.media,son.id);
  assert(Math.abs(r.musique.lufs+r.musique.gain_db+29)<.2);
  assert.equal(valeurCle({gain:r.musique.courbe},'gain',0),-55);
  assert.equal(valeurCle({gain:r.musique.courbe},'gain',30),-55);
  assert(r.repliques.some(q=>q.incertain));assert(r.repliques.length>=2);
  assert.equal(r.relecture.faite,false);
  assert.equal(r.relecture.possible,false);
  const inverse={reference,passages:[...selection.passages].reverse(),reprendre:r.reference};
  const reprise=await proposerFinition(P,inverse);
  assert(reprise.relecture.reprise && !reprise.relecture.faite);
  assert.deepEqual(reprise.niveaux,[...r.niveaux].reverse());
  assert.equal(reprise.repliques.length,r.repliques.length);
  assert(reprise.repliques[0].numero_avant>1 && reprise.repliques[0].numero===1);
  for(const q of reprise.repliques) {
    const v=r.repliques[q.numero_avant-1];
    assert.equal(q.plan,v.plan);assert.equal(q.texte,v.texte);
    assert(Math.abs((v.fin-v.debut)-(q.fin-q.debut))<.002);
  }
  await assert.rejects(proposerFinition(P,{...inverse,passages:inverse.passages.slice(0,1)}),/mêmes extraits/);
  await assert.rejects(proposerFinition(P,{...inverse,reprendre:'inconnue'}),/expiré/);
  await assert.rejects(relireFinition(P,{reference:r.reference}),/Whisper/);
  console.log('✓ Voix mesurées, musique du montage, fondus et image suggérée au bon mot.');
  const finir={reference:r.reference,equilibrer:true,musique:true,images:[1]};
  const creer=(finition)=>creerPremiereCoupe(P,{...selection,finition});
  for(const erreur of [{images:[4]},{images:[1,1]},{reference:'inconnue'},{sous_titres:true,corrections:[{numero:300,texte:'inconnu'}]},
      {sous_titres:true,corrections:[{numero:1,texte:'A'},{numero:1,texte:'B'}]},{corrections:[{numero:1,texte:'B'}]}]) assert.throws(()=>creer({...finir,...erreur}));
  assert.throws(()=>creerPremiereCoupe(P,{...selection,passages:[...selection.passages].reverse(),finition:finir}),/changé/);
  noter(a,[...x.slice(0,-1),{...x.at(-1),t:'secondes.'}]);
  assert.throws(()=>creer(finir),/changé/);noter(a,x);
  const sauve=d.superpositions[0].titre;
  d.superpositions[0].titre='Un autre son';assert.throws(()=>creer(finir),/changé/);d.superpositions[0].titre=sauve;
  assert.equal(d.sequence,original);assert.equal(d.sequences.length,1);
  const brut=creer(undefined);
  assert.equal(d.superpositions.length,0);assert(d.montage.every(it=>it.son.gain_db===0));
  activerSequence(P,original);
  const limite=await analyserRushes(P,{medias:[a.id,b.id],duree:20});
  assert.equal((await proposerFinition(P,{reference:limite.reference})).images.length,0);
  console.log('✓ Choix explicites, sélection restreinte et refus des modifications et des références inventées.');
  const mix=creer(finir);
  assert.notEqual(mix.id,brut.id);
  assert.equal(d.superpositions.length,2);
  assert.equal(d.superpositions[0].son.actif,false);
  assert.equal(d.superpositions[1].cles.gain.length,r.musique.courbe.length);
  assert.deepEqual(d.montage.map(m=>m.son.gain_db),r.niveaux.map(n=>n.gain_db));
  const dossier=path.join(rep,'rendu');
  await exporterPack(P,()=>{},{leger:true,dossier});
  const data=lireJson(path.join(dossier,'sous-titres','mots.json')).mots;
  assert(data.every(w=>!['Musique','parasite'].includes(w.t)));
  assert(data.some(w=>w.t==='gare')&&data.some(w=>w.t==='wagon.'));
  assert(lireJson(path.join(dossier,'montage.json')).superpositions.some(x=>x.accompagnement));
  assert(!accompagnement({voix_off:true},son));
  assert(!accompagnement({titre:'Notre musique préférée'},a));
  const mots=motsPourSousTitres([{debut:0,fin:.2,t:'Fin.'},{debut:0,fin:.1,t:'On'},{debut:.1,fin:26,t:'parti'}]);
  assert.deepEqual(mots.map(x=>x.t),['On']);
  const deux=[{plan:'P1',debut:0,fin:1},{plan:'S2',debut:0,fin:1}];
  assert.deepEqual(uneVoixALaFois(deux,new Set(['S2'])),[deux[1]]);
  console.log('✓ Le pack conserve le dialogue. La fausse transcription de la musique disparaît.');
  activerSequence(P,original);
  const corrige=creer({...finir,sous_titres:true,corrections:[{numero:1,texte:'Nous attendons le train…'}]});
  const reouvert=new Projet(P.racine),piste=reouvert.d.textes_par_sequence[corrige.id];
  assert.equal(piste.active,'fr');assert.equal(piste.langues.fr[0].texte,'Nous attendons le train…');
  assert(reouvert.d.montage[0].titre.startsWith('Nous attendons le train…'));
  assert.equal(piste.reperes.fr,repereDePiste(reouvert.d,piste.langues.fr));
  assert.equal(reouvert.d.textes_par_sequence[original],undefined);
  assert.equal(piste.langues.fr[0].debut,r.repliques[0].debut);
  assert(Math.abs(sequence(reouvert.d).duree-r.duree_s)<.001);
  activerSequence(reouvert,original);assert.deepEqual(reouvert.d.montage,avant);
  console.log('✓ Corrections sur la nouvelle vidéo, repères stables et vidéo de départ inchangée.');
} finally {
  if(path.dirname(rep)===os.tmpdir() && path.basename(rep).startsWith('derush-finir-')) fs.rmSync(rep,{recursive:true,force:true,maxRetries:5,retryDelay:120});
}
