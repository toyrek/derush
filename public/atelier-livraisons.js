// Accepte les pourcentages de Studio et les ratios du rapport Analytics, y compris les relectures supérieures à 100 %.
export function pointsDuTableau(texte,duree) {
  const lignes=texte.trim().split(/\r?\n/).filter(Boolean);
  if(lignes.length<2)throw new Error('Choisis un CSV ou colle le tableau avec ses en-têtes.');
  const separateur=lignes[0].includes('\t')?'\t':lignes[0].includes(';')?';':',';
  const cases=(l)=>l.split(separateur).map(s=>s.trim().replace(/^"|"$/g,''));
  const titres=cases(lignes.shift()).map(s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,''));
  const it=titres.findIndex(s=>/temps|second|position|video.*time|elapsed|progress|relative.*time/.test(s));
  const ip=titres.findIndex(s=>/retention|audiencewatchratio|spectateurs|^pourcent|^%/.test(s));
  if(it<0 || ip<0 || it===ip)throw new Error('Colonnes attendues : temps (s) et rétention (%), ou elapsedVideoTimeRatio et audienceWatchRatio.');
  const nombre=(s)=>Number(s?.replace('%','').replace(',','.').trim());
  return lignes.map(l=>{const v=cases(l);if(!v[it] || !v[ip])throw new Error('Une ligne du tableau est incomplète.');
    const ts=v[it].includes(':')?v[it].split(':').reduce((n,s)=>n*60+nombre(s),0):nombre(v[it]);
    const temps=/elapsedvideotimeratio/.test(titres[it])?ts*duree:/\%|percent|pourcent|relative.*time/.test(titres[it]) || v[it].includes('%')?ts*duree/100:ts;
    return {temps,pourcent:nombre(v[ip])*(titres[ip]==='audiencewatchratio'?100:1)};});
}
export async function relireLivraison(nom,{zone,info,el,esc,bouton,select,actions,api,commande,urlVideo,actif,viser,fermer}) {
  const {videos}=await api('GET','/api/publication/videos');if(!actif())return;
  if(!videos.length){zone.textContent='Rends d’abord une vidéo.';return;}
  zone.innerHTML=select('video',videos.map((v)=>[v.nom,v.titre+' · '+v.nom]))+'<video data-film playsinline controls preload="metadata"></video><div data-rapport></div>';
  const liste=el('[data-video]'),film=el('[data-film]'),rapport=el('[data-rapport]');let chargement=0;
  async function charger() {
    const k=++chargement,v=videos.find((x)=>x.nom===liste.value),cible={video:v.nom,revision:v.revision};
    film.src=urlVideo(v.nom);const ici=()=>actif()&&k===chargement;
    if(nom==='Contrôle'){
      const montrer=(r)=>{if(!ici())return;
        rapport.innerHTML=(r.controles??[]).map((c)=>'<p>'+esc(c.t??'')+'</p>').join('')+(r.lecture?.raison?'<p>'+esc(r.lecture.raison)+'</p>':'')+r.defauts.map((d,i)=>'<p>'+esc(d.temps.toFixed(2)+' s · '+d.texte+' · '+d.detail)+' '+bouton('voir'+i,'Voir l’image')+(d.montage?' '+bouton('corriger'+i,'Ouvrir le bloc'):'')+'</p>').join('')+bouton('recontroler','Recontrôler ce fichier');
        r.defauts.forEach((d,i)=>{actions['voir'+i]=()=>{film.currentTime=d.temps;};
          actions['corriger'+i]=()=>{fermer();viser(d.montage);};});};
      actions.recontroler=async()=>{info.textContent='Lecture des textes du rendu…';montrer(await commande('controler_livraison',cible));if(ici())info.textContent='Contrôle terminé.';};
      montrer(await commande('lire_controle_livraison',cible));return;
    }
    const dessiner=(r)=>{
      if(!ici())return;
      const points=r.points??[],max=Math.max(100,...points.map((p)=>p.pourcent));
      const fin=r.duree || v.duree || 1, coord=points.map((p)=>[(p.temps/fin*600).toFixed(2),(120-120*p.pourcent/max).toFixed(2)].join(',')).join(' ');
      rapport.innerHTML=(points.length?'<svg data-courbe viewBox="0 0 600 120" role="img" aria-label="Rétention mesurée par instant"><polyline fill="none" stroke="currentColor" stroke-width="2" points="'+coord+'"/></svg><div data-chutes></div>':'<p>Aucune courbe mesurée pour cette version.</p>')+
        '<label>Tableau temps (s) et rétention (%) <textarea data-csv rows="4" placeholder="temps;retention"></textarea></label><input data-fichier type="file" accept=".csv,.tsv,text/csv"> '+bouton('importer','Importer les mesures')+
        '<details><summary>Lire depuis YouTube Analytics</summary><label>Identifiant YouTube <input data-chaine maxlength="11"></label><label>Jeton OAuth de lecture de la chaîne <input type="password" autocomplete="off" data-jeton></label><label>Du <input type="date" data-de></label><label>Au <input type="date" data-fin></label>'+bouton('youtube','Lire la période autorisée')+'</details>';
      if(points.length){
        const chutes=points.filter((p)=>p.variation<0).sort((a,b)=>a.variation-b.variation).slice(0,8);
        el('[data-chutes]').innerHTML=chutes.map((p,i)=>bouton('chute'+i,p.temps.toFixed(1)+' s · '+p.variation.toFixed(1)+' points'+(p.source?' · '+(p.source.plan??p.source.media):''))).join(' ');
        chutes.forEach((p,i)=>{actions['chute'+i]=()=>{film.currentTime=p.temps;};});
        el('[data-courbe]').onclick=(e)=>{const rect=e.currentTarget.getBoundingClientRect();film.currentTime=Math.max(0,Math.min(fin,(e.clientX-rect.left)*fin/rect.width));};
      }
      const duree=()=>{const t=Number.isFinite(film.duration)?film.duration:v.duree;if(!(t>0))throw new Error('Attends la lecture de la durée du fichier.');return t;};
      actions.importer=async()=>{const fichier=el('[data-fichier]').files[0];if(fichier?.size>1000000)throw new Error('Tableau limité à un mégaoctet.');
        const t=duree();await commande('importer_retention',{...cible,duree:t,points:pointsDuTableau(fichier?await fichier.text():el('[data-csv]').value,t)});dessiner(await commande('lire_retention',cible));};
      actions.youtube=async()=>{const jeton=el('[data-jeton]'),valeur=jeton.value;jeton.value='';
        if(valeur)await api('POST','/api/atelier-editorial/autoriser-retention',{...cible,identifiant:el('[data-chaine]').value.trim(),jeton:valeur});
        dessiner(await commande('lire_retention_youtube',{...cible,duree:duree(),debut:el('[data-de]').value,fin:el('[data-fin]').value}));};
    };
    dessiner(await commande('lire_retention',cible));
  }
  liste.onchange=()=>charger().catch(e=>{info.textContent=e.message;});await charger();
}
