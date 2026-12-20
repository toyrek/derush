// Le cache est privé à cet ordinateur. Le projet peut venir d'un autre monteur.
// On compare les fichiers réellement donnés au moteur, y compris les voix et les polices.
import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {DOSSIER_SUPPORT} from './moteurs.mjs';
import {VERSION} from './commun.mjs';
import {preparerEtat} from '../public/moteur.js';
import {lireJson, ecrireJson, ffmpeg, FFPROBE, lancer, effacer} from './outils.mjs';

const somme = objet => createHash('sha256').update(JSON.stringify(objet)).digest('hex');
const cache = P => path.join(DOSSIER_SUPPORT, 'fragments-rendu', somme(fs.realpathSync(P.racine)));
const valide = nom => /^[0-9a-f]{64}$/.test(nom);
async function empreinte(f) {
  const h = createHash('sha256');
  for await (const paquet of fs.createReadStream(f)) h.update(paquet);
  return h.digest('hex');
}

// La clé inclut les entrées visibles et audibles de toute la plage. Elle recouvre
// aussi les transitions, les sous-titres déjà groupés et la queue des bruitages.
export function decouperRendu(m, mots, ressources, echelle, secondes = 6) {
  const {fps, images} = m.sortie;
  if (!Number.isFinite(fps) || fps < 1 || !Number.isSafeInteger(images) || images < 1) throw Error('Durée de rendu illisible.');
  const effets = m.habillage?.effets ?? [];
  const etat = preparerEtat({sortie:m.sortie, duree:images/fps, style:m.style, mots,
    coupes:m.montage.map(x=>x.debut.s).filter(x=>x>0), sansSousTitres:m.habillage?.sans_sous_titres ?? [],
    effets:effets.map(e=>({...e,debut:e.debut.s,fin:e.fin.s}))});
  const commun = somme([VERSION, echelle, m.sortie, m.style, ressources.fixes]);
  const pas = Math.max(2, Math.round(fps*secondes));
  const plages = [];
  for (let debut=0; debut<images;) {
    const fin = Math.min(images, debut+pas+(images-debut-pas===1 ? 1 : 0));
    const de=debut/fps, a=fin/fps;
    const touche = (x,y) => x < a && y > de;
    const plans = [...m.montage,...m.superpositions].filter(x=>touche(
      x.debut.s-Math.max(x.transition?.avant_s ?? 0,x.son?.avant_s ?? 0),
      x.fin.s+Math.max(x.transition_apres_s ?? 0,x.son?.apres_s ?? 0)));
    const entrees = plans.map(p=>{
      if(!p.fichier) return p;
      const fichiers=[p.fichier.chemin];
      if(p.son?.version && p.son.version!=='original') fichiers.push(p.fichier[p.son.version]);
      return [p,fichiers.map(f=>{
        if(!ressources.plans.has(f)) throw Error('Il manque un fichier de rendu.');
        return ressources.plans.get(f);
      })];
    });
    const cle=somme([commun,debut,fin,entrees,
      etat.effets.filter(e=>touche(e.debut,e.fin)), effets.filter(e=>touche(e.debut.s,e.fin.s)),
      etat.lignes.filter(l=>touche(l.debut,l.jusque)), etat.sons.filter(s=>touche(s.t,s.t+2))]);
    plages.push({debut,fin,cle});
    debut=fin;
  }
  return plages;
}

async function fichiersDuKit(dossier) {
  const plans=new Map(), fixes=[];
  async function parcourir(rel) {
    const contenu=await fs.promises.readdir(path.join(dossier,rel),{withFileTypes:true});
    for(const f of contenu.sort((a,b)=>a.name.localeCompare(b.name))) {
      const nom=rel+'/'+f.name;
      if(f.isDirectory()) await parcourir(nom);
      else {
        const h=await empreinte(path.join(dossier,nom));
        if(rel==='plans'||rel==='rushes') plans.set(nom,h);
        else fixes.push([nom,h]);
      }
    }
  }
  for(const d of ['plans','rushes','animations','decoupes','remotion/src','remotion/public/polices','remotion/public/sons'])
    if(fs.existsSync(path.join(dossier,d))) await parcourir(d);
  return {plans,fixes};
}

async function verifierImages(f,n) {
  const {out}=await lancer(FFPROBE,['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',f]);
  if(Number(out.toString().trim())!==n) throw Error('Le nombre d’images du passage a changé.');
}

