// Une simulation travaille sur une copie. Seule l’application explicite touche la timeline.
export const PISTES = ['montage', 'superpositions', 'indications', 'marqueurs'];
export const GESTES_LOT = ['ajouter_plan', 'poser_par_dessus', 'deplacer', 'rogner', 'couper', 'supprimer', 'dupliquer',
  'ajouter_case', 'regler_son', 'regler_couleur', 'regler_vitesse', 'regler_fondu', 'poser_marqueur', 'regler_image_cle', 'remplacer_prise','regler_effet'];
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const contenuMontage = (p) => Object.fromEntries([...PISTES, 'compteurs'].map((k) => [k, structuredClone(p[k] ?? (k === 'compteurs' ? {} : []))]));
export async function revisionMontage(p, cle) {
  const texte = JSON.stringify([cle, p.sequence, p.sortie, p.style, contenuMontage(p), p.medias?.map((m) => [m.id, m.duree, m.fps])]);
  const empreinte = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return Array.from(new Uint8Array(empreinte), (n) => n.toString(16).padStart(2, '0')).join('');
}
export function differences(avant, apres) {
  const changements = [];
  for (const piste of PISTES) {
    const a = avant[piste] ?? [], b = apres[piste] ?? [];
    const index = (liste) => new Map(liste.map((x, i) => [x.id, {x, i}]));
    const ai = index(a), bi = index(b);
    for (const id of new Set([...ai.keys(), ...bi.keys()])) {
      const ancien = ai.get(id), neuf = bi.get(id);
      const change = (propriete, v, w) => changements.push({piste, id, propriete, avant: v ?? null, apres: w ?? null,
        precedent: ancien ? a[ancien.i - 1]?.id ?? null : null, suivant: ancien ? a[ancien.i + 1]?.id ?? null : null});
      if (!ancien || !neuf) { change('élément', ancien?.x, neuf?.x); continue; }
      for (const k of new Set([...Object.keys(ancien.x), ...Object.keys(neuf.x)])) {
        if (!egal(ancien.x[k], neuf.x[k])) change(k, ancien.x[k], neuf.x[k]);
      }
    }
    const communA = a.filter((x) => bi.has(x.id)).map((x) => x.id);
    const communB = b.filter((x) => ai.has(x.id)).map((x) => x.id);
    if (!egal(communA, communB)) changements.push({piste, id: null, propriete: 'ordre', avant: communA, apres: communB});
  }
  return changements;
}
export function retablirChamp(projet, x) {
  const liste = projet[x.piste], i = liste.findIndex((e) => e.id === x.id);
  const conflit = () => { throw new Error('Cet élément a été retouché depuis. Relis le montage avant de le rétablir.'); };
  if (x.propriete === 'ordre') {
    const ids = new Set(x.apres), positions = liste.flatMap((e, k) => ids.has(e.id) ? [k] : []);
    if (!egal(positions.map((k) => liste[k].id), x.apres)) conflit();
    const index = new Map(liste.map((e) => [e.id, e]));
    positions.forEach((k, n) => { liste[k] = index.get(x.avant[n]); });
  } else if (x.propriete === 'élément') {
    if (!egal(liste[i] ?? null, x.apres)) conflit();
    if (i >= 0) liste.splice(i, 1);
    if (x.avant) {
      const suivant = liste.findIndex((e) => e.id === x.suivant);
      const precedent = liste.findIndex((e) => e.id === x.precedent);
      liste.splice(suivant >= 0 ? suivant : precedent + 1, 0, structuredClone(x.avant));
    }
  } else {
    if (i < 0 || !egal(liste[i][x.propriete] ?? null, x.apres)) conflit();
    if (x.avant == null) delete liste[i][x.propriete];
    else liste[i][x.propriete] = structuredClone(x.avant);
  }
}
export function interpreterRetouche(texte, {temps, id, gain = 0}) {
  const t = String(texte).trim().toLowerCase().replace(/[.!?]+$/, '').normalize('NFD').replace(/\p{M}/gu, '');
  const repere = /^(?:place|pose|ajoute|mets) (?:un |le )?(?:repere|marqueur)(?: ici)?(?: (?:nomme |intitule )?(.+))?$/.exec(t);
  if (repere) return {outil: 'poser_marqueur', arguments: {temps, nom: repere[1] || 'Repère'}};
  const son = /^(baisse|monte|augmente|diminue) (?:le son|le volume|ce plan)(?: (?:de ce plan|ici))? de (\d+(?:[,.]\d+)?) db$/.exec(t);
  if (son && id) return {outil: 'regler_son', arguments: {ids: [id], gain_db: gain + (/^(baisse|diminue)$/.test(son[1]) ? -1 : 1) * Number(son[2].replace(',', '.'))}};
  if (/^(coupe|scinde) (ici|ce plan ici)$/.test(t) && id) return {outil: 'couper', arguments: id.startsWith('S') ? {id, temps} : {temps}};
  throw new Error('Essaie « place un marqueur ici », « coupe ici » ou « baisse ce plan de 3 dB » sur un plan.');
}
