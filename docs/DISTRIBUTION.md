# Distribuer Dérush depuis un site

## Un bouton par système

Le visiteur n’a pas à connaître son processeur : chaque fichier reconnaît la machine tout seul. La page montre **un seul bouton**, celui du système du visiteur, et un lien « Autres systèmes » vers les deux autres. Ces adresses téléchargent les fichiers de la [dernière version stable](https://github.com/toyrek/derush/releases/latest). GitHub héberge les fichiers. Le visiteur n’a pas à créer de compte ni à parcourir le dépôt. Conserve les noms à chaque version et ne publie la version qu’une fois tous les fichiers joints.

| Bouton | Adresse à mettre dans le lien | Ce que fait le fichier |
| --- | --- | --- |
| Télécharger pour Windows | `https://github.com/toyrek/derush/releases/latest/download/Derush-Windows.exe` | Le même installateur pour tous les PC. Au moment d’installer, il lit le vrai processeur (Intel ou AMD, ARM) et pose ce qui lui va. Windows 10 ou 11 ; Windows 11 sur un PC ARM. |
| Télécharger pour Mac | `https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg` | Une app universelle, pour les puces Apple et Intel. macOS 13 ou plus. |
| Installer sous Debian ou Ubuntu | `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh` | Un script : il choisit le paquet du processeur, vérifie son empreinte et l’installe avec `apt`. À montrer comme une commande à copier (ci-dessous), pas comme un fichier à ouvrir. |

La commande à copier pour Debian et Ubuntu :

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh | sh
```

Pour qui veut le paquet lui-même, deux liens discrets sous la commande suffisent : `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb` (Intel ou AMD) et `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb` (ARM 64 bits).

### Reconnaître le système du visiteur

Seul le système compte. Lis-le dans le navigateur (`navigator.userAgentData?.platform`, sinon `navigator.userAgent`) : « Windows », « macOS » ou « Mac », « Linux ». Un téléphone ou une tablette (Android, iPhone, iPad) n’installe pas Dérush : propose de recevoir le lien par e-mail. Si le système n’est pas reconnu, montre les trois boutons. Ne cherche pas le processeur : le fichier s’en charge, et un navigateur ne le dit pas de façon sûre.

### Installer avec son IA

Sous le bouton, propose une seconde voie : « J’ai une IA sur mon ordinateur (Claude Code, Codex ou Gemini) », avec un bouton **Copier le message**. Le texte à copier est [docs/message-d-installation.txt](message-d-installation.txt), mot pour mot (sa version brute : `https://raw.githubusercontent.com/toyrek/derush/main/docs/message-d-installation.txt`). L’IA regarde la machine, prend le bon fichier, vérifie son empreinte, installe Dérush, puis propose les moteurs qui vont à cet ordinateur (mémoire, place libre, carte graphique), avec leur poids. Elle suit [INSTALLER.md](../INSTALLER.md).

### Le catalogue

Le [catalogue JSON](https://github.com/toyrek/derush/releases/latest/download/telechargements.json) indique la version, les nouveautés, les noms de fichier, les architectures, les tailles en octets, les URL de cette version et leurs empreintes SHA-256. Les liens directs fonctionnent sans récupérer le catalogue. Pour afficher les tailles sur le site, lis le JSON côté serveur ou pendant la construction de tes pages. [Empreintes des fichiers](https://github.com/toyrek/derush/releases/latest/download/SHA256SUMS.txt).

Chaque entrée de `fichiers` porte ses `cibles` (`windows-x64`, `windows-arm64`, `mac-arm64`, `mac-x64`, `linux-x64`, `linux-arm64`). Une entrée qui porte `copie_de` n’est pas un bouton : c’est un ancien nom, gardé pour les liens déjà partagés et pour les copies de Dérush installées avant l’installateur commun, qui cherchent ce nom pour se mettre à jour. `Derush-Windows-x64.exe` et `Derush-Windows-arm64.exe` sont ainsi le même fichier que `Derush-Windows.exe`. Le script `Derush-Linux.sh` est dans `autres`, avec le film et le kit de visuels.

Un nouveau nom de fichier n’existe qu’à partir de la version qui le publie. Publie d’abord la version, puis change les liens de la page : avant, le lien rend une erreur 404. Les liens vers `Derush-Windows-x64.exe` et `Derush-Windows-arm64.exe` continuent de fonctionner à chaque version.

## Les ressources de la page YABAÏ

La page de téléchargement fait partie du site YABAÏ. Le dépôt fournit les fichiers pour cette page. Le [kit de visuels](https://github.com/toyrek/derush/releases/latest/download/Derush-visuels.zip) contient les captures de l’interface, la bannière, l’affiche du film, les cinq vignettes et la forme d’onde. Dans `film/film.json`, retrouve les repères en secondes et le lien du [MP4 de démonstration](https://github.com/toyrek/derush/releases/latest/download/Derush-Japon-en-train.mp4). Les deux fichiers sont séparés pour éviter de télécharger le film deux fois.

Pour lire la démo dans la page, sers le MP4 depuis le site en `video/mp4`. Active les requêtes partielles pour permettre de changer de plan sans tout charger. Affiche les informations sur les [signatures et les systèmes pris en charge](TELECHARGER.md) près des boutons. Les liens de téléchargement sont directs et indépendants de tout partenariat.

Prévois un lien vers la [source de Dérush](https://github.com/toyrek/derush). Si tu héberges toi-même les exécutables, conserve les mentions de licence et propose le code source correspondant à chaque version distribuée, conformément à [la GPL v3](../LICENSE).

## Reconstruire et contrôler une version

1. Vérifie le numéro dans `package.json` et `lib/commun.mjs`, la première note de `docs/NOUVEAUTES.md`, les [licences](../NOTICES.md) et les empreintes des dépendances. Lance `node outils/essai-distribution.mjs` avec FFmpeg et FFprobe.
2. Sur GitHub, lance manuellement **Actions → Installateurs de Dérush** sur le commit à livrer. Ce contrôle en lecture seule n’a aucun droit de publication. Les machines fabriquent les quatre fichiers (Windows, Mac, deux paquets Debian) puis installent et testent le programme ; l’installateur de Windows est essayé sur un PC x64 et sur un PC ARM, où il doit reconnaître son processeur ; le fichier du Mac est ouvert sur quatre Mac, les deux puces (Apple, Intel) sous macOS 15 et sous macOS 26 ; sous Linux, c’est la commande de la page de téléchargement qui installe (le script reçu par un tube choisit le paquet, vérifie son empreinte et appelle `apt`). Une version en échec reste à corriger avant diffusion.
   - **Quand GitHub manque de Mac à puce Apple**, la tâche « Fabriquer · mac » attend un quart d’heure puis s’annule, et aucun essai ne part. Relance alors le contrôle en choisissant `macos-15-intel` pour `machine_mac` (`gh workflow run distribution.yml -f machine_mac=macos-15-intel`). Le Mac Intel assemble la même app universelle : la coque, le lanceur, Node et uv portent les deux architectures, quelle que soit la machine qui les réunit.
   - **Dérush doit marcher sur tous les Mac.** Ne publie jamais un fichier Mac qui n’a pas été ouvert sur les deux puces. Un essai resté sans machine se relance seul (« Re-run failed jobs », ou `gh run rerun <numéro> --failed`) : les fichiers déjà fabriqués sont repris. GitHub ne prête plus de Mac sous macOS 13 ni 14 : l’app est compilée pour macOS 13, mais elle n’y est pas essayée.
3. Vérifie les empreintes des archives des tâches, puis extrais les quatre fichiers dans un dossier de livraison vide. Rends la démo dans Dérush et ajoute le MP4 sous le nom `Derush-Japon-en-train.mp4`. Lance `node outils/distribution/visuels.mjs <film.mp4> <nouveau-dossier>` avec FFmpeg et FFprobe. Relis les illustrations puis compresse le contenu de ce dossier sous le nom `Derush-visuels.zip`.
4. Lance `node outils/distribution/catalogue.mjs <dossier-de-livraison>` sur le même commit. Le programme recopie l’installateur de Windows sous ses deux anciens noms, pose le script `Derush-Linux.sh` (`outils/distribution/installer-linux.sh`, à ce commit), puis écrit `telechargements.json` et `SHA256SUMS.txt`. Compare les sommes avec les journaux de fabrication.
5. Sur demande explicite, crée un brouillon GitHub pour le tag `vX.Y.Z` sur ce commit. Joins tous les fichiers, compare leurs tailles et empreintes avec le dossier local, puis publie. Vérifie les liens directs sans authentification et la mise à jour depuis la version précédente.

### Fabrication locale

- Depuis Linux, avec tar, unzip, NSIS et dpkg-deb, utilise `node outils/distribution/assembler.mjs windows livraison`. Les autres cibles possibles sont `linux-x64` et `linux-arm64`. L’installateur de Windows contient le programme d’un PC x64 et, à part, les deux fichiers qui changent sur un PC ARM (`uv.exe` et la marque `distribution.json`) : il pose les bons d’après le processeur qu’il trouve.
- Sur Mac, utilise `node outils/distribution/assembler.mjs mac livraison`. La coque et les programmes Node et uv doivent contenir les deux architectures. L’image disque reçoit l’app et un raccourci vers Applications. La signature locale ne remplace pas un certificat Developer ID ni une notarisation Apple.
- La fabrication lit uniquement les fichiers suivis du programme et la [liste des dépendances vérifiées](../outils/distribution/versions.json). Aucun moteur de rendu, projet personnel ou compte n’entre dans les paquets.
- Pour refaire les médias de l’exemple avec Chrome, Node, FFmpeg et une police japonaise, lance `node modeles/demo-japon/sources/refaire.mjs <dossier>`. Après une modification des sept fichiers livrés, lance `node modeles/demo-japon/sources/apercus.mjs <nouveau-dossier>` puis vérifie et remplace les fichiers de `modeles/demo-japon/apercus`. Les empreintes lient les mesures, les vignettes et les courbes aux sources. Une différence entraîne un import classique. Ouvre la copie du projet dans Dérush et exporte-la depuis la timeline.

## Liens d’inscription facultatifs

Les liens publics approuvés par YABAÏ sont dans `asso.json`, sous `liensAffilies`. Seul un lien d’inscription approuvé et accepté par `lib/asso.mjs` peut apparaître dans les emplacements prévus. La mention publicitaire et le choix sans affiliation s’affichent avant le clic. Le lien du partenaire ne remplace jamais l’installateur, la connexion, la documentation technique ou l’accès aux clés.

Pour ajouter un service, confirme d’abord son programme, le lien public et ce qui ouvre droit à commission. Mets à jour la validation du domaine et du chemin, la carte dans `public/services.js` et les documents concernés. Si aucun lien n’est fourni, garde le site officiel. Ne copie aucun accès privé, jeton ou invitation personnelle dans le dépôt. Vérifie les clics localement en interceptant la demande d’ouverture, sans visiter le lien rémunéré.
