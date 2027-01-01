// Ce petit catalogue sert aussi à la fenêtre et aux propositions du monteur.
// Les prix par seconde sont indicatifs. Seul un devis obtenu puis revérifié autorise un envoi.
export const modeles = [
  {id:'seedance26',nom:'Seedance 2.6',cli:'seedance_2_6',aide:'Ajouter un élément, retoucher le décor ou créer un plan.',zone:{'720p':0.3264,'1080p':0.7858},plan:{'720p':0.2647,'1080p':0.6518}},
  {id:'genjutsu',nom:'Genjutsu',cli:'hf_mult_replace_object',aide:'Remplacer un objet déjà visible avec une à huit photos.',zone:{'480p':0.154,'720p':0.3446,'1080p':0.8346}},
  {id:'flash',nom:'Seedance 2.6 Flash',cli:'seedance_2_6_flash',aide:'Essayer une idée ou un décor à moindre coût.',zone:{'720p':0.12,'1080p':0.24},plan:{'720p':0.12,'1080p':0.24}},
  {id:'genjutsu-light',nom:'Genjutsu Light',cli:'hf_mult_replace_object_flash',aide:'Essayer un remplacement à partir de photos.',zone:{'480p':0.0739,'720p':0.1471,'1080p':0.2936}},
  {id:'seedance25',nom:'Seedance 2.5',cli:'seedance_2_5',aide:'Retoucher un passage ou créer un plan à partir de texte.',zone:{'720p':0.3264,'1080p':0.7858},plan:{'720p':0.2647,'1080p':0.6518}},
];
export class RefusHiggsfield extends Error {}
export function exiger(condition, message) {
  if (!condition) throw new RefusHiggsfield(message);
}
export function choisirModele(id='seedance25') {
  const m=modeles.find(v=>v.id===id);
  exiger(m,'Modèle Higgsfield inconnu.');
  return m;
}
export function photos(a) {
  const ids=a.images ?? (a.image?[a.image]:[]);
  exiger(Array.isArray(ids) && ids.length<=8 && ids.every(v=>typeof v==='string' && /^M\d+$/.test(v)) && new Set(ids).size===ids.length,
    'Choisis jusqu’à huit photos différentes du projet.');
  return ids;
}
export function lireChoix(a) {
  exiger(['cli','api'].includes(a.acces),'Choisis un mode d’accès.');
  const m=choisirModele(a.modele);
  exiger(['plan','zone'].includes(a.mode) && m[a.mode] && typeof a.qualite==='string' && Object.hasOwn(m[a.mode],a.qualite),
    'Ce modèle ne propose pas cette opération ou cette définition.');
  exiger(Number.isFinite(a.secondes) && a.secondes<=10 && (a.mode==='zone' ? a.secondes>=0.5 : Number.isInteger(a.secondes) && a.secondes>=4),
    'Choisis entre 0,5 et 10 s de rush ou entre 4 et 10 s pour un plan créé.');
  exiger(['16:9','9:16','1:1'].includes(a.cadre),'Format non reconnu.');
  const consigne=typeof a.consigne === 'string' ? a.consigne.trim().replace(/\s+/g,' ') : '';
  exiger(consigne && consigne.length<=1500 && !/^[-@]/.test(consigne) && !/[\u0000-\u001f]|(?:https?|file):\/\/|[a-z]:\\|[\da-f-]{36}:[\da-f]{20,}/i.test(consigne),
    'Donne une description sans lien, fichier ou clé.');
  const n=photos(a).length;
  exiger(m.plan || n>0,'Genjutsu a besoin d’au moins une photo de l’objet.');
  exiger(!n || a.mode==='zone' || m.id!=='seedance25','Pour créer un plan avec des photos, choisis Seedance 2.6 ou Flash.');
  return {modele:m.id,consigne,secondes:dureeEnvoi(a.secondes),qualite:a.qualite,cadre:a.cadre};
}
export const dureeEnvoi=secondes=>Math.max(4,Math.ceil(secondes));
