// Les outils des agents partagent les propositions, les images et le choix de l'atelier des miniatures.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {RACINE_APP} from './moteurs.mjs';
import {ouvrirToile} from './toile.mjs';
import {espaceDuProjet, cheminLogo} from './espaces.mjs';
import {etatMiniatures, proposerMiniatures, imageMiniature, choisirMiniature, reglerImport} from './miniatures.mjs';
import {lireReglages} from './reglages.mjs';

function cibleDuProjet(P, a) {
  if (a.video && a.sequence) throw new Error('Choisis soit le fichier vidéo, soit la séquence.');
  return a.video ? {video: a.video} : {sequence: a.sequence ?? P.d.sequence};
}
function verifierContexte(s, a) {
  if (a.contexte !== s.contexte) throw new Error('Le projet, la vidéo ou son espace a changé. Relis etat_miniatures.');
}
function resume(P, cible, s) {
  const espace = espaceDuProjet(P), lot = s.propositions;
  return {...cible, contexte: s.contexte, espace: s.espace, direction: s.direction,
    marque: {couleurs: espace.marque?.couleurs || [], polices: espace.marque?.polices || [], logo: !!cheminLogo(espace)},
    en_cours: !!s.etape, demande: s.demande, etape: s.etape, erreur: s.erreur, automatique: s.automatique, format_automatique: s.format_automatique,
    lot: lot?.lot ?? null, format: lot?.format ?? null, dimensions: lot?.dimensions ?? null, avis: lot?.avis || '',
    propositions: (lot?.variantes || []).map((v, i) => ({numero: i + 1, nom: v.nom, textes: v.calques.filter((c) => c.type === 'texte').map((c) => c.texte), avec_decor: !!v.decor})),
    choisie: s.choisie ? {nom: s.choisie.nom_image, source: s.choisie.source, textes: s.choisie.textes, lot: s.choisie.lot, numero: Number.isInteger(s.choisie.indice) ? s.choisie.indice + 1 : null} : null};
}

// Quand la fenêtre est fermée, le navigateur du moteur de rendu dessine les mêmes calques et charge les mêmes polices.
async function jpegSansFenetre(P, cible, lot, recette, sources) {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-miniature-mcp-'));
  let toile;
  try {
    const adresses = {};
    for (const id of sources) {
      const source = imageMiniature(P, cible, lot, id), nom = path.basename(source);
      fs.copyFileSync(source, path.join(dossier, nom)); adresses[id] = nom;
    }
    for (const f of ['miniatures.js', 'moteur.js']) fs.copyFileSync(path.join(RACINE_APP, 'public', f), path.join(dossier, f));
    fs.writeFileSync(path.join(dossier, 'dessin.json'), JSON.stringify({recette, adresses}));
    const page = path.join(dossier, 'index.html');
    fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><title>Miniature</title>');
    toile = await ouvrirToile({page, largeur: recette.dimensions[0], hauteur: recette.dimensions[1]});
    return await toile.evaluer("(async () => { const {jpegMiniature} = await import('./miniatures.js'); const {recette, adresses} = await (await fetch('dessin.json')).json(); return jpegMiniature(recette, adresses); })()");
  } finally {
    try { await toile?.fermer(); } finally { fs.rmSync(dossier, {recursive: true, force: true, maxRetries: 3}); }
  }
}

async function rendreProposition(P, cible, s, a, porte) {
  const lot = s.propositions;
  if (!lot || a.lot !== lot.lot) throw new Error('Les propositions ont changé. Relis etat_miniatures.');
  const indice = a.numero - 1;
  if (!Number.isInteger(a.numero) || !lot.variantes[indice]) throw new Error('Choisis un numéro de proposition dans etat_miniatures.');
  const composition = lot.variantes[indice], calques = composition.calques.filter((c) => c.type === 'texte');
  if (a.textes !== undefined && (!Array.isArray(a.textes) || a.textes.length !== calques.length || a.textes.some((t) => typeof t !== 'string' || t.length > 120))) throw new Error('Donne un texte de 120 caractères au plus par titre de la proposition.');
  const precedente = s.choisie?.lot === a.lot && s.choisie.indice === indice ? s.choisie : null;
  const textes = a.textes ?? precedente?.textes ?? calques.map((c) => c.texte);
  calques.forEach((c, i) => { c.texte = textes[i] ?? c.texte; });
  if ((a.avec_decor ?? precedente?.avec_decor) === false) composition.decor = null;
  const recette = {composition, dimensions: lot.dimensions};
  const sources = [...new Set(composition.calques.filter((c) => c.type === 'image').map((c) => c.source))];
  if (composition.decor) sources.push('decor');
  const image = porte.vivante?.() ? (await porte.fenetre('dessiner_miniature', {cible, lot: a.lot, recette, sources})).jpeg : await jpegSansFenetre(P, cible, a.lot, recette, sources);
  if (!image?.startsWith('data:image/jpeg;base64,')) throw new Error('Le dessin de la miniature a échoué.');
  return {contexte: s.contexte, lot: a.lot, indice, textes, avec_decor: !!composition.decor, image};
}

