// Ce module ne tourne que dans le moteur Node local, jamais dans la fenêtre de Dérush.
import {loadEnvFile} from 'node:process';
import {setTimeout as attendre} from 'node:timers/promises';
import {config, APIError, AuthenticationError} from '@higgsfield/client/v2';

const origine = 'https://api.higgsfield.ai';
export const compte = new URL('../.env.local', import.meta.url);
export class Refus extends Error {}

export function initialiser() {
  try { loadEnvFile(compte); } catch {
    if (!process.env.HF_CREDENTIALS) throw new Refus('Configure HF_CREDENTIALS dans le .env.local du moteur.');
  }
  if (!/^[\w.-]+:[\w.-]+$/.test(process.env.HF_CREDENTIALS ?? '')) {
    throw new Refus('Clé API absente ou incomplète. Format attendu dans .env.local : identifiant:secret.');
  }
  // Aucun nouvel envoi à la suite d’une coupure. Seule la lecture du statut est reprise.
  config({credentials: process.env.HF_CREDENTIALS, baseURL: origine, maxRetries: 0, timeout: 60_000});
}

export function raison(code: number) {
  switch (code) {
    case 401: return 'Clé API refusée.';
    case 402: case 403: return 'Crédit API insuffisant ou accès refusé.';
    case 400: case 422: return 'Paramètres refusés par Higgsfield.';
    case 404: return 'Modèle ou demande introuvable.';
    case 429: return 'Limite de requêtes atteinte.';
    default: return 'Erreur Higgsfield (HTTP ' + code + ').';
  }
}

export function expliquer(erreur: unknown) {
  // Les erreurs brutes du SDK peuvent inclure des en-têtes HTTP.
  if (erreur instanceof Refus) return erreur.message;
  if (erreur instanceof AuthenticationError) return raison(401);
  if (erreur instanceof APIError && Number.isInteger(erreur.statusCode)) return raison(erreur.statusCode!);
  return 'Réponse non vérifiable. Consulte les demandes dans la console avant tout autre envoi.';
}

