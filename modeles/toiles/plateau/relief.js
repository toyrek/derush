// Une perspective commune pour les maquettes, la cabine et les points. Les traits de légende
// partent de la géométrie projetée à travers la caméra, y compris pendant le roulis.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {aleatoire,borner,lisser} from './partition.js';

const tour=2*Math.PI;
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const nuance=(couleur,metal=0,rugosite=.67,options={})=>new T.MeshStandardMaterial({color:couleur,metalness:metal,roughness:rugosite,...options});
const simple=couleur=>new T.MeshBasicMaterial({color:couleur});
function placer(parent,objet,x=0,y=0,z=0){
  parent.add(objet);objet.position.set(x,y,z);return objet;
}
const ajouter=(parent,geometrie,matiere,...pos)=>placer(parent,new T.Mesh(geometrie,matiere),...pos);
const boite=(parent,matiere,l,h,p,x,y,z,r=0)=>ajouter(parent,r?new RoundedBoxGeometry(l,h,p,2,r):new T.BoxGeometry(l,h,p),matiere,x,y,z);
function barre(parent,mat,a,b,r){
  const objet=ajouter(parent,new T.CylinderGeometry(r,r,a.distanceTo(b),10),mat);
  objet.position.lerpVectors(a,b,.5);
  objet.quaternion.setFromUnitVectors(v(0,1,0),b.clone().sub(a).normalize());
  return objet;
}
function eclairer(scene,couleur,force,x,y,z){
  return placer(scene,new T.DirectionalLight(couleur,force),x,y,z);
}
export async function preparerRelief(o){
  const {c,L,H,w,h,plan}=o;
  const rendu=o.rendu??new T.WebGLRenderer({antialias:!plan.leger,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  rendu.setSize(L,H,false);
  rendu.outputColorSpace=T.SRGBColorSpace;
  const espace=new T.Scene(),camera=new T.PerspectiveCamera(36,L/H,.08,330);
  camera.zoom=plan.zoom;
  camera.updateProjectionMatrix();
  const lumiere=plan.scene!=='nuage';
  if(lumiere){
    // Un studio de surfaces claires et sombres donne des reflets, sans photo d'environnement.
    const environnement=new RoomEnvironment(),filtre=new T.PMREMGenerator(rendu);
    espace.environment=filtre.fromScene(environnement,.04).texture;
    espace.environmentIntensity=plan.scene==='traversee'?.47:.79;
    environnement.dispose();filtre.dispose();
  }
  const outils={...o,espace,camera,hasard:aleatoire(o.graine),vertical:H/L>.76};
  if(plan.piece&&!outils.donnees)outils.donnees=await (await fetch('./objet.json')).json();
  const action=plan.scene==='traversee'?traverser(outils):plan.scene==='optique'?optique(outils):nuage(outils);
  const image=temps=>{
    const axe=action(temps);
    camera.rotateZ(plan.roulis*Math.PI/180);
    camera.updateMatrixWorld();
    rendu.render(espace,camera);
    c.drawImage(rendu.domElement,0,0,w,h);
    const point=axe.clone().project(camera);
    const info=rendu.info.render;
    window.mesuresPlateau={triangles:info.triangles,points:info.points,appels:info.calls};
    return {visible:Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1,x:(point.x+1)*w/2,y:(1-point.y)*h/2};
  };
  image.rendu=rendu;
  image.liberer=()=>{
    espace.environment?.dispose();
    espace.traverse(objet=>{
      objet.geometry?.dispose();
      for(const m of [objet.material].flat())m?.dispose();
      if(objet.isInstancedMesh)objet.dispose();
    });
    rendu.renderLists.dispose();
  };
  return image;
}

function construireCabine(parent,accent){
  const cabine=placer(parent,new T.Group());
  const rouge=nuance(accent,.24,.31),creme=nuance('#ffe4ad',.13,.37),metal=nuance('#252c34',.64,.27);
  const chrome=nuance('#d6d4ba',.8,.22),verre=nuance('#144258',.65,.17);
  boite(cabine,rouge,2.52,1.97,1.91,0,0,0,.25);
  boite(cabine,metal,2.22,.13,1.65,0,-1.02,0,.06);
  boite(cabine,creme,2.65,.16,2.05,0,1.03,0,.075);
  boite(cabine,metal,2.29,.115,1.53,0,1.151,0,.055);
  boite(cabine,creme,2.548,.09,1.937,0,-.483,0,.044);
  // Les deux flancs et les vitrages d'extrémité ont leur propre épaisseur.
  for(let face=0;face<4;face++){
    const pan=placer(cabine,new T.Group());pan.rotation.y=face*Math.PI/2;
    const longueur=face%2?1.52:2.13,d=face%2?1.255:.955,nb=face%2?2:3;
    for(let i=0;i<nb;i++){
      const x=longueur*((i+.5)/nb-.5),l=longueur/nb-.075;
      boite(pan,metal,l,1.016,.075,x,.27,d,.037);
      boite(pan,verre,l-.063,.951,.047,x,.27,d+.04,.023);
      barre(pan,chrome,v(x-l*.4,.714,d+.072),v(x+l*.4,.714,d+.072),.015);
    }
    for(const sens of [-1,1])barre(pan,metal,v(sens*(longueur*.5+.066),-.43,d),v(sens*(longueur*.5+.066),.89,d),.028);
    barre(pan,chrome,v(-longueur*.5,-.31,d+.11),v(longueur*.5,-.31,d+.11),.031);
    for(const sens of [-1,1])barre(pan,metal,v(sens*longueur*.45,-.31,d+.1),v(sens*longueur*.45,-.31,d),.045);
  }
  for(const z of [-.43,.43]){
    barre(cabine,metal,v(0,1.22,z),v(.14,1.98,0),.073);
    barre(cabine,chrome,v(-.03,1.23,z),v(.09,1.96,0),.028);
  }
  boite(cabine,metal,1.1,.12,.19,.14,2.03,0,.046);
  const roues=[];
  for(const x of [-.23,.5]){
    const roue=ajouter(cabine,new T.CylinderGeometry(.153,.153,.18,28),metal,x,2.15,0);
    roue.rotation.x=Math.PI/2;roues.push(roue);
    ajouter(roue,new T.CylinderGeometry(.064,.064,.186,16),chrome);
  }
  cabine.userData.roues=roues;
  for(let i=0;i<5;i++){
    const vitre=nuance('#c6e5f5',.7,.15,{transparent:true,opacity:.18});
    for(let j=0;j<3;j++){
      const centre=(j-1)*.71;
      barre(cabine,vitre,v(centre-.27+.048*i,.64,1.023),v(centre+.04+.048*i,.27,1.023),.012);
    }
  }
  return cabine;
}
function traverser({espace,camera,hasard,c,w,h,plan:p,vertical}){
  const lumiere='#ffe0b0';
  espace.fog=new T.FogExp2('#edb496',.011);
  placer(espace,new T.HemisphereLight('#fff0d3','#ff9885',1.22));
  eclairer(espace,'#ffe8c9',2.52,-8,4,4);
  eclairer(espace,'#ffd392',3,-3,3,-4);
  const support=placer(espace,new T.Group());
  const cabine=construireCabine(support,p.couleur);
  const metal=nuance('#192d38',.38,.49);
  function hauteur(x){return 1.99+.0028*x*x+.063*x;}
  const points=Array.from({length:91},(_,i)=>v(i-45,hauteur(i-45),0));
  const corde=new T.CatmullRomCurve3(points);
  for(const [z,y,r] of [[0,0,.043],[.095,.59,.017],[-2.8,-.34,.031]])
    ajouter(espace,new T.TubeGeometry(corde,95,r,7,false),metal,0,y,z);
  const pylone=placer(espace,new T.Group(),-10.7,hauteur(-10.7),0);
  for(let j=0;j<2;j++){
    const z=j===0?.37:-3.1;
    barre(pylone,metal,v(-1.1,-13,z),v(-.21,0,z),.14);
    barre(pylone,metal,v(1.1,-13,z),v(.21,0,z),.14);
    for(let i=0;i<8;i++){
      const d=.21+.103*i;
      barre(pylone,metal,v(-d,-1.52*i,z),v(d+.103,-1.52*(i+1),z),.048);
      barre(pylone,metal,v(d,-1.52*i,z),v(-d-.103,-1.52*(i+1),z),.048);
    }
  }
  boite(pylone,metal,1.22,.24,4.7,0,-.17,-1.28);
  // Les crêtes conservent leurs sommets et leurs facettes quand la caméra revient en arrière.
  const cretes=['#975b69','#76576a','#435571','#203d53','#163a42'];
  for(const [j,col] of cretes.entries()){
    const n=p.leger?85:180,points=[],couleurs=[];
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    const z=-101+20*j;
    const teinte=new T.Color(col);
    const pente=Array.from({length:n+1},(_,i)=>{
      const x=(i/n-.5)*208;
      const crans=(Math.sin(x*.19+j*.37)+.46*Math.cos(x*.65)+.39*Math.sin(x*1.35))*2;
      const y=4.2-j*2.52+Math.min(6.6,Math.abs(x+21)*.152)+crans*(1-j*.15)+hasard()*1.45;
      return [x,y,z+hasard()*5];
    });
    const face=(a,b,d,f)=>{
      points.push(...a,...b,...d);
      const couleur=teinte.clone().lerp(new T.Color('#ff9b67'),Math.max(0,f)*(.19-j*.029));
      for(let k=0;k<3;k++)couleurs.push(couleur.r,couleur.g,couleur.b);
    };
    for(let i=0;i<n;i++){
      const A=pente[i],B=pente[i+1],C=[A[0]+3,-12,z+8],D=[B[0]+3,-12,z+8];
      const penteLumiere=borner((B[1]-A[1])*.5+.4);
      face(A,B,C,penteLumiere);face(B,C,D,penteLumiere*.62);
      if(j===0&&A[1]>9)face([A[0],A[1],A[2]+.07],[B[0],B[1],B[2]+.07],[A[0]+.39,A[1]-1.77,A[2]+2],2);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(couleurs,3));ajouter(espace,geo,mat);
  }
  const pins=[];
  const versant=(sens,proche)=>{
    const mat=new T.MeshLambertMaterial({color:proche?'#0c2531':'#12404b',side:T.DoubleSide});
    const geometrie=new T.PlaneGeometry(46,27,42,19);
    geometrie.rotateX(-Math.PI/2);
    const altitude=(x,z)=>-8.5+Math.pow(Math.max(0,x),1.18)*.37+1.25*Math.sin(z*.34+sens)+.62*Math.cos(x*1.1)+.3*Math.sin(z*1.3);
    const sommet=geometrie.attributes.position;
    for(let i=0;i<sommet.count;i++){
      const x=sommet.getX(i)+23,z=sommet.getZ(i),hauteur=altitude(x,z);
      const X=sens*(x+4+Math.sin(z*.22)*2)+(proche?-1:-3),Z=z+(proche?-1:-15);
      sommet.setXYZ(i,X,hauteur,Z);
      if(hauteur>-7&&x<25&&hasard()>.35)pins.push([X,hauteur-.3,Z,1+hasard()**2*4]);
    }
    geometrie.computeVertexNormals();ajouter(espace,geometrie,mat);
  };
  versant(1,false);versant(-1,true);
  const arbres= new T.InstancedMesh(new T.ConeGeometry(1,1,6),nuance('#0a3135'),pins.length*2);
  const m=new T.Object3D();
  for(const [i,[x,y,z,s]] of pins.entries()){
    for(let j=0;j<2;j++){
      const r=s*(.25-.09*j);
      m.position.set(x,y+s*(.33+j*.31),z);m.scale.set(r,s*(.75-j*.13),r);
      m.updateMatrix();arbres.setMatrixAt(i*2+j,m.matrix);
    }
  }
  espace.add(arbres);
  const eau=new T.ShaderMaterial({
    uniforms:{temps:{value:0}},vertexShader:`varying vec3 monde;
    void main(){monde=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 monde;uniform float temps;
    void main(){
      float ride=sin(monde.z*8.0+temps*.65+sin(monde.x*1.1+monde.z*1.5))*0.5+.5;
      float reflet=exp(-0.02*pow(abs(monde.x+6.+ride*5.),2.));
      vec3 teinte=mix(vec3(.09,.24,.30),vec3(.83,.51,.37),clamp(-monde.z/45.+.4*ride*reflet,0.,1.));
      gl_FragColor=vec4(teinte+reflet*pow(ride,5.)*vec3(.34,.26,.12),1.);
    }`,
  });
  const lac=new T.PlaneGeometry(160,160);
  lac.rotateX(-Math.PI/2);lac.translate(0,-7.2,-52);
  ajouter(espace,lac,eau);
  const nuages=Array.from({length:18},()=>[hasard()*w,hasard()*h*.28,70+hasard()*201]);
  const ciel=c.createLinearGradient(0,0,0,h*.68);
  ciel.addColorStop(0,'#7b84a7');ciel.addColorStop(.24,'#ed9390');ciel.addColorStop(.58,'#ffb979');ciel.addColorStop(1,lumiere);
  return ({u,t})=>{
    const x=(u-.5)*7.4;
    support.position.set(x-.14,hauteur(x)-2,0);
    cabine.rotation.z=.012*Math.sin(t*2.1);
    for(const roue of cabine.userData.roues){
      const X=support.position.x+roue.position.x*Math.cos(cabine.rotation.z)-2.15*Math.sin(cabine.rotation.z);
      roue.position.y=(hauteur(X)+.187-support.position.y-roue.position.x*Math.sin(cabine.rotation.z))/Math.cos(cabine.rotation.z);
    }
    const trajet=p.camera==='fixe'?0:x;
    const angle=p.angle*Math.PI/180+(p.camera==='tourner'?-.14+.61*(u-.5):-.47+(p.camera==='fixe'?0:.16*u));
    const distance=(vertical?13.5:10.7)*(p.camera==='approcher'?1.31-.43*u:p.camera==='fixe'&&vertical?21:1);
    camera.position.set(trajet+distance*Math.sin(angle),.26+(p.camera==='fixe'?0:.19*Math.cos(Math.PI*u)),distance*Math.cos(angle));
    camera.lookAt(trajet-(vertical?.14:1.96),vertical?-.53:-.14,0);
    eau.uniforms.temps.value=t;
    c.fillStyle=ciel;c.fillRect(0,0,w,h);
    const sx=w*.251-u*37,sy=h*(vertical?.23:.277);
    const halo=c.createRadialGradient(sx,sy,0,sx,sy,450);
    halo.addColorStop(0,'#fff2bfe8');halo.addColorStop(.27,'#ffd77280');halo.addColorStop(1,'#ff665500');
    c.fillStyle=halo;c.fillRect(0,0,w,h);
    c.beginPath();c.arc(sx,sy,vertical?72:62,0,tour);c.fillStyle='#ffedb9';c.fill();
    c.fillStyle='#ffe0bf65';
    for(const [a,b,r] of nuages){c.beginPath();c.ellipse(a-t*10,b,r,r*.021,-.024,0,tour);c.fill();}
    return cabine.localToWorld(v(0,1.25,.25));
  };
}

// Pièces de l'objectif, sur l'axe optique X. Le groupe de chaque pièce est réutilisable seul.
function objectif(parent,plan){
  const groupes=[];
  const noir=nuance('#25272a',.79,.325),chrome=nuance('#a6adb9',.93,.19),fin=nuance('#111317',.48,.26);
  const cuivre=nuance(plan.couleur,.71,.3),papier=simple('#faebcf');
  function anneau(g,matiere,x,L,r,s){
    const chanfrein=Math.min(.024,L/5,(r-s)/3);
    const points=[[r-chanfrein,0],[r,chanfrein],[r,L-chanfrein],[r-chanfrein,L],[s+chanfrein,L],[s,L-chanfrein],[s,chanfrein],[s+chanfrein,0],[r-chanfrein,0]];
    const geo=new T.LatheGeometry(points.map(([a,b])=>new T.Vector2(a,b-L/2)),plan.leger?44:82);
    const objet=ajouter(g,geo,matiere,x,0,0);
    objet.rotation.z=-Math.PI/2;
    return objet;
  }
  function section(x,sortie){
    const g=placer(parent,new T.Group(),x,0,0);
    groupes.push({g,origine:v(x),sens:v(sortie,0,0)});
    return g;
  }
  function stries(g,n,x,L,r,matiere,graduer=false){
    const objet=new T.InstancedMesh(new T.BoxGeometry(1,1,1),matiere,n);
    const raye=new T.Object3D();
    for(let i=0;i<n;i++){
      const angle=i*tour/n;
      raye.rotation.x=angle;
      const l=graduer&&i%5!==0?L*.49:L;
      raye.scale.set(l,.016,graduer?.017:.028);
      raye.position.set(x+(L-l)*.5,r*Math.cos(angle),r*Math.sin(angle));
      raye.updateMatrix();objet.setMatrixAt(i,raye.matrix);
    }
    g.add(objet);
  }
  function lentille(g,x,rayon,epaisseur){
    const verre=new T.ShaderMaterial({
      vertexShader:`varying vec3 normale;varying vec3 oeil;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);normale=normalMatrix*normal;oeil=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec3 normale;varying vec3 oeil;
      void main(){
        vec3 n=normalize(normale),r=reflect(-normalize(oeil),n);
        float bord=pow(1.-abs(dot(n,normalize(oeil))),2.1);
        vec3 fond=mix(vec3(.015,.05,.101),vec3(.11,.61,.68),bord);
        float l=exp(-19.*abs(r.y-.4*r.x-.16));
        float frange=pow(max(0.,dot(r,normalize(vec3(-.2,.35,1.)))),75.);
        gl_FragColor=vec4(fond+vec3(.8,.33,.13)*l*.65+vec3(.21,.56,.81)*frange,.93);
      }`,
      transparent:true,
    });
    const verreCourbe=ajouter(g,new T.SphereGeometry(rayon,plan.leger?32:64,plan.leger?14:28),verre,x,0,0);
    verreCourbe.scale.x=epaisseur;
  }
  const base=section(-1.32,-1.85);
  anneau(base,chrome,0,.26,.88,.57);anneau(base,noir,-.14,.095,.8,.69);
  anneau(base,cuivre,.11,.08,.91,.86);lentille(base,-.09,.61,.13);
  const fut=section(-.825,-1.32);
  anneau(fut,noir,0,.72,1.13,.77);
  anneau(fut,chrome,-.334,.056,1.14,1.02);
  anneau(fut,cuivre,.09,.024,1.139,1.095);
  stries(fut,136,-.095,.27,1.135,fin);stries(fut,70,.2,.11,1.135,papier,true);
  const iris=section(-.36,-.56);
  anneau(iris,cuivre,0,.123,.87,.8);
  anneau(iris,fin,.016,.131,.8,.46);
  const lames=placer(iris,new T.Group(),.088,0,0);
  for(let i=0;i<9;i++){
    const a=placer(lames,new T.Group());a.rotation.x=i*tour/9;
    const lame=ajouter(a,new T.CircleGeometry(.249,10),i%2===0?noir:fin,.002*i,.465,0);
    lame.rotation.y=Math.PI/2;
  }
  const doublet=section(-.06,.27);
  lentille(doublet,0,.84,.21);anneau(doublet,chrome,0,.079,.88,.82);
  const avant=section(.52,1.11);
  anneau(avant,fin,0,.754,1.235,.97);stries(avant,186,-.014,.51,1.239,noir);
  anneau(avant,cuivre,.298,.045,1.25,1.2);
  anneau(avant,chrome,-.321,.031,1.245,1.123);
  const face=section(1.074,1.79);
  anneau(face,noir,0,.307,1.218,.867);anneau(face,fin,.151,.078,1.175,.93);
  anneau(face,cuivre,.185,.021,1.157,1.142);
  anneau(face,chrome,.191,.012,.969,.948);
  for(let i=0;i<4;i++)anneau(face,noir,.076+i*.014,.013,.941-i*.017,.92-i*.017);
  lentille(face,.046,.908,.184);
  for(let i=0;i<8;i++){
    const angle=i*tour/8;
    const cylindre=ajouter(face,new T.CylinderGeometry(.026,.026,.008,8),chrome,.193,1.057*Math.cos(angle),1.057*Math.sin(angle));cylindre.rotation.z=-Math.PI/2;
  }
  return {groupes,cible:face,ancre:v(.2,.72,.24),lames};
}

const decoder=(s,Type=Float32Array)=>new Type(Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer);
function construireObjet(parent,donnees,indice){
  // Géométrie seule préparée côté Dérush, jamais un script ou une URL du fichier.
  const groupes=donnees.groupes.map((item,k)=>{
    const g=placer(parent,new T.Group());
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(decoder(item.positions),3));
    if(item.indices)geo.setIndex(new T.BufferAttribute(decoder(item.indices,Uint32Array),1));
    geo.computeVertexNormals();geo.computeBoundingBox();
    const m=nuance(item.couleur,item.metal,item.rugosite,{side:T.DoubleSide});
    ajouter(g,geo,m);
    const centre=geo.boundingBox.getCenter(new T.Vector3());
    const sens=centre.clone();
    if(sens.lengthSq()<.008)sens.set(Math.cos(k*2.39),Math.sin(k*2.39),.25);
    sens.normalize().multiplyScalar(donnees.groupes.length>1?.72:0);
    return {g,origine:v(),sens,centre};
  });
  const cible=groupes[indice];
  if(!cible)throw Error('Choisis un élément présent dans la maquette.');
  return {groupes,cible:cible.g,ancre:cible.centre};
}
function optique({espace,camera,w,h,c,plan:p,vertical,donnees}){
  const monde=placer(espace,new T.Group());
  const {groupes,cible,ancre,lames}=donnees?construireObjet(monde,donnees,p.cible):objectif(monde,p);
  placer(espace,new T.HemisphereLight('#f0f8ff','#4e4033',.44));
  eclairer(espace,'#ffeadd',2.92,-3,6,2);
  eclairer(espace,'#c7e4ff',3.3,1,3,-4);
  eclairer(espace,p.couleur,1.55,3,-2,2);
  const fond=c.createRadialGradient(w*.594,h*.31,11,w*.61,h*.32,h*(vertical?.78:1.04));
  fond.addColorStop(0,'#526273');fond.addColorStop(.42,'#203044');fond.addColorStop(1,'#080d17');
  return ({u,geste})=>{
    c.fillStyle=fond;c.fillRect(0,0,w,h);
    const ecart=lisser(.055,.447,geste)*(1-lisser(.606,.962,geste));
    for(const a of groupes)a.g.position.copy(a.origine).addScaledVector(a.sens,ecart);
    if(lames)lames.rotation.x=ecart*.76;
    const rot=p.camera==='fixe'?0:p.camera==='tourner'?1:.27;
    monde.rotation.set(0,donnees?-.55+1.23*rot*u:-.56-.79*rot*(u-.5),donnees?.06:vertical?(h>w*1.3?1.08:.135):.198);
    const rayon=(vertical?(donnees?h>w*1.3?16.9:10.6:h>w*1.3?15.6:13.6):donnees?9.35:10.7)*(p.camera==='approcher'?1.24-.31*u:1);
    const angle=p.angle*Math.PI/180;
    const x=vertical?0:-1.35,y=vertical?-.94:donnees?-.1:-.33;
    const decal=p.camera==='glisser'?.9*(2*u-1):0;
    camera.position.set(Math.sin(angle)*rayon+decal,1.9,Math.cos(angle)*rayon);
    camera.lookAt(x+decal*.5,y,0);
    return cible.localToWorld(ancre.clone());
  };
}

// Échantillonner une surface proportionnellement à l’aire de ses triangles. Une pièce
// très découpée ne devient pas plus lumineuse que sa voisine pour cette seule raison.
function pointsObjet(groupes,n,hasard){
  const faces=[],a=v(),b=v(),c=v();
  let total=0;
  for(const g of groupes){
    const pts=decoder(g.positions),indices=g.indices?decoder(g.indices,Uint32Array):null;
    const couleur=new T.Color(g.couleur).convertLinearToSRGB();
    for(let i=0;i<(indices?.length??pts.length/3);i+=3){
      const offset=j=>(indices?indices[i+j]:i+j)*3;
      const A=offset(0),B=offset(1),C=offset(2);
      a.fromArray(pts,A);b.fromArray(pts,B);c.fromArray(pts,C);
      const aire=b.sub(a).cross(c.sub(a)).length();
      if(!(aire>0))continue;
      total+=aire;faces.push({pts,A,B,C,couleur,total});
    }
  }
  if(!faces.length)throw Error('La maquette ne présente aucune surface.');
  const pos=new Float32Array(3*n),teintes=new Float32Array(3*n);
  let k=0;
  for(let i=0;i<n;i++){
    const seuil=total*(i+hasard())/n;
    while(k<faces.length-1&&faces[k].total<seuil)k++;
    const {pts,A,B,C,couleur}=faces[k];
    const r=Math.sqrt(hasard()),s=hasard();
    for(let j=0;j<3;j++)pos[3*i+j]=(1-r)*pts[A+j]+r*((1-s)*pts[B+j]+s*pts[C+j]);
    couleur.toArray(teintes,i*3);
  }
  return {pos,teintes};
}
function nuage({espace,camera,w,h,H,c,plan:p,vertical,hasard,donnees,alpha}){
  let n=p.leger?14500:56640;
  let pos,teintes;
  if(donnees?.points){
    pos=decoder(donnees.points);n=pos.length/3;
    teintes=donnees.teintes?decoder(donnees.teintes):new Float32Array(n*3).fill(1);
  }else if(donnees)({pos,teintes}=pointsObjet(donnees.groupes,n,hasard));
  else{
    // Ruban noué. La normale locale varie le long du trajet, sans texture.
    const courbe=new T.TorusKnotGeometry(1.09,.39,Math.round(n/32),32,2,3);
    const pts=courbe.getAttribute('position');
    pos=new Float32Array(n*3);
    teintes=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      const index=Math.floor(i/32)*33+i%32;
      for(let j=0;j<3;j++){
        pos[3*i+j]=pts.array[3*index+j]+(hasard()-.5)*.021;
        teintes[3*i+j]=.6+.4*Math.sin(i/n*43+j*1.35);
      }
    }
    courbe.dispose();
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('pigment',new T.BufferAttribute(teintes,3));
  geo.setAttribute('germe',new T.BufferAttribute(Float32Array.from({length:n},hasard),1));
  const matiere=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:alpha?T.NormalBlending:T.AdditiveBlending,
    uniforms:{temps:{value:0},lecture:{value:0},brouillard:{value:0},teinte:{value:new T.Color(p.couleur).convertLinearToSRGB()},
      taille:{value:H*(donnees?(vertical?1.19:.82):1)*(p.leger?.068:.044)*borner(Math.sqrt(28000/n),.7,2.7)}},
    vertexShader:`
      uniform float temps,lecture,brouillard,taille;
      attribute vec3 pigment;attribute float germe;
      varying float lumiere,onde;varying vec3 nuance;
      void main(){
        vec3 sommet=position;
        float souffle=1.-smoothstep(.0,.32,lecture);
        sommet+=souffle*germe*vec3(sin(53.*germe+temps),germe*1.6-.8,cos(18.*germe+temps));
        vec4 oeil=modelViewMatrix*vec4(sommet,1.);
        gl_Position=projectionMatrix*oeil;
        onde=exp(-abs(sommet.y-brouillard)*8.);
        lumiere=(.44+.56*germe)*clamp((11.3+oeil.z)*.26,.32,1.)*(.25+.75*smoothstep(-.15,.22,lecture));
        gl_PointSize=clamp(taille*(.72+germe*.56+onde*.65)/max(1.,-oeil.z),1.2,38.);
        nuance=pigment;
      }`,
    fragmentShader:`
      uniform vec3 teinte;
      varying float lumiere,onde;varying vec3 nuance;
      void main(){
        vec2 d=(gl_PointCoord-.5)*2.;
        float noyau=exp(-dot(d,d)*5.2);
        vec3 couleur=mix(teinte,nuance,.32)+onde*.67;
        gl_FragColor=vec4(couleur,noyau*lumiere*(.84+onde*.15));
      }`,
  });
  const volume=placer(espace,new T.Points(geo,matiere));
  const anneaux=[];
  if(!p.leger){
    for(let k=0;k<3;k++){
      const objet=ajouter(espace,new T.TorusGeometry(2.38+.086*k,.0039,6,156,.7*tour),new T.MeshBasicMaterial({color:p.couleur,transparent:true,opacity:.48-.11*k}));
      anneaux.push(objet);
    }
  }
  const fond=c.createRadialGradient(w*.62,h*.45,0,w*.62,h*.45,.67*Math.max(w,h));
  fond.addColorStop(0,'#13283d');fond.addColorStop(1,'#040713');
  return ({u,geste,t})=>{
    if(!alpha){c.fillStyle=fond;c.fillRect(0,0,w,h);}
    matiere.uniforms.temps.value=t;matiere.uniforms.lecture.value=u;
    matiere.uniforms.brouillard.value=5.1*(geste-.5);
    volume.rotation.set(donnees?.12:.22,donnees?.22-.7*(u-.5):.6*t,donnees?.09:.19);
    for(const [i,anneau] of anneaux.entries())anneau.rotation.set(1.27+i*.05,.17,.22+t*(.21+i*.12));
    const angle=p.angle*Math.PI/180+(p.camera==='tourner'?1.29*(u-.5):p.camera==='glisser'?.52*(u-.5):0);
    const rayon=(vertical?(h>w*1.32?donnees?14.5:13.5:10.6):donnees?8.05:9.1)*(p.camera==='approcher'?1.3-.35*u:1);
    camera.position.set(Math.sin(angle)*rayon,1.27,Math.cos(angle)*rayon);
    camera.lookAt(vertical?0:-1.64,vertical?-.71:0,0);
    return volume.localToWorld(v(pos[0],pos[1],pos[2]));
  };
}
