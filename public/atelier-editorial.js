import {instantCommun} from './correspondance.js';
import {tourner} from './atelier-tournage.js';
import {relireLivraison} from './atelier-livraisons.js';
import {PISTES_PROTEGEES} from '/commun.js';

const familles = [
  {nom:'Préparer', icone:'dossier', outils:[['Storyboard','Storyboard'],['Chutiers','Chutiers'],['Prises','Chercher une prise'],['Collecte','Collecte de rushs'],['Texte seul','Avis sur un texte']]},
  {nom:'Monter', icone:'calques', outils:[['Séquences','Séquences'],['Caméras','Multicaméra'],['Voix','Identifier les voix'],['Gestes','Gestes de l’IA'],['Protections','Protections']]},
  {nom:'Habiller', icone:'baguette', outils:[['Sous-titres','Sous-titres'],['Images clés','Images clés']]},
  {nom:'Vérifier', icone:'oeil', outils:[['Passages','Comparer les versions'],['Contrôle','Contrôle qualité'],['Retours','Retours du client'],['Rétention','Rétention'],['Crédits','Crédits']]},
];
const icone = nom => '<svg class="ic" aria-hidden="true"><use href="#i-'+nom+'"/></svg>';

/** `avis` : une phrase à montrer sous le premier outil ouvert (pourquoi l'atelier s'ouvre là). */
export async function ouvrirAtelier({api,feuille,fermerFeuille,esc,projet,porte,temps,selection,urlVideo,urlMedia,aller,note,viser,styleVignette,premier='Storyboard',avis=''}) {
  const commande = async (nom,a={}) => (await api('POST','/api/atelier-editorial/'+nom,a)).donnees;
  const geste = async (nom,a={}) => (await porte.jouer(nom,a,'Montage')).donnees;
  const f = feuille(`<section class="at-studio" role="dialog" aria-modal="true" aria-labelledby="titre-atelier">
    <header class="studio-entete"><span class="studio-signe">${icone('calques')}</span><h3 id="titre-atelier">Atelier de montage</h3>
      <button class="icone-btn studio-fermer" data-fermer aria-label="Fermer l’atelier">${icone('fermer')}</button></header>
    <div class="at-disposition"><nav data-familles aria-label="Étapes du montage"></nav>
      <div class="at-travail"><nav data-onglets aria-label="Outils de l’étape"></nav>
        <section data-corps aria-label="Outil ouvert"></section><p role="status" data-info></p></div></div></section>`,true);
  f.classList.add('feuille-atelier');
  const zone = f.querySelector('[data-corps]'), info = f.querySelector('[data-info]');
  const select = (nom, valeurs) => '<select aria-label="'+esc(nom)+'" data-'+nom+'>'+valeurs.map(([val,lib]) => '<option value="'+esc(val)+'">'+esc(lib)+'</option>').join('')+'</select>';
  // le nom de l'action vient parfois d'un nom donné par la personne (un chutier, une prise) : il est échappé comme le reste
  const bouton = (act,lib) => '<button class="btn petit" type="button" data-action="'+esc(act)+'">'+esc(lib)+'</button>';
  const el = (s) => zone.querySelector(s);
  const nav = f.querySelector('[data-onglets]'), etapes = f.querySelector('[data-familles]');
  const derniers = new Map();
  etapes.innerHTML = familles.map(g=>'<button type="button" data-famille="'+g.nom+'">'+icone(g.icone)+g.nom+'</button>').join('');
  nav.innerHTML = familles.map(g=>'<div data-groupe="'+g.nom+'">'+g.outils.map(([cle,titre])=>bouton(cle,titre)).join('')+'</div>').join('');
  let page=0, outilOuvert, nettoyer=()=>{}, rushCredite=null;
  f.avantFermeture = () => { page++; nettoyer(); };
  f.querySelector('[data-fermer]').onclick = fermerFeuille;
  etapes.onclick = e => {
    const nom = e.target.closest('[data-famille]')?.dataset.famille;
    const groupe = familles.find(g=>g.nom===nom);
    if (groupe && !groupe.outils.some(([cle])=>cle===outilOuvert)) void montrer(derniers.get(nom) ?? groupe.outils[0][0]);
  };
  nav.onclick = e => {
    const nom = e.target.closest('[data-action]')?.dataset.action;
    if (nom && nom!==outilOuvert) void montrer(nom);
  };
  async function montrer(nom) {
    const groupe = familles.find(g=>g.outils.some(([cle])=>cle===nom));
    if (!groupe) return;
    outilOuvert=nom; derniers.set(groupe.nom,nom);
    for (const b of etapes.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.famille===groupe.nom));
    for (const liste of nav.children) liste.hidden=liste.dataset.groupe!==groupe.nom;
    zone.setAttribute('aria-label',groupe.outils.find(([cle])=>cle===nom)[1]);
    const p=projet(),n = ++page; nettoyer(); nettoyer=()=>{}; zone.onkeydown=null;zone.replaceChildren(); info.textContent='';
    for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.action === nom));
    const actions = {};
    zone.onclick = async (e) => { const b=e.target.closest('[data-action]'); if (!b || !actions[b.dataset.action]) return;
      b.disabled=true; try { await actions[b.dataset.action](b); } catch (err) { if (n===page) info.textContent=err.message; } finally { b.disabled=false; } };
    try {
      const contexte={p,zone,info,el,esc,bouton,select,actions,api,commande,geste,urlMedia,urlVideo,viser,fermer:fermerFeuille,actif:()=>n===page && f.isConnected};
      if(['Caméras','Voix','Collecte'].includes(nom)){await tourner(nom,contexte);return;}
      if(['Contrôle','Rétention'].includes(nom)){await relireLivraison(nom,contexte);return;}
      if(nom==='Séquences'){
        const choix=await commande('lister_sequences');if(n!==page)return;
        const nomDe=(id)=>choix.find(s=>s.id===id)?.nom ?? id;
        zone.innerHTML=select('sequence',choix.map(s=>[s.id,s.nom+(s.variante_de?' · variante de '+nomDe(s.variante_de):'')]))+' '+bouton('ouvrir','Ouvrir')+' '+bouton('chapitre','Insérer comme chapitre')+'<label>Nom du nouvel essai <input data-nom></label>'+bouton('variante','Dupliquer en variante')+'<label>Plan source '+select('origine',p.montage.filter(x=>x.type==='plan').map(x=>[x.id,x.id+' · '+(x.titre||x.media)]))+'</label>'+select('champ',['titre','notes','entree','sortie','son','couleur'].map(s=>[s,s]))+' '+bouton('reporter','Reporter ce réglage dans la variante choisie');
        const rang=(cle,lib)=>'<label>'+lib+' <input data-'+cle+' type="number" step="1" min="1" value="1"></label>';
        zone.insertAdjacentHTML('beforeend','<h4>Reprendre des plans dans la vidéo ouverte</h4>'
          +rang('de-source','Premier plan de la séquence choisie')+rang('a-source','Dernier plan à reprendre')
          +rang('de-cible','Premier plan à remplacer')+rang('a-cible','Dernier plan à remplacer')
          +bouton('voir-passage','Voir le remplacement')+' <span data-appliquer></span>');
        const seq=el('[data-sequence]');seq.value=p.sequence;
        const choixPassage=()=>({sequence:seq.value,de_source:el('[data-de-source]').valueAsNumber,a_source:el('[data-a-source]').valueAsNumber,
          de_cible:el('[data-de-cible]').valueAsNumber,a_cible:el('[data-a-cible]').valueAsNumber});
        actions['voir-passage']=async()=>{
          const args=choixPassage(), r=await geste('reprendre_plans_variante',args);if(n!==page)return;
          info.textContent=r.plans_pris.length+' plan(s) à reprendre. Durée du film '+r.duree_avant.toFixed(2)+' s → '+r.duree_apres.toFixed(2)+' s.';
          el('[data-appliquer]').innerHTML=bouton('reprendre','Appliquer le remplacement');
          actions.reprendre=async()=>{
            if(JSON.stringify(choixPassage())!==JSON.stringify(args))throw new Error('Les plans choisis ont changé. Revois le remplacement.');
            await geste('reprendre_plans_variante',{...args,revision:r.revision});await montrer(nom);
          };
        };
        actions.ouvrir=async()=>{await geste('ouvrir_sequence',{sequence:seq.value});await montrer(nom);};
        actions.variante=async()=>{const nom=el('[data-nom]').value.trim();if(!nom)throw new Error('Donne un nom à la variante.');await geste('creer_variante',{sequence:seq.value,nom});await montrer('Séquences');};
        actions.chapitre=async()=>{await geste('imbriquer_sequence',{sequence:seq.value});await montrer(nom);};
        // Le réglage part d'un plan de la vidéo d'origine, ouverte, vers sa copie dans la variante choisie. Hors de cette
        // position, le serveur répondait à côté (« le plan source ou sa copie a été retiré ») : on dit quoi ouvrir ou choisir.
        actions.reporter=async()=>{
          const origine=choix.find(s=>s.id===seq.value)?.variante_de;
          if(!origine)throw new Error('« '+nomDe(seq.value)+' » n’est pas une variante. Choisis dans la liste la variante qui doit recevoir le réglage.');
          if(origine!==p.sequence)throw new Error('Ouvre d’abord « '+nomDe(origine)+' » : le réglage part d’un de ses plans vers la variante choisie.');
          await geste('reporter_correction',{sequence:seq.value,plan:el('[data-origine]').value,champ:el('[data-champ]').value});await montrer(nom);
        };return;
      }
      if (nom === 'Passages' || nom === 'Retours') {
        const {videos} = await api('GET','/api/publication/videos'); if (n!==page) return;
        if (!videos.length) { zone.textContent='Crée une vidéo pour la revoir ici.'; return; }
        const vs=videos.map((v) => [v.nom,v.titre+' · '+v.nom]), cible=(v) => ({video:v.nom,revision:v.revision});
        if (nom === 'Retours') {
          zone.innerHTML=select('video',vs)+' '+bouton('copie','Copier cette vidéo sur Drive pour le client')+'<div data-retours></div>';
          actions.copie=async()=>{const v=videos.find(x=>x.nom===el('[data-video]').value);await commande('copier_livraison_revue',cible(v));info.textContent='Copie déposée dans le dossier Dérush du Drive. Le partage avec le client se règle dans Drive.';};
          const remplir = async () => { const v=videos.find((x) => x.nom===el('[data-video]').value), retours=await commande('lire_commentaires',cible(v)); if(n!==page || v.nom!==el('[data-video]').value)return;
            el('[data-retours]').innerHTML=retours.map((r) => '<p>'+esc(r.temps.toFixed(2)+' s · '+r.texte)+' '+bouton(r.id,r.resolu?'Rouvrir':'Résoudre')+'</p>').join('') || 'Aucun retour sur cette version.';
            for(const r of retours) actions[r.id]=async()=>{await commande('resoudre_commentaire',{...cible(v),id:r.id,resolu:!r.resolu}); await remplir();}; };
          el('[data-video]').onchange=remplir; await remplir(); return;
        }
        zone.innerHTML='<div class="rangee">'+select('avant',vs)+select('apres',vs)+'</div><div class="at-comparer"><video data-a playsinline preload="metadata"></video><video data-b playsinline preload="metadata"></video></div><div class="rangee">'+bouton('lire','Lire / pause')+bouton('son','Écouter l’autre version')+'<label>Boucle <input data-boucle type="checkbox" checked></label></div><label>Passage <input data-t type="range" min="0" max="1" step="0.02"></label><label>Partage de l’image <input data-part type="range" min="0" max="100" value="50"></label>';
        const a=el('[data-a]'), b=el('[data-b]'), barre=el('[data-t]'), av=el('[data-avant]'), ap=el('[data-apres]');
        av.selectedIndex=Math.min(1,vs.length-1); b.muted=true;
        let ca=[],cb=[],de=0,requete=0;
        const caler=() => { const t=instantCommun(ca,cb,a.currentTime); b.style.visibility=t===null && ca.length && cb.length ? 'hidden':'visible';
          if (t===null && ca.length && cb.length) { b.pause(); return; }
          const tb=t ?? a.currentTime; if(Math.abs(b.currentTime-tb)>0.1) b.currentTime=tb;
          if (!a.paused && b.paused) b.play().catch(()=>{}); };
        const charger=async()=>{ const k=++requete; a.pause();b.pause(); const x=videos[av.selectedIndex],y=videos[ap.selectedIndex];
          a.src=urlVideo(x.nom);b.src=urlVideo(y.nom); de=0;barre.value=0;
          const [ra,rb]=await Promise.all([commande('lire_passages_livres',cible(x)),commande('lire_passages_livres',cible(y))]); if(k!==requete || n!==page)return;
          ca=ra.passages;cb=rb.passages;info.textContent=ca.length&&cb.length?'Les deux lectures suivent le même rush.':'Ancienne livraison sans carte des rushes. Lecture au même temps du film.'; };
        av.onchange=ap.onchange=()=>charger().catch((e)=>{info.textContent=e.message;}); a.onloadedmetadata=()=>{barre.max=String(Math.max(0,a.duration-0.01));};
        barre.oninput=()=>{de=Number(barre.value);a.currentTime=de;caler();}; el('[data-part]').oninput=(e)=>{b.style.clipPath='inset(0 0 0 '+e.target.value+'%)';};
        a.ontimeupdate=()=>{if(el('[data-boucle]')?.checked && a.currentTime>=de+4)a.currentTime=de;caler();}; a.onpause=()=>b.pause();
        a.onended=()=>{ if(el('[data-boucle]')?.checked){a.currentTime=de;a.play().catch(()=>{});} };
        actions.lire=()=>{if(a.paused)return a.play();a.pause();}; actions.son=()=>{a.muted=!a.muted;b.muted=!a.muted;};
        nettoyer=()=>{requete++;a.onended=null;a.ontimeupdate=null;a.pause();b.pause();}; await charger(); return;
      }
      if(nom==='Gestes'){
        const liste=await geste('revoir_gestes'); if(n!==page)return;
        zone.innerHTML='<label class="champ"><span>Retouche locale</span><input data-local placeholder="Baisse ce plan de 3 dB"></label>'+bouton('simuler','Voir le geste')+' <span data-proposition></span><div data-gestes></div>';
        actions.simuler=async()=>{const r=await geste('retouche_locale',{texte:el('[data-local]').value,id:selection(),temps:temps()});if(n!==page)return;
          el('[data-proposition]').innerHTML=esc(r.geste.outil.replaceAll('_',' '))+' '+bouton('appliquer','Appliquer'); actions.appliquer=async()=>{await geste('appliquer_gestes',r); await montrer(nom);};};
        el('[data-gestes]').innerHTML=liste.map((j)=>'<h4>'+esc(j.ia+' · '+j.nom.replaceAll('_',' ')+' · '+new Date(j.demande||j.le).toLocaleTimeString('fr'))+'</h4>'+j.gestes.map((x,i)=>'<p>'+esc((x.id || x.piste)+' · '+x.propriete)+' '+(x.id?bouton('voir'+j.id+'.'+i,'Voir le passage')+' ':'')+bouton(j.id+'.'+i,'Rétablir')+'</p>').join('')).join('');
        const {sequence}=await import('/commun.js');
        for(const j of liste)j.gestes.forEach((x,i)=>{actions['voir'+j.id+'.'+i]=()=>{const seg=sequence(p).segs.find(s=>s.it.id===x.id),e=p[x.piste]?.find(y=>y.id===x.id);
          const t=seg?.debut??e?.debut??e?.t??x.avant?.debut??x.avant?.t;if(!Number.isFinite(t))throw new Error('Cet élément a été retiré du montage.');fermerFeuille();aller(t);};});
        for(const j of liste)j.gestes.forEach((_,i)=>{actions[j.id+'.'+i]=async()=>{await geste('restaurer_changement',{demande:j.id,numero:i});await montrer(nom);};});return;
      }
      if(nom==='Storyboard'){
        let {cartes}=await commande('lire_storyboard'); if(n!==page)return;
        zone.innerHTML=`<div data-cartes></div><h4>Préparer un plan</h4>
          <div class="at-formulaire"><label class="at-large">Rush ou scène à tourner${select('media',p.medias.map(m=>[m.id,m.nom]))}</label>
          <label>Début (s)<input data-de type="number" step=".01" min="0" placeholder="0"></label>
          <label>Fin (s)<input data-fin type="number" min="0" step=".01"></label>
          <label class="at-large">Phrase ou intention<input data-phrase placeholder="Que doit raconter ce plan ?"></label></div>
          <div class="at-commandes">${bouton('ajouter','Ajouter au storyboard')}${cartes.length ? bouton('monter','Poser les cartes dans le montage') : ''}</div>`;
        const sauver=async(c)=>{await commande('ecrire_storyboard',{cartes:c});await montrer(nom);};
        el('[data-media]').insertAdjacentHTML('beforeend','<option value="">Scène à tourner</option>');
        el('[data-cartes]').innerHTML=cartes.map((x,i)=>{const m=p.medias.find(m=>m.id===x.media);return '<p>'+(m?.vignettes?'<span class="at-vignette" style="'+esc(styleVignette(m,x.de,34))+'"></span>':'')+esc((i+1)+'. '+(x.texte || x.media)+' · '+(m?.nom??'À tourner')+' · '+x.de+'–'+x.a+' s')+' '+bouton('haut'+i,'Monter')+' '+bouton('bas'+i,'Descendre')+' '+bouton('retirer'+i,'Retirer')+'</p>';}).join('');
        cartes.forEach((_,i)=>{for(const [k,d] of [['haut',-1],['bas',1]])actions[k+i]=()=>{const c=cartes.slice(),j=i+d;if(j<0||j>=c.length)return;[c[i],c[j]]=[c[j],c[i]];return sauver(c);};actions['retirer'+i]=()=>sauver(cartes.filter((_,k)=>k!==i));});
        // « Fin » laissée vide : le plan va jusqu'au bout du rush choisi (avant, la carte était refusée « en dehors du rush »)
        const finDuRush=()=>{const m=p.medias.find(x=>x.id===el('[data-media]').value);return m?Math.floor(m.duree*100)/100:null;};
        const montrerFin=()=>{el('[data-fin]').placeholder=finDuRush()??'';};
        el('[data-media]').onchange=montrerFin;montrerFin();
        const finChoisie=()=>{const saisie=el('[data-fin]').value;return saisie==='' && finDuRush()!==null?finDuRush():Number(saisie);};
        actions.ajouter=()=>sauver([...cartes,{media:el('[data-media]').value,manque:!el('[data-media]').value,de:Number(el('[data-de]').value),a:finChoisie(),texte:el('[data-phrase]').value}]);
        // un second clic reposerait toutes les cartes à la suite des premières
        let posees=false;
        actions.monter=async()=>{
          if(posees)throw new Error('Ces cartes viennent d’être posées dans le montage. Annule la pose ou change le storyboard avant de les poser de nouveau.');
          const r=await geste('monter_storyboard');await geste('appliquer_gestes',r);posees=true;note('Cartes ajoutées au montage.');};return;
      }
      if(nom==='Prises'){
        zone.innerHTML='<label class="champ"><span>Réplique</span><input data-phrase></label>'+bouton('chercher','Chercher les prises')+'<div data-resultats></div><video data-lecture controls hidden></video>';
        actions.chercher=async()=>{const liste=await commande('chercher_prises',{texte:el('[data-phrase]').value}); if(n!==page)return;
          el('[data-resultats]').innerHTML=liste.map((x,i)=>'<p><b>'+esc(x.nom)+'</b> '+esc(x.texte)+'<small> '+esc(x.motif)+'</small> '+bouton('lire'+i,'Écouter')+' '+bouton('choisir'+i,'Remplacer le plan sélectionné')+'</p>').join('') || 'Aucune prise correspondante.';
          liste.forEach((x,i)=>{actions['lire'+i]=()=>{const v=el('[data-lecture]');v.hidden=false;v.src=urlMedia(x.media,'lecture')+'#t='+x.de+','+x.a;return v.play();};
            actions['choisir'+i]=async()=>{await geste('remplacer_prise',{id:selection(),media:x.media,entree:x.de,duree:x.a-x.de});note('Prise remplacée.');};});};return;
      }
      if(nom==='Chutiers'){
        const liste=await commande('lire_chutiers'); if(n!==page)return;
        const jours=['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
        zone.innerHTML='<input data-nom aria-label="Nom du chutier" placeholder="Nom du chutier"> <input data-texte aria-label="Nom du rush ou parole" placeholder="Nom du rush ou parole"> '
          +select('genre',[['','Tous les médias'],['video','Vidéo'],['audio','Audio'],['image','Image']])+' '
          +select('jour',[['','Tous les jours de tournage'],...jours.map(j=>[j,j])])+' '
          +select('cadrage',[['','Tous les cadrages'],['large','Plan large'],['moyen','Plan moyen'],['rapproche','Plan rapproché']])
          +' <label><input data-inutilise type="checkbox"> Rushes inutilisés</label> <label><input data-son type="checkbox"> Son à reprendre</label> '
          +bouton('garder','Enregistrer la règle')+liste.map((r,i)=>'<h4>'+esc(r.nom)+' '+bouton('supprimer'+i,'Supprimer')+'</h4><p>'+esc(r.medias.map((m)=>m.nom).join(', ') || 'Aucun rush')+'</p>').join('');
        // un chutier se retire (seule sa règle part, jamais un rush) : avant, une règle enregistrée restait pour toujours
        liste.forEach((r,i)=>{actions['supprimer'+i]=async()=>{await commande('supprimer_chutier',{nom:r.nom});await montrer(nom);};});
        actions.garder=async()=>{
          const regle={texte:el('[data-texte]').value,inutilise:el('[data-inutilise]').checked,son_a_refaire:el('[data-son]').checked};
          for(const cle of ['genre','jour','cadrage'])if(el('[data-'+cle+']').value)regle[cle]=el('[data-'+cle+']').value;
          await commande('enregistrer_chutier',{nom:el('[data-nom]').value,regle});await montrer(nom);
        };return;
      }
      if(nom==='Images clés'){
        const plans=[...p.montage,...p.superpositions].filter((x)=>x.media);
        zone.innerHTML=select('plan',plans.map((x)=>[x.id,x.id+' · '+(x.titre||x.media)]))+select('parametre',[['gain','Volume (dB)'],['zoom','Zoom (1 = taille initiale)'],['x','Position X (%)'],['y','Position Y (%)'],['opacite','Opacité (0–1)']])+'<svg class="at-curve" data-graph viewBox="0 0 600 120" preserveAspectRatio="none" aria-label="Courbe réglable à la souris"></svg><small>Double-clique sur la courbe pour poser un point ; fais glisser un point pour le déplacer.</small><label>Temps dans le plan (s)<input data-temps type="number" step=".01" min="0" value="0"></label><label>Valeur <input data-valeur type="number" step=".1" value="0"></label>'+select('courbe',[['lineaire','Linéaire'],['douce','Douce']])+' '+bouton('point','Poser le point')+'<div data-points></div>';
        const id=el('[data-plan]'); if(plans.some((x)=>x.id===selection()))id.value=selection();
        const {PARAMETRES_CLES,valeurCle}=await import('./moteur.js');if(n!==page)return;
        // La valeur proposée est celle qui ne change rien (zoom 1, opacité 1, le volume du plan). Avec le 0 d'avant,
        // « Poser le point » rendait le plan invisible (opacité) ou était refusé (zoom).
        const proposerValeur=()=>{
          const parametre=el('[data-parametre]').value,it=plans.find(x=>x.id===id.value),[bas,haut,neutre]=PARAMETRES_CLES[parametre],champ=el('[data-valeur]');
          champ.min=bas;champ.max=haut;champ.value=parametre==='gain'?(it?.son?.gain_db??neutre):neutre;
        };
        const afficher=async()=>{if(!id.value)return;const cles=await geste('lire_images_cles',{id:id.value});if(n!==page)return;
          const parametre=el('[data-parametre]').value,graph=el('[data-graph]'),it=plans.find(x=>x.id===id.value);
          const [bas,haut]=PARAMETRES_CLES[parametre],duree=(it.sortie-it.entree)/(it.vitesse||1),points=cles[parametre]??[];
          const y=v=>120-120*(v-bas)/(haut-bas);
          const trace=Array.from({length:101},(_,i)=>6*i+','+y(valeurCle(cles,parametre,duree*i/100,parametre==='gain'?(it.son?.gain_db??0):undefined)).toFixed(2)).join(' ');
          graph.innerHTML='<polyline fill="none" stroke="currentColor" stroke-width="2" points="'+trace+'"/>'+points.map((v,i)=>'<circle data-point="'+i+'" r="6" cx="'+600*v.temps/duree+'" cy="'+y(v.valeur)+'"/>').join('');
          // Pose un point là où est la souris ; `ancien` : le point qu'on vient de faire glisser, qui change de place.
          const poser=async(ev,ancien)=>{
            try {const b=graph.getBoundingClientRect(),t=Math.round(Math.max(0,Math.min(1,(ev.clientX-b.left)/b.width))*duree*100)/100;
              const v=Math.round((haut-Math.max(0,Math.min(1,(ev.clientY-b.top)/b.height))*(haut-bas))*100)/100;
              const args={id:id.value,parametre}, gestes=[];
              if(ancien)gestes.push({outil:'regler_image_cle',arguments:{...args,temps:ancien.temps,retirer:true}});
              gestes.push({outil:'regler_image_cle',arguments:{...args,temps:Math.min(duree,t),valeur:v,courbe:ancien?.courbe??el('[data-courbe]').value}});
              const r=await geste('simuler_gestes',{gestes});await geste('appliquer_gestes',r);await afficher();
            }catch(e){if(n===page)info.textContent=e.message;}};
          // Un point se déplace en le faisant glisser ; un nouveau se pose d'un double-clic sur la courbe. Un simple clic
          // ne pose plus rien : il changeait le film sans qu'on l'ait voulu, et reposait de travers le point cliqué.
          let saisi=null;
          // La courbe n'est pas du texte. Sans cela, le double-clic sélectionnait la ligne d'aide, et faire glisser un
          // point devenait un glisser-déposer du navigateur, qui annulait le geste.
          graph.onselectstart=graph.ondragstart=ev=>ev.preventDefault();
          graph.onpointerdown=ev=>{if(ev.target.dataset.point===undefined)return;
            saisi={point:points[Number(ev.target.dataset.point)],x:ev.clientX,y:ev.clientY};graph.setPointerCapture(ev.pointerId);};
          graph.onpointercancel=()=>{saisi=null;};
          graph.onpointerup=ev=>{const s=saisi;saisi=null;if(s && Math.hypot(ev.clientX-s.x,ev.clientY-s.y)>=3)void poser(ev,s.point);};
          graph.ondblclick=ev=>{if(ev.target.dataset.point===undefined)void poser(ev,null);};
          el('[data-points]').innerHTML=Object.entries(cles).flatMap(([k,points])=>points.map((q,i)=>{const a=k+i;actions[a]=async()=>{await geste('regler_image_cle',{id:id.value,parametre:k,temps:q.temps,retirer:true});await afficher();};
            return '<p>'+esc(k+' · '+q.temps+' s · '+q.valeur)+' '+bouton(a,'Retirer')+'</p>';})).join('');};
        id.onchange=el('[data-parametre]').onchange=()=>{proposerValeur();afficher().catch((e)=>{if(n===page)info.textContent=e.message;});};
        proposerValeur();actions.point=async()=>{await geste('regler_image_cle',{id:id.value,parametre:el('[data-parametre]').value,temps:Number(el('[data-temps]').value),valeur:Number(el('[data-valeur]').value),courbe:el('[data-courbe]').value});await afficher();};await afficher();return;
      }
      if(nom==='Protections'){
        const protections=await geste('lire_protections'); if(n!==page)return;
        const portees={tout:'Tout le passage',son:'Le son',image:'L’image'};
        // chaque passage protégé se lit en clair (sa piste, ce qu'il garde, son intervalle) et se libère d'un clic
        const ligne=(r)=>'<p>'+esc((PISTES_PROTEGEES[r.piste]??r.piste)+' · '+(portees[r.portee]??portees.tout)+' · de '+r.debut+' à '+r.fin+' s')+' '+bouton(r.id,'Libérer')+'</p>';
        zone.innerHTML=select('piste',Object.entries(PISTES_PROTEGEES))+select('portee',Object.entries(portees))
          +'<label>De <input data-de type="number" min="0" step=".01" value="'+Number(temps()).toFixed(2)+'"></label><label> à <input data-fin type="number" min="0" step=".01"></label> '
          +bouton('proteger','Protéger')+protections.map(ligne).join('');
        actions.proteger=async()=>{
          await geste('proteger_passage',{piste:el('[data-piste]').value,portee:el('[data-portee]').value,debut:Number(el('[data-de]').value),fin:Number(el('[data-fin]').value)});
          await montrer(nom);
        };
        for(const r of protections)actions[r.id]=async()=>{await geste('proteger_passage',{retirer:r.id});await montrer(nom);};
        return;
      }
      if(nom==='Sous-titres'){
        const etat=await commande('lire_pistes_texte');if(n!==page)return;
        // les répliques portent des temps du film : après une coupe, la piste écrite ne tombe plus sur les paroles
        const alerte=etat.montage_change?'<p data-alerte><strong>Le montage a changé depuis l’écriture de cette piste.</strong> Ses répliques ont gardé leurs temps : relis-les, puis choisis « Utiliser cette piste ».</p>':'';
        zone.innerHTML=alerte+'<label>Langue <input data-langue value="'+esc(etat.active||'fr')+'" list="at-langues"><datalist id="at-langues">'+Object.keys(etat.langues).map(k=>'<option>'+esc(k)+'</option>').join('')+'</datalist></label><div data-lignes></div>'+bouton('ligne','Ajouter une réplique')
          +' <label>Glossaire de la piste écrite, une correction par ligne (mot = orthographe) <textarea data-glossaire></textarea></label>'+bouton('garder','Utiliser cette piste')+' '+bouton('auto','Utiliser la transcription');
        const ajouter=(x={debut:0,fin:1,texte:''})=>{const r=document.createElement('div');r.className='rangee';r.innerHTML='<input aria-label="Début en secondes" type="number" step=".01"><input aria-label="Fin en secondes" type="number" step=".01"><input aria-label="Sous-titre"><button class="btn petit">Retirer</button>';
          const [a,b,t]=r.querySelectorAll('input');a.value=x.debut;b.value=x.fin;t.value=x.texte;r.querySelector('button').onclick=()=>r.remove();el('[data-lignes]').append(r);};
        const charger=()=>{el('[data-lignes]').replaceChildren();for(const x of etat.langues[el('[data-langue]').value]??[])ajouter(x);};
        el('[data-langue]').onchange=charger;charger();el('[data-glossaire]').value=etat.glossaire.map((x)=>x.de+' = '+x.vers).join('\n');
        zone.insertAdjacentHTML('beforeend',' '+bouton('lexique','Charger le lexique du client')+' '+bouton('memoriser','Garder ce lexique pour le client'));
        const lexique=()=>el('[data-glossaire]').value.split('\n').filter(Boolean).map(s=>{const [de,vers]=s.split('=');return {de,vers};});
        actions.lexique=async()=>{const l=await commande('lire_glossaire_client');if(n===page)el('[data-glossaire]').value=l.map(x=>x.de+' = '+x.vers).join('\n');};
        actions.memoriser=async()=>{await commande('enregistrer_glossaire_client',{glossaire:lexique()});info.textContent='Lexique enregistré dans cet espace.';};
        actions.ligne=()=>ajouter({debut:temps(),fin:temps()+1,texte:''});
        const repliquesSaisies=()=>[...el('[data-lignes]').children].map(r=>{const [a,b,t]=r.querySelectorAll('input');return {debut:Number(a.value),fin:Number(b.value),texte:t.value};});
        actions.garder=async()=>{
          const repliques=repliquesSaisies();
          if(!repliques.length){
            // sans réplique, seul le glossaire est gardé : une piste vide prendrait la place de tous les sous-titres
            await geste('editer_sous_titres',{glossaire:lexique()});
            info.textContent='Glossaire gardé. Ajoute au moins une réplique pour utiliser une piste écrite : la vidéo garde ses sous-titres actuels.';return;
          }
          await geste('editer_sous_titres',{langue:el('[data-langue]').value,repliques,glossaire:lexique()});
          el('[data-alerte]')?.remove();
          info.textContent='Piste active. Elle garde ses temps si le montage change ensuite : relis-la après une coupe. Le choix d’affichage des sous-titres se trouve dans Habiller.';
        };
        actions.auto=async()=>{await geste('editer_sous_titres',{automatique:true});await montrer(nom);};return;
      }
      if(nom==='Texte seul'){
        const contexte=await commande('lire_contexte_projet');if(n!==page)return;
        zone.innerHTML='<label class="champ"><span>Texte transmis à Gemma sur cet ordinateur</span><textarea rows="7" maxlength="12000" data-contexte></textarea></label><label class="champ"><span>Ta demande</span><input maxlength="3000" data-demande></label>'+bouton('avis','Demander un avis')+'<p data-avis></p>';
        el('[data-contexte]').value=JSON.stringify(contexte,null,2).slice(0,12000);
        actions.avis=async()=>{const r=await commande('conseiller_sur_texte',{demande:el('[data-demande]').value,texte:el('[data-contexte]').value});if(n===page)el('[data-avis]').textContent=r.reponse;};return;
      }
      const credits=await commande('lire_credits'); if(n!==page)return;
      zone.innerHTML=select('media',p.medias.map((m)=>[m.id,m.nom]))+' <input data-auteur placeholder="Auteur"> <input data-source placeholder="Source"> <input data-licence placeholder="Licence ou autorisation"> '+bouton('credit','Garder le crédit')+credits.map((x)=>'<p>'+esc(x.plan+' · '+x.nom+' · '+(x.auteur || '')+' · '+(x.licence || 'Droits à compléter'))+'</p>').join('');
      // Les trois champs montrent le crédit déjà gardé pour le rush choisi : vides, ils partaient tous les trois, et
      // corriger la seule licence effaçait l'auteur et la source.
      const montrerCredit=async()=>{
        const media=el('[data-media]').value;if(!media)return;
        const garde=await commande('lire_credit_media',{media});
        if(n!==page || el('[data-media]').value!==media)return;
        for(const champ of ['auteur','source','licence'])el('[data-'+champ+']').value=garde[champ]??'';
      };
      // le panneau reste sur le rush dont on vient de garder le crédit (il revenait au premier de la liste)
      if(p.medias.some((m)=>m.id===rushCredite))el('[data-media]').value=rushCredite;
      el('[data-media]').onchange=()=>montrerCredit().catch((e)=>{if(n===page)info.textContent=e.message;});
      actions.credit=async()=>{
        rushCredite=el('[data-media]').value;
        await commande('crediter_media',{media:rushCredite,auteur:el('[data-auteur]').value,source:el('[data-source]').value,licence:el('[data-licence]').value});
        await montrer(nom);
      };
      await montrerCredit();
    } catch (err) { if(n===page)info.textContent=err.message; }
  }
  const ouverture = montrer(premier);
  etapes.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  await ouverture;
  if (avis && !info.textContent) info.textContent = avis;
}
