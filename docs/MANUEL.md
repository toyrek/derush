# Dérush — le manuel

## Première ouverture

Pour un vlog, un jeu entre invités (**Feat and fun**), un cours, un documentaire ou un film, choisis **Vidéo longue** à la création du projet. [Préparer le script, monter par chapitres ou par manches et analyser le film pour YouTube](VIDEO-LONGUE.md).

[Télécharger pour Windows, Mac ou Linux](TELECHARGER.md) · [Faire ton premier montage en images](PREMIER-MONTAGE.md) · [Guide du montage assisté et du MCP](MONTAGE-AUTOMATISE.md)

Tu peux essayer Dérush sans compte. Dans la bibliothèque, clique sur **Essayer « Japon en train »** ou retrouve l’exemple sous **Menu**. Dérush crée une copie avec cinq plans illustrés et deux pistes audio. Essaie **Espace**, **Couper ici** et **Exporter**. L’autre exemple, **Essayer une interview**, télécharge deux extraits à partir d’une interview de Wikimedia Commons.

## Connecter seulement ce dont tu as besoin

| Pour… | Ouvre… | Ce que tu choisis |
| --- | --- | --- |
| Confier ton montage à une IA | **Connexions → Ton IA** | Claude Code, Codex avec ChatGPT ou Gemini avec Antigravity. Choisis un modèle disponible sur ton compte et le niveau de réflexion. |
| Piloter Dérush depuis ton assistant | **Connexions → Ouvre Dérush à tes IA** | L’application à brancher et les dossiers autorisés pour les rushes du PC. |
| Publier ou consulter tes statistiques | **Treg** dans Connexions | Les réseaux que tu veux relier. La publication demande ton accord. |
| Partager un fichier | **Google Drive** | Les fichiers que tu veux importer ou copier. |
| Créer une voix, une musique ou un bruitage | **Créer** | Ton propre compte ElevenLabs et ses crédits. Tu peux aussi importer tes sons et enregistrer ta voix. |
| Transcrire, analyser et monter localement | **Menu → Réglages et moteurs** | Les outils facultatifs, dont Whisper pour la parole et Python pour les compétences de traitement d’image. |

