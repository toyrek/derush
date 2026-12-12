#!/usr/bin/env node
// Dérush — la commande « derush-son », donnée à l'IA (et utilisable à la main) : la voix claire, le mixage et les mesures
// du son, sur l'ordinateur (FFmpeg ; Python de Dérush pour l'écho). Tout le mode d'emploi est dans AIDE (derush-son --help).
import fs from 'node:fs';
import {aide, options, relaisPresent, demanderAuRelais} from './commande.mjs';

const AIDE = `derush-son — la voix claire, le mixage et les mesures du son (sur l'ordinateur, FFmpeg).

Usage :
  derush-son clair <entrée> <sortie.wav|.flac> [--moteur auto|maxine|broadcast|clearvoice|classique] [--force auto|leger|doux|normal|fort] [--echo] [--debut s] [--duree s]
      Sans --moteur, respecte le choix du créateur. Auto utilise un moteur local prêt, en priorité Maxine sur RTX.
      « broadcast » utilise Studio Voice dans NVIDIA Broadcast. « maxine » retire le bruit et peut réduire l’écho.
      Depuis la timeline, clarifier_voix prépare la piste du rush pour regler_son (version clair).
      La voix claire : même durée que l'entrée, parfaitement synchrone, à −16 LUFS (prête à mixer).
      --force auto (par défaut) : Dérush mesure le fond sonore et choisit
          « leger » : la voix a déjà été nettoyée (téléphone, CapCut…) : aucun débruitage, seulement plus nette
          « normal » : une voix filmée, souffle à retirer
      « doux » garde l'ambiance, « fort » pour un son très sale (rue, salle, ventilation).
      --echo réduit l'écho d'une pièce qui résonne (plus long). --debut/--duree : un passage seulement.
      La réponse donne force, pourquoi, avant/après (LUFS, crête, brillance_db = les aigus de la voix) et un avis.
      Exemple : derush-son clair plans/M1-chronique.mp4 rendu/son/voix.wav

  derush-son personne <vidéo> <sortie.wav|.flac> --x 0.3 --y 0.4 [--debut 0] [--duree 12]
      Isole la personne dont le visage se trouve à cette position au début du passage. Les coordonnées vont de 0 à 1 en partant du coin supérieur gauche. Passage de 30 secondes au plus, sur l’ordinateur équipé du modèle audiovisuel ClearerVoice.

  derush-son mixer <plan.json> <sortie.wav|.m4a>
      Le mixage : voix devant, musique posée 15 dB sous la voix mesurée, qui remonte dans les silences, −14 LUFS, crête −1 dBTP.
      plan.json :
      {"duree": 46, "musique_sous_voix_db": 15, "remontee_db": 6, "pistes": [
        {"fichier": "rendu/son/voix.wav", "role": "voix"},
        {"fichier": "sons/musique.mp3", "role": "musique", "longueur": 46, "fondu_sortie": 2,
         "effets": [{"type": "etouffer", "de": 15.8, "a": 23.2}, {"type": "volume", "de": 30, "a": 34, "db": 3}]},
        {"fichier": "rendu/son/clic.wav", "role": "effet", "debut": 3.2, "gain_db": -8}]}
      effets d'une piste (temps de la vidéo) : etouffer (derrière un mur), couper (un silence), volume (db).
      "ducking": false : chaque piste garde son gain_db, rien d'automatique.
      Puis : ffmpeg -i video.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k final.mp4

  derush-son mesurer <fichier>
      Volume (LUFS), crêtes (dBTP), plage, brillance de la voix, ce qu'il faut corriger (conseils) et ce qui est
      seulement à écouter (a_regarder). Cible d'une vidéo pour les réseaux : −14 LUFS (±1), crête sous −1 dBTP.
      La brillance n'est pas une cible : une voix filmée nette est entre −15 et −11 dB (sous −16 : sourde), une voix
      aiguë, jeune ou de synthèse est plus brillante de nature (jusqu'à −3) et ne se retouche pas pour ça.
      derush-controle la compare aux voix d'origine et dit si le montage l'a rendue plus brillante.

Pièges : extrais le son en virgule flottante (-c:a pcm_f32le), sinon les crêtes au-dessus de 0 dB sont écrêtées.
Avec la version de FFmpeg de Dérush, -vsync n'existe plus : écris -fps_mode passthrough (ou cfr).
Réponse en JSON ; code 1 en cas d'erreur.`;

const args = process.argv.slice(2);
aide(args, AIDE, {siVide: true});
const cmd = args.shift();
const {opt, drapeau} = options(args);
const sortir = (o, code = 0) => { console.log(JSON.stringify(o, null, 2)); process.exit(code); };
try {
  const {voixClaire, mixer, bilanSon} = await import('../lib/son.mjs');
  if (cmd === 'clair') {
    const force = opt('--force') ?? 'auto';
    const moteur = opt('--moteur') ?? undefined;
    const debut = opt('--debut');
    const duree = opt('--duree');
    const echo = drapeau('--echo');
    const [entree, sortie] = args;
    if (!entree || !sortie) throw new Error('Usage : derush-son clair <entrée> <sortie.wav> [--force auto|leger|doux|normal|fort] [--echo] [--debut s] [--duree s] (derush-son --help)');
    if (!['auto', 'leger', 'doux', 'normal', 'fort'].includes(force)) throw new Error(`Force inconnue : ${force} (auto, leger, doux, normal ou fort).`);
    const reglages = {force, moteur, echo, debut: debut != null ? Number(debut) : null, duree: duree != null ? Number(duree) : null};
    if (relaisPresent()) {
      const {envoyerVoix} = await import('../lib/relais-voix.mjs');
      sortir(await envoyerVoix(entree, sortie, reglages, demanderAuRelais));
    } else sortir(await voixClaire(entree, sortie, reglages));
  } else if (cmd === 'personne') {
    const x = opt('--x'), y = opt('--y'), debut = Number(opt('--debut') ?? 0), duree = Number(opt('--duree') ?? 12);
    if (x == null || y == null || args.length !== 2) throw new Error('Indique la vidéo, la sortie et un point du visage par --x et --y.');
    const {isolerPersonne} = await import('../lib/voix-locale.mjs');
    sortir(await isolerPersonne(args[0], args[1], {x: Number(x), y: Number(y), debut, duree}));
  } else if (cmd === 'mixer') {
    const [plan, sortie] = args;
    if (!plan || !sortie) throw new Error('Usage : derush-son mixer <plan.json> <sortie.wav|.m4a> (derush-son --help)');
    sortir(await mixer(JSON.parse(fs.readFileSync(plan, 'utf8')), sortie));
  } else if (cmd === 'mesurer') {
    if (!args[0]) throw new Error('Usage : derush-son mesurer <fichier> (derush-son --help)');
    sortir(await bilanSon(args[0]));
  } else {
    throw new Error(`Commande inconnue : ${cmd}. Commandes : clair, mixer, mesurer (derush-son --help).`);
  }
} catch (e) {
  sortir({erreur: e.message}, 1);
}
