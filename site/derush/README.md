# La page de téléchargement de Dérush

Le [kit prêt à héberger](https://github.com/toyrek/derush/releases/latest/download/Derush-site.zip) contient la page, ses polices, les visuels et le film. Décompresse son contenu dans un dossier public du site, par exemple `/derush/`. Les liens pointent sur les cinq fichiers de la dernière version stable. Le [guide de distribution](../../docs/DISTRIBUTION.md) donne aussi leurs adresses pour les intégrer directement aux boutons du site.

## Refaire le kit

Depuis le dépôt, avec Node, FFmpeg et FFprobe, après avoir exporté « Japon en train » dans Dérush en 1080p à 30 images par seconde, lance cette commande en indiquant le MP4 et un dossier neuf hors du dépôt.

```sh
node site/derush/preparer.mjs ../Derush-Japon-en-train.mp4 ../page-derush
```

Vérifie que le film est bien l’exemple public de 16 secondes, sans ajout personnel. Le script extrait cinq images et calcule la forme d’onde à partir du mixage. Il vérifie les noms des fichiers téléchargeables et utilise le lien public validé dans `asso.json`. En l’absence de ce lien, il retire le bloc d’affiliation.

Ouvre `index.html` sur ordinateur et sur un petit écran. Vérifie la lecture, le choix d’un passage au clavier, le choix du système, les cinq liens de téléchargement et la mention d’affiliation avant les deux choix. Pour contrôler le lien partenaire, lis sa destination sans cliquer dessus. Compresse le contenu de `page-derush` à la racine d’une archive `Derush-site.zip`. L’archive ne doit contenir ni projet privé, ni fichier de configuration du site, ni identifiant.

Le lecteur HTML fonctionne sans JavaScript. Le script local ajoute un repère de système et une piste interactive, sans collecte ni chargement de service tiers. Le serveur du site doit servir le film en `video/mp4` et accepter les requêtes HTTP partielles pour faciliter le déplacement dans le film. Conserve les mentions des polices dans `assets/` et le lien vers les [sources](https://github.com/toyrek/derush).
