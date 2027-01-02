// Relire les deux films en parallèle, sans extraire d’image dans le projet.
// Ce contrôle mesure des écarts. L’œil du monteur reste indispensable.
import fs from 'node:fs';
import {FFMPEG,lancer} from './outils.mjs';
import {envSansSecrets} from './plateforme.mjs';
import {sonder} from './medias.mjs';
import {cadreLocal} from './effets-filtres.mjs';
import {retrouverExtrait} from './higgsfield-media.mjs';
import {exiger} from './higgsfield-reglages.mjs';

const arrondi=n=>Math.round(n*1000)/1000;
const enCours=new WeakSet();
function indice(f) {
  const s=fs.lstatSync(f);
  exiger(s.isFile()&&s.nlink===1&&s.size>0,'Fichier du rendu indisponible.');
  return [s.dev,s.ino,s.size,s.mtimeMs].join('/');
}
function boite(c,L,H) {
  if(!c)return [0,0,L,H];
  const {x,y,w,h}=cadreLocal(c);
  // Rester à l'intérieur de la zone. Le filtre de réduction mélange les bords.
  const cadre=[Math.ceil(x*L)+1,Math.ceil(y*H)+1,Math.floor((x+w)*L)-1,Math.floor((y+h)*H)-1];
  exiger(cadre[2]-cadre[0]>=3&&cadre[3]-cadre[1]>=3,'Zone trop petite pour une mesure fiable. Vérifie-la en pleine résolution.');
  return cadre;
}
function mesures(l,h,fps,cadre,fin,type) {
  const taille=l*h*3,octets=taille*2,image=Buffer.allocUnsafe(octets),avant=Buffer.allocUnsafe(octets);
  const a=boite(cadre,l,h),b=boite(fin??cadre,l,h);
  let index=0,images=0,total=0,max=-1,instant=0,stables=0,precedente=false;
  let totalRvb=0,maxRvb=-1,instantRvb=0;
  // Mesurer les deux prises dans un même espace RVB. Deux couleurs éloignées
  // peuvent avoir la même luminosité. Une image grise ne montre pas cet écart.
  const gris=(p,i)=>(77*p[i]+150*p[i+1]+29*p[i+2]+128)>>8;
  const difference=(p,i,q,k)=>Math.abs(p[i]-q[k])+Math.abs(p[i+1]-q[k+1])+Math.abs(p[i+2]-q[k+2]);
  const points=[];
  function comparer() {
    const t=images/fps.cadence,p=Math.min(1,images/Math.max(1,fps.nombre-1));
    const [x0,y0,x1,y1]=a.map((x,i)=>Math.round(x+(b[i]-x)*p));
    let somme=0,source=0,retour=0,clairs=0,rvb=0;
    for(let y=y0;y<y1;y++)for(let j=y*l+x0;j<y*l+x1;j++){
      const i=3*j,k=i+taille,n=gris(image,k);
      somme+=Math.abs(n-gris(image,i));
      rvb+=difference(image,i,image,k);
      if(n>48)clairs++;
      if(precedente){source+=difference(image,i,avant,i);retour+=difference(image,k,avant,k);}
    }
    const nb=(x1-x0)*(y1-y0);
    const ecart=(type==='cache'?100*clairs:somme)/nb;
    total+=ecart;
    if(ecart>max){max=ecart;instant=t;}
    const teinte=rvb/(3*nb);
    totalRvb+=teinte;
    if(teinte>maxRvb){maxRvb=teinte;instantRvb=t;}
    if(precedente&&source>nb*3*3&&retour<nb*3*.25){
      stables++;
      if(points.length<6)points.push(arrondi(t));
    }
    image.copy(avant);precedente=true;images++;
  }
  function ajouter(d) {
    for(let pos=0;pos<d.length;) {
      const n=Math.min(octets-index,d.length-pos);
      d.copy(image,index,pos,pos+n);pos+=n;index+=n;
      if(index===octets){comparer();index=0;}
    }
  }
  function bilan() {
    exiger(!index&&images>0,'Aucune image comparable.');
    const note=type==='cache'?'Part des pixels au-dessus de 48 sur 255 dans le cache, en pourcentage.':
      'Écart moyen absolu de luminosité entre les deux images, sur 255.';
    const chiffres=type==='cache'?'Part claire maximale du cache · '+arrondi(max)+' %':
      (type==='protection'?'Zone à préserver':'Image entière')+' · écart maximal '+arrondi(max)+' sur 255';
    const couleur=type==='cache'?null:{note:'Écart absolu moyen sur les composantes rouge, verte et bleue, sur 255.',
      moyenne:arrondi(totalRvb/images),maximum:arrondi(maxRvb),instant_s:arrondi(instantRvb)};
    return {type,note,images,cadence:fps.cadence,largeur:l,hauteur:h,moyenne:arrondi(total/images),maximum:arrondi(max),couleur,
      instant_s:arrondi(instant),images_possiblement_figees:stables,instants_figes_s:points,
      texte:chiffres+' à '+arrondi(instant)+' s.'+(couleur?' Écart RVB maximal '+couleur.maximum+' à '+couleur.instant_s+' s.':'')+
        ' '+images+' images comparées.'+(stables?' '+stables+' immobilités à revoir.':'')};
  }
  return {ajouter,bilan};
}
export async function relireEffet(P,rappel,fichier,a,actuel) {
  exiger(P&&rappel&&!enCours.has(P),'Sélectionne un rendu lié à un rush et attends la fin du contrôle en cours.');
  enCours.add(P);
  try {
    const avant=indice(fichier),info=await sonder(fichier);
    const e=await retrouverExtrait(P,rappel,rappel.complet===true,30);
    const verifier=()=>exiger(actuel()&&e.valide()&&indice(fichier)===avant,'Le film ou le rendu a changé. Reprends le contrôle.');
    verifier();
    exiger(info.type==='video'&&Math.abs(info.duree-e.secondes)<.16&&Math.abs(info.largeur/info.hauteur/(e.info.largeur/e.info.hauteur)-1)<.05,
      'Raccord sans comparaison possible. Relis le format et la durée dans les médias.');
    const cadre=a.zone??rappel.protection,fin=a.finZone;
    const type=a.cache===true?'cache':cadre?'protection':'raccord';
    exiger(cadre||(!fin&&type==='raccord'),'Précise un cadre pour cette mesure.');
    const cadence=Math.max(1,Math.min(120,info.fps||24)),nombre=Math.ceil(cadence*e.secondes);
    const rapport=Math.min(1,256/Math.max(info.largeur,info.hauteur));
    const l=2*Math.max(1,Math.round(info.largeur*rapport/2)),h=2*Math.max(1,Math.round(info.hauteur*rapport/2));
    const controle=mesures(l,h,{cadence,nombre},cadre,fin,type);
    const partie='trim=duration='+e.secondes+',setpts=PTS-STARTPTS,fps='+cadence+
      ',scale='+l+':'+h+':flags=area,format=rgb24,setsar=1';
    const filtre='[0:v:0]'+e.couleur+partie+'[avant];[1:v:0]'+partie+'[apres];[avant][apres]vstack=shortest=1[paire]';
    await lancer(FFMPEG,['-nostdin','-v','error','-filter_complex_threads','3',...e.depart,
      '-protocol_whitelist','file','-threads','4','-i',fichier,'-filter_complex',filtre,
      '-map','[paire]','-an','-frames:v',String(nombre),'-f','rawvideo','-pix_fmt','rgb24','pipe:1'],
      {env:envSansSecrets(),dureeMax:240000,surStdout:controle.ajouter});
    verifier();
    const r=controle.bilan(),son=!!info.audio===!!e.info.audio;
    const garde=type==='cache'?'Vérifie chaque image et les reflets en pleine définition.':'Vérifie les contours et les contacts à taille réelle.';
    const limites='Images réduites, à la cadence du rendu. Le contrôle ne certifie ni l’identité, ni la dissimulation, ni la qualité visuelle.';
    return {...r,son_attendu:!!e.info.audio,son_present:!!info.audio,duree_source:e.secondes,duree_finale:info.duree,
      ecart_duree_s:arrondi(info.duree-e.secondes),limites,
      texte:r.texte+(son?info.audio?' Son présent.':' Sans piste audio comme le rush.':' Vérifie le son.')+' '+garde};
  } finally {enCours.delete(P);}
}
