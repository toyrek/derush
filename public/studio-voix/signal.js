// Lecture sur le téléphone. Un son peut être de la voix, du bruit ou un effet.
// On avertit sur le niveau et la durée audible, sans juger les mots ni bloquer une prise.
export function diagnosticPrise(tampon) {
  const pas = Math.max(1, Math.round(tampon.sampleRate * .02));
  const energie = new Float64Array(Math.ceil(tampon.length / pas));
  let crete = 0, limites = 0;
  for (let c = 0; c < tampon.numberOfChannels; c++) {
    const canal = tampon.getChannelData(c);
    for (let i = 0; i < canal.length; i++) {
      const amplitude = Math.abs(canal[i]);
      if (amplitude >= .997) limites++;
      if (amplitude > crete) crete = amplitude;
      energie[Math.floor(i / pas)] += amplitude * amplitude;
    }
  }
  let premier = -1, dernier = -1, niveau = 0;
  for (let i = 0; i < energie.length; i++) {
    const rms = Math.sqrt(energie[i] / (tampon.numberOfChannels * Math.min(pas, tampon.length - i * pas)));
    if (rms > niveau) niveau = rms;
    if (rms < Math.max(.002, crete * .025)) continue;
    if (premier < 0) premier = i;
    dernier = i;
  }
  const audible = premier < 0 ? 0 : (Math.min(tampon.length, (dernier + 1) * pas) - premier * pas) / tampon.sampleRate;
  const alerte = niveau < .002 ? 'Presque aucun son. Vérifie le micro et réécoute avant de garder.'
    : limites >= Math.max(6, tampon.length * tampon.numberOfChannels * .003) ? 'Le son risque de saturer. Éloigne un peu le micro.'
      : niveau < .018 ? 'Le son est faible. Essaie de te rapprocher du micro.' : '';
  return {audible, alerte};
}

