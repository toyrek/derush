import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {DEFINITIONS, ouJouer, RESERVES_EXTERIEUR} from './porte-ia-outils.mjs';
import {EDITORIAUX} from './outils-editoriaux.mjs';
import {renommer, effacer} from './outils.mjs';

// Seuls les gestes du montage et les lectures du projet passent par ce relais de fichiers.
const lectures = new Set(['lister_medias','lire_transcription','regarder_media','voir_image','chercher_medias','lister_effets',
  'lister_livraisons','analyser_pour_reseaux','lire_analyse_reseaux','voir_planche_analyse','lire_rapport_publication',
  'creer_video','etat_video','lire_guide_derush','chercher_outils','preparer_plan_partage','lire_plan_partage','arreter_conseil_reseaux',
  ...EDITORIAUX.map(([nom])=>nom)]);
export const permisGemini = (nom) => (ouJouer(nom) === 'fenetre' || lectures.has(nom))
  && !RESERVES_EXTERIEUR.has(nom) && !['importer_medias','ouvrir_sequence','creer_variante','reprendre_livraison','associer_collecte','lister_prises_collecte','copier_livraison_revue'].includes(nom);
export const guideGestesGemini = 'Pour les gestes Dérush, écris les arguments JSON dans un fichier de ce dossier, puis lance node gestes-derush.mjs NOM arguments.json. Sans arguments, le nom suffit. Avec catalogue comme nom, tu obtiens les outils autorisés et leur schéma.';
export function ouvrirGestesGemini(atelier, appeler) {
  const racine = fs.realpathSync(atelier);
  const dossier = fs.mkdtempSync(path.join(racine,'.gestes-'));
  const jeton = randomBytes(24).toString('hex');
  const outil = path.join(racine,'gestes-derush.mjs');
  // Remplacer le nom par renommage évite de suivre un lien préexistant.
  const neuf = path.join(dossier,'commande.tmp');
  fs.copyFileSync(new URL('../outils/gestes-derush.mjs',import.meta.url),neuf);
  renommer(neuf,outil);
  let ferme = false, occupe = false;
  // Les demandes déjà jouées dont le fichier n'a pas encore pu être retiré (Windows le garde parfois un instant) :
  // elles ne sont jamais rejouées, sinon le même plan serait posé deux fois.
  const jouees = new Set();
  const ici = () => !ferme && fs.existsSync(dossier) && fs.realpathSync(dossier) === dossier;

  /** Lit une demande et joue son geste. Rend la réponse à donner à l'IA : celle du geste, ou son refus en clair. */
  async function jouer(fichier) {
    try {
      const st = fs.lstatSync(fichier);
      if (!st.isFile() || st.size > 200000) throw new Error('Demande illisible.');
      const j = JSON.parse(fs.readFileSync(fichier,'utf8'));
      if (j.jeton !== jeton) throw new Error('Demande expirée.');
      if (j.nom === 'catalogue') return {outils:DEFINITIONS.filter((d) => permisGemini(d.name)).map(({name,inputSchema,description}) => ({name,inputSchema,description}))};
      if (!permisGemini(j.nom)) throw new Error('Ce geste ne fait pas partie des outils du projet.');
      return await appeler(j.nom,j.arguments ?? {});
    } catch (e) { return {isError:true,content:[{type:'text',text:e.message}]}; }
  }

  /** Rend une réponse à l'IA : écrite à côté puis renommée, pour qu'elle ne lise jamais un fichier à moitié écrit. */
  function rendre(id, reponse) {
    const tmp = path.join(dossier,'sortie-'+randomBytes(12).toString('hex'));
    fs.writeFileSync(tmp,JSON.stringify(reponse),{flag:'wx'});
    renommer(tmp,path.join(dossier,'reponse-'+id+'.json'));
  }

  /** Joue une demande une seule fois et rend sa réponse, puis retire son fichier en insistant si le système le tient. */
  async function traiter(id, demande) {
    if (!jouees.has(id)) {
      jouees.add(id);
      const reponse = await jouer(demande);
      if (!ici()) return;
      rendre(id,reponse);
    }
    if (await effacer(demande,{essais:3,attente:50})) jouees.delete(id);
  }

  const tour = async () => {
    if (occupe || !ici()) return;
    occupe = true;
    try {
      for (const nom of fs.readdirSync(dossier)) {
        const id = /^demande-([a-f0-9]{24})\.json$/.exec(nom)?.[1];
        if (id && ici()) await traiter(id,path.join(dossier,nom));
      }
    } catch { /* dossier fermé pendant un geste */ }
    finally { occupe = false; }
  };
  const minuterie = setInterval(tour,100);
  minuterie.unref();
  return {env:{DERUSH_GESTES_DOSSIER:dossier,DERUSH_GESTES_JETON:jeton},fermer() {
    clearInterval(minuterie);
    const aNous = ici(); // notre dossier, pas un lien mis à sa place
    ferme = true;
    if (!aNous) return;
    // Appelé à la fin d'une demande à l'IA : un ménage refusé (l'IA ou un antivirus tient encore un fichier) ne doit
    // pas la faire échouer. Il reprend alors de son côté, en insistant, sans rien bloquer.
    try { fs.rmSync(dossier,{recursive:true,force:true}); } catch { void effacer(dossier); }
  }};
}
