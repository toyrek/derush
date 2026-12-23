// Projection temporaire d’un seul montage. Le serveur de l’app et celui du téléphone
// restent séparés. Aucune route générique vers un fichier ou un outil de la porte.
import http from 'node:http';
import fs from 'node:fs';
import {randomBytes,randomInt,createHash,timingSafeEqual} from 'node:crypto';
import {pipeline} from 'node:stream';
import {sequence} from './commun.mjs';
import {garderEveille} from './plateforme.mjs';
import {ouvrirTunnelProjection} from './tunnel-voix.mjs';

const fichiers = new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/direct.js', ['direct.js','text/javascript; charset=utf-8']],
  ['/direct.css', ['direct.css','text/css; charset=utf-8']]
]);
const cle = () => randomBytes(32).toString('base64url');
const empreinte = s => createHash('sha256').update(String(s)).digest();
const egal = (a,b) => !!a && !!b && timingSafeEqual(empreinte(a),empreinte(b));
const json = (res,code,corps) => {
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(corps));
};
async function lire(req) {
  let n=0;
  const donnees=[];
  for await (const b of req) {
    if ((n+=b.length)>12000) throw new Error('Message trop long.');
    donnees.push(b);
  }
  return JSON.parse(Buffer.concat(donnees).toString('utf8'));
}

