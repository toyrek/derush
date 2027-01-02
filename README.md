<p align="center"><img src="docs/images/banniere.jpg" alt="Dérush par IABAI. Tes rushes. Ton IA. Ton montage." width="100%"></p>

> **English** · Dérush is a free, open-source desktop video editor. Drop your footage, describe the film you want, and your own AI (Claude, ChatGPT or Gemini) proposes the edit. You stay in control of every cut, the music, the voice-over and the captions before export. Windows, macOS and Linux (Debian, Ubuntu). Created by the young people of YABAÏ, a French nonprofit. Dérush is free; the AI and services you choose may be paid.
>
> [Download](https://github.com/toyrek/derush/releases/latest) · [Website (in French)](https://www.yabai.fr/labo-ia/derush)

# Dérush par IABAI

[Démo avec et sans effets · Before & after (12 s)](https://www.yabai.fr/labo-ia/derush#traversee) · [Choisir le fichier pour ton ordinateur](#télécharger-dérush)

**Monte tes vidéos sur ton ordinateur, seul ou avec ton IA.** Dépose tes rushes et décris le film que tu veux. Tu peux reprendre les coupes, ajuster la musique, ajouter une voix et relire les sous-titres avant l’export.

Imaginé par les jeunes de [YABAÏ](https://www.yabai.fr), **Dérush restera gratuit et open source**. Tu peux essayer le montage sans compte. Les IA et services que tu choisis peuvent être payants.

⭐ Dérush te fait gagner du temps ? Mets une étoile à ce dépôt : c’est ce qui aide d’autres créateurs à le trouver. · If Dérush saves you time, star this repo: it helps other creators find it.

## Télécharger Dérush

Un fichier par système : il reconnaît ta machine tout seul. Le lien télécharge le fichier directement, sans compte GitHub et sans Git.

| Ton ordinateur | Téléchargement | Ensuite |
| --- | --- | --- |
| Windows 10 ou 11 | [Dérush pour Windows · .exe](https://github.com/toyrek/derush/releases/latest/download/Derush-Windows.exe) | Ouvre le fichier et clique sur **Installer**. Il reconnaît ton PC : Intel, AMD ou ARM. |
| Mac | [Dérush pour Mac · .dmg](https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg) | Glisse **Dérush** dans **Applications**. La première fois, macOS te demande de [l’autoriser](docs/TELECHARGER.md#première-ouverture-sur-mac). Puces Apple et Intel. |
| Debian ou Ubuntu | [Script d’installation · .sh](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh) | Lance la commande ci-dessous dans un terminal : le script choisit le paquet de ton processeur. |

```bash
curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-Linux.sh | sh
```

Les paquets Debian eux-mêmes : [AMD64 · .deb](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb) · [ARM64 · .deb](https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb).

**Tu as une IA sur ton ordinateur ?** Claude Code, Codex ou Gemini peut tout faire : [colle-lui ce message](#installer-avec-ton-ia). Elle prend le bon fichier et règle Dérush pour ta machine.

> Les fichiers Windows n’ont pas de signature d’éditeur. L’app Mac porte une signature locale et n’est pas encore notarisée par Apple. Ton système peut afficher un avertissement ou bloquer l’ouverture. [Vérifier le téléchargement et résoudre un blocage](docs/TELECHARGER.md).
>
> **Sur Mac, macOS affiche « Élément “Dérush” non ouvert » ?** Clique sur **Terminé**, puis ouvre **Réglages Système → Confidentialité et sécurité** et clique sur **Ouvrir quand même** : [les étapes](docs/TELECHARGER.md#première-ouverture-sur-mac). Ou installe Dérush sans cette alerte, par une commande à coller dans le Terminal :
>
> ```bash
> curl -fsSL https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.sh | sh
> ```

**Version 16.7.0** · [Effets spéciaux avec Higgsfield](docs/HIGGSFIELD.md) · [Tester et programmer des Reels sur Instagram](docs/REELS-ESSAI.md) · [Donner une routine à ton agent IA](docs/CONNECTEUR.md#les-routines) · [Animer une mascotte en 3D](docs/MANUEL.md#demander-une-animation) · [Choisir où enregistrer sa vidéo](docs/MANUEL.md#exporter-et-choisir-où-ranger-ta-vidéo) · [Vidéo longue pour YouTube](docs/VIDEO-LONGUE.md) · [Nouveautés](docs/NOUVEAUTES.md) · [Dernière version publiée](https://github.com/toyrek/derush/releases/latest) · [Mettre à jour](#mettre-à-jour) · [Signaler un problème](https://github.com/toyrek/derush/issues)

[![Aperçu animé du trailer de lancement de Dérush](.github/medias/trailer-derush-apercu.gif)](.github/medias/trailer-derush.mp4?raw=true)

**[Télécharger le trailer avec le son](.github/medias/trailer-derush.mp4?raw=true)** · [Voir le montage « Japon en train » en MP4 1080p](https://github.com/toyrek/derush/releases/latest/download/Derush-Japon-en-train.mp4)

## Essaie un film de 16 secondes

Au premier démarrage, prépare les outils vidéo si Dérush le propose. Choisis **Essayer sans compte**, puis **Essayer « Japon en train »**. Si tu as déjà des projets, retrouve l’exemple dans **Menu** sur l’écran **Mes projets**.

[![Le projet Japon en train dans Dérush avec cinq plans, une piste musicale et une piste de bruitages](docs/images/capture-montage.jpg)](docs/PREMIER-MONTAGE.md)

1. Appuie sur **Espace** pour lire le film. Déplace la tête de lecture jusqu’au passage du train.
2. Essaie une coupe ou ajuste le volume des bruitages. Tu travailles sur ta propre copie.
3. Clique sur **Exporter** pour créer ton MP4. Le premier export peut télécharger le moteur de rendu. Rien ne sera publié.

[Découvrir chaque écran en images](docs/PREMIER-MONTAGE.md) · [Ouvrir le manuel](docs/MANUEL.md) · [Retrouver les sources des animations et des sons](modeles/demo-japon/sources)

## Composer un film animé

Ouvre **Outils → Réalisation → Studio mouvement**. Anime une scène 3D, un titre ou un graphique, écoute la musique puis revois les temps forts. Tu peux poser les plans sur une nouvelle vidéo ou superposer un calque sur une copie de ton montage.

[Essayer le Studio mouvement](docs/STUDIO-MOUVEMENT.md) · [Retrouver les références étudiées](docs/SOURCES-MOUVEMENT.md)

Dans **Outils → Réalisation → Dessin animé**, dessine image par image ou essaie deux poses de lanterne. Vérifie les intervalles, règle le bruitage et reprends le plan dans OpenToonz. [Essayer le banc de dessin](docs/DESSIN-ANIME.md) · [Voir les vingt projets étudiés](docs/SOURCES-ANIME.md)

Dans **Styles → Animations illustrées**, demande une mascotte en 3D ou un objet filmé comme en studio, avec ses bruitages. [Voir ce que Dérush garde de vingt autres outils](docs/SOURCES-OUTILS.md)

## Monter avec ton IA

Dans **Connexions**, choisis **Codex avec ChatGPT**, **Claude Code** ou **Gemini avec Antigravity**. Un seul compte compatible suffit. Voici une demande à essayer avec tes propres images.

> Prépare un format vertical de 30 secondes. Commence par la réaction la plus forte. Garde les échanges spontanés, coupe les silences inutiles et baisse la musique quand quelqu’un parle. Propose deux débuts dans des vidéos séparées et laisse-moi choisir.

| Tu veux… | Dans Dérush |
| --- | --- |
| Repérer les paroles, les réactions et les plans de coupe | **Médias → Dérusher → Planche** pour comparer les passages. |
| Garder le sujet et [changer le décor](docs/ESSAI-VFX-CANAPE.md) | **VFX → Conseils** compare le calcul local et les modèles Higgsfield. Dans **Budget**, limite chaque plan et le projet. |
| Enregistrer une voix à distance | **Studio voix** pour préparer les phrases et envoyer un lien à la personne qui les lit. |
| Travailler depuis ton téléphone ou un agent IA | **Téléphone** pour le suivi ou **Connexions** pour le pilotage par MCP et les dossiers autorisés. |
| Confier une vidéo régulière à ton agent IA | **Connexions → Routines** : ton agent prépare et lance la vidéo du jour, et Dérush retient les rushes déjà utilisés. |
| Vérifier le rythme avant de publier | **Impact** pour écouter, comparer les versions et préparer tes corrections. |

[Montage automatisé et MCP](docs/MONTAGE-AUTOMATISE.md) · [Brancher une IA ou un agent](docs/CONNECTEUR.md) · [Compétences du monteur](docs/COMPETENCES-2026-12-12.md) · [Confidentialité et emplacements](docs/TELECHARGER.md#tes-fichiers)

## Soutenir les jeunes de YABAÏ

Les commissions aident l’association à fonctionner et à financer les projets des jeunes. Tu peux utiliser Dérush sans passer par un lien affilié. Les deux choix figurent dans **Mise en route** et **Connexions**. Si tu as déjà un compte, choisis **Brancher mon compte** pour ElevenLabs, **Ouvrir** pour Higgsfield ou **Relier mes réseaux → Ouvrir Treg** pour Treg.

**Publicité · Lien affilié.** YABAÏ est une affiliée indépendante d’ElevenLabs. Si tu souscris un abonnement payant via son lien, YABAÏ peut recevoir une commission.

[Créer un compte ElevenLabs via YABAÏ](https://try.elevenlabs.io/ztg1rb45sny8) · [Accéder à ElevenLabs sans affiliation](https://elevenlabs.io/fr)

**Publicité · Lien affilié Higgsfield.** Si tu crées ton premier compte et souscris un abonnement éligible, YABAÏ peut recevoir une commission. Les dépenses API et les packs de crédits sont exclus. [Conditions de Higgsfield](https://higgsfield.ai/affiliate/terms-of-use-agreement).

[Créer un compte Higgsfield via YABAÏ](https://higgsfield.ai?fpr=tarik-bcf3cc) · [Accéder à Higgsfield sans affiliation](https://higgsfield.ai/)

**Publicité · Lien affilié Treg.** Dub enregistre les clics sur le lien de YABAÏ. Pour un nouveau client, l’association peut toucher 20 % des recharges éligibles de sa première équipe pendant les six mois suivant le premier paiement. Cette équipe peut recevoir une fois 5 $ US de crédit lorsque ses recharges payées atteignent au total 10 $ US, selon les [conditions de Treg](https://treg.to/terms#affiliate-program).

[Créer un compte Treg via YABAÏ](https://go.treg.to/yabai) · [Accéder à Treg sans affiliation](https://treg.to/)

[Soutenir directement l’association sur HelloAsso](https://www.helloasso.com/associations/yabai)

## Mettre à jour

- **Application téléchargée** — ouvre **Connexions → Version → Vérifier**. Si une version est disponible, télécharge le fichier proposé, quitte Dérush et installe-le. Tes projets restent à leur place.
- **Installation avec Git** — clique sur **Mettre à jour** ou lance `node derush.mjs mettre-a-jour` dans le dossier du dépôt.

## Installer avec ton IA

Colle ce message à Claude Code, Codex ou Gemini. Ton IA regarde ta machine (système, processeur, mémoire, place libre, carte graphique), prend le fichier fait pour elle, vérifie son empreinte, installe Dérush, puis te propose les moteurs qui lui vont, avec leur poids. Elle te montre toute commande qui demande ton mot de passe.

```text
Installe Dérush par IABAI sur cet ordinateur, avec le fichier fait pour lui, puis règle-le pour ma machine.
Dépôt officiel : https://github.com/toyrek/derush
Son guide est écrit pour toi : https://raw.githubusercontent.com/toyrek/derush/main/INSTALLER.md
Lis-le d’abord et suis-le dans l’ordre.

1. Regarde ma machine : système, processeur, mémoire, place libre, carte graphique.
   Si Dérush est déjà installé, ne fais pas de doublon : montre-moi Connexions → Version.
2. Prends le fichier de la dernière version, à l’adresse
   https://github.com/toyrek/derush/releases/latest/download/ suivie de son nom :
   - Windows 10 ou 11 : Derush-Windows.exe (il reconnaît seul un PC Intel, AMD ou ARM)
   - Mac : Derush-macOS.dmg (puce Apple ou Intel)
   - Debian ou Ubuntu : Derush-Linux.sh (il choisit le paquet de mon processeur)
   - un autre système : installe depuis les sources, comme le dit le guide.
3. Avant d’ouvrir le fichier, compare son empreinte SHA-256 à celle de SHA256SUMS.txt (même adresse).
4. Installe Dérush, puis lance son bilan (installer --bilan) : il décrit ma machine et donne la formule
   et les options qui lui vont, avec leur poids. Dis-moi ce que tu conseilles, puis installe ce que je choisis.
5. Ouvre Dérush et dis-moi où essayer « Japon en train » et où connecter mon IA.

Montre-moi toute commande qui demande les droits administrateur et attends mon accord.
Ne me demande ni clé ni mot de passe dans le chat. Ne modifie pas le code de Dérush.
```

Ce message est aussi disponible [en texte brut](docs/message-d-installation.txt). Ton IA suit le [guide d’installation](INSTALLER.md), qui couvre aussi l’installation depuis les sources.

## Code et licence

Le code est sous [GNU GPL v3](LICENSE). Si tu redistribues une version modifiée, tu dois notamment conserver la licence et donner accès au code source correspondant. Les noms et les logos de Dérush, IABAI et YABAÏ restent ceux de l’association.

[La licence expliquée en français](LICENCE.md) · [Composants et licences tierces](NOTICES.md) · [Contribuer](AGENTS.md) · [Intégrer les téléchargements à un site](docs/DISTRIBUTION.md)
