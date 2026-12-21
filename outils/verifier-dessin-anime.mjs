// En lecture seule sur le dossier exporté. La vérification native travaille dans un dossier temporaire.
import {verifierExportAnime} from '../lib/verification-anime.mjs';

const args=process.argv.slice(2),opentoonz=args.includes('--opentoonz');
const dossiers=args.filter(s=>!s.startsWith('--'));
try{
  if(!dossiers.length||args.some(s=>s.startsWith('--')&&!['--opentoonz','--json'].includes(s)))
    throw Error('Indique le dossier exporté après node outils/verifier-dessin-anime.mjs, puis éventuellement --opentoonz ou --json.');
  const resultats=[];
  for(const d of dossiers)resultats.push(await verifierExportAnime(d,{opentoonz}));
  if(args.includes('--json'))console.log(JSON.stringify(resultats,null,2));
  else for(const [i,x] of resultats.entries()){
    console.log('✓ Scène '+(i+1)+' · '+x.dessins+' dessins vérifiés, '+x.images+' images à '+x.fps+' i/s.'+
      (x.opentoonz?' Chaque pose a aussi été rendue par OpenToonz.':''));
    if(!x.film){console.log('Scène de travail sans MP4.');continue;}
    const {vues,audio,remarques,pire}=x.film;
    console.log('✓ Film décodé en entier, '+vues+' vues relues, '+remarques+' remarque(s). '+
      (audio?'Piste stéréo comparée au WAV. Accent à l’échantillon '+audio.point+'.':'Film muet.'));
    console.log('Écart moyen le plus fort sur une image réduite · '+pire.ecart+' sur 255 à l’image '+(pire.image+1)+' (dessin '+pire.dessin+').');
    console.log('Regarde le film à taille de diffusion pour juger les contours et les raccords.');
  }
}catch(e){console.error(e.message);process.exitCode=1;}
