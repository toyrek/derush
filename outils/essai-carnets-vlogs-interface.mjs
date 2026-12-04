// Parcours du carnet dans le vrai navigateur. L’option --interface du banc des vlogs appelle ce module.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {setTimeout as dormir} from 'node:timers/promises';
import {navigateurApp} from '../lib/plateforme.mjs';
import {demarrerServeur} from '../lib/serveur.mjs';
import {creerTelephone,sourceDerush} from '../lib/telephone.mjs';
import {creerTelephoneDistant} from '../lib/telephone-distance.mjs';
import {FileDAttente} from '../lib/outils.mjs';
import {Projet} from '../lib/projet.mjs';

async function patienter(lire,delai=20000){
  const fin=Date.now()+delai;
  while(Date.now()<fin){const valeur=await lire();if(valeur)return valeur;await dormir(125);}
  throw Error('Écran ou état attendu introuvable.');
}
async function navigateur(d){
  const programme=process.env.DERUSH_CHROME||navigateurApp();
  assert.ok(programme,'Un navigateur Chromium est nécessaire.');
  const libre=net.createServer();
  await new Promise(ok=>libre.listen(0,'127.0.0.1',ok));const port=libre.address().port;await new Promise(ok=>libre.close(ok));
  const chrome=spawn(programme,['--headless=new','--no-first-run','--no-default-browser-check',...(process.env.DERUSH_ESSAI_PUSH_REEL==='1'?[]:['--disable-background-networking']),
    '--window-size=1280,920','--user-data-dir='+path.join(d,'chrome-essai'),'--remote-debugging-port='+port,'about:blank'],{stdio:'ignore',windowsHide:true});
  let ws;
  try {
    const cible=await patienter(async()=>{try{return (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');}catch{return null;}});
    ws=new WebSocket(cible.webSocketDebuggerUrl);
    await new Promise((ok,ko)=>{ws.onopen=ok;ws.onerror=ko;});
    const enCours=new Map(),services=new Map();let n=0;
    ws.onmessage=e=>{
      const r=JSON.parse(e.data);
      if(r.method==='ServiceWorker.workerRegistrationUpdated')for(const s of r.params.registrations)services.set(s.scopeURL,s.registrationId);
      if(enCours.has(r.id)){const f=enCours.get(r.id);enCours.delete(r.id);f(r);}
    };
    const cdp=(method,params={})=>new Promise((ok,ko)=>{const id=++n;enCours.set(id,r=>r.error?ko(Error(r.error.message)):ok(r.result));ws.send(JSON.stringify({id,method,params}));});
    async function js(expression){
      const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result.value;
    }
    const voir=async selecteur=>{
      const sel=JSON.stringify(selecteur);
      try{await patienter(()=>js('!!document.querySelector('+sel+')?.getClientRects().length'));}catch{throw Error('Élément invisible : '+selecteur);}
    };
    const cliquer=async selecteur=>{await voir(selecteur);await js('document.querySelector('+JSON.stringify(selecteur)+').click()');};
    const fermer=async()=>{
      const sorti=new Promise(ok=>chrome.once('exit',ok));
      void cdp('Browser.close').catch(()=>{});await Promise.race([sorti,dormir(2500)]);
      ws.close();
      if(chrome.exitCode===null&&chrome.signalCode===null){chrome.kill();await Promise.race([sorti,dormir(1500)]);}
    };
    return {cdp,js,voir,cliquer,fermer,services};
  }catch(e){ws?.close();chrome.kill();throw e;}
}
export async function essayerEcransVlogs({d,carnet,id,rev,score=82,noteOrdinaire=false}){
  process.env.DERUSH_SANS_MAJ='1';
  const ctx={P:null,file:new FileDAttente(),app:false,natif:false,carnetsVlogs:{...carnet,demarrer(){},fermer(){}},
    ouvrir(chemin){return ctx.P=new Projet(chemin);},fermer(){ctx.P=null;}};
  const {serveur}=await demarrerServeur(ctx,{port:0});
  let telephone,nav;
  try {
    const basePC='http://127.0.0.1:'+serveur.address().port;
    nav=await navigateur(d);
    const {cdp,js,voir,cliquer}=nav;
    await cdp('Page.navigate',{url:basePC+'/'});
    await cliquer('[data-b=livraisons]');await voir('.pub-atelier video');
    await patienter(()=>js("document.querySelector('.pub-atelier video')?.videoWidth>0"));
    await cliquer('.pub-atelier [data-pa=fermer]');await cliquer('#b-biblio');
    await cliquer('[data-b=vlogs]');
    await cliquer('[data-vg=nouveau]');
    await voir('[data-nouveau] [name=source]');await cliquer('[data-vg=liste]');
    await cliquer('[data-carnet="'+id+'"]');
    await voir('[data-jour]');await cliquer('.vg-page details summary');
    assert.equal(await js("document.querySelectorAll('.vg-chronologie li').length"),2);
    await cliquer('[data-onglet=videos]');await cliquer('[data-vg=film]');
    await voir('.vg-score');await voir('[data-vg=copier]');
    assert.equal(await js("document.querySelector('.vg-score strong').textContent"),score+'/100');
    await patienter(()=>js("document.querySelector('.vg-film').videoWidth===720"));
    console.log('PC : bibliothèque, formulaire, journal, vidéo, note et timeline vérifiés dans Chrome.');

    const source=sourceDerush(ctx);
    const publicVoulu=process.env.DERUSH_ESSAI_RELAIS_PUBLIC==='1';
    const pushReel=publicVoulu && process.env.DERUSH_ESSAI_PUSH_REEL==='1';
    let livraison;
    if(pushReel){const ecouter=source.vlogs.ecouter;source.vlogs.ecouter=fn=>{livraison=fn;return ecouter(fn);};}
    let adresse,invitation,repondre,etat;
    if(publicVoulu){
      telephone=creerTelephoneDistant({source,eveil(){}});
      await telephone.agir('allumer',{ecrire:true});
      etat=telephone.etat;
      invitation=await patienter(()=>{const e=etat();if(e.erreur)throw Error(e.erreur);return e.jumelage?.lien;},160000);
      repondre=demande=>telephone.agir('repondre',{demande,accepter:true});
    }else{
      telephone=creerTelephone({source,fichier:null,hote:'127.0.0.1',port:0,eveil(){},origineDistante:()=>adresse});
      telephone.regler({ecrire:true});await telephone.allumer();adresse='http://127.0.0.1:'+telephone.port;
      await telephone.ouvrirJumelage();etat=telephone.etat;invitation=etat().jumelage.lien;
      repondre=demande=>telephone.repondre(demande,true);
    }
    await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    if(publicVoulu)await cdp('ServiceWorker.enable');
    await cdp('Page.navigate',{url:invitation});
    const demande=await patienter(()=>etat().demandes[0]);await repondre(demande.id);
    await cliquer('#m-carnets');
    if(pushReel){
      await cdp('Browser.grantPermissions',{origin:new URL(invitation).origin,permissions:['notifications']});
      await voir('[data-vg=alerte]');
      const position=await js("(()=>{const b=document.querySelector('[data-vg=alerte]');b.scrollIntoView();const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
      for(const type of ['mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,...position,button:'left',clickCount:1});
      try{await patienter(()=>js("document.querySelector('[data-vg=alerte]')?.textContent.includes('Désactiver')"),40000);}
      catch{throw Error('Inscription push du navigateur de test : '+await js("document.querySelector('.vg-message')?.textContent||'aucune réponse du service de notification'"));}
    }
    await cliquer('[data-carnet="'+id+'"]');
    await cliquer('[data-onglet=idees]');await cliquer('.vg-cadence summary');await voir('[data-cadence]');
    await cliquer('[data-onglet=videos]');await cliquer('[data-vg=film]');
    await voir('.vg-score');await voir('.vg-validation a[download]');
    assert.equal(await js("document.querySelector('[data-vg=copier]')===null"),true);
    assert.ok(await js("Array.from(document.querySelectorAll('dialog[open]')).every(d=>{const r=d.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1 && d.querySelector('main').scrollWidth<=d.clientWidth+1})"));
    const lecture=await js("(async()=>{const r=await fetch(document.querySelector('.vg-film').src,{headers:{Range:'bytes=0-63'}});return [r.status,(await r.arrayBuffer()).byteLength]})()");
    assert.deepEqual(lecture,[206,64]);
    await patienter(()=>js("document.querySelector('.vg-film').videoWidth===720"));
    if(publicVoulu){
      const origin=new URL(invitation).origin;
      const registrationId=await patienter(()=>nav.services.get(origin+'/'));
      await cdp('Browser.grantPermissions',{origin,permissions:['notifications']});
      let limite;
      if(pushReel){
        await cdp('Page.navigate',{url:'about:blank'});await patienter(()=>js("location.href==='about:blank'"));
        livraison();await dormir(14000);limite=Date.now();
        await cdp('Page.navigate',{url:origin+'/'});await voir('#m-carnets');
      }else await cdp('ServiceWorker.deliverPushMessage',{origin,registrationId,data:'{"vlog":true}'});
      const lectureAlerte="(async()=>{const r=await navigator.serviceWorker.ready;return (await r.getNotifications()).find(n=>n.title==='Ton vlog est prêt')?.timestamp})()";
      const recue=await patienter(()=>js(lectureAlerte),40000);
      if(pushReel){
        assert.ok(recue<=limite,'La notification doit être affichée pendant que la page de la télécommande est fermée.');
        await cliquer('#m-carnets');await cliquer('[data-carnet="'+id+'"]');await cliquer('[data-onglet=videos]');await cliquer('[data-vg=film]');
      }
      console.log(pushReel?'Notification livrée par le service push réel et affichée alors que la télécommande était fermée.':'Notification affichée par le service worker du téléphone sur l’origine HTTPS, avec un événement push simulé.');
    }
    if(process.env.DERUSH_ESSAI_CAPTURES){
      const dossier=path.resolve(process.env.DERUSH_ESSAI_CAPTURES);fs.mkdirSync(dossier,{recursive:true});
      const {data}=await cdp('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(dossier,'vlog-mobile.png'),Buffer.from(data,'base64'));
    }
    await js("document.querySelectorAll('dialog[open]').forEach(x=>x.close())");
    ctx.P=new Projet(path.dirname(path.dirname(carnet.fichier(id,rev).chemin)));
    await voir('#m-analyser');await voir('#m-commentaire');
    assert.equal(await js("document.querySelector('#m-commentaire').open"),false);
    await cliquer('#m-commentaire summary');await voir('#m-revue [name=texte]');await cliquer('#m-commentaire summary');
    await cliquer('#m-analyser');await voir('.vg-outils [data-vg=analyser]');
    if(noteOrdinaire){
      await voir('.vg-score');assert.equal(await js("document.querySelector('.vg-score strong').textContent"),score+'/100');
      await voir('.vg-reseaux');await cliquer('[data-vg=conseil]');
      assert.ok(await js("document.querySelector('.vg-revision textarea').value.length>0"));
      console.log('La vraie note de Claude ('+score+'/100) et ses conseils apparaissent aussi sous la livraison ordinaire.');
    }
    console.log('Télécommande '+(publicVoulu?'HTTPS publique':'locale')+' : jumelage, journal, MP4 décodé, lecture partielle, note, téléchargement et analyse d’une livraison ordinaire vérifiés à 390 px.');
  }finally{await nav?.fermer();await telephone?.fermer();serveur.closeAllConnections();await new Promise(ok=>serveur.close(ok));}
}
