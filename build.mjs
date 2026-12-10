import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const assets={};
for(const file of await readdir(new URL('./dist/',import.meta.url)))if(/\.(html|css|js|mjs)$/.test(file))assets[file]=await read('./dist/'+file);
for(const file of ['game-logo.png','favicon-16.png','favicon-32.png','music-frontier.mp3','music-danger.mp3','music-tavern.mp3','creature-bank.wav','soul-doctor-pickup.wav','enemy-spotted.wav','citadel-under-attack.wav']){
 assets[file]=(await readFile(new URL('./dist/'+file,import.meta.url))).toString('base64');
}
const terrainSource=await read('./dist/terrain.mjs');
const terrain='const {getTerrain,capitalHomes}=(()=>{\n'+terrainSource.replace(/^export /gm,'')+'\nreturn {getTerrain,capitalHomes};})();\n';
const withoutImports=source=>source.replace(/^import [^\n]+\n/gm,'');
const scope=(source,names)=>'const {'+names+'}=(()=>{\n'+withoutImports(source).replace(/^export /gm,'')+'\nreturn {'+names+'};})();\n';
const guards=scope(await read('./dist/garrison.mjs'),'guardRoute,localGuardOrder,guardDecision');
const botPolicy=scope(await read('./dist/bot-policy.mjs'),'botPermission,botOpponent,detectContacts,recordHostility');
const sim=terrain+guards+botPolicy+withoutImports(await read('./dist/sim.mjs'));
const apiSource=withoutImports(await read('./api.mjs'));
const worker=await read('./worker.mjs');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',sim+'\n'+apiSource+'\nconst assets='+JSON.stringify(assets)+';\n'+worker);
await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});
