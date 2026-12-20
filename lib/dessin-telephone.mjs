// Fabrique l'illustration sur le PC à partir de la révision effectivement regardée.
// Seule une demande explicite avec droit de pilotage peut remettre cette pièce au monteur.
import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {lireJson,FFMPEG,lancer} from './outils.mjs';
import {fichierLivre} from './livraison.mjs';
import {sonderVideo} from './publication.mjs';
import {televerserPiece,retirerPiece} from './pieces.mjs';
import {traitsPropres} from '../public/trace-revue.js';

function controlerPiece(P){
  const d=path.join(P.racine,'claude');
  const rep=path.join(d,'pieces'),catalogue=path.join(d,'pieces.json');
  for(const dossier of [d,rep]){
    const st=fs.lstatSync(dossier,{throwIfNoEntry:false});
    if(st&&!st.isDirectory())throw Error('Le dossier des pièces jointes a changé.');
  }
  const st=fs.lstatSync(catalogue,{throwIfNoEntry:false});
  if(st&&!st.isFile())throw Error('La liste des pièces jointes a changé.');
  const etat=st?lireJson(catalogue):{compteur:0};
  if(!Number.isInteger(etat?.compteur)||etat.compteur<0||etat.compteur>99999998||
    fs.lstatSync(path.join(rep,'J'+(etat.compteur+1)),{throwIfNoEntry:false}))throw Error('Vérifie la liste des pièces jointes du projet.');
}

export function tracerPixels(rgb,w,h,traits){
  const base=Math.min(w,h);
  for(const [couleur,rayon] of [[[255,255,255],.008],[[242,36,64],.0045]]){
    const r=Math.max(1,Math.round(base*rayon));
    function rond(x,y){
      for(let j=Math.max(0,y-r);j<=Math.min(h-1,y+r);j++){
        const d=Math.floor(Math.sqrt(Math.max(0,r*r-(j-y)**2)));
        for(let i=Math.max(0,x-d);i<=Math.min(w-1,x+d);i++)rgb.set(couleur,3*(j*w+i));
      }
    }
    for(const trait of traits){
      let dernier;
      for(const [u,v] of trait){
        const x=u*(w-1)/1000,y=v*(h-1)/1000;
        if(dernier){
          const dx=x-dernier.x,dy=y-dernier.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,r*.6)));
          for(let k=0;k<=n;k++)rond(Math.round(dernier.x+dx*k/n),Math.round(dernier.y+dy*k/n));
        }
        dernier={x,y};
      }
    }
  }
  return rgb;
}
export async function annotation(P,a,verifier){
  const traits=traitsPropres(a.dessin);
  const controler=()=>{
    verifier();
    if(fichierLivre(P,a.video)!==a.revision)throw Error('La vidéo a changé. Reprends le dessin sur la nouvelle version.');
  };
  controler();
  const fichier=path.join(P.racine,'vidéos',a.video);
  const info=await sonderVideo(fichier);
  if(!Number.isFinite(a.temps)||a.temps<0||a.temps>=info.duree||!info.largeur||!info.hauteur)
    throw Error('Choisis une image du film à annoter.');
  const echelle=Math.min(1,1024/Math.max(info.largeur,info.hauteur));
  const w=Math.ceil(info.largeur*echelle/2)*2,h=Math.ceil(info.hauteur*echelle/2)*2;
  const {out}=await lancer(FFMPEG,['-nostdin','-v','error','-ss',String(a.temps),'-i',fichier,'-map','0:v:0','-frames:v','1',
    '-vf',`scale=${w}:${h}`,'-pix_fmt','rgb24','-f','rawvideo','-'],{dureeMax:10000});
  if(out.length!==3*w*h)throw Error('Impossible de relire l’image indiquée.');
  const image=await lancer(FFMPEG,['-nostdin','-v','error','-f','rawvideo','-pixel_format','rgb24','-video_size',`${w}x${h}`,
    '-i','pipe:0','-frames:v','1','-c:v','mjpeg','-q:v','2','-f','image2pipe','-'],{entree:tracerPixels(out,w,h,traits),dureeMax:10000});
  controler();controlerPiece(P);
  const x=await televerserPiece(P,'zone-a-'+Math.round(a.temps*1000)+'ms.jpg',Readable.from([image.out]));
  try{controler();}catch(e){retirerPiece(P,x.id);throw e;}
  return x.id;
}