Dérush restera gratuit et open source. Les services tiers peuvent avoir leurs propres tarifs. Les liens d’inscription affiliés sont signalés avant le clic dans **Mise en route** et **Connexions**, ainsi que dans **Créer** pour ElevenLabs et **Relier mes réseaux** pour Treg. Les commissions éventuelles soutiennent YABAÏ et les projets des jeunes. Tu peux choisir **Continuer sans affiliation**. Si tu as déjà un compte, utilise **Brancher mon compte** pour ElevenLabs ou **Ouvrir Treg** dans le guide des réseaux. [Détails et liens](../README.md#soutenir-les-jeunes-de-yabaï).

## Réalisation

Le [guide du premier plan à la dernière version](REALISATION.md) propose un essai sur « Japon en train ». Tu y trouveras le scénario et la voix, les lieux, l’assistant de tournage, la mémoire, les masques, la projection privée, les histoires du voyage et les versions internationales.

Dans **Outils → Réalisation** ou avec Ctrl K (⌘ K), retrouve les étapes de création et de vérification. Pour alléger l’écran, active **Outils → Mode débutant**. Les réglages de la timeline restent en place. **Revenir à tous les outils** te ramène à ta disposition.

### Dessiner un mouvement

**Dessin animé** ouvre une feuille de dessins avec leurs durées de pose. Commence par **Premier envol**, ou choisis **Vent du soir** dans les exemples pour essayer deux images clés. **Sortie → Calculer le film** ouvre le lecteur, la planche et la loupe. [Suivre le guide du dessin animé](DESSIN-ANIME.md).

### Vérifier une retouche

- **Aperçu final** calcule de deux images à trente secondes de la vidéo ouverte, autour de la tête de lecture. Ajuste les deux bornes puis clique sur **Calculer l’extrait**. Le lecteur utilise la composition complète et règle le niveau du son sur ce passage. Le fichier temporaire disparaît à l’aperçu suivant ou après une demi-heure dans la session.
- **Retouches** compare deux MP4 livrés, y compris sans carte des rushes. Dérush rapproche des images réduites et les niveaux et variations du son, environ douze fois par seconde sur un film court. La résolution temporelle diminue sur un film long. Écoute avant et après chaque retouche avec une courte marge. Un décalage, un changement de compression ou une retouche très petite peuvent fausser ces repères. Pour une lecture continue utilise **Atelier → Passages**.
- **Contrôle du brief** relit la durée et les dimensions du MP4. Tu peux aussi activer la vérification locale des prochaines livraisons de la vidéo ouverte. Ajoute par exemple « Moins de 60 secondes », « Vertical », « Dire : Kamakura », « Ne pas dire : samedi » ou « Silence max 2 s », une demande par ligne. Les mots viennent de la transcription disponible sur ce poste. Les silences se mesurent à partir de 0,6 s à −40 dB. La lecture par l’IA est facultative et lui donne le brief, des planches de cette livraison et les phrases reconnues. Ses indices restent à vérifier. Valide ou demande une reprise ligne par ligne. Le bouton de correction prépare un brouillon. Une autre version du MP4 ou un brief modifié demande une nouvelle lecture.
- **Diagnostic** rapproche le dernier échec de la file des médias absents et du moteur de rendu. Aucun compte n’est changé.

### Reprendre les parties déjà rendues

Coche **Réutiliser les parties inchangées** dans **Créer la vidéo**, à chaque rendu concerné. Sur la timeline de Dérush, le premier calcul prépare des fragments de six secondes. Il peut être plus lent. Les suivants comparent les fichiers, le style, les calques, les sous-titres, les transitions et les sons. Un changement global, par exemple la durée ou le format, peut tout faire recalculer. En cas d’incompatibilité le moteur reprend le film entier. Les compositions libres rédigées par un agent gardent leur propre rendu. Le cache, jusqu’à 3 Go par projet après un rendu réussi, contient des images et du son sur cet ordinateur. Tu peux le vider dans **Diagnostic**.

## Préparer une coupe automatique

Dans **Médias**, clique sur **Dérusher**. Essaie **Récit**, **Chronologie** ou **Images**. En mode Récit, **Tester le début** permet de comparer des accroches quand plusieurs répliques s’y prêtent. **Planche** montre trois instants de chaque extrait. Clique sur une image pour vérifier ce qui se passe à cet instant. **Voir autour** lit aussi les secondes voisines. **Finition** réunit le son, les sous-titres et les illustrations. **Lire la coupe** donne un aperçu avant de créer une vidéo à part. Pour comparer les montages entiers, coche **Garder A et B** ou **Garder A, B et C**. Un onglet s’ouvre pour chaque début. Tu peux aussi garder la proposition dans un message à l’IA.

Le [parcours de montage automatisé](MONTAGE-AUTOMATISE.md) précise les conditions de sélection, les contrôles du Studio voix et les commandes disponibles par MCP.

## Transformer un dossier de tournage en vlogs

Dans **Bibliothèque → Carnets de vlogs → Choisir un dossier de rushs**, sélectionne le dossier sur le PC, l’espace du créateur, le format et l’IA qui proposera les histoires. Dérush parcourt les sous-dossiers. Les modèles locaux activés dans Réglages décrivent les images et les paroles. Tu peux demander un deuxième regard local. Sans modèle de perception disponible, le conseiller connecté peut lire des planches d’images. La lecture peut être mise en pause et reprise. **Actualiser le dossier** intègre les nouveaux rushs.

Dans **Journal**, choisis une journée. Chaque rush indique d’où vient sa date et affiche les coordonnées de tournage si elles existent. Réponds aux questions pour préciser un lieu, un événement ou ce qui t’intéresse. Une réponse reste dans le carnet. Tu peux aussi demander à Dérush de s’en souvenir pour les futurs projets de cet espace.

Dans **Idées**, retiens les histoires qui te plaisent. Choisis **Monter maintenant** ou active **Programmer un montage par jour**, à l’heure du PC. Dérush vérifie alors le dossier toutes les quinze minutes pour y repérer les nouveaux rushs. Garde Dérush ouvert et le disque de tournage branché. Un jour sans idée retenue reste libre.

Dans **Vidéos**, regarde le montage et sa note pour les réseaux. Tu peux choisir une deuxième IA pour un autre avis, demander une nouvelle version, puis valider et télécharger le MP4. **Créer une copie de montage** place dans la bibliothèque du PC un projet avec les rushs d’origine et les coupes de cette version.

Sur le téléphone, ouvre la télécommande reliée **à distance** avec le droit de pilotage, puis **Carnets de vlogs**. Les livraisons y apparaissent même si un autre projet est ouvert sur l’ordinateur. **Me prévenir quand un vlog est prêt** active les notifications tant que cet accès à distance reste ouvert, y compris lorsque la télécommande est fermée. Sur iPhone, ajoute la télécommande à l’écran d’accueil et ouvre-la depuis son icône pour activer cette option. Le texte de la notification est le même pour tous les films. Pour une vidéo livrée dans un projet ordinaire, utilise **Analyser pour les réseaux** sous la vidéo.

## Monter avec un agent externe

Ouvre **Connexions → Ouvre Dérush à tes IA → OpenBot, Hermes et autres apps…**, choisis ton client et copie les réglages sur l’ordinateur où tourne Dérush. Pour un agent qui travaille seul, coche **Liste d’outils courte** : il reçoit une trentaine d’outils au lieu de plus de cent soixante, et peut quand même appeler les autres. Le guide [Brancher une IA à Dérush](CONNECTEUR.md) détaille chaque app, l’extension de l’app Claude et les routines. Un *harness* est le programme qui fait tourner l’agent et lui donne accès aux outils. Le pont Dérush lui parle en MCP. La commande `node outils/derush-mcp.mjs --verifier` vérifie la connexion. Les options `--profils`, `--guide` et `--catalogue` donnent les réglages, le guide et les schémas de cette installation.

Dans **OpenBot → Serveurs MCP → Connecter un MCP personnalisé**, choisis **STDIO**. Dérush fournit un bouton de copie pour la commande, chaque argument et la variable d’environnement. Clique sur **Tester**, puis enregistre le serveur. Dans Hermes Agent, copie la section `mcp_servers` dans `config.yaml`. Pour une tâche planifiée de Hermes, nomme aussi le jeu d’outils `mcp-derush`. [Intégrations d’OpenBot](https://github.com/nightly-labs/openbot/blob/v0.82.0/docs/architecture/integrations.md)

Exemple de demande à OpenBot ou Hermes : « Monte les rushes de ce projet, rends une première version, puis demande à Dérush sa note pour les réseaux. Montre-moi les deux corrections les plus importantes et les secondes concernées. » Les gestes, le rendu et l’analyse ont leurs propres états. Le monteur peut reprendre une version, la corriger et rendre une seconde vidéo. [Guide des commandes](../competences/derush-piloter/SKILL.md)

Un agent relié commence par l’outil `faire_le_point` : en une réponse, Dérush lui dit quel projet est ouvert, où en sont les médias, ce qui travaille, quelles vidéos sont livrées avec leur note, et quoi faire ensuite. `chercher_outils` lui retrouve une commande à partir de quelques mots (« sous-titres », « couper un silence »), classée par pertinence.

Pour une vidéo régulière, demande une **routine** : « Crée une routine dans Dérush avec ce dossier Drive, une vidéo verticale de 45 secondes par jour, et programme-la à 18 h. » Dérush retient les rushes déjà pris et les sujets déjà traités : ton agent n’a rien à garder d’un jour à l’autre. C’est toujours ton agent qui lance la routine, à l’heure de sa tâche planifiée. Rien n’est publié. Tes routines s’affichent dans **Connexions → Routines**, où tu peux copier la tâche à donner à ton agent, ou retirer une routine.

Tu peux aussi dire « Confie ce montage à Claude dans Dérush. Si son forfait est épuisé, passe à GPT‑6.3 Astra au maximum et termine dans le même projet. » L’agent consulte les modèles de ton compte et confie le relais à Dérush dès le départ. Tu peux alors fermer le chat en laissant Dérush ouvert. Si le quota s’est épuisé avant le choix du relais, demande « Reprends ce montage dans Dérush avec Astra au maximum ». Les rushes, la timeline, les fichiers de travail et les consignes restent dans le projet.

## Suivre un montage par lien

Dans **Connexions → Montage à distance**, ajoute uniquement les dossiers de tournage que tes IA pourront utiliser. Les sous-dossiers sont inclus dans l’autorisation. Tu peux la retirer à tout moment. Les médias déjà importés restent dans leurs projets. Les rushes rangés dans les dossiers `rushes` des projets de la bibliothèque sont également proposés.

Tu peux écrire à ton agent « Vérifie ce lien Drive et monte une vidéo verticale de 45 secondes. Commence par une réaction, garde les préparatifs avant le départ et donne-moi un lien pour suivre et corriger le montage. » Si tu veux choisir les prises avant de lancer le monteur, demande une liste et une préparation sans consigne de montage.

- **Google Drive** doit être visible sur la même machine dans Drive pour ordinateur. Un lien de dossier ou de fichier est vérifié par son identifiant. Dans un grand Drive, préciser le dossier parent aide à le retrouver. Un lien inaccessible ou une sélection incomplète bloque le lancement. Un lot contient au plus 500 médias.
- **Autres liens** vers un seul fichier, accessible directement en HTTPS sans écran de connexion, chez Dropbox, ImageKit, S3 ou Google Cloud Storage. La limite est de 8 Go. Garde les liens privés dans la conversation.
- **Sur le téléphone**, le lecteur montre des images actualisées pendant le travail, puis le MP4 livré. Le lien expire après 90 minutes par défaut. Choisis entre 5 minutes et 4 heures. Toute personne ayant le lien entier peut regarder ce montage. Envoie-le uniquement aux destinataires prévus.
- **Pour corriger**, demande aussi le code à six chiffres. Mets la vidéo en pause, indique la modification à cet instant et vérifie l’accusé de réception. Selon l’IA, une consigne peut être lue en cours de travail ou attendra le prochain tour. Seule la nouvelle vidéo permet de vérifier le résultat.
- **Pour couper l’accès**, ferme le lien dans Connexions. Une autre vidéo ouverte, un changement de projet ou la fermeture de Dérush interrompent le suivi. L’arrêt du montage est une commande distincte.

L’application ChatGPT privée est facultative. Une fois reliée à ton compte, elle contacte Dérush tant qu’il reste ouvert sur l’ordinateur. Le module distant peut rechercher un tournage, gérer le projet, demander un montage, afficher le suivi et transmettre des retouches. Il ne propose aucune commande de publication. Les permissions locales d’OpenBot, de Claude et de Codex restent indépendantes.

## Suivre et piloter depuis ton téléphone

Clique sur **Téléphone** dans la bibliothèque du PC ou dans le menu du projet. La fenêtre **Suivre sur mon téléphone** propose deux façons de relier ton téléphone : choisis la case qui correspond à l’endroit où tu es.

**Même Wi-Fi** (à la maison, sans Internet). Clique **Allumer**, scanne le code avec l’appareil photo du téléphone, compare le nombre affiché des deux côtés, puis clique **Relier ce téléphone** sur le PC. Si la page ne s’ouvre pas sur le téléphone, la fenêtre dit pourquoi. Sous Windows, elle lit le pare-feu : quand il refuse ton téléphone (ton réseau est classé « Privé » alors que Dérush n’est autorisé que sur « Public », par exemple), elle affiche les trois gestes à faire et le bouton **Ouvrir le réglage de Windows**. Dérush ne modifie jamais le pare-feu lui-même. L’avertissement disparaît tout seul une fois le réglage fait.

**À distance** (en 4G, en 5G ou sur un autre Wi-Fi). Clique **Ouvrir l’accès à distance**. Dérush prépare un lien sécurisé et affiche où il en est ; la première fois, il télécharge son relais, compte une minute de plus. Scanne le code ou ouvre son lien sur ton téléphone, compare le nombre, puis clique **Relier ce téléphone** sur le PC. Depuis le menu du téléphone, **Ouvrir un projet du PC** permet de choisir un montage de la bibliothèque.

Le chat permet de lancer le montage, d’envoyer une correction ou de l’arrêter. Le direct montre les images du rendu, les vues de l’IA ou un aperçu du plan au curseur du PC. Touche une version livrée pour la lire avec le son ou l’enregistrer. L’invitation vaut dix minutes. Le téléphone relié fonctionne tant que Dérush et l’accès restent ouverts, avec une connexion Internet sur les deux appareils ; le PC ne se met pas en veille tout seul pendant ce temps. Si tu fermes la fenêtre de Dérush alors qu’un téléphone est relié à distance, Dérush continue de tourner sans fenêtre pour lui (jusqu’à douze heures après son dernier signe) : relance Dérush pour retrouver la fenêtre et fermer l’accès. **Fermer l’accès à distance** ferme le relais et déconnecte les appareils. Chaque ouverture crée un autre lien : le téléphone doit alors être relié de nouveau, et sa page le dit quand son ancien lien ne marche plus. [Relais HTTPS temporaire de Cloudflare](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

## Faire enregistrer la voix off sur un téléphone

Ouvre la vidéo concernée, puis **Outils → Inviter une voix off** ou **Médias → Enregistrer → Voix off sur téléphone**. Le studio reprend son prompteur. Tu peux aussi coller un texte ou donner un brief à **Faire écrire le texte par mon IA**, même avant le tournage. Avec des rushes préparés, Dérush s’appuie sur leurs repères et sur le découpage du film. Pour un TikTok, un Reel ou un Short, précise le réseau, le sujet et à qui la personne parle.

Un texte collé garde ses mots et sa ponctuation. Si le prompteur contient déjà un script, **Coller un autre texte** te permet de repartir de ton manuscrit. Si tu veux une variante, ouvre **Reformuler mon texte** et choisis ensuite **Utiliser cette version** ou **Garder mon texte**. Pour un dialogue, renseigne **Narrateur** sur chaque phrase, puis clique sur **Créer les liens des narrateurs**. Chaque nom a son lien et son QR. Le téléphone montre uniquement les répliques de cette personne, même si elles alternent avec une autre voix. Le projet reçoit un MP4 par narrateur et garde la position de chaque réplique dans le dialogue.

Dans un chat connecté à Dérush par MCP, tu peux écrire « Garde mon texte mot pour mot. Léa lit la première et la dernière phrase, Sami lit celle du milieu. Donne-moi leurs liens ici avec leurs répliques. » L’agent peut utiliser son propre connecteur de messagerie si tu lui demandes un envoi par e-mail.

1. Clique sur **Préparer les phrases**. Relis les mots à dire et donne à chaque phrase une intention ou une respiration. **Garder dans le prompteur** enregistre tes retouches pour cette vidéo. Pour conserver une habitude de rédaction ou de jeu, ouvre **Préférence pour les prochains scripts**. Dérush la garde dans le carnet de l’espace du projet si son apprentissage est actif.
2. Clique sur **Créer le lien d’enregistrement**. Copie le lien pour la personne de ton choix, ou scanne le QR avec ton propre téléphone. Toute personne qui possède ce lien peut lire le script et écouter ou refaire ses prises ouvertes. Tu peux le fermer depuis la liste des séances.
3. Sur le téléphone, ouvre le lien dans le navigateur, lis la première phrase et sa direction, puis appuie sur **Enregistrer ma voix**. Après **Arrêter**, tu peux écouter, recommencer ou **Garder cette prise**. La dernière étape est **Envoyer ma voix off à Dérush**. Le micro s’active au clic et la séance se fait sans compte.
4. Une fois la séance envoyée, ouvre son projet dans Dérush. La voix apparaît dans les médias sous **Voix off · [titre]**, en MP4 audio. Les prises sont assemblées dans l’ordre du script. Le fichier `phrases.json` à côté du MP4 conserve les bornes exactes de chaque prise et les repères prévus dans le montage. Tu peux t’en servir pour remplacer une voix témoin ElevenLabs.

**Depuis OpenBot, Claude ou Hermes** tu peux demander « Écris une voix off TikTok de trente secondes à partir de ces rushes. Mets une intention par phrase et donne-moi un lien pour la faire enregistrer. » Après la prise, « Récupère la voix de cette séance et pose-la à la place du témoin dans cette vidéo. » Le guide du Studio voix est accessible aux agents reliés. [Compétence Studio voix](../competences/derush-voix-invitee/SKILL.md)

**Hébergement.** Par défaut, Dérush ouvre une adresse HTTPS temporaire avec Cloudflare au moment de créer le lien. Le téléphone peut être sur un autre réseau. Garde Dérush ouvert et l’ordinateur éveillé. Après un redémarrage, **Voir le lien** redonne une adresse à transmettre. L’invitation expire au bout de sept jours. Le relais efface ses copies audio dès que le projet confirme la réception. [Fonctionnement des tunnels temporaires Cloudflare](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

**Pour une adresse permanente**, sur un hébergement Node avec un volume persistant, lance `node outils/heberger-voix.mjs` derrière un serveur HTTPS. Donne au service `DERUSH_VOIX_DONNEES` (son dossier privé d’écriture) et `DERUSH_VOIX_RELAIS_CLE` (une clé aléatoire de 32 à 128 caractères en base64url, identique sur le poste). Il écoute sur `127.0.0.1:8041` par défaut. `PORT` et `DERUSH_VOIX_ECOUTE` règlent le port et l’adresse d’écoute de ce service. Transmets les requêtes à ce seul port depuis le serveur HTTPS et autorise les envois de 8 Mio par prise. Pour générer la clé, utilise `node -p "require('node:crypto').randomBytes(32).toString('base64url')"` sur le poste d’administration. Sur l’ordinateur de montage, range `DERUSH_VOIX_RELAIS_URL` (l’origine HTTPS sans chemin) et la même clé dans le `.env.local` du dossier de Dérush. Les nouvelles séances restent accessibles pendant que l’ordinateur est éteint. Rouvre leur projet avant l’expiration pour récupérer les prises.

## Reprendre un montage dans l’Atelier

**Passages** aligne deux films à partir de leur carte des rushes. Pour une ancienne livraison sans carte, le lecteur indique qu’il utilise le temps des deux films. **Gestes** permet de revoir un changement et de restaurer un champ encore dans l’état laissé par l’agent. Dans **Séquences**, tu peux reprendre l’intro d’une variante. Choisis la version source et les rangs des plans, puis lis l’effet sur la durée avant d’appliquer. Les titres, les sous-titres et les repères de la vidéo ouverte suivent le changement de durée. Tu peux aussi insérer un chapitre lié ou reporter un seul réglage. **Images clés** permet de poser et déplacer les points à la souris ou de saisir les valeurs. **Sous-titres** garde les langues de la vidéo et peut reprendre le lexique de son espace client.

**Caméras** prend le premier rush comme son maître. Ajuste le décalage et la dérive au besoin, choisis les changements d’image avec les boutons ou les touches 1 à 6, puis pose les angles dans la timeline. **Voix** regroupe les passages transcrits par ressemblance de timbre. Écoute les répliques avant de nommer les personnes. Un nom corrigé à la main survit à la prochaine analyse.

**Contrôle** ouvre l’image signalée du MP4. Si le passage peut être retrouvé dans la timeline actuelle, **Ouvrir le bloc** le sélectionne dans l’inspecteur. **Rétention** accepte un CSV avec le temps en secondes et la rétention en pourcentage. La lecture directe de YouTube Analytics prend l’identifiant de la vidéo et un jeton OAuth en lecture seule du compte propriétaire, conservé en mémoire pendant une heure au plus. [Droits de lecture YouTube Analytics](https://developers.google.com/youtube/analytics/reference/reports/query)

> **À lire d'abord.** Dans ce manuel, « Claude » désigne l'IA qui monte : **Claude** (compte Claude), **Codex** (compte ChatGPT) ou **Gemini** (compte Google), selon ton choix dans **Connexions**. L'installation, les connexions, la publication et les mises à jour sont dans le [README](../README.md) et dans [INSTALLER.md](../INSTALLER.md). Ce manuel décrit l'écran et les gestes ; les chemins cités (`~/Movies`, `~/Library/…`) sont ceux du Mac, et leurs équivalents sur Windows et Linux sont dans le README.

Dérush est un logiciel de montage fait pour travailler avec une IA. Tu fais ce qui est simple et qui t'appartient : donner tes vidéos, garder les bons passages si tu veux, dire ce que tu attends. Claude fait le reste : le montage, les effets, le motion design, la 3D, le son, et il te rend une ou plusieurs vidéos dans Dérush.

Trois gestes :

1. **Dépose** tes vidéos, tes sons, tes photos. Même sans rien trier. Ou **enregistre** ta voix, ta webcam, sans quitter Dérush.
2. **Coupe, ou pas.** Comme dans CapCut : tu glisses, tu coupes, tu supprimes. Ou tu ne touches à rien, et Claude choisit les passages.
3. **Demande.** Tu parles à Claude comme à un monteur, et tu lui joins ce qui l'aide : références, vidéos, charte graphique, logo, polices, zip. Il répond, ou il monte une ou plusieurs vidéos. Tu regardes son rendu **en direct**, dans le lecteur et sur la timeline.

Ton montage est un **squelette**, pas une contrainte : tu marques ce qui est essentiel, Claude garde l'intention et améliore le reste.

## Ouvrir Dérush

- **Double-clic sur « Dérush »** : sur le Bureau (Mac, Windows, Linux) ou dans le menu des applications.
- **Sur Mac, c'est une vraie application** : son icône reste dans le Dock, elle a ses menus (Fichier, Édition, Présentation, Aide), et tu peux poser des vidéos sur son icône pour les importer. Quand tu la fermes pendant un travail (un rendu, ton IA qui monte), elle te propose de **laisser finir** : la fenêtre se ferme et Dérush se quitte tout seul à la fin ; un clic sur son icône la rouvre.
- **Sur Windows et Linux**, Dérush s'ouvre dans une fenêtre de Chrome, Edge ou Brave, et s'arrête tout seul quelques secondes après sa fermeture (après la fin d'un travail en cours). Un nouveau double-clic ouvre une fenêtre neuve : l'ancienne enregistre tout, puis se ferme d'elle-même.
- **Le tutoriel.** À la première ouverture, six petites scènes animées montrent les gestes : déposer, demander à l'IA, retoucher, habiller, analyser, partager. Tu le revois quand tu veux : le « ? » de la bibliothèque, la fenêtre des raccourcis, ou le menu Aide.
- **En ligne de commande :** `node derush.mjs` ouvre la bibliothèque, et `node derush.mjs <dossier>` ouvre directement un projet.

## L'écran

- **En haut à droite**, la prise ouvre **Connexions** (ton IA, ElevenLabs, Google Drive, Treg, Blender, la version et ses mises à jour), et l'engrenage les **Réglages** (les moteurs de l'ordinateur).
- **Au-dessus de la timeline**, le bouton **Sous-titres** les met ou les enlève sur tout le film (aucun sous-titre tant que tu ne le demandes pas), et les boutons **9:16 · 16:9 · 1:1 · 4:5 · Auto** choisissent le format de la vidéo. « Auto » prend le format de ta première vidéo ; des vidéos de formats différents se mélangent dans le même montage, chacune recadrée pour remplir l'image.
- **À gauche**, cinq onglets :
  - **Médias** : tes vidéos, tes sons et tes photos en vignettes, le bouton **Importer** et le bouton **Enregistrer** (ta voix ou ta webcam) ;
  - **Texte** : le texte du montage (pour couper en effaçant des mots) ou d'un média (pour choisir des phrases) ;
  - **Habiller** : le style de tout le film en un clic, ou des effets à poser un par un ;
  - **Créer** : musiques, voix off, dialogues, bruitages, voix nettoyées, doublages, images et vidéos, avec ElevenLabs ;
  - **Consignes** : le brief, des cases à créer et des notes.
- **Au milieu**, le lecteur. Il montre ton montage **au format exact de la vidéo finale**. Quand Claude travaille ou a livré, trois boutons : « Mon montage », « En direct » (son rendu, image par image) et « Vidéo de Claude ». S'il a livré plusieurs vidéos, les numéros 1, 2, 3… passent de l'une à l'autre.
- **À droite**, la conversation avec Claude : tes messages et tes pièces jointes, ses réponses, ses vidéos. Quand tu sélectionnes un plan ou un effet, ses réglages prennent la place ; la croix ou `Échap` ramène Claude.
- **En bas**, la timeline **Suivi** montre les plans de l’IA en direct. Choisis **Montage précis** pour couper, déplacer un effet ou ajouter une note. Tu retrouves le même instant et le même zoom dans les deux vues. La piste de l’IA montre aussi les images de son rendu. Un clic lit la vidéo à cet endroit.
- **En haut à droite**, le bouton « Demander à Claude ».

**Les raccourcis, avec tes touches.** Ce manuel les écrit avec les signes du Mac. Sur un PC (Windows, Linux), lis `⌘` comme `Ctrl`, `⌥` comme `Alt`, `⇧` comme `Maj`, `↵` comme `Entrée` et `⌫` comme `Suppr` : `⌘Z` est `Ctrl+Z`. Dans Dérush, tu n'as rien à traduire : sur un PC, les bulles d'aide, les messages et la fenêtre des raccourcis (la touche `?`) les affichent déjà avec les touches de ton clavier.

## Tous les formats, même très lourds

- **Glisse tes fichiers depuis le Finder**, n'importe où dans la fenêtre. Dérush les retrouve sur le disque et les lit **sur place, sans copie**, même s'ils pèsent des dizaines de Go ou sont sur un disque externe. S'il ne les trouve pas, il les copie dans le projet.
- **Lâchés sur la timeline**, ils se posent directement à cet endroit.
- **Vidéos** : MP4, MOV, MKV, AVI, MXF, MTS, HEVC des iPhone, ProRes, GoPro, DJI, Insta360, drones…
- **Sons** : MP3, WAV, M4A, AIFF, FLAC…
- **Photos** : JPEG, PNG, HEIC, TIFF, WebP… Une photo se pose pour 3 s ; tire son bord pour changer sa durée.
- **Caméras de cinéma** : ProRes (et ProRes RAW, avec un FFmpeg récent), DNxHD et DNxHR, CineForm, XAVC et MXF, AVCHD, H.264 et HEVC en 10 bits. Les formats **RAW** de RED, Blackmagic RAW, ARRI et Canon ne se lisent pas : exporte d'abord une version ProRes (DaVinci Resolve, gratuit, le fait pour toutes ces caméras).
- **Rushes en Log** (S-Log3, V-Log, C-Log3, F-Log, N-Log, LogC, Apple Log, D-Log, D-Log M…) : voir « Les couleurs », plus bas.

Pour chaque média, Dérush prépare tout seul une version légère pour la lecture, la forme du son, des vignettes, les coupes de caméra, les silences, le volume, le texte mot à mot (avec Whisper, dès l'import), le **recadrage qui suit les visages**, et **ses mesures** (voir « Tes médias, analysés »). Les formats que le rendu ne lit pas tels quels (ProRes, MXF, HDR, Log converti) ont en plus une version de montage, faite une fois, en tâche de fond : ton IA n'attend plus.

## Tes médias, analysés

- **Les pastilles** des vignettes disent ce que Dérush a mesuré : *Log ?*, *Sombre*, *Brûlé*, *Terne*, une dominante (*Trop chaud*, *Vert*…), *Bruit de fond*, *Étouffé*, *Écho*, *Son faible*. *clair* : la voix claire est faite. Les étoiles : la note donnée par ton IA.
- **La fiche** (menu « … » d'une vignette) : ce que ton IA y voit, ce que Dérush a mesuré (exposition, contraste, couleur, voix et fond), les couleurs de la caméra, la voix claire, le texte.
- **Analyser** (dans la fiche, ou sur une sélection) : ton IA regarde 12 images de chaque rush et lit ce qui s'y dit, puis décrit son contenu, ses meilleurs moments (un clic les montre, un autre les pose au montage), ses défauts et à quoi il servira le mieux. Elle travaille au niveau *Rapide*. Ton IA de montage reçoit ces analyses : elle n'a plus à tout revoir.
- **Pas besoin de tout poser dans la timeline** : ton IA voit tous tes médias. La timeline dit ton intention ; les médias sont ta matière.
- **Plusieurs à la fois** : un lasso en tirant dans le vide du panneau, `⌘A` (après un clic dans les médias), `⌘`-clic, `Maj`-clic. La barre du bas : *Au montage* (à la suite, un seul `⌘Z` les retire), *Analyser*, *Voix claire*, retirer. Ou glisse le groupe dans la timeline.

## Ta disposition

Tire le bord entre deux panneaux pour agrandir la colonne des médias, celle de l'IA (et des réglages) ou la timeline. Double-clic sur un bord : sa taille d'origine ; `⌥⌘0` : toute la disposition d'origine. Dérush s'en souvient d'une ouverture à l'autre.

## Enregistrer : ta voix, ta webcam

Sous **Importer**, le bouton **Enregistrer** ouvre deux choix. Tout se passe sur ton ordinateur : rien n'est envoyé.

**Ma voix (voix off).** Un petit panneau se pose au-dessus de la timeline.

1. Place la tête de lecture là où ta voix doit commencer.
2. Choisis ton micro. La barre bouge quand tu parles ; si son contour devient rouge, tu es trop fort : éloigne-toi un peu.
3. Clique **Enregistrer** : ton montage défile, tu racontes ce que tu vois. Son son est coupé pendant la prise, pour que le micro ne l'enregistre pas ; avec un casque, décoche cette case pour l'entendre.
4. Clique **Arrêter** : ta voix se pose en vert sur la piste *Par-dessus*, là où tu as commencé. On y voit la forme de son son.
5. Ce que tu as dit s'écrit tout seul, en quelques secondes (avec Whisper, sur ton ordinateur, s'il est installé : voir *Réglages*). Un clic sur **Sous-titres**, au-dessus de la timeline, et ils s'affichent sur l'aperçu.

Ensuite, c'est un clip comme un autre : tu le glisses, tu le raccourcis par ses bords, tu le supprimes. Pour le couper, clique-le, place la tête de lecture dedans et clique **Couper** (ou `S`) ; ou prends les **Ciseaux** et clique à l'endroit voulu. Tu enlèves ainsi une hésitation, tu déplaces une phrase : c'est ton montage audio. Tu refais une prise autant de fois que tu veux. Dans sa fiche (un clic dessus), tu règles son volume, et la case « C'est ma voix off » dit à ton IA que cette voix est le fil du film. Si ton projet n'a pas encore de montage, la voix va seulement dans tes médias.

**Me filmer (podcast, face caméra).** Une fenêtre montre ta webcam (en miroir, comme un selfie ; la vidéo enregistrée, elle, est à l'endroit). Choisis la caméra et le micro, clique **Enregistrer**, puis **Arrêter**. La vidéo arrive dans tes médias et, si la case est cochée, à la suite de ton montage.

**Ce que ton IA sait en faire.** Demande-lui, par exemple : « Nettoie ma voix et enlève les blancs », « Mets des sous-titres mot à mot », « Remonte les images sur ce que je raconte », « Ajoute une musique douce sous ma voix ». En mode *Voix off*, elle sait d'avance que ta voix passe avant tout. Tu peux aussi le faire toi-même : dans la fiche du son, *Isoler la voix* ; dans l'onglet *Créer*, les outils d'ElevenLabs.

**La première fois**, ton système demande si Dérush peut utiliser le micro (et la caméra) : réponds oui. Si tu as refusé, sur Mac : *Réglages Système › Confidentialité et sécurité › Micro* (ou *Caméra*), coche Dérush, puis rouvre Dérush.

Les fichiers sont rangés dans le dossier `enregistrements` de ton projet (`voix-off-<date>.m4a`, `camera-<date>.mp4`). Si Dérush se ferme en pleine prise, ce qui a été enregistré y reste, dans un fichier dont le nom contient `brut` : importe-le comme n'importe quel fichier.

## Choisir sa façon de créer (les modes)

À la création d'un projet, six cartes :

| Mode | Ce que tu donnes | Ce que fait ton IA |
|---|---|---|
| **Montage** | Tes vidéos, tes sons, tes photos | Elle choisit les passages, monte, habille |
| **Vidéo longue** | Un sujet ou un script, et tes rushes si tu en as | Elle écrit et monte un film YouTube par chapitres, du premier plan à la description ([guide](VIDEO-LONGUE.md)) |
| **Motion design** | Rien : une description (et ton logo, ta charte si tu en as) | Elle cherche sur le web, écrit un plan, anime tout dans Remotion, pose le son |
| **Extraits courts** | Une longue vidéo, un podcast | Elle trouve les meilleurs moments et fait un clip de chacun |
| **Voix off** | Tes images, et ta voix (enregistrée dans Dérush ou importée) | Elle garde ta voix comme fil du film, la nettoie et la sous-titre si tu le demandes, et remonte les images dessus |
| **Sur un son** | Une musique, une voix | Elle crée les images qui vont avec |

Le mode se change ensuite dans *Brief et format* (menu « … » de la conversation). Il est redit à l'IA à chaque message.

## Demander à Claude

La colonne de droite est une vraie conversation. Clique « Demander à Claude », ou clique dans le vide.

1. **Écris ce que tu veux**, comme à un monteur. Un clic sur une idée la recopie et tu peux l’adapter. Tu peux aussi coller jusqu’à 24 000 caractères en un seul message, même pendant le montage. Le texte défile dans son champ et la flèche d’envoi reste visible. Pour un texte plus long, joins un fichier avec le trombone.
2. **Joins ce qui l'aide** : le trombone (fenêtre « Ouvrir » du Mac), le nuage (directement dans ton Google Drive), ou glisse les fichiers sur la colonne de Claude, ou colle-les (`⌘V`, une capture d'écran par exemple).
   - Tout se joint : vidéos de référence, rushes en plus, charte graphique (PDF, images, zip), logo, polices, musiques, scripts, modèles 3D, fichiers Photoshop ou Illustrator…
   - Chaque pièce jointe a un **rôle** (Référence, Charte graphique, Logo, Police, Musique ou son, Rush à monter, Texte ou script) : Dérush le devine, tu peux le changer d'un clic.
   - Les fichiers restent à leur place sur ton Mac, même très lourds. Dérush prépare pour Claude un aperçu, une planche d'images pour une vidéo, le texte de ce qui est dit, et ouvre les zip.
3. Choisis **qui monte** et le **niveau de soin** : clique le nom de ton IA, en haut de la colonne (« Qui monte ta vidéo ? »). Dérush retient ton choix.
   - **Rapide** (souvent 5 à 10 minutes), **Soigné** (15 à 30) ou **Maximum** (40 à 70 : l'IA pèse chaque choix) : plus l'IA réfléchit, plus c'est soigné, et plus c'est long. Prends *Rapide* pour une retouche ou une question, *Maximum* pour une première version.
   - Avec Claude, tu peux aussi choisir le **modèle** : *Auto* (Opus 5.6, ou Sonnet 5.6 au niveau Rapide), **Opus 5.6** (le plus soigné), **Fable 5.2** (le plus puissant, et celui qui use le plus ton forfait) ou **Sonnet 5.6** (le plus rapide). Opus 5.5 et Sonnet 5.5 restent dans la liste. Si ton Claude Code est plus ancien que la version 2.1.354, Dérush prend de lui-même les 5.5, que cette version sait lancer.
4. Envoie (`⌘↵`). Tu suis Claude geste par geste dans la conversation : les étapes (préparation, montage, rendu, contrôle), le temps écoulé et la durée habituelle de ce niveau sur ton ordinateur. « Pourquoi c'est long ? » explique ce qu'il fait. Dès qu'il rend, **le lecteur passe « En direct »** : ses images arrivent au fur et à mesure, et se posent aussi sur la piste de Claude, sous ton montage.
5. **Pendant qu'il travaille**, tu peux **lui écrire** : Claude lit ton message au geste suivant et en tient compte sans recommencer (« ajoute aussi le plan du hangar », « pas de musique trop forte ») ; avec Codex et Gemini, ton message part tout seul dès qu'ils ont fini. Tu peux aussi **continuer ton montage**, enregistrer ta voix, analyser tes médias, ou l'**arrêter** (le bouton rouge).
6. **Ses vidéos arrivent dans le lecteur**, avec son message et leurs contrôles (format, durée, niveau du son, couleurs, raccords). Elles sont rangées dans le dossier `vidéos` du projet. Une vidéo de Claude peut aussi aller **dans tes médias** (l'icône de flèche sur sa carte), pour la retoucher dans Dérush, ou **sur ton Google Drive** (l'icône de nuage) : elle est copiée dans Mon Drive › Dérush › le titre du projet.
7. **Continue la conversation** : « plus court », « un autre titre », « fais-en aussi une version carrée », ou une simple question. Claude se souvient de tout, et chaque version reste disponible.

**Une question, pas une vidéo.** Demande un avis, une idée, une explication : Claude répond, sans fabriquer de vidéo.

**D'autres fichiers avec la vidéo.** Demande une image fixe, un storyboard, un master de haute qualité, la liste des polices et des sons : ton IA les remet avec la vidéo. Sous la carte de la vidéo, une ligne « fichiers joints » les compte ; « Ouvrir » montre leur dossier (ils sont rangés dans `vidéos`, à côté de la vidéo).

**Plusieurs vidéos d'un coup.** « Fais 3 clips de 20 secondes », « une version TikTok et une version YouTube », « la même en anglais » : Claude les monte et les livre toutes. Elles apparaissent ensemble dans sa réponse.

Ce que Claude reçoit, en plus de ta demande :
- tes plans, coupés à l'image près, et le texte mot à mot ;
- **tout ce que tu lui as joint** dans la conversation (« Claude a reçu », en haut du fil, le liste ; tu peux y changer un rôle ou retirer un fichier) ;
- **tes créations ElevenLabs** prêtes (onglet Créer) ;
- **ton Google Drive** : il peut y chercher un fichier, lire un Google Doc, Sheet ou Slides (un brief, un script, un planning), copier une vidéo ou une image, et y déposer ses vidéos si tu le lui demandes. Il ne modifie, ne déplace, ne partage et ne supprime rien ;
- **les compétences de création de contenu** (voir plus bas) : accroches, scripts TikTok et Reels, légendes, tendances…
- le **brief** (onglet Consignes) : l'histoire, le public, le ton, la durée visée ;
- les **notes IA** posées sur la timeline (touche `N`) et les **cases à créer** (touche `B`) ;
- le style et les effets déjà posés dans Dérush.

**Sans rien couper.** Dépose tes vidéos et écris ta demande : Claude regarde et lit tous tes rushes, garde les meilleurs passages, les met dans l'ordre et monte la vidéo.

**Avec seulement du son.** Dépose un son (une chanson, un podcast), garde le passage que tu veux dans la timeline ou laisse tout, et demande un clip : Claude crée l'image.

**Si tu changes ton montage après une vidéo**, Dérush le voit. Tu choisis alors entre « Continuer avec Claude » (il continue sur son travail) et « Repartir de mon montage » (il reprend tes nouvelles coupes, en gardant ce que tu avais demandé et tout ce que tu lui as joint).

Bon à savoir :
- Claude travaille avec **ton abonnement Claude**. Un montage complet avec Opus 5.6 en réflexion max compte beaucoup plus qu'une retouche avec Sonnet.
- Compte quelques minutes pour une retouche, bien plus pour un film entier avec de la 3D.
- Claude ne reçoit que le dossier du montage, tes pièces jointes, ses outils vidéo et **ton Google Drive**. Tes autres connecteurs (mails, agenda, Notion, Canva…) ne lui sont jamais donnés : s'il en voit un au démarrage, Dérush l'arrête aussitôt et le relance sans lui. Pour lui retirer aussi le Drive : Réglages → « Ton Google Drive, pour Claude ».
- **Pour la 3D, il n'a pas besoin de connecteur** : il lance lui-même les programmes du Mac. Si **Blender** est installé, Dérush le trouve, lui dit où il est et comment s'en servir sans fenêtre (personnages, décors, objets, titres en relief). Sans Blender, il fait la 3D avec Three.js, déjà dans le moteur de rendu. Demande-lui simplement « une intro en 3D avec Blender ».
- **Le son vient d'ElevenLabs** quand ton compte est branché : musique, chaque bruitage, ambiances, voix off. Il peut aussi générer des images et des plans vidéo (voir « ElevenLabs », plus bas).
- Si tu fermes la fenêtre pendant qu'il travaille, il finit quand même. Tu retrouves les vidéos en rouvrant le projet.

### Autres façons de finir

En bas de la colonne de Claude, « Autres façons de finir » :
- **Créer avec ElevenLabs** : l'onglet Créer, pour faire toi-même musiques, voix, bruitages, images et vidéos.
- **Créer la vidéo sans IA** : Dérush fabrique seul le MP4, avec ton style et tes effets.
- **Pack pour une autre IA** : le même dossier de montage, à donner à l'IA de ton choix.
- **Brief et format**, **Dossier de travail de Claude** (le projet qu'il a écrit), **Effacer la conversation** (les vidéos et les fichiers joints restent).

## Régler ce que l'IA a posé (la table de montage)

Pendant qu'elle travaille, ton IA tient à jour la liste de ce qu'elle pose sur la vidéo : chaque plan gardé, chaque titre, chaque effet, chaque son. Dérush montre cette liste en blocs de couleur dans la timeline, sous sa vidéo, **en direct**.

- **Clique un bloc** : la vidéo se place à cet endroit, et la colonne de droite montre ce qu'est ce bloc. Deux blocs de la même sorte qui se chevauchent (un titre et sa date, par exemple) sont rangés sur deux lignes : aucun ne cache l'autre.
- **Règle-le** d'un geste (« Plus tôt », « Plus tard », « Plus court », « Plus long », « Plus gros », « Moins fort », « Retirer »), change le texte d'un titre, ou écris ce que tu veux avec tes mots.
- Les réglages s'ajoutent en haut de la zone d'écriture. Ils partent avec ton prochain message (ou d'un clic sur « Envoyer les réglages ») : l'IA ne touche qu'aux blocs que tu as réglés.

Ces blocs décrivent le travail de l'IA ; ils ne remplacent pas ta timeline à toi. Pour reprendre sa découpe dans ta timeline, le bouton « Mettre sa découpe dans ma timeline » reste là.

## Mon profil de créateur

Bouton **Mon profil** sur l'écran des projets, ou menu « … » de la conversation.

Ton IA lit tes comptes avec Treg, **en lecture seule** : tes vidéos publiées, leurs vues, leurs partages, tes miniatures, tes commentaires. Elle classe ce qui a vraiment marché (par écart à ta vidéo médiane, pas par vues brutes), décrit ton style et ta direction artistique, et en tire des consignes de montage et de titres.

- Il faut **Treg relié** et **Claude ou Codex** (Gemini n'a pas les outils Treg). Compte 5 à 10 minutes.
- Le profil est rangé dans le dossier de Dérush, sur ton ordinateur. Un seul profil, pour tous tes projets.
- Tant que « Donner mon profil à mon IA » est allumé, elle le relit avant chaque montage, chaque analyse de viralité et chaque plan de partage.
- « Refaire l'analyse » (une fois par mois suffit) et « Effacer mon profil » sont dans la colonne de gauche.

## Google Drive

Dérush donne à Claude **ton Google Drive, et lui seul** :
- **le connecteur Google Drive de ton compte Claude** (celui de l'app Claude) : Claude y cherche un fichier par son nom ou son contenu, et lit les Google Docs, Sheets et Slides. Les outils qui partagent, modifient ou mettent à la corbeille lui sont interdits ;
- **le dossier Google Drive du Mac** (l'app « Google Drive » pour ordinateur) : Claude y prend directement les gros fichiers (vidéos, sons, images), et y dépose ses vidéos quand tu le lui demandes, dans Mon Drive › Dérush › le titre du projet.

Dans Dérush :
- le **nuage** à côté du trombone ouvre ta fenêtre « Ouvrir » directement dans ton Drive, pour joindre un fichier à ton message ;
- le **nuage** sur une vidéo de Claude, ou sur une création de l'onglet Créer, la copie sur ton Drive ;
- **Réglages** → « Ton Google Drive, pour Claude » : décoche « donné » pour que Claude ne le voie plus.

Bon à savoir : ce qui est copié dans le dossier Drive du Mac ne part en ligne que si l'app **Google Drive** est ouverte (son icône est dans la barre des menus).

## Les compétences de création de contenu

58 compétences gratuites (licence MIT), trouvées sur GitHub, sont installées pour Claude, dans Dérush comme dans tes autres sessions Claude. Elles disent comment TikTok, Reels et Shorts classent les vidéos aujourd'hui, et ce qui marche dans les premières secondes. Claude ouvre lui-même celle qu'il lui faut.

| Pour | Compétences |
|---|---|
| Les accroches | viral-hooks, hook-writer |
| TikTok | tiktok-script, viral-tiktok-content, tiktok-growth, tiktok-photo-mode |
| Reels et Instagram | reels-script, viral-instagram-reels, instagram-growth, instagram-seo, story-writer, carousel-writer |
| YouTube Shorts | youtube-shorts, viral-youtube-shorts |
| Le format court en général | short-form-video-script, viral-short-form, scripting-and-storyboarding |
| Les idées | viral-short-form-ideas, idea-generation-and-ideation |
| Légendes, hashtags, appels à l'action | caption-writer, viral-captions-and-ctas, hashtag-strategy, social-seo |
| Tendances et mèmes | trend-jacking, meme-and-culture, seasonal-and-moment-marketing, viral-reverse-engineering |
| Le montage, les sous-titres | capcut, captions-and-clipping, thumbnail-design, platform-specs-and-validation |
| Les formats | storytelling-and-narrative, talking-head-and-piece-to-camera, behind-the-scenes-and-founder, before-after-and-transformation, educational-content-and-how-to, quote-cards-and-text-graphics, podcast-and-audiograms, livestream-and-realtime |
| Décliner une vidéo | cross-platform-repurposing, content-recycling |
| Voix et musique (avec ElevenLabs) | ai-voiceover, ai-music-and-sound |
| La stratégie | brand-profile, voice-builder, audience-research, social-strategy, content-pillars, content-calendar, batch-content-plan, campaign-and-launch-planning |
| La communauté | community-management, reply-and-comment-writer, collabs-and-cross-promotion, ugc-and-influencer, profile-optimization, analytics-and-reporting, competitor-analysis |

- Elles viennent de deux dépôts : **vyralcontent/content-skills** (7) et **social-media-skills/skills** (51). Chacune a été lue avant d'être installée : pas de code, pas d'appel réseau. Le passage qui demandait à Claude de faire la publicité d'un outil payant (Vyral) a été retiré.
- Claude ne publie et ne programme jamais rien, et ne te recommande pas les outils payants qu'elles citent (WoopSocial, HeyGen, Opus Clip…) : il a déjà le kit Remotion, FFmpeg, Blender et ElevenLabs.
- Pas retenues : celles qui publient à ta place, qui demandent un compte payant (HeyGen, Runway, Kling…), qui téléchargent des vidéos TikTok, ou qui visent d'autres réseaux (LinkedIn, X, Pinterest).
- Elles sont rangées dans `~/.claude/skills`, chacune avec un fichier `SOURCE.md` qui dit d'où elle vient.

## Couper, comme dans CapCut

1. **Poser dans la timeline.** Glisse la vignette dans la timeline (en bas pour le montage, sur la piste « Par-dessus » pour un plan de coupe), ou clique son **+**.
   Un clic sur la vignette l'ouvre en **aperçu**. Glisse alors sous l'image pour ne garder qu'un passage, puis « Ajouter ce passage ».
   **Extraire** copie ce passage dans un fichier à part, sans réencoder : aucune perte, et quelques secondes suffisent, même en 4K. Le fichier va dans le dossier `passages` du projet, le rush ne change pas. Une vidéo ne part que d’une image complète : le fichier peut commencer un peu avant ton choix, et Dérush dit de combien.
2. **Couper.** Place la tête de lecture, puis clique **Couper** ou appuie sur `S` (ou `⌘B`). Clique le morceau en trop et appuie sur `⌫` : la suite se recolle toute seule.
   - `Q` enlève le début du plan jusqu'à la tête de lecture, `W` la fin.
   - **Ciseaux** (`C`) : chaque clic sur un plan le coupe à cet endroit ; `V` ou `Échap` pour revenir.
   - Les bords d'un plan se tirent pour le raccourcir ; **l'aimant** les colle à la tête de lecture et aux autres bords (`⌘` pour s'en passer).
   - Un plan se glisse pour changer l'ordre. ⇧ ou ⌘ + clic en sélectionne plusieurs ; `⌘C`, `⌘X`, `⌘V`, `⌘D`, `⌘A` comme partout.
   - **Couper par le texte** : onglet **Texte**, « Texte du montage ». Glisse sur des mots puis `⌫` : ils sortent du montage.
   - **En un clic :** « Enlever les blancs » et « Enlever les « euh » », dans tout le montage.
   - **Pour un podcast**, « Texte d'un média » sert à choisir des phrases : glisse dessus, puis « Ajouter au montage ».
3. **Guider Claude.**
   - **★ Essentiel** (sur un plan) : Claude doit garder ce passage. Sans étoile, il peut le resserrer.
   - L'onglet **Consignes** pose d'un clic une case à créer (scène, **scène 3D Blender**, image générée, carte, titre…) ou une note (texte à l'écran, zoom, musique…), à la tête de lecture. Écris la consigne à droite.
   - **Des fichiers pour Claude** : glisse des images d'ambiance, un logo, un modèle 3D (`.blend`, `.glb`…), une police ou un PDF dans l'onglet Consignes, ou directement sur une case de la timeline.

Tout est enregistré tout de suite, et `⌘Z` annule. La touche `?` montre tous les raccourcis.

## Habiller : le style et les effets

**Un style en un clic** (onglet Habiller, « Style du film »). Il règle d'un coup les sous-titres, l'effet posé sur chaque coupe, le grain et les bords sombres. Six styles sont fournis : Simple, Trend, Voyage, Podcast, Cinéma et YABAÏ. Tout se règle ensuite au même endroit : sous-titres, couleur, police, effet sur chaque coupe, réseau visé.

**Des effets à poser** (onglet Habiller, « Effets à poser »). Un clic pose l'effet à la tête de lecture ; tu peux aussi le glisser dans la timeline. Il se règle à droite.

| Famille | Effets |
|---|---|
| Transitions | Coup de zoom, Plongée, Fouet, Glitch, Flash, Fondu au noir. Elles se calent toutes seules sur la coupe la plus proche. |
| Titres | Titre, **Titre derrière la personne**, Lieu (pastille avec une épingle), Carton de fin (sur un fond qui reste vivant). |
| Mouvements | Zoom lent, Secousse. |
| Bruitages | Souffle qui monte, Passage d'air, Fouet, Coup sourd, Déclic, Pop, Parasites. Les transitions et les titres ont déjà leur son. |

- **Titre derrière la personne** : Dérush détoure la personne tout seul, sur le Mac (Apple Vision).
- Un effet **suit son plan** : si tu raccourcis ou déplaces ce qui est avant, il reste au bon endroit.
- Si un plan a déjà des sous-titres dans l'image, coche « Ce plan a déjà des sous-titres » dans ses infos.

Ce que tu poses ici, Claude le reçoit et le garde, sauf si tu lui demandes autre chose.

## Retoucher un rush avec Higgsfield

Sélectionne un passage vidéo et clique sur **VFX**, ou ouvre **Effets spéciaux · Higgsfield** dans l’inspecteur du plan. Le mode **Intelligent** est actif par défaut. Dans **Conseils**, décris l’effet ou reprends les besoins du storyboard. Compare le résultat attendu, les risques et le coût de plusieurs essais.

Dans **Sur cet ordinateur**, tu peux notamment [changer le décor en gardant la personne et le canapé](ESSAI-VFX-CANAPE.md), masquer une plaque ou ajuster la lumière. Pour commencer sans service vidéo, choisis **Budget → Local uniquement**. Les modèles locaux facultatifs demandent un téléchargement initial. Dans **Mes rendus**, choisis **Zone**, trace un rectangle puis clique sur **Contrôler** pour comparer un détail avec l’original.

Si un effet Higgsfield apporte un gain utile, tu peux partir d’une proposition du monteur ou créer un plan. Vérifie le cadrage envoyé, notamment les personnes visibles. Dans **Budget**, fixe des plafonds pour chaque plan et pour le projet. Le connecteur MCP permet au monteur de voir ces limites, de calculer en local et de demander ton accord dans la fenêtre. Il ne valide aucun achat.

Vérifie la copie muette, les photos et le texte avant de les envoyer. **Envoyer et obtenir le prix** transfère ces éléments à Higgsfield. Le clic suivant confirme le coût affiché en dollars avec ta clé API ou en crédits avec ton compte. Les raccords de couleur, de contour et de position se reprennent ensuite sur ton ordinateur. Le [guide Higgsfield](HIGGSFIELD.md) explique la connexion, la comparaison et la pose d’un calque muet sur le plan d’origine.

## Tes vidéos sont utilisables tout de suite

Dès que tu déposes une vidéo, elle a une image (en moins d'une seconde), puis ses vignettes et sa courbe de son (une à deux secondes, même en 4K). Tu peux la regarder et la poser dans la timeline sans attendre : sa préparation complète (une copie légère pour se déplacer à l'image près, l'analyse, le recadrage) continue derrière, et un petit cercle tourne sur sa vignette tant qu'elle n'est pas finie. Plusieurs vidéos déposées ensemble apparaissent ensemble.

## Avant de publier : analyser et partager

Sous chaque vidéo de l'IA, et à la fin de « Créer la vidéo », le grand bouton **Faire noter ma vidéo** et le bouton **Partager** ouvrent le même écran, avec la vidéo à gauche et ce que Dérush a mesuré dessus (format, durée, première parole, débit, blancs, coupes, niveau du son).

**Faire noter ma vidéo.** Un clic suffit : l'analyse part tout de suite, sans autre question. Le bouton dit ensuite où il en est (« … note ta vidéo », avec le nom de ton IA), puis garde la note dans son anneau (« 82 sur 100 ») : un clic rouvre le détail. Si la vidéo est refaite, sa nouvelle version repart sans note. Une analyse qui n'aboutit pas le dit sur le bouton : un clic montre pourquoi et permet de réessayer.

**L'analyse.** Ton IA regarde la vidéo finie : elle lit ce qui est dit, regarde les trois premières secondes, l'ensemble et la fin, relit ses repères datés sur TikTok, Instagram et YouTube, et cherche ce qui marche en ce moment sur ton sujet. Tu obtiens :
- une **note sur 100** (calculée par Dérush à partir des huit notes, toujours de la même façon) et une note par réseau ;
- **à faire en premier** : trois changements au plus, classés par effet ;
- **les huit points regardés** : accroche, histoire, rythme, son, textes à l'écran, format, fin, originalité, chacun avec ce qui est constaté (et sa preuve) et quoi changer ;
- **ce qui marche en ce moment**, seulement quand l'IA a trouvé une source datée ;
- **ce que l'analyse ne sait pas** (elle ne peut pas écouter le grain d'une voix, ne connaît ni ton compte ni ton public).

Chaque bouton *Demander* met la correction dans ton message à l'IA : tu relis, tu envoies, elle refait. Puis *Refaire l'analyse* pour voir la différence. C'est une estimation pour améliorer la vidéo, pas une promesse de vues.

**Le partage.** Choisis tes réseaux (TikTok, Instagram Reels, YouTube Shorts, LinkedIn) et, si tu veux, un mot pour l'IA. Elle écrit la stratégie (l'angle, l'ordre des réseaux, le rythme, quoi faire dans l'heure qui suit) et, pour chaque réseau : la légende, les hashtags, le bon moment, l'image de couverture, un premier commentaire. Tout se corrige sur place (c'est enregistré tout seul) et se copie d'un clic. *Publier* envoie tes textes relus, tels quels, avec Treg ; si tes réseaux ne sont pas reliés, tu peux tout copier et publier toi-même.

**Relier ses réseaux.** Connexions → Treg → *Relier mes réseaux* : crée ton compte Treg, relie tes réseaux dans Treg, puis copie ta clé et clique sur *Coller ma clé*. Dérush vérifie la clé auprès de Treg et te montre quels réseaux sont reliés. Avec Claude, le connecteur Treg de ton compte Claude suffit pour TikTok, Instagram et LinkedIn. **YouTube a besoin de la clé** : c'est Dérush lui-même qui envoie la vidéo (commande `derush-youtube`), parce que les outils donnés à une IA ne voient pas l'adresse d'envoi que YouTube rend.

### Composer une miniature

Dans le montage, ouvre **Outils → Créer une miniature**, dès l’import de tes premières photos ou vidéos. Sur une vidéo déjà livrée ou exportée, clique sur **Miniature**. Choisis le format paysage, portrait ou carré. Avec **Proposée par l’IA**, Claude, ChatGPT ou Gemini regarde des images du film et propose deux ou trois compositions. Tu peux aussi lui indiquer le moment ou les mots à mettre en avant.

Avec **Ma direction artistique**, colle ta charte ou joins jusqu’à trois anciennes miniatures comme références. Tu peux garder la charte pour les prochains projets de ton espace. Le [prompt pour décrire ta charte](prompt-charte-miniatures.txt) aide ton assistant à la rédiger à partir de tes exemples.

Tu peux aussi écrire « Fais-moi une miniature » dans la conversation, ou « Miniature : montre le premier bol de ramen » pour préciser ton idée. La demande ouvre directement les propositions pour la vidéo que tu regardes.

Les sujets viennent des rushes. Le logo est celui du kit de marque de l’espace et les titres sont du texte modifiable. L’option **Autoriser ChatGPT à illustrer le décor** lui confie uniquement un arrière-plan, éventuellement une illustration culinaire. Ton IA examine le décor brut. Si elle y voit du texte, une personne ou une marque, ou si elle ne peut pas le vérifier, la proposition garde son fond en couleur. Tu peux également retirer le décor dans l’aperçu.

Tu peux activer les propositions après chaque nouvel import pour la vidéo ouverte. Elles utilisent la charte enregistrée de cet espace, si elle existe, et un fond composé en code.

Relis les propositions, ouvre **Modifier le texte** si besoin, puis clique sur **Choisir cette miniature**. **Ouvrir l’emplacement du fichier** montre l’image dans son dossier. Si tu prépares la miniature avant la vidéo, elle accompagne les prochains exports complets de cette séquence. Sur une vidéo déjà créée, elle est enregistrée à côté du MP4 sous le nom `<vidéo>-couverture.jpg`.

#### Depuis une IA reliée par MCP

Tu peux dire à ton agent « Regarde les rushes du marché, compose deux miniatures avec ma charte et montre-les-moi ». L’agent lit `etat_miniatures` pour retrouver le contexte de la séquence ou du MP4. Il regarde tes rushes avec `regarder_media`, puis envoie ses photos et ses calques avec `composer_miniatures`. Il peut aussi demander les propositions à l’assistant de Dérush avec `proposer_miniatures`.

Une fois la demande terminée, `voir_miniature` renvoie un JPEG dans la conversation. Tu peux demander « Garde la deuxième avec le titre Le marché de Kyoto ». L’agent transmet le lot, le numéro et les titres à `choisir_miniature`. Pour retrouver la couverture enregistrée, il rappelle `voir_miniature` sans numéro. `regler_miniatures_apres_import` permet d’activer ou de désactiver les suggestions pour les imports suivants.

## Créer la vidéo sans IA

« Autres façons de finir » → « Créer la vidéo sans IA » fabrique le MP4 final sur ton Mac : le montage, les effets, les titres, les sous-titres et les bruitages.
- Le son est réglé au niveau des réseaux (−14 LUFS).
- À la fin, Dérush affiche la vidéo et ses **contrôles** : format, durée, niveau du son, couleurs, textes hors des zones cachées, raccords.
- Les **raccords** se jugent sur la vidéo finie, jusqu’à quinze minutes. Dérush cherche une image oubliée entre deux plans, une image noire, un plan qui saccade, des éclairs trop rapprochés et un claquement à la coupe. Il donne la seconde à regarder. À toi de voir si c’est voulu.
- La vidéo est rangée dans le dossier `vidéos` du projet, avec une planche de contrôle.
- Sous les contrôles, « Et maintenant ? » propose de l'**analyser** et de la **partager** (voir plus haut).

## Exporter, et choisir où ranger ta vidéo

**Exporter**, en haut à droite, crée un MP4 de ta timeline ou d’une vidéo de ton IA. Rien n’est publié.
- Sous **Enregistrer dans**, clique sur **Choisir un dossier…** : ton Bureau, un disque externe, un dossier partagé. Dérush y pose la vidéo et ce qui va avec : les copies pour les réseaux, les autres formats, le son seul, et la miniature si tu l’as déjà choisie.
- Dérush retient ce dossier pour tes prochains exports, dans tous tes projets. **Revenir à « vidéos »** reprend le dossier du projet.
- Rien n’est remplacé dans ton dossier : si un nom est déjà pris, le nouveau fichier prend un numéro.
- L’original reste aussi dans `vidéos` du projet : la miniature, la note et le partage s’en servent. Prévois la place pour les deux.
- Si ton disque est débranché, Dérush te le dit et range la vidéo dans `vidéos` pour cette fois.
- À la fin, **Afficher dans le dossier** ouvre l’endroit où elle se trouve.

## Le son

Pour chaque plan, dans le panneau de droite :
- **Garder ou couper** le son d'origine, et régler le **volume**.
- **Voix claire** : retire le souffle et le bruit de fond, rend une voix étouffée plus nette (graves inutiles coupés, voix désembouée, plus présente), adoucit les sifflantes, la compresse doucement et la met au volume d'une voix (−16 LUFS). Trois forces : *Doux* (garde l'ambiance), *Normal*, *Fort* (silence net entre les phrases). Option **Réduire l'écho** pour une voix qui résonne (il faut le moteur *Voix*). Le son reste exactement sur les lèvres : le petit décalage que prennent les filtres est mesuré et retiré. Sur ton ordinateur, sans IA ; l'original ne change pas.
- **Isoler la voix** avec Demucs, sur le Mac.
- Tu choisis ensuite « Original », « Voix claire », « Voix seule » ou « Sans la voix ».
- **Débordements** : le son peut commencer avant l'image (J-cut) ou continuer après (L-cut).

Ton IA a la même voix claire (la commande `derush-son`) et **mixe** : la voix devant, la musique qui se baisse toute seule quand quelqu'un parle, les bruitages à l'image près, le film à −14 LUFS.

## Les couleurs

- **Pour chaque plan** (panneau de droite) : *Exposition*, *Contraste*, *Saturation*, *Température* (plus chaud ou plus froid), *Teinte* (vers le vert ou le magenta), de −100 à 100. *Auto* corrige d'après les mesures du rush (exposition, contraste, dominante). *Sur tous les plans* copie les mêmes couleurs. Double-clic sur un curseur : zéro. Ce que tu vois dans l'aperçu est ce qui sort dans la vidéo (mesuré : à 1,4 niveau près sur 255).
- **Les couleurs de la caméra (Log)** : un rush filmé en Log est gris et plat, c'est voulu (il garde plus d'informations). Dérush le reconnaît (pastille *Log ?*) et propose le profil de ta caméra dans la fiche du média, avec un avant / après : Sony S-Log3, Panasonic V-Log, Canon C-Log3, Fujifilm F-Log et F-Log2, Nikon N-Log, ARRI LogC3 et LogC4, Apple Log, DJI D-Log. La conversion est calculée d'après la formule publiée par le fabricant. Pour le **D-Log M** de DJI (formule non publiée) ou une autre caméra : la conversion automatique, ou mieux, **le LUT officiel de ta caméra** (le fichier `.cube` du site du fabricant), avec *LUT officiel…*. La conversion s'applique à l'aperçu, à ce que reçoit ton IA et à la vidéo.
- **Ton IA étalonne aussi** : elle reçoit les mesures de chaque plan et tes réglages, corrige ce qui est faux, puis harmonise tout le film.

Une voix off ou une musique posée *par-dessus* a les mêmes réglages (garder, volume, voix isolée), dans sa fiche.

## Demander une animation

Dans la zone d’écriture, ouvre **Styles → Animations illustrées**, choisis l’un des douze modèles puis décris ce que tu veux y voir. Par exemple, choisis **Décor en papier plié** et écris « Fais sortir le village d’une carte qui s’ouvre ».

Dans le montage, écris par exemple « Fais marcher un personnage à l’encre pendant trois secondes » ou « Ajoute des confettis en pixels au moment où le score apparaît ». Ton IA peut aussi déplier un décor en papier, animer une icône, dessiner un schéma au rythme de ta voix ou faire tourner la caméra autour d’un objet 3D. **Connexions → Dessins et animations** installe les ateliers en une fois. Le premier usage peut aussi installer l’atelier choisi. Les rendus se font ensuite sur l’ordinateur.

Pour un personnage en 3D, choisis **Mascotte en 3D** et écris « Une petite mascotte rate son saut, puis attrape une étoile ». Pour un produit, choisis **Objet filmé** et écris « Filme cette tasse comme en studio, une lumière qui glisse dessus ». Les bruitages se posent tout seuls sur les gestes, et la musique s’efface un instant sous les chocs. Avant de livrer, ton IA relit l’animation sur des planches : chaque contact, les gestes rapides, la lisibilité sur un petit écran. [Voir les outils étudiés](SOURCES-OUTILS.md)

Pour travailler sur une scène Blender ouverte, utilise **Connexions → Scène Blender ouverte → Ajouter à Blender**. Dans les préférences de Blender, active **MCP for Blender** et sa connexion locale, puis clique sur **Autoriser** dans Dérush. **Couper** retire l’accès de Dérush et de ton IA. La connexion de l’extension, elle, reste ouverte dans Blender tant que tu ne l’éteins pas : n’importe quel programme de cet ordinateur peut alors y faire exécuter du code. Éteins-la dans Blender quand tu as fini. Si ton Blender a déjà une version trop ancienne de l’extension, la carte le dit : retire-la dans les préférences de Blender, puis clique de nouveau sur **Ajouter à Blender**.

**Photo vers objet 3D · Idol** est une option. Le téléchargement de DINOv3 demande un compte Hugging Face autorisé par Meta. Une fois les modèles préparés, la photo est traitée sur cet ordinateur. Un fichier PLY à splats gaussiens déjà disponible peut servir directement au montage.

## De vrais sons (bibliothèque, Real SFX, Earshot)

Par défaut, l'IA fabrique ses bruitages : sons de synthèse du kit, sons calculés, ou sons générés par ElevenLabs. Tu peux lui donner de **vrais enregistrements**, libres de droits. Tout se règle dans **Connexions**, partie « De vrais sons dans tes vidéos ».

- **Bibliothèque de sons** (un interrupteur) : un dossier `Sons` dans ta Musique, avec un dossier par type (`whoosh`, `impact`, `pop`, `click`…), un fichier `CREDITS.md` et un catalogue. Quand il manque un son, l'IA le cherche sur [Openverse](https://openverse.org), un moteur de recherche de contenus libres, sans compte ni clé. Elle ne garde que ce qu'on a le droit de poser sur une vidéo commerciale : le domaine public, et la licence CC BY (qui demande un crédit). Tu peux aussi y glisser tes propres sons. *Ouvrir* montre le dossier.
- **Real SFX** (*Ajouter*, 9 Mo) : il choisit les sons dans ta bibliothèque, les pose à l'image près sous ta voix et ta musique, mesure le résultat et corrige ses trois plus gros défauts. Sans lui, l'IA pose les sons elle-même.
- **Earshot** (*Ajouter*, facultatif, 2,5 Go) : l'IA n'entend pas. Earshot écoute pour elle, sur ton ordinateur : il décrit un son, classe plusieurs candidats, vérifie le niveau et la synchro d'une vidéo, et fabrique des sons en code. Rien ne part en ligne.

**Les crédits.** Quand une vidéo utilise un son sous licence CC BY, une ligne « Crédits des sons » apparaît sous la réponse de l'IA, avec un bouton pour les copier : colle-les dans la description de ta vidéo. Si l'IA publie pour toi, elle les ajoute à la légende.

**Dans la conversation**, tu peux le dire simplement : « mets de vrais bruitages », « trouve un bruit de foule », « écoute la vidéo et dis-moi si le son est trop fort », « fabrique un clic plus doux ».

À savoir : Openverse limite à 200 recherches par jour (Dérush compte pour toi) ; il relaie la licence indiquée par la source sans la garantir, alors pour une publicité importante, ouvre la page du son avant de publier ; les sons de Freesound arrivent en MP3.

## ElevenLabs : le studio du son (et des images)

Quand ton compte ElevenLabs est branché :

**Claude s'en sert pour tout le son** de ses vidéos, sauf si tu lui demandes autre chose : la musique (écrite pour la vidéo si besoin), un bruitage sur chaque accent, les ambiances, la voix off, les dialogues. Il peut aussi nettoyer une voix, doubler la vidéo dans une autre langue, caler des sous-titres sur une voix off, et générer des **images** (fonds, illustrations) et des **plans vidéo** (plans de coupe, intros).

**Tu peux tout créer toi-même**, dans l'onglet **Créer** :

| Création | Ce que tu donnes |
|---|---|
| Musique | Une description et une durée (5 s à 5 min), avec ou sans paroles. |
| Musique pour une vidéo | Une vidéo du projet : ElevenLabs la regarde et compose une musique qui suit ses coupes. |
| Voix off | Un texte et une voix (les voix françaises d'abord), avec ou sans émotions. |
| Dialogue | Plusieurs répliques, chacune avec sa voix. |
| Bruitage | Une description (0,5 à 30 s), éventuellement en boucle pour une ambiance. |
| Voix nettoyée | Une vidéo ou un son : le bruit, la musique et l'écho autour de la voix disparaissent. |
| Doublage | Une vidéo ou un son, et la langue voulue : les mêmes voix, traduites. |
| Image | Une description, un format, un modèle (Gemini, GPT Image, Seedream), une image de référence si tu veux. |
| Vidéo | Une description, un format, une durée, un modèle (Seedance, Veo), une image de départ si tu veux. |

- Chaque création apparaît dans « Tes créations » : un clic l'écoute ou la montre, la flèche la met **dans tes médias** (tu la glisses ensuite sur la timeline), la corbeille l'efface.
- **Claude reçoit tes créations prêtes** avec ton prochain message.
- **Les bruitages de Dérush en qualité ElevenLabs** : en bas de l'onglet Créer, « Refaire avec ElevenLabs » refait les 7 sons des transitions et des titres, calés au même endroit que ceux d'origine. Une seule fois, pour tous tes projets ; « Revenir aux sons d'origine » les annule.
- Les crédits qui te restent sont affichés en haut de l'onglet.

Dérush s'en sert aussi pour le **texte avec les locuteurs** : menu « … » d'un média, « ElevenLabs Scribe ».

**Brancher.** Réglages (l'engrenage) → « Musiques, bruitages et voix — ElevenLabs » → « Brancher » (ou le bouton de l'onglet Créer). Une page ElevenLabs s'ouvre dans ton navigateur : connecte-toi et clique « Autoriser ». L'outil d'ElevenLabs range alors la clé dans le dossier de Dérush (`~/Library/Application Support/Dérush/.env.local`). Elle n'est écrite nulle part ailleurs, et tu peux la révoquer depuis la page des clés API d'ElevenLabs.

Bon à savoir :
- Chaque création **consomme des crédits** de ton compte ElevenLabs ; une vidéo générée en consomme beaucoup plus qu'un son. Claude a pour consigne de ne générer qu'une fois, puis de réutiliser.
- Sans demande de ta part, Claude **ne clone jamais** la voix d'une personne filmée, et ne génère jamais le visage d'une personne réelle.
- Sans ElevenLabs, Claude se sert des bruitages fournis avec Dérush, ou fabrique les sons sur le Mac.

## Les retours de Claude

Quand Claude veut changer ta découpe, il l'écrit dans son dossier. Une pastille rouge apparaît sur l'icône de bulle, en haut. Pour chaque proposition, tu peux « Appliquer » ou « Ignorer » ; chaque changement appliqué s'annule avec `⌘Z`.

## Les moteurs (Réglages, l'icône engrenage)

| Moteur | Rôle | Où | Place |
|---|---|---|---|
| Claude Code | Monter la vidéo à ta demande | Sur le Mac, avec ton compte Claude | fourni avec l'app Claude |
| Whisper large-v3-turbo (MLX) | Texte mot à mot | Sur le Mac | 1,7 Go |
| Demucs (htdemucs) | Séparer la voix de la musique et du bruit | Sur le Mac | 450 Mo |
| Apple Vision | Repérer visages et sujets pour le recadrage | Intégré à macOS | — |
| Détourage (Apple Vision) | Détourer la personne, pour passer un titre derrière elle | Sur le Mac | 40 Mo |
| Rendu vidéo (Remotion) | Fabriquer la vidéo, avec les bibliothèques d'animation et de 3D | Sur le Mac | 600 Mo |
| Blender (option) | La 3D réaliste : Claude le lance sans fenêtre | Sur le Mac, s'il est installé (blender.org) | — |
| ElevenLabs (option) | Musiques, bruitages, voix off, doublage ; texte avec les locuteurs | En ligne, avec ton compte ElevenLabs | — |

Le moteur de rendu contient déjà ce qu'il faut à Claude pour animer : Three.js (3D), Anime.js, Scene.js, Konva, Zdog, Planck (physique), regl (shaders), Lottie, et les modules de Remotion (transitions, flou de mouvement, formes, tracés, bruit). Blender, s'il est installé, sert pour la 3D réaliste : les Réglages disent s'il est trouvé.
Remotion est gratuit pour une personne seule, une association ou une entreprise de trois personnes au plus ; au-delà, il lui faut une licence.

## Le dossier de montage (`exports/<titre>-pack-<date>/`)

C'est ce que Dérush prépare pour Claude, et ce que « Pack pour une autre IA » te donne.

| Fichier | Contenu |
|---|---|
| `LISEZMOI-IA.md` · `CLAUDE.md` | Le brief, la **recette** du genre de vidéo, l'esprit du squelette, le tableau du montage, l'habillage déjà posé, et ce qu'il faut vérifier avant de livrer. |
| `montage.json` | Tout en données exactes : secondes, numéro d'image, timecode. Pour chaque plan : essentiel ou non, le son, le recadrage, les mots dits, la présence d'un visage, les couleurs dominantes. `decoupe: "libre"` quand tu n'as rien coupé. |
| `plans/` | Chaque plan coupé à l'image près, avec des marges. Sans découpe : tes rushes entiers. |
| `references/` | Les fichiers donnés à Claude. |
| `vignettes/` · `storyboard/` | Les images de chaque plan, et des planches de 16 cases. |
| `sous-titres/` | `montage.srt`, `montage.vtt`, et `mots.json` pour le karaoké. |
| `transcriptions/` · `analyse/` | Pour chaque rush : texte, coupes, silences, volume et recadrage. |
| `remotion/` | Le **kit de rendu** : il fabrique déjà la vidéo de ton montage, avec le même moteur d'habillage que l'aperçu. |
| `remotion/recouper.mjs` | L'outil de découpe de l'IA : elle écrit la liste des passages choisis, il refait le montage et recale les sous-titres. |
| `OUTILS.md` | La boîte à outils : ce qui est déjà installé (animation, 3D), et quoi prendre pour le reste. |
| `MOTION.md` | Bien animer : le rythme, le texte, les transitions, la fin, le son, et ce qui trahit une vidéo faite par une machine. |
| `decoupes/` | La personne détourée image par image, quand un titre passe derrière elle. |
| `montage.otio` | Le montage au format OpenTimelineIO, lisible par DaVinci Resolve. |

## Les mises à jour

Dérush regarde tout seul s'il y a une nouvelle version : au lancement, puis toutes les six heures. Il lit seulement son dépôt sur GitHub ; rien n'est envoyé.

- **Une nouvelle version est sortie** : une petite fenêtre l'annonce, en bas à gauche, avec ce qui change. *Mettre à jour* l'installe et Dérush redémarre (tes projets, tes réglages et tes clés ne bougent pas). *Plus tard* remet l'annonce au lendemain. Pendant que tu montes, l'annonce se replie en une pastille en haut de la fenêtre : un clic dessus la rouvre.
- **Ton IA te le dit aussi**, une fois par version, à la fin de sa réponse. Elle ne l'installe pas elle-même.
- **Pendant un travail** (ton IA monte, un export tourne, tu enregistres), la mise à jour attend : Dérush te le dit.
- **Après la mise à jour**, à la première ouverture, Dérush te montre ce qui vient d'arriver.
- **Ne plus être prévenu** : Connexions → Version, l'interrupteur. Le bouton *Vérifier* reste là.
- Une copie de Dérush reçue en zip ou en image disque est prévenue aussi, mais ne se met pas à jour toute seule : recolle le message d'installation à ton IA.

## En ligne de commande

```bash
node derush.mjs ajouter <projet> rush1.mov podcast.mp3
node derush.mjs transcrire <projet> M1
node derush.mjs voix <projet> M1
node derush.mjs demander <projet> "Fais une vidéo de 30 secondes pour TikTok" --modele opus --effort max
node derush.mjs exporter <projet>
node derush.mjs rendre <projet> --reseau tiktok
node derush.mjs installer whisper
node derush.mjs construire-app
node derush.mjs construire-app --zip ~/Desktop
```

- `ajouter` importe des rushes et attend qu'ils soient prêts.
- `transcrire` lance Whisper sur un rush ; `voix` sépare la voix du reste.
- `demander` fait monter la vidéo par Claude, comme le bouton. `--modele opus|fable|sonnet`, `--effort max|high|medium`, `--nouveau` pour repartir du montage.
- `exporter` crée le dossier de montage ; `rendre` crée la vidéo sans IA.
- `installer whisper` (ou `voix`, `detourage`, `rendu`, `real-sfx`, `earshot`) installe un moteur.
- `construire-app` refait `Dérush.app` et l'alias du Bureau ; avec `--zip`, il fabrique le zip de l'app à partager.

## Limites connues

- Claude a besoin d'Internet et de ton abonnement Claude. Si la limite de l'abonnement est atteinte, il s'arrête et le dit dans la conversation.
- Sur Windows et Mac, Dérush demande de différer la veille automatique pendant le travail de ton IA. L’écran peut s’éteindre. Si tu mets le portable en veille, le travail est suspendu. Au réveil, la fenêtre se reconnecte et tu retrouves le texte que tu étais en train d’écrire. Sous Linux, règle la mise en veille pour la durée d’un long montage.
- **Enregistrer** (voix, webcam) : essayé sur Mac, dans l'app et dans Chrome. Sur Windows et Linux, il passe par la fenêtre de Chrome ou d'Edge, qui pose sa propre question pour le micro et la caméra : pas encore essayé sur ces systèmes. Pendant une prise, tu ne t'entends pas dans le casque. L'aperçu joue les pistes de son superposées.
- En lecture, un son peut commencer avant son plan ou finir après lui. Pour vérifier le raccord au rendu, ouvre **Réalisation → Aperçu final**.
- L'aperçu peut être décalé d'une image. La vidéo, elle, est exacte, car chaque plan est recoupé depuis le rush d'origine.
- Dans l'aperçu, le flou des transitions est un flou simple ; la vidéo a un vrai flou de zoom ou de filé.
- Le détourage garde une seule personne, la plus grande dans l'image.
- Testé sur un Mac à puce Apple avec macOS 26. Whisper (MLX) exige une puce Apple.
- L'analyse de viralité s'appuie sur le texte dit : sans Whisper (Réglages), elle se fait sur les images et les mesures seulement.
- La vraie application (sans navigateur) n'existe que sur Mac ; elle demande macOS 13 ou plus.
- **Gemini** : essayé pour de vrai sur Mac avec la commande `agy` de Google (version 1.5.6, novembre 2026), en mode *Motion design* : au niveau *Rapide* (Gemini 3.8 Flash), une animation puis deux réglages de cette animation ; au niveau *Maximum* (Gemini 4 Argon), la même animation, plus soignée (compte une dizaine de minutes). Gemini travaille toujours dans le bac à sable de Google : il n'écrit que dans son dossier de travail (et dans ta bibliothèque de sons), il ne lit que ce dossier, les outils de Dérush et ce que tu lui as donné (pièces jointes, Google Drive s'il est allumé), et c'est Dérush qui fabrique les images de la vidéo à sa place. Les modèles sont ceux que ton compte Google propose : *Rapide* = Gemini 3.8 Flash ; *Soigné* et *Maximum* = Gemini 4 Argon, ou Gemini 4 Carbon si ton compte l'a (ce n'est pas le cas de tous). Avec Gemini, Dérush ne donne pas les outils Treg : seul YouTube peut être publié, et le profil de créateur se fait avec Claude ou Codex. Pas encore essayé avec Gemini : le niveau *Soigné*, un montage avec des rushes, ElevenLabs, les vrais sons, la publication sur YouTube, et Windows ou Linux (le bac à sable de Google demande Windows 11 24H2 ou plus récent ; sans lui, Gemini ne peut lancer aucune commande et Dérush te le dit). Le niveau *Rapide* de Gemini ajoute parfois des phrases que tu n'as pas demandées : relis la vidéo, et dis-lui de les retirer.
- Les blocs de la table de montage sont ce que l'IA déclare avoir posé : s'ils ne correspondent pas à la vidéo, dis-le-lui, elle les remettra à jour.
- Les sons tendance du plan de partage viennent d'une recherche sur le web, avec leur source et leur date : vérifie qu'ils sont encore dans l'app au moment de publier.
- YouTube : il faut ta clé Treg dans Dérush, et YouTube relié dans Treg avec le droit de publier. Compte environ six envois par jour pour tous les comptes reliés à Treg. YouTube peut garder en privé une vidéo envoyée par une application qu'il n'a pas encore auditée : Dérush te le dit après l'envoi. L'envoi a été vérifié contre un faux Treg (31 cas) ; il reste à le confirmer avec un vrai compte.
