// La bibliothèque s’ouvre dès que le moteur vidéo est prêt. Revenir ici reprend le suivi d’un clic déjà fait.
export function preparerVideo(initial, api) {
  const page = document.querySelector('#ecran-biblio');
  page.classList.remove('cache');
  page.innerHTML = `<main class="depart-video">
    <article aria-labelledby="titre-depart">
      <img src="/marque/derush-128.png" width="70" height="70" alt="">
      <span>Dérush par IABAI</span>
      <h1 id="titre-depart">Tes outils vidéo</h1>
      <p>Pour lire et monter tes rushes sur cet ordinateur, Dérush a besoin de FFmpeg et de FFprobe.</p>
      <div class="depart-details"><b>Outils vidéo · ${initial.mo} Mo</b>
        <div>Un seul téléchargement depuis le dépôt Jellyfin sur GitHub. Dérush vérifie les fichiers et les installe dans ton dossier personnel. Tes vidéos restent ici.</div>
      </div>
      <progress max="1" value="0" aria-label="Téléchargement des outils vidéo" hidden></progress>
      <p role="status" aria-live="polite"></p>
      <button class="btn claude grand" type="button">Télécharger et ouvrir Dérush</button>
      <small>Dérush restera gratuit et open source.</small>
    </article>
  </main>`;
  const bouton = page.querySelector('button');
  const barre = page.querySelector('progress');
  const etat = page.querySelector('[role=status]');
  return new Promise(fin => {
    const signe = setInterval(() => api('POST', '/api/signe').catch(() => {}), 5000);
    const afficher = p => {
      if (!p) { clearInterval(signe); page.innerHTML = ''; fin(); return; }
      const occupe = ['attente', 'en cours'].includes(p.etat);
      bouton.disabled = occupe;
      barre.hidden = !occupe;
      barre.value = p.progression;
      if (p.erreur) {
        etat.textContent = p.erreur;
        bouton.textContent = 'Réessayer';
      } else if (occupe) {
        bouton.textContent = 'Préparation en cours…';
        etat.textContent = p.progression >= .89 ? 'Vérification et installation…' : 'Téléchargement · ' + Math.round(p.progression * 100 / .89) + ' %';
        setTimeout(() => demander('GET'), 500);
      }
    };
    async function demander(methode) {
      bouton.disabled = true;
      try {
        const reponse = await api(methode, '/api/preparation', methode === 'POST' ? {} : undefined);
        afficher(reponse.preparation);
      } catch {
        afficher({etat: 'erreur', progression: 0, erreur: 'Dérush ne répond pas. Rouvre la fenêtre ou réessaie.'});
      }
    }
    bouton.onclick = () => demander('POST');
    afficher(initial);
    if (!bouton.disabled) bouton.focus();
  });
}
