import React from 'react';
import {ArrowRight, Check, MapPin, type LucideIcon} from 'lucide-react';
import {Easing, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';

type Geste = 'cocher' | 'fleche' | 'reperer';
const dessins = {cocher: Check, fleche: ArrowRight, reperer: MapPin};

/** Une coche qui se révèle, une flèche qui se déploie ou un repère qui se pose sur une carte. */
export function IconeAnimee({geste = 'cocher', icone, taille = 96, couleur = '#15755c', duree = 0.55}:
  {geste?: Geste; icone?: LucideIcon; taille?: number; couleur?: string; duree?: number}) {
  const image = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = interpolate(image, [0, Math.max(1, duree * fps)], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic),
  });
  const Dessin = icone ?? dessins[geste];
  const style: React.CSSProperties = geste === 'reperer'
    ? {opacity: p, transform: 'translateY(' + (-taille * 0.35 * (1 - p)) + 'px)'}
    : {clipPath: 'inset(0 ' + (100 - 100 * p) + '% 0 0)'};
  return <Dessin size={taille} color={couleur} strokeWidth={2.25} style={style} />;
}
