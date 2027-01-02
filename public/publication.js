// Dérush — après le montage, avant la publication : le tableau d'analyse de viralité, le plan de partage, et le guide
// pour relier ses réseaux (Treg). Ce fichier ne fait qu'afficher : les mesures, l'IA et la publication sont côté serveur
// (lib/publication.mjs, lib/conseil.mjs, lib/treg.mjs).
//
//   const pub = creerPublication({api, note, esc, ic, ill, logo, …});   // les outils de l'interface (voir app.js)
//   pub.ouvrir(nom, 'analyse' | 'partage')    l'écran « Avant de publier » pour une vidéo finie
//   pub.ouvrir(nom, 'analyse', {lancer: true})  le même, et l'analyse part tout de suite si la vidéo n'a pas de note
//   pub.guideTreg()                            le guide « Relier mes réseaux », en trois gestes
import {inscription} from './services.js';
import {lectureFilm} from './publication-longue.js';
import {tracerRythme} from './rythme-film.js';

const RESEAUX = {tiktok: 'TikTok', instagram: 'Instagram Reels', youtube: 'YouTube Shorts', linkedin: 'LinkedIn'};
const NOMS_COURTS = {tiktok: 'TikTok', instagram: 'Reels', youtube: 'Shorts', linkedin: 'LinkedIn'};
const GAINS = {fort: 'Gros effet', moyen: 'Effet moyen', 'léger': 'Petit plus'};
/** La couleur d'une note sur 10 : verte à partir de 8, braise à partir de 6, rouge en dessous. */
export const couleurNote = (n) => (n == null ? 'gris' : n >= 8 ? 'vert' : n >= 6 ? 'braise' : 'rouge');
/** Le mot d'une note sur 100 : le même ici et sur le bouton de note de la conversation (app.js). */
export const motScore = (s) => (s >= 80 ? 'Prête à partir' : s >= 65 ? 'Bien partie' : s >= 50 ? 'À resserrer' : 'À retravailler');

