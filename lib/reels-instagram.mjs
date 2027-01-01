// Statistiques Instagram. Une vue peut être une relecture. Seul un abonnement
// attribué au Reel par Instagram compte comme un nouvel abonné pour cet essai.
const entier = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const texte = (s, n) => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
function date(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(s) || !Number.isFinite(Date.parse(s))) return null;
  const jour = s.slice(0,10), minuit = Date.parse(jour+'T00:00:00Z');
  if (!Number.isFinite(minuit) || new Date(minuit).toISOString().slice(0,10)!==jour) return null;
  return new Date(s).toISOString();
}
const taux = (n, portee) => n != null && portee > 0 ? Math.round(100000 * n / portee) / 100 : null;
const chiffres = ['vues', 'portee', 'partages', 'enregistrements', 'abonnements', 'jaime', 'commentaires'];

// Le profil peut écrire « @compte », « Nom (@compte) » ou le seul identifiant.
export function compteInstagram(nom) {
  const s = texte(nom, 80).toLowerCase();
  return /(?:^|[\s(])@([\w.]{1,30})(?=$|[\s)])/.exec(s)?.[1] ??
    (/^[\w.]{1,30}$/.test(s) ? s : null);
}

export function lienReel(lien) {
  if (typeof lien !== 'string' || lien.length > 500) return null;
  try {
    const u = new URL(lien);
    if (!/^https:\/\/(?:www\.|m\.)?instagram\.com$/.test(u.origin) || u.username || u.password) return null;
    const id = /^\/(?:[\w.]{1,30}\/)?reels?\/([\w-]{5,40})\/?$/.exec(u.pathname)?.[1];
    return id ? 'https://www.instagram.com/reel/' + id + '/' : null;
  } catch { return null; }
}

function mesures(x) {
  const m = Object.fromEntries(chiffres.map(k => [k, entier(x[k])]));
  return {...m, abonnements_pour_mille: taux(m.abonnements, m.portee), partages_pour_mille: taux(m.partages, m.portee)};
}

// On ne garde ni URL de téléchargement, ni jeton, ni texte libre hors du titre.
// Un même lien dans plusieurs pages de résultats ne compte qu’une fois.
export function nettoyerReleve(r) {
  const compte = texte(r?.compte, 32).replace(/^@/, '').toLowerCase();
  if (!/^[\w.]{1,30}$/.test(compte) || !Array.isArray(r?.reels) || r.reels.length > 1000) return null;
  const uniques = new Map();
  for (const x of r.reels) {
    const lien = lienReel(x?.lien);
    if (!lien || (x.compte && compteInstagram(x.compte) !== compte)) continue;
    const precedent = uniques.get(lien);
    if (precedent && (precedent.vues != null || entier(x.vues) == null)) continue;
    const idees = Object.fromEntries(Object.keys(ANGLES_REELS)
      .map(k=>[k,texte(x.idees?.[k],k==='titre'?60:240)]).filter(([,v])=>v));
    const m = mesures(x);
    if (m.portee != null && m.abonnements > m.portee) {
      m.abonnements = null;
      m.abonnements_pour_mille = null;
    }
    uniques.set(lien, {lien, titre: texte(x.titre, 120), publie_le: date(x.publie_le),
      duree_s: Number.isFinite(x.duree_s) && x.duree_s > 0 && x.duree_s <= 3600 ? x.duree_s : null,
      ...(Object.keys(idees).length?{idees}:{}),
      ...m});
  }
  return uniques.size ? {compte, abonnes: entier(r.abonnes), lu_le: date(r.lu_le), reels: [...uniques.values()]} : null;
}

