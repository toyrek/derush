// Une entrée lue chez un fournisseur ne devient jamais un bouton de génération.
const modes={zone:'Zone du rush',clip:'Cadre entier',photo:'Décor fixe',plan:'Créer un plan'};
const entrees={api:'Clé API · dollars',cli:'Compte CLI · crédits',studio:'Editing Room · crédits'};
const simple=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[-_]/g,' ');
export function afficherCatalogue({boite,etat,esc,projet,option,local,distant}) {
  const b=etat.suivi.budget,cli=etat.repertoire?.entrees;
  const direct=etat.modeles;
  const info=etat.conseil.inventaire.acces;
  const choisir=(id,nom)=>option(id,nom);
  boite.innerHTML=`<div class="fx-intention"><label>Chercher un effet ou un modèle
    <input name="filtrerEffets" type="search" maxlength="80" placeholder="Lumière, mouvement, Genjutsu…"></label>
    <label>Afficher<select name="filtrerAcces">${[['tous','Dans Dérush'],['local','Sur cet ordinateur'],['zone','Zone du rush'],['clip','Cadre entier'],['plan','Nouveau plan'],['photo','Décor fixe'],['liste','Catalogue du compte CLI']].map(([k,nom])=>choisir(k,nom)).join('')}</select></label></div>
    <small data-nombre-modeles role="status"></small><div class="fx-deux" data-liste-modeles></div>`;
  const q=s=>boite.querySelector(s),champ=q('[name=filtrerEffets]'),filtre=q('[name=filtrerAcces]');
  const liste=q('[data-liste-modeles]'),nombre=q('[data-nombre-modeles]');
  function remplir() {
    const mots=simple(champ.value).trim().split(/\s+/),choix=filtre.value;
    const match=(...v)=>mots.every(m=>simple(v.join(' ')).includes(m));
    const lignes=[];
    if(choix==='liste') {
      if(!cli) {
        nombre.textContent='Connecte ton compte CLI puis clique sur « Vérifier » dans VFX pour lire les modèles et les parcours du compte. Aucun accès automatique.';
        liste.replaceChildren();return;
      }
      for(const x of cli.filter(x=>match(x.id,x.nom,x.type))) {
        const m=direct.find(v=>v.id===x.commande);
        lignes.push(`<article class="fx-carte"><small>${x.workflow?'Parcours':'Modèle'} · ${esc(x.type)}</small><b>${esc(x.nom)}</b><small>${esc(x.id)}</small><span>${m?'Dans Dérush · '+esc(m.nom):'Consultation uniquement'}</span></article>`);
      }
    } else {
      if(['local','tous'].includes(choix))for(const x of etat.effetsLocaux) {
        if(!match(x.id,x.nom,x.aide,'local',x.masque?'Meta SAM 2.1 détourage':'',...Object.values(x.styles??{})))continue;
        lignes.push(`<button class="fx-variante" data-recette="${esc(x.id)}" ${projet?'':'disabled'}><small>Sur cet ordinateur · 0 crédit</small><b>${esc(x.nom)}</b><span>${esc(x.aide)}</span></button>`);
      }
      for(const m of direct) {
        const operations=Object.keys(modes).filter(k=>m[k]&&(choix==='tous'||choix===k));
        const styles=etat.stylesEffets[m.id]??[];
        if(!operations.length||!match(m.id,m.nom,m.cli,m.mcp,m.aide,...m.acces.map(k=>entrees[k]),...styles.map(v=>v.nom)))continue;
        const boutons=m.acces.flatMap(k=>operations.map(o=>{
          const devise=k==='api'?'usd':'credits',v=b[devise];
          const bloque=b.mode==='local'||v.reste===0||v.par_plan===0||!projet&&o!=='plan'||info[k].catalogue&&!info[k].catalogue.includes(m.id);
          const titre=modes[o]+' · '+(k==='cli'?'CLI':k==='api'?'API':'Studio');
          return `<button type="button" class="btn petit" data-modele-catalogue="${esc(m.id)}" data-operation="${o}" data-compte="${k}" ${bloque?'disabled':''}>${titre}</button>`;
        })).join('');
        lignes.push(`<article class="fx-carte"><small>${m.acces.map(k=>entrees[k]).join(' / ')}</small><h4>${esc(m.nom)}</h4><span>${esc(m.aide)}</span>
          <small>${esc([...new Set(operations.flatMap(k=>Object.keys(m[k])))].join(' · '))}${styles.length?' · '+styles.length+' styles':''}${m.minPhotos?' · Photo requise':''}</small>
          <div class="fx-raccourcis">${boutons}</div></article>`);
      }
    }
    const note=choix==='liste'?'Catalogue CLI vérifié dans cette session. Les noms seuls ne donnent aucun accès.':
      b.mode==='local'?'Mode local uniquement. Les options distantes restent bloquées.':'Un choix ouvre les réglages. Le prix et les médias restent à valider.';
    nombre.textContent=lignes.length+' résultat'+(lignes.length>1?'s':'')+' · '+note;
    liste.innerHTML=lignes.join('');
  }
  liste.onclick=e=>{
    const action=e.target.closest('button');
    if(!action||action.disabled)return;
    const {recette,modeleCatalogue:id,operation:mode,compte:acces}=action.dataset;
    if(recette){local({local:recette});return;}
    const m=direct.find(v=>v.id===id);
    if(!m?.[mode]||!m.acces.includes(acces))return;
    const defs=Object.keys(m[mode]);
    const qualite=b.mode==='maximum'?defs.at(-1):defs.includes('720p')?'720p':defs[0];
    const style=etat.stylesEffets[id]?.find(v=>champ.value.trim()&&simple(v.nom).includes(simple(champ.value.trim())))?.id;
    distant({},{modele:m.id,mode,qualite,acces,style});
  };
  champ.oninput=filtre.onchange=remplir;
  remplir();champ.focus();
}
