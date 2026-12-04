// Dérush — « À distance » : la télécommande du téléphone hors de la maison (4G, 5G, un autre Wi-Fi). Une porte du
// téléphone temporaire (lib/telephone.mjs), réservée à cet ordinateur, et un relais HTTPS qui lui donne une adresse
// publique (lib/tunnel-voix.mjs). Le jumelage, les appareils et leurs droits vivent en mémoire : tout s'oublie quand
// l'accès se ferme. L'adresse change à chaque ouverture (le relais la tire au hasard) : un téléphone se relie de nouveau.
import {creerTelephone} from './telephone.mjs';
import {ouvrirTunnelTelephone} from './tunnel-voix.mjs';
import {garderEveille} from './plateforme.mjs';

/**
 * `source` : ce que le téléphone voit et fait (sourceDerush, lib/telephone.mjs). `tunnel(origine, signal, surEtape)`
 * ouvre le relais (les essais donnent le leur). Rend {etat, agir, fermer, resume}.
 */
export function creerTelephoneDistant({source, tunnel = ouvrirTunnelTelephone, maintenant, eveil} = {}) {
  let session = null; // {porte, controle, relais, url, etape} : l'accès ouvert, ou en train de s'ouvrir
  let erreur = null; // pourquoi le dernier accès s'est fermé tout seul

  /**
   * Ce que la fenêtre de l'ordinateur affiche. `phase` : ferme, ouverture, ouvert ou erreur ; pendant l'ouverture,
   * `etape` dit où elle en est : porte, installation (premier téléchargement du relais), connexion, adresse.
   */
  function etat() {
    const s = session;
    return {
      ...(s?.porte.etat() ?? {appareils: [], demandes: [], en_ligne: 0, ecrire: false, jumelage: null}),
      distant: true, ecoute: !!s?.url, phase: s ? (s.url ? 'ouvert' : 'ouverture') : erreur ? 'erreur' : 'ferme',
      etape: s && !s.url ? s.etape : null, adresse: s?.url ?? null, erreur,
    };
  }

  async function fermer(s = session) {
    if (!s || session !== s) return;
    session = null;
    s.controle.abort();
    s.relais?.arreter();
    await s.porte.fermer();
  }

  function ouvrir(avecChat = false) {
    if (session) return etat();
    erreur = null;
    const s = {url: null, controle: new AbortController(), relais: null, etape: 'porte'};
    s.porte = creerTelephone({source, fichier: null, hote: '127.0.0.1', port: 0, origineDistante: () => (session === s ? s.url : null), maintenant, eveil});
    session = s;
    s.porte.regler({ecrire: avecChat === true});
    (async () => {
      await s.porte.allumer();
      if (session !== s) { await s.porte.fermer(); return; }
      if (!s.porte.port) throw new Error('Dérush ne peut pas ouvrir la porte de l’accès à distance sur ce PC.');
      const relais = await tunnel(`http://127.0.0.1:${s.porte.port}`, s.controle.signal, (etape) => { s.etape = etape; });
      if (session !== s) { relais.arreter(); return; }
      s.relais = relais;
      if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(relais.url)) throw new Error('Le relais a donné une adresse inattendue : l’accès reste fermé.');
      s.url = relais.url;
      // tant que l'accès est ouvert, l'ordinateur ne s'endort pas : personne n'est là pour le réveiller
      if (relais.pid) garderEveille(relais.pid);
      relais.fermeture.then(() => {
        if (session !== s) return;
        erreur = 'L’accès à distance s’est fermé tout seul (connexion Internet coupée, ou ordinateur mis en veille). Rouvre-le : le lien aura changé, et ton téléphone devra être relié de nouveau.';
        return fermer(s);
      }).catch(() => {});
      await s.porte.ouvrirJumelage();
    })().catch(async (e) => {
      if (session !== s) return;
      // un message du relais est déjà dit en clair ; tout autre (une erreur du système, en anglais) ne s'affiche pas tel quel
      erreur = e?.relais || /[éèàùâêîôûç’]/.test(e?.message ?? '') ? e.message : 'L’accès à distance n’a pas pu s’ouvrir. Vérifie la connexion Internet de ce PC, puis réessaie.';
      await fermer(s);
    });
    return etat();
  }

  async function agir(action, corps = {}) {
    if (action === 'allumer') return ouvrir(corps.ecrire);
    if (action === 'eteindre') { erreur = null; await fermer(); return etat(); }
    const s = session;
    if (!s?.url) throw new Error('Ouvre d’abord l’accès à distance.');
    switch (action) {
      case 'jumelage': await s.porte.ouvrirJumelage(); break;
      case 'fermer': s.porte.fermerJumelage(); break;
      case 'repondre': s.porte.repondre(corps.demande, corps.accepter === true); break;
      case 'retirer': s.porte.retirer(corps.id); break;
      case 'regler': s.porte.regler({ecrire: corps.ecrire}); break;
      default: throw new Error('Action inconnue pour l’accès à distance.');
    }
    return etat();
  }

  /**
   * Le résumé pour la barre du haut et pour le serveur. `recents` : les téléphones reliés à cet accès qui se sont
   * manifestés depuis moins de douze heures. Tant qu'il y en a, Dérush ne s'arrête pas avec sa fenêtre : la personne
   * est loin, et personne ne pourrait relier son téléphone de nouveau à sa place.
   */
  const resume = () => {
    const porte = session?.url ? session.porte.resume() : null;
    return {actif: !!session?.url, en_ligne: porte?.en_ligne ?? 0, recents: porte?.recents ?? 0};
  };

  return {etat, agir, fermer, resume};
}
