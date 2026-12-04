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

function respirations(texte) {
  const phrases=[];
  for(const ligne of texte.split(/\r\n|[\r\n]/u)) for(const {segment} of decoupe.segment(ligne)){
    const reperes=[...segment.matchAll(/\S+/gu)];
    for(let i=0;i<reperes.length;){
      let fin=reperes.length;
      if(fin-i>18){
        fin=i+16;
        for(let j=i+7;j<i+18;j++)if(/[,;:—–]$/u.test(reperes[j][0]))fin=j+1;
      }
      const dernier=reperes[fin-1];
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
  for(const p of base){
    const voix=nomNarrateur(p.narrateur)||defaut;
    const parts=respirations(p.texte),total=parts.reduce((n,l)=>n+mots(l).length,0);
    const debut=p.debut==null?prochain:p.debut,fin=p.fin==null?debut+Math.max(1,total/2.5):p.fin;
    if(!Number.isFinite(debut)||!Number.isFinite(fin)||debut<0||fin<=debut||fin>86400)throw new Error('Le repère de la phrase doit être compris dans la journée de montage.');
    const jeu=propre(p.ton || ton);
    if(jeu.length>200 || propre(p.pause).length>120)throw new Error('Garde une indication courte de ton ou de respiration.');
    let lus=0;
    for(const ligne of parts){
      if(ligne.length>1200)throw new Error('Une phrase dépasse 1 200 caractères. Coupe-la avant de continuer.');
      const a=debut+(fin-debut)*lus/total;lus+=mots(ligne).length;
      resultat.push({texte:ligne,ton:jeu, pause:propre(p.pause),...(voix?{narrateur:voix}:{}),debut:Math.round(a*1000)/1000,fin:Math.round((debut+(fin-debut)*lus/total)*1000)/1000});
    }
    prochain=fin;
  }
  if(resultat.length>MAX_PHRASES)throw new Error('Le texte dépasse 80 phrases de lecture. Prépare deux séances.');
  return {titre:propre(titre || prompteur?.titre || 'Voix off').slice(0,120),phrases:resultat,...(original!==undefined?{texte_original:original}:{})};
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
