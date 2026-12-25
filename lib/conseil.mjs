// Dérush — demander un avis à l'IA (Claude ou Codex), en dehors de la conversation de montage : l'analyse de viralité
// et le plan de publication. Dérush prépare un petit dossier (les mesures, le texte dit, des planches d'images), y relie
// les seules compétences utiles, puis lance l'IA dedans. Elle lit, regarde, cherche au besoin les tendances sur le web,
// et écrit sa réponse dans un fichier JSON que Dérush relit.
//
// Ce que l'IA ne peut PAS faire ici : elle n'a aucun connecteur (ni Treg, ni Drive), aucune clé, pas de terminal avec
// Claude (seulement lire, écrire sa réponse, lire une compétence, chercher sur le web), et elle ne touche pas au projet.
// Rien n'est publié depuis ce module.
//
// Deux exceptions, demandées par l'appelant, toutes deux à la demande de la personne (un clic) : le profil du créateur
// (lib/createur.mjs) et la relecture des vues par l'IA (lib/apprentissage-ia.mjs) passent « treg » et « terminal ».
// L'IA reçoit alors Treg seul (aucun autre connecteur), pour LIRE les comptes de l'humain, et un terminal pour
// télécharger des miniatures et calculer (les médianes se calculent avec python3, jamais de tête : compétence
// derush-createur). Ses consignes lui interdisent toute fiche d'action ; avec Claude, une garde les refuse aussi, avant
// chaque outil Treg (reglagesClaudeTreg, outils/garde-treg.mjs). Codex n'a pas de crochets : chez lui, c'est encore
// une consigne. Aucun autre appelant ne donne de terminal :
// avec le web ouvert, une page piégée pourrait faire lancer des commandes hors de tout bac à sable.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ouvrirGestesGemini, guideGestesGemini} from './gestes-gemini.mjs';
import {spawn} from 'node:child_process';
import {copierDossier, WINDOWS, arreterArbre, lier, delier, garderEveille, preparerLancement, gardeLesDroits} from './plateforme.mjs';
import {fichierDeLIA} from './carnet.mjs';
import {IA, reglageIA, modeleClaudeServi, effortMaximumCodex, envIA, etatIA, argsCodex, connecteursCodex, fonctionsACouper, serveursDonnes, lireEvenementCodex, argsGemini, lecteurGemini, refusGemini, commandeLancement} from './ia.mjs';
import {IA_COMPTES, compteActif, envCompte, maisonCodex} from './comptes.mjs';
import {listerCompetences, DOSSIER_COMMANDES} from './competences.mjs';
import {outilsLisibles, reglagesGemini, envGemini} from './gemini.mjs';
import {NOMS_TREG, configTregClaude, argsCodexTreg, noterConnecteurTreg} from './treg.mjs';
import {refuses, refuser, NOM_CONNECTEUR} from './drive.mjs';
import {RACINE_APP} from './moteurs.mjs';

/** Un chemin pour la ligne de commande d'un crochet (lancée par un terminal, « bash » sous Windows aussi). */
const cheminCommande = (f) => `"${f.replace(/\\/g, '/').replace(/["$`]/g, '\\$&')}"`;
/**
 * Les réglages donnés à Claude quand il reçoit Treg pour LIRE les comptes (« treg » : profil du créateur, relecture des
 * vues) : les autres connecteurs refusés par leur nom, et une garde avant chaque outil Treg (outils/garde-treg.mjs) qui
 * refuse tout sauf la lecture (outilTregLecture, lib/treg.mjs). La lecture seule n'est plus seulement une consigne.
 * La garde est rangée avec les outils de Dérush, hors du dossier de travail (l'IA peut y écrire) ; Claude lit ses
 * crochets une fois, au démarrage.
 */
export function reglagesClaudeTreg(noms) {
  return {
    deniedMcpServers: noms.map((n) => ({serverName: n})),
    permissions: {deny: noms.map((n) => `mcp__${n.replace(/[^a-zA-Z0-9_-]/g, '_')}`)},
    hooks: {PreToolUse: [{matcher: 'mcp__treg__.*|mcp__claude_ai_Treg__.*', hooks: [{type: 'command', command: `${cheminCommande(process.execPath)} ${cheminCommande(path.join(RACINE_APP, 'outils', 'garde-treg.mjs'))}`}]}]},
  };
}

