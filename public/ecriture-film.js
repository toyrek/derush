// Une partie mêle les mots à dire, les images et les raccords.
import {jeuDuFilm} from './jeu-film.js';
export function panneauEcriture(o,c){
  const {lire,esc,bouton,cliquer,statut,demander,effectuer,actif}=o;
  const {etat,onglet,temps,duree,b,champ,options,params,toucher,estSale,afficher,sauver,absenceProposition,marquer,modification}=c;
  let s=etat.script,courante=0;
  const jeu=jeuDuFilm(o,c,()=>s);
  c.reprendrePiste=(i,texte)=>{
    absenceProposition();
    const p=s.parties[i];
    if(!p||!texte?.trim())throw Error('Indique une partie et une piste à essayer.');
    const image=[p.image.trimEnd(),'Piste à essayer ici · '+texte.trim()].filter(Boolean).join('\n');
    if(image.length>1600)throw Error('Cette piste dépasse la place restante. Raccourcis-la ou choisis une autre partie.');
    p.image=image;toucher();afficher('script');conducteur(i,true);
    const el=lire('[data-chap="'+i+'"] [data-vl="image"]');
    el.focus();el.setSelectionRange(el.value.length,el.value.length);
    statut('Piste ajoutée au brouillon. Relis-la dans Plans et animation avant d’enregistrer.');
  };
  const duFilm=()=>s.parties.reduce((n,p)=>n+(Number(p.duree)||0),0);
  const titreAction=()=>s.action==='aucune'?'Aucune invitation':etat.actions[s.action];
  function script(){
    const zone=onglet('script');
    zone.innerHTML=`
      ${etat.mode!=='longue'?`<div class="vl-avis"><p>Le mode actuel du projet reste actif. Tu peux passer en vidéo longue en conservant ton cadrage et tes montages.</p>${bouton('activer-film','Passer le projet en vidéo longue')}</div>`:''}
      <div class="vl-brief">
        ${champ('titre','Titre de travail',s.titre,130,'Le sujet du film')}
        <label class="champ"><span>Genre</span><select data-vl="genre">${options(etat.genres,s.genre)}</select></label>
        <div class="vl-total"><small>Durée estimée</small><b data-total>${temps(duFilm())}</b></div>
      </div>
      <div class="vl-promesse">${champ('promesse','Pourquoi regarder jusqu’au bout ?',s.promesse,1200,'La question, le défi ou la découverte que tu veux partager…',2)}
        ${champ('public','À qui parles-tu ?',s.public,300,'Public, attentes, connaissances…',2)}</div>
      <div data-jeu></div>
      <details class="vl-options"><summary>Ton, mots clés et invitation · <span data-action>${esc(titreAction())}</span></summary>
        <div class="real-duo">${champ('ton','Ton et style',s.ton,500,'Calme, drôle, immersif…')}${champ('mots_cles','Mots recherchés par ton public',s.mots_cles,260,'Un ou deux termes précis')}</div>
        <div class="real-duo"><label class="champ"><span>Une invitation après un moment utile</span><select data-vl="action">${options(etat.actions,s.action)}</select></label>
          ${champ('invitation','Phrase à proposer',s.invitation,400,'Facultatif')}</div>
        <p data-aide-action></p>
        <div data-exemples-action>
          <div class="vl-resultat"><div data-exemple-action></div>${b('phrase-film','Utiliser cette phrase')}</div>
          <div class="vl-recherche">
            <label>Ajouter la phrase à la fin de <select data-voix-action aria-label="Partie pour l’invitation"></select></label>
            ${b('inserer-invitation','Ajouter au texte à dire')}
          </div>
          <small>Adapte la phrase à ce qui existe vraiment. Une phrase non ajoutée à la voix reste une suggestion pour le montage et la description.</small>
        </div>
      </details>
      <div class="vl-entete"><h5>Déroulé du film</h5><span class="espace"></span>${b('trame-film','Adapter la trame')}${b('ecrire-film','Proposer un script avec l’IA')}</div>
      <p data-direction>${esc(etat.indications[s.genre].conseil)}</p>
      <div class="vl-liste" data-conducteur></div>
      <div data-proposition></div>
      <div class="real-ligne">${bouton('ajout-film','Ajouter une partie')}<span class="espace"></span><small data-compteur></small></div>
      <div class="vl-suite">
        <h5>Passer au montage</h5>
        <p>Les temps sont indicatifs. Dérush préparera les chapitres YouTube sur le fichier terminé, dans « Avant de publier ».</p>
        <div class="real-ligne">${bouton('prompteur-film','Tout envoyer au prompteur')}${bouton('choisir-film','Qui monte ?')}${bouton('monter-film',etat.mode==='longue'?'Préparer la demande':'Activer le mode et préparer la demande',true)}</div>
        <small>La demande reste dans la conversation jusqu’à ton envoi. Un modèle ChatGPT compatible peut travailler jusqu’à 4 h sur une demande. Tous les monteurs reçoivent le suivi par chapitre.</small>
        <div data-confirmer></div>
      </div>
      <details class="vl-options" data-copie-film><summary>Importer ou exporter le conducteur</summary>
        <p>La copie comprend les textes, les notes de jeu, les réponses et les sources du script. Relis ces informations avant de les partager. Les rushes et le montage restent ici.</p>
        <div class="real-ligne">${bouton('exporter-film','Exporter le texte et le JSON')}${bouton('ouvrir-film','Ouvrir un script JSON')}</div>
        <input hidden data-fichier-film type="file" accept=".json,application/json">
        <div data-document-film></div>
      </details>`;
    const activer=async()=>{
      absenceProposition();
      await demander('longue-activer',params());
      if(!actif())return;
      etat.mode='longue';o.activerLongue();script();statut('Mode vidéo longue activé. Le cadrage est conservé.');
    };
    if(etat.mode!=='longue')cliquer('activer-film',activer);
    const exemple=()=>etat.indications[s.genre].exemples[s.action];
    const aide=()=>{
      lire('[data-action]').textContent=titreAction();
      lire('[data-aide-action]').textContent=etat.invitations[s.action];
      lire('[data-vl="invitation"]').disabled=s.action==='aucune';
      lire('[data-exemples-action]').hidden=s.action==='aucune';
      lire('[data-exemple-action]').textContent=exemple();
      lire('[data-real="phrase-film"]').textContent=s.invitation&&s.invitation!==exemple()?'Remplacer ma phrase':'Utiliser cette phrase';
    };
    aide();
    cliquer('phrase-film',()=>{
      if(s.action==='aucune')return;
      s.invitation=exemple();lire('[data-vl="invitation"]').value=s.invitation;
      aide();toucher();lire('[data-vl="invitation"]').focus();
    });
    cliquer('inserer-invitation',()=>{
      const i=Number(lire('[data-voix-action]').value),p=s.parties[i],phrase=s.invitation.trim();
      if(!p||s.action==='aucune'||!phrase)throw Error('Écris ta phrase ou choisis l’exemple avant de l’ajouter.');
      if(s.parties.some(p=>p.voix.includes(phrase)))throw Error('Cette invitation figure déjà dans le texte à dire.');
      const voix=[p.voix.trimEnd(),phrase].filter(Boolean).join('\n\n');
      if(voix.length>16000)throw Error('Cette partie est déjà pleine. Raccourcis-la avant d’ajouter une phrase.');
      p.voix=voix;toucher();conducteur(i,true);
      statut('Phrase ajoutée. Vérifie le temps de parole de la partie '+(i+1)+'.');
    });
    const adapter=()=>{
      jeu.panneau(lire('[data-jeu]'),construire);
      lire('[data-real="trame-film"]').hidden=s.genre==='feat';
    };
    adapter();
    for(const el of zone.querySelectorAll('[data-vl]'))el.oninput=()=>{
      const k=el.dataset.vl,ancien=etat.indications[s.genre];
      s[k]=el.value;toucher();
      if(k==='genre'){
        lire('[data-direction]').textContent=etat.indications[s.genre].conseil;
        if(s.genre!=='feat'&&!etat.revision&&s.parties.length===5&&s.parties.every((p,i)=>!p.voix&&!p.image&&!p.son&&!p.jeu&&p.titre===ancien.parcours[i])){
          s.parties.forEach((p,i)=>p.titre=etat.indications[s.genre].parcours[i]);
        }
        adapter();conducteur();
        if(s.genre==='feat')statut('Tes parties sont conservées. Pour préparer les manches, choisis leur nombre et clique sur « Proposer un déroulé ».');
        else if(s.plateau)statut('Les notes de jeu restent dans ton brouillon. Reviens à Feat and fun pour les modifier.');
      }
      if(k==='action'&&s.action==='aucune'){
        if(s.invitation&&s.parties.some(p=>p.voix.includes(s.invitation)))statut('L’invitation déjà écrite dans le texte à dire reste à ta main. Retire-la si nécessaire.');
        s.invitation='';lire('[data-vl="invitation"]').value='';
      }
      if(['genre','action','invitation'].includes(k))aide();
    };
    async function construire(manches){
      absenceProposition();
      const repere=modification();
      const r=await demander('longue-trame',{...params(),genre:s.genre,duree:duFilm(),manches});
      if(!actif()||modification()!==repere)return;
      proposer({...s,parties:r.parties},'Si tu retiens ce déroulé, il remplacera les parties actuelles, y compris leurs paroles et leurs notes.');
    }
    cliquer('trame-film',()=>construire());
    cliquer('ecrire-film',()=>ecrire(null));
    cliquer('exporter-film',async()=>{
      absenceProposition();
      const z=lire('[data-document-film]'),avant=modification();
      const doc=await demander('longue-exporter',{...params(),script:s,confirme:true});
      if(!actif()||!z.isConnected)return;
      z.innerHTML=`<div class="vl-resultat"><span>Conducteur.txt et Script.json dans ${esc(doc.dossier)}</span>${b('montrer-film','Afficher le fichier')}</div>`;
      cliquer('montrer-film',()=>o.api('POST','/api/ouvrir',{chemin:doc.chemin}));
      statut(avant===modification()?'Copie créée dans le projet.':'Tes dernières modifications ne figurent pas dans cette copie.');
    });
    const fichier=lire('[data-fichier-film]');
    cliquer('ouvrir-film',()=>{absenceProposition();fichier.click();});
    fichier.onchange=async()=>{
      const x=fichier.files?.[0];
      fichier.value='';
      if(!x)return;
      const avant=modification();
      try{
        if(x.size>etat.limiteConducteur)throw Error('Choisis un conducteur Dérush de 5 Mo au plus.');
        let copie;
        try{copie=JSON.parse(await x.text());}catch{throw Error('Choisis un fichier Script.json lisible.');}
        if(!actif()||!fichier.isConnected)return;
        const r=await demander('longue-ouvrir',{...params(),copie});
        if(!actif()||!fichier.isConnected)return;
        if(avant!==modification())throw Error('Tu as modifié le script pendant la lecture. Tes changements sont conservés.');
        absenceProposition();
        proposer(r.proposition,'Si tu utilises cette copie, elle remplacera le brouillon en entier, y compris les sources et les réponses du jeu. Les médias et le montage ne changent pas.',null,true);
      }catch(e){if(actif())statut(e.message,true);}
    };
    cliquer('ajout-film',()=>{
      if(s.parties.length>=80)throw Error('Un script accepte 80 parties au maximum.');
      s.parties.push({titre:'Nouvelle partie',duree:60,voix:'',image:'',son:''});
      toucher();conducteur(s.parties.length-1,true);
    });
    cliquer('prompteur-film',()=>prompteur(null));
    cliquer('choisir-film',async()=>{
      if(estSale())await sauver();
      if(!actif())return;
      o.fermer();o.aller('monteur');
    });
    cliquer('monter-film',async()=>{
      if(estSale()||!etat.revision)await sauver();
      if(!actif())return;
      if(etat.mode!=='longue')await activer();
      if(!actif()||estSale())return;
      const texte=['Prépare mon film YouTube en suivant le script enregistré de cette vidéo dans .derush/film.json.',
        'La cible de '+temps(duFilm())+' est indicative. Vérifie les rushes avant de décider des plans, respecte le choix d’invitation, les sources et les crédits.',
        'Travaille par chapitres, relis les raccords et conserve le dernier rendu complet. Si des plans indispensables manquent, indique ceux à tourner.',
        'Livre le film, sa description, les temps de chapitres corrigés et toutes les sources. Aucune publication.'].join(' ');
      o.fermer();o.brouillon(texte);
    });
    conducteur();
  }
  function minuter(){
    let cumul=0,mots=0;
    const zone=lire('[data-conducteur]');
    for(const [i,p] of s.parties.entries()){
      const el=zone.children[i];
      const n=p.voix.split(/\s+/).filter(Boolean).length;
      el.querySelector('time').textContent=temps(cumul);
      el.querySelector('[data-titre]').textContent=p.titre||'Sans titre';
      el.querySelector('[data-minutes]').textContent=temps(p.duree);
      const compte=el.querySelector('[data-mots]');
      compte.textContent=n?n+' mots · environ '+temps(Math.ceil(n/2.5))+' de voix':'Sans voix écrite';
      compte.classList.toggle('real-reserve',n>p.duree*2.5);
      mots+=n;cumul+=p.duree;
    }
    const choix=lire('[data-voix-action]'),indice=choix.value;
    choix.innerHTML=options(Object.fromEntries(s.parties.map((p,i)=>[i,(i+1)+' · '+p.titre])),indice&&s.parties[indice]?indice:String(s.parties.length-1));
    lire('[data-total]').textContent=temps(cumul);
    lire('[data-compteur]').textContent=s.parties.length+' parties · '+mots+' mots';
  }
  function conducteur(indice=courante,centrer=false) {
    courante=Math.max(0,Math.min(s.parties.length-1,indice));
    const zone=lire('[data-conducteur]');
    zone.innerHTML=s.parties.map((p,i)=>`<details data-chap="${i}" ${i===courante?'open':''}>
      <summary><time></time><b data-titre></b><small data-mots></small><span data-minutes></span></summary>
      <div class="vl-scene">
        <div class="vl-ligne">${champ('titre','Partie '+(i+1),p.titre,160)}${champ('duree','Durée · min:s',temps(p.duree),10)}</div>
        ${jeu.manche(p,i)}
        ${champ('voix','Texte à dire',p.voix,16000,'Les paroles, sans indications de montage…',3)}
        <div class="real-duo">${champ('image','Plans et animation',p.image,1600,'Le geste à voir, une carte, un schéma…',2)}${champ('son','Son et raccord',p.son,600,'Son direct, musique ou silence…',2)}</div>
        <div class="vl-commandes">
          <button type="button" class="btn petit" data-monter title="Remonter la partie" ${i===0?'disabled':''}>↑</button>
          <button type="button" class="btn petit" data-descendre title="Descendre la partie" ${i===s.parties.length-1?'disabled':''}>↓</button>
          ${b('retirer-'+i,'Retirer')}<span class="espace"></span>
          ${b('voix-'+i,'Au prompteur')}${b('developper-'+i,'Développer avec l’IA')}
        </div>
      </div></details>`).join('');
    for(const [i,el] of [...zone.children].entries()){
      const p=s.parties[i];
      jeu.brancher(el,p,i,conducteur);
      el.ontoggle=()=>{if(el.open)courante=i;};
      for(const t of el.querySelectorAll('[data-vl]')){
        const k=t.dataset.vl;
        t.oninput=()=>{
          p[k]=k==='duree'?duree(t.value)||0:t.value;
          if(k==='duree')t.setAttribute('aria-invalid',String(!(p[k]>0&&Number.isInteger(p[k]))));
          toucher();minuter();
        };
        if(k==='duree')t.onblur=()=>{if(p.duree&&Number.isInteger(p.duree))t.value=temps(p.duree);};
      }
      const deplacer=vers=>{
        [s.parties[i],s.parties[vers]]=[s.parties[vers],s.parties[i]];
        toucher();conducteur(vers,true);
      };
      el.querySelector('[data-monter]').onclick=()=>deplacer(i-1);
      el.querySelector('[data-descendre]').onclick=()=>deplacer(i+1);
      cliquer('retirer-'+i,()=>{
        if(s.parties.length<2)throw Error('Garde au moins une partie.');
        const retire=s.parties.splice(i,1)[0];
        toucher();conducteur(i);
        statut('Partie retirée. ');
        const annuler=document.createElement('button');annuler.className='btn petit';annuler.textContent='Annuler';
        annuler.onclick=()=>{s.parties.splice(i,0,retire);toucher();conducteur(i,true);statut();};
        o.zone.parentElement.querySelector('.real-etat').append(annuler);
      });
      cliquer('voix-'+i,()=>prompteur(i));
      cliquer('developper-'+i,()=>ecrire(i));
    }
    minuter();
    if(centrer)zone.children[courante]?.scrollIntoView({block:'nearest'});
  }
  async function ecrire(indice){
    absenceProposition();
    const avant=modification();
    const r=await effectuer('longue-ecrire',{...params(),script:s,avis:true,indice},'Écriture à partir de ton brief et des paroles disponibles…');
    if(!actif())return;
    if(avant!==modification())throw Error('Tu as modifié le script pendant la rédaction. Tes changements sont conservés.');
    proposer(r.proposition,'Proposition de ton IA. Vérifie les paroles, les faits et les plans.',indice);
  }
  function proposer(nouveau,intro,indice=null,importe=false) {
    marquer(nouveau);
    const marque=modification(),z=lire('[data-proposition]');
    z.innerHTML=`<div class="vl-avis"><h5>À relire</h5><p>${esc(intro)}</p>
      ${importe?`<h5>${esc(nouveau.titre)} · ${esc(etat.genres[nouveau.genre])}</h5>
        ${[nouveau.promesse,nouveau.public,nouveau.ton,nouveau.plateau?.invites,nouveau.plateau?.regle,etat.regards[nouveau.plateau?.regard]].filter(Boolean).map(t=>`<p>${esc(t)}</p>`).join('')}`:''}
      ${nouveau.parties.map((p,i)=>indice!==null&&i!==indice?'':`<article><b>${esc(p.titre)} · ${temps(p.duree)}</b>
        ${[p.voix,p.image,p.son,p.jeu?.indice,p.jeu?.choix,p.jeu?.verdict,p.jeu?.reaction].filter(Boolean).map(t=>`<p class="selectionnable">${esc(t)}</p>`).join('')}</article>`).join('')}
      ${importe&&nouveau.sources.length?`<h5>Sources</h5>${nouveau.sources.map(x=>`<p class="selectionnable">${esc([x.auteur,x.titre,x.licence,x.url].filter(Boolean).join(' · '))}</p>`).join('')}`:''}
      ${nouveau.mots_cles?'<p><b>Mots clés</b> '+esc(nouveau.mots_cles)+'</p>':''}
      ${nouveau.invitation?`<p>${esc(nouveau.invitation)}</p>`:''}
      <div class="real-ligne">${bouton('garder-proposition','Utiliser dans le brouillon',true)}${bouton('laisser-proposition','Garder mon script')}</div></div>`;
    cliquer('garder-proposition',()=>{
      if(modification()!==marque)throw Error('Le script a changé. Garde ton script et redemande une proposition.');
      s=etat.script=nouveau;marquer(null);toucher();script();statut('Proposition reprise. Enregistre le script quand il te convient.');
    });
    cliquer('laisser-proposition',()=>{marquer(null);z.replaceChildren();statut('Ton script est conservé.');});
    afficher('script');z.scrollIntoView({block:'start'});
  }
  async function prompteur(indice) {
    absenceProposition();
    if(estSale()||!etat.revision)await sauver();
    if(!actif())return;
    const repere=modification();
    const poser=async()=>{
      if(repere!==modification())throw Error('Ton texte a changé. Relis-le avant de le mettre au prompteur.');
      const r=await demander('longue-prompteur',{...params(),indice,prompteur:etat.prompteur,remplacer:!!etat.prompteur});
      if(!actif())return;
      etat.prompteur=r.prompteur;
      lire('[data-confirmer]').innerHTML=`<div class="real-ligne"><span>${Number(r.mots)} mots au prompteur</span>${bouton('voir-voix','Ouvrir le studio voix')}</div>`;
      cliquer('voir-voix',()=>{if(estSale())throw Error('Enregistre ou termine ta relecture.');o.fermer();o.aller('voix');});
      statut('Texte prêt au prompteur. Les temps restent indicatifs.');
    };
    if(!etat.prompteur)return poser();
    const z=lire('[data-confirmer]');
    z.innerHTML=`<div class="vl-avis"><p>Le prompteur de cette vidéo contient déjà un texte. Le remplacer par ${indice==null?'le script complet':'la partie '+(indice+1)} ?</p>${bouton('remplacer-film','Remplacer le texte')}${bouton('annuler-film','Annuler')}</div>`;
    cliquer('remplacer-film',poser);cliquer('annuler-film',()=>z.replaceChildren());z.scrollIntoView({block:'nearest'});
  }
  script();
}
