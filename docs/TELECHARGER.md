# Télécharger et ouvrir Dérush

Dérush restera gratuit et open source. Commence avec la démo incluse, sans compte ni carte bancaire. Tu n’as besoin de Git que pour [installer depuis le code source](../INSTALLER.md).

## Un fichier par système

Tu n’as pas à connaître ton processeur. Prends le fichier de ton système : il reconnaît ta machine tout seul.

| Ordinateur | Fichier de la dernière version | Premier lancement |
| --- | --- | --- |
| Windows 10 ou 11 | [Télécharger Dérush pour Windows · .exe](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows.exe) | Ouvre le fichier et clique sur **Installer**. Il reconnaît ton PC (Intel, AMD ou ARM) et pose ce qui lui va. Un raccourci apparaît dans **Démarrer**. Le raccourci sur le Bureau est facultatif. |
| Mac sous macOS 13 ou plus récent | [Télécharger Dérush pour Mac · .dmg](https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg) | Ouvre le disque, glisse **Dérush** dans **Applications**, éjecte le disque, puis ouvre l’app depuis **Applications**. La première fois, macOS te demande de l’autoriser : [suis ces étapes](#première-ouverture-sur-mac). La même app sert aux puces Apple et Intel. |
| Debian ou Ubuntu récents | [Télécharger le script d’installation · .sh](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh) | Dans un terminal, lance la commande ci-dessous. Le script choisit le paquet de ton processeur, vérifie son empreinte, puis demande à `apt` de l’installer. Ouvre ensuite **Dérush** dans le menu des applications. |

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh | sh
```

Le mot de passe est demandé par `sudo`, au moment d’installer. Pour lire le script avant, télécharge-le, puis lance `sh Derush-Linux.sh` ; avec `--telecharger`, il reçoit et vérifie le paquet sans l’installer. Tu préfères le paquet lui-même ? [.deb pour Intel ou AMD](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb) · [.deb pour ARM 64 bits](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb) (`dpkg --print-architecture` indique `amd64` ou `arm64`).

Sur un PC ARM (Snapdragon), il faut Windows 11. FFmpeg et uv y sont natifs ; pour le rendu, Dérush utilise Node x64 avec [l’émulation intégrée à Windows 11](https://learn.microsoft.com/fr-fr/windows/arm/apps-on-arm-x86-emulation).

Prévois au moins 8 Go de mémoire et 2 Go de place libre pour une installation légère, en plus de la place pour tes vidéos. La transcription, les modèles locaux et d’autres outils peuvent demander beaucoup plus de place. Sur Windows et Linux, l’interface utilise une fenêtre de navigateur. Sur Mac, Dérush a sa propre fenêtre.

## Première ouverture sur Mac

Dérush n’est pas encore notarisé par Apple. Quand tu reçois l’app par ton navigateur, macOS refuse donc sa première ouverture : **« Élément “Dérush” non ouvert »**, « Apple n’a pas pu confirmer que “Dérush” ne contenait pas de logiciel malveillant ». L’app n’est pas abîmée, et tu n’as rien fait de travers. Ne clique pas sur **Placer dans la corbeille**. Tu as deux façons d’ouvrir Dérush.

**Autoriser Dérush dans les réglages du Mac**, une fois par version :

1. Dans l’alerte, clique sur **Terminé** (ou **Annuler**).
2. Ouvre le menu Pomme, puis **Réglages Système** et **Confidentialité et sécurité**.
3. Descends jusqu’à **Sécurité**. Une ligne dit que « Dérush » a été bloqué : clique sur **Ouvrir quand même**.
4. macOS redemande confirmation : clique sur **Ouvrir quand même** (ou **Ouvrir**), puis donne ton mot de passe ou ton empreinte s’il te le demande.

Dérush s’ouvre. Les fois suivantes, un double-clic suffit. Si le bouton **Ouvrir quand même** n’apparaît pas, essaie d’abord d’ouvrir Dérush, puis reviens dans les réglages. C’est le parcours [décrit par Apple](https://support.apple.com/fr-fr/102445). Le même rappel est dans l’image disque, à côté de l’app : **Première ouverture**.

**Ou installer par une commande, sans cette alerte.** Ouvre l’app **Terminal** (Applications → Utilitaires), colle cette ligne, puis appuie sur Entrée :

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.sh | sh
```

La commande reçoit la même image disque, compare son empreinte à celle de la version publiée, pose Dérush dans **Applications** et l’ouvre. Elle ne demande aucun mot de passe et ne change aucun réglage de ton Mac. macOS ne pose pas sa question, parce que c’est le navigateur qui marque un fichier comme « téléchargé d’internet ». La commande vérifie le fichier, pas l’éditeur. Pour lire le script avant, [télécharge-le](https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.sh), puis lance `sh Derush-macOS.sh` ; avec `--telecharger`, il reçoit et vérifie l’image sans rien installer.

## Ou laisse ton IA l’installer

Tu utilises Claude Code, Codex ou Gemini ? Colle-lui [ce message](message-d-installation.txt). Elle regarde ta machine, prend le bon fichier, vérifie son empreinte, installe Dérush, puis te propose les moteurs qui vont à ton ordinateur (ta mémoire, ta place libre, ta carte graphique), avec leur poids. Elle suit [le guide écrit pour elle](../INSTALLER.md) et te montre toute commande qui demande ton mot de passe.

## Si le système affiche un avertissement

Ces premiers installateurs Windows sont sans signature d’éditeur. L’app Mac est signée localement, sans certificat Developer ID ni notarisation Apple. [Windows SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) ou [macOS](https://support.apple.com/fr-fr/102445) peuvent donc avertir ou bloquer l’ouverture. Sur Mac, suis [Première ouverture sur Mac](#première-ouverture-sur-mac).

Télécharge uniquement depuis le [dépôt officiel](https://github.com/toyrek/derush/releases/latest). Sur la page de la version, retrouve le fichier **SHA256SUMS.txt**. Si tu veux vérifier que ton fichier est identique à celui publié, ouvre un terminal dans le dossier du téléchargement et remplace le nom d’exemple par celui de ton fichier.

| Système | Commande de vérification |
| --- | --- |
| Windows, PowerShell | `Get-FileHash -Algorithm SHA256 -LiteralPath .\Derush-Windows.exe` |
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
- **Effets spéciaux avec Higgsfield** permet de préparer une retouche sans compte. Clique sur **Ouvrir** pour choisir ton compte ou ta clé API. La génération est payante. Pour une première inscription, **Créer un compte via YABAÏ** ouvre un lien affilié. YABAÏ peut recevoir une commission sur les abonnements éligibles, hors dépenses API et packs de crédits. Tu peux aussi **Continuer sans affiliation**. [Voir les accès et les données envoyées pour le devis](HIGGSFIELD.md).
- **Réseaux avec Treg** permet de relier tes réseaux. Si tu as déjà un compte, choisis **Relier mes réseaux → Ouvrir Treg**. Pour une inscription, **Créer un compte via YABAÏ** ouvre le lien affilié. Dub enregistre les clics sur ce lien. YABAÏ peut toucher une commission sur les recharges éligibles de ta première équipe pendant les six mois suivant le premier paiement, selon les [conditions de Treg](https://treg.to/terms#affiliate-program). **Continuer sans affiliation** ouvre directement Treg. Dérush ne publie rien sans ton accord.

![Mise en route de Dérush avec les accès affiliés et directs à ElevenLabs, Higgsfield et Treg et le bouton Essayer sans compte](images/capture-mise-en-route.jpg)

## Tes fichiers

| Par défaut | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Projets | `Vidéos\Dérush` | `~/Movies/Dérush` | `~/Videos/Dérush` |
| Moteurs, clés et réglages | `%APPDATA%\Dérush` | `~/Library/Application Support/Dérush` | `~/.local/share/derush` |
| Programme téléchargé | `%LOCALAPPDATA%\Programs\Derush` | `/Applications/Dérush.app` | `/opt/derush` |

Les emplacements peuvent varier selon tes réglages. Dans **Mes projets**, ouvre **Où sont mes projets ?** pour voir la bibliothèque active. Dérush lit les fichiers importés à leur emplacement d’origine. Conserve une sauvegarde de tes projets **et** de tes rushes.

Le montage manuel et les fichiers de projet restent sur ton ordinateur. Les vérifications de version et les téléchargements utilisent Internet. Les IA, la voix à distance, le partage et les autres services peuvent transmettre des données selon ce que tu leur confies. Ne colle jamais de clé dans un projet, une conversation ou un ticket public. Une exportation ne déclenche aucune publication.

## Mettre à jour ou retirer Dérush

**Mise à jour.** Ouvre **Connexions → Version → Vérifier**. Si une nouvelle version est proposée, télécharge-la, attends la fin des rendus, quitte Dérush et réinstalle par-dessus. Dérush propose le fichier de ta machine. Sur Mac, remplace l’app dans **Applications** : macOS redemande alors l’autorisation de la [première ouverture](#première-ouverture-sur-mac) pour la nouvelle version. Tu peux aussi quitter Dérush et relancer la commande du Terminal, qui remplace l’app sans cette alerte. Si tu utilises un clone Git, garde le [parcours de mise à jour du dépôt](../README.md#mettre-à-jour).

**Désinstallation.** Utilise **Applications installées** dans Windows ou le gestionnaire de logiciels sous Linux. Sur Mac, mets l’app à la corbeille. Les projets et les réglages sont séparés du programme. Le dossier des réglages peut contenir des clés et des moteurs volumineux. Vérifie son contenu avant de le retirer.

Si le problème persiste, ouvre **Signaler un bug** dans Dérush pour relire le diagnostic avant de l’envoyer. Tu peux aussi [contacter l’équipe](https://www.yabai.fr).
