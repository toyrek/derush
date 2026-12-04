// Un petit PLY de démonstration au même format que les sorties d’Idol.
export function anneau() {
  const noms = ['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
  const n = 720;
  const entete = ['ply','format binary_little_endian 1.0','element vertex '+n,...noms.map(k => 'property float '+k),'end_header',''].join('\n');
  const octets = new ArrayBuffer(n*noms.length*4);
  const vue = new DataView(octets);
  for (let i=0; i<n; i++) {
    const a=2*Math.PI*(i%72)/72, b=2*Math.PI*Math.floor(i/72)/10;
    const r=0.76+0.14*Math.cos(b);
    const valeurs = [r*Math.cos(a),r*Math.sin(a),0.14*Math.sin(b)+0.13*Math.sin(2*a),
      0.9+0.5*Math.cos(a),0.2+0.3*Math.sin(a),-0.8,3,-2.95,-3.1,-3.1,1,0,0,0];
    valeurs.forEach((v,j) => vue.setFloat32((i*noms.length+j)*4,v,true));
  }
  return new Blob([entete,octets],{type:'application/octet-stream'});
}
