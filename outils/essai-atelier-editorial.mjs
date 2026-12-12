// Des fichiers temporaires et des appels locaux. Aucun compte IA ou Drive n’est utilisé.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais »)
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai', DERUSH_CODEX: 'sans-codex-pendant-l-essai', DERUSH_AGY: 'sans-agy-pendant-l-essai'});
const lancer=promisify(execFile), racine=fs.mkdtempSync(path.join(os.tmpdir(),'derush-editorial-'));
process.env.DERUSH_SUPPORT=path.join(racine,'support');
process.env.DERUSH_BIBLIOTHEQUE=path.join(racine,'bibliotheque');
const {Projet}=await import('../lib/projet.mjs');
const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
const {outilsPublication}=await import('../lib/publication-porte.mjs');
const {dossierPublication,etatAnalyse,notesVideos}=await import('../lib/publication.mjs');
const {profilsConnecteurs}=await import('../lib/porte-apps.mjs');
const {ouvrirGestesGemini}=await import('../lib/gestes-gemini.mjs');
const {ecrireJson,renommer}=await import('../lib/outils.mjs');
const {clesPropres,valeurCle,volumeDuRendu}=await import('../public/moteur.js');
const {instantCommun}=await import('../public/correspondance.js');
const {pistePropre,motsDePiste}=await import('../public/pistes-texte.js');
const {chercherOutils,ressourcePorte}=await import('../lib/guide-porte.mjs');
const {phrases,chercherDit,avancementDuMontage,outilsServeur}=await import('../lib/porte-ia.mjs');
const {livraisons}=await import('../lib/claude.mjs');
let n=0; const verifier=(nom,ok)=>{assert.ok(ok,nom);n++;console.log('✓ '+nom);};
{
  const atelier=path.join(racine,'copies'), dossier=path.join(atelier,'rendu','livraison');
  fs.mkdirSync(dossier,{recursive:true});
  const film=path.join(dossier,'copie.mp4'), fiche=path.join(dossier,'livraison.json');
  fs.writeFileSync(film,Buffer.alloc(11000));
  const creation=fs.statSync(film).birthtimeMs, debut=creation-1000, avant=new Date(creation-60000);
  fs.utimesSync(film,avant,avant);
  verifier('un ancien rendu non déclaré reste écarté',livraisons(atelier,debut).length===0);
  fs.writeFileSync(fiche,JSON.stringify([{fichier:'copie.mp4',titre:'Version animée'}]));
  verifier('une copie neuve et déclarée peut garder la date du MP4 original',livraisons(atelier,debut)[0]?.titre==='Version animée');
  fs.utimesSync(fiche,avant,avant);
  verifier('un ancien manifeste ne fait pas ressortir la copie',livraisons(atelier,debut).length===0);
  const plusTard=new Date(creation+60000);
  fs.utimesSync(fiche,plusTard,plusTard);
  verifier('réécrire le manifeste seul ne livre pas une ancienne vidéo',livraisons(atelier,creation+30000).length===0);
}
{
  const c={moteur:'codex',etape:'claude',progression:1};
  const file={enCours:{id:7,progression:.43,meta:{type:'rendu',sequence:'V2',ia:'ChatGPT'}}};
  const suivi=avancementDuMontage(c,file,'V2');
  verifier('le suivi voit la progression du rendu de ChatGPT sur sa vidéo',suivi.rendu===7 && suivi.progression===.43 && suivi.etape==='claude');
  verifier('aucun faux 100 % pendant la réflexion ou le rendu d’une autre vidéo',avancementDuMontage(c,null,'V2').progression===undefined && avancementDuMontage(c,file,'V1').progression===undefined);
  verifier('la préparation et le rendu d’une autre IA restent distincts',avancementDuMontage({...c,etape:'preparation',progression:.22},file,'V2').progression===.22 && avancementDuMontage({...c,moteur:'claude'},file,'V2').rendu===undefined);
  const porte=outilsServeur({P:{racine}},{creerVideo:()=>({etat:'erreur',erreur:'Mixage interrompu'})});
  const refus=await porte.creer_video({attendre:true}).catch(e=>e.message);
  verifier('si le mixage échoue, creer_video le dit au lieu de renvoyer le dernier succès',refus==='Mixage interrompu');
}
try {
  const P=new Projet(path.join(racine,'Interview')), E=outilsEditoriaux(()=>P), S=outilsPublication(()=>P);
  const vid=path.join(P.racine,'vidéos','livree.mp4');fs.mkdirSync(path.dirname(vid),{recursive:true});
  execFileSync(process.env.DERUSH_FFMPEG || 'ffmpeg',['-v','error','-f','lavfi','-i','color=blue:s=128x72:r=25:d=3','-c:v','libx264',vid]);
  P.d.medias=[{id:'M1',type:'video',nom:'Cuisine',chemin:vid,duree:3,fps:25,largeur:128,hauteur:72}];
  P.appliquer({montage:[{id:'P1',type:'plan',media:'M1',entree:0,sortie:3}]});
  const mots=[{d:0.25,f:0.5,t:'On'},{d:0.5,f:1,t:'part'},{d:1.1,f:1.5,t:'demain.'}];
  ecrireJson(path.join(P.cache,'medias','M1','mots.json'),{mots});
  verifier('Les temps du cache Dérush sont exposés en secondes',phrases(mots)[0].debut===0.25 && chercherDit(mots,'part')[0].fin===1);
  verifier('Les prises proposées citent le rush et la phrase entendue',E.chercher_prises({texte:'on part'}).donnees[0].media==='M1');
  E.ecrire_storyboard({cartes:[{media:'M1',de:1,a:2.5,texte:'Départ'}]});
  verifier('Les cartes conservent leurs bornes après réouverture',outilsEditoriaux(()=>new Projet(P.racine)).lire_storyboard().donnees.cartes[0].a===2.5);
  assert.throws(()=>E.ecrire_storyboard({cartes:[{media:'M1',de:2,a:4}]}));verifier('Un passage trop long laisse le storyboard intact',E.lire_storyboard().donnees.cartes.length===1);
  E.enregistrer_chutier({nom:'Réplique',regle:{texte:'demain'}});verifier('Un chutier retrouve la parole du rush',E.lire_chutiers().donnees[0].medias[0].id==='M1');
  const {echelleDuCadre}=await import('../lib/cadrage.mjs');
  P.d.medias[0].cadrage={echelle:echelleDuCadre([{visages:[[.3,.3,.06,.10,.9]]}])};
  P.d.medias[0].tournage={date:'2026-12-01T23:40:00-03:00'};P.d.medias[0].mesures={defauts:[{id:'souffle',court:'Bruit de fond'}]};
  E.enregistrer_chutier({nom:'Mardi à reprendre',regle:{jour:'mardi',cadrage:'large',son_a_refaire:true}});
  verifier('Jour filmé, taille des visages et mesure du son filtrent la même prise',E.lire_chutiers().donnees[1].medias[0].id==='M1' && echelleDuCadre([{visages:[]}])===null && E.chercher_prises({texte:'part'}).donnees[0].motif.includes('Bruit de fond'));
  E.crediter_media({media:'M1',auteur:'Équipe test',source:'Fichier synthétique',licence:'CC0'});verifier('La feuille de crédits situe chaque extrait',E.lire_credits().donnees[0].fin===3 && !E.lire_credits().donnees[0].a_completer);
  // un chutier se retire seul (sa règle part, pas un rush), et le retirer deux fois se dit en clair
  E.enregistrer_chutier({nom:'À retirer',regle:{texte:'part'}});
  E.supprimer_chutier({nom:'À retirer'});
  assert.throws(()=>E.supprimer_chutier({nom:'À retirer'}),/n’existe plus/);
  verifier('Un chutier retiré part seul, les autres restent',E.lire_chutiers().donnees.map((c)=>c.nom).join(' | ')==='Réplique | Mardi à reprendre' && P.d.medias.length===1);
  // corriger la seule licence d'un rush garde l'auteur et la source déjà notés
  E.crediter_media({media:'M1',licence:'CC BY 4.0'});
  const creditGarde=E.lire_credit_media({media:'M1'}).donnees;
  verifier('Le crédit gardé d’un rush se relit, et corriger sa licence garde l’auteur et la source',
    creditGarde.auteur==='Équipe test' && creditGarde.source==='Fichier synthétique' && creditGarde.licence==='CC BY 4.0');
  const piste=pistePropre([{debut:0,fin:2,texte:'Bonjour Tokyo'}],3);
  E.regler_sous_titres({langue:'fr',repliques:piste,glossaire:[{de:'Tokyo',vers:'Tōkyō'}]});
  verifier('La piste relue nourrit le rendu et son glossaire',motsDePiste(E.lire_pistes_texte().donnees,[])[1].t==='Tōkyō');
  // la piste écrite garde ses temps : le serveur dit quand le film a bougé sous elle, et se tait pour ce qui vient après
  const montageEcrit=structuredClone(P.d.montage), dePiste=()=>E.lire_pistes_texte().donnees.montage_change;
  const justeEcrite=dePiste();
  P.appliquer({montage:[{...montageEcrit[0],entree:0.5}]});
  const coupeAvant=dePiste();
  P.appliquer({montage:[montageEcrit[0],{id:'P8',type:'plan',media:'M1',entree:0,sortie:1}]});
  const ajoutApres=dePiste();
  P.appliquer({montage:montageEcrit});
  verifier('Une piste écrite signale le montage qui a changé sous ses répliques, pas un plan ajouté après elles',
    justeEcrite===false && coupeAvant===true && ajoutApres===false && dePiste()===false);
  assert.throws(()=>E.regler_sous_titres({langue:'fr',repliques:[]}),/aucune réplique/);
  assert.throws(()=>E.regler_sous_titres({langue:'ja'}),/aucune réplique/);
  const pistesGardees=E.lire_pistes_texte().donnees;
  verifier('Une piste sans réplique est refusée : la piste active garde ses répliques, la vidéo ses sous-titres',
    pistesGardees.active==='fr' && pistesGardees.langues.fr.length===1 && !('ja' in pistesGardees.langues) && new Projet(P.racine).d.textes_par_sequence[P.d.sequence].langues.fr.length===1);
  const glossaireSeul=E.regler_sous_titres({glossaire:[{de:'Tokyo',vers:'Tōkyō'},{de:'ramen',vers:'rāmen'},null]}).donnees;
  verifier('Le glossaire se garde seul, sans toucher aux pistes',glossaireSeul.glossaire.length===2 && glossaireSeul.active==='fr' && glossaireSeul.langues.fr.length===1);
  const cles=clesPropres({gain:[{temps:2,valeur:-12},{temps:0,valeur:0}],zoom:[{temps:0,valeur:1},{temps:2,valeur:2}]});
  verifier('Les points sont triés et interpolés dans le même moteur',valeurCle(cles,'gain',1)===-6 && valeurCle(cles,'zoom',1)===1.5);
  const musique = {debut:{image:78}, son:{gain_db:6}, fondu:{quoi:'son',entree:3,sortie:3},
    cles:clesPropres({gain:Array.from({length:34}, (_, i) => ({temps:i*1.6, valeur:i%2 ? 6 : -8, courbe:'douce'}))})};
  const volume = volumeDuRendu(musique,78,1685,30);
  const niveaux = Array.from({length:1685}, (_,i) => volume(i));
  verifier('Une musique amplifiée garde ses fondus et ses crêtes sans dépasser la profondeur de FFmpeg',
    new Set(niveaux).size<=98 && volume(0)===0 && volume(1685)===0 && Math.max(...niveaux)===10**(6/20));
  verifier('Le gain fixe et les points sous 0 dB gardent leur précision, même avec le son en avance',
    volumeDuRendu({son:musique.son},0,600,30)===10**(6/20) &&
    volumeDuRendu({...musique,cles,fondu:null},48,600,30)(60)===10**(-6/20));
  const verrou=E.regler_protection({piste:'montage',debut:0,fin:1}).donnees[0];
  assert.throws(()=>P.appliquer({montage:[]}),/protégé/);verifier('Une retouche protégée est annulée aussi sur disque',P.d.montage.length===1 && new Projet(P.racine).d.montage.length===1);
  E.regler_protection({retirer:verrou.id});
  assert.throws(()=>E.regler_protection({piste:'montage',debut:5,fin:9}),/après la fin de la vidéo/);
  const jusquAuBout=E.regler_protection({piste:'montage',debut:1,fin:9999}).donnees.at(-1);
  P.appliquer({montage:[P.d.montage[0],{id:'P7',type:'plan',media:'M1',entree:0,sortie:1}]});
  verifier('Un passage protégé « jusqu’au bout » s’arrête à la fin de la vidéo : un plan s’ajoute encore après',jusquAuBout.fin===3 && P.d.montage.length===2);
  E.regler_protection({retirer:jusquAuBout.id});P.appliquer({montage:[P.d.montage[0]]});
  // Le blocage d'avant : un titre accroché au second plan, protégé ; rogner le premier plan le déplace avec lui.
  const deuxPlans=[{id:'P1',type:'plan',media:'M1',entree:0,sortie:1.5},{id:'P2',type:'plan',media:'M1',entree:1.5,sortie:3}];
  const titreA=(debut)=>[{id:'I1',modele:'titre',debut,fin:debut+1.5,reglages:{texte:'Tokyo'},ancre:{id:'P2',d:0}}];
  const rogne=[{...deuxPlans[0],sortie:1},deuxPlans[1]];
  P.appliquer({montage:deuxPlans,indications:titreA(1.5),compteurs:{P:2,I:1}});
  const garde=E.regler_protection({piste:'indications',debut:1.5,fin:3}).donnees[0], donnees=P.d, rush=P.d.medias[0];
  let refus=null;
  try{P.appliquer({montage:rogne,indications:titreA(1),compteurs:{P:5,I:1},medias:[{id:'M1',nom:'Renommé'}]});}catch(e){refus=e;}
  verifier('Un titre protégé refuse la retouche en amont par une phrase claire, qui nomme la piste et le passage',
    refus?.protection?.id===garde.id && /^Passage protégé \(Titres et effets, de 1\.5 à 3 s\)/.test(refus.message) && /onglet Protections/.test(refus.message));
  verifier('Le refus rend le projet tel qu’il était, dans le même objet, sans faire reculer ses compteurs',
    P.d===donnees && P.d.medias[0]===rush && rush.nom==='Cuisine' && P.d.montage[0].sortie===1.5 && P.d.indications[0].debut===1.5
    && P.d.compteurs.P===5 && new Projet(P.racine).d.montage[0].sortie===1.5);
  P.appliquer({montage:[{...deuxPlans[0],titre:'Ouverture'},deuxPlans[1]]});
  verifier('Après un refus, une retouche qui laisse le passage tranquille s’enregistre toujours',new Projet(P.racine).d.montage[0].titre==='Ouverture');
  E.regler_protection({retirer:garde.id});P.appliquer({montage:rogne,indications:titreA(1)});
  verifier('La protection retirée, la même retouche passe',new Projet(P.racine).d.indications[0].debut===1 && P.d.protections.length===0);
  P.appliquer({montage:[{id:'P1',type:'plan',media:'M1',entree:0,sortie:3}],indications:[]});
  const {revision}=S.lister_livraisons().donnees.videos[0], cible={video:'livree.mp4',revision};
  await assert.rejects(S.soumettre_montage_en_revue(),/Aucun monteur/);
  const {copierCandidatDeRevue}=await import('../lib/livraison.mjs');
  const sortieMonteur=path.join(P.racine,'atelier','rendu','final.mp4');
  fs.mkdirSync(path.dirname(sortieMonteur),{recursive:true});fs.copyFileSync(vid,sortieMonteur);
  const [une,deux]=await Promise.all([1,2].map(()=>copierCandidatDeRevue(P,()=>sortieMonteur)));
  verifier('Deux demandes simultanées figent une seule copie complète du montage à noter',
    une.revision===deux.revision && fs.readFileSync(path.join(P.racine,'vidéos',une.video)).equals(fs.readFileSync(vid)));
  fs.utimesSync(sortieMonteur,new Date(),new Date(Date.now()+3000));
  const remontee=await copierCandidatDeRevue(P,()=>sortieMonteur);
  verifier('Une seconde version du monteur garde la première disponible à la comparaison',remontee.video!==une.video && S.lister_livraisons().donnees.videos.length===3);
  const meta=dossierPublication(P,cible.video), st=fs.statSync(vid);
  ecrireJson(path.join(meta,'viralite.json'),{taille:st.size,modifie_ms:Math.round(st.mtimeMs),change_ms:st.ctimeMs,score:81,axes:[],priorites:[],cree_le:new Date().toISOString()});
  verifier('La note lue par MCP est celle du MP4 choisi',S.lire_analyse_reseaux(cible).donnees.resultat.score===81);
  const c=E.commenter_livraison({...cible,texte:'Raccourcir',temps:1.25}).donnees;
  ecrireJson(path.join(P.racine,'vidéos','livree.json'),{revision,passages:[{plan:'P1',debut:0,fin:3,media:'M1',source:0,vitesse:1}],defauts:[{temps:1.25,type:'sous_interface',texte:'Tokyo',detail:'Titre masqué'}]});
  const correction=E.lire_controle_livraison(cible).donnees.defauts[0].montage;
  verifier('Le défaut du MP4 retrouve le plan encore au même temps source',correction.id==='P1' && correction.temps===1.25);
  E.resoudre_commentaire({...cible,id:c.id,resolu:true});verifier('Le retour conserve version, image et résolution',E.lire_commentaires(cible).donnees[0].resolu);
  E.importer_retention({...cible,duree:3,points:[{temps:0,pourcent:100},{temps:2,pourcent:80}]});
  verifier('La variation provient des points mesurés',E.lire_retention(cible).donnees.points[1].variation===-20);
  verifier('La chute mesurée porte son rush et son instant',E.lire_retention(cible).donnees.points[1].source.temps_source===2);
  // La révision d'une livraison ne change que si le MP4 change. D'abord ce qu'une version précédente de Dérush a
  // enregistré : retours, courbe, carte et contrôle relancé sont rangés sous l'ancienne empreinte.
  const {fichierLivre,ancienneRevision}=await import('../lib/livraison.mjs');
  const ancienne=ancienneRevision(P,cible.video), carnet=path.join(P.cache,'atelier-editorial.json'), carte=path.join(P.racine,'vidéos','livree.json');
  const controle=(rev)=>path.join(P.cache,'revue',rev+'.json'), lu=(f)=>JSON.parse(fs.readFileSync(f,'utf8'));
  const enregistre=lu(carnet);
  enregistre.commentaires.forEach((x)=>{x.revision=ancienne;});
  enregistre.retention={[ancienne]:{...enregistre.retention[revision],revision:ancienne}};
  ecrireJson(carnet,enregistre);ecrireJson(carte,{...lu(carte),revision:ancienne});
  ecrireJson(controle(ancienne),{lecture:{ok:true,raison:null,images:3},defauts:[]});
  verifier('Les retours, la courbe, la carte et le contrôle rangés sous l’ancienne empreinte sont repris pour le même MP4',
    ancienne!==revision && E.lire_commentaires(cible).donnees[0]?.texte==='Raccourcir' && E.lire_retention(cible).donnees.points[1].source.temps_source===2
    && E.lire_controle_livraison(cible).donnees.lecture.images===3 && E.lire_passages_livres(cible).donnees.passages.length===1);
  verifier('La reprise range tout sous la révision stable, sur le disque',
    !fs.readFileSync(carnet,'utf8').includes(ancienne) && lu(carte).revision===revision && fs.existsSync(controle(revision)) && !fs.existsSync(controle(ancienne)));
  fs.rmSync(path.dirname(controle(revision)),{recursive:true});
  fs.chmodSync(vid,0o444);fs.chmodSync(vid,0o666); // un attribut touché (sauvegarde, synchronisation) : le contenu est le même
  verifier('Un attribut touché sur le MP4 change l’ancienne empreinte, pas la révision : les retours et la note restent',
    ancienneRevision(P,cible.video)!==ancienne && fichierLivre(P,cible.video)===revision && E.lire_commentaires(cible).donnees.length===1
    && etatAnalyse(P,cible.video).etat==='fini' && notesVideos(P)[cible.video].score===81);
  const deplace=path.join(racine,'Projet déplacé'), film=path.join(deplace+' avant','vidéos','film.mp4');
  fs.mkdirSync(path.dirname(film),{recursive:true});fs.writeFileSync(film,'film');
  const avantDeplacement=fichierLivre({racine:deplace+' avant'},'film.mp4');
  renommer(deplace+' avant',deplace);
  verifier('Le dossier du projet renommé, la livraison garde sa révision',fichierLivre({racine:deplace},'film.mp4')===avantDeplacement);
  const {pointsDuTableau,lireTableau}=await import('../public/atelier-livraisons.js');
  verifier('Un tableau Studio accepte les relectures supérieures à 100 %',pointsDuTableau('elapsedVideoTimeRatio,audienceWatchRatio\n0.5,1.22\n1,0.8',3)[0].pourcent===122);
  const tableur=lireTableau('"temps","retention"\n"1,5","45,2"\n"1 000","38 %"\n"Total",""',2000);
  verifier('Un CSV de tableur français garde ses décimales et ses milliers ; la ligne « Total » est écartée et comptée',
    JSON.stringify(tableur.points)==='[{"temps":1.5,"pourcent":45.2},{"temps":1000,"pourcent":38}]' && tableur.ignorees===1);
  assert.throws(()=>lireTableau('temps;retention\n1;50\nTotal;',10),/au moins deux lignes de mesures/);
  verifier('Un tableau réduit à une seule mesure est refusé en clair',true);
  const {autoriserRetention,mesurerRetentionYoutube}=await import('../lib/retention-youtube.mjs');
  const params={...cible,identifiant:'abcdefghijk',debut:'2026-01-02',fin:'2026-01-12',duree:3};
  await assert.rejects(mesurerRetentionYoutube(P,params),/Autorise/);
  autoriserRetention(P,{...params,jeton:'jeton-fictif-uniquement-pour-ce-banc'});
  const inspecter=async(u,o)=>{assert.equal(u.origin,'https://youtubeanalytics.googleapis.com');assert.equal(u.searchParams.get('filters'),'video==abcdefghijk');assert.ok(o.headers.Authorization);return {ok:true,json:async()=>({rows:[[.5,1.22],[1,.8]]})};};
  verifier('Le connecteur Analytics lit la vidéo autorisée sur la chaîne du compte', (await mesurerRetentionYoutube(P,params,inspecter)).points[1].temps===3);
  const collecte=E.associer_collecte({dossier:'Mon Drive/Test',lien:'https://drive.google.com/drive/folders/exemple-dossier'}).donnees;
  assert.throws(()=>E.associer_collecte({dossier:'Mon Drive/Test',lien:'https://example.com/drive/folders/test'}));
  E.noter_prise_collecte({id:collecte.id,nom:'Prise 2',texte:'Son témoin propre'});verifier('La note du téléphone est liée à une seule collecte',E.lire_collecte().donnees.notes[0].nom==='Prise 2');
  E.associer_collecte({retirer:true});assert.throws(()=>E.noter_prise_collecte({id:collecte.id,nom:'Prise 2',texte:'Retard'}));
  const {gestesMulticam}=await import('../public/multicam.js');
  const angles=[{media:'M1',decalage:0},{media:'M2',decalage:.5}], multi={maitre:'M1',duree:3,angles,coupes:[{temps:0,media:'M1'},{temps:1,media:'M2'}]};
  const projetsDeux={sortie:P.d.sortie,medias:[...P.d.medias,{...P.d.medias[0],id:'M2'}]};
  const lot=gestesMulticam(projetsDeux,multi,7);
  verifier('Les caméras restent éditables et partagent une seule piste témoin',lot[1].arguments.entree===.5 && lot[0].arguments.son===false && lot[2].arguments.son_seul && lot[2].arguments.debut===7);
  assert.throws(()=>gestesMulticam(projetsDeux,{...multi,coupes:[{temps:0,media:'M2'}]},0));
  const {sequence,surGrille}=await import('../lib/commun.mjs');
  // La pose d'un plan, comme passage() et ajouter_plan (public/porte.js) : des images entières du rush.
  const poserPlan=(m,a)=>{const fin=Math.floor(m.duree*m.fps+1e-6)/m.fps, entree=surGrille(Math.min(Math.max(a.entree,0),fin),m.fps);
    return {type:'plan',media:m.id,entree,sortie:Math.min(fin,surGrille(entree+a.duree,m.fps)),...(a.vitesse!==1?{vitesse:a.vitesse}:{})};};
  // L'écart le plus grand, en images du film, entre l'instant du son maître où un plan commence et l'instant de son rush qu'il montre.
  const pireEcart=(projet,demande)=>{
    const gestes=gestesMulticam(projet,demande,0), reglage=new Map(demande.angles.map((a)=>[a.media,a]));
    const monte=sequence({sortie:projet.sortie,montage:gestes.slice(0,-1).map((g)=>poserPlan(projet.medias.find((m)=>m.id===g.arguments.media),g.arguments))});
    const ecarts=monte.segs.map((s)=>{const a=reglage.get(s.it.media), taux=1+(a.derive_ms_min ?? 0)/60000;return Math.abs((s.debut-(a.decalage ?? 0))*taux-s.it.entree)*monte.fps;});
    return {pire:Math.max(...ecarts),plans:monte.segs.length,image:monte.duree,son:gestes.at(-1).arguments.duree};
  };
  const cameras=(fps,duree)=>['M1','M2'].map((id)=>({id,type:'video',nom:id,duree,fps}));
  const alterner=(nombre,pas)=>Array.from({length:nombre},(_,i)=>({temps:i*pas,media:i%2?'M2':'M1'}));
  // 49 coupes posées pendant la lecture, une sur deux entre deux images du film : avant, chaque plan arrondi seul ajoutait son demi-écart
  const droit=pireEcart({sortie:{fps:25},medias:cameras(25,40)},{maitre:'M1',duree:36.5,angles:[{media:'M1'},{media:'M2'}],coupes:alterner(49,.74)});
  verifier('Quarante-neuf changements de caméra : chaque plan montre l’instant du son maître où il commence, sans dérive',droit.plans===49 && droit.pire<=.5 && droit.image===droit.son);
  // une longue prise, des rushes à 29,97 i/s dans un film à 30, une caméra décalée dont l'horloge avance de 12 ms par minute
  const decale=pireEcart({sortie:{fps:30},medias:cameras(30000/1001,110)},{maitre:'M1',duree:106,angles:[{media:'M1'},{media:'M2',decalage:.31,derive_ms_min:12}],coupes:alterner(200,.53)});
  verifier('Deux cents changements, des rushes à 29,97 i/s et une horloge qui dérive : l’écart reste sous une image',decale.plans===200 && decale.pire<=.6 && decale.image===decale.son);
  const {lierChapitre,deroulerChapitres,reporterCorrection,reprendrePlansVariante,repereDePiste}=await import('../lib/chapitres.mjs');
  const {ajouterSequence,activerSequence,supprimerSequence,donneesSequence}=await import('../lib/sequences.mjs');
  const variante=ajouterSequence(P,{nom:'Autre intro',copier:true,ouvrir:false});
  verifier('Un agent découvre les rangs de la variante et retrouve la compétence de pilotage',
    E.lister_sequences({avec_plans:true}).donnees.find(s=>s.id===variante.id).passages[0].rang===1
    && (await E.lire_competences({recherche:'derush-piloter'})).donnees.some(s=>s.nom==='derush-piloter'));
  P.d.montage[0].titre='Titre corrigé';P.sauver();reporterCorrection(P,{sequence:variante.id,plan:'P1',champ:'titre'});
  verifier('Seul le champ demandé rejoint la variante',variante.montage[0].titre==='Titre corrigé');
  variante.montage[0].titre='Choix client';assert.throws(()=>reporterCorrection(P,{sequence:variante.id,plan:'P1',champ:'titre'}),/variante/);
  const essaiVar=new Projet(path.join(racine,'Deux intros'));
  essaiVar.d.medias=P.d.medias;essaiVar.d.compteurs.P=2;
  essaiVar.d.montage=[{id:'P1',type:'plan',media:'M1',entree:0,sortie:2},{id:'P2',type:'plan',media:'M1',entree:1,sortie:3}];
  const intro=ajouterSequence(essaiVar,{nom:'Autre ouverture',copier:true,ouvrir:false});intro.montage[0].entree=1;
  essaiVar.d.marqueurs=[{id:'K1',t:3}];essaiVar.d.textes_par_sequence={[essaiVar.d.sequence]:{langues:{fr:[{debut:3,fin:3.5,texte:'Suite'}]}}};
  // la piste écrite porte le repère du montage pour lequel elle a été écrite
  const pisteVar=essaiVar.d.textes_par_sequence[essaiVar.d.sequence];pisteVar.active='fr';pisteVar.reperes={fr:repereDePiste(essaiVar.d,pisteVar.langues.fr)};
  const argsIntro={sequence:intro.id,de_source:1,a_source:1,de_cible:1,a_cible:1}, apercu=reprendrePlansVariante(essaiVar,argsIntro);
  verifier('Reprendre une intro donne sa nouvelle durée et conserve les deux versions jusqu’au choix',apercu.duree_apres===3 && essaiVar.d.montage[0].entree===0);
  const finDuFilm=structuredClone(essaiVar.d.montage[1]);reprendrePlansVariante(essaiVar,{...argsIntro,revision:apercu.revision});
  assert.throws(()=>reprendrePlansVariante(essaiVar,{...argsIntro,revision:apercu.revision}),/changé/);
  verifier('L’intro choisie recale le sous-titre et le repère du plan suivant et conserve sa coupe',
    essaiVar.d.montage[0].entree===1 && essaiVar.d.marqueurs[0].t===2 && essaiVar.d.textes_par_sequence[essaiVar.d.sequence].langues.fr[0].debut===2 && JSON.stringify(essaiVar.d.montage[1])===JSON.stringify(finDuFilm));
  const pisteRecalee=essaiVar.d.textes_par_sequence[essaiVar.d.sequence];
  verifier('… et la piste recalée repart du nouveau montage : elle n’est pas signalée comme dépassée',
    pisteRecalee.reperes.fr!==pisteVar.reperes.fr && outilsEditoriaux(()=>essaiVar).lire_pistes_texte().donnees.montage_change===false);
  const premiere=P.d.sequence,maitre=ajouterSequence(P,{nom:'Film par chapitres'});
  lierChapitre(P,premiere);
  verifier('Le chapitre se développe en vrais plans pour le rendu',deroulerChapitres(P.d).montage[0].media==='M1');
  assert.throws(()=>supprimerSequence(P,premiere),/chapitre/);
  activerSequence(P,premiere);assert.throws(()=>lierChapitre(P,maitre.id),/boucle/);P.d.montage[0].sortie=2;P.sauver();
  activerSequence(P,maitre.id);verifier('La durée du film suit les corrections du chapitre',P.d.montage[0].duree===2 && deroulerChapitres(P.d).montage[0].sortie===2);
  // le copier-coller d'une vidéo à l'autre : le bloc « chapitre » du film, collé dans la vidéo qu'il montre
  const blocDuFilm=structuredClone(P.d.montage[0]);
  activerSequence(P,premiere);
  const colle=P.appliquer({sequence:premiere,montage:[...P.d.montage,{...blocDuFilm,id:'B77'}],compteurs:{B:77}});
  verifier('Un chapitre collé dans sa propre vidéo perd son lien : la vidéo et le film qui l’utilise se rendent toujours',
    JSON.stringify(colle.chapitres_delies)==='["B77"]' && P.d.montage.at(-1).id==='B77' && !P.d.montage.at(-1).sequence_liee
    && deroulerChapitres(P.d).montage.length===2 && deroulerChapitres(donneesSequence(P,maitre.id)).montage[0].media==='M1');
  verifier('Un enregistrement sans chapitre refusé ne signale rien',!('chapitres_delies' in P.appliquer({sequence:premiere,montage:P.d.montage.slice(0,-1)})) && P.d.montage.length===1);
  // un projet déjà abîmé par ce collage (l'ancienne version l'enregistrait) : à la relecture, seul le lien en boucle part
  const abime=new Projet(path.join(racine,'Boucle')), casePour=(id,lien)=>({id,type:'bloc',genre:'autre',duree:1,titre:'Intro',consigne:'',references:'',sequence_liee:lien});
  abime.d.medias=P.d.medias;abime.d.compteurs.P=2;abime.d.compteurs.B=2;
  const enBoucle=ajouterSequence(abime,{nom:'Intro',ouvrir:false});
  enBoucle.montage=[{id:'P2',type:'plan',media:'M1',entree:1,sortie:2},casePour('B1',enBoucle.id)];
  abime.d.montage=[{id:'P1',type:'plan',media:'M1',entree:0,sortie:1},casePour('B2',enBoucle.id)];
  abime.sauver();
  assert.throws(()=>deroulerChapitres(abime.d),/boucle/);
  const repare=new Projet(abime.racine);
  verifier('Un projet abîmé par ce collage se répare à la relecture : la boucle part, le chapitre du film reste',
    !repare.d.sequences.find((s)=>s.id===enBoucle.id).montage[1].sequence_liee && repare.d.montage[1].sequence_liee===enBoucle.id && deroulerChapitres(repare.d).montage.length===3);
  // un chapitre à 25 i/s dans un film à 30 i/s : dix plans de 26 images font 310 images du film, pas 312
  const cadences=new Projet(path.join(racine,'Cadences'));
  cadences.d.medias=[{...P.d.medias[0],duree:60}];cadences.d.sortie.fps=25;cadences.d.compteurs.P=10;
  cadences.d.montage=Array.from({length:10},(_,i)=>({id:'P'+(i+1),type:'plan',media:'M1',entree:i*2,sortie:i*2+1.04}));
  const chapitreLent=cadences.d.sequence;
  ajouterSequence(cadences,{nom:'Film à 30 i/s'});cadences.d.sortie.fps=30;lierChapitre(cadences,chapitreLent);
  verifier('Un chapitre à 25 i/s dans un film à 30 i/s dure dans la timeline ce que le rendu déroule',
    sequence(cadences.d).images===310 && sequence(deroulerChapitres(cadences.d)).images===310);
  const {PYTHON,RACINE_APP}=await import('../lib/moteurs.mjs'), {trouver}=await import('../lib/plateforme.mjs');
  const lecteurNle=fs.existsSync(PYTHON)?PYTHON:trouver('python')??trouver('python3');
  for(const format of ['xml','edl','otio']){
    const r=(await E.exporter_timeline({format})).donnees, chemin=path.join(P.racine,r.fichier);
    const remise=JSON.parse(fs.readFileSync(path.join(P.racine,r.rapport),'utf8'));
    const {stdout}=await lancer(lecteurNle,['-B','-E','-s','-m','nle_bridge.cli','import',chemin,'--fps',String(P.d.sortie.fps),'--json'],{cwd:path.join(RACINE_APP,'competences','nle-bridge-skill','src')});
    const relu=JSON.parse(stdout), plans=relu.tracks.filter(t=>t.kind==='video').flatMap(t=>t.items);
    verifier('Transfert '+format+' relu avec la coupe à la bonne image',plans.length===1 && plans[0].record_in===0 && plans[0].record_out===2*P.d.sortie.fps && plans[0].source_in===0);
    verifier('Transfert '+format+' avec la réplique corrigée et ses crédits',remise.credits[0].auteur==='Équipe test' && fs.readFileSync(path.join(path.dirname(chemin),remise.sous_titres[0]),'utf8').includes('Tōkyō'));
  }
  // un plan accéléré : la timeline d'échange le pose à vitesse normale, la remise doit le dire en nommant le plan
  P.d.montage.push({id:'P8',type:'plan',media:'M1',entree:1,sortie:3,vitesse:2});P.sauver();
  const accelere=(await E.exporter_timeline({format:'xml'})).donnees, sansVitesse=accelere.a_reprendre.filter((l)=>l.includes('vitesse'));
  verifier('La vitesse d’un plan, perdue par la timeline d’échange, est dite avec le plan et le passage du rush',
    sansVitesse.length===1 && sansVitesse[0].startsWith('P8 : accéléré ×2 dans Dérush (de 1 s à 3 s dans le rush)')
    && JSON.parse(fs.readFileSync(path.join(P.racine,accelere.rapport),'utf8')).a_reprendre.includes(sansVitesse[0])
    && !fs.readdirSync(path.join(P.racine,'exports')).some((f)=>f.startsWith('.transfert-')));
  P.d.montage.pop();P.sauver();
  const changement=Date.now()/1000+5;fs.utimesSync(vid,changement,changement);
  verifier('Un MP4 remplacé à taille égale invalide la note',etatAnalyse(P,cible.video).etat==='rien');
  assert.throws(()=>E.lire_commentaires(cible),/changé/);verifier('Les retours de l’ancienne vidéo restent attachés à leur révision',E.lire_commentaires({video:cible.video,revision:S.lister_livraisons().donnees.videos.find(v=>v.nom===cible.video).revision}).donnees.length===0);
  const a=[{plan:'P1',media:'M1',debut:0,fin:5,source:0,vitesse:1}], b=[{plan:'P2',media:'M1',debut:0,fin:3,source:2,vitesse:1}];
  verifier('Après une coupe les deux lectures retrouvent le même instant source',instantCommun(a,b,3)===1 && instantCommun(a,b,1)===null);
  verifier('Le catalogue et le guide sont consultables sans projet',chercherOutils({recherche:'réseaux'}).length>0 && ressourcePorte('resources/read',{uri:'derush://guide'}).contents[0].text.includes('lister_livraisons'));
  const profils=profilsConnecteurs(), openbot=JSON.parse(profils.find((r)=>r.nom==='OpenBot').texte);
  verifier('OpenBot et Hermes disposent chacun de la configuration de ce poste',openbot.transport==='stdio' && openbot.command && openbot.env.find(v=>v.key==='DERUSH_SUPPORT')?.value===process.env.DERUSH_SUPPORT && profils.find((r)=>r.nom==='Hermes Agent').texte.startsWith('mcp_servers:'));
  const boite=ouvrirGestesGemini(racine,async(nom)=>({content:[{type:'text',text:nom}]}));
  try {const commande=path.join(racine,'gestes-derush.mjs'),opts={cwd:racine,env:{...process.env,...boite.env}};
    verifier('Gemini reçoit la réponse depuis sa boîte',JSON.parse((await lancer(process.execPath,[commande,'lire_projet'],opts)).stdout).content[0].text==='lire_projet');
    await assert.rejects(lancer(process.execPath,[commande,'ouvrir_projet'],opts));
    verifier('Le catalogue de la boîte ne propose pas de changer de projet',!JSON.parse((await lancer(process.execPath,[commande,'catalogue'],opts)).stdout).outils.some((x)=>x.name==='ouvrir_projet'));
  } finally {boite.fermer();}
  // une demande que le système ne laisse pas retirer tout de suite (un antivirus) : son geste n'est joué qu'une fois
  const joues=[], tenue=ouvrirGestesGemini(racine,async(nom)=>{joues.push(nom);return {content:[{type:'text',text:nom}]};});
  const retirer=fs.promises.rm; let refusRestants=2;
  fs.promises.rm=async(f,o)=>{if(/demande-/.test(String(f)) && refusRestants-->0)throw Object.assign(new Error('EPERM'),{code:'EPERM'});return retirer(f,o);};
  try {
    const reponse=JSON.parse((await lancer(process.execPath,[path.join(racine,'gestes-derush.mjs'),'lire_projet'],{cwd:racine,env:{...process.env,...tenue.env}})).stdout);
    await new Promise((ok)=>setTimeout(ok,500));
    verifier('Un geste dont la demande reste un instant dans la boîte de Gemini n’est joué qu’une fois',
      reponse.content[0].text==='lire_projet' && joues.length===1 && refusRestants<=0 && !fs.readdirSync(tenue.env.DERUSH_GESTES_DOSSIER).some((x)=>x.startsWith('demande-')));
  } finally {fs.promises.rm=retirer;tenue.fermer();}
  if(process.env.DERUSH_ESSAI_INTERVIEW) {
    const {sourceDemonstration,preparerDemonstration}=await import('../lib/demonstration.mjs');
    const {DOSSIER_SUPPORT}=await import('../lib/moteurs.mjs');
    const cache=path.join(DOSSIER_SUPPORT,'demonstration','interview.webm');fs.mkdirSync(path.dirname(cache),{recursive:true});fs.copyFileSync(process.env.DERUSH_ESSAI_INTERVIEW,cache);
    const projetExemple=new Projet(path.join(racine,'Démonstration'));
    const {FileDAttente}=await import('../lib/outils.mjs'),file=new FileDAttente();
    const resultat=await preparerDemonstration(projetExemple,await sourceDemonstration(),file);
    await file.vide();
    verifier('Deux rushes réels et une livraison de douze secondes ouvrent sans compte',resultat.medias.length===2 && fs.statSync(path.join(projetExemple.racine,'vidéos',resultat.video)).size>50000);
    const a=projetExemple.d.medias[0], b=path.join(projetExemple.racine,'rushes','seconde-camera.mp4');
    execFileSync(process.env.DERUSH_FFMPEG||'ffmpeg',['-v','error','-ss','1','-i',a.chemin,'-t','8','-c:v','libx264','-c:a','aac',b]);
    projetExemple.d.medias.push({...a,id:'M3',nom:'Autre angle',chemin:b,duree:8});
    const t=outilsEditoriaux(()=>projetExemple);
    const synchro=(await t.synchroniser_cameras({medias:[a.id,'M3']})).donnees[1];
    verifier('FFmpeg et le moteur acoustique retrouvent le décalage d’une seconde sur la vraie interview',synchro.fiable && Math.abs(synchro.decalage-1)<.05);
    ecrireJson(path.join(projetExemple.cache,'medias',a.id,'mots.json'),{mots:[{t:'First.',d:1,f:2.5},{t:'Second.',d:4,f:6}]});
    await t.distinguer_intervenants({media:a.id,nombre:2});
    t.nommer_intervenant({media:a.id,de:1,a:2.5,nom:'Intervenant principal'});
    await t.distinguer_intervenants({media:a.id,nombre:2});
    verifier('Une attribution humaine survit à la seconde analyse acoustique',t.lire_intervenants({media:a.id,nom:'Intervenant principal'}).donnees.length===1);
    if(process.env.DERUSH_ESSAI_MOTEUR_RENDU){
      const {creerVideo,dossierMoteurRendu,etatRendu}=await import('../lib/rendu.mjs');
      const moteur=dossierMoteurRendu();fs.mkdirSync(path.dirname(moteur),{recursive:true});
      const {lier}=await import('../lib/plateforme.mjs');assert.ok(lier(process.env.DERUSH_ESSAI_MOTEUR_RENDU,moteur));assert.ok(etatRendu().ok);
      try{
        const d=structuredClone(projetExemple.d);d.sortie={preset:'horizontal',largeur:320,hauteur:180,fps:24};
        d.montage[0].cles={zoom:[{temps:0,valeur:1},{temps:2,valeur:1.2}],gain:[{temps:0,valeur:-4},{temps:2,valeur:0}]};
        d.textes_par_sequence={[d.sequence]:{active:'fr',langues:{fr:[{debut:0,fin:2,texte:'Entretien de démonstration'}]},glossaire:[]}};
        const reel=await creerVideo(projetExemple,{donnees:d,passage:{de:0,a:2},lufs:null,suffixe:'-essai'});
        const carte=t.lire_passages_livres({video:reel.nom,revision:reel.revision}).donnees;
        verifier('Remotion rend le passage avec les images clés, la piste de sous-titres et la carte source',Math.abs(reel.duree-2)<.15 && carte.passages[0].source===1 && reel.largeur===320);
      }finally{fs.unlinkSync(moteur);}
    }
  }
  console.log(n+' vérifications réussies.');
} finally {fs.rmSync(racine,{recursive:true,force:true});}
