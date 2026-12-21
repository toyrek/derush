// Un repère de la feuille déclenche le même bruitage en lecture et au rendu. Stéréo à 48 kHz.
import {durees} from './poses-anime.js';
export const frequenceAnime=48000;
export function bruitage(p){
  if(!['envol','encre','carillon'].includes(p.son))return null;
  const {images,debuts}=durees(p.dessins);
  const nombre=images*frequenceAnime/p.fps;
  const point=debuts[p.accent]*frequenceAnime/p.fps;
  const gauche=new Float32Array(nombre),droite=new Float32Array(nombre);
  if(p.son==='carillon'){
    // Les partiels d’une petite cloche de verre s’éteignent à des vitesses différentes.
    const frequences=[987.77,1321.5,2317.3,3537.1,5170.3];
    for(let i=point;i<nombre;i++){
      const t=(i-point)/frequenceAnime;
      const bord=Math.min(1,(nombre-i-1)/1680);
      for(const [k,hz] of frequences.entries()){
        const s=t-(k===1?.036:0);
        if(s<0)continue;
        const env=Math.min(1,s*460)*Math.exp(-s*(1.9+k*.77))*bord;
        const note=env*.19/(1+k*.72)*Math.sin(2*Math.PI*hz*s);
        gauche[i]+=note*(k%2?.72:1);
        droite[i]+=note*(k%2?1:.76);
      }
    }
    return {gauche,droite,point,nombre};
  }
  let graine=1531,grave=0,air=0;
  const bruit=()=>{graine=(Math.imul(graine,1664525)+1013904223)>>>0;return graine/2147483648-1;};
  const vol=p.son==='envol';
  const debut=Math.max(0,point-(vol?10560:1200)),fin=Math.min(nombre,point+(vol?88000:13000));
  for(let i=debut;i<fin;i++){
    const t=(i-point)/frequenceAnime;
    const temps=Math.max(0,t),phase=2*Math.PI*temps;
    const r=bruit();
    grave+=.024*(r-grave);
    air+=.11*(r-air);
    const souffle=vol?Math.exp(-((t/.112)**2)):.3*Math.exp(-((t/.016)**2));
    const froissement=souffle*(vol?.86*grave+.21*air:.48*(r-air));
    const bord=Math.min(1,(nombre-1-i)/1200,i/360,(i-debut)/420,(fin-1-i)/820);
    const note=vol?Math.min(1,temps*120)*Math.exp(-temps*3.6)*(.116*Math.sin(phase*659.255)+.044*Math.sin(phase*990.2)+.021*Math.sin(phase*1984))
      :Math.min(1,temps*1800)*Math.exp(-temps*59)*(.178*Math.sin(phase*291)+.086*Math.sin(phase*752));
    const position=Math.max(-.32,Math.min(.32,t*1.6));
    gauche[i]=bord*((1-position)*froissement+note);
    droite[i]=bord*((1+position)*froissement+.92*note);
  }
  return {gauche,droite,point,nombre};
}