async function copierFragment(dossier,video,son) {
  try {
    if(!fs.lstatSync(dossier).isDirectory()) return false;
    const trace=lireJson(path.join(dossier,'mesures.json'));
    for(const [nom,dest] of [['image.mp4',video],['son.pcm',son]]) {
      const f=path.join(dossier,nom);
      if(!fs.lstatSync(f).isFile()) return false;
      await fs.promises.copyFile(f,dest);
      if((await empreinte(dest))!==trace?.[nom]) return false;
    }
    return true;
  } catch {return false;}
}
async function garderFragment(dossier,video,son) {
  const tmp=dossier+'-'+randomUUID();
  await fs.promises.mkdir(tmp);
  try {
    const mesures={};
    for(const [nom,source] of [['image.mp4',video],['son.pcm',son]]) {
      await fs.promises.copyFile(source,path.join(tmp,nom));
      mesures[nom]=await empreinte(source);
    }
    ecrireJson(path.join(tmp,'mesures.json'),mesures);
    await effacer(dossier,{essais:0});
    await fs.promises.rename(tmp,dossier);
  } finally {await effacer(tmp,{essais:0});}
}

export async function fragmentsDuProjet(P,{vider=false,actifs=[]}={}) {
  const racine=cache(P);
  let octets=0, nombre=0;
  if(!fs.lstatSync(racine,{throwIfNoEntry:false})?.isDirectory()) return {octets,nombre};
  const garder=new Set(actifs);
  const repertoires=fs.readdirSync(racine,{withFileTypes:true}).filter(x=>x.isDirectory() && valide(x.name));
  const lots=repertoires.map(x=>{
    const d=path.join(racine,x.name), st=fs.lstatSync(d);
    const taille=['image.mp4','son.pcm'].reduce((t,f)=>t+(fs.lstatSync(path.join(d,f),{throwIfNoEntry:false})?.size??0),0);
    return {d,cle:x.name,taille,age:Date.now()-st.mtimeMs};
  }).sort((a,b)=>Number(garder.has(b.cle))-Number(garder.has(a.cle)) || a.age-b.age);
  for(const l of lots){
    if(vider || (actifs.length && (octets+l.taille>3*1024**3 || (!garder.has(l.cle) && l.age>7*86400000)))) {
      if(await effacer(l.d,{essais:0}))continue;
    }
    octets+=l.taille; nombre++;
  }
  return {octets,nombre};
}

// Un seul encodage AAC pour le film entier. Les échantillons sont comptés depuis
// l'origine du film, même à une cadence fractionnaire. Pas de délai AAC à chaque coupe.
export async function rendreParFragments(P,{travail,brut,echelle,rendre,progres=()=>{}}) {
  const racine=cache(P);
  await fs.promises.mkdir(racine,{recursive:true});
  if(!fs.lstatSync(racine).isDirectory())throw Error('Dossier du cache indisponible.');
  const dossier=path.join(travail,'rendu');
  const m=lireJson(path.join(travail,'montage.json')), {fps,images}=m.sortie;
  const mots=lireJson(path.join(travail,'sous-titres','mots.json'))?.mots ?? [];
  const plages=decouperRendu(m,mots,await fichiersDuKit(travail),echelle);
  const liste=['ffconcat version 1.0'];
  let reprises=0, calculees=0, gardees=0;
  const pcm=path.join(dossier,'film.pcm');
  const audio=await fs.promises.open(pcm,'wx');
  try {
    for(const {debut,fin,cle} of plages) {
      const nom='partie-'+debut+'.mp4', video=path.join(dossier,nom), son=path.join(dossier,debut+'.pcm');
      const fragment=path.join(racine,cle);
      const n=Math.round(fin*48000/fps)-Math.round(debut*48000/fps);
      if(await copierFragment(fragment,video,son) && fs.statSync(son).size===4*n) {
        reprises+=fin-debut;
        gardees++;
      } else {
        await fs.promises.rm(video,{force:true});
        const wav=path.join(dossier,debut+'.wav');
        await rendre({video,wav,debut,fin,progres:p=>progres((debut+p*(fin-debut))/images)});
        await verifierImages(video,fin-debut);
        await ffmpeg(['-y','-i',wav,'-ac','2','-af','aresample=48000,apad=whole_len='+n+',atrim=end_sample='+n,'-f','s16le',son]);
        if(fs.statSync(son).size!==4*n)throw Error('La durée du son ne correspond plus aux images.');
        calculees+=fin-debut;
        try {await garderFragment(fragment,video,son); gardees++;} catch { /* un cache refusé ne bloque pas la livraison */ }
      }
      await audio.writeFile(await fs.promises.readFile(son));
      liste.push('file '+nom,'duration '+((fin-debut)/fps).toFixed(9));
      progres(fin/images);
    }
  } finally {await audio.close();}
  const chemin=path.join(dossier,'parties.ffconcat');
  fs.writeFileSync(chemin,liste.join('\n')+'\n');
  await ffmpeg(['-y','-f','concat','-safe','1','-i',chemin,'-f','s16le','-ar','48000','-ac','2','-i',pcm,
    '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k',brut]);
  await verifierImages(brut,images);
  await fragmentsDuProjet(P,{actifs:plages.map(p=>p.cle)}).catch(()=>{});
  return {images,reprises,calculees,parties:plages.length,gardees};
}
