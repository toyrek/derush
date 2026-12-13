window.toile={largeur:1920,hauteur:1080,duree:16,fps:30};
function japon(t){
 const j=2.8+3*t;
 ciel(t,430,false,921,248,158);
 fuji(896-j,186,.94,'#146182','#fff2c9','#10406b');
 cote(t,431,['#308099','#17607c'],4*t,104);
 mer(t,430,false,946);
 bateau(681-t*15,488,.72,t);bateau(1123-t*4,457,.28,t+1.6);
 rochers(t,678,nuit,t*52);
 feuilles(1285-22*t,427,1.04,'#06424a',t,285);
 pin(1257-22*t,425,1.34,'#06424a',t);
 for(let i=0;i<5;i++){
  const z=1.5-i*.21;oiseau(661+t*43+43*i,89+i**1.5*8+9*sin(t+i),z,t+i*5)
 }
 for(let i=0;i<5;i++){
  feuilles(1240+i*75-54*t,570-i*42,.94,'#063341',t,810+i);
  feuilles(1190+i*76-77*t,700-i*35,1,'#0a534e',t,145+i)
 }
 for(let i=0;i<4;i++)feuilles(1160+i*80-91*t,762-i*31,1,'#071e32',t,i*3);
 // Tampon de voyage, titre en deux temps
 const a=cub(.73+t*1.1),d=doux((t-2.67)*3.25);
 repere(55-200*d,96+30*(1-a),1,()=>{
  g.globalAlpha=a*(1-d);
  rect(0,-42,46,46,encre,23);texte('01',23,-13,15,'Mono',blanc,'center');
  texte('CARNET DE VOYAGE',60,-12,16,'Mono',encre,'left',3);
  ligne(encre,2,278,-17,386,-17);
 });
 masque(25,118,630,278,0,()=>{
  let h=368+(1-a)*234-323*d;
  texte('JAPON',57,h+9,273,'Anton',encre,'left',-4);texte('JAPON',49,h,273,'Anton',blanc,'left',-4)
 });
 repere(275-45*t/3,491-112*d,.80+.2*cub((t-.05)*2),()=>{
   const q=cub((t-.05)*2.1);
   g.globalAlpha=q*(1-d);
   masque(-90,-110,470*q,138,0,()=>{
    texte('en train',-62,4,91,'Feutre',encre);texte('en train',-65,0,91,'Feutre','#ff4b32')
   })
 },-.13);
 repere(52,644,1,()=>{
  g.globalAlpha=cub((t-.25)*2)*(1-d);
  rect(0,-31,401,51,encre,26);rond(24,-6,5,'#ffb446');texte('KAMAKURA',41,0,16,'Mono',blanc,'left',2);
  ligne(blanc,1.7,148,-6,249,-6,242,-12);ligne(blanc,1.7,249,-6,242,0);
  texte('ENOSHIMA',270,0,16,'Mono',blanc,'left',2);rond(379,-6,5,'#ff5d43')
 });
 poussiere(t)
}
function gare(t){
 ciel(t,643,false,288,287,194);
 cote(t,649,['#328c8f','#297980'],6*t,206);
 // Jardin et toitures
 for(let j=0;j<14;j++){
  const x=j*121-105-t*20,y=500+rnd(j+842)*90;
  forme(j%2?'#ece0b9':'#eaae73',x,y,x+109,y-3,x+128,812,x-12,819);
  for(let i=0;i<3;i++){rect(x+13+i*29,y+27,24,44,'#1d535c');rect(x+14+i*29,y+27,22,32,'#38747c')}
  forme(j%3?'#154055':'#41505a',x-24,y-6,x+22,y-45,x+91,y-45,x+127,y-9,x+129,y+2,x-26,y+4);
  rect(x-26,y+4,155,8,nuit);
  if(j%2)pin(x+29,y+28,.63,'#184f54',t)
 }
 poteau(914-t*53,134,1.42);cables(-179,-43,1093-t*53,181,173,2,encre);
 cables(914-t*53,138,615,-158,100,2,encre);
 for(let i=0;i<3;i++)oiseau(180+33*i+96*t,221-i*34,.7,t+1.1*i);
 for(let j=0;j<8;j++){
  const x=74+j*215-t*65;
  feuilles(x,631+rnd(101+j)*70,1.36,j%2?'#0c6760':'#337b57',t,j*6)
 }
 // Panneau de gare émaillé suspendu
 let z=1.08-.13*cub(t*1.1);
 repere(672-t*56,324-14*t,z,()=>{
  for(let a of [-291,291]){rect(a-12,-430,24,329,'#153444');rect(a-11,-400,4,280,'#cb9371')}
  rect(-378,-127,756,270,encre,20);rect(-379,-137,758,268,'#b1aa8c',18);rect(-377,-140,754,262,blanc,18);
  rect(-357,-119,714,219,encre,11);rect(-352,-114,704,209,blanc,7);
  rect(-352,40,704,8,'#067761');
  forme('#067761',311,29,351,44,311,63);
  texte('鎌 倉',0,-44,61,JAPON,encre,'center');
  texte('KAMAKURA',0,20,63,'Gr',encre,'center',5);
  texte('かまくら',0,81,20,JAPON,encre,'center',4);
  rond(-278,-39,36,'#00755c');rond(-278,-39,31,blanc);texte('EN',-278,-44,14,'Mono',encre,'center');texte('15',-278,-21,23,'Gr',encre,'center');
  for(let i of [-1,1])for(let j of [-1,1])rond(i*362,-8+j*117,3.8,'#5e675a');
  forme('#fffdd336',-300,-137,-188,-137,-22,122,-138,122);
 },-.064+.009*sin(2*t));
 rect(-30,-30,1390,75,encre);rect(-10,22,1370,14,'#335462');
 rect(0,652,1280,68,'#09384a');rect(0,626,1280,18,blanc);rect(0,642,1280,14,'#c36f49');
 for(let i=0;i<8;i++){const x=i*222-186*t;rect(x,618,20,131,encre)}
 lueur(284,186,371,'#ffd57b57');
 poussiere(t)
}
function passage(t){
 ciel(t,430,false,915-2*t,188,126);
 fuji(852-9*t,142,.97,'#2d7691','#fff6cf','#205479');
 cote(t,424,['#418b97','#206b84'],5*t,108);
 mer(t,424,false,976);
 bateau(653-t*6,457,.43,t);
 for(let i=0;i<5;i++)oiseau(62+35*i+t*69,146+32*sin(i+1),.93,t+i*.75);
 for(let i=0;i<5;i++)feuilles(1377-t*24,256+48*i,1.32,'#115854',t,143+i);
 poteau(294-t*46,7,1.13);poteau(1388-t*46,6,1.13);
 cables(294-46*t,5,1094,-1,96,2.2,encre);cables(-799-46*t,6,1094,-1,96,2,encre);
 ligne(encre,2,0,192,1280,192);
 for(let x=0;x<5;x++)ligne(encre,1.3,300+x*225-46*t,53+29*sin(x/4*PI),300+x*225-46*t,192);
 rect(-100,474,1490,250,'#385253');rect(-50,539,1400,220,'#192e39');
 for(let i=0;i<335;i++){const x=rnd(i)*1440-20*t,y=476+rnd(i*144+342)*100;rect(x,y,rnd(i*352)*17,5,i%2?'#0d3444':'#697466')}
 rect(0,488,W,9,'#171b27');rect(0,486,W,4,'#ede3c0');
 rect(0,501,W,13,'#172a32');rect(0,501,W,4,'#d58c60');
 train(t,1130*t-361,282,.90);
 croix(t,325-t*118,200,1.02);
 croix(t,1685-t*118,188,.95);
 for(let i=0;i<16;i++){
  const x=i*162-64*t;
  feuilles(x,634+21*sin(i),1.09,'#087257',t,i*322);
  feuilles(x+34,691+34*sin(i),1.27,'#0a4e47',t,i*461)
 }
 for(let i=0;i<18;i++){
  const x=i*143-95*t;feuilles(x,752+32*cos(i),1.3,'#083043',t,i*2);
  if(i%2){for(let j=0;j<32;j++){let ex=x+rnd(j+3)*154-79,ey=664+65*rnd(j);
  rond(ex,ey,4+j%4,j%3===0?'#ffe89c':j%3===1?'#ff8b38':'#ffb828')}}
 }
 poussiere(t)
}
function fenetre(t){
 ciel(t,390,true,294,263,112);
 fuji(728-19*t,138,.9,'#6a5a85','#fbd0a0','#3d4469');
 cote(t,387,['#ac7181','#6d5982'],t*14,81);mer(t,387,true,294);
 bateau(830-t*53,491,.76,t,true);bateau(741-t*53,459,.47,t+.2,true);
 for(let i=0;i<5;i++)oiseau(298+39*i+t*73,162+18*sin(i),1.04,t+2*i);
 for(let i=0;i<10;i++){
  let x=300*i-t*587;
  rect(x,556,10,180,'#181f39')
 }
 rect(-30,571,1400,8,'#363649');rect(-30,566,1360,5,'#ecc095');rect(0,610,1370,6,'#37334c');
 for(let i=0;i<2;i++)poteau(308+i*1680-1248*t,10,1.2,'#30304b');
 for(let i=0;i<13;i++)feuilles(i*286-791*t,672-74*cos(i),1.36,'#263452',t,i);
 repere(sin(t*4)*1.6,sin(t*10)*1.5,1,()=>{
  for(let [x,y,w,h,r,k] of [[74,49,1132,596,36,'#102038'],[85,56,1110,574,30,'#8e5e56'],[95,70,1090,549,23,'#0b1c31']]){
   g.beginPath();g.rect(-60,-60,1440,840);g.roundRect(x,y,w,h,r);g.fillStyle=k;g.fill('evenodd')
  }
  rect(87,257,1106,14,'#14223b');rect(92,256,1097,4,'#cc9270');rect(88,274,1103,6,'#122743');rect(582,250,109,17,'#513745',4);rect(590,249,95,5,'#b4735e',4);
  rect(39,626,1200,12,'#74534e',6);rect(0,649,1280,71,'#0c2034');rect(-6,645,1320,5,'#ae6654');
  for(let x of [38,1228]){rect(x,44,14,562,'#06172e',4);rect(x,45,2,553,'#dc9170')}
  forme('#fff4ab11',167,71,431,71,248,618,94,618,94,303);
  forme('#ffe3ab17',489,71,556,71,369,618,305,618);
  lueur(268,291,443,'#ffbc6134')
 })
}
function fin(t){
 ciel(t,397,true,662,352+5*t,155);
 cote(t,401,['#c0747e','#875982'],9*t,79);
 mer(t,397,true,664);bateau(200+t*26,499,.92,t,true);
 for(let i=0;i<4;i++)oiseau(588+t*61+49*i,188+i**1.5*13+11*sin(t+i),1.53-i*.17,t+i*5,'#3b3555');
 repere(8*t,0,1,()=>{
  forme('#473459',626,428,779,400,811,356,854,346,886,314,906,313,964,280,1014,264,1117,303,1160,312,1248,346,1360,418,1351,436);
  for(let j=0;j<23;j++){
   let x=760+j*21,y=382-94*sin(j*PI/23)+11*sin(j*783);
   rond(x,y+14,21,'#453458');rect(x-12,y+4,22,24,'#473458');
   if(j%7===0)pin(x,y+4,.22,'#453458',t)
  }
  // Tour d'observation
  repere(986,281,.84,()=>{
   ligne('#262746',6,-8,0,-13,-109,-24,-151);ligne('#262746',6,10,0,14,-109,24,-151);
   rect(-6,-179,12,184,'#262746');rect(-39,-159,78,11,'#232746',4);
   rect(-31,-176,62,18,'#383053',3);rect(-30,-173,60,8,'#ffe9ae');rect(-28,-180,56,7,'#262746');
   rect(-3,-206,6,32,'#242642');rond(0,-208,3,blanc);
   for(let i=0;i<7;i++){const y=-145+19*i;ligne('#212643',3,-25+i*1.4,y,25-i*1.4,y+11);ligne('#212643',3,-24+i*1.4,y+19,25-i*1.4,y+11)}
   lueur(2,-168,64,'#ffd46396')
  });
  forme('#272b4d',618,449,686,430,810,410,919,344,1045,330,1198,370,1352,422,1325,450);
  for(let i=0;i<100;i++){
   let x=818+rnd(i+72)*449, y=391+39*rnd(i+19)+sin(i)*11;
   rect(x,y,6,3,i%4?'#ffd18c':'#e87060');rect(x,463+66*rnd(i+1982),4+11*rnd(i),2,'#e4846054')
  }
 });
 rochers(t,666,nuit,57*t);feuilles(26-t*36,688,1.34,'#112743',t,718);
 pin(50-t*36,689,1.58,'#162a43',t);
 feuilles(1302-t*20,657,1.02,'#112743',t,228);
 pin(1321-20*t,676,1.87,'#162a43',t);
 let e=cub((t-.06)*2);
 repere(0,15*(1-e),1,()=>{
  g.globalAlpha=e;
  texte('ENOSHIMA',77,242,138,'Anton',encre,'left',-2);texte('ENOSHIMA',72,237,138,'Anton',blanc,'left',-2);
  rect(76,62,193,35,rouge,2);texte('江 ノ 島',173,87,20,JAPON,blanc,'center',3);
  texte('KANAGAWA     /     JAPON',79,285,18,'Mono',encre,'left',2)
 });
 let a=cub((t-1.42)*2.1);
 repere(640,610+(1-a)*36,1,()=>{
  g.globalAlpha=a;
  rect(-185,-41,370,69,encre,35);
  repere(-139,-9,1,()=>{rect(-21,-18,42,38,rouge,8);
  for(let i=0;i<3;i++)rect(-13,-6+7*i,22-i*3,3,blanc,1);etoile(8,-7,7,blanc)});
  texte('MONTÉ AVEC',-95,1,17,'Mono',blanc,'left',.8);texte('DÉRUSH',33,6,32,'Anton',blanc)
 });
 poussiere(t)
}
window.renderAt=t=>{
 g.setTransform(1.5,0,0,1.5,0,0);g.lineCap='round';g.lineJoin='round';
 if(t<3)japon(t);else if(t<5)gare(t-3);else if(t<9)passage(t-5);else if(t<12)fenetre(t-9);else fin(t-12);
 for(let cut of [3,5,9,12]){
  if(Math.abs(cut-t)>.38)continue;
  const u=(t-cut)/.36,x=640+Math.sign(u)*Math.abs(u)**2.4*1600;
  forme(encre,x-695,0,x+908,0,x+671,720,x-932,720);
  forme(cut===3||cut===12?rouge:'#087266',x-621,0,x+866,0,x+632,720,x-861,720);
  for(let j=0;j<2;j++){let y=467+j*22;forme(blanc,x-632,y,x+644,y,x+640,y+11,x-636,y+11)}
  texte(cut===3?'鎌倉':cut===5?'電車':cut===9?'海岸':'江ノ島',x,399,116,JAPON,blanc,'center',26);
 }
 grain()
}
Promise.all(['Anton','Gl','Gr','Mono','Feutre'].map(f=>document.fonts.load('36px '+f))).then(()=>{window.__ready=true;window.renderAt(1.3)}).catch(e=>window.__bootFailed=e.message);