// Une analyse récente se limite parfois à la dernière page du compte. On
// conserve les autres sources du relevé privé avec leur propre date de lecture.
// Les chiffres d'un même Reel viennent toujours d'une seule lecture.
export function historiqueReels(importation, profil) {
  if (!importation) return profil;
  if (!profil) return importation;
  if (profil.compte !== importation.compte) return profil;
  const [recent, ancien] = profil.lu_le && (!importation.lu_le || profil.lu_le > importation.lu_le) ?
    [profil,importation] : [importation,profil];
  const archives = new Map(ancien.reels.map(x=>[x.lien,x]));
  const reels = recent.reels.map(x=>{
    const y = archives.get(x.lien);
    archives.delete(x.lien);
    if (!y) return x;
    const idees = {...y.idees,...x.idees};
    return {...x,titre:x.titre || y.titre,publie_le:x.publie_le ?? y.publie_le,
      duree_s:x.duree_s ?? y.duree_s,...(Object.keys(idees).length ? {idees} : {})};
  });
  const complement = [...archives.values()].slice(0,1000-reels.length);
  return {...recent,reels:[...reels,...complement],
    ...(complement.length ? {complement:{nombre:complement.length,lu_le:ancien.lu_le}} : {})};
}

export const ANGLES_REELS = {
  ouverture: {nom: 'Nouvelle ouverture', consigne: 'Fais voir le résultat ou entendre une phrase complète avant les présentations. Donne le contexte juste après.'},
  titre: {nom: 'Autre titre', consigne: 'Pose une question précise, lisible sans le son. Vérifie que le film y répond et ne masque ni visage ni sous-titre.'},
  son: {nom: 'Autre ambiance', consigne: 'Teste une voix plus claire, le son du lieu ou une autre musique autorisée. Écoute les raccords et garde les voix intelligibles.'},
  fin: {nom: 'Nouvelle fin', consigne: 'Resserre la conclusion à la fin d’une phrase. Montre ce que le public pourra suivre ensuite, sans promesse inventée.'},
};

function calendrier(selection, debut, heure) {
  const t = Date.parse(debut + 'T00:00:00Z');
  if (typeof debut !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(debut) || !Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== debut)
    throw Error('Choisis une date de début valide.');
  if (typeof heure !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(heure)) throw Error('Indique une heure entre 00 h 00 et 23 h 59.');
  // Des jours civils et une heure locale. En cas de changement d’heure, le rendez-vous reste le même.
  return Object.keys(ANGLES_REELS).flatMap((angle, semaine) => selection.map(({lettre}, jour) => ({
    code: lettre + (semaine + 1), lettre, angle, semaine: semaine + 1, heure,
    date: new Date(t + (semaine * 7 + jour) * 86400000).toISOString().slice(0, 10),
  })));
}

export function debutPropose(maintenant = new Date()) {
  const lundi = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 7 - (maintenant.getDay() + 6) % 7);
  return [lundi.getFullYear(), lundi.getMonth() + 1, lundi.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

// Une habitude de publication, et non une prédiction d’audience. Les dates
// sont lues dans l’heure locale de l’ordinateur, comme les jours du calendrier.
function habitude(reels) {
  const recents = reels.filter(x=>x.publie_le).sort((a,b)=>b.publie_le.localeCompare(a.publie_le)).slice(0,20);
  const demiHeures = new Map();
  for (const x of recents) {
    const d = new Date(x.publie_le);
    const h = Math.round((d.getHours()*60+d.getMinutes())/30) % 48;
    demiHeures.set(h,1+(demiHeures.get(h)??0));
  }
  const [[h,n]=[],suite] = [...demiHeures].sort((a,b)=>b[1]-a[1]);
  if (!n || n<3 || suite?.[1]===n) return null;
  return {heure:String(Math.floor(h/2)).padStart(2,'0')+(h%2?':30':':00'),nombre:n,sur:recents.length};
}

export function planReels(releve, {seuil, debut = debutPropose(), heure} = {}) {
  const r = nettoyerReleve(releve);
  const rythme = habitude(r?.reels ?? []);
  heure ??= rythme?.heure ?? '18:00';
  const lus = (r?.reels ?? []).filter(x => x.vues != null).sort((a,b) => b.vues - a.vues || (b.partages ?? -1) - (a.partages ?? -1));
  const n = lus.length;
  const mediane = n ? (lus[Math.floor(n/2)].vues + lus[Math.floor((n-1)/2)].vues)/2 : null;
  // Les seuils cités dans le podcast sont des exemples. On part ici des vues habituelles du compte.
  const minimum = seuil ?? (n >= 3 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(mediane) + 1) : 1);
  if (!Number.isSafeInteger(minimum) || minimum < 0) throw Error('Le seuil de vues doit être un nombre entier positif ou nul.');
  const selection = lus.filter(x => x.vues >= minimum).slice(0, 7).map((x, i) => ({
    ...x, lettre: 'ABCDEFG'[i], multiple: mediane > 0 ? Math.round(x.vues / mediane * 100) / 100 : null,
  }));
  return {compte: r?.compte ?? null, abonnes: r?.abonnes ?? null, lu_le: r?.lu_le ?? null, nombre: r?.reels.length ?? 0,
    mesures: n, mediane, seuil: minimum, selection, debut, heure, rythme, calendrier: calendrier(selection, debut, heure),
    angles: ANGLES_REELS, publie: false, programme: false};
}

