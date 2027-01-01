// Dérush — deux écrans autour du créateur :
//   cr.accueil()   le choix de l’IA, du son, des réseaux et du profil de créateur
//   cr.ouvrir()    « Mon profil de créateur » : ce que l'IA a appris de tes comptes, et ce qu'elle en fait
// Le serveur fait le travail (lib/createur.mjs) ; ici, on montre, on lance, on suit.
import {inscription, renseignements} from './services.js';
const RESEAUX = {youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn'};

export function creerCreateur(o) {
  const {api, esc, ic, ill, logo, note} = o;
  let el = null; // l'écran « Mon profil de créateur »
  let S = null; // l'état rendu par le serveur
  let minuterie = null;
  let mot = '';

  const nombre = (n) => (n == null ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',').replace(',0', '')} M` : n >= 10000 ? `${Math.round(n / 1000)} k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} k` : String(Math.round(n)));
  const jour = (iso) => new Date(iso).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'});
  const hote = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

  // ——— Mon profil de créateur ———
  async function charger() {
    try { S = await api('GET', '/api/createur'); } catch (e) { note(e.message, true); }
  }
  function suivre() {
    clearTimeout(minuterie);
    if (!el || S?.analyse?.etat !== 'en_cours') return;
    minuterie = setTimeout(async () => { await charger(); rendre(); suivre(); }, 2000);
  }
  function fermer() {
    clearTimeout(minuterie);
    document.removeEventListener('keydown', echap, true);
    el?.remove();
    el = null;
  }
  function echap(e) { if (el && e.key === 'Escape' && !o.feuilleOuverte?.()) { e.stopPropagation(); fermer(); } }

  const vide = () => {
    const p = S.possible ?? {};
    const bouton = p.ok
      ? `<button class="btn claude grand" data-cr="analyser">${ic('etincelle', 'plein')}<span>Analyser mon profil</span></button><small class="pa-avec">${esc(p.note ?? `Avec ${o.nomIA()}. Compte 5 à 10 minutes.`)}</small>`
      : `<button class="btn bleu grand" data-cr="${p.raison === 'ia' ? 'connexions' : 'relier'}">${ic(p.raison === 'ia' ? 'prise' : 'relais')}<span>${p.raison === 'ia' ? 'Brancher mon IA' : 'Relier mes réseaux'}</span></button><small class="pa-avec">${esc(p.pourquoi ?? '')}</small>`;
    return `<div class="pa-vide cr-vide">
      <div class="cr-eventail">${['youtube', 'instagram', 'tiktok'].map((k, i) => `<span style="--i:${i}">${logo(k, 46)}</span>`).join('')}</div>
      <h2>Ton IA apprend à te connaître</h2>
      <p>Elle lit tes vidéos déjà publiées et leurs chiffres, repère celles qui ont vraiment marché, regarde tes miniatures, lit tes commentaires. Ensuite, chaque montage, chaque titre et chaque conseil est fait pour toi.</p>
      <ul class="cr-promesses">
        <li>${ic('eclair')}<span><b>Ce qui marche chez toi</b>Tes vidéos classées par écart à ta moyenne, pas par vues brutes.</span></li>
        <li>${ic('image')}<span><b>Ton style</b>Ton ton, ton rythme, ta direction artistique, tes accroches.</span></li>
        <li>${ic('baguette')}<span><b>Des montages sur mesure</b>Ton IA relit ce profil avant chaque vidéo.</span></li>
      </ul>
      <label class="champ cr-mot"><span>Un mot sur toi (facultatif)</span><textarea data-cr-mot rows="2" placeholder="Exemple : je fais des reviews de mangas, je veux plus d’abonnés sur YouTube Shorts.">${esc(mot)}</textarea></label>
      ${bouton}
      <p class="cr-rassure">${ic('cadenas')}<span>Lecture seule : rien n’est publié, commenté ni modifié sur tes comptes. Le profil reste sur ton ordinateur.</span></p>
    </div>`;
  };
  const travail = (a) => {
    const etapes = (a.etapes ?? []).slice(-9);
    return `<div class="pa-travail"><div class="pa-bobine">${ill('bobine')}</div>
      <h2>${esc(a.nom_ia ?? o.nomIA())} regarde tes comptes</h2>
      <p>Tes vidéos, leurs chiffres, tes miniatures, tes commentaires. En lecture seule : rien n’est publié ni modifié.</p>
      <ul class="pa-etapes">${etapes.map((x, i) => `<li class="${i === etapes.length - 1 ? 'en-cours' : 'fait'}">${ic(i === etapes.length - 1 ? x.icone ?? 'etincelle' : 'coche')}<span>${esc(x.texte)}</span></li>`).join('')}</ul>
      <div class="pa-pied-travail"><span>${Math.floor((a.depuis_s ?? 0) / 60)} min ${String((a.depuis_s ?? 0) % 60).padStart(2, '0')} s</span><button class="btn petit" data-cr="arreter">Arrêter</button></div></div>`;
  };
  const bloc = (titre, corps, cls = '') => (corps ? `<section class="pa-bloc ${cls}"><div class="pa-bloc-tete"><h3>${titre}</h3></div>${corps}</section>` : '');
  const lignes = (l) => (l?.length ? `<ul class="cr-liste">${l.map((x) => `<li>${ic('coche')}<span>${esc(x)}</span></li>`).join('')}</ul>` : '');
  const profil = (p) => {
    const s = p.style ?? {};
    const style = [['Ton', s.ton], ['Rythme', s.rythme], ['Direction artistique', s.direction_artistique], ['Formats', s.formats], ['Durée idéale', s.duree_ideale]].filter(([, v]) => v);
    return `<header class="cr-tete"><div><small>${esc(p.niche || 'Ton profil')}</small><h2>${esc(p.resume)}</h2></div></header>
      ${bloc('Ce qui a vraiment marché', p.ce_qui_marche?.length ? `<div class="cr-succes">${p.ce_qui_marche.map((v) => `<article class="cr-video">
          <div class="cr-video-tete">${logo(v.reseau, 26)}${v.multiple != null ? `<b class="cr-multiple" title="Ses vues, comparées à ta vidéo médiane sur ce réseau"><i>×</i>${String(v.multiple).replace('.', ',')}</b>` : ''}<span>${[v.vues != null ? `${nombre(v.vues)} vues` : '', v.duree_s ? `${Math.round(v.duree_s)} s` : ''].filter(Boolean).join(' · ')}</span></div>
          <h4>${esc(v.titre)}</h4>
          ${v.accroche ? `<p class="cr-accroche">« ${esc(v.accroche)} »</p>` : ''}
          ${v.pourquoi ? `<p>${esc(v.pourquoi)}</p>` : ''}
          ${v.lien ? `<button class="btn petit" data-lien="${esc(v.lien)}">${ic('lire', 'plein')}Voir</button>` : ''}</article>`).join('')}</div>` : '')}
      ${bloc('Ce qui marche moins', lignes(p.ce_qui_marche_moins), 'cr-moins')}
      ${bloc('Ton style', style.length || s.accroches?.length ? `<dl class="cr-style">${style.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        ${s.accroches?.length ? `<div class="cr-puces"><small>Tes accroches qui marchent</small>${s.accroches.map((a) => `<span>« ${esc(a)} »</span>`).join('')}</div>` : ''}
        ${s.ses_mots?.length ? `<div class="cr-puces mots"><small>Tes mots</small>${s.ses_mots.map((a) => `<span>${esc(a)}</span>`).join('')}</div>` : ''}` : '')}
      ${bloc('Ton public', p.public || p.commentaires?.length ? `${p.public ? `<p class="cr-texte">${esc(p.public)}</p>` : ''}${lignes(p.commentaires)}` : '')}
      ${bloc('Les conseils de ton IA', p.conseils?.length ? `<div class="cr-conseils">${p.conseils.map((c, i) => `<article><i>${i + 1}</i><div><b>${esc(c.titre)}</b><p>${esc(c.quoi)}</p>${c.pourquoi ? `<small>${esc(c.pourquoi)}</small>` : ''}</div></article>`).join('')}</div>` : '')}
      <div class="cr-deux">${bloc('Ce que ton IA retient pour monter', lignes(p.pour_le_montage))}${bloc('Pour tes titres et tes légendes', lignes(p.pour_les_titres))}</div>
      ${bloc('Tendances du moment, dans ta niche', p.tendances?.length ? `<ul class="cr-liste">${p.tendances.map((t) => `<li>${ic('eclair')}<span>${esc(t.quoi)}${t.source || t.vu_le ? `<small>${esc([hote(t.source), t.vu_le ? `vu le ${t.vu_le}` : ''].filter(Boolean).join(' · '))}</small>` : ''}</span></li>`).join('')}</ul>` : '')}
      ${p.limites ? `<p class="pp-note">${ic('attention')}<span>${esc(p.limites)}</span></p>` : ''}`;
  };
  function rendre() {
    if (!el || !S) return;
    const p = S.profil;
    const a = S.analyse;
    $('#cr-sous').textContent = p ? `Dressé le ${jour(p.cree_le)} par ${{codex: 'Codex', gemini: 'Gemini'}[p.moteur] ?? 'Claude'}` : 'Pas encore dressé';
    $('#cr-gauche').innerHTML = `${p?.comptes?.length ? `<h4>Tes comptes</h4><div class="cr-comptes">${p.comptes.map((c) => `<div class="cr-compte">${logo(c.reseau, 34)}<div><b>${esc(c.nom || RESEAUX[c.reseau])}</b><small>${[c.abonnes != null ? `${nombre(c.abonnes)} abonnés` : '', c.mediane_vues != null ? `${nombre(c.mediane_vues)} vues en médiane` : ''].filter(Boolean).join(' · ') || RESEAUX[c.reseau]}</small></div></div>`).join('')}</div>` : `<div class="cr-comptes vide">${['youtube', 'instagram', 'tiktok', 'linkedin'].map((k) => logo(k, 34)).join('')}</div>`}
      <h4>Ce que ton IA en fait</h4>
      <label class="cr-donner"><span><b>Donner mon profil à mon IA</b><small>Elle le relit avant chaque montage, chaque analyse et chaque plan de partage.</small></span><span class="interrupteur"><input type="checkbox" data-cr-donner${S.actif ? ' checked' : ''}${p ? '' : ' disabled'}><i></i></span></label>
      ${p && !a ? `<div class="cr-actions"><button class="btn" data-cr="refaire"${S.possible?.ok ? '' : ' disabled'} title="${esc(S.possible?.ok ? 'Relire tes comptes : utile une fois par mois' : S.possible?.pourquoi ?? '')}">${ic('etincelle', 'plein')}Refaire l’analyse</button><button class="btn" data-cr="effacer">${ic('poubelle')}Effacer mon profil</button></div>` : ''}
      <p class="cr-rassure">${ic('cadenas')}<span>Lecture seule : rien n’est publié ni modifié sur tes comptes. Le profil reste sur ton ordinateur, dans le dossier de Dérush.</span></p>`;
    $('#cr-contenu').innerHTML = a?.etat === 'en_cours' ? travail(a)
      : a?.etat === 'erreur' ? `<div class="pa-vide">${ic('attention')}<h2>L’analyse n’a pas abouti</h2><p>${esc(a.erreur ?? '')}</p>${S.possible?.ok ? `<button class="btn claude grand" data-cr="analyser">${ic('etincelle', 'plein')}<span>Réessayer</span></button>` : `<button class="btn bleu grand" data-cr="${S.possible?.raison === 'ia' ? 'connexions' : 'relier'}">${S.possible?.raison === 'ia' ? 'Brancher mon IA' : 'Relier mes réseaux'}</button>`}</div>${p ? profil(p) : ''}`
        : p ? profil(p) : vide();
  }
  const $ = (s) => el?.querySelector(s);
  async function clic(e) {
    const lien = e.target.closest('[data-lien]')?.dataset.lien;
    if (lien) return api('POST', '/api/lien', {url: lien}).catch((err) => note(err.message, true));
    const a = e.target.closest('[data-cr]')?.dataset.cr;
    if (!a) return;
    if (a === 'fermer') return fermer();
    if (a === 'connexions') { fermer(); return o.connexions?.(); }
    if (a === 'relier') return o.guideTreg?.(async () => { await charger(); rendre(); });
    try {
      if (a === 'analyser' || a === 'refaire') {
        if (a === 'refaire' && !confirm('Refaire l’analyse de tes comptes ? Ton IA les relit (5 à 10 minutes) et remplace ton profil.')) return;
        S = await api('POST', '/api/createur/analyser', {moteur: o.moteurIA?.(), qualite: 'soigne', mot});
      }
      if (a === 'arreter') S = await api('POST', '/api/createur/arreter');
      if (a === 'effacer') { if (!confirm('Effacer ton profil de créateur ? Ton IA ne s’en servira plus.')) return; S = await api('DELETE', '/api/createur'); }
    } catch (err) { note(err.message, true); await charger(); }
    rendre();
    suivre();
  }
  async function ouvrir() {
    fermer();
    el = document.createElement('div');
    el.className = 'pub-atelier cr-atelier';
    el.innerHTML = `<header class="pa-barre"><button class="icone-btn" data-cr="fermer" title="Revenir (Échap)">${ic('retour')}</button>
        <div class="pa-titre"><b>Mon profil de créateur</b><span id="cr-sous"></span></div><span class="espace"></span>
        <button class="icone-btn" data-cr="fermer" title="Fermer (Échap)">${ic('fermer')}</button></header>
      <div class="pa-corps"><aside class="pa-gauche" id="cr-gauche"></aside><main class="pa-droite" id="cr-contenu"></main></div>`;
    document.body.append(el);
    el.addEventListener('click', clic);
    el.addEventListener('input', (e) => { if (e.target.matches('[data-cr-mot]')) mot = e.target.value; });
    el.addEventListener('change', async (e) => {
      if (!e.target.matches('[data-cr-donner]')) return;
      try { S = await api('POST', '/api/createur/donner', {actif: e.target.checked}); } catch (err) { note(err.message, true); }
      rendre();
    });
    document.addEventListener('keydown', echap, true);
    await charger();
    rendre();
    suivre();
  }

  // ——— La mise en route. L’inscription est distincte de l’autorisation donnée à Dérush. ———
  async function accueil({premiere = false} = {}) {
    let cx, cr, suiviSon, occupe = false, ferme = false;
    const ias = ['claude', 'codex', 'gemini'];
    // Lire dans cet ordre pour ne pas revérifier toutes les IA en double.
    const lire = async (force = false) => {
      const etat = await api('GET', `/api/connexions${force ? '?force=ia' : ''}`);
      cr = await api('GET', '/api/createur');
      cx = etat;
    };
    try { await lire(); } catch (e) { return note(e.message, true); }
    // Une personne peut avoir ouvert un projet ou une autre fenêtre pendant les vérifications.
    if (premiere && o.peutAccueillir && !o.peutAccueillir()) return false;
    const f = o.feuille('', true);
    f.classList.add('accueil');
    f.setAttribute('aria-labelledby', 'ac-titre');
    const ouverte = () => !ferme && f.isConnected && f.classList.contains('accueil') && !!f.firstElementChild && (o.feuilleOuverte?.() ?? true);
    const arreter = () => { ferme = true; clearTimeout(suiviSon); window.removeEventListener('focus', retour); };
    const quitter = () => {
      arreter();
      api('POST', '/api/reglages/interface', {accueil_vu: true}).catch(() => {});
    };
    const choix = (id, titre, logos, texte, action, bouton, fait, suite = '', desactive = false) => `
      <section data-service="${id}" class="ac-etape${fait ? ' faite' : ''}">
        <div class="ac-ligne">
          <div class="ac-logos">${logos}</div>
          <div><b>${titre}</b>${fait ? `<span class="ac-branche">${ic('coche')}Prêt</span>` : ''}<p>${texte}</p></div>
          <button type="button" class="btn petit${fait || desactive ? '' : ' bleu'}" data-ac="${action}"${desactive ? ' disabled' : ''}>${bouton}</button>
        </div>${suite}
      </section>`;
    const rendreAccueil = () => {
      const prete = ias.find(m => cx[m]?.ok && cx.choisi === m) ?? ias.find(m => cx[m]?.ok);
      const treg = cx.treg ?? {};
      const son = cx.elevenlabs ?? {};
      const p = cr.profil;
      const actif = document.activeElement;
      const garder = f.contains(actif) && actif !== f;
      const ouvert = !!f.querySelector('[data-offres][open]');
      const position = f.scrollTop;
      const creerSon = inscription('elevenlabs', son, cx.liensAffilies, esc);
      const creerEffets = inscription('higgsfield', cx.higgsfield, cx.liensAffilies, esc);
      const creerTreg = inscription('treg', treg, cx.liensAffilies, esc);
      const texteSon = son.attente ? 'Autorise Dérush sur la page ElevenLabs ouverte dans ton navigateur.'
        : son.erreur || son.a_reconnecter ? esc(son.pourquoi)
        : son.ok ? 'Ton compte est relié. Crée des voix, de la musique et des bruitages dans Créer.'
        : 'Crée des voix off, de la musique et des bruitages avec tes crédits ElevenLabs.';
      const html = `<div class="ac-tete"><h3 id="ac-titre">${premiere ? 'Bienvenue dans Dérush' : 'Mise en route'}</h3>
        <p class="sous-titre">Dérush restera gratuit et open source. Choisis les services qui te sont utiles. Ils sont facultatifs et peuvent être payants.</p></div>
        ${choix('ia', 'Montage avec ton IA', ias.map(m => logo(m, 30)).join(''),
          prete ? `${esc(o.nomIA(prete))} est disponible pour monter tes vidéos.` : 'Un seul compte suffit. Choisis ChatGPT, Claude ou Gemini.',
          'connexions', prete ? 'Changer d’IA' : 'Brancher mon IA', !!prete,
          prete ? '' : `<details data-offres${ouvert ? ' open' : ''}><summary>Pas encore de compte IA&nbsp;?</summary>
            <div class="service-choix">${ias.map(renseignements).join('')}</div></details>`)}
        ${choix('elevenlabs', 'Son et voix avec ElevenLabs', logo('elevenlabs', 34), texteSon,
          son.ok ? 'connexions' : 'elevenlabs', son.ok ? 'Gérer' : son.attente ? 'En attente…' : son.erreur || son.a_reconnecter ? 'Rebrancher' : 'Brancher mon compte',
          !!son.ok, creerSon ? `<div class="ac-inscription">${creerSon}</div>` : '', !!son.attente || occupe)}
        ${cx.higgsfield ? choix('higgsfield', 'Effets spéciaux avec Higgsfield', logo('higgsfield', 34),
          'Prépare un extrait gratuitement. Pour générer un effet, choisis tes crédits ou ta clé API et valide le prix.',
          'higgsfield', 'Ouvrir', !!cx.higgsfield.ok,
          creerEffets ? `<div class="ac-inscription">${creerEffets}</div>` : '') : ''}
        ${choix('treg', 'Réseaux avec Treg', logo('treg', 34),
          treg.pret ? `Tes réseaux sont reliés${treg.jeton ? ' avec ta clé' : ' via Claude'}. Rien n’est publié sans ton accord.`
            : 'Relie TikTok, Instagram, YouTube ou LinkedIn pour suivre tes résultats. Tu valides chaque publication.',
          'relier', treg.pret ? 'Voir mes réseaux' : 'Relier mes réseaux', !!treg.pret,
          creerTreg ? `<div class="ac-inscription">${creerTreg}</div>` : '')}
        ${choix('profil', 'Ton profil de créateur', ic('baguette'),
          p ? `${jour(p.cree_le)} · ${esc(p.niche || p.resume.slice(0, 90))}`
            : cr.possible?.ok ? 'Ton IA peut analyser tes vidéos et les commentaires de ton public pour te proposer un montage à ton image.'
            : 'Branche une IA et relie tes réseaux pour adapter les montages à ton public.',
          'profil', p ? 'Voir mon profil' : cr.analyse?.etat === 'en_cours' ? 'Analyse en cours…' : 'Analyser mon profil',
          !!p, '', !p && !cr.possible?.ok && !cr.analyse)}
        <div class="pied"><span class="dim ac-plus">Tu peux tout modifier dans Menu → Mise en route.</span>
          <button type="button" class="btn principal" data-ac="fini">${prete || son.ok || treg.pret ? 'Commencer' : 'Essayer sans compte'}</button></div>`;
      if (f.dernierAccueil === html) return;
      f.dernierAccueil = html;
      f.innerHTML = html;
      f.scrollTop = position;
      if (garder) {
        const suivant = [...f.querySelectorAll('button:not(:disabled),summary')].find(b =>
          actif.dataset.ac ? b.dataset.ac === actif.dataset.ac : actif.dataset.lien ? b.dataset.lien === actif.dataset.lien : b.tagName === 'SUMMARY');
        (suivant ?? f).focus({preventScroll: true});
      }
    };
    // Le suivi d’une autorisation en cours ne réveille pas les autres services.
    const suivreSon = () => {
      clearTimeout(suiviSon);
      if (!ouverte() || !cx.elevenlabs?.attente) return;
      suiviSon = setTimeout(async () => {
        if (!ouverte()) return arreter();
        try {
          const etat = await api('GET', '/api/elevenlabs/etat');
          if (ouverte() && cx.elevenlabs?.attente && !etat.attente) {
            cx.elevenlabs = etat;
            rendreAccueil();
          }
        } catch { /* La fenêtre relira l’état au retour. */ }
        suivreSon();
      }, 2200);
    };
    let enCours = false, forceeA = 0;
    async function retour() {
      if (!ouverte()) return arreter();
      if (enCours || occupe) return;
      enCours = true;
      const force = !ias.some(m => cx[m]?.ok) && Date.now() - forceeA > 30000;
      if (force) forceeA = Date.now();
      try { await lire(force); } catch { return; } finally { enCours = false; }
      if (ouverte() && !occupe) { rendreAccueil(); suivreSon(); }
    }
    rendreAccueil();
    suivreSon();
    f.addEventListener('click', async e => {
      const lien = e.target.closest('[data-lien]');
      if (lien) {
        if (!e.isTrusted && lien.closest('[data-service="higgsfield"]')) return;
        try {
          await api('POST', '/api/lien', {url: lien.dataset.lien});
          if (ouverte() && lien.closest('[data-service="elevenlabs"]')) note('Une fois inscrit, reviens ici et clique sur « Brancher mon compte ».');
          if (ouverte() && lien.closest('[data-service="higgsfield"]')) note('Une fois inscrit, reviens ici et clique sur « Ouvrir » pour choisir ton accès.');
          if (ouverte() && lien.closest('[data-service="treg"]')) note('Une fois inscrit, reviens ici et clique sur « Relier mes réseaux ».');
        } catch (err) { note(err.message, true); }
        return;
      }
      const bouton = e.target.closest('[data-ac]');
      const a = bouton?.dataset.ac;
      if (!a || bouton.disabled) return;
      if (a === 'elevenlabs') {
        if (occupe || cx.elevenlabs?.ok || cx.elevenlabs?.attente) return;
        occupe = true;
        bouton.disabled = true;
        try {
          const son = await api('POST', '/api/elevenlabs/brancher');
          if (ouverte()) cx.elevenlabs = son;
        } catch (err) { note(err.message, true); }
        finally { occupe = false; bouton.disabled = false; }
        if (ouverte()) { rendreAccueil(); suivreSon(); }
        return;
      }
      quitter();
      if (a === 'fini') return o.fermerFeuille();
      if (a === 'connexions') return o.connexions?.();
      if (a === 'higgsfield') return o.higgsfield?.();
      if (a === 'relier') return o.guideTreg?.(() => accueil());
      if (a === 'profil') { o.fermerFeuille(); return ouvrir(); }
    });
    window.addEventListener('focus', retour);
    return true;
  }
  return {ouvrir, fermer, accueil, ouvert: () => !!el};
}
