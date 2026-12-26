// Dérush — la porte des IA : ce que le protocole MCP demande autour des outils, écrit une seule fois pour le serveur
// (lib/porte-ia.mjs) et pour le pont des apps (outils/derush-mcp.mjs, qui répond seul quand Dérush est fermé).
//   - Deux façons de parler, par la même adresse. Jusqu'à 2025-11-25, une app s'annonce par « initialize » et garde
//     une session. Depuis 2026-07-28, il n'y a plus ni annonce ni session : chaque demande porte dans « _meta » sa
//     version, le nom de l'app et ce qu'elle sait faire, et « server/discover » dit ce que Dérush sait faire.
//   - Ce qui ne lit rien de Dérush : la découverte, la liste des outils, les recettes, les ressources.
import {VERSION} from './commun.mjs';
import {CONSIGNES_PORTE, CONSIGNES_ESSENTIEL, NOM_SERVEUR, PROTOCOLES, PROTOCOLES_SANS_ETAT, EXTENSION_VUES, TYPE_VUE, infoServeur, definitionsPour, nomClient, profilSur} from './porte-ia-outils.mjs';
import {ressourcePorte} from './guide-porte.mjs';
import {listerRecettes, lireRecette} from './porte-ia-recettes.mjs';

const META = 'io.modelcontextprotocol/';
export const META_VERSION = `${META}protocolVersion`;
export const META_CAPACITES = `${META}clientCapabilities`;
export const META_CLIENT = `${META}clientInfo`;
export const META_SERVEUR = `${META}serverInfo`;
/** Les erreurs propres au protocole sans état : des en-têtes HTTP qui ne redisent pas le message, une version non parlée. */
export const ERREUR_ENTETES = -32020;
export const ERREUR_VERSION = -32022;
/** Ce qu'une app peut garder en mémoire : cinq minutes, pour elle seule (la liste des outils dépend de son profil). */
const GARDE_MS = 300000;
const METHODES_GARDEES = new Set(['server/discover', 'tools/list', 'prompts/list', 'resources/list', 'resources/templates/list', 'resources/read']);
/** Les méthodes qui nomment quelque chose, et où : l'en-tête Mcp-Name doit le redire. */
const NOMMEES = {'tools/call': 'name', 'prompts/get': 'name', 'resources/read': 'uri'};

export class ErreurProtocole extends Error {
  /** `http` : le code HTTP d'une demande sans état refusée (400 : version ou en-têtes ; 404 : méthode inconnue). */
  constructor(code, message, {data, http} = {}) {
    super(message);
    this.code = code;
    if (data !== undefined) this.data = data;
    if (http) this.http = http;
  }
}

/** Ce que Dérush sait faire, tel qu'il l'annonce : des outils, des ressources, des recettes. */
export const capacitesServeur = () => ({tools: {listChanged: false}, resources: {listChanged: false}, prompts: {listChanged: false}});
/** Les consignes selon le profil : le profil « essentiel » reçoit le début, et comment atteindre le reste. */
export const consignesPour = (profil) => (profilSur(profil) === 'essentiel' ? CONSIGNES_ESSENTIEL : CONSIGNES_PORTE);
/** Une app qui sait afficher une vue à côté d'une réponse l'annonce dans ses capacités (MCP Apps). */
export function saitAfficherLesVues(capacites) {
  const reglage = (ou) => (ou && typeof ou === 'object' && Object.hasOwn(ou, EXTENSION_VUES) ? ou[EXTENSION_VUES] : null);
  const types = (reglage(capacites?.extensions) ?? reglage(capacites?.experimental))?.mimeTypes;
  return Array.isArray(types) && types.includes(TYPE_VUE);
}

/**
 * Une demande sans état porte sa version dans « _meta ». Rend null pour une demande d'avant (celle d'une app qui
 * s'annonce par « initialize »), sinon {version, capacites, client}, sans rien vérifier encore.
 */
