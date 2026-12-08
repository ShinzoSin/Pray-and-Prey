let worker,sequence=0;
const pending=new Map();
export function practiceRequest(path,body,session){
  let restore;
  if(!worker){
    worker=new Worker(new URL('./practice.mjs',import.meta.url),{type:'module'});
    if(path!=='enter')restore=JSON.parse(sessionStorage.getItem('pray-practice')||'null');
    if(restore?.code!==session?.code)restore=null;
    worker.onmessage=({data})=>{
      const call=pending.get(data.id);
      if(!call)return;
      pending.delete(data.id);
      if(data.checkpoint){
        try{sessionStorage.setItem('pray-practice',JSON.stringify(data.checkpoint));}catch{}
      }
      if(data.error)call.reject(Object.assign(Error(data.error),{status:data.status}));
      else call.resolve(data.result);
    };
    worker.onerror=()=>{
      for(const call of pending.values())call.reject(Error('Practice simulation could not start.'));
      pending.clear();worker.terminate();worker=null;
    };
  }
  const id=++sequence;
  const result=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));
  worker.postMessage({id,path,body,restore});
  if(path==='leave')return result.then(value=>{
    worker.terminate();worker=null;sessionStorage.removeItem('pray-practice');return value;
  });
  return result;
}
