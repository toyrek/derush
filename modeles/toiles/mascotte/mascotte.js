// mascotte.js — « Radis », le personnage de départ : un corps souple, deux yeux, une bouche, des bras, des jambes et trois
// feuilles. Il ne sait pas jouer : il prend la pose qu'on lui donne (acteur.js) et la montre. Pour en faire un autre
// personnage, change ALLURE : sa taille, ses couleurs, sa silhouette, la place de ses yeux.
import * as THREE from 'three';
import * as M from 'lumiere/materials.js';
import {canvasTex, mkC} from 'lumiere/glint.js';
import {borne, melange, traine} from './toile.js';
import {silhouetteLisse, grille, placer, Tuyau} from './formes.js';

export const ALLURE = {
  taille: 0.2,                       // la hauteur du corps, sans les jambes ni les feuilles, en mètres (un jouet de 20 cm)
  haut: '#ff3d6e', bas: '#fff1dc',   // le corps passe d'une couleur à l'autre, vers le ventre
  fondu: [0.14, 0.42],               // où se fait ce passage (0 : le bas du corps, 1 : le sommet)
  joues: '#ff1f55', membres: '#ff3d6e', jambes: '#ffe6cf', pieds: '#d9204f',
  feuilles: '#3f9f3c',               // trois feuilles et leur tige ; null : rien sur la tête
  iris: '#3a2417', cils: '#7d1033', bouche: '#5b0f24', langue: '#ff7f8f',
  // la silhouette : [hauteur, rayon], de bas en haut, en hauteurs de corps. Peu de points : la courbe reste belle entre eux
  silhouette: [[0, 0], [0.11, 0.252], [0.4, 0.382], [0.68, 0.306], [0.9, 0.16], [1, 0]],
  oeil: {rayon: 0.128, ecart: 0.385, haut: 0.6, enfonce: 0.62},
  jambe: 0.2, ecartPieds: 0.155, bras: 0.4,
};