const CONSEILS = new Map(); // clé → {etat, moteur, debut, fin, etapes[], reponse, erreur, proc, annule}
const direAttente = (ms) => ms >= 60000 ? `${Math.round(ms / 60000)} min` : `${Math.ceil(ms / 1000)} s`;
export const etatConseil = (cle) => {
  const c = CONSEILS.get(cle);
  if (!c) return null;
  return {etat: c.etat, moteur: c.moteur, nom_ia: c.moteur === 'local' ? 'Gemma 4 E4B · local' : IA[c.moteur]?.nom ?? 'L’IA', debut: c.debut, fin: c.fin ?? null, duree_s: Math.round(((c.fin ?? Date.now()) - c.debut) / 1000),
    etapes: c.etapes.slice(-40), erreur: c.erreur ?? null, reponse: c.etat === 'fini' ? c.reponse : null};
};
export const conseilEnCours = () => [...CONSEILS.values()].some((c) => c.etat === 'en_cours');
export function arreterConseil(cle) {
  const c = CONSEILS.get(cle);
  if (!c || c.etat !== 'en_cours') return false;
  c.annule = true;
  c.controleLocal?.abort();
  // seulement s'il tourne encore : entre deux lancements, le numéro du programme fini a pu être redonné à un autre
  // (sous Windows, « taskkill » arrêterait celui-là de force)
  try { if (c.proc && c.proc.exitCode == null && c.proc.signalCode == null) arreterArbre(c.proc); } catch { /* déjà fini */ }
  return true;
}
export function arreterConseils() { for (const cle of CONSEILS.keys()) arreterConseil(cle); }
export const oublierConseil = (cle) => { if (CONSEILS.get(cle)?.etat !== 'en_cours') CONSEILS.delete(cle); };

/** Relie dans le dossier les seules compétences nommées (pour Claude et pour Codex). Renvoie celles qui existent. */
function relierCompetences(dossier, noms) {
  const toutes = new Map(listerCompetences().map((s) => [s.nom, s]));
  const presentes = noms.filter((n) => toutes.has(n));
  for (const base of [path.join(dossier, '.claude', 'skills'), path.join(dossier, '.agents', 'skills')]) {
    fs.mkdirSync(base, {recursive: true});
    for (const n of fs.readdirSync(base)) { const c = path.join(base, n); try { if (fs.lstatSync(c).isSymbolicLink()) delier(c); } catch { /* déjà parti */ } }
    for (const n of presentes) {
      const lien = path.join(base, n);
      if (fs.existsSync(lien)) continue;
      if (!lier(toutes.get(n).dossier, lien)) { try { copierDossier(toutes.get(n).dossier, lien); } catch { /* tant pis pour celle-ci */ } }
    }
  }
  return presentes;
}

/** Le premier objet JSON complet d'un texte (l'IA a pu l'entourer de phrases ou de ```). */
export function extraireJson(texte) {
  const t = String(texte ?? '');
  // Chaque « { » est un départ possible, et un départ qui ne se referme pas relit tout le reste du texte : avec des
  // milliers d'accolades ouvertes (60 000 : vingt secondes, mesuré), Dérush entier restait figé. La relecture est
  // bornée à cinq millions de caractères : bien plus qu'une vraie réponse n'en demande, et deux dixièmes de seconde.
  let reste = 5e6;
  for (let a = t.indexOf('{'); a >= 0 && reste > 0; a = t.indexOf('{', a + 1)) {
    let prof = 0;
    let chaine = false;
    let i = a;
    for (; i < t.length; i++) {
      const ch = t[i];
      if (chaine) { if (ch === '\\') i++; else if (ch === '"') chaine = false; continue; }
      if (ch === '"') chaine = true;
      else if (ch === '{') prof++;
      else if (ch === '}' && --prof === 0) {
        try { return JSON.parse(t.slice(a, i + 1)); } catch { break; }
      }
    }
    reste -= i - a + 1;
  }
  return null;
}

