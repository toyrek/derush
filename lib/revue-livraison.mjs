import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {lireJson, ecrireJson, effacer} from './outils.mjs';
import {fichierLivre} from './livraison.mjs';
import {controlerTextes} from './controle.mjs';
import {sequence, vitesseDe} from './commun.mjs';

export function lireCarte(P, video, revision) {
  const fiche = lireJson(path.join(P.racine, 'vidéos', video.replace(/\.mp4$/i, '.json')));
  return fiche?.revision === revision ? fiche : {};
}
export function defautsTexte(rapport) {
  return [...(rapport?.problemes ?? []), ...(rapport?.attention ?? [])].flatMap((p) =>
    (p.temps ?? []).slice(0, 100).map((temps) => ({temps, type:p.type, texte:p.texte, detail:p.detail}))).slice(0, 1000);
}
export function retrouverSource(passages, temps) {
  const p = passages?.find((x) => temps >= x.debut && temps < x.fin);
  return p ? {plan:p.plan ?? null, media:p.media, temps_source:p.source+(temps-p.debut)*p.vitesse} : null;
}
function emplacement(P, fiche, defaut) {
  const source = retrouverSource(fiche.passages, defaut.temps);
  if (!source) return null;
  const candidats = sequence(P.d).segs.filter(({it}) => {
    if ((it.envers?.media ?? it.media) !== source.media) return false;
    const origine = it.envers ? it.envers.sortie-it.entree : it.entree;
    const fin = origine + (it.sortie-it.entree)*(it.envers?-1:1);
    return source.temps_source >= Math.min(origine,fin) && source.temps_source <= Math.max(origine,fin);
  });
  const seg = candidats.find(({it}) => it.id === source.plan) ?? (candidats.length === 1 ? candidats[0] : null);
  if (!seg) return null;
  const it = seg.it, debut = it.envers ? it.envers.sortie-it.entree : it.entree;
  const t = seg.debut + (source.temps_source-debut)/(vitesseDe(it)*(it.envers?-1:1));
  const titre = P.d.indications.find((i) => i.debut <= t && i.fin > t && defaut.texte && String(i.reglages?.texte || i.texte || i.titre || '').toLocaleLowerCase().includes(defaut.texte.toLocaleLowerCase()));
  return {id:titre?.id ?? it.id, type:titre ? 'indic' : 'item', temps:t, ...source};
}
const controle = (P, revision) => path.join(P.cache,'revue',revision+'.json');
export function lireControle(P, video, revision) {
  const fiche=lireCarte(P,video,revision), garde=lireJson(controle(P,revision));
  const points=garde?.defauts ?? fiche.defauts ?? [];
  return {video,revision,controles:fiche.controles ?? [],lecture:garde?.lecture ?? fiche.lecture_textes ?? null,
    defauts:points.map((p)=>({...p,montage:emplacement(P,fiche,p)}))};
}
export async function refaireControle(P, video, revision) {
  const fiche=lireCarte(P,video,revision), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'derush-relecture-'));
  try {
    const fichier=path.join(tmp,'paroles.txt');
    fs.writeFileSync(fichier,(fiche.textes_controle ?? []).join('\n'));
    const r=await controlerTextes(path.join(P.racine,'vidéos',video),{textes:[fichier],plateforme:fiche.reseau,ips:fiche.duree>600?1:3});
    if(fichierLivre(P,video)!==revision)throw new Error('La livraison a changé pendant le contrôle.');
    const lecture={ok:r.ok,raison:r.pourquoi ?? null,images:r.images_lues ?? 0};
    if(r.ok)ecrireJson(controle(P,revision),{lecture,defauts:defautsTexte(r)});
    return {...lireControle(P,video,revision),lecture};
  } finally { await effacer(tmp); } // un ménage refusé par Windows ne doit pas faire échouer un contrôle réussi
}
