// Dérush — l'association derrière Dérush (YABAÏ) : ce que l'app en dit, les dons, le contact, « Signaler un bug ».
//
// - Ce qui est dit de l'association (son histoire, ses photos, ses réseaux, ses pages de don) est dans asso.json, à la
//   racine du dépôt : un seul fichier à tenir à jour.
// - Les dons passent par HelloAsso. La clé de l'API HelloAsso ne peut pas vivre dans une app que tout le monde peut
//   lire : c'est le site de l'association (www.yabai.fr) qui la garde et qui publie la liste de ses cagnottes
//   (helloassoSync.getDonationCampaigns). Dérush lit cette liste, au plus une fois par heure et seulement quand la
//   fenêtre « Soutenir » s'ouvre : une cagnotte ouverte sur HelloAsso apparaît toute seule, une cagnotte finie s'en va.
//   Le paiement se fait sur la page de HelloAsso, dans le navigateur : aucune carte ne passe par Dérush.
// - Le don libre (sans cagnotte) se fait comme sur la page « Faire un don » du site : la personne choisit son montant
//   dans Dérush, le site crée le paiement chez HelloAsso (HelloAsso Checkout, `donations.create`) et rend l'adresse
//   de la page de paiement, que Dérush ouvre dans le navigateur. Le prénom, le nom et l'adresse e-mail donnés pour ce
//   don vont au site puis à HelloAsso (qui envoie le reçu) : Dérush ne les garde pas.
// - Seules les pages HelloAsso de l'association sont acceptées comme page de don (DEBUT_DON), d'où qu'elles viennent,
//   et seule une adresse helloasso.com est acceptée comme page de paiement.
// - Le contact et « Signaler un bug » passent par le formulaire de contact du site (contact.sendMessage), qui écrit à
//   l'équipe : rien ne part sans le clic « Envoyer » de la personne, qui voit avant ce qui est envoyé.
// - Le récit (asso.json, `recit`) raconte comment chaque groupe a financé son voyage : ses chiffres sont ceux que
//   l'association publie ou donne elle-même, jamais des montants calculés par Dérush.
// - Un projet en cours peut être illustré (asso.json, `dons.projets[]`) : son logo (un fichier de public/marque, ou
//   une image du site), ses images (l'affiche de la cagnotte et ses photos, chez HelloAsso ou sur le site), quelques
//   faits (dates, lieu…) et ses vidéos. Tout est chargé à l'ouverture de « Soutenir », rien au démarrage : seul le
//   logo rangé dans public/marque sert à la bannière de l'accueil.
// - Revolut (asso.json, `dons.revolut`) : l'association est aussi sur Revolut Donations. Le don s'y fait dans l'app
//   Revolut, sur le téléphone : Dérush montre un code QR (lib/qr.mjs) et ouvre l'adresse dans le navigateur. Seule une
//   page de don de revolut.com est acceptée (PAGE_REVOLUT).
import fs from 'node:fs';
import path from 'node:path';
import {RACINE_APP, DOSSIER_SUPPORT} from './moteurs.mjs';
import {VERSION} from './commun.mjs';
import {lireJson, ecrireJson} from './outils.mjs';
import {lireReglages, changerReglages} from './reglages.mjs';
import {nettoyer} from './journal.mjs';
import {cheminQr} from './qr.mjs';

const FICHIER = path.join(RACINE_APP, 'asso.json');
/** Seulement les liens publics obtenus par YABAÏ. Un compte existant, une clé ou une invitation privée n'y ont pas leur place. */
export function liensAffilies(contenu = lireJson(FICHIER)) {
  const liens = contenu?.liensAffilies;
  const admis = {};
  if (!liens || typeof liens !== 'object' || Array.isArray(liens)) return admis;
  const lien = Object.hasOwn(liens, 'elevenlabs') && liens.elevenlabs;
  if (typeof lien === 'string' && /^https:\/\/try\.elevenlabs\.io\/[a-zA-Z0-9_-]{1,80}$/.test(lien)) admis.elevenlabs = lien;
  // Chez Dub, le chemin désigne le bénéficiaire. Seul celui de YABAÏ est admis, sans paramètre.
  if (Object.hasOwn(liens, 'treg') && liens.treg === 'https://go.treg.to/yabai') admis.treg = liens.treg;
  // Seul le lien principal fourni à YABAÏ est éligible. Aucun autre identifiant ni paramètre.
  if (Object.hasOwn(liens, 'higgsfield') && liens.higgsfield === 'https://higgsfield.ai?fpr=tarik-bcf3cc') admis.higgsfield = liens.higgsfield;
  return admis;
}

