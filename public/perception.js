// Le dossier reste sur son disque. Une recherche ramène le passage et permet d'importer son rush.
export async function ouvrirDisque(outils, dossierChoisi = '') {
  const {api, feuille, fermerFeuille, feuilleParcourir, importerChemins, poserPassage, ecouterPassage, esc, note} = outils;
  const noms = {e4b: 'Gemma 4 E4B', '12b': 'Gemma 4 12B', qwen: 'Qwen2.5-Omni 7B', personnel: 'Mon modèle GGUF'};
  const temps = (s) => Math.floor(s / 60) + ' min ' + String(Math.floor(s % 60)).padStart(2, '0') + ' s';
  let e;
  try { e = await api('GET', '/api/perception'); } catch (err) { return note(err.message, true); }
  const f = feuille(`<section class="disque-feuille"><h3>Dérusher un disque</h3>
    <p class="sous-titre">Retrouve un plan par ce qu’on y voit ou par les mots prononcés. Dérush conserve les repères sur cet ordinateur.</p>
    <label class="champ"><span>Dossier de tournage ou disque</span><input data-dossier type="text" spellcheck="false" placeholder="Chemin du dossier" value="${esc(dossierChoisi || e.travail?.dossier || '')}"></label>
    <div class="disque-commandes"><button class="btn" data-parcourir>Parcourir…</button><button class="btn principal" data-analyser>Analyser le dossier</button><button class="btn cache" data-arreter>Arrêter</button></div>
    <p class="dim" data-etat role="status"></p><progress class="cache" data-progres></progress>
    <details class="disque-reglages"><summary>Modèle et réglages Hollywood</summary>
      <label class="champ"><span>Modèle local</span><select data-modele>${e.disponibles.map((n) => `<option value="${esc(n)}"${n === e.nom ? ' selected' : ''}>${esc(noms[n])}</option>`).join('') || '<option value="">Aucun modèle installé</option>'}</select></label>
      <label><input type="checkbox" data-hollywood ${e.autorise ? 'checked' : ''}> Utiliser les repères locaux pour Hollywood et la voix off</label>
      <label><input type="checkbox" data-prompteur ${e.prompteur ? 'checked' : ''}${e.disponibles.includes('e4b') ? '' : ' disabled'}> Écrire le prompteur sur cet ordinateur avec Gemma E4B</label>
      <details><summary>Ajouter un modèle GGUF</summary>
        <label class="champ"><span>Fichier du modèle</span><input data-poids placeholder="Chemin complet du fichier .gguf"></label>
        <label class="champ"><span>Projecteur multimodal associé</span><input data-projecteur placeholder="Chemin complet du fichier mmproj .gguf"></label>
        <button class="btn petit" data-ajouter>Utiliser ce modèle</button>
      </details>
    </details>
    <div data-biblio><label class="champ"><span>Chercher dans un catalogue</span><select data-catalogues></select></label>
      <form class="disque-commandes" data-recherche><input class="entree" type="search" aria-label="Mots à chercher" placeholder="Un lieu, un son, une phrase…" required><button class="btn" type="submit">Chercher</button></form>
      <label><input type="checkbox" data-sens${e.disponibles.includes('e4b') ? '' : ' disabled'}> Chercher aussi des formulations proches avec Gemma</label>
      <div class="disque-resultats" data-resultats aria-live="polite"></div></div>
    <div class="pied"><button class="btn" data-fermer>Fermer</button></div></section>`, true);
  const el = (s) => f.querySelector(s);
  const zone = el('.disque-feuille');
  const montrerCatalogues = (liste) => {
    const select = el('[data-catalogues]'), ancien = select.value;
    select.innerHTML = liste.map((c) => `<option value="${esc(c.id)}" title="${esc(c.dossier)}">${esc(c.dossier.split(/[\\/]/).filter(Boolean).at(-1) || c.dossier)} · ${esc(noms[c.modele] ?? c.modele)} · ${Number(c.analyses) || 0} ${c.analyses > 1 ? 'rushes' : 'rush'} · ${esc(c.dossier)}${c.termine ? '' : ' · partiel'}</option>`).join('');
    if (liste.some((c) => c.id === ancien)) select.value = ancien;
    el('[data-biblio]').hidden = !liste.length;
  };
  montrerCatalogues(e.catalogues);
  const afficher = (t) => {
    el('[data-analyser]').disabled = !!t?.actif || !el('[data-modele]').value;
    el('[data-arreter]').classList.toggle('cache', !t?.actif);
    el('[data-arreter]').disabled = !!t?.arret;
    const p = el('[data-progres]');
    p.classList.toggle('cache', !t?.actif);
    if (t?.total) { p.max = t.total; p.value = t.faits; } else p.removeAttribute('value');
    let message = e.disponibles.length ? '' : 'Il faut un modèle local pour analyser un nouveau dossier.';
    if (t?.erreur) message = t.erreur;
    else if (t?.actif) message = t.arret ? 'Arrêt après le passage en cours…' : t.total ? `${t.faits} / ${t.total} · ${t.courant}` : 'Recherche des rushes…';
    else if (t) message = `${t.arret ? 'Analyse arrêtée' : 'Analyse terminée'} · ${t.faits} / ${t.total} ${t.total > 1 ? 'rushes' : 'rush'}${t.erreurs ? ' · ' + t.erreurs + (t.erreurs > 1 ? ' erreurs' : ' erreur') : ''}.`;
    el('[data-etat]').textContent = message;
  };
  let suivi = false;
  async function suivre() {
    if (suivi) return;
    suivi = true;
    try {
      while (zone.isConnected) {
        const {travail} = await api('GET', '/api/perception/travail');
        if (!zone.isConnected) return;
        afficher(travail);
        if (!travail?.actif) {
          const fin = await api('GET', '/api/perception');
          if (zone.isConnected) montrerCatalogues(fin.catalogues);
          return;
        }
        await new Promise((ok) => setTimeout(ok, 1300));
      }
    } catch (err) { if (zone.isConnected) note(err.message, true); }
    finally { suivi = false; }
  }
  afficher(e.travail);
  if (e.travail?.actif) void suivre();
  el('[data-recherche]').onsubmit = async (ev) => {
    ev.preventDefault();
    const sortie = el('[data-resultats]');
    try {
      const {resultats} = await api('POST', '/api/perception/chercher', {id: el('[data-catalogues]').value, demande: ev.target.querySelector('input').value,sens:el('[data-sens]').checked});
      sortie.innerHTML = resultats.map((r, i) => `<article data-passage="${i}"><b>${esc(r.chemin.split(/[\\/]/).pop())}</b><small>${temps(r.de)} – ${temps(r.a)}</small><p>${esc(r.texte)}</p><button class="btn petit" data-action="lire">Voir le passage</button> <button class="btn petit" data-action="plan">Ajouter ce passage</button> <button class="btn petit" data-action="dessus">Poser en plan de coupe</button> <button class="btn petit" data-action="rush">Importer le rush entier</button></article>`).join('') || 'Aucun passage trouvé.';
      sortie.onclick = async (event) => {
        const b = event.target.closest('[data-action]');
        if (!b || b.disabled) return;
        const r = resultats[Number(b.closest('article').dataset.passage)];
        b.disabled = true;
        try {
          if (b.dataset.action === 'rush') { fermerFeuille(); return await importerChemins([r.chemin]); }
          if (b.dataset.action === 'lire') await ecouterPassage(r);
          else await poserPassage(r, b.dataset.action === 'dessus');
          fermerFeuille();
        } catch (e) { note(e.message, true); } finally { b.disabled = false; }
      };
    } catch (err) { note(err.message, true); }
  };
  const regler = async () => {
    try { await api('POST', '/api/perception/reglages', {autorise: el('[data-hollywood]').checked, prompteur: el('[data-prompteur]').checked, nom: el('[data-modele]').value || undefined}); }
    catch (err) { note(err.message, true); }
  };
  el('[data-modele]').onchange = regler;
  el('[data-hollywood]').onchange = regler;
  el('[data-prompteur]').onchange = regler;
  el('[data-parcourir]').onclick = () => {
    const avant = el('[data-dossier]').value.trim();
    feuilleParcourir({dossiers: true, surDossier: (d) => ouvrirDisque(outils, d || avant)});
  };
  el('[data-ajouter]').onclick = async () => {
    try {
      await api('POST', '/api/perception/reglages', {nom: 'personnel', personnel: {modele: el('[data-poids]').value.trim(), projecteur: el('[data-projecteur]').value.trim()}});
      await ouvrirDisque(outils, el('[data-dossier]').value.trim());
    } catch (err) { note(err.message, true); }
  };
  el('[data-analyser]').onclick = async () => {
    try {
      const dossier = el('[data-dossier]').value.trim();
      if (!dossier) return el('[data-dossier]').focus();
      afficher(await api('POST', '/api/perception/indexer', {dossier, nom: el('[data-modele]').value}));
      void suivre();
    } catch (err) { note(err.message, true); }
  };
  el('[data-arreter]').onclick = async () => { try { afficher((await api('POST', '/api/perception/arreter', {})).travail); } catch (err) { note(err.message, true); } };
  el('[data-fermer]').onclick = fermerFeuille;
}
