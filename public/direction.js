// Préparer une consigne de montage sans appeler l’IA. La personne la relit et l’envoie elle-même.
const intentions = {
  montage: ['Raconter une histoire', 'Monte une histoire à partir de mes rushes. Ouvre sur un moment fort, donne vite le contexte et termine sur une image ou une phrase qui répond au début.'],
  extraits: ['Trouver les extraits forts', 'Tire des extraits autonomes de mes rushes. Garde une idée par clip et assez de contexte pour comprendre chaque phrase. Écarte les doublons.'],
  motion: ['Créer une animation', 'Crée une animation originale. Découpe le sujet en scènes courtes et fais évoluer une même direction graphique du début à la fin.'],
  voix: ['Monter sur la voix off', 'Monte sur ma voix off. Garde son ordre et ses respirations, puis montre ce dont je parle au bon moment. Si la voix manque, signale-le avant de monter.'],
  son: ['Monter sur le rythme', 'Prends le son comme fil conducteur. Repère les changements de rythme et fais varier les plans avec la musique ou la parole.'],
  reprise: ['Affiner mon montage', 'Pars du montage actuel. Préserve sa structure et les passages essentiels. Ressers les longueurs et soigne les raccords.'],
  passage: ['Retoucher ce passage', 'Retouche uniquement le passage indiqué. Préserve le reste du montage, sa durée et sa synchronisation.'],
};
const styles = {
  projet: ['Suivre le brief', ''],
  cinema: ['Cinéma', 'Laisse vivre les plans forts, travaille les raccords de regard et de mouvement et fais entrer les ambiances sonores avant les changements de plan.'],
  reportage: ['Reportage', 'Privilégie les gestes et les sons du lieu. Alterne plans de situation et détails. Préserve le sens exact des témoignages.'],
  rapide: ['Dynamique', 'Entre directement dans le sujet, varie les durées des plans et garde des respirations aux moments importants.'],
  graphique: ['Graphique', 'Compose les titres et les images sur une même grille. Fais entrer les éléments dans un ordre lisible et garde les textes hors des zones masquées.'],
};
const finitions = {
  mouvement: ['Animations', 'Anime les éléments utiles au récit avec des accélérations et des ralentis naturels. Vérifie les raccords et le temps de lecture.'],
  voix: ['Voix et ambiances', 'Rends la parole intelligible, conserve les ambiances et baisse la musique sous les voix.'],
  texte: ['Sous-titres', 'Ajoute des sous-titres fidèles, synchronisés et lisibles, sans recouvrir les visages ni doubler un texte déjà incrusté.'],
  couleur: ['Couleur', 'Harmonise les plans entre eux en protégeant les tons de peau et les hautes lumières.'],
};
export function modeleDuCompte(liste, id) {
  return id ? liste?.find(m => m.id === id) : liste?.[0];
}

// Une demande déléguée ou reprise sur quota peut employer une autre IA que celle des réglages.
export function monteurActif(c) {
  const e = c?.en_cours;
  if (!e?.moteur) return null;
  const fiche = e.modele && modeleDuCompte(c.modeles_ia?.[e.moteur], e.modele);
  const niveau = e.persistant ? 'Persistant' : e.moteur === 'codex' && e.effort
    ? ({low: 'Légère', medium: 'Moyenne', high: 'Haute', xhigh: 'Très haute', max: 'Maximum', ultra: 'Ultra'})[e.effort] ?? e.effort
    : c.qualites?.[e.qualite]?.nom;
  return {moteur: e.moteur, modele: fiche?.nom || e.modele, niveau, ecoute: !!fiche?.entrees?.includes('audio')};
}

export function ecrireDirection({intention, style, duree, repere, finitions: choix, ecoute}) {
  const passage = intention === 'passage';
  return [
    intentions[intention][1],
    passage ? repere : '',
    !passage && duree ? 'Durée visée' + (intention === 'extraits' ? ' par extrait' : '') + ' de ' + duree + ' secondes.' : '',
    styles[style][1],
    ...choix.map(k => finitions[k][1]),
    ecoute ? 'Regarde et écoute le rendu avant de livrer. Vérifie le rythme, le son et les transitions, puis corrige les défauts que tu constates.' : '',
  ].filter(Boolean).join('\n');
}

export function preparerDirection({feuille, fermer, ic, esc, mode, repere, monte, ecoute, modele, format, brouillon, ajouter}) {
  const options = (liste, actif) => Object.entries(liste).map(([k, [nom]]) =>
    `<option value="${k}"${k === actif ? ' selected' : ''}>${esc(nom)}</option>`).join('');
  const possibles = {...intentions};
  if (!monte) delete possibles.reprise;
  if (!repere) delete possibles.passage;
  const f = feuille(`<h3>Préparer ma demande</h3>
    <p class="sous-titre">Choisis une direction, puis complète le texte dans la conversation. Tu gardes la main sur l’envoi.</p>
    <div class="direction-contexte">${ic('film')}<b>${esc(modele)}</b><span>${esc(format)}</span>
      ${ecoute ? `<span>${ic('oreille')}Image et son</span>` : ''}</div>
    <div class="direction-champs">
      <label class="champ"><span>Objectif</span><select name="intention">${options(possibles, monte ? 'reprise' : mode)}</select></label>
      <label class="champ"><span>Durée</span><select name="duree"><option value="">Selon le projet</option>${[15, 30, 45, 60, 90, 120].map(d => `<option value="${d}">${d} s</option>`).join('')}</select></label>
      <label class="champ"><span>Style</span><select name="style">${options(styles, 'projet')}</select></label>
    </div>
    <fieldset class="direction-finitions"><legend>Finitions à demander</legend>
      ${Object.entries(finitions).map(([k, [nom]]) => `<label><input type="checkbox" value="${k}">${esc(nom)}</label>`).join('')}
    </fieldset>
    <div class="direction-lecture"><b>${brouillon ? 'Ajout à ton brouillon' : 'Texte proposé'}</b><p data-proposition aria-live="polite"></p></div>
    <div class="pied"><button class="btn" data-annuler>Annuler</button><button class="btn principal" data-inserer>${ic('crayon')}Ajouter au message</button></div>`);
  f.classList.add('preparer');
  const champ = nom => f.querySelector('[name="' + nom + '"]');
  const texte = f.querySelector('[data-proposition]');
  function actualiser() {
    const intention = champ('intention').value;
    champ('duree').disabled = intention === 'passage';
    texte.textContent = ecrireDirection({
      intention, style: champ('style').value, duree: champ('duree').value, repere, ecoute,
      finitions: [...f.querySelectorAll('input:checked')].map(e => e.value),
    });
  }
  f.addEventListener('change', actualiser);
  actualiser();
  f.querySelector('[data-annuler]').onclick = fermer;
  f.querySelector('[data-inserer]').onclick = () => {
    const ajout = texte.textContent;
    fermer();
    ajouter(ajout);
  };
}
