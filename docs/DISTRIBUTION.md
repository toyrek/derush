# Distribuer Dérush depuis un site

## Les liens des boutons

Ces adresses téléchargent les fichiers de la [dernière version stable](https://github.com/toyrek/derush/releases/latest). GitHub héberge les fichiers. Le visiteur n’a pas à créer de compte ni à parcourir le dépôt. Conserve les noms à chaque version et ne publie la version qu’une fois les cinq installateurs joints.

| Bouton | Adresse à mettre dans le lien |
| --- | --- |
| Windows · Intel ou AMD | `https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-x64.exe` |
| Windows · ARM64 | `https://github.com/toyrek/derush/releases/latest/download/Derush-Windows-arm64.exe` |
| Mac · Intel et Apple Silicon | `https://github.com/toyrek/derush/releases/latest/download/Derush-macOS.dmg` |
| Debian et Ubuntu · AMD64 | `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-amd64.deb` |
| Debian et Ubuntu · ARM64 | `https://github.com/toyrek/derush/releases/latest/download/Derush-Linux-arm64.deb` |

Le [catalogue JSON](https://github.com/toyrek/derush/releases/latest/download/telechargements.json) indique la version, les nouveautés, les noms de fichier, les architectures, les tailles en octets, les URL de cette version et leurs empreintes SHA-256. Les liens directs fonctionnent sans récupérer le catalogue. Pour afficher les tailles sur le site, lis le JSON côté serveur ou pendant la construction de tes pages. [Empreintes des fichiers](https://github.com/toyrek/derush/releases/latest/download/SHA256SUMS.txt).

## Les ressources de la page YABAÏ

La page de téléchargement fait partie du site YABAÏ. Le dépôt fournit les fichiers pour cette page. Le [kit de visuels](https://github.com/toyrek/derush/releases/latest/download/Derush-visuels.zip) contient les captures de l’interface, la bannière, l’affiche du film, les cinq vignettes et la forme d’onde. Dans `film/film.json`, retrouve les repères en secondes et le lien du [MP4 de démonstration](https://github.com/toyrek/derush/releases/latest/download/Derush-Japon-en-train.mp4). Les deux fichiers sont séparés pour éviter de télécharger le film deux fois.

Pour lire la démo dans la page, sers le MP4 depuis le site en `video/mp4`. Active les requêtes partielles pour permettre de changer de plan sans tout charger. Affiche les informations sur les [signatures et les systèmes pris en charge](TELECHARGER.md) près des boutons. Les liens de téléchargement sont directs et indépendants de tout partenariat.

Prévois un lien vers la [source de Dérush](https://github.com/toyrek/derush). Si tu héberges toi-même les exécutables, conserve les mentions de licence et propose le code source correspondant à chaque version distribuée, conformément à [la GPL v3](../LICENSE).

## Reconstruire et contrôler une version

1. Vérifie le numéro dans `package.json` et `lib/commun.mjs`, la première note de `docs/NOUVEAUTES.md`, les [licences](../NOTICES.md) et les empreintes des dépendances. Lance `node outils/essai-distribution.mjs` avec FFmpeg et FFprobe.
2. Sur GitHub, lance manuellement **Actions → Installateurs de Dérush** sur le commit à livrer. Ce contrôle en lecture seule n’a aucun droit de publication. Les machines fabriquent les cinq installateurs puis installent et testent le programme. Une version en échec reste à corriger avant diffusion.
3. Vérifie les empreintes des archives des tâches, puis extrais les cinq fichiers dans un dossier de livraison vide. Rends la démo dans Dérush et ajoute le MP4 sous le nom `Derush-Japon-en-train.mp4`. Lance `node outils/distribution/visuels.mjs <film.mp4> <nouveau-dossier>` avec FFmpeg et FFprobe. Relis les illustrations puis compresse le contenu de ce dossier sous le nom `Derush-visuels.zip`.
4. Lance `node outils/distribution/catalogue.mjs <dossier-de-livraison>` sur le même commit. Le programme écrit `telechargements.json` et `SHA256SUMS.txt`. Compare les sommes avec les journaux de fabrication.
5. Sur demande explicite, crée un brouillon GitHub pour le tag `vX.Y.Z` sur ce commit. Joins tous les fichiers, compare leurs tailles et empreintes avec le dossier local, puis publie. Vérifie les liens directs sans authentification et la mise à jour depuis la version précédente.

### Fabrication locale

- Depuis Linux, avec tar, unzip, NSIS et dpkg-deb, utilise `node outils/distribution/assembler.mjs windows-x64 livraison`. Les autres cibles possibles sont `windows-arm64`, `linux-x64` et `linux-arm64`.
- Sur Mac, utilise `node outils/distribution/assembler.mjs mac livraison`. La coque et les programmes Node et uv doivent contenir les deux architectures. L’image disque reçoit l’app et un raccourci vers Applications. La signature locale ne remplace pas un certificat Developer ID ni une notarisation Apple.
- La fabrication lit uniquement les fichiers suivis du programme et la [liste des dépendances vérifiées](../outils/distribution/versions.json). Aucun moteur de rendu, projet personnel ou compte n’entre dans les paquets.
- Pour refaire les médias de l’exemple avec Chrome, Node, FFmpeg et une police japonaise, lance `node modeles/demo-japon/sources/refaire.mjs <dossier>`. Après une modification des sept fichiers livrés, lance `node modeles/demo-japon/sources/apercus.mjs <nouveau-dossier>` puis vérifie et remplace les fichiers de `modeles/demo-japon/apercus`. Les empreintes lient les mesures, les vignettes et les courbes aux sources. Une différence entraîne un import classique. Ouvre la copie du projet dans Dérush et exporte-la depuis la timeline.

## Liens d’inscription facultatifs

Les liens publics approuvés par YABAÏ sont dans `asso.json`, sous `liensAffilies`. Seul un lien d’inscription approuvé et accepté par `lib/asso.mjs` peut apparaître dans les emplacements prévus. La mention publicitaire et le choix sans affiliation s’affichent avant le clic. Le lien du partenaire ne remplace jamais l’installateur, la connexion, la documentation technique ou l’accès aux clés.

Pour ajouter un service, confirme d’abord son programme, le lien public et ce qui ouvre droit à commission. Mets à jour la validation du domaine et du chemin, la carte dans `public/services.js` et les documents concernés. Si aucun lien n’est fourni, garde le site officiel. Ne copie aucun accès privé, jeton ou invitation personnelle dans le dépôt. Vérifie les clics localement en interceptant la demande d’ouverture, sans visiter le lien rémunéré.
