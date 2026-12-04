import {createHash} from 'node:crypto';
import {sequence, nouvelId, verifierProtections, segmentA, verifierChapitre, versImage, dureeItem, vitesseDe} from './commun.mjs';
const contenu=(d,id)=>id===d.sequence ? d : d.sequences?.find((s)=>s.id===id);

/**
 * Répare un projet relu sur le disque : un lien de chapitre vers une vidéo qui n'existe plus, ou qui referme une boucle
 * (une vidéo qui se contient elle-même, directement ou par une autre), est retiré, et son bloc redevient une case
 * ordinaire. Un copier-coller d'une vidéo à l'autre créait une telle boucle : ni cette vidéo ni celles qui l'utilisent
 * ne pouvaient plus être rendues, créditées ou exportées. Rend les blocs déliés : [{sequence, id}].
 */
export function delierChapitresEnBoucle(d) {
  const delies = [], finies = new Set(), enCours = new Set();
  function visiter(id) {
    enCours.add(id);
    for (const it of contenu(d, id).montage ?? []) {
      const lien = it.sequence_liee;
      if (!lien) continue;
      // le lien qui revient vers une vidéo en cours de visite est celui qui referme la boucle : lui seul part
      if (!contenu(d, lien) || enCours.has(lien)) { delete it.sequence_liee; delies.push({sequence: id, id: it.id}); }
      else if (!finies.has(lien)) visiter(lien);
    }
    enCours.delete(id);
    finies.add(id);
  }
  for (const s of d.sequences ?? []) if (!finies.has(s.id)) visiter(s.id);
  return delies;
}

/**
 * Dans le montage de la vidéo ouverte, retire le lien des chapitres qu'elle ne peut pas contenir (verifierChapitre) :
 * chaque bloc redevient une case ordinaire, plutôt que de refuser tout l'enregistrement. Rend leurs ids.
 */
export function delierChapitresRefuses(d) {
  const delies = [];
  for (const it of d.montage ?? []) {
    if (!it.sequence_liee) continue;
    try { verifierChapitre(d, d.sequence, it.sequence_liee); } catch { delete it.sequence_liee; delies.push(it.id); }
  }
  return delies;
}

/**
 * Met à jour la durée de chaque bloc « chapitre » : celle de sa vidéo développée plan par plan dans la vidéo qui le
 * contient, comptée en images de celle-ci, comme le rendu la déroule (deroulerChapitres). Avant, elle était comptée à
 * la cadence du chapitre : dix plans à 25 i/s dans un film à 30 i/s duraient 10,4 s dans la timeline et 10,333 s au
 * rendu, et tout ce qui suivait glissait de deux images.
 */
