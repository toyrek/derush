// Recettes locales fermées. Aucun texte du brief ne devient une expression FFmpeg.
import {exiger} from './higgsfield-reglages.mjs';

export const effetsLocaux=[
  {id:'decor',nom:'Remplacer le décor',fond:true,masque:true,aide:'Garde la personne et/ou un objet. Choisis un décor vide de même perspective. Pour un meuble immobile, filme sur trépied.'},
  {id:'vert',nom:'Fond vert ou bleu',fond:true,styles:{vert:'Vert',bleu:'Bleu'},aide:'Incruste le décor puis vérifie les cheveux et les reflets colorés.'},
  {id:'cache',nom:'Masquer une plaque ou un écran',zone:true,aide:'Cache opaque avec marge. Contrôle chaque image, même au début et à la fin.'},
  {id:'incruster',nom:'Incruster un élément',zone:true,fond:true,aide:'Un PNG transparent ou un média ajusté à ton cadre. Vérifie le contact et les occultations.'},
  {id:'effacer',nom:'Effacer un petit objet fixe',zone:true,fixe:true,styles:{voisins:'Couleurs voisines',lama:'LaMa · décor fixe'},aide:'Trace un cadre serré avec un peu de fond tout autour. Avec LaMa, la caméra et la lumière doivent rester fixes. Vérifie que personne ne traverse la zone.'},
  {id:'lumiere',nom:'Éclairer une zone',zone:true,styles:{doux:'Blanc doux',ambre:'Lampe chaude',bleu:'Reflet froid',ombre:'Ombre'},aide:'Une lumière diffuse sur le cadre dessiné. Anime son centre et sa taille avec le cadre de fin.'},
  {id:'couleur',nom:'Étalonner le plan',styles:{cinema:'Contraste cinéma',dore:'Heure dorée',froid:'Matin froid',nuit:'Nuit américaine',doux:'Pastel doux',neutre:'Neutre'},aide:'Ajuste les couleurs sans recréer les formes.'},
  {id:'palette',nom:'Accorder à une image de référence',fond:true,aide:'Dérush compare les tons de la première image du passage et de la référence. La même correction est appliquée à tout le plan. Règle l’intensité en vérifiant les peaux.'},
  {id:'camera',nom:'Mouvement de caméra 2D',styles:{avance:'Approche',recul:'Recul',droite:'Vers la droite',gauche:'Vers la gauche'},aide:'Déplacement numérique dans le champ filmé. Pour un autre angle, utilise une seconde prise.'},
  {id:'recadrer',nom:'Changer le cadre',styles:{'9:16':'Vertical 9/16','16:9':'Paysage 16/9','1:1':'Carré'},aide:'Recadre sans inventer les bords. Centre la zone à garder dans l’image.'},
  {id:'scintillement',nom:'Réduire le scintillement',aide:'Lisse les variations de luminosité entre images voisines.'},
  {id:'fluidite',nom:'Fluidifier un mouvement',styles:{'50':'50 images/s','60':'60 images/s'},aide:'Interpolation locale, plus lente. Vérifie les roues et les doigts.'},
  {id:'detail',nom:'Renforcer les détails',aide:'Accentuation légère. Vérifie les contours à taille réelle.'},
  {id:'copie',nom:'Copie muette · Runway, Luma ou autre',aide:'1. Isole le passage à retoucher. Vérifie la copie et ouvre son dossier. Tu choisis ensuite où l’utiliser. Les éventuels frais externes sont hors du budget Dérush.'},
  {id:'retour',nom:'Retour de Runway, Luma ou autre',fond:true,aide:'2. Importe la vidéo traitée dans les médias. Choisis la copie correspondante, puis ce retour de même durée et même cadrage. Dérush remet le son et les zones protégées.'}
];
const pair=n=>Math.max(2,Math.floor(n/2)*2);
const dec=n=>String(Number(n.toFixed(5)));
const entre=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
export function cadreLocal(v) {
  exiger(v && entre(v.x,0,1)&&entre(v.y,0,1)&&entre(v.w,.001,1)&&entre(v.h,.001,1)
    && v.x+v.w<=1.000001 && v.y+v.h<=1.000001,'Trace une zone à l’intérieur du plan.');
  return {x:v.x,y:v.y,w:v.w,h:v.h};
}
export function choixLocal(a) {
  const f=effetsLocaux.find(x=>x.id===a.effet);
  exiger(f,'Effet local inconnu.');
  if(f.id==='copie') {
    exiger(a.integral===true?!a.zone&&!a.finZone&&!a.protection:!!a.zone,'Trace la zone à isoler ou sélectionne explicitement la copie intégrale.');
    if(a.zone)cadreLocal(a.zone);
    if(a.finZone)cadreLocal(a.finZone);
    if(a.protection)cadreLocal(a.protection);
  }
  if(f.id==='retour')exiger(typeof a.copie==='string' && !a.zone&&!a.finZone&&!a.protection&&!a.integral,'Choisis la copie muette. Son cadrage est déjà défini.');
  const style=f.styles?a.style??Object.keys(f.styles)[0]:null;
  exiger(!f.styles||typeof style==='string'&&Object.hasOwn(f.styles,style),'Précise le style de cet effet.');
  const force=a.force??55,douceur=a.douceur??1.8,fondu=a.fondu??0;
  const instant=['decor','vert','lumiere','incruster'].includes(f.id)?a.instant??0:0;
  const ambiance=['decor','vert'].includes(f.id)?a.ambiance??'original':'original';
  exiger(entre(instant,0,a.secondes)&&instant<a.secondes&&instant+fondu<=a.secondes+.00001,'La transition doit tenir dans le passage.');
  exiger(['original','ambre','nuit','froid','doux'].includes(ambiance),'Lumière de décor inconnue.');
  exiger(entre(force,0,100)&&entre(douceur,0,12)&&entre(fondu,0,a.secondes),'Vérifie l’intensité, la douceur et le temps de transition.');
  const vide=f.id==='decor'?a.fond_initial??null:null;
  exiger(vide===null||typeof vide==='string'&&/^M\d+$/.test(vide)&&vide!==a.media&&vide!==a.fond,'Choisis une prise vide différente du rush et du nouveau décor.');
  const objet=f.masque?a.objet??'aucun':'aucun',personne=!!f.masque&&(a.personne??!vide)===true;
  exiger(['sam','forme','aucun'].includes(objet) && (!f.masque||personne||objet!=='aucun'||vide),'Choisis la personne, une zone à conserver ou un fond témoin.');
  exiger(!vide||a.suivi!==true,'La soustraction du fond demande une caméra fixe. Retire le suivi ou la prise vide.');
  const suivi=a.suivi===true;
  exiger(!suivi||(objet!=='aucun'||f.id==='cache')&&!a.finZone,'Le suivi automatique part du seul cadre de départ.');
  const zone=f.zone||objet!=='aucun'||(f.id==='recadrer'&&a.zone)?cadreLocal(a.zone):null;
  if(f.fixe) {
    exiger(!a.finZone&&zone.w*zone.h<=.4,'Choisis une seule zone fixe, au plus 40 % du cadre.');
    exiger(zone.x>0&&zone.y>0&&zone.x+zone.w<1&&zone.y+zone.h<1,'Laisse un peu de fond tout autour de la zone à retirer.');
  }
  const finZone=zone&&a.finZone&&!f.masque?cadreLocal(a.finZone):zone;
  const points=objet==='sam'?(a.points??[]):[],polygone=objet==='forme'?(a.polygone??[]):[];
  const paires=(p,n)=>Array.isArray(p)&&p.length===n&&entre(p[0],0,1)&&entre(p[1],0,1);
  exiger(Array.isArray(points)&&points.length<=24&&points.every(p=>paires(p,3)&&[0,1].includes(p[2])),
    'Les points du masque demandent une position et un choix inclure ou exclure.');
  exiger(Array.isArray(polygone)&&polygone.length<=64&&(!polygone.length||polygone.length>=3)&&polygone.every(p=>paires(p,2)),
    'Dessine au moins trois points pour le contour à préserver.');
  exiger(!f.fond||typeof a.fond==='string'&&/^M\d+$/.test(a.fond),'Choisis un média du projet à incruster.');
  const corrections=f.masque?a.corrections??[]:[];
  exiger(Array.isArray(corrections)&&corrections.length<=12&&corrections.every(v=>
    ['garder','retirer'].includes(v?.action)&&Array.isArray(v.contour)&&v.contour.length>=3&&v.contour.length<=64&&
    v.contour.every(p=>paires(p,2)))&&corrections.reduce((n,x)=>n+x.contour.length,0)<=240,
    'Dessine au plus douze corrections de 3 à 64 points, avec 240 points au total.');
  exiger(!suivi||!corrections.length,'Les corrections sont fixes. Désactive le suivi avant de les dessiner.');
  const temoin=objet==='sam'?a.temoin??null:null;
  exiger(temoin===null||typeof temoin==='string'&&/^M\d+$/.test(temoin),'Choisis une prise témoin du projet.');
  return {effet:f.id,nom:f.nom,style,force,douceur,fondu,instant,ambiance,objet,personne,zone,finZone,suivi,polygone,points,
    temoin,vide,corrections,fond:f.fond?a.fond:null,cache:f.id==='cache',masque:!!(f.masque&&(personne||objet!=='aucun'))||suivi};
}

