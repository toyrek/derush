// On ouvre le son uniquement sur un clic de lecture. En quittant l’onglet,
// le calcul et la lecture s’arrêtent, y compris si le son n’est pas encore prêt.
export function ecoutePlateau(o){
  let contexte,travail,source,jeton=0,dernier=null;
  function arreter(){
    jeton++;
    travail?.terminate();travail=null;
    if(source){source.onended=null;source.stop();source.disconnect();source=null;}
  }
  function fermer(){
    arreter();
    dernier=null;
    contexte?.close().catch(()=>{});
    contexte=null;
  }
  function lire({indice=null,depart=0,debute,termine,erreur}){
    arreter();
    const id=jeton;
    const actif=()=>jeton===id&&o.actif();
    const partition=o.film();
    function echec(raison){
      if(!actif())return;
      arreter();erreur(raison);
    }
    function jouer(tampon){
      if(!actif())return;
      if(!tampon)return debute(null);
      if(depart>=tampon.duration)return termine();
      source=contexte.createBufferSource();
      source.buffer=tampon;source.connect(contexte.destination);
      source.onended=()=>{if(actif())termine();};
      const debut=contexte.currentTime;
      source.start(debut,depart);
      debute(()=>depart+Math.max(0,contexte.currentTime-debut));
    }
    const indisponible=()=>echec('Écoute indisponible. Le film permet de vérifier le son.');
    try{
      contexte??=new AudioContext();
      const pret=contexte.resume();
      const cle=JSON.stringify([indice,partition]);
      if(dernier?.cle===cle){
        const {tampon}=dernier;
        pret.then(()=>jouer(tampon)).catch(indisponible);
        return;
      }
      pret.catch(indisponible);
      const ouvrier=travail=new Worker('/plateau-ecoute.js',{type:'module'});
      ouvrier.onerror=indisponible;
      ouvrier.onmessage=({data})=>{
        if(!actif())return;
        ouvrier.terminate();travail=null;
        if(data.erreur)return echec(data.erreur);
        const t=data.piste;
        let tampon=null;
        if(t){
          tampon=contexte.createBuffer(2,t.length/2,48000);
          for(let c=0;c<2;c++){
            const piste=tampon.getChannelData(c);
            for(let i=0;i<piste.length;i++)piste[i]=t[i*2+c]/32768;
          }
        }
        dernier={cle,tampon};
        pret.then(()=>jouer(tampon)).catch(indisponible);
      };
      ouvrier.postMessage({indice,partition});
    }catch{indisponible();}
  }
  return {lire,arreter,fermer};
}
