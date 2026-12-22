// Une source cite une page publique, jamais un fichier, une adresse privée
// ou un lien de téléchargement signé. La lecture de cette liste ne visite rien.
import {isIP} from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import {lireJson} from './outils.mjs';
import {filmLong,ACTIONS_LONGUES} from './video-longue.mjs';
import {fichierLivre} from './livraison.mjs';
import {genreLong} from './commun.mjs';
import {REGARDS_JEU,cartonsJeu,relireCartons} from './feat.mjs';

const ligne = (s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f<>\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,n):'';
export function adresseCredit(brut) {
  if(typeof brut!=='string' || brut.length>700 || /[\s<>"\\]/u.test(brut))return '';
  try {
    const u=new URL(brut);
    if(u.protocol!=='https:' || u.port || u.username || u.password || isIP(u.hostname) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) ||
      /\.(?:localhost|local|internal|lan|home|invalid|test|onion)$/i.test(u.hostname))return '';
    for (const k of u.searchParams.keys()) {
      if (/token|passw|auth|secret|signature|credential|api[-_]?key|^key$|^sig$|^access$|^code$/i.test(k))return '';
    }
    if (/token|password|signature|secret|auth=/i.test(u.hash)) return '';
    if (/^(?:(?:www|m|music)\.)?youtube\.com$/.test(u.hostname)||u.hostname==='youtu.be') {
      const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):/^\/(?:shorts|embed|live)\/([\w-]{11})/.exec(u.pathname)?.[1];
      if (/^[\w-]{11}$/.test(id??'')) return 'https://www.youtube.com/watch?v='+id;
    }
    for (const k of [...u.searchParams.keys()]) if (/^(?:utm_|si$|fbclid$|igsh)/i.test(k))u.searchParams.delete(k);
    return u.href.length<=700 ? u.href : '';
  }catch{return '';}
}

export function creditFilm(x) {
  const url=adresseCredit(x?.url),titre=ligne(x?.titre,160),auteur=ligne(x?.auteur,100);
  if (!url || !titre || !auteur) return null;
  return {titre,auteur,url,licence:ligne(x.licence,160)};
}
export function sourcesUniques(...listes) {
  const sources=new Map();
  for (const l of listes) for(const x of (Array.isArray(l)?l:[])) {
    const s=creditFilm(x);
    if (s && !sources.has(s.url)) sources.set(s.url,s);
  }
  return [...sources.values()];
}
// Même registre que le panneau Crédits et crediter_media.
export function creditsProjet(P) {
  if(!P?.cache)return {};
  const f=path.join(P.cache,'atelier-editorial.json');
  if(!fs.lstatSync(f,{throwIfNoEntry:false})?.isFile())return {};
  const registre=lireJson(f)?.credits;
  return registre&&typeof registre==='object'&&!Array.isArray(registre)?registre:{};
}
export function creditRegistre(m,registre={}) {
  const x=Object.hasOwn(registre,m.id)?registre[m.id]:null;
  const source=creditFilm(m.credit_video);
  return creditFilm({url:x?.source??source?.url,auteur:x?.auteur??source?.auteur,
    titre:source?.titre||ligne(m.nom,180).replace(/\.[a-z0-9]{2,5}$/i,''),licence:x?.licence??source?.licence})??source;
}

export function creditsMedias(d,ids,registre={}) {
  const prises=new Set(ids);
  return sourcesUniques(d.medias.filter(m=>prises.has(m.id)).map(m=>creditRegistre(m,registre)));
}

export function sourcesDuSon(texte) {
  return sourcesUniques(String(texte??'').split('\n').flatMap(l=>{
    const m=/^- « (.+) » de (.+), licence (.+) \((.*)\) — (\S+)$/.exec(l);
    return m?[{titre:m[1],auteur:m[2],licence:[m[3],adresseCredit(m[4])].filter(Boolean).join(' · '),url:m[5]}]:[];
  }));
}

