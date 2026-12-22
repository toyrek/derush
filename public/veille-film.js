// Les seuls renseignements destinés au web sont saisis dans cet onglet.
import {exemplesEtudies} from './etude-film.js';

export function panneauVeille(o,c){
  const {actif,lire,esc,cliquer,bouton,effectuer,statut}=o;
  const {etat,params,onglet,lien,temps,b,options}=c;
  const {veille:guides,etude,script:s}=etat;
  const date=t=>t?new Date(t).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}):'Pas encore lu';
  const recents=etude?.exemples??[],etudies=exemplesEtudies(s.genre);
  const article=(x,i)=>`<article class="vl-exemple"><b>${lien(x.url,x.titre)}</b>
      <small>${x.origine?esc(x.origine):`${esc(x.chaine)} · ${temps(x.duree_s)} · ${esc(x.date)}${Number.isSafeInteger(x.vues)?' · '+esc(x.vues.toLocaleString('fr-FR'))+' vues relevées':''}`}</small>
      <p>${esc(x.observation)}</p><p><b>Piste à tester</b> ${esc(x.piste)}</p>
      <details data-piste="${i}"><summary>Adapter à mon script</summary>
        <label class="champ"><span>Idée à relire et personnaliser</span><textarea rows="2" maxlength="400">${esc(x.piste)}</textarea></label>
        <div class="vl-recherche"><select aria-label="Partie du brouillon">${options(Object.fromEntries(s.parties.map((p,j)=>[j,(j+1)+' · '+p.titre])),'0')}</select>
        ${b('piste-'+i,'Ajouter aux plans de cette partie')}</div>
        <small>Seul le texte relu sera ajouté. Les images du film et son lien restent ici.</small>
      </details></article>`;
  const sujet=lire('[data-sujet]')?.value??'';
  onglet('veille').innerHTML=`
    <h5>Comparer des films de ${esc(etat.genres[s.genre].toLowerCase())}</h5>
    <p>Seuls le genre, le sujet public saisi ici et les guides sont fournis à cette recherche. Les vues publiques ne révèlent ni la rétention ni le nombre d’abonnements obtenus.</p>
    <div class="vl-recherche"><input data-sujet maxlength="180" aria-label="Sujet public" value="${esc(sujet)}" placeholder="Sujet public, par exemple voyage en train au Japon">
      ${bouton('comparer-films','Étudier avec mon IA et le web',true)}</div>
    ${etude?`<p>Dernière étude · ${esc(date(etude.le))} · ${esc(etat.genres[etude.genre])} ${esc(etude.sujet)}</p>`:''}
    ${recents.map(article).join('')}
    <details class="vl-etude">
      <summary>Exemples pour ce genre · ${esc(etat.genres[s.genre])}</summary>
      <p>Étude du 22 décembre 2026. Ces exemples restent disponibles hors ligne. Les mesures portent sur des copies de référence. Un changement d’image détecté peut venir d’une coupe ou d’un changement de lumière.</p>
      ${etudies.map((x,i)=>article(x,i+recents.length)).join('')}
    </details>
    <div class="vl-entete"><h5>Aide officielle de YouTube</h5><span class="espace"></span>${bouton('lire-guides','Actualiser les guides')}</div>
    <p>Avec la recherche web, l’analyse et le plan de partage revérifient ces pages au plus une fois par jour après une lecture réussie. Une page modifiée ne prouve aucun changement de classement.</p>
    ${guides.map(g=>`<div class="vl-guide">${lien(g.url,g.nom)}<small>${esc(date(g.lu_le))}${g.etat==='cache'?' · en mémoire':''}${g.modification_constatee?' · modification détectée le '+esc(date(g.modification_constatee)):''}</small></div>`).join('')}`;
  [...recents,...etudies].forEach((_,i)=>cliquer('piste-'+i,()=>{
    const z=lire('[data-piste="'+i+'"]');
    c.reprendrePiste(Number(z.querySelector('select').value),z.querySelector('textarea').value);
  }));
  cliquer('lire-guides',async()=>{
    const r=await effectuer('longue-veille',{...params(),web:true},'Lecture des guides officiels de YouTube…');
    if(!actif())return;
    etat.veille=r.veille;panneauVeille(o,c);
    statut(r.veille.filter(g=>g.etat==='a_jour').length+' guides à jour sur '+r.veille.length+'.');
  });
  cliquer('comparer-films',async()=>{
    const r=await effectuer('longue-etude',{...params(),web:true,avis:true,sujet:lire('[data-sujet]').value,genre:s.genre},'Recherche de vidéos récentes et de contre-exemples…');
    if(!actif())return;
    Object.assign(etat,r);panneauVeille(o,c);
  });
}
