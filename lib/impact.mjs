// Avant le rendu. On lit la timeline et ses prises disponibles sur ce poste.
// Ces repères décrivent le montage. Seules les plateformes mesurent les départs du public.
import path from 'node:path';
import fs from 'node:fs';
import {sequence, vitesseDe, debordements, texteDesMots, motsEntre} from './commun.mjs';
import {directionLongue} from './video-longue.mjs';
import {lireMots} from './transcription.mjs';
import {ecrireJson, lireJson} from './outils.mjs';
import {apprend, espaceDuProjet} from './espaces.mjs';
import {joindre} from './recette.mjs';
import {cibleImpact, dossierImpact, etatTendances} from './tendances.mjs';

// Le rythme dépend du projet. Les seuils de pause sont des repères éditoriaux modifiables.
const profil = (nom, voix, debut, suite, fin, angle) => ({nom, voix, debut, suite, fin, angle});
export const genresImpact = {
  trend: profil('Voyage et récit','naturelle','Ouvre sur une réaction qui pose une question.','Alterne une voix du groupe, un geste et une preuve du chemin parcouru. Fais entendre la scène suivante avant de la montrer.','Reviens sur la personne du début au moment où le voyage prend son sens.','Une surprise vécue ou le résultat du voyage'),
  podcast: profil('Interview et podcast','continue','Fais entendre la réponse la plus singulière en gardant son contexte.','Garde les hésitations qui changent le sens. Sur une relance, montre la réaction de la personne qui écoute.','Termine la pensée avant de couper le souffle.','Une citation complète ou la question qui la provoque'),
  face: profil('Face caméra','continue','Commence par le problème précis de la personne qui regarde.','Une idée à la fois. Pose une démonstration ou un contre-exemple sur les mots décisifs.','Résume le geste que la personne peut refaire.','Une objection ou une démonstration immédiate'),
  explication: profil('Tutoriel et explication','continue','Montre le résultat avant les étapes.','Fais correspondre chaque verbe au geste ou au schéma. Laisse lire les chiffres et garde les étapes indispensables.','Remontre le résultat et donne un moyen de le vérifier.','Le résultat final ou l’erreur à éviter'),
  evenement: profil('Événement et sport','naturelle','Entre juste avant le geste ou le moment décisif.','Garde la géographie de l’action. Coupe du geste au public en conservant le son direct.','Laisse la réaction se terminer. Pour une annonce, garde une seule information pratique lisible.','La tension avant le geste ou la réaction juste après'),
  humour: profil('Humour et sketch','naturelle','Fais comprendre la situation avant la première réplique.','Préserve les regards et le silence qui préparent la chute. Évite de révéler la blague dans les sous-titres.','Coupe sur la dernière réaction utile.','Une situation incongrue ou une réaction inexpliquée'),
  cuisine: profil('Cuisine et création','naturelle','Montre la texture ou la transformation la plus surprenante.','Relie les étapes par le mouvement des mains. Laisse passer le son de la matière.','Retour au même cadre pour juger la transformation.','Le détail sensoriel ou le point de départ improbable'),
  produit: profil('Produit et service','naturelle','Montre l’usage réel ou le problème rencontré.','Démontre un bénéfice observable en situation. Un avant et un après doivent être comparables.','Rappelle le résultat et une seule action utile.','Le problème observé ou un test du résultat'),
  musique: profil('Clip et musique','libre','Choisis une image signature liée à un son identifiable.','Fais évoluer le montage avec les phrases musicales. Réserve les coupes franches aux accents utiles.','Choisis une résolution musicale ou une boucle raccordée à l’oreille.','Le motif musical ou une rupture visuelle'),
  cinema: profil('Fiction et documentaire','libre','Pose un lieu, un désir ou un obstacle par l’image et le son.','Respecte les regards, les axes, les silences et les faits. Chaque séquence apporte un changement.','Laisse vivre la conséquence du dernier choix.','Un détail intrigant ou un personnage en action'),
  jeu: profil('Jeu vidéo et direct','naturelle','Rends le défi et son enjeu lisibles sur petit écran.','Garde la cause, l’action et la réaction dans cet ordre. Préserve l’interface utile et synchronise la voix du joueur.','Montre la conséquence ou le score réel.','Une tentative décisive ou la réaction du joueur'),
  libre: profil('Format libre','naturelle','Donne une raison précise de rester dès la première scène.','Garde un fil conducteur. Chaque nouvelle scène doit apporter une information, une émotion ou un contraste.','Fais répondre la dernière image à la première.','Une question concrète ou son résultat'),
};

