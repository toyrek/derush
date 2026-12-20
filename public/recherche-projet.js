// Une seule recherche dans les gestes de l’application et les éléments du projet ouvert.
// Tous les résultats sont locaux. Ouvrir un résultat ne lance ni montage ni publication.
const simplifier=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9\p{L}]+/gu,' ').trim();
const temps=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');

export function rechercheProjet(c) {
  const {esc,ic,videos,medias}=c;
  const f=c.feuille(`<section class="recherche-projet"><header>
    ${ic('loupe')}<input type="text" role="combobox" aria-controls="re-resultats" aria-expanded="true" aria-autocomplete="list"
      aria-label="Rechercher dans le projet" placeholder="Une réplique, un rush, une vidéo ou un outil…" maxlength="160" autocomplete="off" spellcheck="false">
    <button class="re-fermer" aria-label="Fermer la recherche">${ic('fermer')}</button></header>
    <div id="re-resultats" role="listbox" aria-label="Résultats"></div>
    <footer><span role="status"></span><span><kbd>↑</kbd> <kbd>↓</kbd> Choisir</span><span><kbd>Entrée</kbd> Ouvrir</span><span><kbd>Échap</kbd> Fermer</span></footer>
  </section>`);
  f.classList.add('re-feuille');
  const champ=f.querySelector('input'),liste=f.querySelector('#re-resultats'),info=f.querySelector('[role=status]');
  let actif=0, lignes=[], minuterie, demande=0;
  const valide=()=>champ.isConnected && c.actif();
  const outils=[
    ['derusher','Dérusher','Choisir les extraits et préparer une coupe','ciseaux','analyse rush paroles reaction image date montage automatique finition musique mixage'],
    ['voix','Studio voix','Inviter, réécouter et caler des prises','micro','voix off distance micro prompteur enregistrer lien invite telephone'],
    ['ia','Montage avec l’IA','Écrire une demande sans l’envoyer','etincelle','monter chatgpt codex claude gemini prompt gpt astra assistant'],
    ['impact','Impact','Repérer les blancs et les réactions oubliées','onde','rythme tiktok tendances viralite retention silence pause qualite analyse'],
    ['realisation','Réalisation','Préparer le scénario et vérifier le film','rendu','rendu cache extraits contrôle du brief diagnostic changements aperçu final scénario réalisateur sources référence carte du voyage GPS réactions mémoire préférences anecdotes épisodes protéger visage plaque flou masques à tourner tournage projection privée invités réaction attention dessin commentaire versions internationales adapter langues doublage traduire japonais anglais espagnol'],
    ['debutant','Mode débutant','Alléger l’écran ou retrouver tous les outils','grille','simplifier interface simple'],
    ['atelier','Atelier','Comparer les versions et revoir les gestes','tableau','prises variantes historique chapitres'],
    ['exporter','Exporter la vidéo','Choisir la résolution et le fichier de sortie','rendu','rendu mp4 livraison'],
    ['texte','Texte','Retrouver les transcriptions du montage','texte','citations mots parole modifier'],
    ['habiller','Habiller','Ajuster les titres, le style et les sous-titres','baguette','effets animation cadre texte'],
    ['creer','Créer','Musiques, voix et images avec ElevenLabs','note','bruitages creer son'],
    ['brief','Brief','Préciser le format et les consignes','case','intention client objectif projet'],
    ['connexions','Connexions','Retrouver les modèles et les services reliés','prise','mcp comptes outils api chatgpt codex claude gemini'],
    ['telephone','Téléphone','Suivre le montage à distance','tel-direct','mobile piloter telecommande'],
    ['miniature','Miniature','Préparer une couverture','image','affiche titre'],
    ['reglages','Réglages et moteurs','Choisir les outils de cet ordinateur','reglages','installation perception transcription whisper'],
    ['aide','Raccourcis clavier','Retrouver les gestes du montage','aide','touches aide'],
  ].map(([id,titre,detail,icone,cles])=>({id,titre,detail,icone,cles,ouvrir:()=>c.outil(id)}));
  const sequences=videos.map(v=>({id:'s'+v.id,titre:v.nom,icone:'film',detail:`${v.id} · ${v.plans} plan${v.plans===1?'':'s'} · ${temps(v.duree)}${v.ouverte?' · Vidéo ouverte':''}`,
    cles:'video sequence '+v.id,ouvrir:()=>c.video(v)}));
  const vue=(id,nom,a=0,b=null,detail='',type='film')=>({
    id:'m/'+id+'/'+a+'/'+b+'/'+type,titre:detail||nom,icone:type,detail:detail?temps(a)+' · '+nom:id,
    ouvrir:()=>c.extrait(id,detail?a:null,b),
  });
  const noms=medias.map(m=>vue(m.id,m.nom,0,null,'',m.type==='audio'?'onde':m.type==='image'?'image':'film'));
  function choisir(n,defiler=true) {
    liste.querySelector('[aria-selected=true]')?.setAttribute('aria-selected','false');
    actif=lignes.length ? (n+lignes.length)%lignes.length : 0;
    const el=liste.querySelector('[data-choix="'+actif+'"]');
    if (!el) {champ.removeAttribute('aria-activedescendant');return;}
    el.setAttribute('aria-selected','true');champ.setAttribute('aria-activedescendant',el.id);
    if(defiler) el.scrollIntoView({block:'nearest'});
  }
  function dessiner(q,r=null,etat='') {
    const avant=lignes[actif]?.id, recherche=simplifier(q);
    const mots=recherche.split(' ').filter(Boolean);
    const filtrer=(groupes,max=7)=>groupes.filter(x=>{
      const s=simplifier(x.titre+' '+(x.cles||''));
      return mots.every(w=>s.includes(w));
    }).sort((a,b)=>Number(simplifier(b.titre).includes(recherche))-Number(simplifier(a.titre).includes(recherche))).slice(0,max);
    const sections=[];
    const ajouter=(nom,l)=>{if(l.length) sections.push([nom,l]);};
    if (!q) {
      ajouter('Actions fréquentes',outils.slice(0,6));
      ajouter('Vidéos du projet',sequences);
      ajouter('Autres outils',outils.slice(6));
    } else {
      ajouter('Outils',filtrer(outils,15));
      ajouter('Vidéos du projet',filtrer(sequences,20));
      if(r) {
        ajouter('Dans les paroles',(r.dit||[]).flatMap(x=>x.moments.slice(0,4).map(m=>vue(x.media,x.nom,m.debut,m.fin,m.autour,'onde'))).slice(0,14));
        ajouter('Au dérushage',(r.derushe||[]).flatMap(x=>(x.moments.length?x.moments:[{texte:x.resume,debut:0}]).slice(0,3)
          .map(m=>vue(x.media,x.nom,m.debut,m.fin>m.debut?m.fin:null,m.texte,'texte'))).slice(0,10));
        ajouter('Dans les images',(r.voit||[]).flatMap(x=>x.temps.slice(0,3).map(t=>vue(x.media,x.nom,t,null,x.etiquettes.join(' · '),'image'))).slice(0,8));
      }
      ajouter('Fichiers du projet',filtrer(noms,16));
    }
    lignes=[];
    liste.innerHTML=sections.map(([g,items])=>`<div role="group" aria-label="${esc(g)}"><h4>${esc(g)}</h4>
      ${items.map(x=>{
        const i=lignes.push(x)-1;
        return `<div role="option" aria-selected="false" class="re-choix" data-choix="${i}" id="re-item-${i}">
          <i>${ic(x.icone)}</i><span><b>${esc(x.titre)}</b><small>${esc(x.detail)}</small></span>${ic('suiv')}</div>`;
      }).join('')}</div>`).join('') || `<p>${etat?'Recherche dans les rushes…':'Aucun résultat dans ce projet. Essaie un mot plus court.'}</p>`;
    const rang=r ? lignes.findIndex(l=>l.id===avant) : -1;
    choisir(Math.max(0,rang),false);
    if(rang<=0) liste.scrollTop=0; else choisir(rang);
    info.textContent=etat || (lignes.length+' résultat'+(lignes.length>1?'s':''));
  }
  function ouvrir(i) {
    if(!valide() || !lignes[i])return;
    c.fermerFeuille();
    Promise.resolve().then(lignes[i].ouvrir).catch(e=>c.note(e.message,true));
  }
  champ.oninput=()=>{
    clearTimeout(minuterie);
    const version=++demande,q=champ.value.trim();
    const chercher=q.length>=2 && medias.length;
    dessiner(q,null,chercher?'Recherche locale…':'');
    if(chercher) minuterie=setTimeout(async()=>{
      if(!valide()) return;
      try {
        const r=await c.api('GET','/api/trouver?q='+encodeURIComponent(q));
        if(version===demande && valide()) dessiner(q,r);
      } catch {
        if(version===demande && valide()) info.textContent='Rushes indisponibles';
      }
    },240);
  };
  champ.onkeydown=e=>{
    if (e.isComposing || !['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Enter') { if(!e.repeat)ouvrir(actif); }
    else choisir(actif+(e.key==='ArrowDown'?1:-1));
  };
  liste.addEventListener('pointermove',e=>{
    const item=e.target.closest('[data-choix]');
    if(item && Number(item.dataset.choix)!==actif) choisir(Number(item.dataset.choix),false);
  });
  liste.onclick=e=>{const el=e.target.closest('[data-choix]');if(el)ouvrir(Number(el.dataset.choix));};
  f.querySelector('.re-fermer').onclick=()=>c.fermerFeuille();
  f.avantFermeture=()=>{clearTimeout(minuterie);return true;};
  dessiner('');champ.focus();
}
