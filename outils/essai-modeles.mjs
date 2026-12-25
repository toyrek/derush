#!/usr/bin/env node
// Dérush — les essais du sélecteur d'IA en direct (lib/modeles-ia.mjs) : le catalogue de Codex (« codex debug models »),
// les familles de Gemini (« agy models »), Codex tenu à jour dans le dossier de Dérush, « Nouveau », le modèle choisi.
//   node outils/essai-modeles.mjs [dossier où créer le dossier d'essai]
// Une fausse commande codex, un faux npm et la fausse commande agy : jamais les vraies (dossier personnel et PATH d'essai).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
// aucune IA de cet ordinateur, même par une route du serveur : seules ces commandes, absentes, seraient essayées
// (AGENTS.md, « Les fausses commandes des essais ») ; ce banc nomme lui-même les autres
Object.assign(process.env, {DERUSH_CLAUDE: 'sans-claude-pendant-l-essai'});

if (process.argv.includes('--help') || process.argv.includes('-h')) { console.log('node outils/essai-modeles.mjs [dossier où créer le dossier d’essai]'); process.exit(0); }
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ? path.resolve(process.argv[2]) : os.tmpdir();
fs.mkdirSync(base, {recursive: true});
const tmp = fs.mkdtempSync(path.join(base, 'derush-essai-modeles-'));
const bin = path.join(tmp, 'bin');
fs.mkdirSync(bin, {recursive: true});
// une fausse commande codex : sa version, sa connexion, son catalogue (ECRIT dans codex-catalogue.json)
const catalogue = path.join(tmp, 'codex-catalogue.json');
// une fausse commande : un script Node lancé par son en-tête (« #! ») sur Mac et Linux ; sous Windows, où cet en-tête
// ne lance rien, le script (« .cjs ») et le « .cmd » qui le lance, comme ceux que npm écrit
const WIN = process.platform === 'win32';
const faux = (nom, corps) => {
  const f = path.join(bin, WIN ? `${nom}.cjs` : nom);
  fs.writeFileSync(f, `#!${process.execPath}\n${corps}`);
  fs.chmodSync(f, 0o755);
  if (!WIN) return f;
  const cmd = path.join(bin, `${nom}.cmd`);
  fs.writeFileSync(cmd, `@"${process.execPath}" "%~dp0${nom}.cjs" %*\r\n`);
  return cmd;
};
const codex = faux('codex', `const a = process.argv.slice(2).join(' ');
const fs = require('fs');
if (a === '--version') console.log('codex-cli ' + (process.env.FAUX_CODEX_VERSION || '9.9.0'));
else if (a === 'login status') console.log('Logged in using ChatGPT');
else if (a === 'debug models') process.stdout.write(fs.readFileSync(${JSON.stringify(catalogue)}, 'utf8'));
else { console.error('inconnu : ' + a); process.exit(2); }`);
const journalNpm = path.join(tmp, 'npm.log');
const npmFaux = faux('npm', `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(journalNpm)}, process.argv.slice(2).join(' ') + '\\n');
if (process.argv[2] === 'view') console.log(process.env.FAUX_NPM_VERSION || '9.9.0');
// FAUX_NPM_AJOUTE : le Codex installé connaît un modèle de plus (son catalogue le montre ensuite)
if (process.argv[2] === 'install' && process.env.FAUX_NPM_AJOUTE) { const c = JSON.parse(fs.readFileSync(${JSON.stringify(catalogue)}, 'utf8')); c.models.unshift(JSON.parse(process.env.FAUX_NPM_AJOUTE)); fs.writeFileSync(${JSON.stringify(catalogue)}, JSON.stringify(c)); }`);
const ecrireCatalogue = (modeles) => fs.writeFileSync(catalogue, JSON.stringify({models: modeles}));
ecrireCatalogue([
  {slug: 'gpt-6-astra', display_name: 'GPT-6-Astra', description: 'Previous generation model.', visibility: 'list', priority: 3, service_tiers: [{id: 'priority', name: 'Fast', description: '2x speed, increased usage'}]},
  {slug: 'codex-auto-review', display_name: 'Codex Auto Review', visibility: 'hide', priority: 9},
  {slug: 'gpt-6-luna', display_name: 'GPT-6-Luna', description: 'Fast and affordable.', visibility: 'list', priority: 5},
]);
fs.writeFileSync(journalNpm, '');
// un dossier personnel et un PATH d'essai (HOME sur Mac et Linux, USERPROFILE sous Windows, où les outils du système
// restent joignables) : avec les commandes nommées ici, jamais un vrai codex, un vrai npm ou un vrai agy
const maison = path.join(tmp, 'maison');
fs.mkdirSync(maison, {recursive: true});
Object.assign(process.env, {DERUSH_SUPPORT: path.join(tmp, 'support'), HOME: maison, USERPROFILE: maison,
  PATH: [bin, ...(WIN ? [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32')] : ['/usr/bin', '/bin'])].join(path.delimiter), DERUSH_CODEX: codex, DERUSH_NPM: npmFaux,
  DERUSH_AGY: path.join(D, 'outils', 'faux-agy.mjs'), AGY_FAUX_MODELES: 'perso2026'});
fs.mkdirSync(process.env.DERUSH_SUPPORT, {recursive: true});
const imp = (f) => import(pathToFileURL(path.join(D, 'lib', f)).href);
const MI = await imp('modeles-ia.mjs');
const IA = await imp('ia.mjs');
const {changerReglages, lireReglages} = await imp('reglages.mjs');

let ok = 0;
let ko = 0;
const essai = (nom, cond, detail = '') => { if (cond) { ok++; console.log(`  ✓ ${nom}`); } else { ko++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); } };

console.log('Lire les catalogues');
const lu = MI.lireCatalogueCodex(fs.readFileSync(catalogue, 'utf8'));
essai('Codex : seulement les modèles visibles, dans l’ordre de Codex', JSON.stringify(lu.map((m) => m.id)) === '["gpt-6-astra","gpt-6-luna"]' && lu[0].nom === 'GPT-6-Astra', JSON.stringify(lu));
essai('un catalogue illisible ne casse rien', MI.lireCatalogueCodex('pas du json').length === 0);
essai('les vitesses de chaque modèle (Fast, Ultrafast…) sont lues', lu[0].vitesses?.[0]?.id === 'priority' && lu[0].vitesses[0].nom === 'Fast' && lu[1].vitesses.length === 0, JSON.stringify(lu));
// le mode persistant (GPT-6.3 Astra) : « persistent » n'est jamais une réflexion comme les autres
const avecPersistant = MI.lireCatalogueCodex(JSON.stringify({models: [
  {slug: 'gpt-6.3-astra', visibility: 'list', priority: 1, supported_reasoning_levels: [{effort: 'low'}, {effort: 'ultra'}, {effort: 'persistent'}]},
  {slug: 'gpt-6.2-astra', visibility: 'list', priority: 2, supported_reasoning_levels: [{effort: 'low'}, {effort: 'ultra'}]}]}));
essai('un modèle qui annonce « persistent » est marqué « persistant », sans que ce soit une de ses réflexions', avecPersistant[0].persistant === true && JSON.stringify(avecPersistant[0].efforts) === '["low","ultra"]' && !('persistant' in avecPersistant[1]) && !('persistant' in lu[0]), JSON.stringify(avecPersistant));
essai('sa durée : des minutes entières, d’un quart d’heure à quatre heures, rien d’autre', MI.minutesPersistant(30) === 30 && MI.minutesPersistant('120') === 120 && MI.minutesPersistant(15) === 15 && MI.minutesPersistant(240) === 240
  && [14, 14.99, 60.5, 240.01, 241, 0, -30, null, undefined, true, '', 'une heure', '1e2', NaN, Infinity, {}, [60]].every((x) => MI.minutesPersistant(x) === null) && JSON.stringify(MI.PERSISTANT.choix) === '[15,30,60,120,240]');
const limite = new Date(2026, 11, 11, 22, 7, 0);
essai('la limite est dite au modèle à l’heure de l’ordinateur, et la consigne lui dit de regarder, d’écouter et de recommencer', MI.lignePersistant({minutes: 60, jusqu_a: limite.toISOString()}) === "(Mode persistant : tu as 60 minutes au plus, jusqu'à 22 h 07 à l'horloge de cet ordinateur. C'est ma limite de temps : ta meilleure version finie doit être livrée avant. La commande « date » te donne l'heure.)"
  && /derush-controle/.test(MI.consignePersistant()) && /derush-ecouter/.test(MI.consignePersistant()) && /un maximum, pas un but/.test(MI.consignePersistant()) && IA.reglageIA('codex', 'max', 'gpt-6.3-astra', 'persistent').effort === 'high', MI.lignePersistant({minutes: 60, jusqu_a: limite.toISOString()}));
const fam = MI.famillesGemini(['gemini-3.8-flash-low', 'gemini-4-argon-high', 'gemini-4-hydrogen-high', 'gemini-4-hydrogen-xhigh', 'gemini-pro-orchestrator-g1-pro', 'claude-opus-5-5-high']);
essai('Gemini : une ligne par famille, la plus forte d’abord, sans l’orchestrateur ni les autres marques', JSON.stringify(fam.map((m) => m.id)) === '["gemini-4-hydrogen","gemini-4-argon","gemini-3.8-flash"]' && fam[0].nom === 'Gemini 4 Hydrogen', JSON.stringify(fam));
const disponibles = ['gemini-4-hydrogen-low', 'gemini-4-hydrogen-medium', 'gemini-4-hydrogen-high', 'gemini-4-hydrogen-xhigh', 'gemini-3.8-flash-medium'];
essai('une famille choisie : sa réflexion suit le niveau (Rapide, Soigné, Maximum)', IA.reglageIA('gemini', 'rapide', 'gemini-4-hydrogen', null, disponibles).modele === 'gemini-4-hydrogen-medium' && IA.reglageIA('gemini', 'soigne', 'gemini-4-hydrogen', null, disponibles).modele === 'gemini-4-hydrogen-high' && IA.reglageIA('gemini', 'max', 'gemini-4-hydrogen', null, disponibles).modele === 'gemini-4-hydrogen-xhigh');

console.log('Le catalogue en direct');
let c = await MI.rafraichirCatalogue();
const cat = MI.catalogueIA({rafraichir: false});
essai('Codex et Gemini lus par leurs commandes, Claude par la liste de Dérush', cat.codex.map((m) => m.nom).join(',') === 'GPT-6-Astra,GPT-6-Luna' && cat.gemini[0]?.id === 'gemini-4-hydrogen' && cat.claude.some((m) => m.id === 'claude-opus-5-6'), JSON.stringify(cat).slice(0, 300));
essai('la toute première fois, rien n’est « Nouveau »', [...cat.codex, ...cat.gemini].every((m) => !m.nouveau));
essai('Codex à jour : rien n’est installé', !fs.readFileSync(journalNpm, 'utf8').includes('install'));
// OpenAI sort un modèle : il apparaît, marqué « Nouveau »
ecrireCatalogue([{slug: 'gpt-6-2-sol', display_name: 'GPT-6.2-Sol', description: 'The new model.', visibility: 'list', priority: 1}, ...JSON.parse(fs.readFileSync(catalogue, 'utf8')).models]);
c = await MI.rafraichirCatalogue();
const cat2 = MI.catalogueIA({rafraichir: false});
essai('un nouveau modèle de ChatGPT apparaît en tête, marqué « Nouveau »', cat2.codex[0]?.id === 'gpt-6-2-sol' && cat2.codex[0].nouveau && !cat2.codex.find((m) => m.id === 'gpt-6-astra').nouveau, JSON.stringify(cat2.codex));
// une version plus récente de Codex sur npm : Dérush met à jour le sien (dans son dossier), une fois toutes les 6 heures au plus
process.env.FAUX_NPM_VERSION = '9.9.9';
changerReglages({}); // rien
const brut = JSON.parse(fs.readFileSync(path.join(process.env.DERUSH_SUPPORT, 'modeles-ia.json'), 'utf8'));
fs.writeFileSync(path.join(process.env.DERUSH_SUPPORT, 'modeles-ia.json'), JSON.stringify({...brut, codex_verifie: new Date(Date.now() - 7 * 3600e3).toISOString()}));
await MI.rafraichirCatalogue();
const npm = fs.readFileSync(journalNpm, 'utf8');
essai('un Codex plus récent sur npm : celui de Dérush est mis à jour, dans son dossier', /install .*@openai\/codex@latest/.test(npm), npm);
const n1 = npm.split('\n').filter((l) => l.startsWith('view')).length;
await MI.rafraichirCatalogue();
essai('… et npm n’est pas réinterrogé avant 6 heures', fs.readFileSync(journalNpm, 'utf8').split('\n').filter((l) => l.startsWith('view')).length === n1);

console.log('Le modèle choisi');
changerReglages({ia_modeles: {codex: 'gpt-6-2-sol', gemini: 'gemini-4-hydrogen'}, ia_modele: 'claude-fable-5-2'});
essai('le choix de chaque IA est gardé s’il est au catalogue', MI.modeleChoisi('codex', lireReglages()) === 'gpt-6-2-sol' && MI.modeleChoisi('gemini', lireReglages()) === 'gemini-4-hydrogen' && MI.modeleChoisi('claude', lireReglages()) === 'claude-fable-5-2');
changerReglages({ia_modeles: {codex: 'gpt-disparu'}});
essai('Claude : Opus 5.6 par défaut, Sonnet 5.6 au niveau Rapide ; un choix fait avant (Opus 5.5) est gardé', IA.reglageIA('claude', 'max').modele === 'claude-opus-5-6' && IA.reglageIA('claude', 'soigne').modele === 'claude-opus-5-6' && IA.reglageIA('claude', 'rapide').modele === 'claude-sonnet-5-6'
  && IA.reglageIA('claude', 'max', 'claude-opus-5-5').modele === 'claude-opus-5-5' && MI.modeleChoisi('claude', {ia_modele: 'claude-opus-5-5'}) === 'claude-opus-5-5' && IA.reglageIA('claude', 'max', 'constructor').modele === 'claude-opus-5-6');
essai('un Claude Code trop ancien pour les 5.6 lance les 5.5 ; à jour, ou de version inconnue, le modèle demandé', IA.modeleClaudeServi('claude-opus-5-6', '2.1.353') === 'claude-opus-5-5' && IA.modeleClaudeServi('claude-sonnet-5-6', '2.0.999') === 'claude-sonnet-5-5'
  && IA.modeleClaudeServi('claude-opus-5-6', '2.1.354') === 'claude-opus-5-6' && IA.modeleClaudeServi('claude-sonnet-5-6', '2.2.0') === 'claude-sonnet-5-6' && IA.modeleClaudeServi('claude-opus-5-6', null) === 'claude-opus-5-6'
  && IA.modeleClaudeServi('claude-fable-5-2', '1.0.0') === 'claude-fable-5-2' && IA.modeleClaudeServi(null, '1.0.0') === null);
essai('un modèle retiré du catalogue : retour à Auto', MI.modeleChoisi('codex', lireReglages()) === null);
essai('Codex reçoit le modèle choisi (son identifiant)', IA.reglageIA('codex', 'soigne', 'gpt-6-2-sol').modele === 'gpt-6-2-sol');

console.log('La vitesse de Codex');
changerReglages({ia_vitesses: {codex: 'priority'}});
essai('« Rapide » choisi : gardé pour un modèle qui le propose', MI.vitesseChoisie('codex', lireReglages(), 'gpt-6-astra') === 'priority');
essai('… et oublié pour un modèle qui ne le propose pas (ni pour Auto quand le modèle par défaut ne l’a pas)', MI.vitesseChoisie('codex', lireReglages(), 'gpt-6-luna') === null && MI.vitesseChoisie('codex', lireReglages(), null) === null && MI.vitesseChoisie('claude', lireReglages(), null) === null);
const args = IA.argsCodex({reglage: {effort: 'high', modele: 'gpt-6-astra', vitesse: 'priority'}, aCouper: []});
essai('Codex est lancé avec sa vitesse (service_tier)', args.includes('service_tier="priority"') && !IA.argsCodex({reglage: {effort: 'high'}, aCouper: []}).some((a) => /service_tier/.test(a)), JSON.stringify(args));

console.log('La toute première vérification, avec une mise à jour de Codex');
fs.rmSync(path.join(process.env.DERUSH_SUPPORT, 'modeles-ia.json'));
process.env.FAUX_NPM_AJOUTE = JSON.stringify({slug: 'gpt-6-3-terra', display_name: 'GPT-6.3 Terra', description: 'Plus récent.', visibility: 'list', priority: 0});
await MI.rafraichirCatalogue();
const cat3 = MI.catalogueIA({rafraichir: false});
essai('ce que la mise à jour de Codex apporte est « Nouveau » dès la première fois, le reste non', cat3.codex[0]?.id === 'gpt-6-3-terra' && cat3.codex[0].nouveau && cat3.codex.slice(1).every((m) => !m.nouveau) && cat3.gemini.every((m) => !m.nouveau), JSON.stringify(cat3.codex.map((m) => [m.id, m.nouveau])));

console.log('Deux comptes de test avec des listes différentes');
const comptes = await imp('comptes.mjs');
const autre = comptes.ajouterCompte('codex', 'Test');
comptes.choisirCompte('codex', autre.id);
essai('un autre compte ne récupère pas les modèles du principal', MI.catalogueIA({rafraichir: false}).codex.length === 0);
const reglage = {ia_modeles: {codex: 'mon-choix'}, ia_vitesses: {codex: 'priority'}};
const direct = [{id: 'premier'}, {id: 'mon-choix', vitesses: [{id:'priority'}]}];
essai('un choix manuel disponible dans la liste du compte passe devant Auto dès la première demande',
  MI.modeleChoisi('codex', reglage, direct) === 'mon-choix' && MI.vitesseChoisie('codex', reglage, 'mon-choix', direct) === 'priority'
  && MI.modeleChoisi('codex', reglage, direct.slice(0, 1)) === null);
delete process.env.FAUX_NPM_AJOUTE;
ecrireCatalogue([{slug: 'autre-modele', visibility: 'list', input_modalities: ['text', 'image']}]);
await MI.rafraichirCatalogue();
const autres = MI.catalogueIA({rafraichir: false}).codex;
essai('la vérification retrouve le nouveau catalogue sans inventer d’entrée audio', autres.length === 1 && autres[0].id === 'autre-modele' && !autres[0].entrees.includes('audio'), autres);
const enVol = MI.rafraichirCatalogue();
comptes.choisirCompte('codex', 'principal');
await enVol;
essai('un retour pendant la vérification écarte aussi le résultat tardif', !MI.catalogueIA({rafraichir: false}).codex.length);

console.log(`\n${ok} essais réussis sur ${ok + ko}`);
if (!ko) fs.rmSync(tmp, {recursive: true, force: true}); else console.log(`Dossier d’essai gardé : ${tmp}`);
process.exit(ko ? 1 : 0);
