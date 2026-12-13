<p align="center"><img src="docs/images/banniere.jpg" alt="Dérush par IABAI. Tes rushes. Ton IA. Ton montage." width="100%"></p>

# Dérush par IABAI

**Monte tes vidéos sur ton ordinateur, seul ou avec ton IA.** Dépose tes rushes et décris le film que tu veux. Tu peux reprendre les coupes, ajuster la musique, ajouter une voix et relire les sous-titres avant l’export.

Imaginé par les jeunes de [YABAÏ](https://www.yabai.fr), **Dérush restera gratuit et open source**. Tu peux essayer le montage sans compte. Les IA et services que tu choisis peuvent être payants.

## Télécharger Dérush

Choisis ton ordinateur. Le lien télécharge le fichier directement, sans compte GitHub, sans Git et sans commande à copier.

| Ton ordinateur | Téléchargement | Ensuite |
| --- | --- | --- |
| Windows 10 ou 11 | [Intel ou AMD · .exe](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-x64.exe) · [ARM64 · .exe](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-arm64.exe) | Ouvre le fichier et clique sur **Installer**. |
| Mac | [Apple Silicon et Intel · .dmg](https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg) | Glisse **Dérush** dans **Applications**. |
| Debian ou Ubuntu | [AMD64 · .deb](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb) · [ARM64 · .deb](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb) | Ouvre le paquet avec le gestionnaire de logiciels. |

> Les fichiers Windows n’ont pas de signature d’éditeur. L’app Mac porte une signature locale et n’est pas notariée par Apple. Ton système peut afficher un avertissement ou bloquer l’ouverture. [Choisir le bon fichier, vérifier le téléchargement et résoudre un blocage](docs/TELECHARGER.md).

**Version 14.1.0** · [Nouveautés](docs/NOUVEAUTES.md) · [Fichiers et empreintes](https://github.com/toyrek/derush/releases/latest) · [Mettre à jour](#mettre-à-jour) · [Signaler un problème](https://github.com/toyrek/derush/issues)

[![Aperçu animé du trailer de lancement de Dérush](.github/medias/trailer-derush-apercu.gif)](.github/medias/trailer-derush.mp4?raw=true)

**[Télécharger le trailer avec le son](.github/medias/trailer-derush.mp4?raw=true)** · [Voir le montage « Japon en train » en MP4 1080p](https://github.com/toyrek/derush/releases/download/v14.1.0/Derush-Japon-en-train.mp4)

## Essaie un film de 16 secondes

Au premier démarrage, prépare les outils vidéo si Dérush le propose. Choisis **Essayer sans compte**, puis **Essayer « Japon en train »**. Si tu as déjà des projets, retrouve l’exemple dans **Menu** sur l’écran **Mes projets**.

[![Le projet Japon en train dans Dérush avec cinq plans, une piste musicale et une piste de bruitages](docs/images/capture-montage.jpg)](docs/PREMIER-MONTAGE.md)

1. Appuie sur **Espace** pour lire le film. Déplace la tête de lecture jusqu’au passage du train.
2. Essaie une coupe ou ajuste le volume des bruitages. Tu travailles sur ta propre copie.
3. Clique sur **Exporter** pour créer ton MP4. Le premier export peut télécharger le moteur de rendu. Rien ne sera publié.

[Découvrir chaque écran en images](docs/PREMIER-MONTAGE.md) · [Ouvrir le manuel](docs/MANUEL.md) · [Retrouver les sources des animations et des sons](modeles/demo-japon/sources)

## Monter avec ton IA

Dans **Connexions**, choisis **Codex avec ChatGPT**, **Claude Code** ou **Gemini avec Antigravity**. Un seul compte compatible suffit. Voici une demande à essayer avec tes propres images.

> Prépare un format vertical de 30 secondes. Commence par la réaction la plus forte. Garde les échanges spontanés, coupe les silences inutiles et baisse la musique quand quelqu’un parle. Propose deux débuts dans des vidéos séparées et laisse-moi choisir.

| Tu veux… | Dans Dérush |
| --- | --- |
| Repérer les paroles, les réactions et les plans de coupe | **Médias → Dérusher → Planche** pour comparer les passages. |
| Enregistrer une voix à distance | **Studio voix** pour préparer les phrases et envoyer un lien à la personne qui les lit. |
| Travailler depuis ton téléphone ou un agent IA | **Téléphone** pour le suivi ou **Connexions** pour le pilotage par MCP et les dossiers autorisés. |
| Vérifier le rythme avant de publier | **Impact** pour écouter, comparer les versions et préparer tes corrections. |

[Montage automatisé et MCP](docs/MONTAGE-AUTOMATISE.md) · [Compétences du monteur](docs/COMPETENCES-2026-12-12.md) · [Confidentialité et emplacements](docs/TELECHARGER.md#tes-fichiers)

## Soutenir les jeunes de YABAÏ

Les commissions aident l’association à fonctionner et à financer les projets des jeunes. Tu peux utiliser Dérush sans passer par un lien affilié. Dès la **Mise en route**, tu peux créer un compte ou cliquer sur **Brancher mon compte** si tu en as déjà un. Retrouve ces choix dans **Connexions** et **Créer**.

**Publicité · Lien affilié.** YABAÏ est une affiliée indépendante d’ElevenLabs. Si tu souscris un abonnement payant via son lien, YABAÏ peut recevoir une commission.

[Créer un compte ElevenLabs via YABAÏ](https://try.elevenlabs.io/ztg1rb45sny8) · [Accéder à ElevenLabs sans affiliation](https://elevenlabs.io/fr) · [Soutenir directement l’association sur HelloAsso](https://www.helloasso.com/associations/yabai)

## Mettre à jour

- **Application téléchargée** — ouvre **Connexions → Version → Vérifier**. Si une version est disponible, télécharge le fichier proposé, quitte Dérush et installe-le. Tes projets restent à leur place.
- **Installation avec Git** — clique sur **Mettre à jour** ou lance `node derush.mjs mettre-a-jour` dans le dossier du dépôt.

<details>
<summary><b>Installer depuis les sources avec ton IA</b></summary>

Ce message est aussi disponible [en texte brut](docs/message-d-installation.txt). Pour le faire toi-même, suis le [guide d’installation](INSTALLER.md).

```text
Installe Dérush par IABAI sur cet ordinateur depuis son code source.
Le dépôt officiel est https://github.com/toyrek/derush

1. Vérifie si Dérush est déjà installé. Si une application téléchargée est présente,
   évite un doublon et montre-moi son option de mise à jour dans Connexions.
2. Pour une installation depuis le code, vérifie Git et Node.js 20.12 ou plus.
   Installe seulement ce qui manque avec le gestionnaire de paquets du système.
3. Clone le dépôt dans un dossier Derush de mon dossier personnel. Si c’est déjà
   un clone de ce dépôt, préserve mes fichiers et lance node derush.mjs mettre-a-jour.
4. Lis INSTALLER.md et suis-le dans l’ordre. Commence par node derush.mjs installer --bilan.
   Montre-moi les options et la place nécessaire avant les téléchargements facultatifs.
5. Ouvre Dérush et dis-moi où essayer « Japon en train » et où connecter mon IA.

Montre-moi toute commande qui demande les droits administrateur et attends mon accord.
Ne me demande ni clé ni mot de passe dans le chat. Ne modifie pas le code de Dérush.
```

</details>

## Code et licence

Le code est sous [GNU GPL v3](LICENSE). Si tu redistribues une version modifiée, tu dois notamment conserver la licence et donner accès au code source correspondant. Les noms et les logos de Dérush, IABAI et YABAÏ restent ceux de l’association.

[La licence expliquée en français](LICENCE.md) · [Composants et licences tierces](NOTICES.md) · [Contribuer](AGENTS.md) · [Intégrer les téléchargements à un site](docs/DISTRIBUTION.md)
