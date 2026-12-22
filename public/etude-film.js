// Relevé du 22 décembre 2026. Pour les mesures et leurs limites, voir
// docs/ETUDE-YOUTUBE.md. Aucun appel réseau tant que la personne n'ouvre
// pas elle-même une référence. Les conseils sont des propositions originales.
const cas={
  vlog:[
    ['zTHXWPeJnNA','Abroad in Japan · Un défi à vélo','Le titre annonce la distance et la durée. Du premier au quatorzième jour, les repères suivent les étapes du trajet.',
      'Au premier imprévu, replace le spectateur sur une carte. Reviens à la personne au moment de la décision, puis montre ce qui change.'],
    ['DBVAAnq1dHo','Japon en quatorze jours · Le guide pratique','Même pays et même durée de voyage, avec des chapitres par destination. On peut entrer à Osaka à 40:40 ou à Tokyo à 52:03.',
      'Donne au début de cette étape un détail qui aide à faire le trajet. Montre le repère sur place et conserve le son du lieu.'],
    ['8fMOiTrBDnE','ChelseaBytes · La visite d’un parc','Sur la copie étudiée, 44 changements francs en 16 min 52 s. Les planches montrent la visiteuse, ses gestes puis des détails du décor et du repas.',
      'Fais commencer la découverte sur le regard ou la main qui désigne un détail. Laisse la réaction se terminer avant de changer de lieu.',true],
  ],
  documentaire:[
    ['vgJ7qs0x6FY','NASA · Le centre Goddard','125 changements francs sur environ vingt minutes, aucun détecté dans les trente premières secondes. Les planches passent des installations aux personnes et aux écrans de retransmission.',
      'Relie une phrase de témoin à l’image datée qui permet de la comprendre. Laisse le son faire le raccord et reviens au témoin.',true],
    ['wrFsapf0Enk','Inoxtag · Kaizen','La présentation associe un objectif, l’Everest, à une année de préparation.',
      'Fais voir la difficulté de départ et date le prochain essai. Conserve une étape où le résultat reste incertain.'],
  ],
  science:[
    ['nr5Pj6GQL2o','NASA · Le relief de la Lune','Un seul changement franc détecté en près de cinq minutes. Le globe, le relief puis les cartes se répondent par le mouvement et les changements d’échelle.',
      'Fais partir le schéma de l’image réelle. Transforme une seule grandeur à la fois, garde l’unité visible puis reviens au phénomène.',true],
    ['5AuQK470PKY','Veritasium · L’entropie en italien','Les chapitres relient la question du Soleil à 00:59, Carnot à 02:16 puis la flèche du temps à 11:23.',
      'Montre une observation qui semble contredire l’intuition du début. Reprends la même image après l’explication pour la résoudre.'],
  ],
  cours:[
    ['2WtPyqwTLKM','Harvard · Apprendre avec Scratch','Le cours de CS50 est balisé par notions et exercices. À partir de 1:09:21, les chapitres présentent Scratch puis plusieurs programmes.',
      'Montre une version qui fonctionne, puis refais une seule étape. Laisse le résultat lisible avant de passer à l’étape suivante.'],
  ],
  fitness:[
    ['IBzVEpiIbjQ','Brain Education TV · Une séance guidée','Aucun changement franc détecté en treize minutes. Le cadre permet de suivre le passage de la position assise au sol puis le retour.',
      'Garde le mouvement et la pause à vitesse réelle. Préviens du changement avant qu’il arrive, sans masquer les points d’appui.',true],
    ['UItWltVZZmE','Pamela Reif · Débuter sans matériel','L’intitulé précise le niveau et le matériel. La description annonce des exercices de trente secondes.',
      'Place un repère de durée vérifié sur l’image, assez loin du corps pour que le mouvement reste lisible.'],
  ],
  feat:[
    ['mqBn7jJ_p08','Squeezie · Le Pire Date','De 17:18 à 17:38, on retrouve la table, un signal rouge, les trois témoins sur le canapé puis l’un d’eux en gros plan.',
      'Fais voir le détail qui change la situation. Montre ensemble les personnes qui réagissent, puis isole celle qui apporte une nouvelle lecture.',false,1038],
    ['k-x7rTbrtTk','Squeezie · Le doute avant le vote','À 25:31, 25:36 et 25:41, on passe du visage aux mains du candidat puis aux deux personnes qui l’observent.',
      'Si un geste éclaire une réponse, ouvre le cadre pour le voir. Garde la même prise de son et passe aux regards au moment du doute.',false,1531],
    ['dWbPdqns5Xk','Squeezie · La réaction après le verdict','Le verdict est demandé vers 21:34. Les échanges continuent jusqu’à l’arrivée du groupe suivant, annoncée vers 22:22.',
      'Laisse les invités comprendre ce qui les a trompés. Reviens une fois sur l’indice déjà visible si cela rend la réaction plus drôle.',false,1294],
  ],
  defi:[['OR0JMeZCayQ','Un quiz avec des invités','La question du titre annonce à la fois la règle et le groupe qui va jouer.',
    'Montre une première manche qui fait comprendre le jeu. Actualise le score après la réponse et garde la réaction.']],
  podcast:[['U9DyHthJ6LA','Hot Ones · Gordon Ramsay','L’entretien et une épreuve de difficulté croissante se déroulent ensemble.',
    'Pose la question dans son contexte, garde la réponse en entier et choisis le contrechamp au moment d’une vraie réaction.']],
  cuisine:[['G8xELw231qs','Nick DiGiovanni · La cuisson','Le chapitrage indique les gestes. L’assaisonnement se retrouve à 04:20. La présentation invite à réagir si la démonstration a apporté quelque chose.',
    'Montre le signe visuel ou sonore qui permet de réussir le geste. Demande à quelle étape le résultat change chez le spectateur.']],
  essai:[['sfyL4BswUeE','Marques Brownlee · Smartphones','Le chapitrage sépare photo à 06:09, batterie à 14:16 et verdict à 28:15.',
    'Montre le même test dans les mêmes conditions. Indique les unités et les limites de la comparaison avant le verdict.']],
  jeu:[['HDEC9cwdxGg','Luke TheNotable · Cent jours','Le titre fixe une durée de défi. Un premier repère rassemble les dix premiers jours.',
    'Regroupe les actions identiques. Compare les ressources avant et après le choix qui a changé la partie.']],
  fiction:[['YE7VzlLtp-4','Blender · Big Buck Bunny','Le deuxième quart contient 50 changements francs détectés, le dernier 10. Les planches montrent le rôle du générique et du dernier gag.',
    'Garde l’attente avant le geste et la réaction après. Vérifie que le dernier plan répond bien à la situation de départ.',true]],
  musique:[['fWvX4M1dXss','Variety · En studio avec Ludwig Göransson','La présentation invite à découvrir la construction d’un morceau, élément par élément.',
    'Isole un élément que tu peux faire écouter, puis remets-le dans le mix sans saut de volume. Fais coïncider le retour avec le geste.']],
  face:[['arj7oStGLkU','TED · Tim Urban','La présentation part d’une habitude personnelle et invite le public à s’interroger sur la sienne.',
    'Fais entendre le problème vécu. Montre un exemple concret sur les mots utiles et reviens au visage au moment de la question.']],
  sport:[
    ['qsO1dpytGUU','CazéTV · La finale de basket','Le titre promet le match complet et précise les deux équipes, la discipline et la compétition.',
      'Indique la période et le score réel. Garde le sens du jeu. Avant de reprendre une action sous un autre angle, indique le ralenti.'],
    ['CGIOQiyhDzY','Hervé · Premier marathon','Le titre pose une question sur le résultat d’une seule personne. La présentation précise la distance et le lieu.',
      'Retrouve la même personne à plusieurs étapes et préserve ce qui change dans le souffle, le geste ou l’ambiance.'],
  ],
  libre:[['P73REgj-3UE','Primitive Technology · Un toit de tuiles','La description détaille les quantités, les essais et la fabrication.',
    'Fais constater la transformation en retrouvant deux fois le même cadrage. Garde le son de la matière au raccord.']],
};

