// Les choix d'un montage délégué sont locaux à la demande. Les comptes restent ceux de Connexions.
import {envIA, etatIA, IA, MODELES, QUALITES} from './ia.mjs';
import {compteActif, IA_COMPTES} from './comptes.mjs';
import {modelesCodexDuCompte, famillesGemini, modeleChoisi} from './modeles-ia.mjs';
import {etatQuotas, lireQuotaCodex} from './quotas.mjs';
import {aBout} from './equipe.mjs';
import {lireReglages} from './reglages.mjs';

export const compteDuMonteur = moteur => IA_COMPTES.includes(moteur) ? compteActif(moteur).id : null;

async function modelesDuMonteur(moteur, ia) {
  if (moteur === 'codex') return (await modelesCodexDuCompte(ia)).map(({id,nom,efforts}) => ({id,nom,efforts,effort_max:efforts.at(-1) ?? null}));
  if (moteur === 'gemini') return famillesGemini(ia.modeles).map(({id,nom}) => ({id,nom}));
  return Object.entries(MODELES).map(([id,m]) => ({id,nom:m.nom}));
}

export async function listerMonteurs() {
  const etats = await etatIA();
  if (etats.codex?.ok) await lireQuotaCodex(etats.codex.chemin,{env:envIA([],false),delai:2000}).catch(() => {});
  const quotas = etatQuotas();
  const monteurs = await Promise.all(Object.keys(IA).map(async moteur => {
    const ia = etats[moteur], limite = aBout(moteur,quotas);
    const connu = quotas[moteur]?.statut;
    const ligne = {ia:moteur,nom:IA[moteur].nom,connecte:!!ia?.ok,quota:limite?'atteint':(connu && connu !== 'atteint' ? connu : 'inconnu'),
      ...(limite?{recharge:limite.recharge,recharge_estimee:limite.estime}:{}),modeles:[]};
    if (ia?.ok) {
      try { ligne.modeles = await modelesDuMonteur(moteur,ia); }
      catch { ligne.message = 'Catalogue indisponible pour le moment.'; }
    }
    return ligne;
  }));
  return {choisi:etats.choisi,monteurs};
}

export async function choisirMonteur({ia,modele,niveau,effort} = {}, etats, defaut = etats.choisi) {
  const moteur = ia === 'chatgpt' ? 'codex' : ia ?? defaut;
  if (!Object.hasOwn(IA,moteur)) throw new Error('Choisis Claude, Codex (ChatGPT) ou Gemini.');
  if (niveau != null && !Object.hasOwn(QUALITES,niveau)) throw new Error('Choisis le niveau rapide, soigne ou max.');
  if (modele != null && (typeof modele !== 'string' || !/^[\w.:-]{2,60}$/.test(modele))) throw new Error('Choisis un identifiant de lister_ia_montage.');
  if (effort != null && moteur !== 'codex') throw new Error('Ce choix de raisonnement est proposé par Codex. Pour Claude ou Gemini, choisis le niveau.');
  const qualite = niveau ?? lireReglages().ia_qualite ?? 'max';
  const choix = {moteur,qualite,compte:compteDuMonteur(moteur)};
  if (!etats[moteur]?.ok) throw new Error(`${IA[moteur].nom} doit être connecté dans Dérush.`);
  if (modele == null && moteur !== 'codex') return choix;
  const automatique = modele == null && effort == null && niveau == null;
  const modeles = await modelesDuMonteur(moteur,etats[moteur]).catch(e => { if (!automatique) throw e; return []; });
  if (choix.compte !== compteDuMonteur(moteur)) throw new Error('Le compte choisi a changé. Relis lister_ia_montage.');
  const souhaite = modele ?? modeleChoisi(moteur,lireReglages());
  const fiche = souhaite ? modeles.find(m => m.id === souhaite) : modeles[0];
  if (!fiche) {
    if (automatique) return choix;
    throw new Error(`Modèle indisponible sur le compte de ${IA[moteur].nom}. Consulte lister_ia_montage.`);
  }
  choix.modele = fiche.id;
  if (moteur === 'codex') {
    if (effort != null && !fiche.efforts.includes(effort)) throw new Error('Niveau de raisonnement indisponible pour ce modèle. Consulte lister_ia_montage.');
    if (qualite === 'max' && !effort && !fiche.effort_max && !automatique) throw new Error('Codex n’a pas annoncé le raisonnement maximal de ce modèle. Relis son catalogue.');
    const usuel = qualite === 'rapide' ? 'low' : 'medium';
    const adapte = fiche.efforts.includes(usuel) ? usuel : fiche.efforts[0];
    choix.effort = effort ?? (qualite === 'max' ? fiche.effort_max : adapte);
  }
  return choix;
}
