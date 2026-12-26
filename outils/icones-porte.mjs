// Dérush — refaire la petite icône de la porte des IA (public/marque/derush-80.png), pour qui change le logo :
//   node outils/icones-porte.mjs             la refait à partir de public/marque/derush-512.png, avec FFmpeg
//   node outils/icones-porte.mjs --verifier  dit seulement si celle du dépôt respecte les limites
// Cette icône est celle que le serveur MCP annonce (lib/porte-ia-icones.mjs). Elle est petite exprès : l'app Claude ne
// montre une icône déclarée que si c'est un PNG ou un JPEG de 64 à 128 px, de moins de 10 Ko, et si tout ce que le
// serveur dit de lui tient en 16 000 caractères (sa documentation, lue le 26 déc. 2026). Celle de 128 px les dépassait
// à elle seule. Les icônes des outils, elles, sont des SVG écrits dans le code : rien à refaire ici.
// FFmpeg : celui de DERUSH_FFMPEG, sinon celui du PATH. Avec FFmpeg 9.1, cette commande rend le fichier du dépôt à
// l'octet près ; une autre version peut rendre d'autres octets pour la même image.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {FFMPEG} from '../lib/outils.mjs';

const MARQUE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'marque');
const SOURCE = path.join(MARQUE, 'derush-512.png');
const ICONE = path.join(MARQUE, 'derush-80.png');
export const COTE = 80;
/** Ce que l'app Claude accepte pour une icône déclarée : dix kilo-octets, comptés ici en octets ronds. */
export const POIDS_MAX = 10000;

/** Ce que vaut un fichier comme icône de la porte : {ok, raison?, octets, cote?}. */
export function jugerIcone(octets) {
  if (!Buffer.isBuffer(octets) || octets.length < 33 || octets.toString('latin1', 1, 4) !== 'PNG') return {ok: false, raison: 'ce n’est pas un PNG', octets: octets?.length ?? 0};
  const largeur = octets.readUInt32BE(16), hauteur = octets.readUInt32BE(20);
  if (largeur !== COTE || hauteur !== COTE) return {ok: false, raison: `elle fait ${largeur} × ${hauteur}, il faut ${COTE} × ${COTE}`, octets: octets.length};
  if (octets.length >= POIDS_MAX) return {ok: false, raison: `elle pèse ${octets.length} octets, il en faut moins de ${POIDS_MAX}`, octets: octets.length};
  return {ok: true, octets: octets.length, cote: largeur};
}

/** Refait l'icône à côté, la juge, puis la glisse à sa place. Rend {octets, changee}. */
export function refaireIcone({ffmpeg = FFMPEG, source = SOURCE, icone = ICONE} = {}) {
  const provisoire = `${icone}.${process.pid}.png`;
  try {
    const r = spawnSync(ffmpeg, ['-v', 'error', '-nostdin', '-y', '-i', source, '-vf', `scale=${COTE}:${COTE}:flags=lanczos`, '-frames:v', '1', '-pred', 'mixed', '-compression_level', '100', provisoire],
      {encoding: 'utf8', windowsHide: true});
    if (r.error) throw new Error(`FFmpeg ne se lance pas (${r.error.code ?? r.error.message}) : donne son chemin par DERUSH_FFMPEG.`);
    if (r.status !== 0) throw new Error(`FFmpeg a refusé : ${String(r.stderr).trim().slice(0, 300)}`);
    const octets = fs.readFileSync(provisoire);
    const avis = jugerIcone(octets);
    if (!avis.ok) throw new Error(`L’icône refaite ne convient pas : ${avis.raison}. Celle du dépôt n’a pas été touchée.`);
    const avant = fs.existsSync(icone) ? fs.readFileSync(icone) : null;
    const changee = !avant?.equals(octets);
    if (changee) fs.renameSync(provisoire, icone);
    return {octets: octets.length, changee};
  } finally {
    fs.rmSync(provisoire, {force: true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('node outils/icones-porte.mjs             refait public/marque/derush-80.png à partir de derush-512.png (FFmpeg)\nnode outils/icones-porte.mjs --verifier  dit si l’icône du dépôt respecte les limites (80 × 80, moins de 10 Ko)');
  } else if (process.argv.includes('--verifier')) {
    const avis = jugerIcone(fs.existsSync(ICONE) ? fs.readFileSync(ICONE) : null);
    console.log(avis.ok ? `L’icône de la porte convient : ${avis.cote} × ${avis.cote}, ${avis.octets} octets.` : `L’icône de la porte ne convient pas : ${avis.raison}.`);
    process.exit(avis.ok ? 0 : 1);
  } else {
    try {
      const r = refaireIcone();
      console.log(r.changee ? `Icône refaite : ${COTE} × ${COTE}, ${r.octets} octets. Relance node outils/essai-porte.mjs.` : `Icône refaite : la même qu’avant, à l’octet près (${r.octets} octets).`);
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  }
}
