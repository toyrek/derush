import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {DEFINITIONS, ouJouer, RESERVES_EXTERIEUR} from './porte-ia-outils.mjs';
import {EDITORIAUX} from './outils-editoriaux.mjs';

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
  fs.renameSync(neuf,outil);
  let ferme = false, occupe = false;
  const ici = () => !ferme && fs.existsSync(dossier) && fs.realpathSync(dossier) === dossier;
  const tour = async () => {
    if (occupe || !ici()) return;
    occupe = true;
    try {
      for (const nom of fs.readdirSync(dossier)) {
        const id = /^demande-([a-f0-9]{24})\.json$/.exec(nom)?.[1];
        if (!id || !ici()) continue;
        const f = path.join(dossier,nom);
        let r;
        try {
          const st = fs.lstatSync(f);
          if (!st.isFile() || st.size > 200000) throw new Error('Demande illisible.');
          const j = JSON.parse(fs.readFileSync(f,'utf8'));
          if (j.jeton !== jeton) throw new Error('Demande expirée.');
          if (j.nom === 'catalogue') r = {outils:DEFINITIONS.filter((d) => permisGemini(d.name)).map(({name,inputSchema,description}) => ({name,inputSchema,description}))};
          else {
            if (!permisGemini(j.nom)) throw new Error('Ce geste ne fait pas partie des outils du projet.');
            r = await appeler(j.nom,j.arguments ?? {});
          }
        } catch (e) { r = {isError:true,content:[{type:'text',text:e.message}]}; }
        if (!ici()) break;
        fs.unlinkSync(f);
        const tmp = path.join(dossier,'sortie-'+randomBytes(12).toString('hex'));
        fs.writeFileSync(tmp,JSON.stringify(r),{flag:'wx'});
        fs.renameSync(tmp,path.join(dossier,'reponse-'+id+'.json'));
      }
    } catch { /* dossier fermé pendant un geste */ }
    finally { occupe = false; }
  };
  const minuterie = setInterval(tour,100);
  minuterie.unref();
  return {env:{DERUSH_GESTES_DOSSIER:dossier,DERUSH_GESTES_JETON:jeton},fermer() {
    clearInterval(minuterie);
    if (ici()) fs.rmSync(dossier,{recursive:true,force:true});
    ferme = true;
  }};
}
