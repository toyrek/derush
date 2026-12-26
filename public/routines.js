// Dérush — les routines des agents, dans Connexions (lib/routines.mjs). Une routine, c'est ce qu'un agent IA refait
// régulièrement avec les rushes de la personne (« une vidéo par jour »). Cette feuille montre ce qui est enregistré sur
// l'ordinateur, recopie la tâche à donner à un agent et retire une routine. Elle n'en crée et n'en lance aucune : c'est
// l'agent qui appelle, à l'heure de sa propre tâche planifiée. Tout ce qui s'affiche est échappé, même un nombre :
// le nom, la consigne et le sujet d'une routine sont écrits par un agent.
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const jourDit = (cle) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(cle ?? ''); return m ? `${Number(m[3])} ${MOIS[Number(m[2]) - 1] ?? ''} ${m[1]}` : ''; };
const jourDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** « depuis 14:05 » le jour même, « depuis le 24 déc. 2026 » ensuite. */
function depuisDit(iso, maintenant = new Date()) {
  const d = new Date(typeof iso === 'string' ? iso : NaN);
  if (!Number.isFinite(d.getTime())) return '';
  return jourDe(d) === jourDe(maintenant) ? ` depuis ${d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}` : ` depuis le ${jourDit(jourDe(d))}`;
}
const pluriel = (n, mot, accord = '') => `${n} ${mot}${n > 1 ? 's' : ''}${accord ? ` ${accord}${n > 1 ? 's' : ''}` : ''}`;

/** Ce qu'on peut dire à un agent qui n'a encore aucune routine : la personne y colle le lien de son dossier de rushes. */
export const DEMANDE_ROUTINE = 'Crée une routine dans Dérush avec ce dossier de rushes : [colle ici le lien de ton dossier Google Drive]. '
  + 'Chaque vidéo : 45 secondes, verticale, une seule idée. Programme-la tous les jours à 18 h. À la fin de chaque passage, donne-moi le message de Dérush.';

function sourceDite(s = {}) {
  if (s.type === 'drive') return `Google Drive${s.nom ? `, dossier « ${s.nom} »` : ''}`;
  if (s.type === 'projet') return 'les rushes d’un projet de Dérush';
  return s.nom ? `le dossier « ${s.nom} » de cet ordinateur` : 'un dossier de cet ordinateur qui n’est plus autorisé';
}

/** Les routines enregistrées, une ligne chacune ; sans routine, par où commencer. */
export function panneauRoutines(p, esc) {
  const routines = Array.isArray(p.routines) ? p.routines : [];
  if (!routines.length) {
    return `<div class="regie-liste"><div class="regie-ligne"><div><strong>Aucune routine pour l’instant</strong><small>${esc('Demande à ton agent d’en créer une : il choisit avec toi les rushes et la consigne, puis il revient à l’heure que tu lui donnes.')}</small></div>
      <div class="regie-actions"><button class="btn petit" data-routines="demande" title="${esc('Un exemple de demande, à coller à ton agent avec le lien de ton dossier')}">Copier une demande</button></div></div></div>`;
  }
  const ligne = (r) => {
    const n = Number(r.videos_faites) || 0;
    const faits = [`Rushes : ${sourceDite(r.source)}`, r.rythme, n ? pluriel(n, 'vidéo', 'faite') : null, r.note_moyenne != null ? `note moyenne ${r.note_moyenne}/100` : null].filter(Boolean).join(' · ');
    const suite = r.en_route ? `Un montage est en route${depuisDit(r.en_route.depuis)}.`
      : r.derniere ? `Dernière vidéo le ${jourDit(r.derniere.jour)}${r.derniere.sujet ? ` : ${r.derniere.sujet}` : ''}${r.derniere.note_sur_100 != null ? ` (${r.derniere.note_sur_100}/100)` : ''}`
        : 'Aucune vidéo pour l’instant.';
    const avant = r.en_route ? 'Le montage en route continue, et sa vidéo reste dans son projet. ' : 'Tes projets et tes vidéos restent dans la bibliothèque. ';
    return `<div class="regie-ligne" data-ligne-routine="${esc(r.routine)}"><div><strong${r.en_route ? ' class="regie-allumee"' : ''}>${esc(r.nom)}</strong><span class="routine-id">${esc(r.routine)}</span>
      <small>${esc(faits)}</small><small>${esc(suite)}</small>${r.consigne ? `<small class="routine-consigne">${esc(`« ${r.consigne} »`)}</small>` : ''}</div>
      <div class="regie-actions"><button class="btn petit" data-routines="copier" data-routine="${esc(r.routine)}" title="${esc('Le texte à mettre dans la tâche planifiée de ton agent')}">Copier la tâche</button>
        <details class="regie-oublier"><summary>Retirer…</summary><p>${esc(`${avant}Pense à supprimer la tâche planifiée de ton agent.`)}</p><button class="btn petit" data-routines="retirer" data-routine="${esc(r.routine)}" aria-label="${esc(`Retirer la routine ${r.nom}`)}">Retirer la routine</button></details></div></div>`;
  };
  return `<div class="regie-liste">${routines.map(ligne).join('')}</div>`;
}

