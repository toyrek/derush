import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT, RACINE_APP} from './moteurs.mjs';
import {ffmpeg, ecrireFichierSur, renommer, effacer} from './outils.mjs';
import {ajouterMedia, ajouterMedias} from './medias.mjs';
import {outilsEditoriaux} from './atelier-editorial.mjs';
import {fichierLivre} from './livraison.mjs';
import {ecrireJson, lireJson} from './outils.mjs';
import {nouvelId} from './commun.mjs';
const nom='Wikimedia_Foundation_Interview_with_Chief_of_Finance_and_Administration_Garfield_Byrd_October_7%2C_2011.webm';
const source='https://commons.wikimedia.org/wiki/File:'+nom;
const empreinte='6cd1fb1f42617eaac91bdd79795648c9cd1e18d5ca6012addfa1cebe39595b49';
const verifier=(b)=>createHash('sha256').update(b).digest('hex')===empreinte;
const MINUTES_DE_TELECHARGEMENT=2;

// L’exemple du premier lancement est livré avec Dérush. Les copies restent modifiables,
// même après une mise à jour du logiciel. Pas de compte, de téléchargement ni de demande à l’IA.
const plansJapon = [
  ['cote', 'La côte', 3], ['kamakura', 'Kamakura', 2], ['train', 'Le train côtier', 4],
  ['baie', 'La baie', 3], ['enoshima', 'Enoshima', 4],
];
const sonsJapon = [['musique', 'Musique'], ['ambiance', 'Bruitage · mer et train']];
export function sourcesJapon(verifierFichiers = true) {
  const dossier = path.join(RACINE_APP, 'modeles', 'demo-japon');
  const fichiers = [...plansJapon, ...sonsJapon].map(([nom, titre, duree], i) => {
    const extension = duree ? '.mp4' : '.m4a';
    const fichier = path.join(dossier, nom + extension);
    if (verifierFichiers && !fs.statSync(fichier, {throwIfNoEntry: false})?.isFile()) throw new Error('Un fichier de l’exemple manque. Réinstalle Dérush pour le retrouver.');
    return {fichier, nom: `0${i + 1} · ${titre}${extension}`};
  });
  return fichiers;
}

// Les petits MP4 H.264 de cet exemple sont déjà lisibles. Inutile de les réencoder et
// de relancer les sept analyses à chaque essai. Si la copie ou une planche diffère, on
// reprend l’import habituel. Aucun chemin d’un ancien projet ne vient des repères.
function ouvrirExemplePrepare(P, chemins) {
  const dossier = path.join(RACINE_APP, 'modeles', 'demo-japon', 'apercus');
  const jeu = lireJson(path.join(dossier, 'reperes.json'));
  if (!Array.isArray(jeu?.medias) || jeu.medias.length !== chemins.length) return null;
  const image = i => path.join(dossier, `plan-${i + 1}.jpg`);
  const conforme = (f, somme) => {
    try { return createHash('sha256').update(fs.readFileSync(f)).digest('hex') === somme; }
    catch { return false; }
  };
  const affiche = path.join(dossier, 'affiche.jpg');
  if (!conforme(affiche, jeu.affiche) || !jeu.medias.every((r, i) => {
    const video = i < plansJapon.length;
    return r?.fiche?.type === (video ? 'video' : 'audio') && r.fiche.duree === (video ? plansJapon[i][2] : 16)
      && r.mesures && r.analyse && conforme(chemins[i], r.sha256)
      && (video ? r.fiche.vignettes && conforme(image(i), r.planche) : r.ondes?.niveaux?.length);
  })) return null;
  const ajoutes = jeu.medias.map((r, i) => {
    const chemin = chemins[i];
    const id = nouvelId(P.d, 'M');
    const d = P.dossierMedia(id);
    const video = r.fiche.type === 'video';
    ecrireJson(path.join(d, 'analyse.json'), r.analyse);
    ecrireJson(path.join(d, 'mesures.json'), r.mesures);
    if (video) fs.copyFileSync(image(i), path.join(d, 'vignettes.jpg'));
    else ecrireJson(path.join(d, 'ondes.json'), r.ondes, 0);
    P.d.medias.push({
      ...r.fiche, id, chemin, nom: path.basename(chemin), ajoute_le: new Date().toISOString(),
      ...(video ? {origine: 'illustration', texte_lu: false} : {}), etat: 'pret', erreur: null, transcription: null,
      etapes: {proxy: false, ondes: !video, vignettes: video, analyse: true, mesures: true, incrustes: video,
        cadrage: false, etiquettes: false, texte: false, montage: false},
    });
    return id;
  });
  fs.copyFileSync(affiche, path.join(P.cache, 'affiche.jpg'));
  P.sauver();
  return {ajoutes, erreurs: []};
}

