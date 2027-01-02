// Les intentions du brief et des cartes sont des indices. Aucune phrase n'est une autorisation.
const normaliser = texte => String(texte??'').slice(0,20000).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’']/g,' ');
// Les suggestions partent de choix fermés. Une carte ne devient jamais elle-même un texte à envoyer.
export function preparatifsEffet(besoin,description,contexte='') {
  const phrase=normaliser(description),t=phrase+' '+normaliser(contexte);
  const garderObjet=/\b(?:canape|sofa|fauteuil|chaise|table|meuble|banquette|banc|lit|objet)\w*\b/.test(t);
  const lumiere=/\b(?:nuit|nocturne|obscurite)\b/.test(phrase)?'nuit':/\b(?:froid\w*|bleu\w*|lunaire)\b/.test(phrase)?'froid':
    /\b(?:ambre|chaud\w*|dore\w*|coucher de soleil|lampe)\b/.test(phrase)?'ambre':'original';
  const parametres={};
  let descriptionProposee='';
  if(besoin==='decor'||besoin==='vert'){
    parametres.ambiance=lumiere;
    if(besoin==='decor') {
      if(garderObjet)parametres.objet='isoler';
      const lieux={chambre:'une chambre',bureau:'un bureau',foret:'une forêt',salon:'un salon',plage:'une plage',jardin:'un jardin',rue:'une rue'};
      const nom=[...phrase.matchAll(/\b(chambre|bureau|foret|salon|plage|jardin|rue)\b/g)].at(-1)?.[0];
      if(nom)descriptionProposee='Photographie réaliste. Le décor est '+lieux[nom]+'. Caméra fixe à hauteur des yeux, lignes de fuite naturelles. Premier plan dégagé pour le raccord. Aucun personnage, aucun texte.'+
        (garderObjet?' Ne place aucun meuble au premier plan.':'')+({ambre:' Lumière chaude et diffuse.',froid:' Lumière froide et diffuse.',nuit:' Ambiance de nuit, ombres lisibles.',original:''}[lumiere]);
    }
  }
  if(besoin==='lumiere')parametres.style=({ambre:'ambre',nuit:'ombre',froid:'bleu',original:'doux'})[lumiere];
  if(besoin==='ambiance')parametres.style=({ambre:'dore',nuit:'nuit',froid:'froid',original:'cinema'})[lumiere];
  if(besoin==='vert')parametres.style=/\bfond bleu\b/.test(phrase)?'bleu':'vert';
  if(besoin==='recadrer')parametres.style=/\b(?:horizontal|paysage|16[:/]9)\b/.test(phrase)?'16:9':'9:16';
  if(besoin==='camera'||besoin==='mouvement')parametres.style=/\b(?:recul\w*|arriere)\b/.test(phrase)?'recul':/\bgauche\b/.test(phrase)?'gauche':/\bdroite\b/.test(phrase)?'droite':'avance';
  if(besoin==='objet')descriptionProposee='Remplace seulement l’objet visible par le produit des photos. Respecte ses proportions, ses détails, la pesanteur, les points de contact et les occultations image par image. Conserve le mouvement filmé et la lumière ambiante.';
  if(besoin==='plaque'&&/\b(?:roule|deplac\w*|mouv\w*|pass\w*)\b/.test(phrase))parametres.suivi=true;
  return {parametres,...(descriptionProposee?{description_proposee:descriptionProposee}:{})};
}
const fiche=(titre,local,solution,economie,qualite,pourquoi,controle,tournage)=>({titre,local,solution,economie,qualite,pourquoi,controle,tournage});
export const besoins = {
  decor:fiche('Changer le décor','decor','Détourer le premier plan et placer une image derrière lui.','fond-lite','fond-photo',
    'Un fond fixe suffit sur trépied. Créer une seule image vide évite de régénérer le sujet à chaque image.',
    'Cheveux, mains, meuble, ombres de contact et point de fuite.','Cadre fixe et réglages verrouillés. Filme 5 à 10 s sans acteur, avec puis sans le meuble.'),
  vert:fiche('Fond vert','vert','Enlever la couleur du fond et incruster une image ou une vidéo.','masque','masque',
    'Commencer par le fond vert local. Une segmentation peut aider si le fond est irrégulier.',
    'Vérifie les cheveux, le tissu et les reflets verts.','Éclaire le fond uniformément et éloigne le sujet du tissu.'),
  plaque:fiche('Cacher une plaque ou un écran','cache','Cache opaque avec marge, trajectoire et contrôle image par image.',null,null,
    'Une génération peut réinventer des caractères ou laisser réapparaître le numéro.',
    'Chaque image, y compris les reflets et les entrées de champ.','Prends une vue où les quatre coins de la surface sont visibles.'),
  detourage:fiche('Isoler le sujet','decor','Détourage de personne ou masque local SAM 2.1.','masque','sam3',
    'Tester un masque distant seulement si le détourage local est insuffisant.','Bords des cheveux, doigts et passages devant le sujet.','Prévois un fond contrasté et une prise vide dans le même cadre.'),
  objet:fiche('Remplacer un produit visible','incruster','Superposer une image sur la zone et régler sa trajectoire.','genjutsu-light','genjutsu',
    'Le modèle spécialisé peut mieux suivre le contact et les occultations sur un produit en mouvement. Il lui faut au moins une photo.',
    'Vérifie les coutures, les sangles, les dimensions, le logo et les appuis.','Photographie le produit de face, de profil et de trois quarts dans la même lumière.'),
  effacer:fiche('Effacer un petit objet fixe','effacer','Retirer l’objet avec les couleurs voisines ou la reconstruction locale LaMa.','flash','seedance26',
    'Sur trépied, un seul morceau de décor peut suffire. Pour une zone masquée par un geste ou un mouvement de caméra, préférer une prise vide ou une retouche de zone.',
    'Vérifie le grain, les lignes du mur et tout ce qui traverse la zone.','Filme la même prise sans l’objet, aux mêmes réglages.'),
  palette:fiche('Reprendre les couleurs d’une référence','palette','Mesurer la première image du rush et celle de la référence. Régler la force de la correction.',null,null,
    'Une correction commune au plan conserve les mouvements et évite les changements brusques de couleurs.',
    'Peau, gris neutres, détails des ombres et cohérence entre les prises.','Filme quelques secondes de la référence dans les conditions d’éclairage du plateau.'),
  ajouter:fiche('Ajouter ou retirer un élément','incruster','Superposer un élément existant ou couvrir la zone avec une image du fond vide.','flash','seedance26',
    'Une retouche vidéo peut restituer les ombres et les mouvements absents. Délimite uniquement ce qui doit changer.',
    'Ombres, poids, contours et contact avec les mains.','Filme quelques secondes du fond seul et garde la focale de la prise jouée.'),
  lumiere:fiche('Reprendre la lumière','lumiere','Dessiner un halo doux et régler la température, la force et sa progression.','flash','relight',
    'Un rééclairage génératif change la direction des sources. Un simple réglage de couleur reste local.',
    'Peau, ombres, détails des blancs, raccord et scintillement.','Tourne une prise avec la lumière pratique sur le visage, puis une prise neutre.'),
  ambiance:fiche('Accorder les couleurs','couleur','Utiliser un étalonnage local ou régler la couleur de la timeline.',null,null,
    'Pour une palette ou une ambiance, l’étalonnage conserve les formes et évite une génération.',
    'Vérifie la peau, le contraste et la continuité avec les plans voisins.','Verrouille la balance des blancs et filme un gris neutre.'),
  angle:fiche('Changer l’angle de caméra','camera','Chercher une seconde prise réelle ou resserrer le cadre en 2D.','angle','angle',
    'Une nouvelle perspective reconstruit les parties cachées. Une prise réelle reste préférable pour un visage fidèle.',
    'Vérifie le regard, la silhouette et la géométrie des zones inventées.','Filme le même geste de profil ou de trois quarts avec une seconde caméra.'),
  mouvement:fiche('Déplacer la caméra','camera','Créer un rapprochement ou un panoramique numérique.','mouvement','mouvement',
    'Un travelling avec parallaxe implique de reconstruire les parties invisibles.','Bords du cadre et verticales droites pendant tout le mouvement.','Garde de la marge autour du sujet et filme un mouvement régulier.'),
  recadrer:fiche('Adapter le format','recadrer','Recadrer localement sans inventer de contenu.','reframe','reframe',
    'Reframe peut compléter les bords quand le recadrage coupe un sujet.','Têtes, mains et repères du cadrage final.','Laisse de l’espace en hauteur et sur les côtés.'),
  scintillement:fiche('Réduire le scintillement','scintillement','Lisser les variations d’exposition avec FFmpeg.','deflicker','deflicker',
    'Comparer sur une courte séquence si le défaut subsiste.','Vérifie les mouvements rapides et les sources lumineuses.','Teste la cadence et l’exposition sous les lampes du lieu.'),
  fluidite:fiche('Fluidifier un mouvement','fluidite','Interpoler les images avec FFmpeg ou utiliser le ralenti de Dérush.','fluidite-hf','fluidite-hf',
    'Une interpolation spécialisée peut aider sur les mouvements rapides.','Pas de dédoublement sur les mains, roues et jambes.','Si possible, filme les mouvements rapides à cadence élevée.'),
  detail:fiche('Améliorer les détails','detail','Renforcer légèrement les contours ou utiliser l’agrandisseur installé.','agrandir','topaz',
    'Agrandir une image peut inventer des détails. Comparer à taille réelle.','Vérifie les inscriptions et le grain à 100 %.','Enregistre à la définition de livraison ou au-dessus.'),
  plan:fiche('Créer un plan manquant',null,'Chercher un plan de coupe réel ou une image existante.','flash','seedance26',
    'Créer un plan indépendant seulement si les prises disponibles ne conviennent pas.',
    'Continuité du lieu, lumière, sens du déplacement et durée.','Filme un insert ou un plan de coupe de secours.'),
};
const motif = {
  plaque:/\b(plaques? (?:d )?(?:immatriculation|de voiture|miner(a|o)logiques?)|immatriculations?|(?:cach|flout|masqu|anonymis)\w*.{0,30}(?:plaque|ecran|numero|visage)|(?:modifi|remplac|chang|effac)\w*.{0,22}plaques?)\b/,
  vert:/\b(fonds? (?:verts?|bleus?)|incrustation chromatique|green ?screen|chroma ?key)\b/,
  decor:/\b(?:chang|transform|modifi|remplac|refai|devi|pass|met|gener|cre|deplac)\w*.{0,75}\b(?:decor|paysage|chambre|bureau|piece|interieur|salon|lieu|fond|environnement|arriere[- ]plan|exterieur|foret|plage)\b|\b(?:bureau|piece|salon|sejour|decor|chambre|fond|lieu|salle)\b.{0,60}\b(?:se (?:transform|met|chang)\w*|devient|bascule|laisse place|disparait|en chambre|se retrouve|apparait|change)\b|(?:bureau|salon).{0,18}(?:→|->|vers|puis).{0,20}chambre|\b(?:change location|background replacement|changement de decor)\b/,
  detourage:/\b(?:detour\w*|rotoscop\w*|segmenter (?:le|la|un)|isoler (?:la personne|le sujet|l objet)|(?:effac|retir|supprim|enlev)\w* (?:le fond|l arriere[- ]plan))\b/,
  objet:/\b(?:remplac|chang|substitu|transform|intervert|echang)\w*.{0,50}\b(?:objets?|sacs?|produits?|v[eê]tements?|baskets?|accessoires?|chaussures?|sabots?|chaussons?|tenue|logo|valise|montre)\b|\b(?:gen[jz]utsu|object swap)\b/,
  effacer:/\b(?:effac|enlev|retir|supprim|gommer?|faire disparaitre)\w*.{0,40}\b(?:objets?|sacs?|produits?|accessoires?|meubles?|elements?|cables?|fils?|micros?|affiches?|logos?|bouteilles?|traces?|poubelles?|taches?|prise murale|panneaux?|trepied|boites?)\b/,
  palette:/\b(?:palette de (?:la )?reference|color match|match color|color palette|(?:palette|couleurs?|teintes?|etalonn\w*|colorimetr\w*).{0,35}(?:de (?:cette |la |l |ma |ta )?(?:photo|image)|reference)|(?:repren|copi|imit|accord)\w*.{0,28}\b(?:palette|teintes?)\b)/,
  ajouter:/\b(?:effac|retir|supprim|enlev)\w*.{0,22}\b(?:passants?|silhouettes?|personnes?|personnages?|foule|pietons?)\b|\b(?:incrust|ajout|inser|pos|met|integr|fair\w* apparait)\w*.{0,42}\b(?:objets?|sacs?|produits?|personnages?|silhouettes?|chaussons?|sabots?|elements?|accessoires?|passants?|explosion|fumee|neige|pluie|flammes?|brume|personnes?|creatures?|3d|affiche|logo)\b/,
  lumiere:/\b(?:relight|reeclair\w*|eclairag\w*|rayons? de (?:soleil|lumiere)|lumiere\w*.{0,35}(?:chang\w*|pass\w*|allum\w*|teint\w*|bleue?|chaude?|tamis\w*|nuit)|(?:chang|modifi|allum|ajout|etein|transform)\w*.{0,25}(?:lampes?|lumieres?|eclairage)|lampes?.{0,15}(?:allum\w*|etein\w*)|(?:jour|midi).{0,25}(?:nuit|crepuscule))\b/,
  ambiance:/\b(?:etalonn\w*|colorimetr\w*|palette de couleurs|ambiance (?:de |du )?(?:nuit|jour|cinema|chaude?|froide?|doree?|nocturne)|day for night)\b/,
  angle:/\b(?:nouvel angle|contre[- ]?plongee|change angle|changement d angle|(?:chang|modifi|recre|gener)\w*.{0,20}(?:angle|point de vue)|autre angle|(?:montrer|voir|passer|passe).{0,25}(?:de profil|trois[- ]quarts|vue du dessus))\b/,
  mouvement:/\b(?:travell?ing|dolly|camera move|zoom (?:lent|progressif|avant|arriere)|orbite|panoramique|mouvement de camera|camera.{0,12}tourne autour)\b/,
  recadrer:/\b(?:reframe|recadr\w*.{0,30}(?:vertical|horizontal|portrait|9[:/]16|16[:/]9)|(?:pass|convert)\w*.{0,30}(?:en vertical|en 9[:/]16|en paysage))\b/,
  scintillement:/\b(?:scintill\w*|flicker|deflicker|clignotement)\b/,
  fluidite:/\b(?:saccad\w*|ralenti\w*|fluidifi\w*|interpol\w*|fps boost)\b/,
  detail:/\b(?:upscal\w*|topaz|amelior\w*.{0,23}(?:details|resolution|nettet[e]?|definition)|agrand\w*.{0,20}(?:image|video))\b/,
  plan:/\b(?:higgs?[\s-]*fields?|x[\s-]*(?:fields?|shields?)|seedance|effets? specia(?:l|ux)|vfx|(?:cre|gener|invent|recre)\w*.{0,24}\bplans?)\b/,
};
export function intentionsEffets(texte) {
  const t=normaliser(texte);
  const fragments=t.split(/[.!?\n;]/).filter(p=>!/\b(?:aucun\w*|sans|pas d[e]?|ne veux pas d[e]?)\s+(?:les? |des? )?(?:effets? specia(?:l|ux)|vfx|trucage)\b/.test(p));
  // Une consigne négative doit garder les demandes voisines ("ne change pas l’angle, ajoute la pluie").
  const pense=fragments.map(p=>p
    .replace(/\b(?:(?:ne |n )?(?:chang|modifi|remplac|transform|ajout|effac|retouch|gener|refai|recre)\w* (?:surtout )?(?:pas|plus|jamais)|(?:ne pas|pas de|pas d |sans|ne)\s+(?:changer|modifier|remplacer|transformer|ajouter|effacer|retoucher|generer|refaire|recreer))\b.{0,80}?(?=,| et | puis | mais |$)/g,' ')
    .replace(/\b(?:pas d[e]? |aucun\w* |sans )(?:nouvel |autre |changement d[e]? )?(?:angle|fond vert|recadrage|eclairage|zoom|trucage|ralenti|mouvement de camera)\b/g,' ')).join('\n');
  const types=Object.keys(motif).filter(k=>motif[k].test(pense));
  return types.filter(k=>
    !(k==='plan'&&types.length>1) && !(k==='decor'&&types.includes('vert')&&!/\b(chambre|bureau|decor|environnement)\b/.test(pense)) &&
    !(k==='ambiance'&&types.includes('palette')) && !(k==='ajouter'&&types.includes('objet')) && !(k==='detourage'&&types.includes('vert')));
}
export function contraintesEffets(texte) {
  const s=normaliser(texte);
  const refus=/\b(?:(?:sans|pas de|aucune?|zero|interdi\w* (?:de |d )?|refuse (?:tout |toute |de |d |les? )?)(?:\s*)(?:ia(?: payante)?|envoi|transfert|transmission|generations?|connexion|reseau|internet|upload|cloud|service (?:distant|externe)|fournisseur externe|frais|api|prelevement|envois? externes?)|(?:ne )?(?:jamais|surtout pas) (?:envoy|partag|transfer|utilis\w* (?:de |d )?service|depenser|pay|factur)\w*|(?:rien|aucun\w* (?:fichier|image|rush|media)) ne (?:doit |peut )?(?:sortir|quitter|partir)|(?:reste|rester|travail|traitement) (?:en |100 ?% )?local|ne (?:sors?|sortir) rien|(?:sans|ne pas) generer (?:quoi|rien|d images?|de videos?))\b/.test(s);
  return {sans_envoi:refus||/\b(?:gratuit(?:e|ement)? (?:uniquement|seulement)|(?:aucune?|zero|0|pas de) (?:depense|frais|budget|credit|generation payante|transfert|cout|paiement)s?|(?:ne |n )?(?:depens|pai|pay|factur)\w* (?:pas|rien|jamais)|ne (?:rien|pas) (?:envoy|partag|pay|depens|transfer)\w*|en local seulement|reste(?:r|z)? (?:en )?local|sur (?:mon|cet) (?:pc|ordinateur) uniquement|sans (?:aucun )?(?:envoi|transfert|ia(?: payante)?|cloud|higgsfield|depense|frais)|(?:hors ligne|local uniquement|uniquement (?:en )?local|0 (?:euro|credit|dollar))|(?:ne |n ).{0,24}(?:envoi|envoy|utilis|gener)\w* (?:rien|pas)|pas d (?:ia|higgsfield|envoi|effets? specia\w*))\b/.test(s),
    proteger:/\b(?:canape|jeune|visage|mains?|enfant|personne|identite|sujet|pixels?|acteur)\w*\b/.test(s) &&
      /\b(?:sans|intact\w*|gard\w*|preserv\w*|conserv\w*|protege\w*|original\w*|inchang\w*|meme|ne pas|ne soit pas|reste\w*|ne change\w*|ne (?:modifi|touch|deform|retouch)\w* pas)\b/.test(s)};
}