// Seuls les effets visibles dans le passage exporté peuvent en fournir
// les crédits. Une signature de personne sans lien reste à l'image.
export function sourceEffet(i) {
  const r=i.reglages??{};
  if(i.modele==='mention-film')return creditFilm({auteur:r.texte,titre:r.sous_titre,url:r.url,licence:r.licence});
  if(i.modele==='comparaison-film')return creditFilm({auteur:r.auteur,titre:r.texte,url:r.url});
  return null;
}
export function editionYoutube(d,info,{ids=[],registre={},script,sources=[],sons=[],fiche=null,marqueurs=[],effets=[],de=0,verifierExtraits=false,sourcesARevoir=false}={}) {
  const longue=filmLong(d,info),medias=creditsMedias(d,ids,registre);
  const retenus=new Set(ids);
  const aCompleter=d.medias.filter(m=>retenus.has(m.id)&&(m.credit_video||Object.hasOwn(registre,m.id))&&!creditRegistre(m,registre)).map(m=>m.id);
  const reperes=marqueurs.filter(k=>k?.chapitre_youtube===true).map(k=>({debut:k.t,titre:k.nom})).sort((a,b)=>a.debut-b.debut);
  const demandes=reperes.length?reperes:Array.isArray(fiche?.chapitres)?fiche.chapitres:[];
  const chapitres=chapitresYoutube(demandes,info?.duree);
  const creditsEffets=effets.map(sourceEffet).filter(Boolean);
  const aCiter=sourcesUniques(medias,creditsEffets,script?.sources,sources,fiche?.sources,sons);
  const confirmees=new Set(aCiter.map(x=>x.url));
  const incertains=verifierExtraits?d.medias.filter(m=>m.credit_video&&!retenus.has(m.id)&&
    !confirmees.has(creditRegistre(m,registre)?.url)).map(m=>m.id):[];
  return {longue,genre:script?.genre??genreLong(d.brief),titre:ligne(fiche?.titre,100)||ligne(script?.titre||d.titre,130),
    ...(script?.genre==='feat'?{regard:script.plateau?.regard??'cherche'}:{}),
    ...(longue?{chapitres,cartons:cartonsJeu(effets,info?.duree,de,d.sortie?.fps),chapitres_a_revoir:demandes.length>0&&!chapitres.length,
      presentation:typeof fiche?.description==='string'?fiche.description.replace(/[<>\r]/g,'').trim().slice(0,5000):''}:{}),
    ...(script?{promesse:ligne(script.promesse,1200),public:ligne(script.public,300),ton:ligne(script.ton,500),
      action:ligne(script.action,40),invitation:ligne(script.invitation,400),mots_cles:ligne(script.mots_cles,260)}:{}),
    sources:aCiter,a_completer:aCompleter,a_verifier:incertains,
    sources_a_revoir:sourcesARevoir||Array.isArray(fiche?.sources)&&fiche.sources.some(s=>!creditFilm(s))};
}
// Une fiche peut suivre un nouvel export à une autre taille. Relire les
// champs attendus seulement, pour la révision précise du film d'origine.
export function carteFilm(P,nom) {
  let revision;
  try { revision=fichierLivre(P,nom); } catch { return null; }
  const fichier=path.join(P.racine,'vidéos',nom.replace(/\.mp4$/i,'.json'));
  if (!fs.lstatSync(fichier,{throwIfNoEntry:false})?.isFile()) return null;
  const carte=lireJson(fichier);
  if (!carte || carte.revision!==revision) return null;
  const x=carte.edition_youtube;
  if (!x || typeof x.longue!=='boolean') return {...carte,edition_youtube:null};
  const valides=a=>Array.isArray(a)?a.filter(id=>typeof id==='string'&&/^M\d+$/.test(id)):[];
  const chapitres=chapitresYoutube(x.chapitres,carte.duree);
  const sources=sourcesUniques(x.sources);
  const edition={longue:x.longue,genre:genreLong({genre_long:ligne(x.genre,50)}),titre:ligne(x.titre,130),
    cartons:relireCartons(x.cartons,carte.duree),
    ...(typeof x.regard==='string'&&Object.hasOwn(REGARDS_JEU,x.regard)?{regard:x.regard}:{}),
    promesse:ligne(x.promesse,1200),public:ligne(x.public,300),ton:ligne(x.ton,500),
    action:typeof x.action==='string'&&Object.hasOwn(ACTIONS_LONGUES,x.action)?x.action:'',
    invitation:ligne(x.invitation,400),mots_cles:ligne(x.mots_cles,260),
    presentation:typeof x.presentation==='string'?x.presentation.replace(/[<>\r]/g,'').trim().slice(0,5000):'',
    chapitres,chapitres_a_revoir:x.chapitres_a_revoir===true||!!(x.chapitres?.length&&!chapitres.length),
    sources,a_completer:valides(x.a_completer),a_verifier:valides(x.a_verifier),
    sources_a_revoir:x.sources_a_revoir===true||Array.isArray(x.sources)&&x.sources.some(s=>!creditFilm(s))};
  return {...carte,edition_youtube:edition};
}