export function creerPublication(o) {
  const {api, note, esc, ic, ill, JETON} = o;
  const logo=(k,...args)=>o.logo(k==='youtube'&&longue()?'youtube-film':k,...args);
  const hoteDe = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const virgule = (n) => String(n).replace('.', ',');
  const temps = (s) => `${s>=3600?Math.floor(s/3600)+':':''}${String(Math.floor(s / 60)%60).padStart(2,'0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const ouvrirLien = (url) => { if (!/^https?:\/\//.test(url)) return; if (o.NATIF) o.natif('ouvrir', {url}); else window.open(url, '_blank', 'noopener'); };
  const hote = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

  let el = null; // l'écran, quand il est ouvert
  const S = {video: null, videos: [], onglet: 'analyse', analyse: null, plan: null, treg: null, reseau: 'tiktok', minuterie: 0, cle: '', enregistrement: 0, attente: null, choix: null, visibilite: 'unlisted', consigne: '', envoi: false,
    couv: null, couvOuvert: false, avis: {}, motOuvert: null};
  const lire = (k, d) => o.prefs?.lire(k, d) ?? d;
  const ecrire = (k, v) => o.prefs?.ecrire(k, v);

  const longue=()=>S.longue===true;
  const nomCourt=k=>k==='youtube'&&longue()?'YouTube':NOMS_COURTS[k]??k;
  const rapport=lectureFilm({esc,ic,temps,planche:n=>'/planche?video='+encodeURIComponent(S.video)+'&nom='+n+'&j='+JETON+'&v='+encodeURIComponent(S.videos.find(v=>v.nom===S.video)?.revision??'')});
  const recherche=()=>`<label class="pa-web"><input type="checkbox" data-pa-web ${S.web?'checked':''}>${longue()?'Vérifier les guides YouTube et comparer des vidéos publiques':'Chercher les tendances sur le web'}</label>`;
  function format(long) {
    S.longue=long;
    const bouton=el&&$('.pa-onglets [data-onglet="analyse"]',el);
    if(bouton)bouton.innerHTML=ic('eclair')+(long?'Analyse':'Note');
    S.reseau=long?'youtube':'tiktok';
    const preference=lire(long?'partage.film':'partage.reseaux',long?['youtube']:['tiktok','instagram','youtube']);
    S.choix=new Set((Array.isArray(preference)?preference:[]).filter(k=>Object.hasOwn(RESEAUX,k)));
    if (!S.choix.size) S.choix.add(long?'youtube':'tiktok');
  }
  // ——— ouverture, fermeture ———
  async function ouvrir(nom = null, onglet = 'analyse', {lancer: aussitot = false} = {}) {
    let videos,projet;
    try { ({videos,projet_attendu:projet} = await api('GET', '/api/publication/videos')); } catch (e) { return note(e.message, true); }
    if (!videos.length) return note('Crée d’abord une vidéo : demande-la à ton IA, ou clique sur « Créer la vidéo ».', true);
    S.projet=projet;
    S.videos = videos;
    S.video = videos.find((v) => v.nom === nom)?.nom ?? videos[0].nom;
    S.onglet = onglet === 'partage' ? 'partage' : 'analyse';
    S.analyse = S.plan = null;
    S.cle = '';
    S.web=lire('partage.web',true)!==false;
    S.visibilite = lire('publier.visibilite', 'unlisted');
    fermer(true);
    el = document.createElement('div');
    el.className = 'pub-atelier';
    el.innerHTML = `<header class="pa-barre">
        <button class="icone-btn" data-pa="fermer" title="Revenir au montage (Échap)">${ic('retour')}</button>
        <div class="pa-titre"><b>Avant de publier</b><span id="pa-video"></span></div>
        <span class="espace"></span>
        <div class="segmente pa-onglets"><button data-onglet="analyse">${ic('eclair')}Note</button><button data-onglet="partage">${ic('publier')}Partage</button></div>
        <button class="btn petit" data-pa="calendrier" title="Calendrier de publication">${ic('horloge')}Calendrier</button>
        <button class="btn petit" data-pa="miniature">${ic('image')}Miniature</button>
        <span class="espace"></span>
        <button class="icone-btn" data-pa="fermer" title="Fermer (Échap)">${ic('fermer')}</button>
      </header>
      <div class="pa-corps">
        <aside class="pa-gauche"><div class="pa-ecran"><video id="pa-lecteur" controls playsinline preload="auto"></video></div><div id="pa-choix"></div><div id="pa-reperes"></div></aside>
        <main class="pa-droite" id="pa-contenu"></main>
      </div>`;
    document.body.append(el);
    el.addEventListener('click', clic);
    el.addEventListener('input', saisie);
    el.addEventListener('change', saisie);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('.pp-ajout')) { e.preventDefault(); ajouterHashtag(e.target); }
      if (e.key === 'Enter' && e.target.matches('[data-pa-mot]')) { e.preventDefault(); e.target.closest('.pa-avis')?.querySelector('[data-pa="avis-mot-ok"]')?.click(); }
    });
    document.addEventListener('keydown', echap, true);
    await changerVideo(S.video);
    // « Faire noter ma vidéo » : un clic suffit. L'analyse part dès l'ouverture, si cette vidéo n'en a pas encore
    // et qu'une IA est branchée (sinon l'écran propose de la brancher).
    // Un film laisse le choix entre mesures locales et conseil, ainsi que l’accès au web.
    const duree=S.videos.find(v=>v.nom===S.video)?.duree;
    if (aussitot && !longue() && Number.isFinite(duree) && duree>0 && duree<=180 && el && S.analyse?.etat === 'rien' && o.iaPrete?.()) await lancer('analyse');
  }
  function fermer(silence = false) {
    clearTimeout(S.minuterie);
    envoyerRetouches().catch((e) => note(e.message, true));
    document.removeEventListener('keydown', echap, true);
    if (!el) return;
    $('#pa-lecteur', el)?.pause();
    el.remove();
    el = null;
    if (!silence) o.surFermeture?.();
  }
  function echap(e) {
    if (!el || e.key !== 'Escape' || o.feuilleOuverte?.()) return;
    if (e.target.matches?.('input, textarea')) return e.target.blur();
    e.stopPropagation();
    fermer();
  }
  async function changerVideo(nom) {
    if(S.attente)envoyerRetouches().catch(e=>note(e.message,true));
    S.video = nom;
    S.classique = false;
    S.consigne='';
    format(!!S.videos.find(v=>v.nom===nom)?.longue);
    S.analyse = S.plan = null;
    S.cle = '';
    S.couv = null;
    S.couvOuvert = false;
    S.avis = {};
    S.motOuvert = null;
    api('GET', `/api/publication/avis?video=${encodeURIComponent(nom)}`).then((r) => { if (S.video === nom) { S.avis = r.avis ?? {}; if((S.onglet==='analyse'?S.analyse:S.plan)?.etat==='fini'){S.cle='';rendre();} } }).catch(() => {});
    api('GET', `/api/publication/couvertures?video=${encodeURIComponent(nom)}`).then((r) => { if (S.video === nom) { S.couv = r; if (S.onglet === 'partage' && S.plan?.etat==='fini'){S.cle='';rendre();} } }).catch(() => {});
    const v = S.videos.find((x) => x.nom === nom) ?? {};
    $('#pa-video', el).textContent = `${v.titre ?? 'Ta vidéo'}${v.duree ? ` · ${temps(v.duree)}` : ''}${v.largeur ? ` · ${v.largeur} × ${v.hauteur}` : ''}`;
    const lecteur = $('#pa-lecteur', el);
    lecteur.src = `/video?nom=${encodeURIComponent(nom)}&j=${JETON}`;
    // une image de la vidéo plutôt qu'un écran noir
    lecteur.addEventListener('loadedmetadata', () => {
      if(S.video!==nom)return;
      if(lecteur.duration>180&&!longue()){format(true);rendre(true);}
      lecteur.parentElement.classList.toggle('large',lecteur.videoWidth>lecteur.videoHeight);
      lecteur.currentTime = Math.min(1, (lecteur.duration || 3) / 3); }, {once: true});
    lecteur.parentElement.classList.toggle('large', (v.largeur ?? 9) > (v.hauteur ?? 16));
    // Deux exports d'un même projet peuvent avoir le même titre.
    const titres=new Map();
    for(const x of S.videos)titres.set(x.titre,(titres.get(x.titre)??0)+1);
    const intitule=x=>titres.get(x.titre)>1?x.nom:x.titre??x.nom;
    $('#pa-choix', el).innerHTML = S.videos.length > 1 ? `<label class="pa-autre"><span>Vidéo</span><select data-pa="video">${S.videos.map((x) => `<option value="${esc(x.nom)}"${x.nom === nom ? ' selected' : ''}>${esc(intitule(x))}${x.analyse ? ` · ${esc(x.analyse.score)}/100` : ''}</option>`).join('')}</select></label>` : '';
    await relire();
  }
  /** Relit l'état de l'analyse et du plan ; pendant qu'un des deux travaille, on revient toutes les 1,2 s. */
  async function relire() {
    clearTimeout(S.minuterie);
    if (!el) return;
    const nom = S.video;
    const v = encodeURIComponent(nom);
    try {
      const [a, p] = await Promise.all([api('GET', `/api/publication/analyse?video=${v}&courbe=1`), api('GET', `/api/publication/plan?video=${v}`)]);
      // une autre vidéo a été choisie pendant cette lecture : la sienne est déjà partie, celle-ci ne pose rien
      // (sinon la note ou le plan de l'ancienne vidéo restait sous la nouvelle, et « Publier » partait avec ses textes)
      if (!el || S.video !== nom) return;
      if((a.longue||p.longue)&&!longue())format(true);
      S.analyse = a;
      // pendant qu'on retouche un plan fini, on ne le remplace pas par ce qui revient du serveur
      if (!(S.plan?.etat === 'fini' && p.etat === 'fini')) S.plan = p;
    } catch (e) { note(e.message, true); }
    if (!S.treg) api('GET', '/api/treg').then((t) => { S.treg = t; if (el && S.onglet === 'partage' && S.plan?.etat==='fini') rendre(); }).catch(() => {});
    rendre();
    const travaille = (x) => ['mesures', 'ia'].includes(x?.etat);
    if (travaille(S.analyse) || travaille(S.plan)) S.minuterie = setTimeout(relire, 1200);
  }

  // ——— affichage ———
  function rendre(force = false) {
    if (!el) return;
    $$('.pa-onglets button', el).forEach((b) => b.classList.toggle('actif', b.dataset.onglet === S.onglet));
    rendreReperes();
    const x = S.onglet === 'analyse' ? S.analyse : S.plan;
    const cle = JSON.stringify([S.onglet, S.video, x?.etat, x?.etapes?.at(-1), x?.erreur, !!x?.mesures, S.onglet === 'partage' ? [S.reseau, [...S.choix], S.treg?.pret, S.treg?.jeton, S.treg?.verification?.le] : x?.resultat?.cree_le, longue(),o.iaPrete?.(), !!o.claude?.()?.en_cours]);
    const actif = document.activeElement;
    // un champ en cours de saisie n'est jamais redessiné sous les doigts
    if (!force && (cle === S.cle || (actif && el.contains(actif) && actif.matches('textarea, input')))) return majTemps();
    S.cle = cle;
    const haut = $('#pa-contenu', el).scrollTop;
    const proposer = !longue() && o.reels && (S.onglet === 'analyse' || S.choix.has('instagram'));
    const invitation = proposer ? `<div class="re-invitation"><div>${logo('instagram',22)}<b>Reels d’essai</b></div>
      <span>Tester une autre version auprès de non-abonnés ?</span>
      <button class="btn petit" data-pa="variante-reel">${ic('dupliquer')}Créer une variante</button></div>` : '';
    $('#pa-contenu', el).innerHTML = invitation + (S.onglet === 'analyse' ? htmlAnalyse() : htmlPartage());
    tracerRythme(el,S.analyse?.mesures,temps);
    $('#pa-contenu', el).scrollTop = haut;
    majTemps();
  }
  function majTemps() {
    const x = S.onglet === 'analyse' ? S.analyse : S.plan;
    const t = $('#pa-temps', el);
    if (t && x) t.textContent = x.depuis_s >= 60 ? `${Math.floor(x.depuis_s / 60)} min ${String(x.depuis_s % 60).padStart(2, '0')}` : `${x.depuis_s} s`;
  }
  function rendreReperes() {
    const m = S.analyse?.mesures;
    const zone = $('#pa-reperes', el);
    const cle = JSON.stringify(m?.reperes ?? null);
    if (zone.dataset.cle === cle) return;
    zone.dataset.cle = cle;
    zone.innerHTML = m ? `<h4>Mesuré sur ta vidéo</h4><ul class="pa-liste-reperes">${m.reperes.map((r) => `<li class="${esc(r.etat)}" title="${esc(r.detail)}"><i></i><span>${esc(r.nom)}</span><b>${esc(r.valeur)}</b></li>`).join('')}</ul>
      ${m.premiere_phrase ? `<p class="pa-phrase"><small>Ta première phrase</small>« ${esc(m.premiere_phrase)} »</p>` : ''}` : '';
  }
  const etapesHtml = (x) => `<ul class="pa-etapes">${(x.etapes ?? []).slice(-7).map((e, i, l) => `<li class="${i === l.length - 1 ? 'en-cours' : 'fait'}">${ic(i === l.length - 1 ? (e.icone ?? 'etincelle') : 'coche')}<span>${esc(e.texte)}</span></li>`).join('')}</ul>`;
  const boutonIA = (libelle, action) => (o.iaPrete?.()
    ? `<button class="btn claude grand" data-pa="${action}">${ic('etincelle', 'plein')}<span>${libelle}</span></button><small class="pa-avec">Avec ${esc(o.nomIA())} · qualité ${action === 'analyser' && o.qualiteIA?.() === 'max' ? 'Maximum' : esc(o.nomQualite?.() ?? 'Soigné')}</small>`
    : `<button class="btn claude grand" data-pa="connexions">${ic('prise')}<span>Brancher mon IA</span></button><small class="pa-avec">L’analyse et le plan sont faits par ton IA (Claude, Codex ou Gemini) : branches-en une, en un clic.</small>`);

  function htmlAnalyse() {
    const a = S.analyse;
    if (!a) return '';
    const mesurer=longue()&&!a.mesures?'<button class="btn" data-pa="mesurer-film">Mesurer sur cet ordinateur</button><small class="pa-avec">Images, rythme et son. Aucun compte IA ni recherche web.</small>':'';
    const reperes=longue()&&a.mesures?.film&&!a.resultat?rapport.passages({},a.mesures):'';
    if (a.etat === 'erreur') return `<div class="pa-vide">${ic('attention')}<h2>${a.local?'Mesure interrompue':'La note n’a pas abouti'}</h2><p>${esc(a.erreur ?? '')}</p>
      ${a.delai_depasse && a.mesures ? '<p>Les mesures de ta vidéo sont conservées. Tu peux reprendre sans refaire le montage.</p>' : ''}
      ${a.precedent?.score != null ? `<p>Dernière note de cette vidéo · ${esc(a.precedent.score)}/100</p>` : ''}
      ${mesurer}${recherche()}${boutonIA(a.local?'Analyser mon film':'Réessayer', 'analyser')}
      ${a.delai_depasse && o.iaPrete?.() ? `<button class="btn" data-pa="analyser-rapide">${ic('eclair')}Note rapide sans recherche web</button><small class="pa-avec">Pour cette analyse seulement. Tes réglages restent les mêmes.</small>` : ''}</div>${reperes}`;
    if (a.etat === 'mesures' || a.etat === 'ia') {
      return `<div class="pa-travail"><div class="pa-bobine">${ill('bobine')}</div>
        <h2>${a.etat === 'mesures' ? 'Dérush mesure ta vidéo' : `${esc(a.nom_ia ?? o.nomIA())} regarde ta vidéo`}</h2>
        <p>${a.etat === 'mesures' ? 'Dérush prépare les images et mesure le son, le rythme et la durée de ta vidéo.'
          : `Ton IA regarde les images et s’appuie sur les mesures et les paroles disponibles. ${a.web === false ? 'Elle travaille sans recherche web.' : 'Elle vérifie aussi les tendances du moment.'}`}</p>
        ${a.mesures ? `<figure class="pa-planche"><img src="/planche?video=${encodeURIComponent(S.video)}&nom=accroche&j=${JETON}&t=${Date.now() >> 14}" alt=""><figcaption>${longue()?'Six images de l’ouverture, sur 30 secondes au plus':'Tes trois premières secondes, telles que l’IA les voit'}</figcaption></figure>` : ''}
        ${etapesHtml(a)}
        <div class="pa-pied-travail"><span id="pa-temps"></span><button class="btn petit" data-pa="arreter-analyse">Arrêter</button></div></div>`;
    }
    const r = a.resultat;
    if(!r&&reperes) return `<section class="pa-bloc">
      <div class="pa-bloc-tete"><h3>Mesures sur cet ordinateur</h3></div>
      <p>Clique sur un temps pour revoir le passage. Compare les moments calmes et les plus denses avec le récit que tu veux raconter.</p></section>
      ${reperes}${rapport.courbe(a.courbe)}
      <section class="pa-vide pa-entree-film">
        <h2>Demander aussi un avis sur le montage</h2>
        <p>Ton IA s’appuie sur ces mesures et les paroles disponibles pour te proposer des corrections.</p>
        ${recherche()}${boutonIA('Analyser mon film','analyser')}</section>`;
    if(!r && longue()) return `<div class="pa-vide pa-entree-film">${logo('youtube',54)}
      <h2>Comment ton film tient-il la distance ?</h2>
      <p>Dérush parcourt le film par parties. Ton IA compare l’ouverture à la promesse, suit les changements de rythme et vérifie ce que la fin apporte au public.</p>
      <ul class="pa-promesses"><li>${ic('coche')}Images des 30 premières secondes, du milieu et de la fin</li>
        <li>${ic('coche')}Mesures du son, des silences et des changements de plan</li>
        <li>${ic('coche')}Huit critères de montage et des passages à revoir</li></ul>
      <p>La note est un avis de montage. Seul YouTube Studio mesure la rétention après publication.</p>
      ${mesurer}${rapport.courbe(a.courbe)}${recherche()}${boutonIA('Analyser mon film','analyser')}</div>`;
    if (!r) {
      return `<div class="pa-vide"><div class="pa-jauge demo" style="--p:72"><svg viewBox="0 0 120 120"><circle class="fond" cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52"/></svg><div><b>?</b></div></div>
        <h2>Fais noter ta vidéo avant de la publier</h2>
        <p>Ton IA regarde ta vidéo comme le ferait un monteur qui connaît les réseaux : l’accroche, le rythme, le son, les textes, la fin. Elle lui donne une note sur 100, te dit quoi changer, dans l’ordre, et tu peux lui demander de le faire d’un clic.</p>
        <ul class="pa-promesses"><li>${ic('coche')}Des constats appuyés sur ta vidéo : des mesures, tes phrases, tes images</li><li>${ic('coche')}Des repères datés sur TikTok, Instagram et YouTube, et les tendances du moment</li><li>${ic('coche')}Une estimation honnête : personne ne peut promettre des vues</li></ul>
        ${recherche()}${boutonIA('Faire noter ma vidéo', 'analyser')}</div>`;
    }
    const axes = a.axes.map((d) => ({...d, ...(r.axes.find((x) => x.id === d.id) ?? {})}));
    const demandes = r.priorites.filter((p) => p.demande);
    return `<section class="pa-resume">
        <div class="pa-jauge ${couleurNote(r.score / 10)}" style="--p:${Number(r.score) || 0}"><svg viewBox="0 0 120 120"><circle class="fond" cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52"/></svg><div><b>${esc(r.score ?? '–')}</b><small>sur 100</small></div></div>
        <div class="pa-verdict"><h2>${esc(motScore(r.score ?? 0))}</h2><p>${esc(r.verdict)}</p>
          <div class="pa-reseaux">${(longue()?['youtube']:['tiktok', 'instagram', 'youtube']).map((k) => `<span class="pa-reseau" title="${esc(r.reseaux[k]?.pourquoi ?? '')}">${logo(k, 22)}<b class="${couleurNote(r.reseaux[k]?.note)}">${r.reseaux[k]?.note != null ? esc(virgule(r.reseaux[k].note)) : '–'}</b><small>${esc(nomCourt(k))}</small></span>`).join('')}</div></div>
      </section>
      ${r.priorites.length ? `<section class="pa-bloc"><div class="pa-bloc-tete"><h3>À faire en premier</h3>${demandes.length > 1 ? `<button class="btn petit" data-pa="tout-demander" title="Met les ${demandes.length} demandes dans le message à ton IA">${ic('etincelle', 'plein')}Tout demander à ${esc(o.nomIA())}</button>` : ''}</div>
        <ol class="pa-priorites">${r.priorites.map((p, i) => `<li><span class="num">${i + 1}</span><div><b>${esc(p.titre)}</b><small class="gain ${p.gain === 'fort' ? 'fort' : ''}">${GAINS[p.gain] ?? ''}</small>${avisHtml(`priorite-${i}`)}</div>${p.demande ? `<button class="btn petit claude-doux" data-pa="demander" data-priorite="${i}">${ic('etincelle', 'plein')}Demander</button>` : ''}</li>`).join('')}</ol></section>` : ''}
      ${longue()?rapport.passages(r,a.mesures)+rapport.courbe(a.courbe,r.courbe_utilisee):''}
      <section class="pa-bloc"><div class="pa-bloc-tete"><h3>Les huit points regardés</h3></div>
        <div class="pa-axes">${axes.map((x) => `<article class="pa-axe ${couleurNote(x.note)}">
          <header><div><b>${esc(x.nom)}</b><small>${esc(x.sous)}</small></div><span class="pa-note">${x.note != null ? esc(virgule(x.note)) : '–'}<small>/10</small></span></header>
          <div class="pa-regle"><i style="width:${(x.note ?? 0) * 10}%"></i></div>
          ${x.constat ? `<p class="constat">${esc(x.constat)}</p>` : ''}
          ${x.conseil ? `<p class="conseil">${ic('baguette')}<span>${esc(x.conseil)}</span></p>` : x.note != null && x.note >= 7.5 ? `<p class="conseil bon">${ic('coche')}<span>Rien à changer ici.</span></p>` : ''}
          ${x.demande ? `<button class="btn petit claude-doux" data-pa="demander" data-axe="${x.id}">${ic('etincelle', 'plein')}Demander à ${esc(o.nomIA())}</button>` : ''}
          ${x.conseil || x.constat ? avisHtml(`axe-${x.id}`) : ''}
        </article>`).join('')}</div></section>
      ${r.tendances.length ? `<section class="pa-bloc"><div class="pa-bloc-tete"><h3>Pistes datées à tester</h3></div><ul class="pa-tendances">${r.tendances.map((t) => `<li><b>${esc(t.titre)}</b>${t.observation ? `<p>${esc(t.observation)}</p>` : ''}${t.detail ? `<p>${esc(t.detail)}</p>` : ''}<button class="pa-source" data-lien="${esc(t.source)}">${ic('lien')}${esc(hote(t.source))}${t.date ? ` · ${esc(t.date)}` : ''}</button></li>`).join('')}</ul></section>` : ''}
      ${longue()?rapport.veille(r):''}
      ${r.limites ? `<p class="pa-limites">${ic('aide')}<span><b>Ce que cette analyse ne sait pas.</b> ${esc(r.limites)}</span></p>` : ''}
        <footer class="pa-pied"><small>Analyse de ${esc({codex: 'Codex', gemini: 'Gemini'}[r.moteur] ?? 'Claude')}${r.modele?' · '+esc(r.modele):''}${r.effort?' · '+esc(r.effort):''}${r.web === false ? ' · sans recherche web' : ''}, ${new Date(r.cree_le).toLocaleString('fr-FR', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'})}. Cette estimation aide à retoucher le montage. Les vues dépendent du public.</small><span class="espace"></span>
        <button class="btn" data-pa="copier-rapport" title="Tout le rapport en texte : à garder, à envoyer, à coller où tu veux">${ic('copier')}Copier le rapport</button><button class="btn" data-pa="copier-agent" title="Un plan de travail prêt à coller à une autre IA : où est la vidéo, quoi changer, dans quel ordre">${ic('copier')}Pour une autre IA</button>
        ${recherche()}<button class="btn" data-pa="analyser" title="Après une retouche, ou pour un autre avis">Refaire la note</button><button class="btn principal" data-onglet="partage">Passer au partage${ic('img-plus')}</button></footer>`;
  }
  /** L'avis sur un conseil : 👍 (utile), 👎 (pas d'accord), un mot. Gardé dans le carnet : l'IA s'en souvient. */
  function avisHtml(quoi) {
    const x = S.avis?.[quoi];
    const ouvert = S.motOuvert === quoi;
    return `<div class="pa-avis" data-quoi="${esc(quoi)}">
      <button class="cl-pouce oui${x?.note > 0 ? ' actif' : ''}" data-pa="avis" data-n="1" title="${x?.note > 0 ? 'Retirer mon avis' : 'Conseil utile : ton IA s’en souviendra'}">${ic('pouce')}</button><button class="cl-pouce non${x?.note < 0 ? ' actif' : ''}" data-pa="avis" data-n="-1" title="${x?.note < 0 ? 'Retirer mon avis' : 'Pas d’accord : ton IA ne le reproposera pas tel quel'}">${ic('pouce', 'bas')}</button>
      ${ouvert ? `<span class="pa-mot"><input class="entree" data-pa-mot maxlength="400" value="${esc(x?.mot ?? '')}" placeholder="Ce que tu en penses (ton IA le retiendra)"><button class="btn petit bleu" data-pa="avis-mot-ok">OK</button></span>`
        : `<button class="pa-mot-btn" data-pa="avis-mot" title="Écrire ce que tu en penses">${x?.mot ? `« ${esc(x.mot)} »` : `${ic('bulle')}Un mot`}</button>`}
    </div>`;
  }
  /** La couverture : l'image choisie (ou conseillée), et le choix parmi plusieurs images, l'instant du lecteur ou une image à soi. */
  function couvHtml(x) {
    const c = S.couv?.choisie;
    const quand = c?.choisie_le ? Date.parse(c.choisie_le) : 0;
    const mini = c ? `<span class="pp-couv-mini"><img src="/couverture?video=${encodeURIComponent(S.video)}&choisie=1&j=${JETON}&v=${quand}" alt=""></span>` : ic('image');
    const titre = c ? (c.source === 'miniature' ? esc(c.nom_image || 'Ta miniature') : c.source === 'image' ? 'Ton image' : `À ${temps(c.instant_s)}`) : x.couverture.instant_s != null ? `Conseillée à ${temps(x.couverture.instant_s)}` : 'Au choix';
    return `<div class="pp-carte pp-couv">${mini}<div><small>L’image de couverture</small><b>${titre}${x.couverture.texte ? ` · « ${esc(x.couverture.texte)} »` : ''}</b>
      <p class="pp-couv-actions"><button class="btn petit${c ? '' : ' bleu'}" data-pa="couv-choisir">${ic('image')}${c ? 'Changer' : 'Choisir'}</button>${c ? `<button class="btn petit" data-pa="couv-montrer" title="L’image est rangée à côté de ta vidéo">${ic('dossier')}Ouvrir l’emplacement du fichier</button>` : x.couverture.instant_s != null ? `<button class="btn petit" data-pa="voir-couverture" data-t="${esc(x.couverture.instant_s)}">${ic('oeil')}La voir</button>` : ''}</p>
      ${c ? '<p class="dim">Elle part avec ta publication ; sinon, pose-la toi-même dans l’app.</p>' : ''}</div></div>`;
  }
  function couvChoixHtml() {
    if (!S.couvOuvert) return '';
    const c = S.couv?.choisie;
    const images = S.couv?.images;
    return `<div class="pp-couv-choix"><div class="pp-couv-tete"><b>Choisis ta couverture</b><small>Une image de la vidéo, celle du lecteur, ou la tienne</small><span class="espace"></span><button class="icone-btn" data-pa="couv-fermer" title="Fermer">${ic('fermer')}</button></div>
      ${images ? `<div class="pp-couv-images">${images.map((im) => `<button class="pp-couv-img${c?.source === 'video' && Math.abs(c.instant_s - im.t) < 0.05 ? ' actif' : ''}" data-pa="couv-prendre" data-t="${im.t}" title="${im.conseil ? 'Conseillée par ton IA · ' : ''}À ${temps(im.t)}"><img src="/couverture?video=${encodeURIComponent(S.video)}&t=${im.t.toFixed(1)}&j=${JETON}" alt="" loading="lazy" draggable="false">${im.conseil ? `<i title="Conseillée par ton IA">${ic('etincelle', 'plein')}</i>` : ''}<small>${temps(im.t)}</small></button>`).join('')}</div>`
        : `<p class="dim pp-couv-attente">${ic('horloge')}Dérush tire les images de ta vidéo…</p>`}
      <div class="pp-couv-bas"><button class="btn petit" data-pa="couv-lecteur" title="Arrête la vidéo à gauche sur l’image que tu veux, puis clique ici">${ic('lire')}Prendre l’image du lecteur</button><button class="btn petit" data-pa="couv-fichier" title="Une image de ton ordinateur (PNG, JPEG…)">${ic('img-plus')}Mon image…</button></div>
    </div>`;
  }

  function htmlPartage() {
    const p = S.plan;
    if (!p) return '';
    const copierCredits=longue()&&p.credits?.length?`<button class="btn petit" data-pa="copier-credits">${ic('copier')}Copier les crédits complets (${esc(p.credits.length)})</button>`:'';
    const local=longue()?'<button class="btn" data-pa="plan-local">Ouvrir un brouillon YouTube sans IA</button>'+copierCredits:
      S.choix.has('instagram')?'<button class="btn" data-pa="plan-reel">Écrire ma légende d’essai sans IA</button>':'';
    const choixReseaux = `<div class="pp-choix">${Object.entries(RESEAUX).map(([k, n]) => `<button class="pp-reseau${S.choix.has(k) ? ' actif' : ''}" data-choix="${k}">${logo(k, 30)}<b>${k==='youtube'&&longue()?'YouTube · Film':n}</b><i class="coche">${ic('coche')}</i></button>`).join('')}</div>`;
    if (p.etat === 'erreur') return `<div class="pa-vide">${ic('attention')}<h2>Le plan n’a pas abouti</h2><p>${esc(p.erreur ?? '')}</p>${choixReseaux}${recherche()}${boutonIA('Réessayer', 'planifier')}${local}</div>`;
    if (p.etat === 'mesures' || p.etat === 'ia') {
      return `<div class="pa-travail"><div class="pa-bobine">${ill('bobine')}</div><h2>${esc(p.nom_ia ?? o.nomIA())} prépare ta publication</h2>
        <p>Une légende qui parle comme toi, les bons hashtags, le bon moment et l’image de couverture, réseau par réseau. Tu relis tout avant que quoi que ce soit parte.</p>
        ${etapesHtml(p)}<div class="pa-pied-travail"><span id="pa-temps"></span><button class="btn petit" data-pa="arreter-plan">Arrêter</button></div></div>`;
    }
    const plan = p.plan;
    if (!plan) {
      return `<div class="pa-vide"><div class="pp-eventail">${['tiktok', 'instagram', 'youtube', 'linkedin'].map((k, i) => `<span style="--i:${i}">${logo(k, 46)}</span>`).join('')}</div>
        <h2>${longue()?'Prépare la sortie de ton film':'Prépare ta publication'}</h2>
        <p>${longue()?'Ton IA propose des titres, des idées de miniature, une description, des chapitres et une invitation. Dérush conserve les sources associées au film. Tu peux aussi préparer des annonces pour les autres réseaux.':'Choisis tes réseaux. Ton IA écrit pour chacun la légende, les hashtags, le bon moment et l’image de couverture, avec une stratégie pour faire circuler la vidéo. Tu relis, tu corriges, puis tu publies d’un clic.'}</p>
        ${choixReseaux}
        <label class="champ pp-consigne"><span>Un mot pour ${esc(o.nomIA())} (facultatif)</span><textarea data-pa-consigne rows="2" placeholder="Le ton, un appel à l’action, une mention, des mots à mettre…">${esc(S.consigne)}</textarea></label>
        ${recherche()}${boutonIA('Préparer ma publication', 'planifier')}${local}</div>`;
    }
    const cles = Object.keys(plan.reseaux).filter(k=>Object.hasOwn(RESEAUX,k));
    if (!cles.length) return '<p>Prépare un nouveau plan de partage.</p>';
    if (!cles.includes(S.reseau)) S.reseau = plan.strategie.premier_reseau && cles.includes(plan.strategie.premier_reseau) ? plan.strategie.premier_reseau : cles[0];
    const film=longue()&&S.reseau==='youtube';
    const x = plan.reseaux[S.reseau];
    const R = p.reseaux_possibles[S.reseau];
    const s = plan.strategie;
    const v = S.treg?.verification;
    const pretTreg = !!S.treg?.pret;
    // YouTube a besoin de la clé Treg (le connecteur du compte Claude ne lui suffit pas : voir lib/youtube.mjs)
    const cleTreg = !!S.treg?.jeton;
    const relie = (k) => (k === 'youtube' && !cleTreg ? false : v?.ok ? !!v.reseaux?.[k] : pretTreg);
    const aPublier = cles.filter((k) => S.choix.has(k));
    const youtubeSansCle = aPublier.includes('youtube') && !cleTreg && !!S.treg;
    const rienAPublier = youtubeSansCle && aPublier.length === 1; // YouTube seul, sans la clé : inutile de déranger l'IA
    const occupe = !!o.claude?.()?.en_cours;
    const essai = aPublier.includes('instagram') && !S.classique;
    const sansTreg = k => essai && k==='instagram';
    const indication = k => sansTreg(k) ? 'Essai dans Instagram ou avec un compte Meta professionnel' : relie(k) ? 'Relié à Treg' : k === 'youtube' && !cleTreg ? 'YouTube a besoin de ta clé Treg' : 'Pas encore relié dans Treg';
    return `<section class="pp-strategie"><h3>${ic('eclair')}${plan.moteur==='local'?(longue()?'Fiche YouTube':'Brouillon Instagram'):'La stratégie'}</h3><p>${esc(s.resume)}</p>
        ${s.ordre.length > 1 ? `<div class="pp-ordre"><small>Dans cet ordre</small>${s.ordre.map((k, i) => `<span>${i ? ic('img-plus') : ''}${logo(k, 20)}${esc(nomCourt(k))}</span>`).join('')}</div>` : ''}
        ${s.rythme ? `<p class="pp-rythme">${esc(s.rythme)}</p>` : ''}
        ${s.apres.length ? `<details class="pp-apres"><summary>${essai?'Suivi de l’essai à 24 h et 72 h':longue()?'À vérifier après publication':'Dans l’heure qui suit la publication'}</summary><ul>${s.apres.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}
        ${plan.a_eviter.length ? `<details class="pp-apres"><summary>À éviter avec cette vidéo</summary><ul>${plan.a_eviter.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}</section>
      <nav class="pp-onglets">${cles.map((k) => `<button data-reseau="${esc(k)}"${k === S.reseau ? ' class="actif"' : ''}>${logo(k, 22)}<span>${esc(nomCourt(k))}</span>${cles.length>1&&k === s.premier_reseau ? '<i title="À publier en premier">1er</i>' : ''}</button>`).join('')}</nav>
      <section class="pp-fiche" data-fiche="${esc(S.reseau)}">
        ${R.titre ? `<label class="champ"><span>Titre ${film?'<button class="pp-copier" data-pa="copier-titre">Copier</button>':''}<em data-compte="titre">${esc(x.titre.length)}/${R.titre}</em></span><input data-champ="titre" maxlength="${R.titre}" value="${esc(x.titre)}"></label>` : ''}
        ${film?rapport.description(x,p.a_verifier,copierCredits):''}
        <label class="champ"><span>${film?'Description YouTube · hashtags compris':'Légende'} <em data-compte="legende">${esc(x.legende.length+(film&&x.hashtags.length?x.hashtags.join(' ').length+2:0))}/${R.legende_max}</em><button class="pp-copier" data-pa="copier-legende" title="Copier la légende et les hashtags">${ic('copier')}Copier</button></span><textarea data-champ="legende" rows="${film?12:6}" maxlength="${R.legende_max}">${esc(x.legende)}</textarea></label>
        <div class="champ"><span>Hashtags <em>${esc(x.hashtags.length)} · ils disent le sujet, ils ne font pas gagner de vues</em></span>
          <div class="pp-hashtags">${x.hashtags.map((h, i) => `<span class="pp-tag">${esc(h)}<button data-pa="retirer-tag" data-i="${i}" title="Retirer">${ic('fermer')}</button></span>`).join('')}<input class="pp-ajout" placeholder="+ ajouter" spellcheck="false" maxlength="40"></div></div>
        <div class="pp-deux">
          <div class="pp-carte">${ic('drapeau')}<div><small>Le bon moment</small><b>${esc([x.moment.jour, x.moment.heure].filter(Boolean).join(' · ') || 'À ton rythme')}</b>${x.moment.pourquoi ? `<p>${esc(x.moment.pourquoi)}</p>` : ''}<p class="dim">Un point de départ : vérifie dans les statistiques de ton compte.</p></div></div>
          ${couvHtml(x)}
        </div>
        ${couvChoixHtml()}
        ${x.sons?.length ? `<div class="champ"><span>Sons tendance, à ajouter dans l’app au moment de publier</span><div class="pp-sons">${x.sons.map((s) => `<div class="pp-son">${ic('note')}<div><b>${esc(s.titre)}</b>${s.artiste ? `<small>${esc(s.artiste)}</small>` : ''}<p>${esc(s.pourquoi)}</p><small class="dim">${esc([hoteDe(s.source), s.vu_le ? `vu le ${s.vu_le}` : ''].filter(Boolean).join(' · '))}</small></div>
          <div class="pp-son-actions"><button class="btn petit" data-pa="copier-son" data-son="${esc(`${s.titre}${s.artiste ? ` ${s.artiste}` : ''}`)}">${ic('copier')}Copier le nom</button>${S.reseau === 'tiktok' ? `<button class="btn petit" data-lien="${esc(`https://www.tiktok.com/search?q=${encodeURIComponent(`${s.titre} ${s.artiste ?? ''}`.trim())}`)}">${ic('loupe')}Chercher dans TikTok</button>` : ''}</div></div>`).join('')}</div>
          <p class="pp-note">${ic('attention')}<span>Dérush ne met jamais une musique du commerce dans ton fichier : elle ferait couper le son de ta vidéo. Choisis le son dans l’app${S.reseau === 'tiktok' ? ' TikTok, sur ton brouillon' : ''}, et baisse-le si ta voix doit rester devant.</span></p></div>` : ''}
        ${x.premier_commentaire ? `<div class="champ"><span>Premier commentaire, à épingler toi-même <button class="pp-copier" data-pa="copier-commentaire">${ic('copier')}Copier</button></span><p class="pp-commentaire selectionnable">${esc(x.premier_commentaire)}</p></div>` : ''}
        ${x.conseils.length ? `<ul class="pp-conseils">${x.conseils.map((t) => `<li>${ic('baguette')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ''}
      </section>
      ${longue()&&plan.moteur!=='local'?rapport.veille(plan):''}
      <footer class="pp-publier${longue()?' pp-film':''}">
        ${!essai&&youtubeSansCle&&!rienAPublier ? `<p class="pp-note alerte">${ic('attention')}<span><b>YouTube a besoin de ta clé Treg.</b> Le connecteur Treg de ton compte Claude suffit pour TikTok, Instagram et LinkedIn, pas pour YouTube.${rienAPublier ? ' Ajoute ta clé, ou copie le titre et la description et publie toi-même.' : ` Sans la clé, ${esc(o.nomIA())} publiera sur les autres réseaux et te dira que YouTube attend.`}</span></p>` : ''}
        <div class="pp-a-publier"><small>Publier sur</small>${cles.map((k) => `<button class="pp-puce${S.choix.has(k) ? ' actif' : ''}${sansTreg(k)||relie(k) ? '' : ' a-relier'}" data-choix="${esc(k)}" title="${indication(k)}">${logo(k, 18)}${esc(nomCourt(k))}${sansTreg(k)||relie(k) ? '' : ic('attention')}</button>`).join('')}</div>
        ${!essai && aPublier.includes('youtube') ? `<div class="segmente pp-visi">${[['unlisted', 'Non répertoriée'], ['public', 'Publique'], ['private', 'Privée']].map(([k, n]) => `<button data-visi="${k}"${k === S.visibilite ? ' class="actif"' : ''}>${n}</button>`).join('')}</div>` : ''}
        ${aPublier.includes('instagram') ? `<div class="re-mode">
          <p>${essai&&longue()?'Prépare un extrait court du film pour un Reel d’essai.':essai?'<b>Reel d’essai conseillé</b><br>Instagram seul, d’abord auprès de non-abonnés. Les autres réseaux restent en attente.':'<b>Reel classique</b><br>Visible aussi par les abonnés. Le bouton de publication concerne tous les réseaux cochés.'}</p>
          <button class="btn petit" data-pa="mode-reel">${essai?'Choisir le Reel classique':'Revenir à l’essai'}</button>
          ${!longue()?'<button class="btn" data-pa="dater-reel">Choisir une date sur Instagram</button>':''}
          ${essai&&!longue()?'<button class="btn principal" data-pa="diffusion-reel">Préparer l’essai</button>':''}</div>`:''}
        <div class="pp-actions">
          <button class="btn" data-pa="copier-rapport" title="Le plan de chaque réseau (et l’analyse) en texte, pour publier toi-même ou le garder">${ic('copier')}Tout copier</button>
          ${recherche()}<button class="btn" data-pa="planifier" title="Refaire tous les textes">${plan.moteur==='local'?'Refaire avec mon IA':'Refaire'}</button>
          ${essai || (pretTreg && !youtubeSansCle) ? '' : `<button class="btn${youtubeSansCle ? ' bleu' : ''}" data-pa="relier">${ic('relais')}${pretTreg ? 'Ajouter ma clé Treg' : 'Relier mes réseaux'}</button>`}
          ${rienAPublier || essai ? '' : `<button class="btn claude" data-pa="publier"${!aPublier.length || !o.iaPrete?.() || occupe || S.envoi ? ' disabled' : ''} title="${pretTreg ? 'Rien ne part sans ce clic' : 'Treg n’est pas relié : ton IA te redonnera les textes prêts à coller'}">${ic('publier')}<span>${occupe ? `${esc(o.nomIA())} travaille…` : `Publier avec ${esc(o.nomIA())}`}</span></button>`}
        </div>
      </footer>
      <p class="pp-note">${essai?'Le mode Essai se prépare dans Instagram ou avec ton accès professionnel Meta. Aucun partage automatique à tous.':rienAPublier?'Tu peux copier le titre et la description dans YouTube Studio. Pour publier directement via Dérush, ajoute ta clé Treg.':pretTreg ? `${ic('coche')}Treg est relié${v?.ok && v.compte ? ` (compte ${esc(v.compte)})` : ''}. TikTok part en brouillon dans ta boîte TikTok ; YouTube, Instagram et LinkedIn publient pour de vrai.` : `${ic('attention')}Tes réseaux ne sont pas encore reliés : tu peux copier chaque texte et publier toi-même, ou relier Treg en trois gestes.`}</p>`;
  }

  // ——— gestes ———
  const ficheActive = () => S.plan?.plan?.reseaux?.[S.reseau];
  /**
   * Une retouche part une demi-seconde après la dernière frappe. La vidéo, le réseau et la fiche retouchés sont retenus
   * à la frappe : changer de réseau ou fermer l'écran avant l'envoi ne perd plus la retouche (elle partait avec la
   * fiche du réseau affiché à ce moment-là, ou pas du tout).
   */

  let envoi=Promise.resolve(),numero=0;
  function enregistrer() {
    const x=ficheActive();
    if(!x)return;
    if(S.attente&&S.attente.x!==x)envoyerRetouches().catch(e=>note(e.message,true));
    clearTimeout(S.enregistrement);
    S.attente={video:S.video,reseau:S.reseau,x,numero:++numero,projet_attendu:S.projet,
      revision:S.videos.find(v=>v.nom===S.video)?.revision,cree_le:S.plan.plan.cree_le};
    S.enregistrement=setTimeout(()=>envoyerRetouches().catch(e=>note(e.message,true)),500);
  }
  function envoyerRetouches(){
    clearTimeout(S.enregistrement);
    const a=S.attente;
    if(!a)return envoi;
    S.attente=null;
    const {x,reseau,video,revision,cree_le,projet_attendu}=a;
    const texte={titre:x.titre,legende:x.legende,hashtags:[...x.hashtags]};
    const corps={video,revision,cree_le,projet_attendu,reseaux:{[reseau]:texte}};
    // Garder l'ordre des frappes, même si une requête prend plus de 500 ms.
    envoi=envoi.catch(()=>{}).then(()=>api('PUT','/api/publication/plan',corps)).then(({plan})=>{
      const rendu=plan.reseaux[reseau];
      if(!rendu||a.numero!==numero||!el||x!==ficheActive())return;
      if(!plan.longue||reseau!=='youtube')return rendu;
      // Pendant la saisie, ne pas déplacer le curseur. Le changement de
      // champ déclenche le dernier enregistrement et rend les crédits visibles.
      if(document.activeElement?.matches('[data-champ]')&&el.contains(document.activeElement))return rendu;
      const change=x.legende!==rendu.legende||x.titre!==rendu.titre||x.hashtags.join()!==rendu.hashtags.join()||
        JSON.stringify(x.chapitres)!==JSON.stringify(rendu.chapitres)||!!x.chapitres_invalides!==rendu.chapitres_invalides||
        !!x.abrege!==rendu.abrege;
      Object.assign(x,rendu);
      if(change&&S.onglet==='partage')rendre(true);
      return rendu;
    });
    return envoi;
  }
  function saisie(e) {
    const t = e.target;
    if(t.hasAttribute('data-pa-web')) { S.web=t.checked; ecrire('partage.web',S.web); return; }
    if (t.dataset.pa === 'video') return changerVideo(t.value);
    if (t.dataset.paConsigne !== undefined) { S.consigne = t.value; return; }
    const champ = t.dataset.champ;
    const x = ficheActive();
    if (!champ || !x) return;
    x[champ] = t.value;
    const c = $(`[data-compte="${champ}"]`, el);
    const ajout=champ==='legende'&&longue()&&S.reseau==='youtube'&&x.hashtags.length ? x.hashtags.join(' ').length+2 : 0;
    if (c) c.textContent = `${t.value.length+ajout}/${t.maxLength}`;
    enregistrer();
  }
  function ajouterHashtag(champ) {
    const x = ficheActive();
    const mots = champ.value.split(/[\s,]+/).map((h) => h.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')).filter(Boolean).map((h) => `#${h}`);
    if (!x || !mots.length) return;
    x.hashtags = [...new Set([...x.hashtags, ...mots])].slice(0, 30);
    enregistrer();
    rendre(true);
    $('.pp-ajout', el)?.focus();
  }
  const cibleFilm=video=>({video,projet_attendu:S.projet,revision:S.videos.find(v=>v.nom===video)?.revision});
  async function lancer(quoi, rapideSansWeb = false) {
    const local=quoi==='mesures';
    if (!local&&!o.iaPrete?.()) return o.connexions?.();
    const video = S.video,projet=S.projet;
    try {
      if (local||quoi === 'analyse') {
        const options = local?{local:true,web:false}:rapideSansWeb ? {qualite: 'rapide', web: false} : {qualite: o.qualiteIA?.(),web:S.web};
        if(!local&&!rapideSansWeb&&longue()&&S.analyse?.courbe&&$('[data-pa-courbe]',el)?.checked)options.courbe=S.analyse.courbe.cle;
        const analyse = await api('POST', '/api/publication/analyse', {...cibleFilm(video), ...options});
        if (!el || S.video !== video || projet!==S.projet) return;
        S.analyse = analyse;
      } else {
        if (!S.choix.size) return note('Choisis au moins un réseau.', true);
        const plan = await api('POST', '/api/publication/plan', {...cibleFilm(video),reseaux:[...S.choix],consigne:S.consigne,web:S.web,qualite:o.qualiteIA?.()});
        if (!el || S.video !== video || projet!==S.projet) return;
        S.plan = plan;
      }
    } catch (e) { note(e.message, true); }
    S.cle = '';
    relire();
  }
  async function clic(e) {
    const lien = e.target.closest('[data-lien]')?.dataset.lien;
    if (lien) return ouvrirLien(lien);
    const onglet = e.target.closest('[data-onglet]')?.dataset.onglet;
    if (onglet) { S.onglet = onglet; S.cle = ''; rendre(true); $('#pa-contenu', el).scrollTo({top:0,behavior:'instant'}); return; }
    const reseau = e.target.closest('[data-reseau]')?.dataset.reseau;
    if (reseau) { S.reseau = reseau; return rendre(true); }
    const choix = e.target.closest('[data-choix]')?.dataset.choix;
    if (choix) { S.classique=false; if (S.choix.has(choix)) S.choix.delete(choix); else S.choix.add(choix); ecrire(longue()?'partage.film':'partage.reseaux', [...S.choix]); return rendre(true); }
    const visi = e.target.closest('[data-visi]')?.dataset.visi;
    if (visi) { S.visibilite = visi; ecrire('publier.visibilite', visi); return rendre(true); }
    const b = e.target.closest('[data-pa]');
    if (!b) return;
    const a = b.dataset.pa;
    if(a==='copier-credits'&&Array.isArray(S.plan?.credits)) {
      await o.copierTexte(S.plan.credits.join('\n'));
      return note('Crédits complets copiés.');
    }
    const r = S.analyse?.resultat;
    const x = ficheActive();
    if (a === 'fermer') return fermer();
    if (a === 'mode-reel') {S.classique=!S.classique;return rendre(true);}
    if (a === 'variante-reel' || a === 'diffusion-reel' || a === 'calendrier' || a === 'dater-reel') {
      const cible = cibleFilm(S.video);
      try {
        const essai=a==='diffusion-reel',mode=S.classique?'classique':'essai';
        if(essai && (S.classique || !S.choix.has('instagram')))return;
        if (S.onglet==='partage' && x) enregistrer();
        const derniere = numero;
        await envoyerRetouches();
        if(!el || derniere!==numero || cible.video!==S.video || cible.projet_attendu!==S.projet || cible.revision!==cibleFilm(S.video).revision) return;
        if(essai && (S.classique || !S.choix.has('instagram')))return;
        const ig = S.plan?.plan?.reseaux?.instagram;
        const legende = ig ? [ig.legende,ig.hashtags?.join(' ')].filter(Boolean).join('\n\n') : '';
        if(a==='dater-reel'&&(!S.choix.has('instagram')||mode!==(S.classique?'classique':'essai')))return;
        fermer(true);
        if(a==='dater-reel')return o.calendrier(cible,{legende:legende||undefined,composer:true,mode});
        if(a==='calendrier')return o.calendrier(cible,{legende:legende||undefined});
        return o.reels(cible,a==='diffusion-reel'?'diffusion':'variante',legende);
      } catch(e) { return note(e.message,true); }
    }
    if (a === 'miniature') {
      const nom = S.video;
      return o.miniatures(nom, (choisie) => {
        if (el && S.video === nom) { S.couv = {...S.couv, choisie}; rendre(true); }
      });
    }
    if (a === 'connexions') return o.connexions?.();
    if (a === 'relier') return guideTreg(() => { S.treg = null; relire(); });
    if (a === 'mesurer-film') return lancer('mesures');
    if (a === 'analyser') return lancer('analyse');
    if (a === 'analyser-rapide') return lancer('analyse', true);
    if(a==='plan-local'||a==='plan-reel'){
      const video=S.video,projet_attendu=S.projet;
      const reseau=a==='plan-reel'?'instagram':'youtube';
      b.disabled=true;
      try{
        const revision=S.videos.find(v=>v.nom===video)?.revision;
        const plan=await api('POST','/api/publication/plan',{video,revision,projet_attendu,reseaux:[reseau],local:true,web:false});
        if(!el||S.video!==video||S.projet!==projet_attendu)return;
        S.plan=plan;S.choix=new Set([reseau]);S.reseau=reseau;S.classique=false;
        rendre(true);
        if(reseau==='instagram')$('[data-champ="legende"]',el)?.focus();
      }catch(e){note(e.message,true);}finally{b.disabled=false;}
      return;
    }
    if (a === 'planifier'){
      if(x)try{await envoyerRetouches();}catch(e){return note(e.message,true);}
      if(el&&ficheActive()===x)return lancer('plan');
      return;
    }
    if (a === 'arreter-analyse') { await api('POST', '/api/publication/analyse', {...cibleFilm(S.video), arreter:true}).catch(() => {}); S.cle = ''; return relire(); }
    if (a === 'arreter-plan') { await api('POST', '/api/publication/plan', {...cibleFilm(S.video), arreter:true}).catch(() => {}); S.cle = ''; return relire(); }
    if (a === 'demander' && r) {
      const texte = b.dataset.axe ? r.axes.find((y) => y.id === b.dataset.axe)?.demande : r.priorites[Number(b.dataset.priorite)]?.demande;
      if (texte) { fermer(true); o.demanderIA(texte); }
      return;
    }
    if (a === 'tout-demander' && r) {
      const demandes = r.priorites.map((p) => p.demande).filter(Boolean);
      fermer(true);
      return o.demanderIA(demandes.length > 1 ? `Améliore la vidéo sur ces ${demandes.length} points, dans cet ordre :\n${demandes.map((d, i) => `${i + 1}. ${d}`).join('\n')}` : demandes[0]);
    }
    if(a==='titre-film'&&x?.variantes?.[Number(b.dataset.i)]) {
      x.titre=x.variantes[Number(b.dataset.i)].titre;
      enregistrer();rendre(true);return;
    }
    if(a==='copier-titre'&&x){await o.copierTexte(x.titre); return note('Titre copié.');}
    if(a==='copier-legende'&&x&&longue()&&S.reseau==='youtube') {
      try {
        enregistrer();
        const v=await envoyerRetouches();
        if(!v||!el||x!==ficheActive())return;
        Object.assign(x,v);rendre(true);
        await o.copierTexte([v.legende,v.hashtags.join(' ')].filter(Boolean).join('\n\n'));
        return note('Description et sources copiées.');
      }catch(err){return note(err.message,true);}
    }
    if (a === 'retirer-tag' && x) { x.hashtags.splice(Number(b.dataset.i), 1); enregistrer(); return rendre(true); }
    if (a === 'copier-son') { await o.copierTexte(b.dataset.son ?? ''); return note('Copié : colle-le dans la recherche de sons de l’app.'); }
    if (a === 'copier-legende' && x) { await o.copierTexte(`${x.titre ? `${x.titre}\n\n` : ''}${x.legende}${x.hashtags.length ? `\n\n${x.hashtags.join(' ')}` : ''}`); return note('Copié : colle-le dans l’app du réseau.'); }
    if (a === 'copier-commentaire' && x) { await o.copierTexte(x.premier_commentaire); return note('Commentaire copié.'); }
    if (a === 'voir-couverture') { const l = $('#pa-lecteur', el); l.pause(); l.currentTime = Number(b.dataset.t) || 0; return; }
    if (a === 'copier-rapport' || a === 'copier-agent' || a==='copier-mesures') {
      try {
        const cible=cibleFilm(S.video),pour=a==='copier-mesures'?'mesures':a==='copier-agent'?'agent':'humain';
        const encoreIci=()=>el&&cible.video===S.video&&cible.projet_attendu===S.projet&&cible.revision===cibleFilm(S.video).revision;
        if(S.onglet==='partage'&&x)enregistrer();
        if(S.attente||S.onglet==='partage')await envoyerRetouches();
        if(!encoreIci())return;
        const t=await api('GET','/api/publication/rapport?'+new URLSearchParams({...cible,pour}));
        if(!encoreIci())return;
        await o.copierTexte(t.texte);
        if(pour==='mesures')return note('Mesures et minutages copiés.');
        return note(a === 'copier-agent' ? 'Plan de travail copié : colle-le à l’autre IA. Il dit où est la vidéo et quoi changer.' : 'Rapport copié.');
      } catch (err) { return note(err.message, true); }
    }
    if (a === 'avis' || a === 'avis-mot' || a === 'avis-mot-ok') {
      const quoi = b.closest('[data-quoi]')?.dataset.quoi;
      if (!quoi) return;
      if (a === 'avis-mot') { S.motOuvert = quoi; S.cle = ''; rendre(true); return $(`[data-quoi="${CSS.escape(quoi)}"] [data-pa-mot]`, el)?.focus(); }
      const avant = S.avis?.[quoi] ?? {};
      const n = a === 'avis' ? (Number(b.dataset.n) === (avant.note ?? 0) ? 0 : Number(b.dataset.n)) : avant.note ?? 0;
      const mot = a === 'avis-mot-ok' ? ($(`[data-quoi="${CSS.escape(quoi)}"] [data-pa-mot]`, el)?.value ?? '') : avant.mot ?? '';
      try {
        const x = await api('POST', '/api/publication/avis', {video: S.video, quoi, note: n, mot});
        S.avis = x.avis ?? {};
        S.motOuvert = null;
        S.cle = '';
        rendre(true);
        return note(n > 0 ? 'Noté : ton IA retient que ce conseil t’est utile.' : n < 0 ? 'Noté : ton IA ne te le reproposera pas tel quel.' : mot ? 'Ton mot est gardé dans le carnet de ton IA.' : 'Avis retiré.');
      } catch (err) { return note(err.message, true); }
    }
    if (a === 'couv-choisir') {
      S.couvOuvert = true;
      rendre(true);
      if (!S.couv?.images) {
        try { S.couv = await api('GET', `/api/publication/couvertures?video=${encodeURIComponent(S.video)}`); } catch (err) { note(err.message, true); }
        rendre(true);
      }
      return $('.pp-couv-choix', el)?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    }
    if (a === 'couv-fermer') { S.couvOuvert = false; return rendre(true); }
    if (a === 'couv-montrer') { try { await api('POST', '/api/publication/couverture', {video: S.video, montrer: true}); } catch (err) { note(err.message, true); } return; }
    if (a === 'couv-prendre' || a === 'couv-lecteur' || a === 'couv-fichier') {
      let choix;
      if (a === 'couv-prendre') choix = {instant_s: Number(b.dataset.t) || 0};
      else if (a === 'couv-lecteur') { const l = $('#pa-lecteur', el); l.pause(); choix = {instant_s: l.currentTime || 0}; }
      else {
        let r;
        try { r = o.choisirSurOrdinateur ? await o.choisirSurOrdinateur('couverture') : await api('POST', '/api/choisir', {usage: 'couverture'}); } catch (err) { return note(err.message, true); }
        const chemin = (r?.chemins ?? []).find((c) => /\.(png|jpe?g|webp|heic|tiff?|bmp)$/i.test(c));
        if (!chemin) return r?.chemins?.length ? note('Choisis une image (PNG, JPEG, WebP, HEIC…).', true) : undefined;
        choix = {chemin};
      }
      b.disabled = true;
      try {
        const r = await api('POST', '/api/publication/couverture', {video: S.video, ...choix});
        S.couv = {...(S.couv ?? {}), choisie: r.couverture};
        if (r.couverture.instant_s != null) for (const y of Object.values(S.plan?.plan?.reseaux ?? {})) if (y?.couverture) y.couverture.instant_s = r.couverture.instant_s;
        S.couvOuvert = false;
        rendre(true);
        return note('Couverture choisie : elle partira avec ta publication. Le fichier est rangé à côté de ta vidéo.');
      } catch (err) { b.disabled = false; return note(err.message, true); }
    }
    if (a === 'publier') {
      const reseaux = Object.keys(S.plan?.plan?.reseaux ?? {}).filter((k) => S.choix.has(k));
      if (!reseaux.length || S.envoi || (reseaux.includes('instagram') && !S.classique)) return;
      // un double clic ne publie pas deux fois : le bouton reste éteint jusqu'au départ (ou jusqu'à l'erreur)
      S.envoi = true;
      b.disabled = true;
      // les dernières retouches partent d'abord (celle qui attend, d'un autre réseau peut-être, puis la fiche affichée)
      try {
        const video = S.video;
        const visibilite = S.visibilite;
        const cible=cibleFilm(video);
        if(x)enregistrer();
        const derniere=numero;
        await envoyerRetouches();
        if(!el||x!==ficheActive()||derniere!==numero||video!==S.video||visibilite!==S.visibilite)return;
        if(cible.projet_attendu!==S.projet || cible.revision!==cibleFilm(video).revision || (reseaux.includes('instagram')&&!S.classique))return;
        if(Object.keys(S.plan.plan.reseaux).some(k=>S.choix.has(k)!==reseaux.includes(k)))return;
        fermer(true);
        await o.publier({...cible, reseaux, visibilite,...(reseaux.includes('instagram')?{mode_instagram:'classique'}:{})});
      } catch (err) { note(err.message, true); } finally {
        S.envoi = false;
        if (el) rendre(true); // l'envoi a échoué avant le départ : le bouton se rallume
      }
    }
  }

  // ——— Relier ses réseaux (Treg), en trois gestes ———
  async function guideTreg(apres = null) {
    let t;
    try { t = await api('GET', '/api/treg?force=1'); } catch (e) { return note(e.message, true); }
    const f = o.feuille('', true);
    f.classList.add('tg');
    let cle = '';
    let message = null;
    const rendreGuide = () => {
      const v = t.verification ?? {};
      const fait = !!t.jeton && v.ok;
      const creer = inscription('treg', t, t.liensAffilies, esc);
      const proposer = creer && t.liensAffilies?.treg;
      const titreCompte = !creer ? 'Ton compte Treg' : proposer ? 'Tu as déjà un compte Treg ?' : 'Crée ton compte Treg ou connecte-toi';
      const pastilles = `<div class="tg-reseaux">${Object.entries(RESEAUX).map(([k, n]) => `<span class="${v.ok ? (v.reseaux?.[k] ? 'ok' : 'non') : ''}">${logo(k, 30)}<b>${k==='youtube'&&longue()?'YouTube · Film':n}</b>${v.ok ? `<i>${ic(v.reseaux?.[k] ? 'coche' : 'fermer')}</i>` : ''}</span>`).join('')}</div>`;
      f.innerHTML = `<div class="tg-tete"><div class="tg-dessin"><span class="tg-film">${ic('film')}</span><i></i>${['tiktok', 'instagram', 'youtube', 'linkedin'].map((k, i) => `<span class="tg-logo" style="--i:${i}">${logo(k, 30)}</span>`).join('')}</div>
          <div><h3>Relier tes réseaux</h3><p class="sous-titre">Une seule fois, en trois gestes. Ensuite, ton IA publie tes vidéos, lit tes chiffres et tes commentaires, et apprend ce qui marche chez toi.</p></div></div>
        <p class="tg-quoi">${ic('aide')}<span><b>Treg</b> est le service qui relie tes comptes à ton IA. Avec lui, elle peut <b>publier à ta place</b> (le bon titre, la bonne légende, les bons hashtags), <b>lire tes vidéos, tes chiffres et tes commentaires</b>, et <b>dresser ton profil de créateur</b> pour monter sur mesure.</span></p>
        <p class="tg-quoi tg-rassure">${ic('cadenas')}<span><b>Tu gardes la main.</b> Tu relies seulement les comptes que tu veux, un par un. Dérush ne voit jamais tes mots de passe. Rien n’est publié sans ton clic. Tu retires l’accès quand tu veux, depuis Treg.</span></p>
        <ol class="tg-etapes">
          <li class="${creer ? '' : 'fait'}"><span class="num">${creer ? '1' : ic('coche')}</span><div>
            <div class="tg-compte"><b>${titreCompte}</b><button type="button" class="btn petit" data-tg="ouvrir">Ouvrir Treg</button></div>
            ${proposer ? `<div class="tg-inscription">${creer}</div>` : ''}
          </div></li>
          <li class="${fait && Object.values(v.reseaux ?? {}).some(Boolean) ? 'fait' : ''}"><span class="num">${fait && Object.values(v.reseaux ?? {}).some(Boolean) ? ic('coche') : '2'}</span><div><b>Dans Treg, relie tes réseaux</b><small>Un clic par réseau : tu te connectes à ton compte TikTok, Instagram, YouTube ou LinkedIn, comme d’habitude.</small></div></li>
          <li class="${t.jeton ? 'fait' : ''}"><span class="num">${t.jeton ? ic('coche') : '3'}</span><div><b>Crée ta clé API dans Treg, copie-la, puis reviens ici</b><small>${t.jeton ? 'Ta clé est rangée sur cet ordinateur. Elle n’est jamais affichée ni envoyée ailleurs que chez Treg.' : 'Dans ton tableau de bord Treg, ouvre les clés API (« API keys »), crée une clé et copie-la. Un clic ici, et c’est fini. (Une ancienne clé « trg_… » marche toujours.)'}</small>
            ${t.jeton ? '' : `<div class="tg-cle"><input type="password" id="tg-cle" placeholder="ou colle ta clé API ici" autocomplete="off" spellcheck="false" value="${esc(cle)}"><button class="btn petit" data-tg="enregistrer">Enregistrer</button></div>`}</div>
            ${t.jeton ? '<button class="btn petit" data-tg="retirer" title="Retirer la clé de cet ordinateur">Retirer</button>' : `<button class="btn claude" data-tg="coller">${ic('copier')}<span>Coller ma clé</span></button>`}</li>
        </ol>
        ${t.jeton ? `<div class="tg-bilan ${v.ok ? 'ok' : 'attention'}"><div class="tg-bilan-tete">${ic(v.ok ? 'coche' : 'attention')}<b>${v.ok ? (Object.values(v.reseaux ?? {}).some(Boolean) ? `C’est relié${v.compte ? ` (compte ${esc(v.compte)})` : ''}` : 'Ta clé marche') : 'Treg ne répond pas comme prévu'}</b><button class="btn petit" data-tg="verifier">Vérifier</button></div>${v.pourquoi ? `<p>${esc(v.pourquoi)}</p>` : ''}${v.ok ? pastilles : ''}${v.ok && Object.values(v.reseaux ?? {}).some((x) => !x) ? '<p class="dim">Un réseau manque ? Relie-le dans Treg, puis clique sur « Vérifier ».</p>' : ''}</div>` : pastilles}
        ${message ? `<p class="tg-message">${ic('attention')}${esc(message)}</p>` : ''}
        ${t.connecteur?.etat === 'connecte' && !t.jeton ? `<p class="tg-claude">${logo('claude', 18)}<span>Avec Claude, le connecteur Treg de ton compte Claude répond déjà : tu peux publier sur TikTok, Instagram et LinkedIn sans clé. <b>YouTube, lui, a besoin de la clé.</b> Elle sert aussi à Codex, et à voir ici quels réseaux sont reliés.</span></p>` : ''}
        <div class="pied"><span class="tg-donner" title="Tu peux le couper à tout moment"><label class="interrupteur"><input type="checkbox" data-tg-actif${t.actif ? ' checked' : ''}><i></i></label><span>Donner Treg à mon IA</span></span><span class="espace"></span><button class="btn principal" data-tg="fermer">${fait ? 'C’est bon' : 'Fermer'}</button></div>`;
    };
    const recharger = async (force = true) => { try { t = await api('GET', `/api/treg${force ? '?force=1' : ''}`); } catch (e) { message = e.message; } if (f.isConnected) rendreGuide(); };
    const enregistrerCle = async (valeur) => {
      const v = String(valeur ?? '').trim();
      if (!v) { message = 'Le presse-papiers est vide : copie d’abord ta clé dans Treg.'; return rendreGuide(); }
      if (/\s/.test(v) || v.length < 16) { message = 'Ce qui est copié n’est pas une clé API Treg. Dans ton tableau de bord Treg, crée une clé API, copie-la entière, puis réessaie.'; return rendreGuide(); }
      try {
        await api('POST', '/api/connexions/treg/jeton', {cle: v});
        cle = '';
        message = null;
        note('Clé Treg rangée sur cet ordinateur.', false, true);
        await recharger();
      } catch (e) { message = e.message; rendreGuide(); }
    };
    rendreGuide();
    f.addEventListener('input', (e) => { if (e.target.id === 'tg-cle') cle = e.target.value; });
    f.addEventListener('change', async (e) => {
      if (e.target.dataset.tgActif === undefined) return;
      try { await api('POST', '/api/connexions/treg/activer', {actif: e.target.checked}); } catch (err) { note(err.message, true); }
      recharger(false);
    });
    f.addEventListener('click', async (e) => {
      const lien = e.target.closest('[data-lien]')?.dataset.lien;
      if (lien) return api('POST', '/api/lien', {url: lien}).catch((err) => note(err.message, true));
      const a = e.target.closest('[data-tg]')?.dataset.tg;
      if (!a) return;
      if (a === 'fermer') { o.fermerFeuille(); return apres?.(t); }
      if (a === 'ouvrir') return api('POST', '/api/lien', {url: 'https://treg.to'}).catch((err) => note(err.message, true));
      if (a === 'coller') return enregistrerCle(await o.lirePressePapiers().catch(() => ''));
      if (a === 'enregistrer') return enregistrerCle(cle);
      if (a === 'verifier') { message = null; return recharger(); }
      if (a === 'retirer') { await api('POST', '/api/connexions/treg/retirer', {}).catch((err) => note(err.message, true)); return recharger(); }
    });
  }

  return {ouvrir, fermer, guideTreg, ouvert: () => !!el, rafraichir: () => { if (el) { S.cle = ''; rendre(true); } }};
}
