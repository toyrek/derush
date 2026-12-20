export async function assistantTournage(o){
  const {esc,page,lire,cliquer,bouton,statut,demander}=o;
  let r=await demander('tournage-etat'),sale=false;
  if(!o.actif())return;
  o.garder(()=>sale);
  function afficher(){
    page('Prépare une liste pour le terrain. Seules les lignes enregistrées et activées ici apparaissent sur un téléphone relié avec le droit de pilotage.',
      `<div class="real-ligne">${bouton('suggerer','Repérer les prises manquantes',true)}${bouton('actualiser','Relire les coches')}</div>
      <label class="real-option"><input data-avis type="checkbox"> Envoyer les intentions, les descriptions et les paroles déjà repérées à mon IA pour des suggestions supplémentaires</label>
      <p>Les images décrites sont un échantillon. Écarte les suggestions qui sont déjà dans tes rushes.</p>
      ${r.nouveaux?'<p class="real-reserve">Les rushes ont changé. Relance le repérage avant de partir.</p>':''}
      <div data-liste></div>
      <div class="real-ligne"><input data-nouveau maxlength="180" aria-label="Prise à tourner" placeholder="Une prise à tourner">${bouton('ajouter','Ajouter')}</div>
      <label class="real-option"><input data-actif type="checkbox" ${r.actif?'checked':''}> Afficher cette liste sur mes téléphones autorisés</label>
      <div class="real-ligne">${bouton('sauver','Enregistrer la liste',true)}${bouton('tel','Relier mon téléphone')}</div>`);
    function lignes(){
      const zone=lire('[data-liste]');
      zone.innerHTML=`<h5>${r.plans.filter(p=>p.fait).length} / ${r.plans.length} prises faites</h5>`+r.plans.map((p,i)=>`<div class="real-prise" data-prise="${i}">
        <input aria-label="Prise faite" type="checkbox" ${p.fait?'checked':''}><label><small>${esc(p.origine)}</small><input type="text" aria-label="Description" maxlength="180" value="${esc(p.texte)}"></label>
        <button class="btn">Retirer</button></div>`).join('');
      for(const row of zone.querySelectorAll('[data-prise]')){
        const i=+row.dataset.prise;
        row.querySelector('input[type=text]').oninput=ev=>{r.plans[i].texte=ev.target.value;sale=true;};
        row.querySelector('input[type=checkbox]').onchange=ev=>{r.plans[i].fait=ev.target.checked;sale=true;lignes();};
        o.agir(row.querySelector('button'),()=>{r.plans.splice(i,1);sale=true;lignes();});
      }
    }
    function ajouter(p){
      if(r.plans.length>=120)throw Error('120 prises au maximum.');
      if(!p.texte.trim())throw Error('Indique ce que tu veux tourner.');
      r.plans.push(p);sale=true;
    }
    lignes();
    cliquer('suggerer',async()=>{
      const x=await o.effectuer('tournage-proposer',{avis:lire('[data-avis]').checked},'Lecture du storyboard et des rushes…');
      const avant=r.plans.length;
      for(const p of x.plans)if(!r.plans.some(b=>b.texte===p.texte)&&r.plans.length<120)ajouter(p);
      lignes();
      statut(x.examines+' vidéos examinées, dont '+x.decrits+' décrites. '+(r.plans.length-avant)+' suggestions ajoutées à relire.');
    });
    cliquer('ajouter',()=>{const el=lire('[data-nouveau]');ajouter({texte:el.value,origine:'Ajout personnel',fait:false});el.value='';lignes();});
    lire('[data-actif]').onchange=()=>{sale=true;};
    cliquer('sauver',async()=>{
      r=await demander('tournage-enregistrer',{revision:r.revision,plans:r.plans,actif:lire('[data-actif]').checked});
      sale=false;afficher();statut(r.actif?'Liste disponible sur les téléphones autorisés.':'Liste enregistrée sur ce PC.');
    });
    cliquer('tel',()=>{if(sale)throw Error('Enregistre tes prises avant d’ouvrir la fenêtre du téléphone.');o.fermer();o.aller('telephone');});
    cliquer('actualiser',async()=>{
      if(sale)throw Error('Enregistre tes changements ou quitte sans les garder.');
      r=await demander('tournage-etat');afficher();
    });
  }
  afficher();
}
