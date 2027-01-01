// Dérush — l'association derrière Dérush. Le projet et son bouton précèdent le récit et les autres dons.
// Le serveur dit quoi montrer (lib/asso.mjs) : les cagnottes viennent de HelloAsso, par le site de l'association. Le
// paiement se fait sur la page de HelloAsso, dans le navigateur : aucune carte ne passe par Dérush.
// Rien ne part sans un clic : le diagnostic d'un bug est montré en entier avant « Envoyer ».

const COEUR = '<svg class="ic plein" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4s-7.6-4.5-7.6-10.1A4.3 4.3 0 0 1 8.7 6c1.4 0 2.6.7 3.3 1.8C12.700 6.700 13.900 6 15.300 6a4.300 4.300 0 0 1 4.300 4.300c0 5.600-7.600 10.100-7.600 10.100z"/></svg>';
const FLECHE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16 8M9.5 8H16v6.5"/></svg>';
const INSECTE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="8" height="11" rx="4"/><path d="M9.500 7.500a2.500 2.500 0 0 1 5 0M4.500 13H8M16 13h3.500M5.500 8.500 8.300 10.500M18.500 8.500l-2.800 2M5.500 18.500l2.800-2M18.500 18.500l-2.800-2M12 12v7"/></svg>';
const ENVELOPPE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="6" width="17" height="12" rx="2.500"/><path d="m4.500 8 7.500 5.500L19.500 8"/></svg>';

const FAITS = {
  calendrier: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  lieu: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  avion: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c.9 0 1.5.8 1.5 2v4.2l7 4.3v2l-7-2.2v4.200l2 1.500V20.500L12 19.500l-3.500 1V19l2-1.500V13.300l-7 2.200v-2l7-4.300V5c0-1.200.600-2 1.500-2z"/></svg>',
  groupe: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.5-3.200 2.700-5 5.500-5s5 1.800 5.500 5"/><circle cx="17" cy="9.500" r="2.300"/><path d="M16.500 14.200c2.200.200 3.700 1.700 4.100 4.300"/></svg>',
};

