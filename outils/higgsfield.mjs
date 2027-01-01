// Installation à la demande dans les moteurs de Dérush. Le bac d’essai reste indépendant.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {commandeNode, trouver, programmeHiggsfield, dossierSupport, pathAvec} from '../lib/plateforme.mjs';
import {lancer, portLibreIci, lireJson} from '../lib/outils.mjs';
const depot=fileURLToPath(new URL('../',import.meta.url));
const support=path.resolve(dossierSupport());
const moteur=path.resolve(process.env.DERUSH_HIGGSFIELD_MOTEUR || path.join(support,'moteurs','higgsfield'));
const modele=path.join(depot,'modeles','higgsfield');
const env=pathAvec([path.dirname(process.execPath)]);
for(const k of Object.keys(env)) if (/^HF_|HIGGSFIELD|TOKEN|PASSWORD|SECRET|API_KEY|PRIVATE_KEY|AUTHORIZATION|NODE_OPTIONS/i.test(k)) delete env[k];
const action=process.argv[2]??'ouvrir';
const npm=()=>trouver(commandeNode('npm'))??commandeNode('npm');
async function installer() {
  fs.mkdirSync(moteur,{recursive:true,mode:0o700});
  const relatif=path.relative(fs.realpathSync(depot),fs.realpathSync(moteur));
  if (!fs.lstatSync(moteur).isDirectory() || !(relatif.startsWith('..'+path.sep) || path.isAbsolute(relatif))) {
    throw new Error('Choisis un dossier de moteurs hors du dépôt.');
  }
  const manifeste=path.join(moteur,'package.json');
  if (fs.existsSync(manifeste) ? lireJson(manifeste)?.name!=='derush-higgsfield' :
      fs.readdirSync(moteur).some(n=>!['.env.local','plans','travaux','cli'].includes(n))) throw new Error('Ce dossier contient déjà un autre moteur.');
  const verrou=path.join(moteur,'installation.lock');
  fs.writeFileSync(verrou,String(process.pid),{flag:'wx',mode:0o600});
  let essai;
  try {
    essai=fs.mkdtempSync(path.join(moteur,'.installation-'));
    const options={cwd:essai,env,dureeMax:240000};
    if (action!=='installer-compte') {
      const fichiers=['.gitignore','package.json','package-lock.json','tsconfig.json','api.ts','api.test.ts','index.ts','modeles.ts','passerelle.ts'];
      for (const n of fichiers) fs.copyFileSync(path.join(modele,n),path.join(essai,n),fs.constants.COPYFILE_EXCL);
      await lancer(npm(),['ci','--ignore-scripts','--no-fund','--no-audit'],options);
      await lancer(npm(),['run','build'],options);
      await lancer(process.execPath,['--test','dist/api.test.js'],options);
      // Seul le code validé est déplacé. Une erreur de compilation laisse la version utilisée intacte.
      const local=path.join(moteur,'.env.local');
      if (!fs.existsSync(local)) fs.writeFileSync(local,'HF_CREDENTIALS=\n',{flag:'wx',mode:0o600});
      if (!fs.lstatSync(local).isFile() || fs.lstatSync(local).nlink!==1) throw new Error('Configuration locale invalide.');
      const ancien=path.join(essai,'precedent');
      fs.mkdirSync(ancien);
      const poses=[],gardes=[];
      try {
        for (const n of [...fichiers,'node_modules','dist']) {
          const cible=path.join(moteur,n);
          const s=fs.lstatSync(cible,{throwIfNoEntry:false});
          if (s) {
            if (fichiers.includes(n)?(!s.isFile() || s.nlink!==1):!s.isDirectory()) throw new Error('Dossier du moteur non valide.');
            fs.renameSync(cible,path.join(ancien,n)); gardes.push(n);
          }
          fs.renameSync(path.join(essai,n),cible); poses.push(n);
        }
      } catch(e) {
        const aRetablir=essai;
        essai=null; // si une restauration échoue, garder les fichiers précédents
        for (const n of poses.reverse()) fs.renameSync(path.join(moteur,n),path.join(aRetablir,n));
        for (const n of gardes.reverse()) fs.renameSync(path.join(ancien,n),path.join(moteur,n));
        essai=aRetablir;
        throw e;
      }
      console.log('Moteur API compilé et vérifié. Configuration locale dans '+local);
    }
    if ((action==='installer-compte' || process.argv.includes('--cli')) && !programmeHiggsfield(moteur)) {
      const cli=path.join(essai,'cli');
      fs.mkdirSync(cli);
      await lancer(npm(),['install','--prefix',cli,'--no-fund','--no-audit','@higgsfield/cli@1.2.5'],options);
      if (!programmeHiggsfield(essai)) throw new Error('Binaire Higgsfield absent.');
      fs.renameSync(cli,path.join(moteur,'cli'));
    }
    console.log('CLI '+(programmeHiggsfield(moteur)?'disponible.':'facultatif non installé.'));
  } finally {
    fs.unlinkSync(verrou);
    if (essai && path.dirname(essai)===moteur && fs.lstatSync(essai).isDirectory()) fs.rmSync(essai,{recursive:true,force:true,maxRetries:3});
  }
}
async function ouvrir() {
  const profil=path.join(support,'essais','higgsfield');
  Object.assign(env,{DERUSH_HIGGSFIELD:'1',DERUSH_HIGGSFIELD_MOTEUR:moteur,DERUSH_SUPPORT:profil,
    DERUSH_BIBLIOTHEQUE:path.join(profil,'projets'),DERUSH_DRIVE:path.join(profil,'drive'),
    DERUSH_SANS_MAJ:'1',DERUSH_SANS_NAVIGATEUR:'0'});
  for(const f of [profil,env.DERUSH_BIBLIOTHEQUE]) fs.mkdirSync(f,{recursive:true});
  const reglages=path.join(profil,'reglages.json');
  if (!fs.existsSync(reglages)) fs.writeFileSync(reglages,JSON.stringify({tuto_vu:true,accueil_vu:true,porte_fermee:true}),{flag:'wx'});
  const args=[path.join(depot,'derush.mjs'),'--app','--port',String(await portLibreIci())];
  const p=spawn(process.execPath,args,{env,cwd:depot,stdio:'ignore',windowsHide:true,detached:true});
  p.unref();
}
try {
  if (['installer','installer-compte'].includes(action)) await installer();
  else if (!fs.existsSync(path.join(moteur,'dist','index.js'))) throw new Error('Installe le moteur avec npm run higgsfield:installer.');
  else if (action==='ouvrir') await ouvrir();
  else if (['exemple','devis','tests'].includes(action)) {
    const args=action==='tests'?['--test','dist/api.test.js']:['dist/index.js',...(action==='devis'?['--devis']:[])];
    const p=spawn(process.execPath,args,{env,cwd:moteur,stdio:'inherit',windowsHide:true});
    p.on('error',()=>{process.exitCode=1;});
    p.once('exit',code=>{process.exitCode=code??1;});
  } else throw new Error('Choisis installer, ouvrir, devis, exemple ou tests.');
} catch(e) {
  console.error(action.startsWith('installer')?'Installation interrompue. Vérifie npm et le dossier des moteurs.':e.message);
  process.exitCode=1;
}