export function actualiserChapitres(d) {
  const comptes = new Map(); // « vidéo@cadence » → le nombre d'images de cette vidéo développée à cette cadence
  function images(id, fps, visites) {
    const cle = id + '@' + fps;
    if (comptes.has(cle)) return comptes.get(cle);
    const video = contenu(d, id);
    // une boucle ne devrait plus exister (delierChapitresEnBoucle) : elle compterait pour rien, pas sans fin
    if (!video || visites.has(id)) return 0;
    const suite = new Set(visites).add(id);
    let total = 0;
    for (const it of video.montage ?? []) total += it.sequence_liee ? images(it.sequence_liee, fps, suite) : Math.max(1, versImage(dureeItem(it), fps));
    comptes.set(cle, total);
    return total;
  }
  for (const s of d.sequences ?? []) {
    const video = contenu(d, s.id), fps = video.sortie?.fps || d.sortie?.fps || 30;
    for (const it of video.montage ?? []) if (it.sequence_liee) it.duree = Math.max(1, images(it.sequence_liee, fps, new Set([s.id]))) / fps;
  }
}
export function deroulerChapitres(d) {
  if(!(d.montage??[]).some((it)=>it.sequence_liee))return d;
  const racine=structuredClone(d);
  let numero=0, elements=0;
  const developper=(id,prefixe='')=>{
    const s=contenu(racine,id), montage=[],superpositions=[],indications=[],marqueurs=[];
    const identifiant=(x)=>prefixe?prefixe+'-'+x:x;
    let t=0;
    for(const p of s.superpositions??[])superpositions.push({...p,id:identifiant(p.id)});
    for(const p of s.indications??[])indications.push({...p,id:identifiant(p.id),...(p.ancre?{ancre:{...p.ancre,id:identifiant(p.ancre.id)}}:{})});
    for(const p of s.marqueurs??[])marqueurs.push({...p,id:identifiant(p.id)});
    for(const it of s.montage??[]){
      if(++elements>10000)throw new Error('Le montage développé dépasse 10 000 éléments.');
      if(!it.sequence_liee){montage.push({...it,id:identifiant(it.id)});t+=sequence({montage:[it],sortie:racine.sortie}).duree;continue;}
      const fils=developper(it.sequence_liee,'chap'+(++numero));
      montage.push(...fils.montage);
      for(const p of fils.superpositions)superpositions.push({...p,debut:t+p.debut});
      for(const p of fils.indications)indications.push({...p,debut:t+p.debut,fin:t+p.fin});
      for(const p of fils.marqueurs)marqueurs.push({...p,t:t+p.t});
      t+=sequence({montage:fils.montage,sortie:racine.sortie}).duree;
    }
    return {montage,superpositions,indications,marqueurs};
  };
  for(const it of d.montage)if(it.sequence_liee)verifierChapitre(racine,d.sequence,it.sequence_liee);
  return {...racine,...developper(d.sequence)};
}
export function lierChapitre(P,id,apres) {
  const d=P.d;verifierChapitre(d,d.sequence,id);const s=contenu(d,id);
  if(!s.montage?.length)throw new Error('Le chapitre choisi est vide.');
  const k=apres?d.montage.findIndex((it)=>it.id===apres)+1:d.montage.length;
  if(apres&&!k)throw new Error('Plan de destination inconnu.');
  const bloc={id:nouvelId(d,'B'),type:'bloc',genre:'autre',titre:s.nom,consigne:'Chapitre lié',references:'',sequence_liee:id,duree:sequence(s).duree};
  const montage=d.montage.slice();montage.splice(k,0,bloc);verifierProtections(d,{...d,montage});d.montage=montage;P.sauver();return bloc;
}
const CHAMPS=['titre','notes','entree','sortie','son','couleur'];
/**
 * Le repère de montage d'une piste de sous-titres écrite : l'empreinte de ce que le film montre, image par image,
 * jusqu'à sa dernière réplique. Les répliques portent des temps du film : tant que ce repère ne change pas, elles
 * tombent encore sur les paroles pour lesquelles elles ont été écrites. Les identifiants n'y entrent pas : la variante
 * d'une vidéo, dont les plans sont renumérotés, garde le même repère.
 */
