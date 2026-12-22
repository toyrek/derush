// La note d'une vidéo longue, le plan et les rushes. FFmpeg et le serveur sont réels.
// Les commandes d'IA sont des programmes d'essai. Seules les longues attentes sont jouées à la main.
//   node outils/essai-analyse-video.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'derush-essai-note-'));
const creer = (nom) => { const d = path.join(T, nom); fs.mkdirSync(d, {recursive: true}); return d; };
const maison = creer('maison'), tmp = creer('tmp');
creer('maison/AppData/Local');
Object.assign(process.env, {
  HOME: maison, USERPROFILE: maison, TMPDIR: tmp, TEMP: tmp, TMP: tmp, DERUSH_SANS_MAJ: '1', DERUSH_SANS_NAVIGATEUR: '1',
  DERUSH_SUPPORT: creer('support'), DERUSH_BIBLIOTHEQUE: creer('bibliotheque'), DERUSH_DRIVE: path.join(T, 'absent'),
  DERUSH_CLAUDE: path.join(T, 'claude.cjs'), DERUSH_CODEX: path.join(T, 'codex.cjs'), DERUSH_AGY: path.join(T, 'agy.cjs'),
  DERUSH_VEILLE_HORS_LIGNE: '1', DERUSH_GARDE_FIN_MS: '200', ESSAI_APPELS: path.join(T, 'appels.jsonl'),
});
for (const k of ['TREG_TOKEN', 'ELEVENLABS_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']) delete process.env[k];
const {Projet} = await import('../lib/projet.mjs');
const {FileDAttente, ffmpeg, lireJson} = await import('../lib/outils.mjs');
const {demarrerServeur} = await import('../lib/serveur.mjs');
const {lireReglages, changerReglages} = await import('../lib/reglages.mjs');
const {AXES, dossierPublication, etatAnalyse, lancerAnalyse, arreterAnalyse, etatPlan, lancerPlan} = await import('../lib/publication.mjs');
const {arreterConseils, conseilEnCours} = await import('../lib/conseil.mjs');
const {noterQuotaAtteint} = await import('../lib/quotas.mjs');
const {lancerAnalyseIA, etatAnalyseIA} = await import('../lib/analyse.mjs');
const {fichierLivre} = await import('../lib/livraison.mjs');
const {revueReseaux} = await import('../lib/vlogs-montage.mjs');