export const couvrir=(l,h)=>'scale='+l+':'+h+':force_original_aspect_ratio=increase:flags=lanczos,crop='+l+':'+h+',setsar=1';
// Deux prises fixes. La plus grande variation des trois composantes garde les couleurs
// qui ont la même luminance. Un seuil doux épargne le bruit de la caméra et du codec.
function difference(f,c,sujet,L,H,fps,images,couleurVide,q) {
  const borne=dec(50-44*q),largeur=dec(22-10*q);
  const douceur=dec(Math.max(.45,c.douceur*L/1920));
  const source=c.masque?3:2;
  f.push(sujet+'split[prise][vrai]');
  f.push('['+source+':v:0]'+couleurVide+'trim=end_frame=1,setpts=PTS-STARTPTS,scale='+L+':'+H+
    ':flags=lanczos,setsar=1,format=gbrp,loop=loop=-1:size=1:start=0,setpts=N/('+fps+'*TB),fps='+fps+',trim=end_frame='+images+'[vide]');
  f.push('[prise]format=gbrp[comparer]');
  f.push('[comparer][vide]blend=all_mode=difference:shortest=1,extractplanes=r+g+b[rouge][vert][bleu]');
  f.push('[rouge][vert]blend=all_mode=lighten[rg]');
  f.push("[rg][bleu]blend=all_mode=lighten,gblur=sigma=0.7,lut=y='clip((val-"+borne+")*255/"+largeur+",0,255)',"+
    'dilation,dilation,erosion,gblur=sigma='+douceur+(c.masque?'[mouvement]':'[alpha]'));
  if(c.masque)f.push('[mouvement][conserve]blend=all_mode=lighten:shortest=1[alpha]');
  return '[vrai]';
}
export function filtresLocaux(c,e,fps,images,couleurFond='',couleurVide='',palette=null) {
  const {largeur:L,hauteur:H}=e.info,{effet,zone:z,finZone:b,style,fondu}=c;
  const q=c.force/100,fin=Math.max(1/fps,(images-1)/fps),p='clip(t/'+dec(fin)+',0,1)';
  const transition=fondu||c.instant;
  const progression=fondu?'clip((T-'+dec(c.instant)+')/'+dec(fondu)+',0,1)':'gte(T,'+dec(c.instant)+')';
  const arrivee=fondu?',fade=t=in:st='+dec(c.instant)+':d='+dec(fondu)+':alpha=1':'';
  const position=(k,n,temps=p)=>dec(z[k]*n)+'+('+dec((b[k]-z[k])*n)+')*'+temps;
  const largeur=position.bind(null,'w',L),hauteur=position.bind(null,'h',H);
  const x=position.bind(null,'x',L),y=position.bind(null,'y',H);
  const cadence='setpts=PTS-STARTPTS,fps='+fps+',tpad=stop_mode=clone:stop_duration=0.25,trim=end_frame='+images+',setsar=1';
  const f=['[0:v:0]'+e.couleur+cadence+',format=yuv420p[base]'];
  const fond='[1:v:0]'+couleurFond+cadence+',';
  const seul=chaine=>f.push('[base]'+chaine+'[sortie]');
  const mix=(src,filtre)=>f.push('[base]'+src+filtre+'[sortie]');
  const masque=c.fond?'[2:v:0]':'[1:v:0]';
  if(effet==='decor'||effet==='vert') {
    // Révélation du décor uniquement derrière le premier plan.
    const lumiere={original:'',ambre:'colorbalance=rm=.15:gm=.03:bm=-.13,',nuit:'eq=brightness=-.15:saturation=.75,colorbalance=rm=-.1:bm=.12,',
      froid:'colorbalance=rm=-.12:bm=.13,',doux:'eq=brightness=.035:saturation=.91:contrast=.95,'}[c.ambiance];
    f.push(fond+couvrir(L,H)+','+lumiere+'format=yuv420p[decor]');
    const sujet=transition?'[premier]':'[base]';
    if(transition)f.push('[base]split[avant][premier]');
    if(effet==='decor') {
      if(c.masque)f.push(masque+'format=gray,scale='+L+':'+H+':flags=bilinear'+(c.vide?'[conserve]':'[alpha]'));
      const original=c.vide?difference(f,c,sujet,L,H,fps,images,couleurVide,q):sujet;
      if(c.corrections.length) {
        const entree=2+Number(c.masque)+Number(!!c.vide);
        // Gris intermédiaire = pas de changement. Le dernier contour l’emporte.
        const douceur=Math.min(3,c.douceur*L/1920);
        const filtre=douceur>.05?',gblur=sigma='+dec(douceur):'';
        f.push('['+entree+':v:0]format=gray'+filtre+'[retouches]');
        f.push("[alpha][retouches]blend=all_expr='if(gte(B,128),A+(255-A)*(B-128)/127,A*B/128)':shortest=1[corrige]");
      }
      f.push(original+(c.corrections.length?'[corrige]':'[alpha]')+'alphamerge[decoupe]');
    } else {
      const col=style==='vert'?'0x00ff00':'0x0000ff';
      f.push(sujet+'format=rgba,colorkey='+col+':'+dec(.06+.39*q)+':0.09,despill=type='+(style==='vert'?'green':'blue')+':mix=0.55[decoupe]');
    }
    f.push('[decor][decoupe]overlay=shortest=1:format=yuv420'+(transition?'[apres]':'[sortie]'));
    if(transition)f.push("[avant][apres]blend=all_expr='A+(B-A)*("+progression+")'[sortie]");
  } else if(effet==='palette') {
    exiger(Array.isArray(palette)&&palette.length===3,'Lecture de la palette impossible.');
    const filtres=palette.map(({gain,centre,ecart},i)=>{
      exiger([gain,centre,ecart].every(Number.isFinite),'Couleurs de référence incorrectes.');
      return 'yuv'[i]+"='clip((val-"+dec(centre)+")*"+dec(1+(gain-1)*q)+"+"+dec(centre+ecart*q)+",16,"+(i?240:235)+")'";
    });
    seul('lutyuv='+filtres.join(':'));
  } else if(effet==='effacer') {
    if(style==='lama')mix('[1:v:0]','overlay=shortest=1:format=yuv420');
    else {
      const x=Math.floor(z.x*L),y=Math.floor(z.y*H),w=Math.ceil((z.x+z.w)*L)-x,h=Math.ceil((z.y+z.h)*H)-y;
      exiger(w>=4&&h>=4&&x>=3&&y>=3&&x+w<=L-3&&y+h<=H-3,'Le cadre doit faire au moins 4 pixels de côté et garder 3 pixels de marge.');
      seul('delogo=x='+x+':y='+y+':w='+w+':h='+h);
    }
  } else if(c.cache&&c.suivi) {
    f.push(masque+'format=gray,scale='+L+':'+H+':flags=neighbor[alpha]');
    f.push('color=black:s='+L+'x'+H+':r='+fps+'[noir]');
    f.push('[noir][alpha]alphamerge=shortest=1[cache]');
    mix('[cache]','overlay=shortest=1');
  } else if(c.cache||effet==='incruster') {
    const marge=c.cache?Math.max(4,pair(L*.008)):0;
    const source=c.cache?'color=c=black:s=16x16:r='+fps+',':fond+'format=rgba'+arrivee+',';
    f.push(source+"scale=w='max(2,ceil(("+largeur()+")/2)*2+"+2*marge+")':h='max(2,ceil(("+hauteur()+")/2)*2+"+2*marge+")':eval=frame:flags=lanczos,setsar=1[calque]");
    mix('[calque]',"overlay=x='"+x()+'-'+marge+"':y='"+y()+'-'+marge+"':shortest=1:format=yuv420"+(c.instant?":enable='gte(t,"+dec(c.instant)+")'":""));
  } else if(effet==='lumiere') {
    const t='clip(T/'+dec(fin)+',0,1)';
    const axe=(k,o,d)=>'pow(('+k+'-('+o(t)+'))/max(2,('+d(t)+'))-0.5,2)';
    const dose=dec(q)+'*exp(-5*('+axe('X',x,largeur)+'+'+axe('Y',y,hauteur)+'))'+(transition?'*('+progression+')':'');
    const teinte={ambre:[100,56,9],bleu:[12,49,118],doux:[78,75,69],ombre:[-95,-91,-84]}[style];
    seul('format=gbrp,geq='+['r','g','b'].map((v,i)=>v+"='"+v+'(X,Y)+('+teinte[i]+')*'+dose+"'").join(':'));
  } else if(effet==='couleur') {
    const [br,contr,sat,rouge,bleu]={cinema:[-.015,.17,-.14,.08,-.05],dore:[.025,.075,.22,.21,-.19],
      froid:[-.02,.08,-.16,-.16,.19],nuit:[-.34,.11,-.52,-.30,.26],doux:[.08,-.14,-.27,.09,.04],neutre:[0,0,0,0,0]}[style];
    seul('eq=brightness='+dec(br*q)+':contrast='+dec(1+contr*q)+':saturation='+dec(1+sat*q)+',colorbalance=rm='+dec(rouge*q)+':bm='+dec(bleu*q));
  } else if(effet==='recadrer') {
    const [a,b]=style.split(':').map(Number),l=pair(Math.min(L,H*a/b)),h=pair(Math.min(H,L*b/a));
    const pos=(k,d,n,r)=>z?"'clip(("+position(k,n)+")+("+position(d,n)+")/2-"+r/2+",0,"+(n-r)+")'":String((n-r)/2);
    seul('crop='+l+':'+h+':'+pos('x','w',L,l)+':'+pos('y','h',H,h));
  } else if(effet==='camera') {
    const phase='(1-cos(PI*on/'+Math.max(1,images-1)+'))/2',zoom=dec(.30*q);
    const sens=style==='avance'?phase:style==='recul'?'(1-'+phase+')':1;
    const axe=style==='droite'?phase:style==='gauche'?'(1-'+phase+')':.5;
    const sur=Math.min(2,4096/Math.max(L,H));
    seul('scale='+pair(L*sur)+':'+pair(H*sur)+":flags=lanczos,zoompan=z='1+"+zoom+'*'+sens+"':x='(iw-iw/zoom)*"+axe+"':y='(ih-ih/zoom)/2':d=1:s="+L+'x'+H+':fps='+fps);
  } else if(effet==='scintillement')seul('deflicker=size='+Math.round(3+q*7)+':mode=am');
  else if(effet==='fluidite')seul('tpad=stop_mode=clone:stop_duration=0.25,minterpolate=fps='+style+':mi_mode=mci:mc_mode=aobmc:vsbmc=1');
  else if(effet==='detail')seul('unsharp=5:5:'+dec(1.3*q)+':3:3:0');
  else exiger(false,'Effet local manquant.');
  return f.join(';');
}
