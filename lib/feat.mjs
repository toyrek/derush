// Une partie peut être une manche, une entrée, une pause ou la fin.
// Les notes de jeu servent au montage. Elles ne deviennent jamais
// automatiquement des paroles, un titre public ou un chapitre.
export const REGARDS_JEU = {
  cherche:'Le public cherche la réponse',
  complice:'Le public connaît le secret dès le début',
  ensemble:'Tout le monde découvre la suite en même temps',
};

const texte=(x,n)=>{
  if(x==null)return '';
  if(typeof x!=='string'||x.length>n)throw Error('Vérifie le texte des invités et des manches.');
  return x.trim();
};
export function plateauFilm(p) {
  const regard=p?.regard??'cherche';
  if(typeof regard!=='string'||!Object.hasOwn(REGARDS_JEU,regard))throw Error('Choisis ce que le public sait au départ.');
  return {regard,invites:texte(p?.invites,500),regle:texte(p?.regle,800)};
}
export function notesDeManche(x) {
  if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Vérifie les notes de cette manche.');
  return {indice:texte(x.indice,600),choix:texte(x.choix,500),verdict:texte(x.verdict,500),reaction:texte(x.reaction,500)};
}

export function trameJeu(duree,n=4) {
  if(!Number.isInteger(n)||n<1||n>12)throw Error('Choisis entre 1 et 12 manches pour préparer la trame.');
  if(!Number.isInteger(duree)||duree<30||duree>43200)throw Error('Donne une durée de 30 secondes à 12 h.');
  const entree=Math.min(100,Math.round(duree*.08)),fin=Math.min(60,Math.round(duree*.06));
  const bord=i=>Math.round((duree-entree-fin)*i/n);
  const parties=[{titre:'Le pari entre invités',duree:entree,voix:'',
    image:'Réunir les invités à l’image. Faire comprendre l’enjeu et donner la règle avec un exemple qui laisse le jeu ouvert.',
    son:'Ouvrir sur une interaction réelle. Garder les voix et la réponse du groupe.'}];
  for(let i=0;i<n;i++)parties.push({
    titre:'Manche '+(i+1),duree:bord(i+1)-bord(i),voix:'',jeu:notesDeManche({}),
    image:i===0?'Donner le temps de faire son choix. Montrer le geste utile et les regards avant la réponse.':
      i===n-1?'Faire sentir le dernier enjeu et garder un plan de groupe après la révélation.':
      'Partir de ce qui change. Écourter la règle déjà comprise. Vérifier la réaction dans la prise.',
    son:'Garder la même ambiance au changement de caméra. Laisser finir la réplique et la réaction.'});
  parties.push({titre:'Le dernier mot',duree:fin,voix:'',
    image:'Revenir sur le détail qui prend un autre sens. Montrer le résultat si le jeu compte des points.',
    son:'Laisser la chute ou le dernier échange avant la sortie.'});
  return parties;
}

export function consignesJeu(regard='cherche') {
  const point=regard==='complice'
    ? 'Le public connaît le secret. Révèle-le à l’endroit prévu, puis suis les essais des invités sans leur prêter ce savoir.'
    : regard==='ensemble'
      ? 'Le public et les invités découvrent la suite ensemble. Ne laisse ni le commentaire ni une incrustation prendre de l’avance.'
      : 'Le public cherche. Laisse les indices accessibles et le temps de se décider. Aucune réponse avant que les choix soient faits.';
  return [point,
    'Découpe selon ce qui change dans le jeu. Présente les invités par leurs interactions. Fais comprendre la règle dans une situation concrète. Varie la difficulté et la durée selon la matière, sans répéter la présentation.',
    'Si plusieurs caméras couvrent la même action, vérifie le calage sur un geste ou un son commun. Garde une voix continue et évite de doubler le son. Resserre pour une hésitation, élargis pour un geste ou un rire qui circule. N’emprunte jamais une réaction à un autre moment.',
    'Garde la préparation de la vanne, le décalage puis la retombée. Un carton ou un accent sonore peut marquer un vrai basculement. Une reprise doit éclairer un indice, en la signalant comme telle.',
    'Deux titres sont disponibles. indice-film affiche une question, un indice, une invitation à jouer ou une réponse. score-film donne les points confirmés de deux à quatre invités ou équipes. Ne les pose que quand ils aident à suivre et ne cachent aucun indice.',
    'Vérifie pour chaque manche ce que chacun sait, l’instant du choix et la première image qui donne la solution. Compare le score aux faits. Sans résultat vérifiable, laisse le score vide. Aucune note de préparation, aucun verdict dans le titre, la miniature, les chapitres ou la description.',
  ].join('\n');
}