export function outilsMiniatures(projet) {
  function demander(a, composer) {
    const P = projet(), cible = cibleDuProjet(P, a), s = etatMiniatures(P, cible);
    verifierContexte(s, a);
    if (s.etape) throw new Error('Une demande est déjà en cours. Consulte etat_miniatures.');
    const moteur = a.ia === 'chatgpt' ? 'codex' : a.ia ?? lireReglages().ia_moteur;
    if (moteur && !['claude', 'codex', 'gemini'].includes(moteur)) throw new Error('IA inconnue.');
    const direction = a.direction ?? s.direction, references = a.references ?? [];
    if (!Array.isArray(references) || references.length > 3 || references.some((id) => !/^M\d+$/.test(id) || P.media(id)?.type !== 'image')) throw new Error('Choisis jusqu’à trois photos de référence dans le projet.');
    if (composer && (!Array.isArray(a.propositions) || a.propositions.length < 2 || a.propositions.length > 3 || !Array.isArray(a.photos) || !a.photos.length || a.photos.length > 10)) throw new Error('Donne de une à dix photos et deux ou trois compositions en calques.');
    const mode = a.mode ?? (direction || references.length ? 'personnelle' : 'libre');
    const lot = proposerMiniatures(P, cible, {contexte: s.contexte, format: a.format ?? 'paysage', mode, direction, moteur,
      souhait: a.souhait, avec_decor: a.avec_decor === true, memoriser: a.memoriser === true}, [],
      {references: mode === 'personnelle' ? references : [], ...(composer ? {photos: a.photos, propositions: a.propositions} : {})});
    return {texte: 'Demande lancée. Consulte etat_miniatures jusqu’à la fin, puis voir_miniature pour regarder chaque proposition.', donnees: {...cible, contexte: s.contexte, demande: lot}};
  }
  return {
    etat_miniatures(a) {
      const P = projet(), cible = cibleDuProjet(P, a), s = etatMiniatures(P, cible);
      return {texte: s.erreur || s.etape || 'Miniatures de la vidéo.', donnees: resume(P, cible, s)};
    },
    proposer_miniatures(a) { return demander(a, false); },
    composer_miniatures(a) { return demander(a, true); },
    async voir_miniature(a, porte = {}) {
      const P = projet(), cible = cibleDuProjet(P, a), s = etatMiniatures(P, cible);
      if (a.contexte !== undefined) verifierContexte(s, a);
      if (a.numero == null && !a.lot) return {texte: 'Miniature choisie.', image: {type: 'image/jpeg', data: fs.readFileSync(imageMiniature(P, cible, null, 'choisie')).toString('base64')}};
      const r = await rendreProposition(P, cible, s, a, porte);
      if (projet() !== P || etatMiniatures(P, cible).propositions?.lot !== a.lot) throw new Error('Les propositions ont changé. Relis etat_miniatures.');
      return {texte: 'Proposition ' + a.numero + '.', image: {type: 'image/jpeg', data: r.image.slice('data:image/jpeg;base64,'.length)}};
    },
    async choisir_miniature(a, porte = {}) {
      const P = projet(), cible = cibleDuProjet(P, a), s = etatMiniatures(P, cible);
      verifierContexte(s, a);
      const r = await rendreProposition(P, cible, s, a, porte);
      if (projet() !== P) throw new Error('Le projet ouvert a changé.');
      const choix = await choisirMiniature(P, cible, r);
      return {texte: 'Miniature enregistrée pour cette vidéo.', donnees: {...cible, lot: choix.lot, numero: a.numero, textes: choix.textes}};
    },
    regler_miniatures_apres_import(a) {
      const P = projet(), cible = cibleDuProjet(P, a), s = etatMiniatures(P, cible);
      if (typeof a.actif !== 'boolean') throw new Error('Indique si les propositions automatiques doivent être activées.');
      reglerImport(P, cible, {contexte: a.contexte, actif: a.actif, format: a.format ?? s.format_automatique ?? 'paysage'});
      return {texte: a.actif ? 'Propositions activées pour les prochains imports de cette séquence.' : 'Propositions automatiques désactivées.'};
    },
  };
}
