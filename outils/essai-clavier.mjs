#!/usr/bin/env node
// Dérush — les essais des raccourcis dits avec les touches du clavier de la personne (public/clavier.js) : sur un PC,
// « ⌘Z » se lit « Ctrl+Z » dans les textes, les bulles d'aide et les champs, au premier affichage comme pour tout ce
// qui s'affiche ensuite ; ce que la personne écrit n'est jamais touché ; sur un Mac, rien ne change. Sans navigateur :
// une toute petite page de théâtre (des éléments, des textes, un veilleur qu'on réveille à la main).
//   node outils/essai-clavier.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-clavier.mjs'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const {clavier, dire, surMac, suivreLeClavier} = await import(pathToFileURL(path.join(D, 'public', 'clavier.js')).href);

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond === true) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail || cond ? ` — ${JSON.stringify(detail || cond).slice(0, 400)}` : ''}`); } };
const pareil = (a, b) => (a === b ? true : {recu: a, attendu: b});

// ——— la page de théâtre ———
const texte = (valeur) => ({nodeType: 3, nodeValue: valeur, parentElement: null});
function element(tagName, attributs = {}, enfants = [], extra = {}) {
  const e = {nodeType: 1, tagName, enfants, isContentEditable: false, ...extra,
    getAttribute: (a) => attributs[a] ?? null,
    setAttribute: (a, v) => { attributs[a] = v; },
    attributs};
  for (const x of enfants) x.parentElement = e;
  return e;
}
const tousLesNoeuds = (racine) => racine.nodeType === 1 ? racine.enfants.flatMap((x) => [x, ...tousLesNoeuds(x)]) : [];
const DOCUMENT = {createTreeWalker: (racine) => { const suite = tousLesNoeuds(racine); let i = 0; return {nextNode: () => suite[i++] ?? null}; }};
const poser = (racine) => { racine.ownerDocument = DOCUMENT; for (const n of tousLesNoeuds(racine)) n.ownerDocument = DOCUMENT; return racine; };
let reveil = null;      // la fonction du veilleur en place
let surveille = null;   // ce qu'on lui a demandé de surveiller
let arrete = 0;
globalThis.MutationObserver = class { constructor(f) { reveil = f; } observe(racine, options) { surveille = options; } disconnect() { arrete++; } };
const surUn = (plateforme, f) => {
  const avant = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {value: plateforme, configurable: true});
  try { return f(); } finally { if (avant) Object.defineProperty(globalThis, 'navigator', avant); else delete globalThis.navigator; }
};
const PC = {platform: 'Win32'};
const MAC = {platform: 'MacIntel'};

console.log('Dire un raccourci avec les touches d’un PC');
essai('« ⌘Z » → « Ctrl+Z », « ⌘↵ » → « Ctrl+Entrée », « ⌘K », « ⌘B »', pareil(clavier('Annuler (⌘Z) · envoyer (⌘↵) · ⌘K · S ou ⌘B'), 'Annuler (Ctrl+Z) · envoyer (Ctrl+Entrée) · Ctrl+K · S ou Ctrl+B'));
essai('plusieurs touches tenues, dans l’ordre d’un PC : « ⇧⌘Z » → « Ctrl+Maj+Z », « ⌥⌘0 » → « Ctrl+Alt+0 »', pareil(clavier('⌘Z · ⇧⌘Z ; ⌥⌘0'), 'Ctrl+Z · Ctrl+Maj+Z ; Ctrl+Alt+0'));
essai('une touche tenue seule garde sa phrase : « ⌘-clic », « ⇧ ou ⌘ + clic », « ⌘ pour s’en passer », « (⌘ + molette aussi) »',
  pareil(clavier('⌘-clic, ⇧ ou ⌘ + clic ; ⌘ pour s’en passer (⌘ + molette aussi), ⌘'), 'Ctrl-clic, Maj ou Ctrl + clic ; Ctrl pour s’en passer (Ctrl + molette aussi), Ctrl'));
essai('« ⌫ » → « Suppr », seule ou avec une touche tenue', pareil(clavier('appuie sur ⌫ : ils sortent. ⌘⌫ aussi'), 'appuie sur Suppr : ils sortent. Ctrl+Suppr aussi'));
essai('une suite de raccourcis : « ⌘C · ⌘X · ⌘V · ⌘D »', pareil(clavier('⌘C · ⌘X · ⌘V · ⌘D'), 'Ctrl+C · Ctrl+X · Ctrl+V · Ctrl+D'));
essai('un texte sans signe du Mac revient tel quel (accents, flèches, « Ctrl » déjà écrit)', pareil(clavier('Déjà réglé → Ctrl+Z, à −14 LUFS'), 'Déjà réglé → Ctrl+Z, à −14 LUFS'));
essai('ce qui n’est pas un texte est rendu en texte, sans erreur', clavier(12) === '12' && clavier('') === '');

console.log('\nReconnaître le clavier');
essai('un Mac, un iPad : leurs touches portent déjà ces signes', surUn(MAC, surMac) === true && surUn({platform: 'iPad'}, surMac) === true && surUn({userAgentData: {platform: 'macOS'}, platform: 'x'}, surMac) === true);
essai('Windows, Linux, une plateforme inconnue : un PC', surUn(PC, surMac) === false && surUn({platform: 'Linux x86_64'}, surMac) === false && surUn({userAgentData: {platform: 'Windows'}}, surMac) === false && surUn({}, surMac) === false);
essai('« dire » : le texte tel qu’il sera lu ici (inchangé sur un Mac, redit sur un PC), pour comparer deux messages', surUn(MAC, () => dire('⌘Z pour annuler')) === '⌘Z pour annuler' && surUn(PC, () => dire('⌘Z pour annuler')) === 'Ctrl+Z pour annuler' && surUn(PC, () => dire(dire('⌘Z'))) === 'Ctrl+Z');

console.log('\nToute la page, puis ce qui s’affiche ensuite');
{
  const champ = element('TEXTAREA', {placeholder: 'Envoie avec ⌘↵'}, [texte('mon brouillon avec ⌘ et ↵')]);
  const libre = element('DIV', {}, [texte('note libre ⌫')], {isContentEditable: true});
  const bouton = element('BUTTON', {title: 'Annuler (⌘Z)', 'aria-label': 'Rétablir (⇧⌘Z)', 'data-a': 'annuler ⌘Z'}, [texte('Annuler')]);
  const aide = element('P', {}, [texte('⌘Z annule. '), element('KBD', {}, [texte('⌫')])]);
  const page = poser(element('BODY', {}, [bouton, aide, champ, libre]));
  reveil = null;
  const suivi = surUn(PC, () => suivreLeClavier(page));
  essai('au premier affichage : les textes et les bulles d’aide sont redits', bouton.attributs.title === 'Annuler (Ctrl+Z)' && bouton.attributs['aria-label'] === 'Rétablir (Ctrl+Maj+Z)' && aide.enfants[0].nodeValue === 'Ctrl+Z annule. ' && aide.enfants[1].enfants[0].nodeValue === 'Suppr',
    {bouton: bouton.attributs, aide: aide.enfants[0].nodeValue});
  essai('… le texte indicatif d’un champ aussi, mais jamais ce que la personne y a écrit', champ.attributs.placeholder === 'Envoie avec Ctrl+Entrée' && champ.enfants[0].nodeValue === 'mon brouillon avec ⌘ et ↵' && libre.enfants[0].nodeValue === 'note libre ⌫');
  essai('… ni un attribut qui sert au programme', bouton.attributs['data-a'] === 'annuler ⌘Z');
  essai('le veilleur regarde les ajouts, les textes et ces trois attributs seulement', !!reveil && surveille.subtree && surveille.childList && surveille.characterData && surveille.attributes && surveille.attributeFilter.join() === 'title,placeholder,aria-label', surveille);
  const arrive = poser(element('DIV', {title: 'Couper (S ou ⌘B)'}, [texte('3 éléments supprimés (⌘Z pour annuler).')]));
  reveil([{type: 'childList', addedNodes: [arrive]}]);
  essai('un message qui arrive plus tard est redit lui aussi', arrive.attributs.title === 'Couper (S ou Ctrl+B)' && arrive.enfants[0].nodeValue === '3 éléments supprimés (Ctrl+Z pour annuler).');
  bouton.attributs.title = 'Envoyer à Claude (⌘↵)';
  aide.enfants[0].nodeValue = '⇧⌘Z rétablit.';
  reveil([{type: 'attributes', target: bouton}, {type: 'characterData', target: aide.enfants[0]}]);
  essai('une bulle d’aide ou un texte qui change est redit', bouton.attributs.title === 'Envoyer à Claude (Ctrl+Entrée)' && aide.enfants[0].nodeValue === 'Ctrl+Maj+Z rétablit.');
  suivi.deconnecter();
  essai('le suivi s’arrête sur demande', arrete === 1);
}
{
  const bouton = element('BUTTON', {title: 'Annuler (⌘Z)'}, [texte('⌘Z')]);
  const page = poser(element('BODY', {}, [bouton]));
  reveil = null;
  const suivi = surUn(MAC, () => suivreLeClavier(page));
  essai('sur un Mac : rien n’est changé, aucun veilleur', suivi === null && reveil === null && bouton.attributs.title === 'Annuler (⌘Z)' && bouton.enfants[0].nodeValue === '⌘Z');
}

console.log('\nLa page de Dérush');
{
  const html = fs.readFileSync(path.join(D, 'public', 'index.html'), 'utf8');
  essai('index.html charge clavier.js avant l’application', html.includes('<script type="module" src="/clavier.js"></script>') && html.indexOf('/clavier.js') < html.indexOf('src="/app.js"'));
  essai('le module ne change aucun raccourci : il n’écoute aucune touche', !/addEventListener|keydown|keyup/.test(fs.readFileSync(path.join(D, 'public', 'clavier.js'), 'utf8')));
}

console.log(`\n${ok} essais réussis sur ${ok + ko}`);
process.exit(ko ? 1 : 0);
