"""Construire un exemple de GLB statique pour le Studio mouvement.

Depuis la racine du dépôt avec Blender, choisis un nom de sortie libre.
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P docs/exemples-mouvement/sonde.py -- sonde.glb
"""
import sys
from pathlib import Path
from math import pi, cos, sin
import bpy
from mathutils import Vector

if not bpy.app.background or "--" not in sys.argv:
    raise RuntimeError("Utilise la commande de l’exemple en arrière-plan.")
sortie = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
if sortie.suffix.lower() != ".glb" or sortie.exists():
    raise RuntimeError("Choisis un nouveau nom terminé par .glb.")

def matiere(nom, couleur, metal, rugosite):
    m = bpy.data.materials.new(nom)
    if not m.node_tree:
        m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*couleur, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rugosite
    return m

metal = matiere("Aluminium", (.52, .6, .69), .77, .31)
or_fin = matiere("Or", (.98, .42, .038), .68, .24)
coque = matiere("Céramique", (.84, .89, .93), .18, .42)
cellule = matiere("Silicium", (.021, .055, .24), .47, .24)
verre = matiere("Verre", (.02, .38, .56), .7, .14)
joint = matiere("Joint", (.007, .019, .042), .32, .3)

bpy.ops.object.select_all(action="DESELECT")
blocs = []
def ajouter(m, nom):
    objet = bpy.context.active_object
    objet.name = nom
    objet.data.materials.append(m)
    blocs.append(objet)
    return objet

def plaque(x, y, z, l, p, h, m, biseau=0, nom="Piste conductrice"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    objet = ajouter(m, nom)
    objet.scale = (l,p,h)
    if biseau:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bord = objet.modifiers.new("Bord", "BEVEL")
        bord.width = biseau
        bord.segments = 3

def tige(a, b, rayon, m, pans=32, nom="Support"):
    v = Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=pans, radius=rayon, depth=v.length,
        location=Vector(a)+v*.5, rotation=v.to_track_quat("Z", "Y").to_euler())
    ajouter(m, nom)

def centre(z, h, r, m, nom="Bague"):
    tige((0,0,z-h/2), (0,0,z+h/2), r, m, 12, nom)

# Carénage, radiateurs et caméra
centre(0, .87, .55, or_fin, "Corps")
for z in (-.46, .46):
    centre(z, .064, .58, metal)
    centre(z*1.13, .04, .52, joint)
centre(-.64, .19, .37, coque)
centre(-.78, .09, .27, metal)
plaque(0, -.54, .03, .69, .16, .64, coque, .06, "Boîtier")
for i, m in enumerate((joint, metal, joint, verre)):
    tige((0,-.61-i*.07,.04),(0,-.685-i*.07,.04),.245-i*.034,m,nom="Lentille" if m == verre else "Objectif")
for s in (-1, 1):
    plaque(.38*s,-.41,.03,.095,.15,.47,metal,.02)
    # Panneaux solaires, supports et pistes conductrices
    tige((s*.44,0,0),(s*1.32,0,0),.074,metal)
    tige((s*.69,0,0),(s*.77,0,0),.107,joint)
    plaque(s*1.58,0,0,1.31,.09,1.15,metal,.025,"Cadre solaire")
    plaque(s*1.58,-.053,0,1.25,.04,1.09,cellule,nom="Panneau solaire " + ("gauche" if s < 0 else "droit"))
    for i in range(-4,5):
        plaque(s*1.58+i*.138,-.077,0,.007,.01,1.07,metal)
    for i in range(-3,4):
        plaque(s*1.58,-.079,i*.15,1.25,.01,.009,or_fin)
    tige((.59*s,.1,.07),(.59*s,.1,.96),.018,metal)
    tige((.59*s,.1,.96),(.59*s,.1,1.05),.038,or_fin)

# Une parabole à deux faces, armature à trois branches
centre(.66,.27,.15,metal)
pans = 64
points = [(0,0,.79)]
faces = []
for r in range(1,11):
    for k in range(pans):
        a = 2*pi*k/pans
        points.append((r*.058*cos(a),r*.058*sin(a),.79+.0027*r*r))
        i = 1+(r-1)*pans+k
        j = i+1 if k+1<pans else i-pans+1
        faces.append((0,i,j) if r==1 else (i-pans,i,j,j-pans))
maillage = bpy.data.meshes.new("Parabole")
maillage.from_pydata(points,[],faces)
antenne = bpy.data.objects.new("Antenne",maillage)
bpy.context.collection.objects.link(antenne)
antenne.data.materials.append(coque)
blocs.append(antenne)
for i in range(3):
    a=2*pi*i/3
    tige((.57*cos(a),.57*sin(a),1.06),(0,0,1.35),.014,joint,nom="Bras de la parabole")
centre(1.34,.14,.075,or_fin,"Récepteur")

bpy.ops.object.select_all(action="DESELECT")
for o in blocs:
    o.select_set(True)
resultat = bpy.ops.export_scene.gltf(filepath=str(sortie), export_format="GLB",
    export_apply=True, export_animations=False, use_selection=True)
if "FINISHED" not in resultat or not sortie.is_file():
    raise RuntimeError("Blender n’a pas écrit la maquette.")
print(f"{len(blocs)} éléments, {sortie.stat().st_size} octets")