// Le graphe représente l’amplitude du signal. Le micro ne se branche jamais sur les haut-parleurs.
export function creerVisualiseur(toile, niveau) {
  const dessin = toile.getContext('2d');
  const mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');
  let contexte = null, source = null, analyseur = null, trame = 0;
  let historique = [], apercu = null, position = 0, generation = 0;

  function decibels(amplitude) {
    return amplitude > 0 ? Math.round(20 * Math.log10(amplitude)).toLocaleString('fr') + ' dB' : '−∞ dB';
  }

  function tracer() {
    if (!dessin) return;
    const largeur = toile.clientWidth, hauteur = toile.clientHeight;
    if (!largeur || !hauteur) return;
    const echelle = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsX = Math.round(largeur * echelle), pixelsY = Math.round(hauteur * echelle);
    if (toile.width !== pixelsX || toile.height !== pixelsY) {
      toile.width = pixelsX;
      toile.height = pixelsY;
    }
    dessin.setTransform(pixelsX / largeur, 0, 0, pixelsY / hauteur, 0, 0);
    dessin.clearRect(0, 0, largeur, hauteur);
    const centre = hauteur / 2;
    dessin.fillStyle = '#55545b';
    dessin.fillRect(0, centre, largeur, 1);
    const nb = Math.max(1, Math.floor(largeur / 5));
    const pas = largeur / nb;
    for (let i = 0; i < nb; i++) {
      let crete = 0;
      if (apercu?.points.length) {
        const points = apercu.points;
        const debut = Math.floor(i * points.length / nb);
        const fin = Math.max(debut + 1, Math.floor((i + 1) * points.length / nb));
        for (let j = debut; j < fin; j++) crete = Math.max(crete, points[j]);
      } else {
        crete = historique[historique.length - nb + i] || 0;
      }
      // Une voix douce reste lisible sur la même échelle que le niveau affiché, de −60 à 0 dB.
      if (crete <= .001) continue;
      const proportion = Math.min(1, 1 + 20 * Math.log10(crete) / 60);
      const hauteurBarre = Math.max(2, proportion * (hauteur - 8));
      dessin.fillStyle = apercu ? (i / nb < position ? '#ff8b80' : '#a9a9b5') : '#ff766c';
      dessin.fillRect(i * pas + 1, centre - hauteurBarre / 2, Math.max(1, pas - 2), hauteurBarre);
    }
    if (apercu?.points.length && position > 0 && position < 1) {
      dessin.fillStyle = '#f5f5f7';
      dessin.fillRect(Math.round(position * (largeur - 2)), 2, 2, hauteur - 4);
    }
  }

  function fermerMicro() {
    cancelAnimationFrame(trame);
    source?.disconnect();
    analyseur?.disconnect();
    if (contexte && contexte.state !== 'closed') void contexte.close().catch(() => {});
    source = analyseur = contexte = null;
  }

  function effacer() {
    ++generation;
    fermerMicro();
    historique = [];
    apercu = null;
    position = 0;
    niveau.textContent = '— dB';
    tracer();
  }

  // Sur iPhone, le contexte audio se réveille sur le toucher qui ouvre le micro.
  function armer() {
    effacer();
    try {
      contexte = new (window.AudioContext || window.webkitAudioContext)();
      void contexte.resume().catch(() => {});
    } catch { /* certains téléphones enregistrent même sans analyseur */ }
  }

  function brancher(flux) {
    try {
      if (!contexte || !dessin) throw new Error();
      const courant = contexte;
      analyseur = courant.createAnalyser();
      analyseur.fftSize = 2048;
      source = courant.createMediaStreamSource(flux);
      source.connect(analyseur);
      if (courant.state !== 'running') void courant.resume().catch(() => {});
      const precis = typeof analyseur.getFloatTimeDomainData === 'function';
      const donnees = precis ? new Float32Array(analyseur.fftSize) : new Uint8Array(analyseur.fftSize);
      let precedent = -Infinity, dernierTexte = -Infinity;
      function mesurer(temps) {
        if (contexte !== courant) return;
        trame = requestAnimationFrame(mesurer);
        if (temps - precedent < (mouvementReduit.matches ? 150 : 40)) return;
        precedent = temps;
        if (courant.state !== 'running') {
          niveau.textContent = 'Niveau indisponible';
          return;
        }
        let crete = 0;
        if (precis) {
          analyseur.getFloatTimeDomainData(donnees);
          for (const valeur of donnees) crete = Math.max(crete, Math.abs(valeur));
        } else {
          analyseur.getByteTimeDomainData(donnees);
          for (const valeur of donnees) crete = Math.max(crete, Math.abs(valeur - 128) / 128);
        }
        historique.push(crete);
        tracer();
        if (temps - dernierTexte >= 180) {
          dernierTexte = temps;
          niveau.textContent = decibels(crete);
        }
      }
      trame = requestAnimationFrame(mesurer);
    } catch {
      fermerMicro();
      niveau.textContent = 'Niveau indisponible';
    }
  }

  function debutPrise() {
    historique = [];
    tracer();
  }

  // Le tracé mesuré reste disponible si le navigateur sait lire la prise sans pouvoir la décoder.
  function finirPrise(duree) {
    fermerMicro();
    return historique.length ? {points: Float32Array.from(historique), duree} : null;
  }

  async function lirePrise(blob, mesure) {
    effacer();
    const version = generation;
    function afficher(donnees) {
      apercu = donnees;
      niveau.textContent = 'Crête ' + decibels(donnees.points.reduce((a, b) => Math.max(a, b), 0));
      tracer();
    }
    if (mesure) afficher(mesure);
    try {
      const decodeur = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 16000);
      const tampon = await decodeur.decodeAudioData(await blob.arrayBuffer());
      if (version !== generation) return;
      const points = new Float32Array(Math.min(300, tampon.length));
      for (let c = 0; c < tampon.numberOfChannels; c++) {
        const canal = tampon.getChannelData(c);
        for (let i = 0; i < points.length; i++) {
          const debut = Math.floor(i * canal.length / points.length), fin = Math.floor((i + 1) * canal.length / points.length);
          for (let j = debut; j < fin; j++) points[i] = Math.max(points[i], Math.abs(canal[j]));
        }
      }
      afficher({points, duree: tampon.duration});
      return diagnosticPrise(tampon);
    } catch {
      if (version === generation && !mesure) niveau.textContent = 'Aperçu indisponible';
    }
  }

  function placer(temps, duree) {
    const total = Number.isFinite(duree) && duree > 0 ? duree : apercu?.duree;
    const fraction = total ? Math.max(0, Math.min(1, temps / total)) : 0;
    if (fraction !== position) { position = fraction; tracer(); }
    return total || 0;
  }

  if (window.ResizeObserver) new ResizeObserver(tracer).observe(toile);
  else window.addEventListener('resize', tracer);
  tracer();
  return {armer, brancher, debutPrise, finirPrise, lirePrise, placer, effacer};
}
