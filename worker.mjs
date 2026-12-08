function sqlStore(db){return {
 async find(){const row=await db.prepare('SELECT code FROM rooms WHERE open=1 AND updated>? ORDER BY updated DESC LIMIT 1').bind(Date.now()-900000).first();return row?.code},
 async get(code){const row=await db.prepare('SELECT rev,data FROM rooms WHERE code=?').bind(code).first();return row&&{rev:row.rev,room:JSON.parse(row.data)}},
 async save(room,rev){const open=Number(room.public&&room.phase==='lobby'&&room.players.length>0&&room.players.length<5);
 const args=[Number.isFinite(open)?open:0,Date.now(),JSON.stringify(room),room.code];
 const q=rev===-1?db.prepare('INSERT OR IGNORE INTO rooms(open,updated,data,code,rev) SELECT ?,?,?,?,0 WHERE ?=0 OR NOT EXISTS(SELECT 1 FROM rooms WHERE open=1 AND updated>?)').bind(...args,open,Date.now()-900000):
 db.prepare('UPDATE rooms SET open=?,updated=?,data=?,rev=rev+1 WHERE code=? AND rev=?').bind(...args,rev);
 return (await q.run()).meta.changes===1;}
};}
export default {async fetch(request,env){const path=new URL(request.url).pathname;
 if(path.startsWith('/api/')){
  // Anonymous public game clients use explicit per-seat bearer tokens, never ambient cookies.
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'};
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  const result=await api(request,sqlStore(env.DB));
  for(const [key,value] of Object.entries(headers))result.headers.set(key,value);
  return result;
 }
 const file=path==='/'?'index.html':path.slice(1);
 if(!Object.hasOwn(assets,file))return new Response('Missing',{status:404});
 if(/\.(png|wav|mp3)$/.test(file))return new Response(Uint8Array.from(atob(assets[file]),c=>c.charCodeAt(0)),{headers:{'content-type':file.endsWith('.mp3')?'audio/mpeg':file.endsWith('.wav')?'audio/wav':'image/png'}});
 const mime=file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'text/javascript';
 return new Response(assets[file],{headers:{'content-type':mime+'; charset=utf-8','cache-control':'no-cache'}});
}};