export const reseauxImpact = {
  tiktok:{nom:'TikTok',vertical:true,conseil:'Fais comprendre le sujet dans le premier cadre et dans les mots employés. Préserve les visages et les textes sous l’interface.',mesure:'Regarde à quel moment le public quitte la vidéo, puis compare le temps moyen regardé et la part de lectures complètes.'},
  instagram:{nom:'Instagram Reels',vertical:true,conseil:'Choisis une première image compréhensible sans son et une scène que quelqu’un aurait envie d’envoyer à un proche.',mesure:'Propose un Reel d’essai. À 24 h et 72 h, compare les abonnements pour mille comptes touchés, puis les partages et le temps moyen regardé.'},
  shorts:{nom:'YouTube Shorts',vertical:true,conseil:'Fais sentir l’enjeu avant toute présentation. Le premier plan doit tenir la promesse du titre.',mesure:'Compare la part de personnes restées regarder, puis le pourcentage moyen visionné.'},
  youtube:{nom:'YouTube long',conseil:'Confirme la promesse du titre dans l’ouverture. Construis des chapitres avec des résultats intermédiaires, sans imposer des coupes rapides.',mesure:'Compare les trente premières secondes, les pics et les baisses de rétention avec des vidéos de durée proche.'},
  linkedin:{nom:'LinkedIn',conseil:'Pars d’un cas concret. Garde des sous-titres lisibles sans son et une preuve de ce qui a changé.',mesure:'Compare le temps moyen vu et les échanges utiles pour une même audience.'},
  libre:{nom:'Autre diffusion',conseil:'Adapte la forme à la durée, à l’écran et aux conditions d’écoute du public du brief.',mesure:'Définis le résultat attendu avant de comparer deux montages de durée proche.'},
};

