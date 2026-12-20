import {corrigerPoint,positionMasque,rectanglePropre} from './masques.js';

export async function protectionFilm(o){
  const {esc,page,lire,cliquer,bouton,statut,temps,demander,effectuer}=o;
  if(!o.etat.films.length)return page('Crée d’abord un MP4. Tu pourras ensuite masquer des visages, des plaques ou d’autres informations et exporter une copie.',bouton('creer','Fermer et créer ma vidéo',true)),
    cliquer('creer',()=>{o.fermer();o.creation();});
  const intro='Les repères automatiques peuvent manquer une personne ou perdre sa trace. Contrôle le film entier. L’aplat opaque cache davantage que le flou. Le son reste audible.';
  let film,info,masques=[],revision,sale=false,actif=-1,mode='ajout',raf=0,edition=null;
  o.garder(()=>sale);
  o.nettoyer(()=>cancelAnimationFrame(raf));
  const courant=()=>masques[actif];
  const video=()=>lire('[data-protection] video');
  const accord=()=>lire('[data-confirme]');
  const donnees=()=>({film,revision,masques});
  const intervalle=()=>({debut:lire('[data-de]').valueAsNumber,fin:lire('[data-fin-zone]').valueAsNumber});
  const borne=x=>Math.min(info.duree,Math.max(0,x));
  const modifie=()=>{sale=true;accord().checked=false;};
  function choisirInstant(t){
    video().pause();video().currentTime=borne(t);dessiner();
  }
  async function charger(i){
    const cible=o.etat.films[i],r=await demander('protection-etat',{film:cible});
    if(!o.actif())return;
    if(video())video().pause();
    cancelAnimationFrame(raf);
    film=cible;info=r.info;masques=r.fiche?.masques??[];revision=r.fiche?.revision??null;sale=false;actif=-1;
    const ratio=info.largeur/info.hauteur;
    page(intro,`${o.select('source','Livraison à relire',i)}
      <div class="real-ligne"><label>De (s)<input type="number" step=".1" min="0" data-de value="0"></label>
      <label>À (s)<input type="number" step=".1" min="0" data-fin-zone value="${Math.min(30,info.duree)}"></label>
      ${r.vision?bouton('reperer','Repérer les zones',true):bouton('moteurs','Installer Vision')}</div>
      <p class="real-aide">${r.vision?'Lecture locale par passages de 60 s au plus. Les zones proposées sont à cocher après relecture.':'Le dessin manuel et le suivi restent disponibles sans Vision.'}</p>
      <div data-protection style="width:min(100%,${ratio*36}vh);aspect-ratio:${ratio}">
        <video playsinline preload="auto" src="${esc(o.url(film))}"></video>
        <canvas aria-label="Dessiner un rectangle sur la vidéo"></canvas>
      </div>
      <div class="real-ligne real-transport">${bouton('lecture','Lire')}${bouton('recul','− 1 image')}<input data-position type="range" min="0" max="${info.duree}" step=".001" value="0" aria-label="Position">
        ${bouton('avance','+ 1 image')}<b data-instant>0 s</b></div>
      <div class="real-ligne">${bouton('nouveau','Dessiner une zone')}<span data-instruction></span></div>
      <div class="real-duo"><div><h5 data-compte></h5><div data-zones class="real-passages"></div></div><div data-editer></div></div>
      <div class="real-ligne">${bouton('sauver','Enregistrer les masques')}${bouton('annuler','Annuler les changements')}</div>
      <label class="real-option"><input data-confirme type="checkbox"> J’ai relu les zones, leur durée et leurs déplacements</label>
      ${bouton('exporter','Créer une copie masquée',true)}<div data-resultat></div>`);
    const v=video(),canvas=lire('[data-protection] canvas');
    canvas.width=960;canvas.height=Math.round(960/ratio);
    const choix=lire('[data-film=source]');
    choix.onchange=async()=>{
      if(sale){choix.value=String(i);return statut('Enregistre ou annule les changements avant de changer de film.');}
      try{await charger(+choix.value);}catch(e){choix.value=String(i);statut(e.message,true);}
    };
    v.onplay=()=>{
      lire('[data-real=lecture]').textContent='Pause';
      function boucle(){dessiner();if(!v.paused&&v.isConnected)raf=requestAnimationFrame(boucle);}
      boucle();
    };
    v.onpause=()=>{cancelAnimationFrame(raf);if(v.isConnected)lire('[data-real=lecture]').textContent='Lire';};
    v.onloadeddata=v.onseeked=v.ontimeupdate=()=>{if(v.isConnected)dessiner();};
    cliquer('lecture',()=>v.paused?v.play():v.pause());
    cliquer('recul',()=>choisirInstant(v.currentTime-1/(info.fps||30)));
    cliquer('avance',()=>choisirInstant(v.currentTime+1/(info.fps||30)));
    lire('[data-position]').oninput=ev=>choisirInstant(+ev.target.value);
    cliquer('nouveau',()=>{mode='ajout';actif=-1;v.pause();rendre();});
    if(r.vision)cliquer('reperer',async()=>{
      const zone=await calcul('protection-detecter',{...intervalle()},'Recherche des visages, plaques et textes…');
      const avant=masques.length;
      for(const m of zone.masques)if(!masques.some(x=>x.type===m.type&&JSON.stringify(x.points)===JSON.stringify(m.points)))masques.push(m);
      if(masques.length>400){masques.length=avant;throw Error('Plus de 400 zones. Choisis un passage plus court.');}
      if(masques.length!==avant){modifie();actif=avant;choisirInstant(courant().points[0].t);rendre();}
      statut(`${masques.length-avant} nouvelles zones sur ${zone.images} images. ${zone.lecture_texte?'':'Lecture du texte incomplète. '}${zone.plaques_visuelles?'':'Plaques recherchées par leur texte seulement.'}`);
    });
    else cliquer('moteurs',()=>{if(!sale){o.fermer();o.aller('reglages');}else statut('Enregistre d’abord tes zones.');});
    function coord(ev){
      const b=canvas.getBoundingClientRect();
      return {x:(ev.clientX-b.left)/b.width,y:(ev.clientY-b.top)/b.height};
    }
    canvas.onpointerdown=ev=>{
      if(ev.button!==0||edition||v.readyState<2)return;
      v.pause();canvas.setPointerCapture(ev.pointerId);
      const p=coord(ev);edition={id:ev.pointerId,...p};
    };
    canvas.onpointermove=ev=>{
      if(edition?.id!==ev.pointerId)return;
      const p=coord(ev),x=Math.min(edition.x,p.x),y=Math.min(edition.y,p.y);
      edition.boite=rectanglePropre({x,y,l:Math.abs(p.x-edition.x),h:Math.abs(p.y-edition.y)});
      dessiner();
    };
    canvas.onpointercancel=()=>{edition=null;dessiner();};
    canvas.onpointerup=ev=>{
      if(edition?.id!==ev.pointerId)return;
      const b=edition.boite;edition=null;
      if(!b)return;
      const t=v.currentTime;
      try{
        if(mode==='correction'&&courant())corrigerPoint(courant(),t,b);
        else {
          if(masques.length>=400)throw Error('Limite de 400 zones atteinte.');
          if(t>=info.duree)throw Error('Reviens à une image du film.');
          masques.push({type:'Zone libre',style:'opaque',debut:t,fin:borne(t+Math.max(1,Math.min(5,intervalle().fin-t||3))),
            retenu:true,marge:.08,points:[{t,...b}]});
          actif=masques.length-1;
        }
        modifie();mode='ajout';rendre();
      }catch(e){statut(e.message,true);}
    };
    async function sauver(){
      const x=await demander('protection-enregistrer',donnees());
      revision=x.revision;masques=x.masques;sale=false;
    }
    cliquer('sauver',async()=>{o.zone.inert=true;try{await sauver();rendre();statut('Masques enregistrés pour cette révision.');}finally{o.zone.inert=false;}});
    cliquer('annuler',()=>charger(i));
    cliquer('exporter',async()=>{
      if(!accord().checked)throw Error('Confirme la relecture des masques avant de créer une copie.');
      if(!masques.some(m=>m.retenu))throw Error('Coche au moins une zone.');
      if(sale)await sauver();
      const f=await calcul('protection-exporter',{confirme:true},'Fabrication de la copie…');
      lire('[data-resultat]').innerHTML=`<h5>${esc(f.nom)}</h5><p>${f.masques} ${f.masques===1?'zone masquée':'zones masquées'}. Vérifie la copie avant toute diffusion.</p>
         <video class="real-film" controls playsinline src="${esc(o.url(f))}"></video>`;
      lire('[data-resultat]').scrollIntoView({block:'nearest'});
      o.etat.films.push(f);
    });
    rendre();
  }

  async function calcul(action,options,texte){
    video().pause();o.zone.inert=true;
    try{return await effectuer(action,{film,revision,...options,annulable:true},texte);}
    finally{o.zone.inert=false;}
  }
  function dessiner(){
    const v=video(),canvas=lire('[data-protection] canvas');
    const t=v.currentTime,L=canvas.width,H=canvas.height,ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,L,H);
    lire('[data-position]').value=t;lire('[data-instant]').textContent=temps(t);
    function boite(b,m,k){
      if(!b)return;
      const x=b.x*L,y=b.y*H,l=b.l*L,h=b.h*H;
      ctx.save();
      if(m?.retenu){
        if(m.style==='flou'&&v.readyState>=2){
          ctx.save();ctx.beginPath();ctx.rect(x,y,l,h);ctx.clip();ctx.filter='blur(20px)';ctx.drawImage(v,0,0,L,H);ctx.restore();
        }else{ctx.fillStyle='#07090b';ctx.fillRect(x,y,l,h);}
      }
      ctx.strokeStyle=k===actif||!m?'#ffe688':m.retenu?'#53e29c':'#ff856d';
      ctx.lineWidth=k===actif?5:3;
      if(m&&!m.retenu)ctx.setLineDash([12,6]);
      ctx.strokeRect(x,y,l,h);ctx.restore();
    }
    for(const [k,m] of masques.entries())if(t>=m.debut&&t<m.fin)boite(positionMasque(m,t),m,k);
    if(edition?.boite)boite(edition.boite,null,-1);
  }
  function rendre(){
    mode='ajout';
    const p=courant();
    lire('[data-instruction]').textContent='Trace un rectangle sur la vidéo pour ajouter un masque.';
    lire('[data-compte]').textContent=masques.filter(m=>m.retenu).length+' sur '+masques.length+' à masquer';
    const liste=lire('[data-zones]');
    liste.innerHTML=masques.map((m,i)=>`<button class="btn" aria-current="${actif===i}" data-zone="${i}">
      ${m.retenu?'✓ ':''}${esc(m.type)} ${i+1} · ${temps(m.debut)}${m.incertain?' · à revoir':''}</button>`).join('')||'<p>Repère les zones ou dessine sur la vidéo.</p>';
    for(const b of liste.querySelectorAll('button'))o.agir(b,()=>{
      actif=+b.dataset.zone;choisirInstant(Math.max(courant().debut,Math.min(courant().fin,courant().points[0].t)));rendre();
    });
    const details=lire('[data-editer]');
    details.innerHTML=p?`<h5>${esc(p.type)} · ${p.points.length} repères</h5>
      ${p.incertain?'<p class="real-reserve">Suivi incertain. Vérifie le début, le mouvement et la fin.</p>':''}
      <label class="real-option"><input data-masquer type="checkbox" ${p.retenu?'checked':''}> Masquer sur la copie</label>
      <div class="real-ligne"><label>Mode <select data-style><option value="opaque">Opaque</option><option value="flou">Flou</option></select></label>
        <label>Marge (%) <input data-marge type="number" min="0" max="100" value="${Math.round(100*p.marge)}"></label></div>
      <div class="real-ligne"><label>De (s) <input data-borne="debut" type="number" min="0" step=".01" value="${p.debut.toFixed(3)}"></label>
        <label>À (s) <input data-borne="fin" type="number" min="0" step=".01" value="${p.fin.toFixed(3)}"></label></div>
      <div class="real-ligne">${bouton('corriger','Corriger ici')}${bouton('suivre','Suivre la zone')}${bouton('retirer','Retirer')}</div>
      <small>Corriger ajoute un repère à l’image affichée. Suivre recalcule les positions depuis ton repère jusqu’à la fin du masque, sur 30 secondes au plus.</small>`:'';
    dessiner();
    if(!p)return;
    const b=liste.querySelector('[aria-current=true]');
    liste.scrollTop=Math.max(0,b.offsetTop-liste.offsetTop-liste.clientHeight/2);
    lire('[data-masquer]').onchange=ev=>{p.retenu=ev.target.checked;modifie();rendre();};
    const style=lire('[data-style]');style.value=p.style;
    style.onchange=()=>{p.style=style.value;modifie();dessiner();};
    lire('[data-marge]').onchange=ev=>{p.marge=Math.min(1,Math.max(0,+ev.target.value/100));modifie();rendre();};
    for(const input of details.querySelectorAll('[data-borne]'))input.onchange=()=>{
      const k=input.dataset.borne,t=borne(input.valueAsNumber);
      if(!Number.isFinite(t)||(k==='debut'?t>=p.fin:t<=p.debut)){input.value=p[k];return statut('Vérifie la durée du masque.',true);}
      p[k]=t;modifie();choisirInstant(k==='fin'?t-.01:t);rendre();
    };
    cliquer('corriger',()=>{
      video().pause();mode='correction';
      lire('[data-instruction]').textContent='Redessine la zone '+(actif+1)+' sur cette image.';
      video().scrollIntoView({block:'nearest'});
    });
    cliquer('suivre',async()=>{
      const debut=Math.max(p.debut,video().currentTime);
      if(debut>=p.fin)throw Error('Place la lecture dans le masque.');
      const r=await calcul('protection-suivre',{debut,fin:p.fin,boite:positionMasque(p,debut,false)},'Suivi du déplacement…');
      p.points=[...p.points.filter(b=>b.t<debut-.015),...r.points];p.incertain=r.incertain;
      modifie();rendre();choisirInstant(p.points.at(-1).t);
      statut('Dernière position suivie à '+temps(p.points.at(-1).t)+'. Vérifie la suite du passage.');
    });
    cliquer('retirer',()=>{masques.splice(actif,1);actif=-1;modifie();rendre();});
  }
  await charger(0);
}