function lireFilm(req,res,f) {
  const taille=fs.statSync(f).size;
  const entetes={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Disposition':'inline'};
  const plage=req.headers.range;
  const morceaux=/^bytes=(\d*)-(\d*)$/.exec(plage??'');
  let debut=0, fin=taille-1;
  if (morceaux) {
    debut=morceaux[1] ? Number(morceaux[1]) : Math.max(0,taille-Number(morceaux[2]));
    if (morceaux[1] && morceaux[2]) fin=Math.min(fin,Number(morceaux[2]));
    entetes['Content-Range']='bytes '+debut+'-'+fin+'/'+taille;
  }
  if (debut>fin || (plage && !morceaux)) {
    res.writeHead(416,{'Content-Range':'bytes */'+taille});
    return res.end();
  }
  res.writeHead(plage?206:200,{...entetes,'Content-Length':fin-debut+1});
  if (req.method==='HEAD') return res.end();
  pipeline(fs.createReadStream(f,{start:debut,end:fin}),res,()=>{});
}

export function creerProjection({source,actuelle,retoucher,avancement,tunnel=ouvrirTunnelProjection,maintenant=Date.now}={}) {
  let seance=null;
  const valide=s=>!!s && seance===s && maintenant()<s.fin && actuelle(s.cible);
  function fermer(s=seance) {
    if (!s || seance!==s) return false;
    seance=null;
    clearInterval(s.minuteur);
    s.controle.abort();
    s.relais?.arreter();
    s.serveur.close();
    s.serveur.closeAllConnections();
    return true;
  }
  function resume() {
    const s=seance;
    if (!valide(s)) { fermer(s); return {actif:false}; }
    return {actif:true,etape:s.etape,fin:new Date(s.fin).toISOString(),retouches:!!s.code,
      en_ligne:maintenant()-s.vu<20000,titre:s.cible.titre};
  }
  function invitation() {
    const etat=resume(), s=seance;
    if (!s?.url || !etat.actif) return null;
    return {...etat,lien:s.url+'/#'+s.billet,...(s.code ? {code_retouches:s.code} : {})};
  }
  async function relire(s) {
    if (!valide(s)) return null;
    const r=await source.etat({sequenceSeule:true});
    if (!valide(s) || !r.projet?.ouvert || r.projet.cible!==s.cible.id) return null;
    return r;
  }

  async function traiter(req,res,s) {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    const refus=(code=403)=>json(res,code,{erreur:code===410?'Ce lien est fermé. Demande à ton IA un nouveau lien de suivi.':'Accès indisponible.'});
    // Sans ce qui suit « ? » : une app de discussion ajoute parfois son paramètre de suivi au lien qu'elle ouvre.
    const p=req.url.split('?')[0];
    if (!valide(s)) return refus(410);
    if (p==='/sante' && req.method==='GET') return json(res,200,{service:'derush-projection'});
    if (!s.url || (req.headers.origin && req.headers.origin!==s.url) ||
      (req.headers['sec-fetch-site']==='cross-site' && p!=='/')) return refus();
    if (req.method==='GET' && fichiers.has(p)) {
      const [f,type]=fichiers.get(p);
      const contenu=await fs.promises.readFile(new URL('../public/direct/'+f,import.meta.url));
      res.writeHead(200,{'Content-Type':type});
      return res.end(contenu);
    }
    const film=p.match(/^\/media\/([a-f0-9]{24})\.mp4$/);
    if (film && ['GET','HEAD'].includes(req.method)) {
      const cookie=/(?:^|; *)__Secure-derush-film=([\w-]+)/.exec(req.headers.cookie??'');
      if (!egal(cookie?.[1],s.lecture)) return refus();
      const r=await relire(s);
      const v=r?.videos?.[0];
      if (!v || revision(v)!==film[1]) return refus(404);
      const f=await source.video(v.nom);
      const encore=f && valide(s) && (await relire(s))?.videos?.[0];
      if (!encore || revision(encore)!==film[1]) return refus(410);
      return lireFilm(req,res,f.chemin);
    }
    if (!egal(req.headers['x-derush-projection'],s.billet)) return refus();
    const r=await relire(s);
    if (!r) return refus(410);
    s.vu=maintenant();
    const photo=r.travail?.image?.src?.startsWith('/image/direct/') && r.travail?.rendu ? r.travail.image : r.moniteur;
    if (req.method==='GET' && p==='/etat') {
      const v=r.videos?.[0], t=r.travail;
      const du=sequence(s.cible.P.d).duree;
      // Le cookie de lecture n’ouvre que les vidéos. Il ne peut ni envoyer une note ni lire un état.
      res.setHeader('Set-Cookie','__Secure-derush-film='+s.lecture+'; HttpOnly; Secure; SameSite=Strict; Path=/media/; Max-Age='+Math.max(1,Math.ceil((s.fin-maintenant())/1000)));
      return json(res,200,{titre:s.cible.titre,fin:new Date(s.fin).toISOString(),rushes:r.projet.rushes,
        plans:s.cible.P.d.montage?.length??0,duree:du,retouches:!!s.code,debloque:egal(req.headers['x-derush-retouches'],s.ecriture),
        travail:t?{etape:t.etape,pct:t.pct,rendu:t.rendu?.pct,ia:t.nom_ia,niveau:t.niveau,ecoute:t.ecoute}:null,
        preparation:r.file ? {pct:r.file.pct,attente:r.file.attente} : null,
        importation:avancement?.(s.cible)??null,
        image:photo?{cle:empreinte(photo.src).toString('hex').slice(0,24),temps:photo.temps??null,rendu:photo!==r.moniteur}:null,
        film:v?{src:'/media/'+revision(v)+'.mp4',id:revision(v),duree:v.duree,titre:v.titre,version:v.version}:null});
    }
    if (req.method==='GET' && p==='/image' && photo) {
      if (s.imageEnCours) return refus(429);
      s.imageEnCours=true;
      try {
        const [, ,mode,a,b]=photo.src.split('/');
        const pixels=mode==='timeline' ? await source.apercu(a) : mode==='direct' ? await source.image(mode,decodeURIComponent(a),b) : null;
        if (!pixels || !valide(s) || !await relire(s)) return refus(404);
        res.writeHead(200,{'Content-Type':'image/jpeg'});
        if (Buffer.isBuffer(pixels)) return res.end(pixels);
        return pipeline(fs.createReadStream(pixels),res,()=>{});
      } finally { s.imageEnCours=false; }
    }
    if (req.method!=='POST' || req.headers.origin!==s.url || !s.code || req.headers['content-type']!=='application/json') return refus();
    const corps=await lire(req);
    if (!valide(s)) return refus(410);
    if (p==='/autoriser') {
      if (s.bloque>maintenant()) return json(res,429,{erreur:'Trop d’essais. Réessaie dans cinq minutes.'});
      if (!egal(corps.code,s.code)) {
        if (++s.essais>=5) { s.bloque=maintenant()+300000; s.essais=0; }
        return json(res,403,{erreur:'Vérifie les six chiffres dans la conversation.'});
      }
      s.essais=0;
      return json(res,200,{cle:s.ecriture});
    }
    if (p!=='/retouche' || !egal(req.headers['x-derush-retouches'],s.ecriture)) return refus();
    if (s.envoi || s.dernier+1200>maintenant()) return json(res,429,{erreur:'Un envoi est déjà en cours. Réessaie dans un instant.'});
    s.envoi=true;s.dernier=maintenant();
    try {
      const donnees=await retoucher(s.cible,{identifiant:corps.identifiant,consigne:corps.consigne,temps:corps.temps,film:corps.film},()=>valide(s));
      if (!valide(s)) return refus(410);
      return json(res,200,donnees);
    } catch { return json(res,409,{erreur:'Retouche non confirmée. Vérifie la version et la connexion de Dérush avant de réessayer.'}); }
    finally { s.envoi=false; }
  }

  async function ouvrir(cible,{minutes=90,retouches=false,renouveler=false}={}) {
    if (!Number.isInteger(minutes) || minutes<5 || minutes>240) throw new Error('Choisis de 5 à 240 minutes de suivi.');
    if (!actuelle(cible)) throw new Error('Le projet a changé.');
    if (valide(seance) && !renouveler && seance.cible.id===cible.id && !!seance.code===(retouches===true)) return seance.pret;
    fermer();
    const s=seance={cible,fin:maintenant()+minutes*60000,controle:new AbortController(),vu:-Infinity,etape:'ouverture',
      billet:cle(),lecture:cle(),code:retouches===true ? String(randomInt(100000,1000000)) : null,ecriture:retouches===true?cle():null,
      essais:0,dernier:-Infinity,bloque:0};
    s.serveur=http.createServer({requestTimeout:12000,headersTimeout:10000},(req,res)=>{
      traiter(req,res,s).catch(()=>{if (!res.headersSent) json(res,400,{erreur:'Demande illisible.'}); else res.destroy();});
    });
    s.minuteur=setInterval(()=>{ if (!valide(s)) fermer(s); },1000).unref();
    s.pret=(async()=>{
      await new Promise((ok,ko)=>{s.serveur.once('error',ko);s.serveur.listen(0,'127.0.0.1',ok);});
      const r=await tunnel('http://127.0.0.1:'+s.serveur.address().port,s.controle.signal,x=>{s.etape=x;});
      if (!valide(s) || !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(r.url)) {
        r.arreter(); throw new Error('Lien de suivi indisponible.');
      }
      s.relais=r;s.url=r.url;s.etape='pret';
      if (r.pid) garderEveille(r.pid);
      r.fermeture.then(()=>fermer(s),()=>fermer(s));
      return invitation();
    })().catch(e=>{fermer(s);throw e;});
    return s.pret;
  }
  return {ouvrir,fermer:()=>fermer(),resume,invitation};
}

export const revision=v=>empreinte(JSON.stringify([v.nom,v.revision,v.le])).toString('hex').slice(0,24);