/** Une inscription ne mène jamais à une clé, à une invitation ou à un espace privé. */
export function inscriptionHiggsfield(adresse) {
  return adresse === 'https://higgsfield.ai/' ||
    (typeof adresse === 'string' && adresse === liensAffilies().higgsfield);
}

const cache = () => path.join(DOSSIER_SUPPORT, 'asso-campagnes.json');
const API = () => (process.env.DERUSH_ASSO_API || 'https://www.yabai.fr/api/trpc').replace(/\/+$/, '');
const UNE_HEURE = 3600e3;
const UN_JOUR = 24 * UNE_HEURE;
/** Le seul début d'adresse accepté pour un don : les pages HelloAsso de l'association. */
export const DEBUT_DON = 'https://www.helloasso.com/associations/yabai/';
/** La seule forme d'adresse acceptée pour Revolut : une page de don de revolut.com (« /app/donations/<identifiant> »). */
export const PAGE_REVOLUT = /^https:\/\/(?:www\.)?revolut\.com\/app\/donations\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HOTES_PHOTOS = ['www.yabai.fr', 'yabai.fr', 'cdn.helloasso.com'];
/** Les photos que le site de l'association range chez ImageKit : seulement son propre dossier. */
const DEBUT_IMAGEKIT = 'https://ik.imagekit.io/tnefgb1lg/';
const HOTES_VIDEOS = ['instagram.com', 'youtube.com', 'youtu.be', 'tiktok.com'];
const ICONES_FAITS = ['calendrier', 'lieu', 'avion', 'outil', 'groupe', 'coeur'];
const HOTES_RESEAUX = {instagram: 'instagram.com', tiktok: 'tiktok.com', youtube: 'youtube.com', linkedin: 'linkedin.com', facebook: 'facebook.com', x: 'x.com', threads: 'threads.net', twitch: 'twitch.tv'};

const texte = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const https = (v, hotes = null) => {
  try {
    const u = new URL(String(v));
    if (u.protocol !== 'https:') return null;
    if (hotes && !hotes.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))) return null;
    return u.href;
  } catch { return null; }
};
// « .. » est déjà résolu par la lecture de l'adresse ; écrit avec une barre encodée (« ..%2f »), il ne l'est pas, et un
// serveur qui la décode sortirait du dossier de l'association : aucune page de don n'en porte, elles sont refusées
const pageDon = (v) => { const u = https(v); return u && u.startsWith(DEBUT_DON) && !/%(?:2f|5c)/i.test(new URL(u).pathname) ? u : null; };
const pageRevolut = (v) => { const u = https(v, ['revolut.com']); return u && PAGE_REVOLUT.test(u) ? u : null; };
// où regarder dans une photo recadrée en paysage (« 50% 30% ») : rien d'autre qu'une position n'entre dans le style
const cadre = (v) => (/^\d{1,3}% \d{1,3}%$/.test(String(v ?? '')) ? String(v) : null);
/**
 * Une photo : sur le site de l'association, chez HelloAsso, ou dans le dossier ImageKit du site. Ce dossier se
 * compare sur l'adresse normalisée : écrit « …/tnefgb1lg/../autre-compte/ », il menait au dossier d'un autre compte.
 */
