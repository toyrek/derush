import {rubriquesRealisation} from './rubriques-realisation.js';
// Outils ouverts à la demande. Les commandes gardent le projet et la vidéo du clic.
import {realisateur,reactions} from './realisateur.js';
import {inspiration,sourcesRecit} from './inspiration.js';
import {international} from './versions-internationales.js';
import {projectionPrivee} from './projection-privee.js';
import {assistantTournage} from './assistant-tournage.js';
import {protectionFilm} from './protection-film.js';
import {memoireMontage} from './memoire-montage.js';
import {carteTrajet} from './carte-trajet.js';
import {atelierAnime} from './atelier-anime.js';
import {studioMouvement} from './studio-mouvement.js';
import {videoLongue} from './video-longue.js';
const attente=ms=>new Promise(ok=>setTimeout(ok,ms));
const temps=t=>Number(t).toLocaleString('fr-FR',{maximumFractionDigits:2})+' s';
const mois=n=>Math.round(n/104857.6)/10+' Mo';
const rubriques=rubriquesRealisation.map(([id,nom])=>[id,nom,{
  scenario:realisateur,longue:videoLongue,tournage:assistantTournage,reference:inspiration,reactions,plateau:studioMouvement,anime:atelierAnime,carte:carteTrajet,sources:sourcesRecit,apercu,
  retouches,brief,diagnostic,memoire:memoireMontage,protection:protectionFilm,projection:projectionPrivee,international
}[id]]);

