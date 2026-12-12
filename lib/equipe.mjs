// Dérush — l'équipe du Mode Hollywood : trois IA, chacune son métier, chacune son modèle.
//   - le réalisateur : Gemini, qui voit ET entend une vidéo (lib/gemini-api.mjs) : il dérushe les rushes, propose le
//     découpage, décompose une vidéo de référence et note le montage avant qu'il parte ; ou ChatGPT, si la personne l'a
//     choisi pour regarder (un modèle qui entend : GPT-6.3 Astra, lib/oeil-chatgpt.mjs), Gemini restant son secours ;
//   - le monteur : l'IA choisie dans « Qui monte ? » (Claude, Codex ou Gemini), avec son modèle ;
//   - le graphiste : ChatGPT, par l'outil d'images de Codex (lib/graphiste.mjs) : il dessine ce qui manque.
// Quand une IA n'a plus de quota, l'équipe continue avec les deux autres :
//   - un monteur à bout passe la main à la suivante (Claude, Codex, Gemini), au départ ou en plein travail : elle reprend
//     le dossier de travail là où il en était ;
//   - sans réalisateur, le monteur regarde lui-même ses rushes, et son second regard (la planche) remplace la note ;
//   - sans graphiste, le monteur dessine en code (SVG, formes du kit, HyperFrames).
// Le crédit API de Claude n'est jamais pris par ce relais : il reste le choix de la personne, en dernier recours. Mais il
// lui est proposé : au moment d'envoyer, quand Claude est à bout, elle choisit entre l'IA qui le remplace et Claude par
// son crédit API ; choisi pour cette demande (`creditApi`), Claude reste le monteur de l'équipe.
import {lireReglages, changerReglages} from './reglages.mjs';
import {etatQuotas} from './quotas.mjs';
import {etatClaudeApi} from './claude-api.mjs';

export const ORDRE_MONTEURS = ['claude', 'codex', 'gemini'];
export const NOMS_EQUIPE = {claude: 'Claude', codex: 'Codex', gemini: 'Gemini', chatgpt: 'ChatGPT'};
const UNE_HEURE = 3600e3;
const SEUIL_SWITCH = 10; // pourcentage restant affiché sur une fenêtre commune à tous les modèles
const DIX_MINUTES = 10 * 60e3;
const FENETRES_FORFAIT = {claude: ['five_hour', 'seven_day'], codex: ['primary', 'secondary']};

/** Les IA auxquelles la personne a donné le droit de reprendre un montage avant la fin du forfait. */
export function iaDuSwitch(reglages = lireReglages()) {
  const choix = reglages.hollywood_switch;
  return ORDRE_MONTEURS.filter((m) => Array.isArray(choix) && choix.includes(m));
}

/** Part restante sur la fenêtre la plus entamée. Un simple avertissement ou une vieille mesure ne suffit pas. */
function quotaRestant(moteur, q, maintenant) {
  const x = q?.[moteur];
  const age = maintenant - Date.parse(x?.vu_le);
  if (!x?.connu || !(age >= 0 && age <= DIX_MINUTES)) return null;
  const mesures = (x.fenetres ?? []).filter((f) => FENETRES_FORFAIT[moteur]?.includes(f.id)
    && !f.recharge_passee && Number.isFinite(f.pourcent) && f.pourcent >= 0 && f.pourcent <= 100
    && (!f.vu_le || (Date.parse(f.vu_le) <= maintenant && maintenant - Date.parse(f.vu_le) <= DIX_MINUTES))
    && (!f.recharge || Date.parse(f.recharge) > maintenant));
  return mesures.length ? 100 - Math.max(...mesures.map((f) => f.pourcent)) : null;
}

/**
 * Le quota de cette IA est-il à bout en ce moment ? {recharge, estime} ou null. Un quota noté « atteint » sans heure de
 * recharge (Gemini ne la donne pas) compte pour une heure : l'IA est retentée ensuite.
 */
export function aBout(moteur, q = etatQuotas(), maintenant = Date.now()) {
  const x = q?.[moteur];
  if (!x?.connu || x.statut !== 'atteint') return null;
  if (x.recharge) return Date.parse(x.recharge) > maintenant ? {recharge: x.recharge, estime: false} : null;
  const vu = Date.parse(x.vu_le ?? '');
  if (!Number.isFinite(vu) || maintenant - vu >= UNE_HEURE) return null;
  return {recharge: new Date(vu + UNE_HEURE).toISOString(), estime: true};
}

