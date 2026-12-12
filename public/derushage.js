// Une proposition locale. Les références et les temps sont vérifiés une seconde fois par le serveur.
import {choisirFinition,apercuFinition} from './finition-coupe.js';
const roles = {parole:'Parole',reaction:'Réaction possible',illustration:'Illustration'};
const origines = {transcription:'Transcription', ecoute:'Écoute', regard:'Analyse visuelle', local:'Repérage local',
  analyse:'Analyse du rush', technique:'Repère technique', note:'Note', etiquette:'Étiquette'};
const onglets = {choix:'Ma coupe',parole:'Paroles',reaction:'Réactions',illustration:'Images',alerte:'À vérifier'};
const modes = {recit:'Récit',chronologique:'Chronologie',visuel:'Images'};
const aide = {
  recit:'Une accroche, puis les paroles et réactions du tournage.',
  chronologique:'Les répliques dans l’ordre de tournage, selon les dates disponibles.',
  visuel:'Des plans d’illustration pour accompagner une narration.',
};
const duree = p => p.sortie - p.entree;
const pad = n => String(n).padStart(2,'0');
function temps(t, dixieme = false) {
  const d = Math.max(0, Math.round(t*10));
  return `${pad(Math.floor(d/600))}:${pad(Math.floor(d/10)%60)}${dixieme ? ','+d%10 : ''}`;
}
const seconde = n => `${n.toFixed(1).replace('.',',')} s`;
const jour = j => j === 'inconnu' ? 'Sans date' : j.split('-').reverse().join('/');
const nb = (n, nom) => `${n} ${nom}${n > 1 ? 's' : ''}`;
const contient = (a,b) => a.media === b.media && a.entree < b.sortie && b.entree < a.sortie;

