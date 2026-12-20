// Le fichier WAV et le viseur utilisent le même mix stéréo.
import {melangerSon,extraitSon} from '../modeles/toiles/plateau/son.js';

const hz=48000;
function enTete(n){
  const b=Buffer.alloc(44+4*n);
  b.write('RIFF');b.writeUInt32LE(36+4*n,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);
  b.writeUInt32LE(hz,24);b.writeUInt32LE(4*hz,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);
  b.write('data',36);b.writeUInt32LE(4*n,40);
  return b;
}

export function composerSon(p,options){
  const piste=options?.indice!=null?extraitSon(p,options.indice,options.images):melangerSon(p,options);
  if(!piste)return null;
  const b=enTete(piste.length/2);
  for(let i=0;i<piste.length;i++)b.writeInt16LE(piste[i],44+2*i);
  return b;
}