export async function preparerJapon(P, sources, file) {
  const dossier = path.join(P.racine, 'rushes');
  fs.mkdirSync(dossier, {recursive: true});
  const chemins = sources.map(({fichier, nom}) => {
    const copie = path.join(dossier, nom);
    fs.copyFileSync(fichier, copie, fs.constants.COPYFILE_EXCL);
    return copie;
  });
  const {ajoutes, erreurs} = ouvrirExemplePrepare(P, chemins) ?? await ajouterMedias(P, chemins, file, {illustrations: true});
  if (erreurs.length) throw new Error('Dérush n’a pas pu lire tous les plans. ' + erreurs[0]);
  const montage = plansJapon.map(([, titre, sortie], i) => ({
    id: 'P' + (i + 1), type: 'plan', media: ajoutes[i], entree: 0, sortie, titre,
  }));
  const superpositions = sonsJapon.map(([, titre], i) => ({
    id: 'S' + (i + 1), media: ajoutes[montage.length + i], titre,
    entree: 0, sortie: 16, debut: 0, son: {actif: true, gain_db: 0, version: 'original'},
  }));
  P.appliquer({
    brief: {objectif: 'Un trajet en train de Kamakura à Enoshima, en cinq plans illustrés. Garde la musique et les sons du voyage sur deux pistes distinctes.', duree_visee: '16 secondes'},
    sortie: {preset: 'horizontal', largeur: 1920, hauteur: 1080, fps: 30, auto: false},
    montage, superpositions, compteurs: {P: montage.length, S: superpositions.length},
    marqueurs: [
      {id: 'K1', t: 3, nom: 'En gare'}, {id: 'K2', t: 5, nom: 'Passage du train'},
      {id: 'K3', t: 9, nom: 'Vue sur la baie'}, {id: 'K4', t: 12, nom: 'Arrivée'},
    ],
  });
  return {titre: P.d.titre, medias: ajoutes, duree: 16};
}

/**
 * Télécharge l'interview d'exemple. Une connexion absente ou trop lente se dit en une phrase : sans cela, la personne
 * lisait le message du système, en anglais (« fetch failed », « The operation was aborted due to timeout »).
 */
