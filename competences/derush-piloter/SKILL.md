---
name: derush-piloter
description: Monter des rushes dans Dérush depuis un client MCP, vérifier la livraison, obtenir sa notation sociale et reprendre les passages à corriger.
---

# Piloter Dérush

Travaille sur le projet et la séquence de la personne. Les secondes d’un rush se comptent depuis le début du fichier. Les secondes du montage se comptent depuis le début de la séquence. Utilise les identifiants rendus par Dérush.

## Commencer

Appelle `faire_le_point` en premier. En une réponse, il dit si un projet est ouvert, où en sont ses médias, ce qui travaille (l’IA de Dérush, un import, une vidéo en fabrication) et quelles vidéos sont finies, avec leur note. Dans `ensuite`, il donne les outils à appeler maintenant, avec leurs arguments. Rappelle-le quand tu reprends une conversation, après une erreur, ou quand tu ne sais plus où tu en es.

Chaque réponse de Dérush a deux parties. `texte` dit ce qui s’est passé et quoi faire ensuite. `donnees` porte les valeurs. Lis toujours `texte` avant d’enchaîner.

Si tu cherches un outil, donne à `chercher_outils` un mot ou une phrase (« couper les silences », « noter la vidéo »). Les plus proches arrivent en premier.

## Retrouver un passage et le monter

Pour un projet **Carnets de vlogs**, commence par `lire_carnet_vlogs`. Choisis la journée, cite les idées et pose les questions du carnet à la personne. Transmets ses réponses et ses choix par `preparer_vlog`. L’action `monter` prend une idée retenue. La livraison porte une révision précise. Avec cet identifiant et cette révision, `analyser_vlog` lit la note de la vidéo ou demande une nouvelle analyse. Pour une correction, garde la même révision dans `preparer_vlog`. La personne valide le résultat sur le PC ou le téléphone.

1. Appelle `lire_projet`, puis `lister_medias`. Si le projet est vide, propose les médias du dossier que la personne a choisi.
2. Cherche les paroles ou les images avec `chercher_medias`. Vérifie les mots avec `lire_transcription` et les images avec `regarder_media`.
3. Donne à `ajouter_plan` le média et les bornes dans le rush. Utilise `poser_par_dessus` pour illustrer une phrase en conservant le dialogue. Relis le projet après les gestes.

## Poursuivre un montage quand un forfait est épuisé

Pour un montage délégué, passe le brief à `demander_montage` pendant que ton chat est encore disponible. Dérush conserve la demande et travaille même si le client se déconnecte. Lis `lister_ia_montage` pour voir les IA connectées, les quotas connus et les modèles du compte. Pour Codex, `effort_max` indique le raisonnement maximal du modèle.

Si un premier agent a posé des plans lui-même par MCP, relis `lire_projet`. Confie à `demander_montage` les modifications qui restent et le modèle choisi. Dérush enregistre d’abord la timeline ouverte.

Si la personne autorise Claude à passer la main à GPT‑6.2 Astra au maximum, vérifie que le catalogue le propose. Appelle `demander_montage` avec sa consigne, `ia: "claude"` et `relais: {"ia":"codex","modele":"gpt-6.2-astra","niveau":"max"}`. Ce relais concerne cette demande. Si Claude a déjà épuisé son forfait, Dérush démarre avec le relais. En cours de travail, le relais reprend le dossier, la timeline et les consignes supplémentaires.

Consulte `suivre_montage`. Pendant `relais_en_cours`, laisse Dérush terminer le passage de main. À `quota_atteint`, lis `reprise.reference`, consulte les IA disponibles et appelle `reprendre_montage` avec cette référence et le modèle autorisé. Si le choix reste ouvert, montre les possibilités à la personne. Continue à suivre dans Dérush. `livraison` identifie la vidéo produite par cette demande et `versions` donne l’historique.

## Enregistrer les narrateurs

Pour une voix off humaine, consulte `derush-voix-invitee`. Reprends le texte fourni et n’en propose une reformulation que si la personne la demande. Pour un dialogue, indique le narrateur sur chaque réplique dans `inviter_voix_off`. Remets les liens nominatifs dans le chat. `inclure_texte` y joint les répliques.