/** L'IA qui monte à la place de `moteur` : prête, avec du quota, dans l'ordre Claude, Codex, Gemini ; sinon null. */
export function remplacant(moteur, etats, q = etatQuotas(), {autorisees = null, exclure = [], maintenant = Date.now()} = {}) {
  const disponibles = ORDRE_MONTEURS.filter((m) => m !== moteur && !exclure.includes(m) && etats?.[m]?.ok && !aBout(m, q, maintenant));
  if (autorisees === null) return disponibles[0] ?? null;
  // Gemini ne donne pas de pourcentage. Une IA explicitement cochée au quota inconnu passe après une marge confirmée.
  return disponibles.filter((m) => autorisees.includes(m)).map((ia) => ({ia, reste: quotaRestant(ia, q, maintenant)}))
    .filter(({reste}) => reste === null || reste > SEUIL_SWITCH)
    .sort((a, b) => (b.reste ?? -1) - (a.reste ?? -1))[0]?.ia ?? null;
}

const heure = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`; };
const jusqua = (b) => (b?.recharge && !b.estime ? ` jusqu’à ${heure(b.recharge)}` : '');
const liste = (x) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} et ${x.at(-1)}` : x[0] ?? '');
/** « Gemini 4 Hydrogen » → « Gemini » : le prénom de l'IA suffit dans une phrase. */
const prenom = (nom) => String(nom ?? 'Gemini').split(' ')[0];

/** L'équipe dite en une ou deux phrases : « Gemini réalise, Claude monte et ChatGPT dessine. » et ce qui manque. */
export function phraseEquipe(e) {
  // les repères de cet ordinateur regardent les rushes (personne n'a confié le regard à Gemini ou à ChatGPT) : c'est dit
  // tel quel ; le réalisateur, s'il est branché, ne donne alors que son avis sur la vidéo livrée (« Ton équipe » dit
  // comment lui confier le dérushage)
  const roles = [e.realisateur.local ? 'Cet ordinateur regarde tes rushes' : e.realisateur.pret ? `${prenom(e.realisateur.nom)} réalise` : null, `${NOMS_EQUIPE[e.monteur_effectif]} monte`, e.graphiste.pret ? 'ChatGPT dessine' : null].filter(Boolean);
  const notes = [];
  if (e.monteur.a_bout) {
    const qui = NOMS_EQUIPE[e.monteur.ia];
    const fin = jusqua(e.monteur.a_bout);
    notes.push(e.monteur.credit_api ? `${qui} n’a plus de quota${fin} : il monte avec ton crédit API, comme tu l’as choisi pour cette demande.`
      : e.monteur.remplace_par ? `${qui} n’a plus de quota${fin} : ${NOMS_EQUIPE[e.monteur.remplace_par]} monte à sa place${e.monteur.api_possible ? `, ou ${qui} avec ton crédit API si tu le choisis à l’envoi` : ''}.`
        : `${qui} n’a plus de quota${fin}, et aucune autre IA ne peut monter${e.monteur.api_possible ? ` : à l’envoi, tu peux choisir ton crédit API` : ''}.`);
  }
  if (e.monteur.restant != null) {
    const qui = NOMS_EQUIPE[e.monteur.ia];
    notes.push(`Il reste ${e.monteur.restant} % du forfait de ${qui}. ${e.monteur.remplace_par ? `Le mode Switch confie la demande à ${NOMS_EQUIPE[e.monteur.remplace_par]}.` : `${qui} continue, aucune IA de relais n’est disponible.`}`);
  }
  if (!e.realisateur.local && !e.realisateur.pret && e.realisateur.a_bout) notes.push(`${e.realisateur.oeil === 'chatgpt' ? 'ChatGPT' : 'Gemini'} n’a plus de quota${jusqua(e.realisateur.a_bout)} : le monteur regarde lui-même ses rushes.`);
  // ChatGPT choisi pour regarder, mais à bout : Gemini réalise à sa place (jamais les crédits du compte)
  if (e.realisateur.oeil === 'chatgpt' && e.realisateur.ia !== 'chatgpt' && e.realisateur.local) notes.push('ChatGPT ne peut pas regarder pour le moment : cet ordinateur regarde à sa place.');
  else if (e.realisateur.pret && e.realisateur.oeil === 'chatgpt' && e.realisateur.ia !== 'chatgpt') notes.push('ChatGPT ne peut pas regarder pour le moment : Gemini réalise à sa place.');
  if (e.graphiste.voulu && e.graphiste.connecte && e.graphiste.a_bout) notes.push(`ChatGPT n’a plus de quota${jusqua(e.graphiste.a_bout)} : le monteur dessine en code.`);
  return [`${liste(roles)}.`.replace(/^./, (c) => c.toUpperCase()), ...notes].join(' ');
}

