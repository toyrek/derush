// Le parcours à distance partage l’import, la fenêtre et le monteur du PC.
// Une reprise du même appel ne crée ni deuxième projet, ni deuxième demande à l’IA.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {listerProjets,RACINE_BIBLIO} from './bibliotheque.mjs';
import path from 'node:path';
import {catalogueDuPC,lienGoogleDrive,selectionLocale,resumeSource} from './sources-montage.mjs';
import {selectionDistante} from './rush-en-ligne.mjs';
import {etatImport,importerSelectionDrive,arreterImport} from './drive-medias.mjs';
import {ajouterMedias} from './medias.mjs';
import {creerProjection,revision} from './projection.mjs';
import {sequence} from './commun.mjs';
import {pointEffets} from './effets-mcp.mjs';
import {lireReglages} from './reglages.mjs';
import {lireJson,ecrireJson} from './outils.mjs';
import {dossierSupport} from './plateforme.mjs';

const hash = o => createHash('sha256').update(JSON.stringify(o)).digest('hex');
const cleProjet = P => hash([P.racine,P.d.sequence,P.d.espace]).slice(0,24);
/** L’identifiant sans chemin d’un projet de la bibliothèque (lister_projets_distance, le journal des routines). */
export const idProjet = dossier => hash(['projet',dossier]).slice(0,24);
const attente = ms => new Promise(ok=>{setTimeout(ok,ms).unref();});
const occupes = new Set(['import','transmission']);
const verifierId = id => {
  if (typeof id!=='string' || !/^[a-zA-Z0-9._-]{8,100}$/.test(id)) throw new Error('Choisis un identifiant unique de 8 à 100 caractères. Garde-le pour réessayer la même demande.');
  return id;
};
const verifierTexte = (v,limite) => {
  if (typeof v!=='string' || !v.trim() || v.length>limite) throw new Error('Donne un texte de 1 à '+limite+' caractères.');
  return v.trim();
};
const empreinte = a => hash(Object.fromEntries(Object.entries(a).sort(([x],[y])=>x.localeCompare(y))));
const verifierLien = a => {
  if (a.minutes!=null && (!Number.isInteger(a.minutes) || a.minutes<5 || a.minutes>240)) throw new Error('Choisis de 5 à 240 minutes de suivi.');
  if (a.retouches===true && a.direct===false) throw new Error('Pour corriger depuis le téléphone, active le direct.');
};
const indisponible = () => { throw new Error('Ce montage a changé ou n’est plus ouvert. Relis etat_montage_distance.'); };