export async function ouvrirDerushage(c) {
  const {ic,esc,selection} = c;
  const f = c.feuille(`<section class="de-coupe">
    <header class="de-entete"><div><h3>Dérushage</h3><span data-bilan>Lecture des analyses disponibles…</span></div>
      <button class="de-picto" data-action="fermer" aria-label="Fermer">${ic('fermer')}</button></header>
    <form class="de-form">
      <fieldset aria-label="Type de coupe">${Object.entries(modes).map(([m,t]) =>
        `<label title="${aide[m]}"><input type="radio" name="mode" value="${m}" ${m === 'recit' ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>
      <label class="de-sujet">${ic('loupe')}<input type="search" name="sujet" placeholder="Sujet ou mots clés" aria-label="Sujet ou mots clés" maxlength="180" autocomplete="off"></label>
      ${selection.length ? `<select name="lot" aria-label="Médias à dérusher"><option value="selection">Sélection (${selection.length})</option><option value="tout">Tout le projet</option></select>` : ''}
      <select name="jour" aria-label="Date de tournage"><option value="">Tous les jours</option></select>
      <label class="de-duree" title="Durée visée, de 5 à 300 secondes"><input type="number" aria-label="Durée visée en secondes" name="duree" min="5" max="300" required value="45"> s</label>
      <button class="btn" type="submit" data-lancer>${ic('maj')}<span>Recalculer</span></button>
    </form>
    <div class="de-zone">
      <section class="de-listes" aria-label="Passages des rushes">
        <nav class="de-tabs" aria-label="Filtrer les passages">${Object.entries(onglets).map(([id,t]) =>
          `<button data-onglet="${id}" aria-pressed="${id==='choix'}">${t}<span></span></button>`).join('')}</nav>
        <div class="de-legende"><span data-indice></span><button data-action="retablir" hidden>${ic('annuler')}Rétablir</button>
          <button data-action="planche" title="Examiner les extraits au début, au milieu et à la fin" disabled>${ic('grille')}Planche</button>
          <button data-action="finition" title="Mesurer les voix et proposer des images et de la musique" disabled>${ic('etincelle')}Finition</button></div>
        <div class="de-liste" role="list" aria-label="Extraits"></div>
      </section>
      <aside class="de-apercu" aria-label="Voir et écouter">
        <div class="de-moniteur"><video playsinline preload="metadata"></video>
          <span class="de-position" hidden></span>
          <div class="de-vide">${ic('film')}<span>Choisis un passage</span></div>
          <button data-action="lecture" class="de-grand" title="Lire ou mettre en pause" aria-label="Lire le passage">${ic('lire','plein')}</button>
        </div>
        <div class="de-transport">
          <button class="de-picto" data-action="lecture" aria-label="Lire le passage">${ic('lire','plein')}</button>
          <output data-lu>00:00</output><input type="range" min="0" max="1" step="0.01" value="0" aria-label="Position dans le passage"><output data-fin>00:00</output>
          <button class="de-picto" data-action="son" aria-label="Écouter le son d’origine" title="Écouter le son d’origine">${ic('onde')}</button>
        </div>
        <div class="de-detail"></div>
      </aside>
    </div>
    <div class="de-info" role="status" hidden></div>
    <footer class="de-pied">
      <div class="de-total"><b data-total>Préparation…</b><span data-resume>L’original reste intact.</span></div>
      <button class="btn" data-action="enchaîner" disabled>${ic('lire','plein')}Lire la coupe</button>
      <button class="btn" data-action="brouillon" title="Ajouter le plan de montage à ton message sans l’envoyer" disabled>${ic('ia')}Préparer pour l’IA</button>
      <label class="de-variantes" title="Créer une vidéo modifiable par début, avec les mêmes choix de finition." hidden>
        <input type="checkbox" data-variantes><span></span>
      </label>
      <button class="btn principal" data-action="creer" disabled>${ic('plus')}Créer une vidéo</button>
    </footer>
  </section>`,true);
  f.classList.add('de-fenetre');
  const $ = sel => f.querySelector(sel);
  const cadre = $('.de-coupe'), form = $('form'), liste = $('.de-liste'), v = $('video'), jauge = $('input[type=range]');
  const present = () => cadre.isConnected && c.actif();
  const champ = n => form.elements.namedItem(n);
  const bouton = n => $('button[data-action="'+n+'"]');
  const options = () => ({mode:champ('mode').value,sujet:champ('sujet').value.trim(),duree:Number(champ('duree').value),
    jours:champ('jour').value ? [champ('jour').value] : [],...(champ('lot')?.value==='selection' ? {medias:selection} : {})});
  const demander = a => c.api('POST','/api/derushage',{...a,limite:40,projet_attendu:c.cle,video_attendue:c.video});
  let index = new Map(), choix = [], initial = [], ouvert = null, reponse = null, onglet = 'choix', page = null;
  let travail = false, lecture = false, suite = false, reglage = '', image = 0;
  let verifier = null, finition = null, mesure = false, comparaison=false;
  let essai = null;
  let planche = null, regarder = false;
  const apercu = apercuFinition(c,v,t=>message(t));
  const modifie = () => choix.join('|') !== initial.join('|');
  const changement = () => reglage && reglage !== JSON.stringify(options());
  function message(texte='', confirmer=null) {
    verifier = confirmer;
    const zone = $('.de-info');
    zone.hidden = !texte;
    zone.innerHTML = texte ? `<span>${esc(texte)}</span>${confirmer ? ' <button class="btn" data-action="oui">Continuer</button>' : ''}<button class="de-picto" data-action="non" aria-label="Fermer le message">${ic('fermer')}</button>` : '';
  }
  function erreur(e) { if (cadre.isConnected) message(e.message || 'Impossible de relire la sélection. Recalcule-la.'); }
  const extrait = id => index.get(id) || finition?.sources.get(id);
  const actuel = () => extrait(ouvert);
  let autour=null;
  const plageLue=()=>autour || actuel();
  const position=$('.de-position');
  function situer(t) {
    if (!autour) return;
    const p=actuel();
    const nom=t<p.entree?'Avant l’extrait':t<p.sortie?'Dans l’extrait':'Après l’extrait';
    if (nom===position.textContent) return;
    position.textContent=nom;
    position.classList.toggle('de-dedans',t>=p.entree && t<p.sortie);
  }
  // La marge appartient au lecteur. Elle ne modifie ni l’ordre ni les temps proposés au montage.
  function voirAutour() {
    const p=actuel();
    if (!p || p.finition) return;
    arreter();
    autour=autour?null:{...p,entree:Math.max(0,p.entree-2),sortie:Math.min(c.media(p.media).duree,p.sortie+2)};
    const plage=plageLue(), b=bouton('autour');
    b.setAttribute('aria-pressed',String(!!autour));
    b.textContent=autour?'Extrait seul':'Voir autour';
    position.hidden=!autour;
    v.currentTime=plage.entree;
    situer(plage.entree);
    jauge.max=duree(plage);jauge.value=0;
    $('[data-lu]').textContent='00:00,0';
    $('[data-fin]').textContent=temps(duree(plage),true);
    jouer();
  }
  function selectionnees() { return choix.map(id => index.get(id)); }
  const debuts = () => reponse?.premiere_coupe.accroches || [];
  const retenu = () => debuts().find(p => p.passages.join('|')===choix.join('|'));
  const variantes = $('[data-variantes]');
  variantes.addEventListener('change',()=>etat());
  function comparer() {
    const garde = retenu();
    if (!garde || onglet!=='choix') return '';
    return `<section class="de-debuts" aria-label="Comparer les accroches">
      <div><b>Tester le début</b><span data-retenu>${garde.variante} retenu</span></div>
      ${debuts().map(p=>`<button data-action="tester" data-debut="${p.variante}" title="${esc(index.get(p.passages[0]).texte)}"
        aria-label="Écouter le début ${p.variante} · ${p.angle}" aria-pressed="false">
        <b>${p.variante}</b>${p.angle}${ic('lire','plein')}</button>`).join('')}
      <div class="de-comparer" hidden><span aria-live="polite"></span><button data-action="adopter" hidden></button></div>
    </section>`;
  }
  function montrerDebut() {
    const ligne=$('.de-comparer');
    if (!ligne) return;
    for (const b of liste.querySelectorAll('[data-debut]')) b.setAttribute('aria-pressed',String(b.dataset.debut===essai?.debut.variante));
    ligne.hidden = !essai;
    if (!essai) return;
    const p = essai.debut;
    ligne.querySelector('span').textContent = 'Début '+p.variante+' et raccord · Son des rushes';
    bouton('adopter').hidden = retenu() === p;
    bouton('adopter').textContent = 'Retenir '+p.variante;
  }
  function testerDebut(variante) {
    const debut = debuts().find(p=>p.variante===variante);
    if (!debut || !retenu()) return;
    arreter(); message();
    essai = {debut, position:0};
    voir(debut.passages[0],false,true);
    jouer();
  }
  async function permuter(ordre, variante) {
    arreter();message();
    let suite=null;
    if (finition) {
      mesure=travail=true;etat();
      try {
        const r=await c.api('POST','/api/derushage/finition',{projet_attendu:c.cle,video_attendue:c.video,
          reference:reponse.reference,passages:ordre,reprendre:finition.mesures.reference});
        if (!present()) return;
        suite=choisirFinition(r,c,ordre.map(id=>index.get(id)),temps,finition);
        const avant=finition.options()?.images.length || 0, apres=suite.options()?.images.length || 0;
        if (avant>apres) message('Un plan de coupe ne correspond plus. Vérifie les images dans Finition.');
        else if (suite.aDesCorrections()) message('Tes corrections ont suivi les répliques. Tu peux écouter le nouveau raccord.');
      } catch(e) {
        return message((e.message||'La finition a changé.')+' Reprendre ce nouvel ordre sans les réglages ni les corrections ?',()=>{
          finition=null;
          permuter(ordre,variante);
        });
      } finally { mesure=travail=false; if (cadre.isConnected) etat(); }
    }
    choix=ordre.slice(); finition=suite; onglet='choix';
    dessiner(0); voir(choix[0]);
    if (variante) liste.querySelector('[data-debut="'+variante+'"]')?.focus({preventScroll:true});
  }
  function adopterDebut() {
    if (!essai || !retenu()) return;
    const nouveau=essai.debut;
    return permuter(nouveau.passages,nouveau.variante);
  }
  function tempsCoupe() { return selectionnees().reduce((s,p) => s + Math.round(duree(p)*c.fps),0) / c.fps; }
  function etat() {
    const b = reponse?.bilan, n = choix.length;
    const g = {choix:n,parole:b?.paroles,reaction:b?.reactions,illustration:b?.illustrations,
      alerte:onglet==='alerte' ? page?.total : null};
    for (const btn of f.querySelectorAll('[data-onglet]')) {
      const o = btn.dataset.onglet;
      btn.querySelector('span').textContent = g[o] ?? '';
      btn.setAttribute('aria-pressed',String(onglet===o));
      btn.disabled = !reponse || travail;
    }
    const aJour = !changement();
    const plusieurs=!!retenu();
    variantes.parentElement.hidden=!plusieurs;
    if (!plusieurs) variantes.checked=false;
    variantes.disabled=travail || !aJour;
    variantes.nextElementSibling.textContent='Garder '+(debuts().length===3?'A, B et C':'A et B');
    bouton('creer').innerHTML=ic('plus')+(variantes.checked ? `Créer ${debuts().length} vidéos` : 'Créer une vidéo');
    cadre.classList.toggle('de-attente',travail);
    cadre.setAttribute('aria-busy',String(travail));
    $('[data-lancer]').classList.toggle('principal',!aJour);
    for (const el of form.elements) el.disabled = travail;
    for (const nom of ['creer','brouillon','enchaîner','finition','planche']) bouton(nom).disabled = !n || travail || (!aJour && nom!=='enchaîner');
    const grille=onglet==='planche';
    bouton('planche').setAttribute('aria-pressed',String(grille));
    bouton('planche').innerHTML=regarder?'Images…':grille?ic('annuler')+'Ma coupe':ic('grille')+'Planche';
    const fini = onglet==='finition', res = finition?.resume();
    bouton('finition').setAttribute('aria-pressed',String(fini));
    bouton('finition').innerHTML = mesure ? 'Mesures…' : fini ? ic('annuler')+'Ma coupe' : ic('etincelle')+'Finition'+(res?' ✓':'');
    $('[data-resume]').textContent = res || 'L’original reste intact.';
    for (const b of liste.querySelectorAll('input[type=checkbox],textarea,[data-action=relire]')) b.disabled=travail;
    if (bouton('tout')) bouton('tout').textContent=liste.querySelector('input[data-garder]:not(:checked)')?'Tout retenir':'Tout décocher';
    bouton('retablir').hidden = !modifie();
    bouton('retablir').disabled = travail;
    $('[data-indice]').textContent = comparaison ? 'Seconde écoute des paroles sur cet ordinateur…' :
      regarder ? 'Lecture de trois images par extrait…' :
      mesure ? 'Mesure du son et recherche de plans de coupe…' :
      lecture ? (variantes.checked ? 'Création des variantes…' : 'Création dans une nouvelle vidéo…') : travail ? 'Lecture des repères…' : !aJour ? 'Recalcule pour appliquer tes changements.' :
      fini ? 'Coche les réglages à écouter avec « Lire la coupe ».' :
      grille ? 'Clique sur une image pour vérifier le raccord.' :
      onglet==='choix' ? aide[reponse?.premiere_coupe.mode] ?? '' :
      onglet==='reaction' ? 'Réactions possibles. Vérifie le ton et le contexte à l’écoute.' :
      onglet==='alerte' ? 'Les alertes signalent un point à vérifier avant de monter.' : 'Ajoute un passage à ta coupe avec le bouton +.';
    $('[data-total]').textContent = reponse ? `${nb(n,'plan')} · ${seconde(tempsCoupe())} / ${reponse.premiere_coupe.cible_s} s` : travail ? 'Préparation…' : 'Aucune coupe';
  }
  function ligne(p,k) {
    const m = c.media(p.media), id = esc(p.reference), place = choix.indexOf(p.reference), dans = place !== -1;
    const vue = m?.vignettes ? `<i style="${esc(c.styleVignette(m,(p.entree+p.sortie)/2,52))}"></i>` : ic('film');
    const titre = esc(p.texte || p.image || p.nom || p.media);
    const action = (nom, label, dessin, limite=false) => `<button data-action="${nom}" class="de-picto" title="${label}" aria-label="${label} · ${k+1}" ${limite ? 'disabled' : ''}>${ic(dessin)}</button>`;
    return `<div class="de-ligne" role="listitem" data-id="${id}" data-role="${esc(p.role)}">
      <button class="de-voir" data-action="voir" aria-current="${p.reference===ouvert}">
        <span class="de-num">${dans ? pad(place+1) : '·'}</span><span class="de-photo">${vue}<small>${seconde(duree(p))}</small></span>
        <span class="de-description"><span><b>${roles[p.role] || ''}</b>${esc(p.media)} · ${temps(p.entree,true)}
          ${p.alerte.length ? ic('attention') : ''}${!p.son ? '<small>Muet</small>' : ''}</span>
          <strong>${titre}</strong></span>
      </button>
      ${onglet==='choix' && choix.length>1 ? `<div class="de-ordre">${action('monter','Déplacer avant','suiv',k===0)}${action('descendre','Déplacer après','suiv',k===choix.length-1)}</div>` : ''}
      ${dans ? action('retirer','Retirer de ma coupe','moins') : action('ajouter','Ajouter à ma coupe','plus')}
    </div>`;
  }
  function dessinerPlanche() {
    const {debut,suivant,total,lignes,jpeg}=planche;
    const n=lignes.length;
    const boutons=`<div class="de-navigation">
      <button data-action="precedente" class="btn" ${!debut?'disabled':''}>Précédente</button>
      <b>Plans ${debut+1} à ${debut+n} sur ${total}</b>
      <button data-action="suivante" class="btn" ${suivant==null?'disabled':''}>Suivante</button>
    </div>`;
    liste.style.setProperty('--de-planche','url("data:image/jpeg;base64,'+jpeg+'")');
    liste.style.setProperty('--de-taille','300% '+(n*100)+'%');
    liste.style.setProperty('--de-format',planche.case.largeur+' / '+planche.case.hauteur);
    liste.innerHTML=(debut || suivant!=null ? boutons : '')+lignes.map((l,i)=>{
      const p=index.get(l.reference);
      const cases=l.temps_source.map((t,k)=>{
        const titre=t==null?'Image indisponible':['Début','Milieu','Fin'][k]+' · '+temps(t,true);
        const style='background-position:'+(k*50)+'% '+(n===1?0:i*100/(n-1))+'%';
        return `<button data-action="instant" style="${style}" aria-label="Plan ${l.numero} · ${titre}" title="${titre}" ${t==null?'disabled':'data-temps="'+t+'"'}>
          ${t==null?'Image indisponible':''}</button>`;
      }).join('');
      return `<article class="de-triplet" data-id="${esc(l.reference)}" role="listitem">
        <button data-action="voir" class="de-voir" aria-current="${ouvert===l.reference}">
          <span class="de-num">${pad(l.numero)}</span>${ic('lire','plein')}
          <strong>${esc(p.texte || p.image || p.nom || p.media)}</strong><small>${esc(l.media)} · ${seconde(duree(p))}</small>
        </button>
        <div>${cases}</div>
      </article>`;
    }).join('');
  }
  function dessiner(position=null) {
    if (onglet==='planche' && planche) {
      dessinerPlanche();
      liste.scrollTop=position ?? 0;
      etat();
      return;
    }
    liste.style.removeProperty('--de-planche');
    if (onglet==='finition' && finition) {
      liste.innerHTML=finition.ecran();
      liste.scrollTop=position ?? 0;
      etat();
      return;
    }
    const passages = onglet==='choix' ? selectionnees() : page?.passages || [];
    const y = liste.scrollTop;
    const limites = reponse?.limites || [];
    const conseils = onglet==='choix' && limites.length && passages.length ?
      `<details class="de-limites"><summary>${ic('attention')}${nb(limites.length,'point')} à vérifier</summary>${limites.map(t=>`<p>${esc(t)}</p>`).join('')}</details>` : '';
    liste.innerHTML = passages.length ? comparer() + passages.map(ligne).join('') + conseils +
      (onglet!=='choix' && page?.suivant!=null ? `<button class="btn de-plus" data-action="suite">Voir la suite · ${passages.length} / ${page.total}</button>` : '') :
      `<div class="de-rien">${ic('calques')}<b>${onglet==='choix' ? 'Aucun plan dans ta coupe' : 'Aucun passage dans cette liste'}</b>
      ${onglet==='choix' && !initial.length ? limites.map(t => `<p>${esc(t)}</p>`).join('') : ''}
      ${onglet==='choix' ? '<p>Ouvre un autre onglet et clique sur + pour ajouter un extrait.</p>' : ''}
      ${onglet==='choix' && !initial.length && reponse?.bilan.illustrations && reponse.premiere_coupe.mode!=='visuel' ?
        '<button class="btn" data-action="images">Proposer une coupe en images</button>' : ''}</div>`;
    liste.scrollTop = position ?? y;
    etat();
  }
  function viser(id, action='voir') {
    const ligne = [...liste.querySelectorAll('[data-id]')].find(l=>l.dataset.id===id);
    if (!ligne) return;
    const cible = ligne.querySelector('[data-action="'+action+'"]:not(:disabled)') || ligne.querySelector('.de-voir');
    cible.focus({preventScroll:true});
    ligne.scrollIntoView({block:'nearest'});
  }
  function voir(id, automatique=false, tester=false) {
    autour=null;position.hidden=true;
    if (!tester) essai=null;
    montrerDebut();
    const p = extrait(id);
    v.pause();
    ouvert = p ? id : null;
    if (!automatique) { suite = false; apercu.arreter(); }
    for (const el of liste.querySelectorAll('[data-id]')) {
      const actif = el.dataset.id===ouvert;
      (el.matches('.de-voir') ? el : el.querySelector('.de-voir')).setAttribute('aria-current',String(actif));
      if (automatique && actif) el.scrollIntoView({block:'nearest'});
    }
    const a = $('.de-apercu');
    a.classList.toggle('de-extrait',!!p);
    for (const el of a.querySelectorAll('.de-transport button, input, .de-grand')) el.disabled = !p;
    const detail = $('.de-detail');
    detail.scrollTop=0;
    if (!p) {
      v.removeAttribute('src'); v.load();
      detail.innerHTML = '';
      return;
    }
    const url = c.urlMedia(encodeURIComponent(p.media),'lecture');
    if (v.getAttribute('src')!==url) v.src = url;
    c.reglerSon(v,0,!p.son);
    if (automatique && finition?.options()) apercu.commencer(finition,selectionnees(),p);
    $('.de-moniteur').classList.toggle('de-musique',p.role==='musique');
    v.currentTime = p.entree;
    jauge.max = duree(p); jauge.value = 0;
    $('[data-lu]').textContent = '00:00,0';
    $('[data-fin]').textContent = temps(duree(p),true);
    son();
    const utile = p.etat==='muet' ? 'Son coupé dans le montage ouvert' : p.etat==='utilise' ? 'Déjà dans le montage' : 'Hors du montage';
    const disponible=!p.finition && c.media(p.media)?.duree>0 && (p.entree>.06 || c.media(p.media).duree-p.sortie>.06);
    detail.innerHTML = `<div class="de-source"><b>${esc(p.nom || p.media)}</b>
      ${disponible?'<button data-action="autour" aria-pressed="false" title="Lire aussi deux secondes avant et après quand le rush le permet. La coupe reste inchangée.">Voir autour</button>':''}
      <span>${temps(p.entree,true)} – ${temps(p.sortie,true)}</span></div>
      ${p.texte || p.image ? `<p>${esc(p.texte || p.image)}</p>` : ''}
      ${p.finition ? '' : `<div class="de-meta">${esc(origines[p.origine] || 'Rush')} · ${utile} · ${esc(jour(p.jour))}</div>`}
      <div class="de-meta">${esc(p.motif)}${p.son ? '' : ' · Son désactivé dans la coupe'}</div>
      ${p.alerte.length ? `<div class="de-doute">${ic('attention')}${p.alerte.map(esc).join(' · ')}</div>` : ''}
      ${p.finition ? '' : `<button data-action="analyser" class="de-analyser">${ic('oeil')}Analyser ce rush avec l’IA</button>`}`;
    if (automatique) jouer();
  }
  function son() {
    bouton('son').setAttribute('aria-pressed',String(!apercu.muet()));
    bouton('son').title = bouton('son').ariaLabel = apercu.muet() ? 'Écouter le son de l’aperçu' : 'Couper le son de l’aperçu';
  }
  function commandes() {
    const lit = !v.paused && !v.ended;
    for (const b of f.querySelectorAll('button[data-action="lecture"]')) {
      b.innerHTML = ic(lit ? 'pause' : 'lire','plein');
      b.ariaLabel = b.title = lit ? 'Pause' : 'Lire le passage';
    }
    const enchaine = suite && lit;
    bouton('enchaîner').innerHTML = enchaine ? ic('pause','plein')+'Pause' : ic('lire','plein')+(suite?'Reprendre':'Lire la coupe');
    $('.de-moniteur').classList.toggle('de-lit',lit);
  }
  function fin() {
    if (essai) {
      if (!essai.position && present()) {
        essai.position=1;
        voir(essai.debut.passages[1],false,true);
        jouer();
      } else {
        essai.position=2;
        v.pause(); commandes();
      }
      return;
    }
    const k = choix.indexOf(ouvert);
    if (suite && k>=0 && k+1<choix.length && present()) voir(choix[k+1],true);
    else {
      suite = false;
      v.pause();
      apercu.arreter(); son();
      commandes();
    }
  }
  function suivre() {
    cancelAnimationFrame(image);
    const p = plageLue();
    if (!p || !present()) return;
    situer(v.currentTime);
    const t = Math.max(0,Math.min(duree(p),v.currentTime-p.entree));
    jauge.value = t; $('[data-lu]').textContent = temps(t,true);
    if (v.paused || v.ended) return;
    apercu.suivre(t);
    if (!v.seeking && (v.currentTime >= p.sortie || (essai?.position===1 && t>=2.5))) fin();
    else image = requestAnimationFrame(suivre);
  }
  function jouer() {
    const p = plageLue();
    if (!p) return;
    if (v.currentTime>=p.sortie-.015 || v.currentTime<p.entree) v.currentTime = p.entree;
    v.play().catch(e => {
      if (e.name!=='AbortError' && p===plageLue() && present()) message('Lecture impossible. Vérifie le fichier source et son aperçu.');
    });
  }
  v.addEventListener('play',()=>{commandes(); suivre();});
  v.addEventListener('pause',()=>{apercu.pause();commandes();});
  v.addEventListener('waiting',apercu.pause);
  v.addEventListener('seeking',apercu.pause);
  v.addEventListener('ended',fin);
  v.addEventListener('error',()=>{if (actuel() && present()) message('Le lecteur ne trouve pas cet aperçu. Vérifie le rush dans Médias.');});
  jauge.oninput = () => {
    if (!actuel()) return;
    v.currentTime = plageLue().entree + Number(jauge.value);
    situer(v.currentTime);
    $('[data-lu]').textContent = temps(Number(jauge.value),true);
  };
  function arreter() { suite = false; essai = null; montrerDebut(); v.pause(); apercu.arreter(); son(); commandes(); }
  function nettoyer() {
    cancelAnimationFrame(image);
    apercu.enlever();
    ouvert = null; suite = false; v.pause(); v.removeAttribute('src'); v.load();
    observateur.disconnect();
  }
  const observateur = new MutationObserver(()=>{if (!cadre.isConnected) nettoyer();});
  observateur.observe(f.parentNode, {childList:true});
  observateur.observe(f, {childList:true});
  f.avantFermeture = () => !lecture;
  async function lancer() {
    if (travail || !present()) return;
    if (!form.reportValidity()) return;
    message();
    arreter();
    travail = true; etat();
    const opts = options();
    try {
      const r = await demander(opts);
      if (!present()) return;
      const b = r.bilan, plans = r.premiere_coupe.plans;
      reponse = r;
      variantes.checked=false;
      initial = plans.map(p=>p.reference);
      choix = initial.slice();
      index = new Map([...r.passages,...plans].map(p=>[p.reference,p]));
      page = r; onglet = 'choix'; finition=null;
      const j = champ('jour');
      j.innerHTML = '<option value="">Tous les jours</option>' + b.jours.map(x=>
        `<option value="${esc(x.jour)}">${esc(jour(x.jour))} · ${x.nombre}</option>`).join('');
      j.value = opts.jours[0] || '';
      reglage = JSON.stringify(opts);
      $('[data-bilan]').textContent = [nb(b.examinees,'vidéo'),temps(b.duree_s),`${b.avec_paroles} avec paroles`,
        `${b.avec_description} avec description`].join(' · ');
      dessiner(0);
      voir(choix[0] ?? r.passages[0]?.reference);
    } catch(e) { erreur(e); }
    finally { if (cadre.isConnected) { travail = false; etat(); } }
  }
  async function changer(o, plus=false) {
    if (!reponse || travail || !present()) return;
    message(); arreter();
    if (o==='choix') {
      onglet = o;
      dessiner(0);
      if (!choix.includes(ouvert)) voir(choix[0]);
      return;
    }
    travail = true; etat();
    try {
      const r = await demander({reference:reponse.reference,filtre:o,debut:plus ? page.suivant : 0});
      if (!present()) return;
      if (plus) r.passages = page.passages.concat(r.passages);
      page = r; onglet = o;
      for (const p of r.passages) index.set(p.reference,p);
      dessiner(plus ? null : 0);
      if (!plus) voir(page.passages[0]?.reference);
    } catch(e) { erreur(e); }
    finally { if (cadre.isConnected) { travail=false; etat(); } }
  }
  async function montrerPlanche(debut=0) {
    arreter();message();
    regarder=travail=true;etat();
    try {
      const r=await c.api('POST','/api/derushage/planche',{projet_attendu:c.cle,video_attendue:c.video,
        reference:reponse.reference,passages:choix.slice(),debut,limite:6});
      if (!present()) return;
      planche=r;
      onglet='planche';
      dessiner(0);
      voir(r.lignes.some(l=>l.reference===ouvert)?ouvert:r.lignes[0].reference);
      if (r.images_absentes) message('Certaines images sont indisponibles. Tu peux toujours lire l’extrait.');
    } catch(e) { erreur(e); }
    finally { regarder=travail=false; if (cadre.isConnected) etat(); }
  }
  async function mesures() {
    if (onglet==='finition') return changer('choix');
    arreter();message();
    if (!finition) {
      mesure=travail=true;etat();
      try {
        const r=await c.api('POST','/api/derushage/finition',{projet_attendu:c.cle,video_attendue:c.video,
          reference:reponse.reference,passages:choix.slice()});
        if (!present()) return;
        finition=choisirFinition(r,c,selectionnees(),temps);
      } catch(e) { erreur(e);return; }
      finally { mesure=travail=false; if (cadre.isConnected) etat(); }
    }
    onglet='finition';dessiner(0);
    voir(choix.includes(ouvert)?ouvert:choix[0]);
  }
  function annulerFinition() {
    if (finition?.options()) message('La coupe a changé. Ouvre Finition pour actualiser les niveaux et les images.');
    finition=null;
  }
  async function relire() {
    if(!finition || travail) return;
    arreter();message();
    const position=liste.scrollTop;
    comparaison=travail=true;etat();
    try {
      const r=await c.api('POST','/api/derushage/relecture',{projet_attendu:c.cle,video_attendue:c.video,
        reference:finition.mesures.reference});
      if (!present()) return;
      Object.assign(finition.mesures,r);
      dessiner();
      $('.de-relecture').open=true;
      liste.scrollTop=position;
    } catch(e) {erreur(e);}
    finally {comparaison=travail=false; if(cadre.isConnected) etat();}
  }
  function modifierTexte(zone) {
    if (!finition || travail) return;
    const numero=Number(zone.closest('[data-numero]').dataset.numero);
    finition.corriger(numero,zone.value);
    finition.garder('texte',true);
    $('[data-garder=texte]').checked=true;
    if (ouvert==='texte'+numero && $('.de-detail p')) $('.de-detail p').textContent=zone.value;
    etat();
  }
  liste.addEventListener('input',e=>{if(e.target.matches('.de-replique textarea')) modifierTexte(e.target);});
  liste.addEventListener('change',e=>{
    const b=e.target;
    if (!b.dataset.garder || !finition || travail) return;
    arreter();
    finition.garder(b.dataset.garder,b.checked);
    etat();
  });
  function changerPlan(id, a, confirme=false) {
    arreter(); message();
    if (!confirme && (a==='retirer' || a==='ajouter') && finition?.aDesCorrections())
      return message('Changer les extraits effacera tes corrections de sous-titres dans cette sélection. Continuer ?',()=>changerPlan(id,a,true));
    const k = choix.indexOf(id);
    let suivant = id;
    if (a==='retirer' && k>=0) {
      choix.splice(k,1);
      if (onglet==='choix') suivant = choix[Math.min(k,choix.length-1)];
    } else if (a==='ajouter' && k<0) {
      if (choix.length>=80) return message('Tu peux choisir jusqu’à 80 plans. Retire un passage avant d’en ajouter un autre.');
      const j = selectionnees().findIndex(p=>contient(p,index.get(id)));
      if (j>=0) return message(`Le plan ${j+1} couvre déjà une partie de cet extrait. Remplacer ce plan dans ta coupe ?`,
        ()=>{choix[j]=id;annulerFinition();dessiner();voir(id);viser(id);});
      choix.push(id);
    } else if (k>=0 && (a==='monter' || a==='descendre')) {
      const j = k + (a==='monter' ? -1 : 1);
      if (choix[j] && finition) {
        const ordre=choix.slice();
        [ordre[j],ordre[k]]=[ordre[k],ordre[j]];
        return permuter(ordre).then(()=>{if (present() && choix[j]===id) { voir(id);viser(id,a); }});
      }
      if (choix[j]) [choix[j],choix[k]] = [choix[k],choix[j]];
    }
    annulerFinition();dessiner(); voir(suivant);
    if (suivant) viser(suivant,a);
    else f.querySelector('[data-onglet="choix"]').focus();
  }
  async function creer() {
    const sujet = champ('sujet').value.trim();
    lecture=true; travail=true; arreter(); etat();
    try {
      const r = await c.creer({nom:sujet ? `Première coupe · ${sujet}`.slice(0,80) : 'Première coupe',
        ...(variantes.checked ? {variantes:true} : {}),
        reference:reponse.reference,passages:choix.slice(),...(finition?.options()?{finition:finition.options()}:{})});
      lecture=false;
      if (cadre.isConnected) c.fermerFeuille();
      const resultat = r.donnees.resultat;
      c.note(resultat.variantes ? `${resultat.variantes.length} vidéos créées. Début ${retenu().variante} ouvert. L’original est conservé.` :
        `${resultat.nom} · ${nb(resultat.plans,'plan')} · ${seconde(resultat.duree_s)}. Retrouve l’original dans tes vidéos.`);
    } catch(e) { erreur(e); }
    finally { lecture=false; travail=false; if (cadre.isConnected) etat(); }
  }
  function preparer() {
    arreter();
    const {mode,sujet,duree} = options();
    const instructions = [
      `Prépare une nouvelle version de ${duree} s environ. Style souhaité : ${modes[mode]}.${sujet ? ' Sujet : '+sujet+'.' : ''} Garde la vidéo de départ.`,
      'Voici ma sélection dans l’ordre, avec les temps source en secondes. Vérifie les raccords et écoute les voix avant de monter.',
      ...selectionnees().map((p,i)=>`${i+1}. ${p.media} de ${p.entree} à ${p.sortie} · ${roles[p.role]} · ${p.son?'son direct':'muet'}${p.alerte.length?' · à contrôler':''}`),
      ...(finition?.instructions()||[]),
      'Conserve les réactions utiles, les fins de mots et les respirations naturelles. Évite les blancs et les voix superposées. Vérifie le son et les images du rendu avant livraison.',
    ];
    if (c.brouillon(instructions.join('\n'))) {
      c.fermerFeuille();
      c.note('Plan ajouté à ton brouillon. Relis-le avant l’envoi.');
    } else message('La conversation est indisponible. Réessaie quand elle sera prête.');
  }
  function recalculer() {
    if (modifie() || finition?.options()) message('Recalculer remplacera tes choix dans cette fenêtre. Continuer ?',lancer);
    else lancer();
  }
  form.onsubmit = e => {e.preventDefault();recalculer();};
  form.oninput = () => {message(); etat();};
  form.onchange = e => { if (e.target.name==='lot') champ('jour').value=''; etat(); };
  f.addEventListener('click',async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled || b.form === form) return;
    const a = b.dataset.action;
    if (a==='fermer') return c.fermerFeuille();
    if (travail) return;
    if (!present()) return message('La vidéo ouverte a changé. Ferme cette fenêtre et rouvre le dérushage.');
    if (b.dataset.onglet) return changer(b.dataset.onglet);
    const id = b.closest('[data-id]')?.dataset.id;
    if (a==='oui') {const action=verifier; message(); return action?.();}
    if (a==='non') return message();
    if (a==='suite') return changer(onglet,true);
    if (a==='tester') return testerDebut(b.dataset.debut);
    if (a==='adopter') return adopterDebut();
    if (a==='autour') return voirAutour();
    if (a==='planche') return onglet==='planche'?changer('choix'):montrerPlanche();
    if (a==='precedente') return montrerPlanche(Math.max(0,planche.debut-6));
    if (a==='suivante') return montrerPlanche(planche.suivant);
    if (a==='instant') {
      message();voir(id);
      const t=Number(b.dataset.temps);
      v.currentTime=t;
      jauge.value=Math.max(0,t-actuel().entree);
      $('[data-lu]').textContent=temps(Number(jauge.value),true);
      return;
    }
    if (a==='finition') return mesures();
    if (a==='relire') return relire();
    if (finition && (a==='alternative' || a==='original')) {
      const bloc=b.closest('[data-numero]'), zone=bloc.querySelector('textarea');
      const q=finition.mesures.repliques[Number(bloc.dataset.numero)-1];
      zone.value=a==='alternative'?q.autre:q.texte;
      modifierTexte(zone); zone.focus();return;
    }
    if (a==='tout' && finition) {
      arreter();
      const cases=[...liste.querySelectorAll('input[data-garder]')];
      const oui=cases.some(el=>!el.checked);
      for (const el of cases) { el.checked=oui; finition.garder(el.dataset.garder,oui); }
      etat();return;
    }
    if (a==='images') {champ('mode').value = 'visuel'; return recalculer();}
    if (a==='voir') {message();voir(id);return jouer();}
    if (a==='son') {apercu.changerSon();return son();}
    if (a==='lecture' && essai) return v.paused ? essai.position===2 ? testerDebut(essai.debut.variante) : jouer() : v.pause();
    if (a==='lecture') return v.paused ? jouer() : arreter();
    if (a==='enchaîner') {
      if (suite) return v.paused ? jouer() : v.pause();
      onglet='choix'; dessiner(0);
      suite=true;
      return voir(choix[0],true);
    }
    if (a==='retablir') {
      if (finition && choix.length===initial.length && initial.every(x=>choix.includes(x))) return permuter(initial,'A');
      arreter();message();choix = initial.slice();annulerFinition();onglet='choix';dessiner(0);voir(choix[0]);return;
    }
    if (id) return changerPlan(id,a);
    if (a==='creer') return creer();
    if (a==='brouillon') return preparer();
    if (a==='analyser' && actuel()) {
      arreter();
      const p = actuel();
      return message(`Lancer une analyse de ${p.media} avec ton IA ? Ta sélection temporaire sera fermée. Cette analyse peut utiliser ton forfait.`,async()=>{
        c.fermerFeuille();
        if (c.actif()) await c.analyser(p.media);
      });
    }
  });
  voir(null);
  await lancer();
}
