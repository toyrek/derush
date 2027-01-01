// Une variante est une vraie vidéo du projet, indépendante et modifiable.
// Un MP4 livré est copié dans les rushes pour survivre à un nouvel export.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {CADENCES, formatProche, nouvelId, sequence, surGrille} from './commun.mjs';
import {sonder} from './medias.mjs';
import {voixClaire} from './son.mjs';
import {FFMPEG, lancer} from './outils.mjs';
import {verifierPlace} from './disque.mjs';
import {nouvelleVideoPreparee} from './sequences.mjs';
import {dossierRendu, ajouterPrise, retirerRendu} from './pose-plateau.mjs';
import {verifierReference} from './reels-essai.mjs';
import {ANGLES_REELS} from './reels-instagram.mjs';

const texte = (s, n) => typeof s === 'string' ? s.replace(/\s+/g,' ').trim().slice(0,n) : '';

async function preparerSource(P, a, verifier) {
  const source = path.join(P.racine, 'vidéos', a.video);
  const info = await sonder(source);
  verifier();
  if (info.type !== 'video' || !info.largeur || !info.hauteur || !(info.duree > 0) || info.duree > 180)
    throw Error('Choisis un Reel de trois minutes au plus. Pour un film, prépare d’abord un extrait.');
  const fps = CADENCES.find(c => Math.abs(c - info.fps) < .6) ?? 30;
  const passages = a.passages ?? [{de:0, a:info.duree}];
  if (!Array.isArray(passages) || !passages.length || passages.length > 32) throw Error('Choisis de 1 à 32 passages de la vidéo.');
  const coupes = passages.map(x => {
    if (!Number.isFinite(x?.de) || !Number.isFinite(x?.a) || x.de < 0 || x.a > info.duree + .01 || x.de >= x.a)
      throw Error('Vérifie le début et la fin de chaque passage.');
    const entree = surGrille(x.de, info.fps || fps), sortie = Math.min(info.duree, surGrille(x.a, info.fps || fps));
    if (sortie - entree < 1 / fps - .0001) throw Error('Un passage est trop court pour contenir une image.');
    return {entree, sortie};
  });
  if (a.voix_claire && !info.audio) throw Error('Ce MP4 n’a pas de son à traiter.');
  const place = verifierPlace(P.racine, {mini:info.taille + 64 * 1024 * 1024, aussi:[]});
  if (!place.ok) throw Error(place.texte);
  const n = Math.min(20, Math.ceil(info.duree)), h = 96, l = Math.max(2, 2 * Math.round(h * info.largeur / info.hauteur / 2));
  if (l > 1024) throw Error('Ce format ne convient pas à un Reel.');
  const {out:dessin} = await lancer(FFMPEG, ['-v','error','-i',source,'-an','-vf',
    'fps='+n+'/'+info.duree+',scale='+l+':'+h+',tile='+n+'x1','-frames:v','1','-q:v','4','-c:v','mjpeg','-f','image2pipe','pipe:1'], {dureeMax:90000});
  verifier();
  if (!dessin.length) throw Error('Impossible de préparer les vignettes du Reel.');
  return {source, info, fps, coupes, dessin, nom:'Reel.mp4', vignettes:{n,pas:info.duree/n,l,h}};
}

