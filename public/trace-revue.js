// Les traits sont des points entiers au millième de l'image. Ni image ni chemin dans la demande.
export function traitsPropres(dessin){
  let n=0;
  if(!Array.isArray(dessin)||!dessin.length||dessin.length>16||dessin.some(trait=>
    !Array.isArray(trait)||trait.length<2||(n+=trait.length)>1200||trait.some(p=>!Array.isArray(p)||p.length!==2||
      !p.every(v=>Number.isInteger(v)&&v>=0&&v<=1000))))throw Error('Le tracé est illisible ou trop long. Dessine une zone plus simple.');
  return dessin.map(trait=>trait.map(([x,y])=>[x,y]));
}
export function peindreTraits(toile,traits){
  const ctx=toile.getContext('2d'),l=toile.width,h=toile.height;
  ctx.clearRect(0,0,l,h);ctx.lineJoin='round';ctx.lineCap='round';
  for(const [couleur,taille] of [['#fff',.015],['#f13045',.008]]){
    ctx.strokeStyle=couleur;ctx.lineWidth=Math.max(2,Math.min(l,h)*taille);
    ctx.beginPath();
    for(const ligne of traits){
      for(const [i,[x,y]] of ligne.entries())ctx[i?'lineTo':'moveTo'](x*l/1000,y*h/1000);
    }
    ctx.stroke();
  }
}
