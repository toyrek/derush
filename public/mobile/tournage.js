import {peindreTraits,traitsPropres} from './trace-revue.js';

const $=s=>document.querySelector(s);
const nouveau=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');

export function installerTerrain({appel,esc,etat}){
  const v=$('#m-video'),form=$('#m-revue'),toile=$('#m-trace');
  const texte=form.elements.texte,retour=form.querySelector('small');
  const zone=$('#m-tournage'),dessiner=$('#m-dessiner'),retirer=$('#m-defaire'),monteur=$('#m-retoucher');
  let traces=[],trace=null,repere=null,tentative=null,listeVue='',edition=false;
  function actualiser(){
    toile.hidden=!edition;
    dessiner.textContent=edition?'Quitter le dessin':'Entourer une zone';
    retirer.hidden=!edition||!traces.length;
    monteur.hidden=retirer.hidden||!etat()?.peut?.annoter;
    if(edition)peindreTraits(toile,traces);
    v.controls=!edition;
  }
  function vider(){
    traces=[];trace=null;tentative=null;repere=null;edition=false;
    actualiser();
  }
  function position(ev){
    const b=toile.getBoundingClientRect();
    const valeur=f=>Math.round(Math.min(1,Math.max(0,f))*1000);
    return [valeur((ev.clientX-b.left)/b.width),valeur((ev.clientY-b.top)/b.height)];
  }
  function ajuster(){
    if(!v.videoWidth||!v.videoHeight)return;
    const k=Math.min(v.clientWidth/v.videoWidth,v.clientHeight/v.videoHeight);
    toile.style.width=(k*v.videoWidth)+'px';toile.style.height=(k*v.videoHeight)+'px';
    const f=950/Math.max(v.videoWidth,v.videoHeight);
    toile.width=Math.round(v.videoWidth*f);toile.height=Math.round(v.videoHeight*f);
    peindreTraits(toile,traces);
  }
  new ResizeObserver(()=>{if(edition)ajuster();}).observe(v);
  dessiner.onclick=async()=>{
    if(edition){vider();retour.textContent='Dessin retiré.';return;}
    v.pause();
    if(v.readyState<2||v.currentTime>=v.duration)return retour.textContent='Lance la vidéo, puis arrête-toi à l’image à annoter.';
    repere={video:v.dataset.nom,revision:v.dataset.revision,temps:v.currentTime,cible:etat()?.projet?.cible};
    edition=true;actualiser();ajuster();v.scrollIntoView({block:'nearest'});
    retour.textContent='Trace sur l’image, puis écris la modification souhaitée.';
  };
  v.addEventListener('seeking',()=>{if(edition&&Math.abs(v.currentTime-repere.temps)>.005)vider();});
  v.addEventListener('play',()=>{if(edition)vider();});
  retirer.onclick=()=>{traces.pop();trace=null;actualiser();};
  const compte=()=>traces.reduce((n,t)=>n+t.length,0);
  toile.onpointerdown=ev=>{
    if(!edition||trace||ev.button!==0)return;
    if(traces.length>=16||compte()>1195)return retour.textContent='Dessin trop long. Défais le dernier trait.';
    toile.setPointerCapture(ev.pointerId);
    trace={id:ev.pointerId,pts:[position(ev)]};traces.push(trace.pts);
  };
  toile.onpointermove=ev=>{
    if(ev.pointerId!==trace?.id||compte()>=1200)return;
    const point=position(ev),dernier=trace.pts.at(-1);
    if(Math.hypot(point[0]-dernier[0],point[1]-dernier[1])>=3)trace.pts.push(point);
    peindreTraits(toile,traces);
  };
  toile.onpointerup=toile.onpointercancel=ev=>{
    if(ev.pointerId!==trace?.id)return;
    if(trace.pts.length<2)trace.pts.push(trace.pts[0]);
    trace=null;actualiser();
  };
  form.onsubmit=async ev=>{
    ev.preventDefault();
    const adresser=ev.submitter===monteur;
    const cible=etat()?.projet?.cible;
    const {video,revision,temps}=repere??{video:v.dataset.nom,revision:v.dataset.revision,temps:v.currentTime};
    const boutons=form.querySelectorAll('button');
    try{
      if(!texte.value.trim())throw Error('Écris ta note.');
      if(edition&&!traces.length)throw Error('Dessine sur l’image ou quitte le dessin.');
      if(adresser&&(!edition||!etat()?.peut?.annoter))throw Error('Active le pilotage sur le PC et entoure la zone.');
      if(repere&&(repere.cible!==cible||revision!==v.dataset.revision||video!==v.dataset.nom))throw Error('La vidéo a changé. Recommence le dessin.');
      const fin=form.elements.fin.value===''?null:Number(form.elements.fin.value);
      if(fin!==null&&(fin<temps||fin>v.duration))throw Error('Choisis la fin du passage après l’image affichée et dans la durée de la vidéo.');
      const a={video,revision,temps,fin,texte:texte.value,cible,...(traces.length?{dessin:traitsPropres(traces)}:{})};
      boutons.forEach(b=>b.disabled=true);
      const empreinte=JSON.stringify(a);
      if(!tentative||tentative.empreinte!==empreinte)tentative={empreinte,id:nouveau()};
      const r=await appel('POST',adresser?'/api/annoter':'/api/commenter',{...a,id:tentative.id},{delai:30000});
      if(v.dataset.nom===video&&v.dataset.revision===revision){
        form.reset();vider();
        retour.textContent=adresser?(r.etat==='quota_atteint'?'Forfait épuisé. Image jointe sur le PC, montage non lancé.':'Image annotée transmise au monteur.'):'Retour gardé à '+temps.toFixed(2)+' s.';
      }
    }catch(e){retour.textContent=e.message;}
    finally{boutons.forEach(b=>b.disabled=false);}
  };
  function prises(e){
    const x=e.peut?.ecrire&&e.tournage;
    zone.hidden=!x;
    if(!x){zone.innerHTML='';listeVue='';return;}
    const cle=e.projet.cible+'|'+x.revision+'|'+x.nouveaux;
    if(cle===listeVue)return;
    listeVue=cle;
    const faits=x.plans.filter(p=>p.fait).length;
    zone.innerHTML=`<h2>À tourner · ${faits} / ${x.plans.length}</h2><progress value="${faits}" max="${Math.max(x.plans.length,1)}"></progress>
      ${x.nouveaux?'<small>De nouvelles images sont disponibles. Relance le repérage sur le PC.</small>':''}
      ${x.plans.map((p,i)=>`<label><input type="checkbox" data-prise="${i}" ${p.fait?'checked':''}><span>${esc(p.texte)}</span></label>`).join('')}
      <small role="status"></small>`;
    for(const input of zone.querySelectorAll('input')){
      const p=x.plans[+input.dataset.prise];
      input.onchange=async()=>{
        zone.inert=true;
        try{
          const r=await appel('POST','/api/tournage',{cible:e.projet.cible,revision:x.revision,id:p.id,fait:input.checked});
          if(listeVue===cle&&etat()?.projet?.cible===e.projet.cible)prises({...e,tournage:r});
        }catch(err){
          input.checked=p.fait;
          const note=zone.querySelector('[role=status]');if(note)note.textContent=err.message;
        }finally{zone.inert=false;}
      };
    }
  }
  return {vider,prises};
}
