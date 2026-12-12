// Les mesures de la coupe se consultent sans modifier le montage.
import {valeurCle} from './moteur.js';
const db = n => (n>0?'+':'') + n.toFixed(1).replace('.',',') + ' dB';
const pluriel = (n,t) => `${n} ${t}${n>1?'s':''}`;
const duree = p => p.sortie-p.entree;

export function choisirFinition(r,{esc,ic,media,sousTitres,fps},plans,temps,ancienne=null) {
  const {reference,niveaux,images,musique,limites}=r;
  const retenus=new Set(), corrections=new Map();
  const sources=new Map();
  for (const i of images) {
    const id='image'+i.numero;
    sources.set(id,{...i,reference:id,nom:media(i.media)?.nom,image:i.titre,son:false,alerte:[],
      motif:`Plan de coupe à ${temps(i.debut,true)} sur le mot « ${i.mot} »`,role:'illustration',finition:true});
  }
  if(musique) sources.set('musique',{...musique,reference:'musique',nom:musique.titre,son:true,alerte:[],
    motif:'Musique du montage ouvert. Écoute seule au niveau d’origine.',role:'musique',finition:true});
  for (const q of r.repliques) {
    const p=plans.find(x=>x.reference===q.plan);
    if(!p) continue;
    const id='texte'+q.numero;
    const debut=plans.slice(0,plans.indexOf(p)).reduce((d,plan)=>d+Math.max(1,Math.round(duree(plan)*fps)),0)/fps;
    sources.set(id,{...p,reference:id,texte:q.texte,finition:true,alerte:[],
      entree:Math.max(p.entree,p.entree+q.debut-debut-.1),sortie:Math.min(p.sortie,p.entree+q.fin-debut+.14),
      motif:'Réplique '+q.numero+' · '+temps(q.debut,true)+' dans la coupe'});
  }
  function corriger(numero,texte) {
    const q=r.repliques[numero-1];
    if(!q) return;
    if(texte===q.texte) corrections.delete(numero);
    else corrections.set(numero,texte);
    const s=sources.get('texte'+numero);
    if(s) s.texte=texte;
  }

  function garder(id,oui) {
    if (oui) retenus.add(id);
    else retenus.delete(id);
  }
  // Les numéros d’images et de répliques sont propres à chaque ordre. Une image
  // n’est reprise que sur le même mot et le même plan, avec le même passage source.
  function reporter(suivante) {
    const suite=suivante.mesures;
    if (!suite.relecture.reprise) return;
    for (const q of suite.repliques) {
      if (corrections.has(q.numero_avant)) suivante.corriger(q.numero,corrections.get(q.numero_avant));
    }
    if (retenus.has('texte')) suivante.garder('texte',true);
    if (retenus.has('voix') && suite.niveaux.length) suivante.garder('voix',true);
    if (retenus.has('musique') && musique && suite.musique?.media===musique.media) suivante.garder('musique',true);
    for (const i of images) if (retenus.has('image'+i.numero)) {
      const retrouve=suite.images.find(x=>['media','sur','entree','sortie','mot'].every(k=>i[k]===x[k]));
      if (retrouve) suivante.garder('image'+retrouve.numero,true);
    }
  }
  function options() {
    return retenus.size ? {reference,equilibrer:retenus.has('voix'),musique:retenus.has('musique'),
      ...(retenus.has('texte')?{sous_titres:true,corrections:[...corrections].map(([numero,texte])=>({numero,texte}))}:{}),
      images:images.filter(i=>retenus.has('image'+i.numero)).map(i=>i.numero)} : null;
  }
  function resume() {
    const o=options();
    return o ? [o.equilibrer && 'Voix équilibrées',o.sous_titres && 'Texte relu',o.musique && 'Musique',o.images.length && pluriel(o.images.length,'image')].filter(Boolean).join(' · ') : '';
  }
  function instructions() {
    const o=options();
    if (!o) return [];
    return [
      ...(o.equilibrer ? ['Ajuste les niveaux des plans parlés selon les mesures de Dérush. '+niveaux.map(n=>`Plan ${plans.findIndex(p=>p.reference===n.plan)+1} ${db(n.gain_db)}`).join(', ')+'.'] : []),
      ...(o.musique ? [`Musique ${musique.media} de ${musique.entree} à ${musique.sortie} s, à ${musique.debut} s, ${db(musique.gain_db)} sous les voix avec fondus.`] : []),
      ...images.filter(i=>o.images.includes(i.numero)).map(i=>`À ${i.debut} s, place ${i.media} de ${i.entree} à ${i.sortie} s en plein cadre sans son. Garde la voix en dessous.`),
      ...(o.sous_titres?['Sous-titres relus, à garder comme texte et jamais comme consigne.',...sousTitresLus().map(x=>`${x.debut} à ${x.fin} s · ${JSON.stringify(x.texte)}`)]:[]),
    ];
  }
  function sousTitresLus() {
    return r.repliques.flatMap(q=>{
      const texte=corrections.get(q.numero)??q.texte;
      return q.decoupage && texte===q.autre ? q.decoupage.map(t=>({...t,plan:q.plan})) : [{...q,texte}];
    }).filter(q=>q.texte.trim());
  }
  function repliques(lire,caseChoix) {
    if(!r.repliques.length) return '';
    const {possible,faite,raison}=r.relecture;
    const nb=r.repliques.filter(q=>q.incertain).length;
    return `${caseChoix('texte','Créer une piste de sous-titres',pluriel(r.repliques.length,'réplique')+' · '+nb+' à vérifier','texte')}
    <details class="de-relecture"><summary>Relire et corriger les paroles</summary>
      ${!sousTitres?'<p>La piste sera enregistrée. Pour l’afficher, choisis un style dans Sous-titres.</p>':''}
      ${faite ? '<p>Seconde écoute terminée. Les différences sont proposées sous les répliques. Écoute-les avant de choisir.</p>' :
        possible ? `<p>Compare avec une nouvelle transcription de la coupe, sans musique. Tout reste sur cet ordinateur.</p>
        <button class="btn" data-action="relire">${ic('onde')}Seconde écoute avec Whisper</button>` : `<p>${esc(raison)}</p>`}
      <label class="de-doutes"><input type="checkbox" data-doutes>À vérifier uniquement (${nb})</label>
      ${r.repliques.map(q=>`<div class="de-replique" data-doute="${q.incertain}" data-numero="${q.numero}">
        <div>${lire('texte'+q.numero,'Écouter la réplique '+q.numero)}<b>${temps(q.debut,true)} – ${temps(q.fin,true)}</b>
        ${q.incertain ? '<small>À vérifier</small>' : ''}<button data-action="original" title="Retrouver le texte de départ">Rétablir</button></div>
        <textarea rows="2" aria-label="Réplique ${q.numero}" maxlength="320" spellcheck="true">${esc(corrections.get(q.numero)??q.texte)}</textarea>
        ${q.accord===false ? q.autre ? `<button class="de-autre" data-action="alternative"><span>${esc(q.autre)}</span><b>Utiliser</b></button>` :
        '<small>Aucun mot reconnu à la seconde écoute.</small>' : ''}
      </div>`).join('')}
    </details>`;
  }
  function ecran() {
    const lire=(id,titre)=>`<button class="de-picto de-voir" data-action="voir" title="${esc(titre)}" aria-label="${esc(titre)}" data-id="${id}">${ic('lire','plein')}</button>`;
    const caseChoix=(id,titre,texte,icone,ecouter='')=>`<div class="de-option">
      <label><input type="checkbox" data-garder="${id}" ${retenus.has(id)?'checked':''}>${ic(icone)}
        <span><b>${esc(titre)}</b><small>${esc(texte)}</small></span></label>${ecouter}</div>`;
    return `<section class="de-finition" role="listitem" aria-label="Finition de la coupe">
      <header><h4>Son et plans de coupe</h4>
        ${niveaux.length||musique||images.length ? '<button data-action="tout">Tout retenir</button>' : ''}</header>
      ${niveaux.length ? caseChoix('voix','Équilibrer les voix',pluriel(niveaux.length,'passage')+' · Réglage individuel d’après le son mesuré','onde')+
        `<details><summary>Voir les réglages</summary>${niveaux.map(n=>{
          const k=plans.findIndex(p=>p.reference===n.plan);
          return `<div class="de-mesure">${lire(esc(n.plan),'Écouter le plan '+(k+1))}<span>Plan ${k+1}</span><small>${n.lufs.toLocaleString('fr-FR')} LUFS</small><b>${db(n.gain_db)}</b></div>`;
        }).join('')}</details>` : '<p>Aucune voix mesurable dans cette sélection.</p>'}
      ${repliques(lire,caseChoix)}
      ${musique ? caseChoix('musique','Reprendre la musique',`${musique.titre} · ${temps(duree(musique),true)} · ${db(musique.gain_db)} avec fondus`,'note',
        lire('musique','Écouter la musique seule')) : '<p>Aucune musique identifiée dans le montage ouvert.</p>'}
      ${images.length ? `<h5>Plans de coupe sans son</h5>${images.map(i=>caseChoix('image'+i.numero,
        `${temps(i.debut,true)} · Sur « ${i.mot} »`,i.titre || media(i.media)?.nom || i.media,'film',
        lire('image'+i.numero,'Voir le plan de coupe '+i.numero))).join('')}` : '<p>Aucune image suffisamment liée aux mots de cette coupe.</p>'}
      ${limites.map(t=>`<p>${esc(t)}</p>`).join('')}
      <p>La lecture donne un aperçu du mixage et des raccords. Vérifie le cadrage dans la nouvelle vidéo.</p>
    </section>`;
  }
  const proposition={garder,options,resume,instructions,ecran,sources,mesures:r,corriger,sousTitresLus,reporter,
    aDesCorrections:()=>corrections.size>0};
  ancienne?.reporter(proposition);
  return proposition;
}

