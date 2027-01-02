// Calendrier de l’espace. Les projets apportent des vidéos et des propositions.
// Seule une relecture dans la fenêtre locale peut produire un accord d’envoi.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {listerVideos,etatPlan,sonderVideo,textesDuPlan,RESEAUX_PARTAGE} from './publication.mjs';
import {fichierCouverture} from './couverture.mjs';
import {lireSuivi} from './suivi.mjs';
import {cleVideo} from './fiches.mjs';
import {connexionInstagram,exiger,modesReel,verifierCle} from './instagram-calendrier.mjs';
import {empreinte,originePublication,piecesPublication,projetPublication,relirePieces} from './medias-calendrier.mjs';
import {registreCalendrier,marqueAccord,occupees,interdites,identifiant} from './registre-calendrier.mjs';
import {departCalendrier,dejaPublie} from './depart-calendrier.mjs';
import {relaisInstalle} from './tunnel-voix.mjs';

const autres=['youtube','tiktok','linkedin'];
const modifiables=['brouillon','bloque','manque'];
const libelle=s=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,160):'';
const horloge=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
const origineEgale=(a,b)=>a.racine===b.racine&&a.cree===b.cree&&a.espace===b.espace;
const memeCompte=(a,b)=>a?.id===b?.id&&a?.nom===b?.nom&&a?.source===b?.source;
const reseau=mode=>modesReel.includes(mode)?'instagram':mode;
const protege='Cet envoi est validé. Déprogramme-le avant de le modifier.';
const futur='Choisis une date et une heure à venir.';
const accord='Vérifie à nouveau les vidéos, les comptes et les dates avant de confirmer.';
const deja='Cette vidéo figure déjà dans les envois ou dans le suivi Instagram.';
const dateDouble='Deux vidéos sont prévues sur le même réseau à la même heure.';
const changerCompte='Le compte a changé. Vérifie la connexion du calendrier.';
const dejaParti='Une publication est en cours de confirmation. Vérifie le résultat avant de modifier le compte.';

