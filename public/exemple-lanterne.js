// Vent du soir. Deux clés d’un même lampion suspendu sous l’auvent. Toutes les mesures partent du crochet.
export function dessinerLanterne(toile,t){
  const c=toile.getContext('2d'),nuit='#10172a',bois='#2e2131',or='#ffcb74',pi=Math.PI;
  const forme=(ch,fond,bord,taille=2)=>{
    const p=new Path2D(ch);
    if(fond){c.fillStyle=fond;c.fill(p);}
    if(bord){c.lineWidth=taille;c.strokeStyle=bord;c.stroke(p);}
  };
  const boite=(x,y,w,h,fond)=>{c.fillStyle=fond;c.fillRect(x,y,w,h);};
  const rond=(x,y,l,h,couleur,a=0)=>{
    c.fillStyle=couleur;c.beginPath();c.ellipse(x,y,l,h,a,0,2*pi);c.fill();
  };
  const teintes=(g,liste)=>{
    liste.forEach((v,i)=>g.addColorStop(i/(liste.length-1),v));return g;
  };
  const halo=(x,y,r,couleur)=>{
    const g=teintes(c.createRadialGradient(x,y,0,x,y,r),[couleur,couleur.slice(0,7)+'00']);
    rond(x,y,r,r,g);
  };
  c.save();c.scale(toile.width/1024,toile.height/576);c.lineJoin=c.lineCap='round';
  boite(0,0,1024,426,teintes(c.createLinearGradient(0,60,0,418),['#223756','#4f5c80','#ad717c','#fca572']));
  halo(756,158,248,'#ffb07561');rond(756,156,58,58,'#ffe9b2');
  forme('M944 131L810 138 862 139 712 149 809 151 750 162 937 155Z M0 90L170 101 118 105 301 122 85 120 126 124 0 124Z','#ffd4b66b');
  forme('M0 290L92 252 155 268 189 254 271 296 345 291 464 341 651 287 721 295 838 260 919 275 1024 234V430H0Z','#735575');
  forme('M0 340L133 306 237 332 304 311 373 364 580 357 765 320 828 305 930 330 1024 312V431H0Z','#504569');
  // La silhouette de la pagode se découpe au-dessus des toits.
  c.save();c.translate(224,354);
  forme('M-3 -170L0 -246 4 -170Z','#302d4c');
  for(let i=0;i<7;i++)rond(0,-191-i*6,7-i*.62,1.8,'#302d4c');
  for(let i=0;i<4;i++){
    c.save();c.translate(0,-135+i*42);c.scale(.7+.1*i,1);
    boite(-46,0,92,54,'#2d2b48');
    for(let k=0;k<7;k++)boite(-40+k*12,14,7,10,k%2?'#ffba7b':'#b26861');
    forme('M0 -46 Q43 -4 96 -9L87 0 69 5 66 13 -67 13 -71 5 -87 0 -99 -10Q-39 -2 0 -46Z','#302d4c');
    forme('M-98 -10 Q-39 -2 0 -46 Q38 -4 96 -9',null,'#f9a379',2);
    c.restore();
  }
  c.restore();
  for(let i=0;i<18;i++){
    const x=i*63-32,h=22+(17*i)%57;
    boite(x,403-h,64,h+22,'#262842');
    forme(`M${x-7} ${404-h} l38 -17 40 17 -8 6 -66 0Z`,'#1c2036');
    for(let k=0;k<4;k++)boite(x+6+k*13,411-h,7,11,(i+k)%3?'#e98b5c':'#693751');
  }
  boite(0,408,1024,168,teintes(c.createLinearGradient(0,408,0,576),['#70455e','#343853','#161f37']));
  for(let i=0;i<165;i++){
    const x=(i*127)%1024,y=410+(89*i)%160;
    rond(x,y,8+(i*19)%48,.7+(i%3)*.65,i%3?'#ff915745':'#111d36aa');
    if(i<58)rond(756+Math.sin(17*i)*(10+i*.5),410+2.9*i,13+i%8*4,1.4,'#ffbf74a6');
  }
  // Maisons sur pilotis et reflets du canal.
  for(const cote of [-1,1]){
    c.save();if(cote<0){c.translate(1024,0);c.scale(-1,1);}
    for(let i=0;i<3;i++){
      const x=814+i*86,y=305-i*56,w=114;
      boite(x,y,w,171+69*i,nuit);
      forme(`M${x-42} ${y+4}l46 -28 113 -40 0 54 -134 24Z`,'#172139',nuit,4);
      forme(`M${x-38} ${y+5}l43 -25 105 -37`,null,'#566078',3);
      for(let j=0;j<4;j++){
        const a=x+6+22*j,b=y+25-j*4;
        boite(a,b,18,53,j%3?'#f89955':'#bc5643');
        boite(a+9,b,2,54,bois);boite(a,b+26,18,3,bois);
      }
      for(let k=0;k<3;k++)boite(x-8,y+96+k*20,112,4,'#4d3241');
    }
    forme('M811 421L1024 472V576H943L811 496Z',nuit);
    c.restore();
  }
  for(const [x,y,r] of [[81,376,25],[141,340,14],[882,305,16],[927,349,26],[43,290,13]]){
    halo(x,y,r*3.1,'#ff6a2180');rond(x,y,r,r*1.16,'#f47343');rond(x-2,y,r*.79,r,'#ffd582');
    boite(x-r*.5,y-r*1.1,r,6,bois);boite(x-r*.5,y+r*.99,r,6,bois);
  }
  for(let k=0;k<53;k++){
    const x=(k*251)%1024,y=83+(k*139)%387;
    halo(x,y,8,'#ffcb6852');rond(x,y,1+k%2,1+k%2,'#ffdd9e');
  }
  forme('M0 0H1024V100L937 91 855 70 719 66 710 72 630 60 529 55 336 61 241 76 189 69 0 117Z',nuit);
  forme('M0 78Q485 -10 1024 61L1024 75Q546 10 0 98Z','#4a3041');
  for(let i=0;i<8;i++)boite(117+i*126,0,18,52,'#0e1223');
  // Le lumignon suit l’axe du corps. Le papier s’éclaire depuis le cœur.
  const angle=.235*Math.cos(pi*t);
  c.save();c.translate(512,47);c.rotate(angle);
  boite(-4,-2,8,121,nuit);boite(-4,9,2,110,'#81554d');
  rond(0,7,13,9,bois);rond(0,7,5,4,'#c1865b');
  forme('M-44 122Q0 41 44 122',null,nuit,7);
  halo(0,235,287,'#ff5d2480');
  const contour='M-63 116 C-160 150 -159 324 -65 357 Q0 374 65 357 C160 324 160 150 63 116Z';
  forme(contour,teintes(c.createRadialGradient(-12,229,4,0,235,153),['#fffbd1','#ffe682','#ffac49','#ed4826','#9a2330']),bois,5);
  c.save();c.clip(new Path2D(contour));
  for(let k=0;k<17;k++){
    const y=118+k*14.75,v=(y-232)/10;
    forme(`M-145 ${y-v} q145 ${29+v} 290 0`,null,'#92192685',2.4);
    forme(`M-145 ${y-v+3} q145 ${29+v} 290 0`,null,'#fff09385',1.8);
  }
  forme('M-67 121Q-152 243 -60 355 M67 121Q152 243 60 355',null,'#751d3066',3);
  // Un motif à cinq pétales, tracé à la main.
  c.save();c.translate(0,239);c.rotate(-.08);
  for(let k=0;k<5;k++){
    c.rotate(2*pi/5);forme('M0 -8Q-45 -44 -14 -72L0 -63 15 -72Q43 -43 0 -8Z','#aa2623da');
    forme('M0 -12Q-2 -26 0 -47L3 -19Z','#ffe275');
  }
  rond(0,0,11,11,'#aa2623');rond(0,0,6,6,'#ffd066');c.restore();
  c.restore();
  for(const y of [106,355]){
    boite(-68,y,136,18,bois);boite(-64,y+4,128,4,'#844239');boite(-61,y+14,122,3,'#160f20');
    rond(-52,y+9,3,3,or);rond(52,y+9,3,3,or);
  }
  c.translate(0,370);c.rotate(-.46*angle);
  boite(-3,0,6,31,bois);rond(0,30,10,10,'#b5392d');rond(-2,26,4,3,or);
  forme('M-7 36L-16 95 17 95 7 36Z','#c13728',bois,2);
  forme('M0 38L-8 95 M-3 40L-12 94 M5 43L9 95',null,'#ff9748',2);
  boite(-10,36,20,7,'#ffce67');
  c.restore();
  // Deux rameaux encadrent la scène.
  for(const [x,y,a] of [[91,100,-.6],[137,119,-.4],[267,94,-.65],[928,113,.65],[863,100,.32],[964,159,.14]]){
    c.save();c.translate(x,y);c.rotate(a);
    forme('M0 -94Q-9 -28 0 0',null,nuit,4);
    for(let i=0;i<7;i++){
      c.rotate(.83);forme('M0 0Q-5 -23 2 -45Q12 -15 0 0Z',nuit);
    }
    c.restore();
  }
  c.restore();
}
