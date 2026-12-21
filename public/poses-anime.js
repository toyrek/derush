// Une case par dessin. Une exposition est le nombre entier d’images qui montrent ce dessin.
export const largeur=512,hauteur=288,octets=largeur*hauteur*3;
export const maximum=32,maximumImages=480,cadences=[24,25,30,50,60];

export const limiteReglages=1024*1024,limitePlan=maximum*octets*4/3+limiteReglages;

export function durees(dessins){
  let images=0;
  const debuts=dessins.map(x=>{const i=images;images+=x.duree;return i;});
  const indice=i=>Math.max(0,debuts.findLastIndex(d=>d<=i));
  return {images,debuts,indice};
}

export function raisonInterdite(plan,i){
  const cases=plan.dessins;
  if(!Number.isInteger(i)||i<0||i+1>=cases.length)return 'Sélectionne le premier dessin de la paire.';
  if(cases[i].coupe)return 'La coupe protège ce changement de plan. Retire-la pour animer cet intervalle.';
  if(cases.length+14>maximum)return 'Garde au plus 18 dessins avant d’ajouter les 14 intervalles.';
  if(durees(cases).images+14*plan.pas>maximumImages)return 'Raccourcis les poses avant d’ajouter les intervalles.';
  return '';
}

// Un aller-retour prêt à boucler. Les deux poses extrêmes restent uniques.
export function retourPossible(p){
  const n=p.dessins.length;
  return n>2&&n*2-2<=maximum&&!p.dessins.some(d=>d.coupe)&&
    durees(p.dessins).images+durees(p.dessins.slice(1,-1)).images<=maximumImages;
}
export function allerRetour(p){
  if(!retourPossible(p))throw Error('Choisis 3 à 17 dessins sans coupe, avec au plus 480 images au total.');
  // Le dessin de retour retrouve ses pixels et sa durée, sans doubler une tâche à faire.
  const retour=p.dessins.slice(1,-1).reverse().map(({rappels,...d})=>d);
  return {...p,dessins:[...p.dessins,...retour]};
}

// Même vérification pour les réglages réimportés et le cahier sur disque.
function exiger(ok,texte){if(!ok)throw Error(texte);}
const entier=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const propre=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,n):'';
// Une remarque du lecteur porte sur une image du film d'origine. Une retouche gardée sur
// la feuille suit le dessin, y compris si sa durée ou sa place change au montage.
export function rappelsDessin(d){
  if(!Object.hasOwn(d,'rappels'))return {};
  exiger(Array.isArray(d.rappels)&&d.rappels.length<=maximumImages,'Liste de retouches incorrecte.');
  const rappels=d.rappels.map(v=>{
    exiger(typeof v==='string'&&v.length<=320&&propre(v,320).length,'Vérifie le texte des retouches.');
    return propre(v,320);
  });
  return rappels.length?{rappels:[...new Set(rappels)]}:{};
}
function verifierNombre(dessins){
  exiger(dessins.reduce((n,d)=>n+(d.rappels?.length??0),0)<=maximumImages,
    'Garde au plus 480 retouches dans la feuille. Valide les points déjà revus.');
}
export function reporterRemarques(p,notes){
  const temps=durees(p.dessins),dessins=p.dessins.slice();
  let premier=-1;
  for(const n of notes){
    exiger(entier(n?.image,0,temps.images-1),'Cette remarque ne correspond plus au film.');
    const i=temps.indice(n.image),d=dessins[i],{rappels:[texte]}=rappelsDessin({rappels:[n.texte]});
    if(d.rappels?.includes(texte))continue;
    if(premier===-1)premier=i;
    dessins[i]={...d,rappels:[...d.rappels??[],texte]};
  }
  verifierNombre(dessins);
  return premier===-1?null:{plan:{...p,dessins},premier};
}

export function reglerFeuille(p,lireDessin){
  exiger(p&&Array.isArray(p.dessins)&&entier(p.dessins.length,1,maximum),'Choisis entre 1 et 32 dessins.');
  exiger(cadences.includes(p.fps)&&[1,2,3,4].includes(p.pas),'Cadence de dessin inconnue.');
  exiger(entier(p.graine,0,2147483647)&&[16,24,50].includes(p.etapes)&&entier(p.mouvement,5,30),'Réglages de ToonCrafter incorrects.');
  exiger([512,1920,3840].includes(p.largeur)&&typeof p.anime4k==='boolean'&&!(p.anime4k&&p.largeur===512),'Choisis une finition disponible.');
  const dessins=p.dessins.map((d,i)=>{
    exiger(entier(d?.duree,1,96)&&typeof d.coupe==='boolean','Vérifie la durée et les coupes.');
    return {duree:d.duree,coupe:d.coupe&&i<p.dessins.length-1,...rappelsDessin(d),...lireDessin(d,i)};
  });
  verifierNombre(dessins);
  const son=p.son??'silence',accent=p.accent??0;
  exiger(['silence','encre','envol','carillon'].includes(son)&&entier(accent,0,dessins.length-1),'Repère de son incorrect.');
  const {images}=durees(dessins);
  exiger(images<=maximumImages,'Le plan dépasse 480 images. Raccourcis les poses.');
  return {nom:propre(p.nom,70)||'Dessin animé',texte:propre(p.texte,500),fps:p.fps,pas:p.pas,graine:p.graine,
    mouvement:p.mouvement,etapes:p.etapes,largeur:p.largeur,anime4k:p.anime4k,son,accent,dessins};
}
