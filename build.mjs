import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const assets={};
for(const file of await readdir(new URL('./dist/',import.meta.url)))if(/\.(html|css|js|mjs)$/.test(file))assets[file]=await read('./dist/'+file);
const sim=await read('./dist/sim.mjs'),apiSource=(await read('./api.mjs')).replace(/^import .*?;\s*/,'');
const worker=await read('./worker.mjs');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',sim+'\n'+apiSource+'\nconst assets='+JSON.stringify(assets)+';\n'+worker);
await cp('.openai','dist/.openai',{recursive:true});
await cp('drizzle','dist/drizzle',{recursive:true});