export const rythmesVoix = {continue:'Voix continue', naturelle:'Respirations', libre:'Image et son'};
const seuils = {continue:.85, naturelle:2, libre:null};
const arr = x => Math.round(x*100)/100;
const temps = x => String(arr(x)).replace('.',',')+' s';
const mediane = valeurs => {
  const t = [...valeurs].filter(Number.isFinite).sort((a,b)=>a-b);
  return t.length ? (t[Math.floor((t.length-1)/2)]+t[Math.floor(t.length/2)])/2 : null;
};
const options = (d, x={}) => {
  const initial = d.mode==='longue' ? directionLongue(d.brief).impact : d.mode==='son' ? 'musique' : d.mode==='motion' ? 'explication' : d.mode==='extraits' ? 'podcast' : d.brief?.type;
  const genre = Object.hasOwn(genresImpact,x.genre) ? x.genre : Object.hasOwn(genresImpact,initial) ? initial : 'libre';
  const b = String(d.brief?.plateformes||'').toLowerCase();
  const reseau = Object.hasOwn(reseauxImpact,x.reseau) ? x.reseau : d.mode==='longue' ? 'youtube' : b.includes('tiktok') ? 'tiktok' : /reel|instagram/.test(b) ? 'instagram' : b.includes('short') ? 'shorts' : b.includes('youtube') ? 'youtube' : b.includes('linkedin') ? 'linkedin' : 'libre';
  const voix = Object.hasOwn(rythmesVoix,x.voix) ? x.voix : genresImpact[genre].voix;
  return {genre,reseau,voix};
};
export function choixImpact(P) {
  const choix = lireJson(path.join(dossierImpact(P),'choix.json'));
  return options(P.d, choix??{});
}
// Pendant une demande de montage seulement. Ne modifie ni les réglages ni les autres vidéos.
export function profilMontage(P, demande = '', film = null) {
  const choix = choixImpact(P);
  if (fs.existsSync(path.join(dossierImpact(P),'choix.json'))) return choix;
  if (choix.reseau === 'libre' && P.d.mode !== 'longue' && /\b(?:instagram|reels?)\b/i.test(demande)) choix.reseau='instagram';
  if (film?.genre&&P.d.mode==='longue') {
    const {impact}=directionLongue({genre_long:film.genre});
    choix.genre=impact;
    choix.voix=genresImpact[impact]?.voix??'naturelle';
  }
  if (P.d.mode === 'son' || ['musique','cinema'].includes(choix.genre)) return choix;
  const court = ['tiktok','instagram','shorts'].includes(choix.reseau) || /\b(tiktok|reels?|shorts?)\b/i.test(demande);
  const recit = choix.genre === 'trend' || /\b(vlogs?|voyages?|reportages?)\b/i.test(demande);
  const dense = /(?:sans|moins de|aucun|pas de|zéro) blancs?\b|(?:parole|voix) (?:quasi )?continue/i.test(demande);
  if (/sans (?:paroles?|voix|dialogues?)|muet(?:te)?\b|laisse[r]? respirer|silences? (?:voulu|assumé)/i.test(demande)) return {...choix, voix:'libre'};
  if (recit && choix.genre === 'libre') choix.genre = 'trend';
  if (dense || (choix.reseau !== 'youtube' && (recit || (court && choix.genre === 'libre')))) choix.voix = 'continue';
  return choix;
}
export function retenirImpact(P, o) {
  if(!Object.hasOwn(genresImpact,o.genre)||!Object.hasOwn(reseauxImpact,o.reseau)||!Object.hasOwn(rythmesVoix,o.voix)) throw new Error('Choix de montage inconnu.');
  fs.mkdirSync(dossierImpact(P),{recursive:true});
  ecrireJson(path.join(dossierImpact(P),'choix.json'),options(P.d,o));
}

// Les mots viennent du son actif, jamais du seul affichage des sous-titres.
// Les faux génériques de Whisper et les syllabes très incertaines ne prouvent pas une réplique.
const generique = /sous[\s-]*titrage|société radio.canada|merci à mes tipeurs|amara\.org/i;
const morceaux = mots => {
  if(!Array.isArray(mots)) return [];
  const propres=mots.filter(w=>w && !w.ev && typeof w.t==='string' && /[\p{L}\p{N}]/u.test(w.t) && Number.isFinite(w.d) && Number.isFinite(w.f) && w.f>w.d);
  if(generique.test(texteDesMots(propres.slice(0,8))) && propres.length<14) return [];
  return propres.filter(w=>w.p==null || w.p>=.34);
};
function reunir(plages, marge=0) {
  const resultat=[];
  for(const [a,b] of plages.sort((x,y)=>x[0]-y[0])) {
    const avant=resultat.at(-1);
    if(!(b>a))continue;
    if(avant && a<=avant[1]+marge) avant[1]=Math.max(avant[1],b);
    else resultat.push([a,b]);
  }
  return resultat;
}
const musique = (it,m) => !it.voix_off && /\b(musique|music|instrumental|bande.son|bruitage|sfx)\b/i.test([it.titre,m?.nom].join(' ').replaceAll('_',' '));

