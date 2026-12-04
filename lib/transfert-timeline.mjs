import fs from 'node:fs';
import path from 'node:path';
import {lancer, ecrireJson} from './outils.mjs';
import {trouver} from './plateforme.mjs';
import {PYTHON, RACINE_APP} from './moteurs.mjs';
import {sequence, vitesseDe} from './commun.mjs';
import {donneesSequence} from './sequences.mjs';
import {deroulerChapitres} from './chapitres.mjs';
import {repliquesCorrigees} from '../public/pistes-texte.js';
import {horo,sousTitres} from './pack.mjs';
import {lireMots} from './transcription.mjs';

export async function exporterTimeline(P, {format = 'xml', sequence: id = P.d.sequence}, credits) {
  if (!['xml','otio','edl'].includes(format)) throw new Error('Choisis XML, OTIO ou EDL.');
  const d = deroulerChapitres(donneesSequence(P,id)), seq = sequence(d);
  if (!seq.images) throw new Error('Cette séquence est vide.');
  const python = fs.existsSync(PYTHON) ? PYTHON : trouver('python') ?? trouver('python3');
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
    if (it.cles || it.couleur || it.transition || it.fondu || it.envers || it.cadre === 'incrustation' || it.son?.gain_db || (it.son?.version && it.son.version !== 'original')) limites.add(it.id + ' : reprendre le traitement image ou son dans le logiciel de destination.');
  }
  for (const {it,debut,fin} of seq.segs) ajouter(it,debut,fin,true);
  for (const it of d.superpositions) ajouter(it,it.debut,it.debut + it.sortie - it.entree,false);
  if (!Object.keys(assets).length) throw new Error('Pose au moins un média sur la timeline.');
  if (d.indications.length || Object.keys(d.style ?? {}).length) limites.add('Les effets, les titres et le style Dérush sont décrits dans le projet original.');
  if (format === 'edl') limites.add('EDL transfère les coupes d’une seule piste image.');
  const dossier = path.join(P.racine,'exports'); fs.mkdirSync(dossier,{recursive:true});
  const tmp = fs.mkdtempSync(path.join(dossier,'.transfert-'));
  try {
    const plan = {schema:'nle-bridge/timeline@1',name:'Montage',rate:d.sortie.fps,width:d.sortie.largeur,height:d.sortie.hauteur,assets,
      tracks:pistes.filter((p) => p.items.length),markers:(d.marqueurs ?? []).map((m) => ({at:m.t,name:m.nom}))};
    ecrireJson(path.join(tmp,'plan.json'),plan,2);
    await lancer(python,['-B','-E','-s','-m','nle_bridge.cli','export',path.join(tmp,'plan.json'),'-o',tmp,'--formats',format === 'xml' ? 'fcp7' : format],
      {cwd:path.join(RACINE_APP,'competences','nle-bridge-skill','src'),dureeMax:60000});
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
    ecrireJson(path.join(tmp,'remise.json'), {sequence:id,format,credits:credits(d),sous_titres,a_reprendre:[...limites]},2);
    const dest = path.join(dossier,'Montage-' + id + '-' + path.basename(tmp).slice(-6));
    fs.renameSync(tmp,dest);
    return {fichier:path.join('exports',path.basename(dest),timeline),rapport:path.join('exports',path.basename(dest),'remise.json'),sous_titres,a_reprendre:[...limites]};
  } finally { fs.rmSync(tmp,{force:true,recursive:true}); }
}
