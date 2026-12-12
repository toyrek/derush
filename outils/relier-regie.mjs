// Liaison au compte du propriétaire. La saisie secrète n'est pas affichée, même en cas d'erreur.
import {contacter,installerPasserelle} from '../lib/passerelle-mcp.mjs';
if (!process.stdin.isTTY) throw new Error('Ouvre cette commande dans un terminal privé.');
const entree=process.stdin;
entree.setRawMode(true);
entree.setEncoding('utf8');
console.log('Coordonnées de l’application privée (saisie masquée)');
let ligne='';
try {
  for await (const bloc of entree) {
    if (bloc.includes('\x03') || ligne.length+bloc.length>4000) throw new Error();
    ligne+=bloc;
    if (/[\r\n]/.test(ligne)) break;
  }
  entree.setRawMode(false);
  const c=JSON.parse(ligne.trim());
  const r=await contacter(c,'verifier');
  if (r?.service!=='derush' || r?.version!==1) throw new Error();
  installerPasserelle(c);
  console.log('Connexion privée vérifiée et enregistrée sur ce compte de l’ordinateur.');
} catch {
  console.error('Connexion impossible. Vérifie le site privé et ses autorisations.');
  process.exitCode=1;
} finally { entree.setRawMode(false);entree.pause(); }
