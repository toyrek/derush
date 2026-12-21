// Premier envol. Repère de dessin en 1024 × 576. Les deux ailes tournent autour de l’épaule.
// Le fond est fixe pour que la différence entre le dessin et les intervalles calculés se voie.
export function dessinerEnvol(cadre,instant){
  const c=cadre.getContext('2d'),t=Math.max(0,Math.min(instant,1)),pi=Math.PI;
  const nuit='#172338',laque='#23374b',ombre='#90acbd',papier='#fff6d8';
  const tracer=(chemin,fond,trait,largeur=2)=>{
    const p=new Path2D(chemin);
    if(fond){c.fillStyle=fond;c.fill(p);}
    if(trait){c.lineWidth=largeur;c.strokeStyle=trait;c.stroke(p);}
  };
  const ellipse=(x,y,r,s,couleur,inclinaison=0)=>{
    c.beginPath();c.ellipse(x,y,r,s,inclinaison,0,2*pi);c.fillStyle=couleur;c.fill();
  };
  const degrade=(y,h,...teintes)=>{
    const d=c.createLinearGradient(0,y,0,h);
    teintes.forEach((v,i)=>d.addColorStop(i/(teintes.length-1),v));return d;
  };
  c.save();
  c.scale(cadre.width/1024,cadre.height/576);
  c.lineCap=c.lineJoin='round';
  c.fillStyle=degrade(0,398,'#324967','#778997','#f7a16e','#ffda86');c.fillRect(0,0,1024,402);
  const aube=c.createRadialGradient(749,241,50,749,241,357);
  aube.addColorStop(0,'#ffb356b3');aube.addColorStop(1,'#ff9b4c00');
  c.fillStyle=aube;c.fillRect(0,0,1024,398);
  ellipse(749,241,112,112,'#fff0ab');
  tracer('M0 45Q121 44 175 66L143 68Q259 71 313 98L160 91 214 103 0 94ZM1024 114Q946 109 880 127L916 129 754 152 924 144 851 157 1024 146Z','#fbd5ac77');
  tracer('M0 164L104 156 82 164 340 177 0 174ZM1024 247Q926 237 791 258L931 255 873 264 1024 258ZM0 223L170 217 122 225 321 228 0 233Z','#fff2c88c');
  for(const [x,y,w] of [[75,134,168],[606,115,323],[830,169,80],[822,281,180],[80,257,336],[513,333,422]]) ellipse(x,y,w,1.3,'#fff6b67d');
  // Trois crêtes à des profondeurs différentes.
  tracer('M0 302L45 291 96 298 143 278 190 288 223 280 354 328 416 320 449 327 489 320 547 337 591 328 625 333 693 307 720 312 759 298 788 302 847 268 880 272 921 253 1006 218 1024 218V408H0Z','#bd7465');
  tracer('M0 249L70 269 107 261 157 273 252 324 313 322 376 347 434 342 574 376 745 358 799 336 840 332 897 303 923 305 996 267 1024 270V416H0Z','#795a65');
  tracer('M0 315L93 345 133 344 261 378 409 396 567 393 768 379 911 351 968 329 1024 316V414H0Z','#394559');
  for(let i=0;i<83;i++){
    const u=i/82,x=1024*u,h=6+14*Math.abs(Math.sin(i*12.23)),y=399-74*Math.pow(Math.abs(u-.5)*2,2);
    tracer(`M${x-10} ${y+14} l10 ${-h-10} l10 ${h+10}Z`,'#354459');
  }
  c.fillStyle=degrade(401,576,'#efa575','#87616c','#293b54','#1b3047');c.fillRect(0,401,1024,176);
  for(let i=0;i<70;i++){
    const x=512+497*Math.sin(i*7.33),y=404+(i*37)%175;
    ellipse(x,y,6+54*(.5+.5*Math.cos(i*13.4)),.5+i%3*.45,i%2?'#222b4960':'#ffb78466');
  }
  for(let i=0;i<43;i++){
    const u=i/43;
    ellipse(749+Math.sin(i*53.7)*(u*70+12),404+u*u*166,59*(1-u)+26*Math.sin(i*1.6)**2,1.4+u,i%4?'#ffe597ca':'#ffb65ab5');
  }
  tracer('M0 413L133 410 242 418 146 418 178 421 0 424ZM1024 437L857 441 1024 443Z','#273954');
  // Trois oiseaux éloignés.
  for(const [x,y,s] of [[158,203,1],[212,192,.65],[912,209,.88]]){
    c.save();c.translate(x,y);c.scale(s,s);tracer('M-29 -10 Q-10 -9 0 1 Q10 -8 30 -1 Q10 -4 -1 6 Q-9 -3 -29 -10',laque);c.restore();
  }
  const levee=Math.sin(t*pi);
  c.save();c.translate(458+72*t,300-36*t+13*levee);c.rotate(-.08+.065*levee);
  // L’épaule précède le coude et le poignet, le bout des rémiges fléchit.
  function aile(lointaine){
    c.save();c.translate(lointaine?27:-22,lointaine?-4:-12);
    const retard=lointaine?.09:0, v=Math.min(1,t+retard);
    const k=Math.cos(pi*v),b=Math.sin(pi*v);
    const haut=lointaine?1:-1;
    const ex=haut*28+54-b*18,ey=-103*k-b*16;
    const wx=haut*90+58-b*27,wy=-166*k-29*b;
    const dx=haut*94+7-b*38,dy=-207*k-58*b;
    const plumes=[];
    for(let i=0;i<11;i++){
      const u=i/10;
      const x=dx-212*u+26*u*u+4*Math.sin(i*1.27);
      const y=dy+113*k*u*u-21*Math.sin(u*pi)*k+u*b*72;
      plumes.push([x,y]);
    }
    const contour=plumes.map(([x,y],i)=>{
      const [a,d]=plumes[i+1]??[-104,4];
      const qx=wx+(ex-wx)*i/10-6*i,qy=wy+(ey-wy)*i/10;
      return `Q${x-2} ${y+7*k} ${x*.58+qx*.42} ${y*.6+qy*.4+11*k} L${a} ${d}`;
    }).join(' ');
    const ch=`M21 2 Q${ex+18} ${ey*.65} ${ex} ${ey} Q${wx+9} ${wy} ${dx} ${dy} ${contour} Q-66 16 21 2Z`;
    tracer(ch,lointaine?'#b8c2c2':papier,nuit,3.8);
    for(let i=0;i<10;i++){
      const [x,y]=plumes[i],[a,d]=plumes[i+1],u=i/10;
      const rx=wx*(1-u)+ex*u-u*100-18,ry=wy*(1-u)+ey*u+23*k;
      tracer(`M${rx} ${ry} Q${x*.55+rx*.45} ${y*.53+ry*.47} ${x} ${y} Q${x-9} ${y+9*k} ${a} ${d} Q${a*.5+rx*.5} ${d*.5+ry*.5+8*k} ${rx} ${ry}Z`,
        i<6?(lointaine?'#4b647a':i%2?'#274258':'#314c60'):(lointaine?'#91a7af':'#b0c5c6'),nuit,1.8);
      tracer(`M${x} ${y} L${rx*.43+x*.57} ${ry*.43+y*.57} L${x*.89+a*.11} ${y*.89+d*.11}Z`,'#fda265');
    }
    tracer(`M22 1 Q${ex+15} ${ey*.7} ${ex} ${ey} Q${wx+6} ${wy} ${dx} ${dy} Q${wx-25} ${wy+41*k} ${ex-8} ${ey} Q-1 ${ey*.7} -17 1Z`,lointaine?'#ffda9d':'#fffadf');
    tracer(`M-82 1 Q-93 ${ey*.69} ${ex-55} ${ey} L${ex-50} ${ey*.69} L${ex-24} ${ey*.85} Q-37 ${ey*.52} 9 2Z`,lointaine?'#748ea2':ombre);
    tracer(`M19 0 Q${ex+14} ${ey*.67} ${ex} ${ey} Q${wx+10} ${wy} ${dx} ${dy}`,null,'#ffba70',3.3);
    c.restore();
  }
  aile(true);
  // Pattes tendues, torse et cou en S.
  tracer('M-71 12L-249 32 -278 44 -253 30 -282 30 -251 26 -68 4M-68 0L-261 9 -289 17 -269 7 -290 2 -261 4 -78 -7',nuit,nuit,2.1);
  tracer('M-90 9L-226 26M-93 -2L-216 6',null,'#ec9458',2);
  tracer('M-72 -18L-175 2 -143 7 -165 17 -82 14 -64 5',laque,nuit,3);
  tracer('M-137 5 Q-59 -50 23 -20 C70 -2 69 -27 100 -36 C139 -48 152 -7 110 0 Q148 13 171 -9 Q192 -31 219 -22 L233 -9 Q208 -6 201 1 Q153 54 62 25 Q7 53 -66 20Z',papier,nuit,4);
  tracer('M-133 4 Q-46 -17 14 9 Q49 23 85 10 Q146 37 208 -8 Q166 48 62 21 Q6 45 -68 17Z',ombre);
  tracer('M-32 31 Q55 42 100 8 Q76 33 51 35 L74 33 Q48 48 -32 31',papier);
  tracer('M172 -7Q184 -27 219 -22 L228 -14 Q205 -16 194 -7 L154 -2Z',nuit);
  tracer('M191 -18Q206 -33 223 -19 L211 -17Z','#d63325');
  tracer('M219 -14L316 -12 221 -4Z','#f39a33',nuit,2.5);
  tracer('M220 -10L303 -12 219 -7Z','#ffdc7f');
  ellipse(211,-12,5,4.4,'#ffb347');ellipse(212,-12,2.3,2.5,nuit);
  tracer('M185 -19Q172 -27 150 -21Q182 -21 183 -12',nuit);
  aile(false);
  c.restore();
  // Roseaux au premier plan.
  for(let i=0;i<42;i++){
    const x=i<24?-60+i*10:840+(i-24)*14;
    const h=(43+118*Math.abs(Math.sin(i*4.67)))*Math.min(1,Math.abs(x-510)/420);
    const v=(x<400?1:-1)*h*(.17+.28*Math.sin(i*23)) + t*8;
    tracer(`M${x} 582 q${v*.23} ${-h*.45} ${v} ${-h} q${-v*.38} ${h*.48} ${6-v} ${h}Z`,nuit);
    if(i%3)continue;
    ellipse(x+v,582-h,3,17,nuit,v/h);
    tracer(`M${x-2} 582 q-14 -53 -52 ${-h*.65} q43 12 61 ${h*.65}Z`,nuit);
  }
  c.restore();
}
