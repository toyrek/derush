import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {lireJson} from './outils.mjs';
import {fichierLivre} from './livraison.mjs';
import {arrondi} from './commun.mjs';

// La courbe vient de l'Atelier et de cette livraison précise. Un point
// YouTube désigne la fin d'un intervalle et peut dépasser 100 %.
export function lireCourbeFilm(P,video,duree){
  const f=path.join(P.cache,'atelier-editorial.json');
  if(!fs.lstatSync(f,{throwIfNoEntry:false})?.isFile())return null;
  const revision=fichierLivre(P,video);
  const c=lireJson(f)?.retention?.[revision];
  if(!c||c.video!==video||c.revision!==revision||!Array.isArray(c.points)||c.points.length<2||c.points.length>2000||
    !Number.isFinite(c.duree)||c.duree<=0||c.duree>86400||(duree>0&&Math.abs(c.duree-duree)>.5))return null;
  const points=[];
  for(const p of c.points) {
    if(!Number.isFinite(p?.temps)||p.temps<0||p.temps>c.duree||p.temps<=(points.at(-1)?.temps??-1)||
      !Number.isFinite(p?.pourcent)||p.pourcent<0||p.pourcent>100000)return null;
    points.push({temps:p.temps,pourcent:arrondi(p.pourcent,2)});
  }
  const ecarts=points.slice(1).map((p,i)=>({de:points[i].temps,a:p.temps,
    avant:points[i].pourcent,apres:p.pourcent,variation:arrondi(p.pourcent-points[i].pourcent,2)}));
  const ordre=[...ecarts].sort((a,b)=>a.variation-b.variation);
  const baisses=ordre.filter(x=>x.variation<0).slice(0,3);
  const hausses=ordre.reverse().filter(x=>x.variation>0).slice(0,2);
  const youtube=c.origine==='YouTube Analytics';
  const periode=youtube&&Array.isArray(c.periode)&&c.periode.length===2&&c.periode.every(x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x))?c.periode:null;
  const resume={origine:youtube?'YouTube Analytics':'Tableau importé',periode,duree:c.duree,nombre:points.length,
    premier:points[0],dernier:points.at(-1),a_30_s:points.find(x=>Math.abs(x.temps-30)<.01)?.pourcent??null,
    pas_max_s:arrondi(Math.max(...ecarts.map(x=>x.a-x.de)),2),baisses,hausses};
  const cle=createHash('sha256').update(JSON.stringify([revision,resume,points])).digest('hex');
  return {cle,resume,points};
}

export function pourAnalyse(P,video,duree,cle) {
  if(!cle)return '';
  const c=lireCourbeFilm(P,video,duree);
  if(!c||c.cle!==cle)throw Error('La courbe ou le film a changé. Rouvre la vidéo avant de joindre ces mesures.');
  return [
    '## Résumé de rétention fourni pour cette analyse',
    'Les temps sont en secondes du MP4, les variations en points de pourcentage. Un point YouTube résume l’intervalle qui le précède. Une relecture peut dépasser 100 %. Pas de mesure exacte à 30 secondes si a_30_s est nul. Aucune valeur à inventer par interpolation.',
    'Rapproche deux variations du contenu du film et du contexte avant chaque plage. Vérifie le pas de mesure. Présente plusieurs hypothèses possibles et un essai à mener sur la prochaine vidéo. Ne déduis aucun lien de cause à effet ni gain d’abonnés. Ne mets aucune donnée de la courbe dans une requête web.',
    JSON.stringify(c.resume)
  ].join('\n');
}