function dateLocale(d){
  return d.getFullYear()+'-'+[d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')+
    'T'+[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
}
export function rendezVous(local,fuseau,instant){
  exiger(fuseau===horloge(),'Le fuseau horaire de l’ordinateur a changé. Rouvre le calendrier.');
  exiger(typeof local==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local),futur);
  const d=new Date(local),quand=d.getTime();
  exiger(Number.isSafeInteger(quand)&&dateLocale(d)===local,'Cette heure locale n’existe pas. Vérifie la date et le changement d’heure.');
  const ecart=new Date(quand+86400000).getTimezoneOffset()-d.getTimezoneOffset();
  exiger(!(ecart>0&&dateLocale(new Date(quand+60000*ecart))===local),'Cette heure existe deux fois ce jour-là. Choisis une heure sans ambiguïté.');
  exiger(quand>instant,futur);
  return {local,fuseau,quand};
}
function descriptif(x){
  const {id,video,revision,mode,legende,couverture,quand,local,fuseau,titre,projet,etat,message,modifie,lien,publie_le}=x;
  return {id,video,revision,mode,legende,couverture,quand,local,fuseau,titre,projet,etat,message,modifie,lien,publie_le,
    compte:x.compte?.nom??null,recu_a_verifier:etat==='incertain'&&!!x.media};
}
function ligne(j,id,espace){
  const x=j.lignes.find(t=>t.id===id);
  exiger(x&&x.origine.espace===espace);
  return x;
}
function enBrouillon(x,instant){
  const {id,origine,video,revision,mode,legende,couverture,quand,local,fuseau,titre,projet}=x;
  return {id,origine,video,revision,mode,legende,couverture,quand,local,fuseau,titre,projet,etat:'brouillon',modifie:instant};
}
function selection(ids){
  exiger(Array.isArray(ids)&&ids.length&&ids.length<=50&&ids.every(identifiant)
    &&new Set(ids).size===ids.length,'Choisis de 1 à 50 publications distinctes.');
}
function unique(lignes,x){
  for(const t of lignes){
    if(t.id===x.id||t.etat==='retire'||reseau(t.mode)!==reseau(x.mode))continue;
    if(t.origine.espace===x.origine.espace){
      exiger(t.quand!==x.quand,dateDouble);
      exiger(!(origineEgale(x.origine,t.origine)&&t.video===x.video&&t.revision===x.revision),deja);
    }
    if(x.compte&&x.compte.id===t.compte?.id&&interdites.includes(t.etat)){
      exiger(t.quand!==x.quand,dateDouble);
      exiger(!x.sommes?.video||t.sommes?.video!==x.sommes.video,deja);
    }
  }
}
function construire(P,origine,p,maintenant){
  exiger(p&&typeof p==='object'&&typeof p.video==='string'&&typeof p.revision==='string');
  exiger([...modesReel,...autres].includes(p.mode)&&typeof p.couverture==='boolean','Vérifie la destination et la couverture.');
  const date=rendezVous(p.local,p.fuseau,maintenant);
  exiger(typeof p.legende==='string'&&p.legende.length<=RESEAUX_PARTAGE[reseau(p.mode)].legende_max
    &&!p.legende.includes('\0'),'Vérifie la longueur de la légende et des hashtags.');
  piecesPublication(P,p.video,p.revision,p.couverture);
  if(modesReel.includes(p.mode))exiger(!dejaPublie(P,p.video),deja);
  return enBrouillon({id:p.id||randomUUID(),origine,projet:libelle(P.d.titre),video:p.video,revision:p.revision,
    titre:libelle(p.titre)||p.video.slice(0,-4),mode:p.mode,legende:p.legende,couverture:p.couverture,...date},maintenant);
}
function choixProjet(P){
  const publiees=new Set(Object.values(lireSuivi(originePublication(P).espace).publications)
    .filter(x=>x.reseau==='instagram'&&x.etat==='publie').map(x=>x.cle_fiche));
  return listerVideos(P).map(v=>{
    const f=fichierCouverture(P,v.nom),couverture=!!fs.lstatSync(f,{throwIfNoEntry:false})?.isFile();
    const plans={};
    if(v.partage){
      const plan=etatPlan(P,v.nom).plan;
      const textes=textesDuPlan(P,v.nom,Object.keys(RESEAUX_PARTAGE));
      for(const [k,t] of Object.entries(textes??{})){
        const m=plan?.reseaux?.[k]?.moment;
        const local=typeof m?.jour==='string'&&typeof m?.heure==='string'?m.jour+'T'+m.heure:'';
        plans[k]={legende:[t.legende,Array.isArray(t.hashtags)?t.hashtags.filter(h=>typeof h==='string').join(' '):''].filter(Boolean).join('\n\n'),
          titre:libelle(t.titre),local:/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)?local:''};
      }
    }
    return {nom:v.nom,revision:v.revision,titre:libelle(v.titre),duree:v.duree,taille:v.taille_lisible,
      couverture,plans,publie:publiees.has(cleVideo(P,v.nom))};
  });
}
export function creerCalendrier(options={}){
  const registre=options.registre??registreCalendrier(options);
  const maintenant=options.maintenant??Date.now;
  const connexion=options.connexion??connexionInstagram;
  const sonder=options.sonder??sonderVideo;
  const depart=departCalendrier({...options,registre,maintenant,connexion});
  const billets=new Map();
  function consulter(P,{details=true}={}){
    const j=registre.lire(),origine=originePublication(P),compte=j.comptes[origine.espace];
    return {revision:j.revision,fuseau:horloge(),instant:maintenant(),compte:compte?.nom??null,source:compte?.source??null,
      cle_connexions:!!registre.cleGenerale(),relais:relaisInstalle(),
      lignes:j.lignes.filter(t=>t.origine.espace===origine.espace&&t.etat!=='retire')
        .sort((a,b)=>a.quand-b.quand).map(x=>({...descriptif(x),ici:origineEgale(x.origine,origine)})),
      ...(details?{videos:choixProjet(P)}:{})};
  }
  function apercu(P,id,nom){
    exiger(['video','couverture'].includes(nom));
    const x=ligne(registre.lire(),id,originePublication(P).espace);
    exiger(x.etat!=='retire');
    const pieces=piecesPublication(projetPublication(x.origine),x.video,x.revision,x.couverture);
    exiger(pieces[nom]);
    return pieces[nom].f;
  }
  function proposer(P,posts,revision){
    exiger(Array.isArray(posts)&&posts.length>=1&&posts.length<=100,'Choisis les vidéos à placer dans le calendrier.');
    const origine=originePublication(P),date=maintenant();
    const lignes=posts.map(p=>construire(P,origine,p,date));
    exiger(new Set(lignes.map(t=>t.id)).size===lignes.length);
    return registre.changer(j=>{
      exiger(j.revision===revision);
      for(const x of lignes){
        const i=j.lignes.findIndex(y=>y.id===x.id);
        if(i!==-1){
          const ancien=j.lignes[i];
          exiger(origineEgale(ancien.origine,origine)&&modifiables.includes(ancien.etat),protege);
          j.lignes.splice(i,1);
        }else exiger(!posts.some(p=>p.id===x.id));
      }
      for(const x of lignes){unique(j.lignes,x);j.lignes.push(x);}
      return {ids:lignes.map(x=>x.id),programme:false,revision:j.revision+1};
    });
  }
  function certificat(P,fenetre,donnees){
    for(const [id,b] of billets)if(b.fin<=maintenant())billets.delete(id);
    if(billets.size>=12)billets.delete(billets.keys().next().value);
    const billet=randomUUID();
    billets.set(billet,{...donnees,fenetre,origine:originePublication(P),sequence:P.d.sequence,fin:maintenant()+10*60000});
    return billet;
  }
  function prendre(P,a,fenetre,type){
    const b=billets.get(a.billet);
    billets.delete(a.billet);
    exiger(b&&b.type===type&&b.fenetre===fenetre&&b.fin>maintenant()&&a.confirmer===true&&
      origineEgale(b.origine,originePublication(P))&&P.d.sequence===b.sequence&&a.compte===b.compte.nom,accord);
    return b;
  }
  async function relier(P,a,fenetre,actif){
    const j=registre.lire(),espace=originePublication(P).espace;
    exiger(j.revision===a.revision);
    exiger(['dediee','connexions','courante'].includes(a.source));
    const cle=verifierCle(a.source==='dediee'?a.cle:a.source==='connexions'?registre.cleGenerale():
      registre.cleDuCompte(espace,j.comptes[espace]));
    const client=connexion(cle);
    const c=await client.profil(),quota=await client.quota(c.id);
    exiger(actif()&&j.revision===registre.lire().revision);
    if(a.source==='courante'){
      const existant=j.comptes[espace];
      exiger(c.id===existant?.id&&c.nom===existant.nom,changerCompte);
      return {nom:c.nom,quota,source:existant.source,lecture:true};
    }
    const compte={...c,source:a.source};
    const billet=certificat(P,fenetre,{type:'connexion',compte,empreinte:empreinte(cle),revision:j.revision});
    return {billet,nom:c.nom,quota,source:compte.source,lecture:true};
  }
  function connexionValidee(P,a,fenetre){
    const b=prendre(P,a,fenetre,'connexion'),espace=b.origine.espace;
    const cle=verifierCle(b.compte.source==='dediee'?a.cle:registre.cleGenerale());
    exiger(empreinte(cle)===b.empreinte,changerCompte);
    registre.changer(j=>{
      exiger(j.revision===b.revision);
      exiger(!j.lignes.some(x=>x.origine.espace===espace&&occupees.includes(x.etat)), 'Déprogramme les envois de cet espace avant de remplacer la connexion.');
      registre.rangerCle(espace,b.compte.source==='dediee'?cle:null);
      j.comptes[espace]=b.compte;
    });
    return {compte:b.compte.nom};
  }
  function oublierCompte(P,a){
    const espace=originePublication(P).espace;
    const ids=registre.changer(j=>{
      exiger(j.revision===a.revision&&a.confirmer===true&&j.comptes[espace]?.nom===a.compte&&!!a.compte);
      const ids=[];
      j.lignes=j.lignes.map(x=>{
        if(x.origine.espace!==espace||!occupees.includes(x.etat))return x;
        exiger(x.etat!=='envoi',dejaParti);
        ids.push(x.id);
        return enBrouillon(x,maintenant());
      });
      registre.rangerCle(espace,null);delete j.comptes[espace];
      return ids;
    });
    for(const id of ids)depart.interrompre(id);
    billets.clear();
    return {deprogrammes:ids.length};
  }
  async function relire(P,a,fenetre,actif){
    selection(a.ids);
    const espace=originePublication(P).espace,j=registre.lire(),compte=j.comptes[espace];
    exiger(j.revision===a.revision);
    const cle=registre.cleDuCompte(espace,compte);
    const lignes=a.ids.map(id=>ligne(j,id,espace));
    exiger(lignes.every(x=>modifiables.includes(x.etat)&&x.mode===a.mode)&&modesReel.includes(a.mode),
      'Relis séparément les essais et les Reels classiques. Les autres réseaux restent des rappels manuels.');
    await connexion(cle).confirmerCompte(compte);
    const controlees=[];
    for(const x of lignes){
      exiger(actif());exiger(x.quand>maintenant(),futur);
      const source=projetPublication(x.origine);
      exiger(!dejaPublie(source,x.video),deja);
      const pieces=piecesPublication(source,x.video,x.revision,x.couverture);
      const info=await sonder(pieces.video.f);
      exiger(info.duree>=3&&info.duree<=180&&info.largeur>0&&info.hauteur>0,
        'Pour ce parcours Instagram, choisis des MP4 de 3 secondes à 3 minutes.');
      const sommes=await relirePieces(x);
      const c={...x,compte,sommes};
      exiger(!controlees.some(y=>y.sommes.video===sommes.video),deja);
      unique([...j.lignes,...controlees],c);
      exiger(!registre.dejaDemande(c),deja);
      controlees.push(c);
    }
    exiger(actif()&&j.revision===registre.lire().revision);
    const billet=certificat(P,fenetre,{type:'envoi',compte,revision:j.revision,lignes:controlees,
      mode:a.mode,empreinte:empreinte(cle)});
    return {billet,compte:compte.nom,mode:a.mode,lignes:controlees.map(descriptif),relais:relaisInstalle()};
  }
  async function valider(P,a,fenetre,actif){
    const b=prendre(P,a,fenetre,'envoi');
    exiger(a.mode===b.mode&&a.transfert===true&&a.partage_auto===false&&
      (a.mode==='essai'?a.public!==true:a.public===true)&&
      JSON.stringify(a.ids)===JSON.stringify(b.lignes.map(x=>x.id)),accord);
    const cle=registre.cleDuCompte(b.origine.espace,b.compte);
    exiger(empreinte(cle)===b.empreinte,changerCompte);
    for(const x of b.lignes){
      exiger(actif()&&x.quand>maintenant(),futur);
      await relirePieces(x);
      exiger(!dejaPublie(projetPublication(x.origine),x.video),deja);
    }
    await connexion(cle).confirmerCompte(b.compte);
    exiger(actif());
    return registre.changer(j=>{
      const c=j.comptes[b.origine.espace];
      exiger(j.revision===b.revision&&memeCompte(c,b.compte)&&cle===registre.cleDuCompte(b.origine.espace,c),accord);
      for(const x of b.lignes){
        const t=ligne(j,x.id,b.origine.espace);
        exiger(modifiables.includes(t.etat)&&x.quand>maintenant()&&empreinte({...t,compte:c,sommes:x.sommes})===empreinte(x),accord);
        unique(j.lignes,x);
        exiger(!registre.dejaDemande(x),deja);
        const programme={...enBrouillon(t,maintenant()),etat:'programme',message:'',compte:c,sommes:x.sommes,generation:randomUUID()};
        programme.accord=marqueAccord(programme,cle);
        j.lignes[j.lignes.indexOf(t)]=programme;
      }
      return {nombre:b.lignes.length,compte:c.nom,mode:b.mode};
    });
  }
  function annuler(P,a){
    selection(a.ids);
    const espace=originePublication(P).espace;
    registre.changer(j=>{
      exiger(j.revision===a.revision&&a.confirmer===true);
      for(const id of a.ids){
        const x=ligne(j,id,espace);
        exiger(modifiables.includes(x.etat)||['programme','preparation','pret'].includes(x.etat),dejaParti);
        const t=enBrouillon(x,maintenant());
        if(a.retirer===true){exiger(modifiables.includes(x.etat),protege);t.etat='retire';}
        j.lignes[j.lignes.indexOf(x)]=t;
      }
    });
    for(const id of a.ids)depart.interrompre(id);
    return {nombre:a.ids.length};
  }
  async function agir(P,a,{fenetre,actif}){
    exiger(fenetre&&actif());
    switch(a.action){
      case 'lire':return consulter(P,{details:a.details!==false});
      case 'proposer':return proposer(P,a.lignes,a.revision);
      case 'verifier-compte':return relier(P,a,fenetre,actif);
      case 'relier':return connexionValidee(P,a,fenetre);
      case 'oublier':return oublierCompte(P,a);
      case 'relire':return relire(P,a,fenetre,actif);
      case 'programmer':return valider(P,a,fenetre,actif);
      case 'annuler':return annuler(P,a);
      case 'recu':return descriptif(await depart.verifierRecu(ligne(registre.lire(),a.id,originePublication(P).espace)));
      default:exiger(false,'Opération inconnue dans le calendrier.');
    }
  }
  return {agir,consulter,proposer,apercu,signe:depart.signe,examiner:depart.examiner,occupe:depart.occupe,
    fermer(){billets.clear();depart.fermer();}};
}