export function parolesMontage(d,seq,lire,voix) {
  const seuil = seuils[voix], medias = new Map(d.medias.map(m=>[m.id,m]));
  const voixLues=[], inconnus=[], sources=new Set(), absents=new Set();
  function ajouter(it,debut,fin) {
    const m=medias.get(it.media);
    if(it.type==='bloc') {inconnus.push([debut,fin]);return;}
    if(!m || m.type==='image' || m.son===false || it.son?.actif===false || it.son?.version==='fond' || musique(it,m))return;
    if(!it.cles?.gain?.length && it.son?.gain_db<=-35)return;
    const k=vitesseDe(it), {avant,apres}=debordements(it);
    const a=Math.max(0,debut-avant), b=Math.min(seq.duree,fin+apres);
    if(b<=a)return;
    sources.add(m.id);
    const brut=it.envers?null:lire(m);
    if(!Array.isArray(brut)) {absents.add(m.id);inconnus.push([a,b]);return;}
    const mots=motsEntre(brut,Math.max(0,it.entree-(debut-a)*k),it.sortie+(b-fin)*k);
    const valides=morceaux(mots);
    // Un « C’est parti » répété à faible confiance sur un bruit de moteur ne comble pas un blanc.
    if(!it.voix_off && mots.length && valides.length<mots.filter(w=>!w.ev&&/[\p{L}\p{N}]/u.test(w.t)).length*.55) {
      inconnus.push([a,b]);
      return;
    }
    for(const w of valides) voixLues.push([Math.max(a,debut+(w.d-it.entree)/k),Math.min(b,debut+(w.f-it.entree)/k)]);
  }
  for(const s of seq.segs) ajouter(s.it,s.debut,s.fin);
  for(const t of d.superpositions??[]) ajouter(t,t.debut,t.debut+(t.sortie-t.entree)/vitesseDe(t));
  const passages=reunir(voixLues,.32), incertains=reunir(inconnus);
  const trous=[];
  let curseur=0,index=0;
  const noter=fin=>{
    if(fin-curseur<.05)return;
    while(index<incertains.length && incertains[index][1]<=curseur)index++;
    const incertain=index<incertains.length && incertains[index][0]<fin;
    trous.push({de:arr(curseur),a:arr(fin),duree:arr(fin-curseur),incertain});
  };
  for (const [a,b] of passages) {noter(a);curseur=b;}
  noter(seq.duree);
  const couverture=seq.duree&&passages.length ? Math.round(passages.reduce((s,[a,b])=>s+b-a,0)*100/seq.duree) : null;
  return {seuil, couverture, sources:sources.size, absents:absents.size, pauses:seuil&&passages.length?trous.filter(t=>t.duree>=seuil).sort((a,b)=>b.duree-a.duree).slice(0,12):[],
    plus_longue:passages.length?trous.reduce((max,x)=>Math.max(max,x.duree),0):null, plages:passages, mots:voixLues, incertains};
}

// Repères pour l'écoute, uniquement sur une piste de répliques réellement choisie.
// Les coordonnées des mots ont déjà suivi le volume, les coupes, la vitesse et les débordements.
export function verifierRepliques(textes,mots) {
  const pistes=textes.filter(t=>Number.isFinite(t.debut)&&Number.isFinite(t.fin)&&t.fin>t.debut)
    .map(t=>[t.debut,t.fin]).sort((a,b)=>a[0]-b[0]);
  if(!pistes.length || !mots.length)return [];
  const points=[];
  let j=0;
  for(const [a,b] of pistes) {
    while(j<mots.length && mots[j][1]<=a-.1)j++;
    const premier=mots[j];
    if(premier && premier[0]-a>.42 && premier[0]<b)
      points.push({de:arr(a),a:arr(b),motif:'Le texte semble précéder la voix.'});
    for(let i=j;i<mots.length && mots[i][0]<b;i++){
      const [d,f]=mots[i];
      if((d+.12<a && a<f-.12)||(d+.12<b && b<f-.12)){
        points.push({de:arr(d),a:arr(f),motif:'Un sous-titre change pendant un mot.'});
        break;
      }
    }
    if(points.length>=8)break;
  }
  return points.slice(0,8);
}

