// Le format de création est un choix. Pour une ancienne livraison, on se sert
// aussi de sa durée et de sa destination, jamais de la longueur d'un rush.
import {GENRES_LONGS, genreLong} from './commun.mjs';
import {consignesJeu} from './feat.mjs';

export function filmLong(d, info = {}) {
  if (info.duree > 180) return true;
  if (d.mode === 'extraits') return false;
  if (d.mode === 'longue') return true;
  const destination = String(d.brief?.plateformes ?? '');
  return info.largeur > info.hauteur && /youtube/i.test(destination) && !/shorts?|tiktok|reels?/i.test(destination);
}

// Chaque ligne décrit ce qui fait avancer ce genre de film. Les temps restent
// libres (un geste, un témoignage ou une mesure musicale se terminent en entier).
const genres = {
  vlog: ['trend', 'Un moment vécu', 'Le trajet et son enjeu', 'Une rencontre', 'Ce qui change sur place', 'Le retour',
    'Suis une personne et un désir. Relie les lieux par un son, un regard ou une carte brève. Préserve les réactions et le son du lieu. Ne fabrique ni chronologie ni dialogue.'],
  documentaire: ['cinema', 'La question', 'La situation de départ', 'Le terrain', 'Le contrechamp', 'Ce que l’on sait',
    'Situe les dates et les personnes. Croise témoignage, archive attribuée et observation. Distingue faits, reconstitution, hypothèses et points de désaccord. Laisse la conclusion ouverte si nécessaire.'],
  science: ['explication', 'Le paradoxe', 'L’intuition à tester', 'L’expérience', 'La limite du modèle', 'Le résultat expliqué',
    'Pose une question vérifiable. Alterne exemple concret et schéma progressif. Une unité par axe, une échelle honnête, un temps de lecture. Montre ce qui réfuterait l’explication et cite les sources.'],
  cours: ['explication', 'Le résultat', 'Les prérequis', 'La démonstration', 'Une erreur fréquente', 'L’essai autonome',
    'Fais voir le résultat puis chaque geste indispensable à vitesse lisible. Zoome seulement sur le détail utile. Donne un moyen de contrôler chaque étape, puis une application à refaire.'],
  fitness: ['evenement', 'La séance en un regard', 'La mise en route', 'Le premier enchaînement', 'La progression', 'Le retour au calme',
    'Respecte la séance donnée et son temps réel, repos compris. Garde le corps, les appuis et les transitions visibles. Annonce le geste suivant avant la bascule. Calibre le compte à rebours sur les images, sans accélérer les séries ni inventer de conseil médical.'],
  feat: ['humour', 'Le pari entre invités', 'La règle en situation', 'Le premier doute', 'La décision', 'La révélation et les réactions',
    'Fais jouer le public. Pose la question, laisse voir les indices et les choix des invités. Respecte ce que chacun sait à chaque étape. Garde le rire, le silence ou la réplique qui suit. Un regard peut suffire à relancer la manche.'],
  defi: ['humour', 'Le défi', 'Les règles', 'Le premier essai', 'Le retournement', 'Le verdict',
    'Affiche les règles et le score quand ils changent. Coupe sur les décisions et les conséquences. Préserve les réactions et la préparation des gags. Aucune fausse urgence.'],
  podcast: ['podcast', 'Une réponse intrigante', 'La question de départ', 'L’expérience vécue', 'La contradiction', 'Le dernier mot',
    'Restitue la question et le contexte. Garde le sens et les silences des invités. Coupe vers la personne qui écoute au moment de la réaction. Identifie les intervenants une fois.'],
  cuisine: ['cuisine', 'Le résultat attendu', 'Les ingrédients et outils', 'Le geste décisif', 'La transformation', 'Le test final',
    'Respecte la continuité des mains, indique les ellipses et les quantités vérifiées. Raccorde par le son de la matière. Fais voir le signe concret que chaque étape est terminée.'],
  essai: ['produit', 'La décision à prendre', 'Les critères', 'Le test en situation', 'Les compromis', 'Pour quel usage',
    'Compare à conditions égales. Montre les limites, les mesures et les liens commerciaux éventuels. Une synthèse par critère, puis une conclusion par type de public.'],
  jeu: ['jeu', 'L’enjeu de la partie', 'Les contraintes', 'Le premier obstacle', 'La décision', 'Le résultat',
    'Rends la stratégie et les échecs compréhensibles. Garde le score, l’interface et la synchronisation du joueur. Marque les ellipses, reviens à la vitesse réelle sur l’action décisive.'],
  fiction: ['cinema', 'Le point de vue', 'Le désir', 'L’obstacle', 'Le choix', 'La conséquence',
    'Préserve les axes, regards et continuités sonores. Oriente le spectateur par les actions. Règle la tension à la durée des plans et à la place du silence. Aucun appel à agir au milieu du récit.'],
  musique: ['musique', 'Le motif', 'L’entrée en scène', 'Le développement', 'La variation', 'La résolution',
    'Préserve le phrasé, la synchronisation des gestes et la dynamique. Fais évoluer les angles par motifs, laisse vivre un plan tenu. Respecte les droits musicaux et la fin acoustique.'],
  face: ['face', 'Le point de départ', 'La question', 'Le cas concret', 'Ce qui surprend', 'La réponse',
    'Fais avancer une idée par exemple. Intercale une preuve visuelle sur les mots clés, conserve les hésitations porteuses de sens. Varie l’échelle uniquement si le propos change.'],
  sport: ['evenement', 'L’enjeu', 'Le terrain', 'La montée en tension', 'Le tournant', 'Les réactions',
    'Garde la géographie et le sens des déplacements. Distingue direct, ralenti et reprise. Appuie la bascule sur le son du terrain et montre les réactions sans modifier le score.'],
  libre: ['libre', 'La promesse', 'Le contexte', 'Une première réponse', 'Le tournant', 'La conclusion',
    'Choisis le fil adapté à cette matière. Alterne découverte, démonstration et respiration. Chaque chapitre apporte une information, une émotion ou une conséquence nouvelle.'],
};