const photo = (v) => { const u = https(v, HOTES_PHOTOS); if (u) return u; const ik = https(v, ['ik.imagekit.io']); return ik?.startsWith(DEBUT_IMAGEKIT) ? ik : null; };
// `affiche` : une image faite pour être vue entière (une affiche, avec son propre texte) : ni zoom, ni légende posée dessus
const image = (p) => { const src = photo(p?.src); return src ? {src, legende: texte(p.legende, 120), credit: texte(p.credit, 40), cadre: cadre(p.cadre), affiche: p.affiche === true} : null; };
/** Le logo d'un projet : un fichier de public/marque (montré sans réseau), ou une image du site de l'association. */
const logoProjet = (v) => (/^\/marque\/[a-z0-9-]+\.(webp|png|svg)$/.test(String(v ?? '')) ? String(v) : https(v, ['yabai.fr']));
/** Une image de HelloAsso, demandée à une taille raisonnable (l'affiche d'une cagnotte pèse sinon près de 2 Mo). */
const allegee = (v) => { try { const u = new URL(v); if (u.hostname !== 'cdn.helloasso.com') return v; u.search = '?width=920&img_format=webp&quality=80'; return u.href; } catch { return null; } };
// La fin d'une collecte : le jour seul (« 2027-01-30 »), ou l'instant exact, rendu sous sa forme ISO et jamais tel
// que le site l'écrit. Une date avec une espace (« 2020-01-01 00:00:00 ») restait illisible pour joursRestants, et la
// collecte finie passait pour ouverte ; ce que le moteur tolère après la date (un texte entre parenthèses) arrivait
// jusqu'à la page.
const jour = (v) => {
  const s = String(v ?? '').trim().slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : new Date(t).toISOString();
};

/**
 * Ce que l'app dit de l'association (asso.json), relu et borné : un fichier abîmé ne casse jamais l'interface.
 * `contenu` : un autre contenu que le fichier (pour les essais).
 */
export function lireAsso(contenu = null) {
  const j = contenu ?? lireJson(FICHIER) ?? {};
  const don = (d) => {
    const lien = pageDon(d?.lien);
    return lien ? {titre: texte(d.titre, 120), texte: texte(d.texte, 400), bouton: texte(d.bouton, 40) || 'Faire un don', lien} : null;
  };
  const r = j.recit && typeof j.recit === 'object' ? j.recit : {};
  const etapes = (Array.isArray(r.etapes) ? r.etapes : []).map((e) => ({
    quand: texte(e?.quand, 60), montant: Number.isFinite(e?.montant) && e.montant > 0 && e.montant < 1e7 ? Math.round(e.montant) : null,
    mention: texte(e?.mention, 24), texte: texte(e?.texte, 420), suite: e?.suite === true, projet: texte(e?.projet, 120),
  })).filter((e) => e.quand && e.texte).slice(0, 4);
  const lienRevolut = pageRevolut(j.dons?.revolut?.lien);
  return {
    nom: texte(j.nom, 40) || 'YABAÏ', devise: texte(j.devise, 80), accroche: texte(j.accroche, 80), lieu: texte(j.lieu, 80), rna: texte(j.rna, 20),
    site: https(j.site, ['yabai.fr']) ?? 'https://www.yabai.fr', contact: /^[\w.+-]+@yabai\.fr$/.test(j.contact ?? '') ? j.contact : 'contact@yabai.fr',
    depot: https(j.depot, ['github.com']) ?? 'https://github.com/toyrek/derush',
    recit: {titre: texte(r.titre, 80), titre_fort: texte(r.titre_fort, 80), intro: texte(r.intro, 500), etapes},
    mission: texte(j.mission, 500),
    fiscal: texte(j.fiscal, 300), paiement: texte(j.paiement, 400),
    dons: {
      asso: don(j.dons?.asso),
      projets: (Array.isArray(j.dons?.projets) ? j.dons.projets : []).map((p) => {
        const d = don(p);
        if (!d) return null;
        return {
          ...d, texte: texte(p.texte, 420), slug: texte(p.slug, 120), objectif: Number.isFinite(p.objectif) && p.objectif > 0 ? Math.round(p.objectif) : null, fin: jour(p.fin),
          logo: logoProjet(p.logo), devise: texte(p.devise, 60),
          images: (Array.isArray(p.images) ? p.images : []).map(image).filter(Boolean).slice(0, 6),
          faits: (Array.isArray(p.faits) ? p.faits : []).map((f) => ({icone: ICONES_FAITS.includes(f?.icone) ? f.icone : 'coeur', texte: texte(f?.texte, 48)})).filter((f) => f.texte).slice(0, 5),
          videos: (Array.isArray(p.videos) ? p.videos : []).map((x) => { const lien = https(x?.lien, HOTES_VIDEOS); return lien ? {titre: texte(x.titre, 40), lien} : null; }).filter((x) => x && x.titre).slice(0, 3),
        };
      }).filter(Boolean).slice(0, 4),
      revolut: lienRevolut ? {titre: texte(j.dons.revolut.titre, 60) || 'Aussi sur Revolut', accroche: texte(j.dons.revolut.accroche, 80), texte: texte(j.dons.revolut.texte, 240), bouton: texte(j.dons.revolut.bouton, 40) || 'Ouvrir la page de Revolut', lien: lienRevolut} : null,
    },
    reseaux: (Array.isArray(j.reseaux) ? j.reseaux : []).map((r) => {
      const hote = HOTES_RESEAUX[r?.id];
      const lien = hote ? https(r.lien, [hote]) : null;
      return lien ? {id: r.id, nom: texte(r.nom, 30), compte: texte(r.compte, 40), lien} : null;
    }).filter(Boolean).slice(0, 6),
    photos: (Array.isArray(j.photos) ? j.photos : []).map(image).filter(Boolean).slice(0, 12),
  };
}

