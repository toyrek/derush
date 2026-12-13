# Installer Dérush — le guide pour l'IA (Claude Code, Codex ou Gemini)

**Pour télécharger l’application directement**, utilise [le guide Windows, Mac et Linux](docs/TELECHARGER.md). Les installateurs incluent Node, npm et uv. Si la personne a déjà installé l’application par ce moyen, garde ce parcours et vérifie les mises à jour dans **Connexions → Version**. Le guide ci-dessous concerne l’installation depuis les sources.

Ce fichier s'adresse à l'IA à qui quelqu'un a demandé d'installer Dérush sur son ordinateur. Suis-le dans l'ordre. Ton but : que la personne puisse double-cliquer sur « Dérush », brancher son IA dans « Connexions » et monter sa première vidéo, sans avoir rien eu à comprendre.

## Les règles

- **Rien en administrateur sans accord.** Ne lance jamais une commande avec `sudo`, ni dans un terminal administrateur, sans la montrer d'abord à la personne. Si elle doit taper un mot de passe, donne-lui la commande et attends.
- **N'installe que ce que ce guide demande**, avec l'outil du système (Homebrew, winget, flatpak…). Ne touche pas aux autres logiciels ni aux réglages du système.
- **Ne modifie pas le code de Dérush** pour le faire marcher : si quelque chose casse, dis-le (et propose d'ouvrir une *issue* sur le dépôt). Une copie modifiée ne se met plus à jour.
- **Jamais de secret à l'écran.** N'affiche pas le fichier `.env.local` du dossier de Dérush, ne demande pas de clé dans la conversation : les clés se branchent dans l'app (Connexions).
- **Parle simplement**, dans la langue de la personne. À la fin, trois lignes suffisent.

## 0. Regarde la machine

Note le système (macOS, Windows, Linux), le processeur (`uname -m`, ou `echo %PROCESSOR_ARCHITECTURE%` sous Windows), la mémoire et la place libre sur le disque.

| Ce qu'il faut | Minimum | Confortable |
|---|---|---|
| Place sur le disque | 2 Go (`--leger`) | 11 Go (avec Whisper, Blender et Earshot) |
| Mémoire | 8 Go | 16 Go ou plus |
| Système | macOS 13, Windows 10 (64 bits), une distribution Linux récente avec bureau | |

Une fois le dépôt cloné (étape 2), `node derush.mjs installer --bilan` refait ce constat pour toi : ses premières lignes décrivent la machine et donnent la **formule conseillée**. Suis-la. Les règles qu'il applique :

- **moins de 6 Go de place, ou 8 Go de mémoire** : installe avec `--leger` (sans Whisper), et dis à la personne que le texte des vidéos pourra passer par ElevenLabs (en ligne) ;
- **Mac à puce Intel, Windows, Linux** : Whisper tourne avec `faster-whisper` (plus lent que sur une puce Apple) ; c'est automatique ;
- **Windows et Linux** : le recadrage qui suit les visages, le titre « derrière la personne », la recherche par ce qu'on voit, la lecture du texte à l'écran et la photo en relief passent par le moteur Vision PC (des modèles libres, à la place d'Apple Vision) : dis à la personne qu'il s'installe d'un clic dans Réglages (environ 400 Mo ; 2,2 Go avec une carte NVIDIA, qui le rend bien plus rapide). Sans lui, Dérush recadre au centre ; le reste marche pareil.
- **Windows et Linux, en option** : « Parole fine » (Réglages) recale chaque mot sur la voix après la transcription (on coupe au mot près) et, quand plusieurs personnes sont filmées ensemble, fait suivre au cadre celle qui parle. Environ 2,4 Go, 4,4 Go avec une carte NVIDIA (PyTorch pour la carte). Sans elle, les mots gardent les temps de la transcription (à 0,15 s près environ).
- **Windows et Linux, avec une carte NVIDIA, en option** : « Repérer dans les rushes » (Réglages) retrouve un passage par ce qu'on y voit et entend, cherche dans les notes d'une langue à l'autre, sépare les voix d'une interview et donne la profondeur d'un plan, sans rien envoyer en ligne (la commande `derush-medias` de l'IA). Environ 44 Go sur le disque. Ses moteurs tournent un par un : la plupart tiennent dans 8 Go de mémoire de la carte, le reclasseur en demande 20 (une carte de 24 Go pour tous). Ne l'installe que si la personne le veut. Sans lui, l'IA cherche par la transcription et les images analysées.

## 1. Git et Node.js

Il faut `git` et `node` **20.12 ou plus** (prends la version 22 LTS si tu l'installes).

| Système | Si ça manque |
|---|---|
| macOS | Avec Homebrew : `brew install node git`. Sans Homebrew : l'installateur de https://nodejs.org ; pour Git, `xcode-select --install` ouvre une fenêtre que la personne doit valider. |
| Windows | `winget install -e --id OpenJS.NodeJS.LTS` puis `winget install -e --id Git.Git`. Ouvre ensuite un **nouveau** terminal (le PATH change). |
| Linux | Le paquet de la distribution s'il est assez récent (commande `sudo` : à montrer d'abord), sinon `nvm` (sans sudo) : https://github.com/nvm-sh/nvm. |

## 2. Le dépôt

Clone le dépôt dans le dossier personnel de la personne, dans un dossier `Derush` (sans accent, pour les outils qui n'aiment pas ça) :

```bash
git clone https://github.com/toyrek/derush.git ~/Derush
```

Sous Windows : `git clone https://github.com/toyrek/derush.git "$HOME\Derush"`.

- **Accès refusé ou dépôt introuvable** : le dépôt est ouvert à tous, cela ne devrait pas arriver. Vérifie l'adresse et la connexion à internet. Ne demande ni mot de passe ni jeton.
- **Le dossier existe déjà** : c'est une mise à jour. Va dedans et lance `node derush.mjs mettre-a-jour`, puis passe à l'étape 3.
- **Pas de Git possible** : la personne peut télécharger le dépôt en zip depuis GitHub. Dérush marchera, mais ne se mettra pas à jour tout seul : dis-le-lui.

## 3. L'installateur

Dans le dossier de Dérush :

```bash
node derush.mjs installer --bilan
```

Ses premières lignes décrivent la machine (système, puce, mémoire, place libre) et donnent la **formule conseillée** ; la suite est le bilan (✓ présent, ✗ manque et nécessaire, · facultatif). Lance la formule conseillée, le plus souvent :

```bash
node derush.mjs installer
```

Options : `--leger` (sans Whisper), `--blender` (avec Blender, pour la 3D réaliste : propose-le si la personne fait de la 3D ou si la machine est confortable), `--earshot` (avec Earshot, l'oreille de l'IA pour le son : 2,5 Go ; propose-le si la machine est confortable et que la personne soigne ses bruitages). Compte 5 à 15 minutes selon la connexion ; Whisper pèse environ 2 Go.

Ce qu'il fait, et quoi faire si une ligne échoue :

| Étape | Ce que fait l'installateur | Si ça échoue |
|---|---|---|
| **FFmpeg** | macOS : `brew install ffmpeg`. Windows : `winget install -e --id Gyan.FFmpeg`. | macOS sans Homebrew : propose d'installer Homebrew (https://brew.sh), ou un FFmpeg tout fait. Windows : après winget, il faut un nouveau terminal. Linux : `sudo apt install ffmpeg` (ou `dnf`, `pacman`) : montre la commande à la personne. |
| **uv** | L'installateur officiel d'Astral (dans le dossier personnel, sans droits spéciaux). | Relance ; sinon https://docs.astral.sh/uv/. |
| **Python de Dérush** | Un environnement Python isolé, dans le dossier de Dérush (pour les compétences). | Vérifie que `uv` répond. |
| **Moteur de rendu** | Remotion et ses modules (npm), et un Chrome sans fenêtre pour dessiner les images. | Linux : il manque souvent des bibliothèques pour ce Chrome. Sur Debian ou Ubuntu : `sudo apt install -y libnss3 libatk-bridge2.0-0 libcups2 libgbm1 libasound2t64 libxkbcommon0 libxdamage1 libxrandr2 libpango-1.0-0` (`libasound2` sur les versions plus anciennes) : à montrer d'abord. |
| **Compétences Remotion** | Téléchargées depuis leur dépôt officiel (elles n'ont pas de licence de redistribution). | Pas grave : bouton « Ajouter Remotion » dans Connexions, plus tard. |
| **Real SFX** | Téléchargé depuis son dépôt officiel, à la version que Dérush a examinée (9 Mo). Il pose de vrais sons à l'image près. | Pas grave : Connexions › Real SFX › *Ajouter*, plus tard. |
| **Earshot** (option) | Un Python à part, torch en version processeur, puis ses deux modèles (2,5 Go en tout). S'il est déjà sur la machine, Dérush le reprend. | Long sur une petite connexion : laisse-le pour plus tard (Connexions › Earshot › *Ajouter*). Dérush marche sans lui. |
| **Whisper** | Le modèle qui écrit le texte des vidéos (2 Go). | Passe en `--leger` si la place ou la connexion manque. |
| **Blender** (option) | macOS : `brew install --cask blender`. Windows : winget. Linux : Flatpak, pour la personne seule. | Sinon https://www.blender.org/download/ ; Dérush marche sans lui. |
| **Raccourci** | macOS : `~/Applications/Dérush.app` (une vraie app Mac : icône dans le Dock, menus, fenêtre à elle) et un alias sur le Bureau. Windows : Bureau et menu Démarrer. Linux : menu des applications et Bureau. | Dis à la personne qu'elle peut toujours lancer `node derush.mjs --app` dans le dossier. |

Sur **macOS**, au premier double-clic, le système peut dire qu'il ne peut pas vérifier le développeur : *Réglages Système → Confidentialité et sécurité → Ouvrir quand même* (une seule fois).

Sur **macOS**, Dérush n'a besoin d'aucun navigateur : il a sa propre fenêtre. Sa partie native est déjà compilée dans le dépôt (`outils/coque-mac`, pour les Mac Apple Silicon et Intel) ; si ce fichier manque, `construire-app` la compile avec Swift (outils de développement Apple), et sinon l'app s'ouvre comme avant dans une fenêtre de Chrome. Une ancienne installation (avant la version 8) se transforme toute seule en app native à son premier lancement après la mise à jour.

Pour **enregistrer sa voix ou se filmer** dans Dérush, le système demande son accord pour le micro et la caméra à la première prise : la personne répond elle-même. Ne change jamais ces réglages de confidentialité à sa place.

Sur **Windows et Linux**, il n'y a pas besoin de Chrome, d'Edge ou de Brave, mais s'il y en a un, Dérush s'ouvre dans sa propre fenêtre (sinon dans le navigateur par défaut).

Pour donner Dérush à quelqu'un sans passer par GitHub (Mac) : `node derush.mjs construire-app --dmg` fabrique une image disque (on l'ouvre, on glisse Dérush dans Applications), `--zip` un zip. Il faut quand même Node.js et FFmpeg sur la machine : l'app le dit clairement s'il en manque un.

### Voix et perception locales sur RTX

**NVIDIA Broadcast 2.3** propose Studio Voice dans son traitement de fichiers. Installe l’application signée de NVIDIA avec l’accord de la personne puis ouvre-la. Dérush découvre sa passerelle locale et envoie un WAV temporaire quand on choisit **Voix claire → NVIDIA Broadcast · Studio Voice**. Pour une voix off en direct, le micro virtuel de Broadcast se choisit dans le prompteur. [Guide officiel de Broadcast](https://www.nvidia.com/en-us/geforce/guides/broadcast-app-setup-guide/)

Sur Windows, les moteurs supplémentaires sont rangés sous `%APPDATA%\Dérush\moteurs`. Les fichiers et les environnements Python des éditeurs restent chez l’utilisateur.

| Dossier | Moteur utilisé |
|---|---|
| `nvidia/afx-ampere/nv/bin` | SDK Audio Effects NVIDIA pour Ampere 1.6.1.2, bibliothèque et modèles 48 kHz de bruit et de réverbération |
| `clearvoice` | Environnement Python ClearerVoice et modèles MossFormer2 SE 48 kHz et AV-MossFormer2 TSE 16 kHz. La commande `derush-son personne --help` indique comment sélectionner le visage d’un passage |
| `perception/llama-b12910`, `perception/e4b`, `perception/12b` | llama.cpp CUDA, Gemma 4 E4B et 12B en GGUF avec le projecteur multimodal correspondant |
| `parakeet` | Parakeet TDT 0.6B v3 en ONNX INT8. Sur ce poste, le Python de ClearerVoice fournit onnx-asr et ONNX Runtime GPU 1.22 pour CUDA 12 |
| `qwen-omni` | Qwen2.5-Omni-7B et son Python dédié. Le Thinker lit les images et le son sur la RTX en 4 bits |

`node derush.mjs derusher-disque --etat` affiche les modèles détectés et les catalogues. Les commandes `node derush.mjs derusher-disque "D:\Tournage"` et `node derush.mjs derusher-disque "D:\Tournage" --chercher "marché"` passent par le même moteur que la fenêtre. Chaque dossier analysé est choisi par la personne. Les catalogues se rangent dans `index-local` du dossier de Dérush.

## 4. L'IA qui monte

La démo et le montage manuel fonctionnent sans compte. Pour déléguer le montage, une seule IA suffit. La personne choisit **Claude Code**, **Codex** avec ChatGPT ou **Gemini** avec Antigravity (commande `agy`). Les modèles et les quotas varient selon le compte. Consulte le bilan avant toute nouvelle installation.

Dans **Connexions**, les boutons **Installer** et **Me connecter** utilisent les services officiels. Laisse la personne se connecter elle-même. N’ouvre aucun lien d’affiliation à sa place. L’inscription facultative à ElevenLabs propose le choix entre un lien affilié à YABAÏ et un accès direct. Si elle a déjà un compte, indique **Brancher**.

## 5. Vérifie

```bash
node derush.mjs installer --bilan
```

Tout ce qui est nécessaire doit être coché. Puis ouvre Dérush une fois pour voir qu'il démarre :

```bash
node derush.mjs --app
```

La fenêtre de Dérush doit apparaître (sur Mac, ouvre plutôt l'app : `open ~/Applications/Dérush.app`). À la toute première ouverture, un tutoriel animé se lance : c'est normal. Si rien ne s'ouvre, regarde le journal : `~/Library/Logs/Dérush.log` (macOS), `%APPDATA%\Dérush\derush.log` (Windows), `~/.local/share/derush/derush.log` (Linux).

## 6. Dis-le à la personne

En trois lignes :

1. Dérush est installé : double-clique sur « Dérush » (Bureau).
2. Ouvre **Connexions** (la prise en haut à droite) : branche ton IA, puis ElevenLabs si tu veux le son, « Relier mes réseaux » (Treg) si tu veux publier, et allume « Bibliothèque de sons » si tu veux de vrais bruitages libres de droits.
3. Dépose une vidéo et écris ce que tu veux.

Ajoute ce qui n'a pas pu être installé, et la commande exacte que la personne doit lancer elle-même s'il y en a une.

## Plus tard

- **Mettre à jour** : Dérush prévient tout seul quand une nouvelle version sort (une petite fenêtre, bouton *Mettre à jour*). À la main : Connexions → Version → *Vérifier* ; ou `node derush.mjs mettre-a-jour` dans le dossier.
- **Ajouter un moteur** : `node derush.mjs installer whisper` (ou `voix`, `alignement`, `reperer`, `blender`, `remotion`, `rendu`, `outils`, `real-sfx`, `earshot`).
- **Désinstaller** : supprimer le dossier `Derush`, le dossier des moteurs (macOS `~/Library/Application Support/Dérush`, Windows `%APPDATA%\Dérush`, Linux `~/.local/share/derush`) et le raccourci. Les projets (`Movies/Dérush`, `Vidéos\Dérush`) restent : c'est à la personne de décider.
