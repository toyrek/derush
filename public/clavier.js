// Dérush — les raccourcis à l'écran, avec les touches du clavier de la personne.
//
// Partout dans l'interface, les raccourcis sont écrits avec les signes du Mac : ⌘Z, ⇧⌘Z, ⌥⌘0, ⌘↵, ⌫. Sur un PC, ces
// signes ne sont sur aucune touche (c'est Ctrl qui marche) : ce module les redit avec les touches du clavier
// (Ctrl+Z, Ctrl+Maj+Z, Ctrl+Alt+0, Ctrl+Entrée, Suppr), dans les textes, les bulles d'aide et les champs, au fur et
// à mesure qu'ils s'affichent. Sur un Mac, il ne fait rien. Aucun raccourci ne change : seulement la façon de le dire.

const SIGNES = /[⌘⌥⇧↵⌫]/;
const ATTRIBUTS = ['title', 'placeholder', 'aria-label'];

/** Vrai sur un Mac (un iPad se présente comme tel) : ses touches portent déjà ces signes. */
export const surMac = () => /mac|iphone|ipad/i.test(globalThis.navigator?.userAgentData?.platform ?? globalThis.navigator?.platform ?? '');

/**
 * Redit un texte avec les touches d'un PC : « ⇧⌘Z » → « Ctrl+Maj+Z », « ⌘↵ » → « Ctrl+Entrée », « ⌘-clic » →
 * « Ctrl-clic », « ⌘ » seul → « Ctrl », « ⌫ » → « Suppr ». Un texte sans signe du Mac revient tel quel.
 */
export function clavier(texte) {
  const t = String(texte);
  if (!SIGNES.test(t)) return t;
  return t
    // les touches tenues, dans l'ordre d'un PC ; un « + » les relie à la touche qui suit, s'il y en a une
    .replace(/[⌘⌥⇧]+(?=(.?))/gu, (tenues, suite) => {
      const noms = [tenues.includes('⌘') && 'Ctrl', tenues.includes('⌥') && 'Alt', tenues.includes('⇧') && 'Maj'].filter(Boolean).join('+');
      return /[\p{L}\p{N}↵⌫]/u.test(suite) ? `${noms}+` : noms;
    })
    .replaceAll('↵', 'Entrée')
    .replaceAll('⌫', 'Suppr');
}

/** Le texte tel que la personne le lira ici : inchangé sur un Mac, redit avec les touches d'un PC ailleurs. */
export const dire = (texte) => (surMac() ? String(texte) : clavier(texte));

function redire(noeud) {
  if (noeud.nodeType === 3) {
    // ce que la personne écrit lui appartient : ni le texte d'un champ, ni celui d'une zone modifiable
    const parent = noeud.parentElement;
    if (parent && (parent.tagName === 'TEXTAREA' || parent.isContentEditable)) return;
    if (SIGNES.test(noeud.nodeValue)) noeud.nodeValue = clavier(noeud.nodeValue);
    return;
  }
  if (noeud.nodeType !== 1) return;
  for (const a of ATTRIBUTS) {
    const v = noeud.getAttribute(a);
    if (v && SIGNES.test(v)) noeud.setAttribute(a, clavier(v));
  }
}

function redireTout(racine) {
  redire(racine);
  if (racine.nodeType !== 1) return;
  const marche = racine.ownerDocument.createTreeWalker(racine, 5); // 5 : les éléments et les textes
  for (let n = marche.nextNode(); n; n = marche.nextNode()) redire(n);
}

/**
 * Sur un PC, redit les raccourcis de toute la page, puis de tout ce qui s'y affichera. Rend le veilleur (pour
 * l'arrêter : `deconnecter()`), ou null sur un Mac. Ce qu'on tape dans un champ n'est jamais touché.
 */
export function suivreLeClavier(racine = document.documentElement) {
  if (surMac()) return null;
  redireTout(racine);
  const veilleur = new MutationObserver((changements) => {
    for (const c of changements) {
      if (c.type === 'childList') for (const n of c.addedNodes) redireTout(n);
      else redire(c.target);
    }
  });
  veilleur.observe(racine, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTS});
  return {deconnecter: () => veilleur.disconnect()};
}

if (globalThis.document) suivreLeClavier();
