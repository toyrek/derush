// Le repère est celui du premier clic. L’audio n’entre jamais dans la bibliothèque de rushes.
export async function dicteeDuChat({feuille, fermerFeuille, api, repere, toujoursIci, ajouter, note}) {
  const f = feuille('<h3>Dicter une retouche</h3><p data-repere></p><p data-etat role="status">Ouverture du micro…</p><div class="pied"><button class="btn" data-annuler>Annuler</button><button class="btn principal" data-fin disabled>Terminer la dictée</button></div>');
  f.querySelector('[data-repere]').textContent = repere;
  const etat = f.querySelector('[data-etat]'), fin = f.querySelector('[data-fin]');
  let flux, rec, annule = false, limite, veille;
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
      etat.textContent = 'Transcription sur cet ordinateur…';
      try {
        const reader = new FileReader();
        const data = await new Promise((ok,ko) => { reader.onload = () => ok(reader.result); reader.onerror = ko; reader.readAsDataURL(new Blob(morceaux,{type:mimeType})); });
        const r = await api('POST','/api/dictee',{mime:mimeType,audio:data.split(',')[1]});
        if (annule || !f.isConnected || !toujoursIci()) return;
        fermerFeuille(); ajouter(repere + ' — ' + r.texte);
      } catch (e) { if (f.isConnected) etat.textContent = e.message; }
    };
    fin.onclick = () => { if (rec.state === 'recording') rec.stop(); };
    rec.start(500); fin.disabled = false; etat.textContent = 'Le micro écoute. Ta dictée rejoindra le brouillon.';
    limite = setTimeout(fin.onclick,90000);
    veille = setInterval(() => { if (!f.isConnected || !toujoursIci()) annuler(); },250);
  } catch (e) { liberer(); if (f.isConnected) { etat.textContent = e.message; note(e.message,true); } }
}