export function directionLongue(brief) {
  const genre = genreLong(brief);
  const [impact, ...parcours] = genres[genre];
  const conseil = parcours.pop();
  return {genre, nom:GENRES_LONGS[genre], impact, parcours, conseil};
}

export const ACTIONS_LONGUES = {
  aucune: 'Aucune invitation', abonnement: 'S’abonner pour la suite', partage: 'Partager avec un proche',
  commentaire: 'Répondre à une question', suite: 'Voir un autre épisode', boost: 'Booster si disponible',
};

// Exemples éditables, disponibles sans IA. La personne décide si la phrase
// suffit dans la description ou si elle doit faire partie de la voix.
const suggestions = {
  vlog: ['suivre nos prochaines escapades', 'Tu prépares ce voyage à deux ? Envoie cet itinéraire à la personne qui part avec toi.', 'À quelle étape tu aurais pris un autre chemin ?'],
  documentaire: ['retrouver nos prochaines enquêtes de terrain', 'Si tu connais quelqu’un qui a vécu cette histoire, partage ce film avec cette personne.', 'Quel témoignage a changé ton regard sur le sujet ?'],
  science: ['explorer d’autres questions comme celle-ci', 'À qui tu as déjà essayé de l’expliquer ? Envoie-lui cette démonstration.', 'Avant l’expérience, quel résultat tu attendais et pourquoi ?'],
  cours: ['apprendre la suite pas à pas', 'Tu connais quelqu’un qui bloque à cette étape ? Envoie-lui ce passage.', 'À quelle étape ton résultat devient-il différent du mien ?'],
  fitness: ['retrouver les prochaines séances', 'Envie de refaire cette séance à deux ? Partage-la avec ton partenaire.', 'Quel enchaînement aimerais-tu revoir plus lentement ?'],
  feat: ['jouer avec les prochains invités', 'Envoie cette manche à un ami sans lui donner la réponse. Vous aviez fait le même choix ?', 'Quel détail t’a fait changer d’avis pendant la partie ?'],
  defi: ['voir nos prochains défis', 'Envoie le défi à la personne qui pourrait battre ce score.', 'Quelle règle tu changerais pour la prochaine manche ?'],
  podcast: ['écouter les prochains entretiens', 'Si cette réponse te rappelle une conversation, partage l’entretien avec la personne qui y était.', 'Quelle question aurais-tu posée à ma place ?'],
  cuisine: ['refaire d’autres recettes avec moi', 'Avec qui tu aimerais partager ce plat ? Envoie-lui la recette.', 'Quelle étape te pose le plus de difficultés quand tu la refais ?'],
  essai: ['suivre nos prochains essais', 'Tu connais quelqu’un qui hésite encore ? Partage-lui ce comparatif.', 'Pour ton usage, quel critère ferait la différence ?'],
  jeu: ['suivre mes prochaines parties', 'Envoie cette partie à la personne avec qui tu tenterais cette stratégie.', 'À quel moment tu aurais changé de stratégie ?'],
  fiction: ['découvrir nos prochains films', 'Si ce film t’a fait penser à quelqu’un, tu peux le lui envoyer.', 'Quelle scène t’est restée après le générique ?'],
  musique: ['écouter les prochaines sessions', 'Tu connais quelqu’un qui aimerait ce son ? Fais-lui écouter ce passage.', 'Quel passage tu as eu envie de réécouter ?'],
  face: ['retrouver mes prochaines histoires', 'Si cette histoire te rappelle quelqu’un, tu peux la lui envoyer.', 'Ça t’est déjà arrivé ? Raconte-moi ce que tu as fait à ce moment-là.'],
  sport: ['revivre les prochaines rencontres', 'Partage cette action avec la personne qui regardait le match avec toi.', 'Pour toi, à quel moment la rencontre a basculé ?'],
  libre: ['retrouver les prochaines vidéos', 'Si ce passage peut servir à quelqu’un que tu connais, envoie-le-lui.', 'Quelle question voudrais-tu qu’on creuse ensemble ?'],
};

