import fs from 'node:fs';
import path from 'node:path';
import {lancer, ecrireJson, renommer, effacer} from './outils.mjs';
import {trouverPython} from './plateforme.mjs';
import {PYTHON, RACINE_APP} from './moteurs.mjs';
import {sequence, vitesseDe} from './commun.mjs';
import {donneesSequence} from './sequences.mjs';
import {deroulerChapitres} from './chapitres.mjs';
import {repliquesCorrigees} from '../public/pistes-texte.js';
import {horo,sousTitres} from './pack.mjs';
import {lireMots} from './transcription.mjs';

/** Un nombre comme on le lit en français : « 2,5 », sans zéros inutiles. */
const lisible = (x, decimales = 2) => String(Math.round(x * 10 ** decimales) / 10 ** decimales).replace('.', ',');

/** Vrai si l'élément porte un traitement de l'image ou du son qu'une timeline d'échange ne transporte pas. */
function porteUnTraitement(it) {
  const sonRetouche = it.son?.gain_db || (it.son?.version && it.son.version !== 'original');
  return Boolean(it.cles || it.couleur || it.transition || it.fondu || it.envers || it.cadre === 'incrustation' || sonRetouche);
}

/**
 * La phrase qui dit qu'un plan a perdu sa vitesse, ou null s'il joue à vitesse normale. Une timeline d'échange ne
 * transporte pas la vitesse : le convertisseur pose le plan à vitesse normale depuis son point d'entrée, pour la durée
 * qu'il a dans le montage (les coupes ne bougent pas). Sans cette phrase, un plan accéléré deux fois de 20 à 30 s
 * arrivait chez le monteur comme « 20 à 25 s à vitesse normale », et personne ne le savait.
 */
function vitessePerdue(it) {
  const vitesse = vitesseDe(it);
  if (vitesse === 1) return null;
  const reglage = `${vitesse > 1 ? 'accéléré' : 'ralenti'} ×${lisible(vitesse, 4)} dans Dérush`;
  const passage = `de ${lisible(it.entree)} s à ${lisible(it.sortie)} s dans le rush`;
  return `${it.id} : ${reglage} (${passage}). La timeline le pose à vitesse normale à partir de ${lisible(it.entree)} s : `
    + 'remets cette vitesse dans le logiciel de destination.';
}

/** Vrai si ce rush, posé à l'image, n'a pas la cadence de la timeline : ses coupes y sont comptées à une autre cadence. */
const autreCadence = (m, it, fps) => m.type === 'video' && !it.son_seul && Number.isFinite(m.fps) && Math.abs(m.fps - fps) > 0.001;

/** Les remarques du convertisseur, telles qu'il les écrit sur sa sortie : « warning [format] CODE: message ». */
function remarquesDuConvertisseur(sortie) {
  return [...String(sortie).matchAll(/^warning \[[^\]]*\] ([A-Z_]+): (.*)$/gm)].map(([, code, message]) => ({code, message: message.trim()}));
}
// Dérush dit déjà lui-même, en français, ce que ces remarques signalent : la vitesse d'un plan, les pistes que l'EDL
// ne garde pas, un rush à une autre cadence. Toute autre remarque est annoncée, et gardée telle quelle dans remise.json.
const REMARQUES_DEJA_DITES = new Set(['SPEED_NOT_EXPORTED', 'TRACK_NOT_EXPORTED', 'RATE_MISMATCH']);
const PISTES_SON_EDL = 4;

