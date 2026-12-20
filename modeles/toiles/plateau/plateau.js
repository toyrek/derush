import {planInitial} from './partition.js';
import {dessinerScene} from './dessin.js';

// LA PARTITION. Depuis « derush-toile », choisis par exemple scene=optique&graine=9.
// Le Studio fournit les réglages en JSON et des fichiers locaux de noms fixes.
const parametres=new URLSearchParams(location.search);
const source=parametres.get('source')==='plan'?await (await fetch('./plan.json')).json():null;
const fps=source?.fps??30;
const base=source?.plan??planInitial(parametres.get('scene')||'traversee');
for(const cle of ['titre','sousTitre','legende','camera'])if(parametres.has(cle))base[cle]=parametres.get(cle);
if(parametres.has('couleur'))base.couleur='#'+parametres.get('couleur');
for(const cle of ['duree','repere','ralenti','angle','roulis','zoom'])if(parametres.has(cle))base[cle]=Number(parametres.get(cle));
const alpha=source?.alpha||parametres.get('alpha')==='1';
const graine=source?.graine??Number(parametres.get('graine')||71);
const dessin=await dessinerScene({plan:base,fps,graine,alpha,largeur:innerWidth,hauteur:innerHeight});
window.toile={largeur:innerWidth,hauteur:innerHeight,duree:dessin.plan.duree,fps};
window.renderAt=dessin.image;
window.renderAt(0);
window.__ready=true;
