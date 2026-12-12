// Les agents consultent exactement l'analyse affichée dans « Avant de publier ».
import fs from 'node:fs';
import {fichierLivre, copierCandidatDeRevue} from './livraison.mjs';
import * as publication from './publication.mjs';
import {lireReglages} from './reglages.mjs';

const suiteAnalyse = (etat) => etat.etat === 'fini' ? `Note de Dérush : ${etat.resultat.score}/100.` :
  etat.etat === 'erreur' ? etat.erreur : `Analyse : ${etat.etat}. Consulter lire_analyse_reseaux.`;
export function outilsPublication(projet, service = publication) {
  function cible(a) {
    const P = projet();
    const revision = fichierLivre(P, a.video);
    if (a.revision !== undefined && a.revision !== revision) throw new Error('La livraison a changé. Relis lister_livraisons avant de continuer.');
    return {P, video: a.video, revision};
  }
  function options(a, analyse=false) {
    const niveaux = analyse ? ['rapide','soigne','max'] : ['rapide','soigne'];
    if (a.qualite !== undefined && !niveaux.includes(a.qualite)) throw new Error('Choisis un niveau parmi '+niveaux.join(', ')+'.');
    if (a.web !== undefined && typeof a.web !== 'boolean') throw new Error('web doit être vrai ou faux.');
    return {moteur: lireReglages().ia_moteur ?? null, qualite: a.qualite ?? 'soigne', web: a.web ?? true};
  }
  return {
    async soumettre_montage_en_revue() {
      const P=projet(), {candidatDeRevue}=await import('./claude.mjs');
      const donnees=await copierCandidatDeRevue(P,()=>candidatDeRevue(P));
      return {donnees,texte:'Copie de revue disponible. Demande analyser_pour_reseaux avec ces deux valeurs.'};
    },
    lister_livraisons() {
      const P = projet();
      const videos = service.listerVideos(P).map((v) => ({...v, revision: fichierLivre(P, v.nom)}));
      return {donnees: {videos}, texte: videos.length ? 'Choisis la vidéo et sa révision.' : 'Aucune livraison. Rends la séquence avec creer_video.'};
    },
    analyser_pour_reseaux(a) {
      const {P, video, revision} = cible(a);
      let etat = service.etatAnalyse(P, video);
      if (etat.etat === 'rien' || etat.etat === 'erreur' || (etat.etat === 'fini' && a.refaire === true)) {
        service.lancerAnalyse(P, video, options(a,true));
        etat = service.etatAnalyse(P, video);
      }
      return {texte: suiteAnalyse(etat), donnees: {...etat, revision}};
    },
    lire_analyse_reseaux(a) {
      const {P, video, revision} = cible(a);
      const etat = service.etatAnalyse(P, video);
      return {texte: suiteAnalyse(etat), donnees: {...etat, revision}};
    },
    voir_planche_analyse(a) {
      const {P, video} = cible(a);
      const planche = a.planche ?? 'ensemble';
      if (!service.etatAnalyse(P, video).mesures) throw new Error('Les mesures de cette livraison ne sont pas prêtes.');
      const f = service.fichierPlanche(P, video, planche);
      if (!f) throw new Error('Planche indisponible. Choisis accroche, ensemble ou fin.');
      return {texte: `Planche ${planche} de ${video}.`, image: {type: 'image/jpeg', data: fs.readFileSync(f).toString('base64')}};
    },
    preparer_plan_partage(a) {
      const {P, video, revision} = cible(a);
      const reseaux = a.reseaux ?? ['tiktok', 'instagram', 'youtube'];
      if (!Array.isArray(reseaux) || !reseaux.length || reseaux.some((r) => !Object.hasOwn(publication.RESEAUX_PARTAGE, r))) throw new Error('Réseaux acceptés : tiktok, instagram, youtube, linkedin.');
      const consigne = String(a.consigne ?? '').trim().slice(0, 2000);
      let etat = service.etatPlan(P, video);
      const memesReseaux = JSON.stringify(Object.keys(etat.plan?.reseaux ?? {}).sort()) === JSON.stringify([...new Set(reseaux)].sort());
      if (etat.etat === 'rien' || etat.etat === 'erreur' || (etat.etat === 'fini' && (a.refaire === true || !memesReseaux || (etat.plan.consigne ?? '') !== consigne))) {
        service.lancerPlan(P, video, {...options(a), reseaux, consigne});
        etat = service.etatPlan(P, video);
      }
      return {texte: `Plan de partage : ${etat.etat}.`, donnees: {...etat, revision}};
    },
    lire_plan_partage(a) {
      const {P, video, revision} = cible(a);
      return {donnees: {...service.etatPlan(P, video), revision}};
    },
    lire_rapport_publication(a) {
      const {P, video} = cible(a);
      return {texte: service.rapportPublication(P, video, {pour: 'agent', chemins: false})};
    },
    arreter_conseil_reseaux(a) {
      const {P, video} = cible(a);
      if (!['analyse', 'plan'].includes(a.travail)) throw new Error('Indique le travail à arrêter : analyse ou plan.');
      if (a.travail === 'analyse') service.arreterAnalyse(P, video);
      else service.arreterPlan(P, video);
      return {texte: 'Conseil arrêté.', donnees: {video, travail: a.travail}};
    },
  };
}
