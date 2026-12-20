// Une langue à la fois pour la relecture. Les versions validées se créent
// ensemble, sur des copies de la vidéo de départ.
const noms={nom:'Nom de la vidéo',titre:'Titre',lieu:'Étape de la carte','sous-titre':'Sous-titre',voix:'Voix off'};
const libelles={conserver:'Garder le son original',retirer:'Retirer la voix off précédente',attenuer:'Baisser de 15 dB les plans parlés',fond:'Garder le fond isolé ou couper le son des plans doublés'};
const styles={phrase:'Classique',karaoke:'Karaoké',mot:'Mot à mot',aucun:'Piste sans incrustation'};
export async function international(o){
  const {esc,page,lire,demander,bouton,cliquer,statut,temps}=o;
  const {source,langues,versions:existantes}=await demander('international-etat');
  if(!o.actif())return;
  if(!source.duree)return page('Monte d’abord quelques plans pour préparer une copie dans une autre langue.','');
  let versions=existantes,v,langue=versions[0]?.langue??(source.langue==='en'?'ja':'en'),sale=false,numero=0;
  let moteur='systeme';
  const base=()=>({langue,signature:source.signature,revision:v?.revision});
  const options=(liste,selection)=>Object.entries(liste).map(([id,t])=>`<option value="${esc(id)}" ${id===selection?'selected':''}>${esc(t)}</option>`).join('');
  const pourVoix=l=>v.lecture==='repliques'?l.type==='sous-titre':l.narration;
  const traductions=()=>source.lignes.map((l,i)=>({id:l.id,texte:lire('[data-texte="'+i+'"]').value,explication:v.lignes[i].explication??''}));
  const parametres=()=>({...base(),public:lire('[data-public]').value,glossaire:lire('[data-glossaire]').value,
    locale:lire('[data-adaptation]').checked,style:lire('[data-style-version]').value,
    lecture:lire('[data-lecture-version]').value,mixage:lire('[data-mixage]').value});
  const selection=()=>versions.filter(x=>x.actuelle&&x.validee);
  o.garder(()=>sale);
  async function charger(l){
    const id=++numero;
    const r=await demander('international-lire',{langue:l,signature:source.signature});
    if(!o.actif()||id!==numero)return;
    langue=l;v=r;sale=false;moteur='systeme';afficher();
  }
  function modifier(){
    if(sale)return;
    sale=true;
    lire('[data-doublage]').hidden=true;
    lire('[data-copies]').hidden=true;
    statut('Enregistre tes changements ou valide la version pour continuer.');
  }
  function changer(resultat){
    if(!o.actif())return;
    versions=resultat.versions;
    v=resultat.version;
    sale=false;afficher();
  }
  async function calculer(action,params,titre){
    o.zone.inert=true;
    try{return await o.effectuer('international-'+action,{...params,annulable:true},titre);}
    finally{o.zone.inert=false;}
  }
  function afficher(){
    for(const a of o.zone.querySelectorAll('audio'))a.pause();
    const avertissements=[...source.alertes];
    if(v.perime)avertissements.push('La vidéo a changé. Seules les lignes dont le texte source est inchangé ont été reprises. Valide de nouveau la traduction.');
    const textes=source.lignes.map((l,i)=>{
      const x=v.lignes[i];
      const avertir=[...(x.alertes||[])];
      const prise=v.doublage?.prises?.find(p=>p.id===l.id);
      if(prise?.tropLongue)avertir.push('À raccourcir · '+temps(prise.originale)+' pour '+temps(prise.place));
      const lien=prise?.cle?'/voix-version?'+new URLSearchParams({langue,revision:v.revision,prise:prise.cle,j:o.jeton}):'';
      return `<article class="real-traduction" data-version-ligne="${i}">
        <div><small>${esc(noms[l.type])}${l.narration&&l.type!=='voix'?' et voix off':''}${l.libelle?' · '+esc(l.libelle):''}${l.type==='nom'?'':' · '+temps(l.debut)+' – '+temps(l.fin)}</small>
        <p dir="auto">${esc(l.original)}</p><button class="btn petit" data-identique>Garder le texte</button></div>
        <div><textarea rows="${l.original.length>90?4:2}" data-texte="${i}" maxlength="${l.limite}" lang="${esc(langue)}" dir="auto" aria-label="${esc(noms[l.type])} ${i+1}">${esc(x.texte)}</textarea>
        ${x.explication?'<p>'+esc(x.explication)+'</p>':''}${avertir.length?'<p class="real-reserve">'+esc(avertir.join(' · '))+'</p>':''}
        ${lien&&v.validee?`<audio controls preload="none" src="${esc(lien)}"></audio>`:''}</div></article>`;
    }).join('');
    const etat=v.validee?'Validée':v.revision?'Brouillon':'À traduire';
    page('Prépare les langues une par une. Les noms, les titres et les phrases gardent leurs repères. Chaque langue cochée donnera une copie modifiable.',
      `<div class="real-ligne"><label>Langue cible <select data-langue>${options(langues,langue)}</select></label>
        <b>${esc(etat)}</b><span>${source.sous} sous-titres · ${source.voix} phrases de narration</span></div>
      ${avertissements.map(x=>`<p class="real-reserve">${esc(x)}</p>`).join('')}
      <div class="real-duo"><label>Public et ton<textarea rows="2" data-public maxlength="500" placeholder="Ex. ados japonais, ton naturel">${esc(v.public)}</textarea></label>
        <label>Noms et expressions à conserver<textarea rows="2" data-glossaire maxlength="1800" placeholder="Ex. YABAÏ, nom du groupe">${esc(v.glossaire)}</textarea></label></div>
      <label class="real-option"><input type="checkbox" data-adaptation ${v.locale?'checked':''}> Adapter les références culturelles et expliquer les choix</label>
      <details class="real-fiche"><summary>Demander une traduction à mon IA</summary>
      <p>Les textes ci-dessous, leurs durées, ton public et le glossaire seront transmis à ton IA. Une nouvelle proposition remplacera les traductions de cette langue.</p>
      <label class="real-option"><input type="checkbox" data-accord-ia> J’accepte de transmettre ces textes et de remplacer ce brouillon</label>
      ${bouton('traduire','Proposer la traduction')}</details>
      <div class="real-ligne"><h5>${esc(source.nom)} · ${esc(langues[langue])}</h5>
        ${bouton('completer','Recopier les lignes encore vides')}</div>
      <div class="real-textes-version">${textes}</div>
      <div class="real-ligne">
        <label>Sous-titres <select data-style-version ${!source.sous?'disabled':''}>${options(styles,v.style)}</select></label>
        <label>Texte à lire <select data-lecture-version ${!source.sous?'disabled':''}>
          ${options({...source.voix?{narration:'Narration du prompteur'}:{},repliques:'Piste de sous-titres'},v.lecture)}</select></label>
      </div>
      <label class="champ"><span>Son de la copie</span><select data-mixage ${!source.sous?'disabled':''}>${options(libelles,v.mixage)}</select></label>
      <p data-son-info></p>
      <div class="real-ligne">${bouton('garder','Enregistrer le brouillon')}${bouton('valider','Valider cette version',true)}</div>
      <div data-doublage></div><div data-copies></div>
      ${v.revision?`<details><summary>Oublier ce brouillon</summary><p>Les textes et les prises de travail de cette langue seront effacés. Les vidéos déjà créées et leurs voix restent dans le projet.</p>${bouton('effacer','Effacer le brouillon et ses prises')}</details>`:''}`);
    lire('[data-langue]').onchange=ev=>{
      if(sale){ev.target.value=langue;return statut('Garde ou valide tes modifications avant de changer de langue.',true);}
      charger(ev.target.value).catch(e=>statut(e.message,true));
    };
    for(const el of o.zone.querySelectorAll('[data-texte],[data-public],[data-glossaire],[data-adaptation],[data-lecture-version],[data-style-version],[data-mixage]'))el.oninput=modifier;
    for(const b of o.zone.querySelectorAll('[data-identique]'))o.agir(b,()=>{
      const i=+b.closest('article').dataset.versionLigne;lire('[data-texte="'+i+'"]').value=source.lignes[i].original;modifier();
    });
    cliquer('completer',()=>{
      for(const [i,l] of source.lignes.entries()){
        const el=lire('[data-texte="'+i+'"]');if(!el.value.trim()){el.value=l.original;modifier();}
      }
    });
    function expliquer(){
      const n=lire('[data-lecture-version]').value==='repliques'?source.sous:source.voix;
      const aide={
        conserver:'La copie garde le son de la vidéo. Choisis un autre mixage pour préparer une voix de remplacement.',
        retirer:'La copie retire les anciennes pistes de voix off. Tu peux enregistrer la traduction dans le Studio voix ou préparer une voix ci-dessous.',
        attenuer:'La copie retire les anciennes voix off et baisse le son des plans qui recouvrent une nouvelle phrase. Les pistes de musique restent en place.',
        fond:'La copie retire les anciennes voix off. Les plans qui recouvrent une nouvelle phrase gardent leur fond si tu as séparé la voix. Sinon, leur son entier est coupé.'
      };
      lire('[data-son-info]').textContent=aide[lire('[data-mixage]').value]+(n>80?' Au-delà de 80 phrases, le prompteur ne peut pas reprendre le texte complet. Les pistes de son et de sous-titres restent disponibles.':'');
    }
    expliquer();lire('[data-mixage]').onchange=expliquer;lire('[data-lecture-version]').onchange=expliquer;
    cliquer('traduire',async()=>{
      const accord=lire('[data-accord-ia]').checked;
      if(!accord)throw Error('Confirme la traduction des textes ci-dessous.');
      changer(await calculer('traduire',{...parametres(),accord},'Traduction en cours…'));
      statut('Relis les traductions et les remarques avant de valider.');
    });
    for(const valider of [false,true])cliquer(valider?'valider':'garder',async()=>{
      const lignes=traductions();
      const vide=lignes.findIndex(x=>!x.texte.trim());
      if(valider&&vide!==-1){lire('[data-texte="'+vide+'"]').focus();throw Error('Complète les textes avant de valider.');}
      o.zone.inert=true;
      try{changer(await demander('international-garder',{...parametres(),lignes,valider}));}
      finally{o.zone.inert=false;}
      if(valider)lire('[data-copies]')?.scrollIntoView({block:'nearest'});
      statut(valider?'Version validée. Tu peux préparer sa voix ou créer les copies.':'Brouillon enregistré.');
    });
    if(v.revision)cliquer('effacer',async()=>{
      const r=await demander('international-effacer',base());versions=r.versions;await charger(langue);statut('Brouillon effacé.');
    });
    doublage();copies();
  }
  function doublage(){
    if(!v.validee||v.mixage==='conserver'||!source.sous)return;
    const phrases=v.lignes.filter((x,k)=>pourVoix(source.lignes[k]));
    const caracteres=phrases.reduce((n,x)=>n+x.texte.length,0);
    const cadre=lire('[data-doublage]');
    cadre.innerHTML=`<div class="real-fiche"><h5>Préparer le doublage</h5><p>${phrases.length} phrases, ${caracteres} caractères. Chaque phrase commence au repère prévu. Si elle doit être accélérée de plus de 30 %, Dérush te demande de la raccourcir.</p>
      ${v.doublage?`<p class="${v.doublage.prete?'real-ok':'real-reserve'}">${esc(v.doublage.nom)} · ${v.doublage.prete?'Les prises sont prêtes à écouter sous chaque traduction.':'Des phrases sont à raccourcir. Relis les lignes signalées.'}</p>`:''}
      <div class="real-ligne">${bouton('local','Voix de cet ordinateur')}${bouton('enligne','Charger mes voix ElevenLabs')}</div>
      <div data-voix></div></div>`;
    for(const en_ligne of [false,true])cliquer(en_ligne?'enligne':'local',async()=>{
      const a=base(),id=++numero;
      statut('Lecture des voix disponibles…');
      const {voix}=await demander('international-voix',{...a,en_ligne});
      if(!o.actif()||id!==numero||!cadre.isConnected)return;
      statut('');moteur=en_ligne?'elevenlabs':'systeme';
      if(!voix.length){lire('[data-voix]').textContent='Aucune voix disponible pour cette langue. Tu peux aussi enregistrer le texte dans le Studio voix sur ta copie.';return;}
      lire('[data-voix]').innerHTML=`<label class="champ"><span>Voix</span><select data-locuteur>${voix.map(x=>`<option value="${esc(x.id)}">${esc(x.nom)} ${esc(x.langue??'')}</option>`).join('')}</select></label>
        ${en_ligne?`<label class="real-option"><input type="checkbox" data-credits> Je confirme l’envoi à ElevenLabs de ${caracteres} caractères au plus et l’utilisation de mes crédits pour cette langue.</label>`:'<p>Lecture hors ligne, avec les voix installées sur cet ordinateur.</p>'}
        ${bouton('doubler','Préparer et caler la voix',true)}`;
      cliquer('doubler',async()=>{
        const accord=!!lire('[data-credits]')?.checked;
        if(en_ligne&&!accord)throw Error('Confirme le texte et les crédits avant la synthèse.');
        changer(await calculer('doubler',{...base(),accord,caracteres,moteur,voix:lire('[data-locuteur]').value},'Préparation et calage de la voix…'));
        const trop=v.doublage?.prises.find(p=>p.tropLongue);
        if(trop){
          const k=source.lignes.findIndex(l=>l.id===trop.id);
          lire('[data-texte="'+k+'"]').focus();statut('Raccourcis les phrases signalées, puis valide et relance la voix.',true);
        }else statut('Écoute chaque prise sous sa traduction avant d’ajouter la voix à la copie.');
      });
    });
  }
  function copies(){
    const liste=selection();
    if(!liste.length)return;
    lire('[data-copies]').innerHTML=`<div class="real-fiche"><h5>Créer les versions validées</h5>
      <p>Les copies gardent le cadrage et les coupes d’origine. La première s’ouvrira dans la timeline. Tu pourras ensuite lancer le rendu des vidéos ensemble.</p>
      ${liste.map((r,k)=>`<div class="real-ligne" data-version="${k}">
        <label><input type="checkbox" data-inclure ${r.langue===langue?'checked':''}> ${esc(langues[r.langue])}</label>
        <small>${esc(libelles[r.mixage])}</small>
        ${r.prete&&r.mixage!=='conserver'?`<label><input type="checkbox" data-son> Ajouter la voix de ${esc(r.voix)}</label>`:''}</div>`).join('')}
      ${bouton('creer','Créer les copies cochées',true)}</div>`;
    cliquer('creer',async()=>{
      const versions=[];
      for(const row of o.zone.querySelectorAll('[data-version]')){
        if(!row.querySelector('[data-inclure]').checked)continue;
        const {langue,revision,mixage}=liste[+row.dataset.version],doubler=!!row.querySelector('[data-son]')?.checked;
        if(['fond','attenuer'].includes(mixage)&&!doubler)throw Error('Prépare et coche le doublage ou choisis un mixage sans doublage.');
        versions.push({langue,revision,doubler});
      }
      if(!versions.length)throw Error('Coche au moins une langue.');
      const {donnees}=await o.changerVideo({action:'international-creer',...o.donnees(),signature:source.signature,versions});
      o.fermer();
      o.note('Copies créées · '+donnees.resultat.copies.map(x=>x.nom).join(', '));
    });
  }
  await charger(langue);
}
