// La piste image reste découpable et la piste témoin reste continue sur toute la prise.
export function gestesMulticam(p,{maitre,duree,angles,coupes},depart) {
  const media=(id)=>p.medias.find((m)=>m.id===id && m.type==='video');
  const reference=media(maitre);
  if(!reference || !Number.isFinite(duree) || duree<=0 || duree>reference.duree+.001)throw new Error('Choisis la durée dans le rush maître.');
  if(!Array.isArray(angles)||angles.length<2||angles.length>6 || !Array.isArray(coupes)||!coupes.length||coupes.length>49 || coupes[0].temps!==0)throw new Error('Choisis de deux à six caméras et de une à 49 coupes à partir de zéro.');
  const infos=new Map(angles.map((a)=>[a.media,a]));
  if(infos.size!==angles.length || !infos.has(maitre))throw new Error('Le son maître doit appartenir aux angles.');
  const gestes=coupes.map((c,i)=>{
    const m=media(c.media),angle=infos.get(c.media),fin=coupes[i+1]?.temps??duree;
    if(!m || !angle || !Number.isFinite(c.temps)||!Number.isFinite(fin)||c.temps<0||fin<=c.temps || fin>duree)throw new Error('Les changements de caméra doivent suivre le temps du film.');
    const vitesse=1+(angle.derive_ms_min??0)/60000, entree=(c.temps-(angle.decalage??0))*vitesse, longueur=(fin-c.temps)*vitesse;
    if(!Number.isFinite(entree)||!Number.isFinite(vitesse)||Math.abs(vitesse-1)>.05||entree<-.001||entree+longueur>m.duree+.01)throw new Error('Le passage choisi sort des images disponibles pour '+m.nom+'.');
    return {outil:'ajouter_plan',arguments:{media:m.id,entree:Math.max(0,entree),duree:longueur,son:false,vitesse,titre:m.nom}};
  });
  gestes.push({outil:'poser_par_dessus',arguments:{media:maitre,debut:depart,entree:0,duree,son:true,son_seul:true,titre:'Son maître · '+reference.nom}});
  return gestes;
}