// Un relevé à 72 h est un cumul. On ne l'ajoute jamais au relevé à 24 h.
export function resultatEssai(x) {
  const lien = lienReel(x?.lien);
  const source = lienReel(x?.source);
  if (!lien || (x.source && !source) || source === lien) throw Error('Indique le lien de l’essai, distinct du Reel de départ.');
  if (![24, 72].includes(x.heures) || typeof x.angle !== 'string' || !Object.hasOwn(ANGLES_REELS, x.angle)) throw Error('Choisis une variante et un relevé à 24 h ou à 72 h.');
  const m = mesures(x);
  if (chiffres.some(k => x[k] != null && m[k] == null) || chiffres.every(k => m[k] == null)) throw Error('Indique au moins un chiffre Instagram. Laisse vide ce qui est inconnu.');
  if (m.portee != null && m.abonnements > m.portee) throw Error('Vérifie les abonnements et la portée du Reel.');
  return {lien, source, angle:x.angle, heures:x.heures, ...m};
}

export function bilanEssais(lignes) {
  const parLien = new Map();
  for (const x of Array.isArray(lignes) ? lignes.slice(-1000) : []) {
    try {
      const l = resultatEssai(x);
      parLien.set(l.lien + l.heures, l);
    } catch { /* une ancienne ligne illisible ne devient jamais une mesure */ }
  }
  return [24, 72].map(heures => {
    const essais = [...parLien.values()].filter(x => x.heures === heures)
      .sort((a,b) => (b.abonnements_pour_mille ?? -1) - (a.abonnements_pour_mille ?? -1) || (b.abonnements ?? -1) - (a.abonnements ?? -1));
    const attribues = essais.filter(x => x.abonnements != null);
    // Deux vues d'un même essai, deux sources différentes ou deux portées
    // inconnues ne permettent jamais de départager deux variantes.
    const groupes = new Map();
    for (const x of essais) {
      if (!x.source || x.abonnements_pour_mille == null) continue;
      if (!groupes.has(x.source)) groupes.set(x.source, []);
      groupes.get(x.source).push(x);
    }
    const comparaisons = [];
    for (const [source, groupe] of groupes) {
      if (new Set(groupe.map(x=>x.angle)).size < 2) continue;
      const {angle, abonnements, portee, abonnements_pour_mille} = groupe[0];
      comparaisons.push({source, nombre:groupe.length, angle, abonnements, portee, abonnements_pour_mille,
        egalite:groupe[1].abonnements_pour_mille===abonnements_pour_mille});
    }
    return {heures, essais, comparaisons, mesures: attribues.length,
      abonnements: attribues.length ? attribues.reduce((n,x) => n + x.abonnements, 0) : null};
  });
}
