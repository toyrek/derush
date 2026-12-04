// Le relais permanent peut tourner sur un autre ordinateur, derrière un serveur HTTPS.
import path from 'node:path';
import {creerCollecteVoix} from '../lib/studio-voix-web.mjs';
const dossier=process.env.DERUSH_VOIX_DONNEES, cle=process.env.DERUSH_VOIX_RELAIS_CLE;
if(!dossier||!cle)throw new Error('Renseigne DERUSH_VOIX_DONNEES et DERUSH_VOIX_RELAIS_CLE dans l’environnement de l’hébergeur.');
const port=Number(process.env.PORT??8041);
const serveur=creerCollecteVoix({dossier:path.resolve(dossier),cle});
serveur.listen(port,process.env.DERUSH_VOIX_ECOUTE||'127.0.0.1',()=>console.log('Collecte de voix prête sur le port '+serveur.address().port+'.'));