async function telechargerInterview() {
  let reponse;
  try {
    reponse=await fetch('https://upload.wikimedia.org/wikipedia/commons/6/69/'+nom,{redirect:'error',headers:{'User-Agent':'Derush/13 (montage video, exemple Wikimedia Commons)'},signal:AbortSignal.timeout(MINUTES_DE_TELECHARGEMENT*60000)});
    if(reponse.ok)return Buffer.from(await reponse.arrayBuffer());
  } catch(e) {
    const lente=e?.name==='TimeoutError';
    throw new Error(lente ? `Le téléchargement de l’interview a pris plus de ${MINUTES_DE_TELECHARGEMENT} minutes : la connexion est trop lente. Réessaie plus tard.`
      : 'Le téléchargement de l’interview n’a pas abouti. Vérifie la connexion à Internet, puis réessaie.');
  }
  throw new Error('Le téléchargement de l’interview a échoué ('+reponse.status+').');
}
let chargement=null;
export async function sourceDemonstration() {
  if(chargement)return chargement;
  chargement=(async()=>{
    const f=path.join(DOSSIER_SUPPORT,'demonstration','interview.webm');
    if(fs.existsSync(f) && verifier(fs.readFileSync(f)))return f;
    const b=await telechargerInterview();
    if(!verifier(b))throw new Error('L’interview disponible a changé. La copie a été écartée.');
    // écrite à côté puis renommée, en insistant si un antivirus tient le fichier : jamais de copie à moitié écrite
    ecrireFichierSur(f,b);
    return f;
  })().finally(()=>{chargement=null;});return chargement;
}
export async function preparerDemonstration(P,original,file) {
  const dossier=path.join(P.racine,'rushes');fs.mkdirSync(dossier,{recursive:true});
  const ages=[[22,10],[75,10]];
  const medias=[];
  for(const [i,[de,duree]] of ages.entries()){
    const f=path.join(dossier,'Interview – extrait '+(i+1)+'.mp4');
    await ffmpeg(['-y','-v','error','-ss',String(de),'-i',original,'-t',String(duree),'-vf','scale=640:-2','-c:v','libx264','-preset','veryfast','-crf','23','-c:a','aac',f]);
    medias.push(await ajouterMedia(P,f,file));
  }
  const brief='Monte une introduction de douze secondes à partir de ces deux extraits. Garde la voix naturelle et indique les coupes.';
  P.appliquer({langue:'en',brief:{objectif:brief},sortie:{preset:'horizontal',largeur:1280,hauteur:720,fps:30},montage:medias.map((m,i)=>({id:'P'+(i+1),type:'plan',media:m.id,entree:1,sortie:7,titre:'Réponse '+(i+1)})),compteurs:{P:2}});
  const E=outilsEditoriaux(()=>P);
  for(const m of medias)E.crediter_media({media:m.id,auteur:'Victor Grigas (Vgrigas)',source,licence:'CC BY-SA 3.0 · https://creativecommons.org/licenses/by-sa/3.0/ · extrait recadré à 640 pixels'});
  E.ecrire_storyboard({cartes:medias.map((m,i)=>({media:m.id,de:1,a:7,texte:'Réponse '+(i+1)}))});
  const rendus=path.join(P.racine,'vidéos'),video='interview-exemple.mp4';fs.mkdirSync(rendus,{recursive:true});
  const temporaire=path.join(rendus,'.interview-'+randomUUID()+'.mp4');
  try {
    await ffmpeg(['-y','-v','error',...medias.flatMap((m)=>['-ss','1','-t','6','-i',m.chemin]),'-filter_complex','[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]','-map','[v]','-map','[a]','-c:v','libx264','-preset','veryfast','-c:a','aac','-metadata','artist=Victor Grigas / Wikimedia Commons','-metadata','copyright=CC BY-SA 3.0',temporaire]);
    renommer(temporaire,path.join(rendus,video));
  }finally{
    // un ménage qui échoue (FFmpeg ou un antivirus tient encore le fichier) ne doit pas cacher l'erreur du rendu
    await effacer(temporaire);
  }
  ecrireJson(path.join(rendus,'interview-exemple.json'),{revision:fichierLivre(P,video),duree:12,passages:medias.map((m,i)=>({plan:'P'+(i+1),media:m.id,debut:i*6,fin:(i+1)*6,source:1,vitesse:1}))});
  fs.writeFileSync(path.join(dossier,'Crédits.txt'),'Interview de Garfield Byrd, 7 octobre 2011. Victor Grigas / Wikimedia Commons.\n'+source+'\nCC BY-SA 3.0 : https://creativecommons.org/licenses/by-sa/3.0/\nDeux extraits (22–32 s et 75–85 s), réduits à 640 pixels et réencodés. Les extraits sont distribués sous la même licence.\n');
  return {titre:P.d.titre,brief,medias:medias.map((m)=>m.id),video};
}