export function exemplesEtudies(genre){
  return (Object.hasOwn(cas,genre)?cas[genre]:cas.libre).map(([id,titre,observation,piste,mesure,instant])=>({
    url:'https://www.youtube.com/watch?v='+id+(instant?'&t='+instant+'s':''),titre,observation,piste,
    origine:instant?'Images échantillonnées et sous-titres automatiques à vérifier':mesure?'Mesures du fichier et images échantillonnées':'Titre, présentation ou chapitres publics',
  }));
}

// Comptages sur le MP4 par quart chronologique et médiane des écarts
// entre images. Ces mesures n'interviennent ni dans la note ni dans les
// décisions de découpage. Les copies étudiées peuvent différer de YouTube.
export const filmsMesures=[
  ['cwgrzyQ8DLg','Tokyo · Musée',4729.34,[51,37,33,27],17.03],
  ['TF-FspUOkwU','Madère · Voyage',1448.53,[38,50,50,32],19.74],
  ['8fMOiTrBDnE','Visite d’un parc',1012.08,[7,13,9,15],31.42],
  ['2WtPyqwTLKM','CS50 · Cours',7135.66,[240,143,147,133],3.27],
  ['IBzVEpiIbjQ','Séance guidée',782.47,[0,0,0,0],.77],
  ['vgJ7qs0x6FY','Apollo 11 · Archives',1203.93,[31,39,19,36],8.16],
  ['nr5Pj6GQL2o','Lune · Science',297.03,[0,0,0,1],11.15],
  ['YE7VzlLtp-4','Big Buck Bunny',596.46,[23,50,41,10],7.34],
];

export function quartsFilm(parties,duree){
  if(!(Number.isFinite(duree)&&duree>0)||!Array.isArray(parties)||!parties.length||parties.length%4)return null;
  const quarts=[0,0,0,0];
  for(const [i,p] of parties.entries()){
    if(!Number.isSafeInteger(p?.coupes)||p.coupes<0)return null;
    quarts[Math.floor(4*i/parties.length)]+=p.coupes;
  }
  return quarts;
}
