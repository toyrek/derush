// Deux analyses du son faites sur cet ordinateur par outils/paroles-et-angles.py (numpy et FFmpeg) :
// - « angles » : caler plusieurs caméras d'un même tournage sur leur son (un décalage et une confiance par caméra) ;
// - « voix » : regrouper les répliques d'un rush par timbre de voix (indicatif, à vérifier à l'écoute).
// Le script lit sa demande dans un fichier et répond en JSON. Il tourne avec le Python de Dérush (celui du moteur de
// transcription, qui a numpy), sinon avec celui de l'ordinateur.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {lancer, FFMPEG, ecrireJson, effacer} from './outils.mjs';
import {trouverPython} from './plateforme.mjs';
import {PYTHON, RACINE_APP} from './moteurs.mjs';

const SANS_MOTEUR = 'Installe le moteur de transcription (Réglages) pour analyser le son sur cet ordinateur.';

/** La raison d'un échec, en clair : ce que le script a dit lui-même (« ValueError: … »), sinon une phrase simple. */
function raison(e) {
  const t = String(e?.message ?? e);
  if (/No module named/.test(t)) return SANS_MOTEUR;
  const dit = /ValueError: ([^|]+)/.exec(t)?.[1]?.trim();
  if (dit) return dit;
  if (/a mis plus de|TimeoutExpired/.test(t)) return 'L’analyse du son a pris trop de temps : elle est arrêtée. Essaie avec des rushes plus courts.';
  if (/CalledProcessError/.test(t)) return 'Le son d’un de ces rushes n’a pas pu être lu : pas de piste son, ou fichier illisible.';
  return 'L’analyse du son a échoué sur cet ordinateur. Vérifie que ces rushes ont bien du son.';
}

/**
 * Lance une analyse : {action: 'angles', fichiers} ou {action: 'voix', chemin, nombre, passages}. Rend ce que le
 * script répond (un tableau). Un échec est dit en une phrase lisible, jamais avec la pile d'erreurs de Python.
 */
export async function analyserParolesAngles(parametres) {
  const python = fs.existsSync(PYTHON) ? PYTHON : trouverPython();
  if (!python) throw new Error(SANS_MOTEUR);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-reperes-'));
  try {
    const demande = path.join(dossier, 'demande.json');
    ecrireJson(demande, parametres);
    // « -X utf8 » : sous Windows, Python écrirait sinon ses messages dans l'encodage du système (« cam�ra »)
    const r = await lancer(python, ['-X', 'utf8', '-B', path.join(RACINE_APP, 'outils', 'paroles-et-angles.py'), FFMPEG, demande], {dureeMax: 600000});
    return JSON.parse(r.out);
  } catch (e) {
    throw new Error(raison(e));
  } finally {
    await effacer(dossier); // un ménage refusé par Windows ne doit pas faire perdre l'analyse
  }
}
