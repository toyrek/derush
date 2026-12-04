import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {lireJson, ecrireJson} from './outils.mjs';
import {sequence, segmentA} from './commun.mjs';
import {listerSequences} from './sequences.mjs';
import {lireMots} from './transcription.mjs';
import {texteALire, ecrireTexte, redactionPrompteur} from './voix-off.mjs';
import {fichierLivre} from './livraison.mjs';
import {exporterTimeline} from './transfert-timeline.mjs';
import {pistePropre} from '../public/pistes-texte.js';
import {analyserParolesAngles} from './paroles-angles.mjs';
import {lireCarte, lireControle, refaireControle, retrouverSource} from './revue-livraison.mjs';
import {mesurerRetentionYoutube} from './retention-youtube.mjs';
import {espaceDuProjet,dossierEspace} from './espaces.mjs';
import {deroulerChapitres} from './chapitres.mjs';

const texte = (s, max = 1200) => String(s ?? '').trim().slice(0, max);
const exiger = (condition, message) => { if (!condition) throw new Error(message); };
const normaliser = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const fichier = (P) => path.join(P.cache, 'atelier-editorial.json');
const lire = (P) => lireJson(fichier(P), {storyboards: {}, chutiers: [], credits: {}, commentaires: [], retention: {}});
const garder = (P, donnees) => ecrireJson(fichier(P), donnees);
const retour = (donnees) => ({donnees});
const instant = (t) => typeof t === 'number' && Number.isFinite(t) && t >= 0;
const jours = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const defautsSon = (m) => (m.mesures?.defauts ?? []).filter((d) => ['faible','souffle','etouffe','echo'].includes(d.id));
function jourDeTournage(m) {
  const date = /^(\d{4})[-:](\d{2})[-:](\d{2})/.exec(m.tournage?.date ?? '');
  if (!date) return null;
  return jours[new Date(Date.UTC(+date[1],+date[2]-1,+date[3])).getUTCDay()];
}
const mediaDu = (P, id) => { const m = P.d.medias.find((x) => x.id === id); exiger(m, 'Média inconnu dans ce projet.'); return m; };
function cible(P, a) {
  const revision = fichierLivre(P, a.video);
  exiger(revision === a.revision, 'La vidéo a changé. Relis lister_livraisons.');
  return revision;
}
function cartesDu(P, cartes) {
  exiger(Array.isArray(cartes) && cartes.length <= 250, 'Un storyboard contient au plus 250 cartes.');
  return cartes.map((c) => {
    if(c.manque===true){exiger(instant(c.a) && c.a>0 && c.a<=3600 && texte(c.texte,500),'Indique la durée et la scène à tourner.');
      return {manque:true,de:0,a:c.a,texte:texte(c.texte,500)};}
    const m = mediaDu(P, c.media);
    exiger(instant(c.de) && instant(c.a) && c.a > c.de && c.a <= m.duree + 0.001, 'Passage en dehors du rush ' + m.nom);
    return {media: m.id, de: c.de, a: c.a, texte: texte(c.texte, 500)};
  });
}
export function creditsDuFilm(p, credits) {
  const extraire = (it, debut, fin) => ({media: it.media, nom: p.medias.find((m) => m.id === it.media)?.nom ?? it.media,
    plan: it.id, debut, fin, entree: it.entree, sortie: it.sortie, ...(credits[it.media] ?? {}),
    a_completer: !credits[it.media]?.source || !credits[it.media]?.licence});
  return [...sequence(p).segs.filter(({it}) => it.media).map(({it, debut, fin}) => extraire(it, debut, fin)),
    ...p.superpositions.map((it) => extraire(it, it.debut, it.debut + it.sortie - it.entree))];
}
function passages(mots) {
  const groupes = []; let phrase = null;
  for (const w of mots ?? []) {
    if (w.ev) continue;
    const de = w.d ?? w.debut, a = w.f ?? w.fin;
    if (!instant(de) || !instant(a)) continue;
    if (!phrase || de - phrase.a > 0.9 || phrase.texte.length > 240) { phrase = {de, a, texte: ''}; groupes.push(phrase); }
    phrase.texte = [phrase.texte, w.t].filter(Boolean).join(' '); phrase.a = a;
    if (/[.!?…。！？]$/.test(w.t)) phrase = null;
  }
  return groupes;
}
export function outilsEditoriaux(projet) {
  const outils = {
    async copier_livraison_revue(a) {const P=projet();cible(P,a);const {envoyerSurDrive}=await import('./drive.mjs');
      const {fichier,dossier}=envoyerSurDrive(P,path.join(P.racine,'vidéos',a.video));return retour({video:a.video,fichier,dossier,copie:true});},
    enregistrer_journal_fenetre({sequence:id,entree}) {
      const P=projet(),e=lire(P);exiger(id===P.d.sequence && typeof entree?.id==='string' && Array.isArray(entree.gestes) && entree.gestes.length<=2000,'La séquence ou les changements ont changé.');
      exiger(entree.gestes.every((x)=>['montage','superpositions','indications','marqueurs'].includes(x.piste) && typeof x.propriete==='string' && !['__proto__','prototype','constructor'].includes(x.propriete)),'Changement de montage illisible.');
      e.journal??={};const historique=e.journal[id]??[];
      const {projet:cleLocale,...donnees}=entree;
      if(!historique.some((j)=>j.id===entree.id))e.journal[id]=[donnees,...historique].slice(0,100);
      garder(P,e);return retour({garde:true});
    },
    lire_journal_fenetre(){const P=projet();return retour(lire(P).journal?.[P.d.sequence]??[]);},
    async lire_competences({recherche=''}={}) {
      const {listerCompetences}=await import('./competences.mjs');
      const mots=normaliser(texte(recherche,200)).split(/\s+/).filter(Boolean);
      return retour(listerCompetences().filter((s)=>mots.every((mot)=>normaliser(s.nom+' '+s.description).includes(mot)))
        .map(({nom,description,source})=>({nom,description,source})));
    },
    async lire_competence({nom}) {
      const {listerCompetences}=await import('./competences.mjs'), fs=await import('node:fs/promises');
      const s=listerCompetences().find((x)=>x.nom===nom);exiger(s,'Choisis une compétence de lire_competences.');
      const f=path.join(s.dossier,'SKILL.md');exiger((await fs.lstat(f)).isFile(),'Guide indisponible.');
      return retour({nom:s.nom,guide:(await fs.readFile(f,'utf8')).slice(0,60000)});
    },
    async lire_espace_montage() {const e=espaceDuProjet(projet());if(!e || e.type==='neutre')return retour({nom:'Personne',marque:null,carnet:[]});
      const {lireCarnet}=await import('./carnet.mjs'),{logo,...marque}=e.marque??{};
      return retour({nom:e.nom,metier:e.metier,marque,carnet:lireCarnet(e.id).map(({texte})=>texte)});},
    async lire_suivi_publications() {const e=espaceDuProjet(projet());if(!e || e.type==='neutre')return retour([]);
      const {lireSuivi}=await import('./suivi.mjs');return retour(Object.values(lireSuivi(e.id).publications).map(({reseau,titre,lien,publie_le,lectures})=>({reseau,titre,lien,publie_le,lectures})));},
    async lire_propositions_montage() {const {lireRetours}=await import('./retours.mjs');return retour(lireRetours(projet()));},
    async lister_catalogues_derushage() {const {cataloguesLocaux}=await import('./perception.mjs');return retour(cataloguesLocaux().map(({id,dossier,modele,analyses})=>({id,nom:path.basename(dossier),modele,analyses})));},
    async chercher_passages_disque({catalogue,demande,sens=false}) {const {chercherCatalogue}=await import('./perception.mjs');
      exiger(typeof demande==='string' && demande.trim() && demande.length<=500,'Décris le passage en 500 caractères au maximum.');
      return retour(await chercherCatalogue(catalogue,demande,{sens}));},
    lire_glossaire_client() {const e=espaceDuProjet(projet());return retour(!e || e.type==='neutre'?[]:lireJson(path.join(dossierEspace(e.id),'glossaire.json'),[]));},
    enregistrer_glossaire_client({glossaire}) {const e=espaceDuProjet(projet());exiger(e && e.type!=='neutre','Choisis un espace client ou Moi pour mémoriser le lexique.');
      exiger(Array.isArray(glossaire) && glossaire.length<=500,'Le lexique accepte au plus 500 corrections.');
      const lignes=glossaire.map((x)=>({de:texte(x.de,120),vers:texte(x.vers,120)}));exiger(lignes.every((x)=>x.de&&x.vers),'Chaque correction demande deux orthographes.');
      ecrireJson(path.join(dossierEspace(e.id),'glossaire.json'),lignes);return retour(lignes);},
    associer_collecte({dossier,lien,retirer=false}) {
      const P=projet(),e=lire(P);
      if(retirer===true){delete e.collecte; garder(P,e);return retour(null);}
      exiger(typeof dossier==='string' && dossier.length<=500 && /^(Mon Drive|Drive[s]? partag[ée]s?)\//i.test(dossier) && !dossier.split('/').some((s)=>!s || s==='.' || s==='..' || /[\\:\x00-\x1f]/.test(s)),'Indique le dossier relatif dans ton Drive, par exemple Mon Drive/Tournage.');
      let u;try{u=new URL(lien);}catch{throw new Error('Copie le lien de dossier fourni par Google Drive.');}
      exiger(u.origin==='https://drive.google.com' && !u.username && !u.password && /^\/drive\/(?:u\/\d+\/)?folders\/[\w-]+\/?$/.test(u.pathname),'Copie le lien du dossier sur drive.google.com.');
      const url=u.origin+u.pathname;
      if(e.collecte?.dossier!==dossier || e.collecte.lien!==url)e.collecte={id:randomUUID(),dossier,lien:url,notes:[]};
      garder(P,e);return retour(e.collecte);
    },
    lire_collecte() {return retour(lire(projet()).collecte ?? null);},
    async lister_prises_collecte({rafraichir=false}={}) {
      const P=projet(),c=lire(P).collecte;exiger(c,'Associe un dossier au projet.');
      const {listerDrive}=await import('./drive-medias.mjs');
      return retour(await listerDrive({dossier:c.dossier,rafraichir:rafraichir===true}));
    },
    noter_prise_collecte({id,nom,texte:note}) {
      const P=projet(),e=lire(P),c=e.collecte;
      exiger(c && c.id===id && texte(nom,200) && texte(note,1200) && c.notes.length<1000,'Cette collecte a changé ou la note est vide.');
      c.notes.push({nom:texte(nom,200),texte:texte(note,1200),le:new Date().toISOString()});garder(P,e);return retour({ajoute:true});
    },
    async lire_retention_youtube(a) {
      const P=projet(),rev=cible(P,a),r=await mesurerRetentionYoutube(P,a);
      exiger(projet()===P,'Le projet a changé pendant la lecture de YouTube.');
      outils.importer_retention({...a,points:r.points});
      const e=lire(P);Object.assign(e.retention[rev],{origine:r.chaine,identifiant:r.identifiant,periode:[r.debut,r.fin]});garder(P,e);
      return outils.lire_retention(a);
    },
    lire_controle_livraison(a) { const P=projet();return retour(lireControle(P,a.video,cible(P,a))); },
    async controler_livraison(a) { const P=projet();return retour(await refaireControle(P,a.video,cible(P,a))); },
    async synchroniser_cameras({medias}) {
      const P=projet();exiger(Array.isArray(medias)&&medias.length>=2&&medias.length<=6&&new Set(medias).size===medias.length,'Choisis de deux à six caméras.');const liste=medias.map((id)=>mediaDu(P,id));
      exiger(liste.every((m)=>m.type==='video'),'Chaque caméra doit être un rush vidéo.');
      const resultats=await analyserParolesAngles({action:'angles',fichiers:liste.map((m)=>m.chemin)});
      return retour(liste.map((m,i)=>({media:m.id,nom:m.nom,...resultats[i]})));
    },
    async distinguer_intervenants({media,nombre=2}) {
      const P=projet(),m=mediaDu(P,media);exiger(Number.isInteger(nombre)&&nombre>=1&&nombre<=8,'Choisis de un à huit intervenants.');
      const paroles=passages(lireMots(P,m));exiger(paroles.length,'Transcris ce rush avant de distinguer les voix.');
      exiger(paroles.length<=1000,'Cette analyse accepte mille répliques par rush.');
      const rep=await analyserParolesAngles({action:'voix',chemin:m.chemin,nombre,passages:paroles});
      const e=lire(P);e.intervenants??={};const valides=(e.intervenants[media]??[]).filter((x)=>x.corrige);
      e.intervenants[media]=rep.map((x)=>valides.find((v)=>v.de===x.de&&v.a===x.a)??x);garder(P,e);
      return retour({media,methode:'Regroupement acoustique local, à vérifier à l’écoute.',passages:e.intervenants[media]});
    },
    lire_intervenants({media,nom}){const P=projet();mediaDu(P,media);return retour((lire(P).intervenants?.[media]??[]).filter((x)=>!nom||x.voix===nom));},
    nommer_intervenant({media,de,a,nom}){const P=projet();mediaDu(P,media);const e=lire(P),p=e.intervenants?.[media]?.find((x)=>x.de===de&&x.a===a);
      exiger(p&&texte(nom,80),'Choisis un passage et un nom.');p.voix=texte(nom,80);p.corrige=true;garder(P,e);return retour(p);},
    async conseiller_sur_texte({demande,texte:contenu}) {
      exiger(typeof demande==='string' && demande.trim() && demande.length<=3000 && typeof contenu==='string' && contenu.length<=12000,'Écris une demande et limite le contexte à 12 000 caractères.');
      const {consulterTexteLocal}=await import('./perception.mjs');
      return retour({reponse:await consulterTexteLocal('Tu conseilles le montage en français. Tu reçois uniquement la consigne et le texte choisi par la personne.',JSON.stringify({demande,texte:contenu})),moteur:'Gemma E4B local'});
    },
    regler_protection(a) {
      const P=projet(), d=P.d;
      const protections=[...(d.protections ?? [])];
      if(a.retirer) {
        const i=protections.findIndex((r)=>r.id===a.retirer && r.sequence===d.sequence);exiger(i>=0,'Protection inconnue.');protections.splice(i,1);
      } else {
        exiger(protections.length<500 && ['montage','superpositions','indications'].includes(a.piste) && instant(a.debut) && instant(a.fin) && a.fin>a.debut,'Choisis une piste et un intervalle valide.');
        const portee=a.portee??'tout';exiger(['tout','son','image'].includes(portee),'Choisis ce qui doit rester protégé.');
        protections.push({id:randomUUID(),sequence:d.sequence,piste:a.piste,debut:a.debut,fin:a.fin,portee});
      }
      d.protections=protections;P.sauver();return retour(protections);
    },
    regler_sous_titres(a) {
      const P=projet(), id=P.d.sequence, precedentes=P.d.textes_par_sequence?.[id] ?? {langues:{},active:null,glossaire:[]};
      const etat=structuredClone(precedentes);
      if(a.langue!==undefined){exiger(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(a.langue),'Langue attendue, par exemple fr ou ja.');
        if(a.repliques!==undefined)etat.langues[a.langue]=pistePropre(a.repliques,sequence(P.d).duree);
        exiger(etat.langues[a.langue],'Cette piste de langue est vide.');etat.active=a.langue;}
      if(a.automatique===true)etat.active=null;
      if(a.glossaire!==undefined){exiger(Array.isArray(a.glossaire) && a.glossaire.length<=500,'Glossaire trop long.');etat.glossaire=a.glossaire.map((x)=>({de:texte(x.de,120),vers:texte(x.vers,120)})).filter((x)=>x.de && x.vers);}
      P.d.textes_par_sequence={...P.d.textes_par_sequence,[id]:etat};P.sauver();return retour(etat);
    },
    lire_pistes_texte() { const P=projet();return retour(P.d.textes_par_sequence?.[P.d.sequence] ?? {active:null,langues:{},glossaire:[]}); },
    lire_passages_livres(a) { const P = projet(), rev = cible(P,a), meta = lireJson(path.join(P.racine,'vidéos',a.video.replace(/\.mp4$/i,'.json')));
      return retour({video:a.video,revision:rev,passages:meta?.revision === rev ? meta.passages ?? [] : []}); },
    lister_sequences({avec_plans=false}={}) {
      const P=projet(), liste=listerSequences(P);
      if(!avec_plans)return retour(liste);
      return retour(liste.map((s)=>{
        const contenu=s.ouverte?P.d:P.d.sequences.find((v)=>v.id===s.id);
        const passages=sequence({montage:contenu?.montage ?? [],sortie:contenu?.sortie ?? P.d.sortie}).segs
          .map(({k,it,debut,fin})=>({rang:k+1,id:it.id,type:it.type,titre:it.titre,media:it.media,debut,fin}));
        return {...s,passages};
      }));
    },
    lire_storyboard() { const P = projet(); return retour({sequence: P.d.sequence, cartes: lire(P).storyboards[P.d.sequence] ?? []}); },
    ecrire_storyboard({cartes}) { const P = projet(), e = lire(P); e.storyboards[P.d.sequence] = cartesDu(P, cartes); garder(P, e); return retour(e.storyboards[P.d.sequence]); },
    chercher_prises({texte: demande}) {
      const P = projet(), mots = [...new Set(normaliser(demande).match(/[\p{L}\p{N}]+/gu) ?? [])];
      exiger(mots.length, 'Donne la réplique à retrouver.');
      const prises = [];
      for (const m of P.d.medias) for (const p of passages(lireMots(P, m))) {
        const termes = normaliser(p.texte).match(/[\p{L}\p{N}]+/gu) ?? [];
        const communs = mots.filter((x) => termes.includes(x));
        if (communs.length / mots.length < 0.4) continue;
        const score = Math.round(100 * 2 * communs.length / (mots.length + new Set(termes).size));
        const alertes = defautsSon(m).map((d) => d.court);
        const indices = ['Mots entendus en commun : ' + communs.join(', ')];
        if (alertes.length) indices.push('Son mesuré sur ce rush : '+alertes.join(', '));
        if (/[.!?…。！？]$/.test(p.texte)) indices.push('Fin de phrase transcrite');
        prises.push({media: m.id, nom: m.nom, ...p, score, motif: indices.join(' · ')});
      }
      return retour(prises.sort((a,b) => b.score - a.score).slice(0,50));
    },
    enregistrer_chutier({nom, regle}) {
      const P = projet(), e = lire(P), n = texte(nom, 80);
      exiger(n && regle && (!regle.genre || ['audio','video','image'].includes(regle.genre)), 'Indique un nom et une règle valide.');
      exiger(!regle.jour || jours.includes(regle.jour),'Jour de tournage inconnu.');
      exiger(!regle.cadrage || ['large','moyen','rapproche'].includes(regle.cadrage),'Échelle de cadre inconnue.');
      const r = {nom:n, texte:texte(regle.texte,200), genre:regle.genre || null, inutilise:regle.inutilise === true,
        jour:regle.jour || null,cadrage:regle.cadrage || null,son_a_refaire:regle.son_a_refaire === true};
      e.chutiers = [...e.chutiers.filter((c) => c.nom !== n),r]; exiger(e.chutiers.length <= 100, 'Cent chutiers au maximum.');
      garder(P,e); return retour(r);
    },
    lire_chutiers() {
      const P = projet(), film=deroulerChapitres(P.d), utilises = new Set([...film.montage,...film.superpositions].map((x) => x.media));
      const recherches = new Map();
      const chercher = (m) => { if (!recherches.has(m.id)) recherches.set(m.id, normaliser(m.nom + ' ' + (lireMots(P,m) ?? []).map((w) => w.t).join(' '))); return recherches.get(m.id); };
      return retour(lire(P).chutiers.map((r) => ({...r, medias:P.d.medias.filter((m) => (!r.genre || m.type === r.genre) && (!r.inutilise || !utilises.has(m.id))
        && (!r.jour || jourDeTournage(m)===r.jour) && (!r.cadrage || m.cadrage?.echelle===r.cadrage) && (!r.son_a_refaire || defautsSon(m).length)
        && (!r.texte || chercher(m).includes(normaliser(r.texte)))).map((m) => ({id:m.id, nom:m.nom}))})));
    },
    crediter_media(a) { const P = projet(), m = mediaDu(P,a.media), e = lire(P); e.credits[m.id] = {...e.credits[m.id], ...Object.fromEntries(['auteur','source','licence'].filter((k) => Object.hasOwn(a,k)).map((k) => [k, texte(a[k],500)]))}; garder(P,e); return retour(e.credits[m.id]); },
    lire_credits() { const P = projet();return retour(creditsDuFilm(deroulerChapitres(P.d),lire(P).credits)); },
    lire_prompteur() { const P=projet();return retour({texte:texteALire(P),redaction:redactionPrompteur(P)}); },
    ecrire_prompteur(a) { exiger(typeof a.texte === 'string' && a.texte.trim() && a.texte.length <= 1500, 'Écris un passage de 1 à 1 500 caractères.'); return retour(ecrireTexte(projet(), {moments:[{debut:0,texte:a.texte}]})); },
    lire_contexte_projet() { const {d} = projet(); return retour({titre:d.titre, sequence:d.sequence, brief:d.brief, medias:d.medias.map((m) => ({id:m.id, nom:m.nom})), passages:d.montage.filter((it) => it.media).map(({id,media,entree,sortie}) => ({id,media,entree,sortie}))}); },
    commenter_livraison(a) {
      const P = projet(), revision = cible(P,a), e = lire(P);
      exiger(texte(a.texte) && instant(a.temps) && (a.fin == null || (instant(a.fin) && a.fin >= a.temps)), 'Donne un temps et un commentaire.');
      const c = {id:randomUUID(), video:a.video, revision, temps:a.temps, fin:a.fin ?? null, texte:texte(a.texte), resolu:false};
      exiger(e.commentaires.length < 10000, 'Ce projet contient déjà 10 000 commentaires.');
      e.commentaires.push(c); garder(P,e); return retour(c);
    },
    lire_commentaires(a) { const P = projet(), rev = cible(P,a); return retour(lire(P).commentaires.filter((c) => c.revision === rev)); },
    resoudre_commentaire(a) { const P = projet(), rev = cible(P,a), e = lire(P), c = e.commentaires.find((x) => x.id === a.id && x.revision === rev);
      exiger(c && typeof a.resolu === 'boolean','Commentaire ou statut inconnu.'); c.resolu = a.resolu; garder(P,e); return retour(c); },
    importer_retention(a) { const P = projet(), rev = cible(P,a), e = lire(P);
      exiger(instant(a.duree) && a.duree > 0 && Array.isArray(a.points) && a.points.length >= 2 && a.points.length <= 2000, 'Donne la durée et de 2 à 2 000 points mesurés.');
      let dernier = -1;
      const points = a.points.map((p) => { exiger(instant(p.temps) && p.temps > dernier && p.temps <= a.duree && instant(p.pourcent), 'Point de rétention hors limites ou en désordre.'); dernier = p.temps; return {temps:p.temps,pourcent:p.pourcent}; });
      e.retention[rev] = {video:a.video,revision:rev,duree:a.duree,points}; garder(P,e); return retour({points:points.length}); },
    lire_retention(a) { const P = projet(), rev = cible(P,a), courbe = lire(P).retention[rev]; if (!courbe) return retour({points:[]});
      const {passages}=lireCarte(P,a.video,rev);
      return retour({...courbe,points:courbe.points.map((p,i) => ({...p, source:retrouverSource(passages,p.temps), variation:i ? p.pourcent-courbe.points[i-1].pourcent : null}))}); },
    async exporter_timeline(a) { const P = projet(); return retour(await exporterTimeline(P, a, (d) => creditsDuFilm(d,lire(P).credits))); },
  };
  return outils;
}
