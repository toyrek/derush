// Les repères se dessinent sur le même lecteur que le rush et les retouches de zone.
export const outilsLocaux=`<div data-atelier-local hidden>
  <label>Traitement local<select name="effetLocal"></select></label>
  <small data-aide-locale></small>
  <label class="fx-case" data-integral><input type="checkbox" name="integral"> Copier toute l’image sans protection</label>
  <div data-copie-retour><label>Copie de départ<select name="copieLocale"></select></label></div>
  <div data-style-local><label>Style<select name="styleLocal"></select></label></div>
  <div data-fond-local><label data-nom-fond>Décor ou élément<select name="fondLocal"></select></label></div>
  <div data-premier-plan>
    <label>Fond témoin sans acteur<select name="videLocal"></select></label>
    <small data-aide-vide>Facultatif. Garde la caméra fixe, la même lumière et le même cadre. Choisis une image ou le début d’une prise.</small>
    <label class="fx-case"><input type="checkbox" name="personneLocale" checked> Conserver les personnes filmées</label>
    <label>Objet à préserver<select name="objetLocal"><option value="aucun">Aucun objet en plus</option><option value="sam">Isoler dans le cadre · SAM 2.1</option><option value="forme">Contour manuel ou rectangle</option></select></label>
    <div data-temoin-local><label>Prise témoin du meuble seul<select name="temoinLocal"></select></label>
    <small>Le cadrage doit être identique. Pour une vidéo, seule la première image est utilisée.</small></div>
    <div data-outils-points><label>Au clic sur l’image<select name="outilPoint"></select></label>
      <div class="fx-raccourcis"><button class="btn petit" data-retirer-point>Annuler un point</button>
        <button class="btn petit" data-fin-contour hidden>Fermer le contour</button>
        <button class="btn petit" data-defaire-contour hidden>Retirer le dernier contour</button></div>
      <small data-aide-contour hidden>Trace le contour en cliquant sur l’image. Vert pour garder le rush, rouge pour remettre le décor. La correction restera fixe pendant tout le plan.</small></div>
    <button class="btn petit" data-installer-sam>Installer SAM 2.1 · 156 Mo</button>
    <small data-etat-vision></small>
  </div>
  <label class="fx-case" data-suivi-local><input type="checkbox" name="suiviLocal"> Suivre automatiquement la zone</label>
  <small data-precision-suivi></small>
  <label data-force-locale>Intensité<input name="forceLocale" type="range" min="0" max="100" value="55"></label>
  <label data-ambiance-fond>Lumière du décor seul<select name="ambianceFond"><option value="original">Comme le média</option><option value="ambre">Lampe chaude</option><option value="nuit">Nuit</option><option value="froid">Bleu froid</option><option value="doux">Lumière douce</option></select></label>
  <div class="hf-duo" data-instant><label>Déclenchement (s)<input name="instantLocal" type="number" step=".001" min="0" value="0"></label>
    <button class="btn petit" data-utiliser-instant>Au curseur</button></div>
  <div class="hf-duo"><label data-arrivee>Transition (s)<input name="arrivee" type="number" step=".1" value="0" min="0"></label>
  <label data-douceur-locale>Contour (px)<input name="douceurLocale" type="number" min="0" max="12" value="1.8" step=".1"></label></div>
</div>`;

