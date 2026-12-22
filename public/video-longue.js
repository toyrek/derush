// Le conducteur reste éditable, même avant le premier rush.
import {panneauExtraits} from './extraits-film.js';
import {panneauEcriture} from './ecriture-film.js';
import {panneauVeille} from './veille-film.js';
export async function videoLongue(o){
  const {lire,page,esc,bouton,cliquer,statut,demander,garder,actif}=o;
  const etat=await demander('longue-etat');
  if(!actif())return;
  let sale=false,modification=0,proposition=null;
  const temps=t=>{
    const v=Math.floor(t),deux=n=>String(n).padStart(2,'0');
    return (v>=3600?Math.floor(v/3600)+':':'')+deux(Math.floor(v/60)%60)+':'+deux(v%60);
  };
  const duree=t=>{
    const a=String(t).trim().replace(',','.');
    if(/^\d+(?:\.\d+)?$/.test(a))return Number(a);
    if(!/^(?:\d{1,2}:)?\d{1,2}:[0-5]\d(?:\.\d+)?$/.test(a))return NaN;
    return a.split(':').reduce((n,x)=>n*60+Number(x),0);
  };
  const options=(liste,val)=>Object.entries(liste).map(([k,v])=>`<option value="${esc(k)}" ${val===k?'selected':''}>${esc(v)}</option>`).join('');
  const champ=(cle,nom,val,max=300,aide='',n=0)=>`<label class="champ"><span>${esc(nom)}</span>${n?`<textarea rows="${n}" data-vl="${cle}" maxlength="${max}" placeholder="${esc(aide)}">${esc(val??'')}</textarea>`:`<input data-vl="${cle}" maxlength="${max}" value="${esc(val??'')}" placeholder="${esc(aide)}">`}</label>`;
  const lien=(adresse,titre)=>{
    try{
      const u=new URL(adresse);
      if(u.protocol!=='https:'||u.port||u.username||u.password)return '';
      return `<a target="_blank" rel="noopener noreferrer" href="${esc(u.href)}" title="${esc(u.hostname)}">${esc(titre||u.hostname)}</a>`;
    }catch{return '';}
  };
  const b=(id,titre)=>`<button type="button" class="btn petit" data-real="${id}">${esc(titre)}</button>`;
  page('Prépare le récit, choisis tes illustrations et vérifie tes sources avant le montage.',`
    <div class="vl-barre">
      <div class="segmente" aria-label="Vidéo longue">
        <button data-vue="script" class="actif">Script</button>
        <button data-vue="sources">Extraits et sources</button>
        <button data-vue="veille">Veille YouTube</button>
      </div><span class="espace"></span><small data-vl-etat></small>${bouton('sauver-film','Enregistrer',true)}
    </div>
    <section data-partie="script"></section><section data-partie="sources" hidden></section>
    <section data-partie="veille" hidden></section>`);
  const barre=lire('.vl-barre');
  const onglet=nom=>lire('[data-partie="'+nom+'"]');
  const etatSauve=()=>{lire('[data-vl-etat]').textContent=sale?'Modifié':etat.revision?'Enregistré':'Nouvelle trame';};
  const toucher=()=>{sale=true;modification++;etatSauve();};
  const params=()=>({revision:etat.revision});
  const estSale=()=>sale||!!proposition;
  garder(estSale);
  function afficher(nom){
    if(!actif())return;
    for(const x of barre.querySelectorAll('[data-vue]')){
      x.classList.toggle('actif',x.dataset.vue===nom);
      x.setAttribute('aria-pressed',String(x.dataset.vue===nom));
      onglet(x.dataset.vue).hidden=x.dataset.vue!==nom;
    }
    o.zone.querySelectorAll('video').forEach(el=>el.pause());
    if(nom==='veille')veille();
    if(nom==='sources')extraire.sources();
    o.zone.scrollTop=o.zone.parentElement.scrollTop=0;
  }
  for(const x of barre.querySelectorAll('[data-vue]'))x.onclick=()=>afficher(x.dataset.vue);
  function absenceProposition(){
    if(proposition)throw Error('Choisis la proposition à garder dans Script avant de continuer.');
  }
  async function sauver(){
    absenceProposition();
    const repere=modification;
    const r=await demander('longue-enregistrer',{...params(),script:etat.script});
    if(!actif())return;
    etat.revision=r.revision;
    if(repere!==modification)throw Error('La version précédente est enregistrée. Enregistre aussi tes dernières modifications.');
    sale=false;etatSauve();statut('Script et sources enregistrés pour cette vidéo.');
  }
  cliquer('sauver-film',sauver);
  const c={etat,onglet,lien,temps,duree,b,champ,options,params,toucher,estSale,afficher,sauver,absenceProposition,
    marquer:x=>proposition=x,modification:()=>modification};
  const extraire=panneauExtraits(o,c);
  const veille=()=>panneauVeille(o,c);
  etatSauve();panneauEcriture(o,c);afficher('script');
}
