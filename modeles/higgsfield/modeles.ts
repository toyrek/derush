// Les identifiants de modèles et les paramètres sont choisis ici, jamais par un texte libre.
import {Refus, type Entree} from './api.js';

export type Reglages = {
  modele?: string;
  consigne: string;
  secondes: number;
  qualite: string;
  cadre?: string;
  video?: string;
  images?: string[];
};

export function lien(valeur: string, stockage=false) {
  const u = new URL(valeur);
  const permis = stockage ? /^fnf-api-input-prod-[0-9]+\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com$/ : /^[a-z0-9-]+\.cloudfront\.net$/;
  if (u.protocol !== 'https:' || !permis.test(u.hostname) || u.port || u.username || u.password) throw new Refus('Hébergeur Higgsfield non reconnu.');
  return u.href;
}

export function preparerCommande(c: Reglages): {modele:string; input:Entree} {
  const {consigne:prompt, secondes:duration, qualite:resolution, modele:choix='seedance25'} = c;
  const objet = choix === 'genjutsu' || choix === 'genjutsu-light';
  if (!Number.isInteger(duration) || duration < 4 || duration > 10 || !prompt?.trim() || prompt.length > 1500 ||
      !['720p','1080p',...(objet ? ['480p'] : [])].includes(resolution) ||
      !Array.isArray(c.images ?? []) || (c.images?.length ?? 0) > 8) throw new Refus('Réglages de génération incorrects.');
  const images = (c.images ?? []).map(v => lien(v));
  const base = {prompt, resolution, ...(images.length ? {image_urls: images} : {})};
  if (objet) {
    if (!c.video || !images.length) throw new Refus('Genjutsu demande une vidéo et au moins une photo.');
    return {modele:'higgsfield/'+choix+'/object-swap/v1.0', input:{...base, video_url:lien(c.video)}};
  }
  const famille = choix === 'seedance26' ? 'seedance-2.6' : choix === 'flash' ? 'seedance-2.6/flash' : choix === 'seedance25' ? 'seedance-2.5' : '';
  if (!famille || (!c.video && choix === 'seedance25' && images.length)) throw new Refus('Modèle incompatible avec ce plan.');
  const commun = {...base, generate_audio:false, bitrate_mode:'high'};
  const chemin = 'bytedance/' + famille + '/';
  if (c.video) return {modele:chemin+'video-edit', input:{...commun,video_url:lien(c.video)}};
  if (c.cadre !== '9:16' && c.cadre !== '16:9' && c.cadre !== '1:1') throw new Refus('Cadrage inconnu.');
  return {modele:chemin+(images.length ? 'reference-to-video' : 'text-to-video'),
    input:{...commun, duration, aspect_ratio:c.cadre, ...(!images.length ? {output_format:'mp4'} : {})}};
}