function poserSource(P, v, x, crees, nom) {
  const racine = fs.realpathSync(P.racine);
  const medias = dossierRendu(dossierRendu(racine,'.derush',crees),'medias',crees);
  const rushes = dossierRendu(dossierRendu(racine,'rushes',crees),'Reel-'+randomUUID(),crees,true);
  const m = ajouterPrise(P,x,rushes,medias,crees);
  // Le nom sur disque reste court. Dans les médias, distingue les différentes
  // prises du même MP4 par le nom de la version qui les a créées.
  m.nom=nom+' · '+path.basename(x.source);
  if (x.clair) {
    // Même piste alternative que dans le menu Son. L'original reste disponible
    // sur chacun des plans, y compris si on les déplace après la copie.
    const f = path.join(medias,m.id,'clair.flac');
    fs.copyFileSync(x.clair.sortie,f,fs.constants.COPYFILE_EXCL);
    crees.push({f,st:fs.lstatSync(f)});
    const {force, moteur, decalage_ms, fait, apres} = x.clair;
    m.clair = {force,moteur,decalage_ms,fait,lufs:apres?.lufs??null,echo:false,cree_le:new Date().toISOString()};
  }
  v.sortie = P.nettoyerSortie({preset:formatProche(m.largeur,m.hauteur), fps:x.fps, auto:false});
  v.montage = x.coupes.map(({entree,sortie}) => P.nettoyerItem({id:nouvelId(P.d,'P'),type:'plan',
    media:m.id, entree, sortie, titre:path.basename(x.source), sans_sous_titres:true,
    son:{actif:true,version:x.clair?'clair':'original'}}));
  if (v.montage.some(it => !it)) throw Error('Un passage ne se lit plus.');
}

function poserTitre(P, v, t, debut, fin, conclusion=false) {
  // Sur une timeline, ne pas empiler deux textes au même endroit. On garde le
  // style, l’ancrage et les temps du titre que la personne a déjà placé.
  const titres=v.indications.filter(i=>i.modele==='titre' && i.fin>debut && i.debut<fin);
  // Un titre qui arrive après une courte respiration (par exemple à 0,5 s)
  // ouvre déjà le Reel. Ne pas glisser un second texte dans ces quelques images.
  const placeMinimale=.75;
  const bord=titres.filter(i=>conclusion ? i.fin>fin-placeMinimale && i.debut>=placeMinimale : i.debut<placeMinimale);
  if(bord.length>1)throw Error('Plusieurs titres occupent ce passage. Choisis le texte à modifier dans la timeline.');
  if(bord.length){
    const bloc=bord[0];
    if(bloc.reglages?.texte===t)throw Error('Ce texte est déjà présent. Choisis une autre formulation.');
    bloc.reglages={...bloc.reglages,texte:t};
    return;
  }
  if(titres.length){
    if(conclusion)debut=Math.max(debut,...titres.map(i=>i.fin));
    else fin=Math.min(fin,...titres.map(i=>i.debut));
    if(fin-debut<placeMinimale)throw Error('Un titre occupe déjà ce passage. Dégage une place pour le texte dans la timeline.');
  }
  v.indications.push(P.nettoyerIndication({id:nouvelId(P.d,'I'), modele:'titre', debut, fin,
    reglages:{texte:t, position:'haut', animation:'glisse', fond:'cartouche'}}));
}

// Une musique sur une piste séparée peut changer. Le mixage d'un MP4 reste entier.
// Une autre ambiance n'est jamais ajoutée par-dessus une musique déjà mixée.
function changerSon(P, v, a, duree) {
  if (a.video) throw Error('Pour changer la musique, ouvre le montage avec ses pistes séparées dans Impact.');
  const i = P.d.superpositions.findIndex(s => s.id === a.piste);
  const piste = v.superpositions[i];
  if (!piste || piste.voix_off || P.media(piste.media)?.type !== 'audio' || P.media(piste.media)?.voix_invitee || !piste.son?.actif)
    throw Error('Choisis une piste de musique séparée, active, sans voix off.');
  if (a.musique == null) { piste.son.actif = false; return; }
  const m = P.media(a.musique);
  if (!m || m.type !== 'audio' || m.voix_invitee || m.id === piste.media) throw Error('Choisis une autre musique autorisée du projet.');
  const longueur = Math.min(piste.sortie-piste.entree, duree-piste.debut);
  if (!(longueur > 0) || m.duree < longueur) throw Error('La nouvelle musique doit couvrir la plage choisie.');
  v.superpositions[i] = P.nettoyerSuperposition({...piste, media:m.id, titre:m.nom, entree:0, sortie:longueur,
    son:{...piste.son,version:'original'}});
  if (!v.superpositions[i]) throw Error('Impossible de placer la nouvelle musique.');
}