export function listeCredits(sources) {
  return sourcesUniques(sources).map(x=>[x.auteur,x.titre,x.licence,x.url].filter(Boolean).join(' — '));
}

// Sur un documentaire, plusieurs archives peuvent venir du même fonds.
// Ne répéter le nom et les conditions qu’une fois par groupe si la place
// manque. Garder chaque titre et chaque lien, même après une retouche.
function creditsDescription(sources,contenu) {
  const simples=listeCredits(sources);
  if(simples.join('\n').length<2500)return simples;
  const groupes=new Map();
  for(const s of sources) {
    const cle=JSON.stringify([s.auteur,s.licence]);
    if(!groupes.has(cle))groupes.set(cle,[]);
    groupes.get(cle).push(s);
  }
  const lignes=new Set(contenu.split('\n').map(l=>l.trim()));
  return [...groupes.values()].flatMap(g=>{
    const detail=listeCredits(g);
    if(g.length===1||detail.some(l=>lignes.has(l)))return detail;
    const {auteur,licence}=g[0];
    return [[auteur,licence,...g.map(s=>s.titre+' — '+s.url)].filter(Boolean).join(' · ')];
  });
}

export function tempsFilm(s) {
  const t=Math.max(0,Math.floor(s)), h=Math.floor(t/3600);
  const deux=x=>String(x).padStart(2,'0');
  return (h?h+':':'')+deux(Math.floor(t/60)%60)+':'+deux(t%60);
}

// Valider tout le chapitrage ou le laisser de côté. Ne pas déplacer en
// silence une scène ni compléter avec des temps inventés.
export function chapitresYoutube(proposes,duree) {
  if (!Array.isArray(proposes) || proposes.length<3 || proposes.length>100 || !(duree>=30)) return [];
  const chapitres=[];
  for (const x of proposes) {
    const titre=ligne(x?.titre,100), t=Number.isFinite(x?.debut)?Math.floor(x.debut):-1;
    if (!titre || t<0 || (chapitres.length?t-chapitres.at(-1).debut<10:t!==0) || duree-t<10) return [];
    chapitres.push({debut:t,titre});
  }
  return chapitres;
}

const ligneChapitre=/^\s*(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)\s+(.+?)\s*$/;
export function chapitresDuTexte(texte,duree) {
  const candidates=texte.split('\n').filter(l=>/^\s*\d+:\d/.test(l));
  const lignes=candidates.map(l=>ligneChapitre.exec(l));
  if(lignes.some(x=>!x||(x[1]&&Number(x[2])>=60)))return [];
  return chapitresYoutube(lignes.map(([,h,m,s,titre])=>({debut:Number(h||0)*3600+Number(m)*60+Number(s),titre})),duree);
}

