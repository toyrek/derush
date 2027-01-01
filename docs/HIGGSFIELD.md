# Effets spéciaux avec Higgsfield

Ouvre un rush vidéo, choisis le passage puis clique sur **VFX**. Depuis la timeline, sélectionne un plan et clique sur **Effets spéciaux · Higgsfield** dans l’inspecteur. Tu peux aussi partir de **Habiller → Effets → Higgsfield** pour créer un plan de raccord. L’atelier s’ouvre dans le projet courant.

## Choisir un accès

Dans **Connexions → Higgsfield → Ouvrir**, choisis l’accès que tu veux utiliser. Le bouton **Accès** en bas de l’atelier te ramène à ces réglages. La préparation du passage fonctionne sans connexion au service.

Si tu as déjà un compte, passe directement par **Se connecter** ou **Créer une clé**. Pour une première inscription, les deux choix ci-dessous donnent accès aux mêmes outils dans Dérush.

**Publicité · Lien affilié Higgsfield.** Si tu crées ton premier compte et souscris un abonnement éligible dans les 15 jours, YABAÏ peut recevoir une commission. Les dépenses API et les packs de crédits sont exclus du [programme public](https://higgsfield.ai/affiliate/terms-of-use-agreement).

[Créer un compte Higgsfield via YABAÏ](https://higgsfield.ai?fpr=tarik-bcf3cc) · [Accéder à Higgsfield sans affiliation](https://higgsfield.ai/)

| Accès | Première utilisation | Prix |
| --- | --- | --- |
| **Clé API** | Clique sur **Installer le moteur API** si nécessaire. [Crée une clé](https://open.higgsfield.ai/api-keys), puis clique sur **Fichier local**. Ouvre le fichier indiqué dans un éditeur de texte et renseigne `HF_CREDENTIALS=identifiant:secret`. Clique sur **Vérifier**. | Devis en dollars. La vérification utilise une description d’essai, sans lancer de rendu. |
| **Mon compte** | Installe le [CLI officiel](https://higgsfield.ai/cli) depuis la fenêtre si nécessaire. Clique sur **Se connecter** et termine la connexion dans le navigateur. **Vérifier** indique le compte, le forfait et les crédits. | Devis en crédits de l’espace sélectionné. Les modèles et le solde accessibles dépendent du compte. |

Aucun passage automatique d’un accès à l’autre. Si tu as plusieurs espaces de facturation ou qu’aucun n’est sélectionné, clique sur **Vérifier**, choisis l’espace voulu et clique sur **Utiliser cet espace dans le CLI**. Ce choix vaut aussi pour les autres usages du CLI sur cet ordinateur. Vérifie le compte et l’espace avant l’envoi.

La clé reste côté moteur, dans `.env.local` sous `moteurs/higgsfield` du dossier utilisateur de Dérush. Sous Windows, ce dossier est `%APPDATA%\Dérush\moteurs\higgsfield`. Le fichier est local et en clair, protégé par les droits de ta session. Garde-le hors du projet, de Git, des commandes et des conversations. Si une clé a circulé, remplace-la et révoque l’ancienne dans la console.

## Choisir l’effet

| Tu veux… | Modèle proposé | Références |
| --- | --- | --- |
| Remplacer un sac déjà porté ou un objet visible | [Genjutsu](https://open.higgsfield.ai/models/higgsfield/genjutsu/object-swap/v1.0/api-reference) ou Genjutsu Light | Une à huit photos du même objet. Privilégie l’angle visible dans le rush, puis les détails utiles. |
| Ajouter un objet absent, changer une partie du décor ou effacer un élément | [Seedance 2.6](https://open.higgsfield.ai/models/bytedance/seedance-2.6/video-edit/api-reference) ou Seedance 2.6 Flash | Les photos sont facultatives. Décris le mouvement, les ombres et le contact avec la scène. |
| Créer un plan de coupe | Seedance 2.6 ou Flash | Texte seul ou accompagné de photos, entre 4 et 10 secondes entières, en 16:9, 9:16 ou 1:1. |
| Reprendre le modèle du premier essai | [Seedance 2.5](https://open.higgsfield.ai/models/bytedance/seedance-2.5/video-edit/api-reference) | Retouche de rush avec ou sans photos, ou création à partir de texte seul. |

Les photos guident la génération. Elles ne servent pas à entraîner un modèle dans Dérush. Pour les ajouter, importe des images JPEG, PNG ou WebP dans les médias du projet. Les options Light et Flash restent facturables.

## Retoucher un rush

1. Choisis **Retoucher un rush** et un passage de **0,5 à 10 secondes** sans coupe. Vérifie la durée et les points d’entrée et de sortie. Dérush accepte MP4, MOV, M4V, MKV et WebM aux dimensions paires. Il reprend la conversion de couleur Log configurée sur le média. Pour le HDR, FFmpeg doit disposer de zscale. La retouche et le rendu recomposé sont en SDR.
2. Trace **Début** autour du sujet avec assez de place pour les ombres et les points de contact. Si le sujet bouge, trace **Fin**. Le masque rectangulaire ou elliptique se déplace en ligne droite. Un changement de direction important se travaille mieux en plusieurs passages. Un cadre doit mesurer au moins 128 pixels de côté. Le rectangle englobant doit rester sous 85 % de l’image avec un rapport des côtés inférieur ou égal à 2,4.
3. Utilise **Protéger** pour noircir un rectangle fixe dans la copie transmise et conserver l’image originale à cet endroit au retour. Pour écarter un visage, vérifie son trajet sur tout l’extrait. Il n’y a pas de détection ni de suivi automatique des visages.
4. Choisis une intention ou écris ta consigne. Pour un vélo, tu peux demander « Remplacer seulement le sac. Garder les bretelles en contact avec les épaules pendant chaque coup de pédale. Conserver les gestes, les plis du vêtement, les ombres et les passages des bras devant le sac. »
5. Clique sur **Préparer l’extrait**. Regarde toute la copie muette et les photos. La vidéo transmise couvre le rectangle qui englobe les deux positions, même avec un masque elliptique. Le son reste sur cet ordinateur. Si nécessaire, la copie ralentit jusqu’à la seconde entière suivante, avec un minimum de 4 secondes. Ainsi, un passage de 2,5 secondes est envoyé sur 4 secondes sans prendre d’images en dehors de ta sélection.
6. Si tout convient et que tu as les autorisations nécessaires, coche l’accord et clique sur **Envoyer et obtenir le prix**. **Ce clic transfère déjà le texte, la copie éventuelle et les photos choisies à Higgsfield.** Pour un nouveau plan, seuls le texte et les photos choisies partent. Voir les [conditions de conservation](https://docs.higgsfield.ai/docs/concepts/billing-and-retention) et le [transfert des fichiers](https://docs.higgsfield.ai/docs/concepts/file-uploads).
7. Lis le prix puis clique sur **Générer pour…** pour lancer une demande payante. Le montant indiqué avant le transfert est estimatif. Un devis peut reprendre le barème par seconde avant remises. Dérush vérifie à nouveau le prix et l’accès choisi avant l’envoi. Un changement bloque la création. Le devis est valable dix minutes.

## Contrôler et monter

Dans **Mes rendus**, rouvre un résultat ou reprends le suivi d’une demande existante dans le même projet, le même espace et la même vidéo. Tu peux fermer la fenêtre une fois la demande confirmée. Si l’envoi reste **À vérifier**, consulte [tes demandes Higgsfield](https://open.higgsfield.ai/dashboard) avant toute nouvelle tentative. Dérush ne renvoie jamais automatiquement une création. Une annulation, un refus ou une modération ne donnent aucun plan à importer.

Au retour, Dérush retrouve la durée du passage et réintègre la zone dans une copie avec la piste sonore d’origine réencodée. Déplace la séparation **Original / Retouche** pendant la lecture. Zoome jusqu’à **× 6**, fais glisser l’image et utilise les flèches à côté de **Lire** pour avancer ou reculer d’une image. Pendant le tracé du masque, **Déplacer** et **Tracer** permettent d’alterner entre les deux gestes. Le zoom du lecteur ne change pas le cadrage envoyé.

Clique sur **Détail HD** pour arrêter la lecture et comparer avec l’image issue du fichier source, jusqu’à 3 840 pixels de côté. Le déplacement dans le temps rétablit l’aperçu léger. Vérifie les raccords aux épaules, les mains devant le produit, les détails du logo et la continuité d’une image à la suivante. L’IA peut modifier ce qui entre dans le cadre. La fidélité du produit et une conservation pixel pour pixel après compression ne sont pas garanties.

- **Créer une variante locale** reprend le résultat brut et le rush. Ajuste contour, retrait, opacité, lumière et saturation, puis décale l’effet aux repères **Début**, **Milieu** et **Fin**. Chaque variante garde les précédentes, sans nouvel envoi ni coût de génération.
- **Afficher le fichier** le retrouve sur ton ordinateur. **Ajouter aux rushs** référence le nouveau fichier dans le projet. L’original est conservé.
- **Poser sur P…** ajoute une superposition muette et annulable. Le son provient une seule fois du plan d’origine. Ce raccourci demande un plan correspondant sans ambiguïté, à vitesse normale, sans lecture inversée, transition ou animation incompatible. À défaut, le résultat reste importable pour un placement manuel. Le calque reste indépendant. Si tu déplaces le plan après la pose, vérifie aussi le placement du calque.

Les fichiers terminés restent sous `plans` dans le moteur. Les reçus de suivi et les générations brutes utiles aux variantes restent sous `travaux`. Garde ces dossiers et tes sources tant que le projet les utilise.

## Demander une proposition au monteur

Demande par exemple « Repère deux secondes où le cycliste est de dos et prépare un remplacement du sac avec les trois photos du projet. » L’outil `proposer_effet_higgsfield` du [connecteur Dérush](CONNECTEUR.md) prépare un brouillon local. Ouvre **Propositions** dans l’atelier pour le relire et le modifier. Le monteur ne peut ni transférer les fichiers ni confirmer la dépense avec cet outil.

## Installation et contrôles pour le développement

Avec Node 20.12 ou plus récent et npm, `npm run higgsfield:installer` installe le [SDK TypeScript officiel](https://docs.higgsfield.ai/docs/how-to/sdk) dans le moteur utilisateur. Ajoute `-- --cli` pour installer aussi le CLI. Le serveur et l’interface de Dérush n’ont aucune dépendance supplémentaire. Le lancement ordinaire suffit. La commande historique `npm run higgsfield` ouvre la bibliothèque d’essai séparée avec son plafond API local de 5 $. Ce compteur inclut l’exemple et ne représente pas le solde du compte.

- `npm run higgsfield:tests` vérifie le moteur installé. `node --test outils/essai-higgsfield.mjs outils/essai-higgsfield-media.mjs` vérifie les protections et le traitement vidéo.
- `node outils/essai-higgsfield-interface.mjs --montage` teste le parcours complet sur une mire dans Chrome avec des réponses de génération simulées, sans dépense. Sans option ou avec `--accueil`, il couvre aussi le pilote. Ces essais demandent une version de Node avec WebSocket et FFmpeg.
- `npm run higgsfield:devis` demande le prix de l’exemple sans génération. **`npm run higgsfield:exemple` est facturable à la première exécution.** Le [script](../modeles/higgsfield/index.ts) appelle [Seedance 2.5 Text to Video](https://console.higgsfield.ai/models/bytedance/seedance-2.5/text-to-video/api-reference) avec « A cinematic scene at sunset », 5 s, 720p, 16:9. Il soumet une fois via `subscribe`, suit le même identifiant et n’affiche une URL HTTPS qu’après succès. Si seul le verrou d’envoi existe, vérifie la console.
