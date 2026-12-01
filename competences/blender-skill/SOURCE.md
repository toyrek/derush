# Provenance

- Source : https://github.com/kajisho5/blender-skill (commit 4214430b75e5), licence MIT.
- Intégrée à Dérush le 11 novembre 2026, après lecture : Python sans dépendance (Pillow pour les miniatures), rien ne part sur le réseau sans demande explicite.
- Retirés : tests, démos, images, intégration continue. Dans Dérush, sa commande est déjà installée : pas de `pip install`.
- Changé pour Dérush (1er déc. 2026) : `scripts/bpy/_compat.py` a `cycles_on_nvidia`, appelée par `render.py`, `scene.py` et `bake.py` quand Cycles rend : sur une carte NVIDIA, Cycles calcule sur elle (OptiX, sinon CUDA) ; ailleurs, rien ne change.
