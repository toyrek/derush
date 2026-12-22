// Une copie explicite du conducteur. Aucun rush, identifiant d’espace,
// chemin local ou numéro de révision n’est ajouté aux textes de l’auteur.
import fs from 'node:fs';
import path from 'node:path';
import {GENRES_LONGS,slug} from './commun.mjs';
import {REGARDS_JEU} from './feat.mjs';
import {ACTIONS_LONGUES} from './video-longue.mjs';
import {tempsFilm,listeCredits} from './credits-film.mjs';

const version='derush-conducteur-1';
export const limiteConducteur=5000000;

export function ouvrirConducteur(x){
  if(x?.format!==version||!x.script||!Array.isArray(x.script.parties))throw Error('Choisis le fichier Script.json d’un conducteur Dérush.');
  return x.script;
}

function texteDuConducteur(s){
  const lignes=[s.titre||'Conducteur de tournage',GENRES_LONGS[s.genre]+' · '+tempsFilm(s.duree_s)+' estimées'];
  const ligne=(nom,t)=>{if(t)lignes.push(nom+' · '+t);};
  ligne('Promesse',s.promesse);
  ligne('Public',s.public);
  ligne('Ton',s.ton);
  if(s.plateau&&s.genre==='feat'){
    lignes.push('',REGARDS_JEU[s.plateau.regard]);
    ligne('Invités',s.plateau.invites);
    ligne('Règles',s.plateau.regle);
  }
  for(const [i,p] of s.parties.entries()){
    lignes.push('',tempsFilm(p.debut)+' – '+tempsFilm(p.fin)+'     '+(i+1)+'. '+p.titre);
    ligne('À dire',p.voix);ligne('Image',p.image);ligne('Son',p.son);
    if(p.jeu){
      ligne('Indice',p.jeu.indice);ligne('Choix',p.jeu.choix);
      ligne('Verdict',p.jeu.verdict);ligne('Réaction',p.jeu.reaction);
    }
  }
  if(s.invitation||s.mots_cles)lignes.push('');
  ligne(ACTIONS_LONGUES[s.action],s.invitation);ligne('Mots recherchés',s.mots_cles);
  if(s.sources.length)lignes.push('','Sources du conducteur',...listeCredits(s.sources));
  return lignes.join('\n')+'\n';
}

// Toujours écrire dans un nouveau dossier créé ici. Les deux fichiers
// restent des documents de travail, distincts de la description publique.
export function exporterConducteur(P,script,minutage){
  const contenu=JSON.stringify({format:version,script},null,2);
  if(Buffer.byteLength(contenu)>limiteConducteur)throw Error('Réduis le conducteur à 5 Mo pour en faire une copie.');
  const texte=texteDuConducteur(minutage);
  const dossier=fs.mkdtempSync(path.join(fs.realpathSync(P.racine),'Script-'+(slug(script.titre,24)||'film')+'-'));
  const poses=[];
  try{
    for(const [nom,t] of [['Script.json',contenu],['Conducteur.txt',texte]]){
      const f=path.join(dossier,nom);
      fs.writeFileSync(f,t,{flag:'wx'});
      poses.push(f);
    }
    return {dossier:path.basename(dossier),chemin:path.join(P.racine,path.basename(dossier),'Script.json')};
  }catch(e){
    for(const f of poses)try{fs.unlinkSync(f);}catch{}
    try{fs.rmdirSync(dossier);}catch{}
    throw e;
  }
}
