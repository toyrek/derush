// Exécuté par l'équipe à la préparation des données. Dérush ne télécharge aucune carte.
// node outils/preparer-terres.mjs chemin/vers/ne_50m_land.geojson
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const original=fs.readFileSync(process.argv[2]);
if(createHash('sha256').update(original).digest('hex')!=='e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b')
  throw Error('Vérifie la version des terres de Natural Earth.');
const terres=[];
for(const {geometry:{type,coordinates}} of JSON.parse(original).features){
  for(const contours of type==='Polygon'?[coordinates]:coordinates){
    for(const anneau of contours){
      const points=[];
      let x=0,y=0;
      for(const [lon,lat] of anneau){
        const u=Math.round(lon*1000),v=Math.round(lat*1000);
        points.push(u-x,v-y);
        x=u;y=v;
      }
      terres.push(points);
    }
  }
}
fs.writeFileSync(new URL('../lib/terres.json.gz',import.meta.url),gzipSync(JSON.stringify(terres),{level:9}));
