// Connexion OAuth entièrement locale. Les appels hors boucle sont interceptés et contrôlés.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {ouvrirStudio,parametresStudio} from '../lib/higgsfield-studio.mjs';
import {stylesEffets} from '../lib/effets-catalogue.mjs';
import {creerAtelierHiggsfield} from '../lib/higgsfield.mjs';
import {cleProjetFenetre} from '../lib/commun.mjs';
import {lancer,FFMPEG} from '../lib/outils.mjs';
import {parametresCompte} from '../lib/higgsfield-acces.mjs';
const mcp='https://mcp.higgsfield.ai/mcp',oauth='https://higgsfield.ai/_clerk/oauth/';
const instruments=['list_workspaces','get_profile','media_upload','media_confirm','estimate_video_cost','generate_video','jobs_wait'];
function support(t) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'dr-studio-'));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  const cas={espace:randomUUID(),id:randomUUID(),video:randomUUID(),credits:300,prix:12.125,generation:0,transfert:0,callbacks:[]};
  const trace=[],url='https://essai.higgsfield.ai/muet';
  let defi,redirect_uri,attendu;
  const reponse=x=>Response.json(x);
  const naviguer=u=>{
    const lien=new URL(u),p=lien.searchParams;
    assert.equal(lien.origin+lien.pathname,oauth+'authorize');
    assert.equal(p.get('redirect_uri'),redirect_uri);
    assert.equal(p.get('code_challenge_method'),'S256');
    assert.equal(p.get('resource'),mcp);
    defi=p.get('code_challenge');
    const cb=async()=>{
      const faux=await fetch(redirect_uri+'?state=incorrect&code=essai');
      assert.equal(faux.status,400);
      const r=await fetch(redirect_uri+'?state='+p.get('state')+(cas.refus?'&error=access_denied':'&code=accord'));
      assert.equal(r.status,200);
      assert.equal(r.headers.get('cache-control'),'no-store');
    };
    cas.callbacks.push(cb());
    return true;
  };
  const reseau=async(u,o)=>{
    assert.equal(o.redirect,'error');
    if(u===oauth+'register') {
      const r=JSON.parse(o.body);
      redirect_uri=r.redirect_uris[0];
      assert.match(redirect_uri,/^http:\/\/127\.0\.0\.1:\d+\/retour$/);
      assert.equal(r.token_endpoint_auth_method,'none');
      return reponse({client_id:'essai'});
    }
    if(u===oauth+'token'){
      const b=o.body;
      assert.equal(b.get('code'),'accord');assert.equal(b.get('client_id'),'essai');
      assert.equal(createHash('sha256').update(b.get('code_verifier')).digest('base64url'),defi);
      assert.equal(b.get('resource'),mcp);
      return reponse({token_type:'Bearer',access_token:'valeur_factice_pour_essai',expires_in:3600});
    }
    if(o.method==='PUT'){
      assert.equal(u.href,url);
      assert.ok(!o.headers.Authorization);
      const b=await new Response(o.body).arrayBuffer();
      assert.equal(b.byteLength,Number(o.headers['Content-Length']));
      cas.transfert++;
      return new Response(null,{status:200});
    }
    assert.equal(u,mcp);
    assert.equal(o.headers.Authorization,'Bearer valeur_factice_pour_essai');
    const {id,method,params}=JSON.parse(o.body);
    const rep=result=>reponse({jsonrpc:'2.0',id,result});
    if(method==='initialize') {
      const r=rep({protocolVersion:params.protocolVersion});r.headers.set('Mcp-Session-Id','session-de-test');return r;
    }
    assert.equal(o.headers['Mcp-Session-Id'],'session-de-test');
    if(method==='notifications/initialized')return new Response(null,{status:202});
    if(method==='tools/list')return rep({tools:instruments.slice(0,cas.incomplet?-1:undefined).map(name=>({name:name==='jobs_wait'&&cas.autreSuivi?'show_generation_by_ids':name}))});
    assert.equal(method,'tools/call');
    const {name,arguments:a}=params;
    trace.push(name);
    const donner=structuredContent=>rep({structuredContent});
    if(name==='list_workspaces')return donner({workspaces:[{id:cas.espace,is_selected:true,name:'Fictif',credits:cas.credits}]});
    if(name==='get_profile')return donner({id:'sujet-factice'});
    if(name==='media_upload'){
      assert.equal(a.workspace_id,cas.espace);
      assert.match(a.filename,/^derush-[a-f0-9-]{36}\.mp4$/);
      return donner({uploads:[{media_id:cas.video,upload_url:cas.lien??url,content_type:a.content_type}]});
    }
    if(name==='media_confirm')return donner({results:[{media_id:cas.video,status:'confirmed'}]});
    if(name==='estimate_video_cost'){
      attendu=a.params;
      assert.equal(a.params.medias[0].value,cas.video);
      assert.equal(a.params.use_credits,true);
      assert.equal(a.params.count,1);
      cas.bon=cas.sansReference?undefined:'bon-de-test-'+randomUUID();
      const result={structuredContent:{cost:{credits:12,credits_exact:cas.prix},adjustments:cas.ajustement,
        quote_ref:cas.bon,prepared_params:cas.propose}};
      return new Response('event: message\r\ndata: '+JSON.stringify({jsonrpc:'2.0',id,result})+'\r\n\r\n',{headers:{'Content-Type':'text/event-stream'}});
    }
    if(name==='generate_video'){
      assert.deepEqual(a.params,cas.bon?{ref:cas.bon}:attendu);cas.generation++;
      return donner({results:[{model:attendu.model,id:cas.id,type:'video'}]});
    }
    if(['jobs_wait','show_generation_by_ids'].includes(name)){
      assert.equal(a.jobs[0].job_id,cas.id);
      if(name==='show_generation_by_ids')assert.deepEqual(Object.keys(a),['jobs']);
      return donner({jobs:[{job_id:cas.id,status:cas.statut??'completed',result_url:'retour'}]});
    }
    assert.fail('Commande interdite');
  };
  const studio=ouvrirStudio({reseau,naviguer});
  t.after(async()=>Promise.all(cas.callbacks));
  return {d,cas,studio,trace};
}
test('Connexion bornée à la boucle locale, refus, catalogue incomplet, envoi à un domaine inconnu',async t=>{
  const {studio,cas,d}=support(t);
  await assert.rejects(studio.consulterStudio(),/Connecte/);
  cas.refus=true;await assert.rejects(studio.connecterStudio(),/refusée/);
  cas.refus=false;cas.incomplet=true;await assert.rejects(studio.connecterStudio(),/suivi/);
  cas.incomplet=false;cas.autreSuivi=true;
  await studio.connecterStudio();
  assert.equal((await studio.suivreStudio(cas.id,cas.espace)).url,'retour');
  cas.statut='ip_detected';assert.equal((await studio.suivreStudio(cas.id,cas.espace)).statut,'blocked');
  cas.statut='introuvable';await assert.rejects(studio.suivreStudio(cas.id,cas.espace));
  const f=path.join(d,'essai.mp4');fs.writeFileSync(f,'abcd');
  cas.lien='https://non.higgsfield.ai.invalide.org';
  await assert.rejects(studio.chargerStudio(f,cas.espace),/Adresse/);
  assert.equal(cas.transfert,0);
  assert.ok(!studio.deconnecterStudio().studio);
  assert.equal(cas.generation,0);
});
test('La commande reprend le dernier devis Higgsfield, à usage unique et sans modification des réglages',async t=>{
  const {studio,cas}=support(t);
  const c={modele:'relight',style:'bold-01',video:cas.video,qualite:'720p',consigne:'Lumière chaude'};
  const chiffrer=()=>studio.prixStudio(c,cas.espace);
  const generer=()=>studio.creerStudio(c,cas.espace);
  await studio.connecterStudio();
  await assert.rejects(generer(),/devis/);
  cas.propose={relight:{preset:'autre'}};
  await assert.rejects(chiffrer(),/différents/);
  cas.propose=parametresStudio(c);
  await chiffrer();
  c.consigne='Autre idée';
  await assert.rejects(generer(),/paramètres/);
  c.consigne='Lumière chaude';
  await chiffrer();
  cas.sansReference=true;
  await assert.rejects(chiffrer(),/Référence/);
  await assert.rejects(generer(),/devis/);
  assert.equal(cas.generation,0);
  await chiffrer();
  await generer();
  await assert.rejects(generer(),/devis/);
  cas.sansReference=false;
  await chiffrer();
  const premier=cas.bon;
  await chiffrer();
  assert.notEqual(premier,cas.bon);
  await generer();
  assert.equal(cas.generation,2);
});
test('Les 50 styles se traduisent en paramètres fermés, le CLI ne reçoit que des références UUID',()=>{
  let compteur=0;
  for(const [modele,styles] of Object.entries(stylesEffets))for(const style of styles){
    const c=parametresStudio({modele,style:style.id,video:randomUUID(),qualite:'720p',consigne:'Essai'});
    assert.equal(c.relight?.preset??c.angle?.preset??c.move_id,style.id);
    compteur++;
  }
  assert.equal(compteur,50);
  assert.throws(()=>parametresStudio({modele:'angle',style:'constructor',video:randomUUID(),qualite:'1080p'}));
  const muse=parametresCompte({modele:'muse',consigne:'Essai',cadre:'16:9',secondes:5});
  assert.ok(!muse.includes('--generate_audio'));
  assert.throws(()=>parametresCompte({modele:'magi25',video:'../../rush.mp4'}));
});
test('Editing Room dans l’atelier, prix exact en crédits, contrôle des changements et restitution du vrai fichier vidéo',async t=>{
  const {studio,cas,trace,d}=support(t);
  const chemin=path.join(d,'rush.mp4');
  await lancer(FFMPEG,['-nostdin','-v','error','-n','-f','lavfi','-i','testsrc2=s=480x270:d=4:r=24','-c:v','libx264',chemin]);
  const P={racine:d,d:{sequence:'V1',medias:[{id:'M1',type:'video',chemin,duree:4}]}};
  const retour=path.join(d,'retour.mp4');
  await lancer(FFMPEG,['-nostdin','-v','error','-n','-ss','1','-i',chemin,'-t','1.75','-c:v','libx264',retour]);
  const h=creerAtelierHiggsfield({P},null,{...studio,moteur:()=>path.join(d,'moteur'),installations:studio.etatStudio},
    async(_,f)=>fs.copyFileSync(retour,f));
  const agir=(op,v={})=>h.agir(op,{...v,projet_attendu:cleProjetFenetre(d),video_attendue:'V1'});
  const sujet={mode:'clip',modele:'relight',acces:'studio',style:'bold-01',plan_complet:true,consigne:'Une lumière de côté',cadre:'16:9',secondes:1.75,debut:1,media:'M1',qualite:'720p'};
  const compte=await agir('connexion-studio',{confirmer:true});
  assert.equal(compte.credits,300);
  assert.ok(!JSON.stringify(compte).includes('sujet-factice'));
  const {id,secondes}=await agir('preparer',sujet);
  assert.equal(secondes,1.75);
  assert.equal(cas.transfert,0);
  await assert.rejects(agir('devis',{id}));
  const r=await agir('devis',{id,autoriser:true});
  assert.equal(r.prix,12.125);assert.ok(r.suffisant);
  assert.equal(cas.transfert,1);assert.equal(cas.generation,0);
  const premier=cas.espace;cas.espace=randomUUID();
  await assert.rejects(agir('generer',{...r,id,confirmer:true}),/changé/);
  cas.espace=premier;
  await agir('abandonner',{id});
  cas.ajustement={model:{used:'autre'}};
  const n=await agir('preparer',sujet);
  await assert.rejects(agir('devis',{id:n.id,autoriser:true}),/différents/);
  assert.equal(cas.generation,0);
  cas.ajustement=undefined;
  const x=await agir('preparer',sujet);
  const devis=await agir('devis',{id:x.id,autoriser:true});
  assert.ok(!JSON.stringify(devis).includes('bon-de-test-'));
  await agir('generer',{...devis,id:x.id,confirmer:true});
  await assert.rejects(agir('generer',{...devis,id:x.id,confirmer:true}));
  assert.equal(cas.generation,1);
  assert.equal((await agir('suivre',x)).pret,true);
  assert.equal((await agir('etat')).suivi.budget.credits.confirme,12.125);
  assert.ok(fs.statSync(h.fichier(x.id,'plan')).size>1000);
  assert.equal(trace.filter(x=>x==='generate_video').length,1);
  assert.ok(!JSON.stringify(h.suivi()).includes('bon-de-test-'));
  assert.ok(!JSON.stringify(h.suivi()).includes('valeur_factice'));
  assert.ok(!JSON.stringify(h.suivi()).includes(premier));
});