export function creerAsso(o) {
  const {api, note, esc, ic, logo, feuille, fermerFeuille, copierTexte} = o;
  const lien = (url) => api('POST', '/api/lien', {url}).catch((e) => note(e.message, true));
  const garde = {
    lire() { try { return JSON.parse(localStorage.getItem('derush.contact') || '{}'); } catch { return {}; } },
    ecrire(v) { try { localStorage.setItem('derush.contact', JSON.stringify(v)); } catch { /* stockage indisponible */ } },
  };
  let banniere = null; // l'état de la bannière, lu une fois par ouverture de l'accueil

  // Le logo local identifie la même affiche dans les deux vues, sans requête sur l’accueil.
  const pourTottori = (p) => p?.logo === '/marque/la-6t-a-tottori.webp';

  // ——— la bannière de l'accueil ———
  /** Le HTML de la bannière (vide si la personne l'a fermée). `b` : la réponse de /api/asso/banniere. */
  function htmlBanniere(b) {
    banniere = b;
    if (!b?.montrer) return '';
    const [titre, accroche] = b.projet?.titre.split(' : ') ?? [];
    const papier = pourTottori(b.projet);
    const message = (papier && accroche) || (titre ? 'Soutiens le projet des jeunes qui ont imaginé Dérush.' : 'Aide les jeunes qui ont imaginé Dérush à réaliser leurs projets.');
    return `<div class="don-banniere${papier ? ' don-tottori' : ''}" data-don="ouvrir">
      ${papier ? '<span class="don-riziere" aria-hidden="true"></span>' : `<span class="don-b-logo"><img src="/marque/yabai.webp" alt="${esc(b.nom)}" draggable="false"></span>`}
      <span class="don-b-txt"><b>${esc(titre || ('Soutenir ' + b.nom))}</b>${esc(message)}</span>
      ${papier ? '<span class="don-vol" aria-hidden="true"></span>' : ''}
      <button class="btn claude petit" data-don="ouvrir">${COEUR}<span>${titre ? 'Soutenir le projet' : 'Soutenir l’association'}</span></button>
      <button class="icone-btn don-fermer" data-don="masquer" aria-label="Masquer cette bannière pendant 30 jours" title="Masquer pendant 30 jours">${ic('fermer')}</button>
    </div>`;
  }
  /** Les liens du bas de l'accueil : soutenir, écrire, signaler un bug, les réseaux. */
  const htmlPied = () => `<div class="asso-pied"><span>Dérush restera gratuit et open source (GPLv3). Imaginé par les jeunes de YABAÏ.</span>
    <button class="btn lien" data-don="ouvrir">${COEUR}Soutenir</button><button class="btn lien" data-don="contact">${ENVELOPPE}Nous écrire</button><button class="btn lien" data-don="bug">${INSECTE}Signaler un bug</button></div>`;

  /** Les clics de la bannière et du pied (posé une fois sur l'écran d'accueil). */
  function ecouter(racine) {
    racine.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-don]');
      if (!b || !racine.contains(b)) return;
      const a = b.dataset.don;
      if (a === 'masquer') {
        e.stopPropagation();
        const carte = b.closest('.don-banniere');
        carte?.classList.add('part');
        setTimeout(() => carte?.remove(), 260);
        try { await api('POST', '/api/asso/banniere/masquer'); note('Bannière masquée pour 30 jours. Tu retrouveras « Soutenir l’association » dans le menu.'); } catch (err) { note(err.message, true); }
      } else if (a === 'ouvrir') { e.stopPropagation(); soutenir(); }
      else if (a === 'contact') contact();
      else if (a === 'bug') bug();
    });
  }

  // Les photos ne changent que sur demande. Une image absente laisse les autres et le don accessibles.
  function carrousel(scene, photos) {
    const vues = [];
    let i = 0, choix = false, ferme = false;
    const points = scene.querySelector('.don-points');
    const legende = scene.querySelector('.don-legende');
    const dire = (v) => { legende.innerHTML = `${esc(v.legende)}${v.credit ? ` <i>Photo : ${esc(v.credit)}</i>` : ''}`; };
    const montrer = (n) => {
      if (!vues.length) return;
      i = (n + vues.length) % vues.length;
      vues.forEach((v, k) => {
        v.el.classList.toggle('vue', k === i);
        v.el.setAttribute('aria-hidden', String(k !== i));
      });
      scene.classList.toggle('nue', !!vues[i].affiche); // une affiche porte son propre texte : rien n'est posé dessus
      dire(vues[i]);
      [...points.children].forEach((p, k) => {
        p.classList.toggle('actif', k === i);
        p.setAttribute('aria-pressed', String(k === i));
      });
    };
    photos.forEach((p, rang) => {
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.alt = p.legende;
      img.draggable = false;
      if (rang === 0) img.fetchPriority = 'high';
      if (p.cadre) img.style.objectPosition = p.cadre; // où regarder dans la photo recadrée (validé par le serveur)
      img.addEventListener('load', () => {
        if (ferme) return;
        const el = document.createElement('div');
        el.className = p.affiche ? 'don-photo affiche' : 'don-photo';
        el.append(img);
        scene.querySelector('.don-piste').append(el);
        const pt = document.createElement('button');
        pt.title = p.legende;
        pt.setAttribute('aria-label', p.legende);
        pt.addEventListener('click', () => { choix = true; montrer(vues.findIndex((v) => v.el === el)); });
        // les photos gardent l'ordre de asso.json, quel que soit l'ordre où elles arrivent
        const courante = vues[i]?.el ?? null;
        const place = vues.findIndex((v) => v.rang > rang);
        const k = place < 0 ? vues.length : place;
        vues.splice(k, 0, {el, legende: p.legende, credit: p.credit, affiche: p.affiche, rang});
        points.insertBefore(pt, points.children[k] ?? null);
        scene.classList.add('a-photos');
        scene.classList.toggle('une-seule', vues.length < 2);
        montrer(choix && courante ? vues.findIndex((v) => v.el === courante) : 0);
      });
      // une photo qui ne vient pas (hors ligne, retirée du site) est simplement passée
      img.src = p.src;
    });
    const aller = (pas) => { if (vues.length > 1) { choix = true; montrer(i + pas); } };
    scene.querySelector('[data-photo="avant"]')?.addEventListener('click', () => aller(-1));
    scene.querySelector('[data-photo="apres"]')?.addEventListener('click', () => aller(1));
    scene.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.stopPropagation();
      e.preventDefault();
      aller(e.key === 'ArrowLeft' ? -1 : 1);
    });
    return () => { ferme = true; vues.length = 0; };
  }

  // l'espace des milliers : une espace insécable ordinaire, que toutes les polices ont (l'espace fine manque à certaines)
  const somme = (n) => `${n.toLocaleString('fr-FR').replace(/[\u202f\u2009 ]/g, '\u00a0')}\u00a0€`;

  // ——— « Soutenir » ———
  const reseaux = (liste) => liste.map((r) => `<button class="don-reseau mini" data-lien="${esc(r.lien)}" title="${esc(`${r.nom} : ${r.compte}`)}" aria-label="${esc(`${r.nom} : ${r.compte}`)}">${logo(r.id, 26)}</button>`).join('');
  const carteDon = (d, {projet = false} = {}) => {
    const jours = projet && d.jours != null && d.jours >= 0 ? (d.jours === 0 ? 'dernier jour' : `encore ${d.jours} jour${d.jours > 1 ? 's' : ''}`) : null;
    const objectif = projet && d.objectif ? `Objectif : ${d.objectif.toLocaleString('fr-FR')} €` : null;
    return `<div class="don-choix${projet ? ' projet' : ''}">
      <small class="don-sur">${projet ? `${ic('etincelle', 'plein')}Un projet en cours${jours ? ` · ${jours}` : ''}` : `${COEUR}L’association`}</small>
      <b>${esc(d.titre)}</b>
      <p>${esc(d.texte)}</p>
      <div class="don-choix-bas">${objectif ? `<span class="don-objectif">${esc(objectif)}</span>` : '<span></span>'}${projet
        ? `<button class="btn claude" data-lien="${esc(d.lien)}">${esc(d.bouton)}${FLECHE}</button>`
        : `<button class="btn don-second" data-libre>${esc(d.bouton)}</button>`}</div>
    </div>`;
  };

  // ——— le don libre : un montant choisi ici, payé sur HelloAsso (sans cagnotte) ———
  const euros = (n) => n.toLocaleString('fr-FR', {minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2});
  /** Le formulaire du don libre (la seconde page de la fenêtre « Soutenir »). */
  const pageLibre = (d) => {
    const l = d.libre ?? {montants: [5, 10, 20, 50, 100], min: 1, max: 20000, deduction: 0.66};
    const g = garde.lire();
    return `<button class="btn lien don-retour" data-retour>${ic('prec')}Retour</button>
      <h3 class="don-titre" id="don-titre-libre">Un don libre<br><em>à l’association ${esc(d.asso.nom)}</em></h3>
      <p class="don-histoire">Ce don soutient l’ensemble des projets des jeunes.</p>
      <div class="don-montants" role="group" aria-label="Le montant de ton don">${l.montants.map((m) => `<button data-montant="${m}" aria-pressed="${m === 20}"${m === 20 ? ' class="actif"' : ''}>${m} €</button>`).join('')}
        <label class="don-autre" title="Un autre montant, à partir de ${l.min} €"><input id="don-autre" inputmode="decimal" autocomplete="off" maxlength="9" placeholder="Autre"><span>€</span></label></div>
      <p class="don-cout" aria-live="polite"></p>
      <div class="asso-deux"><label class="champ"><span>Ton prénom</span><input id="don-prenom" autocomplete="given-name" maxlength="60"></label>
        <label class="champ"><span>Ton nom</span><input id="don-nom" autocomplete="family-name" maxlength="60"></label></div>
      <label class="champ"><span>Ton e-mail (HelloAsso t’y envoie ton reçu fiscal)</span><input id="don-email" type="email" autocomplete="email" maxlength="200" placeholder="toi@exemple.fr" value="${esc(g.email ?? '')}"></label>
      <label class="champ"><span>Un mot pour les jeunes (facultatif ; il peut être affiché sur le site de l’association)</span><input id="don-mot" maxlength="300" placeholder="Bravo, continuez !"></label>
      <label class="bug-joindre"><input type="checkbox" id="don-anonyme"><span>Don anonyme</span><small class="dim">ton nom n’est pas transmis</small></label>
      <button class="btn claude don-payer" data-donner>${COEUR}<span></span>${FLECHE}</button>
      <p class="asso-repli dim"></p>
      <p class="don-note">${ic('cadenas')}<span>Tu confirmes le paiement sur HelloAsso. Le site de l’association lui transmet ton e-mail et, sauf don anonyme, ton prénom et ton nom. Dérush ne les conserve pas.${d.dons.asso?.lien ? ` <button class="btn lien" data-lien="${esc(d.dons.asso.lien)}">Voir la page de YABAÏ sur HelloAsso</button>` : ''}</span></p>`;
  };
  /** Fait vivre le formulaire : le montant choisi, ce qu'il coûte après impôt, l'envoi. */
  function brancherLibre(f, d) {
    const l = d.libre ?? {min: 1, max: 20000, deduction: 0.66};
    const page = f.querySelector('.don-page.libre');
    const autre = page.querySelector('#don-autre');
    let montant = 20;
    const lire = () => { const v = Number(String(autre.value).trim().replace(/\s/g, '').replace(',', '.')); return autre.value.trim() ? (Number.isFinite(v) ? v : NaN) : montant; };
    const dire = () => {
      const m = lire();
      const bon = Number.isFinite(m) && m >= l.min && m <= l.max;
      page.querySelector('.don-cout').innerHTML = bon
        ? `<b>${euros(m)} €</b> donnés. Si tu es éligible, compte environ <b>${euros(Math.round(m * (1 - l.deduction) * 100) / 100)} €</b> avec une réduction de ${Math.round(l.deduction * 100)} %.`
        : `Un don va de ${l.min} € à ${l.max.toLocaleString('fr-FR')} €.`;
      const b = page.querySelector('[data-donner]');
      b.disabled = !bon || b.classList.contains('attente');
      b.querySelector('span').textContent = bon ? `Donner ${euros(m)} € avec HelloAsso` : 'Choisis un montant';
    };
    const choisir = () => {
      page.querySelectorAll('[data-montant]').forEach((x) => {
        const actif = !autre.value.trim() && Number(x.dataset.montant) === montant;
        x.classList.toggle('actif', actif);
        x.setAttribute('aria-pressed', String(actif));
      });
      dire();
    };
    autre.addEventListener('input', choisir);
    page.querySelector('#don-anonyme').addEventListener('change', (e) => { for (const id of ['#don-prenom', '#don-nom']) page.querySelector(id).disabled = e.target.checked; });
    page.addEventListener('click', async (e) => {
      const m = e.target.closest('[data-montant]');
      if (m) { montant = Number(m.dataset.montant); autre.value = ''; return choisir(); }
      const b = e.target.closest('[data-donner]');
      if (!b || b.disabled || b.classList.contains('attente')) return;
      const anonyme = page.querySelector('#don-anonyme').checked;
      const corps = {montant: lire(), anonyme, prenom: anonyme ? '' : page.querySelector('#don-prenom').value,
        nom: anonyme ? '' : page.querySelector('#don-nom').value, email: page.querySelector('#don-email').value, message: page.querySelector('#don-mot').value};
      b.disabled = true;
      b.classList.add('attente');
      try {
        const r = await api('POST', '/api/asso/don', corps);
        await lien(r.lien);
        page.innerHTML = `<div class="don-merci"><span class="don-b-logo grand"><img src="/marque/yabai.webp" alt="" draggable="false"></span>
          <h3 class="don-titre" id="don-titre-libre">Merci !<br><em>Plus qu’un geste.</em></h3>
          <p class="don-histoire">La page de paiement de HelloAsso est ouverte dans ton navigateur : il te reste à y valider ton don de <b>${euros(r.montant)} €</b>. Ton reçu fiscal arrive ensuite par e-mail.</p>
          <div class="pied"><button class="btn" data-lien="${esc(r.lien)}" title="La page reste ouverte un quart d’heure">Rouvrir la page de paiement</button><button class="btn principal" data-fermer>Fermer</button></div></div>`;
      } catch (err) {
        note(err.message, true);
        const z = page.querySelector('.asso-repli');
        if (z && err.repli?.lien) z.innerHTML = `Autrement : <button class="btn petit" data-lien="${esc(err.repli.lien)}">Ouvrir la page HelloAsso de l’association</button>`;
        b.classList.remove('attente');
        dire();
      }
    });
    dire();
  }

  /** Une étape du récit : la somme, quand, et comment ils ont fait. */
  const etape = (e) => `<li class="don-etape${e.suite ? ' suite' : ''}">
      <span class="don-etape-chiffre">${e.montant ? `<b>${somme(e.montant)}</b>` : ''}${e.mention ? `<small>${esc(e.mention)}</small>` : ''}</span>
      <span class="don-etape-texte"><small>${esc(e.quand)}</small><span>${esc(e.texte)}</span>${e.suite ? `<button class="btn lien don-vers-projet" data-vers-projet>${COEUR}Les aider à partir</button>` : ''}</span>
    </li>`;

  const galerie = (nom, image) => `<div class="don-photos" role="group" aria-roledescription="carrousel" aria-label="${esc(nom)}">
    <div class="don-piste"></div>
    <div class="don-vide"><img class="don-projet-attente" src="${esc(image || '/marque/yabai.webp')}" alt="" draggable="false"></div>
    <button class="don-fleche g" data-photo="avant" aria-label="Image précédente">${ic('prec')}</button>
    <button class="don-fleche d" data-photo="apres" aria-label="Image suivante">${ic('suiv')}</button>
    <div class="don-bas-photo"><span class="don-legende" aria-live="polite"></span><span class="don-points"></span></div>
  </div>`;

  // L’affiche de la campagne garde du vrai texte et un logo lisible même hors ligne.
  function entetePapier(p, titre) {
    const date = p.faits.find((f) => f.icone === 'calendrier')?.texte;
    const [debut, age] = (p.devise || titre).split(/(\d.*)/, 2);
    return `<div class="don-estampille">
        <img src="${esc(p.logo)}" alt="${esc(titre)}" draggable="false">
        ${date ? `<span>${esc(date)}</span>` : ''}
      </div>
      <h3 id="don-titre-projet" class="don-titre" aria-label="${esc(titre + ' · ' + p.devise)}">${esc(debut.trimEnd())}${age ? ` <em>${esc(age)}</em>` : ''}</h3>`;
  }

  // Un seul appel au don. Sans collecte ouverte, c'est le don libre à l'association.
  const vitrine = (p, d) => {
    const asso = d.dons.asso;
    const titre = p?.titre.split(' : ')[0] || `Soutenir ${d.asso.nom}`;
    const jours = d.direct && p?.jours != null && p.jours >= 0
      ? (p.jours === 0 ? 'Dernier jour' : `${p.jours} jour${p.jours === 1 ? ' restant' : 's restants'}`) : '';
    const action = p ? (d.direct ? p.bouton : 'Voir la collecte sur HelloAsso') : asso?.bouton;
    const papier = pourTottori(p);
    const photos = galerie(p ? 'Images du projet' : 'Photos de l’association', p?.logo);
    return `<section class="don-projet${papier ? ' don-tottori' : ''}" aria-labelledby="don-titre-projet">
      <div class="don-projet-corps">
        ${papier ? entetePapier(p, titre) : `<h3 id="don-titre-projet" class="don-titre">${esc(titre)}</h3>`}
        <p>${esc(p?.texte || asso?.texte || d.asso.mission)}</p>
        ${p?.objectif || jours ? `<div class="don-reperes">
          ${p?.objectif ? `<span>Objectif <b>${somme(p.objectif)}</b></span>` : ''}
          ${jours ? `<span>${esc(jours)}</span>` : ''}
        </div>` : ''}
        ${action ? `<button class="btn claude don-primaire" ${p ? `data-lien="${esc(p.lien)}"` : 'data-libre'}>${COEUR}<span>${esc(action)}</span>${p ? FLECHE : ''}</button>
        <small class="don-confiance">${ic('cadenas')}${p && !d.direct ? 'Disponibilité à vérifier sur HelloAsso' : 'Paiement sur HelloAsso'}</small>` : ''}
      </div>
      ${papier ? `<div class="don-album">
        ${photos}
        <button class="btn don-decouvrir" data-lien="${esc(new URL('/la-6t-a-tottori', d.asso.site).href)}" title="Le film du projet a été monté avec Dérush. Ouvrir sur le site de YABAÏ.">${ic('lire', 'plein')}<span>Voir le film<small>Monté avec Dérush</small></span>${FLECHE}</button>
      </div>` : photos}
    </section>`;
  };

  const histoire = (p, r, nom) => `<details class="don-plus don-recit">
    <summary data-recit>${p ? 'Le projet et l’histoire de ' : 'L’histoire de '}${esc(nom)}${ic('suiv')}</summary>
    <div class="don-detail">
      ${p ? `<div class="don-suite-projet">
        ${p.devise && !pourTottori(p) ? `<b>${esc(p.devise)}</b>` : ''}
        ${p.faits?.length ? `<ul class="don-faits">${p.faits.map((x) => `<li>${x.icone === 'coeur' ? COEUR : x.icone === 'outil' ? ic('outil') : (FAITS[x.icone] ?? COEUR)}<span>${esc(x.texte)}</span></li>`).join('')}</ul>` : ''}
        ${p.videos?.length ? `<div class="don-videos">${p.videos.map((v) => `<button class="btn lien don-video" data-lien="${esc(v.lien)}" title="S’ouvre dans ton navigateur">${ic('lire', 'plein')}${esc(v.titre)}</button>`).join('')}</div>` : ''}
      </div>` : ''}
      ${r.intro ? `<p class="don-intro">${esc(r.intro)}</p>` : ''}
      ${r.etapes?.length ? `<ol class="don-etapes">${r.etapes.map(etape).join('')}</ol>` : ''}
      ${p ? galerie('Photos de l’association') : ''}
    </div>
  </details>`;

  /** Revolut : une ligne discrète ; au clic, le code QR à scanner avec le téléphone (le don se fait dans l'app). */
  const ligneRevolut = (r) => (r ? `<div class="don-revolut">
      <button class="don-revolut-tete" data-revolut aria-expanded="false">${logo('revolut', 30)}<span><b>${esc(r.titre)}</b><small>${esc(r.accroche || 'Tu as l’app ? Donne depuis ton téléphone.')}</small></span>${ic('suiv')}</button>
      <div class="don-revolut-detail cache">
        ${r.qr ? `<svg class="don-qr" viewBox="0 0 ${r.qr.taille} ${r.qr.taille}" role="img" aria-label="Code QR de la page de don de l’association sur Revolut" shape-rendering="crispEdges"><rect width="${r.qr.taille}" height="${r.qr.taille}" fill="#fff"/><path d="${esc(r.qr.d)}" fill="#111"/></svg>` : ''}
        <span>${r.qr ? '<b>Scanne ce code avec ton téléphone.</b>' : ''}<small>${esc(r.texte)}</small><button class="btn lien" data-lien="${esc(r.lien)}">${esc(r.bouton)}${FLECHE}</button></span>
      </div>
    </div>` : '');

  async function soutenir() {
    const fermer = `<button class="icone-btn don-clore" data-fermer aria-label="Fermer" title="Fermer">${ic('fermer')}</button>`;
    const f = feuille(`<div class="don-attente" role="status">${fermer}<span class="don-b-logo grand"><img src="/marque/yabai.webp" alt="YABAÏ" draggable="false"></span><p class="sous-titre">Ouverture du projet…</p></div>`, true);
    f.classList.add('soutien');
    const attente = f.querySelector('.don-attente');
    attente.querySelector('[data-fermer]').addEventListener('click', () => fermerFeuille());
    let d;
    try { d = await api('GET', '/api/asso'); }
    catch (e) {
      if (attente.isConnected) { fermerFeuille(); note(e.message, true); }
      return;
    }
    if (!attente.isConnected) return;
    if (attente.contains(document.activeElement)) f.focus({preventScroll: true});
    const a = d.asso;
    const [vedette, ...autres] = d.dons.projets ?? [];
    f.innerHTML = `<div class="don-entete">
        <span class="don-b-logo"><img src="/marque/yabai.webp" alt="${esc(a.nom)}" draggable="false"></span>
        <span>L’association derrière Dérush</span>${fermer}
      </div>
      <div class="don-corps">
        <div class="don-page accueil">
          ${vitrine(vedette, d)}
          ${histoire(vedette, a.recit ?? {}, a.nom)}
          <details class="don-plus">
            <summary>Autres façons d’aider${ic('suiv')}</summary>
            <div class="don-detail">
              <div class="don-liste">${autres.map((p) => carteDon(d.direct ? p : {...p, jours: null, bouton: 'Voir sur HelloAsso'}, {projet: true})).join('')}${vedette && d.dons.asso ? carteDon(d.dons.asso) : ''}</div>
              ${ligneRevolut(d.dons.revolut)}
              <p class="don-note">${ic('cadenas')}<span>${esc(a.fiscal)} ${esc(a.paiement)}</span></p>
              <div class="don-suite">
                <div class="don-suite-haut"><span class="don-suite-t">Suivre les jeunes</span><div class="don-reseaux">${reseaux(d.reseaux)}</div></div>
                <div class="don-liens"><button class="btn lien" data-lien="${esc(a.site)}">${ic('globe')}yabai.fr</button><button class="btn lien" data-asso="contact">${ENVELOPPE}Nous écrire</button>${d.depot ? `<button class="btn lien" data-lien="${esc(d.depot)}" title="Dérush est un logiciel libre (licence GPL-3.0) : son code est ouvert à tous">${logo('github', 14)}Code source</button>` : ''}</div>
              </div>
            </div>
          </details>
        </div>
        <div class="don-page libre cache">${pageLibre(d)}</div>
      </div>`;
    f.setAttribute('aria-labelledby', 'don-titre-projet');
    brancherLibre(f, d);
    const corps = f.querySelector('.don-corps');
    const accueil = f.querySelector('.don-page.accueil');
    const libre = f.querySelector('.don-page.libre');
    const appel = accueil.querySelector('.don-primaire');
    const recit = accueil.querySelector('.don-recit');
    const images = vedette?.images?.length ? vedette.images :
      vedette?.image ? [{src: vedette.image, legende: vedette.titre, affiche: true}] : [];
    // Le groupe est visible d’abord. Pour Tottori, c’est lui qui figure sur l’affiche.
    const vues = !vedette ? d.photos : pourTottori(vedette) ? images :
      [...images.filter((x) => !x.affiche), ...images.filter((x) => x.affiche)];
    accueil.querySelectorAll('.don-projet-attente').forEach((img) => {
      img.addEventListener('error', () => { img.src = '/marque/yabai.webp'; }, {once: true});
    });
    const arreterProjet = carrousel(accueil.querySelector('.don-projet .don-photos'), vues ?? []);
    let arreterRecit;
    recit.addEventListener('toggle', () => {
      if (recit.open && vedette && !arreterRecit && recit.isConnected) {
        arreterRecit = carrousel(recit.querySelector('.don-photos'), d.photos ?? []);
      }
    });
    const arreter = () => { arreterProjet(); arreterRecit?.(); };
    f.avantFermeture = arreter;
    let retour, position;
    // Le retour du don libre retrouve la section d'où l'on est parti.
    const pages = (ouvrir) => {
      f.setAttribute('aria-labelledby', ouvrir ? 'don-titre-libre' : 'don-titre-projet');
      accueil.classList.toggle('cache', ouvrir);
      libre.classList.toggle('cache', !ouvrir);
      corps.scrollTop = ouvrir ? 0 : position;
      (ouvrir ? libre.querySelector('#don-prenom') : retour)?.focus({preventScroll: true});
    };
    f.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fermer]')) return fermerFeuille();
      const bouton = e.target.closest('[data-libre]');
      if (bouton) {
        retour = bouton;
        position = corps.scrollTop;
        return pages(true);
      }
      if (e.target.closest('[data-retour]')) return pages(false);
      if (e.target.closest('[data-vers-projet]')) {
        corps.scrollTop = 0;
        appel?.focus({preventScroll: true});
        return;
      }
      const rv = e.target.closest('[data-revolut]');
      if (rv) {
        const detail = rv.parentElement.querySelector('.don-revolut-detail');
        const ouvert = detail.classList.toggle('cache') === false;
        rv.setAttribute('aria-expanded', String(ouvert));
        rv.parentElement.classList.toggle('ouvert', ouvert);
        if (ouvert) detail.scrollIntoView({block: 'nearest', behavior: 'auto'});
        return;
      }
      const l = e.target.closest('[data-lien]');
      if (l) {
        try { await api('POST', '/api/lien', {url: l.dataset.lien}); }
        catch (err) { return note(err.message, true); }
        if (l.classList.contains('don-video')) note('La vidéo s’ouvre dans ton navigateur.');
        else if (l.classList.contains('don-decouvrir')) note('Le projet s’ouvre sur le site de YABAÏ.');
        else if (l.closest('.don-choix, .don-projet')) note('La page de HelloAsso s’ouvre dans ton navigateur.', false, true);
        else if (l.closest('.don-revolut')) note('La page de Revolut s’ouvre dans ton navigateur. Merci pour eux !', false, true);
        return;
      }
      const autre = e.target.closest('[data-asso]')?.dataset.asso;
      if (autre === 'contact') { arreter(); contact(); }
    });
  }

  // ——— « Nous écrire » ———
  const champsQui = (g) => `<div class="asso-deux"><label class="champ"><span>Ton nom ou ton pseudo</span><input id="as-nom" autocomplete="name" maxlength="80" value="${esc(g.nom ?? '')}"></label>
    <label class="champ"><span>Ton e-mail (pour te répondre)</span><input id="as-email" type="email" autocomplete="email" maxlength="200" placeholder="toi@exemple.fr" value="${esc(g.email ?? '')}"></label></div>`;
  const repli = (e, f) => { const z = f.querySelector('.asso-repli'); if (z && e.repli?.email) z.innerHTML = `Autrement : écris à <b class="selectionnable">${esc(e.repli.email)}</b> <button class="btn petit" data-copier="${esc(e.repli.email)}">${ic('copier')}Copier l’adresse</button>`; };

  async function contact() {
    let d = null;
    try { d = await api('GET', '/api/asso'); } catch { /* hors ligne : le formulaire reste, avec l'adresse */ }
    const a = d?.asso ?? {nom: 'YABAÏ', contact: 'contact@yabai.fr', site: 'https://www.yabai.fr', lieu: ''};
    const g = garde.lire();
    const f = feuille(`<h3 class="asso-h">Nous écrire</h3>
      <p class="sous-titre">Une question, une idée, un partenariat, l’envie de tester Dérush avec tes jeunes ? L’équipe de ${esc(a.nom)} te répond par e-mail.</p>
      ${champsQui(g)}
      <label class="champ"><span>Sujet</span><select id="as-sujet"><option>Une question sur Dérush</option><option>Une idée pour Dérush</option><option>Un partenariat, du mécénat</option><option>L’association et ses projets</option><option>Autre chose</option></select></label>
      <label class="champ"><span>Ton message</span><textarea id="as-message" rows="6" maxlength="6000" placeholder="Écris-nous comme tu parles."></textarea></label>
      <p class="asso-repli dim"></p>
      <div class="asso-infos"><span>${ENVELOPPE}<b class="selectionnable">${esc(a.contact)}</b></span><button class="btn lien" data-lien="${esc(a.site)}">${ic('globe')}yabai.fr</button>${a.lieu ? `<span>${ic('drapeau')}${esc(a.lieu)}</span>` : ''}<span class="espace"></span><span class="asso-reseaux">${(d?.reseaux ?? []).map((r) => `<button class="don-reseau mini" data-lien="${esc(r.lien)}" title="${esc(`${r.nom} : ${r.compte}`)}">${logo(r.id, 24)}</button>`).join('')}</span></div>
      <div class="pied"><small class="dim asso-part">Ton message part par le formulaire de contact de yabai.fr.</small><span class="espace"></span><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-envoyer>${ic('envoi')}Envoyer</button></div>`);
    f.classList.add('asso');
    f.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fermer]')) return fermerFeuille();
      const l = e.target.closest('[data-lien]');
      if (l) return lien(l.dataset.lien);
      const c = e.target.closest('[data-copier]');
      if (c) { await copierTexte(c.dataset.copier); return note('Adresse copiée.'); }
      const b = e.target.closest('[data-envoyer]');
      if (!b) return;
      const corps = {nom: f.querySelector('#as-nom').value, email: f.querySelector('#as-email').value, sujet: `[Dérush] ${f.querySelector('#as-sujet').value}`, message: f.querySelector('#as-message').value};
      b.disabled = true;
      try {
        await api('POST', '/api/asso/contact', corps);
        garde.ecrire({nom: corps.nom.trim(), email: corps.email.trim()});
        fermerFeuille();
        note('Message envoyé. L’équipe te répond par e-mail.', false, true);
      } catch (err) { note(err.message, true); repli(err, f); b.disabled = false; }
    });
    setTimeout(() => f.querySelector(g.nom ? '#as-message' : '#as-nom')?.focus(), 60);
  }

  // ——— « Signaler un bug » ———
  /** `contexte` : une phrase déjà connue (l'erreur affichée dans la conversation), posée dans la description. */
  async function bug(contexte = '') {
    const g = garde.lire();
    const f = feuille(`<h3 class="asso-h">Signaler un bug</h3>
      <p class="sous-titre">Dis-nous ce qui s’est passé. Dérush joint son diagnostic (ce qu’il a noté, ce qui est installé) : tu le vois en entier avant d’envoyer.</p>
      <label class="champ"><span>Qu’est-ce qui s’est passé ? Que faisais-tu ?</span><textarea id="as-quoi" rows="4" maxlength="4000" placeholder="Exemple : j’ai demandé une vidéo de 30 s, l’IA s’est arrêtée au bout de 2 minutes avec un message d’erreur.">${esc(contexte)}</textarea></label>
      <div class="bug-analyse"><div class="bug-attente">${ic('loupe')}<span>Dérush cherche ce qui a pu se passer…</span></div></div>
      ${champsQui(g)}
      <label class="bug-joindre"><input type="checkbox" id="as-joindre" checked><span>Joindre le diagnostic</span><button class="btn lien" data-voir>Voir ce qui part</button></label>
      <pre class="bug-rapport selectionnable cache" tabindex="0"></pre>
      <p class="asso-repli dim"></p>
      <div class="pied"><button class="btn petit" data-copier-rapport title="Copier le diagnostic, pour le coller où tu veux">${ic('copier')}Copier</button><button class="btn petit" data-ticket title="Ouvrir un ticket sur GitHub (public) : le diagnostic y est déjà, sans ton nom ni ton adresse">${logo('github', 16)}Ticket GitHub</button><span class="espace"></span><button class="btn" data-fermer>Annuler</button><button class="btn principal" data-envoyer>${ic('envoi')}Envoyer à l’équipe</button></div>`, true);
    f.classList.add('asso', 'bug');
    let diag = null;
    api('GET', '/api/asso/diagnostic').then((d) => {
      if (!f.isConnected) return;
      diag = d;
      f.querySelector('.bug-rapport').textContent = d.texte;
      const z = f.querySelector('.bug-analyse');
      z.innerHTML = d.pistes.length
        ? `<b class="bug-t">${ic('loupe')}Ce que Dérush a trouvé</b>${d.pistes.map((p) => `<div class="bug-piste"><b>${esc(p.cause)}${p.fois > 1 ? ` <i>${p.fois} fois</i>` : ''}</b><span>${ic('eclair', 'plein')}À essayer : ${esc(p.geste)}</span></div>`).join('')}<small class="dim">Si ça ne règle rien, envoie quand même : le rapport nous dira le reste.</small>`
        : `<b class="bug-t">${ic('loupe')}${d.erreurs ? `Dérush a noté ${d.erreurs} erreur${d.erreurs > 1 ? 's' : ''}, sans en reconnaître la cause.` : 'Dérush n’a noté aucune erreur de son côté.'}</b><small class="dim">${d.erreurs ? 'Elles sont dans le diagnostic : l’équipe les lira.' : 'Ta description compte d’autant plus : dis-nous l’écran, le bouton, ce que tu attendais.'}</small>`;
    }).catch((e) => { if (f.isConnected) f.querySelector('.bug-analyse').innerHTML = `<small class="dim">Le diagnostic n’a pas pu être fait (${esc(e.message)}). Tu peux quand même envoyer ta description.</small>`; });
    f.addEventListener('click', async (e) => {
      if (e.target.closest('[data-fermer]')) return fermerFeuille();
      if (e.target.closest('[data-voir]')) { e.preventDefault(); const p = f.querySelector('.bug-rapport'); p.classList.toggle('cache'); if (!p.classList.contains('cache')) p.scrollIntoView({block: 'nearest', behavior: 'smooth'}); return; }
      const c = e.target.closest('[data-copier]');
      if (c) { await copierTexte(c.dataset.copier); return note('Adresse copiée.'); }
      if (e.target.closest('[data-copier-rapport]')) { await copierTexte(`${f.querySelector('#as-quoi').value.trim()}\n\n${diag?.texte ?? ''}`.trim()); return note('Description et diagnostic copiés.'); }
      if (e.target.closest('[data-ticket]')) { if (!diag?.ticket) return note('Le diagnostic n’est pas encore prêt.', true); note('La page de GitHub s’ouvre : c’est public, écris-y ce qui s’est passé.'); return lien(diag.ticket); }
      const b = e.target.closest('[data-envoyer]');
      if (!b) return;
      const corps = {nom: f.querySelector('#as-nom').value, email: f.querySelector('#as-email').value, description: f.querySelector('#as-quoi').value, joindre: f.querySelector('#as-joindre').checked, rapport: diag?.texte ?? null};
      b.disabled = true;
      try {
        await api('POST', '/api/asso/bug', corps);
        garde.ecrire({nom: corps.nom.trim(), email: corps.email.trim()});
        fermerFeuille();
        note('Bug signalé. Merci : l’équipe te répond par e-mail.', false, true);
      } catch (err) { note(err.message, true); repli(err, f); b.disabled = false; }
    });
    setTimeout(() => f.querySelector('#as-quoi')?.focus(), 60);
  }

  // ——— les erreurs de l'interface vont au journal de Dérush (jamais ailleurs) ———
  function ecouterErreurs() {
    let dernier = 0;
    let total = 0;
    const noter = (message, detail, ou) => {
      const t = Date.now();
      if (!message || t - dernier < 3000 || total >= 20) return; // pas d'avalanche
      if (/en pause|Failed to fetch|Load failed|NetworkError|ResizeObserver/i.test(message)) return; // Dérush arrêté, ou sans gravité
      dernier = t; total++;
      fetch('/api/journal', {method: 'POST', headers: {'content-type': 'application/json', 'x-derush-jeton': document.querySelector('meta[name="derush-jeton"]')?.content ?? ''}, body: JSON.stringify({message, detail, ou})}).catch(() => {});
    };
    window.addEventListener('error', (e) => noter(String(e.message ?? ''), String(e.error?.stack ?? '').split('\n').slice(1, 5).join('\n'), e.filename ? `${String(e.filename).replace(/^https?:\/\/[^/]+/, '')}:${e.lineno}` : null));
    window.addEventListener('unhandledrejection', (e) => noter(`Promesse rejetée : ${String(e.reason?.message ?? e.reason ?? '')}`, String(e.reason?.stack ?? '').split('\n').slice(1, 5).join('\n'), null));
  }

  return {htmlBanniere, htmlPied, ecouter, soutenir, contact, bug, ecouterErreurs, COEUR, etat: () => banniere};
}
