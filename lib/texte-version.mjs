// Les identifiants, les types et les temps proviennent toujours du film source.
// Une traduction ne peut changer ni l'ordre, ni les bornes, ni un nom de fichier.
import {sequence,motsEntre,vitesseDe} from './commun.mjs';
import {repereDePiste} from './chapitres.mjs';
import {sousTitres} from './pack.mjs';
import {texteALire} from './voix-off.mjs';
import {avisRealisation,phrase,liste} from './avis-realisation.mjs';
import {motsDuMedia,empreinte,signatureMontage} from './cahier-realisation.mjs';
import {pistePropre,repliquesCorrigees,motsPourSousTitres,sousTitrerPlan,uneVoixALaFois} from '../public/pistes-texte.js';
import {CATALOGUE,reglagesDe} from '../public/moteur.js';

export const languesVersion={
  en:'Anglais',ja:'Japonais',es:'Espagnol',fr:'Français',de:'Allemand',it:'Italien',pt:'Portugais',
  'pt-BR':'Portugais du Brésil','en-US':'Anglais américain','en-GB':'Anglais britannique','fr-CA':'Français du Canada',
  'es-MX':'Espagnol du Mexique',ar:'Arabe',ko:'Coréen',zh:'Chinois simplifié','zh-TW':'Chinois traditionnel',
  nl:'Néerlandais',pl:'Polonais',tr:'Turc',ru:'Russe',uk:'Ukrainien',hi:'Hindi',id:'Indonésien',
  sv:'Suédois',vi:'Vietnamien',th:'Thaï',el:'Grec',ro:'Roumain',sw:'Swahili',
};
export function languePropre(l){
  if(typeof l!=='string'||!Object.hasOwn(languesVersion,l))throw Error('Choisis la langue de la version.');
  return l;
}
const temps=t=>Math.round(t*1000)/1000;

function parolesMontage(P,seq,voixSeules){
  const mots=[],voix=new Set(),memo=new Map();
  function ajouter(it,debut,fin){
    const m=P.media(it.media);
    if(!m||!sousTitrerPlan(it,m))return;
    if(!memo.has(m.id))memo.set(m.id,motsDuMedia(P,m.id));
    const vers=t=>temps(debut+(t-it.entree)/vitesseDe(it));
    const lus=motsEntre(memo.get(m.id),it.entree,it.sortie).map(w=>({t:w.t,plan:it.id,
      debut:Math.max(debut,vers(w.d)),fin:Math.min(fin,vers(w.f)),evenement:!!w.ev}));
    mots.push(...motsPourSousTitres(lus));
  }
  if(!voixSeules)for(const {it,debut,fin} of seq.segs)if(it.type==='plan')ajouter(it,debut,fin);
  for(const s of P.d.superpositions){
    if(s.voix_off)voix.add(s.id);
    if(!voixSeules||s.voix_off)ajouter(s,s.debut,Math.min(seq.duree,s.debut+s.sortie-s.entree));
  }
  const phrases=sousTitres(uneVoixALaFois(mots.sort((a,b)=>a.debut-b.debut),voix));
  return phrases.map(({debut,fin,texte})=>({debut:temps(Math.max(0,debut)),fin:temps(Math.min(fin,seq.duree)),texte}))
    .filter(x=>x.fin>x.debut&&x.texte.trim());
}

export function textesDuFilm(P){
  const d=P.d,seq=sequence(d),piste=d.textes_par_sequence?.[d.sequence],alertes=[];
  const langue=piste?.active||d.langue||'auto';
  const lignes=[],moments=texteALire(P)?.moments??[];
  const nom=d.sequences.find(s=>s.id===d.sequence)?.nom||'Ma vidéo';
  const ajouter=(id,type,texte,debut,fin,limite,plus={})=>{
    const original=phrase(texte,limite);
    if(original)lignes.push({id,type,original,debut,fin,limite,...plus});
  };
  ajouter('nom','nom',nom,0,seq.duree,80);
  if(!seq.duree)alertes.push('Place des plans dans la timeline pour préparer une copie.');
  if(d.montage.some(it=>it.sequence_liee))alertes.push('Les titres à l’intérieur des chapitres liés restent ceux du chapitre. Adapte aussi les chapitres concernés.');
  if(d.indications.some(i=>i.modele==='animation')||d.montage.some(i=>i.sans_sous_titres))
    alertes.push('Relis les animations et les textes déjà présents dans les pixels. Ils restent dans leur langue d’origine.');
  for(const [k,i] of d.indications.entries()){
    if(!Object.hasOwn(CATALOGUE,i.modele)||CATALOGUE[i.modele].categorie!=='titre')continue;
    const r=reglagesDe(i.modele,i.reglages??{});
    for(const [champ,def] of Object.entries(CATALOGUE[i.modele].reglages)){
      if(def.type==='texte')ajouter('t'+k+'-'+champ,'titre',r[champ],i.debut,i.fin,200,{indice:k,champ,libelle:def.nom});
    }
    if(i.modele==='itineraire')for(const [n,p] of liste(r.trace?.points).entries())
      ajouter('c'+k+'-'+n,'lieu',p.nom,i.debut,i.fin,45,{indice:k,etape:n});
  }
  let sous=[];
  if(piste?.active){
    sous=pistePropre(repliquesCorrigees(piste),seq.duree);
    const repere=piste.reperes?.[langue];
    if(repere&&repereDePiste(d,sous)!==repere)alertes.push('Les coupes ont changé depuis les sous-titres. Vérifie leurs temps avant traduction.');
  }
  if(!sous.length)sous=parolesMontage(P,seq,false);
  const anterieures=d.superpositions.filter(x=>x.voix_off&&x.son?.actif!==false).length;
  const texteVoix=moments.length?moments:anterieures?parolesMontage(P,seq,true):[];
  let precedent=0;
  const voix=[];
  for(const v of texteVoix){
    if(!Number.isFinite(v.debut)||!Number.isFinite(v.fin)||v.debut<precedent-.001||v.fin<=v.debut||v.fin>seq.duree+.03){
      alertes.push('Certaines phrases du prompteur se chevauchent ou dépassent le film. Recale-les pour doubler cette narration.');
      voix.length=0;break;
    }
    const debut=Math.max(precedent,v.debut),fin=Math.min(v.fin,seq.duree);
    if(fin<=debut){voix.length=0;break;}
    voix.push({debut,fin,texte:v.texte});precedent=fin;
  }
  if(anterieures&&!voix.length)alertes.push('La voix posée n’a pas de texte calé utilisable. Relis le prompteur ou double la piste de sous-titres.');
  const memes=voix.length&&(!sous.length||sous.length===voix.length&&sous.every((x,k)=>x.texte===voix[k].texte&&Math.abs(x.debut-voix[k].debut)<.03&&Math.abs(x.fin-voix[k].fin)<.03));
  if(!sous.length&&voix.length)sous=voix;
  for(const [k,x] of sous.entries())ajouter('s'+k,'sous-titre',x.texte,x.debut,x.fin,1200,{narration:!!memes});
  if(!memes)for(const [k,v] of voix.entries())ajouter('v'+k,'voix',v.texte,v.debut,v.fin,1500,{narration:true});
  if(!sous.length)alertes.push('Aucune parole calée. Tu peux traduire les titres ou compléter la transcription et le prompteur.');
  const signature=empreinte([signatureMontage(P),d.sequence,langue,lignes,piste?.glossaire,d.style?.sous_titres]);
  return {signature,nom,langue,duree:seq.duree,sous:sous.length,voix:voix.length,anterieures,alertes,lignes};
}

