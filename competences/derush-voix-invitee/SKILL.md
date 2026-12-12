---
name: derush-voix-invitee
description: Préparer une voix off sur téléphone dans Dérush, conserver ou reformuler sur demande un script fourni, répartir les répliques entre narrateurs et remettre leurs liens dans le chat via MCP.
---

# Faire enregistrer la voix off

Commence par `faire_le_point` puis `diagnostic_voix_off` sur la vidéo voulue. Compare `script.phrases` et `timeline.phrases`, y compris les temps. Les titres des voix déjà posées peuvent donner un autre texte que celui du prompteur. Vérifie-les avant de proposer une invitation. Aucun lien en lecture seule.

Pour une correction ciblée, `preparer_reprise_voix` donne les seules phrases demandées avec leur ton et leurs repères. N’ajoute pas le texte complet à une invitation partielle. Pour placer une prise reçue, utilise `diagnostic_voix_off` avec `seance` et les `numeros` voulus. Si la personne demande de remplacer les anciennes prises, précise `remplacer` et vérifie chaque `ancienne`. Le client extérieur peut ensuite appeler `caler_voix_off` avec la référence obtenue pour ouvrir une copie. Si le contrôle échoue, garde le montage intact et explique quels repères ou chevauchements exigent une écoute.

Si la personne fournit son texte, reprends ses mots, ses noms et sa ponctuation. Un ton ou une respiration se place dans son champ. Quand elle demande une réécriture, tu peux la faire en conversation ou appeler `reformuler_script_voix`, puis `lire_reformulation_voix` avec sa `reference`. Utilise la proposition selon sa demande. Pour un nouveau script à écrire, pars du brief, du public et des faits du film.

## Remettre les liens dans la conversation

Quand la personne demande les liens, appelle `inviter_voix_off` sur la vidéo concernée. Pour une voix, passe le texte dans `texte`. Pour plusieurs, passe les répliques dans l’ordre du script avec `phrases[].texte` et `phrases[].narrateur`. Léa peut lire la première et la troisième, Sami la deuxième. Donne le même nom à toutes les répliques d’une voix. Si le texte source accompagne les répliques dans `texte`, Dérush vérifie que la distribution en reprend les mots. Si les rôles sont ambigus, demande qui lit le passage concerné.

Pour un dialogue déjà présenté comme « Léa : Bonjour ! », conserve le manuscrit entier dans `texte_original`, mets « Léa » dans `narrateur` et « Bonjour ! » dans le `texte` de la réplique. Si le prénom fait partie de la phrase prononcée, garde-le dans la réplique.

Remets un lien cliquable par nom dans ta réponse, en gardant toute l’adresse, y compris la partie après `#`. L’outil rend `lien` pour une voix et `invitations[]` pour plusieurs, ainsi qu’un message prêt pour le chat. Avec `inclure_texte: true`, ce message comprend les répliques de chaque rôle. Pour un envoi par courriel, utilise le connecteur de messagerie de ton agent seulement sur demande, avec le destinataire et le lien correspondants.

Redemander les liens avec le même titre, le même texte et la même distribution rend les séances en cours, avec ou sans nom de narrateur, sans en ouvrir d’autres. Si la séance d’un narrateur a été fermée ou a expiré, lui seul reçoit un nouveau lien. Pour plusieurs voix, `sans_lien` compte les narrateurs qui n’ont pas de lien parce que leur voix est déjà envoyée ou reçue, et `message` les nomme. `anciens_liens` signale des liens restés ouverts avec un ancien texte : propose de les fermer avec `fermer_seance_voix`.

## Suivre les liens ouverts

`lister_seances_voix` dit où en est chaque séance. `etat` vaut `ouverte` (la personne enregistre), `envoyee` (sa voix attend d’être rangée dans le projet), `recue` (le MP4 est dans les médias), `fermee` ou `expiree`. Quand un champ `message` est présent, il dit en clair ce qui demande un geste : transmets-le à la personne.

Sans relais hébergé, le lien est temporaire (`hebergement` vaut `temporaire`). Il marche tant que Dérush reste ouvert sur l’ordinateur de montage, et son adresse change quand Dérush redémarre. `en_ligne: false` signale un lien qui ne répond plus. Appelle alors `lien_seance_voix` : il le remet en ligne. Tant que `adresse_changee` est vrai, l’ancien lien ne marche plus : redonne le nouveau à la personne pour qu’elle le renvoie. Les phrases déjà gardées sont conservées.

