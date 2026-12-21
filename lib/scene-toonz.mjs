// Une seule colonne de dessins en PNG. Les poses tenues restent un seul dessin exposé plusieurs fois.
// Les fichiers suivent la scène même quand on déplace le dossier entier.
export function sceneToonz({largeur,hauteur,fps,expositions}){
  if(![largeur,hauteur,fps].every(x=>Number.isSafeInteger(x)&&x>0)||!Array.isArray(expositions)||!expositions.length)throw Error('Format de scène incorrect.');
  let ligne=0;
  const cases=expositions.map((duree,i)=>{
    if(!Number.isSafeInteger(duree)||duree<1||duree>240)throw Error('Durée de pose incorrecte.');
    const cellule=`<cell>${ligne} ${duree} <level id='1'/> ${i+1} 0</cell>`;
    ligne+=duree;return cellule;
  });
  const cadre=`<camera><cameraSize>${largeur/64} ${hauteur/64}</cameraSize><cameraRes>${largeur} ${hauteur}</cameraRes></camera>`;
  return `<tnz version='71.1' framecount='${ligne}'>
  <generator>Derush</generator>
  <properties>
    <cameras>${cadre}</cameras>
    <outputs><output name='main'><fps>${fps}</fps></output><output name='preview'><fps>${fps}</fps></output></outputs>
  </properties>
  <levelSet><levels>
    <level id='1'>Dessin <info dpix='64' dpiy='64'/> <path>"+drawings/Dessin..png"</path></level>
  </levels></levelSet>
  <xsheet>
    <columns><levelColumn id='2'>
      <cells>${cases.join('\n        ')}</cells>
      <fx><Toonz_columnFx id='3'></Toonz_columnFx></fx>
    </levelColumn></columns>
    <pegbars>
      <pegbar id='Camera1' active='yes'><parent id='Table'></parent>${cadre}</pegbar>
      <pegbar id='Table'><parent id='None'></parent></pegbar>
      <pegbar id='Col1'><parent id='Table'></parent></pegbar>
    </pegbars>
    <fxnodes><terminal><fxnode><Toonz_columnFx id='3'/></fxnode></terminal>
      <xsheet><Toonz_xsheetFx id='4'></Toonz_xsheetFx></xsheet>
      <output><Toonz_outputFx id='5'><ports><source><Toonz_xsheetFx id='4'/></source></ports></Toonz_outputFx></output></fxnodes>
  </xsheet>
</tnz>
`;
}
export const parentToonz="<parentProject type='projectFolder'> \"..\" </parentProject>\n";
export const projetToonz=`<project><version>70 1</version>
<folders>
 <folder name='scenes' path='scenes'/>
 <folder name='drawings' path='images'/>
 <folder name='extras' path='images'/>
 <folder name='inputs' path='entrees'/>
 <folder name='outputs' path='sorties'/>
 <folder name='palettes' path='palettes'/>
</folders></project>
`;