export function exemplesInvitations(genre) {
  const [suite,partage,commentaire]=suggestions[genreLong({genre_long:genre})];
  return {aucune:'',abonnement:'Si tu veux '+suite+', abonne-toi.',partage,commentaire,
    suite:'Tu peux continuer avec la vidéo qui s’affiche à l’écran.',
    boost:'Si le bouton Boost apparaît et que tu veux faire découvrir cette vidéo, tu peux l’utiliser.'};
}

export const INVITATIONS = {
  aucune: '',
  abonnement: 'Annonce précisément ce que l’on verra dans le prochain épisode avant de proposer de s’abonner.',
  partage: 'Invite à envoyer ce passage à la personne à qui il serait utile. Explique pourquoi.',
  commentaire: 'Pose une question précise à laquelle on peut répondre par une expérience ou un choix.',
  suite: 'Relie la réponse obtenue à une vidéo existante. Ne crée ni adresse ni épisode fictif.',
  boost: 'Dis « Si le bouton Booster apparaît et que tu veux faire découvrir ce film, tu peux l’utiliser. » Vérifie l’éligibilité de la chaîne et de la vidéo. Ne promets aucun effet sur les recommandations.',
};

export const reglesLongues = [
  'Construis le film autour d’une promesse que les images peuvent tenir. Compare deux ouvertures. Dans les 30 premières secondes, fais comprendre ce que le titre et la miniature laissent attendre, sans révéler toute la réponse.',
  'Découpe en chapitres par évolution du récit. Pour chacun, prépare une entrée, une preuve ou une action, une conséquence et un raccord image ou son. Évite les résumés qui répètent et les relances artificielles.',
  'Monte d’abord les voix, les gestes et le son direct. Juge la progression au début, au milieu et à la fin. Laisse respirer les moments forts. Ne vise aucune fréquence universelle de coupe ou de zoom.',
  'Une animation montre un trajet, une évolution ou une explication difficile à filmer. Dessine-la en étapes sur la phrase utile, garde le résultat lisible puis reviens au réel. Préserve la hiérarchie, la palette et les marges du film.',
  'Place les extraits crédités au moment où le commentaire les éclaire. Conserve leur crédit lisible en bas, sans le rogner ni le couvrir. Mentionne chaque auteur, titre, licence éventuelle et URL dans la description. Les références de style restent des références.',
  'Résous la promesse avant la sortie. Une seule invitation utile après un bénéfice réel, si le genre s’y prête. Laisse une zone libre pour un éventuel écran de fin. Ne promets ni portée ni abonnement.',
];

