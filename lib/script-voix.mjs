// Prépare uniquement ce que la personne invitée doit lire et jouer.
const mots = (s) => s.trim().split(/\s+/u).filter(Boolean);
const propre = (s) => typeof s === 'string' ? s.replace(/\s+/gu,' ').trim() : '';
export const MAX_PHRASES = 80;
const decoupe = new Intl.Segmenter('fr',{granularity:'sentence'});

function nomNarrateur(nom) {
  if (nom == null || nom === '') return '';
  if (typeof nom !== 'string' || /[\p{Cc}]/u.test(nom) || nom.length > 80) throw new Error('Choisis un nom de narrateur de 80 caractères au plus, sur une ligne.');
  return propre(nom).normalize('NFC');
}

// Une phrase lue d’un souffle tient en 18 mots au plus. Au-delà, on la coupe en morceaux de longueurs voisines.
const SOUFFLE=18, SOUFFLE_VISE=16, MORCEAU_MIN=7, RESTE_MIN=4;
// Un morceau ne finit pas sur un mot qui appelle la suite (« … puis les » / « cloches du troupeau ») : ce mot ouvre le morceau suivant.
const APPELLE_LA_SUITE=/^(?:le|la|les|un|une|des|du|de|au|aux|à|et|ou|mais|donc|ni|car|que|qui|dont|où|en|dans|sur|sous|par|pour|avec|sans|chez|vers|ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs|si|puis|très|plus)$/iu;

// Combien de mots prendre à partir du mot `i` : de préférence jusqu’à la ponctuation la plus proche d’un partage égal.
function longueurDuMorceau(reperes,i) {
  const reste=reperes.length-i;
  if(reste<=SOUFFLE)return reste;
  const ideal=Math.ceil(reste/Math.ceil(reste/SOUFFLE_VISE)), max=Math.min(SOUFFLE,reste-RESTE_MIN);
  let ponctue=0;
  for(let n=MORCEAU_MIN;n<=max;n++){
    if(/[,;:—–]$/u.test(reperes[i+n-1][0]) && (!ponctue||Math.abs(n-ideal)<=Math.abs(ponctue-ideal)))ponctue=n;
  }
  if(ponctue)return ponctue;
  let n=Math.min(ideal,max);
  while(n>MORCEAU_MIN && APPELLE_LA_SUITE.test(reperes[i+n-1][0]))n--;
  return n;
}

function respirations(texte) {
  const phrases=[];
  for(const ligne of texte.split(/\r\n|[\r\n]/u)) for(const {segment} of decoupe.segment(ligne)){
    const reperes=[...segment.matchAll(/\S+/gu)];
    for(let i=0;i<reperes.length;){
      const fin=i+longueurDuMorceau(reperes,i),dernier=reperes[fin-1];
      phrases.push(segment.slice(reperes[i].index,dernier.index+dernier[0].length));
      i=fin;
    }
  }
  return phrases;
}

// Les rôles peuvent être ajoutés à un texte collé. Les espaces et la ponctuation viennent alors du manuscrit.
function reprendreOriginal(texte,phrases) {
  const espaces=/\s*/uy;
  let pos=0;
  const passerEspaces=()=>{espaces.lastIndex=pos;espaces.exec(texte);pos=espaces.lastIndex;};
  const erreur=()=>new Error('Les répliques doivent reprendre le texte fourni. Pour une autre version, demande une reformulation.');
  const resultat=phrases.map(p=>{
    if(typeof p?.texte!=='string'||!p.texte.trim())throw erreur();
    passerEspaces();const debut=pos;
    for(const jeton of p.texte.trim().match(/\S+|\s+/gu)){
      if(/^\s/u.test(jeton)){const avant=pos;passerEspaces();if(avant===pos)throw erreur();}
      else {if(!texte.startsWith(jeton,pos))throw erreur();pos+=jeton.length;}
    }
    return {...p,texte:texte.slice(debut,pos)};
  });
  passerEspaces();if(pos!==texte.length)throw erreur();
  return resultat;
}

