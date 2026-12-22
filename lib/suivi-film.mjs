// Le carnet du monteur peut contenir des décisions, des chemins et des notes.
// Seules les cases numérotées pour le conducteur en cours passent dans la fenêtre et par MCP.
import fs from 'node:fs';
import {fichierDeLIA} from './carnet.mjs';

export function casesFilm(cle,total){
  if(!/^[a-f0-9]{24}$/.test(cle)||!Number.isInteger(total)||total<1||total>80)return null;
  const entete='Dérush '+cle;
  return {entete,total,modele:[entete,...Array.from({length:total},(_,i)=>'- [ ] '+(i+1))].join('\n')};
}

export function lireCases(atelier,suivi,depuis=0){
  if(!atelier||!suivi)return null;
  try{
    const f=fichierDeLIA(atelier,'rendu/avancement.md',128*1024);
    if(!f||fs.statSync(f).mtimeMs<depuis)return null;
    const lignes=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
    if(lignes.shift()?.trim()!==suivi.entete)return null;
    const faites=[],numeros=new Set();
    let en_cours=null;
    for(const ligne of lignes){
      const m=/^- \[([ xX>])\] ([1-9]\d?)(?:\s|$)/.exec(ligne);
      if(!m)continue;
      const n=Number(m[2]);
      if(n>suivi.total||numeros.has(n))return null;
      numeros.add(n);
      if(m[1]==='>'){
        if(en_cours!==null)return null;
        en_cours=n;
      }else if(m[1]!==' ')faites.push(n);
    }
    // Une écriture interrompue ne doit pas faire croire à un changement de chapitre.
    if(numeros.size!==suivi.total||(!faites.length&&!en_cours))return null;
    return {total:suivi.total,montees:faites.sort((a,b)=>a-b),en_cours};
  }catch{return null;}
}

export function direCases(x,enTravail=true) {
  if(!x)return '';
  const n=x.montees.length;
  return 'Le monteur indique '+n+' partie'+(n>1?'s montées':' montée')+' sur '+x.total+'.'+
    (x.en_cours?(enTravail?' Il travaille sur la partie ':' Dernière partie en cours, la ')+x.en_cours+'.':'');
}
