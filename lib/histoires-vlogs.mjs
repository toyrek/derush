// Une recherche traverse les jours du seul dossier choisi dans le carnet.
// Les repères et les extraits de lecture restent sur le PC. Seul le récit
// ajouté par la personne rejoint ses idées, dans le circuit habituel.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomBytes} from 'node:crypto';
import {setImmediate as respirer} from 'node:timers/promises';
import {filtreEpisodes,inedits} from './memoire-montage.mjs';
import {empreinteVlog,fichierSource,reperesJour,repartis,ffmpegDuCarnet} from './vlogs-reperage.mjs';
import {plansVerifies,texteCourt} from './vlogs-redaction.mjs';
import {preparerPlans} from './vlogs-montage.mjs';
import {effacer} from './outils.mjs';
import {sonder,filtreSdr} from './medias.mjs';

const axes=[
  ['regards','Le voyage vu par les jeunes','Faire entendre leurs questions, leur étonnement, puis leur propre bilan.',[
    'jeune','enfant','eleve','ado','collegien','lyceen','etudiant','ecolier','youth','student','child','kid','teenager','ecole','classe','子供','生徒']],
  ['detours','Les fois où on s’est perdus','Relier les hésitations, les détours et la façon de retrouver son chemin.',[
    'perdu','se perdre','trompe de','egare','detour','demi tour','mauvaise direction','demande son chemin','pas le bon','ou est','raté le train','lost','wrong way','迷子']],
  ['groupe','Comment le groupe a changé','Comparer les premiers échanges, les gestes d’entraide et les derniers moments ensemble.',[
    'groupe','ensemble','rencontre','equipe','entraide','aide','entraider','collectif','amitie','complice','ensemble','partage','amis','group','team','friend','together','仲間']],
  ['coulisses','Les coulisses inédites','Montrer les essais, les préparatifs et les petits imprévus derrière le film.',[
    'coulisse','prepar','installation','filme','trepied','camera','micro','montage','materiel','repetition','backstage','making of','behind the scenes','tentative','essai','raté','recommence','撮影']],
  ['instants','Les petits moments du voyage','Réunir les gestes, les silences et les rires qui ont ponctué les journées.',[
    'rire','sourire','surprise','eclat','joie','reaction','ricane','silence','chuchote','regard','calme','pause','petit geste','main','detail','laugh','smile','quiet','笑い']]
];
const neutres=new Set('pour quand avec dans puis sous entre chez cette tous etre faire notre comme depuis autour voyage nous votre moments fois les des une sur qui que aux ses mes mon par sur sans tout ces est ont'.split(' '));
const normaliser=t=>String(t??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
const mots=t=>[...new Set(normaliser(t).split(' ').filter(x=>x.length>=3&&!neutres.has(x)))];
const cle=()=>randomBytes(12).toString('hex');
const auMillieme=t=>Math.round(t*1000)/1000;
const jourValide=j=>typeof j==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(j);
const joursDes=plans=>[...new Set(plans.map(x=>x.jour))].sort();
function choix(a){
  const libre=texteCourt(a.theme,150);
  const cibles=libre?[[ 'libre',libre,'Rapprocher les passages de plusieurs journées qui éclairent ce sujet.',mots(libre)]]:axes;
  const debut=jourValide(a.debut)?a.debut:null,fin=jourValide(a.fin)?a.fin:null;
  if(debut&&fin&&debut>fin)throw Error('Choisis la première date avant la dernière.');
  const duree=Number(a.duree??60);
  if(!Number.isFinite(duree)||duree<10||duree>300)throw Error('Choisis une durée de 10 secondes à 5 minutes.');
  return {libre,cibles,debut,fin,duree,inedits:a.inedits!==false,avis:a.avis===true};
}
function extraitsDejaMontes(s){
  const anciens=new Map();
  for(const i of s.idees)if(i.versions?.length){
    for(const p of i.plans){
      if(!anciens.has(p.rush))anciens.set(p.rush,[]);
      anciens.get(p.rush).push(p);
    }
  }
  return anciens;
}
function indices(p,cles){
  const t=' '+normaliser([p.observation,p.controle,p.nom].join(' '))+' ';
  let score=0;
  for(const mot of new Set(cles)){
    const motLu=normaliser(mot).replace(/(\w{4,})s$/,'$1');
    if(!motLu)continue;
    if(t.includes(' '+motLu+' '))score+=3;
    else if(motLu.length>=4&&t.includes(' '+motLu))score+=2;
    else if(/[^\x00-\x7F]/.test(motLu)&&t.includes(motLu))score+=2;
  }
  return score;
}
// Commencer par une prise par journée, puis varier les rushs. Ainsi un long
// tournage de la première journée ne remplit pas à lui seul la sélection.
function composer(liste,capacite){
  const parJour=new Map();
  for(const {p,score} of liste){
    if(!parJour.has(p.jour))parJour.set(p.jour,[]);
    parJour.get(p.jour).push({p,score});
  }
  const jours=repartis([...parJour.keys()].sort(),capacite);
  const resultat=[],vus=new Set();
  for(const j of jours)parJour.get(j).sort((a,b)=>b.score-a.score||a.p.rang-b.p.rang);
  while(resultat.length<capacite){
    const precedent=resultat.length;
    for(const jour of jours){
      const rang=parJour.get(jour);
      if(!rang.length)continue;
      const i=rang.findIndex(x=>!vus.has(x.p.rush));
      const [{p}]=rang.splice(Math.max(0,i),1);
      resultat.push(p);vus.add(p.rush);
      if(resultat.length===capacite)break;
    }
    if(precedent===resultat.length)break;
  }
  return resultat.sort((a,b)=>a.rang-b.rang);
}
function decouper(liste,duree){
  const n=Math.max(2,Math.min(40,Math.ceil(duree/4)));
  const retenus=composer(liste,n);
  let reste=duree;
  return retenus.map((p,i)=>{
    const part=reste/(retenus.length-i),longueur=Math.min(p.a-p.de,Math.max(1,part));
    const de=p.de+Math.max(0,(p.a-p.de-longueur)/2);
    reste-=longueur;
    return {id:p.id,de:Math.max(p.de,auMillieme(de)),a:Math.min(p.a,auMillieme(de+longueur))};
  });
}
function verifier(s,c){
  if(!/^[a-f0-9]{24}$/.test(c.id)||!Number.isFinite(c.duree)||!(c.duree>0))throw Error('Le repère a changé.');
  const f=fichierSource(s.source,c.rel),st=fs.statSync(f);
  if(empreinteVlog([c.rel,st.size,st.mtimeMs])!==c.id)throw Error('Un rush a changé. Actualise le dossier.');
  return f;
}

export async function chercherHistoires(s,a,{cache,espace,rediger,signal,progres=()=>{},relire=()=>{}}){
  const options=choix(a),filtres=filtreEpisodes(espace),index=extraitsDejaMontes(s);
  const clips=s.clips.filter(c=>jourValide(c.date?.jour)&&(!options.debut||c.date.jour>=options.debut)&&(!options.fin||c.date.jour<=options.fin));
  const passages=[],trouves=new Map();
  let absents=0,ecartes=0,decrits=0;
  for(const [k,c] of clips.entries()){
    if(k%24===0){progres(k,clips.length);await respirer();signal.throwIfAborted();relire();}
    let fichier;
    try{fichier=verifier(s,c);}catch{absents++;continue;}
    const occupes=options.inedits?[...(index.get(c.id)??[]),...(filtres.actif?filtres.utilises(fichier):[])]:[];
    const bruts=reperesJour(cache,[c]);
    if(bruts.some(p=>p.observation&&!/^(Métadonnées seules|Planche disponible)$/.test(p.observation)))decrits++;
    for(const brut of bruts){
      if(!Number.isFinite(brut.de)||brut.de<0||!Number.isFinite(brut.a))continue;
      const libres=inedits(brut.de,brut.a,occupes);
      if(!libres.length||libres.some(([u,v])=>u!==brut.de||v!==brut.a))ecartes++;
      for(const [de,a] of libres){
        if(a-de<.45)continue;
        // La lecture d’un extrait reste courte et ne donne jamais l'original à la fenêtre.
        for(let t=de;t<a-.44;t+=15){
          const fin=Math.min(t+15,a);
          const p={...brut,de:t,a:fin,id:empreinteVlog([c.id,t,fin]),jour:c.date.jour,rang:passages.length,
            incertain:c.date.source==='fichier'||c.date.sur==='ordinateur',observation:texteCourt(brut.observation,700),controle:texteCourt(brut.controle,400)};
          if(trouves.has(p.id))continue;
          passages.push(p);trouves.set(p.id,p);
        }
      }
    }
  }
  progres(clips.length,clips.length);
  const stats={rushs:clips.length,decrits,jours:joursDes(clips.map(c=>c.date)).length,passages:passages.length,absents,ecartes};
  const histoires=[],extraits=new Map();
  function proposer(titre,angle,plans,auteur,theme){
    const valides=plansVerifies(plans,passages);
    const jours=joursDes(valides.map(p=>trouves.get(p.id)));
    if(jours.length<2||!titre)return;
    const recit=filtres.recit(titre,angle);
    const retenus=valides.map(x=>{
      const p=trouves.get(x.id);extraits.set(p.id,p);
      return {id:p.id,jour:p.jour,nom:p.nom,heure:p.heure,incertain:p.incertain,de:x.de,a:x.a,min:p.de,max:p.a,
        observation:p.observation,controle:p.controle};
    });
    histoires.push({titre,angle,plans:retenus,auteur,theme,jours,deja:recit?.titre??null});
  }
  const ensembles=options.cibles.map(([id,titre,angle,cles])=>{
    const candidats=passages.map(p=>({p,score:indices(p,cles)})).filter(x=>x.score);
    proposer(titre,angle,decouper(candidats,options.duree),'Repérage local',id);
    return candidats;
  });
  const sujets=ensembles.flat();
  let avertissement='';
  if(options.avis&&passages.length&&stats.jours>=2){
    progres(clips.length,clips.length,'Lecture du carnet par l’IA');
    const scores=new Map(sujets.map(({p,score})=>[p.id,score]));
    const reperes=composer(passages.map(p=>({p,score:scores.get(p.id)||0})),s.ia==='local'?16:24);
    const theme=options.libre||axes.map(x=>x[1]).join(' · ');
    try{
      relire();
      const resultat=await rediger({cache,reperes,jour:'Plusieurs journées',espace,ia:s.ia,signal,verifier:relire,
        histoire:{theme,duree_s:options.duree},reponses:{},historique:s.idees.filter(i=>i.versions?.length).slice(-12).map(i=>({titre:i.titre}))});
      signal.throwIfAborted();relire();
      const avant=histoires.length;
      for(const i of resultat.idees){
        if(!i.plans.every(x=>reperes.some(p=>p.id===x.id)))continue;
        proposer(i.titre,i.angle,i.plans,resultat.auteur,'ia');
      }
      if(avant===histoires.length)avertissement='L’IA n’a pas proposé de récit vérifiable sur au moins deux dates.';
    }catch(e){if(signal.aborted)throw e;relire();avertissement='Lecture par l’IA indisponible. Les pistes locales restent consultables.';}
  }
  if(passages.length&&stats.jours>=2){
    const liste=passages.map(p=>({p,score:0}));
    proposer('Au fil des journées','Un point de départ chronologique à compléter et à réordonner selon ce que tu as vécu.',
      decouper(liste,options.duree),'Chronologie','chronologie');
  }
  if(!histoires.length)avertissement='Il faut des extraits disponibles sur au moins deux journées. Vérifie les dates, les fichiers et le filtre des inédits.';
  else if(options.libre&&!histoires.some(x=>x.theme!=='chronologie'))avertissement+=' Aucun rapprochement sur deux dates pour ce sujet. La chronologie reste disponible.';
  return {resultat:{histoires,stats,avertissement:avertissement.trim()},options,extraits};
}

function mettreEnIdee(s,x,a,espace){
  const histoire=x.resultat.histoires[a.numero],titre=texteCourt(a.titre,100),angle=texteCourt(a.angle,400);
  if(!histoire||!Number.isInteger(a.numero)||!titre||!angle)throw Error('Donne un titre et une intention à ton récit.');
  if(!Array.isArray(a.plans)||!a.plans.length||a.plans.length>40)throw Error('Choisis de 2 à 40 extraits.');
  const passages=a.plans.map(p=>x.extraits.get(p?.id));
  if(passages.some((r,i)=>!r||!Number.isFinite(a.plans[i].de)||!Number.isFinite(a.plans[i].a)))throw Error('Vérifie les bornes des extraits.');
  const plans=plansVerifies(a.plans,passages);
  if(plans.length!==a.plans.length||plans.some((p,i)=>p.de!==a.plans[i].de||p.a!==a.plans[i].a))throw Error('Un extrait est répété, trop court ou hors de ses bornes.');
  const jours=joursDes(passages);
  if(jours.length<2)throw Error('Garde au moins deux journées différentes.');
  const sources=preparerPlans(s,{plans});
  const filtre=filtreEpisodes(espace);
  if(x.options.inedits){
    const vus=extraitsDejaMontes(s);
    for(const [i,p] of plans.entries()){
      const anciens=[...(vus.get(p.rush)??[]),...(filtre.actif?filtre.utilises(sources[i].fichier):[])];
      if(anciens.some(q=>q.de<p.a&&q.a>p.de))throw Error('Un passage figure maintenant dans un autre épisode. Relance la recherche.');
    }
  }
  if(filtre.recit(titre,angle)&&a.reprise!==true)throw Error('Ce récit ressemble à un épisode mémorisé. Confirme la reprise ou change l’angle.');
  if(s.idees.some(i=>i.jours&&JSON.stringify(i.plans)===JSON.stringify(plans)&&i.etat!=='ecartee'))throw Error('Ce montage figure déjà dans les idées ou les vidéos du carnet.');
  return {titre,angle,plans,jour:jours[0],jours,theme:histoire.theme,auteur:histoire.auteur,id:cle().slice(0,20),
    etat:a.retenir===true?'retenue':'idee',versions:[],reponses_vues:empreinteVlog({})};
}

async function fabriquerExtrait(s,x,p,photo){
  const source=()=>preparerPlans(s,{plans:[p]})[0].fichier;
  const fichier=source(),signal=x.controle.signal;
  const f=path.join(x.dossier,p.id+(photo?'.jpg':'.mp4'));
  const m=await sonder(fichier);
  const cadre=photo?'scale=280:158:force_original_aspect_ratio=decrease:force_divisible_by=2':'scale=768:432:force_original_aspect_ratio=decrease:force_divisible_by=2';
  const filtre=[await filtreSdr(m),cadre,'setsar=1'].filter(Boolean).join(',');
  signal.throwIfAborted();source();
  const options=photo?['-frames:v','1','-q:v','4']:['-t',String(p.a-p.de),'-map','0:a:0?','-c:a','aac','-b:a','112k',
    '-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart'];
  try{
    await ffmpegDuCarnet(['-nostdin','-v','error','-ss',String(photo?(p.a+p.de)/2:p.de),'-i',fichier,'-map','0:v:0',
      '-vf',filtre,'-map_metadata','-1','-map_chapters','-1',...options,'-n',f],{signal});
    signal.throwIfAborted();source();
    if(!fs.lstatSync(f).isFile()||!fs.statSync(f).size)throw Error('Extrait illisible.');
    return f;
  }catch(e){fs.rmSync(f,{force:true});throw e;}
}

export function creerExplorations({obtenir,dossier,espace,rediger,sauver,travaille,erreur}){
  const recherches=new Map();
  function liberer(x){
    if(!x||!recherches.delete(x.cle))return;
    clearTimeout(x.delai);x.controle.abort();
    Promise.allSettled([...x.fichiers.values()]).then(()=>{if(x.dossier)return effacer(x.dossier);}).catch(()=>{});
  }
  const recharger=x=>{clearTimeout(x.delai);x.delai=setTimeout(()=>liberer(x),45*60000).unref();};
  function active(s,x){
    if(!x||x.s!==s||x.clips!==s.clips||x.controle.signal.aborted||x.ia!==s.ia||obtenir(s.id)!==s)
      throw Error('Les rushs, le carnet ou son réglage ont changé. Relance la recherche.');
    recharger(x);
  }
  function commande(id,a){
    const s=obtenir(id);
    if(a.action==='chercher'){
      if(travaille(id))throw Error('Attends la fin du travail en cours dans le carnet.');
      choix(a);
      for(const x of recherches.values())if(x.s===s)liberer(x);
      const x={cle:cle(),s,clips:s.clips,ia:s.ia,fichiers:new Map(),files:[Promise.resolve(),Promise.resolve()],
        controle:new AbortController(),progression:{faits:0,total:s.clips.length}};
      recherches.set(x.cle,x);recharger(x);
      chercherHistoires(s,a,{cache:dossier(s),espace:espace(s),rediger,signal:x.controle.signal,
        relire:()=>active(s,x),progres:(faits,total,texte)=>{x.progression={faits,total,texte};}})
        .then(r=>{active(s,x);Object.assign(x,r);})
        .catch(e=>{x.erreur=erreur(e);});
      return {cle:x.cle};
    }
    const x=recherches.get(a.cle);
    if(a.action==='fermer'){
      if(x?.s===s)liberer(x);
      return {ok:true};
    }
    active(s,x);
    if(x.erreur)throw Error(x.erreur);
    if(a.action==='suivre')return {progression:x.progression,resultat:x.resultat};
    if(a.action==='ajouter'&&x.resultat){
      if(travaille(id))throw Error('Le carnet travaille. Réessaie dans un instant.');
      const idee=mettreEnIdee(s,x,a,espace(s));
      s.idees.unshift(idee);
      try{sauver(s);}catch(e){s.idees.shift();throw e;}
      return {idee:idee.id,etat:idee.etat};
    }
    throw Error('Cette recherche n’est pas disponible.');
  }
  async function extrait(id,cle,idPlan,photo){
    const s=obtenir(id),x=recherches.get(cle);
    active(s,x);
    const p=x.extraits?.get(idPlan);
    if(!p)throw Error('Extrait indisponible.');
    preparerPlans(s,{plans:[p]});
    x.dossier??=fs.mkdtempSync(path.join(os.tmpdir(),'derush-histoires-'));
    const k=idPlan+':'+photo;
    if(!x.fichiers.has(k)){
      const rang=x.fichiers.size%2;
      const t=x.files[rang].then(()=>{active(s,x);return fabriquerExtrait(s,x,p,photo);});
      x.files[rang]=t.catch(()=>x.fichiers.delete(k));
      x.fichiers.set(k,t);
    }
    const f=await x.fichiers.get(k);
    active(s,x);
    if(!fs.lstatSync(f).isFile())throw Error('Le fichier de lecture a changé.');
    return f;
  }
  return {commande,extrait,fermer(){for(const x of recherches.values())liberer(x);},
    occupe:id=>[...recherches.values()].some(x=>(!id||x.s.id===id)&&!x.resultat&&!x.erreur)};
}
