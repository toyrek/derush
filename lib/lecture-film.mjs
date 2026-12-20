// Les deux analyses portent sur les MP4 des livraisons. Une timeline ou un texte
// déclaré par le monteur ne prouve ni les paroles, ni ce qu'on voit à l'écran.
import path from 'node:path';
import {fichierLivre} from './livraison.mjs';
import {FFMPEG, lancer} from './outils.mjs';
import {dureeVisee} from './pack.mjs';
import {mesurerVideo, sonderVideo} from './publication.mjs';

export function verifierFilm(P, choix) {
  if(!choix?.revision || fichierLivre(P,choix.nom)!==choix.revision)throw Error('Cette version a changé. Choisis à nouveau la livraison.');
  return path.join(P.racine,'vidéos',choix.nom);
}

const arrondi=n=>Math.round(n*1000)/1000;
const taille=64*36*3;
async function echantillons(f,info,ips) {
  // Budget mémoire indépendant de la durée. L'analyse conserve les petites images
  // et huit mesures du son par instant, jamais la piste audio complète.
  const images=[],sons=[];
  async function lire(args,n,traiter){
    let reste=Buffer.alloc(0);
    await lancer(FFMPEG,['-nostdin','-v','error','-i',f,...args,'pipe:1'],{surStdout:d=>{
      const bloc=reste.length?Buffer.concat([reste,d]):d;
      let i=0;
      for(;i+n<=bloc.length;i+=n) traiter(bloc.subarray(i,i+n));
      reste=Buffer.from(bloc.subarray(i));
    },silenceMax:120000});
  }
  await lire(['-an','-vf','fps='+ips+',scale=64:36:flags=area','-pix_fmt','rgb24','-f','rawvideo'],taille,
    d=>{if(images.length<10000)images.push(Buffer.from(d));});
  if(!images.length || images.length>=10000)throw Error('Le film est trop court ou sa durée est incorrecte.');
  if(info.son) {
    const n=Math.round(8000/ips);
    await lire(['-vn','-map','0:a:0','-ac','1','-ar','8000','-f','s16le'],2*n,d=>{
      if(sons.length>=images.length)return;
      const valeurs=[];
      for(let j=0;j<4;j++) {
        let niveau=0, pente=0;
        const de=Math.floor(n*j/4), a=Math.floor(n*(j+1)/4);
        for(let i=de;i<a;i++){
          const x=d.readInt16LE(2*i);
          niveau+=x*x;
          if(i>de)pente+=(x-d.readInt16LE(2*i-2))**2;
        }
        valeurs.push(10*Math.log10(1+niveau/(a-de)),10*Math.log10(1+pente/(a-de)));
      }
      sons.push(valeurs);
    });
  }
  return images.map((image,i)=>({image,son:sons[i]??null}));
}

function ecart(a,b) {
  if(!a||!b)return 3;
  let somme=0, forts=0;
  for(let i=0;i<taille;i+=3) {
    const d=Math.max(Math.abs(a.image[i]-b.image[i]),Math.abs(a.image[i+1]-b.image[i+1]),Math.abs(a.image[i+2]-b.image[i+2]));
    somme+=d;
    if(d>22) forts++;
    if(somme>taille*1.45 || forts>=10)break;
  }
  const image=somme>taille*1.45 || forts>=10;
  const son=a.son && b.son ? a.son.reduce((s,v,i)=>s+Math.abs(Math.max(15,v)-Math.max(15,b.son[i])),0)>16 : !!a.son!==!!b.son;
  return Number(image)+2*Number(son);
}