export type Entree = Record<string, unknown>;
export type Etat = {status: string; request_id?: string; video?: {url?: string}; expires_at?: string};
export function identifiant(id: unknown): string {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new Refus('Identifiant de demande invalide.');
  return id;
}
export async function interroger(route: string, corps?: Entree) {
  const reponse = await fetch(origine + route, {
    method: corps ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: {'Content-Type': 'application/json', Authorization: 'Key ' + process.env.HF_CREDENTIALS},
    ...(corps ? {body: JSON.stringify(corps)} : {})
  });
  if (!reponse.ok) {
    if (reponse.status === 429 || reponse.status >= 500) throw new APIError('Indisponible', reponse.status);
    throw new Refus(raison(reponse.status));
  }
  return reponse.json();
}
export async function estimer(modele: string, entree: Entree): Promise<number> {
  const devis = await interroger('/estimate/' + modele, entree);
  return montant(modele, entree, devis);
}
export function montant(modele:string, entree:Entree, devis: {type?:string; pricing_description?:string; usd?:string|number}) {
  // Un montant numérique prévaut. Sinon, reconnaître l’unité, le modèle et la règle
  // de durée ensemble. Une nouvelle règle commerciale doit être relue avant usage.
  if (devis && Object.hasOwn(devis, 'usd')) {
    const prix = String(devis.usd ?? '');
    if (typeof devis.usd !== 'object' && /^\d+(\.\d{1,8})?$/.test(prix) && Number.isFinite(Number(prix))) return Number(prix);
    throw new Refus('Montant API illisible.');
  }
  const d = entree.duration;
  const r = entree.resolution;
  if (devis?.type !== 'description' || typeof devis.pricing_description !== 'string' || entree.draft ||
      typeof d !== 'number' || !Number.isInteger(d) || d < 4 || d > 30 || !['480p','720p','1080p'].includes(String(r))) {
    throw new Refus('Devis API non vérifiable.');
  }
  const texte = devis.pricing_description.trim();
  let tarif: RegExpExecArray | null = null;
  let index = r === '480p' ? 1 : r === '720p' ? 2 : 3;
  if (modele === 'higgsfield/genjutsu/object-swap/v1.0') {
    tarif = /^Standard self-serve rates in USD per video second: 480p: \$(\d+\.\d{1,6}); 720p: \$(\d+\.\d{1,6}); 1080p: \$(\d+\.\d{1,6})\. Billed duration is the source video duration rounded up to a whole second\. Total price = selected rate × billed duration in seconds\.$/.exec(texte);
  } else if (modele === 'higgsfield/genjutsu-light/object-swap/v1.0') {
    tarif = /^Price per second \(output\): 480p — \$(\d+\.\d{1,6}); 720p — \$(\d+\.\d{1,6}); 1080p — \$(\d+\.\d{1,6})\.$/.exec(texte);
  } else if (modele === 'bytedance/seedance-2.5/text-to-video' || modele === 'bytedance/seedance-2.5/video-edit') {
    const formule = modele.endsWith('/video-edit')
      ? 'The edited video duration is determined from the primary input video and rounded up to a whole second. Total price = selected rate × that duration in seconds; input duration is not added again.'
      : 'Total price = selected rate × output duration in seconds.';
    tarif = /^Standard self-serve rates in USD per video second: 480p: \$(\d+\.\d{1,6}); 720p: \$(\d+\.\d{1,6}); 1080p: \$(\d+\.\d{1,6}), 4K: \$\d+\.\d+\. (.+)$/.exec(texte);
    if (tarif?.[4] !== formule) tarif = null;
  } else if (r !== '480p' && /^bytedance\/seedance-2\.6\/(flash\/)?(video-edit|text-to-video|reference-to-video)$/.test(modele)) {
    const formule = modele.endsWith('/video-edit')
      ? 'The source duration is rounded up to whole seconds for billing.'
      : 'The selected rate applies to each second of generated video.';
    const ref = modele.endsWith('/reference-to-video');
    if (!ref) {
      tarif = /^Base rates per second in USD\. 720p \$(\d+\.\d{1,6}), 1080p \$(\d+\.\d{1,6})(?:, 4K \$\d+\.\d+)?\. (.+) Rates are before discounts\.$/.exec(texte);
    } else if (!entree.video_url && !entree.video_urls) {
      tarif = /^Base rates per second in USD\. Without a video reference, 720p \$(\d+\.\d{1,6}), 1080p \$(\d+\.\d{1,6})(?:, 4K \$\d+\.\d+)?\. With a video reference, 720p \$\d+\.\d+, 1080p \$\d+\.\d+(?:, 4K \$\d+\.\d+)?\. (.+) Rates are before discounts\.$/.exec(texte);
    }
    if (tarif?.[3] !== formule) tarif = null;
    index--;
  }
  const taux = Number(tarif?.[index]);
  if (!(taux > 0) || !Number.isSafeInteger(Math.round(taux * 1e6) * d)) throw new Refus('Le barème a changé. Aucun envoi facturable.');
  return Math.round(taux * 1e6) * d / 1e6;
}
export function verifier(etat: Etat): string | null {
  switch (etat?.status) {
    case 'queued': case 'in_progress': return null;
    case 'completed': {
      let url;
      try { url = new URL(etat.video?.url ?? ''); } catch { throw new Refus('Vidéo manquante ou lien illisible.'); }
      if (url.protocol !== 'https:' || url.username || url.password) throw new Refus('Lien vidéo refusé.');
      return url.href;
    }
    case 'failed': throw new Refus('Échec de la génération.');
    case 'canceled': case 'cancelled': throw new Refus('Demande annulée.');
    case 'nsfw': case 'moderated': case 'blocked': throw new Refus('Demande arrêtée par la modération.');
    default: throw new Refus('État de génération inconnu.');
  }
}

// Le SDK 0.2.6 n’arrête pas sa boucle sur « canceled ». On suit le même identifiant
// avec des lectures seules et on conserve la possibilité de reprendre après fermeture.
export async function suivre(depart: Etat, lire = async (id: string): Promise<Etat> =>
  interroger('/requests/' + identifiant(id) + '/status'), pause: (ms:number)=>Promise<void> = attendre) {
  let etat = depart;
  const limite = Date.now() + 30 * 60_000;
  let delai = 2000, echecs = 0;
  while (true) {
    const url = verifier(etat);
    if (url) return url;
    const id = identifiant(depart.request_id);
    if (Date.now() > limite) throw new Refus('Délai dépassé. La demande existe encore, reprends son suivi.');
    await pause(delai);
    try {
      etat = await lire(id);
      if (etat.request_id && etat.request_id !== id) throw new Refus('Réponse associée à un autre envoi.');
      echecs = 0;
      delai = Math.min(8000, Math.round(delai * 1.4));
    } catch (e) {
      if (e instanceof Refus || ++echecs > 5) throw e;
      delai = Math.min(30_000, delai * 2);
    }
  }
}
