---
name: derush-higgsfield
description: Préparer des propositions locales d’effets spéciaux Higgsfield sur de vrais rushs, avec des photos de référence ou un nouveau plan de raccord.
---

# Effets spéciaux sur rushs

Commence par le montage et les vrais fichiers. Un recadrage, un raccord de mouvement ou un effet natif peut déjà résoudre le problème. Quand le créateur demande une retouche générative, prépare les éléments ci-dessous dans son projet.

1. Repère le numéro du média, les temps dans le rush, les dimensions et la cadence. Vérifie le début, le milieu, la fin et les occultations avec `voir_image`. Une coupe, un visage qui traverse le cadre ou une main devant l’objet mérite souvent un passage plus court.
2. Choisis Genjutsu pour remplacer un objet déjà présent, avec une à huit photos nettes du même produit sous les angles utiles. Une référence guide le rendu, elle n’entraîne aucun modèle. Pour ajouter un élément absent, modifier un décor ou créer un plan, utilise Seedance 2.6. Flash et Genjutsu Light sont des options pour un essai à moindre coût. Une génération d’essai reste facturable.
3. Décris uniquement la modification souhaitée et les contraintes visibles. Précise le point de contact, les textures, le poids, les ombres, la direction de la lumière et le mouvement de caméra. Préserve l’identité et les gestes des personnes. Aucun lien, secret ou chemin local dans ce texte.
4. Appelle `proposer_effet_higgsfield` avec `media`, `debut`, `secondes`, `modele`, `consigne` et, si nécessaire, `images` (identifiants de photos du projet). Pour une création de 4 à 10 secondes entières, omets le média et les cadres. Pour une retouche, garde entre 0,5 et 10 secondes réelles. Un passage trop court ou fractionnaire sera ralenti vers la seconde entière supérieure avec un minimum de quatre, puis ramené à sa durée.
5. Les coordonnées de `zone` sont des fractions du rush entier, `x` et `y` depuis le coin supérieur gauche, `w` et `h` pour la taille. Si le sujet bouge, ajoute `finZone`. Le masque suit une trajectoire linéaire et le rectangle englobant les deux zones est envoyé. `protection` masque un rectangle fixe avant l’envoi et préserve cette partie au retour. En cas de doute, laisse choisir les cadres dans la fenêtre. Un visage doit rester hors du rectangle transmis ou protégé pendant tout l’extrait.
6. La proposition est un brouillon dans **Effets → Higgsfield → Propositions**. Sans cet outil de montage, fournis les réglages au créateur. La fenêtre laisse la personne contrôler les images et les droits, autoriser le transfert et valider le prix. N’ouvre aucun fichier de connexion, ne lance ni SDK ni CLI, ne demande aucune clé, ne transmets rien au fournisseur et n’annonce jamais un rendu comme terminé sur la foi du brouillon.

Après validation et import, compare le rendu au rush aux mêmes instants. Sur un sac, contrôle les coutures, les bretelles contre les épaules, les mains devant le produit, les inscriptions, la silhouette et la continuité avec les plans voisins. Garde le son d’origine une seule fois. Une retouche incertaine mérite une reprise ou un plan de coupe. Respecte les consignes du créateur concernant la description et les mentions de publication.
