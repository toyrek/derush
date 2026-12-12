// Une couverture et un trajet pour un film de voyage. Dimensions dans un repère de 1 000 px.
import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {glisse, tailleQuiTient, usePolices} from './commun';

type Options = {accent?:string; hauteur?:number; duree?:number};
const papier = '#fff8e6', encre = '#161d24', rouge = '#ef4931';
const borne = (v:number) => Math.min(1, Math.max(0, v));
function useVoyage({hauteur = 0.6, duree}:Options, h:number) {
  const {width, height, fps, durationInFrames} = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const fin = Math.max(0.2, duree ?? durationInFrames/fps);
  const ech = Math.min(width/1080, height/(h*1.6));
  const y = Math.max(h*ech/2, Math.min(height - h*ech/2, height * hauteur));
  const position: React.CSSProperties = {
    position:'absolute', left: width/2 - ech*528, top: y - h*ech/2,
    transformOrigin:'0 0', transform:'scale('+ech+')', width:1000, height:h,
  };
  return {pret:usePolices(), t, fin, position, entre:(debut:number, d:number)=>glisse(borne((t-debut)/d)),
    sortie:borne((fin-t)/0.22)};
}

export function TitreVoyage({chiffre, destination, accent=rouge, ...o}: Options & {chiffre:string; destination:string}) {
  const {pret, position, entre, sortie} = useVoyage(o, 490);
  if (!pret) return null;
  const taille = tailleQuiTient([chiffre], 'Anton', 400, 770, 296, 12, -0.025);
  const lieu = destination.toLocaleUpperCase('fr');
  const titre = tailleQuiTient([lieu], 'Geist', 900, 820, 85, 10, 0.025);
  const montee = entre(0,0.52), bas = entre(0.16,0.48);
  return <AbsoluteFill style={{opacity:sortie, color:papier}}>
    <AbsoluteFill style={{background:'linear-gradient(180deg,transparent 15%,rgba(5,14,24,.42) 60%,rgba(5,14,24,.22) 88%,transparent)', opacity:montee}}/>
    <div style={{...position,textAlign:'center',whiteSpace:'nowrap',textShadow:'0 4px 24px rgba(0,0,0,.24)'}}>
      <div style={{position:'absolute', width:242, height:242, borderRadius:'50%', left:521, top:0,
        transform:'scale('+entre(0,0.42)+')', background:accent}}/>
      <div style={{position:'relative',height:332,display:'flex',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
        <div style={{fontFamily:'Anton',fontSize:taille, lineHeight:1.15, letterSpacing:'-.025em',
          transform:'translateY('+(1-montee)*110+'%) rotate(-3deg)'}}>{chiffre}</div>
      </div>
      <div style={{fontFamily:'Geist',fontWeight:900,fontSize:titre, letterSpacing:'.025em',opacity:bas,
        transform:'translateY('+(1-bas)*36+'px)'}}>{lieu}</div>
      <svg width="380" height="28" viewBox="0 0 380 28" style={{marginTop:8}}>
        <path d="M8 16 Q155 0 372 10" pathLength={1} stroke={accent} fill="none" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={1} strokeDashoffset={1-entre(.32,.54)}/>
      </svg>
    </div>
  </AbsoluteFill>;
}

type Gare = [string,string];
export function TrajetVoyage({depart, arrivee, train=false, accent=rouge, hauteur=0.22, duree}:Options & {
  depart:Gare; arrivee:Gare; train?:boolean;
}) {
  const {pret, position, t, fin, entre, sortie} = useVoyage({hauteur,duree}, 200);
  if (!pret) return null;
  const progression=borne((t-.25)/Math.max(.35,Math.min(1.32,fin-.68)));
  const p = progression * progression * (3 - 2*progression);
  const x = 340 + 320*p, y = 116 - (train ? 0 : 122*p*(1-p));
  const angle = train ? 0 : Math.atan2(244*p-122,320)*180/Math.PI;
  const voie = train ? 'M340 116 H660' : 'M340 116 Q500 55 660 116';
  const code = tailleQuiTient([depart[0],arrivee[0]],'Geist',900,248,67,12,-.04);
  const lieu = tailleQuiTient([depart[1],arrivee[1]],'Geist',600,255,36,12);
  return <div style={{...position,opacity:sortie * entre(0,.15)}}>
    <div style={{height:200,width:906,marginLeft:47,position:'relative',overflow:'hidden',borderRadius:18,
      color:encre,background:papier,boxShadow:'0 12px 30px #12162538',
      transform:'translateY('+((1-entre(0,.42))*40-(1-sortie)*20)+'px)'}}>
      <div style={{height:9,background:accent, transformOrigin:'left',transform:'scaleX('+entre(0,.48)+')'}}/>
      {[depart,arrivee].map(([a,b],i) =>
        <div key={i} style={{width:270,position:'absolute',top:40,left:i?617:19,whiteSpace:'nowrap',textAlign:'center',
          opacity:entre(.06+i*.14,.25),transform:'translateY('+(1-entre(.06+i*.14,.4))*26+'px)',fontFamily:'Geist'}}>
          <div style={{fontWeight:900,letterSpacing:'-.04em',fontSize:code,lineHeight:'76px'}}>{a}</div>
          <div style={{fontWeight:600,fontSize:lieu}}>{b}</div>
        </div>)}
      <svg style={{position:'absolute',left:-47,top:0}} viewBox="0 0 1000 200" width={1000} height={200}>
        <path d={voie} stroke={encre} strokeOpacity={.36} strokeDasharray="7 8" strokeWidth={3} fill="none"/>
        <path d={voie} pathLength={1} stroke={accent} strokeDasharray={1} strokeDashoffset={1-p} strokeWidth={5} fill="none"/>
        {[340,660].map((cx,i)=><circle key={i} cx={cx} cy={116} r={8} fill={!i || p>.98?accent:encre}/>)}
        <g transform={'translate('+x+' '+y+') rotate('+angle+')'} fill={accent} opacity={Math.min(1,p*22,(1-p)*22)}>
          <circle r={32} fill={papier}/>
          {train ? <path d="M-25 -14 H5 Q18 -14 26 6 Q27 12 20 12 H-25 Z M-18 -6 V2 H-3 V-6 Z M4 -6 V2 H16 L11 -6 Z M-24 17 H24 V21 H-24 Z" fillRule="evenodd"/>
            : <path d="M31 0 Q28 -5 19 -5 H8 L-6 -28 H-14 L-9 -5 L-22 -4 L-28 -13 H-32 L-30 0 L-32 13 H-28 L-22 4 L-9 5 L-14 28 H-6 L8 5 H19 Q28 5 31 0Z"/>}
        </g>
      </svg>
    </div>
  </div>;
}
