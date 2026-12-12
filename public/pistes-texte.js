// Une langue choisie alimente l’aperçu, le rendu et les fichiers de sous-titres.
/** Une musique d’accompagnement ou un bruitage ne doit jamais prendre la place d’une réplique. */
export function accompagnement(it,m) {
  if (!m || m.type!=='audio' || it.voix_off || m.voix_invitee || it.son?.version==='voix') return false;
  const libelle=[it.titre,m.nom].join(' ').normalize('NFD').replace(/\p{M}/gu,'').replace(/[_-]/g,' ');
  return /\b(musique|music|instrumental|bande son|bande originale|ost|bruitage|sfx)\b/i.test(libelle);
}
export function sousTitrerPlan(it,m) {
  return it.son?.actif!==false && it.son?.version!=='fond' && !accompagnement(it,m);
}

// Quand un son sans paroles reçoit un mot de vingt secondes, la détection d’une voix unique
// ne doit pas lui réserver tout cet intervalle. Les transcriptions sources restent intactes.
export function motsPourSousTitres(mots) {
  return mots.filter((w,i)=>{
    if (!Number.isFinite(w.debut) || !Number.isFinite(w.fin) || w.fin<=w.debut) return false;
    if (w.fin-w.debut>6 && !w.evenement && String(w.t||'').trim().split(/\s+/).length===1) return false;
    const prochain=mots[i+1];
    if (!i && /[.!?…]$/.test(w.t) && prochain && prochain.debut<=w.debut+.005 && prochain.fin<=w.fin+.01) return false;
    return true;
  });
}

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

/**
 * Une seule voix à la fois dans les sous-titres. Quand deux voix parlent en même temps (la voix off posée par-dessus un
 * plan qui parle), leurs mots se mêlaient, triés par temps, et les sous-titres changeaient de voix à chaque mot, avec des
 * lignes de 0,1 à 0,3 s. Ici : la voix off (`voixOff`, les ids de ses plans par-dessus) passe devant ; pour le reste, la
 * voix qui parlait la première finit sa phrase. Les mots écartés restent dans transcriptions/ et dans le texte du plan.
 */
export function uneVoixALaFois(mots, voixOff = new Set()) {
  // les phrases de chaque voix : ses mots qui se suivent à moins de 0,6 s
  const phrases = [];
  const enCours = new Map();
  for (const w of mots) {
    if (w.evenement) continue;
    let q = enCours.get(w.plan);
    if (!q || w.debut - q.fin >= 0.6) {
      q = {plan: w.plan, debut: w.debut, fin: w.fin, mots: []};
      phrases.push(q);
      enCours.set(w.plan, q);
    }
    q.mots.push(w);
    q.fin = Math.max(q.fin, w.fin);
  }
  if (new Set(phrases.map((q) => q.plan)).size < 2) return mots;
  phrases.sort((a, b) => Number(voixOff.has(b.plan)) - Number(voixOff.has(a.plan)) || a.debut - b.debut);
  const prises = []; // les moments déjà pris par une voix
  const retires = new Set();
  for (const q of phrases) {
    const gardes = q.mots.filter((w) => {
      const c = (w.debut + w.fin) / 2;
      return !prises.some((x) => x.plan !== q.plan && c >= x.debut && c < x.fin);
    });
    for (const w of q.mots) if (!gardes.includes(w)) retires.add(w);
    if (gardes.length) prises.push({plan: q.plan, debut: gardes[0].debut, fin: gardes.at(-1).fin});
  }
  return retires.size ? mots.filter((w) => !retires.has(w)) : mots;
}