// Après une insertion, un même accord retrouvé sur plusieurs images recale les deux lecteurs.
// Les différences restent des repères indicatifs, en particulier après un réencodage.
export function repererEcarts(A,B,ips,da,db) {
  let i=0,j=0;
  const plages=[];
  const max=Math.min(120,Math.ceil(ips*8));
  function raccord(a,b) {
    if(a+2>=A.length||b+2>=B.length)return false;
    return !ecart(A[a],B[b])&&!ecart(A[a+1],B[b+1])&&!ecart(A[a+2],B[b+2]);
  }
  function ajouter(x,y,genre) {
    const derniere=plages.at(-1);
    if(derniere && Math.max(x-derniere.a,y-derniere.b)<=Math.max(1,Math.floor(ips*.3))) {
      derniere.a=i; derniere.b=j; derniere.genre|=genre;
    } else plages.push({x,y,a:i,b:j,genre});
  }
  while(i<A.length && j<B.length) {
    const genre=ecart(A[i],B[j]);
    if(!genre){i++;j++;continue;}
    const x=i,y=j;
    let saut=0;
    const decalage=(A.length-i)-(B.length-j);
    // À durée égale, une retouche sur fond fixe ressemble à une insertion.
    // Ne décale les lecteurs que si les images restantes justifient ce décalage.
    if(decalage && !raccord(i+1,j+1)){
      for(let k=Math.min(max,Math.abs(decalage));k>0;k--){
        if(decalage>0&&raccord(i+k,j)){saut=k;break;}
        if(decalage<0&&raccord(i,j+k)){saut=-k;break;}
      }
    }
    if(saut>0)i+=saut;
    else if(saut<0)j-=saut;
    else{i++;j++;}
    ajouter(x,y,genre);
  }
  if(i<A.length || j<B.length) {
    const x=i,y=j; i=A.length; j=B.length; ajouter(x,y,3);
  }
  const bornes=(de,a,d)=>[arrondi(Math.min(de/ips,d)),arrondi(Math.min(a/ips,d))];
  return plages.map(p=>({avant:bornes(p.x,p.a,da),apres:bornes(p.y,p.b,db),
    raison:p.x===p.a?'Ajout':p.y===p.b?'Retrait':['','Image','Son','Image et son'][p.genre]}));
}

export async function comparerFilms(P,{avant,apres},prog=()=>{}) {
  const fa=verifierFilm(P,avant),fb=verifierFilm(P,apres);
  if(fa===fb)throw Error('Choisis deux livraisons différentes.');
  const a=await sonderVideo(fa),b=await sonderVideo(fb);
  const ips=Math.min(12,1/Math.max(1/12,Math.ceil(Math.max(a.duree,b.duree)/9000*1000)/1000));
  const cadence=8000/Math.ceil(8000/ips);
  const A=await echantillons(fa,a,cadence); prog(.45);
  const B=await echantillons(fb,b,cadence); prog(.9);
  verifierFilm(P,avant); verifierFilm(P,apres);
  const plages=repererEcarts(A,B,cadence,a.duree,b.duree);
  return {plages,avant:a.duree,apres:b.duree,pas:arrondi(1/cadence)};
}

const texte=x=>typeof x==='string'?x.slice(0,6000).trim():'';
const normal=s=>s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^\p{L}\d]+/gu,' ').trim();
const champs={objectif:'Objectif',ton:'Ton',public:'Public',a_eviter:'À éviter',plateformes:'Diffusion',type:'Genre',references:'Références'};

export function reglesBrief(brief, sortie, complements='') {
  const lignes=[];
  function ajouter(type,s){
    for(const t of texte(s).split(/\r?\n+|(?<=[.!?])\s+(?=[A-ZÉÀ])/u).filter(Boolean)){
      if(lignes.length>=100)throw Error('Vérifie au plus 100 consignes à la fois.');
      lignes.push({type,demande:t.trim().slice(0,1600)});
    }
  }
  if(texte(brief.duree_visee))ajouter('Durée',brief.duree_visee);
  for(const [k,v] of Object.entries(champs))ajouter(v,brief[k]);
  ajouter('Consigne',complements);
  return [{type:'Sortie',demande:sortie.largeur+' × '+sortie.hauteur+' à '+sortie.fps+' i/s'},...lignes];
}