export function metaSansEtat(msg) {
  const m = msg?.params?._meta;
  if (!m || typeof m !== 'object' || Array.isArray(m) || !Object.hasOwn(m, META_VERSION) || typeof m[META_VERSION] !== 'string') return null;
  const objet = (cle) => (Object.hasOwn(m, cle) && m[cle] && typeof m[cle] === 'object' && !Array.isArray(m[cle]) ? m[cle] : {});
  return {version: m[META_VERSION].slice(0, 40), capacites: objet(META_CAPACITES), client: objet(META_CLIENT)};
}

/** La version d'une demande sans état est-elle parlée ? Sinon l'erreur dit lesquelles le sont, des deux façons. */
export function verifierVersion(version) {
  if (PROTOCOLES_SANS_ETAT.includes(version)) return;
  // une version d'avant se dit par « initialize », pas dans chaque demande : le refus le dit, pour qu'une app qui parle
  // les deux façons sache laquelle prendre
  const dit = PROTOCOLES.includes(version)
    ? `La version ${version} du protocole s’annonce par « initialize » ; dans chaque demande, Dérush parle ${PROTOCOLES_SANS_ETAT.join(', ')}.`
    : `Version du protocole non prise en charge : ${String(version).replace(/[^\x20-\x7e]/g, '?')}.`;
  throw new ErreurProtocole(ERREUR_VERSION, dit, {http: 400, data: {supported: [...PROTOCOLES_SANS_ETAT, ...PROTOCOLES], requested: version}});
}

