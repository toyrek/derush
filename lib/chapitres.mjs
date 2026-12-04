import {createHash} from 'node:crypto';
import {sequence, nouvelId, verifierProtections, segmentA} from './commun.mjs';
const contenu=(d,id)=>id===d.sequence ? d : d.sequences?.find((s)=>s.id===id);
export function verifierChapitre(d,parent,enfant) {
  const hauteurs=new Map(),enCours=new Set([parent]);
  function hauteur(id,profondeur) {
    const s=contenu(d,id);if(!s)throw new Error('Chapitre introuvable.');
    if(enCours.has(id)||profondeur>16)throw new Error('Cette liaison créerait une boucle ou dépasserait seize chapitres imbriqués.');
    if(hauteurs.has(id))return hauteurs.get(id);
    enCours.add(id);let maximum=1;
    for(const it of s.montage??[])if(it.sequence_liee)maximum=Math.max(maximum,1+hauteur(it.sequence_liee,profondeur+1));
    enCours.delete(id);hauteurs.set(id,maximum);return maximum;
  }
  if(hauteur(enfant,1)>16)throw new Error('Seize chapitres imbriqués au maximum.');
}
export function actualiserChapitres(d) {
  const finis=new Map();
  function duree(id,visites){
    if(finis.has(id))return finis.get(id);
    if(visites.has(id) || visites.size>16)return 0;
    const s=contenu(d,id);if(!s)return 0;
    const suite=new Set(visites).add(id);
    for(const it of s.montage??[])if(it.sequence_liee)it.duree=Math.max(1/(s.sortie?.fps||30),duree(it.sequence_liee,suite));
    const t=sequence({montage:s.montage??[],sortie:s.sortie??d.sortie}).duree;finis.set(id,t);return t;
  }
  for(const s of d.sequences??[])duree(s.id,new Set());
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
    changements.textes_par_sequence={...d.textes_par_sequence,[d.sequence]:{...etatTexte,langues}};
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
