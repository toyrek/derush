// La porte 5G ne sert que la télécommande. Le jumelage, les appareils et les droits de ce lien vivent en mémoire.
import {creerTelephone} from './telephone.mjs';
import {ouvrirTunnelTelephone} from './tunnel-voix.mjs';
import {garderEveille} from './plateforme.mjs';

export function creerTelephoneDistant({source, tunnel = ouvrirTunnelTelephone, maintenant, eveil} = {}) {
  let session = null;
  let erreur = null;
  function etat() {
    const s = session;
    return {...(s?.porte.etat() ?? {appareils:[],demandes:[],en_ligne:0,ecrire:false,jumelage:null}),
      distant:true, ecoute:!!s?.url, phase:s ? (s.url ? 'ouvert' : 'ouverture') : erreur ? 'erreur' : 'ferme',
      adresse:s?.url ?? null, erreur};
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
    const s = {url:null,controle:new AbortController(),relais:null};
    s.porte = creerTelephone({source,fichier:null,hote:'127.0.0.1',port:0,origineDistante:()=>session === s ? s.url : null,maintenant,eveil});
    session = s;
    s.porte.regler({ecrire:avecChat === true});
    (async () => {
      await s.porte.allumer();
      if (session !== s) { await s.porte.fermer(); return; }
      if (!s.porte.port) throw new Error('Dérush ne peut pas ouvrir la porte 5G sur ce PC.');
      const relais = await tunnel('http://127.0.0.1:'+s.porte.port,s.controle.signal);
      if (session !== s) { relais.arreter(); return; }
      s.relais = relais;
      if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(relais.url)) throw new Error('Adresse HTTPS inattendue.');
      s.url = relais.url;
      if (relais.pid) garderEveille(relais.pid);
      relais.fermeture.then(() => {
        if (session === s) { erreur = 'Le relais 5G s’est arrêté. Tu peux rouvrir l’accès.'; return fermer(s); }
      }).catch(() => {});
      await s.porte.ouvrirJumelage();
    })().catch(async e => {
      if (session !== s) return;
      erreur = e.message || 'L’accès 5G est indisponible.';
      await fermer(s);
    });
    return etat();
  }
  async function agir(action,corps = {}) {
    if (action === 'allumer') return ouvrir(corps.ecrire);
    if (action === 'eteindre') { erreur = null; await fermer(); return etat(); }
    const s = session;
    if (!s?.url) throw new Error('Ouvre d’abord l’accès 5G.');
    switch (action) {
      case 'jumelage': await s.porte.ouvrirJumelage(); break;
      case 'fermer': s.porte.fermerJumelage(); break;
      case 'repondre': s.porte.repondre(corps.demande,corps.accepter === true); break;
      case 'retirer': s.porte.retirer(corps.id); break;
      case 'regler': s.porte.regler({ecrire:corps.ecrire}); break;
      default: throw new Error('Action 5G inconnue.');
    }
    return etat();
  }
  return {etat,agir,fermer,resume:()=>({actif:!!session?.url,en_ligne:session?.porte.resume().en_ligne ?? 0})};
}
