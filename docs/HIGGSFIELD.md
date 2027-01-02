# Effets spéciaux dans Dérush

Ouvre un rush vidéo, choisis le passage puis clique sur **VFX**. Depuis la timeline, sélectionne un plan et clique sur **Effets spéciaux · Higgsfield** dans l’inspecteur. Tu peux aussi partir de **Habiller → Effets → Higgsfield** pour créer un plan de raccord. L’atelier s’ouvre dans le projet courant.

**[Tournage du canapé et premier essai](ESSAI-VFX-CANAPE.md)** · **[Piloter avec le connecteur](CONNECTEUR.md#préparer-un-effet-spécial)**

## Commencer par les conseils

Le mode **Intelligent** est le réglage de départ d’un projet. L’atelier ouvre **Conseils**. Il repère les demandes écrites en français dans le brief, les cartes du storyboard de la vidéo active et les indications des plans. Tu peux aussi décrire un geste puis cliquer sur **Comparer**. Cette lecture utilise des règles sur les mots du projet. Elle peut manquer une nuance et ne regarde pas les images. Vérifie les temps et les zones à protéger sur le rush.

Chaque besoin indique la prise utile, une possibilité locale, le gain attendu d’un modèle et ce qu’il faut contrôler. Les tentatives de la simulation servent à estimer le coût de plusieurs essais. Choisis les lignes à compter, le traitement de chaque ligne et une à dix tentatives. Les deux colonnes donnent des scénarios alternatifs. Un tarif inconnu reste **sur devis**. Les clips trop longs demandent plusieurs passages et le total affiché peut être partiel. Aucune commande ne part pendant cette comparaison.

### Le budget du projet

Ouvre **Budget** dans VFX. Chaque option s’applique à toutes les vidéos et à tous les espaces du projet à cet emplacement sur cet ordinateur.

| Mode | Ce que Dérush propose |
| --- | --- |
| **Intelligent** | Préférer le local quand il répond au besoin. Comparer un essai à la qualité supérieure pour les plans difficiles. |
| **Local uniquement** | Garder les traitements sur l’ordinateur. Bloquer les transferts et les achats Higgsfield. |
| **Qualité maximale** | Privilégier la qualité adaptée à chaque opération. Les plafonds et les deux accords restent obligatoires. |

Les alertes de repérage arrivent automatiquement. Si tu préfères travailler sur demande, décoche **Me prévenir des effets repérés dans le projet**. Les propositions en cours, les refus et les validations restent visibles.

Tu peux fixer quatre montants, pour le projet et pour chaque plan, en dollars API et en crédits du compte. Les crédits CLI et Editing Room partagent la même enveloppe. Dérush ne convertit pas les crédits en dollars. **Vide** laisse décider sur chaque devis. **0** ferme l’accès concerné. Le suivi distingue montants engagés, en attente, confirmés et incertains. Il commence avec ce registre local et ne comptabilise ni taxes, ni anciennes dépenses, ni achats faits ailleurs. Déplacer ou dupliquer le dossier du projet crée une autre enveloppe. Les plafonds de deux ordinateurs ne se synchronisent pas.

Un extrait dans un plan identifié de la timeline utilise le compteur de ce plan. Sans correspondance unique, les essais sont groupés par rush de la vidéo active. Les créations sans rush, décors fixes compris, partagent un compteur pour la vidéo. Un changement de plan ou de montage peut modifier ce rattachement. Le plafond de projet reste commun. Pour une limite ferme sur plusieurs montages, fixe aussi ce plafond.

**La personne autorise le transfert**, qui peut inclure le texte, une copie muette et des images. **Elle confirme ensuite le montant** du devis. Un plafond ou une consigne écrite ne remplace aucun de ces gestes. Le serveur vérifie de nouveau le prix et le compte puis réserve le montant avant la demande. Un tarif changé, un devis expiré ou un dépassement arrête l’envoi. Le plafond s’applique aux devis validés ici. Le solde et la facturation définitive restent ceux du fournisseur. Un envoi incertain reste compté. Si la connexion tombe, vérifie le compte avant toute autre tentative.

## Utiliser l’ordinateur sans abonnement vidéo

Dans **Sur cet ordinateur**, choisis un passage de 0,5 à 30 s. Garde une marge autour de l’action. Les calculs ont besoin de FFmpeg. Les modèles locaux facultatifs se téléchargent séparément. Après installation, le traitement n’utilise ni compte vidéo ni API de génération.

| Besoin | Premier essai |
| --- | --- |
| Changer une pièce | **Remplacer le décor** avec une photo ou une vidéo. Essaie la prise témoin sans acteur, le détourage de personne, le contour manuel ou le masque d’objet. **Tester la découpe** montre le résultat sur une seule image avant tout rendu long. |
| Détourer une toile | **Fond vert ou bleu**. Ajuste l’intensité et l’ambiance du nouveau fond. Vérifie les cheveux, le tissu et les reflets. |
| Cacher une plaque | **Masquer une plaque ou un écran**. Garde une marge de sécurité. Utilise les positions Début et Fin ou le suivi optique disponible avec Vision PC. Vérifie chaque image et les reflets. |
| Ajouter un élément | **Incruster un élément** avec une image transparente ou une vidéo du projet. Vérifie les mains et les occlusions. |
| Effacer un objet fixe | **Effacer un petit objet fixe**. Trace un rectangle avec une marge de fond autour de l’objet. **Couleurs voisines** convient aux murs uniformes. Le choix **LaMa** utilise le modèle de l’effaceur de texte de Dérush pour reconstruire une seule pièce de décor, sur trépied. La lumière doit rester constante et la zone dégagée pendant toute la durée. |
| Reprendre une palette | **Accorder à une image de référence** compare la luminance et les couleurs de la première image du rush et de la référence. La correction est stable sur le plan. Vérifie le résultat sur une image puis règle l’intensité. |
| Refaire une ambiance | **Éclairer une zone** pour un halo animé ou **Étalonner le plan** pour la palette. Le changement de lumière du décor seul préserve le sujet. |
| Bouger la caméra | **Mouvement de caméra 2D** et **Changer le cadre** utilisent les pixels filmés. Un vrai profil demande un autre angle de prise de vue. |
| Finir un plan | **Réduire le scintillement**, **Fluidifier un mouvement**, **Renforcer les détails**. Surveille les doubles contours et les déformations. |

Sur un PC équipé de Vision, le choix **Isoler dans le cadre · SAM 2.1** donne accès à l’installation facultative de [SAM 2.1 de Meta](https://github.com/facebookresearch/sam2) au [format ONNX](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX). Quatre fichiers, environ 156 Mo, sont vérifiés dans le dossier utilisateur. Le modèle isole un objet sur une image. Pour le déplacer, le suivi disponible utilise des repères optiques et peut perdre l’objet. Les corrections **garder le rush** et **remettre le fond** restent fixes et sont incompatibles avec ce suivi. Pour une caméra verrouillée, combine un masque de meuble et le détourage de la personne.

### Échange manuel avec Runway ou Luma

**Copie muette** prépare dans Dérush une zone ou le cadre entier, sans le son. Vérifie la copie et utilise **Afficher le fichier**. Si tu as recours à [Runway](https://docs.dev.runwayml.com/assets/uploads/), [Luma](https://docs.lumalabs.ai/docs/modify-video) ou un autre outil, tu choisis toi-même ce que tu transmets. Les conditions et les frais de ce service restent extérieurs au budget Dérush. Importe la retouche sans couper ni recadrer, choisis **Retour de Runway, Luma ou autre**, retrouve la copie et sélectionne la vidéo traitée. Dérush vérifie le raccord, reprend le son du rush et restaure les zones protégées.

## Choisir un accès Higgsfield

Dans **Connexions → Higgsfield → Ouvrir**, choisis l’accès que tu veux utiliser. Le bouton **Accès** en bas de l’atelier te ramène à ces réglages. La préparation du passage fonctionne sans connexion au service.

Si tu as déjà un compte, passe directement par **Se connecter** ou **Créer une clé**. Pour une première inscription, les deux choix ci-dessous donnent accès aux mêmes outils dans Dérush.

**Publicité · Lien affilié Higgsfield.** Si tu crées ton premier compte et souscris un abonnement éligible dans les 15 jours, YABAÏ peut recevoir une commission. Les dépenses API et les packs de crédits sont exclus du [programme public](https://higgsfield.ai/affiliate/terms-of-use-agreement).

[Créer un compte Higgsfield via YABAÏ](https://higgsfield.ai?fpr=tarik-bcf3cc) · [Accéder à Higgsfield sans affiliation](https://higgsfield.ai/)

| Accès | Première utilisation | Prix |
| --- | --- | --- |
| **Clé API** | Clique sur **Installer le moteur API** si nécessaire. [Crée une clé](https://open.higgsfield.ai/api-keys), puis clique sur **Fichier local**. Ouvre le fichier indiqué dans un éditeur de texte et renseigne `HF_CREDENTIALS=identifiant:secret`. Clique sur **Vérifier**. | Devis en dollars. La vérification utilise une description d’essai, sans lancer de rendu. |
| **Mon compte** | Installe le [CLI officiel](https://higgsfield.ai/cli) depuis la fenêtre si nécessaire. Clique sur **Se connecter** et termine la connexion dans le navigateur. **Vérifier** indique le compte, le forfait et les crédits. | Devis en crédits de l’espace sélectionné. Les modèles et le solde accessibles dépendent du compte. |

**Editing Room** est un troisième accès, indépendant de la clé et du CLI. Clique sur **Se connecter** pour relier le [service MCP de Higgsfield](https://higgsfield.ai/creator-hub/help-center/integrations/how-do-i-connect-higgsfield-to-ai-agent) dans le navigateur. La session dure en mémoire côté serveur. Les choix disponibles dépendent du compte et de la réponse du service. Le client MCP de Dérush ne reçoit aucun jeton de ce service.

Aucun passage automatique d’un accès à l’autre. Si tu as plusieurs espaces de facturation ou qu’aucun n’est sélectionné, clique sur **Vérifier**, choisis l’espace voulu et clique sur **Utiliser cet espace dans le CLI**. Ce choix vaut aussi pour les autres usages du CLI sur cet ordinateur. Vérifie le compte et l’espace avant l’envoi.

La clé reste côté moteur, dans `.env.local` sous `moteurs/higgsfield` du dossier utilisateur de Dérush. Sous Windows, ce dossier est `%APPDATA%\Dérush\moteurs\higgsfield`. Le fichier est local et en clair, protégé par les droits de ta session. Garde-le hors du projet, de Git, des commandes et des conversations. Si une clé a circulé, remplace-la et révoque l’ancienne dans la console.

**Catalogue** permet de comparer les opérations intégrées. Avec **Mon compte → Vérifier**, Dérush relit la liste des modèles et des parcours du CLI. Une entrée qui n’a pas de bouton de préparation est consultable uniquement. Une vérification est gardée en mémoire dix minutes. L’installation d’un moteur ne prouve ni la connexion, ni l’accès à une opération, ni le solde.

## Choisir l’effet

| Tu veux… | Modèle proposé | Références |
| --- | --- | --- |
| Remplacer un sac déjà porté ou un objet visible | [Genjutsu](https://open.higgsfield.ai/models/higgsfield/genjutsu/object-swap/v1.0/api-reference) ou Genjutsu Light | Une à huit photos du même objet. Privilégie l’angle visible dans le rush, puis les détails utiles. |
| Ajouter un objet absent, changer une partie du décor ou effacer un élément | [Seedance 2.6](https://open.higgsfield.ai/models/bytedance/seedance-2.6/video-edit/api-reference) ou Seedance 2.6 Flash | Les photos sont facultatives. Décris le mouvement, les ombres et le contact avec la scène. |
| Créer un plan de coupe | Seedance 2.6 ou Flash | Texte seul ou accompagné de photos, entre 4 et 10 secondes entières, en 16:9, 9:16 ou 1:1. |
| Reprendre le modèle du premier essai | [Seedance 2.5](https://open.higgsfield.ai/models/bytedance/seedance-2.5/video-edit/api-reference) | Retouche de rush avec ou sans photos, ou création à partir de texte seul. |

Le catalogue intégré comprend **24 choix par le CLI**, dont les cinq choix du tableau sont aussi disponibles par clé API, et **7 opérations Editing Room**. Voici les autres usages.

- Créer un fond fixe avec Nano Banana 2 Lite ou Nano Banana Pro et le réutiliser sur chaque image.
- Transférer un mouvement avec Genjutsu ou sa version Lite. L’identité et les gestes peuvent changer.
- Essayer MAGI 2.5, Happy Wan, Muse Video 2.0, FLUX 3 Video Edit ou Kling Omni Edit selon le type de plan. Cinema Studio, Draw to Video et Reframe servent à la création, au guidage par croquis et au changement de format.
- Produire un masque ou une carte de profondeur, réduire le scintillement, interpoler ou agrandir avec les outils vidéo disponibles dans le catalogue. Un masque ou une carte de profondeur est une étape de travail à examiner.
- Dans **Editing Room**, préparer une lumière par style, référence ou description, changer l’angle, simuler un mouvement de caméra, retoucher un élément ou remplacer un produit. Le catalogue propose 16 éclairages, 16 angles et 18 mouvements. Un angle généré peut inventer les surfaces cachées.

Les photos guident la génération. Elles ne servent pas à entraîner un modèle dans Dérush. Pour les ajouter, importe des images JPEG, PNG ou WebP dans les médias du projet. Les options Light et Flash restent facturables.

## Retoucher un rush

1. Choisis **Retoucher un rush** et un passage de **0,5 à 10 secondes** sans coupe, jusqu’à **30 secondes** dans Editing Room. L’opération **Cadre entier** exige un choix distinct. Tous les sujets visibles y sont exposés, sans protection de zone. Vérifie la durée et les points d’entrée et de sortie. Dérush accepte MP4, MOV, M4V, MKV et WebM aux dimensions paires. Il reprend la conversion de couleur Log configurée sur le média. Pour le HDR, FFmpeg doit disposer de zscale. La retouche et le rendu recomposé sont en SDR.
2. Trace **Début** autour du sujet avec assez de place pour les ombres et les points de contact. Si le sujet bouge, trace **Fin**. Le masque rectangulaire ou elliptique se déplace en ligne droite. Un changement de direction important se travaille mieux en plusieurs passages. Un cadre doit mesurer au moins 128 pixels de côté. Le rectangle englobant doit rester sous 85 % de l’image avec un rapport des côtés inférieur ou égal à 2,4.
3. Utilise **Protéger** pour noircir un rectangle fixe dans la copie transmise et conserver l’image originale à cet endroit au retour. Pour écarter un visage, vérifie son trajet sur tout l’extrait. Il n’y a pas de détection ni de suivi automatique des visages.
4. Choisis une intention ou écris ta consigne. Pour un vélo, tu peux demander « Remplacer seulement le sac. Garder les bretelles en contact avec les épaules pendant chaque coup de pédale. Conserver les gestes, les plis du vêtement, les ombres et les passages des bras devant le sac. »
5. Clique sur **Préparer l’extrait**. Regarde toute la copie muette et les photos. La vidéo transmise couvre le rectangle qui englobe les deux positions, même avec un masque elliptique. Le son reste sur cet ordinateur. Pour l’API et le CLI, si nécessaire, la copie ralentit jusqu’à la seconde entière suivante, avec un minimum de 4 secondes. Editing Room reçoit la durée à l’image près à 24 images/s. Ainsi, un passage de 2,5 secondes est envoyé sur 4 secondes sans prendre d’images en dehors de ta sélection.
6. Si tout convient et que tu as les autorisations nécessaires, coche l’accord et clique sur **Envoyer et obtenir le prix**. **Ce clic transfère déjà le texte, la copie éventuelle et les photos choisies à Higgsfield.** Pour un nouveau plan, seuls le texte et les photos choisies partent. Voir les [conditions de conservation](https://docs.higgsfield.ai/docs/concepts/billing-and-retention) et le [transfert des fichiers](https://docs.higgsfield.ai/docs/concepts/file-uploads).
7. Lis le prix puis clique sur **Générer pour…** pour lancer une demande payante. Le montant indiqué avant le transfert est estimatif. Un devis peut reprendre le barème par seconde avant remises. Dérush vérifie à nouveau le prix et l’accès choisi avant l’envoi. Un changement bloque la création. Le devis est valable dix minutes.

## Contrôler et monter

Dans **Mes rendus**, rouvre un résultat ou reprends le suivi d’une demande existante dans le même projet, le même espace et la même vidéo. Tu peux fermer la fenêtre une fois la demande confirmée. Si l’envoi reste **À vérifier**, consulte [tes demandes Higgsfield](https://open.higgsfield.ai/dashboard) avant toute nouvelle tentative. Dérush ne renvoie jamais automatiquement une création. Une annulation, un refus ou une modération ne donnent aucun plan à importer.

Au retour, Dérush retrouve la durée du passage et réintègre la zone dans une copie avec la piste sonore d’origine réencodée. Déplace la séparation **Original / Retouche** pendant la lecture. Zoome jusqu’à **× 6**, fais glisser l’image et utilise les flèches à côté de **Lire** pour avancer ou reculer d’une image. Pendant le tracé du masque, **Déplacer** et **Tracer** permettent d’alterner entre les deux gestes. Le zoom du lecteur ne change pas le cadrage envoyé.

Clique sur **Détail HD** pour arrêter la lecture et comparer avec l’image issue du fichier source, jusqu’à 3 840 pixels de côté. Le déplacement dans le temps rétablit l’aperçu léger. Vérifie les raccords aux épaules, les mains devant le produit, les détails du logo et la continuité d’une image à la suivante. L’IA peut modifier ce qui entre dans le cadre. La fidélité du produit et une conservation pixel pour pixel après compression ne sont pas garanties.

- **Créer une variante locale** reprend le résultat brut et le rush. Ajuste contour, retrait, opacité, lumière et saturation, puis décale l’effet aux repères **Début**, **Milieu** et **Fin**. Chaque variante garde les précédentes, sans nouvel envoi ni coût de génération.
- **Afficher le fichier** le retrouve sur ton ordinateur. **Ajouter aux rushs** référence le nouveau fichier dans le projet. L’original est conservé.
- **Poser sur P…** ajoute une superposition muette et annulable. Le son provient une seule fois du plan d’origine. Ce raccourci demande un plan correspondant sans ambiguïté, à vitesse normale, sans lecture inversée, transition ou animation incompatible. À défaut, le résultat reste importable pour un placement manuel. Le calque reste indépendant. Si tu déplaces le plan après la pose, vérifie aussi le placement du calque.

Pour reprendre un calcul local, ouvre **Mes rendus → Reprendre les réglages**. Tu retrouves notamment les cadres, les contours, les références et le déclenchement. La variante est un nouveau fichier. Les anciens rendus sans réglages et les échanges par fichier restent en consultation.

Pour un reçu Higgsfield rattaché à un rush, le contrôle calcule aussi ce que coûterait chaque seconde si tu retenais le passage entier. Il additionne les essais de son compteur de plan, y compris les montants incertains, hors remboursements confirmés. Un passage raccourci au montage changerait ce calcul.

Le bouton **Contrôler** compare la durée, la présence du son, la luminosité et les composantes rouge, verte et bleue (RVB). Un produit peut changer de couleur sans changer de luminosité. Relis les instants signalés. Ces mesures sur images réduites ne reconnaissent pas un visage, une marque ou une plaque et ne donnent pas de note artistique.

- **Auto** utilise la protection de la retouche ou le cadre entier.
- **Zone** permet de tracer un rectangle sur un détail à conserver. Pour suivre un déplacement simple, choisis ensuite **Zone à la fin** et trace le second rectangle. Dérush interpole les deux positions en ligne droite. Le tracé sert uniquement au contrôle.
- **Cache noir** mesure la part encore claire du rectangle. Vérifie la plaque, les bords et les reflets à taille réelle sur chaque image.

Les résultats locaux restent sous `locaux` et les fichiers Higgsfield terminés sous `plans` dans le moteur. Les reçus de suivi et les générations brutes utiles aux variantes restent sous `travaux`. Garde ces dossiers et tes sources tant que le projet les utilise.

## Demander une proposition au monteur

Demande par exemple « Repère deux secondes où le cycliste est de dos et prépare un remplacement du sac avec les trois photos du projet. » L’outil `proposer_effet_higgsfield` du [connecteur Dérush](CONNECTEUR.md) prépare un brouillon local. Ouvre **Propositions** dans l’atelier pour le relire et le modifier. Le monteur ne peut ni transférer les fichiers ni confirmer la dépense avec cet outil.

## Installation et contrôles pour le développement

Avec Node 20.12 ou plus récent et npm, `npm run higgsfield:installer` installe le [SDK TypeScript officiel](https://docs.higgsfield.ai/docs/how-to/sdk) dans le moteur utilisateur. Ajoute `-- --cli` pour installer aussi le CLI. Le serveur et l’interface de Dérush n’ont aucune dépendance supplémentaire. Le lancement ordinaire suffit. La commande historique `npm run higgsfield` ouvre la bibliothèque d’essai séparée avec son plafond API local de 5 $. Ce compteur inclut l’exemple et ne représente pas le solde du compte.

- `node --test outils/essai-effets.mjs outils/essai-effets-porte.mjs outils/essai-effets-studio.mjs outils/essai-effets-locaux.mjs` vérifie les plafonds, le vrai transport MCP sur projet jetable, les services simulés et les rendus locaux. Les essais de Vision et de SAM dépendent de leur installation.
- `node outils/essai-higgsfield-interface.mjs --montage --intelligent --compact` vérifie le mode par défaut, le budget, le catalogue, les contours, l’aperçu et le calcul local.
- `npm run higgsfield:tests` vérifie le moteur installé. `node --test outils/essai-higgsfield.mjs outils/essai-higgsfield-media.mjs` vérifie les protections et le traitement vidéo.
- `node outils/essai-higgsfield-interface.mjs --montage` teste le parcours complet sur une mire dans Chrome avec des réponses de génération simulées, sans dépense. Sans option ou avec `--accueil`, il couvre aussi le pilote. Ces essais demandent une version de Node avec WebSocket et FFmpeg.
- `npm run higgsfield:devis` demande le prix de l’exemple sans génération. **`npm run higgsfield:exemple` est facturable à la première exécution.** Le [script](../modeles/higgsfield/index.ts) appelle [Seedance 2.5 Text to Video](https://console.higgsfield.ai/models/bytedance/seedance-2.5/text-to-video/api-reference) avec « A cinematic scene at sunset », 5 s, 720p, 16:9. Il soumet une fois via `subscribe`, suit le même identifiant et n’affiche une URL HTTPS qu’après succès. Si seul le verrou d’envoi existe, vérifie la console.
