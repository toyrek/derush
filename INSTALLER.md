# Installer Dérush — le guide pour l'IA (Claude Code, Codex ou Gemini)

Ce fichier s'adresse à l'IA à qui quelqu'un a demandé d'installer Dérush sur son ordinateur. Suis-le dans l'ordre. Ton but : que la personne puisse ouvrir « Dérush », essayer le film d'exemple, brancher son IA dans « Connexions » et monter sa première vidéo, sans avoir rien eu à comprendre : ni son processeur, ni le fichier à prendre, ni ce que sa machine peut faire tourner.

Il y a deux parcours. **L'application à télécharger** est le parcours normal sous Windows, sur Mac, sous Debian et Ubuntu : un fichier par système, avec Node, npm et uv dedans. **Les sources** (un clone du dépôt) servent aux autres systèmes Linux, et à la personne qui veut le code. Une personne qui s'installe sans IA trouvera plus simple [le guide de téléchargement](docs/TELECHARGER.md).

## Les règles

- **Rien en administrateur sans accord.** Ne lance jamais une commande avec `sudo`, ni dans un terminal administrateur, sans la montrer d'abord à la personne. Si elle doit taper un mot de passe, donne-lui la commande et attends.
- **N'installe que ce que ce guide demande**, avec l'outil du système (Homebrew, winget, flatpak…). Ne touche pas aux autres logiciels ni aux réglages du système, et ne retire aucune protection (SmartScreen, Gatekeeper, antivirus) : si le système bloque, explique-le et laisse la personne choisir.
- **Ne prends Dérush que sur son dépôt officiel** (`github.com/toyrek/derush`), et vérifie l'empreinte du fichier avant de l'ouvrir.
- **Ne modifie pas le code de Dérush** pour le faire marcher : si quelque chose casse, dis-le (et propose d'ouvrir une *issue* sur le dépôt). Une copie modifiée ne se met plus à jour.
- **Jamais de secret à l'écran.** N'affiche pas le fichier `.env.local` du dossier de Dérush, ne demande pas de clé dans la conversation : les clés se branchent dans l'app (Connexions).
- **Parle simplement**, dans la langue de la personne. À la fin, quelques lignes suffisent.

## 0. Regarde la machine

Note le système (macOS, Windows, Linux), la mémoire, la place libre sur le disque et la carte graphique. Le processeur ne sert qu'à choisir le parcours : sous Windows et sur Mac, le même fichier va à tous.

| Ce qu'il faut | Minimum | Confortable |
|---|---|---|
| Place sur le disque | 2 Go (`--leger`) | 11 Go (avec Whisper, Blender et Earshot) |
| Mémoire | 8 Go | 16 Go ou plus |
| Système | macOS 13, Windows 10 en 64 bits (Windows 11 sur un PC ARM), Debian ou Ubuntu récents ; une autre distribution Linux avec bureau, par les sources | |

**Dérush est peut-être déjà là.** Ne fais jamais de doublon.

| Ce que tu trouves | Ce que tu fais |
|---|---|
| L'application : `%LOCALAPPDATA%\Programs\Derush\Derush.exe` (Windows), `/Applications/Dérush.app` (Mac), la commande `derush` (Debian, Ubuntu) | Garde-la. Les mises à jour se font dans **Connexions → Version → Vérifier**. Passe au bilan (1.4) pour la régler. |
| Un clone du dépôt (`~/Derush/derush.mjs`) | Garde-le. `node derush.mjs mettre-a-jour` dans son dossier, puis le bilan (2.3). |
| Rien | L'application (partie 1) ; les sources (partie 2) seulement pour un autre Linux, ou si la personne le demande. |

## 1. L'application à télécharger

### 1.1 Le fichier fait pour la machine

Les fichiers de la dernière version sont à `https://github.com/toyrek/derush/releases/latest/download/<nom>`.

| Système | Fichier | Ce qu'il fait du processeur |
|---|---|---|
| Windows 10 ou 11 | `Derush-Windows.exe` | Le même pour tous les PC : au moment d'installer, il reconnaît un processeur Intel ou AMD (x64) ou ARM, et pose ce qui lui va. |
| macOS 13 ou plus | `Derush-macOS.dmg` | Une app universelle : puce Apple et puce Intel. |
| Debian, Ubuntu et dérivés | `Derush-Linux.sh` | Un petit script : il lit `dpkg --print-architecture`, reçoit le paquet `.deb` qui va (amd64 ou arm64) et vérifie son empreinte. |

Le [catalogue](https://github.com/toyrek/derush/releases/latest/download/telechargements.json) dit la même chose à un programme : chaque entrée de `fichiers` porte `nom`, `octets`, `sha256`, `url` et `cibles` (`windows-x64`, `windows-arm64`, `mac-arm64`, `mac-x64`, `linux-x64`, `linux-arm64`). Ignore les entrées qui ont `copie_de` : ce sont d'anciens noms, gardés pour les liens déjà partagés.

### 1.2 Reçois-le et vérifie-le

`SHA256SUMS.txt`, à la même adresse, donne l'empreinte de chaque fichier. Si elle diffère, n'ouvre pas le fichier : recommence, et si cela se répète, dis-le à la personne.

**Windows** (PowerShell) :

```powershell
$ProgressPreference = 'SilentlyContinue'
$base = 'https://github.com/toyrek/derush/releases/latest/download'
$dossier = Join-Path $env:TEMP 'derush-installation'
New-Item -ItemType Directory -Force $dossier | Out-Null
$fichier = Join-Path $dossier 'Derush-Windows.exe'
Invoke-WebRequest "$base/Derush-Windows.exe" -OutFile $fichier
Invoke-WebRequest "$base/SHA256SUMS.txt" -OutFile (Join-Path $dossier 'SHA256SUMS.txt')
$attendue = ((Get-Content (Join-Path $dossier 'SHA256SUMS.txt')) -match '  Derush-Windows\.exe$' -split ' ')[0]
$obtenue = (Get-FileHash -Algorithm SHA256 -LiteralPath $fichier).Hash.ToLower()
if ($obtenue -ne $attendue) { throw 'Empreinte différente : ce fichier ne doit pas être ouvert.' }
```

**macOS** :

```bash
dossier="$(mktemp -d)" && cd "$dossier"
base=https://github.com/toyrek/derush/releases/latest/download
curl -fL -O "$base/Derush-macOS.dmg" && curl -fsSL -O "$base/SHA256SUMS.txt"
grep '  Derush-macOS.dmg$' SHA256SUMS.txt | shasum -a 256 -c -
```

**Debian, Ubuntu** : le script reçoit le bon paquet et vérifie son empreinte lui-même. Avec `--telecharger`, il s'arrête là et écrit la commande d'installation.

```bash
dossier="$(mktemp -d)" && cd "$dossier"
base=https://github.com/toyrek/derush/releases/latest/download
curl -fsSL -O "$base/Derush-Linux.sh" && curl -fsSL -O "$base/SHA256SUMS.txt"
grep '  Derush-Linux.sh$' SHA256SUMS.txt | sha256sum -c -
sh Derush-Linux.sh --telecharger
```

### 1.3 Installe

**Windows.** L'installation se fait pour le compte de la personne, sans droits d'administrateur, dans `%LOCALAPPDATA%\Programs\Derush`, avec un raccourci « Dérush par IABAI » dans le menu Démarrer.

```powershell
$installation = Start-Process -FilePath $fichier -ArgumentList '/S' -Wait -PassThru
$installation.ExitCode
```

`0` : c'est installé. `2` : l'installateur a refusé, sans rien changer : Dérush est ouvert (demande à la personne de le quitter), le dossier d'installation contient autre chose que Dérush, ou ce Windows ne convient pas (avant Windows 10 ; avant Windows 11 sur un PC ARM ; un Windows 32 bits). Pour lire sa raison, relance-le sans `/S` : sa fenêtre l'explique. Sans `/S`, c'est la personne qui clique sur **Installer**.

**macOS.** Glisse l'app dans Applications, comme le ferait la personne :

```bash
hdiutil attach Derush-macOS.dmg -nobrowse -readonly -mountpoint "$dossier/disque"
ditto "$dossier/disque/Dérush.app" "/Applications/Dérush.app"
hdiutil detach "$dossier/disque"
```

Si `/Applications` refuse l'écriture (un compte sans droits d'administrateur), prends `~/Applications` (crée le dossier) et garde ce chemin pour la suite.

Dérush n'est pas encore notarisé par Apple. Reçue par `curl`, l'app ne porte pas la marque « téléchargé d'internet » : elle s'ouvre sans alerte. Une copie que la personne a reçue par son navigateur, elle, est refusée à sa première ouverture (« Élément “Dérush” non ouvert ») : c'est à la personne de l'autoriser, une seule fois, dans *Réglages Système → Confidentialité et sécurité → Ouvrir quand même* ([les étapes](docs/TELECHARGER.md#première-ouverture-sur-mac)). Ne retire jamais toi-même cette marque d'un fichier (`xattr`), et ne change aucun réglage de Gatekeeper.

**Debian, Ubuntu.** Le script a écrit une commande de ce genre : `sudo apt-get install -y /tmp/derush-installation.XXXXXX/Derush-Linux-amd64.deb`. Montre-la à la personne ; avec son accord, elle la lance (son mot de passe est demandé par `sudo`, jamais par toi). `apt` installe aussi FFmpeg et les bibliothèques du navigateur de rendu.

### 1.4 Le bilan : ce que cette machine peut faire tourner

L'application a ses commandes, à appeler avec le Node livré avec elle :

| Système | Le bilan |
|---|---|
| Windows (PowerShell) | `& "$env:LOCALAPPDATA\Programs\Derush\moteur\node.exe" "$env:LOCALAPPDATA\Programs\Derush\app\derush.mjs" installer --bilan` |
| macOS | `"/Applications/Dérush.app/Contents/Resources/moteur/bin/node" "/Applications/Dérush.app/Contents/Resources/app/derush.mjs" installer --bilan` |
| Debian, Ubuntu | `derush installer --bilan` |

Sous PowerShell, si les accents s'affichent mal, lance d'abord `[Console]::OutputEncoding = [Text.Encoding]::UTF8`.

Le bilan n'installe rien. Il dit, dans l'ordre :

1. **la machine** : système, processeur, mémoire, place libre, carte graphique NVIDIA s'il y en a une ;
2. **comment appeler les commandes** de cette installation : reprends cette forme pour la suite (dans PowerShell, avec `&` devant, comme dans le tableau) ;
3. **la formule conseillée** pour cette machine, et ses conseils ;
4. **ce qui est là** (✓), ce qui manque et qu'il faut (✗), ce qui est facultatif (·) ;
5. **les options**, avec le poids de chacune sur CETTE machine et la commande qui l'ajoute.

### 1.5 La formule et les options

Rien n'est obligatoire : sans la formule, Dérush s'ouvre, et propose chaque téléchargement au moment où il sert (les outils vidéo à la première ouverture, le moteur de rendu au premier export). La formule prépare tout d'avance, pour que le premier montage n'attende pas. Dis à la personne, en quelques lignes, ce que tu conseilles pour sa machine, ce que cela pèse, et laisse-la choisir :

- **la formule** (la ligne « Formule conseillée » du bilan, à lancer telle quelle) : les outils vidéo, le Python de Dérush, le moteur de rendu (600 Mo), les compétences Remotion, Real SFX, et Whisper, qui écrit le texte des vidéos (1,7 Go ; 2,3 Go sous Windows avec une carte NVIDIA). Compte 5 à 15 minutes. Avec `--leger`, sans Whisper : c'est ce que le bilan conseille sous 6 Go de place ou avec 8 Go de mémoire ;
- **les options** du bilan, une par une, seulement celles qu'elle veut ;
- `--blender` (la 3D réaliste) et `--earshot` (l'oreille de l'IA pour le son, 2,5 Go), si la machine est confortable et que cela lui sert.

Ce que le bilan règle d'après la machine :

- **moins de 6 Go de place, ou 8 Go de mémoire** : installe avec `--leger` (sans Whisper), et dis à la personne que le texte des vidéos pourra passer par ElevenLabs (en ligne) ;
- **moins de 2 Go de place** : rien ne s'installe ; il faut d'abord en libérer ;
- **Mac à puce Intel, Windows, Linux** : Whisper tourne avec `faster-whisper` (plus lent que sur une puce Apple) ; c'est automatique ;
- **une carte NVIDIA** (Windows, Linux) : la séparation de la voix, le moteur Vision PC et « Parole fine » prennent leur version pour la carte, bien plus rapide et plus lourde à télécharger (sous Windows, Whisper aussi) ; l'encodage des vidéos s'en sert tout seul. Sans carte, tout tourne sur le processeur ;
- **Windows et Linux** : le recadrage qui suit les visages, le titre « derrière la personne », la recherche par ce qu'on voit, la lecture du texte à l'écran et la photo en relief passent par le moteur Vision PC (des modèles libres, à la place d'Apple Vision) : l'option `vision` du bilan, ou un clic dans Réglages (environ 400 Mo ; 2,2 Go avec une carte NVIDIA, qui le rend bien plus rapide). Sans lui, Dérush recadre au centre ; le reste marche pareil.
- **Windows et Linux, en option** : « Parole fine » (`alignement`, ou Réglages) recale chaque mot sur la voix après la transcription (on coupe au mot près) et, quand plusieurs personnes sont filmées ensemble, fait suivre au cadre celle qui parle. Environ 2,4 Go, 4,4 Go avec une carte NVIDIA (PyTorch pour la carte). Sans elle, les mots gardent les temps de la transcription (à 0,15 s près environ).
- **Windows et Linux, avec une carte NVIDIA, en option** : « Repérer dans les rushes » (Réglages) retrouve un passage par ce qu'on y voit et entend, cherche dans les notes d'une langue à l'autre, sépare les voix d'une interview et donne la profondeur d'un plan, sans rien envoyer en ligne (la commande `derush-medias` de l'IA). Environ 44 Go sur le disque. Ses moteurs tournent un par un : la plupart tiennent dans 8 Go de mémoire de la carte, le reclasseur en demande 20 (une carte de 24 Go pour tous). Ne l'installe que si la personne le veut. Sans lui, l'IA cherche par la transcription et les images analysées.

Passe ensuite à la partie 3.

## 2. Depuis les sources

### 2.1 Git et Node.js

Il faut `git` et `node` **20.12 ou plus** (prends la version 22 LTS si tu l'installes).

| Système | Si ça manque |
|---|---|
| macOS | Avec Homebrew : `brew install node git`. Sans Homebrew : l'installateur de https://nodejs.org ; pour Git, `xcode-select --install` ouvre une fenêtre que la personne doit valider. |
| Windows | `winget install -e --id OpenJS.NodeJS.LTS` puis `winget install -e --id Git.Git`. Ouvre ensuite un **nouveau** terminal (le PATH change). |
| Linux | Le paquet de la distribution s'il est assez récent (commande `sudo` : à montrer d'abord), sinon `nvm` (sans sudo) : https://github.com/nvm-sh/nvm. |

### 2.2 Le dépôt

Clone le dépôt dans le dossier personnel de la personne, dans un dossier `Derush` (sans accent, pour les outils qui n'aiment pas ça) :

```bash
git clone https://github.com/toyrek/derush.git ~/Derush
```

Sous Windows : `git clone https://github.com/toyrek/derush.git "$HOME\Derush"`.

- **Accès refusé ou dépôt introuvable** : le dépôt est ouvert à tous, cela ne devrait pas arriver. Vérifie l'adresse et la connexion à internet. Ne demande ni mot de passe ni jeton.
- **Le dossier existe déjà** : c'est une mise à jour. Va dedans et lance `node derush.mjs mettre-a-jour`, puis passe à l'étape 2.3.
- **Pas de Git possible** : la personne peut télécharger le dépôt en zip depuis GitHub. Dérush marchera, mais ne se mettra pas à jour tout seul : dis-le-lui.

### 2.3 L'installateur

Dans le dossier de Dérush :

```bash
node derush.mjs installer --bilan
```

Il se lit comme celui de l'application (1.4) : la machine, la **formule conseillée**, le bilan (✓ présent, ✗ manque et nécessaire, · facultatif), puis les options avec leur poids sur cette machine (1.5). Lance la formule conseillée, le plus souvent :

```bash
node derush.mjs installer
```

Options : `--leger` (sans Whisper), `--blender` (avec Blender, pour la 3D réaliste : propose-le si la personne fait de la 3D ou si la machine est confortable), `--earshot` (avec Earshot, l'oreille de l'IA pour le son : 2,5 Go ; propose-le si la machine est confortable et que la personne soigne ses bruitages). Compte 5 à 15 minutes selon la connexion ; Whisper pèse environ 2 Go.

## 3. Ce que fait la formule

La formule (`installer`) n'installe que ce qui manque. Ce qu'elle fait, et quoi faire si une ligne échoue :

| Étape | Ce que fait l'installateur | Si ça échoue |
|---|---|---|
| **FFmpeg** | Application téléchargée : les outils vidéo de Dérush (une archive du projet Jellyfin, vérifiée), rangés dans le dossier de Dérush ; sous Debian et Ubuntu, FFmpeg est venu avec le paquet. Sources : macOS, `brew install ffmpeg` ; Windows, `winget install -e --id Gyan.FFmpeg`. | Application : relance la formule (il faut Internet), ou ouvre Dérush, qui le propose. Sources : macOS sans Homebrew, propose d'installer Homebrew (https://brew.sh), ou un FFmpeg tout fait. Windows : après winget, il faut un nouveau terminal. Linux : `sudo apt install ffmpeg` (ou `dnf`, `pacman`) : montre la commande à la personne. |
| **uv** | Application téléchargée : il est livré avec elle. Sources : l'installateur officiel d'Astral (dans le dossier personnel, sans droits spéciaux). | Relance ; sinon https://docs.astral.sh/uv/. |
| **Python de Dérush** | Un environnement Python isolé, dans le dossier de Dérush (pour les compétences). | Vérifie que `uv` répond. |
| **Moteur de rendu** | Remotion et ses modules (npm), et un Chrome sans fenêtre pour dessiner les images. | Linux : il manque souvent des bibliothèques pour ce Chrome. Sur Debian ou Ubuntu : `sudo apt install -y libnss3 libatk-bridge2.0-0 libcups2 libgbm1 libasound2t64 libxkbcommon0 libxdamage1 libxrandr2 libpango-1.0-0` (`libasound2` sur les versions plus anciennes) : à montrer d'abord. |
| **Compétences Remotion** | Téléchargées depuis leur dépôt officiel (elles n'ont pas de licence de redistribution). | Pas grave : bouton « Ajouter Remotion » dans Connexions, plus tard. |
| **Real SFX** | Téléchargé depuis son dépôt officiel, à la version que Dérush a examinée (9 Mo). Il pose de vrais sons à l'image près. | Pas grave : Connexions › Real SFX › *Ajouter*, plus tard. |
| **Earshot** (option) | Un Python à part, torch en version processeur, puis ses deux modèles (2,5 Go en tout). S'il est déjà sur la machine, Dérush le reprend. | Long sur une petite connexion : laisse-le pour plus tard (Connexions › Earshot › *Ajouter*). Dérush marche sans lui. |
| **Whisper** | Le modèle qui écrit le texte des vidéos (1,7 Go ; 2,3 Go sous Windows avec une carte NVIDIA, qui le fait tourner bien plus vite). | Passe en `--leger` si la place ou la connexion manque. |
| **Blender** (option) | macOS : `brew install --cask blender`. Windows : winget. Linux : Flatpak, pour la personne seule. | Sinon https://www.blender.org/download/ ; Dérush marche sans lui. |
| **Raccourci** | Application téléchargée : son installateur l'a déjà posé (menu Démarrer, Applications, menu des applications) ; la formule n'en ajoute pas. Sources : macOS, `~/Applications/Dérush.app` (une vraie app Mac : icône dans le Dock, menus, fenêtre à elle) et un alias sur le Bureau ; Windows, Bureau et menu Démarrer ; Linux, menu des applications et Bureau. | Dis à la personne qu'elle peut toujours lancer `node derush.mjs --app` dans le dossier (sources). |

Sur **macOS**, au premier double-clic, le système peut dire qu'il ne peut pas vérifier le développeur : *Réglages Système → Confidentialité et sécurité → Ouvrir quand même* (une seule fois).

Sur **macOS**, Dérush n'a besoin d'aucun navigateur : il a sa propre fenêtre. Depuis les sources, sa partie native est déjà compilée dans le dépôt (`outils/coque-mac`, pour les Mac Apple Silicon et Intel) ; si ce fichier manque, `construire-app` la compile avec Swift (outils de développement Apple), et sinon l'app s'ouvre comme avant dans une fenêtre de Chrome. Une ancienne installation (avant la version 8) se transforme toute seule en app native à son premier lancement après la mise à jour.

Pour **enregistrer sa voix ou se filmer** dans Dérush, le système demande son accord pour le micro et la caméra à la première prise : la personne répond elle-même. Ne change jamais ces réglages de confidentialité à sa place.

Sur **Windows et Linux**, il n'y a pas besoin de Chrome, d'Edge ou de Brave, mais s'il y en a un, Dérush s'ouvre dans sa propre fenêtre (sinon dans le navigateur par défaut).

Pour donner Dérush à quelqu'un sans passer par GitHub (Mac, depuis les sources) : `node derush.mjs construire-app --dmg` fabrique une image disque (on l'ouvre, on glisse Dérush dans Applications), `--zip` un zip. Il faut quand même Node.js et FFmpeg sur la machine : l'app le dit clairement s'il en manque un.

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

Dans **Connexions**, les boutons **Installer** et **Me connecter** utilisent les services officiels. Laisse la personne se connecter elle-même. N’ouvre aucun lien d’affiliation à sa place. Pour une nouvelle inscription à ElevenLabs ou Treg, laisse-la choisir entre le lien affilié à YABAÏ, s’il est proposé, et le site officiel. Si elle a déjà un compte, indique **Brancher mon compte** pour ElevenLabs ou **Relier mes réseaux → Ouvrir Treg** pour Treg.

## 5. Vérifie

Relance le bilan (1.4 pour l'application, `node derush.mjs installer --bilan` depuis les sources) : tout ce qui est nécessaire doit être coché si la formule a été lancée.

Puis ouvre Dérush une fois, **comme la personne le ferait** : par son raccourci, pas comme un programme de ton terminal. Lancé par toi, Dérush hériterait des variables de ta session, et l'IA qu'il lancera plus tard aussi.

| Système | Ouvrir Dérush |
|---|---|
| Windows, application | `explorer.exe (Join-Path ([Environment]::GetFolderPath('Programs')) 'Dérush par IABAI.lnk')` |
| macOS, application | `open "/Applications/Dérush.app"` |
| Debian, Ubuntu, application | Demande à la personne de l'ouvrir depuis le menu des applications (« Dérush »). |
| Sources | Le raccourci « Dérush » du Bureau ; sur Mac, `open ~/Applications/Dérush.app`. À défaut, la personne lance `node derush.mjs --app` dans le dossier, depuis son propre terminal. |

La fenêtre de Dérush doit apparaître. À la toute première ouverture, l'application téléchargée peut proposer **Télécharger et ouvrir Dérush** (les outils vidéo, si la formule n'a pas été lancée), puis un tutoriel animé se lance : c'est normal. Si rien ne s'ouvre, regarde le journal : `~/Library/Logs/Dérush.log` (macOS), `%APPDATA%\Dérush\derush.log` (Windows), `~/.local/share/derush/derush.log` (Linux).

## 6. Dis-le à la personne

En quelques lignes :

1. Dérush est installé : où est son raccourci (menu Démarrer, Applications, menu des applications ; le Bureau, depuis les sources).
2. Ce qui a été réglé pour sa machine : la formule choisie, les options installées, celles qu'elle a laissées de côté et qu'elle retrouvera dans Réglages.
3. Pour essayer sans compte : **Essayer sans compte**, puis **Essayer « Japon en train »**.
4. Ouvre **Connexions** (la prise en haut à droite) : branche ton IA, puis ElevenLabs si tu veux le son, « Relier mes réseaux » (Treg) si tu veux publier, et allume « Bibliothèque de sons » si tu veux de vrais bruitages libres de droits.
5. Dépose une vidéo et écris ce que tu veux.

Ajoute ce qui n'a pas pu être installé, et la commande exacte que la personne doit lancer elle-même s'il y en a une.

## Plus tard

- **Mettre à jour** : Dérush prévient tout seul quand une nouvelle version sort (une petite fenêtre). À la main : Connexions → Version → *Vérifier*. L'application téléchargée propose alors le fichier fait pour la machine : la personne quitte Dérush et l'installe par-dessus (ses projets et ses réglages restent). Depuis les sources : le bouton *Mettre à jour*, ou `node derush.mjs mettre-a-jour` dans le dossier.
- **Ajouter un moteur** : `node derush.mjs installer whisper` (ou `voix`, `vision`, `alignement`, `reperer`, `blender`, `remotion`, `rendu`, `outils`, `real-sfx`, `earshot`) ; avec l'application téléchargée, la même commande par la forme que donne son bilan (1.4), ou un clic dans Réglages.
- **Désinstaller** : l'application téléchargée, par **Applications installées** (Windows), la corbeille (Mac) ou `sudo apt remove derush` (Debian, Ubuntu : à montrer d'abord) ; les sources, en supprimant le dossier `Derush` et le raccourci. Dans les deux cas, le dossier des moteurs (macOS `~/Library/Application Support/Dérush`, Windows `%APPDATA%\Dérush`, Linux `~/.local/share/derush`) reste : il peut contenir des clés, vérifie avec la personne avant de le retirer. Les projets (`Movies/Dérush`, `Vidéos\Dérush`) restent : c'est à la personne de décider.