export async function ouvrirRealisation(o,onglet='apercu',options={}){
  const {esc,ic,projet,cle,fermer,feuille}=o;
  const P=projet(),c=cle(),v=P.sequence;
  const f=feuille(`<header class="real-tete"><div><h3>Réalisation</h3><span>${esc(P.titre)} · ${esc(P.sequences?.find(x=>x.id===v)?.nom||v)}</span></div>
    <button class="btn" data-fin>Fermer</button></header>
    <div class="real-espace"><nav aria-label="Réalisation">${rubriques.map(([id,nom])=>`<button data-onglet="${id}">${nom}</button>`).join('')}</nav>
    <div class="real-corps"><div class="real-etat" role="status"></div><div class="real-page"></div></div></div>`,true);
  f.classList.add('realisation');
  const message=f.querySelector('.real-etat'),zone=f.querySelector('.real-page');
  const actif=()=>zone.isConnected && cle()===c && projet()?.sequence===v;
  let tour=0,nettoyage=null,travail=null,retenir=null;
  const statut=(texte='',erreur=false)=>{message.textContent=texte;message.classList.toggle('echec',erreur);};
  const bouton=(id,titre,principal=false)=>`<button type="button" class="btn${principal?' principal':''}" data-real="${esc(id)}">${esc(titre)}</button>`;
  const agir=(b,fn)=>{b.addEventListener('click',async ev=>{
    if(!actif())return;
    b.disabled=true;statut();
    try {await fn(ev);} catch(e){if(actif())statut(e.message,true);}
    finally{b.disabled=false;}
  });};
  const cliquer=(id,fn)=>agir(zone.querySelector('[data-real="'+id+'"]'),fn);
  const pause=()=>zone.querySelectorAll('video,audio').forEach(el=>el.pause());
  function nettoyer(){pause();nettoyage?.();nettoyage=null;retenir=null;}
  function garder(fn){retenir=fn;}
  function pret(suite){
    if(!actif()||!retenir?.())return true;
    statut('Des modifications sont en attente. Enregistre-les ou ',true);
    const quitter=document.createElement('button');quitter.className='btn petit';quitter.textContent='Quitter sans enregistrer';
    quitter.onclick=()=>{retenir=null;suite();};message.append(quitter);
    return false;
  }
  const fermerIci=()=>{if(actif())fermer();else if(zone.isConnected)fermer();};
  f.querySelector('[data-fin]').onclick=fermerIci;
  f.avantFermeture=()=>{if(!pret(fermerIci))return false;nettoyer();return true;};
  const donnees=()=>({projet_attendu:c,video_attendue:v});
  const demander=async(action,params={})=>{
    if(!actif())throw Error('Le montage a changé. Rouvre Réalisation.');
    const url=action==='anime-enregistrer'?'/api/realisation-anime':action==='plateau-piece'?'/api/realisation-piece':action==='plateau-archive'?'/api/realisation-archive':'/api/realisation';
    const r=await o.api('POST',url,{...params,action,...donnees()});
    if(!actif())throw Error('Le montage a changé.');
    return r;
  };
  const effectuer=async(action,params,annonce,suivi=null)=>{
    if(travail)throw Error('Un travail est déjà lancé.');
    travail=true;
    const repere=tour;
    try{
      statut(annonce);
      const id=suivi??(await demander(action,params)).travail;
      for(;;) {
        const r=await demander('suivre',{id});
        if(repere!==tour)throw Error('Lecture interrompue.');
        if(r.etat==='erreur')throw Error(r.erreur||'Lecture impossible.');
        if(r.etat==='fini'){statut();return r.resultat;}
        statut((r.detail||annonce)+(r.etat==='attente'?' · en attente':r.progression?' · '+Math.round(r.progression*100)+' %':''));
        if(params.avis||params.annulable){
          const stop=document.createElement('button');stop.className='btn petit';stop.textContent='Arrêter';
          stop.onclick=()=>demander('arreter',{id}).catch(()=>{});message.append(' ',stop);
        }
        await attente(650);
      }
    }finally{travail=null;}
  };
  async function ouvrir(nom){
    if(travail)return statut('Attends la fin de la lecture avant de changer de rubrique.');
    if(!pret(()=>ouvrir(nom)))return;
    const [id,titre,afficher]=rubriques.find(x=>x[0]===nom)??rubriques[0];
    const n=++tour;nettoyer();statut('');zone.replaceChildren();zone.parentElement.scrollTop=0;
    for(const b of f.querySelectorAll('[data-onglet]'))b.setAttribute('aria-current',String(b.dataset.onglet===id));
    f.querySelector('[data-onglet][aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    const lire=s=>zone.querySelector(s);
    try {
      const etat=await demander('etat',{erreur:options.erreur});
      if(!actif()||n!==tour)return;
      const select=(champ,label,k=0)=>`<label class="champ"><span>${esc(label)}</span><select data-film="${champ}">${etat.films.map((x,i)=>`<option value="${i}"${i===k?' selected':''}>${esc(x.nom)}</option>`).join('')}</select></label>`;
      const film=champ=>etat.films[Number(lire('[data-film="'+champ+'"]').value)];
      const url=x=>'/video?nom='+encodeURIComponent(x.nom)+'&j='+o.jeton;
      const page=(intro,html)=>{zone.innerHTML=`<h4>${esc(titre)}</h4><p class="real-intro">${esc(intro)}</p>`+html;};
      await afficher({...o,actif:()=>actif()&&n===tour,P,c,v,zone,etat,options,lire,page,select,film,url,bouton,cliquer,agir,statut,ouvrir,demander,effectuer,garder,
        nettoyer:fn=>{nettoyage=fn;},fermer:fermerIci,donnees,temps,maintenant:()=>actif()&&tour===n});
    }catch(e){if(actif()&&tour===n)statut(e.message,true);}
  }
  for(const b of f.querySelectorAll('[data-onglet]'))b.onclick=()=>ouvrir(b.dataset.onglet);
  await ouvrir(onglet);
}

function apercu({page,lecture,duree,lire,bouton,cliquer,effectuer,jeton,etat,ouvrir,fermer,aller,creation}){
  if(!duree){
    page('La vidéo ouverte n’a pas encore de plan.',bouton('creer','Préparer une première coupe',true));
    return cliquer('creer',()=>{fermer();aller('coupe');});
  }
  const de=Math.max(0,Math.min(duree-5,lecture-2));
  page('Vérifie une coupe avec le moteur du film final, y compris les transitions et les chevauchements de son. Jusqu’à 30 secondes, sans ajouter de livraison.',
    `<div class="real-ligne"><label>De (s)<input type="number" step=".01" min="0" max="${duree}" value="${de.toFixed(2)}" data-de></label><label>À (s)<input type="number" step=".01" min="0" max="${duree}" value="${Math.min(de+5,duree).toFixed(2)}" data-a></label>${bouton('voir','Calculer l’extrait',true)}</div>
     <div data-rendu></div><p class="real-aide">Le niveau sonore est réglé sur l’extrait. Il peut varier lors du mixage du film entier.</p>
     <div class="real-trait"></div>
     <h5>Garder les parties déjà rendues</h5><p>Active la réutilisation dans « Créer la vidéo ». À la prochaine retouche, seuls les fragments touchés seront recalculés.</p>
     <div class="real-ligne">${bouton('rendre','Créer la vidéo')}${bouton('cache','Cache du projet · '+mois(etat.cache.octets))}</div>`);
  cliquer('voir',async()=>{
    lire('[data-rendu]').replaceChildren();
    const r=await effectuer('apercu',{de:lire('[data-de]').valueAsNumber,a:lire('[data-a]').valueAsNumber},'Calcul de l’extrait…');
    lire('[data-rendu]').innerHTML=`<video class="real-film" playsinline controls loop src="/apercu-realisation?id=${encodeURIComponent(r.apercu)}&j=${jeton}"></video>`;
    lire('video').play().catch(()=>{});
  });
  cliquer('cache',()=>ouvrir('diagnostic'));
  cliquer('rendre',()=>{fermer();creation();});
}

function diagnostic({page,etat,esc,bouton,cliquer,ouvrir,demander,fermer,aller,statut,lire}){
  const titres={apercu:'Voir le passage',reglages:'Réglages',medias:'Retrouver',connexions:'Connexions',coupe:'Dérusher',cache:'Voir le cache'};
  page('Les vérifications restent sur ton ordinateur. Choisis toi-même les gestes à faire.',
    (etat.erreur?`<details><summary>Dernière erreur de rendu ou de lecture</summary><p>${esc(etat.erreur)}</p></details>`:'')+
    (etat.pistes.map((p,i)=>`<div class="real-fiche"><b>${esc(p.cause)}</b><p>${esc(p.geste)}</p>${bouton('a'+i,titres[p.action])}</div>`).join('') || '<p class="real-ok">Aucun problème repéré dans les fichiers du projet ou le moteur de rendu.</p>')+
    `<div class="real-fiche" data-cache><h5>Cache de ce projet</h5><p>${etat.cache.nombre} fragment${etat.cache.nombre>1?'s':''} · ${mois(etat.cache.octets)}. Les rushes et les MP4 restent en place.</p>${bouton('vider','Vider le cache des rendus')}</div>`);
  etat.pistes.forEach((p,i)=>cliquer('a'+i,()=>{
    if(p.action==='apercu')return ouvrir('apercu');
    if(p.action==='cache')return lire('[data-cache]').scrollIntoView();
    fermer();aller(p.action);
  }));
  cliquer('vider',async()=>{const r=await demander('vider');await ouvrir('diagnostic');statut(r.nombre?'Certains fragments sont encore utilisés.':'Cache vidé.');});
}

function retouches({page,etat,select,bouton,cliquer,lire,film,url,effectuer,statut,agir,nettoyer,fermer,creation}){
  if(etat.films.length<2){
    page('Il faut deux MP4 dans ce projet. Crée une autre version pour comparer les images et le son.',bouton('creer','Créer une vidéo'));
    return cliquer('creer',()=>{fermer();creation();});
  }
  page('Écoute les deux versions l’une après l’autre. Dérush passe directement aux retouches repérées.',
    `<div class="real-duo">${select('avant','Avant',1)}${select('apres','Après')}</div>${bouton('chercher','Repérer les retouches',true)}
    <div data-retouches></div>`);
  let numero=0;
  const couper=()=>{
    numero++;
    const v=lire('video');
    if(v){v.onloadedmetadata=v.ontimeupdate=v.onended=null;v.pause();}
    const ici=lire('[data-ici]');if(ici)ici.textContent='';
  };
  nettoyer(couper);
  for(const s of lire('[data-retouches]').parentElement.querySelectorAll('select'))s.onchange=()=>{couper();lire('[data-retouches]').replaceChildren();};
  cliquer('chercher',async()=>{
    couper();
    const a=film('avant'),b=film('apres');
    lire('[data-retouches]').replaceChildren();
    const r=await effectuer('comparer',{avant:a,apres:b},'Comparaison des fichiers…');
    if(a!==film('avant')||b!==film('apres'))return;
    const p=r.plages;
    const bilan=p.length>1?p.length+' passages repérés':p.length?'1 passage repéré':'Aucune différence repérée';
    // Quand les deux films ont le même minutage, une seule plage suffit.
    const intervalle=([de,a])=>de===a?'à '+temps(de):'de '+temps(de)+' à '+temps(a);
    function bornes({avant,apres}){
      if(avant[0]===apres[0]&&avant[1]===apres[1])return intervalle(avant);
      if(avant[0]===avant[1])return 'Après · '+intervalle(apres);
      if(apres[0]===apres[1])return 'Avant · '+intervalle(avant);
      return 'Avant '+intervalle(avant)+' · Après '+intervalle(apres);
    }
    lire('[data-retouches]').innerHTML=`<p>${bilan} · Une mesure toutes les ${temps(r.pas)}. Une retouche très brève peut passer inaperçue.</p>`+
      (p.length?`<video controls playsinline class="real-film"></video><div class="real-ligne">${bouton('tout','Lire les retouches',true)}${bouton('stop','Arrêter')}<span data-ici></span></div>
       <div class="real-passages">${p.map((x,i)=>bouton('p'+i,(i+1)+' · '+x.raison+' · '+bornes(x))).join('')}</div>`:'');
    if(!p.length)return;
    const v=lire('video'),ici=lire('[data-ici]');
    function jouer(k,seul){
      couper();const n=numero;
      const suite=p.slice(k,seul?k+1:undefined).flatMap((x,i)=>['avant','apres'].map(cote=>({cote,plage:x[cote],rang:k+i+1})));
      function suivant(){
        if(n!==numero||!v.isConnected)return;
        v.ontimeupdate=null;v.onended=null;v.pause();
        const x=suite.shift();
        if(!x){couper();ici.textContent='Fin des retouches';return;}
        const avant=x.cote==='avant';
        ici.textContent=(avant?'Avant':'Après')+' · '+x.rang+' / '+p.length;
        const fin=Math.min(r[x.cote],x.plage[1]+.45);
        v.onloadedmetadata=()=>{
          if(n!==numero)return;
          v.currentTime=Math.max(0,x.plage[0]-.45);
          v.ontimeupdate=()=>{if(v.currentTime>=fin-.025&&n===numero)suivant();};
          v.onended=suivant;
          v.play().catch(()=>{if(n===numero)statut('Appuie sur lecture pour poursuivre.');});
        };
        v.src=url(avant?a:b);
      }
      suivant();
    }
    cliquer('tout',()=>jouer(0,false));cliquer('stop',couper);
    p.forEach((_,i)=>cliquer('p'+i,()=>jouer(i,true)));
  });
}

function brief({page,etat,select,bouton,cliquer,lire,film,url,effectuer,demander,statut,agir,esc,fermer,creation,brouillon,options,actif}){
  const option=`<label class="real-option"><input type="checkbox" data-automatique ${etat.suivi.actif?'checked':''}>
    Vérifier automatiquement les prochaines livraisons de cette vidéo sur cet ordinateur</label>
    <p>Pour les rendus complets et les vidéos de ton IA, quand cette vidéo est ouverte. Mesures locales et transcription si Whisper est installé. Les consignes supplémentaires restent propres au MP4 choisi.</p>`;
  function lierOption(){
    const caseSuivi=lire('[data-automatique]');
    caseSuivi.onchange=async()=>{
      caseSuivi.disabled=true;
      try{
        etat.suivi=await demander('suivi-brief',{actif:caseSuivi.checked,revision:etat.suivi.revision});
        if(actif())statut(etat.suivi.actif?'Contrôle local activé pour les prochaines livraisons de cette vidéo.':'Contrôle automatique désactivé.');
      }catch(e){caseSuivi.checked=etat.suivi.actif;if(actif())statut(e.message,true);}
      finally{caseSuivi.disabled=false;}
    };
  }
  if(!etat.films.length){
    page('Le contrôle porte sur une vidéo livrée. Crée le premier MP4 du projet pour commencer.',option+bouton('creer','Créer la vidéo'));
    lierOption();
    return cliquer('creer',()=>{fermer();creation();});
  }
  page('Chaque ligne du brief est rapprochée du MP4 choisi. Tu gardes la décision finale.',
    option+select('film','Livraison',Math.max(0,etat.films.findIndex(x=>x.nom===options.nom)))+
    `<label class="champ">Consignes supplémentaires, une par ligne<textarea rows="3" maxlength="6000" placeholder="Moins de 60 secondes&#10;Dire : Kamakura&#10;Silence max 2 s" data-consignes></textarea></label>
    <label class="real-option"><input type="checkbox" data-avis>Demander aussi l’avis de mon IA sur les images et la transcription avec mon forfait</label>
    ${bouton('controler','Vérifier le film',true)}<div data-rapport></div>`);
  lierOption();
  const rendre=r=>{
    const f=film('film'),zone=lire('[data-rapport]');
    if(!r)return zone.replaceChildren();
    const suite=r.lignes.filter(l=>l.decision==='à reprendre'||(!l.decision&&l.etat==='écart'));
    zone.innerHTML=`${r.automatique?'<p class="real-ok">Contrôle automatique terminé</p>':''}<video class="real-film" playsinline controls src="${url(f)}"></video>
      <p>${r.lignes.filter(l=>l.decision==='validé').length} sur ${r.lignes.length} validées par toi · ${suite.length} à reprendre</p>
      ${r.limite?`<p>${esc(r.limite)}</p>`:''}${r.lignes.map((l,i)=>`<section class="real-fiche"><small>${esc(l.type)} · <b class="${l.etat==='conforme'?'real-ok':'real-reserve'}">${esc(l.etat)}</b></small>
      <h5>${esc(l.demande)}</h5><p>${l.avis?'Avis IA · '+esc(l.avis)+' · ':''}${esc(l.preuve)}</p><div class="real-ligne">
      ${Number.isFinite(l.temps)?bouton('ecouter'+i,temps(l.temps)):''}
      <label>Mon choix <select data-choix="${i}">${['','validé','à reprendre'].map(x=>`<option value="${x}"${x===l.decision?' selected':''}>${x||'À décider'}</option>`).join('')}</select></label></div></section>`).join('')}
      ${suite.length?bouton('corriger','Préparer les corrections pour mon IA',true):''}`;
    const v=lire('video');
    r.lignes.forEach((l,i)=>{
      if(Number.isFinite(l.temps))cliquer('ecouter'+i,()=>{v.currentTime=l.temps;v.scrollIntoView({block:'center'});v.play().catch(()=>{});});
      const s=lire('[data-choix="'+i+'"]');
      s.onchange=async()=>{
        const t=v.currentTime,haut=zone.parentElement.scrollTop;
        try{
          const x=await demander('viser',{film:f,revision:r.revision,numero:l.numero,choix:s.value});
          if(!actif()||film('film')!==f)return;
          rendre(x);lire('video').currentTime=t;zone.parentElement.scrollTop=haut;
        }catch(e){s.value=l.decision||'';statut(e.message,true);}
      };
    });
    if(suite.length)cliquer('corriger',()=>{fermer();brouillon('Corrige uniquement ces points de « '+f.nom+' » sur une nouvelle version. Conserve mes autres choix.\n'+suite.map(x=>'• '+x.demande+' ('+x.preuve+')').join('\n'));});
  };
  let numero=0;
  async function charger(){
    const f=film('film'),n=++numero;rendre(null);
    const zone=lire('[data-rapport]'),champ=lire('[data-consignes]'),controler=lire('[data-real="controler"]');
    champ.value='';controler.disabled=true;
    try{
      while(actif()&&numero===n){
        const {bilan,en_cours}=await demander('bilan',{film:f});
        if(!actif()||numero!==n)return;
        if(!en_cours||bilan){
          if(!champ.value)champ.value=bilan?.consignes??'';
          rendre(bilan);return;
        }
        zone.textContent='Contrôle automatique en cours…';
        await new Promise(ok=>setTimeout(ok,950));
      }
    }finally{if(actif()&&numero===n)controler.disabled=false;}
  }
  lire('select').onchange=()=>charger().catch(e=>statut(e.message,true));
  cliquer('controler',async()=>{
    const f=film('film');
    const r=await effectuer('brief',{film:f,consignes:lire('[data-consignes]').value,avis:lire('[data-avis]').checked},'Lecture du film…');
    if(actif()&&film('film')===f)rendre(r);
  });
  return charger();
}
