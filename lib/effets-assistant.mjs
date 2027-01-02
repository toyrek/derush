// Le repérage se fait chez la personne. Jamais de réseau ou de devis pour analyser un brief.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {lireJson,FFMPEG} from './outils.mjs';
import {trouver} from './plateforme.mjs';
import {sequence} from './commun.mjs';
import {etatHyperframes} from './hyperframes.mjs';
import {etatVisionPC,etatMoteurs,etatBlender} from './moteurs.mjs';
import {etatRelief} from './relief.mjs';
import {etatEffaceur} from './effaceur.mjs';
import {etatMoteurPixels} from './moteurs-pixels.mjs';
import {installations,moteur} from './higgsfield-acces.mjs';
import {modeles,dureeEnvoi,exiger} from './higgsfield-reglages.mjs';
import {consulterPlafonds,clePlanEffet,deviseEffet} from './effets-budget.mjs';
import {intentionsEffets,besoins,contraintesEffets,preparatifsEffet} from './effets-intentions.mjs';
import {verificationEffets} from './effets-suivi.mjs';
import {effetsLocaux} from './effets-filtres.mjs';
import {etatSam} from './effets-sam.mjs';
import {stylesEffets} from './effets-catalogue.mjs';

const liste=x=>Array.isArray(x)?x:[];
const texte=x=>typeof x==='string'?x.slice(0,6000):'';
const estMedia=x=>typeof x==='string'&&/^M\d+$/.test(x);
const arrondir=x=>Math.round(x*1e6)/1e6;
const accesConnus=['api','cli','studio'];
const modes=['zone','plan','clip','photo'];
function cartesDuProjet(P) {
  if(!P?.cache||!/^V\d+$/.test(P.d.sequence))return [];
  try {
    const f=path.join(P.cache,'atelier-editorial.json');
    const s=fs.lstatSync(f,{throwIfNoEntry:false});
    if(!s?.isFile()||s.nlink!==1||s.size>16*1024**2)return [];
    return liste(lireJson(f)?.storyboards?.[P.d.sequence]).slice(0,250);
  } catch{return [];}
}
function passage(P,c) {
  const medias=liste(P?.d.medias),m=estMedia(c.media)&&medias.find(m=>m.id===c.media&&m.type==='video');
  if(m&&Number.isFinite(c.de)&&c.de>=0&&Number.isFinite(c.a)&&c.a>c.de&&c.a<=m.duree+.001)
    return {media:c.media,debut:c.de,secondes:arrondir(c.a-c.de)};
  if(c.manque===true&&Number.isFinite(c.a)&&c.a>0&&c.a<=3600)return {manque:true,secondes:c.a};
  return {};
}
function protections(P,source,segments) {
  const d=P?.d;
  if(!source.media||!liste(d?.protections).length||!d.sortie?.fps)return [];
  try{
    const cibles=segments().filter(({it})=>it?.type==='plan'&&it.media===source.media&&
      it.entree<source.debut+source.secondes&&it.sortie>source.debut);
    return [...new Set(d.protections.filter(p=>p?.sequence===d.sequence&&['montage','superpositions','indications'].includes(p.piste)&&
      cibles.some(s=>p.debut<s.fin&&p.fin>s.debut)).map(p=>p.piste))];
  } catch{return ['a_verifier'];}
}
function notesDuBrief(P) {
  const b=P?.d.brief;
  return [b?.objectif,b?.consignes,b?.style,b?.ton].map(texte).filter(Boolean).join('\n');
}
// « À éviter » ne décrit jamais un travail à entreprendre. Une interdiction peut
// exister sans aucun mot de la liste des effets, ou sur une autre carte du même rush.
export function reglesEffets(P,demande='',cible={}) {
  const interdit=texte(P?.d.brief?.a_eviter);
  const limites=[notesDuBrief(P),texte(demande)];
  const ajouter=x=>{if(x)limites.push(x);};
  if(interdit)for(const partie of interdit.split(/[,;\n.]/))ajouter('Sans '+partie.trim()+' · ne pas '+partie.trim());
  if(estMedia(cible.media)) {
    const debut=cible.debut??0,fin=debut+cible.secondes;
    for(const c of cartesDuProjet(P))if(c?.media===cible.media&&c.de<fin&&c.a>debut)ajouter(texte(c.texte));
    for(const c of liste(P?.d.montage).slice(0,500))if(c?.media===cible.media&&c.entree<fin&&c.sortie>debut)
      ajouter([texte(c.consigne),texte(c.titre),texte(c.notes)].join(' '));
  }
  const regles=limites.map(contraintesEffets);
  return {sans_envoi:regles.some(x=>x.sans_envoi),proteger:regles.some(x=>x.proteger)};
}
export function repererEffets(P,demande='',cible={}) {
  const notes=notesDuBrief(P);
  const contraintes=reglesEffets(P,demande);
  const resultats=[],vus=new Set();
  let segments;
  function ajouter(description,origine,source={},n=null) {
    if(!description||resultats.length>=100)return;
    const demandes=intentionsEffets(description);
    if(!demandes.length)return;
    const regles=origine==='Demande'?reglesEffets(P,description,source):contraintesEffets(description);
    const pistes=protections(P,source,()=>segments??=sequence(P.d).segs);
    for(const besoin of demandes) {
      const repere=[besoin,source.media??'',source.debut??'',source.secondes??'',n??''].join('/');
      if(resultats.length>=100||vus.has(repere))continue;
      vus.add(repere);
      resultats.push({besoin,origine,...preparatifsEffet(besoin,description,notes),...(n?{numero:n}:{}),...source,protections:pistes,
        proteger:contraintes.proteger||regles.proteger,sans_envoi:contraintes.sans_envoi||regles.sans_envoi});
    }
  }
  ajouter(texte(demande),'Demande',passage(P,{media:cible.media,de:cible.debut??0,a:(cible.debut??0)+cible.secondes}));
  for(const [i,c] of cartesDuProjet(P).entries())if(c)ajouter(texte(c.texte),'Storyboard',passage(P,c),i+1);
  ajouter(notes,'Brief');
  for(const [i,c] of liste(P?.d.montage).slice(0,500).entries())if(c) {
    const source=passage(P,{media:c.media,de:c.entree,a:c.sortie});
    ajouter([texte(c.consigne),texte(c.titre),texte(c.notes)].join(' '),'Montage',source,i+1);
  }
  return resultats;
}
// L’interface lit le signal avec l’état ordinaire des médias. Pas de sondage distant.
const signaux=new WeakMap();
export function actualiserSignalEffets(P) {signaux.delete(P);}
export function signalEffets(P) {
  if(!P)return null;
  try {
    const avant=signaux.get(P),video=P.d.sequence,espace=P.d.espace;
    if(avant&&avant.video===video&&avant.espace===espace&&Date.now()-avant.date<4500)return avant.valeur;
    const plans=repererEffets(P).filter(x=>x.origine!=='Montage'||!['ambiance','detail','mouvement'].includes(x.besoin));
    const cle=createHash('sha256').update(JSON.stringify([P.racine,video,espace,plans])).digest('hex').slice(0,20);
    const b=plans.length?consulterPlafonds(moteur(),P)():null;
    const valeur=b&&b.suggestions!==false?{cle,nombre:plans.length,local:b.mode==='local'}:null;
    signaux.set(P,{date:Date.now(),video,espace,valeur});
    return valeur;
  }catch{return null;}
}
export function prisesEffets(P) {
  const vues=new Set();
  return repererEffets(P).filter(x=>!vues.has(x.besoin)&&vues.add(x.besoin))
    .map(x=>({texte:besoins[x.besoin].tournage,origine:'Effet · '+besoins[x.besoin].titre}));
}
function chemins(inst) {
  return Object.fromEntries(accesConnus.map(k=>{
    const v=verificationEffets(k);
    const catalogue=v?.modeles?.filter(x=>x&&typeof x.id==='string');
    return [k,{installe:!!inst[k],verification:!inst[k]?'absent':!v?'a_verifier':v.ok?'verifie':'indisponible',
      unite:deviseEffet(k),...(catalogue?{catalogue:modeles.filter(m=>catalogue.some(l=>l.id===m.cli&&l.workflow===!!m.workflow)).map(m=>m.id),nombre:catalogue.length}:{})}];
  }));
}
export function repertoireEffets() {
  const v=verificationEffets('cli');
  if(!v?.modeles)return null;
  return {date:v.date,entrees:v.modeles.map(({id,nom,type,workflow})=>{
    const ref=modeles.find(m=>m.cli===id&&!!m.workflow===workflow);
    return {id,nom,type,workflow,commande:ref?.id??null};
  })};
}
let memoire=null;
async function moteursLocaux() {
  const [vision,lama,blender]=await Promise.all([etatMoteurs().catch(()=>({})),etatEffaceur().catch(()=>({})),etatBlender().catch(()=>({}))]);
  const v=etatVisionPC(),relief=etatRelief();
  const ffmpeg=path.isAbsolute(FFMPEG)?fs.existsSync(FFMPEG):!!trouver(FFMPEG);
  return {ffmpeg,blender:!!blender.ok,hyperframes:!!etatHyperframes().ok,detourage:!!vision.detourage?.ok,personne:vision.detourage?.ok?vision.detourage.nom:null,
    suivi:!!v.pret,lama:!!lama?.ok,relief:!!relief.ok,rife:etatMoteurPixels('rife').ok,agrandissement:etatMoteurPixels('realesrgan').ok};
}
export async function inventaireEffets(inst=installations(),detail=false) {
  if(!memoire||Date.now()-memoire.date>10000)memoire={date:Date.now(),donnees:moteursLocaux()};
  const local={...await memoire.donnees,sam:etatSam()};
  const acces=chemins(inst);
  return {local,acces,effets:effetsLocaux.map(f=>detail?f:{id:f.id,nom:f.nom}),
    ...(detail?{modeles:modeles.map(m=>({id:m.id,nom:m.nom,acces:m.acces,aide:m.aide,
      operations:modes.filter(k=>m[k]),definitions:Object.fromEntries(modes.filter(k=>m[k]).map(k=>[k,Object.keys(m[k])])),photos:[m.minPhotos??0,m.maxPhotos??8],
      ...(Object.hasOwn(stylesEffets,m.id)?{styles:stylesEffets[m.id].map(({id,nom})=>({id,nom}))}:{})}))}:{}),
    autres:[{noms:['Runway','Luma'],acces:'Échange par fichier',operations:['copie','retour'],frais:'Dépenses hors Dérush, jamais déclenchées ici.'}],
    verification:'Installé ne garantit ni connexion ni solde. Une vérification dans VFX vaut dix minutes. Aucun test payant.'};
}
export function estimerEffet(m,mode,qualite,secondes,acces) {
  const duree=mode==='photo'?null:dureeEnvoi(Math.min(acces==='studio'?30:10,secondes),acces);
  const tarif=m[mode]?.[qualite];
  let prix=null;
  if(acces==='api'&&Number.isFinite(tarif))prix=arrondir(tarif*duree);
  if(acces==='studio'&&m.mcp){
    const baremes={videoshop_relight:[3,7,16],videoshop_camera_move:[3,7,16],videoshop_edit:[3.5,7.5,20],videoshop_genjutsu:[2,7,12]};
    const n=baremes[m.mcp]?.[['480p','720p','1080p'].indexOf(qualite)];
    if(n&&m.id!=='lumiere-photo')prix=arrondir(n*duree);
  }
  if(acces==='cli'){
    if(m.id==='fond-lite'&&qualite==='1k')prix=1;
    if(m.id==='fond-photo')prix=({'1k':2,'2k':2,'4k':4})[qualite]??null;
    if(duree===5&&mode==='plan'){
      const tarifs={flash:{'720p':7.5,'1080p':15},seedance26:{'720p':35,'1080p':80},magi25:{'1080p':12.5},
        wan:{'720p':10},muse:{'720p':5},cinema:{'720p':35}};
      prix=tarifs[m.id]?.[qualite]??null;
    }
    if(duree===5&&mode==='clip'&&qualite==='720p')prix=m.id==='reframe'?26.25:m.id==='dessin'?26:null;
  }
  return {indicatif:true,unite:deviseEffet(acces),prix,duree_envoi:duree};
}

