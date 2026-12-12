// Essais locaux du rythme et de la veille. Aucun modèle réel ni service extérieur.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dossier=fs.mkdtempSync(path.join(os.tmpdir(),'derush-impact-'));
Object.assign(process.env,{
  DERUSH_SUPPORT:path.join(dossier,'support'), DERUSH_BIBLIOTHEQUE:path.join(dossier,'bib'),
  DERUSH_CLAUDE:'sans-claude-pendant-l-essai',DERUSH_CODEX:'sans-codex-pendant-l-essai',DERUSH_AGY:'sans-agy-pendant-l-essai',
});
const {Projet}=await import('../lib/projet.mjs');
const {mesuresImpact,guideImpact,bilanImpact,retenirImpact,choixImpact,resultatsComparables,genresImpact}=await import('../lib/impact.mjs');
const {filtrerTendances,dateDeSource,cibleImpact,dossierImpact,etatTendances,chercherTendances}=await import('../lib/tendances.mjs');
const {ajouterSequence}=await import('../lib/sequences.mjs');
const {ecrireJson}=await import('../lib/outils.mjs');

let total=0;
function egal(a,b,titre){
  assert.deepEqual(a,b,titre);
  console.log('✓',titre);
  total++;
}
try{
  const racine=path.join(dossier,'extrait');
  fs.mkdirSync(racine);
  const P=new Projet(racine), d=P.d;
  d.sortie={largeur:1080,hauteur:1920,fps:30};
  const media=(id,nom=id)=>({id,nom,type:'video',transcription:{etat:'fait'},son:true,duree:10});
  const plan=(id,media,entree,sortie,actif=true)=>({type:'plan',id,media,entree,sortie,son:{actif}});
  const mot=(t,d,f,p=.95)=>({t,d,f,p});
  const parole=(texte,de,a)=>texte.split(' ').map((t,i,l)=>mot(t,de+i*(a-de)/l.length,de+(i+1)*(a-de)/l.length));
  d.medias=[media('M1'),media('M2'),media('M3','Musique libre'),media('M4'),media('M5'),media('M6')];
  d.montage=[{...plan('P1','M1',1,5),vitesse:2},plan('P2','M2',0,4,false)];
  d.superpositions=[{...plan('S1','M4',1,2),debut:3,voix_off:true},{...plan('S2','M3',0,6),debut:0}];
  const mots={M1:parole('On part ensemble.',1,3),M2:parole('Attends tu es sérieux ?',0,1.4),M3:parole('Chanson avec des mots',0,6),M4:parole('On y est.',1,2),M5:parole('Sous-titrage Société Radio-Canada',0,2),M6:[mot('ah',0,1,.04)]};
  const c={genre:'trend',reseau:'tiktok',voix:'continue'};
  const mesures=(choix=c)=>mesuresImpact(d,choix,m=>mots[m.id]);
  const m=mesures();
  egal(m.duree,6,'la vitesse compte dans la durée');
  egal(m.voix.couverture,33,'son du plan accéléré et voix off, sans compter la musique ni les plans muets');
  egal(m.voix.pauses.map(x=>[x.de,x.a]),[[1,3],[4,6]],'positions dans la vidéo');
  egal(m.rythme.map(x=>x.voix),[100,0,0,100,0,0],'la courbe suit la voix');
  egal(m.rythme.map(x=>x.coupes),[0,0,1,0,0,0],'la coupe tombe à deux secondes');
  egal(m.reactions.map(x=>[x.media,x.muet]),[['M2',true]],'le son coupé est disponible, un faux générique est écarté');
  egal(mesures({...c,voix:'libre'}).voix.pauses.length,0,'aucune proposition de combler un silence de clip');
  d.montage[1].son.actif=true;
  egal(mesures().reactions.length,0,'ne propose pas à nouveau une prise déjà audible');
  d.montage[1].media='M6';
  egal(mesures().voix.pauses[0].incertain,true,'un mot improbable est à vérifier');
  delete mots.M6;
  egal(mesures().voix.absents,1,'la source sans mots reste inconnue');
  d.montage[1].son.actif=false;
  d.superpositions[0].son.avant_s=1;
  mots.M4=parole('Regarde la ville!',0,2);
  egal(mesures().voix.pauses.map(x=>x.duree),[2,1],'la voix peut commencer avant le plan');
  d.superpositions.push({...d.superpositions[0],id:'S3'});
  egal(mesures().voix.couverture,50,'deux voix simultanées ne comptent pas deux fois');
  d.textes_par_sequence={[d.sequence]:{active:'fr',langues:{fr:[{debut:.1,fin:.4,texte:'Cette phrase ne tient pas en un instant.'}]}}};
  egal(mesures().denses.length,1,'un texte dense est signalé, sans le confondre avec du son');
  egal(guideImpact(P),'','aucun profil imposé sans choix');
  assert.throws(()=>retenirImpact(P,{...c,genre:'constructor'}),/inconnu/);
  retenirImpact(P,c);
  egal(choixImpact(P),c,'choix de la vidéo');
  egal(guideImpact(P).includes('0,85 s'),true,'la demande du monteur tient compte de la voix continue');
  egal(Object.keys(genresImpact).length,12,'douze formats proposés');
  const {outilsServeur}=await import('../lib/porte-ia.mjs');
  const {versionsImpact,dossierPublication}=await import('../lib/publication.mjs');
  const {outilsPublication}=await import('../lib/publication-porte.mjs');
  const nom='essai.mp4', film=path.join(P.racine,'vidéos',nom);
  fs.mkdirSync(path.dirname(film),{recursive:true});
  fs.writeFileSync(film,'export de test');
  const st=fs.statSync(film);
  const source=versionsImpact(P)[0];
  ecrireJson(path.join(dossierPublication(P,nom),'mesures.json'),{
    v:4,taille:st.size,modifie_ms:Math.round(st.mtimeMs),duree:6,parole:{mots:11,blancs:[[0,1],[2,4]]},
  });
  egal(versionsImpact(P)[0].mesures.passages,[[2,4],[0,1]],'les pauses de l’export sont triées par longueur');
  let niveau;
  const porte=outilsPublication(()=>P,{etatAnalyse:()=>({etat:'rien'}),lancerAnalyse:(p,f,o)=>{niveau=o.qualite;}});
  porte.analyser_pour_reseaux({video:nom,revision:source.revision,qualite:'max'});
  egal(niveau,'max','le conseiller accepte le niveau Maximum demandé par la porte');
  fs.appendFileSync(film,'modifié');
  egal(versionsImpact(P)[0].mesures,null,'une nouvelle livraison ne reprend pas les mesures de l’ancienne');
  assert.throws(()=>porte.analyser_pour_reseaux({video:nom,revision:source.revision}),/changé/);
  const {creerFiche}=await import('../lib/fiches.mjs');
  const fiche=creerFiche({P,video:{nom},profilImpact:{...c,genre:'humour'}});
  egal(fiche.genre,'humour','une fiche de montage conserve le format choisi');
  egal(fiche.profil_impact.voix,'continue','le rythme reste associé à sa livraison');
  const instantane=JSON.stringify(d);
  const lecture=await outilsServeur({P}).lire_impact();
  egal(lecture.donnees.choix,c,'le monteur peut lire le profil choisi');
  egal(JSON.stringify(d),instantane,'la lecture de la porte ne change pas la timeline');
  const {comparerRetention,lireTableau}=await import('../public/atelier-livraisons.js');
  const courbe=texte=>({duree:10,...lireTableau('temps;retention\n'+texte,10)});
  const x=courbe('0;100\n2;110\n6;72'), y=courbe('1;80\n2;91\n6;77');
  egal(comparerRetention(x,y).map(p=>[p.temps,p.ecart]),[[2,19],[6,-5]],'comparaison des temps communs, y compris les relectures');
  egal(comparerRetention(x,courbe('1;30\n5;20')),[],'aucune audience inventée entre les points');
  const id=cibleImpact(P), aujourd=Date.parse('2026-12-12T10:00:00Z');
  const t={titre:'Raccord',observation:'Geste',nature:'etude',detail:'Une idée',date:'2026-12-01',zone:'France',source:'https://support.tiktok.com/fr/article'};
  const faux=['javascript:alert(1)','https://127.0.0.1/admin','https://dev.local/home','https://example.com/a','https://user@site.fr/p','https://site.fr/','https://site.fr/search?q=x','http://site.fr/s'];
  egal(filtrerTendances([...faux.map(source=>({...t,source})),null,{...t,date:'2027-01-03'},{...t,date:'2026-11-11'},t,{...t,source:t.source+'?utm_source=abc'}],aujourd).map(x=>x.source),[t.source],'adresses, dates, doublons et sources incomplètes');
  egal(['2026-11-31','2026-12-13','2026-12-12abc','2026-12','2026-11-12'].map(x=>dateDeSource(x,aujourd)),[false,false,false,true,true],'dates réelles dans les trente derniers jours');
  ecrireJson(path.join(dossierImpact(P),'tendances.json'),{v:1,tendances:[t],sujet:'public'});
  egal(etatTendances(P,aujourd).resultat.tendances.length,1,'récupère une source de la vidéo');
  egal(etatTendances(P,aujourd+31*86400000).resultat.expires,1,'ne présente plus une source périmée');
  egal(guideImpact(P).includes(t.detail),false,'les suggestions externes ne deviennent pas des instructions');
  assert.throws(()=>chercherTendances(P,{sujet:'',zone:'France',genre:'libre',reseau:'TikTok'},{}),/sujet/);
  const espace=d.espace;
  d.espace='autre';
  egal(etatTendances(P,aujourd).resultat,null,'aucun passage de données entre espaces');
  d.espace=espace;
  ajouterSequence(P,{nom:'Copie',copier:true});
  egal(cibleImpact(P)!==id && !guideImpact(P),true,'une autre vidéo ne reprend pas les préférences');
  d.montage=[];d.superpositions=[];
  egal(bilanImpact(P).rythme.length,0,'une timeline vide garde son guide');
  const publie=(cle,multiple,duree_s=50,reseau='tiktok')=>({fiche:{cle,genre:'trend',duree_s},publications:[{reseau,multiple}]});
  const lignes=[publie('a',1),publie('b',2),publie('a',8),publie('c',4,600),publie('d',3,50,'youtube'),publie('e',null)];
  egal(resultatsComparables(lignes,c,60),{nombre:2,multiple:null},'aucun résultat déduit de deux vidéos ni de vidéos sur un autre réseau');
  egal(resultatsComparables([...lignes,publie('f',3)],c,60),{nombre:3,multiple:2},'médiane calculée sur des vidéos distinctes et proches');
  console.log(total+' vérifications réussies.');
} finally {
  fs.rmSync(dossier,{recursive:true,force:true});
}