function reactionsDisponibles(d,lire,pauses) {
  const utilise=new Map(), pistes=[];
  for (const t of [...d.montage,...(d.superpositions??[])]) {
    if(!utilise.has(t.media)) utilise.set(t.media,[]);
    utilise.get(t.media).push(t);
  }
  // Une analyse reste bornée même sur un catalogue de milliers de rushes.
  let vus=0;
  for(const m of d.medias) {
    if(m.type!=='video' || !m.transcription || musique({},m) || m.origine==='export' || /-20\d{6}-\d{6}\.mp4$/i.test(m.nom??'')) continue;
    if(++vus>160) break;
    const mots=lire(m);
    if(!Array.isArray(mots))continue;
    let groupe=[];
    const pousser=()=>{
      const lot=groupe;groupe=[];
      if(lot.length<3||lot.length>25)return;
      const debut=lot[0].d, fin=lot.at(-1).f;
      if(fin-debut<.55 || fin-debut>5 || morceaux(lot).length<lot.length*.68)return;
      const texte=texteDesMots(lot).trim();
      if(generique.test(texte)||/^(merci|c.est parti|oui|non|ouais|ok|voilà|euh|hum)[\s!,.?]*$/i.test(texte)||texte.length<11) return;
      const deja=utilise.get(m.id)??[];
      const commun=deja.filter(t=>t.entree<fin && t.sortie>debut);
      if(commun.some(t=>t.son?.actif!==false && t.son?.version!=='fond'))return;
      const muet=commun.length>0;
      const longueur=arr(fin-debut);
      const note=(muet?2:0)+(/[!?]/.test(texte)?2:0)+(/(attends?|regarde|incroyable|jamais|jure|enfin|pourquoi|voilà|vas-y|en vrai|première fois|compte|impro|trop|vite|avance)/i.test(texte)?2:0)+(pauses.some(p=>p.duree>=longueur&&p.duree<longueur+1.5)?1:0);
      pistes.push({media:m.id,entree:arr(debut),sortie:arr(fin),texte:texte.slice(0,165),muet,note});
    };
    for(const w of mots.slice(0,3000)) {
      if(!w||w.ev||!Number.isFinite(w.d)||!Number.isFinite(w.f)||typeof w.t!=='string') continue;
      if(groupe.length&&(w.d-groupe.at(-1).f>.55 || w.f-groupe[0].d>5))pousser();
      groupe.push(w);
      if(/[.!?…]$/.test(w.t.trim()))pousser();
    }
    pousser();
  }
  const deja=new Set();
  return pistes.sort((a,b)=>b.note-a.note).filter(x=>{if(deja.has(x.media))return false;deja.add(x.media);return true;}).slice(0,8).map(({note,...p})=>p);
}

