// Une seule horloge pour le dessin, les mouvements, les sons et les marqueurs.
// Une scène garde son propre temps. Déplacer une coupe ne change pas son dessin.
export const scenes = [
  {id:'traversee', nom:'Traversée', groupe:'3D', titre:'Haute ligne', sousTitre:'La vallée au crépuscule', couleur:'#ff653b', son:'envol', relief:true,
    aide:'Une cabine suspendue à son câble traverse la vallée. Le repère suit sa position en trois dimensions.'},
  {id:'optique', nom:'Vue éclatée', groupe:'3D', titre:'Focale 50', sousTitre:'Une optique en mouvement', couleur:'#ffae54', son:'declic', relief:true, objet:true,
    aide:'Sépare les pièces, observe leur assemblage, puis ramène-les au centre. Accepte aussi une maquette GLB.'},
  {id:'nuage', nom:'Hologramme', groupe:'3D', titre:'Champ magnétique', sousTitre:'Relevé de surface', couleur:'#65ead9', son:'pulse', relief:true, objet:true, alpha:true,
    aide:'Une nappe de lumière parcourt un nuage de points. Tu peux y charger un objet GLB ou un relevé PLY.'},
  {id:'impact', nom:'Impact laser', groupe:'Effets', titre:'Onde de choc', sousTitre:'Lumière et particules', couleur:'#ff693a', son:'eclat', alpha:true,
    aide:'Le faisceau atteint sa cible sur le repère sonore. Les fragments retombent selon leur trajectoire.'},
  {id:'chiffres', nom:'Chiffres en mouvement', groupe:'Explication', titre:'Fréquentation', sousTitre:'Passagers par jour', couleur:'#03796c', son:'pulse',
    lignes:['Lun 120','Mar 180','Mer 240','Jeu 210','Ven 310'], aide:'Chaque hauteur part de zéro. Les étiquettes suivent les valeurs, y compris les nombres négatifs.'},
  {id:'etapes', nom:'Pas à pas', groupe:'Explication', titre:'Le trajet', sousTitre:'Trois temps forts', couleur:'#265bc6', son:'declic',
    lignes:['Embarquer','Traverser','Explorer'], aide:'Une construction en étapes. Remplace les légendes puis fais avancer le regard de l’une à l’autre.'},
  {id:'signature', nom:'Logo animé', groupe:'Identité', titre:'Altitude', sousTitre:'Studio de plein air', couleur:'#adff6c', son:'envol', alpha:true, logo:true,
    aide:'Un signe se dessine et laisse la place à ton nom. Remplace le symbole par ton logo PNG si tu en as un.'},
  {id:'titre', nom:'Titre cinétique', groupe:'Identité', titre:'Grand air', sousTitre:'Un film en altitude', couleur:'#ff5d43', son:'declic', alpha:true,
    aide:'Des lettres découpées s’alignent et se posent. Garde assez de temps pour lire la phrase.'},
  {id:'bandeau', nom:'Nom et fonction', groupe:'Identité', titre:'Lou Martin', sousTitre:'Guide de montagne', couleur:'#ffc64b', son:'declic', alpha:true,
    aide:'Deux lignes se déplient en bas de l’image, avec une marge pour le téléphone. À superposer sur un plan.'},
];
export const choixCamera={glisser:'Travelling',tourner:'Orbite',approcher:'Approche',fixe:'Caméra fixe'};
export const accents={envol:'Souffle',declic:'Déclic',pulse:'Pulsation',eclat:'Impact',silence:'Aucun'};
export const musiques={douce:'Cordes et cloches',rythmee:'Pulsation',aucune:'Sans musique'};
export const champsBrief=[
  ['histoire','Histoire','Quelle transformation doit-on retenir ?'],
  ['sensation','Sensation','Comment bougent le sujet et la caméra ?'],
  ['image','Image','Quelle lumière, quelles matières et quelles références ?'],
  ['limites','Limites','Quels éléments conserver ou éviter ?'],
  ['controle','Vérification','Que faut-il voir et entendre pour valider ?'],
];
export const modele=id=>scenes.find(s=>s.id===id);
export function planInitial(scene='traversee'){
  const s=modele(scene);
  if(!s)throw Error('Choisis une scène du Studio mouvement.');
  const {titre,sousTitre,couleur,son}=s;
  const legende=({traversee:'Cabine',optique:'Lentille',nuage:'Signal'})[s.id]??'';
  return {scene,titre,sousTitre,legende,couleur,son,niveauSon:100,duree:4,repere:0.5,ralenti:s.id==='impact'?0.55:0,
    camera:s.id==='traversee'?'glisser':'tourner',angle:0,roulis:0,zoom:1,
    lignes:[...(s.lignes??[])],piece:null,cible:0,variation:0,leger:false};
}
export function partitionInitiale(){
  return {nom:'Haute ligne',format:'horizontal',fps:30,definition:1080,graine:71,bpm:105,musique:'douce',niveauMusique:100,
    brief:Object.fromEntries(champsBrief.map(([k])=>[k,''])),plans:[planInitial()]};
}
export const borner=(v,a=0,b=1)=>Math.max(a,Math.min(v,b));
export const melanger=(a,b,t)=>a+(b-a)*t;
export const lisser=(a,b,x)=>{const u=borner((x-a)/(b-a));return u*u*(3-2*u);};
export const sortir=u=>1-(1-borner(u))**4;
export const aleatoire=g=>{
  let x=(g|0) ^ 0x6ab4259d;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)|0;return (x>>>0)/4294967296;};
};
// Avant et après l’accent, le mouvement récupère le temps emprunté.
// Le centre et les deux extrémités de la fenêtre restent à leur place.
export function tempsMouvement(t,centre,rayon,force) {
  const x=(t-centre)/rayon;
  return rayon>0 && Math.abs(x)<1?t-force*rayon*x*(1-x*x)**3:t;
}
export function instant(plan,t){
  const duree=plan.duree,centre=plan.repere*duree;
  const seconde=tempsMouvement(borner(t,0,duree),centre,Math.min(.7,centre,duree-centre),plan.ralenti);
  // Horloge des gestes, dont le point culminant doit tomber au centre du dessin.
  const geste=seconde<centre?.5*seconde/centre:.5+.5*(seconde-centre)/(duree-centre);
  return {t:seconde,u:seconde/duree,geste,depuis:seconde-centre,reel:t/duree};
}
export function mesure(ligne) {
  const r=/^(.{1,22}?)\s+([+-]?\d{1,8}(?:[.,]\d{1,3})?)$/u.exec(ligne);
  if(!r||!r[1].trim())throw Error('Pour chaque colonne, écris un nom court puis sa valeur, par exemple « Lundi 125 ».');
  return {nom:r[1].trim(),valeur:Number(r[2].replace(',','.'))};
}
const chaine=(s,n)=>typeof s==='string'?Array.from(s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim()).slice(0,n).join(''):'';
const valeur=(v,lo,hi,nom,entier=false)=>{
  if(!Number.isFinite(v)||v<lo||v>hi||(entier&&!Number.isInteger(v)))throw Error('Vérifie « '+nom+' » ('+lo+' à '+hi+').');
  return v;
};
const choix=(v,liste,nom)=>{
  if(typeof v!=='string'||!Object.hasOwn(liste,v))throw Error('Vérifie « '+nom+' ».');
  return v;
};
export function planPropre(p,fps){
  const s=modele(p?.scene);
  if(!s)throw Error('Scène inconnue dans le découpage.');
  const duree=Math.round(valeur(p.duree,1,20,'Durée')*fps)/fps;
  const images=Math.round(duree*fps);
  const repere=borner(Math.round(valeur(p.repere,.1,.9,'Accent')*images),Math.ceil(.1*images),Math.floor(.9*images))/images;
  let lignes=[];
  if(s.lignes){
    const graphique=s.id==='chiffres', limite=graphique?7:4;
    if(!Array.isArray(p.lignes)||p.lignes.length<2||p.lignes.length>limite)throw Error('Prépare entre 2 et '+limite+' lignes pour « '+s.nom+' ».');
    lignes=p.lignes.map(l=>chaine(l,graphique?36:32));
    if(lignes.some(l=>!l))throw Error('Chaque étape a besoin d’un nom.');
    if(graphique)lignes.forEach(mesure);
  }
  if(typeof p.couleur!=='string'||!/^#[0-9a-f]{6}$/i.test(p.couleur))throw Error('Choisis une couleur.');
  let piece=null;
  if((s.objet||s.logo)&&p.piece!=null){
    if(typeof p.piece!=='string'||!/^[a-f0-9]{64}$/.test(p.piece))throw Error('Choisis de nouveau le fichier de ce plan.');
    piece=p.piece;
  }
  return {scene:s.id,legende:s.relief?chaine(p.legende,24):'',titre:chaine(p.titre,64),sousTitre:chaine(p.sousTitre,96),couleur:p.couleur.toLowerCase(),son:choix(p.son,accents,'Son'),
    niveauSon:valeur(p.niveauSon??100,0,150,'Volume de l’accent',true),
    duree,repere,ralenti:valeur(p.ralenti,0,.8,'Ralenti'),camera:choix(p.camera,choixCamera,'Caméra'),
    angle:valeur(p.angle,-55,55,'Angle'),roulis:valeur(p.roulis,-15,15,'Roulis'),zoom:valeur(p.zoom,.6,1.6,'Zoom'),
    lignes,piece,cible:piece&&s.id==='optique'?valeur(p.cible??0,0,127,'Élément du repère',true):0,variation:valeur(p.variation,0,999999,'Variation',true),leger:p.leger===true};
}
export function partitionPropre(p){
  if(!Array.isArray(p?.plans)||!p.plans.length||p.plans.length>16)throw Error('Prépare entre un et seize plans.');
  if(![24,25,30,50,60].includes(p.fps)||![720,1080,2160].includes(p.definition)||!['horizontal','vertical','carre'].includes(p.format))
    throw Error('Choisis le format, la cadence et la taille de l’image.');
  const plans=p.plans.map((l,i)=>{try{return planPropre(l,p.fps);}catch(e){throw Error('Plan '+(i+1)+' · '+e.message);}});
  if(plans.reduce((n,x)=>n+Math.round(x.duree*p.fps),0)>90*p.fps)throw Error('Limite chaque découpage à 90 secondes.');
  const brief=Object.fromEntries(champsBrief.map(([k])=>[k,chaine(p.brief?.[k],650)]));
  return {nom:chaine(p.nom,70)||'Film animé',format:p.format,fps:p.fps,definition:p.definition,
    graine:valeur(p.graine,0,999999,'Graine',true),bpm:valeur(p.bpm,50,200,'Tempo',true),
    musique:choix(p.musique,musiques,'Musique'),niveauMusique:valeur(p.niveauMusique??100,0,150,'Volume de la musique',true),brief,plans};
}
export function dimensions(p,definition=p.definition) {
  const court=definition,long=2*Math.round(court*8/9);
  return p.format==='vertical'?[court,long]:p.format==='carre'?[court,court]:[long,court];
}
export function decoupage(p){
  let image=0;
  const prises=p.plans.map((plan,i)=>{
    const debut=image,images=Math.round(plan.duree*p.fps);
    const accent=debut+Math.round(plan.repere*images);
    image+=images;
    return {i,debut,images,fin:image,accent,echantillon:Math.round(accent*48000/p.fps),son:plan.son};
  });
  return {prises,images:image,duree:image/p.fps,echantillons:Math.round(image*48000/p.fps)};
}