export function commandesLocales({el,f,etat,champ,val,num,appel,option,medias,actif,occupation,message,bilan,commandes,placer,instant,reprendre}) {
  let points=[],polygone=[],corrections=[],trace=[],ancien='',objetAvant='';
  const corriger=()=>['garder','retirer'].includes(val('outilPoint'));
  const masque=()=>val('objetLocal');
  const definition=()=>etat().effetsLocaux.find(x=>x.id===val('effetLocal'));
  const bouton=()=>el('retirer-point');
  function changerMedias() {
    const retour=definition()?.id==='retour',v=val('copieLocale');
    const ids=medias().filter(x=>retour?x.type==='video'&&x.id!==val('media'):['video','image'].includes(x.type));
    const copies=etat().locaux.filter(x=>x.effet==='copie'&&x.etat==='fini');
    champ('copieLocale').innerHTML=option('',copies.length?'Choisis la copie correspondante…':'Prépare d’abord une copie muette')+copies.map(m=>
      option(m.id,m.media+' · '+m.debut+' s · '+m.secondes+' s · '+(m.integral?'Image entière':m.protection?'Zone protégée':'Zone')+' · '+m.id.slice(0,6))).join('');
    if(copies.some(x=>x.id===v))champ('copieLocale').value=v;
    el('nom-fond').firstChild.textContent=retour?'Vidéo retouchée':definition()?.id==='palette'?'Photo ou vidéo de référence':'Décor ou élément';
    for(const nom of ['fondLocal','temoinLocal','videLocal']) {
      const v=val(nom);
      champ(nom).innerHTML=option('',nom==='videLocal'?'Sans fond témoin':nom==='fondLocal'?'Choisis un média du projet…':'Utiliser le début du rush')+ids.map(x=>option(x.id,x.id+' · '+x.nom)).join('');
      if(ids.some(x=>x.id===v))champ(nom).value=v;
    }
  }
  function dessiner() {
    let tracage='';
    if(polygone.length)tracage='<polygon points="'+polygone.map(([x,y])=>x*1000+','+y*1000).join(' ')+'" fill="rgba(90,220,168,0.2)" stroke="#82e6c1" stroke-width="2" vector-effect="non-scaling-stroke"/>';
    for(const {action,contour} of [...corrections,{action:val('outilPoint'),contour:trace}]) {
      const col=action==='garder'?'#82e6c1':'#ff8b82';
      if(contour.length)tracage+=`<polygon points="${contour.map(([x,y])=>x*1000+','+y*1000).join(' ')}" fill="${col}" fill-opacity=".26" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    }
    el('points-locaux').innerHTML=tracage+[...points,...polygone,...trace.map(([x,y])=>[x,y,val('outilPoint')==='garder'?1:0])].map(([x,y,t])=>`<circle cx="${x*1000}" cy="${y*1000}" r="8" fill="${t===0?'#ff8b82':'#82e6c1'}" stroke="#151718" stroke-width="2"/>`).join('');
    bouton().disabled=corriger()?!trace.length:!points.length&&!polygone.length;
    el('fin-contour').hidden=!corriger();el('fin-contour').disabled=trace.length<3;
    el('defaire-contour').hidden=!corrections.length;
    el('aide-contour').hidden=!corriger()&&!corrections.length;
  }
  function vider() {points=[];polygone=[];trace=[];corrections=[];dessiner();}
  function modifier(id) {
    const s=champ('effetLocal');
    if(!s.options.length) {
      s.innerHTML=etat().effetsLocaux.map(v=>option(v.id,v.nom)).join('');
      if(!etat().conseil.inventaire.local.detourage) {
        champ('personneLocale').checked=false;champ('objetLocal').value='forme';
      }
    }
    if(id&&etat().effetsLocaux.some(x=>x.id===id))s.value=id;
    const c=definition(),v=etat().conseil.inventaire.local;
    if(ancien!==c.id) {
      ancien=c.id;champ('integral').checked=false;champ('suiviLocal').checked=false;champ('arrivee').value=0;champ('instantLocal').value=0;
      champ('styleLocal').innerHTML=Object.entries(c.styles??{}).map(([k,nom])=>option(k,nom)).join('');
      vider();
    }
    const objet=c.masque?masque():'aucun',sam=objet==='sam';
    if(objet!==objetAvant) {
      objetAvant=objet;vider();
      champ('outilPoint').innerHTML=option('cadre','Tracer le cadre')+(sam?option('plus','Inclure ce point')+option('moins','Exclure ce point'):objet==='forme'?option('forme','Tracer le contour point par point'):'')+
        option('garder','Corriger · garder le rush')+option('retirer','Corriger · remettre le fond');
    }
    el('aide-locale').textContent=c.aide;
    const vide=c.masque&&val('videLocal');
    el('aide-vide').textContent=vide?'Dérush garde ce qui diffère de la première image du témoin. Ajuste la sensibilité avec « Intensité ». Si le meuble est déjà sur le témoin, protège-le aussi.':'Facultatif. Une prise vide, au même cadrage et à la même exposition, peut isoler les acteurs sans IA.';
    el('integral').hidden=c.id!=='copie';
    el('copie-retour').hidden=c.id!=='retour';
    const extraire=c.id==='copie'&&!champ('integral').checked;
    f.querySelector('[data-outil="protection"]').hidden=!extraire;
    el('style-local').hidden=!c.styles;
    el('fond-local').hidden=!c.fond;
    el('premier-plan').hidden=!c.masque;
    el('temoin-local').hidden=!sam;
    el('outils-points').hidden=!c.masque;
    el('installer-sam').hidden=!sam||v.sam.pret||!v.sam.vision;
    el('etat-vision').textContent=[v.personne||'Installe le détourage dans Connexions',sam?v.sam.pret?'SAM 2.1 prêt':v.sam.vision?'SAM 2.1 à installer':'SAM 2.1 demande Vision PC':''].filter(Boolean).join(' · ');
    el('suivi-local').hidden=!!vide||!v.suivi||(objet==='aucun'&&c.id!=='cache');
    if(el('suivi-local').hidden)champ('suiviLocal').checked=false;
    const suivi=champ('suiviLocal').checked;
    el('precision-suivi').hidden=!suivi;
    el('precision-suivi').textContent='Le suivi optique convient à un mouvement simple. Le calcul s’arrête si les repères disparaissent. Contrôle chaque image.';
    el('force-locale').hidden=!vide&&!['vert','lumiere','couleur','palette','camera','scintillement','detail'].includes(c.id);
    el('arrivee').hidden=!['decor','incruster','vert','lumiere'].includes(c.id);
    el('douceur-locale').hidden=!c.masque;
    el('ambiance-fond').hidden=!['decor','vert'].includes(c.id);
    el('instant').hidden=el('arrivee').hidden;
    changerMedias();
    f.querySelector('[data-outil="fin"]').hidden=suivi||!!c.masque||!!c.fixe;
    el('masques').hidden=!(val('media')&&(extraire||c.zone||c.id==='recadrer'||objet!=='aucun'||c.masque&&corriger()));
    dessiner();
    el('retirer-point').hidden=false;
    commandes();
  }
  function ajouterPoint(p){
    const type=val('outilPoint');
    if(!definition()?.masque||type==='cadre'||!type)return false;
    if(corriger()){
      if(trace.length>=64||corrections.length>=12||corrections.reduce((n,x)=>n+x.contour.length,trace.length)>=240) {
        message('Limite atteinte. Utilise des contours plus courts.',true);return true;
      }
      trace.push([Math.round(p.x*100000)/100000,Math.round(p.y*100000)/100000]);
      dessiner();commandes();return true;
    }
    if(masque()==='aucun')return false;
    if(type==='forme'&&polygone.length<64)polygone.push([p.x,p.y]);
    if(type!=='forme'&&points.length<24)points.push([p.x,p.y,type==='plus'?1:0]);
    dessiner();commandes();
    return true;
  }
  el('utiliser-instant').onclick=()=>{champ('instantLocal').value=Math.floor(instant()*1000)/1000;commandes();};
  bouton().onclick=()=>{if(corriger())trace.pop();else{polygone.pop();points.pop();}dessiner();commandes();};
  el('fin-contour').onclick=()=>{
    if(corriger()&&trace.length>=3)corrections.push({action:val('outilPoint'),contour:trace});
    trace=[];dessiner();commandes();
  };
  el('defaire-contour').onclick=()=>{corrections.pop();dessiner();commandes();};
  champ('copieLocale').onchange=()=>{
    const r=etat().locaux.find(x=>x.id===val('copieLocale')&&x.effet==='copie');
    if(r)reprendre(r);
    commandes();
  };
  champ('fondLocal').onchange=commandes;
  champ('videLocal').onchange=()=>{modifier();commandes();};
  for(const k of ['effetLocal','objetLocal','suiviLocal','personneLocale','integral'])champ(k).onchange=()=>{modifier();placer();};
  champ('outilPoint').onchange=()=>{trace=[];modifier();placer();};
  el('installer-sam').onclick=()=>occupation(async()=>{
    message('Téléchargement des quatre fichiers de SAM 2.1 et vérification de leur empreinte…');
    await appel('installer-sam',{confirmer:true});await bilan();
    if(actif()){modifier();message('SAM 2.1 est prêt sur cet ordinateur.');}
  });
  function donnees(cadres) {
    const c=definition();
    if(!c)return null;
    const suivi=champ('suiviLocal').checked,objet=c.masque?masque():'aucun';
    const integral=c.id==='copie'&&champ('integral').checked;
    const zone=c.zone||objet!=='aucun'||c.id==='recadrer'||c.id==='copie'&&!integral;
    return {media:val('media'),debut:num('debut'),secondes:num('secondes'),effet:c.id,style:val('styleLocal'),
      integral,protection:c.id==='copie'&&!integral?cadres.protection:null,copie:c.id==='retour'?val('copieLocale'):null,
      zone:zone?cadres.debut:null,finZone:zone&&!c.masque&&!c.fixe&&!suivi?cadres.fin:null,
      fond:c.fond?val('fondLocal'):null,fond_initial:c.masque?val('videLocal')||null:null,temoin:val('temoinLocal')||null,objet,personne:champ('personneLocale').checked,
      instant:el('instant').hidden?0:num('instantLocal'),ambiance:val('ambianceFond'),
      force:num('forceLocale'),douceur:num('douceurLocale'),fondu:el('arrivee').hidden?0:num('arrivee'),suivi,points,polygone,corrections:c.masque?corrections:[]};
  }
  function aide(cadres) {
    const a=donnees(cadres),v=etat().conseil.inventaire.local;
    if(!a||!a.media)return 'Choisis le rush à traiter.';
    if(!v.ffmpeg)return 'FFmpeg manque sur cet ordinateur.';
    if(a.effet==='copie'&&!a.integral&&!a.zone)return 'Cadre ce que tu veux isoler. La copie reste ici et ne contient aucun son.';
    if(a.effet==='retour') {
      const r=etat().locaux.find(x=>x.id===a.copie&&x.effet==='copie');
      if(!r)return 'Sélectionne la copie muette qui a servi à la retouche.';
      if(r.media!==a.media||r.debut!==a.debut||r.secondes!==a.secondes)return 'Sélectionne de nouveau la copie pour retrouver le bon passage.';
      if(!a.fond)return 'Choisis la retouche vidéo déjà importée.';
    }
    if(definition().fond&&!a.fond)return 'Choisis un décor ou un élément dans les médias du projet.';
    if(a.effet==='effacer'&&a.style==='lama'&&!v.lama)return 'Installe l’effaceur de texte dans Connexions ou choisis Couleurs voisines.';
    if(a.objet==='sam'&&!v.sam.pret)return 'Installe SAM 2.1 pour isoler l’objet.';
    if(definition().masque&&a.personne&&!v.detourage)return 'Active le détourage ou choisis un autre masque.';
    if(a.fond_initial&&(a.fond_initial===a.fond||a.fond_initial===a.media))return 'Choisis trois médias distincts pour le rush, le témoin et le décor.';
    if(definition().masque&&!a.personne&&a.objet==='aucun'&&!a.fond_initial)return 'Choisis la personne, un objet à conserver ou un fond témoin.';
    if((definition().zone||a.objet!=='aucun')&&!a.zone)return 'Trace le cadre de départ dans la vidéo.';
    if(trace.length)return 'Ferme le contour en cours ou annule ses points.';
    if(a.suivi&&a.corrections.length)return 'Les corrections restent fixes. Désactive le suivi ou retire les contours.';
    if(a.polygone.length&&a.polygone.length<3)return 'Place trois points au minimum pour le contour.';
    if(a.instant<0 || a.instant>=a.secondes || a.instant+a.fondu>a.secondes+.00001||a.fondu<0)return 'Ajuste la durée de transition au passage.';
    return '';
  }
  function appliquer(x={}) {
    modifier(x.local);
    const p=x.parametres??{};
    if(p.objet)champ('objetLocal').value=p.objet;
    if(p.style&&definition()?.styles&&Object.hasOwn(definition().styles,p.style))champ('styleLocal').value=p.style;
    if(p.ambiance)champ('ambianceFond').value=p.ambiance;
    if(typeof p.personne==='boolean')champ('personneLocale').checked=p.personne;
    champ('suiviLocal').checked=p.suivi===true;
    modifier();
  }
  function restaurer(a) {
    appliquer({local:a.effet,parametres:a});
    for(const [nom,v] of Object.entries({fondLocal:a.fond,temoinLocal:a.temoin,videLocal:a.fond_initial,
      instantLocal:a.instant,arrivee:a.fondu,douceurLocale:a.douceur,forceLocale:a.force}))champ(nom).value=v??'';
    champ('suiviLocal').checked=a.suivi;
    champ('outilPoint').value='cadre';
    modifier();
    points=a.points;polygone=a.polygone;corrections=a.corrections;trace=[];
    dessiner();
  }
  return {modifier,donnees,aide,ajouterPoint,vider,definition,changerMedias,appliquer,restaurer};
}