export function repereDePiste(d, piste) {
  const {segs, fps} = sequence(d), derniereImage = Math.ceil(Math.max(0, ...piste.map((r) => r.fin)) * fps);
  const vus = segs.filter((s) => s.i0 < derniereImage)
    .map(({it, i0, i1}) => [it.media ?? it.sequence_liee ?? it.type, i0, Math.min(i1, derniereImage), Math.round((it.entree ?? 0) * 1000), vitesseDe(it)]);
  return createHash('sha256').update(JSON.stringify([fps, vus])).digest('hex').slice(0, 16);
}
/** Remplace des plans consécutifs de la vidéo ouverte par ceux d'une autre version, après aperçu. */
export function reprendrePlansVariante(P, args) {
  const d=P.d, source=contenu(d,args.sequence);
  if (!source || args.sequence===d.sequence) throw new Error('Choisis une autre séquence comme source.');
  function plage(liste,premier,dernier) {
    if (!Number.isInteger(premier) || !Number.isInteger(dernier) || premier<1 || dernier<premier || dernier>liste.length) throw new Error('Donne les rangs du premier et du dernier plan, à partir de 1.');
    const plans=liste.slice(premier-1,dernier);
    if (plans.some((p)=>p.type!=='plan' || !p.media)) throw new Error('Choisis un passage constitué de plans de rushes.');
    return plans;
  }
  const pris=plage(source.montage,args.de_source,args.a_source);
  const retires=plage(d.montage,args.de_cible,args.a_cible);
  const etatTexte=d.textes_par_sequence?.[d.sequence];
  const empreinte=createHash('sha256').update(JSON.stringify([d.sequence,args.sequence,args.de_source,args.a_source,args.de_cible,args.a_cible,pris,
    d.sortie,d.montage,d.indications,d.superpositions,d.marqueurs,etatTexte,d.compteurs,d.protections])).digest('hex');
  if(args.revision!==undefined && args.revision!==empreinte) throw new Error('Une des versions a changé. Redemande l’aperçu du passage.');
  const avant=sequence(d), debut=avant.segs[args.de_cible-1].debut, fin=avant.segs[args.a_cible-1].fin;
  const compteurs={compteurs:{...d.compteurs}}, copies=pris.map((p,i)=>({...structuredClone(p),id:retires[i]?.id ?? nouvelId(compteurs,'P')}));
  const montage=d.montage.slice();montage.splice(args.de_cible-1,retires.length,...copies);
  const apres=sequence({...d,montage}), finNeuve=apres.segs[args.de_cible+copies.length-2].fin;
  const temps=(t)=>t<=debut ? t : t>=fin ? t+finNeuve-fin : debut+(t-debut)*(finNeuve-debut)/(fin-debut);
  const indications=d.indications.map((i)=>{
    const n={...i,debut:temps(i.debut),fin:temps(i.fin)};
    if(i.ancre){
      const s=apres.segs.find((x)=>x.it.id===i.ancre.id) ?? segmentA(apres,n.debut);
      if(s)n.ancre={id:s.it.id,d:n.debut-s.debut}; else delete n.ancre;
    }
    return n;
  });
  const superpositions=d.superpositions.map((s)=>({...s,debut:temps(s.debut)}));
  const marqueurs=(d.marqueurs ?? []).map((m)=>({...m,t:temps(m.t)}));
  const changements={montage,indications,superpositions,marqueurs,compteurs:compteurs.compteurs};
  verifierProtections(d,{...d,...changements});
  const resume={revision:empreinte,applique:false,debut,fin,fin_apres:finNeuve,duree_avant:avant.duree,duree_apres:apres.duree,
    source:args.sequence,cible:d.sequence,plans_pris:pris.map((p)=>p.id),plans_remplaces:retires.map((p)=>p.id)};
  if(args.revision===undefined)return resume;
  if(etatTexte?.langues){
    const langues=Object.fromEntries(Object.entries(etatTexte.langues).map(([l,repliques])=>[l,repliques.map(r=>({...r,debut:temps(r.debut),fin:temps(r.fin)}))]));
    // les répliques viennent d'être recalées sur le nouveau montage : leur repère repart de lui
    const reperes=Object.fromEntries(Object.keys(etatTexte.reperes ?? {}).filter((l)=>langues[l]?.length).map((l)=>[l,repereDePiste({...d,montage},langues[l])]));
    changements.textes_par_sequence={...d.textes_par_sequence,[d.sequence]:{...etatTexte,langues,...(etatTexte.reperes ? {reperes} : {})}};
  }
  Object.assign(d,changements);P.sauver();
  return {...resume,applique:true};
}

export function retenirParente(d,source,variante,origine,copie){
  d.parentes??={};
  d.parentes[variante]={source,plans:Object.fromEntries(origine.montage.map((p,i)=>[p.id,{id:copie.montage[i].id,base:Object.fromEntries(CHAMPS.map((k)=>[k,structuredClone(p[k]??null)]))}]))};
}
export function reporterCorrection(P,{sequence:id,plan,champ}) {
  const d=P.d, parent=d.parentes?.[id];if(!parent||!CHAMPS.includes(champ))throw new Error('Choisis une variante et une propriété de plan.');
  const correspond=parent.plans[plan],source=contenu(d,parent.source)?.montage?.find((p)=>p.id===plan);
  const cible=contenu(d,id), copie=cible?.montage?.find((p)=>p.id===correspond?.id);
  if(!copie||!source)throw new Error('Le plan source ou sa copie a été retiré.');
  const valeur=source[champ]??null,avant=copie[champ]??null;
  if(JSON.stringify(avant)!==JSON.stringify(valeur)&&JSON.stringify(avant)!==JSON.stringify(correspond.base[champ]))throw new Error('Cette propriété a aussi changé dans la variante. Les deux valeurs sont conservées.');
  const montage=cible.montage.map((p)=>p.id!==copie.id ? p : {...p,[champ]:structuredClone(valeur)});
  if(montage.some((x)=>x.type==='plan' && !(x.sortie>x.entree)))throw new Error('La correction donnerait un plan vide.');
  verifierProtections({...cible,sequence:id,protections:d.protections},{...cible,montage});
  cible.montage=montage;correspond.base[champ]=structuredClone(valeur);P.sauver();return {sequence:id,plan:copie.id,champ,valeur};
}