export function lireConsignes(regles,mesures,sortie) {
  const m=mesures, phrases=m.parole?.phrases??[];
  return regles.map(({type,demande},i)=>{
    const ligne={numero:i+1,type,demande};
    const verdict=(ok,preuve,temps=null)=>({...ligne,etat:ok==null?'à vérifier':ok?'conforme':'écart',preuve,temps});
    if(type==='Sortie')return verdict(m.largeur===sortie.largeur && m.hauteur===sortie.hauteur && Math.abs(m.fps-sortie.fps)<.05,
      m.largeur+' × '+m.hauteur+' à '+m.fps+' i/s');
    const t=normal(demande);
    const duree=dureeVisee(demande);
    const intervalle=/(\d+(?:[.,]\d+)?)\s*(?:s|secondes?)?\s*(?:à|et|[-–])\s*(\d+(?:[.,]\d+)?)\s*(?:s|secondes?)\b/i.exec(demande);
    if(duree>0 && (type==='Durée'||/^(?:dure[eé]|moins de|plus de|au moins|au plus|maximum|minimum|entre)\b/i.test(demande)) && !/images? par seconde/i.test(demande)){
      const ok=intervalle ? m.duree>=Number(intervalle[1].replace(',','.')) && m.duree<=Number(intervalle[2].replace(',','.')) :
        /au moins|minimum/.test(t)?m.duree>=duree:/au plus|maximum|maxi|pas plus/.test(t)?m.duree<=duree:
        /moins de/.test(t)?m.duree<duree:/plus de/.test(t)?m.duree>duree:Math.abs(m.duree-duree)<=Math.max(.15,duree*.03);
      return verdict(ok,m.duree+' s mesurées'+(!intervalle&&!/moins|plus|max|min/.test(t)?' · tolérance de 3 % ou 0,15 s':''));
    }
    if(/^(?:format )?(vertical|horizontal|carre)$/.test(t))return verdict(t.includes('vertical')?m.hauteur>m.largeur:t.includes('horizontal')?m.largeur>m.hauteur:m.largeur===m.hauteur, m.largeur+' × '+m.hauteur);
    if(/^(sans son|muet)$/.test(t))return verdict(m.son?.lufs==null||m.son.lufs<=-60,m.son?.lufs==null?'Aucun son mesuré':m.son.lufs+' LUFS');
    const silence=/^silences? (?:de )?(?:au plus |max(?:imum)? )?(\d+(?:[.,]\d+)?)\s*s/i.exec(demande);
    if(silence && m.son?.lufs!=null){
      const seuil=Number(silence[1].replace(',','.'));
      const s=(m.son.silences??[]).find(([de,a])=>a-de>seuil);
      if(seuil>=.6)return verdict(!s,s?'Silence de '+arrondi(s[1]-s[0])+' s':'Aucun silence supérieur à '+seuil+' s à −40 dB',s?.[0]??null);
    }
    const mot=/^(dire|entendre|ne pas dire|interdire)\s*[:«"]+\s*(.+?)[»"]?$/i.exec(demande);
    if(mot && phrases.length && normal(mot[2])){
      const trouve=phrases.find(p=>(' '+normal(p.texte)+' ').includes(' '+normal(mot[2])+' '));
      const eviter=/interdire|ne pas/i.test(mot[1]);
      return verdict(trouve?!eviter:eviter?null:false,trouve?'Transcription · '+trouve.texte:'Non retrouvé dans la transcription automatique',trouve?.t??null);
    }
    return verdict(null,'À écouter ou à regarder dans le film.');
  });
}

export async function examinerBrief(P,{film,consignes},prog=()=>{}){
  verifierFilm(P,film);
  const sortie={...P.d.sortie}, regles=reglesBrief(P.d.brief,sortie,consignes);
  const mesures=await mesurerVideo(P,film.nom,etape=>prog(etape==='texte'?.65:.12));
  verifierFilm(P,film);
  return {lignes:lireConsignes(regles,mesures,sortie),duree:mesures.duree,
    limite:texte(mesures.parole_pourquoi),phrases:mesures.parole?.phrases?.slice(0,1200)??[]};
}
