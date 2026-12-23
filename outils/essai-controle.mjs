// Dérush — essais du contrôle des textes à l'écran (lib/controle.mjs, outils/derush-controle.mjs) : le vocabulaire du
// montage, les mots collés (« cettecollection »), le texte coupé au bord (« DEKO » pour « HIDEKO »), le texte caché
// par le réseau, et ce qui ne doit PAS être signalé (« qu'une », un vrai mot, un texte filmé qui bouge, une lecture
// sans le point d'un « MIZUNO · AKATA »). Puis une vraie vidéo fabriquée exprès, lue par l'ordinateur (Apple Vision sur
// Mac, le moteur Vision PC ailleurs), et les mots que rend le lecteur du PC.
//   node outils/essai-controle.mjs
// Aucun réseau, aucune IA. Tout est écrit dans un dossier temporaire.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-controle-'));
const ICI = path.dirname(fileURLToPath(import.meta.url));
const C = await import('../lib/controle.mjs');
const {FFMPEG} = await import('../lib/outils.mjs');
const {PYTHON} = await import('../lib/moteurs.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, vrai, detail = '') => { if (vrai) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };

console.log('Les mots du montage');
essai('« J’ai » → « jai », accents retirés', C.normaliser('J’ai') === 'jai' && C.normaliser('Héritages') === 'heritages');
const vocab = C.vocabulaire(['J’ai reçu la nouveauté de Hideko Mizuno', 'dans la collection Héritages', 'si tu ne connais pas cette collection', 'qu’une', 'il y a du Moto Hagio', 'mon de']);
essai('le vocabulaire garde le mot entier et ses morceaux (« j’ai » → jai, j, ai)', vocab.has('jai') && vocab.has('ai') && vocab.has('heritages'));
fs.writeFileSync(path.join(tmp, 'st.srt'), '1\n00:00:00,000 --> 00:00:01,000\nJ’ai reçu\n\n2\n00:00:01,000 --> 00:00:02,000\nla nouveauté\n');
essai('un SRT donne ses lignes, sans les temps', JSON.stringify(C.textesFichier(path.join(tmp, 'st.srt'))) === JSON.stringify(['J’ai reçu', 'la nouveauté']));
fs.writeFileSync(path.join(tmp, 'Titre.tsx'), "const s = {background: 'black', position: 'absolute'};\nexport const T = () => <div style={s}>COLLECTION HÉRITAGES</div>;\nconst x = 'Service presse';\n");
const tsx = C.textesFichier(path.join(tmp, 'Titre.tsx'));
essai('le code du kit donne ses textes affichés, pas ses mots de code', tsx.includes('COLLECTION HÉRITAGES') && tsx.includes('Service presse') && !tsx.includes('black') && !tsx.includes('absolute'), JSON.stringify(tsx));
fs.writeFileSync(path.join(tmp, 'l.json'), JSON.stringify({chunks: [{mots: [{t: 'cette', d: 1}, {t: 'collection'}]}], nom: 'description', detail: 'pas affiché'}));
const tj = C.textesJson(JSON.parse(fs.readFileSync(path.join(tmp, 'l.json'), 'utf8')));
essai('un JSON donne ses textes (« t »), pas ses descriptions (« nom », « detail »)', tj.includes('cette') && tj.includes('collection') && !tj.includes('pas affiché'), JSON.stringify(tj));

console.log('Les mots collés');
essai('« cettecollection » = « cette » + « collection »', JSON.stringify(C.decoupeCollee('cettecollection,', vocab)) === '["cette","collection"]');
essai('« J’aireçu » = « jai » + « recu »', JSON.stringify(C.decoupeCollee('J’aireçu', vocab)) === '["jai","recu"]');
essai('« qu’une » n’est pas collé (l’apostrophe sépare)', C.decoupeCollee('QU’UNE', vocab) === null);
essai('« les:amis » n’est pas collé (un signe sépare)', C.decoupeCollee('les:amis', C.vocabulaire(['les amis'])) === null);
essai('un mot du montage n’est jamais collé (« collection »)', C.decoupeCollee('collection', vocab) === null);
essai('« MIZUNO•AKATA » est lu en deux mots', JSON.stringify(C.separer([{t: 'MIZUNO•AKATA', x: 0.2, y: 0.3, l: 0.4, h: 0.02}]).map((m) => m.t)) === '["MIZUNO","AKATA"]');

console.log('Le texte coupé');
essai('« DEKO » au bord gauche → « hideko »', C.motTronque('deko', vocab, 'gauche') === 'hideko');
essai('« nouv » au bord droit → « nouveaute »', C.motTronque('nouv', vocab, 'droite') === 'nouveaute');
essai('un mot entier n’est pas tronqué', C.motTronque('hideko', vocab, 'gauche') === null);

console.log('Juger une lecture');
const mot = (t, x, y, l, h, extra = {}) => ({t, x, y, l, h, ...extra});
const image = (t, lignes) => ({t, lignes: lignes.map((mots) => ({t: mots.map((m) => m.t).join(' '), mots}))});
const lecture = {images: [0, 1 / 3, 2 / 3, 1].map((t, k) => image(t, [
  // un sous-titre aux mots collés, immobile
  [mot('cettecollection', 0.25, 0.64, 0.5, 0.05)],
  // une petite ligne coupée au bord gauche, immobile
  [mot('DEKO', 0, 0.31, 0.17, 0.021), mot('MIZUNO', 0.18, 0.31, 0.29, 0.02)],
  // une page de manga qui défile : « MONDE » est un vrai mot, « rdre » bouge
  [mot('MONDE', 0.5, 0.4 + k * 0.05, 0.1, 0.02, {connu: true}), mot('rdre', 0, 0.7 + k * 0.05, 0.06, 0.03), mot('de', 0.07, 0.7 + k * 0.05, 0.03, 0.03), mot('conscription', 0.11, 0.7 + k * 0.05, 0.2, 0.03)],
  // une ligne bien écrite, sous les boutons de TikTok à droite
  [mot('dans', 0.62, 0.5, 0.1, 0.03), mot('la', 0.73, 0.5, 0.04, 0.03), mot('collection', 0.78, 0.5, 0.2, 0.03)],
]))};
const zones = {haut: 0.10, bas: 0.22, gauche: 0.05, droite: 0.14};
const j = C.juger(lecture, vocab, {zones, ips: 3});
const types = (l) => l.map((p) => `${p.type}:${p.texte}`);
essai('les mots collés sont un problème', types(j.problemes).includes('mots_colles:cettecollection'), JSON.stringify(types(j.problemes)));
essai('le texte coupé et immobile est un problème', types(j.problemes).includes('texte_coupe:DEKO'), JSON.stringify(types(j.problemes)));
essai('un vrai mot et un texte filmé qui bouge ne sont pas signalés', !types([...j.problemes, ...j.attention]).some((x) => /MONDE|rdre/.test(x)), JSON.stringify(types([...j.problemes, ...j.attention])));
essai('un texte du montage sous les boutons du réseau est « à regarder »', types(j.attention).includes('zone:collection'), JSON.stringify(types(j.attention)));
// « MIZUNOAKATA » lu une fois, mais « MIZUNO • AKATA » au même endroit sur l'image d'à côté : une erreur de lecture
const v2 = C.vocabulaire(['Hideko Mizuno', 'Akata']);
const l2 = {images: [image(0, [[mot('MIZUNOAKATA', 0.18, 0.31, 0.5, 0.03)]]), {t: 1 / 3, lignes: [{t: 'MIZUNO•AKATA', mots: [mot('MIZUNO•AKATA', 0.18, 0.31, 0.5, 0.03)]}]}]};
essai('« MIZUNOAKATA » n’est pas signalé quand l’image voisine montre le point', C.juger(l2, v2, {ips: 3}).problemes.length === 0);
// le texte déjà filmé dans les rushes (une bulle de manga « C'EST LE SEUL ENDROIT ») n'est jamais jugé
const v3 = C.vocabulaire(['c’est le livre', 'Hideko Mizuno', 'Akata', 'Héritage']);
const l3 = {images: [0, 1 / 3].map((t) => image(t, [[mot('CESTLE', 0.3, 0.5, 0.2, 0.03), mot('SEUL', 0.52, 0.5, 0.1, 0.03)], [mot('DEKO', 0, 0.31, 0.17, 0.021), mot('MIZUNO', 0.18, 0.31, 0.29, 0.02), mot('AKATA', 0.5, 0.31, 0.2, 0.02)]]))};
const filme = ['cestlaprisoncestleseulendroit', 'hidekomizuno', 'akata'];
const sans = types(C.juger(l3, v3, {ips: 3}).problemes);
const avec = types(C.juger(l3, v3, {ips: 3, filme}).problemes);
essai('sans les rushes, « CESTLE » d’une bulle de manga passerait pour des mots collés', sans.includes('mots_colles:CESTLE'), JSON.stringify(sans));
essai('avec le texte filmé des rushes, la bulle n’est plus jugée', !avec.includes('mots_colles:CESTLE'), JSON.stringify(avec));
essai('… mais un titre du montage coupé au bord le reste (« DEKO »)', avec.includes('texte_coupe:DEKO'), JSON.stringify(avec));
const ph = C.phrases(j);
essai('les phrases disent quoi, où et quand', ph.some((x) => /^Mots collés : « cettecollection » à 0 s/.test(x)) && ph.some((x) => /« hideko » coupé au bord gauche/.test(x)), JSON.stringify(ph));

// Les fausses alertes du 11 déc. 2026 : sur trois vidéos de voyage, une enseigne ou un maillot filmés et mal lus
// (« UNDES », « MAVS », « aiai ») passaient pour deux mots du montage collés. Les lectures d'ici reprennent ce que
// l'ordinateur avait lu, image par image.
console.log('Un texte filmé mal lu n’est pas « deux mots collés »');
const s1 = C.suitesDe(['J’ai reçu', 'cette', 'collection']);
essai('les mots qui se suivent : dans un texte, d’un texte au suivant, autour d’une apostrophe', ['jai recu', 'ai recu', 'j ai', 'recu cette', 'cette collection'].every((x) => s1.has(x)) && !s1.has('recu collection'), JSON.stringify([...s1]));
const vVoyage = C.vocabulaire(['on a un stade pour nous', 'des minutes de sport', 'ma soirée', 'France vs Japon', 'j’ai faim', 'ai-je dit', 'Osaka la nuit', 'un vieux Castle']);
essai('le vocabulaire porte ses suites', vVoyage.suites?.has('un stade') && vVoyage.suites?.has('france vs') && !vVoyage.suites?.has('un des'));
essai('deux petits mots du montage qui ne se suivent nulle part ne font pas des mots collés (« UNDES », « MAVS », « aiai »)',
  C.decoupeCollee('UNDES', vVoyage) === null && C.decoupeCollee('MAVS', vVoyage) === null && C.decoupeCollee('aiai', vVoyage) === null, JSON.stringify(['UNDES', 'MAVS', 'aiai'].map((x) => C.decoupeCollee(x, vVoyage))));
essai('… deux mots qui se suivent, si (« unstade »), et deux mots longs même sans se suivre (« OSAKACASTLE »)',
  JSON.stringify(C.decoupeCollee('unstade', vVoyage)) === '["un","stade"]' && JSON.stringify(C.decoupeCollee('OSAKACASTLE', vVoyage)) === '["osaka","castle"]');
essai('… la découpe choisie est celle des mots qui se suivent, pas la première trouvée (« mon » + « tre » ne se suivent pas, « mont » + « re » si)',
  JSON.stringify(C.decoupeCollee('montre', C.vocabulaire(['mon ami', 'tre', 'du mont', 're']))) === '["mont","re"]', JSON.stringify(C.decoupeCollee('montre', C.vocabulaire(['mon ami', 'tre', 'du mont', 're']))));
essai('un vocabulaire sans suites (un simple ensemble de mots) juge comme avant', JSON.stringify(C.decoupeCollee('UNDES', new Set(['un', 'des']))) === '["un","des"]');
// une enseigne géante, coupée en haut de l'image, que la caméra longe : lue autrement à chaque image
const vEnseigne = C.vocabulaire(['c’est un des stades du quartier', 'on y va', 'Spo-Cha · 90 minutes']);
const enseigne = (lus) => ({images: lus.map((mots, k) => image(k / 3, [mots.map(([t, x, l, extra = {}]) => mot(t, x, 0, l, 0.35, extra)), [mot('SPO-CHA', 0.3, 0.6, 0.2, 0.05), mot('90', 0.52, 0.6, 0.05, 0.05), mot('MINUTES', 0.58, 0.6, 0.2, 0.05)]]))});
const lEnseigne = enseigne([[['AVUNEETI', 0, 0.6, {connu: false}]], [['AVUNO', 0, 0.3, {connu: false}], ['OESTE', 0.32, 0.3, {connu: false}]], [['UNDES', 0, 0.63]], [['UNO', 0, 0.2], ['E', 0.22, 0.05], ['STCO', 0.3, 0.3, {connu: false}]], [['UNOEe', 0, 0.5, {connu: false}]]]);
const jEnseigne = C.juger(lEnseigne, vEnseigne, {ips: 3});
essai('« UNDES » lu une fois sur une enseigne (« AVUNO OESTE » avant, « UNO E STCO » après, au même endroit) : ni problème, ni « à regarder »', !types([...jEnseigne.problemes, ...jEnseigne.attention]).some((x) => /UNDES/.test(x)), JSON.stringify(types([...jEnseigne.problemes, ...jEnseigne.attention])));
const lFixe = enseigne([[['AVUNO', 0, 0.3, {connu: false}], ['OESTE', 0.32, 0.3, {connu: false}]], [['UNDES', 0, 0.63]], [['UNDES', 0, 0.63]], [['STCO', 0.3, 0.3, {connu: false}]]]);
const jFixe = C.juger(lFixe, vEnseigne, {ips: 3});
essai('… lu deux fois de suite sans bouger, entre deux autres textes : « à regarder », avec la raison, pas un problème', !types(jFixe.problemes).some((x) => /UNDES/.test(x)) && jFixe.attention.some((x) => x.texte === 'UNDES' && /texte filmé/.test(x.detail)), JSON.stringify([types(jFixe.problemes), jFixe.attention.map((x) => x.detail)]));
const lSeul = enseigne([[], [['UNDES', 0, 0.63]], [['UNDES', 0, 0.63]], []]);
essai('… mais sans rien d’étranger autour, des mots qui se suivent et collés restent un problème', types(C.juger(lSeul, vEnseigne, {ips: 3}).problemes).includes('mots_colles:UNDES'), JSON.stringify(types(C.juger(lSeul, vEnseigne, {ips: 3}).problemes)));
essai('… sauf si le rush porte cette ligne, même courte, lue pareil', !types(C.juger(lSeul, vEnseigne, {ips: 3, filme: ['undes']}).problemes).includes('mots_colles:UNDES') && types(C.juger(lSeul, vEnseigne, {ips: 3, filme: ['grandesundesrues']}).problemes).includes('mots_colles:UNDES'));
// un sous-titre « DE LA PRIUS » : sur une image, la lecture rend « DELA » ; avant et après, « DE » et « LA » (deux lignes)
const vPrius = C.vocabulaire(['il y a de la Prius partout', 'ici']);
const sousTitre = (collee) => [...(collee ? [[mot('DELA', 0.2, 0.7, 0.2, 0.05)]] : [[mot('DE', 0.2, 0.7, 0.08, 0.05)], [mot('LA', 0.3, 0.7, 0.1, 0.05)]]), [mot('PRIUS', 0.42, 0.7, 0.25, 0.05)]];
const lPrius = {images: [false, true, false].map((collee, k) => image(Math.round((k / 3) * 100) / 100, sousTitre(collee)))};
essai('« DELA » lu une fois, « DE » et « LA » au même endroit sur les images d’à côté : une erreur de lecture, rien n’est signalé', C.juger(lPrius, vPrius, {ips: 3}).problemes.length === 0 && C.juger(lPrius, vPrius, {ips: 3}).attention.length === 0, JSON.stringify(types(C.juger(lPrius, vPrius, {ips: 3}).problemes)));
const lColle = {images: [0, 1, 2].map((k) => image(Math.round((k / 3) * 100) / 100, sousTitre(true)))};
essai('… vraiment collé sur toutes les images, il reste un problème', types(C.juger(lColle, vPrius, {ips: 3}).problemes).includes('mots_colles:DELA'));
// un vrai sous-titre collé, montré un tiers de seconde entre deux autres sous-titres du montage : toujours un problème
const lPasse = {images: [[mot('il', 0.2, 0.7, 0.05, 0.05), mot('y', 0.27, 0.7, 0.03, 0.05), mot('a', 0.32, 0.7, 0.03, 0.05)], [mot('DELA', 0.2, 0.7, 0.2, 0.05), mot('PRIUS', 0.42, 0.7, 0.25, 0.05)], [mot('partout', 0.2, 0.7, 0.3, 0.05, {connu: true})]].map((mots, k) => image(Math.round((k / 3) * 100) / 100, [mots]))};
essai('un sous-titre collé vu sur une seule image, entre deux sous-titres du montage, reste un problème', types(C.juger(lPasse, vPrius, {ips: 3}).problemes).includes('mots_colles:DELA'), JSON.stringify(types(C.juger(lPasse, vPrius, {ips: 3}).problemes)));
// les temps sont arrondis au centième : 0,33 puis 0,67 sont bien deux images qui se suivent
const lArrondi = {images: [0.33, 0.67].map((t) => image(t, [[mot('DEKO', 0, 0.31, 0.17, 0.021), mot('MIZUNO', 0.18, 0.31, 0.29, 0.02)]]))};
essai('deux images à 0,33 s et 0,67 s se suivent : un texte coupé qui n’y bouge pas est immobile (un problème)', types(C.juger(lArrondi, vocab, {ips: 3}).problemes).includes('texte_coupe:DEKO'), JSON.stringify(C.juger(lArrondi, vocab, {ips: 3})));

console.log('Une vraie vidéo, lue par l’ordinateur (Apple Vision sur Mac, le moteur Vision PC ailleurs)');
const possible = await C.controlePossible();
if (!possible.ok) console.log(`  · (non essayé ici : ${possible.pourquoi})`);
else {
  // trois passages d'une seconde et demie : une ligne propre, des mots collés, une ligne coupée au bord gauche
  const images = path.join(tmp, 'images');
  fs.mkdirSync(images);
  const dessin = path.join(tmp, 'dessiner.py');
  // une grande police grasse du système (Mac, Windows, Linux) : avec la police de secours de Pillow, le texte sortait
  // minuscule hors du Mac, et rien n'était lu
  fs.writeFileSync(dessin, `import os, sys
from PIL import Image, ImageDraw, ImageFont
def police(t):
    fenetres = os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts")
    for f in ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/System/Library/Fonts/Helvetica.ttc", os.path.join(fenetres, "arialbd.ttf"), os.path.join(fenetres, "segoeuib.ttf"),
              "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        try: return ImageFont.truetype(f, t)
        except Exception: pass
    return ImageFont.load_default()
d = sys.argv[1]
for n, (txt, x) in enumerate([("J'ai reçu la", 200), ("cettecollection", 220), ("HIDEKO MIZUNO", -150)]):
    im = Image.new("RGB", (1080, 1920), (20, 30, 70))
    ImageDraw.Draw(im).text((x, 1200), txt, font=police(96), fill=(255, 255, 255))
    im.save(f"{d}/p{n}.png")
`);
  execFileSync(PYTHON, [dessin, images]);
  const video = path.join(tmp, 'textes.mp4');
  execFileSync(FFMPEG, ['-v', 'error', '-y', '-framerate', '2/3', '-i', path.join(images, 'p%d.png'), '-vf', 'fps=30,format=yuv420p', '-t', '4.5', '-c:v', 'libx264', video]);
  fs.writeFileSync(path.join(tmp, 'dit.txt'), "J'ai reçu la nouveauté de Hideko Mizuno dans cette collection");
  const r = await C.controlerTextes(video, {textes: [path.join(tmp, 'dit.txt')], plateforme: 'tiktok', sortie: path.join(tmp, 'controle')});
  const tt = types(r.problemes ?? []);
  essai('la vidéo est lue (3 images par seconde)', r.ok && r.images_lues >= 12, JSON.stringify({ok: r.ok, n: r.images_lues, pourquoi: r.pourquoi}));
  essai('« cettecollection » est trouvé', tt.some((x) => /^mots_colles:cettecollection/i.test(x)), JSON.stringify(tt));
  essai('« HIDEKO » coupé au bord est trouvé', tt.some((x) => /^texte_coupe:/.test(x)), JSON.stringify(tt));
  essai('la ligne propre n’est pas signalée', !tt.some((x) => /j.?ai|recu|reçu|:la$/i.test(x)), JSON.stringify(tt));
  essai('une planche des images en cause est écrite', !!r.planche && fs.existsSync(r.planche));
  const c = spawnSync(process.execPath, [path.join(ICI, 'derush-controle.mjs'), video, '--textes', path.join(tmp, 'dit.txt'), '--sortie', path.join(tmp, 'c2')], {encoding: 'utf8', env: process.env});
  let jc = null;
  try { jc = JSON.parse(c.stdout); } catch { /* pas du JSON */ }
  essai('derush-controle répond en JSON, code 2 tant qu’il reste un problème', c.status === 2 && jc?.problemes?.length >= 2, `${c.status} ${c.stdout.slice(0, 200)}`);
  essai('… avec la planche de toute la vidéo pour le second regard (deux passes au plus)', !!jc?.second_regard?.planche && fs.existsSync(jc.second_regard.planche) && /deux passes au plus/.test(jc.second_regard.consigne), JSON.stringify(jc?.second_regard ?? null));
}
console.log('Hors du Mac : les mots que rend le lecteur (outils/vision_pc.py)');
// RapidOCR coupe un mot dès qu'une lettre est large (« W » + « OW ») et ne rend pas la lettre coupée au bord : ces deux
// fonctions recollent les mots d'après les espaces du texte lu, et font partir le premier mot du bord. Aucun modèle.
const mp = fs.existsSync(PYTHON) ? spawnSync(PYTHON, ['-X', 'utf8', '-c', `import json, sys
sys.path.insert(0, sys.argv[1])
import vision_pc as v
print(json.dumps({
    "recolles": v.mots_de_la_ligne("WOW MOMO", [("W", 0, 10), ("OW", 14, 40), ("M", 60, 70), ("OM", 74, 100), ("O", 104, 114)]),
    "entiers": v.mots_de_la_ligne("cette collection", [("cette", 0, 50), ("collection", 60, 160)]),
    "autre_texte": v.mots_de_la_ligne("AB CD", [("AB", 0, 10), ("XY", 20, 30)]),
    "du_bord": v.jusqu_au_bord([("EKO", 20, 209), ("MIZUNO", 259, 608)], 2, 627, 1080),
    "au_bord_droit": v.jusqu_au_bord([("HIDE", 800, 1040)], 780, 1080, 1080),
    "loin_du_bord": v.jusqu_au_bord([("EKO", 220, 409)], 200, 420, 1080),
    "trop_loin": v.jusqu_au_bord([("EKO", 100, 289)], 0, 300, 1080),
}))`, ICI], {encoding: 'utf8'}) : null;
if (!mp || (mp.status !== 0 && /No module named/.test(mp.stderr))) console.log('  · (non essayé ici : il faut le Python de Dérush, avec numpy)');
else {
  let m = {};
  try { m = JSON.parse(mp.stdout); } catch { /* pas du JSON */ }
  const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  essai('les morceaux d’un même mot sont recollés (« W » + « OW » → « WOW »)', egal(m.recolles, [['WOW', 0, 40], ['MOMO', 60, 114]]), `${JSON.stringify(m.recolles)} ${mp.stderr.slice(-200)}`);
  essai('des mots entiers ne changent pas', egal(m.entiers, [['cette', 0, 50], ['collection', 60, 160]]), JSON.stringify(m.entiers));
  essai('des morceaux qui ne suivent pas le texte sont rendus tels quels', egal(m.autre_texte, [['AB', 0, 10], ['XY', 20, 30]]), JSON.stringify(m.autre_texte));
  essai('une ligne qui touche le bord gauche : son premier mot part du bord', egal(m.du_bord, [['EKO', 2, 209], ['MIZUNO', 259, 608]]), JSON.stringify(m.du_bord));
  essai('… et son dernier mot va jusqu’au bord droit', egal(m.au_bord_droit, [['HIDE', 800, 1080]]), JSON.stringify(m.au_bord_droit));
  essai('loin du bord, ou à plus d’une lettre du bord, rien ne bouge', egal(m.loin_du_bord, [['EKO', 220, 409]]) && egal(m.trop_loin, [['EKO', 100, 289]]), `${JSON.stringify(m.loin_du_bord)} ${JSON.stringify(m.trop_loin)}`);
}
console.log('Le second regard : toute la vidéo sur une planche');
const courte = path.join(tmp, 'courte.mp4');
const longue = path.join(tmp, 'longue.mp4');
execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=108x192:rate=10:duration=5', '-pix_fmt', 'yuv420p', courte]);
execFileSync(FFMPEG, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=192x108:rate=5:duration=100', '-pix_fmt', 'yuv420p', longue]);
const pc = await C.plancheEntiere(courte, path.join(tmp, 'p-courte'));
essai('une vidéo de 5 s : une image par seconde, 5 cases', pc.pas_s === 1 && pc.cases === 5 && fs.statSync(pc.fichier).size > 1000, JSON.stringify(pc));
const pl = await C.plancheEntiere(longue, path.join(tmp, 'p-longue'));
essai('une vidéo de 100 s : une image toutes les 3 s, 48 cases au plus', pl.pas_s === 3 && pl.cases === 34 && fs.existsSync(pl.fichier), JSON.stringify(pl));
console.log('Les couleurs du fichier');
// une vidéo sans étiquette de couleur (ce qu'une IA obtient en encodant elle-même sans les options), la même étiquetée
// BT.709 sans réencoder (la ligne que donne l'avis), et une vidéo dans un autre espace
const nue = path.join(tmp, 'sans-etiquettes.mp4');
const dite = path.join(tmp, 'etiquetee.mp4');
const autre = path.join(tmp, 'autre-espace.mp4');
execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', courte, '-c', 'copy', '-bsf:v', 'h264_metadata=colour_primaries=2:transfer_characteristics=2:matrix_coefficients=2', nue]);
const cn = await C.couleursVideo(nue);
// un nom de fichier avec des espaces et un accent : entre guillemets dans la ligne à lancer
fs.copyFileSync(nue, path.join(tmp, 'mon film à moi.mp4'));
const avecEspace = await C.couleursVideo(path.join(tmp, 'mon film à moi.mp4'));
essai('un fichier qui ne dit pas ses couleurs : à corriger, avec la ligne de FFmpeg qui les pose sans réencoder', cn.ok === false && cn.manque === true && cn.couleurs.join() === 'inconnu,inconnu,inconnu'
  && /h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1/.test(cn.avis) && /-c copy/.test(cn.avis) && /rendre\.mjs/.test(cn.avis)
  && /ffmpeg -i sans-etiquettes\.mp4 /.test(cn.avis) && avecEspace.avis.includes('ffmpeg -i "mon film à moi.mp4" '), JSON.stringify(cn));
// la ligne de l'avis, jouée telle quelle (le nom du fichier et la sortie mis à part)
const ligne = /ffmpeg -i \S+ (.+?) <sortie\.mp4>/.exec(cn.avis)?.[1]?.split(' ') ?? [];
execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', nue, ...ligne, dite]);
const cd = await C.couleursVideo(dite);
const md5 = (f) => execFileSync(FFMPEG, ['-v', 'error', '-i', f, '-map', '0:v', '-f', 'md5', '-']).toString().trim();
essai('cette ligne étiquette le fichier en BT.709 sans changer une image', ligne.length > 4 && cd.ok === true && cd.avis === null && cd.couleurs.join() === 'bt709,bt709,bt709' && md5(nue) === md5(dite), `${JSON.stringify(cd)} ${ligne.join(' ')}`);
execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', courte, '-c', 'copy', '-bsf:v', 'h264_metadata=colour_primaries=9:transfer_characteristics=16:matrix_coefficients=9', autre]);
const ca = await C.couleursVideo(autre);
essai('un autre espace de couleurs (HDR) : à regarder, pas une étiquette à poser ; un fichier illisible : aucun avis',
  ca.ok === false && ca.manque === false && /bt2020/.test(ca.avis) && !/h264_metadata/.test(ca.avis) && (await C.couleursVideo(path.join(tmp, 'nulle-part.mp4'))).avis === null, JSON.stringify(ca));
const cc = spawnSync(process.execPath, [path.join(ICI, 'derush-controle.mjs'), nue, '--sans-rythme', '--sortie', path.join(tmp, 'c-couleurs')], {encoding: 'utf8', env: process.env});
let jcc = null;
try { jcc = JSON.parse(cc.stdout); } catch { /* jugé ci-dessous */ }
const cq = spawnSync(process.execPath, [path.join(ICI, 'derush-controle.mjs'), dite, '--sans-rythme', '--sortie', path.join(tmp, 'c-couleurs-2')], {encoding: 'utf8', env: process.env});
let jcq = null;
try { jcq = JSON.parse(cq.stdout); } catch { /* jugé ci-dessous */ }
essai('derush-controle le dit à l’IA avant la livraison : code 2 et la ligne à lancer ; étiqueté, plus rien',
  cc.status === 2 && jcc?.couleurs?.ok === false && jcc.a_corriger.some((x) => /h264_metadata/.test(x)) && jcq?.couleurs?.ok === true && !jcq.a_corriger.some((x) => /Couleurs/.test(x)),
  `${cc.status} ${cq.status} ${cc.stdout.slice(0, 300)} ${cc.stderr.slice(-200)}`);
const c0 = spawnSync(process.execPath, [path.join(ICI, 'derush-controle.mjs')], {encoding: 'utf8'});
essai('derush-controle sans rien : son mode d’emploi (accroche, voix, rythme compris), code 0', c0.status === 0 && /Usage/.test(c0.stdout) && /accroche/i.test(c0.stdout) && /rythme/i.test(c0.stdout));
const c1 = spawnSync(process.execPath, [path.join(ICI, 'derush-controle.mjs'), path.join(tmp, 'nulle-part.mp4')], {encoding: 'utf8'});
essai('derush-controle avec une vidéo absente : une erreur claire, code 1', c1.status === 1 && /introuvable/i.test(c1.stdout));

fs.rmSync(tmp, {recursive: true, force: true});
console.log(`\n${ok} essais réussis sur ${ok + ko}.`);
process.exit(ko ? 1 : 0);