// Les sous-titres ne prouvent ni le début d’une manche ni la vérité
// d’une réponse. Les repères ne servent qu’à retrouver la scène.
const signes=[
  ['Règle',/\b(?:les regles|la regle|(?:[1-9]|deux|trois|quatre|cinq|six|plusieurs) manches|le (?:but|principe) (?:du jeu|c est)|pour gagner|vous devez (?:deviner|trouver|choisir))\b/],
  ['Manche',/\b(?:(?:premiere|deuxieme|seconde|troisieme|quatrieme|cinquieme|derniere|prochaine|nouvelle) manche|manche (?:[1-9]\d?|une?|deux|trois|quatre|cinq|six|suivante)|(?:premier|dernier|prochain) tour|(?:premier|deuxieme|second|troisieme|quatrieme) (?:date|groupe|invite)|on (?:va accueillir|passe (?:a la|au) (?:suite|deuxieme|troisieme|suivant)))\b/],
  ['Choix',/\b(?:avant de voter|on (?:va )?(?:vote|voter)|a vous de (?:choisir|voter)|(?:vos|votre|ta) (?:choix|vote|reponses?|decision)|mon choix|j ai choisi|je vote|dernier mot|verrouillez)\b/],
  ['Révélation',/\b(?:le verdict|la (?:bonne |vraie )?reponse (?:est|etait|c est|c etait)|revelation|qui etait l imposteur|lever la main|levez la main|il s agissait|c est (?:gagne|perdu)|(?:gagne|remporte|marque) (?:le|la|un|deux|cette) (?:point|manche)s?)\b/],
  ['Réaction',/\b(?:rires|applaudissements|je le savais|j en etais sur|j y crois pas|je m en doutais|j etais (?:persuade|sur)|c est pas possible|j ai rien compris)\b/],
];
const normaliser=t=>t.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
// Les repères graphiques sont disponibles même sans paroles. Conserver le
// moment de l’apparition, sans reprendre les noms des invités ou la réponse.
const nomsJeu={indice:'Indice',question:'Question',vote:'Invitation à jouer',choix:'Choix de l’invité',reponse:'Réponse',score:'Score'};
export function cartonsJeu(effets,duree,de=0,fps=0){
  const grille=t=>(fps>0?Math.round(t*fps)/fps:t)-de;
  const marques=effets.flatMap(i=>{
    const role=i.modele==='score-film'?'score':i.modele==='indice-film'?i.reglages?.repere??'indice':null;
    return role?[{role,t:Math.max(0,grille(i.debut)),fin:Math.min(duree,grille(i.fin))}]:[];
  });
  return relireCartons(marques,duree);
}
export function relireCartons(liste,duree) {
  const marques=(Array.isArray(liste)?liste:[]).filter(x=>typeof x?.role==='string'&&Object.hasOwn(nomsJeu,x.role)&&
    Number.isFinite(x.t)&&Number.isFinite(x.fin)&&x.t>=0&&x.t<x.fin&&x.fin<=duree)
    .map(({role,t,fin})=>({role,t,fin})).sort((a,b)=>a.t-b.t);
  return marques.length<=120?marques:Array.from({length:120},(_,i)=>marques[Math.round(i*(marques.length-1)/119)]);
}
export function reperesJeu(phrases,duree,cartons=[]) {
  const images=relireCartons(cartons,duree).map(x=>({
    t:x.t,type:nomsJeu[x.role],origine:'image',texte:'À l’écran pendant '+(x.fin-x.t).toFixed(1).replace('.',',')+' s',
  }));
  return [...images,...parolesDuJeu(phrases,duree)].sort((a,b)=>a.t-b.t);
}
function parolesDuJeu(phrases,duree) {
  if(!Array.isArray(phrases)||!Number.isFinite(duree)||duree<=0)return [];
  const vus=new Map(),lots=Array.from({length:12},()=>[]);
  let avant=null;
  for(const p of phrases){
    if(!Number.isFinite(p?.t)||p.t<0||p.t>=duree||typeof p.texte!=='string')continue;
    const nom=normaliser(p.texte.slice(0,600));
    if(!nom)continue;
    const debut=avant&&p.t>=avant.t&&p.t-avant.t<=5?avant.fin:'';
    const lot=lots[Math.min(11,Math.floor(12*p.t/duree))];
    for(const [type,expression] of signes){
      const ici=expression.test(nom);
      if(!ici&&(!debut||expression.test(debut)||!expression.test(debut+' '+nom)))continue;
      const t=ici?p.t:avant.t;
      if(t-(vus.get(type)??-Infinity)<8)continue;
      vus.set(type,t);
      lot.push({t,type,texte:(ici?p.texte:avant.texte+' '+p.texte).trim().slice(0,180)});
    }
    avant={t:p.t,fin:nom.slice(-55),texte:p.texte.slice(-80)};
  }
  // Répartir les 120 repères sur le film en gardant la fin des longs épisodes.
  const repartis=[];
  for(let i=0;repartis.length<120;i++){
    const rang=lots.map(x=>x[i]).filter(Boolean);
    if(!rang.length)break;
    repartis.push(...rang);
  }
  return repartis.slice(0,120).sort((a,b)=>a.t-b.t);
}