/** Ce que l'IA est en train de faire, en mots simples (pour le suivi dans l'interface). */
/** Un geste de la porte des IA (Dérush 12), dit en clair dans le suivi : « pose un plan », « coupe »… */
const GESTES_PORTE = {lire_projet: 'lit le montage', lister_medias: 'regarde tes médias', lire_transcription: 'lit ce qui est dit', regarder_media: 'regarde un rush', voir_image: 'regarde le montage',
  chercher_medias: 'cherche un moment', noter_media: 'note ce qu’il a vu', ajouter_plan: 'pose un plan', poser_par_dessus: 'pose par-dessus', deplacer: 'déplace un élément', rogner: 'rogne un plan', couper: 'coupe',
  supprimer: 'supprime', dupliquer: 'duplique', regler_son: 'règle le son', regler_couleur: 'étalonne', regler_vitesse: 'change la vitesse', regler_fondu: 'pose des fondus', poser_transition: 'pose une transition',
  poser_effet: 'pose un effet', regler_effet: 'règle un effet', regler_style: 'règle le style', regler_format: 'change le format', arret_sur_image: 'fige une image', a_l_envers: 'retourne un plan',
  detacher_son: 'détache le son', poser_marqueur: 'pose un marqueur', copier_couleur: 'copie les couleurs', egaliser_son: 'égalise le son', couper_sur_le_temps: 'coupe sur le temps', lecture: 'lance la lecture',
  historique: 'annule un geste', creer_video: 'crée la vidéo', exporter: 'exporte', poser_animation: 'fabrique une animation',
  lister_projets: 'regarde tes projets', parcourir_drive: 'parcourt ton Drive', importer_depuis_drive: 'importe depuis ton Drive', suivre_montage: 'regarde où en est le montage',
  envoyer_sur_drive: 'dépose la vidéo dans ton Drive', etat_miniatures: 'regarde les propositions de miniatures', composer_miniatures: 'compose les miniatures',
  proposer_miniatures: 'demande des miniatures', voir_miniature: 'regarde la miniature', choisir_miniature: 'enregistre la miniature', regler_miniatures_apres_import: 'règle les miniatures après import'};