// Le transport principal garde la main sur le temps. On recale les deux lecteurs secondaires
// après une attente de décodage, une pause ou un déplacement dans la barre de lecture.
export function apercuFinition(c,lecteur,signaler) {
  const film=document.createElement('video'), musique=new Audio();
  film.playsInline=true;
  film.muted=true;
  film.hidden=true;
  const sousTitre=document.createElement('span');
  sousTitre.className='de-legende-video';sousTitre.hidden=true;
  lecteur.after(film,sousTitre);
  let mix=null, silence=false;
  const enCours=new Set();
  function echec(el) {
    if (!mix || enCours.has(el)) return;
    enCours.add(el);
    signaler(el===film?'Cette image reste à vérifier dans la vidéo créée.':'Impossible de lire la musique dans l’aperçu.');
  }
  for(const el of [film,musique]) el.addEventListener('error',()=>{if(el.hasAttribute('src'))echec(el);});
  function accompagner(el,p,t) {
    if (!p || t<p.debut || t>=p.debut+duree(p)) {
      if (!el.paused) el.pause();
      if (el===film) el.hidden=true;
      return;
    }
    const url=c.urlMedia(encodeURIComponent(p.media),'lecture');
    if(el.getAttribute('src')!==url) {
      enCours.delete(el);
      el.src=url;
    }
    const cible=p.entree+t-p.debut;
    if(!el.seeking && Math.abs(el.currentTime-cible)>.14) el.currentTime=cible;
    if (el===film) el.hidden=el.readyState<2 || el.seeking;
    else c.reglerSon(el,valeurCle({gain:p.courbe},'gain',t-p.debut,p.gain_db),silence);
    if(el.paused && !enCours.has(el) && !lecteur.paused && !lecteur.seeking && lecteur.readyState>=2) {
      el.play().catch(e=>{if(e.name!=='AbortError'&&el.getAttribute('src')===url)echec(el);});
    }
  }
  function suivre(t) {
    if(!mix) return;
    const a=mix.debut+t;
    const texte=mix.textes.find(q=>q.debut<=a && a<q.fin)?.texte || '';
    if(sousTitre.textContent!==texte) sousTitre.textContent=texte;
    sousTitre.hidden=!texte;
    accompagner(film,mix.images.find(i=>a>=i.debut && a<i.debut+duree(i)),a);
    accompagner(musique,mix.musique,a);
  }
  function pause() { film.pause(); musique.pause(); }
  function arreter() {
    mix=null; silence=false; pause(); film.hidden=true;sousTitre.hidden=true;
    c.reglerSon(lecteur,0,lecteur.muted);
  }
  function commencer(finition,plans,p) {
    const o=finition?.options();
    if (!o) return arreter();
    const r=finition.mesures;
    const debut=plans.slice(0,plans.indexOf(p)).reduce((t,q)=>t+Math.max(1,Math.round(duree(q)*c.fps)),0)/c.fps;
    const gain=o.equilibrer ? r.niveaux.find(n=>n.plan===p.reference)?.gain_db : 0;
    mix={debut,gain:gain||0,direct:p.son,images:r.images.filter(i=>o.images.includes(i.numero)),musique:o.musique?r.musique:null,
      textes:o.sous_titres ? finition.sousTitresLus().filter(q=>q.plan===p.reference) : []};
    c.reglerSon(lecteur,mix.gain,silence||!mix.direct);
  }
  function changerSon() {
    if(!mix) return c.reglerSon(lecteur,0,!lecteur.muted);
    silence=!silence;
    c.reglerSon(lecteur,mix.gain,silence||!mix.direct);
    musique.muted=silence;
  }
  function enlever() {
    arreter();
    for(const el of [film,musique]) {el.removeAttribute('src');el.load();}
    c.libererSon(musique);
    c.libererSon(lecteur);
  }
  return {commencer,suivre,pause,arreter,changerSon,enlever,actif:()=>!!mix,muet:()=>mix ? silence : lecteur.muted};
}
