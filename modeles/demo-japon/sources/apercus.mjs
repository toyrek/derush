// Calcule une seule fois les vignettes, les courbes et les mesures des sept fichiers publics.
// node modeles/demo-japon/sources/apercus.mjs <nouveau-dossier>
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
const sortie = process.argv[2] && path.resolve(process.argv[2]);
if (!sortie || fs.existsSync(sortie)) throw new Error('Choisis un nouveau dossier pour les aperçus.');
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-exemple-'));
try {
  process.env.DERUSH_SUPPORT = path.join(t, 'support');
  process.env.DERUSH_BIBLIOTHEQUE = path.join(t, 'projets');
  process.env.DERUSH_CLAUDE = process.env.DERUSH_CODEX = process.env.DERUSH_AGY = 'sans-assistant';
  process.env.DERUSH_SANS_MAJ = '1';
  const {sourcesJapon} = await import('../../../lib/demonstration.mjs');
  const {Projet} = await import('../../../lib/projet.mjs');
  const {FileDAttente} = await import('../../../lib/outils.mjs');
  const {ajouterMedias} = await import('../../../lib/medias.mjs');
  const P = new Projet(path.join(t, 'projet'));
  const file = new FileDAttente();
  const originaux = sourcesJapon().map(s => s.fichier);
  const {ajoutes, erreurs} = await ajouterMedias(P, originaux, file, {illustrations: true});
  if (erreurs.length || ajoutes.length !== 7) throw new Error('Vérifie les sept sources de l’exemple.');
  await file.vide();
  fs.mkdirSync(sortie);
  const empreinte = fichier => createHash('sha256').update(fs.readFileSync(fichier)).digest('hex');
  const copier = (f, nom) => {
    fs.copyFileSync(f, path.join(sortie, nom));
    return empreinte(f);
  };
  const champs = ['type','duree','fps','fps_txt','largeur','hauteur','rotation','hdr','codec','audio','taille','conteneur',
    'debit_kbps','pix_fmt','profil_codec','bits','transfert','primaires','matrice','plage','fps_variable','analyse','mesures','vignettes'];
  const medias = ajoutes.map((id, i) => {
    const m = P.media(id);
    if (m.etat !== 'pret' || !m.etapes.mesures || !m.etapes.analyse) throw new Error('Préparation incomplète pour ' + id);
    const dossier = P.dossierMedia(id);
    const lire = nom => JSON.parse(fs.readFileSync(path.join(dossier, nom), 'utf8'));
    const fiche = Object.fromEntries(champs.filter(c => c in m).map(c => [c, m[c]]));
    if (fiche.vignettes) delete fiche.vignettes.v;
    const donnees = {sha256: empreinte(originaux[i]), fiche, analyse: lire('analyse.json'), mesures: lire('mesures.json')};
    if (m.type === 'video') donnees.planche = copier(path.join(dossier, 'vignettes.jpg'), `plan-${i + 1}.jpg`);
    else donnees.ondes = lire('ondes.json');
    return donnees;
  });
  const affiche = copier(path.join(P.cache, 'affiche.jpg'), 'affiche.jpg');
  fs.writeFileSync(path.join(sortie, 'reperes.json'), JSON.stringify({affiche, medias}, null, 1)
    .replace(/"niveaux": \[[^\]]+\]/g, s => s.replace(/\s+/g,' ')) + '\n');
  console.log('Cinq planches et deux courbes prêtes.');
} finally {
  fs.rmSync(t, {recursive: true, force: true, maxRetries: 5});
}
