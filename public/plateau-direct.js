// Le viseur donne la main à l’image choisie sans lancer un encodage vidéo.
// Le dessin s’exécute dans un cadre isolé. Seul ce canal lui transmet un plan.
import {ecoutePlateau} from './plateau-audio.js';

export function connecterViseur(o,donnees){
  const ecoute=ecoutePlateau(o);
  let horloge=null,enLecture=false,duDebut=true;
  const cadre=o.lire('[data-viseur]'),lecture=o.lire('[data-lire-plan]'),curseur=o.lire('[data-temps-plan]');
  const compteur=o.lire('[data-compteur-plan]'),message=o.lire('[data-etat-viseur]');
  let port,pret=false,ferme=false,numero=0,attente,controle,raf,origine,precedente=-1,piece=null;
  const actif=()=>!ferme&&cadre.isConnected&&o.actif();
  const plan=()=>donnees().plan;
  function borner(){
    const {plan,fps}=donnees(),n=Math.round((plan.duree||1)*fps);
    curseur.max=Math.max(0,n-1);
    compteur.textContent=(Number(curseur.value)/fps).toFixed(2).replace('.',',')+' s';
  }
  function arreter(){
    cancelAnimationFrame(raf);raf=null;
    ecoute.arreter();horloge=null;enLecture=false;lecture.dataset.son='';
    lecture.textContent='Lire';lecture.setAttribute('aria-pressed','false');
  }
  function afficher(){
    if(!actif())return;
    borner();
    const i=Number(curseur.value);
    if(pret&&precedente!==i)port.postMessage({id:numero,t:i/donnees().fps});
    precedente=i;
  }
  function avancer(maintenant){
    if(!actif())return arreter();
    const i=Math.floor((horloge?horloge():(maintenant-origine)/1000)*donnees().fps);
    curseur.value=Math.min(i,Number(curseur.max));afficher();
    if(i>Number(curseur.max))arreter();
    else raf=requestAnimationFrame(avancer);
  }
  lecture.onclick=()=>{
    if(enLecture)return arreter();
    if(duDebut||+curseur.value>=+curseur.max)curseur.value=0;
    duDebut=false;enLecture=true;afficher();
    lecture.textContent='…';lecture.setAttribute('aria-pressed','true');
    const depart=Number(curseur.value)/donnees().fps;
    const debute=temps=>{
      if(!actif())return arreter();
      horloge=temps;origine=performance.now()-1000*depart;
      lecture.textContent='Pause';lecture.dataset.son=temps?'actif':'muet';
      raf=requestAnimationFrame(avancer);
    };
    ecoute.lire({indice:o.etat.i,depart,debute,
      termine:()=>{curseur.value=curseur.max;afficher();arreter();},
      erreur:raison=>{o.statut(raison,true);debute(null);}});
  };
  curseur.oninput=()=>{arreter();duDebut=false;afficher();};
  function montrerErreur(texte){
    message.textContent=texte;
    message.classList.add('erreur');
    cadre.dataset.etat='erreur';arreter();
  }
  async function envoyer(){
    if(!actif()||!pret)return;
    const id=++numero;
    try{
      const x=donnees(),cle=x.plan.piece;
      if(cle&&piece?.cle!==cle){
        const r=await o.demander('plateau-voir-piece',{scene:x.plan.scene,piece:cle});
        if(!actif()||numero!==id)return;
        piece={cle,valeur:r.piece};
        const choix=o.lire('[data-valeur="cible"]');
        if(choix&&Array.isArray(r.piece.groupes)){
          choix.replaceChildren(...r.piece.groupes.map((g,i)=>new Option((i+1)+' · '+(g.nom||'Pièce'),String(i))));
          choix.value=String(x.plan.cible);
          choix.disabled=false;
        }
      }
      borner();
      port.postMessage({...x,piece:cle?piece.valeur:null,id,t:Number(curseur.value)/x.fps});
    }catch(e){if(actif()&&id===numero)montrerErreur(e.message);}
  }
  function ajuster(immediat=false){
    arreter();borner();
    clearTimeout(attente);
    attente=setTimeout(envoyer,immediat?0:170);
  }
  function repere(){
    arreter();duDebut=true;
    curseur.value=Math.round((plan().repere||.5)*(Number(curseur.max)+1));
    afficher();
  }
  o.lire('[data-accent-plan]').onclick=repere;
  cadre.onload=()=>{
    if(!actif())return;
    const c=new MessageChannel();
    port?.close();port=c.port1;
    port.onmessage=({data:x})=>{
      if(!actif())return;
      if(x.pret){
        pret=true;envoyer();return;
      }
      if(x.id!==numero)return;
      clearTimeout(controle);
      if(x.erreur)return montrerErreur(x.erreur);
      cadre.dataset.etat='pret';
      if(typeof x.apercu==='string'&&x.apercu.length<80000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(x.apercu))
        o.illustrerPlan(o.etat.i,x.apercu);
      message.classList.remove('erreur');
      message.textContent=x.texte!=null&&x.texte<9.5?'Petit texte sur téléphone ('+x.texte.toFixed(1)+' px)':x.mesures?
        [x.mesures.triangles.toLocaleString('fr-FR')+' triangles',x.mesures.points?x.mesures.points.toLocaleString('fr-FR')+' points':''].filter(Boolean).join(' · '):'Aperçu du plan';
    };
    // Le premier envoi ne contient qu’un port. Le cadre sans origine ne peut
    // recevoir d’adresse de projet, de jeton ou de code de la personne.
    cadre.contentWindow.postMessage(null,'*',[c.port2]);
  };
  controle=setTimeout(()=>{if(actif()&&cadre.dataset.etat!=='pret')montrerErreur('Dessin indisponible ici. Essaie le calcul du plan.');},12000);
  cadre.src='/viseur-plateau/cadre';
  borner();repere();
  return {ajuster,repere,fermer(){
    ferme=true;arreter();ecoute.fermer();port?.close();piece=null;clearTimeout(controle);clearTimeout(attente);
  }};
}