export function creerRegie(ctx,options={}) {
  const {source,file,tunnel,fermee=()=>!!lireReglages().porte_fermee}=options;
  const choix=async(a,signal)=>a.lien && !lienGoogleDrive(a.lien)
    ? selectionDistante(a,{signal}) : selectionLocale(a,{...options.sources,signal});
  const prendre=()=>{
    if (!ctx.P || fermee()) throw new Error('Ouvre le projet et la porte de Dérush sur l’ordinateur.');
    const P=ctx.P;
    return {P,id:cleProjet(P),titre:String(P.d.titre??'Mon projet').slice(0,90)};
  };
  const actuelle=c=>!!c && !fermee() && ctx.P===c.P && c.id===cleProjet(c.P);
  const verifier=c=>{if (!actuelle(c)) indisponible();};
  let travail=null,preparation=null,envoi=false;
  const appels=new Map();
  const fichier=path.join(dossierSupport(),'recus-montage-distance.json');
  function memoriser(cle) {
    // Une empreinte seulement, sans message, lien ou nom de fichier. Évite une double commande après redémarrage.
    const existe=lireJson(fichier,[]);
    const liste=(Array.isArray(existe)?existe:[]).filter(r=>r?.fin>Date.now()).slice(-511);
    if (liste.some(x=>x.cle===cle)) throw new Error('Commande déjà reçue avant le redémarrage. Vérifie le montage avant une nouvelle demande.');
    ecrireJson(fichier,[...liste,{cle,fin:Date.now()+86400000}]);
  }
  async function uneFois(nom,a,action) {
    const cle=hash([nom,verifierId(a.identifiant)]), signature=empreinte(a);
    const avant=appels.get(cle);
    if (avant) {
      if (avant.signature!==signature) throw new Error('Cet identifiant désigne déjà une autre demande.');
      return avant.resultat;
    }
    const reserver=()=>memoriser(cle);
    const resultat=Promise.resolve().then(()=>action(reserver));
    appels.set(cle,{signature,resultat});
    if (appels.size>512) appels.delete(appels.keys().next().value);
    try { return await resultat; }
    catch(e) { appels.delete(cle);throw e; }
  }
  const prog=c=>{
    const j=travail;
    if (!j || j.cible.P!==c.P || j.cible.id!==c.id) return null;
    const d=j.type==='drive' && j.etat==='import' ? etatImport() : null;
    const actif=d?.etat==='en_cours' && d.projet===path.basename(c.P.racine);
    return {etat:j.etat,nombre:j.nombre,fait:actif?d.fait:j.fait,pct:Math.round(100*(actif?d.progression:j.progression))};
  };
  async function etat(c) {
    verifier(c);
    const r=await source.etat({sequenceSeule:true});
    verifier(c);
    if (!r.projet?.ouvert || r.projet.cible!==c.id) indisponible();
    return r;
  }
  async function retoucher(c,a,encore=()=>true) {
    verifier(c);
    const texte=verifierTexte(a.consigne,1600);
    return uneFois('retouche-'+c.id,{...a,reference:c.id},async reserver=>{
      if (envoi) throw new Error('Une autre consigne est en cours de transmission.');
      envoi=true;
      try {
        const r=await etat(c);
        if (!encore() || r.travail?.publication) indisponible();
        const v=r.videos?.[0];
        if (a.film && (!v || revision(v)!==a.film)) throw new Error('Une nouvelle version est disponible. Relis-la avant de corriger.');
        const duree=(a.film && v?.duree) || sequence(c.P.d).duree;
        if (a.temps!=null && (!Number.isFinite(a.temps) || a.temps<0 || a.temps>duree+0.05 || !(duree>0)))
          throw new Error('Choisis un instant dans la durée de cette vidéo.');
        const repere=a.temps==null?'':' à '+a.temps.toFixed(2).replace('.',',')+' s';
        const message='Retouche du montage'+repere+' « '+texte+' »\nGarde les autres passages et les choix validés. Travaille sur une nouvelle version, sans publier.';
        const j=travail;
        if (j?.cible.P===c.P && j.cible.id===c.id && j.etat==='import') {
          if (!j.monter) throw new Error('Attends la fin de la préparation des rushes.');
          if (j.notes.length>=12) throw new Error('Douze consignes sont déjà jointes à cet import. Attends la fin du chargement.');
          reserver();
          j.notes.push(message);
          return {accepte:true,etat:'brief',texte:'Ta consigne est ajoutée au brief. Le monteur la lira dès la fin de l’import.'};
        }
        if (j?.etat==='transmission') throw new Error('Le monteur démarre. Réessaie dans un instant.');
        reserver();
        const recu=await source.ecrire(message,c.id);
        verifier(c);
        if (recu.etat==='quota_atteint') return {accepte:false,etat:'quota_atteint',texte:'Forfait épuisé. La retouche n’a pas démarré.'};
        if (!recu.ok) throw new Error('Le monteur n’a pas accepté la retouche.');
        const mode=recu.pendant ? recu.lu_en_route?'en_route':'a_la_suite' : 'lance';
        return {accepte:true,etat:mode,texte:mode==='lance'?'Retouche lancée'+repere+'.':mode==='en_route'?
          'Message transmis au monteur en cours'+repere+'.':'Retouche enregistrée'+repere+'. Le monteur la traitera à la fin du travail en cours.'};
      } finally { envoi=false; }
    });
  }
  const direct=creerProjection({source,actuelle,retoucher,avancement:prog,tunnel});
  const repere=reference=>{
    const c=prendre();
    if (reference && reference!==c.id) indisponible();
    return c;
  };
  async function bilan(c,avecLien=false) {
    const r=await etat(c);
    const v=r.videos?.[0],t=r.travail;
    const j=prog(c),aLien=avecLien?direct.invitation():null;
    const donnees={reference:c.id,titre:c.titre,rushes:r.projet.rushes,plans:c.P.d.montage?.length??0,duree_s:sequence(c.P.d).duree,
      importation:j,monteur:t?{ia:t.nom_ia,niveau:t.niveau,etape:t.etape,pct:t.pct,ecoute:t.ecoute}:null,
      file:r.file?{attente:r.file.attente,pct:r.file.pct}:null,
      film:v ? {id:revision(v),duree_s:v.duree,version:v.version??null} : null,
      direct:aLien??direct.resume()};
    let texte='Projet ouvert. '+donnees.rushes+' média(s), '+donnees.plans+' plan(s).';
    if (j?.etat==='import') texte='Le PC importe les rushes. '+j.fait+' sur '+j.nombre+'.';
    else if (j?.etat==='erreur') texte=travail.erreur;
    else if (j?.etat==='arrete') texte='L’import est arrêté. Les médias déjà ajoutés restent disponibles.';
    else if (j?.etat==='quota_atteint') texte='Forfait épuisé. Les rushes restent dans le projet.';
    else if (t) texte='Montage en cours avec '+(t.nom_ia||'le monteur du PC')+'.';
    else if (v) texte='Un film est disponible dans ce projet.';
    // Le suivi à distance prévient. Aucun média, accord, compte ou identifiant de travail n'y circule.
    const effets=pointEffets(c.P);
    if(effets) {
      const {budget,alerte}=effets;
      donnees.effets={mode:budget?.mode??'local',action:alerte?.action??null,etat:alerte?.etat??effets.dernier?.etat??null,
        reste:budget?{usd:budget.usd.reste,credits:budget.credits.reste}:null,accord:'Dans la fenêtre active de Dérush uniquement.'};
      if(alerte)texte+=' Effets · '+alerte.action;
    }
    if (!aLien && avecLien && donnees.direct.actif) texte+=' Le lien est en préparation. Relis etat_montage_distance avec la référence.';
    else if (!aLien && avecLien && travail?.cible.P===c.P && travail.cible.id===c.id && travail.lienEchoue) texte+=' Le lien n’a pas pu être ouvert. Réessaie ouvrir_suivi_montage, sans recréer le projet.';
    return {texte,donnees,...(aLien ? {message_chat:'Voir le montage en direct '+aLien.lien+
      (aLien.code_retouches?'\nCode de retouche '+aLien.code_retouches:'')+'\nCe lien privé expire à '+aLien.fin+'.'}:{})};
  }

  function annuler() {
    preparation?.abort();
    const j=travail;
    if (j && j.etat==='import') {
      j.controle.abort();
      j.etat='arrete';
      if (j.type==='drive' && etatImport().projet===path.basename(j.cible.P.racine)) arreterImport();
    }
  }
  async function executer(j,selection,a,serveur,pont) {
    const {P}=j.cible;
    const encore=()=>actuelle(j.cible) && !j.controle.signal.aborted && j===travail;
    const assurer=()=>{if (!encore()) indisponible();};
    try {
      if (selection.type==='drive') {
        const d=await importerSelectionDrive(P,selection,file,encore);
        j.fait=d.fait;
        if (d.etat==='arrete') { j.etat='arrete';return; }
        if (d.etat!=='fini' || d.erreurs.length || d.ajoutes.length+d.deja!==j.nombre) throw new Error('Import Drive incomplet.');
      } else {
        const ajouter=options.ajouter??ajouterMedias;
        for (const f of selection.liste) {
          assurer();
          if (!selection.autorise()) throw new Error('Accès retiré.');
          await selection.verifierFichier?.(f);
          const copie=f.abs?null:await selection.copier(P,(n,taille)=>{j.progression=taille?n/taille:0;});
          const chemin=f.abs??copie;
          try {
            assurer();
            const r=await ajouter(P,[chemin],file);
            if (r.erreurs.length || !r.ajoutes.length) throw new Error('Rush illisible.');
          } catch(e) {
            // Une copie téléchargée que le projet n’a pas prise (illisible, import arrêté) ne reste pas dans ses rushes.
            if (copie && !P.d.medias.some(m=>m.chemin===path.resolve(copie))) await fs.promises.rm(copie,{force:true}).catch(()=>{});
            throw e;
          }
          j.fait++;j.progression=j.fait/j.nombre;
          if (j.fait%8===0) pont.annoncer?.({type:'medias'});
        }
      }
      assurer();
      j.progression=1;
      pont.annoncer?.({type:'medias'});
      if (!j.monter) {j.etat='pret';return;}
      j.etat='transmission';
      const consigne=[a.consigne,...j.notes,
        'Consigne de montage à distance. Utilise uniquement les rushes du projet. Respecte la chronologie et les personnes présentes à chaque étape. Un plan d’illustration doit montrer le geste raconté. Conserve les réactions et laisse la parole respirer. Termine par une vidéo à regarder dans Dérush, sans publier ni envoyer de fichier à un tiers.'].join('\n\n');
      // Le relais de quota ne vient que d’une routine (lib/routines.mjs) : le schéma du montage à distance ne le propose pas.
      const reponse=await serveur.demander_montage({consigne,ia:a.ia,modele:a.modele,niveau:a.niveau,...(a.relais?{relais:a.relais}:{})},pont);
      assurer();
      const resultat=reponse?.donnees;
      j.etat=resultat?.etat==='quota_atteint' || resultat?.interruption?.raison==='quota' ? 'quota_atteint' : 'transmis';
    } catch {
      if (!encore()) j.etat='arrete';
      else {
        j.erreur=j.etat==='transmission'?'Les rushes sont prêts. Vérifie le modèle et le forfait dans Dérush avant de relancer uniquement le montage.':
          'Import incomplet. '+j.fait+' média(s) sur '+j.nombre+' ont été ajoutés. Vérifie les accès, la place libre et les médias du projet. Aucun montage lancé.';
        j.etat='erreur';
      }
      if (actuelle(j.cible)) pont.annoncer?.({type:'medias'});
    }
  }
  const projets=()=>listerProjets().filter(p=>{
    if (!p.dans_bibliotheque) return false;
    try {
      return fs.lstatSync(p.dossier).isDirectory() && fs.lstatSync(path.join(p.dossier,'derush.json')).isFile()
        && path.dirname(fs.realpathSync(p.dossier))===fs.realpathSync(RACINE_BIBLIO);
    } catch {return false;}
  }).map(p=>({...p,projet:idProjet(p.dossier)}));
  async function preparationDuProjet(a,pont,serveur,courant) {
    verifierLien(a);
    const titre=courant?courant.titre:verifierTexte(a.titre,80);
    if (a.consigne!=null) verifierTexte(a.consigne,6000);
    if (a.ia && !['codex','chatgpt','claude','gemini'].includes(a.ia) || a.niveau && !['rapide','soigne','max'].includes(a.niveau) ||
        a.modele && !/^[\w.:-]{2,60}$/.test(a.modele) || a.effort!=null || a.persistant_minutes!=null)
      throw new Error('Relis lister_ia_montage et choisis un niveau de rapide à max.');
    const j=await uneFois(courant?'suite-'+courant.id:'depart',a,async reserver=>{
      if (courant) {
        const r=await etat(courant);
        if (r.travail) throw new Error('Un montage est en cours. Attends la fin avant d’ajouter des rushes.');
      }
      if (preparation || envoi || occupes.has(travail?.etat)) throw new Error('Un autre tournage est en préparation. Relis etat_montage_distance.');
      const controle=preparation=new AbortController();
      const avant=ctx.P, id=avant?cleProjet(avant):null;
      try {
        const s=await choix(a,controle.signal);
        await s.verifier();
        if (fermee() || ctx.P!==avant || (avant && cleProjet(avant)!==id)) indisponible();
        controle.signal.throwIfAborted();
        if (courant) {
          const r=await etat(courant);
          controle.signal.throwIfAborted();
          if (r.travail) throw new Error('Attends la fin du montage avant de compléter les rushes.');
        }
        reserver();
        if (!courant) await serveur.creer_projet({titre,format:a.format,genre:a.genre,pour:a.pour,mode:a.mode,genre_long:a.genre_long,duree_visee:a.duree_visee},pont);
        const cible=prendre();
        if (courant ? !actuelle(courant) : avant===cible.P || cible.titre!==titre.replace(/\s+/g,' ')) indisponible();
        const t=travail={cible,controle,etat:'import',nombre:s.liste.length,type:s.type,fait:0,progression:0,
          monter:!!a.consigne,notes:[],direct:courant?a.direct===true:a.direct!==false};
        t.fin=executer(t,s,a,serveur,pont);
        if (t.direct) t.lien=direct.ouvrir(cible,a).catch(()=>{t.lienEchoue=true;});
        return t;
      } finally { if (preparation===controle) preparation=null; }
    });
    if (j.lien) await Promise.race([j.lien,attente(8500)]);
    return bilan(j.cible,j.direct);
  }
  const outils={
    async lister_sources_montage() {
      const pc=catalogueDuPC();
      return {texte:'Sources du PC par identifiant. Tu peux aussi donner directement le lien Drive du tournage.',donnees:{pc,drive:lireReglages().drive_claude!==false}};
    },
    async reperer_tournage(a) {
      const s=await choix(a);
      if (fermee()) indisponible();
      return {texte:'Repérage terminé. Aucun projet créé, aucun montage lancé.',donnees:resumeSource(s)};
    },
    async lister_projets_distance() {
      const liste=projets();
      const lignes=liste.slice(0,100).map(p=>({projet:p.projet,titre:p.titre,rushes:p.rushes,plans:p.plans,
        duree_s:p.duree,videos:p.videos,modifie_le:p.modifie_le,ouvert:ctx.P?.racine===p.dossier}));
      return {texte:'Projets les plus récents de la bibliothèque du PC.',donnees:{projets:lignes,total:liste.length}};
    },
    async ouvrir_projet_distance(a,pont) {
      if (preparation || envoi || occupes.has(travail?.etat)) throw new Error('Un montage ou un import est en préparation. Attends sa fin.');
      const p=projets().find(p=>p.projet===a.projet);
      if (!p) throw new Error('Projet inconnu. Relis lister_projets_distance avant de rouvrir le montage.');
      const controle=preparation=new AbortController();
      try {
        await this.ouvrir_projet({projet:p.dossier},pont);
        controle.signal.throwIfAborted();
        const c=prendre();
        if (c.P.racine!==p.dossier) indisponible();
        return await bilan(c);
      } finally {if (preparation===controle) preparation=null;}
    },
    async lancer_montage_distance(a,pont) { return preparationDuProjet(a,pont,this,null); },
    async completer_montage_distance(a,pont) {
      if (!a.reference) indisponible();
      return preparationDuProjet(a,pont,this,repere(a.reference));
    },
    async etat_montage_distance({reference}={}) {
      if (!ctx.P && !reference) return {texte:'Dérush est prêt. Aucun projet ouvert.',donnees:{projet:null,direct:{actif:false}}};
      const c=repere(reference);
      return bilan(c,reference===c.id);
    },
    async ouvrir_suivi_montage(a={}) {
      verifierLien(a);
      const c=repere(a.reference);
      await etat(c);
      await direct.ouvrir(c,a);
      return bilan(c,true);
    },
    async envoyer_retouche(a) {
      if (!a.reference) indisponible();
      const donnees=await retoucher(repere(a.reference),a);
      return {texte:donnees.texte,donnees};
    },
    async fermer_suivi_montage({reference}={}) {
      if (!reference) indisponible();
      repere(reference);
      const ferme=direct.fermer();
      return {texte:ferme?'Lien fermé. Le montage peut continuer sur le PC.':'Aucun lien à fermer.',donnees:{ferme}};
    },
    async arreter_montage_distance({reference}={}) {
      if (!reference) indisponible();
      const c=repere(reference), r=await etat(c);
      if (r.travail?.publication) throw new Error('La publication se contrôle uniquement depuis le PC.');
      if (travail?.etat==='transmission') throw new Error('Le monteur démarre. Réessaie dans un instant.');
      const importation=travail?.etat==='import' && travail.cible.P===c.P;
      if (importation) annuler();
      const arret=!!r.travail && await source.arreter(c.id);
      return {texte:importation||arret?'Arrêt demandé. Le projet reste disponible.':'Aucun travail actif sur ce montage.',donnees:{arret:!!(importation||arret)}};
    }
  };
  return {outils,direct,actif:()=>!!preparation || occupes.has(travail?.etat),attendre:()=>travail?.fin,
    fermer(){annuler();direct.fermer();}};
}