export function scriptPourVoix({titre='',phrases,texte,ton='',narrateur,texte_original}={},prompteur=null) {
  let base;
  const defaut=nomNarrateur(narrateur);
  if(texte!==undefined && (typeof texte!=='string' || !texte.trim() || texte.length>100000))throw new Error('Fournis un texte non vide de 100 000 caractères au plus.');
  if(phrases!==undefined){
    if(!Array.isArray(phrases)||!phrases.length||phrases.length>MAX_PHRASES)throw new Error('Choisis de 1 à 80 phrases.');
    base=texte!==undefined?reprendreOriginal(texte,phrases):phrases;
  }else if(texte!==undefined){
    base=texte.split(/\r\n|[\r\n]/u).filter((l)=>l.trim()).map((l)=>({texte:l}));
  }else base=prompteur?.moments ?? [];
  if(!base.length)throw new Error('Écris un texte ou prépare le prompteur avant de créer le lien.');
  if(base.some((p)=>!propre(p?.texte) || p.texte.length>100000))throw new Error('Chaque passage doit contenir un texte à lire de 100 000 caractères au plus.');
  const original=texte_original ?? texte ?? (phrases===undefined?prompteur?.texte_original:undefined);
  if(original!==undefined && (typeof original!=='string'||original.length>100000))throw new Error('Le texte original dépasse la taille permise.');
  const resultat=[];let prochain=0;
  for(const [rang,p] of base.entries()){
    const voix=nomNarrateur(p.narrateur)||defaut;
    const parts=respirations(p.texte),total=parts.reduce((n,l)=>n+mots(l).length,0);
    // Sans repère donné, la place dans le film est devinée (2,5 mots par seconde à la suite de la phrase d’avant).
    // Elle est marquée « estime » pour qu’aucun montage ne la prenne pour un vrai repère.
    const estime=p.debut==null||p.fin==null||p.repere==='estime';
    const debut=p.debut==null?prochain:p.debut;
    let fin=p.fin;
    if(fin==null){
      fin=debut+Math.max(1,total/2.5);
      // Une phrase sans repère glissée avant une phrase repérée ne déborde pas sur elle.
      const suivante=base[rang+1]?.debut;
      if(Number.isFinite(suivante) && suivante>debut && suivante<fin)fin=suivante;
    }
    if(!Number.isFinite(debut)||!Number.isFinite(fin)||debut<0||fin>86400)throw new Error('Le repère de la phrase doit être compris dans la journée de montage.');
    if(fin<=debut)throw new Error('Dans chaque phrase, le repère de fin doit venir après le repère de début.');
    const jeu=propre(p.ton || ton);
    if(jeu.length>200 || propre(p.pause).length>120)throw new Error('Garde une indication courte de ton ou de respiration.');
    let lus=0;
    for(const ligne of parts){
      if(ligne.length>1200)throw new Error('Une phrase dépasse 1 200 caractères. Coupe-la avant de continuer.');
      const a=debut+(fin-debut)*lus/total;lus+=mots(ligne).length;
      resultat.push({texte:ligne,ton:jeu, pause:propre(p.pause),...(voix?{narrateur:voix}:{}),debut:Math.round(a*1000)/1000,fin:Math.round((debut+(fin-debut)*lus/total)*1000)/1000,...(estime?{repere:'estime'}:{})});
    }
    prochain=fin;
  }
  if(resultat.length>MAX_PHRASES)throw new Error('Le texte dépasse 80 phrases de lecture. Prépare deux séances.');
  // Un titre fait d’espaces, ou qui n’est pas du texte, laisserait un écran sans titre sur le téléphone.
  return {titre:(propre(titre)||propre(prompteur?.titre)||'Voix off').slice(0,120),phrases:resultat,...(original!==undefined?{texte_original:original}:{})};
}

export function repartirVoix(phrases) {
  const groupes=new Map();
  for(const [i,p] of phrases.entries()){
    const nom=p.narrateur||'',cle=nom.toLocaleLowerCase('fr');
    if(!groupes.has(cle))groupes.set(cle,{narrateur:nom,phrases:[]});
    groupes.get(cle).phrases.push({...p,ordre_script:i+1});
  }
  if(groupes.size>1 && groupes.has(''))throw new Error('Attribue chaque phrase à un narrateur avant de créer les liens.');
  return [...groupes.values()];
}
