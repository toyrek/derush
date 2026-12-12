---
name: derush-reperer
description: Retrouver un passage des rushes par ce qu’on y voit et entend, chercher dans des notes et des transcriptions d’une langue à l’autre, séparer les voix d’une interview et donner la profondeur d’un plan, avec les moteurs installés sur la carte NVIDIA de l’ordinateur (commande derush-medias).
---

# Repérer dans les rushes

`derush-medias` lance six moteurs sur la carte NVIDIA de cet ordinateur, sans rien envoyer en ligne. Commence toujours par :

```
derush-medias etat
```

Il dit ce qui est prêt. Sans carte NVIDIA, ou sans le module, cherche comme d’habitude : la transcription (`transcriptions/`), les analyses (`analyse/`) et les images des rushes. Le module s’installe par la personne, dans Réglages › Repérer dans les rushes (44 Go) : propose-le-lui quand une recherche le demande, ne l’installe jamais toi-même.

Chaque moteur lit un manifeste JSON en UTF-8, que tu écris dans le dossier de travail. Les temps sont en secondes dans le fichier du rush (les temps « source »), comme dans `transcriptions/` et `analyse/`. Un chemin relatif part du dossier où tu lances la commande. Chaque appel charge son modèle (de 15 secondes à une minute) : mets toutes les recherches dans un même manifeste. `derush-medias --help` dit tout.

## Retrouver un passage

Découpe ce que tu cherches en courts passages (4 à 10 secondes), chacun avec un identifiant unique :

```json
{
  "passages": [
    {"id": "M1-04", "fichier": "plans/M1-atelier.mp4", "debut": 4, "fin": 10},
    {"id": "M1-10", "fichier": "plans/M1-atelier.mp4", "debut": 10, "fin": 16}
  ],
  "recherches": [{"id": "dessert", "texte": "La pâtissière pose le dessert sur le comptoir."}]
}
```

```
derush-medias qwen passages.json --index rendu/index-rushs.sqlite --sortie rendu/pistes.json
```

- `qwen` regarde l’image : seize images prises dans le passage, ou une photo (seulement `id` et `fichier`). Garde le même `--index` d’une recherche à l’autre : un passage déjà vu n’est pas recalculé.
- `pe-av` prend l’image et le son ensemble, seulement pour un passage filmé avec du son (les autres sont dans `ecartes`). Sur les essais, une traduction anglaise fidèle de la recherche a mieux classé : mets les deux formulations dans le même manifeste, et réponds en français.
- `reclasser` relit seulement les candidats que tu lui donnes : les meilleurs d’une première recherche (dix à vingt), avec leurs fichiers et leurs temps d’origine. Plus lent, plus fin, il demande environ 20 Go libres sur la carte. S’il refuse parce qu’une analyse occupe la carte, garde le classement de `qwen`.
- `notes` cherche dans des textes avec BGE-M3 : des notes, des phrases de la transcription. Chaque passage a son `texte` (et `fichier`, `debut`, `fin` quand ils sont connus). La recherche et les textes peuvent être dans deux langues différentes.

Le résultat donne, pour chaque recherche, son `classement`, du meilleur au moins bon. Un score ne sert qu’à comparer les passages d’une même recherche. Avant de poser un passage, regarde ses images (et écoute-le, pour `pe-av`) : vérifie que le geste ou le son cherché y est vraiment.

## Retrouver les réponses d’une interview

```
derush-medias voix interview.json --sortie rendu/voix.json
```

Un passage par interview, avec son fichier, son début et sa fin. Analyse l’échange d’un seul tenant : la numérotation des voix reste alors la même du début à la fin. Ajoute `transcription`, le chemin de sa transcription dans le dossier de travail (`transcriptions/<rush>.json`, en temps source ; pas `sous-titres/mots.json`, qui est en temps du montage), ou `mots` (les mots de Dérush : `t`, `d`, `f`). Pas de recherche.

Le résultat donne les tours de parole (`segments`) et, avec la transcription, les `repliques` horodatées. Une réplique à plusieurs voix est un chevauchement ; une liste vide, une attribution incertaine. Pour nommer une voix, écoute un passage où elle parle, puis note dans `noms` de ce résultat ce que la personne confirme, par exemple `"1": "artisan"`. Garde ce fichier pour choisir les répliques de l’artisan et poser les plans de coupe. Chaque nouvelle analyse a sa propre numérotation.

## La profondeur d’un plan

```
derush-medias profondeur extrait.json --sortie rendu/profondeur.mkv
```

Un seul passage, de 20 secondes au plus (un plan, pas un rush entier : toutes ses images tiennent en mémoire), et un nouveau nom de fichier. Le résultat est une carte animée en gris 16 bits, sans perte (FFV1 dans un `.mkv`), à la cadence du plan et à 768 pixels au plus de côté : mets-la à la taille du plan. La réponse (un JSON) dit son fichier, son nombre d’images, sa cadence et sa taille. Elle se superpose au rush à partir du début de l’extrait. Regarde une de ses images avant de régler un flou ou une mise au point (`ffmpeg -i rendu/profondeur.mkv -frames:v 1 rendu/controle/profondeur.png`).

## Dans un bac à sable

Pour Codex et Gemini, la commande passe par Dérush, hors du bac à sable : le manifeste et chaque fichier qu’il nomme doivent être des fichiers que tu as le droit de lire, et `--sortie` comme `--index` restent dans le dossier de travail.