export async function exporterTimeline(P, {format = 'xml', sequence: id = P.d.sequence}, credits) {
  if (!['xml','otio','edl'].includes(format)) throw new Error('Choisis XML, OTIO ou EDL.');
  const d = deroulerChapitres(donneesSequence(P,id)), seq = sequence(d);
  if (!seq.images) throw new Error('Cette séquence est vide.');
  // trouverPython écarte le raccourci du Microsoft Store, qui répond « Python est introuvable » au lieu de convertir
  const python = fs.existsSync(PYTHON) ? PYTHON : trouverPython();
  if (!python) throw new Error('Le transfert nécessite Python 3. Installe le moteur de transcription dans Réglages.');
  const pistes = [], limites = new Set(), assets = {};
  function piste(nom,kind) { const p = {name:nom,kind,items:[]}; pistes.push(p); return p; }
  const image = piste('V1','video'), son = piste('A1','audio');
  function ajouter(it, debut, fin, principale) {
    const m = d.medias.find((x) => x.id === it.media);
    if (!m) { limites.add('Case sans média à ' + debut + ' s.'); return; }
    assets[m.id] = {path:m.chemin,name:m.nom,duration:m.duree,fps:m.fps || d.sortie.fps,width:m.largeur,height:m.hauteur,has_video:m.type !== 'audio',has_audio:m.type !== 'image' && m.audio !== false};
    const clip = {asset:m.id,in:it.entree,out:it.sortie,at:debut,record_out:Math.round(fin * d.sortie.fps),speed:vitesseDe(it),name:it.titre || m.nom};
    if (m.type !== 'audio' && !it.son_seul) (principale ? image : piste(it.id,'video')).items.push({...clip,id:it.id+'v'});
    if (assets[m.id].has_audio && it.son?.actif !== false) (principale ? son : piste(it.id+' son','audio')).items.push({...clip,id:it.id+'a'});
    if (porteUnTraitement(it)) limites.add(it.id + ' : reprendre le traitement image ou son dans le logiciel de destination.');
    const vitesse = vitessePerdue(it);
    if (vitesse) limites.add(vitesse);
    if (autreCadence(m, it, d.sortie.fps)) limites.add(`Certains rushes n’ont pas la cadence de la timeline (${lisible(d.sortie.fps)} i/s) : le logiciel de destination les conforme, vérifie leurs coupes à l’image près.`);
  }
  for (const {it,debut,fin} of seq.segs) ajouter(it,debut,fin,true);
  for (const it of d.superpositions) ajouter(it,it.debut,it.debut + it.sortie - it.entree,false);
  if (!Object.keys(assets).length) throw new Error('Pose au moins un média sur la timeline.');
  if (d.indications.length || Object.keys(d.style ?? {}).length) limites.add('Les effets, les titres et le style Dérush sont décrits dans le projet original.');
  if (format === 'edl') limites.add('EDL transfère les coupes d’une seule piste image.');
  const pistesSon = pistes.filter((p) => p.kind === 'audio' && p.items.length).length;
  if (format === 'edl' && pistesSon > PISTES_SON_EDL) limites.add(`EDL transfère ${PISTES_SON_EDL} pistes son au plus : ${pistesSon - PISTES_SON_EDL} autre(s) n’y sont pas (choisis XML ou OTIO pour tout transférer).`);
  const dossier = path.join(P.racine,'exports'); fs.mkdirSync(dossier,{recursive:true});
  const tmp = fs.mkdtempSync(path.join(dossier,'.transfert-'));
  try {
    const plan = {schema:'nle-bridge/timeline@1',name:'Montage',rate:d.sortie.fps,width:d.sortie.largeur,height:d.sortie.hauteur,assets,
      tracks:pistes.filter((p) => p.items.length),markers:(d.marqueurs ?? []).map((m) => ({at:m.t,name:m.nom}))};
    ecrireJson(path.join(tmp,'plan.json'),plan,2);
    // « -X utf8 » : sous Windows, Python écrirait sinon ses remarques dans l'encodage du système (« caméra » abîmé)
    const conversion = await lancer(python,['-X','utf8','-B','-E','-s','-m','nle_bridge.cli','export',path.join(tmp,'plan.json'),'-o',tmp,'--formats',format === 'xml' ? 'fcp7' : format],
      {cwd:path.join(RACINE_APP,'competences','nle-bridge-skill','src'),dureeMax:60000});
    const remarques = remarquesDuConvertisseur(conversion.out).filter((r) => !REMARQUES_DEJA_DITES.has(r.code));
    if (remarques.length) limites.add('Le convertisseur signale d’autres points à vérifier : ils sont détaillés dans remise.json.');
    const timeline = fs.readdirSync(tmp).find((f) => f.endsWith('.'+format));
    if (!timeline) throw new Error('Le convertisseur n’a pas produit la timeline.');
    const st=d.textes_par_sequence?.[id], sous_titres=[];
    function ecrirePiste(langue,repliques){
      if(!repliques.length || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(langue))return;
      const nom='sous-titres-'+langue+'.srt';
      fs.writeFileSync(path.join(tmp,nom),repliques.map((r,i)=>(i+1)+'\n'+horo(r.debut,',')+' --> '+horo(r.fin,',')+'\n'+(r.lignes?.join('\n')??r.texte)+'\n').join('\n'));
      sous_titres.push(nom);
    }
    for(const langue of Object.keys(st?.langues??{}))ecrirePiste(langue,repliquesCorrigees(st,langue));
    if(!sous_titres.length){
      const mots=seq.segs.flatMap(({it,debut,fin})=>{const m=d.medias.find(x=>x.id===it.media);if(!m || it.son?.actif===false)return [];
        return (lireMots(P,m)??[]).filter(w=>!w.ev && w.d<it.sortie && w.f>it.entree).map(w=>({t:w.t,plan:it.id,debut:Math.max(debut,debut+(w.d-it.entree)/vitesseDe(it)),fin:Math.min(fin,debut+(w.f-it.entree)/vitesseDe(it))}));});
      ecrirePiste(d.langue||'fr',sousTitres(mots));
    }
    const remise = {sequence:id,format,credits:credits(d),sous_titres,a_reprendre:[...limites]};
    if (remarques.length) remise.remarques_du_convertisseur = remarques;
    ecrireJson(path.join(tmp,'remise.json'),remise,2);
    const dest = path.join(dossier,'Montage-' + id + '-' + path.basename(tmp).slice(-6));
    // le convertisseur vient d'écrire dans ce dossier : un antivirus peut encore y tenir un fichier pendant un instant
    renommer(tmp,dest);
    return {fichier:path.join('exports',path.basename(dest),timeline),rapport:path.join('exports',path.basename(dest),'remise.json'),sous_titres,a_reprendre:[...limites]};
  } finally {
    // après un export réussi il n'y a plus rien à effacer ; après un échec, le ménage ne doit pas cacher la vraie erreur
    await effacer(tmp);
  }
}