export function recetteLongue(brief) {
  const {nom, parcours, conseil} = directionLongue(brief);
  return {type:'longue', nom:'YouTube · '+nom, pour:conseil,
    etapes:[
      {titre:'Écriture', fais:'Lis les intentions. Adapte cette progression à tes sources. '+parcours.join(' → ')+'.', verifie:'Chaque chapitre change quelque chose et s’appuie sur la matière disponible.'},
      {titre:'Montage', fais:'Assemble puis relis chapitre par chapitre. Note les plans, les voix et les durées réelles. Garde une version complète avant les retouches.', verifie:'La durée cible vient du brief. Préserve les transitions entre chapitres et le sens des prises.'},
      {titre:'Contrôle', fais:'Vérifie le film complet, les raccords et la conclusion. Reprends les passages faibles avant livraison.', verifie:'Le MP4 se lit jusqu’au bout, le son reste synchrone et les crédits sont visibles.'},
    ], regles:reglesLongues, reussite:['La conclusion répond à l’ouverture.', 'Le titre, la description, les sources et les temps des chapitres correspondent au rendu final.']};
}

export function guideFilm(brief,script) {
  const r = recetteLongue(brief);
  return [
    '# '+r.nom, '', r.pour, '', '## La méthode', '',
    ...r.etapes.map(e=>'**'+e.titre+'** — '+e.fais+' '+e.verifie), '',
    ...r.regles, '',
    ...(genreLong(brief)==='feat'?['## Feat and fun',consignesJeu(script?.plateau?.regard),'']:[]),
    'Pour les rushes de longue durée, commence par leur index et leurs transcriptions. Reviens aux images, au son et aux paroles autour de chaque sélection. Vérifie les raccords avant, pendant et après les changements de chapitre.',
    'Dans le catalogue des effets, chapitre-film affiche le titre d’une nouvelle partie sur le plan, mention-film identifie une personne ou une archive, comparaison-film compare deux valeurs à partir de zéro avec la même unité et la même source. Choisis seulement ce qui aide à comprendre. Lis les réglages, vérifie les chiffres, la lisibilité et la durée. Pour chaque lien public utilisé dans un effet, répète la référence dans les sources du film.',
    'Tiens à jour coupes.json et rendu/timeline.json. Pour un travail de plusieurs heures, garde un point de reprise dans rendu/avancement.md après chaque chapitre (temps, décisions, fichiers achevés, suite). Sur une reprise, vérifie ces repères contre les sources et le brief actuel.',
    ...(script?['Pour un montage par parties, pars du champ suivi.modele dans .derush/film.json pour écrire rendu/avancement.md. Conserve sa première ligne et tous les numéros. Marque [>] devant le numéro de la seule partie en cours, [x] pour une partie montée et relue, [ ] pour les autres. Ajoute tes notes après le numéro sur la même ligne ou en dessous. Mets à jour le fichier entier à chaque étape. Un numéro coché ne prouve pas qu’un MP4 complet a été livré.']:[]),
    'Relis le MP4 avec derush-controle rendu/final.mp4 --film. Ajoute --instants suivi des secondes des raccords du film terminé, séparées par des virgules. Au-delà de 15 minutes, ajoute --raccords pour relire toutes les coupes image par image. Regarde les planches et vérifie les passages signalés sur le MP4 avant toute correction.',
    'Pour un rendu coûteux, essaie les scènes complexes sur quelques images avec remotion/images.mjs ou avec les aperçus de la timeline. Vérifie le mix des voix, les sons d’ambiance, les illustrations, les unités, les sous-titres demandés et les sources à taille réelle. Contrôle le début, chaque jonction, les passages à risque et le dernier plan du MP4 livré. Distingue ce que tu as échantillonné de ce que tu as regardé ou écouté en entier.',
    'Si tu livres un film, joins une fiche YouTube dans rendu/livraison/annexes/description.md avec titre, résumé, chapitres aux temps du montage final et toutes les sources. Pour les sources ajoutées en dehors des médias du projet, fournis également rendu/sources.json au format décrit dans la demande. Aucune publication automatique.',
    'Pour que Dérush reprenne directement tes textes dans sa fenêtre, écris aussi rendu/fiche-youtube.json. Forme attendue [{"video":"final.mp4","titre":"","description":"","chapitres":[{"debut":0,"titre":""}],"sources":[{"titre":"","auteur":"","url":"https://…","licence":""}]}]. Un objet par vidéo, avec le nom exact du fichier. Dans description, écris seulement la présentation. Le logiciel ajoute les chapitres et les sources.',
    'Pour les chapitres, reprends en priorité les marqueurs chapitre_youtube choisis par la personne, en recalant chaque repère sur le rendu. Garde les autres noms de marqueurs privés. Les débuts sont en secondes du fichier livré. Au moins trois chapitres à partir de zéro, dix secondes au moins chacun, dernier compris. Sans temps sûrs, laisse le tableau vide.',
  ].join('\n');
}
