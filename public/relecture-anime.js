// Les vues proviennent du fichier livré. Un clic retrouve l’image et le dessin d’origine.
import {lecteurAnime} from './lecture-anime.js';
import {loupeAnime} from './loupe-anime.js';
import {durees} from './poses-anime.js';

export function relectureAnime(o,r,p,{revenir,exporter,agir,reporter}){
  const cadre=o.lire('[data-an-review]'),{esc,ic,temps}=o;
  const {bilan:b,planche:s}=r,d=durees(p.dessins);
  const position=(i,n)=>n===1?0:i*100/(n-1);
  cadre.innerHTML=`<header class="an-entete">
    <button class="btn petit" data-relire="retour">${ic('retour')} Feuille</button>
    <h4>${esc(p.nom)}</h4><small>${b.largeur} × ${b.hauteur} · ${b.fps} i/s</small>
    </header>
    <div class="an-deux">
      <div>
        <div class="an-lecteur"><div class="an-ecran">
        <video playsinline controls class="an-film" src="/apercu-realisation?id=${encodeURIComponent(r.id)}&amp;j=${encodeURIComponent(o.jeton)}"></video>
        <div data-an-loupe hidden tabindex="0" role="group" aria-label="Déplace le cadre sur l’image au pointeur ou avec les flèches"></div></div></div>
        <div class="an-ligne an-reperes">
          <div class="an-actions"><button title="Image précédente" aria-label="Image précédente" class="an-outil" data-relire="moins">${ic('img-moins')}</button>
            <button title="Image suivante" aria-label="Image suivante" class="an-outil" data-relire="plus">${ic('img-plus')}</button></div>
          <b data-indice-film></b>
          <div class="an-actions"><button type="button" class="btn petit" data-relire="loupe" aria-pressed="false">Loupe</button>
            <button class="btn petit" data-relire="dessin">Retoucher</button></div>
        </div>
        <div data-an-details hidden>
          <small>Déplace le cadre sur l’image ou utilise les flèches.</small>
          <div class="an-details">
            <div><canvas width="600" height="338" data-an-original></canvas><small>Pixels du dessin</small></div>
            <div><canvas width="600" height="338" data-an-final></canvas><small>Film${b.anime4k?' · Anime4K':b.largeur>512?' · Classique':''}</small></div>
          </div>
        </div>
      </div>
      <div class="an-regie an-reglages an-controle">
        <h5>Relecture</h5>
        <small>${b.images} images décodées · ${temps(b.duree)}<br>${b.audio?'Son stéréo · 48 kHz':'Sans son'}${b.anime4k?' · Anime4K':''}</small>
        <div class="an-vues" style="--colonnes:${s.colonnes}">${s.vues.map((x,i)=>`<button data-an-vue="${x.image}" type="button" aria-label="Aller à l’image ${x.image+1}" title="Dessin ${x.dessin} · ${temps(x.seconde)}"
          style="background-size:${s.colonnes*100}% ${s.lignes*100}%;background-position:${position(i%s.colonnes,s.colonnes)}% ${position(Math.floor(i/s.colonnes),s.lignes)}%"></button>`).join('')}</div>
        <small>Choisis une vue. Vérifie le contour, les raccords et le son à vitesse normale.</small>
        <button class="btn petit" data-relire="export">${ic('dossier')} Conserver le film et la scène</button>
        <button class="btn petit principal" data-relire="poser">${ic('plus')} Créer une nouvelle vidéo</button>
      </div>
    </div>
    <div data-an-confirmation class="an-proposition" hidden>
      <p>Créer « ${esc(p.nom)} » avec le plan${b.audio?' et sa piste de son séparée':''} ? La vidéo actuelle reste disponible.</p>
      <div class="an-actions"><button class="btn petit" data-relire="non">Annuler</button>
      <button class="btn petit principal" data-relire="oui">Créer la vidéo</button></div>
    </div>
    <div class="an-relecture">
      <div class="an-ligne"><input maxlength="320" aria-label="Remarque de relecture" placeholder="Indique ce qui est à corriger sur cette image…" data-annotation>
      <button class="btn petit" data-relire="noter">Noter ici</button></div>
      <div data-remarques></div>
      <div data-an-report hidden>
        <button class="btn petit" data-relire="reporter">Garder sur la feuille</button>
        <small>Les remarques suivront leurs dessins dans le plan et ses copies. Enregistre la feuille pour les retrouver.</small>
      </div>
      <small>Rendu et remarques disponibles pendant une heure, jusqu’à la prochaine modification. « Conserver » en garde une copie dans le projet.</small>
    </div>`;
  cadre.hidden=false;
  const lire=s=>cadre.querySelector(s),film=lire('video'),champ=lire('[data-annotation]');
  const clic=(id,fn)=>lire('[data-relire='+id+']').onclick=()=>agir(fn);
  const {indice,viser}=lecteurAnime(lire('.an-lecteur'),b,pointage);
  loupeAnime(lire,film,()=>p.dessins[d.indice(indice())].image);
  function pointage(n){
    lire('[data-indice-film]').textContent='Image '+(n+1)+' · Dessin '+(d.indice(n)+1);
    for(const v of cadre.querySelectorAll('[data-an-vue]'))v.setAttribute('aria-current',String(Number(v.dataset.anVue)===n));
  }
  film.onerror=()=>{if(cadre.isConnected&&cadre.contains(film))o.statut('Lecture impossible. Recalcule le film si l’aperçu a expiré.',true);};
  for(const v of cadre.querySelectorAll('[data-an-vue]')){
    v.style.backgroundImage='url("data:image/jpeg;base64,'+s.jpeg+'")';
    v.onclick=()=>viser(Number(v.dataset.anVue));
  }
  clic('moins',()=>viser(indice()-1));clic('plus',()=>viser(indice()+1));
  champ.onfocus=()=>film.pause();
  function remarques(){
    const zone=lire('[data-remarques]');
    lire('[data-an-report]').hidden=!r.notes.length;
    zone.innerHTML=r.notes.map(n=>`<div class="an-ligne"><button class="an-note" data-debut="${n.image}">
      <b>${temps(n.seconde)} · Dessin ${n.dessin}</b> ${esc(n.texte)}</button><button class="an-outil" data-oter="${n.image}" aria-label="Retirer la remarque">${ic('fermer')}</button></div>`).join('');
    for(const b of zone.querySelectorAll('[data-debut]'))b.onclick=()=>viser(Number(b.dataset.debut));
    for(const b of zone.querySelectorAll('[data-oter]'))b.onclick=()=>agir(()=>noter(Number(b.dataset.oter),''));
  }
  async function noter(image,texte){
    const x=await o.demander('anime-annoter',{id:r.id,revision:r.revision,image,texte});
    if(!o.actif())return;
    r.notes=x.notes;remarques();champ.value='';
  }
  clic('noter',async()=>{
    film.pause();
    if(!champ.value.trim())throw Error('Écris ta remarque avant de la placer.');
    await noter(indice(),champ.value.trim());
  });
  clic('reporter',()=>reporter(r.notes));
  clic('retour',()=>revenir());
  clic('dessin',()=>revenir(d.indice(indice())));
  clic('export',()=>{film.pause();return exporter();});
  const confirmation=lire('[data-an-confirmation]');
  clic('poser',()=>{
    film.pause();confirmation.hidden=false;
    confirmation.scrollIntoView({block:'nearest'});
  });
  clic('non',()=>{confirmation.hidden=true;});
  clic('oui',async()=>{
    film.pause();
    await o.changerVideo({action:'anime-poser',revision:r.revision,id:r.id,confirme:true,...o.donnees()});
    o.fermer();o.note('Le dessin animé est ouvert sur une nouvelle vidéo.');
  });
  remarques();
}
