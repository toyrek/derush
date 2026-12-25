#!/usr/bin/env node
// Dérush — la commande « derush-controle », donnée à l'IA (et utilisable à la main) : le contrôle d'une vidéo finie,
// avant de la livrer. Le contrôle par chapitres est disponible sur tous les systèmes. Tout le mode d'emploi est dans AIDE (derush-controle --help).
import fs from 'node:fs';
import path from 'node:path';
import {aide, options} from './commande.mjs';

const AIDE = `derush-controle — le contrôle d'une vidéo finie, avant de la livrer. Tout reste sur cet ordinateur.

Usage :
  derush-controle <vidéo.mp4> [--pack dossier] [--textes fichier]… [--plateforme tiktok|reels|shorts|youtube|libre]
                  [--ips 3] [--langue fr] [--sans-rythme] [--sans-voix] [--sans-mouvement] [--sans-raccords] [--sortie dossier]

  derush-controle <vidéo.mp4> --film [--instants 30,125.5,340] [--raccords] [--sortie dossier]

Film sur Mac, Windows et Linux
  Si rendu/timeline.json décrit ce fichier, vérifie aussi les effets brefs
  répétés et les doublons entre titre et sous-titres. Tous les raccords sont relus (point 6, plus bas) ;
  au-delà de 15 minutes de film, seulement avec --raccords.
  Le mode vidéo longue ou --film vérifie le début, des passages répartis dans le film et la conclusion.
  Donne les secondes des raccords séparées par des virgules pour les contrôler de part et d'autre.
  Sans --instants, les temps du script restent des estimations. Les planches et les éventuels noirs,
  plans fixes et silences servent à guider la relecture. Aucun appel à une IA.

Autres vidéos :
  1. Les textes à l'écran (3 images lues par seconde, par Apple Vision sur Mac, par le moteur Vision PC ailleurs) — À CORRIGER :
     - les mots collés (« cettecollection » : un contour épais mange l'espace entre les mots) ;
     - un texte coupé au bord de l'image (« DEKO » pour « HIDEKO ») ;
     et à regarder : un texte du montage sous l'interface du réseau, ou qui touche le bord.
     Seuls les mots du montage sont jugés (ce qui est dit, sous-titres, titres, table de montage, textes du kit) :
     le texte filmé dans les rushes (une page, un livre, une enseigne) ne l'est jamais.
  2. L'accroche : le plus grand texte des 2 premières secondes. Sous 7 % de la hauteur de l'image, elle est discrète.
  3. La voix : ses aigus (brillance, entre −15 et −11 dB pour une voix nette ; sous −16 : sourde). Au-dessus de −8,
     elle est comparée aux voix d'origine (voix.source_db) : celles des rushes ou des voix off dont on entend les
     paroles dans la vidéo, mesurées à l'import. Une voix aiguë, jeune ou de synthèse est brillante de nature : elle
     ne se retouche pas, et n'est signalée que si le montage l'a rendue plus brillante (4 dB ou plus).
  4. Le rythme (Whisper réécoute la vidéo) : un début qui tarde, les pauses de plus de 0,7 s, les « euh », les redites
     (les mêmes 4 mots deux fois), les mots repris, et le temps qu'on pourrait gagner.
  5. Le mouvement (FFmpeg compare chaque image à la précédente) : les passages figés de 0,8 s ou plus, ceux où presque
     rien ne bouge (un détail seulement : sur un téléphone, une image fixe), les images
     vides (un aplat uni, plus de 3 de suite), une fin tenue plus de 1,4 s, et le mouvement seconde par seconde
     (mouvement.graphe : une barre par seconde, « · » quand rien ne bouge). Une planche d'images ne dit pas si ça bouge.
  6. Les raccords, jugés sur le film rendu et non sur la table de montage : une image oubliée entre deux plans, une image
     noire qui fait un trou, une image étrangère au milieu d'un plan, un plan qui saccade (24 images par seconde dans une
     vidéo à 30), plus de trois éclairs par seconde, un claquement ou un trou de son à la coupe (raccords, et sa planche).
  Les points 2 à 6 sont « à regarder » : décide en les voyant (une pause sur une image forte peut rester).
  7. Le second regard : toute la vidéo sur une planche (second_regard.planche : une image par seconde, de gauche à
     droite et ligne par ligne). Regarde-la comme si un autre l'avait montée, note-la sur 10 (les deux premières
     secondes, la lisibilité sur un téléphone, le mouvement, la variété, le son et sa synchro), corrige les trois pires
     défauts, rends de nouveau et recommence jusqu'à 8 sur 10 : deux passes de correction au plus.
  8. Les couleurs du fichier : il doit dire BT.709 (primaires, transfert, matrice). Un rendu par « node
     remotion/rendre.mjs » le dit toujours ; une vidéo encodée à la main avec FFmpeg ne le dit pas sans
     « -color_primaries bt709 -color_trc bt709 -colorspace bt709 », et certaines applis l'affichent alors un peu
     autrement. Des étiquettes absentes sont À CORRIGER (la réponse donne la ligne de FFmpeg, sans réencoder).

Par défaut, le pack est le dossier courant s'il contient montage.json (réseau et langue lus dedans). Une planche des
images en cause est écrite dans --sortie (par défaut rendu/controle/ du pack) : regarde-la.

Exemple, depuis le pack :
  derush-controle rendu/final.mp4

Réponse en JSON : a_corriger (à corriger avant de livrer), a_regarder (à juger), et le détail par partie (textes,
accroche, voix, rythme, mouvement, raccords, couleurs). Code 2 s'il reste quelque chose à corriger, 0 sinon, 1 en cas d'erreur.
Compte 20 à 40 s pour une vidéo d'une minute (le rythme en prend la moitié ; --sans-rythme pour aller plus vite).`;