const reponse = {verdict: 'Début lisible', axes: AXES.map(({id}) => ({id, note: 8, constat: 'Dès la première seconde'}))};
const faux = `
const fs = require('node:fs');
const args = process.argv.slice(2);
const codex = __filename.endsWith('codex.cjs');
const dire = x => console.log(JSON.stringify(x));
if (args.includes('--version')) { console.log('2.5.0'); process.exit(0); }
if (args[0] === 'auth') { dire({loggedIn: true}); process.exit(0); }
if (args[0] === 'login') { console.log('Logged in'); process.exit(0); }
if (args[0] === 'features') { console.log('apps stable true'); process.exit(0); }
if (args[0] === 'models') { console.log('gemini-4-neon-high'); process.exit(0); }
if (args[0] !== (codex ? 'exec' : '-p')) process.exit(1);
process.stdin.resume();
process.stdin.on('end', () => {
  const cas = process.env.ESSAI_CAS;
  const r = ${JSON.stringify(reponse)};
  const ecrire = x => fs.writeFileSync('reponse.json', JSON.stringify(x));
  if (cas === 'partiel') ecrire({...r, axes: r.axes.slice(0, 6)});
  else if (cas === 'coupe') fs.writeFileSync('reponse.json', '{"verdict":');
  else if (cas === 'plan') ecrire({reseaux: {tiktok: {legende: 'Une promenade'}}});
  else if (cas === 'film') {
    const contexte = fs.readFileSync('contexte.md','utf8');
    const complet = contexte.includes('Source du quai') && contexte.includes('partie-05.jpg') &&
      fs.existsSync('planches/partie-05.jpg') && fs.existsSync('viralite.json');
    ecrire({reseaux:{tiktok:{legende:'Non demandé'},youtube:{titre:complet?'Les deux quais':'Contexte absent',legende:'Un tour en train.',
      chapitres:[{debut:0,titre:'Le matin'},{debut:300,titre:'La traversée'},{debut:1120,titre:'Le quai'}],
      variantes:[{titre:'Promenade matinale',miniature:'Les deux aiguillages'}],hashtags:['#Train','#Shorts']}}});
  }
  else if (cas.startsWith('rush')) ecrire({medias: {M1: {resume: 'Mire en mouvement', note: 4}}});
  else if (cas === 'gemini') fs.writeFileSync('reponse.json', '\\uFEFF' + JSON.stringify(r));
  else if (cas !== 'muet') ecrire(r);
  fs.appendFileSync(process.env.ESSAI_APPELS, JSON.stringify({cas, args, pid: process.pid, retention:fs.existsSync('contexte.md')&&fs.readFileSync('contexte.md','utf8').includes('Résumé de rétention')}) + '\\n');
  if (cas === 'intrus') dire({type:'item.started', item:{type:'mcp_tool_call', server:'interdit', tool:'lire'}});
  else if (cas === 'quota') process.stdout.write(JSON.stringify({type:'result', is_error:true, result:'Quota atteint'}));
  else if (cas === 'normal') dire({type:'result', is_error:false});
  else {
    console.error('Connexion en attente');
    console.log('null');
    if (cas === 'actif') {
      const lire = () => dire({type:'item.started', item:{type:'command_execution', command:'lire'}});
      lire(); lire();
    }
    if (cas === 'muet') {
      dire({type:'assistant', message:{content:[{type:'tool_use', name:'Read', input:{file_path:'contexte.md'}}]}});
      dire({type:'user', message:{content:[{type:'tool_result'}]}});
    }
    if (cas === 'gemini') dire({event: 'step_update', step_update: {step_type: 'agent_response', step_index: 1, text_delta: 'Je vérifie.'}});
    setTimeout(() => process.exit(1), 30000);
  }
});`;
for (const f of [process.env.DERUSH_CLAUDE, process.env.DERUSH_CODEX, process.env.DERUSH_AGY]) fs.writeFileSync(f, faux);
const appels = () => fs.existsSync(process.env.ESSAI_APPELS) ? fs.readFileSync(process.env.ESSAI_APPELS, 'utf8').trim().split('\n').map(JSON.parse) : [];
async function attendre(lire) {
  const fin = Date.now() + 15000;
  while (Date.now() < fin) { const r = lire(); if (r) return r; await pause(25); }
  throw new Error('État attendu introuvable. Dernier essai ' + process.env.ESSAI_CAS);
}