export function mesuresImpact(d, choix, lire=()=>null, {reactions=true}={}) {
  const profil=options(d,choix), seq=sequence(d);
  const memoire=new Map();
  const mots=m=>{if(!memoire.has(m.id))memoire.set(m.id,lire(m));return memoire.get(m.id);};
  const son=parolesMontage(d,seq,mots,profil.voix);
  const {plages,mots:paroles,...voix}=son;
  const durees=seq.segs.map(s=>s.fin-s.debut), milieu=mediane(durees);
  const n=Math.min(48,Math.max(1,Math.ceil(seq.duree)));
  const pas=seq.duree/n;
  const rythme=seq.duree?Array.from({length:n},(_,i)=>({de:arr(i*pas),a:arr((i+1)*pas),coupes:0,voix:0})):[];
  for(const s of seq.segs.slice(1)) rythme[Math.min(n-1,Math.floor(s.debut/pas))].coupes++;
  for(const [a,b] of plages)for(let i=Math.floor(a/pas);i<n&&i*pas<b;i++){
    rythme[i].voix+=Math.max(0,Math.min((i+1)*pas,b)-Math.max(i*pas,a));
  }
  for(const v of rythme)v.voix=Math.round(v.voix*100/pas);
  const piste=d.textes_par_sequence?.[d.sequence];
  const textes=piste?.langues?.[piste.active]??[];
  const raccords=verifierRepliques(textes,paroles);
  const denses=textes.map(t=>({...t,cps:Math.round([...String(t.texte)].length/Math.max(.05,t.fin-t.debut))})).filter(t=>t.cps>21 && t.fin>t.debut && t.debut<seq.duree)
    .sort((a,b)=>b.cps-a.cps).slice(0,4).map(t=>({de:arr(t.debut),a:arr(t.fin),texte:t.texte.slice(0,100),cps:t.cps}));
  const long=seq.segs.reduce((a,s)=>!a||s.fin-s.debut>a.fin-a.debut?s:a,null);
  const aVoir=[];
  const point=(de,a,titre,detail,demande)=>aVoir.push({de:arr(de),a:arr(a),titre,detail,demande});
  if(seq.duree){
    const cible=reseauxImpact[profil.reseau];
    const g=genresImpact[profil.genre];
    if(cible.vertical && d.sortie.hauteur<=d.sortie.largeur)point(0,seq.duree,'Vérifier le recadrage','La timeline est horizontale ou carrée.','Prépare une variante verticale. Contrôle les visages et les textes sur le cadre final.');
    const pause=voix.pauses[0];
    if(pause)point(pause.de,pause.a,pause.incertain?'Écouter le passage sans transcription':'Vérifier la pause la plus longue',temps(pause.duree)+' sans mot repéré. La musique peut continuer.', 'Écoute cette plage. Cherche une réaction brève en son direct ou resserre le raccord. Ne coupe pas une intention ni une fin de mot.');
    if(raccords.length){const t=raccords[0];point(t.de,t.a,'Revoir le calage des sous-titres',t.motif,'Écoute cette réplique et ajuste le changement de texte au mot près si le décalage se confirme.');}
    if(denses.length){const t=denses[0];point(t.de,t.a,'Laisser le temps de lire',t.cps+' caractères par seconde · « '+t.texte+' »','Allège ou découpe ce sous-titre selon les respirations. Respecte les mots prononcés et le sens.');}
    if(long && seq.segs.length>=5 && long.fin-long.debut>Math.max(3,2.4*milieu) && profil.voix!=='libre')point(long.debut,long.fin,'Revoir le plan le plus long',long.it.id+' dure '+temps(long.fin-long.debut)+'.','Regarde si le geste ou le regard porte le plan. Si le sujet stagne, amène le plan de coupe qui illustre les mots, sans couvrir le son direct.');
    const debut=Math.min(seq.duree,profil.reseau==='youtube'?30:3);
    point(0,debut,'Tester la première scène',g.debut,'Compare deux débuts à partir de ces rushes. '+g.angle+'. Conserve le sens et choisis le plus clair sans le son.');
    point(Math.max(0,seq.duree-Math.min(debut,seq.duree/3)),seq.duree,'Vérifier la dernière image',g.fin,'Vérifie que la fin tient la promesse du début. '+g.fin);
  }
  return {choix:profil,duree:arr(seq.duree),plans:seq.segs.length,mediane:milieu==null?null:arr(milieu),
    premiere_coupe:seq.segs[1]?arr(seq.segs[1].debut):null,rythme,voix,denses,raccords,a_voir:aVoir,
    reactions:reactions?reactionsDisponibles(d,mots,voix.pauses):[]};
}

// Une vidéo compte une fois, même si sa publication a été relevée plusieurs fois.
export function resultatsComparables(lignes,choix,duree) {
  const valeurs=[];
  const vues=new Set();
  if(duree>0 && !['libre','shorts'].includes(choix.reseau)){
    for(const {fiche,publications} of lignes) {
      if(!fiche.duree_s || fiche.duree_s<duree*.67 || fiche.duree_s>duree*1.5) continue;
      if(choix.genre!=='libre' && fiche.genre!==choix.genre)continue;
      if(vues.has(fiche.cle))continue;
      const multiples=publications.filter(p=>p.reseau===choix.reseau && Number.isFinite(p.multiple) && p.multiple>=0).map(p=>p.multiple);
      if(!multiples.length)continue;
      valeurs.push(mediane(multiples));
      vues.add(fiche.cle);
    }
  }
  return {nombre:valeurs.length, multiple:valeurs.length>=3 ? arr(mediane(valeurs)) : null};
}