function option(x,id,haut,acces,etat) {
  const m=modeles.find(v=>v.id===id);
  if(!m)return null;
  const mode=m.photo?'photo':x.besoin==='plan'&&m.plan?'plan':m.zone?'zone':m.clip?'clip':'plan';
  const possibles=Object.keys(m[mode]);
  const qualite=(haut?['1080p','4k','pro','60','720p']:['720p','1k','std','50','480p']).find(k=>possibles.includes(k))??possibles[0];
  const choix=m.acces.map(k=>{
    const v=acces[k],b=etat[deviseEffet(k)];
    const estimation=estimerEffet(m,mode,qualite,x.secondes??5,k);
    const montant=estimation.prix==null?null:arrondir(estimation.prix*(x.essais??1));
    const bloque=b.reste===0||b.reste_plan===0||b.par_plan===0||(montant!=null&&
      ((b.reste!=null&&montant>b.reste)||(b.reste_plan!=null&&montant>b.reste_plan)||(b.par_plan!=null&&montant>b.par_plan)));
    const motif=bloque?'Plafond insuffisant':!v.installe?'Accès à configurer':v.catalogue&&!v.catalogue.includes(id)?
      'Absent du catalogue consulté':v.verification==='indisponible'?'Vérification en échec':null;
    return {acces:k,...estimation,estimation_totale:montant,reste_plan:b.reste_plan??b.par_plan,verification:v.verification,motif};
  });
  const principal=choix.find(v=>!v.motif&&v.verification==='verifie')??choix.find(v=>!v.motif)??choix.find(v=>v.verification!=='absent')??choix[0];
  return {modele:m.id,nom:m.nom,mode,qualite,...principal,autres:choix.filter(v=>v!==principal),references:m.minPhotos??0,
    envoi:[...(m.sansTexte?[]:['description']),...(mode==='zone'?['zone muette cadrée']:mode==='clip'?['cadre entier muet']:[]),...(m.minPhotos?['photos de référence']:[])],
    ...(Object.hasOwn(stylesEffets,m.id)?{style:stylesEffets[m.id][0].id}:{}),
    ...(mode==='clip'?{attention:'Cadre entier. Les personnes et les objets visibles peuvent être modifiés.'}:{}),
    ...(mode==='photo'?{attention:'Créer seulement le fond vide, puis intégrer le sujet localement.'}:{})};
}
export function conseillerEffet(x,inventaire,budget) {
  const b=besoins[x.besoin],local=b.local;
  const localPret=!!(local&&inventaire.local.ffmpeg);
  const parametres={...x.parametres};
  if(local==='effacer')parametres.style=inventaire.local.lama?'lama':'voisins';
  if(parametres.objet==='isoler')parametres.objet=inventaire.local.sam?.pret?'sam':'forme';
  if(parametres.suivi&&!inventaire.local.suivi)delete parametres.suivi;
  if(local==='decor')parametres.personne=!!inventaire.local.detourage;
  if(local==='decor'&&!parametres.personne&&!parametres.objet)parametres.objet='forme';
  const protege=x.proteger&&['angle','mouvement','detourage','vert','recadrer','fluidite','detail','scintillement'].includes(x.besoin);
  const localSeul=x.sans_envoi||budget.mode==='local'||protege;
  const economie=localSeul?null:option(x,b.economie,false,inventaire.acces,budget);
  const qualite=localSeul?null:option(x,b.qualite,true,inventaire.acces,budget);
  const pertinent=budget.mode==='maximum'?qualite:economie;
  const priorite=localSeul||!pertinent||pertinent.motif?'local':
    budget.mode==='maximum'||!localPret||['objet','plan','angle'].includes(x.besoin)?'proposition':'local';
  const alerte=x.protections?.length?'Passage protégé sur la timeline. Travaille sur une copie et vérifie les protections avant la pose.':protege?'La contrainte de fidélité impose une prise réelle ou un traitement local.':
    x.sans_envoi?'Aucun transfert demandé.':budget.mode==='local'?'Mode local uniquement.':
    x.proteger?'Préserver les originaux. Exclure les personnes et les objets à garder de toute zone envoyée.':
    x.besoin==='plaque'?'La plaque doit rester cachée sur chaque image.':null;
  return {...x,parametres,titre:b.titre,local,local_pret:localPret,solution:local==='decor'&&!inventaire.local.detourage?'Contour manuel pour un objet fixe. Active le détourage si une personne bouge.':b.solution,priorite,alerte,
    economie,qualite,pourquoi:b.pourquoi,controle:b.controle,tournage:b.tournage,
    ...(x.secondes>10&&[economie,qualite].some(o=>o&&o.mode!=='photo'&&x.secondes>(o.acces==='studio'?30:10))?{decouper:'Estimation partielle pour les options vidéo limitées à 10 s ou 30 s dans Editing Room. Découper avant le devis.'}:{})};
}
export async function preparerEffets(P,a={},options={}) {
  const essais=a.essais??1;
  exiger(Number.isInteger(essais)&&essais>0&&essais<=10,'Simule de 1 à 10 essais, sans lancer de génération.');
  const reperes=repererEffets(P,a.intention,a).map((x,i)=>({...x,repere:i+1,essais}));
  const inventaire=await inventaireEffets(options.installations??installations());
  const lire=consulterPlafonds(options.racine??moteur(),P),budget=lire(),plafonds=new Map();
  const effets=reperes.map(x=>{
    const creation=x.besoin==='decor'||x.besoin==='plan';
    const plan=clePlanEffet(P,creation?{mode:'plan'}:x);
    if(!plafonds.has(plan))plafonds.set(plan,{releve:lire(plan),groupe:plafonds.size+1});
    const {releve,groupe}=plafonds.get(plan);
    return conseillerEffet({...x,groupe},inventaire,releve);
  });
  const comparer=cle=>{
    const couts={usd:0,credits:0,sur_devis:0,indisponibles:0,partiels:0},groupes=new Map(),trop=new Set();
    for(const x of effets) {
      const o=x[cle];
      if(!o)continue;
      if(x.decouper)couts.partiels++;
      if(o.motif)couts.indisponibles++;
      if(o.prix==null)couts.sur_devis+=essais;
      else {
        couts[o.unite]=arrondir(couts[o.unite]+o.estimation_totale);
        const p=x.groupe+'/'+o.unite,cumul=arrondir((groupes.get(p)??0)+o.estimation_totale);
        groupes.set(p,cumul);
        if(o.reste_plan!=null&&cumul>o.reste_plan)trop.add(x.groupe);
      }
    }
    const depassement=['usd','credits'].filter(k=>budget[k].reste!==null&&couts[k]>budget[k].reste);
    return {...couts,depassement,groupes_en_depassement:[...trop]};
  };
  return {budget,inventaire,effets,essais,comparaison:{economie:comparer('economie'),qualite:comparer('qualite')},
    indications:'Simulation de '+essais+' essai'+(essais>1?'s':'')+' par option, cinq secondes par défaut. Les devis inconnus restent à part. Les deux colonnes sont des alternatives. Aucune conversion entre dollars et crédits.',
    autorisation:budget.erreur??(budget.mode==='local'||reglesEffets(P,a.intention,a).sans_envoi?'Travail local uniquement. Aucun transfert vers un service vidéo.':
      'Présenter le gain, les risques, le coût et la solution locale. Demander l’accord dans VFX pour le transfert, puis pour le devis. Ne jamais valider à la place de la personne.')};
}
export async function repereMonteur(P,texte) {
  if(!repererEffets(P,texte).length)return '';
  try {
    const {effets,budget,inventaire}=await preparerEffets(P,{intention:texte});
    if(budget.suggestions===false&&!intentionsEffets(texte).length)return '';
    const etat=k=>budget[k].reste===null?'au devis':budget[k].reste;
    return ['Effets en mode '+budget.mode+'. Solde des plafonds du projet en dollars '+etat('usd')+', en crédits '+etat('credits')+'.',
      'Accès Higgsfield '+Object.entries(inventaire.acces).map(([k,v])=>k+' '+v.verification).join(', ')+'.',
      ...effets.slice(0,8).map(x=>{
        const modele=budget.mode==='maximum'?x.qualite:x.economie;
        return [x.titre+(x.media?' sur '+x.media+' à '+x.debut+' s':'')+'.',x.solution,x.alerte,
          modele?'Option '+modele.nom+' ('+(modele.motif??(modele.prix==null?'devis requis':'environ '+modele.prix+' '+modele.unite))+').':'',x.controle].filter(Boolean).join(' ');
      })].join(' ');
  } catch{return 'Vérification du budget impossible. Reste en local, sans transfert.';}
}
