// Échange manuel par fichier pour les outils externes. Aucun compte, aucun appel réseau.
// Le retour reprend le cadre et la protection choisis à l’aller, jamais ceux d’un autre plan.
import fs from 'node:fs';
import path from 'node:path';
import {sonder} from './medias.mjs';
import {exiger} from './higgsfield-reglages.mjs';
import {source,preparerExtrait,retrouverExtrait,composerClip,composerZone} from './higgsfield-media.mjs';

export async function echangerExtrait(P,a,d,{actuel,signal,prog,copie}) {
  const resultat=path.join(d,'effet.mp4');
  exiger(actuel(),'Le projet a changé.');
  prog(.1);
  if(a.effet==='copie') {
    const complet=a.integral===true;
    const extrait=await preparerExtrait(P,{media:a.media,debut:a.debut,secondes:a.secondes,mode:complet?'clip':'zone',
      plan_complet:complet,zone:a.zone,finZone:a.finZone,protection:a.protection},d,{dureeSource:true,signal});
    exiger(actuel()&&extrait.valide(),'Le projet ou le rush a changé.');
    fs.renameSync(extrait.fichiers[0],resultat);
    return {source:extrait.rappel};
  }
  exiger(copie&&a.media===copie.media&&a.debut===copie.debut&&a.secondes===copie.secondes&&a.fond!==a.media,
    'Le passage ne correspond pas à la copie. Reprends son rush et ses durées, puis choisis la vidéo retouchée.');
  const e=await retrouverExtrait(P,copie,copie.complet===true,30);
  e.envoi=Math.round(e.secondes*24)/24;
  const recu=source(P,a.fond,'video'),retour=recu.chemin;
  const info=await sonder(retour);
  exiger(info.type==='video'&&!info.hdr&&!recu.filtre&&info.largeur*info.hauteur<=4096*2160,
    'Le retour doit être une vidéo SDR sans correction caméra, en 4K au maximum.');
  exiger(Math.abs(info.duree-e.envoi)<.09&&Math.abs((info.largeur/info.hauteur)/(e.zone.w/e.zone.h)-1)<.025,
    'La durée ou le cadrage ne correspond pas à la copie. Exporte la retouche sans couper ni recadrer.');
  exiger(actuel()&&recu.valide()&&e.valide(),'Le projet ou le retour a changé.');
  prog(.3);
  if(e.rappel.complet)await composerClip(d,e,resultat,'retour',null,{retour,signal});
  else await composerZone(d,e,resultat,{},{retour,signal});
  exiger(actuel()&&recu.valide()&&e.valide(),'Le projet ou le retour a changé.');
  return {source:e.rappel};
}
