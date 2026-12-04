// Accès en lecture accordé sur le poste, pour la vidéo et le projet choisis. Le jeton reste en mémoire.
import {fichierLivre} from './livraison.mjs';
const permissions = new WeakMap();
export function autoriserRetention(P,{video,revision,identifiant,jeton}) {
  if(fichierLivre(P,video)!==revision || !/^[\w-]{11}$/.test(identifiant) || typeof jeton!=='string' || !/^[\x21-\x7e]{16,8192}$/.test(jeton)) throw new Error('Choisis la livraison, l’identifiant YouTube et un jeton de lecture valide.');
  permissions.set(P,{revision,identifiant,jeton,fin:Date.now()+3600000});
  return {autorise:true};
}
export async function mesurerRetentionYoutube(P,{video,revision,debut,fin,duree},appel=fetch) {
  const acces=permissions.get(P);
  if(fichierLivre(P,video)!==revision || acces?.revision!==revision || acces.fin<=Date.now())throw new Error('Autorise la lecture de cette vidéo dans Atelier → Rétention.');
  const date=(s)=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!date(debut)||!date(fin)||fin<debut||!Number.isFinite(duree)||duree<=0)throw new Error('Choisis une période et la durée de la livraison.');
  const adresse=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  adresse.search=new URLSearchParams({ids:'channel==MINE',dimensions:'elapsedVideoTimeRatio',metrics:'audienceWatchRatio',filters:'video=='+acces.identifiant,startDate:debut,endDate:fin,sort:'elapsedVideoTimeRatio'});
  const r=await appel(adresse,{headers:{Authorization:'Bearer '+acces.jeton},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw new Error('YouTube Analytics a refusé la lecture ('+r.status+'). Vérifie le compte propriétaire, les droits de lecture et la période.');
  const j=await r.json(),points=(j.rows??[]).map(([ratio,valeur])=>({temps:Number(ratio)*duree,pourcent:Number(valeur)*100}));
  if(points.length<2)throw new Error('YouTube ne fournit pas encore de courbe pour cette période.');
  return {points,chaine:'YouTube Analytics',identifiant:acces.identifiant,debut,fin};
}