const doux = (a, b, x) => { const u = borne((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** La bouche, dessinée puis posée sur la peau : {ouvre, sourire, large, dents}. */
function dessinerBouche(X, L, H, {ouvre = 0, sourire = 0.5, large = 0.8, dents = null}, A) {
  X.clearRect(0, 0, L, H);
  const a = L * 0.27 * large, o = Math.max(0, ouvre) * H * 0.5, s = sourire * H * 0.16;
  const cx = L / 2, cy = H * 0.42;
  const coin = cy - s;                       // un sourire remonte les coins
  const haut = cy + s * 0.75 - o * 0.16, bas = cy + s * 1.1 + o * 1.12;
  X.lineCap = X.lineJoin = 'round';
  const levres = () => { X.beginPath(); X.moveTo(cx - a, coin); X.bezierCurveTo(cx - a * 0.55, haut, cx + a * 0.55, haut, cx + a, coin); X.bezierCurveTo(cx + a * 0.92, bas, cx - a * 0.92, bas, cx - a, coin); X.closePath(); };
  if (o > H * 0.012) {
    levres(); X.fillStyle = A.bouche; X.fill();
    X.save(); levres(); X.clip();
    X.fillStyle = A.langue; X.beginPath(); X.ellipse(cx, cy + s * 0.8 + o * 0.94, a * 0.62, o * 0.42, 0, 0, 7); X.fill();
    const blanc = dents ?? doux(0.18, 0.62, ouvre) * doux(0.2, 0.7, sourire);
    if (blanc > 0.02) {                       // les dents sont blanches ou absentes : elles descendent avec le rire, elles ne pâlissent pas
      const sous = haut + (o * 0.42 + H * 0.035) * blanc;
      X.fillStyle = '#fffaf0'; X.beginPath(); X.moveTo(cx - a, coin - H * 0.06); X.lineTo(cx + a, coin - H * 0.06); X.lineTo(cx + a * 0.86, sous); X.quadraticCurveTo(cx, sous + H * 0.045 * blanc, cx - a * 0.86, sous); X.closePath(); X.fill();
    }
    X.restore();
  }
  levres();
  if (o <= H * 0.012) { X.beginPath(); X.moveTo(cx - a, coin); X.bezierCurveTo(cx - a * 0.55, haut + s * 0.6, cx + a * 0.55, haut + s * 0.6, cx + a, coin); }
  X.strokeStyle = A.bouche; X.lineWidth = H * 0.045; X.stroke();
}

/** Construit la mascotte dans la scène du film. Rend {racine, poser(t, jeu), sommet, pied(cote)}. */
export function creerMascotte(F, allure = {}) {
  const A = {...ALLURE, ...allure, oeil: {...ALLURE.oeil, ...allure.oeil}};
  const T = A.taille;
  const {rayon, rangs} = silhouetteLisse(A.silhouette);
  const racine = new THREE.Group();
  racine.name = 'mascotte';
  F.scene.add(racine);
  const couleur = (c) => new THREE.Color(c);
  const peau = (c, autres = {}) => M.plastic({color: c, finish: 'soft', ...autres});

  // ——— le corps : une seule peau souple, colorée point par point ———
  const LIGNES = 84, TOURS = 128;
  const corps = new THREE.Mesh(grille(LIGNES, TOURS, {fermee: true}), peau('#ffffff'));
  corps.material.vertexColors = true;
  corps.name = 'corps';
  corps.frustumCulled = false;
  racine.add(corps);
  const bandes = rangs(LIGNES), hauteurs = bandes.map((b) => b[0]), rayons = bandes.map((b) => b[1]);
  {
    const c = new Float32Array((LIGNES + 1) * (TOURS + 1) * 3);
    const h1 = couleur(A.haut), h0 = couleur(A.bas), jo = couleur(A.joues), x = couleur('#fff');
    for (let i = 0; i <= LIGNES; i++) for (let j = 0; j <= TOURS; j++) {
      const h = hauteurs[i], o = j / TOURS * Math.PI * 2;
      const o1 = o > Math.PI ? o - 2 * Math.PI : o;                 // 0 : face à la caméra
      const onde = 0.028 * Math.sin(o * 5 + 1) + 0.018 * Math.sin(o * 11 + 2);
      x.copy(h0).lerp(h1, doux(A.fondu[0], A.fondu[1], h + onde));
      const joue = Math.exp(-(((Math.abs(o1) - 0.78) * rayon(h) / 0.062) ** 2 + ((h - 0.44) / 0.046) ** 2));
      x.lerp(jo, 0.62 * joue);
      x.toArray(c, (i * (TOURS + 1) + j) * 3);
    }
    corps.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  // l'état de la peau à cet instant : étirée, penchée. Tout ce qui est posé dessus passe par là.
  const etat = {etire: 1, px: 0, pz: 0, base: 0};
  /** Un point de la peau (hauteur 0 à 1, angle, rayon en hauteurs de corps) et, au besoin, l'inclinaison à cet endroit. */
  const surPeau = (h, angle, r, v, penche = null) => {
    const e = etat.etire, large = 1 / Math.sqrt(e);
    const k = large * (1 + (large - 1) * 1.1 * (0.55 - h));         // écrasé, le bas s'étale plus que le haut
    const total = Math.hypot(etat.px, etat.pz), f = total * h, long = T * e;
    const dx = total > 1e-5 ? etat.px / total : 0, dz = total > 1e-5 ? etat.pz / total : 1;
    const x = r * T * k * Math.sin(angle), z = r * T * k * Math.cos(angle);
    const u = x * dx + z * dz, w = -x * dz + z * dx;                // dans le sens où il penche, et en travers
    const avance = total > 1e-5 ? long / total * (1 - Math.cos(f)) : 0, monte = total > 1e-5 ? long / total * Math.sin(f) : long * h;
    const u2 = avance + u * Math.cos(f), y = monte - u * Math.sin(f);
    v.set(u2 * dx - w * dz, etat.base + y, u2 * dz + w * dx);
    if (penche) penche.setFromAxisAngle(_axe.set(dz, 0, -dx), f);
    return v;
  };
  const _axe = V();

  // ——— les yeux : une bille qui regarde, deux paupières, un reflet ———
  const re = A.oeil.rayon * T;
  const blanc = mkC(8, 512);
  {
    const X = blanc.getContext('2d');
    const iris = couleur(A.iris), clair = iris.clone().lerp(couleur('#c98a4b'), 0.55);
    for (let y = 0; y < 512; y++) {
      const o = (y + 0.5) / 512 * 180;                              // l'angle depuis le centre du regard
      const c = couleur('#fffdf8');
      if (o < 45) c.lerp(iris, 1 - doux(42.5, 45, o));
      if (o < 42) c.copy(iris).lerp(clair, doux(24, 40, o) * (1 - doux(38.5, 42, o)));
      if (o < 28) c.lerp(couleur('#0b0608'), 1 - doux(25.5, 28, o));
      X.fillStyle = `#${c.getHexString()}`; X.fillRect(0, y, 8, 1);
    }
  }
  const bille = new THREE.SphereGeometry(re, 56, 56); bille.rotateX(Math.PI / 2);   // le pôle regarde devant
  const paupiere = new THREE.SphereGeometry(re * 1.075, 48, 28, 0, Math.PI * 2, 0, Math.PI / 2);
  const mBille = new THREE.MeshPhysicalMaterial({map: canvasTex(blanc), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#ffffff', emissiveMap: canvasTex(blanc), emissiveIntensity: 0});
  const mPaupiere = peau(A.haut);
  mPaupiere.side = THREE.DoubleSide;
  // le bord de la paupière, plus foncé : l'œil fermé se lit comme un trait, pas comme une bosse
  const bord = new THREE.TorusGeometry(re * 1.072, re * 0.034, 10, 72); bord.rotateX(Math.PI / 2);
  const mBord = peau(A.cils);
  const mReflet = new THREE.MeshBasicMaterial({color: new THREE.Color(1.9, 1.9, 1.9)});   // plus clair que le blanc de l'œil : une vraie lumière
  const yeux = [-1, 1].map((cote) => {
    const g = new THREE.Group(), globe = new THREE.Mesh(bille, mBille), haut = new THREE.Mesh(paupiere, mPaupiere), bas = new THREE.Mesh(paupiere, mPaupiere), regle = new THREE.Group();
    const reflet = new THREE.Group();
    for (const [az, el, r] of [[-0.34, 0.42, 0.2], [0.3, -0.28, 0.085]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(re * r, 28), mReflet);
      p.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(re * 1.012);
      p.lookAt(p.position.clone().multiplyScalar(2));
      reflet.add(p);
    }
    haut.add(new THREE.Mesh(bord, mBord));
    regle.add(haut, bas);
    g.add(globe, regle, reflet);
    racine.add(g);
    globe.name = cote < 0 ? 'oeil gauche' : 'oeil droit';
    return {cote, g, globe, haut, bas, regle, reflet};
  });

  // ——— les sourcils et la bouche, posés sur la peau ———
  const mSourcil = peau(A.cils);
  const sourcils = [-1, 1].map((cote) => { const s = new Tuyau(mSourcil, {anneaux: 16, tours: 12}); racine.add(s.maille); return {cote, s}; });
  const BL = 768, BH = 512;
  const toileBouche = mkC(BL, BH), XB = toileBouche.getContext('2d');
  const texBouche = canvasTex(toileBouche);
  const peauBouche = new THREE.Mesh(grille(20, 32), new THREE.MeshPhysicalMaterial({map: texBouche, transparent: true, depthWrite: false, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
  peauBouche.name = 'bouche';
  peauBouche.renderOrder = 3;
  peauBouche.frustumCulled = false;
  racine.add(peauBouche);
  let boucheVue = '';

  // ——— les bras, les mains, les jambes, les pieds ———
  const mMembre = peau(A.membres), mJambe = peau(A.jambes), mPied = peau(A.pieds);
  const paume = new THREE.SphereGeometry(0.078 * T, 32, 24); paume.scale(1, 1.08, 0.82);
  const pouce = new THREE.SphereGeometry(0.036 * T, 20, 16); pouce.scale(1, 1.45, 1);
  const semelle = new THREE.SphereGeometry(1, 40, 28);
  {
    const p = semelle.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * 0.088 * T, (y < -0.42 ? -0.42 - (-0.42 - y) * 0.12 : y) * 0.088 * T, (p.getZ(i) * 0.128 + 0.034) * T); }
    semelle.computeVertexNormals();
  }
  const SEMELLE = 0.0432 * T;                                      // de la cheville à la semelle, pied à plat
  const membres = [-1, 1].map((cote) => {
    const bras = new Tuyau(mMembre), jambe = new Tuyau(mJambe, {anneaux: 18});
    const main = new THREE.Group(), pied = new THREE.Mesh(semelle, mPied);
    const p = new THREE.Mesh(pouce, mMembre);
    p.position.set(-cote * 0.062 * T, 0.018 * T, 0.03 * T); p.rotation.z = cote * 0.75;
    main.add(new THREE.Mesh(paume, mMembre), p);
    pied.name = cote < 0 ? 'pied gauche' : 'pied droit';
    racine.add(bras.maille, main);
    F.scene.add(jambe.maille, pied);
    return {cote, bras, jambe, main, pied};
  });

  // ——— les feuilles : elles traînent derrière la tête, puis dépassent ———
  const mFeuille = A.feuilles && M.paper({color: A.feuilles, fibers: 0.12, translucency: 0.5, light: '#e8ff9a'});
  const RANGS = 22, LARGE = 8;
  const feuilles = !A.feuilles ? [] : [[0, 0.05, 1.08], [-1, 0.62, 0.92], [1, 0.62, 0.92]].map(([sens, ecarte, long], i) => {
    const m = new THREE.Mesh(grille(RANGS, LARGE), mFeuille);
    m.frustumCulled = false;
    racine.add(m);
    return {m, sens, ecarte, long, tourne: [0.5, -0.25, 0.3][i]};
  });
  const queue = A.feuilles ? new Tuyau(peau(A.feuilles), {anneaux: 8, tours: 14}) : null;
  if (queue) racine.add(queue.maille);

  F.shadow(racine);
  for (const {jambe, pied} of membres) { F.shadow(jambe.maille); F.shadow(pied); }
  peauBouche.castShadow = false;
  for (const o of yeux) o.reflet.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = false; });

  const v = V(), w = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), epaule = V(), coude = V(), main = V(), hanche = V(), cheville = V(), monde = new THREE.Matrix4();
  const regler = (p) => { etat.etire = p.etire; etat.px = p.penche[0]; etat.pz = p.penche[1]; etat.base = (A.jambe * (1 - 0.62 * p.plie) + 0.012) * T; };
  /** Le sommet de la tête dans la scène, pour une pose : ce que suivent les feuilles, un chapeau, une lampe. */
  const sommet = (p, h = 1, angle = 0, r = 0) => {
    const garde = {...etat};
    regler(p); surPeau(h, angle, r, v); Object.assign(etat, garde);
    const c = Math.cos(p.tourne), s = Math.sin(p.tourne);
    return [p.x + v.x * c + v.z * s, p.y + v.y, p.z - v.x * s + v.z * c];
  };

  /** Prend la pose de l'instant t. `jeu` est la fonction du temps de acteur.js : les feuilles relisent son passé proche. */
  const poser = (t, jeu) => {
    const p = jeu(t);
    regler(p);
    racine.position.set(p.x, p.y, p.z);
    racine.rotation.set(0, p.tourne, 0);
    racine.updateMatrixWorld(true);
    placer(corps.geometry, (i, j, o) => surPeau(hauteurs[i], j / TOURS * Math.PI * 2, rayons[i], o));

    for (const {cote, g, globe, haut, bas, regle, reflet} of yeux) {
      const angle = cote * A.oeil.ecart, i = cote < 0 ? 0 : 1;
      surPeau(A.oeil.haut, angle, rayon(A.oeil.haut) - A.oeil.rayon * (1 - A.oeil.enfonce) * 1.1, v, q);
      g.position.copy(v);
      g.quaternion.copy(q).multiply(q2.setFromAxisAngle(_axe.set(0, 1, 0), angle * 0.5));
      const gros = p.ecarquille;
      g.scale.setScalar(gros);
      globe.rotation.set(-p.regard[1] * 0.52, p.regard[0] * 0.62 - angle * 0.32, 0);
      // la paupière du haut descend de 78° au-dessus du regard à 24° dessous ; celle du bas remonte à sa rencontre
      const f = borne(p.paupieres[i], 0, 1), sous = borne(p.plisse ?? 0, 0, 1);
      haut.rotation.x = melange(-1.3, 0.42, f);
      bas.rotation.x = Math.PI + melange(1.22, 0.42, Math.max(f, 0) * 0.98 + (1 - f) * sous * 0.62);
      regle.rotation.z = -cote * (p.sourcils[1] ?? 0) * 0.42;
      reflet.rotation.set(-p.regard[1] * 0.1, p.regard[0] * 0.1, 0);
      reflet.visible = f < 0.72;
    }
    mBille.emissiveIntensity = p.brille;
    for (const {cote, s} of sourcils) {
      const [monte, incline] = p.sourcils;
      const pt = (du, dh) => surPeau(A.oeil.haut + 0.158 + 0.05 * monte + dh, cote * (A.oeil.ecart + du), rayon(A.oeil.haut + 0.158 + 0.05 * monte + dh) + 0.02, V());
      s.tendre(pt(-0.25, 0.04 * incline), pt(0.03, 0.03), pt(0.27, -0.04 * incline - 0.012), 0.021 * T, 0.0135 * T);
    }

    const b = p.bouche, cle = [b.ouvre, b.sourire, b.large, b.dents ?? -1].map((x) => Math.round(x * 250)).join();
    if (cle !== boucheVue) { boucheVue = cle; dessinerBouche(XB, BL, BH, b, A); texBouche.needsUpdate = true; }
    placer(peauBouche.geometry, (i, j, o) => {
      const h = melange(0.245, 0.505, i / 20), angle = melange(-0.56, 0.56, j / 32);
      surPeau(h, angle, rayon(h) + 0.006, o);
    });

    const allonge = A.bras * T;
    for (const {cote, bras, jambe, main: m, pied} of membres) {
      const i = cote < 0 ? 0 : 1;
      surPeau(0.44, cote * 1.32, rayon(0.44) * 0.86, epaule, q);
      const [dehors, monte, devant] = p.mains[i];
      main.set(cote * dehors, monte, devant).multiplyScalar(T).applyQuaternion(q);
      // un bras de caoutchouc : il s'étire un peu, jamais beaucoup
      const d = main.length(), max = allonge * 1.12;
      if (d > max) main.multiplyScalar(max / d);
      const plie = Math.sqrt(Math.max(0, (allonge / 2) ** 2 - (main.length() / 2) ** 2));
      coude.copy(main).multiplyScalar(0.5);
      w.set(cote * 0.8, -0.55, -0.35).applyQuaternion(q);
      w.addScaledVector(v.copy(main).normalize(), -w.dot(v)).normalize();
      coude.addScaledVector(w, plie * 1.5).add(epaule);
      main.add(epaule);
      const sens = bras.tendre(epaule, coude, main, 0.05 * T, 0.042 * T);
      m.position.copy(main).addScaledVector(sens, 0.04 * T);
      m.quaternion.setFromUnitVectors(_axe.set(0, 1, 0), sens).multiply(q2.setFromAxisAngle(v.set(0, 1, 0), cote * 0.5));

      const f = p.pieds[i];
      pied.rotation.set(f.pointe ?? 0, f.tourne, 0, 'YXZ');
      pied.position.set(f.x, f.y, f.z);
      pied.updateMatrixWorld(true);
      // la semelle reste au-dessus du sol, même la pointe baissée
      cheville.set(0, 0.03 * T, -0.012 * T).applyQuaternion(pied.quaternion).add(pied.position);
      pied.position.y += SEMELLE; cheville.y += SEMELLE;
      surPeau(0.075, cote * 1.1, rayon(0.075) * 0.62, hanche);
      hanche.applyMatrix4(racine.matrixWorld);
      coude.copy(hanche).add(cheville).multiplyScalar(0.5);
      const court = Math.sqrt(Math.max(0, (A.jambe * T * 0.62) ** 2 - (hanche.distanceTo(cheville) / 2) ** 2));
      coude.x += Math.sin(p.tourne + cote * 0.35) * court * 1.3; coude.z += Math.cos(p.tourne + cote * 0.35) * court * 1.3;
      jambe.tendre(hanche, coude, cheville, 0.056 * T, 0.05 * T);
    }

    if (!queue) return p;
    // les feuilles : la tête file, elles restent en arrière, la rattrapent et la dépassent
    const ici = sommet(p), retard = traine((s) => sommet(jeu(s)), t, {frequence: 2.6, amorti: 0.26});
    const ex = (retard[0] - ici[0]) / T, ey = (retard[1] - ici[1]) / T, ez = (retard[2] - ici[2]) / T;
    const co = Math.cos(-p.tourne), si = Math.sin(-p.tourne);
    const souffleX = (ex * co + ez * si) * 1.5, souffleZ = (-ex * si + ez * co) * 1.5;
    surPeau(1, 0, 0, v, q);
    const base = v.clone(), dresse = p.feuilles;
    const tige = w.set(0, 0.075 * T, 0).applyQuaternion(q).add(base).clone();
    queue.tendre(base.clone().addScaledVector(_axe.set(0, 1, 0).applyQuaternion(q), -0.03 * T), base.clone().lerp(tige, 0.5), tige, 0.034 * T, 0.024 * T);
    const _o = V(), _d = V(), _l = V(), _n = V();
    for (const {m, sens, ecarte, long, tourne} of feuilles) {
      const a0 = sens * ecarte * (1 - 0.32 * dresse), courbe = sens * 0.75 * (1 - 0.75 * dresse) + (sens ? 0 : 0.35 * (1 - dresse));
      const points = [], axes = [];
      _o.copy(tige);
      const pas = 0.46 * T * long / RANGS;
      for (let i = 0; i <= RANGS; i++) {
        const s = i / RANGS;
        const tx = a0 + courbe * s * s + borne(souffleX, -1.5, 1.5) * s + borne(ey, -1, 1) * 1.1 * sens * s, tz = -0.12 + borne(souffleZ, -1.5, 1.5) * s + (sens ? 0.12 : -0.2) * s;
        const total = Math.hypot(tx, tz) || 1e-6;
        _d.set(Math.sin(total) * tx / total, Math.cos(total), Math.sin(total) * tz / total).applyQuaternion(q);
        points.push(_o.clone()); axes.push(_d.clone());
        _o.addScaledVector(_d, pas);
      }
      placer(m.geometry, (i, j, o) => {
        const s = i / RANGS, u = j / LARGE * 2 - 1;
        const demi = 0.1 * T * long * Math.sin(Math.PI * Math.min(1, s * 0.965 + 0.035) ** 0.72) ** 0.8;
        _l.set(Math.cos(tourne), 0, Math.sin(tourne)).applyQuaternion(q);
        _l.addScaledVector(axes[i], -_l.dot(axes[i])).normalize();
        _n.crossVectors(_l, axes[i]);
        o.copy(points[i]).addScaledVector(_l, u * demi).addScaledVector(_n, (Math.abs(u) ** 1.4 * 0.42 + 0.06 * Math.sin(s * 15 + sens)* u * u) * demi);
      });
    }
    return p;
  };
  return {racine, corps, poser, sommet, surPeau, rayon, taille: T, allure: A, yeux, feuilles, membres,
    /** Où est un pied dans une pose, pour son ombre de contact. */
    pied: (jeu, cote) => (t) => { const f = jeu(t).pieds[cote < 0 ? 0 : 1]; return [f.x, 0, f.z + 0.02 * T]; }};
}
