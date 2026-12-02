# Dérush sur Windows · du premier rush à la voix enregistrée

Étude du 2 décembre 2026 sur la RTX 3090 Ti du poste. La version publique prise comme point de départ est Dérush 12.2.0, au commit `485e6a2`. La branche de travail Windows de Claude a été examinée séparément au commit `6cd245b`. Elle a reçu pendant l’étude le commit `4de502a`, qui ajoute le mouvement de caméra dans une photo en relief. Les mesures ci-dessous ont été faites avec des médias fabriqués pour l’essai. [Dépôt de Dérush](https://github.com/toyrek/derush)

## Trois décisions pour la refonte

1. **Rendre la journée exploitable dès les premiers rushes prêts.** Aujourd’hui, pour préparer le premier dossier de montage, Dérush attend que toute la file des médias se vide. Le meilleur endroit pour gagner du temps humain se situe entre l’import et la première phrase que l’on peut écouter, retenir ou enregistrer. L’assistant de voix off livré avec cette étude utilise déjà ce qui est prêt.
2. **Laisser le monteur travailler sous les yeux du créateur.** La timeline en direct donne une information que le chat donne mal. Un bandeau compact peut montrer le geste en cours, les plans et la tête de lecture. Un clic sur « Montage précis » rendrait la place aux pistes et aux outils. La personne garderait sa disposition pour le projet suivant.
3. **Mesurer chaque étape que la RTX accélère.** Sur cette machine, le temps médian d’encodage H.264 baisse de 40 % sur notre mire. Le temps de rendu de notre composition Remotion baisse de 5 % sur les mêmes images. Le gain perçu dépend de ce qui occupe réellement le poste pendant le montage.

## Ce qui existe déjà et ce que Claude prépare

| Parcours | Dans la version 12.2 examinée | Dans la branche Windows de Claude | Travail qui vient ensuite |
|---|---|---|---|
| Déposer les rushes | Aperçu, son, vignettes, cadrage, transcription et version de montage en arrière-plan. Les originaux compatibles peuvent déjà servir au montage. | Encodage H.264 NVENC testé au lancement à la demande du moteur, décodage matériel sur certains chemins, analyse visuelle Windows. | Prioriser le premier lot exploitable. Mesurer l’attente provoquée par les médias sans rapport avec le passage demandé. |
| Retrouver un passage | Recherche dans les paroles et les étiquettes, planches, onglet Texte, phrases utilisables pour monter. | Whisper sur CUDA, recalage des mots, cadrage qui suit la personne qui parle. | Réunir parole, image et décision « garder » sur la même carte. |
| Améliorer une image ou un son | FFmpeg, kit Remotion, analyse du son, mesures de rythme. Certains moteurs avancés de la version examinée visent le Mac. | Vision sur PC, Demucs CUDA, RIFE, Real-ESRGAN et Blender sur RTX. | Évaluer les visages, les mouvements, les peaux et la synchronisation sur des rushes réels. |
| Suivre le montage | Claude et Codex peuvent agir dans la timeline. Gemini fabrique sa vidéo par le dossier de travail. | Les changements de moteurs se poursuivent dans un autre dossier de travail. | Montrer le geste réel pour les deux premiers et l’étape de travail pour Gemini. |
| Préparer sa voix | Questions en parallèle et prompteur existants. Le texte du monteur arrive d’ordinaire à sa livraison. | — | La rédaction indépendante et la prise sur les rushes sont maintenant reliées dans cette copie de travail. |

### Ce qu’a mesuré ce PC

Core i7-12700KF, 32 Gio de RAM, RTX 3090 Ti avec environ 24 Gio de mémoire vidéo, pilote 621.40. FFmpeg 9.1 et moteur Remotion 4.0.538 installé par Dérush. Mire animée de huit secondes en 1920 × 1080, 30 images/s, sans son. Chaque sortie contient les 240 images attendues. Trois passages par variante, en alternant les configurations. [Temps bruts, tailles et vérifications des fichiers](mesures.json)

| Travail chronométré | CPU, trois temps en s | RTX, trois temps en s | Médiane CPU → RTX | Taille CPU → RTX |
|---|---|---|---|---|
| Encodage H.264 par FFmpeg | 2,189 / 2,149 / 2,140 | 1,321 / 1,289 / 1,296 | **2,149 → 1,296 s** | 11,16 → 14,35 Mo |
| Rendu Remotion avec décodage vidéo et titre animé | 17,085 / 16,253 / 15,090 | 15,662 / 15,191 / 15,443 | **16,253 → 15,443 s** | 8,20 → 9,34 Mo |

Pour FFmpeg, la même source H.264 a été réencodée avec x264 en `slow`, CRF 16, puis avec les réglages de la branche Windows, NVENC `p5`, `hq`, VBR, CQ 20, ajustement spatial et temporel, anticipation de 20 images et trois images B. Le VMAF moyen par rapport à la source décodée est de **98,84** et **98,99**. Le profil RTX produit ici un fichier environ 29 % plus volumineux. Ce sont deux profils de produit différents. Un essai à débit égal sur des visages, des ombres et du texte fin permettra de juger leur compromis pour la livraison. [Méthode VMAF de Netflix](https://github.com/Netflix/vmaf)

Pour Remotion, la même composition préparée une fois contient une vidéo `OffthreadVideo` et un titre animé. Chaque mesure inclut le démarrage du processus de rendu et de son navigateur. Quatre tâches parallèles, BT.709, JPEG 95, même débit demandé de 8 Mbit/s. Une passe exige l’encodage matériel, l’autre le désactive. Le journal de la première confirme `h264_nvenc`. Les durées se recouvrent d’une répétition à l’autre. Ce résultat justifie de mesurer le décodage, le dessin par Chromium et les échanges d’images avant de promettre un gain sur une journée de tournage. [Accélération matérielle Remotion](https://www.remotion.dev/docs/hardware-acceleration) · [Mesurer et améliorer un rendu](https://www.remotion.dev/docs/performance)

La branche de Claude consigne aussi ses propres essais. Sur son exemple 4K de 20 s, l’encodage passe de 45,5 à 10,5 s. Sur un ProRes 4K avec conversion, le temps passe de 6,5 à 6,1 s. Ce sont les résultats rapportés par l’auteur de la branche. Les deux tests de notre tableau ont été exécutés séparément sur le poste.

### Rendu et qualité à développer après la branche Windows

| Priorité | Changement proposé | Critère de décision |
|---|---|---|
| 1 | Enregistrer pour chaque export le temps de préparation, de décodage, de composition, d’encodage et de mixage lorsque le moteur l’expose. Distinguer une première ouverture et une reprise avec cache. | Savoir quelle étape explique l’attente pour le vlog, l’entretien et le montage graphique. |
| 2 | Essayer un export rapide H.264 à débit explicite dans les trois chemins de rendu, avec reprise CPU si le pilote échoue. Garder la qualité actuelle comme point de comparaison. | Vérifier le fichier final, sa durée, le son, la couleur, le poids et le temps. Comparer à débit égal et à qualité visuelle proche. |
| 3 | Réutiliser la version de montage et les segments de rendu valides. Une modification de sous-titre devrait invalider le passage concerné. | Refaire une correction d’une phrase et mesurer le délai jusqu’à l’image vérifiée. Le mixage final doit garder ses raccords et ses transitions. |
| 4 | Planifier la transcription, les traitements de pixels et le rendu selon la mémoire vidéo disponible. Donner la priorité au lecteur quand une personne travaille. | Sur une importation pendant une lecture, suivre images perdues, délai de recherche, mémoire maximale et reprises après saturation. |

La version examinée impose encore un CRF dans `lib/rendu.mjs`, le kit et le relais. Avec le moteur installé, Remotion exige un débit pour le chemin d’encodage matériel et certains réglages de qualité forcent le chemin logiciel. Il faudra traiter l’export de la timeline, celui du kit et celui demandé depuis le bac à sable ensemble. La 3090 Ti possède l’encodage matériel H.264 et HEVC. Elle décode l’AV1, tandis que son encodage matériel AV1 exige une autre génération. Les filtres CPU et les transferts de trames peuvent réduire le gain. [Remotion](https://www.remotion.dev/docs/hardware-acceleration) · [FFmpeg avec les GPU NVIDIA](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.0/ffmpeg-with-nvidia-gpu/index.html) · [Matrice des GPU NVIDIA](https://developer.nvidia.com/video-encode-and-decode-gpu-support-matrix-new)

Pour valider la qualité, prendre trois petits jeux autorisés et conservés localement. Un entretien français révèle les consonnes coupées et les erreurs sur les noms. Une journée verticale filmée au téléphone révèle les erreurs d’orientation, de cadence variable, de conversion HDR et de cadrage des visages. Un montage de nuit avec texte animé révèle les aplats, les bandes de couleur et les halos d’accentuation. Comparer l’original, l’aperçu et le fichier final au même instant, vérifier une coupe à la parole, la lisibilité sous l’interface TikTok et le niveau de la musique sous la voix. Réserver l’agrandissement et l’interpolation aux plans que l’on juge meilleurs après comparaison.

## Dérusher une journée sans passer par la timeline

**Première vue proposée.** À l’import, afficher les cartes des premiers moments prêts, dans l’ordre du tournage. Chacune montre une image, une citation ou un événement visible, le nom du rush et son instant. Un clic lit les quelques secondes autour. Trois actions suffisent pour ce travail — garder, écarter, laisser de côté pour le moment. Le filtre « Muet » conserve sa place pour les plans d’ambiance.

**Recherche proposée.** Pour « le moment où on rate le train », réunir les résultats des transcriptions, des descriptions visuelles et des notes. Afficher l’origine de chaque résultat, par exemple « entendu à 00:14 » ou « vu sur la planche ». Les mots alignés servent à poser les entrées et sorties. Une respiration avant et après est conservée à l’écoute. Les meilleures prises, les silences et les répétitions restent des propositions réversibles. Le montage par sélection d’une phrase existe dans Dérush et se retrouve dans le parcours d’un éditeur professionnel. [Montage par transcription dans Premiere](https://helpx.adobe.com/uk/premiere/desktop/edit-projects/edit-video-using-text-based-editing/edit-sequences-using-text-based-editing.html)

**Ordre de traitement proposé.** Produire un aperçu et quelques images, puis les premières paroles et enfin l’analyse approfondie. Faire passer les rushes marqués ou consultés devant les prises restantes. La première demande de montage attend actuellement la fin de la file dans `lib/claude.mjs`. La remplacer par une attente sur les seuls fichiers nécessaires exige de conserver un état par média, de publier chaque résultat une fois terminé et de signaler combien de rushes restent à analyser. Tester une reprise après fermeture et une deuxième demande pendant l’indexation.

**Outils à comparer.** La branche de Claude apporte déjà la transcription CUDA et le recalage. Évaluer sa version sur les mêmes phrases françaises avant de changer de moteur. `faster-whisper` propose le traitement par lots et la détection d’activité vocale. Pour des rushes muets longs, essayer le détecteur adaptatif de PySceneDetect sur les aperçus, puis retenir une image représentative de chaque plan. Les panoramiques, les flashes et les plans filmés en marchant constituent de bons cas d’erreur. Mesurer les instants retrouvés et les faux découpages. [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) · [Détecteurs disponibles](https://www.scenedetect.com/docs/latest/api/detectors.html)

## Voix off et écriture TikTok

**Parcours livré dans cette copie.** Ouvrir « Voix off », choisir « Je l’enregistre », puis « Écrire mon texte ». La première feuille propose aussi d’écrire directement. Une deuxième session rapide de l’IA sélectionnée lit le brief, les réponses, les transcriptions, les analyses et jusqu’à douze planches déjà disponibles. Elle reçoit les temps source et film des plans déjà posés. Si la vidéo est vide, elle propose son propre ordre. Chaque phrase a un média, un instant dans la source et une plage dans le film. La préparation se lance au clic et peut être arrêtée indépendamment du montage.

« Enregistrer en le lisant » ouvre le prompteur. On peut changer les mots, voir quels passages débordent et enregistrer avec le montage. Avant les premières coupes, le prompteur montre le rush de la phrase en sourdine. La case « Utiliser cette prise comme voix off du montage » permet de poser directement la voix à zéro même quand les pistes vidéo sont encore vides. Décocher la case garde la prise dans les médias. La rédaction appartient à la vidéo ouverte lors de la demande. Les repères correspondent à l’état du montage à ce moment-là. Un suivi des phrases devenues trop longues après une nouvelle coupe serait l’étape suivante.

![Prise de voix dans Chrome sous Windows, le rush du marché à côté du texte à lire](prise-sur-rush.png)

*Projet d’essai avec des vidéos et un micro simulés. Le titre du rush change en même temps que le passage à lire.*

**Compétences sélectionnées.** La bibliothèque contient déjà `storytelling-and-narrative`, `tiktok-script` et `short-form-video-script`, issues de la collection MIT au commit relevé dans Dérush, `f28cef2b7067`. Elle contient aussi `viral-tiktok-content`, MIT, `349e495d9702`. L’assistant utilise la compétence de récit et ajoute `tiktok-script` quand la destination choisie est TikTok ou quand la demande ou le brief le mentionne. Charger les quatre pour toute vidéo allongerait le contexte et imposerait des conventions de réseau à un documentaire. [Collection social-media-skills](https://github.com/social-media-skills/skills) · [Collection de scripts courts de Vyral](https://github.com/vyralcontent/content-skills)

**Une accroche vérifiable à l’image.** Dans un exemple fictif, le rush M1 à 00:04 montre un rideau de marché fermé. M2 à 00:11 montre son ouverture et la première fournée. Un début possible est « À six heures, le marché est encore fermé. » Cette phrase exige une heure confirmée. « Regarde ce qui sort en premier » fonctionne si la révélation suit vraiment. La phrase du prompteur contient les mots prononcés. On peut laisser l’ouverture du rideau s’entendre avant la phrase suivante.

TikTok décrit une structure accroche, développement et conclusion dans ses conseils publicitaires. Pour la recommandation organique, la plateforme cite notamment le temps passé, les vidéos regardées jusqu’au bout et celles passées. Pour le créateur, comparer deux débuts sur des films de sujet et de durée proches, en notant la rétention du début et le taux de complétion après une publication qu’il a choisie. Cela donne des observations sur son public. Un nombre de vues isolé ne permet pas d’attribuer l’effet à la phrase. [TikTok Creative Codes](https://ads.tiktok.com/business/en-US/creative-codes) · [Fonctionnement des recommandations TikTok](https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content)

**Une petite IA locale reste une option à évaluer.** Le parcours actuel fonctionne avec le compte IA choisi et son niveau rapide. Une candidate séparée est Qwen3-4B-Instruct-2507 avec llama.cpp sur CUDA ou Metal. Comme ce modèle travaille sur du texte, lui donner pour l’essai le dossier déjà enrichi par l’analyse visuelle. Comparer en aveugle, sur dix briefs français, la fidélité aux rushes, les corrections par phrase, le temps jusqu’à un texte enregistrable et la gêne pour la lecture et le rendu simultanés. Une distribution éventuelle pourra suivre le mécanisme de moteurs installés sur demande, avec licence, version et empreinte vérifiées. [Modèle de Qwen](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) · [Moteur llama.cpp](https://github.com/ggml-org/llama.cpp)

## Lisibilité du logiciel

![Disposition de Dérush 12.2 dans Chrome sous Windows avec la proposition de voix off à gauche et dans la conversation](editeur-avant.png)

*Capture de départ. Le bouton du micro attire l’œil dans les médias et la même proposition occupe une carte entière à droite. Les outils de coupe occupent une rangée avant le premier plan.*

| Ce que l’on voit dans l’application | Proposition à prototyper | Comment la vérifier |
|---|---|---|
| La voix off propose une même action à gauche et dans le chat. La zone d’écriture et les cartes se disputent la hauteur. | Garder « Ma voix » avec les médias. Réserver la carte détaillée du chat au moment où le texte attend d’être lu. Garder la zone d’écriture à position fixe. | Trouver comment démarrer une prise pendant le montage, sur un écran de portable, puis retrouver le dernier message sans défilement. |
| Les messages, le travail de l’IA et les résultats se succèdent dans une colonne étroite. | Au-dessus de la zone d’écriture, garder un état court tel que « Claude place le plan 4 ». Regrouper les gestes par tâche dans un détail repliable. Laisser les décisions et la vidéo livrée dans le fil. | Identifier en un regard qui travaille, sur quoi et si une action humaine est attendue. Tester avec plusieurs ajouts en cours de montage. |
| La timeline complète reste affichée même avant la première coupe. Les bords peuvent déjà être redimensionnés à la souris. | Proposer « Suivre le montage » et « Montage précis ». En suivi, réutiliser la même timeline, son curseur et ses plans visibles. Donner au lecteur la hauteur libérée. Garder l’annulation et une commande pour revenir au même instant et au même zoom. | Observer dix gestes de l’IA en vue compacte, puis ajuster une coupe et revenir au suivi. Vérifier la synchro du curseur et l’accès au clavier. |
| Plusieurs actions du haut reposent sur une petite icône et une infobulle. | Ajouter un libellé aux actions fréquentes, par exemple « Voix off » et « Équipe ». Employer le même pictogramme de micro pour la prise, un seul pictogramme d’activité pour le travail en cours, et un nom accessible sur tous les boutons. | Vérifier la navigation au clavier, le focus visible et le contraste des icônes. Viser 32 px de zone cliquable quand la place le permet. WCAG 2.2 donne un minimum de 24 px CSS avec des exceptions d’espacement. |

Références pour vérifier les icônes à l’écran et les actions au clavier. [Taille des cibles selon le W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) · [Contraste des éléments d’interface](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

La feuille initiale détaillait déjà ce que l’IA pouvait lire mais ne proposait que de préparer des questions. Le prompteur signalait déjà les phrases trop longues. Ces deux éléments méritent de rester visibles. [Feuille de questions avant modification](questions-avant.png) · [Prompteur avant modification](prompteur-avant.png)

## Relais Hollywood et sécurité

**Parcours livré.** Dans « Ton équipe » en mode Hollywood, déplier « Mode Switch » et cocher les IA de relais. Une destination doit être connectée. À **10 % restants ou moins** sur une fenêtre générale mesurée dans les dix dernières minutes, une nouvelle demande peut passer à une IA cochée. Dérush utilise l’app-server de Codex et les annonces de Claude. Gemini peut servir de relais avec un quota inconnu. Une marge confirmée est prioritaire. Quand toutes les destinations autorisées sont basses ou déconnectées, le monteur utilise ce qui lui reste.

Le dossier, les échanges utiles et les messages en attente accompagnent la reprise dans le respect des espaces et des comptes. Un travail déjà lancé continue. Si Claude signale un quota bas en cours de route, la nouvelle consigne attend le passage de main. Un épuisement effectif peut provoquer une reprise dans le dossier, une fois par demande. Le réglage s’applique au montage Hollywood. La publication et le crédit API gardent leurs propres autorisations. Chaque IA emploie le compte choisi dans Connexions, et changer de compte reste un geste de la personne. [Conditions européennes d’OpenAI](https://openai.com/fr-FR/policies/eu-terms-of-use/) · [Conditions grand public d’Anthropic](https://www.anthropic.com/legal/consumer-terms)

## Ordre de livraison proposé

| Prochaine étape | Résultat que le créateur doit pouvoir constater | Mesure locale |
|---|---|---|
| 1. Essayer le prompteur et le relais de cette copie | Sur un vlog, enregistrer une voix utilisable pendant que le monteur travaille. Le prochain message reste visible lors d’un relais. | Temps import → texte prêt, texte prêt → prise conservée, phrases retouchées, relais aboutis. |
| 2. Intégrer le travail Windows de Claude puis rejouer les mêmes cas | Sorties conformes sur machine RTX et sur machine sans NVIDIA, export compris. | Durée médiane et dispersion sur trois passages ou plus, poids, durée exacte, VMAF avec référence et contrôle humain sur les trois scènes. |
| 3. Prototyper le dérushage progressif et la timeline compacte | Trouver et garder trois prises, comprendre le geste de l’IA et corriger une coupe sur un écran de portable. | Temps jusqu’au premier moment utile, temps pour trois prises, erreurs de sélection et nombre d’ouvertures du chat. |
| 4. Tester le modèle de voix local sur les mêmes briefs | Produire une narration aussi facile à lire et fidèle aux images tout en gardant le lecteur fluide. | Préférence en aveugle, erreurs factuelles, délai, mémoire GPU et images perdues. |

**Vérifications effectuées.** Sous Windows, les 307 contrôles réussis couvrent l’interface dans Chrome (74), le lancement et le relais des IA (64), la rédaction de voix off (55), l’équipe et le graphiste (56), l’enregistrement (39) et les chemins Windows (19). Sous Linux dans WSL, les suites Hollywood (91), Gemini (77), comptes (48) et quotas (22) ajoutent 238 contrôles réussis. L’essai des deux assistants garde le monteur du projet en activité jusqu’à la livraison du texte par le rédacteur. L’essai Chrome va jusqu’à l’enregistrement de la prise, sa pose et son retrait de la timeline. Le nettoyage d’images du graphiste, optionnel, demande le Python de Dérush et n’a pas été exercé par cette suite.

Les changements de cette étude s’appliquent en vérification à blanc sur la branche Windows de Claude au commit `4de502a`. Le petit correctif du test des chemins Windows est déjà identique dans les deux copies. La validation repose sur des composants locaux réels, Chrome et des assistants simulés pour les tests fonctionnels. Une journée complète de rushes, la qualité éditoriale d’un vrai modèle sur les images du créateur, le micro physique et une session dans la coque macOS restent à évaluer.

## Ce qui a été livré en 12.3

La 12.3 réunit la refonte de l’éditeur et les ajouts Windows de la branche `windows-alternatives` jusqu’au commit `48324b7`.

| À l’essai sur le même projet | Changement livré |
|---|---|
| Le lecteur donnait deux consignes de montage et les actions pour la voix étaient répétées à gauche et à droite. | Le lecteur ouvre les rushes depuis leurs vignettes. Les trois boutons de médias tiennent sur une ligne. Le chat propose directement « Écrire mon texte ». |
| Sur une fenêtre de 1 464 pixels de large, la timeline vide occupait 290 pixels de haut. | La vue Suivi occupe 151 pixels sur cette scène. Les pistes occupées et le geste de l’IA restent visibles. Montage précis conserve le zoom et la position. La fenêtre retient le choix. |
| Sur un écran de portable, les commandes de voix off et de cadrage étaient difficiles à retrouver. | À 1 280 × 720, la rédaction, le guide, le message à l’IA, les formats et le zoom restent accessibles. Le clavier permet de changer de vue et l’interface respecte le réglage de mouvement réduit. |

[Éditeur avant la passe](editeur-avant.png) · [Vue Suivi après la passe](editeur-suivi.png) · [Sur un écran de portable](editeur-portable.png) · [Un plan posé en direct](timeline-direct.png)

Les contrôles ont aussi reproduit un défaut de copie des dossiers accentués avec Node sous Windows. Un montage demandé dans un projet intitulé « Japon à distance » retrouve désormais le kit, ses sons et sa vidéo livrée. Sur la RTX, les vrais moteurs ont produit un ralenti de 48 images et un agrandissement de 128 × 80 à 256 × 160. Le relief a été essayé avec la carte et sur processeur seul.
