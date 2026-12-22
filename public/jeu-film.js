// Les notes du plateau restent séparées du texte au prompteur.
export function jeuDuFilm(o,c,lireScript){
  const {esc,cliquer,statut}=o;
  const {etat,toucher,b,options}=c;
  function panneau(zone,construire){
    const s=lireScript();
    const feat=s.genre==='feat';
    zone.hidden=!feat;
    if(!feat){zone.replaceChildren();return;}
    s.plateau??={invites:'',regle:'',regard:'cherche'};
    const p=s.plateau;
    const nombre=s.parties.filter(x=>x.jeu).length||4;
    const choix=Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,(i+1)+(i?' manches':' manche')]));
    zone.innerHTML=`<div class="vl-jeu">
      <h5>Préparer le jeu</h5>
      <div class="real-duo">
        <label class="champ"><span>Invités et rôles</span><textarea rows="2" data-plateau="invites" maxlength="500" placeholder="Qui anime, qui joue, qui est dans la confidence ?">${esc(p.invites)}</textarea></label>
        <label class="champ"><span>La règle en une phrase</span><textarea rows="2" data-plateau="regle" maxlength="800" placeholder="Chaque duo doit reconnaître un objet uniquement au bruit.">${esc(p.regle)}</textarea></label>
      </div>
      <div class="vl-recherche">
        <select aria-label="Point de vue du public" data-plateau="regard">${options(etat.regards,p.regard)}</select>
        <select aria-label="Nombre de manches pour la nouvelle trame" data-manches>${options(choix,String(Math.min(nombre,12)))}</select>
        ${b('manches-film','Proposer un déroulé')}
      </div>
      <small>Chaque manche a ses propres indices, choix, révélation et réaction. Les durées sont libres. Tu pourras relire le déroulé avant de remplacer les parties.</small>
    </div>`;
    for(const el of zone.querySelectorAll('[data-plateau]'))el.oninput=()=>{
      p[el.dataset.plateau]=el.value;toucher();
    };
    cliquer('manches-film',()=>construire(Number(zone.querySelector('[data-manches]').value)));
  }
  function manche(p,i){
    if(lireScript().genre!=='feat')return '';
    if(!p.jeu)return `<div class="vl-commandes">${b('manche-'+i,'Préparer une manche ici')}</div>`;
    const champ=(cle,titre,aide)=>`<label class="champ"><span>${titre}</span>
      <textarea rows="2" data-manche="${cle}" maxlength="${cle==='indice'?600:500}" placeholder="${aide}">${esc(p.jeu[cle]??'')}</textarea></label>`;
    return `<div class="vl-manche">
      <div class="vl-commandes"><b>Jeu entre invités</b><span class="espace"></span><small>Notes pour le montage · hors prompteur</small></div>
      <div class="real-duo">
        ${champ('indice','Indice pour le public','Qu’est-ce qu’on voit ou entend ?')}
        ${champ('choix','Choix des invités','Qui se décide, qui hésite encore ?')}
      </div>
      <div class="real-duo">
        ${champ('verdict','Révélation ou résultat','Quel plan donne la réponse, et à quel moment ?')}
        ${champ('reaction','Réaction à garder','Un regard, un silence, la réplique qui change tout…')}
      </div>
      <div class="vl-commandes"><small>Pour le score et les indices à l’image, ouvre Effets → Titres.</small>
        <span class="espace"></span>${b('sans-manche-'+i,'Retirer les notes de jeu')}</div>
    </div>`;
  }
  function brancher(el,p,i,conducteur){
    if(lireScript().genre!=='feat')return;
    if(!p.jeu){
      cliquer('manche-'+i,()=>{p.jeu={};toucher();conducteur(i,true);});
      return;
    }
    for(const input of el.querySelectorAll('[data-manche]'))input.oninput=()=>{
      p.jeu[input.dataset.manche]=input.value;toucher();
    };
    cliquer('sans-manche-'+i,()=>{
      const ancien=p.jeu;
      delete p.jeu;toucher();conducteur(i,true);
      statut('Notes de jeu retirées du brouillon. ');
      const annuler=document.createElement('button');annuler.className='btn petit';annuler.textContent='Annuler';
      annuler.onclick=()=>{
        p.jeu=ancien;toucher();conducteur(i,true);statut();
      };
      o.zone.parentElement.querySelector('.real-etat').append(annuler);
    });
  }
  return {panneau,manche,brancher};
}