export function completerYoutube(x,{duree,sources=[],conserver=false,reperes=[],sansInvitation=false}={}) {
  const aCiter=sourcesUniques(sources);
  const titre=ligne(x.titre,100);
  const hashtags=(Array.isArray(x.hashtags)?x.hashtags:[]).filter(s=>typeof s==='string' && !/^#?shorts?$/i.test(s));
  const contenu=String(x.legende??'').replace(/\r/g,'').replace(/[<>]/g,'').trim();
  const chapitres=chapitresDuTexte(contenu,duree);
  const choisis=chapitresYoutube(reperes,duree);
  let temps=conserver?chapitres:choisis.length?choisis:chapitres.length?chapitres:chapitresYoutube(x.chapitres,duree);
  const credits=creditsDescription(aCiter,contenu);
  const chapitres_invalides=conserver&&!temps.length&&(contenu.match(/^\s*\d+:\d/gm)??[]).length>=2;
  let texte=conserver?contenu:contenu.split('\n').filter(l=>!/^\s*\d+:\d/.test(l)&&!credits.includes(l.trim()))
    .join('\n').replace(/(?:^|\s)#shorts?\b/gi,'').replace(/^(?:chapitres|sources)\s*[:：]?\s*$/gim,'').trim();
  const chapitrage=()=>temps.length&&!conserver?'Chapitres\n'+temps.map(c=>tempsFilm(c.debut)+' '+c.titre).join('\n'):'';
  // Les crédits déjà présents après une retouche ne sont jamais doublés.
  // À la génération, réserver leur longueur avant de raccourcir la présentation.
  const deja=new Set(texte.split('\n').map(t=>t.trim()));
  const manque=credits.filter(l=>!deja.has(l));
  const pied=manque.length?((deja.has('Sources')?'':'Sources\n')+manque.join('\n')):'';
  const place=5000-(hashtags.length?hashtags.join(' ').length+2:0);
  const assembler=()=>[texte,chapitrage(),pied].filter(Boolean).join('\n\n');
  const raccourcir=(t,n)=>t.length<=n?t:t.slice(0,n-1).replace(/[\uD800-\uDBFF]$/,'').replace(/\s+\S*$/,'').trimEnd()+'…';
  // Ne modifier ici que la proposition automatique. Si la liste des
  // chapitres est trop longue, conserver leurs temps dans la fiche.
  let chapitres_a_inserer=[],abrege=false;
  if (assembler().length>place && !conserver) {
    const budget=place-pied.length-4;
    if(temps.length&&chapitrage().length+Math.min(texte.length,160)>budget) {
      chapitres_a_inserer=temps;
      temps=[];
    }
    const max=budget-chapitrage().length;
    if(max>0&&texte.length>max){texte=raccourcir(texte,max);abrege=true;}
  }
  if (assembler().length>place) throw Error('La description, les sources et les hashtags dépassent 5 000 caractères. '+(pied.length>=place?'Les crédits seuls occupent '+pied.length+' caractères. Copie les crédits complets et vérifie ceux du film.':'Raccourcis le texte ou les titres des chapitres. Toutes les sources doivent tenir.'));
  const variantes=(Array.isArray(x.variantes)?x.variantes:[]).slice(0,3).map(v=>({titre:ligne(v?.titre,100),miniature:ligne(v?.miniature,180),angle:ligne(v?.angle,180)})).filter(v=>v.titre&&v.miniature);
  const mots=[...new Set((Array.isArray(x.mots_cles)?x.mots_cles:[]).map(s=>ligne(s,70)).filter(Boolean))].slice(0,5);
  const invitation=sansInvitation?'':ligne(x.invitation,400);
  return {...x,titre,hashtags,legende:assembler(),chapitres:temps,chapitres_invalides,chapitres_a_inserer,abrege,sources:aCiter,variantes,mots_cles:mots,invitation};
}
