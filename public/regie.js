// Dérush à distance. Cette feuille du PC ne reçoit jamais les billets des invités.
const ETATS = {
  reliee: 'PC connecté', travail: 'Commande en cours', connexion: 'Connexion en cours…',
  reconnexion: 'Reconnexion en cours…', arretee: 'Connexion coupée', inaccessible: 'Connexion à vérifier',
};
export function panneauRegie(p, esc) {
  const b = p.passerelle ?? {}, a = p.projection ?? {};
  const ligne = (titre, aide, actions, voyant = '') =>
    `<div class="regie-ligne"><div><strong class="${voyant}">${esc(titre)}</strong><small>${esc(aide)}</small></div><div class="regie-actions">${actions}</div></div>`;
  const bouton = (cle, titre, plus = '') =>
    `<button class="btn petit" data-regie="${cle}" ${plus}>${titre}</button>`;
  const fin = a.actif ? new Date(a.fin).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}) : '';
  const lien = a.actif ? ligne(a.titre || 'Montage en direct',
    [a.etape === 'ouverture' ? 'Ouverture…' : (a.en_ligne ? 'En cours de lecture' : 'Lien ouvert'),
      a.retouches ? 'Retouches par code' : 'Lecture seule', 'Ferme à ' + fin].join(' · '),
    bouton('fermer', 'Fermer le lien'), 'regie-allumee') : '';
  const appareil = !b.installee ? '' : ligne('ChatGPT · ' + (p.fermee ? 'Porte fermée' : ETATS[b.etat] || 'Hors ligne'),
    b.etat === 'inaccessible' ? 'Reconnecte l’application privée depuis ce compte de l’ordinateur.' :
      'Tes commandes passent par ton site privé. Laisse Dérush ouvert sur ce PC.',
    `<button class="btn lien petit" data-lien="${esc(b.site)}">Voir le site</button>` +
    (b.active ? bouton('couper', 'Déconnecter') : bouton('relier', 'Reconnecter', p.fermee ? 'disabled' : '')) +
    (!b.active ? `<details class="regie-oublier"><summary>Oublier…</summary><p>Tu devras refaire la liaison sur cet ordinateur.</p>${bouton('oublier', 'Oublier la connexion')}</details>` : ''),
    ['reliee','travail'].includes(b.etat) && !p.fermee ? 'regie-allumee' : '');
  const dossiers = (p.dossiers ?? []).map(x => ligne(x.nom + (x.disponible ? '' : ' · Indisponible'), x.dossier,
    bouton('retirer', 'Retirer', `data-source="${esc(x.source)}" aria-label="Retirer ${esc(x.nom)}"`))).join('');
  return `<div class="regie-liste">${lien}${appareil}${ligne('Rushes de cet ordinateur',
    'Tes IA peuvent choisir les rushes des projets Dérush et des dossiers autorisés, sous-dossiers compris. Retirer un dossier conserve tes montages.',
    bouton('ajouter', 'Ajouter un dossier'))}${dossiers}</div>`;
}
export function suivreRegie({f, lire, api, esc, note, choisir, retour, ouverte}) {
  let lecture = 0;
  async function actualiser() {
    const n = ++lecture;
    const r = await api('GET', '/api/porte/direct');
    const el = f.querySelector('[data-panneau-regie]');
    if (n !== lecture || !f.isConnected || !ouverte() || !el) return;
    const p = lire();
    Object.assign(p, r);
    const suite = panneauRegie(p, esc);
    if (suite === el.dataset.dernier) return;
    if (el.querySelector('details[open]')) return;
    const ici = el.contains(document.activeElement) ? document.activeElement?.dataset : null;
    el.innerHTML = suite;
    el.dataset.dernier = suite;
    if (ici) [...el.querySelectorAll('button')].find(x => x.dataset.regie === ici.regie && x.dataset.source === ici.source)?.focus({preventScroll:true});
  }
  async function revoir() {
    if (!f.isConnected || !ouverte()) return;
    if (!document.hidden) await actualiser().catch(() => {});
    if (f.isConnected && ouverte()) setTimeout(revoir, 4000);
  }
  setTimeout(revoir, 4000);
  f.addEventListener('click', async e => {
    const b = e.target.closest('[data-regie]');
    if (!b || b.disabled) return;
    const action = b.dataset.regie;
    b.disabled = true;
    try {
      if (action === 'ajouter') {
        return await choisir(async dossier => {
          try {
            if (dossier) {
              await api('POST', '/api/porte/dossiers', {ajouter:dossier});
              note('Ce dossier est disponible pour les montages.');
            }
          } catch (e) { note(e.message, true); }
          await retour();
          document.querySelector('[data-panneau-regie]')?.scrollIntoView({block:'center'});
        });
      }
      if (action === 'fermer') await api('POST', '/api/porte/direct/fermer', {});
      else if (action === 'retirer') await api('POST', '/api/porte/dossiers', {retirer:b.dataset.source});
      else await api('POST', '/api/porte/passerelle', {action});
      b.closest('details')?.removeAttribute('open');
      await actualiser();
      note(({fermer:'Lien fermé.', retirer:'Dossier retiré.', couper:'Connexion coupée.', relier:'Connexion demandée.', oublier:'Connexion oubliée.'})[action]);
    } catch (e) { note(e.message, true); }
    finally { b.disabled = false; }
  });
}