/** Le crédit API de Claude est-il prêt (sa clé posée et acceptée) ? */
const creditPret = () => { try { return etatClaudeApi().ok === true; } catch { return false; } };
/**
 * L'équipe de ce travail. `etats` : l'état des trois IA (etatIA) ; `moteur` : celle qui doit monter ; `gemini` : ce que
 * dit etatGeminiCle (ses voies, le nom du réalisateur). Renvoie {realisateur, monteur, graphiste, monteur_effectif,
 * membres, phrase} — `monteur.remplace_par` : l'IA qui monte à sa place quand son quota est à bout.
 * `creditApi` : la personne a choisi le crédit API de Claude pour cette demande (Claude n'est pas remplacé :
 * `monteur.credit_api`) ; `api` : ce crédit est-il prêt (par défaut, lu dans Dérush) — la phrase dit alors qu'il peut
 * être choisi à l'envoi (`monteur.api_possible`).
 */
export function composerEquipe({etats, moteur = etats?.choisi ?? 'claude', gemini = null, reglages = lireReglages(), q = etatQuotas(), maintenant = Date.now(), creditApi = false, api = null, relayer = true} = {}) {
  const boutMonteur = etats?.[moteur]?.ok ? aBout(moteur, q, maintenant) : null;
  const parCredit = !!boutMonteur && moteur === 'claude' && creditApi === true;
  const apiPossible = !!boutMonteur && moteur === 'claude' && !parCredit && (api ?? creditPret());
  const autorisees = iaDuSwitch(reglages);
  const reste = autorisees.length && etats?.[moteur]?.ok && !boutMonteur && !creditApi && relayer ? quotaRestant(moteur, q, maintenant) : null;
  const bas = reste !== null && reste <= SEUIL_SWITCH;
  const relais = relayer && !parCredit && (bas || boutMonteur) ? remplacant(moteur, etats, q, {maintenant, autorisees: autorisees.length ? autorisees : null}) : null;
  const monteur = {ia: moteur, pret: !!etats?.[moteur]?.ok, a_bout: boutMonteur, remplace_par: relais, ...(bas ? {restant: reste} : {}),
    ...(parCredit ? {credit_api: true} : {}), ...(apiPossible ? {api_possible: true} : {})};
  // le réalisateur : une voie qui marche encore (la commande du compte Google à bout ne compte plus ; la clé a son quota à
  // elle ; ChatGPT, quand la personne l'a choisi pour regarder, ne compte plus dès que son forfait est à bout)
  const boutCodex = etats?.codex?.ok ? aBout('codex', q, maintenant) : null;
  const toutes = gemini?.voies ?? [];
  const boutGemini = aBout('gemini', q, maintenant);
  const voies = toutes.filter((v) => !(v === 'commande' && boutGemini) && !(v === 'chatgpt' && boutCodex));
  const parChatgpt = voies[0] === 'chatgpt';
  // le nom de qui regarde vraiment : ChatGPT et son modèle, sinon le modèle de Gemini de la voie qui reste
  const nomGemini = toutes[0] === 'chatgpt' ? (voies[0] === 'cle' ? gemini?.nom : gemini?.commande?.nom) ?? 'Gemini' : gemini?.nom_oeil ?? 'Gemini';
  const realisateur = {ia: parChatgpt ? 'chatgpt' : 'gemini', oeil: gemini?.oeil === 'chatgpt' ? 'chatgpt' : 'gemini', ...(gemini?.regarde === 'local' ? {local: true} : {}), pret: voies.length > 0, a_bout: toutes.length && !voies.length ? (boutGemini ?? boutCodex) : null, voies,
    nom: parChatgpt ? `ChatGPT ${gemini?.chatgpt?.nom ?? ''}`.trim() : nomGemini, modele: parChatgpt ? gemini?.chatgpt?.modele ?? null : reglages.hollywood_realisateur ?? null};
  const voulu = reglages.hollywood_graphiste !== false;
  const graphiste = {ia: 'chatgpt', voulu, connecte: !!etats?.codex?.ok, pret: voulu && !!etats?.codex?.ok && !boutCodex, a_bout: boutCodex, modele: reglages.hollywood_graphiste_modele ?? null};
  const effectif = monteur.remplace_par ?? moteur;
  const e = {realisateur, monteur, graphiste, monteur_effectif: effectif, membres: [realisateur.pret ? realisateur.ia : null, effectif, graphiste.pret ? 'chatgpt' : null].filter(Boolean)};
  return {...e, switch: {autorisees, seuil: SEUIL_SWITCH}, phrase: phraseEquipe(e)};
}

