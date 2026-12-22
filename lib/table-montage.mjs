import fs from 'node:fs';
import path from 'node:path';
import {fichierDeLIA} from './carnet.mjs';
import {lireJson} from './outils.mjs';
import {limitePlansIA} from './commun.mjs';
import {tempsFilm} from './credits-film.mjs';

/**
 * La table de montage de l'IA (rendu/timeline.json, qu'elle tient à jour pendant son travail) : ce qu'elle pose sur la
 * vidéo, bloc par bloc — plans, titres et textes, sous-titres, effets, sons. Dérush la montre en direct dans la
 * timeline ; l'humain clique un bloc pour demander un réglage précis. Tout est vérifié et borné avant d'être montré.
 */
const PISTES_TABLE = ['plan', 'texte', 'sous-titres', 'effet', 'son'];
export function tableIA(atelier, depuis = 0, mode = null) {
  const f = fichierDeLIA(atelier,'rendu/timeline.json',(mode==='longue'?12:5)*1024*1024);
  try { if (fs.statSync(f).mtimeMs < depuis - 2000) return null; } catch { return null; }
  const j = lireJson(f);
  const liste = Array.isArray(j) ? j : Array.isArray(j?.blocs) ? j.blocs : null;
  if (!liste) return null;
  const nombre = (v, min, max) => { const n = typeof v==='string'||typeof v==='number'?Number(v):NaN; return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n)) * 1000) / 1000 : null; };
  const texte = (v, n) => (v == null || v === '' || !['string','number'].includes(typeof v) ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, n));
  const vus = new Set();
  const blocs = [], suivants=new Map();
  const limite=mode==='longue'?43200:36000;
  for (const b of liste.slice(0,limitePlansIA(mode))) {
    if (!b || typeof b !== 'object') continue;
    const debut = nombre(b.debut_s ?? b.debut, 0, limite);
    const duree = nombre(b.duree_s ?? b.duree ?? (b.fin_s != null && debut != null ? (nombre(b.fin_s,0,limite)??NaN) - debut : null), 0.04, limite);
    if (debut == null || duree == null) continue;
    let id = (texte(b.id,120)??'').replace(/[^\w.-]/g, '').slice(0, 60) || `bloc-${blocs.length + 1}`;
    if(vus.has(id)){
      const base=id;
      let n=suivants.get(base)??1;
      do {id=base+(n===1?'-bis':'-'+n);n++;}while(vus.has(id));
      suivants.set(base,n);
    }
    vus.add(id);
    blocs.push({id, piste: PISTES_TABLE.includes(b.piste) ? b.piste : 'effet', nom: texte(b.nom, 80) ?? id, debut_s: debut, duree_s: duree, detail: texte(b.detail, 300), texte: texte(b.texte, 300),
      video: typeof b.video==='string' ? path.basename(b.video).slice(0, 120) : null, source: texte(b.source, 20),
      // le passage du rush (en secondes du rush) : de quoi refaire ce plan dans la timeline de Dérush
      ...(b.de != null && b.de !== '' && nombre(b.de, 0, 360000) != null ? {de: nombre(b.de, 0, 360000)} : {}), ...(b.a != null && b.a !== '' && nombre(b.a, 0, 360000) != null ? {a: nombre(b.a, 0, 360000)} : {})});
  }
  if (!blocs.length) return null;
  blocs.sort((a, b) => a.debut_s - b.debut_s);
  return {...(liste.length>limitePlansIA(mode)?{tronquee:true}:{}),duree_s: nombre(j?.duree_s, 0, limite) ?? Math.max(...blocs.map((b) => b.debut_s + b.duree_s)), blocs};
}

// Ces constats portent sur la table déclarée. Ils donnent un point de
// comparaison, sans juger les intentions de la personne ni noter le style.
const simplifier=s=>String(s??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
const effets=[
  ['zoom',/\b(?:zoom|dezoom|punch in)\b/],
  ['flash',/\b(?:flash|eclair)\b/],
  ['filé',/\b(?:fouet|whip|file lateral)\b/],
  ['secousse',/\b(?:secousse|tremblement|shake)\b/],
  ['balayage sonore',/\b(?:whoosh|swoosh|swish|woosh)\b/],
  ['impact sonore',/\b(?:impact|boom|pop|clic)\b/],
];
export function relireEffets(blocs,duree) {
  if(!Array.isArray(blocs)||!Number.isFinite(duree)||duree<=0)return [];
  const liste=blocs.filter(b=>b&&Number.isFinite(b.debut_s)&&b.debut_s>=0&&b.debut_s<duree&&Number.isFinite(b.duree_s)&&b.duree_s>0).sort((a,b)=>a.debut_s-b.debut_s);
  // Trois raccords consécutifs portant le même procédé, pas simplement
  // trois effets dispersés dans un documentaire d'une heure.
  const raccords=[];
  for(const p of liste)if(p.piste==='plan'&&p.debut_s>0&&(!raccords.length||p.debut_s-raccords.at(-1)>.05))raccords.push(p.debut_s);
  const familles=new Map(),textes=new Map();
  let double=null;
  for(const b of liste) {
    if((b.piste==='texte'||b.piste==='sous-titres')&&typeof b.texte==='string') {
      const cle=b.texte.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu,' ').trim();
      if(cle.length<5)continue;
      const autre=textes.get(cle),fin=b.debut_s+b.duree_s;
      if(!double&&autre?.fin-b.debut_s>=.45&&b.duree_s>=.45&&autre.piste!==b.piste)double=b;
      if(!autre||autre.fin<fin)textes.set(cle,{piste:b.piste,fin});
    }
    if(!['effet','son'].includes(b.piste)||b.duree_s>1.3)continue;
    const nom=simplifier(b.nom);
    const famille=effets.find(([type,motif])=>type.endsWith('sonore')===(b.piste==='son')&&motif.test(nom))?.[0];
    if(!famille)continue;
    if(!familles.has(famille))familles.set(famille,[]);
    familles.get(famille).push(b);
  }
  const aVoir=[];
  if(double)aVoir.push({instant:double.debut_s,quoi:'Même texte en titre et en sous-titres',conseil:'Regarde si les deux textes sont visibles ensemble et gênent la lecture.'});
  for(const [famille,liste] of familles) {
    let i=0,serie=0,maximum=0,t=0;
    for(const [j,c] of raccords.entries()){
      while(i<liste.length&&liste[i].debut_s+liste[i].duree_s<c-.12)i++;
      if(i<liste.length&&liste[i].debut_s<=c+.12) {
        serie++;i++;
        if(serie>maximum){maximum=serie;t=raccords[j+1-serie];}
      }else serie=0;
    }
    if(maximum>=3)aVoir.push({instant:t,quoi:maximum+' raccords de suite avec le même effet de '+famille,
      conseil:'Compare ce passage avec une coupe franche et le son du lieu. Garde la répétition si elle sert le rythme ou le style demandé.'});
  }
  return aVoir.sort((a,b)=>a.instant-b.instant);
}

export function effetsDuFichier(atelier,video,duree,film=false) {
  if(!atelier)return [];
  const table=tableIA(atelier,0,film?'longue':null);
  if(!table)return [];
  const nom=path.basename(video);
  const noms=new Set(table.blocs.map(x=>x.video).filter(Boolean));
  const blocs=table.blocs.filter(x=>x.video===nom||!x.video&&(!noms.size||noms.size===1&&noms.has(nom)));
  return relireEffets(blocs,duree??table.duree_s).map(x=>'Table de montage à '+tempsFilm(x.instant)+' · '+x.quoi+'. '+x.conseil);
}