// Déclencher les échéances sans dépendre de la vitesse de démarrage d'un processus sur la machine.
// Conserver les vrais minuteurs de Node, dont refresh() et l'annulation à la fin de chaque demande.
const vrais = {setTimeout, setInterval};
const minuteurs = [];
for (const type of Object.keys(vrais)) globalThis[type] = (fn, ms, ...args) => {
  const t = vrais[type](fn, ms, ...args);
  if ((type === 'setTimeout' && ms >= 12 * 60000) || (type === 'setInterval' && ms === 60000)) {
    const m = {minutes: ms / 60000, sonner: fn, relances: 0};
    minuteurs.push(m);
    const relancer = t.refresh.bind(t);
    t.refresh = () => { m.relances++; return relancer(); };
  }
  return t;
};
const minuterie = (minutes) => {
  const m = minuteurs.find((x) => x.minutes === minutes);
  assert.ok(m, 'Minuterie absente pour ' + minutes + ' min');
  return m;
};
const cas = (nom) => { minuteurs.length = 0; process.env.ESSAI_CAS = nom; };
const lance = () => attendre(() => appels().at(-1)?.cas === process.env.ESSAI_CAS);
let nombre = 0;
const essai = (nom, vrai) => { assert.ok(vrai, nom); nombre++; console.log('✓', nom); };
const P = new Projet(creer('bibliotheque/essai'));
const video = 'Voyage.mp4', film = path.join(creer('bibliotheque/essai/vidéos'), video);
const D = dossierPublication(P, video);
const etat = () => etatAnalyse(P, video);
const fini = () => attendre(() => ['fini', 'erreur'].includes(etat().etat));
let serveur;
try {
  await ffmpeg(['-y', '-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=2:d=1260', '-c:v', 'libx264', '-preset', 'ultrafast', film]);
  changerReglages({ia_moteur: 'claude', ia_qualite: 'max'});
  ({serveur} = await demarrerServeur({P, file: new FileDAttente(), app: false, natif: false}, {port: 0}));
  const base = 'http://127.0.0.1:' + serveur.address().port;
  const jeton = /name="derush-jeton" content="([^"]+)"/.exec(await (await fetch(base)).text())[1];
  const lancer = async (options,attendu=200) => {
    const r = await fetch(base + '/api/publication/analyse', {method: 'POST', headers: {'x-derush-jeton': jeton, 'x-derush-fenetre': 'essai', 'content-type': 'application/json'}, body: JSON.stringify({video, ...options})});
    assert.equal(r.status, attendu);
  };
  await lancer({revision:'autre-mp4'},409);
  await lancer({projet_attendu:'autre-projet'},409);
  essai('Une fenêtre avec un autre projet ou un ancien MP4 ne lance aucune analyse',etat().etat==='rien');
  const avantAppels=appels().length;
  await lancer({local:true,web:true,qualite:'max'});
  await attendre(()=>etat().etat!=='mesures');
  essai('La lecture locale du film prépare les images et les mesures sans compte, sans note et sans veille',
    etat().mesures?.film?.parties.length===20&&!etat().resultat&&appels().length===avantAppels&&etat().etat==='rien'&&
    !fs.existsSync(path.join(process.env.DERUSH_SUPPORT,'veille-youtube.json')));
  cas('coupe');
  await lancer({qualite: 'max'});
  await lance();
  essai('21 minutes de vidéo et trois planches préparées', etat().mesures?.duree === 1260 && ['accroche', 'ensemble', 'fin'].every(n => fs.statSync(path.join(D, 'planches', n + '.jpg')).size));
  essai('Cinq planches détaillées et vingt intervalles couvrent les 21 minutes, avec la grille YouTube',
    etat().longue && etat().axes[0].nom==='Promesse' && etat().mesures?.film?.parties.length===20 &&
    etat().mesures.film.parties.at(-1).a===1260 && etat().mesures.planches.length===8 &&
    etat().mesures.planches.every(n=>fs.statSync(path.join(D,'planches',n+'.jpg')).size));
  const mesures = path.join(D, 'mesures.json'), date = fs.statSync(mesures).mtimeMs;
  essai('Maximum laisse davantage de temps, les messages techniques ne repoussent rien', minuterie(30).relances === 0 && minuterie(75).relances === 0);
  minuterie(1).sonner();
  minuterie(30).sonner();
  await fini();
  essai('Le fichier coupé ne donne aucune note. Le délai est signalé et les mesures restent disponibles', etat().delai_depasse && !etat().resultat && etat().mesures);
  const journal = fs.readFileSync(path.join(process.env.DERUSH_SUPPORT, 'journal-erreurs.jsonl'), 'utf8');
  essai('Le diagnostic local indique le délai sans le nom de la vidéo ni du projet', journal.includes('30 min') && !journal.includes(video) && !journal.includes('bibliotheque'));

  cas('normal');
  await lancer({qualite: 'rapide', web: false});
  await fini();
  essai('La relance sans web réutilise les mesures et garde le réglage Maximum', etat().resultat?.score === 80 && etat().resultat.web === false &&
    !appels().at(-1).args.includes('WebSearch') && lireReglages().ia_qualite === 'max' && fs.statSync(mesures).mtimeMs === date);

  const {outilsEditoriaux}=await import('../lib/atelier-editorial.mjs');
  const importer=points=>outilsEditoriaux(()=>P).importer_retention({video,revision:fichierLivre(P,video),duree:1260,points});
  importer([{temps:30,pourcent:85},{temps:1200,pourcent:41}]);
  const courbe=etatAnalyse(P,video,{courbe:true}).courbe.cle;
  cas('normal');
  await lancer({web:false,courbe});await fini();
  essai('Joindre le résumé Analytics à un seul avis avec accord',appels().at(-1).retention&&etat().resultat.courbe_utilisee===courbe);
  importer([{temps:30,pourcent:83},{temps:1200,pourcent:45}]);
  const n=appels().length;
  await lancer({web:false,courbe});await fini();
  essai('Courbe modifiée avant l’avis, aucune IA lancée',/courbe/.test(etat().erreur)&&appels().length===n);
  cas('actif');
  lancerAnalyse(P, video, {moteur: 'codex', qualite: 'soigne', web: false});
  await attendre(() => minuteurs.some(m => m.minutes === 15 && m.relances >= 2));
  essai('Deux gestes identiques réveillent le délai de silence, jamais la limite totale', minuterie(15).relances === 2 && minuterie(40).relances === 0);
  essai('Aucun chiffre de rétention transmis à l’avis suivant',appels().at(-1).retention===false);
  essai('Codex reste dans son bac à sable sans web', appels().at(-1).args.includes('workspace-write') && appels().at(-1).args.includes('web_search="disabled"'));
  minuterie(40).sonner();
  await fini();
  essai('La limite conserve une note complète sans fin de tour', etat().resultat?.moteur === 'codex' && etat().resultat.score === 80);

  cas('normal');
  lancerAnalyse(P, video, {moteur: 'codex', qualite: 'soigne', web: true});
  await fini();
  essai('La veille du film demande une recherche actuelle à Codex même en qualité soignée', appels().at(-1).args.includes('web_search="live"') && etat().resultat?.web === true);
  const analysesAvant=appels().length,avisAvant=etat().resultat.cree_le;
  await lancer({local:true});
  await fini();
  essai('Relire localement laisse la note et le quota intacts',appels().length===analysesAvant&&etat().resultat.cree_le===avisAvant);

  cas('partiel');
  await lancer({qualite: 'rapide'});
  await lance();
  minuterie(1).sonner();
  minuterie(20).sonner();
  await fini();
  essai('Un brouillon de six axes sans fin de tour ne remplace pas la dernière note', etat().delai_depasse && etat().precedent?.moteur === 'codex');
  const carnet = revueReseaux(P, {video, revision: fichierLivre(P, video)});
  essai('Le carnet de vlogs explique le délai et conserve le dernier résultat', carnet.score === 80 && /temps prévu/.test(carnet.erreur) && !carnet.quota);

  cas('ecrit');
  await lancer({qualite: 'max'});
  await lance();
  minuterie(1).sonner();
  await fini();
  essai('Une commande restée ouverte rend sa note sans attendre la limite', etat().resultat?.moteur === 'claude' && etat().resultat.web);

  cas('arret');
  const avant = fs.readFileSync(path.join(D, 'viralite.json'), 'utf8');
  await lancer({qualite: 'max'});
  await lance();
  await lancer({arreter: true});
  await attendre(() => !conseilEnCours());
  essai('Arrêter l’emporte sur le fichier déjà écrit', fs.readFileSync(path.join(D, 'viralite.json'), 'utf8') === avant && !etat().erreur);

  cas('intrus');
  lancerAnalyse(P, video, {moteur: 'codex'});
  await fini();
  essai('Un connecteur refusé interdit la récupération', /interdit/.test(etat().erreur) && !etat().resultat);
  const avantQuota=appels().length;
  cas('quota');
  await lancer({qualite: 'rapide'});
  await fini();
  essai('Un échec explicite sans saut de ligne reste visible, sans relance automatique', /Quota atteint/.test(etat().erreur) && !etat().delai_depasse && appels().length === avantQuota+1);

  cas('muet');
  await lancer({qualite: 'rapide', web: false});
  await attendre(() => minuteurs.some(m => m.minutes === 12 && m.relances === 2));
  essai('La lecture de Claude et son résultat relancent uniquement le délai de silence', minuterie(20).relances === 0 && etat().web === false);
  minuterie(20).sonner();
  await fini();
  essai('Même après des gestes, la durée maximale arrête une demande sans réponse', etat().delai_depasse && /20 min/.test(etat().erreur) && !etat().resultat);

  cas('gemini');
  const {etatGemini} = await import('../lib/ia.mjs');
  assert.ok((await etatGemini(true)).ok);
  lancerAnalyse(P, video, {moteur: 'gemini', moteurImpose: true, web: false});
  await attendre(() => minuteurs.some(m => m.minutes === 15 && m.relances > 0));
  minuterie(1).sonner();
  await fini();
  essai('Gemini fait progresser l’analyse et sa réponse avec marque UTF-8 est lisible', etat().resultat?.moteur === 'gemini' && appels().at(-1).args.includes('--sandbox'));

  cas('plan');
  lancerPlan(P, video, {moteur: 'claude', reseaux: ['tiktok'], web: false});
  await lance();
  minuterie(1).sonner();
  await attendre(() => etatPlan(P, video).etat === 'fini');
  essai('Le plan de partage complet est récupéré', etatPlan(P, video).plan.reseaux.tiktok.legende === 'Une promenade');

  const source={titre:'Source du quai',auteur:'A. Exemple',url:'https://example.org/quai',licence:'CC BY 4.0'};
  fs.writeFileSync(film.replace(/\.mp4$/,'.json'), JSON.stringify({revision:fichierLivre(P,video),duree:1260,edition_youtube:{longue:true,genre:'vlog',sources:[source]}}));
  cas('film');
  const debutPlan=await fetch(base+'/api/publication/plan',{method:'POST',headers:{'x-derush-jeton':jeton,'x-derush-fenetre':'essai','content-type':'application/json'},
    body:JSON.stringify({video,web:false})});
  assert.equal(debutPlan.status,200);
  await lance();
  minuterie(1).sonner();
  await attendre(()=>['fini','erreur'].includes(etatPlan(P,video).etat));
  const rendu=etatPlan(P,video).plan;
  essai('Le serveur propose YouTube seul à partir du film et du rapport, avec le web désactivé',rendu?.longue&&!rendu.web&&
    Object.keys(rendu.reseaux).join()==='youtube'&&rendu.reseaux.youtube.titre==='Les deux quais'&&!appels().at(-1).args.includes('WebSearch'));
  const y=rendu.reseaux.youtube;
  essai('Les trois chapitres, l’illustration, le titre alternatif et les mots du film suivent la livraison',y.chapitres.length===3&&
    y.legende.includes('18:40 Le quai')&&y.legende.includes(source.url)&&y.variantes[0].titre==='Promenade matinale'&&y.hashtags.join()==='#Train');

  cas('rush');
  P.d.medias = [{id: 'M1', type: 'video', nom: video, chemin: film, duree: 1260, etat: 'pret'}];
  fs.mkdirSync(P.dossierMedia('M1'), {recursive: true});
  fs.copyFileSync(path.join(D, 'planches', 'ensemble.jpg'), path.join(P.dossierMedia('M1'), 'planche.jpg'));
  await lancerAnalyseIA(P, ['M1'], {moteur: 'claude'});
  await lance();
  minuterie(1).sonner();
  await attendre(() => etatAnalyseIA(P).etat === 'fini');
  essai('Analyser un rush retrouve sa fiche complète', lireJson(path.join(P.dossierMedia('M1'), 'ia.json'))?.note === 4);
  cas('rush-disque');
  const sauver = P.sauver;
  P.sauver = () => { throw new Error('Disque plein (essai)'); };
  await lancerAnalyseIA(P, ['M1'], {moteur: 'claude'});
  await lance();
  minuterie(1).sonner();
  await attendre(() => etatAnalyseIA(P).etat !== 'en_cours');
  P.sauver = sauver;
  essai('Un refus de sauvegarde termine l’analyse et explique l’erreur', /Disque plein/.test(etatAnalyseIA(P).erreur));

  cas('remplace');
  await lancer({qualite: 'max'});
  await lance();
  fs.appendFileSync(film, 'changement');
  minuterie(1).sonner();
  await fini();
  essai('Une autre livraison sous le même nom ne reçoit ni la note ni les mesures', /changé/.test(etat().erreur) && !etat().resultat && !etat().precedent && !etat().mesures);
  noterQuotaAtteint('claude', {recharge: new Date(Date.now() + 3600000).toISOString()});
  assert.throws(() => lancerAnalyse(P, video, {moteur: 'claude', qualite: 'rapide', web: false}), /Forfait épuisé/);
  essai('Un forfait épuisé empêche aussi la relance rapide', !conseilEnCours());
  await attendre(() => !fs.readdirSync(D).some(n => n.startsWith('conseil-')));
  console.log(`\n${nombre} essais réussis sur ${nombre}.`);
} finally {
  Object.assign(globalThis, vrais);
  arreterAnalyse(P, video);
  arreterConseils();
  serveur?.close();
  await attendre(() => !conseilEnCours());
  fs.rmSync(T, {recursive: true, force: true, maxRetries: 6, retryDelay: 150});
}
