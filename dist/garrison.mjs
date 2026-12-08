import {getTerrain} from './terrain.mjs';

export const guardSettings=Object.freeze({
  radius:.26,detection:.51,cityFootprint:.058,conduitFootprint:.043,stationFootprint:.026,
  readyRange:.118,formationRadius:.095,retaliateSeconds:5
});
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const inside=(a,b,r)=>dot(a,b)>=Math.cos(r)-1e-10;
const postOf=(r,e)=>r.entities.find(s=>s.id===e.guardPost&&s.hp>0&&s.owner===e.owner);
function around(p,r,a){
  const u=norm(cross(p,Math.abs(p[1])<.9?[0,1,0]:[1,0,0])),v=cross(p,u);
  return p.map((x,i)=>x*Math.cos(r)+(u[i]*Math.cos(a)+v[i]*Math.sin(a))*Math.sin(r));
}
function toward(a,b,d){
  const gap=angle(a,b);
  if(gap<=d||gap<1e-9)return [...b];
  const t=Math.sin(d)/Math.sin(gap),s=Math.sin(gap-d)/Math.sin(gap);
  return norm(a.map((x,i)=>s*x+t*b[i]));
}
function footprint(e){
  if(e.type==='city')return guardSettings.cityFootprint;
  if(e.type==='conduit')return guardSettings.conduitFootprint;
  if(e.type==='station')return guardSettings.stationFootprint;
  return 0;
}
const areas=new WeakMap();
function areaFor(r,post){
  const terrain=getTerrain(r.seed,r.players.length);
  const nearby=r.entities.filter(s=>s.hp>0&&footprint(s)&&inside(s.pos,post.pos,guardSettings.radius+.10));
  const key=nearby.map(s=>s.id+'/'+s.pos.join(',')).join('|');
  let map=areas.get(r);if(!map){map=new Map();areas.set(r,map);}
  let area=map.get(post.id);
  if(area?.key!==key){
    const obstacles=nearby.map(s=>({pos:s.pos,radius:footprint(s)}));
    area={post,terrain,obstacles,key,grid:null};map.set(post.id,area);
  }
  return area;
}
function validEnd(area,pos){
  return inside(pos,area.post.pos,guardSettings.radius)&&area.terrain.isLand(pos)&&
    area.obstacles.every(o=>!inside(pos,o.pos,o.radius));
}
function clears(a,b,o){
  const ab=dot(a,b),pa=dot(o.pos,a),pb=dot(o.pos,b),limit=Math.cos(o.radius);
  if(pb>=limit)return false;
  // Legacy or newly built structures can overlap an occupant. Only an
  // outward segment may leave an overlap; a route may never dive through it.
  if(pa>=limit)return pb<pa && pb-ab*pa<=1e-10;
  if(pb<=ab*pa||pa<=ab*pb)return true; // closest point is an endpoint
  const axis=cross(a,b),length=Math.hypot(...axis);
  return length<1e-10||Math.abs(dot(axis,o.pos))/length>=Math.sin(o.radius)-1e-10;
}
function safeSegment(area,a,b){
  // Spherical caps less than a hemisphere are geodesically convex. Checking
  // both endpoints keeps the entire minor arc inside the leash.
  return validEnd(area,b)&&area.terrain.direct(a,b)&&area.obstacles.every(o=>clears(a,b,o));
}
// A local polar grid provides alternate routes on either side of a structure
// or coastal inlet. Every edge, including the first and last, is checked against
// the authoritative land mesh and the same solid footprints.
function gridFor(area){
  if(area.grid)return area.grid;
  const nodes=[],rings=5,sectors=18;
  for(let i=0;i<rings;i++)for(let j=0;j<sectors;j++){
    const r=.071+(guardSettings.radius-.074)*i/(rings-1);
    const p=around(area.post.pos,r,2*Math.PI*j/sectors);
    nodes.push({p,valid:validEnd(area,p),edges:[]});
  }
  for(let i=0;i<rings;i++)for(let j=0;j<sectors;j++){
    const index=i*sectors+j,n=nodes[index];if(!n.valid)continue;
    const others=[[i,(j+1)%sectors]];
    if(i<rings-1)for(const d of [-1,0,1])others.push([i+1,(j+d+sectors)%sectors]);
    for(const [row,col] of others){
      const k=row*sectors+col,m=nodes[k];
      if(m.valid&&safeSegment(area,n.p,m.p)){n.edges.push(k);m.edges.push(index);}
    }
  }
  area.grid=nodes;return nodes;
}
function pathTo(area,from,to){
  if(!validEnd(area,to))return [];
  if(safeSegment(area,from,to))return [[...to]];
  const grid=gridFor(area),queue=[],prev=new Int16Array(grid.length).fill(-2);
  const nearest=grid.map((n,i)=>({n,i,d:dot(from,n.p)})).filter(o=>o.n.valid).sort((a,b)=>b.d-a.d);
  for(const {n,i} of nearest){
    if(safeSegment(area,from,n.p)){queue.push(i);prev[i]=-1;if(queue.length===4)break;}
  }
  for(let i=0;i<queue.length;i++){
    const index=queue[i],n=grid[index];
    if(safeSegment(area,n.p,to)){
      const result=[[...to]];
      for(let j=index;j>=0;j=prev[j])result.push([...grid[j].p]);
      result.reverse();
      // The grid connects nearby rings conservatively. Remove intermediate
      // nodes visible from the current position so re-planning midway
      // through an edge cannot steer the guard back to its previous node.
      let start=from;const trimmed=[];
      for(let next=0;next<result.length;){
        let end=result.length-1;
        while(end>next&&!safeSegment(area,start,result[end]))end--;
        trimmed.push(result[end]);start=result[end];next=end+1;
      }
      return trimmed;
    }
    for(const j of n.edges)if(prev[j]===-2){prev[j]=index;queue.push(j);}
  }
  return [];
}
function candidates(area,from,to,reach){
  if(!reach)return [to];
  const options=[to];
  if(inside(from,to,reach)&&validEnd(area,from))return [from];
  options.push(toward(to,from,reach*.98),toward(to,area.post.pos,reach*.98));
  for(const scale of [.96,.58])for(let j=0;j<16;j++)options.push(around(to,reach*scale,j*Math.PI/8));
  return options.filter(p=>validEnd(area,p)&&inside(p,to,reach)).sort((a,b)=>dot(b,from)-dot(a,from));
}
export function guardRoute(r,unit,dest,reach=0){
  const post=postOf(r,unit);
  if(!post||!Array.isArray(dest)||!inside(unit.pos,post.pos,guardSettings.radius))return [];
  const area=areaFor(r,post);
  for(const p of candidates(area,unit.pos,dest,reach)){
    const path=pathTo(area,unit.pos,p);if(path.length)return path;
  }
  return [];
}
function consume(r,e,path,budget){
  let moved=false;
  while(budget>0&&path.length){
    const next=path[0],gap=angle(e.pos,next);
    if(gap<=budget){e.pos=[...next];path.shift();budget-=gap;}
    else {e.pos=toward(e.pos,next,budget);budget=0;}
    if(gap>1e-6)moved=true;
  }
  if(moved)e.lastMove=r.time;
}
function formation(r,e,post){
  const sentries=r.entities.filter(u=>u.guardPost===post.id&&u.hp>0).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const slot=Math.max(0,sentries.findIndex(u=>u.id===e.id));
  const phase=slot*Math.PI*(3-Math.sqrt(5)),area=areaFor(r,post);
  for(let i=0;i<24;i++){
    const p=around(post.pos,guardSettings.formationRadius+.006*(slot%3),phase+i*.3);
    if(validEnd(area,p))return p;
  }
  return null;
}
function joinPost(r,e,post,dest,budget){
  if(!dest)return;
  if(inside(e.pos,post.pos,guardSettings.radius)){
    const path=guardRoute(r,e,dest);
    if(path.length)consume(r,e,path,budget);
    return;
  }
  // On the initial march the outer leash starts at first entry. Advance only
  // as far as its boundary, then use the footprint-checked duty routes.
  const t=getTerrain(r.seed,r.players.length);
  const path=t.route(e.pos,dest);
  if(!path.length)return;
  let previous=e.pos;
  for(const [i,next] of path.entries()){
    const gap=angle(previous,next);
    if(gap<1e-9){previous=next;continue;}
    const ab=dot(previous,next);
    const tangent=norm(next.map((v,k)=>v-ab*previous[k]));
    const peak=Math.max(0,Math.min(gap,Math.atan2(dot(post.pos,tangent),dot(post.pos,previous))));
    if(inside(toward(previous,next,peak),post.pos,guardSettings.radius)){
      let lo=0,hi=peak;
      for(let n=0;n<22;n++){const m=(lo+hi)/2;if(inside(toward(previous,next,m),post.pos,guardSettings.radius))hi=m;else lo=m;}
      path.splice(i,path.length-i,toward(previous,next,hi));break;
    }
    previous=next;
  }
  consume(r,e,path,budget);
}
const attackable=(e,o)=>o&&o.hp>0&&o.owner!==e.owner&&['unit','champion','city','conduit','station','mob'].includes(o.type);
export function localGuardOrder(r,e,c,target,point,range=.12){
  const post=postOf(r,e);
  if(!post||!e.onPost)return false;
  if(c.action==='hold'){
    e.guardPoint=[...e.pos];e.guardCommand='hold';e.guardState='holding';
  }else if(c.action==='move'||c.action==='attackMove'){
    if(!point||!guardRoute(r,e,point).length)return false;
    e.guardPoint=[...point];e.guardCommand=c.action;e.guardState='repositioning';
  }else if(c.action==='attack'){
    if(!attackable(e,target)||!inside(target.pos,post.pos,guardSettings.detection)||
       !guardRoute(r,e,target.pos,range).length)return false;
    e.guardManual=target.id;e.guardCommand='attack';e.guardState='intercepting';
  }else return false;
  if(c.action!=='attack')delete e.guardManual;
  e.mode=c.action;e.target=null;e.goal=null;
  return true;
}
function rank(r,e,post,target){
  if(target.id===e.guardManual)return 0;
  const recent=v=>r.time-(v.hit??-Infinity)<=guardSettings.retaliateSeconds;
  if(post.lastAttacker===target.id&&recent(post))return 1;
  if(r.entities.some(o=>o.guardPost===post.id&&o.hp>0&&o.lastAttacker===target.id&&recent(o)))return 2;
  return 3;
}
export function guardDecision(r,e,range,dt,speed,canTarget){
  const post=postOf(r,e);
  if(!post){delete e.guardPost;delete e.guardPoint;delete e.guardManual;delete e.guardCommand;delete e.guardState;e.goal=e.target=null;e.onPost=false;return null;}
  if(!inside(e.pos,post.pos,guardSettings.radius))e.onPost=false;
  const budget=Math.max(0,dt*speed);
  if(!e.onPost){
    const dest=formation(r,e,post);e.goal=dest;e.target=null;e.guardState='approaching';
    if(!inside(e.pos,post.pos,guardSettings.readyRange)||!validEnd(areaFor(r,post),e.pos)){
      joinPost(r,e,post,dest,budget);return null;
    }
    e.onPost=true;
  }
  let anchor=e.guardPoint||formation(r,e,post);
  if(anchor&&!validEnd(areaFor(r,post),anchor)){delete e.guardPoint;anchor=formation(r,e,post);}
  if(e.guardCommand==='move'&&anchor&&angle(e.pos,anchor)>.008){
    const path=guardRoute(r,e,anchor);
    if(path.length){e.guardState='repositioning';e.goal=anchor;e.target=null;consume(r,e,path,budget);return null;}
    delete e.guardPoint;
  }
  if(e.guardCommand==='move')e.guardCommand='defend';
  const hold=e.guardCommand==='hold';
  const threats=r.entities.filter(t=>attackable(e,t)&&inside(post.pos,t.pos,guardSettings.detection)&&canTarget(e,t))
    .map(t=>({t,priority:rank(r,e,post,t),distance:angle(e.pos,t.pos)}))
    .sort((a,b)=>a.priority-b.priority||Number(b.distance<=range)-Number(a.distance<=range)||(a.distance>range&&b.distance>range?Number(b.t.id===e.target)-Number(a.t.id===e.target):0)||a.distance-b.distance||String(a.t.id).localeCompare(String(b.t.id)));
  for(const {t,distance} of threats){
    if(distance<=range){e.guardState='engaging';e.target=t.id;e.goal=null;return t;}
    if(hold)continue;
    const path=guardRoute(r,e,t.pos,range*.985);
    if(!path.length)continue;
    e.goal=path.at(-1);e.target=t.id;consume(r,e,path,budget);
    const ready=inside(e.pos,t.pos,range);e.guardState=ready?'engaging':'intercepting';
    return ready?t:null;
  }
  if(e.guardManual&&!threats.some(s=>s.t.id===e.guardManual))delete e.guardManual;
  e.target=null;e.goal=null;e.guardState=hold?'holding':'guarding';
  if(!hold&&anchor&&angle(e.pos,anchor)>.007){
    const path=guardRoute(r,e,anchor);
    if(path.length){e.guardState=e.guardCommand==='attackMove'?'repositioning':'returning';e.goal=anchor;consume(r,e,path,budget);}
  }
  return null;
}
