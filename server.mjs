import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {api,memoryStore} from './api.mjs';
const store=memoryStore();
const types={mp3:'audio/mpeg',wav:'audio/wav',png:'image/png',html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css'};
const server=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/api/')){
 let body='';for await(const chunk of req){body+=chunk;if(body.length>12000){res.writeHead(413).end();return;}}
 const result=await api(new Request(url,{headers:req.headers,method:req.method,body:body||undefined}),store);
 res.writeHead(result.status,Object.fromEntries(result.headers)).end(await result.text());return;
 }
 const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(!/^[\w-]+\.(html|js|mjs|css|png|wav|mp3)$/.test(path)){res.writeHead(404).end();return;}
 const file=await readFile(new URL('./dist/'+path,import.meta.url));
 res.writeHead(200,{'content-type':types[path.split('.').pop()]}).end(file);
 }catch{res.writeHead(404).end();}
});
server.listen(Number(process.env.PORT)||8080,process.env.HOST||'0.0.0.0',()=>console.log('Pray and Prey listening on http://localhost:'+server.address().port));