const args = process.argv.slice(2);
aide(args, AIDE, {siVide: true});
const {opt, drapeau} = options(args);
/** Les raccords sans leur détail interne : ce qu'une IA a besoin de lire. */
const raccordsPourJson = (r) => (r.ok ? {plans: r.plans, coupes: r.coupes, images_oubliees: r.parasites.map(({t, images, genre}) => ({t, images, genre})), plans_minuscules: r.rapides, saccades: r.cadences, eclairs: r.eclairs, claquements: r.claquements, trous_de_son: r.trous, planche: r.planche} : {ok: false, pourquoi: r.pourquoi});
const sortir = (o, code = 0) => { console.log(JSON.stringify(o, null, 2)); process.exit(code); };
try {
  const textes = [];
  for (let t = opt('--textes'); t; t = opt('--textes')) textes.push(path.resolve(t));
  let pack = opt('--pack');
  if (!pack && fs.existsSync('montage.json')) pack = '.';
  pack = pack ? path.resolve(pack) : null;
  let plateforme = opt('--plateforme');
  let langue = opt('--langue');
  let film=drapeau('--film'),parties=[];
  const instants=opt('--instants');
  let voixSources = []; // les rushes du montage qui parlent : leur brillance mesurée à l'import, leurs mots dits (nombre, texte)
  if (pack) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(pack, 'montage.json'), 'utf8'));
      film ||= m.mode==='longue';
      parties=m.film?.script?.parties??[];
      plateforme ??= m.style?.plateforme ?? m.habillage?.style?.plateforme ?? (m.sortie?.hauteur > m.sortie?.largeur ? 'tiktok' : null);
      langue ??= m.projet?.langue ?? m.langue ?? null;
      const motsDe = (f) => { try { const t = JSON.parse(fs.readFileSync(path.join(pack, f), 'utf8')); return (t.mots ?? t.words ?? []).filter((w) => !w.ev && !w.evenement).map((w) => String(w.t ?? w.mot ?? w.word ?? w.text ?? '')); } catch { return []; } };
      voixSources = (m.sources ?? []).filter((s) => s.utilise && s.type !== 'image' && s.transcription).map((s) => { const texte = motsDe(s.transcription); return {brillance_db: s.mesures?.son?.brillance_db ?? null, mots: texte.length, texte}; });
    } catch { /* pas de montage.json lisible */ }
  }
  const ips = Number(opt('--ips') ?? 3);
  const sansRythme = drapeau('--sans-rythme');
  const sansVoix = drapeau('--sans-voix');
  const sansMouvement = drapeau('--sans-mouvement');
  const sansRaccords = drapeau('--sans-raccords');
  const raccordsVoulus = drapeau('--raccords');
  const sortie = path.resolve(opt('--sortie') ?? (pack ? path.join(pack, 'rendu', 'controle') : 'controle'));
  const video = args.find((x) => !x.startsWith('--'));
  if (!video) throw new Error('Usage : derush-controle <vidéo.mp4> [--pack dossier] [--plateforme tiktok] (derush-controle --help)');
  if (!fs.existsSync(video)) throw new Error(`Vidéo introuvable : ${video}`);
  const {effetsDuFichier}=await import('../lib/table-montage.mjs');
  if(film||instants!=null) {
    const {controlerFilm}=await import('../lib/controle-film.mjs');
    const {mesurerRaccords}=await import('../lib/raccords.mjs');
    const resultat=await controlerFilm(path.resolve(video),sortie,{instants,parties,sansVoix,sansMouvement});
    // relire chaque image d'un film d'une heure prend plusieurs minutes : au-delà d'un quart d'heure, sur demande
    const relire=!sansRaccords&&(resultat.duree<=900||raccordsVoulus);
    if(!relire&&!sansRaccords)resultat.limites.push('Film de plus de 15 minutes. Ajoute --raccords pour relire toutes ses coupes, image par image.');
    const rac=relire?await mesurerRaccords(path.resolve(video),{son:!sansVoix,dossier:sortie}).catch(e=>({ok:false,pourquoi:e.message,attention:[]})):null;
    if(rac){
      resultat.raccords=raccordsPourJson(rac);
      resultat.a_regarder.push(...rac.attention);
      if(rac.attention.length)resultat.bilan+=' '+rac.attention.length+' point(s) à regarder aux raccords.';
    }
    const effets=effetsDuFichier(pack,video,resultat.duree,true);
    resultat.a_regarder.push(...effets);
    if(effets.length)resultat.bilan+=' '+effets.length+' point(s) de la table de montage à comparer.';
    sortir(resultat);
  }
  const {controlerTextes, plancheEntiere, couleursVideo} = await import('../lib/controle.mjs');
  const {brillance, avisBrillance, brillanceSource, voixEntendues} = await import('../lib/son.mjs');
  const {controlerRythme} = await import('../lib/rythme.mjs');
  const {mesurerMouvement} = await import('../lib/mouvement.mjs');
  const {mesurerRaccords} = await import('../lib/raccords.mjs');
  const v = path.resolve(video);
  // les contrôles en même temps : Apple Vision, FFmpeg et Whisper ne se gênent pas
  const [r, b, ry, pl, mv, co, rac] = await Promise.all([
    controlerTextes(v, {pack, textes, plateforme, ips: Math.min(10, Math.max(0.5, ips || 3)), sortie}),
    sansVoix ? null : brillance(v),
    sansRythme ? null : controlerRythme(v, {langue: langue || 'fr'}).catch((e) => ({ok: false, pourquoi: e.message, attention: []})),
    plancheEntiere(v, sortie).catch(() => null),
    sansMouvement ? null : mesurerMouvement(v).catch((e) => ({ok: false, pourquoi: e.message, attention: []})),
    couleursVideo(v).catch(() => null),
    sansRaccords ? null : mesurerRaccords(v, {son: !sansVoix, dossier: sortie}).catch((e) => ({ok: false, pourquoi: e.message, attention: []})),
  ]);
  // le second regard (le contrôle « jusqu'à 8 sur 10 ») : la planche de toute la vidéo, à regarder et à noter
  const secondRegard = pl ? {planche: pl.fichier, pas_s: pl.pas_s, cases: pl.cases,
    consigne: `Ouvre la planche (une case = ${pl.pas_s} s, de gauche à droite puis ligne par ligne). Vérifie si l’ouverture donne envie de rester. Compare le rythme, le son et le sens des coupes au brief. Regarde sur petit écran les mots et les visages. Vérifie ce que chaque ajout apporte. Retire les effets gratuits. Compare avant et après sur une scène réelle. Corrige les défauts confirmés, rends à nouveau puis relis la dernière version, deux passes au plus. Distingue les mesures des choix artistiques.`} : null;
  // la voix d'origine : celle des rushes dont on entend les paroles dans la vidéo (Whisper vient de la réécouter pour le
  // rythme) ; sans cela (--sans-rythme, pas de paroles), tous les rushes du montage qui parlent
  const origine = brillanceSource(voixEntendues(ry?.paroles, voixSources) ?? voixSources);
  const voix = sansVoix ? null : {brillance_db: b, ...(origine != null ? {source_db: origine} : {}), avis: avisBrillance(b, {source: origine})};
  // des étiquettes de couleur absentes : une ligne de FFmpeg les pose, sans réencoder (à corriger) ; un autre espace : à juger
  const aCorriger = [...(r.ok ? r.phrases.slice(0, r.problemes.length) : []), ...(co?.avis && co.manque ? [co.avis] : [])];
  const aRegarder = [
    ...effetsDuFichier(pack,video,r.duree),
    ...(r.ok ? r.phrases.slice(r.problemes.length) : []),
    ...(voix?.avis ? [voix.avis] : []),
    ...(ry?.ok ? ry.attention : []),
    ...(mv?.ok ? mv.attention : []),
    ...(rac?.ok ? rac.attention : []),
    ...(co?.avis && !co.manque ? [co.avis] : []),
  ];
  const mouvement = !mv ? null : mv.ok ? {graphe: mv.graphe, figes: mv.figes, presque_immobile: mv.calmes, vides: mv.vides, fin_tenue_s: mv.fin_tenue_s, part_figee: mv.part_figee} : {ok: false, pourquoi: mv.pourquoi};
  const nonFait = [r.ok ? null : `Textes : ${r.pourquoi}`, ry && !ry.ok ? `Rythme : ${ry.pourquoi}` : null, mv && !mv.ok ? `Mouvement : ${mv.pourquoi}` : null, rac && !rac.ok ? `Raccords : ${rac.pourquoi}` : null, rac?.non_controle ?? null].filter(Boolean);
  const bilan = aCorriger.length ? `${aCorriger.length} problème(s) à corriger avant de livrer.`
    : aRegarder.length ? `Rien de sûr à corriger ; ${aRegarder.length} point(s) à regarder.`
      : nonFait.length?'Aucune anomalie signalée par les contrôles disponibles. Vérifie les points non contrôlés.':'Les contrôles réalisés ne signalent aucune anomalie.';
  const {phrases: _p, ...textesDetail} = r;
  sortir({ok: r.ok, bilan, a_corriger: aCorriger, a_regarder: aRegarder, ...(nonFait.length ? {non_controle: nonFait} : {}),
    ...(secondRegard ? {second_regard: secondRegard} : {}), ...textesDetail, voix, rythme: ry, mouvement, ...(rac ? {raccords: raccordsPourJson(rac)} : {}), ...(co?.couleurs ? {couleurs: {ok: co.ok, fichier: co.couleurs.join(' / ')}} : {}), phrases: r.phrases ?? []}, aCorriger.length ? 2 : 0);
} catch (e) {
  sortir({erreur: e.message}, 1);
}