/** Les cagnottes et formulaires de don publiés par le site : relus et bornés, les pages hors HelloAsso écartées. */
export function lireCampagnes(liste) {
  if (!Array.isArray(liste)) return [];
  return liste.slice(0, 12).map((c) => {
    const lien = pageDon(c?.url);
    if (!lien) return null;
    return {
      slug: texte(String(c.slug ?? ''), 120), titre: texte(c.title, 160), texte: texte(c.description, 400), lien,
      image: https(c.image, ['cdn.helloasso.com']), fin: jour(c.endDate),
      genre: lien.includes('/collectes/') ? 'collecte' : 'don',
      // Les montants (goal, currentAmount) ne sont pas repris : le site rend aujourd'hui « goal: null » et 0 pour une
      // cagnotte qui a un objectif, et leur unité (euros ou centimes) n'est pas établie. Un compteur faux sur une
      // collecte serait pire que pas de compteur : l'objectif affiché vient de asso.json.
    };
  }).filter((c) => c && c.titre);
}

let enCours = null;
/**
 * La liste des cagnottes en direct, gardée une heure : {le, liste, source}. `source` : 'direct', 'memoire' (moins d'une
 * heure), 'ancien' (le site ne répond pas : la dernière liste connue), 'aucune' (jamais lue). Ne lève jamais d'erreur.
 */
