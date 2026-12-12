// Accepte les pourcentages de Studio et les ratios du rapport Analytics, y compris les relectures supérieures à 100 %.

/** Découpe une ligne en cases. Une case entre guillemets garde ses séparateurs : « "1,5","45,2" » fait deux cases. */
function casesDeLigne(ligne, separateur) {
  const cases = [];
  let courante = '', entreGuillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === '"' && entreGuillemets && ligne[i + 1] === '"') { courante += '"'; i++; } // un guillemet doublé en vaut un
    else if (c === '"') entreGuillemets = !entreGuillemets;
    else if (c === separateur && !entreGuillemets) { cases.push(courante.trim()); courante = ''; }
    else courante += c;
  }
  cases.push(courante.trim());
  return cases;
}

/** Un nombre de tableur : « 45,2 % », « 1 000 » (espaces des milliers), « 0.8 ». NaN pour une case vide ou un mot. */
function nombreDeTableur(s) {
  const net = String(s ?? '').replace(/[\s  %]/g, '').replace(',', '.');
  return net === '' ? NaN : Number(net);
}

/** Un temps : des secondes (« 12,5 ») ou une durée (« 1:02:03 »). */
const tempsDeTableur = (s) => (s.includes(':') ? s.split(':').reduce((total, partie) => total * 60 + nombreDeTableur(partie), 0) : nombreDeTableur(s));

/**
 * Lit un tableau de rétention (CSV de YouTube Studio, rapport Analytics, tableau collé). Rend ses points et le nombre de
 * lignes laissées de côté : une ligne « Total », une case vide ou un mot ne font plus refuser tout le tableau.
 */
export function lireTableau(texte, duree) {
  const lignes = texte.trim().split(/\r?\n/).filter((l) => l.trim());
  if (lignes.length < 2) throw new Error('Choisis un CSV ou colle le tableau avec ses en-têtes.');
  const separateur = lignes[0].includes('\t') ? '\t' : lignes[0].includes(';') ? ';' : ',';
  const titres = casesDeLigne(lignes.shift(), separateur).map((s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''));
  const it = titres.findIndex((s) => /temps|second|position|video.*time|elapsed|progress|relative.*time/.test(s));
  const ip = titres.findIndex((s) => /retention|audiencewatchratio|spectateurs|visionnage relative|^pourcent|^%/.test(s));
  if (it < 0 || ip < 0 || it === ip) throw new Error('Colonnes attendues : temps (s) et rétention (%), ou elapsedVideoTimeRatio et audienceWatchRatio.');
  const enRatio = /elapsedvideotimeratio/.test(titres[it]), enPourcent = /%|percent|pourcent|relative.*time/.test(titres[it]);
  const points = [];
  let ignorees = 0;
  for (const ligne of lignes) {
    const v = casesDeLigne(ligne, separateur);
    const t = tempsDeTableur(v[it] ?? ''), mesure = nombreDeTableur(v[ip]);
    if (!Number.isFinite(t) || !Number.isFinite(mesure)) { ignorees++; continue; }
    const temps = enRatio ? t * duree : enPourcent || v[it].includes('%') ? t * duree / 100 : t;
    points.push({temps, pourcent: mesure * (titres[ip] === 'audiencewatchratio' ? 100 : 1)});
  }
  if (points.length < 2) throw new Error('Le tableau doit contenir au moins deux lignes de mesures : un temps et une rétention.');
  return {points, ignorees};
}
export const pointsDuTableau = (texte, duree) => lireTableau(texte, duree).points;
// Conserver les temps réellement mesurés. Une courbe de rétention peut dépasser 100 %.
// On rapproche les mêmes secondes dans les deux exports, sans inventer de point intermédiaire.
export function comparerRetention(a,b) {
  const borne=Math.min(a.duree,b.duree);
  const index=new Map(b.points.map(p=>[Math.round(p.temps*1000),p]));
  const communs=[];
  for(const p of a.points){
    const q=index.get(Math.round(p.temps*1000));
    if(!q||Math.max(p.temps,q.temps)>borne)continue;
    communs.push({temps:p.temps,a:p.pourcent,b:q.pourcent,ecart:p.pourcent-q.pourcent});
  }
  if(communs.length<=6)return communs;
  const retenus=new Set();
  for(const t of [3,6,15,30,borne/2,borne]){
    if(t>borne)continue;
    const point=communs.reduce((x,y)=>Math.abs(y.temps-t)<Math.abs(x.temps-t)?y:x);
    retenus.add(point);
  }
  return [...retenus].sort((x,y)=>x.temps-y.temps);
}

