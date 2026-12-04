// Une langue choisie alimente l’aperçu, le rendu et les fichiers de sous-titres.
export function pistePropre(a, duree) {
  if (!Array.isArray(a) || a.length>4000) throw new Error('Une piste accepte au plus 4 000 répliques.');
  let fin=0;
  return a.map((x)=>{
    if(typeof x.texte!=='string' || !x.texte.trim() || x.texte.length>1200 || !Number.isFinite(x.debut) || !Number.isFinite(x.fin) || x.debut<fin || x.fin<=x.debut || x.fin>duree+0.001) throw new Error('Vérifie le texte et les bornes des répliques dans l’ordre du montage.');
    fin=x.fin;return {debut:x.debut,fin,texte:x.texte.trim()};
  });
}
export function motsDePiste(etat,mots) {
  const lignes=repliquesCorrigees(etat);
  if(!Array.isArray(lignes))return mots;
  return lignes.flatMap((x)=>{const termes=x.texte.split(/\s+/),pas=(x.fin-x.debut)/termes.length;
    return termes.map((mot,i)=>({t:mot,debut:x.debut+i*pas,fin:x.debut+(i+1)*pas}));});
}
export function repliquesCorrigees(etat,langue=etat?.active) {
  const lignes=etat?.langues?.[langue];if(!Array.isArray(lignes))return null;
  const glossaire=new Map((etat.glossaire??[]).map((r)=>[r.de,r.vers]));
  return lignes.map(x=>({...x,texte:x.texte.split(/(\s+)/).map(s=>glossaire.get(s)??s.replace(/^[\p{L}\p{M}’'-]+/u,m=>glossaire.get(m)??m)).join('')}));
}
