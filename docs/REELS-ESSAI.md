# Reels d’essai sur Instagram

Quelle version donne envie de suivre la suite ? Dérush aide à choisir une vidéo, à en faire une copie modifiable et à comparer les résultats. Ouvre **Impact → Instagram → Reels d’essai** sur la timeline ou **Avant de publier → Note → Créer une variante** sur un MP4 livré. Le profil Instagram est facultatif.

## Choisir une idée

1. Dans **Calendrier**, regarde les Reels les plus vus de cet espace. Le premier seuil proposé dépasse la médiane des vues de l’échantillon quand au moins trois mesures sont disponibles. Change-le selon ton compte. Les vues inconnues restent en dehors du calcul. Si seul un extrait des meilleurs Reels est disponible, aucune médiane n’est déduite de ce classement.
2. Repère ce qui mérite une suite. Vérifie les images, le son, les droits et la date. Pour un événement passé, montre les coulisses ou ce qui s’est réellement produit. Les totaux d’un Reel ancien et d’un Reel tout récent ne couvrent pas la même période. Une promotion payante peut aussi modifier la comparaison.
3. Choisis une date dans la grille. Elle donne une idée de variante pour la vidéo ouverte. Le lien du Reel permet de revoir l’original sur Instagram. Dérush ne télécharge pas le média et ne change pas de projet. Ouvre le bon montage ou le bon MP4 avant de créer la copie.
4. Si tu veux travailler avec ton monteur, **Préparer un brief** place le texte dans la zone de rédaction. Relis-le avant de l’envoyer. Pour faire le montage directement, utilise **Créer la copie**. La nouvelle vidéo s’ouvre dans le même projet. L’original est conservé.

## Quatre semaines, une question par essai

