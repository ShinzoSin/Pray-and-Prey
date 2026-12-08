import {readdir,mkdir,copyFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const source=fileURLToPath(new URL('./dist/',import.meta.url));
const [directory,apiAddress,playAddress=apiAddress]=process.argv.slice(2);
if(!directory||!apiAddress)throw Error('Usage: node build-jam.mjs EMPTY_OUTPUT_DIRECTORY PUBLIC_HTTPS_API_ORIGIN [PUBLIC_PLAY_URL]');
const api=new URL(apiAddress),play=new URL(playAddress);
for(const url of [api,play]){
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||/^(localhost|127\.|\[::1\])/.test(url.hostname))throw Error('Use public HTTPS URLs without credentials, query strings, or fragments.');
}
if(api.pathname!=='/')throw Error('Use only the origin for the API address.');
await mkdir(directory,{recursive:true});if((await readdir(directory)).length)throw Error('Choose an empty output directory.');
for(const name of await readdir(source)){
 if(!/\.(html|css|js|mjs|png|mp3|wav)$/.test(name)||name.startsWith('benchmark')||name==='network-config.js')continue;
 await copyFile(path.join(source,name),path.join(directory,name));
}
await writeFile(path.join(directory,'network-config.js'),'globalThis.PRAY_NETWORK=Object.freeze('+JSON.stringify({apiOrigin:api.origin,playUrl:play.href})+');\n');
await copyFile(new URL('./jam/opengame.json',import.meta.url),path.join(directory,'opengame.json'));
