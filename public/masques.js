// Coordonnées relatives à l'image visible, indépendantes de la résolution du MP4.
const borner=(x,min,max)=>Math.max(min,Math.min(x,max));
const court=x=>Math.round(x*100000)/100000;
export const stylesMasque=['opaque','flou'];
export const sourcesMasque=['Visage','Plaque','Adresse','Coordonnées','Numéro','Code','Zone libre'];

export function rectanglePropre(b){
  if(![b?.x,b?.y,b?.l,b?.h].every(Number.isFinite)||b.l<=0||b.h<=0)return null;
  const x=borner(b.x,0,1),y=borner(b.y,0,1);
  const l=borner(b.x+b.l,0,1)-x,h=borner(b.y+b.h,0,1)-y;
  return l<.002||h<.002?null:{x:court(x),y:court(y),l:court(l),h:court(h)};
}

export function lireMasques(liste,duree) {
  if(!Array.isArray(liste)||liste.length>400||!Number.isFinite(duree)||duree<=0)
    throw Error('Vérifie le film et le nombre de masques (400 au maximum).');
  let compte=0;
  return liste.map((m,i)=>{
    const erreur=()=>Error('Vérifie le masque '+(i+1)+' et ses repères dans la vidéo.');
    if(!Number.isFinite(m?.debut)||!Number.isFinite(m.fin)||m.debut<0||m.fin>duree+.02||m.fin<=m.debut||
      !Array.isArray(m.points)||!m.points.length||!stylesMasque.includes(m.style)||(compte+=m.points.length)>15000)throw erreur();
    const points=m.points.map(p=>{
      const b=rectanglePropre(p);
      if(!b||!Number.isFinite(p.t)||p.t<0||p.t>duree+.02)throw erreur();
      return {t:court(p.t),...b};
    }).sort((a,b)=>a.t-b.t);
    return {debut:m.debut,fin:Math.min(duree,m.fin),points,style:m.style,
      marge:borner(Number.isFinite(m.marge)?m.marge:.15,0,1),retenu:m.retenu===true,incertain:m.incertain===true,
      type:sourcesMasque.includes(m.type)?m.type:'Zone libre'};
  });
}

export function positionMasque(m,t,elargir=true){
  const pts=m.points;
  let bas=0,haut=pts.length-1;
  while(haut-bas>1){const i=(bas+haut)>>1;if(pts[i].t<=t)bas=i;else haut=i;}
  const a=pts[bas],b=pts[haut];
  const f=borner((t-a.t)/Math.max(.00001,b.t-a.t),0,1);
  const valeur=k=>a[k]+f*(b[k]-a[k]);
  const l=valeur('l'),h=valeur('h'),marge=elargir?m.marge:0;
  return rectanglePropre({x:valeur('x')-marge*l,y:valeur('y')-marge*h,l:l*(1+2*marge),h:h*(1+2*marge)});
}
export function corrigerPoint(m,t,boite){
  const b=rectanglePropre(boite);
  if(!b||t<m.debut||t>m.fin)throw Error('Place le repère dans la durée du masque.');
  m.points=m.points.filter(p=>Math.abs(p.t-t)>.015);
  m.points.push({t:court(t),...b});m.points.sort((a,b)=>a.t-b.t);
}
