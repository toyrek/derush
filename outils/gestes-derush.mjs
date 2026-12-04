// Commande autonome copiée dans le dossier du montage que Gemini peut lire.
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as attendre} from 'node:timers/promises';
const dossier = process.env.DERUSH_GESTES_DOSSIER, jeton = process.env.DERUSH_GESTES_JETON;
try {
  if (!dossier || !jeton) throw new Error('Cette commande se lance depuis une demande Dérush en cours.');
  const [nom, fichier] = process.argv.slice(2);
  const args = fichier ? JSON.parse(fs.readFileSync(fichier,'utf8')) : {};
  const id = randomBytes(12).toString('hex'), f = path.join(dossier,'demande-'+id+'.json'), r = path.join(dossier,'reponse-'+id+'.json');
  fs.writeFileSync(f+'.tmp',JSON.stringify({nom,arguments:args,jeton}),{flag:'wx'}); fs.renameSync(f+'.tmp',f);
  const limite = Date.now()+ 5 * 60000;
  while (!fs.existsSync(r)) { if (!fs.existsSync(dossier) || Date.now()>limite) throw new Error('Dérush ne répond plus à cette demande.'); await attendre(100); }
  const resultat = JSON.parse(fs.readFileSync(r,'utf8')); fs.unlinkSync(r); console.log(JSON.stringify(resultat));
  if (resultat.isError) process.exitCode = 1;
} catch (e) { console.error(e.message); process.exitCode = 1; }