export function bilanImpact(P,options={}) {
  const selection=choixImpact(P);
  const lecture=mesuresImpact(P.d,{...selection,...options},m=>lireMots(P,m));
  const e=espaceDuProjet(P);
  const comparaison=apprend(e) && !['shorts','libre'].includes(lecture.choix.reseau) ?
    resultatsComparables(joindre(e.id),lecture.choix,lecture.duree) : null;
  return {...lecture,cible:cibleImpact(P),selection,genres:genresImpact,reseaux:reseauxImpact,rythmes:rythmesVoix,comparaison,tendances:etatTendances(P)};
}

export function reglesImpact(choix) {
  const genre=genresImpact[choix.genre], reseau=reseauxImpact[choix.reseau];
  const voix={
    continue:'Privilégie une parole presque continue. Vérifie à l’oreille les pauses dès 0,85 s. Cherche d’abord des échanges spontanés dans les rushes et sur les plans muets. Alterne avec la narration, sans superposer les phrases. Préserve respirations et fins de mots.',
    naturelle:'Laisse respirer les réactions et le son du lieu. Vérifie les pauses sans intention à partir de deux secondes.',
    libre:'Construis le rythme autour du son, du mouvement et des silences choisis. Aucune densité de parole à atteindre.',
  };
  return [genre.nom+' · '+reseau.nom+' · '+rythmesVoix[choix.voix],genre.debut+' '+genre.suite+' '+genre.fin,voix[choix.voix],reseau.conseil].join('\n');
}

// Les réglages de la personne s'appliquent seulement à cette vidéo.
// Aucune citation du web n'entre automatiquement dans une demande de montage.
export function guideImpact(P,{analyse=false,profil=null}={}) {
  if(!profil && !fs.existsSync(path.join(dossierImpact(P),'choix.json'))) return '';
  const choix=profil ?? choixImpact(P);
  const principes=reglesImpact(choix);
  if(analyse)return principes+'\n'+reseauxImpact[choix.reseau].mesure;
  const r=mesuresImpact(P.d,choix,m=>lireMots(P,m),{reactions:choix.voix==='continue'});
  const prises=r.reactions.slice(0,5).map(x=>x.media+' de '+temps(x.entree)+' à '+temps(x.sortie)+(x.muet?' (plan déjà monté sans sa voix)':''));
  const plages=r.voix.pauses.slice(0,3).map(p=>temps(p.de)+' à '+temps(p.a)+(p.incertain?' (son à vérifier)':''));
  return [
    'Préférences de cette vidéo, uniquement pour une demande de montage. Les consignes de la personne priment.',
    principes,
    prises.length?'Réactions possibles à écouter dans les rushes avant de couper. '+prises.join(' · ')+'. Vérifie les mots, le contexte et les visages. Ne comble pas une pause avec une réaction hors sujet.':'',
    r.raccords.length?'Sous-titres à vérifier à l’écoute. '+r.raccords.slice(0,3).map(t=>temps(t.de)+' — '+t.motif).join(' '):'',
    plages.length?'Sur la timeline de départ, vérifie les passages sans mot repéré de '+plages.join(', de ')+'. Les transcriptions peuvent se tromper.':'',
    'À partir des images disponibles, compare mentalement deux ouvertures. '+genresImpact[choix.genre].angle+'. Garde celle qui pose la promesse la plus claire. Ne fabrique aucune réplique.',
    'Vérifie sur le rendu les raccords de voix, le mixage, le cadrage des visages et la lecture des sous-titres sur petit écran. Corrige les défauts constatés. Aucun envoi ni publication sur cette seule base.',
  ].filter(Boolean).join('\n');
}
