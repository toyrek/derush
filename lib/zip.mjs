// Dérush — écrire un fichier .zip sans dépendance : l'extension de l'app Claude (lib/porte-apps.mjs, et celle que
// publie outils/distribution/extension-claude.mjs). Les fichiers sont rangés tels quels, compressés quand ça vaut la
// peine ; la date de chaque fichier est fixe (1980), pour que les mêmes fichiers donnent toujours le même zip.
import zlib from 'node:zlib';

const TABLE_CRC = Array.from({length: 256}, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(b) { let c = 0xffffffff; for (const x of b) c = TABLE_CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** Un zip : [{nom, donnees}] → Buffer (les fichiers compressés quand ça vaut la peine). */
export function zip(fichiers) {
  const locaux = [];
  const centraux = [];
  let decalage = 0;
  for (const {nom, donnees} of fichiers) {
    const n = Buffer.from(nom, 'utf8');
    const brut = Buffer.isBuffer(donnees) ? donnees : Buffer.from(donnees, 'utf8');
    const serre = zlib.deflateRawSync(brut);
    const deflate = serre.length < brut.length;
    const corps = deflate ? serre : brut;
    const crc = crc32(brut);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0x0800, 6); l.writeUInt16LE(deflate ? 8 : 0, 8);
    l.writeUInt16LE(0, 10); l.writeUInt16LE(0x21, 12); l.writeUInt32LE(crc, 14); l.writeUInt32LE(corps.length, 18); l.writeUInt32LE(brut.length, 22);
    l.writeUInt16LE(n.length, 26); l.writeUInt16LE(0, 28);
    locaux.push(l, n, corps);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x031e, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(deflate ? 8 : 0, 10);
    c.writeUInt16LE(0, 12); c.writeUInt16LE(0x21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(corps.length, 20); c.writeUInt32LE(brut.length, 24);
    c.writeUInt16LE(n.length, 28); c.writeUInt16LE(0, 30); c.writeUInt16LE(0, 32); c.writeUInt16LE(0, 34); c.writeUInt16LE(0, 36);
    c.writeUInt32LE((0o100644 << 16) >>> 0, 38); c.writeUInt32LE(decalage, 42);
    centraux.push(c, n);
    decalage += 30 + n.length + corps.length;
  }
  const central = Buffer.concat(centraux);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(fichiers.length, 8); fin.writeUInt16LE(fichiers.length, 10);
  fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(decalage, 16);
  return Buffer.concat([...locaux, central, fin]);
}
