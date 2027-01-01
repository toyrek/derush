# Distribuer Dérush depuis un site

## Un bouton par système

Le visiteur n’a pas à connaître son processeur : chaque fichier reconnaît la machine tout seul. La page montre **un seul bouton**, celui du système du visiteur, et un lien « Autres systèmes » vers les deux autres. Ces adresses téléchargent les fichiers de la [dernière version stable](https://github.com/toyrek/derush/releases/latest). GitHub héberge les fichiers. Le visiteur n’a pas à créer de compte ni à parcourir le dépôt. Conserve les noms à chaque version et ne publie la version qu’une fois tous les fichiers joints.

| Bouton | Adresse à mettre dans le lien | Ce que fait le fichier |
| --- | --- | --- |
| Télécharger pour Windows | `https://github.com/toyrek/derush/releases/latest/download/Derush-Windows.exe` | Le même installateur pour tous les PC. Au moment d’installer, il lit le vrai processeur (Intel ou AMD, ARM) et pose ce qui lui va. Windows 10 ou 11 ; Windows 11 sur un PC ARM. |
| Télécharger pour Mac | `https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg` | Une app universelle, pour les puces Apple et Intel. macOS 13 ou plus. Tant qu’Apple ne l’a pas notarisée, macOS refuse sa première ouverture : la page dit quoi faire ([ci-dessous](#le-mac-tant-quapple-na-pas-notarisé-lapp)). |
| Installer sous Debian ou Ubuntu | `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh` | Un script : il choisit le paquet du processeur, vérifie son empreinte et l’installe avec `apt`. À montrer comme une commande à copier (ci-dessous), pas comme un fichier à ouvrir. |

La commande à copier pour Debian et Ubuntu :

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh | sh
```

Pour qui veut le paquet lui-même, deux liens discrets sous la commande suffisent : `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb` (Intel ou AMD) et `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb` (ARM 64 bits).

### Le Mac, tant qu’Apple n’a pas notarisé l’app

Un fichier reçu par un navigateur porte la marque « téléchargé d’internet ». Pour une app sans notarisation Apple, macOS refuse alors la première ouverture : « Élément “Dérush” non ouvert », avec **Placer dans la corbeille** pour bouton principal. La personne croit le fichier dangereux ou cassé, et s’arrête là. La page le dit donc **au moment du téléchargement**, pas dans une note :

- sous le bouton du Mac, et dès le clic, les gestes à faire : **Terminé**, puis **Réglages Système → Confidentialité et sécurité → Ouvrir quand même**, puis confirmer. Les mots sont ceux de macOS, dans la langue de la page (en anglais : *System Settings → Privacy & Security → Open Anyway* ; en japonais : 「システム設定」→「プライバシーとセキュリティ」→「このまま開く」). [L’article d’Apple](https://support.apple.com/fr-fr/102445) les donne dans chaque langue ;
- à côté, la voie sans alerte : une commande à copier, comme pour Linux.

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.sh | sh
```

Le script (`outils/distribution/installer-mac.sh`) reçoit la même image disque par `curl`, compare son empreinte à `SHA256SUMS.txt`, pose l’app dans Applications (dans `~/Applications` sans droits d’administrateur) et l’ouvre. Il ne retire aucune protection : un fichier reçu par `curl` ne porte simplement pas la marque du navigateur. Il vérifie le fichier, pas l’éditeur : dis-le tel quel. Ne propose jamais de commande qui retire la marque d’un fichier déjà téléchargé (`xattr`), ni qui coupe Gatekeeper. Le texte complet pour la personne est dans [TELECHARGER.md](TELECHARGER.md#première-ouverture-sur-mac), et l’image disque porte le même rappel (**Première ouverture**).

Ces deux voies quittent la page le jour où le fichier est signé et notarisé ([Signer le fichier Mac](#signer-le-fichier-mac)) : l’app s’ouvre alors comme n’importe quelle autre.

### Reconnaître le système du visiteur

Seul le système compte. Lis-le dans le navigateur (`navigator.userAgentData?.platform`, sinon `navigator.userAgent`) : « Windows », « macOS » ou « Mac », « Linux ». Un téléphone ou une tablette (Android, iPhone, iPad) n’installe pas Dérush : propose de recevoir le lien par e-mail. Si le système n’est pas reconnu, montre les trois boutons. Ne cherche pas le processeur : le fichier s’en charge, et un navigateur ne le dit pas de façon sûre.

### Installer avec son IA

Sous le bouton, propose une seconde voie : « J’ai une IA sur mon ordinateur (Claude Code, Codex ou Gemini) », avec un bouton **Copier le message**. Le texte à copier est [docs/message-d-installation.txt](message-d-installation.txt), mot pour mot (sa version brute : `https://raw.githubusercontent.com/toyrek/derush/main/docs/message-d-installation.txt`). L’IA regarde la machine, prend le bon fichier, vérifie son empreinte, installe Dérush, puis propose les moteurs qui vont à cet ordinateur (mémoire, place libre, carte graphique), avec leur poids. Elle suit [INSTALLER.md](../INSTALLER.md).

### Le catalogue

Le [catalogue JSON](https://github.com/toyrek/derush/releases/latest/download/telechargements.json) indique la version, les nouveautés, les noms de fichier, les architectures, les tailles en octets, les URL de cette version et leurs empreintes SHA-256. Les liens directs fonctionnent sans récupérer le catalogue. Pour afficher les tailles sur le site, lis le JSON côté serveur ou pendant la construction de tes pages. [Empreintes des fichiers](https://github.com/toyrek/derush/releases/latest/download/SHA256SUMS.txt).

Chaque entrée de `fichiers` porte ses `cibles` (`windows-x64`, `windows-arm64`, `mac-arm64`, `mac-x64`, `linux-x64`, `linux-arm64`). Une entrée qui porte `copie_de` n’est pas un bouton : c’est un ancien nom, gardé pour les liens déjà partagés et pour les copies de Dérush installées avant l’installateur commun, qui cherchent ce nom pour se mettre à jour. `Derush-Windows-x64.exe` et `Derush-Windows-arm64.exe` sont ainsi le même fichier que `Derush-Windows.exe`. Les scripts `Derush-Linux.sh` et `Derush-macOS.sh` sont dans `autres`, avec le film, le kit de visuels et l’extension de l’app Claude (`Derush.mcpb`, voir [Le connecteur des IA](#le-connecteur-des-ia)).

Un nouveau nom de fichier n’existe qu’à partir de la version qui le publie. Publie d’abord la version, puis change les liens de la page : avant, le lien rend une erreur 404. Les liens vers `Derush-Windows-x64.exe` et `Derush-Windows-arm64.exe` continuent de fonctionner à chaque version.

## Les ressources de la page YABAÏ

La page de téléchargement fait partie du site YABAÏ. Le dépôt fournit les fichiers pour cette page. Le [kit de visuels](https://github.com/toyrek/derush/releases/latest/download/Derush-visuels.zip) contient les captures de l’interface, la bannière, l’affiche du film, les cinq vignettes et la forme d’onde. Dans `film/film.json`, retrouve les repères en secondes et le lien du [MP4 de démonstration](https://github.com/toyrek/derush/releases/latest/download/Derush-Japon-en-train.mp4). Les deux fichiers sont séparés pour éviter de télécharger le film deux fois.

Pour lire la démo dans la page, sers le MP4 depuis le site en `video/mp4`. Active les requêtes partielles pour permettre de changer de plan sans tout charger. Affiche les informations sur les [signatures et les systèmes pris en charge](TELECHARGER.md) près des boutons. Les liens de téléchargement sont directs et indépendants de tout partenariat.

Prévois un lien vers la [source de Dérush](https://github.com/toyrek/derush). Si tu héberges toi-même les exécutables, conserve les mentions de licence et propose le code source correspondant à chaque version distribuée, conformément à [la GPL v3](../LICENSE).

## Reconstruire et contrôler une version

1. Vérifie le numéro dans `package.json` et `lib/commun.mjs`, la première note de `docs/NOUVEAUTES.md`, les [licences](../NOTICES.md) et les empreintes des dépendances. Lance `node outils/essai-distribution.mjs` avec FFmpeg et FFprobe.
2. Sur GitHub, lance manuellement **Actions → Installateurs de Dérush** sur le commit à livrer. Ce contrôle en lecture seule n’a aucun droit de publication. Les machines fabriquent les quatre fichiers (Windows, Mac, deux paquets Debian) puis installent et testent le programme ; l’installateur de Windows est essayé sur un PC x64 et sur un PC ARM, où il doit reconnaître son processeur ; le fichier du Mac est essayé sur quatre Mac, les deux puces (Apple, Intel) sous macOS 15 et sous macOS 26 : la commande de la page de téléchargement l’installe, macOS l’ouvre comme un double-clic, et chaque Mac donne l’avis de Gatekeeper sur le fichier ; sous Linux aussi, c’est la commande de la page qui installe (le script reçu par un tube choisit le paquet, vérifie son empreinte et appelle `apt`). Une version en échec reste à corriger avant diffusion.
   - **L’avis de Gatekeeper se lit avant de publier.** Chaque essai Mac laisse une note : « Fichier Mac notarisé », ou « Fichier Mac sans notarisation ». Avec la seconde, la page du site doit garder les étapes « Ouvrir quand même » et la commande du Mac.
   - **Quand GitHub manque de Mac à puce Apple**, la tâche « Fabriquer · mac » attend un quart d’heure puis s’annule, et aucun essai ne part. Relance alors le contrôle en choisissant `macos-15-intel` pour `machine_mac` (`gh workflow run distribution.yml -f machine_mac=macos-15-intel`). Le Mac Intel assemble la même app universelle : la coque, le lanceur, Node et uv portent les deux architectures, quelle que soit la machine qui les réunit.
   - **Dérush doit marcher sur tous les Mac.** Ne publie jamais un fichier Mac qui n’a pas été ouvert sur les deux puces. Un essai resté sans machine se relance seul (« Re-run failed jobs », ou `gh run rerun <numéro> --failed`) : les fichiers déjà fabriqués sont repris. GitHub ne prête plus de Mac sous macOS 13 ni 14 : l’app est compilée pour macOS 13, mais elle n’y est pas essayée.
3. Vérifie les empreintes des archives des tâches, puis extrais les quatre fichiers dans un dossier de livraison vide. Rends la démo dans Dérush et ajoute le MP4 sous le nom `Derush-Japon-en-train.mp4`. Lance `node outils/distribution/visuels.mjs <film.mp4> <nouveau-dossier>` avec FFmpeg et FFprobe. Relis les illustrations puis compresse le contenu de ce dossier sous le nom `Derush-visuels.zip`.
4. Lance `node outils/distribution/catalogue.mjs <dossier-de-livraison>` sur le même commit. Le programme recopie l’installateur de Windows sous ses deux anciens noms, pose les scripts `Derush-Linux.sh` et `Derush-macOS.sh` (`outils/distribution/installer-linux.sh` et `installer-mac.sh`, à ce commit) et l’extension de l’app Claude `Derush.mcpb` (fabriquée par `outils/distribution/extension-claude.mjs`, à ce commit), puis écrit `telechargements.json` et `SHA256SUMS.txt`. Compare les sommes avec les journaux de fabrication.
5. Sur demande explicite, crée un brouillon GitHub pour le tag `vX.Y.Z` sur ce commit. Joins tous les fichiers, compare leurs tailles et empreintes avec le dossier local, puis publie. Vérifie les liens directs sans authentification et la mise à jour depuis la version précédente.

### Fabrication locale

- Depuis Linux, avec tar, unzip, NSIS et dpkg-deb, utilise `node outils/distribution/assembler.mjs windows livraison`. Les autres cibles possibles sont `linux-x64` et `linux-arm64`. L’installateur de Windows contient le programme d’un PC x64 et, à part, les deux fichiers qui changent sur un PC ARM (`uv.exe` et la marque `distribution.json`) : il pose les bons d’après le processeur qu’il trouve.
- Sur Mac, utilise `node outils/distribution/assembler.mjs mac livraison`. La coque et les programmes Node et uv doivent contenir les deux architectures. L’image disque reçoit l’app, un raccourci vers Applications et, sans certificat, le rappel **Première ouverture**. La signature locale ne remplace pas un certificat Developer ID ni une notarisation Apple : voir [Signer le fichier Mac](#signer-le-fichier-mac).
- La fabrication lit uniquement les fichiers suivis du programme et la [liste des dépendances vérifiées](../outils/distribution/versions.json). Aucun moteur de rendu, projet personnel ou compte n’entre dans les paquets.
- Pour refaire les médias de l’exemple avec Chrome, Node, FFmpeg et une police japonaise, lance `node modeles/demo-japon/sources/refaire.mjs <dossier>`. Après une modification des sept fichiers livrés, lance `node modeles/demo-japon/sources/apercus.mjs <nouveau-dossier>` puis vérifie et remplace les fichiers de `modeles/demo-japon/apercus`. Les empreintes lient les mesures, les vignettes et les courbes aux sources. Une différence entraîne un import classique. Ouvre la copie du projet dans Dérush et exporte-la depuis la timeline.

## Signer le fichier Mac

Un seul réglage retire l’alerte de macOS pour tout le monde : une app **signée** par un certificat « Developer ID Application » et **notarisée** par Apple. Sans lui, l’app porte une signature locale, et la page explique la première ouverture ([plus haut](#le-mac-tant-quapple-na-pas-notarisé-lapp)).

### Ce qu’il faut chez Apple

1. Une adhésion à l’[Apple Developer Program](https://developer.apple.com/programs/enroll/) : 99 USD par an, en monnaie locale selon le pays. Une association officiellement reconnue peut demander la [dispense de frais](https://developer.apple.com/support/fee-waiver/) en s’inscrivant comme organisation (entité légale, numéro D-U-N-S, site et adresse e-mail au nom de domaine de l’association) ; elle ne doit vendre ni app, ni achat intégré, ni bien numérique dans ses apps. Une inscription individuelle va plus vite, mais le certificat porte alors le nom de la personne.
2. Un certificat **Developer ID Application**, créé par le titulaire du compte (*Account Holder*) dans *Certificates, Identifiers & Profiles*, puis exporté avec sa clé privée dans un fichier `.p12` protégé par un mot de passe.
3. Une clé d’API App Store Connect (*Users and Access → Integrations*), pour la notarisation : un fichier `.p8`, son identifiant, et l’identifiant de l’émetteur.

### Ce que le dépôt reçoit

Cinq secrets (*Settings → Secrets and variables → Actions*). Ils ne vont jamais dans le code, dans un message ou dans un journal.

| Secret | Contenu |
| --- | --- |
| `APPLE_CERTIFICAT_P12` | le fichier `.p12`, en base64 (`base64 -i certificat.p12`) |
| `APPLE_CERTIFICAT_MOT_DE_PASSE` | le mot de passe du `.p12` |
| `APPLE_CLE_API` | le texte du fichier `.p8` |
| `APPLE_CLE_API_ID` | l’identifiant de la clé |
| `APPLE_CLE_API_EMETTEUR` | l’identifiant de l’émetteur (*Issuer ID*) |

Dès qu’ils sont là, le contrôle **Installateurs de Dérush** signe sans autre réglage (`signature_mac` : `automatique`). Seule l’étape qui pose le certificat sur le Mac de fabrication les lit ; le trousseau créé pour l’occasion est retiré à la fin. Pour qu’aucune branche ne s’en serve sans accord, range ces secrets dans un *environnement* GitHub réservé à `main`, avec une approbation obligatoire, et nomme cet environnement dans la tâche de fabrication.

### Ce que fait la fabrication

`outils/distribution/signature-mac.mjs` signe chaque programme de l’app de l’intérieur vers l’extérieur (runtime renforcé, horodatage), puis l’app. Les droits demandés sont au plus juste : le micro et la caméra pour la fenêtre (`droits-mac-app.plist`) ; pour Node, la mémoire de son moteur JavaScript et les modules natifs du moteur de rendu (`droits-mac-node.plist`). L’app part chez Apple dans une archive, et son ticket lui est agrafé ; l’image disque est signée, notarisée et agrafée à son tour. Une app signée mais pas notarisée serait refusée comme une app sans signature : la fabrication s’arrête plutôt que de la livrer. L’image notarisée ne contient plus le rappel **Première ouverture**.

Sur chacun des quatre Mac, l’essai lit ensuite l’avis de Gatekeeper (`spctl`) et les tickets (`stapler validate`) : un fichier signé qui n’est pas accepté fait échouer le contrôle. Avec une signature locale, l’essai note seulement que macOS refusera la première ouverture.

**Avant d’avoir le certificat**, `gh workflow run distribution.yml -f signature_mac=repetition` fabrique `Derush-macOS-repetition.dmg` : la même signature (runtime renforcé, mêmes droits), sans certificat et sans Apple. Les quatre Mac disent si Dérush démarre, prépare ses outils et exporte sous le runtime renforcé. Ce fichier ne se publie jamais : `catalogue.mjs` ne le reconnaît pas.

Sur un Mac, hors de GitHub : `DERUSH_SIGNATURE_MAC="Developer ID Application: Nom (IDENTIFIANT)"` et `DERUSH_NOTARISATION_PROFIL=<profil>` (créé par `xcrun notarytool store-credentials`) devant `node outils/distribution/assembler.mjs mac livraison`.

Le jour où le fichier publié est notarisé, retire de la page du site les étapes « Ouvrir quand même » et la commande du Mac, et de [TELECHARGER.md](TELECHARGER.md) la section « Première ouverture sur Mac ».

## Le connecteur des IA

`Derush.mcpb` est l’extension de Dérush pour l’app Claude ([Brancher une IA à Dérush](CONNECTEUR.md)). Le catalogue la fabrique à chaque version avec `outils/distribution/extension-claude.mjs` : le même commit donne le même fichier, à l’octet près. Elle ne contient pas Dérush. Elle porte un manifeste, l’icône, la licence et un lanceur (`outils/distribution/extension/lanceur.cjs`) qui trouve le Dérush de l’ordinateur et lance son pont, ou dit comment installer Dérush. Elle garde le nom `derush`, celui de l’extension que « Brancher » fabrique sur un Mac : Connexions dit « Branchée » pour l’une comme pour l’autre.

Sa fiche nomme deux pages du dépôt : [Brancher une IA à Dérush](CONNECTEUR.md) et [Confidentialité](CONFIDENTIALITE.md). Tiens-les à jour avec le logiciel. `node outils/essai-extension-claude.mjs` vérifie le fichier, son lanceur et son passage par le catalogue.

### Le registre MCP

Le [registre MCP](https://github.com/modelcontextprotocol/registry) est l’annuaire du protocole. Il accepte un serveur installé sur l’ordinateur quand il est publié en `.mcpb` attaché à une version GitHub. Il ne garde que la fiche, jamais le fichier.

Après la publication de la version, quand l’adresse de `Derush.mcpb` répond :

1. `node outils/distribution/extension-claude.mjs --registre <dossier-de-livraison>/Derush.mcpb > server.json` écrit la fiche : l’adresse du fichier de cette version et son empreinte. La commande prévient si ce fichier n’est pas celui que le dépôt fabrique.
2. Dans le dossier de `server.json`, `mcp-publisher validate`, puis `mcp-publisher login github` avec le compte `toyrek`, puis `mcp-publisher publish`. Le nom `io.github.toyrek/derush` appartient à ce compte : personne d’autre ne peut publier la fiche.
3. Ne range pas `server.json` dans le dépôt : il se refait à chaque version.

Cette publication n’a encore jamais été faite : relis `mcp-publisher --help` avant la première. Règles lues le 26 déc. 2026 dans la documentation du registre : seules les versions GitHub ou GitLab sont acceptées pour un `.mcpb`, l’adresse doit contenir « mcp » (l’extension `.mcpb` suffit), et l’empreinte `fileSha256` est obligatoire. Le registre ne la vérifie pas, les apps qui installent le fichier le font.

### Les annuaires des apps

Relevé le 26 déc. 2026 dans la documentation de chaque éditeur. À relire avant toute démarche : ces règles changent.

- **Claude.** L’app installe `Derush.mcpb` d’un double-clic, sur Mac et sous Windows. Son annuaire, lui, ne prend plus les fichiers `.mcpb` : un serveur installé sur l’ordinateur n’y entre que dans un plugin, proposé depuis un dépôt GitHub par le portail de l’annuaire, avec un forfait payant. Le serveur local d’un plugin tourne dans Claude Code et dans une session Cowork de l’app de bureau, pas dans le chat. Critères lus : un titre sur chaque outil et la mention « lecture seule » ou « destructif », des noms de 64 caractères au plus, une politique de confidentialité. Sont refusés les connecteurs qui transfèrent de l’argent ou qui fabriquent des images, de la vidéo ou du son avec des modèles d’IA. Ce plugin n’existe pas. Avant de le faire, deux points sont à regarder : 94 outils de Dérush ajoutent sans rien détruire et portent `destructiveHint: false`, comme la norme MCP le prévoit, alors que le critère demande l’une des deux mentions ; et les outils qui font dessiner une IA (les miniatures à décor illustré) tombent peut-être sous le refus. Pages : `claude.com/docs/connectors/building/mcpb`, `what-to-build`, `review-criteria` et `submission` au même endroit, `claude.com/docs/directory/publish`, `claude.com/docs/plugins/submit`.
- **ChatGPT.** Son annuaire demande un serveur MCP en ligne, à une adresse HTTPS publique et stable. Un plugin à serveur local (« Desktop only ») est réservé aux partenaires approuvés par OpenAI. Un connecteur personnalisé de ChatGPT demande lui aussi une adresse HTTPS, ou un tunnel fourni par OpenAI, pour les forfaits Business, Enterprise et Edu. Codex, lui, lance un serveur local : c’est la voie de « Brancher ». Pages : `developers.openai.com/plugins/deploy/submission` et `desktop-only`, et l’article d’aide « Connecting custom MCP servers in ChatGPT ».
- **Un agent hébergé chez son éditeur** ne voit qu’un serveur en ligne. La porte de Dérush n’écoute que l’ordinateur, et ne s’ouvre jamais à Internet. La seule voie en ligne reste la passerelle privée (`lib/passerelle-mcp.mjs`), limitée aux outils du montage à distance (`OUTILS_DISTANCE`).

## Liens d’inscription facultatifs

Pour Higgsfield, utilise uniquement le lien de partage fourni à YABAÏ par le [programme d’affiliation](https://higgsfield.ai/affiliate). La page de candidature, le profil public et la console API ne conviennent pas. Sans lien validé, seul le site direct est proposé. Les essais interceptent les demandes d’ouverture avant toute navigation.

Les liens publics approuvés par YABAÏ sont dans `asso.json`, sous `liensAffilies`. Seul un lien d’inscription approuvé et accepté par `lib/asso.mjs` peut apparaître dans les emplacements prévus. La mention publicitaire et le choix sans affiliation s’affichent avant le clic. Le lien du partenaire ne remplace jamais l’installateur, la connexion, la documentation technique ou l’accès aux clés.

Pour Treg, seul le lien public de parrainage de YABAÏ dans la rubrique **Links** de Dub convient. Le [programme Treg](https://partners.dub.co/treg) décrit les recharges concernées. L’adresse du tableau de bord, les liens de connexion reçus par e-mail et l’adresse du serveur MCP sont réservés à d’autres usages.

Pour ajouter un service, confirme d’abord son programme, le lien public et ce qui ouvre droit à commission. Mets à jour la validation du domaine et du chemin, la carte dans `public/services.js` et les documents concernés. Si aucun lien n’est fourni, garde le site officiel. Ne copie aucun accès privé, jeton ou invitation personnelle dans le dépôt. Vérifie les clics localement en interceptant la demande d’ouverture, sans visiter le lien rémunéré.
