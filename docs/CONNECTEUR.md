# Brancher une IA à Dérush

Dérush a une porte pour les IA : un serveur MCP qui tourne sur ton ordinateur, avec Dérush. Une app d’IA branchée dessus monte dans Dérush. Elle pose et coupe des plans, règle le son, confie tout un montage au monteur de Dérush, le suit et le note. Tu vois chacun de ses gestes sur la timeline, et chacun s’annule.

Cette page dit comment brancher une IA, comment lui faire fabriquer une vidéo régulière, et ce qu’elle reçoit.

*English summary at the [end of this page](#in-english).*

## Brancher en un clic

Ouvre Dérush, puis **Connexions → Ouvre Dérush à tes IA**.

| Ton app | Ce que tu fais |
| --- | --- |
| L’app Claude | **Brancher**. Sur Mac, Claude s’ouvre et te propose l’extension : clique sur « Installer ». Sous Windows, quitte Claude et rouvre-le. |
| ChatGPT avec Codex (l’app ChatGPT, l’app Codex, le terminal) | **Brancher**, puis redémarre l’app. |
| Claude Code | **Brancher**. Une nouvelle session voit Dérush (`/mcp` pour vérifier). |
| OpenBot, Hermes Agent, Gemini CLI, Cursor, Windsurf, VS Code, un autre client MCP | **OpenBot, Hermes et autres apps…**, choisis ton app, puis **Copier la configuration**. La fenêtre dit où la coller. |

Demande ensuite à ton IA : « Fais le point sur Dérush. » Elle doit te dire quel projet est ouvert.

**Débrancher** retire ce que Dérush a ajouté, et rien d’autre. Au même endroit, l’interrupteur **Porte ouverte** ferme la porte à toutes les IA d’un coup.

## L’extension de l’app Claude

`Derush.mcpb` est l’extension de Dérush pour l’app Claude, sur Mac et sous Windows. Elle sert quand tu pars de Claude plutôt que de Dérush.

1. Installe Dérush et ouvre-le une fois ([Télécharger](TELECHARGER.md)).
2. Télécharge [`Derush.mcpb`](https://github.com/toyrek/derush/releases/latest/download/Derush.mcpb) et ouvre ce fichier : Claude te propose de l’installer.
3. Demande à Claude : « Fais le point sur Dérush. »

L’extension ne contient pas Dérush. C’est un petit programme qui trouve le Dérush de ton ordinateur et lui passe les demandes de Claude. Sans Dérush, elle te le dit et te donne l’adresse où le prendre. Elle le retrouve dès que tu l’as ouvert une fois. Si Claude ne montre encore qu’un seul outil, quitte Claude et rouvre-le.

Son seul réglage, **Liste d’outils courte**, est coché au départ : Claude reçoit une trentaine d’outils au lieu de plus de cent soixante, et peut quand même appeler les autres. Décoche-le pour monter geste par geste avec tous les outils sous la main.

Si tu as déjà cliqué sur **Brancher** dans Dérush, tu n’as pas besoin de ce fichier : une seule des deux façons suffit.

## Un agent qui travaille seul

OpenBot, Hermes Agent, une tâche planifiée de Claude Code ou de Codex : un agent autonome relit toute la liste des outils à chaque passage, et repart chaque jour d’une conversation vide. Deux choses l’aident.

### La liste d’outils courte

Dans la fenêtre « Brancher un agent à Dérush », coche **Liste d’outils courte** avant de copier la configuration. L’agent reçoit une trentaine d’outils : faire le point, les routines, lancer et suivre un montage, noter une vidéo, la déposer sur ton Drive. L’outil `utiliser_outil` appelle n’importe lequel des autres par son nom, et `chercher_outils` le retrouve à partir de quelques mots.

### Les routines

Une routine est une vidéo régulière faite avec ta matière : « une vidéo par jour avec les rushes de ce dossier ». Dérush garde pour l’agent ce qu’il oublie d’un jour à l’autre : la source des rushes, la consigne, les rushes déjà pris, les sujets déjà traités, la note de chaque vidéo.

| Outil | Ce qu’il fait |
| --- | --- |
| `enregistrer_routine` | Crée la routine : un dossier de rushes, une consigne, le format, l’IA qui monte. Rend le texte à mettre dans la tâche planifiée de l’agent. |
| `preparer_routine` | À appeler en premier, puis après chaque étape. Dit où en est la vidéo du jour et quoi appeler ensuite, arguments compris. |
| `lancer_routine` | Fait partir la vidéo : Dérush prend les rushes neufs, crée le projet, importe et confie le montage. Une seule vidéo par jour, sauf demande contraire. |
| `noter_routine` | Ferme le passage, écrit le sujet au journal et rend le compte rendu à te donner. |
| `lire_routines`, `retirer_routine` | Voir les routines et leur journal. En retirer une. |

Pour créer une routine, dis par exemple à ton agent : « Crée une routine dans Dérush avec ce dossier Drive. Chaque vidéo : 45 secondes, verticale, une seule idée, ma voix au début. Puis programme-la tous les jours à 18 h. »

Tu retrouves tes routines dans **Connexions → Routines** : d’où viennent les rushes, combien de vidéos sont faites, la dernière et son sujet, et si un montage est en route. **Copier la tâche** te donne le texte à mettre dans la tâche planifiée de ton agent. **Retirer…** retire la routine sans passer par lui : tes projets et tes vidéos restent, et l’agent qui la rappelle apprend qu’elle n’existe plus. Sans routine, **Copier une demande** te donne une phrase à coller à ton agent. La fenêtre ne crée et ne lance aucune routine.

- **Dérush ne lance jamais une routine tout seul.** C’est ton agent qui l’appelle, à l’heure de sa propre tâche planifiée.
- **Les rushes viennent d’un dossier que tu as choisi** : un dossier de Google Drive synchronisé sur l’ordinateur, ou un dossier autorisé dans **Connexions → Montage à distance**. Un agent ne peut pas ajouter de dossier.
- **Le montage se fait avec ton forfait d’IA**, celui que tu as choisi dans Dérush. Il prend souvent de dix à quarante minutes.
- **Rien n’est publié.** La routine s’arrête à la vidéo finie, notée, et déposée sur ton Drive si tu l’as demandé.
- **L’ordinateur doit être allumé.** Si Dérush est fermé, l’appel d’un outil l’ouvre.

### Hermes Agent

Colle la configuration dans `~/.hermes/config.yaml`, section `mcp_servers`. Pour une tâche planifiée, nomme aussi le jeu d’outils `mcp-derush` dans les jeux d’outils de la tâche (`hermes cron create --help`) : sans lui, une tâche planifiée de Hermes ne reçoit aucun serveur MCP.

### OpenBot

Dans **Serveurs MCP → Connecter un MCP personnalisé**, choisis **STDIO**. Dérush donne un bouton de copie par champ. Clique sur **Tester**, puis enregistre le serveur.

### Un agent qui tourne en ligne

La porte n’écoute que ton ordinateur. Un agent qui tourne sur les machines de son éditeur, et non chez toi, ne peut pas la joindre : il lui faut un service en ligne, que Dérush n’a pas. L’application ChatGPT privée décrite dans le [manuel](MANUEL.md#suivre-un-montage-par-lien) est la seule voie de ce genre. Elle est facultative, et ne donne que le montage à distance.

## Créer une version pour les Reels d’essai

Demande par exemple « À partir de mes Reels les plus vus, quelle autre ouverture testerais-tu sur cette vidéo ? ». Ton IA peut proposer une idée concrète avec `preparer_reels_essai`, à partir de la timeline ou du MP4 choisi. Elle lit les résultats disponibles dans cet espace et suggère un calendrier sur quatre semaines.

Après ton accord, `creer_variante_reel` ouvre une nouvelle vidéo modifiable dans la fenêtre. Tu gardes l’original. Si le montage a changé, ton IA doit relire la référence.

Ton IA peut aussi lire les dates du projet avec `lire_calendrier_publication` et en ajouter en brouillon avec `proposer_calendrier_publication`. Pour activer les envois, vérifie le compte, les vidéos et les dates dans **Outils → Calendrier de publication** puis confirme la sélection dans Dérush. Le [guide des Reels d’essai](REELS-ESSAI.md) détaille les variantes, les mesures et les possibilités de diffusion.

## Préparer un effet spécial

Dans `faire_le_point`, lis `effets` pour les besoins repérés, les plafonds et la prochaine action. L’analyse se fait dans le projet actif. Avec la liste compacte, cherche le nom par `chercher_outils` puis utilise `utiliser_outil`.

| Commande | Utilisation |
| --- | --- |
| `inventorier_effets` | Voir les moteurs locaux, les modèles intégrés et les accès à vérifier. `catalogue: true` inclut la liste CLI si la personne l’a déjà vérifiée. |
| `preparer_effets` | Étudier le storyboard, le brief et une intention. Comparer les coûts indicatifs et une solution locale. `essais` simule plusieurs tentatives. `suite` indique le prochain `decalage`. |
| `creer_effet_local` | Préparer une retouche sur une copie. Pour un décor, un fond vert, un effacement fixe ou une palette, `apercu: true` renvoie une image au client MCP. Omettre ce champ pour calculer tout le passage. |
| `suivre_effets` | Vérifier le budget et l’état d’un rendu ou d’une proposition. `attendre_s` attend un changement, jusqu’à 45 s. Sur un rendu local modifiable, `reglages: true` fournit les réglages à reprendre. |
| `arreter_effet_local` | Interrompre un calcul local. |
| `controler_effet` | Vérifier le son, la durée, la lumière et les couleurs RVB sur des images réduites. `zone` et `finZone` permettent de suivre un détail en ligne droite. Vérifie aussi le rendu à l’œil. |
| `importer_effet_local` | Ajouter une copie terminée dans les médias, sans la poser ni remplacer le rush. |
| `proposer_effet_higgsfield` | Déposer une proposition locale et donner à la personne la prochaine action. |

Le mode **Intelligent** est le choix de départ. Le MCP ne valide jamais le transfert ou l’achat et ne relève aucun plafond. La personne règle ces limites dans **VFX → Budget**. Si les images doivent rester exclusivement sur la machine, évite de les demander par MCP à un client distant. [Essayer le plan du canapé](ESSAI-VFX-CANAPE.md).

Demande « Repère un passage de dos et prépare le remplacement du sac avec les photos du projet. » L’outil `proposer_effet_higgsfield` laisse un brouillon dans **Habiller → Effets → Higgsfield → Propositions**. Il peut préciser le passage, les cadres de début et de fin, une zone à protéger et les photos de référence.

Relis le brouillon dans [l’atelier Higgsfield](HIGGSFIELD.md). Seule la fenêtre permet d’autoriser le transfert des éléments et de confirmer ensuite le prix de la génération. Tu peux reprendre les contours et les couleurs localement avant de poser un calque sur le plan.

## Ce que ton IA reçoit

- **Des outils**, chacun avec un titre et la mention de ce qu’il fait : lire seulement, ou changer quelque chose. Une app peut ainsi te demander ton accord avant un geste qui change ton montage.
- **Des recettes** (les « prompts » de MCP), pour les apps qui les montrent : faire la vidéo du jour, créer une routine, monter un tournage reçu par lien, noter la dernière vidéo et la corriger, préparer les textes de partage, proposer une première coupe, dire où en est Dérush.
- **Des icônes** : celle de Dérush, et une par outil.
- **Une vue** : dans une app qui affiche les vues MCP, le point sur Dérush, le suivi d’un montage, les routines et la note d’une vidéo s’affichent dans une carte, avec une barre d’avancement et une image du montage. La vue ne fait que montrer : elle ne change rien dans Dérush.

Chaque app choisit ce qu’elle affiche. Certaines montrent la vue et les icônes, d’autres seulement le texte. Le montage, lui, marche dans toutes.

## Ce qui reste entre tes mains

- **La porte n’est pas ouverte sur Internet.** Chaque demande porte une clé rangée dans le dossier de Dérush.
- **Tu vois tout.** Le curseur de l’IA dit ce qu’elle fait, et chaque geste s’annule. Les routines qu’un agent enregistre s’affichent dans Connexions, où tu peux les retirer.
- **Rien ne se publie** sans que tu le demandes. Le choix du compte d’IA et le crédit API restent à toi.
- **Ce que l’IA lit entre dans ta conversation avec elle** : l’état du projet, des textes de ce qui est dit, des images. La page [Confidentialité](CONFIDENTIALITE.md) le détaille.

## Si ça ne marche pas

| Ce que tu vois | Ce que tu fais |
| --- | --- |
| « Dérush n’est pas installé sur cet ordinateur » | Installe Dérush et ouvre-le une fois. |
| « Dérush n’est pas ouvert » | Ouvre Dérush et le projet à monter, puis redemande. |
| L’IA ne voit aucun outil de Dérush | Redémarre ton app d’IA : elle lit ses réglages au lancement. Dans une tâche planifiée de Hermes, nomme le jeu d’outils `mcp-derush`. |
| « Porte fermée » | Dans **Connexions**, rallume l’interrupteur de la porte. |
| Dérush a changé de place, ou tu l’as réinstallé | Ouvre-le une fois : il réécrit son lanceur. La configuration copiée reste bonne. |

Depuis les sources, `node outils/derush-mcp.mjs --verifier` dit si Dérush répond, `--profils` donne les configurations à copier, `--catalogue` les outils et leurs paramètres, `--guide` le guide de pilotage. Le [guide de pilotage](../competences/derush-piloter/SKILL.md) décrit les parcours pour une IA.

## In English

Dérush is a free, local video editor. Its AI connector is an MCP server that runs on your computer, next to Dérush: a connected AI app edits inside Dérush, and you watch every action on the timeline.

- **Connect:** open Dérush, then *Connexions → Ouvre Dérush à tes IA*. Claude, ChatGPT (Codex) and Claude Code connect with one click. For OpenBot, Hermes Agent, Gemini CLI, Cursor, Windsurf, VS Code or any other MCP client, copy the ready-made configuration.
- **Claude extension:** `Derush.mcpb` installs in the Claude desktop app (macOS and Windows). It contains no editor. It finds Dérush on your computer and forwards requests to it, so Dérush must be installed and opened once.
- **Autonomous agents:** tick *Liste d’outils courte* (short tool list) to expose about thirty tools instead of more than a hundred and sixty. The others stay callable through `utiliser_outil`. Routines (`preparer_routine`, `lancer_routine`, `noter_routine`) let a scheduled agent make a regular video from your own footage: Dérush remembers which footage and topics were already used. Dérush never starts a routine by itself, and nothing is published.
- **Local only:** the server listens on your computer and requires a local key. An agent hosted in the cloud cannot reach it.

Tool names and descriptions are in French. See [Confidentialité](CONFIDENTIALITE.md#in-english) for privacy.