function dessinerComparaison(zone,a,b,film) {
  if(!b.points?.length){zone.textContent='Aucune mesure sur la seconde vidéo. Choisis cette vidéo en haut pour y importer sa courbe.';return;}
  const fin=Math.max(a.duree,b.duree);
  const max=Math.max(100,...a.points.map(p=>p.pourcent),...b.points.map(p=>p.pourcent));
  const trace=(r,couleur)=>'<polyline fill="none" stroke="'+couleur+'" vector-effect="non-scaling-stroke" stroke-width="2" points="'+
    r.points.map(p=>(600*p.temps/fin).toFixed(2)+','+(120-120*p.pourcent/max).toFixed(2)).join(' ')+'"/>';
  const nombre=x=>x.toLocaleString('fr-FR',{maximumFractionDigits:1});
  const lignes=comparerRetention(a,b);
  zone.innerHTML='<div class="imp-retete"><b>Vidéo ouverte</b><b>Seconde vidéo</b></div>'+
    '<svg class="imp-courbes" viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Rétention comparée en secondes">'+trace(a,'#80dfc6')+trace(b,'#ff8b79')+'</svg>'+
    '<div class="imp-retete"><span>0 s</span><span>'+nombre(fin)+' s</span></div>'+
    (lignes.length?'<p>Aux mêmes instants, vidéo ouverte moins seconde vidéo</p><div class="imp-releve">'+lignes.map(p=>'<button class="btn petit" data-instant="'+p.temps+'"><b>'+nombre(p.temps)+' s</b><span>'+nombre(p.a)+' %</span><span>'+nombre(p.b)+' %</span><strong>'+(p.ecart>0?'+':'')+nombre(p.ecart)+' pts</strong></button>').join('')+'</div>':'<p>Aucun instant commun aux relevés. Les deux tracés restent consultables.</p>')+
    '<p>Compare des vidéos de durée proche, sur le même réseau, à audience et délai de mesure comparables. Un écart seul ne donne pas sa cause.</p>';
  zone.querySelectorAll('[data-instant]').forEach(x=>{x.onclick=()=>{film.currentTime=Number(x.dataset.instant);};});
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
        const autres=videos.filter(x=>x.nom!==v.nom);
        if(autres.length){
          const div=document.createElement('div');
          div.className='imp-comparaison';
          div.innerHTML='<label>Comparer la rétention avec '+select('comparer-avec',[['','Choisir une autre version'],...autres.map(x=>[x.nom,x.titre+' · '+x.nom])])+'</label><div data-comparaison></div>';
          el('[data-chutes]').after(div);
          const choix=div.querySelector('select'),zone=div.querySelector('[data-comparaison]');
          choix.onchange=async()=>{
            const autre=autres.find(x=>x.nom===choix.value);
            zone.textContent=autre?'Lecture des mesures…':'';
            if(!autre)return;
            const afficher=()=>ici()&&div.isConnected&&choix.value===autre.nom;
            try{
              const b=await commande('lire_retention',{video:autre.nom,revision:autre.revision});
              if(afficher())dessinerComparaison(zone,r,b,film);
            } catch(e){if(afficher())zone.textContent=e.message;}
          };
        }
        el('[data-courbe]').onclick=(e)=>{const rect=e.currentTarget.getBoundingClientRect();film.currentTime=Math.max(0,Math.min(fin,(e.clientX-rect.left)*fin/rect.width));};
      }
      const duree=()=>{const t=Number.isFinite(film.duration)?film.duration:v.duree;if(!(t>0))throw new Error('Attends la lecture de la durée du fichier.');return t;};
      actions.importer=async()=>{const fichier=el('[data-fichier]').files[0];if(fichier?.size>1000000)throw new Error('Tableau limité à un mégaoctet.');
        const t=duree(),tableau=lireTableau(fichier?await fichier.text():el('[data-csv]').value,t);
        await commande('importer_retention',{...cible,duree:t,points:tableau.points});dessiner(await commande('lire_retention',cible));
        // les lignes écartées sont dites : un tableau lu à moitié ne passe pas pour un tableau complet
        if(ici())info.textContent=tableau.points.length+' mesures importées.'+(tableau.ignorees?' '+tableau.ignorees+' ligne(s) sans mesure lisible laissée(s) de côté.':'');};
      actions.youtube=async()=>{const jeton=el('[data-jeton]'),valeur=jeton.value;jeton.value='';
        if(valeur)await api('POST','/api/atelier-editorial/autoriser-retention',{...cible,identifiant:el('[data-chaine]').value.trim(),jeton:valeur});
        dessiner(await commande('lire_retention_youtube',{...cible,duree:duree(),debut:el('[data-de]').value,fin:el('[data-fin]').value}));};
    };
    dessiner(await commande('lire_retention',cible));
  }
  liste.onchange=()=>charger().catch(e=>{info.textContent=e.message;});await charger();
}