export function consignesVersion(a){
  return {public:phrase(a.public,500),glossaire:phrase(a.glossaire,1800),locale:a.locale===true};
}
function avertissements(l,texte,langue){
  const risques=[];
  const chiffres=s=>(s.match(/\d+/g)??[]).join(' ');
  if(chiffres(l.original)!==chiffres(texte))risques.push('Chiffres à vérifier');
  if(['sous-titre','voix'].includes(l.type)){
    const cjk=/^(ja|zh|ko)/.test(langue);
    const n=[...texte.replace(/\s/g,'')].length;
    if(n>(l.fin-l.debut)*(cjk?7:17)+3)risques.push('Lecture rapide');
    if(l.type==='sous-titre'&&n>(cjk?34:84))risques.push('Sous-titre long');
  }
  return risques;
}
export function verifierTraductions(lignes,reponses,langue,{brouillon=false}={}){
  const donnees=liste(reponses);
  const correspondance=new Map(donnees.map(x=>[x?.id,x]));
  if(correspondance.size!==lignes.length||donnees.length!==lignes.length)throw Error('Il manque des lignes ou certaines sont en double. Relis la traduction.');
  return lignes.map(l=>{
    const reponse=correspondance.get(l.id);
    const texte=phrase(reponse?.texte,l.limite+1);
    if(!reponse||(!texte&&!brouillon)||texte.length>l.limite)
      throw Error('Vérifie « '+l.original.slice(0,55)+' ». Le texte doit tenir en '+l.limite+' caractères.');
    return {id:l.id,texte,explication:phrase(reponse.explication,360),alertes:avertissements(l,texte,langue)};
  });
}
export async function traduireVersion(source,langue,a,prog,signal,consulter=avisRealisation){
  const consignes=consignesVersion(a),sortie=[];
  const lot=30;
  for(let k=0;k<source.lignes.length;k+=lot){
    signal.throwIfAborted();
    const lignes=source.lignes.slice(k,k+lot);
    const donnees={langue_source:source.langue,langue_cible:languesVersion[langue],code:langue,...consignes,
      continuite:sortie.slice(-3).map(x=>x.texte),lignes:lignes.map(({id,type,original,debut,fin,limite,narration})=>({id,type,original,duree_s:temps(fin-debut),limite,narration}))};
    const r=await consulter({donnees,signal,question:[
      'Traduis chaque ligne dans la langue cible indiquée et le registre adapté au public. Conserve les identifiants, les faits, les noms et les nombres. Le glossaire précise les termes. Ne complète aucun fait.',
      'Un sous-titre doit se lire dans sa durée. Garde des phrases prononçables dans le temps de narration. Les titres doivent rester courts.',
      consignes.locale?'Adapte les expressions et références culturelles qui le nécessitent. Explique chaque choix en français dans explication, avec une formulation littérale si le sens est délicat.':'Reste fidèle à la formulation. Signale en français les expressions ambiguës dans explication.',
      'La continuité sert de contexte. Rends seulement les lignes demandées avec un texte non vide, dans leur limite de caractères. Format {"lignes":[{"id":"…","texte":"…","explication":""}]}.'
    ].join(' '),valider:r=>verifierTraductions(lignes,r?.lignes,langue)});
    sortie.push(...r);prog(sortie.length/source.lignes.length);
  }
  return sortie;
}
