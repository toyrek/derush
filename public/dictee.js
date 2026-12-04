// Le repère est celui du premier clic. L’audio n’entre jamais dans la bibliothèque de rushes.
const DUREE_MAX = 90; // secondes : au-delà, le serveur ne transcrit plus

// Le navigateur décrit ses refus en anglais (« Permission denied »). La personne lit ce qu'elle peut faire.
function direErreurMicro(e) {
  if (!(e instanceof DOMException) && !(e instanceof TypeError)) return e.message;
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return 'Le micro est refusé. Autorise-le pour Dérush dans les réglages de confidentialité de l’ordinateur, puis recommence.';
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return 'Aucun micro n’est branché sur cet ordinateur.';
  if (e.name === 'NotReadableError' || e.name === 'AbortError') return 'Le micro ne répond pas : une autre application s’en sert peut-être. Ferme-la, puis recommence.';
  return 'Le micro est indisponible ici. Écris ta retouche dans le brouillon.';
}

export async function dicteeDuChat({feuille, fermerFeuille, api, repere, toujoursIci, ajouter, note}) {
  const f = feuille('<h3>Dicter une retouche</h3><p data-repere></p><p data-etat role="status">Ouverture du micro…</p><div class="pied"><button class="btn" data-annuler>Annuler</button><button class="btn principal" data-fin disabled>Terminer la dictée</button></div>');
  f.querySelector('[data-repere]').textContent = repere;
  const etat = f.querySelector('[data-etat]'), fin = f.querySelector('[data-fin]');
  let flux, rec, annule = false, arretAuto = false, limite, veille;
  const liberer = () => { clearTimeout(limite); clearInterval(veille); for (const piste of flux?.getTracks() ?? []) piste.stop(); };
  const annuler = () => { annule = true; if (rec?.state === 'recording') rec.stop(); liberer(); };
  f.querySelector('[data-annuler]').onclick = () => { annuler(); fermerFeuille(); };
  try {
    flux = await navigator.mediaDevices.getUserMedia({audio:true});
    if (annule || !f.isConnected || !toujoursIci()) return liberer();
    const mimeType = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find((s) => MediaRecorder.isTypeSupported(s));
    if (!mimeType) throw new Error('Ce navigateur ne propose aucun format de dictée compatible.');
    rec = new MediaRecorder(flux,{mimeType,audioBitsPerSecond:64000});
    const morceaux = [];
    rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    rec.onerror = () => { annuler(); etat.textContent = 'Le micro a interrompu la prise.'; fin.disabled = true; };
    rec.onstop = async () => {
      liberer(); fin.disabled = true;
      if (annule || !f.isConnected || !toujoursIci()) return;
      etat.textContent = (arretAuto ? 'La dictée s’est arrêtée à ' + DUREE_MAX + ' secondes, sa durée maximale. ' : '') + 'Transcription sur cet ordinateur…';
      try {
        const reader = new FileReader();
        const data = await new Promise((ok,ko) => {
          reader.onload = () => ok(reader.result);
          reader.onerror = () => ko(new Error('La dictée n’a pas pu être relue. Recommence.'));
          reader.readAsDataURL(new Blob(morceaux,{type:mimeType}));
        });
        const r = await api('POST','/api/dictee',{mime:mimeType,audio:data.split(',')[1]});
        if (annule || !f.isConnected || !toujoursIci()) return;
        fermerFeuille(); ajouter(repere + ' — ' + r.texte);
      } catch (e) { if (f.isConnected) etat.textContent = e.message; }
    };
    const terminer = () => { if (rec.state === 'recording') rec.stop(); };
    fin.onclick = terminer;
    rec.start(500); fin.disabled = false;
    etat.textContent = 'Le micro écoute, ' + DUREE_MAX + ' secondes au plus. Ta dictée rejoindra le brouillon.';
    // La limite est dite dès le départ, et à l'arrêt : une dictée coupée sans un mot semblait avoir planté.
    limite = setTimeout(() => { arretAuto = true; terminer(); },DUREE_MAX * 1000);
    veille = setInterval(() => { if (!f.isConnected || !toujoursIci()) annuler(); },250);
  } catch (e) {
    liberer();
    const message = direErreurMicro(e);
    if (f.isConnected) { etat.textContent = message; note(message,true); }
  }
}