/**
 * Suit les routines tant que Connexions est ouverte (un agent en crée, en lance ou en ferme une pendant que la personne
 * regarde), et joue les trois boutons. `lire` rend l'état de la porte gardé par la feuille, `copier` le presse-papiers.
 */
export function suivreRoutines({f, lire, api, esc, note, copier, ouverte, pas = 8000}) {
  let lecture = 0;
  function poser(routines) {
    const el = f.querySelector('[data-panneau-routines]');
    if (!el) return;
    lire().routines = routines;
    const suite = panneauRoutines(lire(), esc);
    if (suite === el.dataset.dernier) return;
    el.innerHTML = suite;
    el.dataset.dernier = suite;
  }
  async function actualiser() {
    const n = ++lecture;
    const r = await api('GET', '/api/porte/routines');
    const el = f.querySelector('[data-panneau-routines]');
    // une réponse dépassée, une feuille fermée, ou une confirmation ouverte sous le curseur : on ne redessine pas
    if (n !== lecture || !f.isConnected || !ouverte() || !el || el.querySelector('details[open]')) return;
    const ici = el.contains(document.activeElement) ? document.activeElement?.dataset : null;
    poser(r.routines);
    if (ici) [...el.querySelectorAll('button')].find((x) => x.dataset.routines === ici.routines && x.dataset.routine === ici.routine)?.focus({preventScroll: true});
  }
  async function revoir() {
    if (!f.isConnected || !ouverte()) return;
    if (!document.hidden) await actualiser().catch(() => {});
    if (f.isConnected && ouverte()) setTimeout(revoir, pas);
  }
  setTimeout(revoir, pas);
  f.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-routines]');
    if (!b || b.disabled) return;
    const action = b.dataset.routines;
    b.disabled = true;
    try {
      if (action === 'demande') {
        await copier(DEMANDE_ROUTINE);
        note('Demande copiée : colle-la à ton agent, avec le lien de ton dossier de rushes.');
      } else if (action === 'copier') {
        const r = (lire().routines ?? []).find((x) => x.routine === b.dataset.routine);
        if (!r?.tache) throw new Error('Cette routine n’est plus dans la liste.');
        await copier(r.tache);
        note('Tâche copiée : colle-la dans la tâche planifiée de ton agent.');
      } else if (action === 'retirer') {
        ++lecture; // une lecture partie avant le retrait ne remet pas la routine à l'écran
        const r = await api('POST', '/api/porte/routines/retirer', {routine: b.dataset.routine});
        poser(r.routines);
        note('Routine retirée. Pense à supprimer la tâche planifiée de ton agent.');
      }
    } catch (err) {
      note(err.message, true);
      // la liste a peut-être changé sous nos yeux (un agent l'a retirée) : on la relit
      b.closest('details')?.removeAttribute('open');
      await actualiser().catch(() => {});
    } finally { b.disabled = false; }
  });
}
