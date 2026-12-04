// Lancé par essai-porte avec Bun et une copie de la version officielle d’OpenBot.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const [source, fiche] = process.argv.slice(2);
const officiel = (f) => import(pathToFileURL(path.join(source,f)).href);
const resoudre = createRequire(path.join(source,'package.json'));
const {Effect} = await import(pathToFileURL(resoudre.resolve('effect')).href);
const {isMcpServerConfig,mcpConfigErrors} = await officiel('packages/contracts/src/ipc-mcp-servers.ts');
const {testMcpServer,callMcpServerTool} = await officiel('src/backend/mcp-probe.ts');
const {NO_MCP_TOOL_RUNTIMES} = await officiel('src/backend/mcp-provider-shapes.ts');
const config = JSON.parse(fs.readFileSync(fiche,'utf8'));
assert.ok(isMcpServerConfig(config));
assert.deepEqual(mcpConfigErrors(config),{});
const sonde = await Effect.runPromise(testMcpServer(config));
assert.equal(sonde.error,null);
assert.ok(sonde.toolCount>0);

async function outil(nom, args={}) {
  const appel = await Effect.runPromise(callMcpServerTool(config,nom,args,NO_MCP_TOOL_RUNTIMES));
  if (appel.error || appel.result?.isError) throw new Error(appel.error ?? appel.result?.content?.[0]?.text);
  const r=appel.result;
  return r.structuredContent?.donnees ?? JSON.parse(r.content.at(-1).text.split('\n').at(-1));
}
const projet = await outil('lire_projet'), medias = await outil('lister_medias');
assert.ok(projet && medias.length);
const script=await outil('preparer_script_voix',{phrases:[{texte:'On essaie le micro ?',ton:'Curieux'}]});
assert.equal(script.moments[0].ton,'Curieux');
assert.equal((await outil('lire_prompteur')).texte.moments[0].texte,'On essaie le micro ?');
assert(Array.isArray(await outil('lister_seances_voix')));
const plan = await outil('ajouter_plan',{media:medias[0].id,entree:0,duree:1.5});
await outil('couper',{temps:plan.debut+.75});
const remise = await outil('exporter_timeline',{format:'edl'});
console.log(JSON.stringify({outils:sonde.toolCount,fichier:remise.fichier}));
