// Le lecteur, les réglages et la comparaison restent dans la fenêtre locale de Dérush.
import {inscription} from './services.js';

const intentions={
  objet:['Remplacer un objet','genjutsu','Remplacer uniquement le sac déjà porté par le modèle des photos. Respecter sa matière, ses proportions et ses coutures. Garder les bretelles en contact avec les épaules, suivre le mouvement du dos, retrouver les ombres et les passages des bras devant le sac.'],
  ajouter:['Ajouter un objet','seedance26','Ajouter un sac à dos réaliste sur le dos de la personne. Respecter les points de contact des bretelles, la perspective, la lumière et le poids du sac pendant le mouvement.'],
  fond:['Modifier le décor','seedance26','Ajouter au loin une silhouette en mouvement dans le décor. Conserver la perspective, la profondeur de champ, la direction des ombres et le premier plan.'],
  effacer:['Effacer un élément','seedance26','Effacer le seul objet désigné et reconstituer le décor derrière lui, sans modifier les ombres des autres éléments.'],
  ambiance:['Lumière et atmosphère','flash','Ajouter une brume légère et quelques rayons de lumière en arrière-plan, en respectant le vent, la profondeur de champ et le mouvement de caméra.'],
  libre:['Décrire mon effet',null,'']
};
const conserver=' Conserver les visages, les gestes, les vêtements et les mouvements de caméra du rush. Ne pas ajouter de texte.';
const nombre=n=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:8});
const temps=n=>nombre(Math.round(n*1000)/1000)+' s';
const limiter=n=>Math.min(1,Math.max(0,n));

// Pas de choix arbitraire si le même rush figure plusieurs fois dans le film.
export function cibleHiggsfield(segments,passage,plan) {
  if (!passage) return null;
  const {media,debut,secondes}=passage;
  const candidats=segments.filter(({it})=>it.type==='plan' && (!plan || plan===it.id) && it.media===media &&
    debut>=it.entree-.001 && debut+secondes<=it.sortie+.001);
  if (candidats.length!==1) return null;
  const s=candidats[0],it=s.it;
  if (it.envers || (it.vitesse??1)!==1 || it.transition || it.cles?.x || it.cles?.y || it.cles?.zoom || it.cles?.opacite ||
      (it.fondu?.quoi!=='son' && (it.fondu?.entree || it.fondu?.sortie))) return null;
  const t=s.debut+Math.max(0,debut-it.entree);
  if (!(s.fin>t && secondes>0)) return null;
  return {plan:it.id,debut:t,duree:Math.min(secondes,s.fin-t),signature:JSON.stringify(s)};
}