/**
 * Les choix de l'équipe : le réalisateur (qui regarde, `oeil` : Gemini ou ChatGPT, ou « local », les repères de cet
 * ordinateur, là où ils sont installés et autorisés : `local`, dit par le serveur ; son modèle ; pour ChatGPT, sa
 * réflexion, `effort`), et le graphiste (allumé ou non, son modèle). null : « Auto ».
 */
export function changerEquipe({role, modele, actif, moteur, oeil, effort} = {}, etats = {}, {local = false} = {}) {
  if (role === 'switch') {
    if (!ORDRE_MONTEURS.includes(moteur) || typeof actif !== 'boolean') throw new Error('Choisis une IA du mode Switch.');
    if (actif && !etats[moteur]?.ok) throw new Error('Connecte cette IA dans Connexions avant de lui confier le montage.');
    const choix = new Set(iaDuSwitch());
    if (actif) choix.add(moteur); else choix.delete(moteur);
    return changerReglages({hollywood_switch: [...choix]});
  }
  const propre = (m, motif) => (m == null || m === '' ? null : motif.test(String(m)) ? String(m) : (() => { throw new Error('Modèle inconnu.'); })());
  if (role === 'realisateur') {
    if (oeil !== undefined && !['gemini', 'chatgpt', 'local'].includes(oeil)) throw new Error(local ? 'Choisis cet ordinateur, Gemini ou ChatGPT pour regarder.' : 'Choisis Gemini ou ChatGPT pour regarder.');
    if (oeil === 'local' && !local) throw new Error('Cet ordinateur n’a pas encore ses repères locaux : Médias › Dérusher un disque.');
    if (oeil === 'chatgpt' && !etats.codex?.ok) throw new Error('Connecte Codex à ton compte ChatGPT dans Connexions avant de lui confier le dérushage.');
    const parChatgpt = (oeil ?? (lireReglages().hollywood_oeil === 'chatgpt' ? 'chatgpt' : 'gemini')) === 'chatgpt';
    const propreEffort = (v) => (v == null || v === '' ? null : /^(low|medium|high|xhigh|max)$/.test(String(v)) ? String(v) : (() => { throw new Error('Réflexion inconnue.'); })());
    const chatgpt = {...(lireReglages().oeil_chatgpt ?? {}), ...(parChatgpt && modele !== undefined ? {modele: propre(modele, /^[\w.:-]{2,60}$/)} : {}), ...(effort !== undefined ? {effort: propreEffort(effort)} : {})};
    // « gemini » n'est gardé que là où les repères de cet ordinateur passeraient devant lui ; « local » : le choix par défaut
    return changerReglages({...(oeil !== undefined ? {hollywood_oeil: oeil === 'chatgpt' ? 'chatgpt' : oeil === 'gemini' && local ? 'gemini' : null} : {}),
      ...(!parChatgpt && modele !== undefined ? {hollywood_realisateur: propre(modele, /^gemini-[\w.-]{2,60}$/)} : {}),
      ...((parChatgpt && modele !== undefined) || effort !== undefined ? {oeil_chatgpt: chatgpt} : {})});
  }
  if (role === 'graphiste') {
    return changerReglages({...(modele !== undefined ? {hollywood_graphiste_modele: propre(modele, /^[\w.:-]{2,60}$/)} : {}), ...(actif !== undefined ? {hollywood_graphiste: actif !== false} : {})});
  }
  throw new Error('Rôle inconnu : réalisateur ou graphiste (le monteur se choisit dans « Qui monte ? »).');
}