export async function creerVarianteReel(P, a, actif = () => true) {
  if (a.confirmer !== true) throw Error('Demande d’abord l’accord pour créer une version alternative.');
  if (typeof a.angle !== 'string' || !Object.hasOwn(ANGLES_REELS,a.angle)) throw Error('Choisis le changement à tester.');
  const verifier = () => {
    if (!actif()) throw Error('Vérifie le projet ouvert et attends la fin du montage en cours.');
    verifierReference(P,a);
  };
  verifier();
  const titre = texte(a.titre,60), fin = texte(a.fin,70);
  if (a.video == null && a.passages != null) throw Error('Les passages minutés demandent le MP4 livré et sa révision.');
  if (a.angle === 'titre' && !titre) throw Error('Écris le nouveau titre.');
  if (a.angle !== 'son' && (a.piste != null || a.musique != null)) throw Error('Choisis « Autre ambiance » pour changer la musique.');
  if (a.voix_claire != null && (typeof a.voix_claire !== 'boolean' || (a.voix_claire && (a.angle!=='son' || !a.video))))
    throw Error('Pour tester la voix claire, choisis « Autre ambiance » sur un MP4 livré.');
  if (a.angle === 'son' && a.video != null && (!a.voix_claire || a.piste != null || a.musique != null))
    throw Error('Le son du MP4 est déjà mixé. Choisis la voix claire ou repars des pistes séparées dans Impact.');
  const source = a.video == null ? null : await preparerSource(P,a,verifier);
  verifier();
  const premier = source?.coupes[0], dernier = source?.coupes.at(-1);
  // Une milliseconde disparaît à l'arrondi sur la grille. Ne pas produire de doublon.
  if (a.angle === 'ouverture' && !titre && !(premier?.entree > 0)) throw Error('Choisis un nouveau début ou une autre accroche.');
  if (a.angle === 'fin' && !fin && !(dernier?.sortie < source?.info.duree - .5/source?.fps)) throw Error('Choisis une nouvelle fin ou un texte de conclusion.');
  const crees = [];
  const nom = texte(a.nom,80) || 'Essai · ' + ANGLES_REELS[a.angle].nom;
  let duree, travail, avant;
  try {
    if (a.voix_claire) {
      travail = fs.mkdtempSync(path.join(os.tmpdir(),'derush-reel-'));
      source.clair = await voixClaire(source.source,path.join(travail,'clair.flac'),{duree:source.info.duree});
      verifier();
    }
    // Le nombre de médias n'est pris qu'après la dernière attente. Une
    // importation concurrente ne doit jamais être retirée par le retour arrière.
    avant = P.d.medias.length;
    const s = nouvelleVideoPreparee(P,{nom,copier:!source},v=>{
      if (source) poserSource(P,v,source,crees,nom);
      duree = sequence(v).duree;
      if (!(duree >= 3 && duree <= 180) || !v.montage.some(it => it.type === 'plan')) throw Error('Prépare un montage de 3 secondes à 3 minutes pour cet essai.');
      if (a.angle==='son' && !source) changerSon(P,v,a,duree);
      const longueur = Math.min(duree/(titre && fin ? 2 : 1),3);
      if (titre) poserTitre(P,v,titre,0,longueur);
      if (fin) poserTitre(P,v,fin,duree-longueur,duree,true);
    });
    return {nom:s.nom,angle:a.angle,sequence:s.id,duree_s:duree,origine:a.video ?? s.variante_de,
      ...(source?.clair?{voix_claire:source.clair.moteur,decalage_ms:source.clair.decalage_ms}:{}), publie:false};
  } catch (e) {
    if (avant != null) P.d.medias.splice(avant);
    retirerRendu(crees);
    throw e;
  } finally {
    if (travail) {
      try { fs.unlinkSync(path.join(travail,'clair.flac')); } catch { /* traitement interrompu */ }
      try { fs.rmdirSync(travail); } catch { /* fichier encore occupé */ }
    }
  }
}
