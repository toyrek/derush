// On relie les boîtes proches sans conserver d'identité ni de texte reconnu.
import {rectanglePropre} from '../public/masques.js';
export function natureSensible(s){
  const texte=String(s??'').normalize('NFKC').trim().toUpperCase();
  if(/@\s*[A-Z0-9._-]+\s*\.\s*[A-Z]{2,}|(?:HTTPS?:\/\/|WWW\.)|(?:RUE|AVENUE|BOULEVARD|IMPASSE|CHEMIN|ADRESSE|ADDRESS|STREET|ROAD)\b|住所/.test(texte))return 'Adresse';
  if(/[+-]?\d{1,2}\.\d{3,}\s*[,; ]\s*[+-]?\d{1,3}\.\d{3,}/.test(texte))return 'Coordonnées';
  if(/\b(?:[A-Z]{2}[- ]?\d{3}[- ]?[A-Z]{2}|\d{1,4}[- ]?[A-Z]{2,3}[- ]?\d{2,3}|[A-Z]{1,3}-[A-Z]{1,2}[- ]\d{2,4}|[A-Z]{2}\d{2}\s?[A-Z]{3})\b|[ぁ-んァ-ン一-龯].*\d{1,2}[-・]\d{2}/u.test(texte))return 'Plaque';
  if(/\b(?:CODE|CLÉ|CLE|PASSWORD|MOT DE PASSE|IBAN|RIB|CVV|PIN|PASSEPORT|PASSPORT|BILLET|CARTE|SSID|WIFI|WI-FI)\b/.test(texte))return 'Code';
  if(/(?:\d[\s()+.\/-]*){7,}/.test(texte))return 'Numéro';
  return null;
}
const distance=(a,b)=>Math.hypot((a.x+a.l*.5-b.x-b.l*.5)/Math.max(a.l,b.l),(a.y+a.h*.5-b.y-b.h*.5)/Math.max(a.h,b.h));
function boites(image){
  const brutes=[];
  const ajouter=(type,b)=>{
    const r=rectanglePropre(b);
    if(type&&r&&!brutes.some(x=>x.type===type&&distance(x,r)<.4))brutes.push({type,...r});
  };
  for(const [x,y,l,h,confiance] of image?.visages??[])if(confiance>=.45)ajouter('Visage',{x,y,l,h});
  for(const [x,y,l,h] of image?.plaques??[])ajouter('Plaque',{x,y,l,h});
  for(const ligne of image?.lignes??[])ajouter(natureSensible(ligne?.t),ligne);
  return brutes;
}
export function assemblerMasques(images,{debut,fin,ips}){
  const pistes=[];
  let total=0;
  for(const [i,image] of images.entries()){
    const t=Math.min(fin,debut+i/ips),associes=new Set();
    for(const detection of boites(image)){
      const {type,...r}=detection;
      const attente=(type==='Visage'?2.1:4.1)/ips;
      let meilleure=null,ecart=1.5;
      for(const p of pistes){
        if(p.type!==type||associes.has(p))continue;
        const b=p.points.at(-1);
        if(t-b.t>attente||r.l/b.l>2.8||b.l/r.l>2.8||r.h/b.h>2.8||b.h/r.h>2.8)continue;
        const d=distance(b,r);
        if(d<ecart){ecart=d;meilleure=p;}
      }
      if(!meilleure){
        meilleure={type,points:[],debut:Math.max(debut,t-attente*.6),fin:t,style:'opaque',marge:type==='Visage'?.33:.22,retenu:false,incertain:false};
        pistes.push(meilleure);
      }else if(t-meilleure.points.at(-1).t>attente*.8||ecart>.7)meilleure.incertain=true;
      associes.add(meilleure);
      meilleure.fin=Math.min(fin,t+attente*.6);
      meilleure.points.push({t,...r});total++;
    }
    if(pistes.length>400||total>14000)throw Error('Beaucoup de zones sur ce passage. Choisis une plage plus courte.');
  }
  for(const p of pistes)if(p.points.length===1)p.incertain=true;
  return pistes;
}

// Suivi d'une zone dessinée sur des images en niveaux de gris. Recherche locale
// d'un déplacement. Une rupture ou un manque de contraste restent signalés à l'écran.
export function suivreZone(images,L,H,initiale,{debut,ips}){
  const n=Math.floor(images.length/(L*H));
  const points=[{t:debut,...initiale}];
  let x=Math.round(initiale.x*L),y=Math.round(initiale.y*H);
  const l=Math.max(2,Math.round(initiale.l*L)),h=Math.max(2,Math.round(initiale.h*H));
  let incertain=false;
  for(let i=1;i<n;i++){
    const precedent=(i-1)*L*H;
    const repere=[];
    let somme=0,carres=0;
    for(let b=0;b<h;b+=Math.max(1,Math.floor(h/13)))for(let a=0;a<l;a+=Math.max(1,Math.floor(l/13))){
      if(x+a>=L||y+b>=H)continue;
      const k=(y+b)*L+x+a,v=images[precedent+k];
      repere.push(k);somme+=v;carres+=v*v;
    }
    const contraste=Math.sqrt(Math.max(0,carres/repere.length-(somme/repere.length)**2));
    if(!repere.length||contraste<5){incertain=true;break;}
    let score=Infinity,bx=0,by=0;
    const calculer=(dx,dy)=>{
      if(x+dx<0||y+dy<0||x+dx+l>L||y+dy+h>H)return;
      const d=dy*L+dx;
      let erreur=0;
      for(const k of repere)erreur+=Math.abs(images[precedent+k]-images[precedent+L*H+k+d]);
      erreur=erreur/repere.length+Math.hypot(dx,dy)*.17;
      if(erreur<score){score=erreur;bx=dx;by=dy;}
    };
    for(let dy=-18;dy<=18;dy+=2)for(let dx=-18;dx<=18;dx+=2)calculer(dx,dy);
    const ox=bx,oy=by;
    for(let dy=oy-1;dy<=oy+1;dy++)for(let dx=ox-1;dx<=ox+1;dx++)calculer(dx,dy);
    if(score>Math.min(48,contraste*1.35)){incertain=true;break;}
    if(score>25)incertain=true;
    x+=bx;y+=by;
    points.push({t:debut+i/ips,x:x/L,y:y/H,l:initiale.l,h:initiale.h});
  }
  return {points,incertain};
}
