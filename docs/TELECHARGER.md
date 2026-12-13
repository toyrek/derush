# Télécharger et ouvrir Dérush

Dérush restera gratuit et open source. Commence avec la démo incluse, sans compte ni carte bancaire. Tu n’as besoin de Git que pour [installer depuis le code source](../INSTALLER.md).

## Choisis le bon fichier

| Ordinateur | Fichier de la dernière version | Premier lancement |
| --- | --- | --- |
| Windows 10 ou 11, processeur Intel ou AMD 64 bits | [Télécharger le .exe x64](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-x64.exe) | Ouvre le fichier et clique sur **Installer**. Un raccourci apparaît dans **Démarrer**. Le raccourci sur le Bureau est facultatif. |
| Windows 11 sur ARM, dont les PC Snapdragon | [Télécharger le .exe ARM64](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-arm64.exe) | FFmpeg et uv sont natifs. Pour le rendu, Dérush utilise Node x64 avec [l’émulation intégrée à Windows 11](https://learn.microsoft.com/fr-fr/windows/arm/apps-on-arm-x86-emulation). |
| Mac sous macOS 13 ou plus récent | [Télécharger le .dmg universel](https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg) | Ouvre le disque, glisse **Dérush** dans **Applications**, éjecte le disque, puis ouvre l’app depuis **Applications**. |
| Debian ou Ubuntu récents, Intel ou AMD 64 bits | [Télécharger le .deb AMD64](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb) | Ouvre le paquet avec le gestionnaire de logiciels. Valide les dépendances, puis ouvre **Dérush** dans le menu des applications. |
| Debian ou Ubuntu récents sur ARM 64 bits | [Télécharger le .deb ARM64](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb) | Même installation que pour le .deb AMD64. |

Sur Windows, regarde **Paramètres → Système → Informations système → Type du système**. Sur Debian ou Ubuntu, la commande `dpkg --print-architecture` indique `amd64` ou `arm64`. Sur Mac, les puces Apple et Intel utilisent le même téléchargement.

Prévois au moins 8 Go de mémoire et 2 Go de place libre pour une installation légère, en plus de la place pour tes vidéos. La transcription, les modèles locaux et d’autres outils peuvent demander beaucoup plus de place. Sur Windows et Linux, l’interface utilise une fenêtre de navigateur. Sur Mac, Dérush a sa propre fenêtre.

## Si le système affiche un avertissement

Ces premiers installateurs Windows sont sans signature d’éditeur. L’app Mac est signée localement, sans certificat Developer ID ni notarisation Apple. [Windows SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) ou [macOS](https://support.apple.com/fr-fr/102445) peuvent donc avertir ou bloquer l’ouverture.

Télécharge uniquement depuis le [dépôt officiel](https://github.com/toyrek/derush/releases/latest). Sur la page de la version, retrouve le fichier **SHA256SUMS.txt**. Si tu veux vérifier que ton fichier est identique à celui publié, ouvre un terminal dans le dossier du téléchargement et remplace le nom d’exemple par celui de ton fichier.

| Système | Commande de vérification |
| --- | --- |
| Windows, PowerShell | `Get-FileHash -Algorithm SHA256 -LiteralPath .\Derush-Windows-x64.exe` |
| macOS | `shasum -a 256 Derush-macOS.dmg` |
| Linux | `sha256sum Derush-Linux-amd64.deb` |

Compare les 64 caractères de l’empreinte avec la ligne du même nom. L’empreinte vérifie le contenu du fichier. Elle ne certifie pas l’identité de l’éditeur. Si elle diffère, n’ouvre pas le fichier. En cas de blocage, laisse les protections actives et utilise le [guide d’installation depuis les sources](../INSTALLER.md) ou demande de l’aide à l’administrateur de ton ordinateur.

## Au premier démarrage

1. Si les outils vidéo manquent, clique sur **Télécharger et ouvrir Dérush**. Dérush télécharge FFmpeg et FFprobe depuis le projet Jellyfin et vérifie l’archive avant installation. Sur Debian et Ubuntu, le gestionnaire de logiciels installe FFmpeg avec le paquet.
2. Choisis **Essayer sans compte**, puis **Essayer « Japon en train »** dans la bibliothèque. [Suis les étapes en images](PREMIER-MONTAGE.md).
3. **Exporter** crée un MP4 sur ton ordinateur. Si nécessaire, le moteur de rendu se télécharge à cette étape. Les composants externes gardent leurs [propres licences](../NOTICES.md).
4. Pour déléguer un montage, ouvre **Connexions**. Installe l’assistant de ton choix, puis connecte-toi sur la page du fournisseur. Les offres et crédits de ces services sont indépendants de Dérush.

<p align="center"><img src="images/capture-premier-lancement.jpg" alt="Dérush annonce le poids et l’origine des outils vidéo avant le téléchargement" width="640"></p>

## Choisir tes services

Dans **Menu → Mise en route**, tu peux revenir sur tes choix. L’inscription et la connexion sont distinctes.

- **Montage avec ton IA** propose ChatGPT, Claude et Gemini. Si tu n’as pas de compte, déplie **Pas encore de compte IA ?** pour consulter les offres des services.
- **Son et voix avec ElevenLabs** propose **Brancher mon compte** pour ouvrir l’autorisation officielle. Si tu veux t’inscrire, **Créer un compte via YABAÏ** est un lien affilié. Sur un abonnement payant, YABAÏ peut recevoir une commission qui aide l’association et finance les projets des jeunes. Tu peux aussi choisir **Continuer sans affiliation**. Après l’inscription, reviens dans Dérush pour brancher ton compte.
- **Réseaux avec Treg** permet de créer un compte sur le site officiel ou de relier tes réseaux. Dérush ne publie rien sans ton accord.

![Les trois services proposés dès la mise en route et le bouton Essayer sans compte](images/capture-mise-en-route.jpg)

## Tes fichiers

| Par défaut | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Projets | `Vidéos\Dérush` | `~/Movies/Dérush` | `~/Videos/Dérush` |
| Moteurs, clés et réglages | `%APPDATA%\Dérush` | `~/Library/Application Support/Dérush` | `~/.local/share/derush` |
| Programme téléchargé | `%LOCALAPPDATA%\Programs\Derush` | `/Applications/Dérush.app` | `/opt/derush` |

Les emplacements peuvent varier selon tes réglages. Dans **Mes projets**, ouvre **Où sont mes projets ?** pour voir la bibliothèque active. Dérush lit les fichiers importés à leur emplacement d’origine. Conserve une sauvegarde de tes projets **et** de tes rushes.

Le montage manuel et les fichiers de projet restent sur ton ordinateur. Les vérifications de version et les téléchargements utilisent Internet. Les IA, la voix à distance, le partage et les autres services peuvent transmettre des données selon ce que tu leur confies. Ne colle jamais de clé dans un projet, une conversation ou un ticket public. Une exportation ne déclenche aucune publication.

## Mettre à jour ou retirer Dérush

**Mise à jour.** Ouvre **Connexions → Version → Vérifier**. Si une nouvelle version est proposée, télécharge-la, attends la fin des rendus, quitte Dérush et réinstalle par-dessus. Sur Mac, remplace l’app dans **Applications**. Si tu utilises un clone Git, garde le [parcours de mise à jour du dépôt](../README.md#mettre-à-jour).

**Désinstallation.** Utilise **Applications installées** dans Windows ou le gestionnaire de logiciels sous Linux. Sur Mac, mets l’app à la corbeille. Les projets et les réglages sont séparés du programme. Le dossier des réglages peut contenir des clés et des moteurs volumineux. Vérifie son contenu avant de le retirer.

Si le problème persiste, ouvre **Signaler un bug** dans Dérush pour relire le diagnostic avant de l’envoyer. Tu peux aussi [contacter l’équipe](https://www.yabai.fr).
