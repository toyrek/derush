// Les adresses de présentation et d’inscription restent séparées de la connexion et de l’installation.
const offres = {
  claude: ['Voir les offres Claude', 'https://claude.com/pricing'],
  codex: ['Voir les offres ChatGPT', 'https://chatgpt.com/pricing/'],
  gemini: ['Découvrir Antigravity', 'https://antigravity.google/pricing/'],
};
const applications = {
  claude: ['Télécharger Claude', 'https://claude.com/download'],
  codex: ['Télécharger ChatGPT', 'https://developers.openai.com/codex/app'],
  'claude-code': ['Installer Claude Code', 'https://code.claude.com/docs/en/setup'],
};
const sites = {
  higgsfield: {nom: 'Higgsfield', lien: 'https://higgsfield.ai/', mention: 'YABAÏ peut recevoir une commission sur les abonnements éligibles des nouveaux clients. Les dépenses API et les packs de crédits sont exclus.'},
  elevenlabs: {nom: 'ElevenLabs', lien: 'https://elevenlabs.io/fr', mention: 'YABAÏ, affiliée indépendante d’ElevenLabs, peut recevoir une commission sur un abonnement payant.'},
  treg: {nom: 'Treg', lien: 'https://treg.to', mention: 'Dub enregistre les clics sur le lien Treg de YABAÏ. L’association peut recevoir une commission de 20 % sur les recharges éligibles de ta première équipe pendant les six mois qui suivent son premier paiement.'},
};
const bouton = ([libelle, url]) => `<button type="button" class="btn lien petit service-lien" data-lien="${url}">${libelle} <span aria-hidden="true">↗</span></button>`;
export const renseignements = (id) => bouton(offres[id]);
export const telechargement = (id) => bouton(applications[id]);

/** Rien à charger ni à ouvrir avant un clic. Le lien direct reste disponible au même endroit. */
export function inscription(id, etat, liens, esc) {
  if (etat?.ok || etat?.attente || etat?.a_reconnecter || etat?.erreur || etat?.pret || etat?.jeton || etat?.connecteur?.etat === 'connecte') return '';
  if (!Object.hasOwn(sites, id)) return '';
  const site = sites[id];
  const lien = liens && Object.hasOwn(liens, id) && liens[id];
  if (typeof lien !== 'string' || !lien) return bouton([`Créer un compte ${site.nom}`, site.lien]);
  return `<div class="service-inscription" role="group" aria-label="Inscription à ${site.nom}">
    <div><strong>Publicité · Lien affilié</strong> ${site.mention} Ces commissions financent les projets des jeunes.</div>
    <div class="service-choix">
      <button type="button" class="btn petit" data-lien="${esc(lien)}" aria-label="Créer un compte ${site.nom} via le lien affilié de YABAÏ">Créer un compte via YABAÏ <span aria-hidden="true">↗</span></button>
      ${bouton(['Continuer sans affiliation', site.lien])}
    </div>
  </div>`;
}