## Rendre puis noter une version

1. Pour un montage déjà livré, consulte `lister_livraisons`. Après avoir monté dans la timeline, lance `creer_video` puis suis `etat_video`. Si tu es le monteur du projet et viens de terminer ton propre `rendu/final.mp4`, `soumettre_montage_en_revue` en garde une copie et te fournit immédiatement le nom et la révision à analyser. Si Dérush monte pour toi, suis `suivre_montage` jusqu’à la livraison.
2. Dans `lister_livraisons`, choisis le MP4 correspondant à la demande. Garde son nom et sa révision. Si plusieurs versions conviennent, sers-toi du numéro de version et de la réponse du monteur.
3. Appelle `analyser_pour_reseaux` avec cette vidéo et sa révision. Un nouvel appel réutilise le résultat disponible. Pendant les mesures ou l’analyse, consulte `lire_analyse_reseaux` en espaçant les appels. Si l’état vaut `erreur`, rapporte la cause. Une note inconnue reste inconnue.
4. À l’état `fini`, lis la note sur 100, les huit axes, les notes par réseau, les preuves et les priorités. `voir_planche_analyse` montre les images de l’accroche, de l’ensemble ou de la fin. `lire_rapport_publication` rassemble les conseils.
5. Si la demande comprend une correction, garde la première version, remonte les passages concernés et rends un nouveau MP4. Redemande l’analyse avec le nom et la révision du nouveau fichier. Présente les deux notes et les changements constatés.

## Préparer la diffusion

Pour faire enregistrer une voix humaine à distance, lis `derush-voix-invitee` avec `lire_competence`. Prépare le script et les intentions, crée l’invitation demandée et récupère le MP4 dans le projet avec `lire_seance_voix`.

Sur demande, `preparer_plan_partage` prépare les textes des réseaux choisis. `lire_plan_partage` rend leurs légendes, hashtags et conseils. Une analyse ou un plan prépare une décision. Publier ou déposer une copie sur Drive demande une instruction de la personne.

## Trouver une commande

Pour reprendre l’intro d’une variante dans la vidéo ouverte, demande les rangs à `lister_sequences` avec `avec_plans` activé. Appelle `reprendre_plans_variante` avec la séquence source et les rangs des plans à reprendre et à remplacer. Lis la durée et les identifiants retournés. Réutilise les mêmes arguments et la révision reçue pour appliquer le choix demandé.

Utilise `chercher_outils` avec un mot français ou consulte le catalogue MCP `derush://outils`. Le catalogue de la version en cours donne les noms, leurs arguments, et précise si la fenêtre doit être ouverte. Un client peut préfixer les noms des outils avec celui du serveur. Le guide est aussi disponible avec `lire_guide_derush` ou à l’adresse MCP `derush://guide`.

Pour une technique de montage spécialisée, recherche un terme avec `lire_competences`, puis lis la fiche choisie avec `lire_competence`. Quand elle demande un moteur installé dans le dossier du monteur, un agent externe peut confier le travail à `demander_montage` et suivre sa livraison avec `suivre_montage`.

## Essayer sur l’interview de démonstration

Dans la bibliothèque, le bouton d’essai prépare deux rushes et une première vidéo. Depuis le client MCP, les arguments JSON suivants permettent de vérifier trois gestes.

1. Lire les livraisons avec `lister_livraisons` et `{}`. Garde le nom et la révision du MP4.
2. Simuler une coupe avec `simuler_gestes` et `{"gestes":[{"outil":"couper","arguments":{"temps":3}}]}`. Lis la durée et les changements. Si la personne a demandé cette retouche, donne les valeurs reçues à `appliquer_gestes` avec les champs `proposition` et `revision`.
3. Transférer le montage éditable avec `exporter_timeline` et `{"format":"xml"}`. Pour noter le film, utilise `analyser_pour_reseaux` avec `{"video":"interview-exemple.mp4","revision":"RÉVISION_REÇUE","web":false}`. Remplace la révision par celle de l’étape 1. Pour noter ta coupe, rends d’abord une nouvelle version et choisis sa révision.
