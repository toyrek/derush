// Essais hors ligne. Les tests ne chargent pas .env.local.
import test from 'node:test';
import assert from 'node:assert/strict';
import {expliquer, montant, suivre, verifier, type Etat} from './api.js';

import {preparerCommande} from './modeles.js';

const modele = 'bytedance/seedance-2.5/text-to-video';
const lien = 'https://exemple.invalid/plan.mp4';
const termine = {status:'completed',video:{url:lien}};
const attente = {status:'queued',request_id:'demande-locale'};
test('Un lien HTTPS et une réponse terminée sont tous les deux requis',()=>{
  assert.equal(verifier(termine),lien);
  for (const status of ['failed','canceled','cancelled','nsfw','moderated','blocked','vide']) {
    assert.throws(()=>verifier({...termine,status}));
  }
  for(const url of ['', 'http://exemple.invalid', 'file:///video', 'https://nom@exemple.invalid/media']) {
    assert.throws(()=>verifier({status:'completed',video:{url}}));
  }
  assert.throws(()=>verifier({status:'completed'}));
  assert.equal(verifier({status:'in_progress'}),null);
});
test('Le suivi réessaie uniquement la lecture du même identifiant',async()=>{
  let lectures=0;
  const r=await suivre(attente,async id=>{
    assert.equal(id,attente.request_id);
    if(++lectures===1) throw new Error('Coupure simulée');
    return lectures===2?{status:'in_progress'}:termine;
  },async()=>{});
  assert.equal(r,lien);
  assert.equal(lectures,3);
  const lire=async():Promise<Etat>=>({status:'canceled'});
  await assert.rejects(suivre(attente,lire,async()=>{}),/annulée/);
  await assert.rejects(suivre(attente,async()=>({...termine,request_id:'autre'}),async()=>{}),/autre envoi/);
});
test('Aucune erreur brute du SDK ne passe dans la réponse',()=>{
  assert.doesNotMatch(expliquer(new Error('contenu-prive')),/contenu-prive/);
});
test('Le tarif doit être explicite, adapté au modèle et à la durée',()=>{
  const a={duration:5,resolution:'720p'};
  const barème={type:'description',pricing_description:'Standard self-serve rates in USD per video second: 480p: $0.1177; 720p: $0.2647; 1080p: $0.6518, 4K: $1.1052. Total price = selected rate × output duration in seconds.'};
  assert.equal(montant(modele,a,barème),1.3235);
  assert.equal(montant(modele,a,{usd:'0.574'}),0.574);
  assert.throws(()=>montant(modele,{...a,draft:true},barème));
  assert.throws(()=>montant(modele,a,{type:'description',pricing_description:'2 USD'}));
  assert.throws(()=>montant(modele,a,{usd:'-0.1'}));
  assert.throws(()=>montant('autre',a,barème));
  const retouche={type:'description',pricing_description:'Standard self-serve rates in USD per video second: 480p: $0.1387; 720p: $0.3264; 1080p: $0.7858, 4K: $1.2309. The edited video duration is determined from the primary input video and rounded up to a whole second. Total price = selected rate × that duration in seconds; input duration is not added again.'};
  assert.equal(montant('bytedance/seedance-2.5/video-edit',{duration:4,resolution:'1080p'},retouche),3.1432);
});

test('Genjutsu utilise le rush et les angles du produit, sans paramètres Seedance',()=>{
  const video='https://exemple.cloudfront.net/extrait.mp4';
  const images=['a','b'].map(n=>'https://exemple.cloudfront.net/'+n+'.jpg');
  const c={modele:'genjutsu',video,images,consigne:'Remplacer le sac',secondes:4,qualite:'1080p'};
  const r=preparerCommande(c);
  assert.equal(r.modele,'higgsfield/genjutsu/object-swap/v1.0');
  assert.deepEqual(r.input,{video_url:video,image_urls:images,resolution:'1080p',prompt:c.consigne});
  for (const champs of [{images:[]},{video:undefined},{images:[lien]},{secondes:3},{modele:'inconnu'}]) {
    assert.throws(()=>preparerCommande({...c,...champs}));
  }
  const prix={type:'description', pricing_description:'Standard self-serve rates in USD per video second: 480p: $0.1540; 720p: $0.3446; 1080p: $0.8346. Billed duration is the source video duration rounded up to a whole second. Total price = selected rate × billed duration in seconds.'};
  assert.equal(montant(r.modele,{...r.input,duration:4},prix),3.3384);
  assert.equal(montant(r.modele,{resolution:'720p',duration:4},prix),1.3784);
  assert.throws(()=>montant(r.modele,{resolution:'4k',duration:4},prix));
  assert.equal(montant(preparerCommande({...c,modele:'genjutsu-light'}).modele,{resolution:'480p',duration:4},{type:'description',pricing_description:'Price per second (output): 480p — $0.0739; 720p — $0.1471; 1080p — $0.2936.'}),0.2956);
});
test('Seedance 2.6 et Flash distinguent création, retouche et référence photo',()=>{
  const c={modele:'seedance26',consigne:'Une forêt',secondes:5,cadre:'9:16',qualite:'1080p'};
  const t=preparerCommande(c);
  assert.equal(t.modele,'bytedance/seedance-2.6/text-to-video');
  assert.equal(t.input.generate_audio,false);
  assert.equal(t.input.duration,5);
  const photo=preparerCommande({...c,images:['https://exemple.cloudfront.net/photo.jpg']});
  assert.equal(photo.modele,'bytedance/seedance-2.6/reference-to-video');
  const d={type:'description',pricing_description:'Base rates per second in USD. Without a video reference, 720p $0.2647, 1080p $0.6518, 4K $1.1052. With a video reference, 720p $0.3264, 1080p $0.7858, 4K $1.2309. The selected rate applies to each second of generated video. Rates are before discounts.'};
  assert.equal(montant(photo.modele,photo.input,d),3.259);
  assert.throws(()=>montant(photo.modele,{...photo.input,video_urls:['video']},d));
  const retouche=preparerCommande({...c,modele:'flash',video:'https://exemple.cloudfront.net/extrait.mp4'});
  assert.equal(retouche.modele,'bytedance/seedance-2.6/flash/video-edit');
  assert.ok(!('duration' in retouche.input || 'aspect_ratio' in retouche.input));
  const tarif={type:'description',pricing_description:'Base rates per second in USD. 720p $0.12, 1080p $0.24. The source duration is rounded up to whole seconds for billing. Rates are before discounts.'};
  assert.equal(montant(retouche.modele,{...retouche.input,duration:4},tarif),0.96);
  assert.throws(()=>montant(t.modele,t.input,tarif));
  assert.throws(()=>montant(retouche.modele,{...retouche.input,duration:4},{...tarif,pricing_description:tarif.pricing_description+' Extra fees apply.'}));
});