Une voix envoyée porte `a_recuperer_avant`, la date jusqu’à laquelle le relais la garde. Si `import_arrete` est vrai, Dérush a cessé de réessayer de la ranger : une fois réglé le problème décrit par `message` (FFmpeg, place sur le disque), `lire_seance_voix` relance l’import. Quand une prise est illisible, trop courte ou trop longue, Dérush la redemande de lui-même : la séance redevient `ouverte` et la personne rouvre le même lien, où seules ces phrases l’attendent.

## Écrire pour une bouche

Dis chaque phrase à voix haute. Garde une idée par respiration et coupe là où une personne reprendrait naturellement son souffle. Pour une voix jeune, emploie les mots qu’elle utiliserait avec quelqu’un qu’elle connaît. Garde les consignes de jeu en dehors des mots à lire. Une intention concrète suffit. Indique où respirer si cela change le sens.

| À dire | Ton | Respiration |
|---|---|---|
| « Tu entends ce petit clic ? » | Pose la question à un ami, doucement. | Laisse le clic se faire entendre. |
| « C’est là qu’on a compris comment ça marchait. » | Souris sur « compris ». | Reprends ton souffle à la fin. |

Adapte ces principes aux faits du projet. Pour un TikTok, un Reel ou un Short, lis aussi la compétence du réseau et choisis une accroche que les rushes permettent de tenir. Les préférences du carnet concernent uniquement l’espace du projet.

Si la personne demande de garder une habitude pour ses prochains textes, utilise `retenir_preference_voix`. Une consigne comme « laisser une respiration après chaque question » sert à la rédaction suivante. Les mots d’une prise ou l’identité de la personne au micro appartiennent à cette séance.

## Passer du script au montage

1. Retrouve la bonne vidéo avec `lire_projet`. Consulte `lire_prompteur`. Si le texte doit être inventé à partir d’un brief, écris-le puis utilise `apercu_script_voix`. Pour déléguer l’écriture à Dérush, appelle `rediger_script_voix` et suis `lire_prompteur`. Avec des rushes prêts, ancre les phrases dans leurs images et leur son.
2. Transmets à `preparer_script_voix` un titre et des `phrases`. Chaque phrase a un `texte`, un `ton` et éventuellement une `pause`. Si le montage donne des repères, `debut` et `fin` sont en secondes du film. Sans repère, Dérush les estime et marque la phrase `repere: "estime"` : recopie ce champ tel quel quand tu renvoies les phrases. Relis le découpage avec la personne.
3. Retrouve un lien ouvert avec `lien_seance_voix`. Si la personne demande aussi le texte, passe `inclure_texte: true` pour joindre uniquement les répliques de cette séance. `fermer_seance_voix` ferme uniquement la séance choisie : son lien ne marche plus, et son narrateur recevra un nouveau lien à la prochaine demande. Sur les prises reçues, `ordre_script` situe la réplique dans le dialogue complet et `narrateur` identifie sa voix.
4. Consulte `lister_seances_voix` puis `lire_seance_voix`. Une séance reçue fournit un média MP4 audio et les bornes exactes de chaque phrase dans ce fichier (`entree`, `sortie`). Vérifie la séquence avant la pose. Dans `poser_par_dessus`, emploie `entree` et la différence `sortie − entree` pour le passage source, `debut_film` pour sa place, `son: true` et `voix_off: true`. Quand un passage porte `repere: "estime"`, son `debut_film` est calculé par Dérush faute de repère dans le film : place-le à l’écoute plutôt que sur cette valeur. Écoute les respirations et ajuste le rythme de l’image.
5. Si une voix ElevenLabs servait de témoin, garde sa place jusqu’à l’arrivée de la prise humaine. Sur demande de remplacement, écoute la nouvelle prise, enlève la voix témoin du passage concerné et vérifie le mix au raccord.
6. Dans le dossier du monteur, lis les cartes `contexte/voix-off/prises/M*.json`. Compare chaque phrase avec le son reçu. Les marges proposées par `ecoute_conseillee` peuvent inclure du bruit ou manquer une syllabe douce. Garde le début des consonnes et la fin des mots. Si `allonger_plan` est vrai, cherche de la place dans les plans voisins avant de toucher au débit. Conserve une prise modifiable par réplique.
7. Vérifie les raccords entre narration et réactions. Évite de couvrir une réponse par la musique. Écoute le mixage complet et les mots doux sur une écoute mono, contrôle aussi le départ et la fin de la musique. Recale les sous-titres sur la vraie prise. Conserve les originaux et la version précédente.
8. Quand le film est livré et que la personne en demande la note sociale, retrouve son MP4 et sa révision avec `lister_livraisons` puis appelle `analyser_pour_reseaux`. Le résultat concerne cette version avec la voix finale.