export async function ouvrirHiggsfield({feuille,fermerFeuille,api,esc,urlMedia,retour,projet,cle,rafraichir,jeton,fenetre,
  courant,selection,idee,connexion,poser,segments}) {
  let style=document.querySelector('link[href="/higgsfield.css"]');
  if (!style) {
    style=document.createElement('link');
    style.rel='stylesheet'; style.href='/higgsfield.css'; document.head.append(style);
  }
  const videos=(projet?.medias??[]).filter(m=>m.type==='video' && m.duree>=.5);
  const photos=(projet?.medias??[]).filter(m=>m.type==='image');
  const media=id=>projet?.medias.find(m=>m.id===id);
  const option=(id,titre)=>`<option value="${esc(id)}">${esc(titre)}</option>`;
  const choix=medias=>medias.map(m=>option(m.id,m.id+' · '+m.nom)).join('');
  const appeler=async(action,champs={})=>{
    if (!courant()) throw new Error('La vidéo ouverte a changé. Rouvre les effets depuis ton montage.');
    return api('POST','/api/higgsfield/'+action,{...champs,projet_attendu:cle,video_attendue:projet?.sequence,espace_attendu:projet?.espace});
  };
  const f=feuille(`
    <header class="hf-entete">
      <img class="hf-marque" src="/logos/higgsfield.png" alt="Higgsfield" width="3995" height="784" draggable="false">
      <h3>Effets spéciaux</h3>
      <div class="hf-espace"></div>
      <div data-idees hidden><select name="proposition" aria-label="Propositions du monteur"></select></div>
      <div data-plans hidden><select name="plan" aria-label="Rendus et demandes"></select></div>
      <button class="btn petit" data-fermer>Fermer</button>
    </header>
    <div class="hf-colonnes">
      <section class="hf-option">
        <fieldset data-reglages>
          <div class="hf-duo">
            <label>Opération<select name="mode"><option value="zone" ${videos.length?'':'disabled'}>Retoucher un rush</option><option value="plan">Créer un plan</option></select></label>
            <label data-intention>Intention<select name="idee">${['libre','objet','ajouter','fond','effacer','ambiance'].map(k=>option(k,intentions[k][0])).join('')}</select></label>
            <label data-cadre>Cadrage<select name="cadre"><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
          </div>
          <div data-choix-zone><label>Rush<select name="media">${option('','Choisir une vidéo…')}${choix(videos)}</select></label></div>
          <div class="hf-ligne">
            <label data-debut>Début (s)<input name="debut" type="number" step=".001" value="0" min="0"></label>
            <label>Durée (s)<input name="secondes" type="number" step=".001" value="4" min=".5" max="10"></label>
            <label>Définition<select name="qualite"></select></label>
          </div>
          <div><label>Modèle<select name="modele"></select></label><small data-conseil></small></div>
          <div data-references>
            <label>Photos de référence<select name="image">${option('',photos.length?'Ajouter une photo…':'Importe une photo dans les médias')}${choix(photos)}</select></label>
            <div data-images></div>
          </div>
          <label><span data-description>Décris ce qui doit changer</span>
            <textarea name="consigne" rows="4" maxlength="1500" placeholder="Par exemple, ajouter une brume légère entre les arbres…"></textarea>
          </label>
        </fieldset>
        <div data-resume hidden></div>
        <fieldset data-raccord hidden></fieldset>
        <fieldset data-paiement>
          <label>Accès<select name="acces"><option value="api">Clé API · dollars</option><option value="cli">Mon compte · crédits</option></select></label>
          <div class="hf-liens"><button class="btn petit" data-installer hidden></button><button class="btn petit" data-verifier>Vérifier</button><button class="btn petit" data-connexion hidden>Se connecter</button><button class="btn petit" data-console>Créer une clé</button><button class="btn petit" data-cle>Fichier local</button></div>
          <small data-compte></small>
          <div data-inscription hidden></div>
          <div data-espaces hidden>
            <label>Espace de facturation<select name="espace"></select></label>
            <button data-choisir-espace class="btn petit" disabled>Utiliser cet espace dans le CLI</button>
            <small>Ce choix s’applique aussi aux autres utilisations du CLI Higgsfield sur cet ordinateur.</small>
          </div>
        </fieldset>
      </section>
      <section class="hf-visuel">
        <div class="hf-titre"><strong data-legende>Aperçu</strong><small data-etape></small></div>
        <div class="hf-noir" data-ecran>
          <div data-vide><strong>Ton prochain plan</strong><small>Décris l’ambiance, le sujet et le mouvement de caméra.</small></div>
          <div data-surface hidden>
            <video data-video playsinline preload="auto" muted></video>
            <video data-avant playsinline preload="auto" muted hidden></video>
            <img data-image-hd alt="Image du rush d’origine" hidden>
            <div data-barre hidden></div>
            <div data-zone hidden></div><div data-protection hidden></div>
          </div>
        </div>
        <div class="hf-lecture" data-lecture hidden>
          <button data-lire class="btn petit">Lire</button>
          <button data-pas="-1" class="btn petit" title="Image précédente" aria-label="Image précédente">‹</button>
          <button data-pas="1" class="btn petit" title="Image suivante" aria-label="Image suivante">›</button>
          <input aria-label="Position dans le passage" name="temps" type="range" min="0" max="1" step=".0001" value="0"><output data-temps></output>
          <select name="zoom" aria-label="Zoom de contrôle" title="Agrandis puis déplace l’image pour inspecter les détails">
            <option value="1">× 1</option><option value="2">× 2</option><option value="4">× 4</option><option value="6">× 6</option>
          </select>
          <button data-deplacer hidden class="btn petit" aria-pressed="false" title="Déplacer la vue au lieu de tracer un cadre">Déplacer</button>
        </div>
        <div class="hf-masques" data-masques hidden>
          <div class="hf-liens">
            <button data-outil="debut" class="btn petit" title="Délimiter l’effet à la première image">Début</button>
            <button data-outil="fin" class="btn petit" title="Facultatif, si l’objet se déplace">Fin</button>
            <button data-outil="protection" class="btn petit" title="Masquer une zone fixe dans toutes les images envoyées">Protéger</button>
            <button data-effacer class="btn petit" title="Supprimer le cadre choisi">Effacer</button>
          </div>
          <div class="hf-rebord">
            <select name="forme" aria-label="Forme du masque"><option value="rectangle">Rectangle</option><option value="ellipse">Ellipse</option></select>
            <label>Contour progressif<input name="fondu" type="range" min="0" max="30" value="6"><output data-fondu>6 %</output></label>
          </div>
        </div>
        <div data-comparaison hidden><span>Original</span><input name="part" type="range" min="0" max="100" step="1" value="50" aria-label="Part de l’original à gauche"><span>Retouche</span>
          <button data-detail class="btn petit" title="Mettre en pause et relire cette image du rush en haute définition">Détail HD</button>
        </div>
        <div data-photos hidden></div>
        <small data-aide></small>
        <label class="hf-accord" data-accord hidden><input type="checkbox" name="accord"><span data-droits></span></label>
        <div data-message role="status" aria-live="polite"></div>
        <div class="hf-commandes">
          <button class="btn" data-modifier hidden>Modifier</button>
          <button class="btn" data-importer hidden>Ajouter aux rushs</button>
          <button class="btn bleu" data-poser hidden>Poser sur le plan</button>
          <button class="btn bleu" data-action disabled>Préparer sur cet ordinateur</button>
        </div>
      </section>
    </div>
    <footer><div class="hf-liens"><button class="btn petit" data-retour>Connexions</button><button class="btn petit" data-voir-acces hidden>Accès</button><button class="btn petit" data-fichier hidden>Afficher le fichier</button></div><small data-reste></small><strong data-estimation></strong></footer>`,true);
  f.classList.add('hf-pilote');
  const q=s=>f.querySelector(s);
  const champ=nom=>q('[name="'+nom+'"]');
  const el=nom=>q('[data-'+nom+']');
  const val=nom=>champ(nom).value;
  const num=nom=>Number(val(nom));
  const estZone=()=>val('mode')==='zone';
  const parApi=()=>val('acces')==='api';
  const modele=()=>etat?.modeles.find(m=>m.id===val('modele'));
  const actif=()=>f.isConnected && !!el('video') && courant();
  const v=el('video'),avant=el('avant'),liens=new Map();
  let etat,etape='choix',travail,devis,occupe=false,origine,outils='debut',minuteur,images=[],cadres={},resultat,cible;
  let depart=0,longueur=0,comparaison=false,fermeture=false,animation=0,espaceVerifie=null;
  let centre=[.5,.5],glissement=null,cadence=0,deplacer=false;
  const surface=el('surface'),ecran=el('ecran');
  const imageHD=el('image-hd');
  let versionHD=0,urlHD=null;
  const dessiner=()=>surface.classList.contains('hf-dessiner');

  function message(texte='',erreur=false) {
    if (!actif()) return;
    el('message').textContent=texte;
    el('message').classList.toggle('hf-erreur',erreur);
  }
  async function occupation(operation) {
    if (occupe || !actif()) return;
    occupe=true; commandes();
    try { await operation(); } catch(e) {message(e.message,true);}
    finally {occupe=false;commandes();}
  }
  function liberer() {
    clearTimeout(minuteur); cancelAnimationFrame(animation);
    effacerDetail();
    v.pause();avant.pause();
    for (const lien of liens.values()) URL.revokeObjectURL(lien);
    liens.clear();
  }
  async function local(id,quoi) {
    const clef=id+'/'+quoi;
    if (liens.has(clef)) return liens.get(clef);
    const r=await fetch('/api/higgsfield/apercu?'+new URLSearchParams({id,quoi}),{headers:{'x-derush-jeton':jeton,'x-derush-fenetre':fenetre},cache:'no-store'});
    if (!r.ok) throw new Error('Cet aperçu est indisponible.');
    const contenu=await r.blob();
    if (!actif()) return;
    const url=URL.createObjectURL(contenu);
    liens.set(clef,url);
    return url;
  }
  function tracer(nom,rect) {
    const cadre=el(nom);
    cadre.hidden=!rect;
    if (!rect) return;
    Object.assign(cadre.style,{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.w*100+'%',height:rect.h*100+'%',
      borderRadius:nom==='zone' && val('forme')==='ellipse'?'50%':'0'});
  }
  function effacerDetail() {
    versionHD++;
    imageHD.hidden=true;
    imageHD.removeAttribute('src');
    if (urlHD) URL.revokeObjectURL(urlHD);
    urlHD=null;
    avant.style.visibility='';
    if (actif()) {
      el('detail').textContent='Détail HD';
      el('detail').setAttribute('aria-pressed','false');
    }
  }
  el('detail').onclick=async()=>{
    if (!comparaison || !resultat || !actif() || occupe) return;
    if (!imageHD.hidden) return effacerDetail();
    v.pause();
    const position=Math.min(Math.max(0,longueur-.001),v.currentTime);
    const version=++versionHD;
    el('detail').disabled=true;el('detail').textContent='Lecture…';
    try {
      const r=await fetch('/api/higgsfield/detail',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json','x-derush-jeton':jeton,'x-derush-fenetre':fenetre},
        body:JSON.stringify({id:resultat.id,instant:position,projet_attendu:cle,video_attendue:projet.sequence,espace_attendu:projet.espace})});
      if (!r.ok || !r.headers.get('content-type')?.startsWith('image/jpeg')) throw new Error();
      const fichier=await r.blob();
      if (!actif() || version!==versionHD) return;
      urlHD=URL.createObjectURL(fichier);imageHD.src=urlHD;
      await imageHD.decode();
      if (!actif() || version!==versionHD) return;
      if (num('part')===0) champ('part').value=50;
      imageHD.hidden=false;avant.style.visibility='hidden';partager();
      el('detail').setAttribute('aria-pressed','true');el('detail').textContent='Original HD';
    } catch {
      if (actif() && version===versionHD) {effacerDetail();message('Image HD indisponible. La comparaison utilise l’aperçu du rush.',true);}
    } finally {if (actif()) el('detail').disabled=false;}
  };
  function apercuCadres() {
    const {debut,fin,protection}=cadres;
    const k=limiter((v.currentTime-depart)/(longueur||1));
    const actif=debut && fin?Object.fromEntries(['x','y','w','h'].map(p=>[p,debut[p]+(fin[p]-debut[p])*k])):debut;
    tracer('zone',actif); tracer('protection',protection);
    el('effacer').disabled=!cadres[outils] || occupe;
    f.querySelector('[data-outil="fin"]').disabled=!debut || occupe;
    f.querySelector('[data-outil="protection"]').disabled=!debut || occupe;
    el('fondu').textContent=val('fondu')+' %';
  }
  function synchro(force=false) {
    if (!actif()) return;
    const dt=Math.max(0,Math.min(longueur,v.currentTime-depart));
    champ('temps').value=longueur?dt/longueur:0;
    el('temps').textContent=temps(dt)+' / '+temps(longueur);
    if (etape==='choix' && estZone()) apercuCadres();
    if (comparaison && avant.readyState>=1) {
      const t=resultat.passage.debut+dt;
      if (force || Math.abs(avant.currentTime-t)>.055) avant.currentTime=t;
    }
  }
  function regarder() {
    if (!actif() || v.paused) return;
    if (v.currentTime>=depart+longueur-.006 || v.currentTime<depart-.05) {
      v.currentTime=depart;
      synchro(true);
    } else synchro();
    animation=requestAnimationFrame(regarder);
  }
  function positionner(n=0) {
    v.pause();
    if (v.readyState>=1) v.currentTime=depart+Math.min(limiter(n)*longueur,Math.max(0,longueur-.001));
    synchro(true);
  }
  v.onplay=()=>{
    if (!actif()) {v.pause();return;}
    effacerDetail();
    el('lire').textContent='Pause';
    if (comparaison) {synchro(true);avant.play().catch(()=>{});}
    cancelAnimationFrame(animation); regarder();
  };
  v.onpause=()=>{if (actif()) el('lire').textContent='Lire';avant.pause();cancelAnimationFrame(animation);};
  v.onseeking=effacerDetail;
  v.onseeked=()=>{synchro(true);if (etape==='local') commandes();};
  v.onloadeddata=()=>{if (etape==='local') commandes();};
  v.onerror=()=>{
    if (v.hasAttribute('src') && actif()) {message('Aperçu indisponible. Vérifie la préparation du rush.',true);commandes();}
  };
  el('lire').onclick=()=>{
    if (!v.paused) return v.pause();
    if (v.currentTime<depart || v.currentTime>depart+longueur-.05) v.currentTime=depart;
    v.play().catch(()=>message('Lecture momentanément indisponible.',true));
  };
  champ('temps').oninput=()=>positionner(num('temps'));
  for (const b of f.querySelectorAll('[data-pas]')) b.onclick=()=>{
    if (!(cadence>0 && longueur>0)) return;
    const image=Math.floor((v.currentTime-depart)*cadence+1e-6)+Number(b.dataset.pas);
    // Rester juste après la limite entre deux images malgré les arrondis du lecteur.
    positionner(image<=0?0:(image+.002)/cadence/longueur);
  };
  // Le zoom du lecteur ne change ni la zone à envoyer ni les pixels du plan.
  // Le partage avant/après continue de balayer exactement la portion visible.
  function partager() {
    let k=num('part');
    const zoom=num('zoom');
    if (comparaison && zoom>1 && surface.offsetWidth) {
      const a=surface.getBoundingClientRect(),b=ecran.getBoundingClientRect();
      const gauche=limiter((b.left-a.left)/a.width),droite=limiter((b.right-a.left)/a.width);
      k=100*gauche+k*(droite-gauche);
    }
    avant.style.clipPath='inset(0 '+(100-k)+'% 0 0)';
    imageHD.style.clipPath=avant.style.clipPath;
    el('barre').style.left=k+'%';
    el('barre').style.width=2/zoom+'px';
    el('barre').hidden=!comparaison || num('part')===0 || num('part')===100;
  }
  champ('part').oninput=partager;
  function agrandir() {
    if (!actif()) return;
    const z=num('zoom');
    const translation=(dimension,visible,i)=>{
      const d=z*dimension,maximum=Math.max(0,(d-visible)/2);
      const t=Math.max(-maximum,Math.min(maximum,(.5-centre[i])*d));
      if (d && maximum) centre[i]=.5-t/d;
      return t;
    };
    const x=translation(surface.offsetWidth,ecran.clientWidth,0),y=translation(surface.offsetHeight,ecran.clientHeight,1);
    surface.style.transform=z>1?'translate('+x+'px,'+y+'px) scale('+z+')':'';
    if (z===1) deplacer=false;
    surface.classList.toggle('hf-deplacer',z>1 && (!dessiner() || deplacer));
    el('deplacer').hidden=!dessiner() || z===1;
    el('deplacer').setAttribute('aria-pressed',String(deplacer));
    el('deplacer').textContent=deplacer?'Tracer':'Déplacer';
    partager();
  }
  const observer=new ResizeObserver(agrandir);
  observer.observe(ecran);observer.observe(surface);
  champ('zoom').onchange=agrandir;
  el('deplacer').onclick=()=>{deplacer=!deplacer;agrandir();};
  function montrer(url,titre,dessin=false,source=null,vue=null) {
    v.pause(); avant.pause();effacerDetail();
    el('legende').textContent=titre;
    el('vide').hidden=!!url;
    el('surface').hidden=el('lecture').hidden=!url;
    el('surface').classList.toggle('hf-dessiner',!!dessin);
    el('masques').hidden=!(dessin && url);
    el('zone').hidden=el('protection').hidden=true;
    comparaison=!!source;
    el('comparaison').hidden=avant.hidden=!source;
    if (source) {
      avant.onloadedmetadata=()=>synchro(true);
      avant.src=urlMedia(source,'lecture');
    } else {avant.onloadedmetadata=null;avant.removeAttribute('src');}
    deplacer=false;
    centre=vue?.centre?.slice()??[.5,.5];
    champ('zoom').value=vue?.zoom??'1';
    champ('part').value=vue?.part??'50';
    agrandir();
    depart=dessin ? num('debut') : 0;
    longueur=dessin ? num('secondes') : 0;
    cadence=dessin?media(val('media'))?.fps:source?Math.min(120,media(source)?.fps || 24):etape==='local'?24:0;
    for (const b of f.querySelectorAll('[data-pas]')) b.hidden=!(cadence>0);
    v.muted=true;
    v.onloadedmetadata=()=>{
      if (!actif()) return;
      if (!dessin) longueur=source?Math.min(resultat.passage.secondes,v.duration):v.duration;
      positionner(vue?.temps??0);agrandir();
    };
    if (url) v.src=url; else v.removeAttribute('src');
    if (dessin && url) apercuCadres();
  }
  function outil(nom) {
    outils=nom;
    if (deplacer) {deplacer=false;agrandir();}
    for (const b of f.querySelectorAll('[data-outil]')) b.setAttribute('aria-pressed',String(b.dataset.outil===nom));
    if (nom!=='protection') positionner(nom==='fin'?1:0);
    apercuCadres(); commandes();
  }
  for (const b of f.querySelectorAll('[data-outil]')) b.onclick=()=>outil(b.dataset.outil);
  el('effacer').onclick=()=>{
    if (outils==='debut') cadres={}; else delete cadres[outils];
    outil('debut');
  };
  function point(e) {
    const r=v.getBoundingClientRect();
    return {x:limiter((e.clientX-r.left)/r.width),y:limiter((e.clientY-r.top)/r.height)};
  }
  el('surface').onpointerdown=e=>{
    if (occupe || e.button!==0 || !v.videoWidth) return;
    if (surface.classList.contains('hf-deplacer')) {
      e.preventDefault();surface.setPointerCapture(e.pointerId);
      glissement={x:e.clientX,y:e.clientY};
      return;
    }
    if (!estZone() || etape!=='choix') return;
    e.preventDefault(); el('surface').setPointerCapture(e.pointerId);
    v.pause();
    if (outils!=='protection') positionner(outils==='fin'?1:0);
    origine=point(e);
  };
  el('surface').onpointermove=e=>{
    if (glissement) {
      const r=surface.getBoundingClientRect();
      centre=[limiter(centre[0]-(e.clientX-glissement.x)/r.width),limiter(centre[1]-(e.clientY-glissement.y)/r.height)];
      glissement={x:e.clientX,y:e.clientY};agrandir();return;
    }
    if (!origine) return;
    const p=point(e),x=Math.min(p.x,origine.x),y=Math.min(p.y,origine.y);
    const w=Math.abs(p.x-origine.x),h=Math.abs(p.y-origine.y);
    if (w<.005 || h<.005) return;
    cadres[outils]={x,y,w,h};
    apercuCadres();
  };
  el('surface').onlostpointercapture=()=>{origine=glissement=null;commandes();};
  for (const nom of ['forme','fondu']) champ(nom).oninput=apercuCadres;

  function references() {
    const possible=estZone() || val('modele')!=='seedance25';
    el('references').hidden=!possible;
    if (!possible) images=[];
    champ('image').disabled=!photos.length || images.length===8;
    for (const o of champ('image').options) o.disabled=images.includes(o.value);
    champ('image').value='';
    el('images').innerHTML=images.map(id=>`<button class="btn petit" data-enlever="${esc(id)}" title="Retirer ${esc(media(id).nom)}"><span>${esc(media(id).nom)}</span> ×</button>`).join('');
  }
  champ('image').onchange=()=>{
    if (photos.some(p=>p.id===val('image')) && !images.includes(val('image'))) images.push(val('image'));
    references(); commandes();
  };
  el('images').onclick=e=>{
    const b=e.target.closest('[data-enlever]');
    if (b) {images=images.filter(id=>id!==b.dataset.enlever);references();commandes();}
  };
  function definition() {
    const m=modele();
    const qualite=val('qualite') || '1080p';
    const tarifs=m[val('mode')];
    champ('qualite').innerHTML=Object.keys(tarifs).reverse().map(v=>option(v,v)).join('');
    champ('qualite').value=Object.hasOwn(tarifs,qualite)?qualite:'1080p';
    el('conseil').textContent=m.aide;
    references();commandes();
  }
  function modeles(souhaite) {
    const choix=souhaite || val('modele');
    const possibles=etat.modeles.filter(m=>m[val('mode')]);
    champ('modele').innerHTML=possibles.map(m=>option(m.id,m.nom)).join('');
    if (possibles.some(m=>m.id===choix)) champ('modele').value=choix;
    definition();
  }
  function passage(initial) {
    const m=media(val('media'));
    const zone=estZone();
    const min=zone ? .5 : 4;
    champ('secondes').min=min;
    champ('secondes').step=zone ? .001 : 1;
    const max=m && zone?m.duree:10;
    const debut=initial ? Number(initial.debut)||0 : num('debut');
    const t=Math.max(0,Math.min(max-min,debut));
    const duree=initial? (initial.fin!=null?initial.fin-debut:4) : num('secondes');
    champ('debut').value=Math.floor(t*1000+1e-6)/1000;
    champ('debut').max=max-min;
    champ('secondes').max=Math.min(10,max-num('debut'));
    champ('secondes').value=Math.max(min,Math.floor(Math.min(10,max-num('debut'),zone?duree:Math.round(duree))*1000+.000001)/1000);
    if (zone) {
      depart=num('debut');longueur=num('secondes');
      if (initial) {
        cadres={};
        montrer(m?urlMedia(m.id,'lecture'):null,'Rush original',true);
        if (!m) el('vide').innerHTML='<strong>Choisis un rush</strong><small>La vidéo reste sur cet ordinateur pendant la préparation.</small>';
      }
      outil('debut');
    }
    commandes();
  }
  function reglages(initial=null) {
    const z=estZone();
    el('choix-zone').hidden=el('debut').hidden=el('intention').hidden=!z;
    el('cadre').hidden=z;
    modeles();
    if (!z) {
      el('vide').innerHTML='<strong>Ton prochain plan</strong><small>Décris le lieu, le sujet et le mouvement de caméra.</small>';
      montrer(null,'Nouveau plan');
    }
    el('description').textContent=z?'Décris ce qui doit changer':'Décris ton plan';
    passage(initial ?? (z ? {debut:num('debut'),fin:num('debut')+num('secondes')}:null));
  }
  champ('mode').onchange=()=>{
    if (val('idee')!=='libre') {champ('consigne').value='';champ('idee').value='libre';}
    cadres={};message();reglages();
  };
  champ('modele').onchange=definition;
  champ('idee').onchange=()=>{
    const [,id,idee]=intentions[val('idee')];
    if (!id) return;
    modeles(id); champ('consigne').value=idee+conserver; commandes();
  };
  champ('media').onchange=()=>{message();passage({debut:0});};
  for (const nom of ['debut','secondes']) champ(nom).onchange=()=>passage();
  f.addEventListener('input',()=>{if (actif() && etat) commandes();});
  function acces() {
    const api=parApi(), pret=etat[val('acces')];
    el('espaces').hidden=true; espaceVerifie=null;
    el('connexion').hidden=api || !pret;
    el('console').hidden=!api;
    el('cle').hidden=!api || !pret;
    el('verifier').hidden=!pret;
    el('installer').hidden=pret;
    el('installer').textContent=api ? etat.mise_a_jour?'Mettre à jour le moteur':'Installer le moteur API' : 'Installer le CLI officiel';
    el('compte').textContent=!pret?'Installation facultative via npm. Tu peux déjà préparer un extrait.':
      api?'La clé reste dans le dossier du moteur.':'Connexion par navigateur. Les crédits de cet espace seront utilisés.';
    commandes();
  }
  champ('acces').onchange=()=>{message();acces();};
  function voirAcces() {
    if (!actif() || el('paiement').hidden) return;
    const colonne=q('.hf-option');
    if (colonne.scrollHeight>colonne.clientHeight) colonne.scrollTop=colonne.scrollHeight;
    else el('paiement').scrollIntoView({block:'nearest'});
    el('paiement').querySelector('select:enabled, button:enabled:not([hidden])')?.focus({preventScroll:true});
  }
  el('voir-acces').onclick=voirAcces;
  function montrerCompte(r) {
    el('inscription').hidden=true;
    espaceVerifie=r.espace??null;
    el('espaces').hidden=!!espaceVerifie && r.espaces.length===1;
    champ('espace').innerHTML=option('','Choisir un espace…')+r.espaces.map(e=>option(e.id,e.nom+(e.credits!=null?' · '+nombre(e.credits)+' crédits':''))).join('');
    champ('espace').value=espaceVerifie??'';
    el('choisir-espace').disabled=true;
    el('compte').textContent=espaceVerifie ?
      [r.courriel,r.nom,r.forfait,nombre(r.credits)+' crédits'].filter(Boolean).join(' · ') :
      'Choisis l’espace de facturation à utiliser dans le CLI.';
    message(espaceVerifie?'Compte et espace vérifiés.':'Aucun espace sélectionné.');
  }
  champ('espace').onchange=()=>{
    el('choisir-espace').disabled=!val('espace') || val('espace')===espaceVerifie;
    commandes();
  };
  el('choisir-espace').onclick=()=>occupation(async()=>{
    const r=await appeler('espace',{acces:'cli',espace:val('espace'),confirmer:true});
    if (actif()) montrerCompte(r);
  });
  async function verifier() {
    message('Vérification de la connexion…');
    const r=await appeler('verifier',{acces:val('acces')});
    if (!actif()) return;
    if (!parApi()) return montrerCompte(r);
    el('inscription').hidden=true;
    el('compte').textContent='Clé vérifiée par un devis sans génération.';
    message('Connexion vérifiée.');
  }
  el('verifier').onclick=()=>occupation(verifier);
  el('installer').onclick=()=>occupation(async()=>{
    message('Installation du moteur sur cet ordinateur…');
    await appeler('installer',{acces:val('acces'),confirmer:true});
    await bilan();
    if (actif()) {acces(); message('Installation terminée. '+(parApi()?'Vérifie ta clé locale.':'Tu peux te connecter.'));}
  });
  el('connexion').onclick=()=>occupation(async()=>{
    message('Continue dans la page de connexion Higgsfield.');
    await appeler('connexion');await verifier();
  });
  el('console').onclick=()=>occupation(()=>appeler('console'));
  el('inscription').onclick=ev=>{
    const bouton=ev.target.closest('button[data-lien]');
    if (!ev.isTrusted || !bouton || !actif() || occupe) return;
    api('POST','/api/lien',{url:bouton.dataset.lien}).catch(err=>{if (actif()) message(err.message,true);});
  };
  el('cle').onclick=()=>occupation(async()=>{
    await appeler('cle'); message('Renseigne HF_CREDENTIALS dans le fichier .env.local du moteur, puis clique sur Vérifier.');
  });

  function apercusPrets() {
    if (!travail || (travail.extrait && (v.error || v.readyState<2 || !v.videoWidth))) return false;
    const refs=[...el('photos').querySelectorAll('img')];
    return refs.length===travail.photos && refs.every(i=>i.complete && i.naturalWidth>0);
  }
  function commandes() {
    if (!actif() || !etat) return;
    const choix=etape==='choix',local=etape==='local',fini=etape==='fini';
    const z=estZone(),m=modele();
    const d=num('secondes'),facture=Math.max(4,Math.ceil(d));
    const unite=parApi()?'$':'crédits';
    const valide=m && val('consigne').trim() && (!z || (cadres.debut && val('media'))) && (m.plan || images.length);
    el('reglages').disabled=occupe || !choix;
    el('raccord').disabled=occupe;
    el('reglages').hidden=el('paiement').hidden=fini || etape==='attente';
    el('resume').hidden=!el('reglages').hidden;
    el('paiement').disabled=occupe || !(choix || local);
    champ('acces').disabled=!choix;
    el('voir-acces').hidden=!(choix || local);
    el('voir-acces').disabled=occupe;
    el('voir-acces').textContent=parApi()?'Accès · Clé API':'Accès · Mon compte';
    for (const b of f.querySelectorAll('[data-outil]')) b.disabled=occupe || (b.dataset.outil!=='debut' && !cadres.debut);
    el('effacer').disabled=occupe || !cadres[outils];
    el('modifier').hidden=choix || etape==='envoi';
    el('modifier').textContent=fini || etape==='attente'?'Nouvel effet':'Modifier';
    el('modifier').disabled=occupe;
    champ('plan').disabled=occupe || !['choix','fini','interrompu','attente'].includes(etape);
    champ('proposition').disabled=occupe || !choix;
    el('importer').hidden=!fini || !projet;
    el('fichier').hidden=!fini;
    el('fichier').disabled=occupe;
    el('importer').disabled=occupe || !!resultat?.importe;
    el('importer').textContent=resultat?.importe?'Ajouté aux rushs':'Ajouter aux rushs';
    el('poser').hidden=!fini || !cible;
    el('poser').disabled=occupe;
    el('poser').textContent='Poser sur '+(cible?.plan??'');
    el('action').hidden=!['choix','local','devis'].includes(etape);
    const changementEspace=!parApi() && !el('espaces').hidden && (!espaceVerifie || espaceVerifie!==val('espace'));
    champ('accord').disabled=occupe || !local || !apercusPrets();
    el('action').disabled=occupe || (choix && !valide) || (local && (champ('accord').disabled || !champ('accord').checked || !etat[val('acces')] || changementEspace)) || (etape==='devis' && !devis?.suffisant);
    el('action').textContent=etape==='devis'?(devis?.suffisant?'Générer pour '+nombre(devis.prix)+' '+devis.unite:'Solde insuffisant'):
      local?'Envoyer et obtenir le prix':z?'Préparer l’extrait':images.length?'Préparer les photos':'Préparer le plan';
    el('accord').hidden=!local;
    el('etape').textContent=({choix:'1 / 3 · Préparation',local:'2 / 3 · Vérification',devis:'3 / 3 · Autorisation',envoi:'Envoi',attente:'Génération',fini:'Résultat local',interrompu:'Interruption'})[etape];
    el('reste').textContent=etat.essai && parApi() ? nombre(etat.reste)+' $ restants sur les 5 $ de l’essai' : 'Originaux conservés · Aucun achat automatique';
    const tarif=m?.[val('mode')]?.[val('qualite')];
    el('estimation').textContent= (fini || etape==='attente') && resultat ? (resultat.local?'Raccord local · 0 $':resultat.prix!=null?'Devis · '+nombre(resultat.prix)+(resultat.acces==='cli'?' crédits':' $'):'') :
      etape==='devis' ? 'Devis · '+nombre(devis.prix)+' '+unite :
      parApi() && tarif && d>0 && d<=10 ? 'Estimation · '+nombre(Math.round(tarif*facture*1e6)/1e6)+' $ pour '+facture+' s' : 'Prix en '+unite+' avant génération';
    if (choix) {
      const aide=outils==='protection'?'Trace la zone à préserver. Elle sera noire sur tout l’extrait envoyé et gardera l’image du rush au retour.':
        outils==='fin'?'Trace la position à la fin du geste. Le masque se déplace en ligne droite entre les deux cadres.':
        'Trace le cadre de départ. Si l’objet bouge, règle aussi « Fin ». Utilise « Protéger » pour exclure une zone fixe.';
      el('aide').textContent=z ?
        (val('media') ? aide+(d<facture?' La copie passe de '+temps(d)+' à '+temps(facture)+' pour l’envoi, puis retrouve sa durée.':'') : 'Choisis un rush pour délimiter le passage à retoucher.') :
        'Tu pourras vérifier le texte et les photos avant de les envoyer à Higgsfield.';
    } else if (local) {
      el('aide').textContent=(travail.extrait?'Regarde toute la copie muette. Le rectangle envoyé couvre le mouvement du masque. '+(travail.hdr?'Copie convertie en SDR. ':''):'')+
        'Le devis transmet déjà les éléments à Higgsfield. Le son reste ici.';
      const envoyes=[travail.extrait?'l’extrait muet de '+temps(travail.secondes):'',travail.photos?travail.photos+(travail.photos>1?' photos':' photo'):'','la description'].filter(Boolean);
      el('droits').textContent='J’ai vérifié les droits et j’autorise l’envoi à Higgsfield des éléments suivants — '+envoyes.join(', ')+'.';
    } else if (fini) {
      el('aide').textContent=comparaison?'Déplace le curseur pour comparer au rush. Vérifie les contours et les mouvements à plusieurs instants.':'Regarde le plan en entier avant de l’utiliser.';
    } else el('aide').textContent=etape==='devis'?'Le tarif sera vérifié juste avant la génération. Une modification bloque l’achat.':'';
  }
  async function bilan(id) {
    try {etat=await appeler('etat');}
    catch(e) {
      if (/Route inconnue|Introuvable|Erreur 404/i.test(e.message)) {
        throw new Error('Une ancienne version de Dérush est encore ouverte. Termine ton travail, ferme les fenêtres de Dérush puis relance l’application.');
      }
      throw e;
    }
    if (!Array.isArray(etat?.modeles) || !Array.isArray(etat?.historique)) {
      etat=null;
      throw new Error('Cette fenêtre utilise encore le premier essai. Rouvre Dérush depuis son raccourci habituel.');
    }
    if (!actif()) return;
    const noms={attente:'À reprendre',fini:'Terminé',annule:'Annulé',echec:'Échec',modere:'Modéré',envoi:'À vérifier'};
    const creer=inscription('higgsfield',{ok:etat.compte_verifie},etat.liensAffilies,esc);
    el('inscription').innerHTML=creer;
    el('inscription').hidden=!creer;
    if (etat.exemple) etat.historique.push({id:'exemple',etat:'fini',modele:'seedance25',secondes:5});
    champ('plan').innerHTML=option('','Mes rendus ('+etat.historique.length+')')+etat.historique.map(r=>{
      const nom=etat.modeles.find(m=>m.id===r.modele)?.nom;
      const date=new Date(r.date).toLocaleString('fr-FR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
      return option(r.id,r.id==='exemple'?'Coucher de soleil · 5 s':(r.local?'Raccord':noms[r.etat])+' · '+nom+' · '+(r.passage?.media??'Plan')+' · '+date);
    }).join('');
    champ('plan').value=id || '';
    el('plans').hidden=!etat.historique.length;
    el('idees').hidden=!etat.idees.length;
    champ('proposition').innerHTML=option('','Propositions ('+etat.idees.length+')')+etat.idees.map(i=>option(i.id,
      (i.media?i.media+' · '+temps(i.debut):'Nouveau plan')+' · '+i.consigne.slice(0,55))).join('');
  }
  function resume(r) {
    const m=etat.modeles.find(m=>m.id===r.modele), p=r.passage;
    const details=p ? `<small>ORIGINAL</small><strong>${esc(media(p.media)?.nom || p.media)}</strong>
      <span>${temps(p.debut)} → ${temps(p.debut+p.secondes)}</span>` : '';
    el('resume').innerHTML=`<small>${p?'RETOUCHE':'PLAN CRÉÉ'}</small><strong>${esc(m.nom)}</strong>
      <span>${temps(p?.secondes??r.secondes)} · ${r.local?'Variante locale':r.acces==='cli'?'Compte Higgsfield':'API'}</span>${details}
      <small>À VÉRIFIER</small>
      <p>${p?'Observe les bords, les ombres et les points de contact. Vérifie que le mouvement reste naturel et que les visages sont préservés.':'Vérifie les détails, les mouvements et le cadrage.'}</p>
      ${p?'<p>La piste sonore provient du rush. Le calque est muet pour éviter de doubler le son.</p>':''}`;
  }

  function reglerRaccord(options) {
    const b=el('raccord');
    b.hidden=!options;
    f.classList.toggle('hf-ajuster',!!options);
    if (!options) return;
    const points=options.points.map(p=>[...p]);
    const curseurs=[
      ['fondu','Contour progressif',0,30],['retrait','Resserrer le masque',0,30],
      ['lumiere','Luminosité',-20,20],['saturation','Saturation',50,150],['force','Opacité',1,100],
      ['x','Décalage horizontal',-100,100],['y','Décalage vertical',-100,100],
    ];
    const controle=([id,nom,min,max])=>`<label class="hf-parametre">${nom}
      <input type="range" min="${min}" max="${max}" name="${id}Local" value="${options[id]??0}"><output></output></label>`;
    b.innerHTML=`<h4>Raccord local</h4>
      ${curseurs.slice(0,5).map(controle).join('')}
      <div class="hf-liens" data-reperes>${['Début','Milieu','Fin'].map((titre,i)=>`<button class="btn petit" data-point="${i}">${titre}</button>`).join('')}</div>
      ${curseurs.slice(5).map(controle).join('')}
      <small>Aligne l’effet sur trois images du geste. Applique les réglages pour voir une nouvelle version, sans envoi ni dépense.</small>
      <div class="hf-liens"><button class="btn petit" data-retablir>Réinitialiser</button>
        <button class="btn petit" data-affiner>Créer une variante locale</button></div>`;
    let repere=0;
    function afficher() {
      for (const [id] of curseurs) {
        const c=champ(id+'Local');
        c.nextElementSibling.textContent=(id==='x'||id==='y'?nombre(Number(c.value)/10):c.value)+' %';
      }
      for (const x of b.querySelectorAll('[data-point]')) x.setAttribute('aria-pressed',String(Number(x.dataset.point)===repere));
    }
    function choisir(i,aller=true) {
      repere=i;
      champ('xLocal').value=points[i][0];champ('yLocal').value=points[i][1];
      if (aller) positionner(i/2);
      afficher();
    }
    for (const x of b.querySelectorAll('[data-point]')) x.onclick=()=>choisir(Number(x.dataset.point));
    b.oninput=()=>{
      points[repere]=[num('xLocal'),num('yLocal')];
      afficher();
    };
    choisir(0,false);
    el('retablir').onclick=()=>reglerRaccord(options);
    el('affiner').onclick=()=>occupation(async()=>{
      v.pause();
      const vue={zoom:val('zoom'),part:val('part'),temps:num('temps'),centre:[...centre]};
      const reglages=Object.fromEntries(curseurs.slice(0,5).map(([id])=>[id,num(id+'Local')]));
      message('Calcul du raccord sur cet ordinateur…');
      const r=await appeler('affiner',{id:resultat.id,reglages:{...reglages,points}});
      if (!actif()) return;
      await bilan(r.id);
      if (!actif()) return;
      await ouvrirResultat(etat.historique.find(e=>e.id===r.id),vue);
      message('Variante locale prête. La première version est conservée dans Mes rendus.');
    });
  }
  function nettoyer() {
    liberer();reglerRaccord(null);
    travail=devis=resultat=cible=null;
    champ('accord').checked=false;champ('plan').value='';
    el('photos').replaceChildren();el('photos').hidden=true;
    message();
  }
  function modifier() {
    const brouillon=travail?.id;
    if (brouillon && ['local','devis','interrompu'].includes(etape)) appeler('abandonner',{id:brouillon}).catch(()=>{});
    nettoyer();etape='choix';
    const selectionnee=cadres;
    reglages();
    cadres=selectionnee;
    if (estZone()) apercuCadres();
    commandes();
  }
  async function ouvrirResultat(r,vue=null) {
    if (!r) return modifier();
    nettoyer();
    resultat=r;champ('plan').value=r.id;resume(r);
    if (r.etat!=='fini') {
      if (r.etat==='attente') {
        etape='attente';
        montrer(null,'Suivi du rendu');
        el('vide').innerHTML='<strong>Génération en cours</strong><small>Tu peux fermer cette fenêtre et reprendre le suivi dans Mes rendus.</small>';
        message('Vérification de la demande existante…');
        minuteur=setTimeout(()=>suivre(r.id),500);
      } else {
        etape='interrompu';
        montrer(null,'Rendu indisponible');
        el('vide').innerHTML='<strong>Aucune vidéo confirmée</strong>';
        message(r.etat==='envoi'?'Envoi non confirmé. Consulte tes demandes dans Higgsfield avant de recommencer.':'Cette demande a été arrêtée. Aucune nouvelle génération lancée.',true);
      }
      return;
    }
    const url=await local(r.id,'plan');
    if (!actif()) return;
    etape='fini';
    const configuration=r.passage?await appeler('raccord',{id:r.id}).catch(()=>null):null;
    if (!actif()) return;
    const m=configuration?.source ? media(r.passage.media) : null;
    if (m) reglerRaccord(configuration.reglages);
    cible=m?cibleHiggsfield(segments(),r.passage,selection?.plan):null;
    montrer(url,m?'Avant / après':'Plan enregistré',false,m?.id,vue);
    if (r.passage && !m) return message('Le rush ou la génération d’origine est indisponible. Ce plan reste consultable et importable.',true);
    message(cible?'Pose un calque muet sur le plan '+cible.plan+' ou garde la retouche dans les rushs.':
      r.passage?'Pour superposer directement la retouche, ouvre le plan correspondant à vitesse normale.':'Plan disponible sur cet ordinateur.');
  }
  champ('plan').onchange=()=>occupation(()=>ouvrirResultat(etat.historique.find(r=>r.id===val('plan'))));
  async function suivre(id) {
    if (!actif() || etape!=='attente' || resultat?.id!==id) return;
    try {
      const fin=await appeler('suivre',{id});
      if (!actif() || etape!=='attente' || resultat?.id!==id) return;
      if (fin.attente) {minuteur=setTimeout(()=>suivre(id),6500);return;}
      if (!fin.pret) throw new Error(fin.message || 'Résultat non confirmé.');
      await occupation(async()=>{
        await bilan(id);
        const r=etat.historique.find(x=>x.id===id);
        if (!r || r.etat!=='fini') throw new Error('Résultat local non vérifié.');
        await ouvrirResultat(r);
      });
    } catch(e) {
      if (!actif() || resultat?.id!==id) return;
      etape='interrompu';
      await bilan().catch(()=>{});
      message(e.message+' Consulte Mes rendus avant tout nouvel envoi.',true);
    }
    commandes();
  }
  async function importer(appliquer) {
    const r=resultat;
    if (!r.importe) {
      const ajout=await appeler('importer',{id:r.id});
      await rafraichir();
      if (!actif() || !media(ajout.media)) throw new Error('Rouvre la vidéo pour vérifier l’import.');
      r.importe=ajout.media;
      if (!ajout.source && r.passage) {cible=null;reglerRaccord(null);}
    }
    if (appliquer) {
      const source=await appeler('raccord',{id:r.id});
      if (!source.source || !actif()) throw new Error('La source a changé, aucun calque posé.');
      const actuelle=cibleHiggsfield(segments(),r.passage,selection?.plan);
      if (!actuelle || actuelle.signature!==cible?.signature) throw new Error('Le plan a changé. La retouche reste dans les rushs.');
      poser(r.importe,cible);fermeture=true;
    } else message('Plan ajouté aux rushs sous le numéro '+r.importe+'.');
  }
  el('importer').onclick=()=>occupation(()=>importer(false));
  el('fichier').onclick=()=>occupation(()=>appeler('montrer',{id:resultat.id}));
  el('poser').onclick=async()=>{await occupation(()=>importer(true));if(fermeture)fermerFeuille();};
  el('modifier').onclick=modifier;
  async function preparer() {
    v.pause();message('Préparation sur cet ordinateur…');
    const donnees=Object.fromEntries(['acces','mode','modele','cadre','media','consigne','qualite','forme'].map(n=>[n,val(n)]));
    if (estZone()) {
      donnees.zone=cadres.debut;donnees.finZone=cadres.fin;donnees.protection=cadres.protection;
      donnees.fondu=num('fondu');donnees.debut=num('debut');
    }
    travail=await appeler('preparer',{...donnees,images,secondes:num('secondes')});
    if (!actif()) return;
    const url=travail.extrait ? await local(travail.id,'extrait'):null;
    const refs=[];
    for (let i=1;i<=travail.photos;i++) {
      const img=document.createElement('img');img.alt='Référence '+i;
      img.onload=commandes;
      img.onerror=()=>{if (actif() && img.isConnected) {message('Une photo ne peut pas être vérifiée. Remplace-la avant l’envoi.',true);commandes();}};
      img.src=await local(travail.id,'reference-'+i);refs.push(img);
    }
    if (!actif()) return;
    etape='local';champ('accord').checked=false;
    montrer(url,url?'Extrait muet · avant envoi':'Éléments à envoyer');
    if (!url) {
      el('vide').innerHTML='<strong>Plan de '+temps(travail.secondes)+' · '+esc(val('cadre'))+'</strong><small></small>';
      el('vide').querySelector('small').textContent=val('consigne');
    }
    el('photos').replaceChildren(...refs);el('photos').hidden=!refs.length;
    message(etat[val('acces')]?'Aucun élément envoyé.':'Aucun élément envoyé. Installe l’accès choisi pour continuer.');
  }
  el('action').onclick=evenement=>occupation(async()=>{
    if (etape==='choix') return preparer();
    if (etape==='local') {
      if (!champ('accord').checked || !apercusPrets()) return;
      v.pause();message('Transfert des éléments vérifiés et calcul du prix…');
      try {
        devis=await appeler('devis',{id:travail.id,autoriser:true,espace_facturation:espaceVerifie});
        if (actif()) el('inscription').hidden=true;
        etape='devis';
        const solde=(devis.espace?' · '+devis.espace:'')+(devis.disponible!=null?' · '+nombre(devis.disponible)+' '+devis.unite+' disponibles':'');
        message((devis.bareme?'Barème avant remises · ':'Devis · ')+nombre(devis.prix)+' '+devis.unite+solde+'. Aucune génération lancée.',!devis.suffisant);
      } catch(e) {etape='interrompu';throw e;}
      return;
    }
    if (etape==='devis') {
      if (evenement.detail>1) return;
      const id=travail.id;
      etape='envoi';message('Envoi de la demande confirmée…');commandes();
      try {
        await appeler('generer',{id,prix:devis.prix,bon:devis.bon,confirmer:true});
        if (!actif()) return;
        await bilan(id);
        if (!actif()) return;
        const r=etat.historique.find(x=>x.id===id);
        if (!r) throw new Error('Suivi temporairement indisponible.');
        await ouvrirResultat(r);
      } catch(e) {etape='interrompu';await bilan().catch(()=>{});throw e;}
    }
  });
  f.avantFermeture=()=>{
    if (occupe) {message('Attends la fin de cette opération.');return false;}
    observer.disconnect();
    if (travail?.id && ['local','devis','interrompu'].includes(etape)) appeler('abandonner',{id:travail.id}).catch(()=>{});
    v.onloadedmetadata=v.onloadeddata=v.onplay=v.onpause=v.onseeking=v.onseeked=v.onerror=avant.onloadedmetadata=null;
    liberer();
  };
  function reprendreIdee(i) {
    if (!i) return;
    champ('mode').value=i.media?'zone':'plan';
    champ('idee').value='libre';
    if (i.media) champ('media').value=i.media;
    champ('secondes').value=i.secondes;
    reglages({debut:i.debut,fin:i.debut+i.secondes});
    modeles(i.modele);
    champ('consigne').value=i.consigne;
    images=i.images.filter(id=>photos.some(m=>m.id===id));references();
    if (i.zone) {cadres={debut:i.zone,fin:i.finZone,protection:i.protection};apercuCadres();}
    message('Proposition du monteur. Vérifie le passage, les cadres et les références.');
    commandes();
  }
  champ('proposition').onchange=()=>reprendreIdee(etat.idees.find(i=>i.id===val('proposition')));
  el('fermer').onclick=fermerFeuille;
  el('retour').onclick=()=>{if (f.avantFermeture()!==false) retour();};
  await occupation(async()=>{
    await bilan();
    if (!actif()) return;
    champ('acces').value=!etat.api && etat.cli?'cli':'api';
    champ('mode').value=selection && videos.some(m=>m.id===selection.id)?'zone':'plan';
    if (estZone()) champ('media').value=selection.id;
    if (projet?.sortie?.hauteur>projet?.sortie?.largeur) champ('cadre').value='9:16';
    acces();reglages(selection);
    if (connexion) {
      // À la première ouverture le style peut arriver après le bilan du moteur.
      const cadrer=()=>requestAnimationFrame(voirAcces);
      if (style.sheet) cadrer();
      else style.addEventListener('load',cadrer,{once:true});
    }
    if (idee) reprendreIdee(idee);
    else if (etat.exemple && !projet) await ouvrirResultat(etat.historique.find(r=>r.id==='exemple'));
  });
}
