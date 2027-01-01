// Un seul essai facturable. Le relancer reprend la même demande.
import {existsSync, readFileSync, writeFileSync, unlinkSync} from 'node:fs';
import {higgsfield} from '@higgsfield/client/v2';
import {estimer, expliquer, identifiant, initialiser, Refus, suivre} from './api.js';

const modele = 'bytedance/seedance-2.5/text-to-video';
const input = {prompt: 'A cinematic scene at sunset', duration: 5, resolution: '720p', aspect_ratio: '16:9'};
const billet = new URL('../essai-seedance.json', import.meta.url);
const verrou = new URL('../essai-seedance.lock', import.meta.url);
const reservation = new URL('../budget-en-cours.lock', import.meta.url);
const registre = new URL('../budget-essai.json', import.meta.url);

function reserver(usd:number) {
  try { writeFileSync(reservation,'exemple',{flag:'wx',mode:0o600}); }
  catch { throw new Refus('Une réservation est en cours. Vérifie le registre des essais.'); }
  try {
    const compte = existsSync(registre) ? JSON.parse(readFileSync(registre,'utf8')) : {};
    if (!compte || typeof compte !== 'object' || Array.isArray(compte)) throw new Refus('Réservations illisibles.');
    let total = Math.ceil(usd*1e6-1e-8);
    for (const n of Object.values(compte)) {
      if (typeof n !== 'number' || !Number.isSafeInteger(n) || n<0) throw new Refus('Réservation illisible.');
      total += n;
    }
    if (total > 5e6) throw new Refus('Le budget de 5 USD serait dépassé.');
    writeFileSync(verrou, JSON.stringify({modele, usd, date:new Date()}), {flag:'wx', mode:0o600});
  } finally { unlinkSync(reservation); }
}

async function essai() {
  initialiser();
  if (process.argv.includes('--devis')) {
    const usd = await estimer(modele, input);
    console.log(JSON.stringify({usd}));
    return;
  }
  if (process.argv.length !== 2) throw new Refus('Commande non reconnue. Pour le devis, utilise --devis.');
  if (existsSync(billet)) {
    const demande = JSON.parse(readFileSync(billet, 'utf8'));
    if (demande.modele !== modele) throw new Refus('Modèle différent de la première demande.');
    return suivre({status:'queued', request_id:identifiant(demande.id)});
  }
  if (existsSync(verrou)) throw new Refus('Envoi déjà commencé. Consulte les demandes dans la console Higgsfield.');
  const usd = await estimer(modele, input);
  reserver(usd);
  const demande = await higgsfield.subscribe('bytedance/seedance-2.5/text-to-video', {
    input, withPolling:false
  });
  const id = identifiant(demande.request_id);
  writeFileSync(billet, JSON.stringify({modele, id, usd}), {flag:'wx', mode:0o600});
  return suivre(demande);
}
try {
  const url = await essai();
  if (url) console.log(url);
} catch (e) {
  console.error(expliquer(e));
  process.exitCode = 1;
}
