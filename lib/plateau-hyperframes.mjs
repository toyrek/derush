// Une piste d’images et, si elle existe, une piste de son. Les adresses
// sont toutes composées ici. Aucun texte du projet ne devient du HTML.
import {decoupage,dimensions} from '../modeles/toiles/plateau/partition.js';

export const nomPlan=i=>'Plan-'+String(i+1).padStart(2,'0')+'.mp4';
export function compositionPlateau(p,avecSon){
  const [largeur,hauteur]=dimensions(p),coupe=decoupage(p);
  const t=i=>Number((i/p.fps).toFixed(9));
  const fin=t(coupe.images);
  const plans=coupe.prises.map(({i,debut,fin})=>`    <video id="plan-${i+1}" class="clip" src="assets/${nomPlan(i)}" data-start="${t(debut)}" data-duration="${Number((t(fin)-t(debut)).toFixed(9))}" data-track-index="0" muted playsinline preload="auto"></video>`);
  if(avecSon)plans.push(`    <audio id="bande-son" class="clip" src="assets/Bande-son.wav" data-start="0" data-duration="${fin}" data-track-index="1" preload="auto"></audio>`);
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Dérush · Studio mouvement</title>
  <style>
    * { margin: 0 }
    body { background: #07090c }
    #film { position: relative; width: ${largeur}px; height: ${hauteur}px; overflow: hidden }
    video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }
  </style>
</head>
<body>
  <div id="film" data-composition-id="film" data-no-timeline data-width="${largeur}" data-height="${hauteur}" data-start="0" data-duration="${fin}">
${plans.join('\n')}
  </div>
</body>
</html>
`;
}
