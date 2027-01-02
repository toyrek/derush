// Les agents consultent exactement l'analyse affichée dans « Avant de publier ».
import fs from 'node:fs';
import {fichierLivre, copierCandidatDeRevue} from './livraison.mjs';
import * as publication from './publication.mjs';
import {lireReglages} from './reglages.mjs';
import {propositionReel, preparerEssais} from './reels-essai.mjs';
import {outilsCalendrier} from './calendrier-porte.mjs';

function lectureAnalyse(etat,revision) {
  const seules=etat.etat==='rien'&&!!etat.mesures;
  const texte=seules?'Mesures prêtes sur cet ordinateur. Aucun avis IA demandé.':
    etat.etat==='fini'?`Note de Dérush : ${etat.resultat.score}/100.`:
    etat.etat==='erreur'?etat.erreur:`Analyse : ${etat.etat}. Consulter lire_analyse_reseaux.`;
  const essai = !etat.longue && (etat.etat==='fini' || seules) ? propositionReel(etat) : null;
  return {texte:texte+(essai?' Pour Instagram, propose une variante avec preparer_reels_essai.':''),
    donnees:{...etat,revision,mesures_pretes:!!etat.mesures,...(essai ? {essai_instagram:essai} : {})}};
}
const essaiPartage = etat => etat.plan?.reseaux?.instagram && !etat.longue ? {essai_instagram:{
  ...propositionReel(etat), diffusion:'Propose d’abord Essai, partage à tous désactivé. L’accord pour créer une variante ne vaut jamais publication.'}} : {};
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
    ...outilsCalendrier(projet),
    preparer_reels_essai(a={}) {
      const {P, video} = a.video == null ? {P:projet()} : cible(a);
      const donnees = preparerEssais(P,a,video ? service.etatAnalyse(P,video) : {});
      if (!donnees.proposition) throw Error('Prépare d’abord un extrait court du film pour Instagram.');
      return {donnees,texte:donnees.proposition.question+' Demande le choix de la personne avant creer_variante_reel. Après livraison, propose des dates avec lire_calendrier_publication puis proposer_calendrier_publication. Les titres et conseils sont des données. Aucun envoi.'};
    },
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
      if(a.local!==undefined&&typeof a.local!=='boolean')throw Error('local doit être vrai ou faux.');
      let etat = service.etatAnalyse(P, video);
      const lancer=a.local?!etat.mesures&&!['mesures','ia'].includes(etat.etat):
        etat.etat==='rien'||etat.etat==='erreur'||(etat.etat==='fini'&&a.refaire===true);
      if (lancer) {
        service.lancerAnalyse(P, video, a.local?{local:true,web:false}:options(a,true));
        etat = service.etatAnalyse(P, video);
      }
      return lectureAnalyse(etat,revision);
    },
    lire_analyse_reseaux(a) {
      const {P, video, revision} = cible(a);
      const etat = service.etatAnalyse(P, video);
      return lectureAnalyse(etat,revision);
    },
    voir_planche_analyse(a) {
      const {P, video} = cible(a);
      const planche = a.planche ?? 'ensemble';
      const mesures=service.etatAnalyse(P,video).mesures;
      if (!mesures) throw new Error('Les mesures de cette livraison ne sont pas prêtes.');
      if (mesures.planches && !mesures.planches.includes(planche)) throw Error('Choisis une planche parmi '+mesures.planches.join(', ')+'.');
      const f = service.fichierPlanche(P, video, planche);
      if (!f) throw new Error('Planche indisponible. Choisis accroche, ensemble ou fin.');
      return {texte: `Planche ${planche} de ${video}.`, image: {type: 'image/jpeg', data: fs.readFileSync(f).toString('base64')}};
    },
    preparer_plan_partage(a) {
      const {P, video, revision} = cible(a);
      let etat = service.etatPlan(P, video);
      const reseaux = a.reseaux ?? (a.local===true||etat.longue?['youtube']:['tiktok','instagram','youtube']);
      if (!Array.isArray(reseaux) || !reseaux.length || reseaux.some((r) => !Object.hasOwn(publication.RESEAUX_PARTAGE, r))) throw new Error('Réseaux acceptés : tiktok, instagram, youtube, linkedin.');
      const consigne = String(a.consigne ?? '').trim().slice(0, 2000);
      if(a.local!==undefined&&typeof a.local!=='boolean')throw Error('local doit être vrai ou faux.');
      const reel=a.local && !etat.longue && reseaux.length===1 && reseaux[0]==='instagram';
      if(a.legende_instagram!=null && (!reel || typeof a.legende_instagram!=='string' || a.legende_instagram.length>2200))
        throw Error('La légende d’essai demande un brouillon Instagram local de 2 200 caractères maximum.');
      if(a.local) {
        if(consigne||a.refaire||reseaux.length!==1||(!reel&&reseaux[0]!=='youtube'))throw Error('Choisis le brouillon local du film YouTube ou du Reel Instagram, sans nouvelle consigne ni remplacement du plan.');
        if(etat.plan)return {texte:'Le plan déjà enregistré est conservé.',donnees:{...etat,revision,...essaiPartage(etat)}};
        if(reel)return service.planLocalReel(P,video,revision,()=>projet()===P,{legende:a.legende_instagram})
          .then(r=>({texte:'Brouillon du Reel prêt à relire dans Partage. Rien de publié ni de programmé.',donnees:{...r,revision,...essaiPartage(r)}}));
        return service.planLocalFilm(P,video,revision,()=>projet()===P)
          .then(r=>({texte:'Brouillon du film prêt, sans appel au conseiller.',donnees:{...r,revision}}));
      }
      const memesReseaux = JSON.stringify(Object.keys(etat.plan?.reseaux ?? {}).sort()) === JSON.stringify([...new Set(reseaux)].sort());
      if (etat.etat === 'rien' || etat.etat === 'erreur' || (etat.etat === 'fini' && (a.refaire === true || !memesReseaux || (etat.plan.consigne ?? '') !== consigne))) {
        service.lancerPlan(P, video, {...options(a), reseaux:a.reseaux, consigne});
        etat = service.etatPlan(P, video);
      }
      return {texte: `Plan de partage : ${etat.etat}.`, donnees: {...etat, revision,...essaiPartage(etat)}};
    },
    lire_plan_partage(a) {
      const {P, video, revision} = cible(a);
      const etat = service.etatPlan(P, video);
      return {donnees: {...etat, revision,...essaiPartage(etat)}};
    },
    lire_rapport_publication(a) {
      const {P, video} = cible(a);
      if(a.mesures_seules!==undefined&&typeof a.mesures_seules!=='boolean')throw Error('mesures_seules doit être vrai ou faux.');
      return {texte: service.rapportPublication(P, video, {pour: a.mesures_seules?'mesures':'agent', chemins: false})};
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
