// Le mix se calcule dans la fenêtre, à part du dessin. On garde le début
// du film pour entendre les fins de notes qui traversent la coupe.
import {partitionPropre} from '/viseur-plateau/partition.js';
import {melangerSon,extraitSon} from '/viseur-plateau/son.js';

self.onmessage=({data})=>{
  try{
    const p=partitionPropre(data.partition);
    const piste=data.indice==null?melangerSon(p):extraitSon(p,data.indice);
    if(!piste)return self.postMessage({});
    self.postMessage({piste},[piste.buffer]);
  }catch(e){self.postMessage({erreur:e.message});}
};