/** Un geste de la porte (« mcp__derush__ajouter_plan »), en clair pour le suivi : {icone, texte}, ou null. */
export function decrireGestePorte(outil) {
  const porte = /^mcp__derush__([a-z_]+)$/.exec(String(outil));
  if (!porte) return null;
  return {icone: /couper|rogner/.test(porte[1]) ? 'ciseaux' : /son/.test(porte[1]) ? 'onde' : /animation/.test(porte[1]) ? 'baguette' : 'film', texte: GESTES_PORTE[porte[1]] ?? 'monte'};
}
function decrire(outil, entree, dossier) {
  const porte = decrireGestePorte(outil);
  if (porte) return porte;
  const fichier = String(entree?.file_path ?? entree?.path ?? '');
  const court = fichier ? path.relative(dossier, path.resolve(dossier, fichier)) : '';
  if (outil === 'Read') {
    if (/\.(png|jpe?g|webp)$/i.test(fichier)) return {icone: 'film', texte: `regarde ${/accroche/.test(court) ? 'l’ouverture de la vidéo' : /fin/.test(court) ? 'la fin de la vidéo' : 'les images de la vidéo'}`};
    if (/SKILL\.md|skills\//.test(fichier)) return {icone: 'outil', texte: `relit la compétence ${path.basename(path.dirname(fichier))}`};
    if (/reperes/.test(court)) return {icone: 'texte', texte: 'relit les repères des réseaux'};
    return {icone: 'texte', texte: `lit ${court || 'le dossier'}`};
  }
  if (outil === 'Skill') return {icone: 'outil', texte: `ouvre la compétence ${entree?.skill ?? entree?.name ?? ''}`.trim()};
  if (outil === 'WebSearch') return {icone: 'globe', texte: `cherche : ${String(entree?.query ?? '').slice(0, 90)}`};
  if (outil === 'WebFetch') { let hote = ''; try { hote = new URL(String(entree?.url)).hostname.replace(/^www\./, ''); } catch { /* adresse illisible */ } return {icone: 'globe', texte: `lit ${hote || 'une page'}`}; }
  if (outil === 'Write' || outil === 'Edit') return {icone: 'coche', texte: /donnees[\\/]/.test(court) ? 'range ce qu’elle a lu' : 'écrit sa réponse'};
  // Treg, en lecture : le profil du créateur
  const treg = /^mcp__(?:treg|claude_ai_Treg)__(\w+)$/.exec(outil);
  if (treg) {
    const id = String(entree?.endpoint_id ?? '');
    const reseau = {youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn'}[id.split('.')[0]];
    if (treg[1] === 'my_tools') return {icone: 'globe', texte: 'regarde quels réseaux sont reliés'};
    if (treg[1] !== 'call') return {icone: 'globe', texte: `prépare la lecture${reseau ? ` de ${reseau}` : ''}`};
    return {icone: 'globe', texte: /comments/.test(id) ? `lit des commentaires${reseau ? ` sur ${reseau}` : ''}` : /insights/.test(id) ? `lit les statistiques${reseau ? ` de ${reseau}` : ''}` : /profile/.test(id) ? `regarde ton compte${reseau ? ` ${reseau}` : ''}` : `lit tes vidéos${reseau ? ` sur ${reseau}` : ''}`};
  }
  if (outil === 'Bash') {
    const c = String(entree?.command ?? '');
    return {icone: /curl|ffmpeg/.test(c) ? 'film' : 'texte', texte: /curl/.test(c) ? 'télécharge des miniatures' : /ffmpeg/.test(c) ? 'tire des images d’une vidéo' : /python/.test(c) ? 'calcule ce qui a marché' : 'consulte le dossier'};
  }
  return {icone: 'etincelle', texte: 'réfléchit'};
}

/**
 * Lance une consultation. Renvoie tout de suite ; l'avancement se lit avec etatConseil(cle).
 *  cle         identifiant de la consultation (une seule à la fois par clé)
 *  dossier     le dossier préparé par Dérush (l'IA y travaille)
 *  consigne    la demande (envoyée comme message)
 *  systeme     les règles permanentes (ajoutées aux consignes de l'IA)
 *  competences les noms des compétences à relier
 *  web         true : l'IA peut chercher sur le web (les tendances)
 *  actualite   pour les études récentes, demande une recherche en direct si le web a été choisi
 *  treg        true : l'IA reçoit Treg, et lui seul, pour lire les comptes de l'humain (profil du créateur)
 *  terminal    true : l'IA a un terminal (télécharger des miniatures, calculer)
 *  attendu     le fichier JSON que l'IA doit écrire dans le dossier
 *  delaiMs     durée maximale, même si l'IA travaille encore
 *  silenceMs   si demandé, arrête aussi l'IA qui ne donne plus signe de vie
 *  valider     (objet) → objet nettoyé, ou lève une erreur si la réponse est inutilisable
 *  reponseComplete  facultatif : le fichier validé suffit-il même sans le signal de fin de l'IA ?
 */
export function lancerConseil({cle, dossier, consigne, systeme, competences = [], web = false, actualite = false, treg = false, terminal = false, porte = null, moteur = null, calculLocal = null, moteurImpose = false, qualite = 'soigne', choixMontage = null, attendu = 'reponse.json',
  delaiMs = 12 * 60000, silenceMs = 0, valider = (x) => x, reponseComplete = null, surFin = null}) {
  const deja = CONSEILS.get(cle);
  if (deja?.etat === 'en_cours') return deja;
  const c = {etat: 'en_cours', moteur: moteur ?? 'claude', debut: Date.now(), etapes: [], proc: null, annule: false};
  CONSEILS.set(cle, c);
  const noter = (icone, texte) => {
    const dernier = c.etapes.at(-1);
    if (dernier?.texte === texte) return;
    c.etapes.push({t: Math.round((Date.now() - c.debut) / 1000), icone, texte});
  };
  (async () => {
    if (calculLocal) {
      c.moteur = 'local';
      c.controleLocal = new AbortController();
      noter('texte', 'Gemma écrit le texte du prompteur sur cet ordinateur.');
      const r = await calculLocal(c.controleLocal.signal);
      if (c.annule) throw new Error('Rédaction arrêtée.');
      return valider(r);
    }
    const etats = await etatIA();
    if (c.annule) throw new Error('Arrêté.'); // arrêté pendant cette vérification : l'IA ne part pas
    const m = moteur && (moteurImpose || (IA[moteur] && etats[moteur]?.ok)) ? moteur : etats.choisi;
    const ia = etats[m];
    if (!ia?.ok) throw new Error(ia?.pourquoi ? `${ia.pourquoi} Ouvre Connexions pour brancher ton IA.` : 'Aucune IA n’est branchée. Ouvre Connexions pour brancher Claude, Codex ou Gemini.');
    c.moteur = m;
    const nom = IA[m].nom;
    if (treg && m === 'gemini') throw new Error('Avec Gemini, Dérush ne peut pas lire tes comptes (il n’a pas les outils Treg). Choisis Claude ou Codex pour cette analyse.');
    // Pour la veille, le même modèle et le même niveau ordinaire que dans le sélecteur.
    // Aucun mode persistant et aucun changement de compte pour une recherche.
    let modele = null, effort = null;
    if (choixMontage && moteur === m) {
      const {modeleChoisi, modelesCodexDuCompte} = await import('./modeles-ia.mjs');
      const liste = m === 'codex' ? await modelesCodexDuCompte(ia) : null;
      modele = modeleChoisi(m, choixMontage, liste);
      if (liste?.length && qualite === 'max') {
        const fiche = liste.find(x => x.id === modele) ?? liste[0];
        modele = fiche.id;
        effort = effortMaximumCodex(fiche.efforts);
      }
      if (c.annule) throw new Error('Arrêté.');
    }
    const reglage = reglageIA(m, qualite, modele, effort, ia.modeles ?? []);
    if (m === 'claude') reglage.modele = modeleClaudeServi(reglage.modele, ia.version);
    c.modele = reglage.modele;
    c.effort = reglage.effort;
    fs.mkdirSync(dossier, {recursive: true});
    const liees = relierCompetences(dossier, competences);
    const sortie = path.join(dossier, attendu);
    const lireReponse = () => {
      const fichier = fichierDeLIA(dossier, attendu, 4 * 1024 * 1024);
      // PowerShell peut ajouter une marque UTF-8 en tête du JSON.
      try { return fichier && JSON.parse(fs.readFileSync(fichier, 'utf8').replace(/^\uFEFF/, '')); }
      catch { return null; }
    };
    // Un brouillon, une réponse partielle ou une phrase du flux ne remplacent jamais une fin de tour.
    const reponsePrete = () => {
      if (!reponseComplete) return null;
      try {
        const brut = lireReponse();
        if (!brut || typeof brut !== 'object') return null;
        const r = valider(brut);
        return reponseComplete(r) ? r : null;
      } catch { return null; } // peut être en cours d'écriture
    };
    const regles = `${systeme}${porte && m === 'gemini' ? '\n' + guideGestesGemini : ''}\n\nCompétences reliées dans ce dossier : ${liees.join(', ') || 'aucune'}.\n`;
    fs.writeFileSync(path.join(dossier, 'CONSIGNES.md'), regles);
    fs.writeFileSync(path.join(dossier, 'AGENTS.md'), regles); // Codex et Gemini lisent ce fichier tout seuls
    // aucune clé : ici l'IA ne publie rien et ne fabrique rien (la clé Treg reste seulement quand l'appelant donne Treg)
    const compte = IA_COMPTES.includes(m) ? (ia.compte?.id ?? compteActif(m).id) : null;
    const env = {...envIA([DOSSIER_COMMANDES]), ...(compte ? envCompte(m, compte) : {})};
    for (const k of ['ELEVENLABS_API_KEY', ...(treg ? [] : ['TREG_TOKEN'])]) delete env[k];
    noter('etincelle', `${nom} ouvre le dossier`);

    const textes = [];
    let reponseRecuperee = null;
    let permisCodex = null; // les serveurs MCP que Dérush donne à Codex pour cette demande (aucun autre n'est toléré)
    const lancer = (args, entree = consigne) => new Promise((ok, ko) => {
      if (c.annule) return ko(new Error('Arrêté.')); // arrêté avant le lancement, ou entre deux lancements
      // Si un connecteur interdit a fait repartir Claude, rien du premier essai ne vaut pour le second.
      fs.rmSync(sortie, {force: true});
      textes.length = 0;
      const lireGemini = lecteurGemini();
      const {cmd, prefixe} = commandeLancement(ia.chemin);
      const l = preparerLancement(cmd, [...prefixe, ...args], {cwd: dossier, env, stdio: ['pipe', 'pipe', 'pipe'], detached: !WINDOWS, windowsHide: true});
      const proc = spawn(l.cmd, l.args, l.options);
      c.proc = proc;
      garderEveille(proc.pid);
      let tampon = '';
      let err = '';
      let fin = null;
      let intrus = null;
      let limite = null;
      const interrompre = (cause) => {
        if (limite || fin || intrus || c.annule) return;
        limite = cause;
        arreterArbre(proc);
      };
      const garde = setTimeout(() => interrompre('duree'), delaiMs);
      const silence = silenceMs ? setTimeout(() => interrompre('silence'), silenceMs) : null;
      // Une commande peut rester ouverte même sans annoncer la fin du tour. Après une minute sans geste,
      // vérifier la réponse, puis la relire à la fermeture, une fois que l'IA n'écrit plus.
      const relecture = reponseComplete ? setInterval(() => {
        if (!fin && !limite && !intrus && !c.annule && reponsePrete()) interrompre('reponse');
      }, 60000) : null;
      const avancer = () => {
        if (fin || limite || intrus || c.annule) return;
        silence?.refresh();
        relecture?.refresh();
      };
      const desarmer = () => { clearTimeout(garde); clearTimeout(silence); clearInterval(relecture); };
      // Sa réponse est là : une commande restée ouverte derrière l'IA (vu avec Codex 0.177, qui ne se fermait pas après
      // son tour) ne fait pas attendre plus de 20 secondes, et ne devient pas « a mis trop de temps ».
      let gardeFin = null;
      const tourFini = () => {
        desarmer();
        gardeFin ??= setTimeout(() => { if (proc.exitCode == null) arreterArbre(proc); }, /^\d+$/.test(process.env.DERUSH_GARDE_FIN_MS ?? '') ? Number(process.env.DERUSH_GARDE_FIN_MS) : 20000);
      };
      // Node décode lui-même : un caractère accentué coupé entre deux morceaux attend sa fin au lieu de devenir « �� »
      proc.stdout.setEncoding('utf8');
      proc.stderr.setEncoding('utf8');
      const lireFlux = (d) => {
        tampon += d;
        let i;
        while ((i = tampon.indexOf('\n')) >= 0) {
          const ligne = tampon.slice(0, i);
          tampon = tampon.slice(i + 1);
          let j;
          try { j = JSON.parse(ligne); } catch { continue; }
          // « null », un nombre : du JSON, mais pas un événement (le lire levait une erreur ici, qui arrêtait tout Dérush)
          if (!j || typeof j !== 'object') continue;
          if (m === 'claude') {
            // garde : un connecteur du compte Claude ne doit jamais être là (aucun n'est donné ici)
            if (j.type === 'system' && j.subtype === 'init') {
              const vus = (j.mcp_servers ?? []).filter((s) => !['needs-auth', 'failed', 'disabled'].includes(s.status)).map((s) => s.name).filter((n) => !(treg && NOMS_TREG.includes(n)) && !(porte && n === 'derush'));
              if (vus.length) { intrus = vus; arreterArbre(proc); }
              const t = treg ? (j.mcp_servers ?? []).find((s) => NOMS_TREG.includes(s.name)) : null;
              if (t) noterConnecteurTreg(['connected', 'pending'].includes(t.status) ? 'connecte' : /auth/i.test(t.status) ? 'a_autoriser' : 'echec');
            }
            const blocs = Array.isArray(j.message?.content) ? j.message.content : [];
            if (j.type === 'user' && blocs.some((b) => b?.type === 'tool_result')) avancer();
            if (j.type === 'assistant') {
              for (const b of blocs) {
                if (b?.type === 'tool_use') { avancer(); const x = decrire(b.name, b.input ?? {}, dossier); noter(x.icone, `${nom} ${x.texte}`); }
                if (b?.type === 'text' && typeof b.text === 'string' && b.text.trim()) { avancer(); textes.push(b.text.trim()); }
                if (b?.type === 'thinking') avancer();
              }
            }
            if (j.type === 'result') { fin = j; tourFini(); }
          } else if (m === 'gemini') {
            const e = lireGemini(j);
            if (e.geste || e.texte || (j.event === 'step_update' && j.step_update?.text_delta)) avancer();
            if (e.geste) { const x = decrire(e.geste.outil, e.geste.entree, dossier); noter(x.icone, `${nom} ${x.texte}`); }
            if (e.texte) textes.push(e.texte);
            if (e.fin) {
              if (e.fin.reponse) textes.push(e.fin.reponse);
              // rien n'a été dit et une action a été refusée (sans écran, agy ne peut pas demander) : c'est un échec
              const refus = !textes.length && e.fin.refus?.length ? `${nom} n’a pas eu le droit de ${e.fin.refus.map(refusGemini).join(', ')}.` : null;
              fin = e.fin.erreur || refus ? {erreur: e.fin.erreur ?? refus} : {ok: true};
              tourFini();
            }
          } else {
            const e = lireEvenementCodex(j);
            // garde : Codex ne se sert que des connecteurs donnés ici (la porte, Treg), jamais d'une application de
            // son compte ChatGPT ni d'un plugin de l'app Codex
            if (e.connecteur && permisCodex && !permisCodex.has(e.connecteur)) { if (!intrus) { intrus = [e.connecteur]; arreterArbre(proc); } continue; }
            if (e.geste || e.texte || (j.type === 'item.completed' && ['command_execution', 'reasoning'].includes(j.item?.type))) avancer();
            if (e.geste) { const x = decrire(e.geste.outil, e.geste.entree, dossier); noter(x.icone, `${nom} ${x.texte}`); }
            if (e.texte) textes.push(e.texte);
            if (e.erreur) { fin = {erreur: e.erreur}; tourFini(); }
            if (e.fin) { fin = fin ?? {ok: true}; tourFini(); }
          }
        }
      };
      proc.stdout.on('data', lireFlux);
      // Une erreur ou une fin de tour sans retour à la ligne doit aussi précéder la récupération du fichier.
      proc.stdout.on('end', () => { if (tampon) lireFlux('\n'); });
      proc.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
      proc.on('error', (x) => { desarmer(); clearTimeout(gardeFin); ko(new Error(`${nom} n’a pas pu se lancer : ${x.message}`)); });
      proc.on('close', (code) => {
        desarmer();
        clearTimeout(gardeFin);
        if (c.annule) return ko(new Error('Arrêté.'));
        if (intrus) return ok({intrus});
        if (fin?.erreur) return ko(new Error(String(fin.erreur).slice(0, 400)));
        if (m === 'claude' && fin?.is_error) return ko(new Error(String(fin.result ?? 'Claude n’a pas pu répondre.').slice(0, 400)));
        if (limite && !fin) {
          reponseRecuperee = reponsePrete();
          if (reponseRecuperee) return ok({fin});
          if (limite === 'reponse') return ko(new Error(`La réponse de ${nom} n’est plus lisible. Réessaie.`));
          c.tropLong = true;
          if (limite === 'silence') return ko(new Error(`${nom} n’a donné aucun signe d’activité pendant ${direAttente(silenceMs)}. Dérush a arrêté la demande.`));
          return ko(new Error(`${nom} n’a pas terminé dans le temps prévu (${direAttente(delaiMs)}). Dérush a arrêté la demande.`));
        }
        if (!fin && code !== 0) return ko(new Error(`${nom} s’est arrêté sans répondre${err.trim() ? ` : ${err.trim().split('\n').slice(-2).join(' ').slice(0, 300)}` : ` (code ${code})`}.`));
        ok({fin});
      });
      proc.stdin.on('error', () => { /* l'IA s'est arrêtée avant de lire */ });
      proc.stdin.end(entree);
    });

    if (m === 'claude') {
      const base = ['-p', '--model', reglage.modele, '--effort', reglage.effort, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'auto', '--permission-prompts', 'none'];
      const outils = ['--append-system-prompt-file', path.join(dossier, 'CONSIGNES.md'), '--tools', 'Read', 'Write', 'Skill', ...(terminal ? ['Bash'] : []), ...(web ? ['WebSearch', 'WebFetch'] : [])];
      if (treg) {
        // Treg seul : par la clé s'il y en a une, sinon par le connecteur du compte Claude. Tout autre connecteur est
        // refusé par son nom ; s'il en apparaît un nouveau, on l'ajoute aux refusés et on relance (comme pour un montage).
        const f = path.join(dossier, '.derush-reglages.json');
        const cfg = configTregClaude(dossier);
        let noms = [...new Set([...refuses(), NOM_CONNECTEUR])].filter((n) => !NOMS_TREG.includes(n));
        for (let essai = 1; ; essai++) {
          fs.writeFileSync(f, JSON.stringify(reglagesClaudeTreg(noms)));
          const r = await lancer([...base, '--settings', f, ...(cfg ? ['--mcp-config', cfg] : []), ...outils]);
          if (!r.intrus) break;
          if (essai >= 4) throw new Error('Claude a démarré avec des connecteurs de ton compte que Dérush ne lui donne pas ici. Réessaie dans un instant.');
          refuser(r.intrus);
          noms = [...new Set([...noms, ...r.intrus])];
        }
      } else {
      // la porte des IA (Dérush 12) : le seul serveur MCP donné, et ses outils permis sans question
      const mcp = porte ? {mcpServers: {derush: {command: porte.command, args: porte.args, env: {DERUSH_PORTE_IA: porte.nom ?? nom}}}} : {mcpServers: {}};
      const permis = porte ? ['--allowedTools', 'mcp__derush'] : [];
      let r = await lancer([...base, '--strict-mcp-config', '--mcp-config', JSON.stringify(mcp), ...permis, ...outils]);
      if (r.intrus) {
        // des connecteurs du compte sont apparus malgré tout : on les refuse par leur nom, et on relance une fois
        const f = path.join(dossier, '.derush-reglages.json');
        fs.writeFileSync(f, JSON.stringify({deniedMcpServers: r.intrus.map((n) => ({serverName: n})), permissions: {deny: r.intrus.map((n) => `mcp__${n.replace(/[^a-zA-Z0-9_-]/g, '_')}`)}}));
        r = await lancer([...base, '--strict-mcp-config', '--mcp-config', JSON.stringify(mcp), ...permis, '--settings', f, ...outils]);
        if (r.intrus) throw new Error('Claude a démarré avec des connecteurs de ton compte que Dérush ne lui donne pas ici. Réessaie dans un instant.');
      }
      }
    } else if (m === 'codex') {
      // comme pour un montage (lib/claude.mjs) : sous Windows, le bac à sable de Codex pose un droit d'écriture sur son
      // dossier ; sur un disque qui n'en garde pas (FAT32, exFAT), il refuse ensuite toutes ses commandes, et l'avis
      // échouait au bout de plusieurs minutes sans dire pourquoi
      if (!gardeLesDroits(dossier)) throw new Error('Codex ne peut pas donner cet avis : le projet est rangé sur un disque en FAT32 ou en exFAT (une clé, un disque externe, le lecteur de Google Drive), où Windows ne garde pas les droits d’accès dont le bac à sable de Codex a besoin. Range le projet sur le disque de l’ordinateur, ou choisis Claude.');
      const toml = (x) => JSON.stringify(String(x));
      const mcpPorte = porte ? ['-c', `mcp_servers.derush.command=${toml(porte.command)}`, '-c', `mcp_servers.derush.args=[${porte.args.map(toml).join(', ')}]`,
        '-c', `mcp_servers.derush.env={DERUSH_PORTE_IA=${toml(porte.nom ?? 'ChatGPT')}}`, '-c', 'mcp_servers.derush.tool_timeout_sec=300', '-c', 'mcp_servers.derush.startup_timeout_sec=30'] : [];
      const mcpDonnes = [...(treg ? argsCodexTreg() : []), ...mcpPorte];
      permisCodex = serveursDonnes(mcpDonnes);
      // les plugins de l'app Codex, les applications du compte ChatGPT et sa mémoire : coupés ici aussi
      const args = argsCodex({session: null, reglage, ecrits: [], reseau: !!(web || terminal || treg || porte), sansImages: !web && !terminal && !treg && !porte,
        aCouper: connecteursCodex(path.join(maisonCodex(compte), 'config.toml')), eteindre: await fonctionsACouper(ia.chemin, ia.version), mcp: mcpDonnes});
      if (web && (choixMontage || actualite)) args.splice(1, 0, '-c', 'web_search="live"');
      const r = await lancer(args);
      if (r.intrus) throw new Error(`Codex a voulu se servir de « ${r.intrus[0]} », un connecteur de ton compte ChatGPT que Dérush ne lui donne pas ici : Dérush l’a arrêté. Réessaie.`);
    } else {
      if (porte) {
        if (!porte.gestes) throw new Error('Ouvre la fenêtre du projet pour monter avec Gemini.');
        c.gestes = ouvrirGestesGemini(dossier, porte.gestes);
        Object.assign(env, c.gestes.env);
      }
      // Gemini : la consigne passe en argument (agy ne lit pas l'entrée standard), dans son bac à sable, avec des
      // permissions pour cette seule demande : écrire dans ce dossier, lire les outils de Dérush, et le web s'il est donné
      Object.assign(env, envGemini(env));
      await lancer(argsGemini({demande: consigne, modele: reglage.modele, reglages: reglagesGemini({ecrits: [dossier, os.tmpdir()], lus: outilsLisibles(), web})}), '');
    }

    // la réponse : le fichier demandé, sinon le JSON de son dernier message
    if (reponseRecuperee) return reponseRecuperee;
    let reponse = lireReponse();
    if (!reponse || typeof reponse !== 'object') reponse = extraireJson(textes.slice().reverse().join('\n\n'));
    if (!reponse || typeof reponse !== 'object') throw new Error(`${nom} n’a pas rendu de réponse lisible. Réessaie.`);
    return valider(reponse);
  })().then((reponse) => {
    c.reponse = reponse;
    c.etat = 'fini';
  }, (e) => {
    c.erreur = e?.message ?? String(e);
    c.etat = 'erreur';
  }).finally(() => {
    c.gestes?.fermer();
    c.fin = Date.now();
    c.proc = null;
    try { surFin?.(c.etat === 'fini' ? null : new Error(c.erreur), c.reponse ?? null, c); } catch { /* l'appelant gère */ }
  });
  return c;
}
