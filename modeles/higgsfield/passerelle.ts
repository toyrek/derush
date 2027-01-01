// Processus isolé. Le serveur Dérush ne charge jamais HF_CREDENTIALS.
import {readFileSync, lstatSync} from 'node:fs';
import {higgsfield} from '@higgsfield/client/v2';
import {expliquer, identifiant, initialiser, interroger, montant, Refus, verifier, type Etat} from './api.js';

import {lien, preparerCommande, type Reglages} from './modeles.js';

type Commande = Reglages & {
  action: 'fichier' | 'devis' | 'creer' | 'etat';
  dossier: string;
  photo?: number;
  id?: string;
  prix?: number;
};

async function fichier(c: Commande) {
  const dossier = new URL('../travaux/' + identifiant(c.dossier) + '/', import.meta.url);
  if (c.photo !== undefined && (!Number.isInteger(c.photo) || c.photo < 1 || c.photo > 8)) throw new Refus('Photo inconnue.');
  const source = new URL(c.photo ? 'reference-'+c.photo+'.jpg' : 'extrait.mp4', dossier);
  const info = lstatSync(source);
  if (!lstatSync(new URL('../',dossier)).isDirectory() || !lstatSync(dossier).isDirectory() || !info.isFile() || info.nlink !== 1 || !info.size || info.size > 80 * 1024 ** 2) throw new Refus('Fichier de travail non valide.');
  const content_type = c.photo ? 'image/jpeg' : 'video/mp4';
  const d = await interroger('/files/generate-upload-url', {content_type});
  const url = lien(d.public_url);
  const headers = new Headers(d.upload_headers);
  if (headers.get('Content-Type') !== content_type || [...headers.keys()].some(n => !/^(content-type|x-amz-[a-z0-9-]+)$/.test(n))) {
    throw new Refus('Paramètres de transfert non reconnus.');
  }
  // Aucun en-tête d’accès à l’API sur le stockage externe.
  const r = await fetch(lien(d.upload_url,true), {method:'PUT', redirect:'error', signal:AbortSignal.timeout(180_000), headers, body:readFileSync(source)});
  if (!r.ok) throw new Refus('Transfert inachevé, aucune génération lancée.');
  return {url};
}

async function executer(c: Commande) {
  initialiser();
  if (c.action === 'fichier') return fichier(c);
  if (c.action === 'etat') {
    const id = identifiant(c.id);
    const etat: Etat = await interroger('/requests/' + id + '/status');
    if (etat.request_id && etat.request_id !== id) throw new Refus('Réponse associée à un autre envoi.');
    if (['failed','canceled','cancelled','nsfw','moderated','blocked'].includes(etat.status)) return {statut:etat.status};
    return {url:verifier(etat), statut:etat.status};
  }
  const {modele, input} = preparerCommande(c);
  const devis = await interroger('/estimate/' + modele, input);
  const usd = montant(modele, {...input, duration:c.secondes}, devis);
  if (c.action === 'devis') return {usd, bareme:devis.type === 'description'};
  if (c.action !== 'creer' || usd !== c.prix) throw new Refus('Le tarif a changé. Redemande le prix.');
  const r = await higgsfield.subscribe(modele, {input, withPolling:false});
  return {id:identifiant(r.request_id)};
}

try {
  const travail = JSON.parse(readFileSync(0, 'utf8'));
  process.stdout.write(JSON.stringify(await executer(travail)));
} catch (e) {
  process.stdout.write(JSON.stringify({erreur:expliquer(e)}));
}
