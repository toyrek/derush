// Le rapport du film. Un clic sur un temps déplace le lecteur du MP4 concerné.
import {filmsMesures,quartsFilm} from './etude-film.js';

export function lectureFilm({esc,ic,temps,planche}) {
  const liste=x=>Array.isArray(x)?x.filter(y=>y&&typeof y==='object'):[];
  const date=val=>val?new Date(val).toLocaleDateString('fr-FR'):'non lu';
  const voir=(t,libelle)=>`<button class="pa-instant" data-pa="voir-couverture" data-t="${Number(t)||0}" title="Revoir le passage">${esc(libelle||temps(t))}</button>`;
  function veille(x) {
    const exemples=liste(x.exemples),guides=liste(x.veille);
    return `<section class="pa-bloc pa-veille">
      <div class="pa-bloc-tete"><h3>Repères YouTube</h3></div>
      ${exemples.length?`<ul class="pa-tendances">${exemples.map(v=>`<li><b>${esc(v.titre)}</b>
        <p>${esc(v.chaine)} · ${esc(temps(v.duree_s))} · ${esc(v.date)}${Number.isSafeInteger(v.vues)?` · ${esc(v.vues.toLocaleString('fr-FR'))} vues relevées`:''}</p>
        <p>${esc(v.observation)}</p><p><b>À essayer</b> ${esc(v.piste)}</p>
        <button class="pa-source" data-lien="${esc(v.url)}">${ic('lien')}Voir la vidéo</button></li>`).join('')}</ul>`:
        `<p>${x.web===false?'Recherche web désactivée pour ce conseil.':'Aucune comparaison récente et datée retenue.'}</p>`}
      ${guides.length?`<details class="pp-apres"><summary>Guides officiels · ${guides.filter(g=>g.etat==='a_jour').length}/${guides.length} lus dans les 24 h précédant le conseil</summary>
        ${guides.map(g=>`<div><button class="pa-source" data-lien="${esc(g.url)}">${ic('lien')}${esc(g.nom)}</button> · ${esc(date(g.lu_le))}${g.etat==='cache'?' · en mémoire':''}</div>`).join('')}</details>`:''}
    </section>`;
  }

  function comparer(m) {
    const quarts=quartsFilm(m?.film?.parties,m?.duree);
    if(!quarts)return '';
    const chiffres=(x,n=1)=>Number.isFinite(x)?x.toFixed(n).replace('.',','):'–';
    const lignes=[[null,'Ton film',m.duree,quarts,m.variation],...filmsMesures];
    const max=Math.max(...lignes.flatMap(([,,d,c])=>c.map(x=>240*x/d)));
    return `<details class="pp-apres pa-comparer-film">
      <summary>Comparer le rythme avec huit films</summary>
      <p>Changements d’image détectés par minute dans chaque quart du film. Clique sur un nombre de ta ligne pour relire le passage.</p>
      <div class="pa-table-film"><table>
        <thead><tr><th>Film et durée</th><th>1er quart</th><th>2e</th><th>3e</th><th>4e</th><th>Écart</th></tr></thead>
        <tbody>${lignes.map(([id,nom,d,c,variation])=>`<tr>
          <th scope="row">${id?`<button class="pa-source" data-lien="https://www.youtube.com/watch?v=${id}" title="Voir la référence sur YouTube">${esc(nom)} ${ic('lien')}</button>`:esc(nom)}<small>${esc(temps(Math.round(d)))}</small></th>
          ${c.map((x,i)=>{
            const parMinute=240*x/d;
            return `<td style="--niveau:${(parMinute/max*100).toFixed(2)}%" title="${esc(x)} changements entre ${esc(temps(d*i/4))} et ${esc(temps(d*(i+1)/4))}">${id?chiffres(parMinute):voir(i*d/4,chiffres(parMinute))}</td>`;
          }).join('')}
          <td>${chiffres(variation,2)}</td></tr>`).join('')}</tbody></table></div>
      <p>La dernière colonne donne l’écart médian de luminosité entre images à une demi-seconde d’intervalle hors coupes, sur 255. La lumière et le grain comptent aussi.</p>
      <p>Survol de la Lune, séance guidée, visite de musée… Regarde ce qui change dans le cadre avant de couper. Ces mesures n’imposent aucun rythme. Les copies étudiées le 22 décembre 2026 peuvent différer des versions en ligne.</p>
    </details>`;
  }
  function passages(r,m) {
    const moments=liste(r.moments), parties=liste(m?.film?.parties), appels=liste(m?.film?.appels);
    const jeu=liste(m?.jeu);
    const planches=[...new Set(parties.map(p=>p.planche))].filter(n=>/^partie-(?:0[1-9]|1[0-2])$/.test(n));
    return `<section class="pa-bloc pa-parcours">
      <div class="pa-bloc-tete"><h3>Du début à la fin</h3><span>${esc(temps(m?.duree??0))} · ${parties.length} intervalles</span></div>
      <p>Les images sont échantillonnées. Les mesures de rythme ne donnent pas la rétention de ton public.</p>
      <div data-rythme-film></div>
      ${parties.length?`<button class="btn petit" data-pa="copier-mesures" title="Minutages et mesures, sans transcription ni courbe d’audience">${ic('copier')}Copier les mesures</button>`:''}
      ${Array.isArray(m?.jeu)?`<details class="pp-apres pa-jeu"><summary>Feat and fun · Revoir le jeu entre invités · ${jeu.length} repère${jeu.length>1?'s':''}</summary>
        <p>${jeu.length?'Le lecteur repart trois secondes avant chaque repère. Les cartons viennent du montage. Vérifie les paroles, une manche peut être évoquée après coup.':'Aucun titre de jeu ou mot reconnu. Vérifie la transcription et les changements de manche sur le film.'}</p>
        ${jeu.map(x=>`<div class="pa-temps-film">${voir(Math.max(0,x.t-3),temps(x.t))}<span><b>${esc(x.type)}</b> · ${esc(x.texte)}</span></div>`).join('')}
        <p>Le public a-t-il les indices pour jouer ? Voit-on la décision avant la réponse et la réaction après ?</p></details>`:''}
      ${moments.map(x=>`<div class="pa-temps-film">${voir(x.debut,temps(x.debut)+' – '+temps(x.fin))}
        <div><b>${esc(x.constat)}</b>${x.conseil?`<p>${esc(x.conseil)}</p>`:''}</div></div>`).join('')}
      ${planches.length?`<details class="pp-apres pa-explorer"><summary>Explorer les images et les mesures</summary>
        <div class="pa-images-film">${planches.map(n=>{
          const bloc=parties.filter(p=>p.planche===n);
          return `<div><img loading="lazy" src="${esc(planche(n))}" alt="Images de ${esc(temps(bloc[0].de))} à ${esc(temps(bloc.at(-1).a))}">
            <div>${bloc.map(p=>`<div>${voir(p.de)} <span>${esc(p.coupes)} changement${p.coupes>1?'s':''}${p.variation?' · variation '+esc(String(p.variation.ecart).replace('.',','))+'/255':''}${m.silence_mesure?' · '+esc(temps(p.silence_s))+' de silence':''}${p.premiere_phrase?`<br>${esc(p.premiere_phrase)}`:''}</span></div>`).join('')}</div></div>`;
        }).join('')}</div></details>`:''}
      ${comparer(m)}
      ${appels.length?`<details class="pp-apres"><summary>Invitations possibles dans les paroles · ${appels.length}</summary>
        ${appels.map(x=>`<div class="pa-temps-film">${voir(x.t)}<span>${esc(x.texte)}</span></div>`).join('')}</details>`:''}
    </section>`;
  }
  function description(x,reserves=[],copierCredits='') {
    const attente=liste(x.chapitres_a_inserer);
    const alertes=liste(reserves).slice();
    if(x.abrege)alertes.push('Présentation abrégée pour conserver toutes les sources. Vérifie la dernière phrase.');
    if(attente.length)alertes.push('Les chapitres ne tenaient pas avec les sources. Raccourcis leurs titres pour les insérer dans la description.');
    const variantes=liste(x.variantes),sources=liste(x.sources),chapitres=liste(x.chapitres);
    return `<div class="pa-edition-film">
      ${alertes.length?`<div class="pp-note alerte" role="status">${ic('attention')}<div><b>Avant de publier</b>${alertes.map(t=>`<div>${esc(t)}</div>`).join('')}</div></div>`:''}
      ${attente.length?`<details class="pp-apres"><summary>${attente.length} chapitres en attente</summary>
        ${attente.map(c=>`<div class="pa-temps-film">${voir(c.debut)}<span class="selectionnable">${esc(c.titre)}</span></div>`).join('')}</details>`:''}
      ${variantes.length?`<h4>Titres et miniatures à comparer</h4>
        <div class="pa-variantes-film">${variantes.map((v,i)=>`<button data-pa="titre-film" data-i="${i}" title="Utiliser ce titre" aria-pressed="${v.titre===x.titre}">
          <b>${esc(v.titre)}</b><span>${esc(v.miniature)}</span><small>${esc(v.angle)}</small></button>`).join('')}</div>`:''}
      ${Array.isArray(x.mots_cles)&&x.mots_cles.length?`<p>Mots recherchés à tester · ${esc(x.mots_cles.join(', '))}</p>`:''}
      ${x.invitation?`<p><b>Invitation suggérée</b> ${esc(x.invitation)}</p>`:''}
      ${x.chapitres_invalides?'<p role="alert">Vérifie les temps de ta description. Il faut trois chapitres au minimum, le premier à 00:00 et au moins 10 secondes par chapitre, fin comprise.</p>':''}
      ${chapitres.length?`<details class="pp-apres"><summary>Revoir les ${chapitres.length} chapitres du film</summary>
        ${chapitres.map(c=>`<div class="pa-temps-film">${voir(c.debut)}<span>${esc(c.titre)}</span></div>`).join('')}</details>`:''}
      ${sources.length?`<details class="pp-apres"><summary>${sources.length} source${sources.length>1?'s':''} conservée${sources.length>1?'s':''} dans la description</summary>
        ${sources.map(s=>`<div><button class="pa-source" data-lien="${esc(s.url)}">${ic('lien')}${esc(s.auteur)} · ${esc(s.titre)}</button></div>`).join('')}${copierCredits}</details>`:
        '<p>Aucune source associée à ce fichier. Vérifie les images, les sons et les références avant de publier.</p>'}
    </div>`;
  }

  function courbe(c,utilisee){
    if(!c)return `<p class="pa-audience-note">${utilisee?'La courbe utilisée pour la note n’est plus disponible. ':''}Après publication, importe les mesures de ce fichier dans Atelier → Rétention pour comparer les passages.</p>`;
    const {resume:x,points}=c;
    const haut=Math.max(100,Math.ceil(Math.max(...points.map(p=>p.pourcent))/10)*10);
    const coord=points.map(p=>(600*p.temps/x.duree).toFixed(2)+','+(114-108*p.pourcent/haut).toFixed(2)).join(' ');
    const chiffre=n=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:2});
    const periode=x.periode?' · '+x.periode.map(esc).join(' → '):'';
    const ecarts=[...x.baisses,...x.hausses];
    return `<section class="pa-bloc pa-audience">
      <div class="pa-bloc-tete"><h3>Rétention de cette vidéo</h3><span>${esc(x.origine)}${periode}</span></div>
      <div class="pa-aud-mesures">
        <span>${esc(chiffre(x.nombre))} points</span>
        <span>${x.a_30_s==null?'Pas de point à 30 s':esc(chiffre(x.a_30_s))+' % à 30 s'}</span>
        <span>Dernière mesure · ${esc(chiffre(x.dernier.pourcent))} % à ${esc(temps(x.dernier.temps))}</span>
      </div>
      <div class="pa-trace"><span>${haut} %</span>
        <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Rétention au fil du film en pourcentage">
          <path d="M0 6H600M0 60H600M0 114H600" stroke="currentColor" opacity=".22" fill="none"/>
          <polyline stroke="currentColor" stroke-width="2" fill="none" vector-effect="non-scaling-stroke" points="${coord}"/>
        </svg><span>0 %</span></div>
      <div class="pa-axe-temps"><span>00:00</span><span>${esc(temps(x.duree/2))}</span><span>${esc(temps(x.duree))}</span></div>
      <p>Jusqu’à ${esc(chiffre(x.pas_max_s))} s entre deux mesures. Un passage revu peut dépasser 100 %. Une variation seule ne permet pas de savoir pourquoi.</p>
      ${ecarts.length?`<details class="pp-apres"><summary>Revoir les plus fortes variations</summary>
        ${ecarts.map(e=>`<div>${voir(Math.max(0,e.de-3),temps(e.de)+' – '+temps(e.a))} <b>${e.variation>0?'+':''}${chiffre(e.variation)} points</b> · de ${chiffre(e.avant)} % à ${chiffre(e.apres)} %</div>`).join('')}</details>`:''}
      ${utilisee?`<p>${utilisee===c.cle?'Cette analyse tient compte du résumé affiché.':'La courbe a changé depuis cette analyse.'}</p>`:''}
      <label class="pa-web"><input type="checkbox" data-pa-courbe> Joindre le résumé à ma prochaine analyse par IA</label>
      <small>Seuls les chiffres résumés, les plages et la période accompagnent le film. Aucun identifiant de chaîne. Les conclusions resteront dans le rapport.</small>
    </section>`;
  }
  return {veille,passages,description,courbe};
}
