// Les secondes du rush restent le repère commun quand le montage a perdu ou gagné une coupe.
export function instantCommun(cartesA, cartesB, t) {
  const a = cartesA?.find((x) => t >= x.debut && t < x.fin);
  if (!a) return null;
  const source = a.source + (t - a.debut) * a.vitesse;
  const candidats = (cartesB ?? []).filter((x) => x.media === a.media && x.vitesse)
    .map((x) => ({x,instant:x.debut + (source - x.source) / x.vitesse}))
    .filter(({x,instant}) => instant >= x.debut-0.0001 && instant < x.fin-0.0001);
  candidats.sort((b,c) => Number(c.x.plan === a.plan) - Number(b.x.plan === a.plan) || Math.abs(b.instant-t)-Math.abs(c.instant-t));
  return candidats[0]?.instant ?? null;
}
