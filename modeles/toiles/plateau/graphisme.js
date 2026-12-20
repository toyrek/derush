// Dessins en unités du petit côté. Le lettrage reste indépendant de la caméra.
import {aleatoire,borner,lisser,mesure,sortir} from './partition.js';

const tour=2*Math.PI;
const papier='#f5f2e7',nuit='#0c1520',blanc='#fffdf8';
const nombre=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:3});
export function encre(fond){
  const rgb=fond.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.37?'#101418':blanc;
}
export function atelierGraphique({c,w,h,debout,plan:p,graine,alpha,logo}){
  const {titre,sousTitre,couleur:accent}=p;
  const hasard=aleatoire(graine);
  const texture=document.createElement('canvas');
  texture.width=texture.height=144;
  const stylo=texture.getContext('2d'),mat=stylo.createImageData(144,144);
  for(let i=0;i<mat.data.length;i+=4){
    mat.data[i]=mat.data[i+1]=mat.data[i+2]=hasard()<.5?255:0;
    mat.data[i+3]=hasard()*14;
  }
  stylo.putImageData(mat,0,0);
  const grain=c.createPattern(texture,'repeat');
  const traces=Array.from({length:p.leger?85:245},(_,i)=>{
    const a=hasard()*tour;
    return {x:Math.cos(a),y:Math.sin(a),v:210+hasard()**1.5*1360,fin:.45+hasard()*.65,
      taille:1.6+hasard()**2*6,retard:hasard()*.08,gravite:130+hasard()*510,chaud:i%4===0};
  });
  const a=w/2,b=h/2,marge=.071*w;
  const mesures=p.scene==='chiffres'?p.lignes.map(mesure):[];
  const sous=(op,fn)=>{c.save();c.globalAlpha*=borner(op);fn();c.restore();};
  function rect(x,y,L,H,col,r=0){
    c.fillStyle=col;
    if(!r)c.fillRect(x,y,L,H);
    else {c.beginPath();c.roundRect(x,y,L,H,r);c.fill();}
  }
  function trait(points,col,ep=2){
    c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(pt=>c.lineTo(...pt));
    c.lineJoin='round';c.lineCap='round';c.lineWidth=ep;c.strokeStyle=col;c.stroke();
  }
  function rond(x,y,r,col,ep=0){
    if(r<=0)return;
    c.beginPath();c.arc(x,y,r,0,tour);
    if(ep){c.strokeStyle=col;c.lineWidth=ep;c.stroke();}
    else{c.fillStyle=col;c.fill();}
  }
  function taille(texte,police,hauteur,max){
    c.font=hauteur+'px '+police;
    const longueur=c.measureText(texte).width;
    return Math.min(hauteur,hauteur*max/Math.max(1,longueur));
  }
  function ecrire(texte,x,y,haut,max,police='Geist',col=nuit,align='left'){
    if(!texte)return;
    const taillePolice=taille(texte,police,haut,max);
    c.font=taillePolice+'px '+police;c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;
    const r=c.measureText(texte);
    c.fillText(texte,x,y);
    window.plusPetitTexte=Math.min(window.plusPetitTexte??Infinity,taillePolice/w*390);
    return r.width;
  }
  function halo(x,y,r,col,force){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    for(const [f,v] of [[0,1],[.12,.62],[.35,.2],[1,0]])g.addColorStop(f,col+Math.round(borner(force*v)*255).toString(16).padStart(2,'0'));
    rect(x-r,y-r,2*r,2*r,g);
  }
  function fond(col){
    if(alpha)return;
    rect(0,0,w,h,col);
    rect(0,0,w,h,grain);
  }
  function impact({depuis:t,u}){
    fond('#060716');
    const x=a,y=h*.5;
    const arrivee=lisser(-p.duree*p.repere,0,t),fuite=lisser(0,.27,t);
    const avant=1-fuite;
    const pointe=x*(1-(1-arrivee)**.52);
    c.save();c.translate(x,y);c.rotate(-.16+p.roulis*Math.PI/180);c.translate(-x,-y);
    c.globalCompositeOperation='lighter';
    if(!alpha)halo(x,y,800,accent,.07+.08*u);
    if(avant>0){
      const panache=c.createLinearGradient(-x*.3,0,pointe,0);
      panache.addColorStop(0,accent+'00');panache.addColorStop(.9,accent+'aa');panache.addColorStop(1,'#ffffff');
      sous(avant,()=>{
        const gauche=pointe-w*.85;
        trait([[gauche,y],[pointe,y]],panache,6);
        for(let i=1;i<=5;i++)sous(.13/i,()=>trait([[gauche,y],[pointe,y]],accent,16*i));
        for(let i=0;i<32;i++){
          const d=i*27+(u*800)%27;
          const delta=Math.sin(i*12.7)*d*.095;
          sous(.46,()=>trait([[pointe-d-38,y+delta],[pointe-d,y+delta]],accent,1.5));
        }
        halo(pointe,y,175,accent,1);halo(pointe,y,50,'#ffffff',.9);
      });
    }
    if(t>=0){
      const onde=1-Math.exp(-t*3.4),lueur=Math.exp(-Math.max(t,0)*5.8);
      halo(x,y,605,accent,lueur*.92);halo(x,y,268,'#fff8cd',lueur);
      sous((1-onde)**1.4,()=>{
        for(let i=0;i<4;i++)rond(x,y,onde*(651-33*i),accent,10-i*2);
        c.save();c.translate(x,y);c.scale(1,.32);rond(0,0,onde*1100,blanc,5);c.restore();
      });
      for(const d of traces){
        const z=t-d.retard;
        if(z<=0||z>=d.fin*1.63)continue;
        // La traînée suit les mêmes équations que le fragment à deux instants.
        const lieu=q=>{const r=d.v*(1-Math.exp(-q*2.35))*.75;return [x+r*d.x,y+r*d.y+d.gravite*q*q];};
        const pt=lieu(z);
        sous(1-lisser(.08,d.fin*1.63,z),()=>{
          trait([lieu(Math.max(0,z-.045)),pt],d.chaud?'#ffe9c3':accent,d.taille);
          if(d.taille>5)halo(...pt,24,accent,.68);
        });
      }
      sous(lueur*.75,()=>trait([[-w*.4,y],[w*1.4,y]],'#fff9e2',3));
    }
    c.restore();
    if(!alpha) sous(lisser(.05,.21,u),()=>{
      ecrire(titre,marge,h*.827,82,w-2*marge,'Gras',blanc);
      ecrire(sousTitre,marge,h*.904,46,w-2*marge,'Geist',blanc);
    });
  }
  function bandeau({u}){
    if(!alpha){fond('#122a38');halo(w*.77,h*.13,h*.81,accent,.23);}
    const arrivee=sortir(u/.18),sortie=lisser(.84,1,u);
    const l=w*(debout?.84:.63),y=h*.77,hauteur=debout?203:173;
    sous(1-sortie,()=>{
      c.translate(marge-48*(1-arrivee),y-hauteur*.5+30*sortie);
      c.beginPath();c.rect(0,0,l*arrivee,hauteur);c.clip();
      rect(0,0,l,hauteur,'#10151df5',8);rect(0,0,10,hauteur,accent);
      ecrire(titre,41,hauteur*.34,debout?71:63,l-75,'Gras',blanc);
      sous(sortir((u-.035)/.19),()=>ecrire(sousTitre,43,hauteur*.748,46,l-79,'Geist','#eeeff1'));
    });
  }
  function cinetique({u}){
    fond('#111018');
    const f=sortir(u/.29),z=lisser(.83,1,u);
    const mot=titre.normalize('NFC').toLocaleUpperCase('fr-FR');
    const s=taille(mot,'Affiche',Math.min(h*.45,400),w*.84);
    c.font=s+'px Affiche';c.textBaseline='middle';c.textAlign='left';
    // Le milieu de la police n’est pas le milieu des lettres. L’accent du É
    // et la queue du Q doivent tous deux rester à l’intérieur du masque.
    const r=c.measureText(mot),x=(w-r.width)/2,y=h*.475;
    const base=y+(r.actualBoundingBoxAscent-r.actualBoundingBoxDescent)*.5;
    const demi=Math.max(s*.59,(r.actualBoundingBoxAscent+r.actualBoundingBoxDescent)*.5+s*.055);
    const bord=demi+s*.06;
    sous(f*(1-z),()=>{
      rect(marge,y-bord,(w-marge*2)*f,4,accent);
      rect(w-marge-(w-marge*2)*f,y+bord,(w-marge*2)*f,4,accent);
    });
    let indice=0;
    const lettres=Intl.Segmenter?Array.from(new Intl.Segmenter('fr').segment(mot),x=>x.segment):Array.from(mot);
    for(const lettre of lettres){
      c.font=s+'px Affiche';
      const gauche=c.measureText(mot.slice(0,indice)).width;
      const progression=sortir((u-.1*indice/Math.max(1,mot.length))/.19);
      sous(1-z,()=>{
        c.beginPath();c.rect(0,y-demi,w,2*demi);c.clip();
        const glissement=(1-progression-z)*2*demi;
        const teinte=indice+lettre.length===mot.length?accent:blanc;
        ecrire(lettre,x+gauche,base+glissement,s,w,'Affiche',teinte);
      });
      indice+=lettre.length;
    }
    sous(lisser(.13,.25,u)*(1-z),()=>ecrire(sousTitre,a,y+bord+71,46,w*.85,'Mono',blanc,'center'));
  }
  function signature({u}){
    fond('#10191b');
    const entree=sortir(u/.29),ouverture=sortir((u-.12)/.28);
    const x=a,y=b-118*ouverture;
    sous(entree,()=>{
      c.translate(x,y);c.scale(.66+.34*entree,.66+.34*entree);
      if(logo){
        const facteur=Math.min(w*.55/logo.width,305/logo.height);
        c.drawImage(logo,-logo.width*facteur/2,-logo.height*facteur/2,logo.width*facteur,logo.height*facteur);
      }else{
        // Trois rubans qui viennent former une crête.
        for(let i=0;i<3;i++){
          const f=sortir((u-i*.035)/.23);
          sous(f,()=>{
            c.translate(0,(1-f)*121);
            c.beginPath();c.moveTo(-168+i*79,103);c.lineTo(-38+i*79,-119+i*43);
            c.lineTo(-10+i*79,-72+i*43);c.lineTo(-111+i*79,103);c.closePath();
            c.fillStyle=i===1?blanc:accent;c.fill();
          });
        }
        rond(82,-85,24*entree,accent);
      }
    });
    sous(ouverture,()=>{
      const y=b+109+(1-ouverture)*40;
      ecrire(titre,a,y,145,w*.81,'Gras',blanc,'center');
      ecrire(sousTitre,a,y+131,46,w*.81,'Geist',blanc,'center');
    });
  }
  function entete(u){
    const av=sortir(u/.18);
    rect(marge,h*.097,68*av,9,accent);
    sous(.5+.5*av,()=>{
      ecrire(titre,marge,h*.185+(1-av)*24,debout?106:86,w-2*marge,'Gras');
      ecrire(sousTitre,marge,h*.274,debout?48:46,w-2*marge,'Geist','#39485a');
    });
  }
  function chiffres({geste,u}){
    fond(papier);
    entete(u);
    const valeurs=mesures.map(x=>x.valeur);
    const haut=Math.max(0,...valeurs),bas=Math.min(0,...valeurs),echelle=haut-bas||1;
    const origine=h*.825-(0-bas)/echelle*h*.388;
    const pas=(w-marge*2)/valeurs.length;
    const record=valeurs.indexOf(Math.max(...valeurs));
    const couleurTexte=encre(accent)===blanc?accent:nuit;
    // Le nombre et la barre arrivent ensemble sur leur valeur au temps fort.
    const avance=i=>{
      const delai=i*.13/mesures.length;
      return sortir((geste-delai)/(.5-delai));
    };
    const chiffre=(d,i)=>nombre(Number((d.valeur*avance(i)).toFixed((String(d.valeur).split('.')[1]||'').length)));
    // Sur téléphone les noms longs deviennent illisibles sous sept colonnes.
    // Les barres passent en lignes, avec la même origine pour les deux signes.
    const minimum=debout?13:9.5;
    const enLignes=mesures.some(d=>taille(d.nom,'Geist',46,pas*.91)*390/w<minimum||
      taille(nombre(d.valeur),'Gras',46,pas*.92)*390/w<minimum);
    if(enLignes){
      const debut=h*.358,ligne=h*.59/mesures.length;
      const ep=Math.min(ligne*.22,46),longueur=w-2*marge,zero=marge-bas/echelle*longueur;
      const hautTexte=Math.min(49,ligne*.42);
      for(const [i,d] of mesures.entries()){
        const col=i===record?accent:'#223546';
        const y=debut+i*ligne+ligne*.21,base=y+ligne*.305;
        const l=d.valeur*avance(i)/echelle*longueur;
        ecrire(d.nom,marge,y,hautTexte,longueur*.64,'Geist','#30404b');
        ecrire(chiffre(d,i),w-marge,y,hautTexte,longueur*.33,'Gras',i===record?couleurTexte:nuit,'right');
        rect(marge,base,longueur,ep,'#20344819',ep*.17);
        if(l)rect(Math.min(zero,zero+l),base,Math.abs(l),ep,col,Math.min(ep*.17,Math.abs(l)/2));
        if(bas<0)trait([[zero,base-3],[zero,base+ep+3]],nuit,2.4);
      }
      return;
    }
    for(let i=0;i<5;i++){
      const y=h*(.437+.097*i);
      c.setLineDash([6,11]);trait([[marge,y],[w-marge,y]],'#15243423',1.8);c.setLineDash([]);
    }
    for(const [i,d] of mesures.entries()){
      const x=marge+pas*(i+.5);
      const f=avance(i);
      const val=d.valeur*f,dy=val/echelle*h*.388;
      const hauteur=Math.abs(dy);
      const y=origine-dy;
      const col=i===record?accent:'#223546';
      rect(x-pas*.335,Math.min(y,origine),pas*.67,hauteur,col,Math.min(11,hauteur/2));
      ecrire(chiffre(d,i),x,y+(d.valeur<0?33:-32),46,pas*.92,'Gras',i===record?couleurTexte:nuit,'center');
      ecrire(d.nom,x,h*.925,46,pas*.91,'Geist','#30404b','center');
    }
    trait([[marge,origine],[w-marge,origine]],nuit,2.4);
  }
  function etapes({u,geste}){
    fond(papier);
    entete(u);
    const n=p.lignes.length;
    // Le premier et le dernier libellé gardent six pour cent de marge.
    c.font='47px Geist';
    const bord=Math.max(...[p.lignes[0],p.lignes.at(-1)].map(l=>c.measureText(l).width));
    const distance=Math.min(w*.71,w*.88-Math.min(bord,w*.26));
    const largeur=Math.min(distance/(n-1)*.92,w*.26);
    const vertical=debout||p.lignes.some(l=>taille(l,'Geist',47,largeur)*390/w<10);
    const pas=(vertical?h*.49:distance)/(n-1);
    const couleurTexte=encre(accent);
    const avance=lisser(.05,.81,geste)*(n-.57);
    const pos=i=>vertical?[w*.215,h*.393+i*pas]:[(w-distance)/2+i*pas,h*.584];
    trait([pos(0),pos(n-1)],'#c0c6c1',5);
    trait([pos(0),pos(Math.min(n-1,avance))],accent,7);
    for(let i=0;i<n;i++){
      const [x,y]=pos(i);
      const f=lisser(-.31,.15,avance-i);
      const r=Math.min(pas*.314,vertical?83:104);
      rond(x,y,r+12,papier);
      rond(x,y,r,'#ccd4ce',2);
      rond(x,y,r*f,accent);
      ecrire(String(i+1).padStart(2,'0'),x,y,r*.76,r*1.6,'Gras',f>.5?couleurTexte:nuit,'center');
      sous(.36+.64*f,()=>{
        if(vertical)ecrire(p.lignes[i],w*.37,y,53,w*.55,'Gras');
        else ecrire(p.lignes[i],x,y+r+67,47,largeur,'Geist',nuit,'center');
      });
    }
  }
  function repere(position,opacite,clair=false){
    if(!position?.visible||p.leger||!p.legende)return;
    const {x,y}=position;
    // Le côté de la légende reste le même quand le sujet franchit le centre.
    const bord=Math.min(x,w-x,y,h*.71-y);
    const sens=p.scene==='nuage'&&debout?1:-1;
    const encreTrait=clair?blanc:accent;
    const corps=debout?40:46;
    c.font=corps+'px Geist';
    const largeur=Math.min(w*.33,c.measureText(p.legende).width+61);
    const gauche=borner(x+sens*115-(sens<0?largeur:0),42,w-largeur-42);
    const fin=sens>0?gauche:gauche+largeur,haut=Math.max(84,y-123);
    const place=sens*(fin-x);
    sous(opacite*lisser(35,128,bord)*lisser(0,83,place),()=>{
      rond(x,y,15,'#08101f88');rond(x,y,8,encreTrait);rond(x,y,17,encreTrait,2.4);
      trait([[x,y-17],[x,y-58],[x+sens*Math.min(place,55),haut],[fin,haut]],encreTrait,2.5);
      rect(gauche,haut-38,largeur,76,'#0b1725ea',10);
      rect(gauche+2,haut-20,5,40,accent,2);
      ecrire(p.legende,gauche+32,haut+1,corps,largeur-56,'Geist',blanc);
    });
  }
  function paysages({u},position){
    const entree=sortir(u/.23);
    const hauteurTitre=debout?133:116;
    if(!alpha){
      const fond=c.createLinearGradient(0,h,0,h*.53);
      fond.addColorStop(0,'#030e22cb');fond.addColorStop(.64,'#05113161');fond.addColorStop(1,'#00000000');
      rect(0,h*.53,w,.48*h,fond);
      rect(0,0,w,h,grain);
    }
    sous(.1+entree*.9,()=>{
      const y=h*.792+36*(1-entree);
      ecrire(titre,marge,y,hauteurTitre,w-2*marge,'Roman',blanc);
      ecrire(sousTitre,marge,y+117,47,w-2*marge,'Geist',blanc);
    });
    repere(position,lisser(.18,.37,u)*(1-lisser(.74,.97,u)),true);
  }
  function objet({u,geste},position){
    const entre=sortir(u/.18);
    const vertical=debout||w<1320;
    const longueur=vertical?w-2*marge:w*.375;
    const y=vertical?h*.788:h*.711;
    if(!alpha){
      const ombre=c.createLinearGradient(0,h,0,y-140);
      ombre.addColorStop(0,'#03081180');ombre.addColorStop(1,'#03081100');
      rect(0,y-140,w,h-y+140,ombre);
    }
    sous(.2+.8*entre,()=>{
      rect(marge,y-95,85*entre,7,accent);
      ecrire(titre,marge,y+(1-entre)*37,104,longueur,'Gras',blanc);
      ecrire(sousTitre,marge,y+98,46,vertical?longueur:w*.45,'Geist','#e7eff3');
    });
    repere(position,lisser(.13,.35,geste)*(1-lisser(.73,.91,geste)));
  }
  return (temps,position)=>{
    window.plusPetitTexte=null;
    if(p.scene==='traversee')return paysages(temps,position);
    if(p.scene==='optique'||p.scene==='nuage')return objet(temps,position);
    ({impact,signature,titre:cinetique,bandeau,chiffres,etapes})[p.scene](temps);
  };
}
