// Les propositions se dessinent dans la fenêtre de Dérush, même avant le premier rendu vidéo.
import {chargerPolices, POLICES} from './moteur.js';

/** Une demande de miniature seule. Une demande de montage avec une miniature suit la conversation habituelle. */
export function souhaitMiniature(message) {
  const texte = message.trim();
  const avecBrief = /^\/?miniature\s*:\s*([\s\S]{1,900})$/i.exec(texte);
  if (avecBrief) return avecBrief[1].trim();
  const demande = /^(?:(?:fais|crée|génère|propose|prépare)(?:[ -]moi)?|(?:peux-tu|pourrais-tu|tu peux) (?:me )?(?:faire|créer|générer|proposer|préparer)|j['’]aimerais|je voudrais|je veux)\s+(?:une|la|ma|des) miniatures?\b/i.exec(texte);
  if (!demande) return null;
  const suite = texte.slice(demande[0].length).trim().replace(/^(?:de|pour) (?:ma|la|cette) vidéo\b/i, '').trim();
  // Une deuxième action sur le film appartient au monteur, qui reçoit alors le message entier.
  const actions = suite.split(/\bet\b|\bpuis\b|\bensuite\b|[,.!;]/i).map((partie) => partie.trim());
  if (actions.some((a) => /^(?:de )?(?:monte[rz]?|découpe[rz]?|exporte[rz]?|publie[rz]?|sous-titre[rz]?|rends?|rendre)\b/i.test(a)
    || /^(?:(?:fais|faire|crée[rz]?|prépare[rz]?) )?(?:le|la|un|une|ma|mon) (?:montage|vidéo|bande-annonce)\b/i.test(a))) return null;
  const souhait = suite.replace(/^[\s,:.!?–—-]+/, '').trim();
  return souhait.length <= 900 ? souhait : null;
}

function chargerImage(url) {
  const image = new Image();
  return new Promise((ok, ko) => {
    image.onload = () => ok(image);
    image.onerror = () => ko(new Error('Dérush n’a pas pu lire une image de la miniature.'));
    image.src = url;
  });
}
/** L'agent reçoit le même dessin que l'aperçu de l'atelier. */
export async function jpegMiniature({composition, dimensions}, adresses) {
  const images = {};
  await Promise.all([chargerPolices(), ...Object.entries(adresses).map(async ([id, url]) => { images[id] = await chargerImage(url); })]);
  const toile = document.createElement('canvas');
  dessinerMiniature(toile, composition, images, dimensions);
  return toile.toDataURL('image/jpeg', .92);
}
function tracerPhoto(ctx, im, x, y, l, h, c) {
  const w = im.naturalWidth, v = im.naturalHeight;
  if (c.source === 'logo') {
    const r = Math.min(l / w, h / v);
    ctx.drawImage(im, x + (l - w * r) / 2, y + (h - v * r) / 2, w * r, v * r);
    return;
  }
  const r = Math.max(l / w, h / v), largeur = l / r, hauteur = h / r;
  const gauche = Math.max(0, Math.min(w - largeur, w * (c.foyer_x ?? 50) / 100 - largeur / 2));
  const haut = Math.max(0, Math.min(v - hauteur, v * (c.foyer_y ?? 50) / 100 - hauteur / 2));
  ctx.drawImage(im, gauche, haut, largeur, hauteur, x, y, l, h);
}
function tracerTexte(ctx, c, x, y, l, h, petitCote) {
  if (!c.texte.trim()) return;
  const poids = c.graisse ?? (Object.hasOwn(POLICES, c.police) ? POLICES[c.police].at(-1)[0] : 700);
  let taille = Math.round(petitCote * c.taille / 100), lignes;
  for (; taille >= 1; taille--) {
    ctx.font = `${poids} ${taille}px "${c.police}", sans-serif`;
    lignes = [];
    for (const paragraphe of c.texte.split('\n')) {
      let ligne = '';
      for (const mot of paragraphe.trim().split(/\s+/)) {
        const essai = ligne ? ligne + ' ' + mot : mot;
        if (ligne && ctx.measureText(essai).width > l) { lignes.push(ligne); ligne = mot; }
        else ligne = essai;
      }
      lignes.push(ligne);
    }
    if (lignes.length * taille * 1.13 <= h && lignes.every((a) => ctx.measureText(a).width <= l)) break;
  }
  ctx.fillStyle = c.couleur;
  ctx.textAlign = {gauche: 'left', centre: 'center', droite: 'right'}[c.alignement];
  ctx.textBaseline = 'middle';
  const tx = x + (c.alignement === 'centre' ? l / 2 : c.alignement === 'droite' ? l : 0);
  const ligneH = Math.max(1, taille) * 1.13;
  ctx.lineJoin = 'round';
  if (c.ombre) { ctx.shadowBlur = taille * .08; ctx.shadowOffsetY = taille * .05; }
  for (const [i, ligne] of lignes.entries()) {
    const ty = y + h / 2 + (i - (lignes.length - 1) / 2) * ligneH;
    if (c.ombre) ctx.shadowColor = c.ombre;
    if (c.contour) {
      ctx.strokeStyle = c.contour; ctx.lineWidth = Math.max(1, taille * .065); ctx.strokeText(ligne, tx, ty);
      ctx.shadowColor = 'transparent';
    }
    ctx.fillText(ligne, tx, ty);
  }
}
export function dessinerMiniature(toile, composition, images, [largeur, hauteur]) {
  toile.width = largeur; toile.height = hauteur;
  const ctx = toile.getContext('2d', {alpha: false});
  ctx.fillStyle = composition.fond; ctx.fillRect(0, 0, largeur, hauteur);
  if (composition.decor && images.decor) tracerPhoto(ctx, images.decor, 0, 0, largeur, hauteur, {});
  for (const c of composition.calques) {
    const x = c.x * largeur / 100, y = c.y * hauteur / 100, l = c.l * largeur / 100, h = c.h * hauteur / 100;
    ctx.save(); ctx.beginPath();
    if (c.arrondi) ctx.roundRect(x, y, l, h, Math.min(l, h) * c.arrondi / 100);
    else ctx.rect(x, y, l, h);
    ctx.clip();
    if (c.type === 'image') tracerPhoto(ctx, images[c.source], x, y, l, h, c);
    if (c.type === 'aplat') {
      if (c.vers) {
        const alpha = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
        const degrade = ctx.createLinearGradient(x, y, c.vertical ? x : x + l, c.vertical ? y + h : y);
        degrade.addColorStop(0, c.couleur + alpha(c.opacite)); degrade.addColorStop(1, c.vers + alpha(c.opacite_fin));
        ctx.fillStyle = degrade;
      } else { ctx.globalAlpha = c.opacite; ctx.fillStyle = c.couleur; }
      ctx.fillRect(x, y, l, h);
    }
    if (c.type === 'texte') tracerTexte(ctx, c, x, y, l, h, Math.min(largeur, hauteur));
    ctx.restore();
  }
}
async function lireReference(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const im = await chargerImage(url), e = Math.min(1, 960 / Math.max(im.naturalWidth, im.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(im.naturalWidth * e)); toile.height = Math.max(1, Math.round(im.naturalHeight * e));
    const ctx = toile.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, toile.width, toile.height);
    ctx.drawImage(im, 0, 0, toile.width, toile.height);
    return toile.toDataURL('image/jpeg', .85);
  } finally { URL.revokeObjectURL(url); }
}

export function creerAtelierMiniatures(o) {
  const {api, esc, ic, feuille, fermerFeuille, note} = o;
  return async function ouvrir(video = null, surChoix = null, demande = null) {
    const cible = new URLSearchParams(video ? {video} : {sequence: o.sequence()});
    const route = '/api/miniatures?' + cible, routeChoix = '/api/miniatures/choisir?' + cible;
    const f = feuille(`<section class="mn-atelier"><header><div><h3>Miniature de la vidéo</h3><p class="sous-titre">${esc(video || o.titre())}</p></div><button class="icone-btn" data-fermer aria-label="Fermer">${ic('fermer')}</button></header>
      <p class="dim" role="status">Ouverture des miniatures…</p></section>`, true);
    const zone = f.querySelector('.mn-atelier'), ouverte = () => zone.isConnected;
    f.querySelector('[data-fermer]').onclick = fermerFeuille;
    const cheminImage = (image, lot, v = '') => '/miniature?' + new URLSearchParams({...Object.fromEntries(cible), image, lot: lot || '', j: o.JETON, v});
    let s;
    try { s = await api('GET', route); } catch (e) { if (ouverte()) zone.querySelector('[role=status]').textContent = e.message; return; }
    if (!ouverte()) return;
    const contexte = s.contexte;
    if (!video) zone.dataset.sequence = cible.get('sequence');
    zone.querySelector('[role=status]').remove();
    zone.insertAdjacentHTML('beforeend', `<div data-choix></div><div class="mn-reglages">
      <label>Direction artistique<select data-mode><option value="libre">Proposée par l’IA</option><option value="personnelle"${s.direction ? ' selected' : ''}>Ma direction artistique</option></select></label>
      <label>Format<select data-format><option value="paysage">Paysage · 16:9</option><option value="portrait">Portrait · 9:16</option><option value="carre">Carré · 1:1</option></select></label></div>
      <div data-charte class="mn-charte"><label>Ma charte<textarea data-direction rows="3" maxlength="4000" placeholder="Palette, typographie, cadrage, place du titre et du logo…">${esc(s.direction)}</textarea></label>
      <label>Miniatures de référence · jusqu’à trois<input data-refs type="file" accept="image/png,image/jpeg,image/webp" multiple></label>
      ${s.memorisable ? `<label class="mn-case"><input type="checkbox" data-memoriser> Garder cette charte pour l’espace « ${esc(s.espace)} »</label>` : ''}</div>
      <label>Une idée pour cette vidéo <small>(facultatif)</small><input type="text" data-souhait maxlength="900" placeholder="Le moment à montrer ou les mots à mettre en avant"></label>
      <label class="mn-case"><input type="checkbox" data-decor${o.iaPrete('codex') ? '' : ' disabled'}> Autoriser ChatGPT à illustrer le décor</label>
      <small class="dim">${o.iaPrete('codex') ? 'Ton IA vérifie le décor avant de te le proposer. Les sujets viennent des rushes, le texte et le logo sont posés en calques.' : 'Connecte ChatGPT dans Connexions pour illustrer le décor.'}</small>
      ${video ? '' : `<label class="mn-case"><input type="checkbox" data-auto${s.automatique ? ' checked' : ''}> Demander aussi des propositions à mon IA après chaque import de rushes</label>`}
      <div class="mn-lancer"><button class="btn claude" data-generer>${ic('etincelle', 'plein')}<span></span></button><span data-etape role="status"></span></div>
      <div class="mn-propositions" data-resultats></div>`);
    const $ = (sel) => zone.querySelector(sel);
    const charte = () => { $('[data-charte]').hidden = $('[data-mode]').value !== 'personnelle'; };
    $('[data-mode]').onchange = charte; charte();
    const nomIA = o.nomIA(), lancer = $('[data-generer]'), etape = $('[data-etape]');
    if (demande !== null) $('[data-souhait]').value = demande;
    lancer.querySelector('span').textContent = o.iaPrete() ? 'Proposer des miniatures avec ' + nomIA : 'Connecter mon IA';
    const format = $('[data-format]');
    format.value = s.format_automatique || s.propositions?.format || 'paysage';
    const automatique = $('[data-auto]');
    if (automatique) {
      const regler = async () => {
        automatique.disabled = true;
        try { await api('POST', '/api/miniatures/automatique?' + cible, {contexte, actif: automatique.checked, format: format.value}); s.automatique = automatique.checked; }
        catch (e) { automatique.checked = s.automatique; etape.textContent = e.message; }
        finally { automatique.disabled = false; }
      };
      automatique.onchange = regler;
      format.onchange = () => { if (automatique.checked) regler(); };
    }
    let lotAffiche = '', relecture = 0, envoi = false;
    const boutonFichier = `<button class="btn petit" data-fichier>${ic('dossier')}Ouvrir l’emplacement du fichier</button>`;
    zone.addEventListener('click', (e) => {
      if (e.target.closest('[data-fichier]')) api('POST', '/api/miniatures/montrer?' + cible, {contexte}).catch((err) => note(err.message, true));
    });
    /** Sous la proposition choisie aussi, là où la personne vient de cliquer : les autres n'ont pas encore de fichier. */
    function montrerFichier() {
      for (const [n, article] of [...zone.querySelectorAll('.mn-propositions article')].entries()) {
        article.querySelector('[data-fichier]')?.remove();
        if (s.choisie?.lot === lotAffiche && s.choisie.indice === n) article.insertAdjacentHTML('beforeend', boutonFichier);
      }
    }
    function montrerChoix() {
      const choix = s.choisie;
      $('[data-choix]').innerHTML = choix ? `<div class="mn-choisie"><img src="${esc(cheminImage('choisie', '', choix.choisie_le))}" alt="Couverture choisie"><div><b>Miniature choisie</b><small>${esc(choix.nom_image || 'Image de la vidéo')}</small></div>${boutonFichier}</div>` : '';
      montrerFichier();
    }
    async function montrerPropositions() {
      const r = s.propositions;
      if (!r || r.lot === lotAffiche) return;
      lotAffiche = r.lot;
      const liste = $('[data-resultats]');
      liste.innerHTML = '';
      const images = {};
      const ids = new Set(r.variantes.flatMap((v) => v.calques.filter((c) => c.type === 'image').map((c) => c.source)));
      if (r.decor) ids.add('decor');
      try {
        await Promise.all([chargerPolices(), ...[...ids].map(async (id) => { images[id] = await chargerImage(cheminImage(id, r.lot)); })]);
        if (!ouverte() || s.propositions?.lot !== r.lot) return;
        for (const [n, v] of r.variantes.entries()) {
          const article = document.createElement('article');
          const textes = v.calques.filter((c) => c.type === 'texte');
          const choisie = s.choisie?.lot === r.lot && s.choisie.indice === n ? s.choisie : null;
          if (choisie) textes.forEach((c, i) => { c.texte = choisie.textes?.[i] ?? c.texte; });
          article.innerHTML = `<canvas role="img" aria-label="${esc(v.nom)}"></canvas><h4>${esc(v.nom)}</h4>
            ${v.decor ? `<label class="mn-case"><input type="checkbox" data-illustration${choisie?.avec_decor === false ? '' : ' checked'}> Utiliser le décor illustré</label>` : ''}
            ${textes.length ? `<details><summary>Modifier le texte</summary>${textes.map((c, i) => `<textarea aria-label="Texte ${i + 1}" data-texte="${i}" maxlength="120" rows="2">${esc(c.texte)}</textarea>`).join('')}</details>` : ''}
            <button class="btn petit bleu" data-choisir>Choisir cette miniature</button>`;
          const toile = article.querySelector('canvas'), choisir = article.querySelector('[data-choisir]');
          const illustration = article.querySelector('[data-illustration]');
          const tracer = () => dessinerMiniature(toile, {...v, decor: illustration?.checked && v.decor}, images, r.dimensions);
          tracer();
          if (illustration) illustration.onchange = tracer;
          article.oninput = (e) => { if (e.target.matches('[data-texte]')) { textes[Number(e.target.dataset.texte)].texte = e.target.value; tracer(); } };
          choisir.onclick = async () => {
            if (envoi) return;
            envoi = true; choisir.disabled = true;
            try {
              const {choisie} = await api('POST', routeChoix, {contexte, lot: r.lot, indice: n, textes: textes.map((c) => c.texte), avec_decor: !!illustration?.checked, image: toile.toDataURL('image/jpeg', .92)});
              if (!ouverte()) return;
              s.choisie = choisie; montrerChoix(); surChoix?.(choisie);
              note(video ? 'Miniature enregistrée à côté de la vidéo.' : 'Miniature choisie pour les exports de cette vidéo.');
            } catch (e) { if (ouverte()) etape.textContent = e.message; }
            finally { envoi = false; choisir.disabled = false; }
          };
          liste.append(article);
        }
        montrerFichier();
      } catch (e) { if (ouverte()) { lotAffiche = ''; etape.textContent = e.message; } }
    }
    async function afficher() {
      clearTimeout(relecture);
      if (!ouverte()) return;
      lancer.disabled = !!s.etape;
      etape.textContent = s.erreur || s.etape || s.propositions?.avis || '';
      montrerChoix();
      await montrerPropositions();
      if (s.etape && ouverte()) relecture = setTimeout(async () => {
        if (!ouverte()) return;
        try { const r = await api('GET', route); if (r.contexte !== contexte) { fermerFeuille(); return; } s = r; await afficher(); }
        catch (e) { if (ouverte()) { etape.textContent = e.message; lancer.disabled = false; } }
      }, 1000);
    }
    lancer.onclick = async () => {
      if (!o.iaPrete()) return o.connexions();
      lancer.disabled = true;
      try {
        const personnelle = $('[data-mode]').value === 'personnelle', fichiers = personnelle ? [...$('[data-refs]').files] : [];
        if (fichiers.length > 3) throw new Error('Choisis trois références au plus.');
        const references = await Promise.all(fichiers.map(lireReference));
        if (!ouverte()) return;
        s = await api('POST', route, {contexte, moteur: o.moteurIA(), mode: $('[data-mode]').value, direction: $('[data-direction]').value, references,
          format: format.value, memoriser: !!$('[data-memoriser]')?.checked, souhait: $('[data-souhait]').value, avec_decor: $('[data-decor]').checked});
        await afficher();
        return true;
      } catch (e) { if (ouverte()) { etape.textContent = e.message; lancer.disabled = false; } }
    };
    zone.addEventListener('miniatures-pretes', async () => {
      try { const r = await api('GET', route); if (r.contexte === contexte && ouverte()) { s = r; await afficher(); } }
      catch (e) { if (ouverte()) etape.textContent = e.message; }
    });
    await afficher();
    if (demande !== null && !s.etape && ouverte()) return lancer.onclick();
  };
}