/** Un nom porté par un en-tête : tel quel, ou en base64 entre « =?base64? » et « ?= » quand il sort de l'ASCII simple. */
function decoderEntete(v) {
  const m = /^=\?base64\?([A-Za-z0-9+/]*={0,2})\?=$/.exec(v);
  return m ? Buffer.from(m[1], 'base64').toString('utf8') : v;
}
/** L'inverse, pour le pont : un nom se met tel quel dans un en-tête s'il est en ASCII simple, sinon en base64. */
export function encoderEntete(v) {
  const s = String(v ?? '');
  const simple = /^[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?$/.test(s) && !/^=\?base64\?.*\?=$/.test(s);
  return simple ? s : `=?base64?${Buffer.from(s, 'utf8').toString('base64')}?=`;
}
/** Les en-têtes HTTP qu'une demande sans état doit porter (le pont les pose quand il la passe à Dérush). */
export function entetesSansEtat(msg, meta) {
  const nom = Object.hasOwn(NOMMEES, msg?.method ?? '') ? msg.params?.[NOMMEES[msg.method]] : undefined;
  return {'MCP-Protocol-Version': meta.version, 'Mcp-Method': encoderEntete(msg?.method), ...(typeof nom === 'string' ? {'Mcp-Name': encoderEntete(nom)} : {})};
}

/**
 * Les en-têtes HTTP d'une demande sans état redisent ce que porte son corps : la version, la méthode, et le nom de
 * l'outil, de la recette ou de la ressource. Un intermédiaire s'y fie sans lire le corps : un en-tête absent ou
 * différent est refusé (400).
 */
export function verifierEntetes(msg, meta, entetes = {}) {
  const refuser = (quoi) => { throw new ErreurProtocole(ERREUR_ENTETES, quoi, {http: 400}); };
  const lu = (nom) => (typeof entetes[nom] === 'string' ? entetes[nom].trim() : null);
  const court = (v) => String(v).replace(/[^\x20-\x7e]/g, '?').slice(0, 60);
  const version = lu('mcp-protocol-version');
  if (version == null) refuser('En-tête MCP-Protocol-Version manquant.');
  if (version !== meta.version) refuser(`En-tête MCP-Protocol-Version (${court(version)}) différent de la version du message (${court(meta.version)}).`);
  const methode = lu('mcp-method');
  if (methode == null) refuser('En-tête Mcp-Method manquant.');
  if (decoderEntete(methode) !== msg.method) refuser(`En-tête Mcp-Method (${court(methode)}) différent de la méthode du message (${court(msg.method)}).`);
  if (Object.hasOwn(NOMMEES, msg.method)) {
    const nom = lu('mcp-name');
    if (nom == null) refuser('En-tête Mcp-Name manquant.');
    if (decoderEntete(nom) !== msg.params?.[NOMMEES[msg.method]]) refuser(`En-tête Mcp-Name (${court(nom)}) différent du nom porté par le message.`);
  }
}

/** La session d'une demande sans état : rien n'est gardé d'une demande à l'autre, tout vient de son « _meta ». */
export function sessionSansEtat(meta, {nomImpose = null, interne = false, profil = 'complet'} = {}) {
  return {
    sansEtat: true, protocole: meta.version, nom: nomImpose ?? nomClient(meta.client), nomImpose, interne: !!interne, profil: profilSur(profil),
    vues: saitAfficherLesVues(meta.capacites),
    client: {name: String(meta.client?.name ?? '').slice(0, 80), version: String(meta.client?.version ?? '').slice(0, 40)},
  };
}

/** La réponse à « initialize » (les apps d'avant 2026-07-28) ; la session retient ce que l'app a annoncé. */
export function reponseInitialisation(params, session) {
  const p = params && typeof params === 'object' ? params : {};
  const v = PROTOCOLES.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOLES[0];
  session.protocole = v;
  session.client = {name: String(p.clientInfo?.name ?? '').slice(0, 80), version: String(p.clientInfo?.version ?? '').slice(0, 40)};
  session.nom = session.nomImpose ?? nomClient(p.clientInfo);
  session.vues = saitAfficherLesVues(p.capabilities);
  return {protocolVersion: v, capabilities: capacitesServeur(), serverInfo: infoServeur(v, VERSION), instructions: consignesPour(session.profil)};
}

/**
 * Ce que la porte répond sans rien lire de Dérush. `session` : {protocole, interne, profil, vues, sansEtat}.
 * Rend undefined pour ce qui n'est pas d'ici : l'appel d'un outil, une méthode inconnue.
 */
export function reponseStatique(methode, params, session = {}) {
  const sansEtat = session.sansEtat === true;
  switch (methode) {
    case 'server/discover':
      // seule une demande sans état la pose ; pour une app d'avant, c'est une méthode inconnue
      return sansEtat ? {supportedVersions: [...PROTOCOLES_SANS_ETAT, ...PROTOCOLES], capabilities: capacitesServeur(), instructions: consignesPour(session.profil)} : undefined;
    case 'tools/list': return {tools: definitionsPour(session.protocole, session.interne, {profil: session.profil, vues: session.vues})};
    case 'prompts/list': return {prompts: listerRecettes(session)};
    case 'prompts/get': return lireRecette(params?.name, params?.arguments, session);
    case 'resources/list':
    case 'resources/templates/list':
    case 'resources/read': return ressourcePorte(methode, params, session.interne, {protocole: session.protocole, vues: session.vues});
    // deux méthodes d'avant, que le protocole sans état n'a plus
    case 'ping':
    case 'logging/setLevel': return sansEtat ? undefined : {};
    default: return undefined;
  }
}

/** Le résultat d'une demande sans état : son genre, qui répond, et ce que l'app peut garder en mémoire. */
export function habillerSansEtat(methode, resultat, session = {}) {
  // l'identité complète (icônes, site) n'accompagne que la découverte : douze mille caractères à chaque réponse seraient de trop
  const serveur = methode === 'server/discover' ? infoServeur(session.protocole, VERSION) : {name: NOM_SERVEUR, title: 'Dérush', version: VERSION};
  return {...resultat, resultType: 'complete', _meta: {...resultat?._meta, [META_SERVEUR]: serveur}, ...(METHODES_GARDEES.has(methode) ? {ttlMs: GARDE_MS, cacheScope: 'private'} : {})};
}

/** Une erreur, telle que le protocole la rend : son code s'il est du protocole (−32099 à −32000, ou une erreur d'ici), sinon une panne. */
export function erreurRpc(e) {
  const duProtocole = e instanceof ErreurProtocole || (Number.isInteger(e?.code) && e.code >= -32099 && e.code <= -32000) || [-32700, -32600, -32601, -32602].includes(e?.code);
  return {code: duProtocole ? e.code : -32603, message: String(e?.message ?? e), ...(duProtocole && e?.data !== undefined ? {data: e.data} : {})};
}