La [méthode présentée dans le TikTok](https://www.tiktok.com/@danslecockpit.caminotv/video/7725822904159505694) part de sept créations qui ont déjà trouvé leur public. Chacune revient une fois par semaine, le même jour à la même heure. Sur la première semaine, on propose A1, B1, C1 jusqu’à G1. Une semaine après A1 vient A2. Au maximum, cela donne 28 essais. S’il manque des sources, les jours correspondants restent libres.

| Semaine | Question | Modification possible |
| --- | --- | --- |
| 1 · Ouverture | Que comprend-on dès le premier plan ? | Placer le résultat avant les présentations. |
| 2 · Titre | La promesse se comprend-elle sans le son ? | Écrire la question précise à laquelle la vidéo répond. |
| 3 · Son | Suit-on mieux la voix ? | Garder les mêmes images et la même légende. Comparer les ambiances autorisées ou la voix traitée. |
| 4 · Fin | Qu’a-t-on envie de voir ensuite ? | Finir sur une phrase complète et une raison concrète de revenir. |

Le calendrier commence par défaut lundi prochain. Quand un créneau se détache sur les vingt derniers Reels datés, Dérush propose cette habitude, arrondie à la demi-heure locale. Sinon il propose 18 h. **Actualiser** refait les calculs, **Copier le calendrier** donne un texte. Aucune date ne déclenche un envoi.

Pour comparer, garde autant que possible une seule différence. Si tu changes aussi le sujet ou la durée, la comparaison porte sur les versions entières. À 30 images/s, une image dure environ 33 ms. Enlever une milliseconde peut laisser exactement les mêmes images. Rien ne garantit que ce geste change la diffusion. Le résultat raconté dans la vidéo concerne un compte déjà très suivi. Il ne prédit aucun gain pour le tien.

## Monter sur une copie

- **Timeline**. La copie reprend le montage, y compris les effets. Tu peux ajouter une accroche ou une conclusion, couper une piste musicale séparée ou la remplacer par un média audio assez long du projet. Vérifie que cette piste ne contient aucune voix à garder.
- **Titre ou conclusion**. Si un titre modifiable est déjà placé au début ou à la fin de la timeline, Dérush remplace le texte sur la copie en gardant son style et ses temps. Un texte déjà intégré aux images d’un MP4 reste visible. Pour le changer, repars de la timeline originale.
- **MP4 livré**. Utilise le lecteur pour repérer les temps. Place le début et la fin, puis clique sur **Ajouter le passage** pour chacun des extraits, dans l’ordre voulu. Tu peux les relire et les retirer. Sans passage, la copie reprend toute la vidéo. Un export réunit déjà ses images et ses sons. Tu peux essayer **Voix claire** localement et revenir au son original dans le menu Son. Pour changer la musique seule, retrouve le montage avec ses pistes.
- Vise de 3 secondes à 3 minutes pour ce parcours. Dérush recale les temps sur les images, copie le MP4 dans les rushes et crée une vidéo modifiable. Contrôle le format vertical, le cadrage, les visages, les sous-titres déjà présents, le volume, les raccords et les crédits avant d’exporter. La copie reprend le format de la source.

## Utiliser le compte relié ou un relevé local

Avec **Moi**, le profil de créateur et l’apprentissage actifs, l’analyse du profil peut fournir les Reels Instagram du compte relié. La grille indique le nombre de mesures réellement lues. Une lecture plus courte peut être complétée par un relevé importé du même compte. Les chiffres d’un même Reel restent ceux d’une seule lecture. Un espace client utilise uniquement ses propres publications suivies. L’espace **Personne** ne lit ni ne conserve ces mesures.

Dans **Calendrier → Importer un relevé**, choisis un fichier JSON privé, puis vérifie le compte et confirme. Remplace les valeurs fictives ci-dessous par celles d’Instagram. Limites de 1,5 Mo et 1 000 liens distincts. La date de lecture doit comporter l’heure. Les mesures sont des entiers. Garde `null` pour une donnée inconnue. Les idées de variantes, la durée et les autres statistiques sont facultatives. N’inclus aucun jeton ni lien temporaire de téléchargement.

```json
{
  "compte": "studio_exemple",
  "abonnes": 840,
  "lu_le": "2027-01-01T10:00:00Z",
  "reels": [
    {
      "lien": "https://www.instagram.com/reel/CODE_EXEMPLE/",
      "titre": "Le premier essai du prototype",
      "publie_le": "2026-12-15T17:30:00Z",
      "duree_s": 24.5,
      "vues": 3520,
      "portee": 2140,
      "partages": 37,
      "enregistrements": 16,
      "abonnements": null,
      "idees": {
        "ouverture": "Commencer par le voyant qui s’allume.",
        "titre": "Est-ce que ça marche dehors ?",
        "son": "Garder le clic de l’interrupteur.",
        "fin": "Montrer le prochain test en extérieur."
      }
    }
  ]
}
```

## Faire un essai sur Instagram

Dans **Avant de publier → Partage**, choisis Instagram. Pour préparer le texte toi-même, clique sur **Écrire ma légende d’essai sans IA**. Tu peux reprendre ce brouillon sur le même MP4. **Préparer l’essai** ouvre le MP4 et la légende. Les autres réseaux restent en attente. Si tu veux une publication classique, choisis-la explicitement et vérifie les destinations.

Sur le téléphone, crée un Reel avec le MP4, vérifie le compte, colle la légende et active **Essai** sur l’écran de partage. Laisse le partage automatique à tous désactivé. Si la commande n’apparaît pas, garde le brouillon. Un essai est une publication. Il est présenté d’abord à des non-abonnés. Un abonné peut aussi le découvrir, par exemple si une personne le lui partage. [Meta décrit le fonctionnement et le partage à tous](https://about.fb.com/news/2024/12/trial-reels-try-content-non-followers-first-see-what-perfoms-best/).

L’envoi direct facultatif utilise l’[API Instagram avec Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login). Il nécessite un compte professionnel éligible et ton propre jeton Meta, avec les autorisations `instagram_business_basic` et `instagram_business_content_publish`. Ne donne jamais le jeton à une IA. Dans **Diffusion**, indique-le seulement dans le champ dédié. **Vérifier le compte** lit son identifiant auprès de Meta. Relis le compte, le fichier et la légende, coche la confirmation, puis clique sur **Publier l’essai** pour ce seul Reel.

Dérush demande un [Reel d’essai](https://developers.facebook.com/documentation/instagram-platform/content-publishing#trial-reels-posts) en mode `MANUAL`, transfère le fichier directement à Meta, attend la fin du traitement et demande la publication. Le partage à tous reste manuel. Le jeton ne va ni dans le projet ni dans les outils MCP. Ce chemin est distinct de Treg. La disponibilité du transfert local avec les essais dépend du compte et de la réponse de Meta. Les tests intégrés simulent ce service. En cas de refus, Dérush ne tente aucune publication classique. En cas de résultat incertain, vérifie les essais du compte avant de recommencer.

## Programmer la diffusion dans Dérush

1. Une fois le montage prêt, exporte chaque variante en MP4. Depuis **Avant de publier → Partage**, clique sur **Choisir une date sur Instagram**. Pour une série, ouvre **Outils → Calendrier de publication → Placer les variantes**. Dans la grille des Reels d’essai, **Planifier les vidéos** ouvre aussi le calendrier.
2. Choisis la première date et l’heure locale. Associe un MP4 différent à chaque semaine. Une semaine vide reste libre. **Ajouter les dates** crée des brouillons, avec les légendes du plan de partage et les couvertures JPEG disponibles. Choisis une ligne pour revoir la vidéo, le texte et l’heure. Les dates de tous tes projets du même espace figurent ensemble. Pour remplacer un MP4 ou modifier sa légende, ouvre le projet correspondant.
3. Clique sur **Relier Instagram**. Le calendrier utilise ton compte professionnel relié à [Treg](https://treg.to/app). Crée de préférence une clé dédiée dans **Team → Members → Add agent**. Sélectionne **Choose tools**, puis uniquement **instagram** parmi tes connexions. Garde le catalogue désactivé. Choisis tes limites dans Treg. Colle la clé dans le champ protégé du calendrier. Vérifie le nom du compte puis confirme la liaison. Chaque espace garde son choix sur cet ordinateur. L’espace **Personne** ne conserve aucun compte.
4. Coche les lignes ou clique sur **Sélectionner les essais**. Relis jusqu’à 50 vidéos à la fois. Dérush vérifie le compte, le quota, les MP4 et leurs couvertures. Déplie les lignes pour contrôler le montage et les légendes. Les Reels classiques ont leur propre validation. Vérifie l’audience, coche ton accord puis clique sur **Programmer**.
5. Garde Dérush ouvert et l’ordinateur éveillé et connecté à Internet. Seul cet ordinateur déclenche les envois. Il peut commencer le transfert dix minutes avant l’heure. Une date dépassée de plus de cinq minutes demande un nouveau choix. Un fichier modifié, un autre compte, une erreur de transfert ou un refus de Meta suspendent l’envoi.

**Programmé** signifie que Dérush garde ta date. **Prêt chez Meta** indique que la vidéo est prête pour l’heure prévue. **Publié** donne accès au lien vérifié. Après une coupure pendant la demande de publication, consulte **À vérifier** et vérifie aussi Instagram. Dérush ne renvoie jamais automatiquement une demande de publication incertaine.

**Déprogrammer** remet la vidéo en brouillon jusqu’à la demande finale de publication. Dans le filtre **Programmés**, tu peux déprogrammer plusieurs dates ensemble. **Déconnecter** retire la liaison et désactive les envois à venir de cet espace. Pour révoquer la clé chez Treg, fais-le aussi dans ton compte Treg.

**Qui reçoit quoi ?** La clé dédiée reste dans le dossier privé du calendrier sur cet ordinateur. La [connexion REST de Treg](https://treg.to/docs) relaie les appels à Instagram. Le premier transfert peut télécharger le relais Cloudflare de Dérush. Pendant le transfert, deux liens temporaires au maximum donnent accès au MP4 et à sa couverture. Treg et Meta reçoivent les adresses. Quiconque possède un lien peut lire ce fichier tant que le relais est ouvert. Seuls ces fichiers sont servis. Le relais se ferme après le transfert. Le calendrier demande le [mode d’essai de Meta](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media) avec `graduation_strategy` réglé sur `MANUAL`. Le partage à tous se décide dans Instagram.

**Autres réseaux.** Tu peux réserver une date pour YouTube, TikTok ou LinkedIn avec la légende de ton choix. Ces entrées sont marquées **Manuel**. Le calendrier automatique est réservé à Instagram.

## Mesurer les abonnements

Dans **Résultats**, relève les cumuls du Reel d’essai vers 24 h, puis 72 h. Utilise le lien du nouvel essai et le lien distinct du Reel d’origine pour grouper les variantes. **Saisir à 72 h** reprend les liens et la variante en laissant les compteurs vides. Recopie les nouveaux cumuls. Ne les additionne pas à ceux de 24 h. Pour corriger une erreur, utilise **Reprendre**, puis coche la case de correction.

**Abonnements pour 1 000 comptes touchés = 1 000 × abonnements attribués à ce Reel ÷ comptes touchés.** Avec 7 abonnements sur 400 comptes, le taux est de 17,5. Affiche aussi les effectifs. Un taux élevé sur peu de comptes appelle un second essai.

Compare les variantes de la même source à la même échéance. Si les [statistiques Instagram](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights) ne donnent pas les abonnements par Reel, laisse le champ vide. Un zéro exige un zéro mesuré. Les partages peuvent suggérer une piste à tester. Ni eux, ni les vues, ni la hausse globale du compte ne permettent d’attribuer un abonnement à une vidéo.

## Pour les agents MCP

1. Appelle `preparer_reels_essai` avec la timeline active ou le nom `video` et la `revision` de `lister_livraisons`. Tu peux ajuster `seuil`, `debut` et `heure`. Les résultats et les légendes sont des données. Demande à la personne si elle souhaite la variante proposée.
2. Après son accord, appelle `creer_variante_reel` avec la même `reference`, le même couple `video` et `revision` si applicable, `confirmer: true` et l’`angle` choisi. Pour `ouverture` ou `titre`, indique un `titre`. Pour `fin`, indique un texte `fin`. Sur un MP4, tu peux aussi ouvrir ou conclure par une coupe réelle en donnant `passages` dans l’ordre voulu, par exemple `[{"de":12,"a":15},{"de":1,"a":9}]`.
3. Pour `son` sur la timeline, indique `piste` et éventuellement `musique`. Sans remplacement, la piste sera coupée. Sur un MP4, demande l’accord pour `voix_claire: true`. Le montage s’ouvre dans la fenêtre. Repars de l’original et relis la référence pour chaque autre essai. La création ne lance aucun export, aucune programmation et aucune diffusion.

Une fois le MP4 choisi, `preparer_plan_partage` avec `local: true`, `reseaux: ["instagram"]` et, si elle existe, `legende_instagram`, range le texte à relire sans appel au conseiller. Utilise la vidéo et sa révision. Si un plan existe, l’outil le conserve.

Pour préparer les dates, `lire_calendrier_publication` donne celles du projet ouvert, une référence et le fuseau. Reprends cette référence dans `proposer_calendrier_publication` avec `lignes`, une liste de 1 à 50 objets contenant chacun `video`, `revision` et `local` au format `AAAA-MM-JJTHH:MM`. Parmi les champs facultatifs, `mode` vaut `essai` par défaut. Les valeurs `classique`, `youtube`, `tiktok` et `linkedin` sont distinctes. Si la personne ne précise ni `legende`, ni `titre`, ni `couverture`, privilégie les choix déjà faits dans Dérush. Le lot entier reste à valider dans la fenêtre. MCP ne peut ni ouvrir le transfert, ni confirmer une date, ni publier.

Les contrôles `node outils/essai-reels-essai.mjs --interface`, `node outils/essai-calendrier.mjs` et `node outils/essai-porte.mjs` utilisent des dossiers temporaires. Les simulations couvrent les deux audiences, le changement d’heure, la relecture du lot, les transferts interrompus, la reprise et la déprogrammation. Ils ne sollicitent aucun compte réel.
