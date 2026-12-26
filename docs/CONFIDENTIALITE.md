# Confidentialité

Dérush est un logiciel libre qui s’installe sur ton ordinateur. Il n’a pas de compte Dérush, pas de serveur à lui, et il ne mesure pas ce que tu fais. L’association YABAÏ, qui le fabrique, ne reçoit ni tes projets, ni tes rushes, ni tes montages.

Cette page dit ce qui reste chez toi, ce qui passe par Internet, et ce que voit une IA branchée sur Dérush. Elle vaut pour le logiciel et pour son extension de l’app Claude (`Derush.mcpb`).

*English summary at the [end of this page](#in-english).*

## Ce qui reste sur ton ordinateur

- Tes projets, tes rushes, tes montages et les vidéos que tu crées.
- Ce que Dérush prépare pour monter : les aperçus, les textes de ce qui est dit, les mesures du son et de l’image.
- Tes réglages et tes clés, dans le dossier de Dérush. Aucune clé n’est écrite dans un projet.
- Le journal des erreurs. Il est nettoyé de ce qui est personnel (dossier personnel, adresses, clés) et ne part jamais tout seul.

Les emplacements sont dans [Tes fichiers](TELECHARGER.md#tes-fichiers).

## Ce qui passe par Internet

| Quoi | Quand | Vers qui |
| --- | --- | --- |
| Vérifier s’il y a une nouvelle version | Peu après le lancement, puis toutes les six heures | GitHub, où Dérush est publié. Dérush y lit un fichier public, sans rien envoyer de tes projets. |
| Télécharger un moteur ou un modèle | Sur ton clic | L’éditeur de ce moteur |
| Une IA qui monte ou qui analyse (Claude, ChatGPT, Gemini) | Quand tu lui confies un travail. Dérush lit aussi ses modèles et ton quota. | L’éditeur de cette IA, avec ton propre compte. Elle reçoit ce qu’elle lit pour travailler : des images, du son, des textes de ton projet. |
| Un service relié dans « Connexions » (Google Drive, Treg, ElevenLabs…) | Quand tu t’en sers. Le suivi d’une vidéo publiée relit ses vues tant que Dérush est ouvert. | Ce service, avec ton compte ou ta clé |
| Chercher un son libre, reprendre une vidéo depuis un lien | Pendant un montage, ou sur ton clic | La bibliothèque de sons Openverse ; le site de la vidéo |
| « Soutenir » | Quand tu ouvres cette fenêtre | Le site de l’association et HelloAsso (la liste des cagnottes, leurs images). Le paiement se fait sur HelloAsso, dans ton navigateur. |
| « Nous écrire » et « Signaler un bug » | Sur ton clic « Envoyer », après t’avoir montré tout ce qui part | Le site de l’association |
| Un accès à distance : suivre sur ton téléphone, une séance de voix, une projection privée | Quand tu l’ouvres | Un relais temporaire de Cloudflare, fermé avec l’accès |

Chaque service relié a ses propres règles. Rien n’est publié sur un réseau social sans que tu le demandes. Une exportation ne publie rien.

## Une IA branchée sur Dérush

Dérush peut être piloté par une app d’IA (Claude, ChatGPT, un agent comme OpenBot ou Hermes) par sa « porte des IA », un serveur MCP.

- **La porte n’écoute que ton ordinateur.** Elle n’est pas ouverte sur Internet, et chaque demande doit porter une clé rangée dans le dossier de Dérush.
- **L’extension de l’app Claude ne contient pas Dérush.** Elle trouve le Dérush de ton ordinateur et lui parle. Elle n’envoie rien ailleurs et ne garde rien.
- **Ce que l’IA lit entre dans ta conversation avec elle.** Quand elle regarde ton montage, elle reçoit l’état du projet, des textes de ce qui est dit, des images. Ces données sont alors traitées par l’éditeur de cette IA, selon ses règles, comme tout ce que tu lui montres toi-même.
- **Tu gardes la main.** Tu vois chaque geste de l’IA sur la timeline et tu peux l’annuler. Dans « Connexions », l’interrupteur de la porte la ferme : aucune IA ne peut alors toucher à tes montages.
- **L’IA ne publie rien** sans ta demande, et ne reçoit que les services que tu as reliés.

## Nous écrire

Une question sur tes données : `contact@yabai.fr`. Un défaut du logiciel : les [tickets du dépôt](https://github.com/toyrek/derush/issues), qui sont publics. N’y mets ni nom, ni adresse, ni clé.

## In English

Dérush is free, open-source software that runs on your computer. There is no Dérush account, no Dérush server, and no usage tracking. The non-profit YABAÏ, which makes it, does not receive your projects, footage or edits.

- **Stays on your computer:** projects, footage, edits, rendered videos, transcripts, measurements, settings, keys, and the error log.
- **Uses the Internet:** the update check (a public file on GitHub, shortly after launch and every six hours); engine and model downloads you click; the AI you ask to edit or analyze (its publisher receives what it reads, under your own account); services you connect yourself (Google Drive, Treg, ElevenLabs…); free-sound search (Openverse); the support window (campaign list from the association’s website, payment on HelloAsso); bug reports you choose to send; the temporary Cloudflare relay when you open remote access.
- **AI connector (MCP) and Claude extension:** the server only listens on your computer and requires a local key. The extension contains no editor: it finds Dérush on your computer and talks to it, sends nothing elsewhere and stores nothing. What the AI reads from your project (state, transcripts, images) enters your conversation with that AI and is handled by its publisher under its own terms. Every action is visible on the timeline and can be undone, and the connector can be switched off in “Connexions”. Nothing is published unless you ask.

Contact: `contact@yabai.fr`.