export async function campagnes({force = false} = {}) {
  const garde = lireJson(cache());
  const valable = garde && Array.isArray(garde.liste) && Number.isFinite(garde.le);
  // une liste datée du futur (l'horloge a été avancée, puis remise à l'heure) n'est pas « de moins d'une heure »
  if (!force && valable && Math.abs(Date.now() - garde.le) < UNE_HEURE) return {...garde, source: 'memoire'};
  if (enCours) return enCours;
  enCours = (async () => {
    try {
      const r = await fetch(`${API()}/helloassoSync.getDonationCampaigns`, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(8000)});
      if (!r.ok) throw new Error(`réponse ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j?.result?.data?.json)) throw new Error('Liste de collectes indisponible.');
      const neuf = {le: Date.now(), liste: lireCampagnes(j.result.data.json)};
      try { fs.mkdirSync(DOSSIER_SUPPORT, {recursive: true}); ecrireJson(cache(), neuf); } catch { /* dossier en lecture seule */ }
      return {...neuf, source: 'direct'};
    } catch {
      return valable ? {...garde, source: 'ancien'} : {le: 0, liste: [], source: 'aucune'};
    } finally { enCours = null; }
  })();
  return enCours;
}

/** Les jours pleins qui restent avant la fin (un jour seul compte jusqu'à son dernier instant) ; négatif : c'est fini. */
const joursRestants = (fin) => { if (!fin) return null; const t = Date.parse(/T/.test(fin) ? fin : `${fin}T23:59:59`); return Number.isFinite(t) ? Math.floor((t - Date.now()) / UN_JOUR) : null; };

/**
 * Ce que la fenêtre « Soutenir » montre : l'association, le don libre, et les projets en cours (les cagnottes
 * ouvertes sur HelloAsso, avec ce que asso.json en dit ; sans réponse du site, celles de asso.json qui ne sont pas
 * finies). `direct` : la liste vient de HelloAsso (par le site) à l'instant ou depuis moins d'une heure.
 */
export async function soutien({force = false, rapide = false} = {}) {
  const a = lireAsso();
  // La fenêtre peut ouvrir la fiche connue pendant que le site actualise la liste.
  // Une collecte non vérifiée est présentée comme telle, sans compte à rebours.
  let delai;
  const lecture = campagnes({force});
  const c = rapide && !force ? await Promise.race([lecture, new Promise((fin) => {
    delai = setTimeout(() => {
      const garde = lireJson(cache());
      fin(garde && Array.isArray(garde.liste) && Number.isFinite(garde.le)
        ? {...garde, source: 'ancien'} : {le: 0, liste: [], source: 'aucune'});
    }, 650);
  })]).finally(() => clearTimeout(delai)) : await lecture;
  const connus = new Map(a.dons.projets.map((p) => [p.slug, p]));
  const vivant = (p) => { const j = joursRestants(p.fin); return j == null || j >= 0; };
  let projets;
  if (c.source === 'aucune') projets = a.dons.projets.filter(vivant);
  else {
    projets = c.liste.filter((x) => x.genre === 'collecte' && vivant(x)).map((x) => {
      const k = connus.get(x.slug);
      return {slug: x.slug, titre: k?.titre || x.titre, texte: k?.texte || x.texte, bouton: k?.bouton || 'Participer à la cagnotte', lien: x.lien, image: x.image ? allegee(x.image) : null, objectif: k?.objectif ?? null, fin: x.fin ?? k?.fin ?? null,
        logo: k?.logo ?? null, devise: k?.devise ?? '', images: k?.images ?? [], faits: k?.faits ?? [], videos: k?.videos ?? []};
    }).filter(vivant);
    // Le premier projet de l'association encore ouvert garde la priorité.
    const ordre = (p) => connus.has(p.slug) ? a.dons.projets.findIndex((k) => k.slug === p.slug) : connus.size;
    projets.sort((a, b) => ordre(a) - ordre(b));
  }
  // le don libre : celui de asso.json ; s'il a été fermé sur HelloAsso et qu'un autre est ouvert, c'est l'autre
  let asso = a.dons.asso;
  if (c.source !== 'aucune') {
    const ouverts = c.liste.filter((x) => x.genre === 'don' && vivant(x));
    if (ouverts.length && !ouverts.some((x) => x.lien === asso?.lien)) asso = {...(asso ?? {titre: `L’association ${a.nom}`, texte: '', bouton: 'Faire un don'}), lien: ouverts[0].lien};
  }
  // l'étape « la suite » du récit parle d'un projet en cours (`projet` : sa cagnotte) : s'il n'est pas ouvert, elle s'efface
  const recit = {...a.recit, etapes: a.recit.etapes.filter((e) => !e.suite || projets.some((p) => !e.projet || p.slug === e.projet))};
  // Revolut : le don se fait dans l'app, sur le téléphone, d'où le code QR (null si l'adresse ne tient pas dans un code)
  const revolut = a.dons.revolut ? {...a.dons.revolut, qr: cheminQr(a.dons.revolut.lien)} : null;
  return {
    asso: {nom: a.nom, devise: a.devise, accroche: a.accroche, lieu: a.lieu, site: a.site, contact: a.contact, recit, mission: a.mission, fiscal: a.fiscal, paiement: a.paiement},
    dons: {asso, projets: projets.map((p) => ({...p, jours: joursRestants(p.fin)})), revolut},
    reseaux: a.reseaux, photos: a.photos, depot: a.depot,
    // le don libre : les montants proposés (ceux de la page de don du site), le plus petit et le plus grand acceptés
    libre: {montants: MONTANTS_DON, min: DON_MIN, max: DON_MAX, deduction: 0.66},
    direct: c.source === 'direct' || c.source === 'memoire', lu_le: c.le || null,
  };
}

/** La bannière de l'accueil : montrée, sauf si la personne l'a fermée (elle revient au bout de 30 jours). */
export function etatBanniere() {
  const jusqua = Date.parse(lireReglages().dons_masque_jusqua ?? '');
  const a = lireAsso();
  // Aucune requête au démarrage. Si la dernière visite a constaté une fermeture,
  // ne plus annoncer le projet en accueil, même si sa date prévue est plus tard.
  const garde = lireJson(cache());
  const dernieres = Array.isArray(garde?.liste) && Number.isFinite(garde.le) ? garde.liste : null;
  // Les jours annoncés se comptent sur la date qui garde le projet : celle de HelloAsso quand elle est connue (une
  // collecte prolongée ou raccourcie), comme dans « Soutenir ». Celle de asso.json annonçait un autre nombre de jours.
  let fin = null;
  const projet = a.dons.projets.find((p) => {
    const fiche = dernieres?.find((x) => x?.genre === 'collecte' && x.slug === p.slug);
    if (dernieres && !fiche) return false;
    fin = fiche?.fin ?? p.fin;
    const j = joursRestants(fin);
    return j == null || j >= 0;
  }) ?? null;
  return {montrer: !(Number.isFinite(jusqua) && jusqua > Date.now()), nom: a.nom, depot: a.depot, projet: projet ? {titre: projet.titre, jours: joursRestants(fin), logo: projet.logo?.startsWith('/marque/') ? projet.logo : null} : null};
}
export function masquerBanniere(jours = 30) {
  changerReglages({dons_masque_jusqua: new Date(Date.now() + Math.min(365, Math.max(1, jours)) * UN_JOUR).toISOString()});
  return etatBanniere();
}

// ——— le don libre : un montant choisi dans Dérush, payé sur HelloAsso (sans cagnotte) ———
/** Les montants proposés (les mêmes que sur la page de don du site), et les bornes d'un don fait depuis Dérush. */
export const MONTANTS_DON = [5, 10, 20, 50, 100];
export const DON_MIN = 1;
export const DON_MAX = 20000;
/** Une page de paiement : seulement chez HelloAsso, en https. */
const pagePaiement = (v) => https(v, ['helloasso.com']);

/**
 * Crée un don libre et rend l'adresse de sa page de paiement : {lien, montant}. Comme la page « Faire un don » du
 * site : le site crée le paiement chez HelloAsso au montant choisi (`donations.create`), HelloAsso encaisse et envoie
 * le reçu. `anonyme` : le nom donné à HelloAsso est « Donateur Anonyme » (l'adresse e-mail reste nécessaire pour le
 * reçu). Rien n'est gardé par Dérush. Lève une erreur lisible ; `e.repli.lien` est alors la page de don de HelloAsso.
 */
export async function creerDon({montant, prenom, nom, email, message = '', anonyme = false}) {
  const a = lireAsso();
  const refus = (t) => Object.assign(new Error(t), {repli: {lien: a.dons.asso?.lien ?? null, email: a.contact}});
  const euros = typeof montant === 'number' ? montant : Number(String(montant ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(euros) || euros < DON_MIN) throw new Error(`Un don commence à ${DON_MIN} €.`);
  if (euros > DON_MAX) throw new Error(`Au-delà de ${DON_MAX.toLocaleString('fr-FR')} €, écris-nous à ${a.contact} : on le fait ensemble.`);
  const centimes = Math.round(euros * 100);
  const p = texte(prenom, 60);
  const n = texte(nom, 60);
  const e = adresse(email);
  if (!anonyme && (p.length < 2 || n.length < 2)) throw new Error('Donne ton prénom et ton nom, ou coche « Don anonyme ».');
  if (!e) throw new Error('Donne une adresse e-mail valable : HelloAsso t’y envoie ton reçu.');
  const mot = texte(message, 300);
  let r;
  try {
    r = await fetch(`${API()}/donations.create?batch=1`, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'},
      // comme la page de don du site : le reçu fiscal est fait par HelloAsso, pas de don mensuel
      body: JSON.stringify({0: {json: {amount: centimes, donorFirstName: anonyme ? 'Donateur' : p, donorLastName: anonyme ? 'Anonyme' : n, donorEmail: e, ...(mot ? {message: mot} : {}), isAnonymous: !!anonyme, wantsFiscalReceipt: false, isRecurring: false}}}),
      signal: AbortSignal.timeout(25000)});
  } catch {
    throw refus('Le paiement n’a pas pu être préparé : internet ne répond pas. Réessaie, ou passe par la page HelloAsso de l’association.');
  }
  let j = null;
  try { j = await r.json(); } catch { /* une réponse qui n'est pas du JSON */ }
  const un = Array.isArray(j) ? j[0] : j;
  const lien = r.ok ? pagePaiement(un?.result?.data?.json?.url) : null;
  if (lien) return {lien, montant: centimes / 100};
  if (r.status === 429) throw refus('Trop de demandes depuis cette connexion. Réessaie dans un moment, ou passe par la page HelloAsso de l’association.');
  throw refus(`Le paiement n’a pas pu être préparé (le site de l’association répond ${r.status}). Passe par la page HelloAsso de l’association.`);
}

// ——— écrire à l'équipe : le formulaire de contact du site ———
const adresse = (v) => (/^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,}$/.test(String(v ?? '').trim()) ? String(v).trim() : null);

/**
 * Envoie un message à l'équipe par le formulaire de contact du site (elle le reçoit par e-mail, et peut répondre à
 * l'adresse donnée). Lève une erreur lisible si le message ne peut pas partir ; `e.repli` dit alors comment écrire
 * autrement. Rien de ce que la personne écrit n'est gardé par Dérush.
 */
export async function envoyerMessage({nom, email, sujet, message}) {
  const a = lireAsso();
  const n = texte(nom, 80);
  const e = adresse(email);
  const s = texte(sujet, 140).replace(/[\r\n]+/g, ' ');
  const m = texte(message, 12000);
  if (n.length < 1) throw new Error('Dis-nous ton nom ou ton pseudo.');
  if (!e) throw new Error('Donne une adresse e-mail valable : c’est là qu’on te répond.');
  if (!s) throw new Error('Il manque le sujet.');
  if (m.length < 10) throw new Error('Ton message est trop court : écris au moins une phrase.');
  const refus = (texteErreur) => Object.assign(new Error(texteErreur), {repli: {email: a.contact}});
  let r;
  try {
    r = await fetch(`${API()}/contact.sendMessage?batch=1`, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'},
      body: JSON.stringify({0: {json: {name: n, email: e, subject: s, message: m}}}), signal: AbortSignal.timeout(20000)});
  } catch {
    throw refus(`Le message n’est pas parti : internet ne répond pas. Réessaie, ou écris à ${a.contact}.`);
  }
  let j = null;
  try { j = await r.json(); } catch { /* une réponse qui n'est pas du JSON */ }
  const un = Array.isArray(j) ? j[0] : j;
  if (r.ok && un?.result) return {ok: true};
  if (r.status === 429) throw refus(`Trop de messages envoyés depuis cette connexion en une heure. Réessaie plus tard, ou écris à ${a.contact}.`);
  let dit = String(un?.error?.json?.message ?? un?.error?.message ?? j?.error ?? '');
  // le site détaille ce qu'il refuse dans une liste : on n'en garde que les phrases
  try { const liste = JSON.parse(dit); if (Array.isArray(liste)) dit = liste.map((x) => x?.message).filter(Boolean).join(' '); } catch { /* déjà une phrase */ }
  dit = dit.slice(0, 200);
  if (r.status === 400 && dit) throw refus(/email/i.test(dit) ? 'Le site refuse cette adresse e-mail : vérifie-la.' : `Le site refuse ce message : ${dit}`);
  throw refus(`Le message n’est pas parti (le site de l’association répond ${r.status}). Réessaie plus tard, ou écris à ${a.contact}.`);
}

/** Le texte d'un signalement : ce que la personne a écrit, puis le diagnostic si elle le joint. Montré tel quel avant l'envoi. */
export function texteSignalement({description, rapport = null}) {
  const d = texte(description, 4000);
  const r = rapport ? nettoyer(String(rapport)).slice(0, 7500) : '';
  return `${d}${r ? `\n\n———— Diagnostic de Dérush ————\n${r}` : ''}`;
}
/** Envoie un signalement de bug à l'équipe. */
export function signalerBug({nom, email, description, rapport = null}) {
  const d = texte(description, 4000);
  if (d.length < 10) throw new Error('Décris ce qui s’est passé en une phrase ou deux : c’est ce qui nous aide le plus.');
  const titre = d.split(/\s+/).slice(0, 9).join(' ').slice(0, 70);
  return envoyerMessage({nom, email, sujet: `[Dérush ${VERSION}] Bug : ${titre}`, message: texteSignalement({description: d, rapport})});
}
/**
 * L'adresse d'un ticket sur le dépôt (public) : le titre et le diagnostic technique seulement, sans le nom ni
 * l'adresse de la personne ; elle écrit sa description sur la page.
 */
export function lienTicket(rapport = '') {
  const a = lireAsso();
  const corps = `Ce qui s’est passé :\n\n\n———— Diagnostic de Dérush ————\n${nettoyer(String(rapport)).slice(0, 4500)}`;
  return `${a.depot}/issues/new?title=${encodeURIComponent(`[${VERSION}] `)}&body=${encodeURIComponent(corps)}`;
}
