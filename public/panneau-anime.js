import {largeur,hauteur,cadences} from './poses-anime.js';

export function panneauAnime(o,moteurs){
  const bouton=(id,titre,icone='',primaire=false)=>`<button type="button" class="btn petit${primaire?' principal':''}" data-an="${id}">${icone?o.ic(icone):''}${titre}</button>`;
  const outil=(id,titre,icone)=>`<button type="button" class="an-outil" data-an="${id}" title="${titre}" aria-label="${titre}">${o.ic(icone)}</button>`;
  const onglet=(page,titre)=>`<button type="button" data-an-page="${page}" aria-pressed="false">${titre}</button>`;
  const options=(liste,unite)=>liste.map(v=>`<option value="${v}">${v}${unite}</option>`).join('');
  return `<section class="an-atelier" aria-label="Dessin animé">
  <header class="an-entete">
    <h4>Dessin animé</h4>
    <input data-an-val="nom" maxlength="70" aria-label="Nom de l’animation" placeholder="Nom du plan">
    <div class="an-actions">
      ${outil('annuler','Annuler la retouche','annuler')}${outil('refaire','Rétablir la retouche','retablir')}
      ${bouton('enregistrer','Enregistrer')}
    </div>
  </header>
  <input type="file" data-an-fichier hidden multiple>
  <div class="an-deux">
    <div class="an-scene">
      <canvas data-an-cadre width="${largeur}" height="${hauteur}" aria-label="Dessin en cours, 512 par 288"></canvas>
      <div class="an-transport">
        ${outil('debut','Revenir au début','debut')}${outil('precedent','Image précédente','img-moins')}
        ${outil('lire','Lire','lire')}${outil('suivant','Image suivante','img-plus')}
        <input aria-label="Position de lecture" data-an-tete type="range" min="0" max="1" value="0">
        <output data-an-compteur></output>
      </div>
      <div class="an-outils">
        ${bouton('ouvrir','Ouvrir des dessins','importer')}${bouton('retour','Reprendre les PNG')}
        <select data-an-exemple aria-label="Choisir un exemple">
          <option value="">Exemples</option><option value="envol">Premier envol · 16 dessins</option>
          <option value="vent">Vent du soir · 2 clés</option><option value="vide">Feuille blanche</option>
        </select>
      </div>
    </div>
    <aside class="an-regie">
      <div class="an-onglets" aria-label="Réglages du plan">${onglet('dessin','Dessin')}${onglet('mouvement','Animer')}${onglet('sortie','Sortie')}</div>
      <div class="an-reglages" data-an-panneau="dessin">
        <div class="an-ligne"><strong data-an-numero></strong>${outil('remplacer','Remplacer ce dessin par une image','image')}
          ${outil('ajouter','Insérer une feuille blanche','plus')}${outil('dupliquer','Dupliquer ce dessin','dupliquer')}${outil('retirer','Retirer ce dessin','poubelle')}</div>
        <div class="an-pinceaux">
          <label class="an-teinte" title="Couleur du pinceau"><input data-an-teinte type="color" value="#172338" aria-label="Couleur du pinceau"></label>
          ${[['#172338','Encre'],['#fff9eb','Papier'],['#ef7252','Vermillon'],['#febd62','Or'],['#6faeaa','Jade'],['#7088ad','Ardoise']].map(([hex,n])=>`<button type="button" data-an-encre="${hex}" aria-label="${n}" title="${n}" style="--encre:${hex}"></button>`).join('')}
        </div>
        <label class="an-ligne">Trait <input type="range" min="1" max="48" value="4" data-an-pointe><output data-an-taille>4 px</output></label>
        <label class="an-ligne an-option"><input type="checkbox" data-an-voisins> Voir les dessins voisins</label>
        <div class="an-filet"></div>
        <label class="an-ligne">Durée de pose <input type="number" step="1" min="1" max="96" data-an-val="duree"> images</label>
        <label class="an-ligne an-option"><input type="checkbox" data-an-val="coupe"> Coupe après ce dessin</label>
        <div class="an-ligne an-mini">${bouton('avant','← Déplacer')}${bouton('apres','Déplacer →')}</div>
        <small>Ouvre un plan Dérush ou des dessins en PNG, JPEG ou WebP.</small>
      </div>
      <div class="an-reglages" data-an-panneau="mouvement" hidden>
        <div class="an-ligne"><strong>ToonCrafter</strong>${bouton('cles','Première et dernière')}</div>
        <div class="an-ligne an-paire" data-an-paire></div>
        <textarea data-an-val="texte" rows="2" maxlength="500" placeholder="Décris le mouvement" aria-label="Mouvement souhaité"></textarea>
        <label class="an-ligne">Chaque intervalle <select data-an-val="pas">${options([1,2,3,4],' im.')}</select></label>
        <details class="an-avance"><summary>Réglages du calcul</summary>
          <label class="an-ligne">Graine <input type="number" min="0" max="2147483647" data-an-val="graine"></label>
          <label class="an-ligne">Étapes <select data-an-val="etapes">${options([16,24,50],'')}</select></label>
          <label class="an-ligne">Mouvement <input type="number" min="5" max="30" data-an-val="mouvement"></label>
        </details>
        ${bouton('animer','Proposer 14 intervalles','etincelle',true)}
        <small data-an-raison></small>
      </div>
      <div class="an-reglages" data-an-panneau="sortie" hidden>
        <label class="an-ligne">Cadence <select data-an-val="fps">${options(cadences,' i/s')}</select></label>
        <label class="an-ligne">Taille <select data-an-val="largeur"><option value="512">512 × 288</option><option value="1920">Full HD · 1080p</option><option value="3840">4K · 2160p</option></select></label>
        <label class="an-ligne an-option"><input type="checkbox" data-an-val="anime4k"> Affiner avec Anime4K</label>
        <small data-an-finition></small>
        <div class="an-filet"></div>
        <label class="an-ligne">Bruitage <select data-an-val="son"><option value="silence">Aucun</option><option value="envol">Envol</option><option value="encre">Pinceau</option><option value="carillon">Carillon</option></select></label>
        <div class="an-ligne an-mini"><small data-an-synchro></small>${bouton('accent','Caler ici')}</div>
        ${bouton('calculer','Calculer le film','film',true)}
        ${bouton('relire','Revoir le rendu','oeil')}
      </div>
    </aside>
  </div>
  <section class="an-proposition" hidden>
    <div class="an-reperage">
      <b data-an-calcul></b><small data-an-saute></small>
      <label data-an-fond class="an-ligne an-option"><input type="checkbox" data-an-decor> Stabiliser le décor</label>
    </div>
    <div class="an-actions">${bouton('ecarter','Écarter')}${bouton('appliquer','Insérer les 14 dessins','ok',true)}</div>
  </section>
  <div class="an-metres"><b data-an-total></b><small data-an-indication></small>
    <button class="an-boucle" data-an="boucle" type="button" title="Ajouter le mouvement inverse sans doubler les extrémités">Aller-retour</button>
  </div>
  <div class="an-bande" tabindex="0" role="group" aria-label="Feuille d’exposition"></div>
  <details data-an-suivi hidden open>
    <summary></summary>
    <div data-an-liste></div>
  </details>
  <div class="an-pied">
    <span data-an-etat></span>
    <div class="an-actions">
      ${bouton('exporter','Exporter la scène','dossier')}
      ${moteurs.opentoonz?bouton('toonz','Ouvrir dans OpenToonz','crayon'):''}
    </div>
  </div>
  <div data-an-review hidden></div>
  </section>`;
}
