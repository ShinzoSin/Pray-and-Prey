/** Seeded spherical navigation mesh. The renderer paints these exact triangles. */
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n);};
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const middle=(a,b)=>unit(a.map((v,i)=>v+b[i]));
const valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&Math.hypot(...p)>.1;
const edgeKey=(a,b)=>a<b?a+','+b:b+','+a;

export function capitalHomes(count){
  if(count===2)return [[1,0,0],[-1,0,0]];
  if(count===4)return [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(unit);
  const ring=Array.from({length:3},(_,i)=>[Math.cos(i*2*Math.PI/3),0,Math.sin(i*2*Math.PI/3)]);
  return count===5?[...ring,[0,1,0],[0,-1,0]]:ring;
}

// The same icosphere and face adjacency can be reused by every match.
function makeTopology(){
  const g=(1+Math.sqrt(5))/2;
  const vertices=[[-1,g,0],[1,g,0],[-1,-g,0],[1,-g,0],
    [0,-1,g],[0,1,g],[0,-1,-g],[0,1,-g],[g,0,-1],[g,0,1],[-g,0,-1],[-g,0,1]].map(unit);
  const bases=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],
    [11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const faces=[],edges=new Map(),midpoints=new Map();
  function split(a,b){
    const key=edgeKey(a,b);
    if(!midpoints.has(key)){midpoints.set(key,vertices.length);vertices.push(middle(vertices[a],vertices[b]));}
    return midpoints.get(key);
  }
  function triangle(ids,depth){
    const tri=ids.map(i=>vertices[i]),p=unit(tri[0].map((v,i)=>v+tri[1][i]+tri[2][i]));
    const planes=tri.map((v,i)=>unit(cross(v,tri[(i+1)%3])));
    const node={tri,p,planes};
    if(depth){
      const [a,b,c]=ids,ab=split(a,b),bc=split(b,c),ca=split(c,a);
      node.children=[[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]].map(face=>triangle(face,depth-1));
    } else {
      node.id=faces.length;node.neighbors=[];node.edgeNeighbors=[];node.radius=Math.max(...tri.map(v=>angle(v,p)));faces.push(node);
      for(let i=0;i<3;i++){
        const j=(i+1)%3,key=edgeKey(ids[i],ids[j]),other=edges.get(key);
        if(!other){edges.set(key,{node,side:i});continue;}
        const portal=middle(tri[i],tri[j]);
        node.edgeNeighbors[i]=other.node.id;other.node.edgeNeighbors[other.side]=node.id;
        node.neighbors.push({id:other.node.id,portal});other.node.neighbors.push({id:node.id,portal});
      }
    }
    return node;
  }
  const roots=bases.map(face=>triangle(face,3));
  function best(nodes,p){
    let found=nodes[0],score=-Infinity;
    for(const node of nodes){
      const n=node.planes;
      const margin=Math.min(dot(n[0],p),dot(n[1],p),dot(n[2],p));
      if(margin>1e-11)return node;
      if(margin>score){score=margin;found=node;}
    }
    return found;
  }
  function locate(p){
    let t=best(roots,p);
    while(t.children)t=best(t.children,p);
    return t.id;
  }
  return {faces,locate};
}
let topology;
const cache=new Map();
export function getTerrain(seed,playerCount){
  const count=Math.max(2,Math.min(5,Math.trunc(playerCount)||2));
  const key=String(seed)+'/'+count;
  if(!cache.has(key)){
    topology??=makeTopology();
    if(cache.size>=12)cache.delete(cache.keys().next().value);
    cache.set(key,makeTerrain(Number(seed)>>>0,count));
  }
  return cache.get(key);
}

function makeTerrain(seed,count){
  const homes=capitalHomes(count);
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const phase=Array.from({length:5},()=>rand()*2*Math.PI);
  const faces=topology.faces.map(base=>{
    const [x,y,z]=base.p;
    const noise=Math.sin(x*4.8+y*1.4+z*2.7+phase[0])*.38+
      Math.sin(x*1.2-y*4.3+z*4.1+phase[1])*.35+Math.cos(x*5.3+y*4.3-z*1.4+phase[2])*.25+
      Math.sin(y*10+z*7+phase[3])*.13;
    const homeDot=Math.max(...homes.map(h=>dot(h,base.p)));
    const opening=homeDot>=Math.cos(.64+base.radius);
    const height=opening?Math.max(.14,noise+.12):noise+.12;
    return {...base,land:opening||height>.035,height,wet:Math.sin(y*5+z*4+x*3+phase[4]),homeDot,jitter:.93+rand()*.13};
  });
  function flood(from){
    const seen=new Set([from]),queue=[from];
    for(let i=0;i<queue.length;i++)for(const {id} of faces[queue[i]].neighbors){
      if(!faces[id].land||seen.has(id))continue;
      seen.add(id);queue.push(id);
    }
    return seen;
  }
  const root=topology.locate(homes[0]);
  let mainland=flood(root);
  for(const h of homes.slice(1)){
    const target=topology.locate(h);
    if(mainland.has(target))continue;
    // Carve the shortest bridge to the existing mainland from this capital's component.
    const starts=[...flood(target)],queue=[...starts];
    const parent=new Int32Array(faces.length).fill(-2);
    for(const id of starts)parent[id]=-1;
    let reached=-1;
    for(let i=0;i<queue.length&&reached<0;i++)for(const {id} of faces[queue[i]].neighbors){
      if(parent[id]!==-2)continue;
      parent[id]=queue[i];
      if(mainland.has(id)){reached=id;break;}
      queue.push(id);
    }
    for(let id=reached;id>=0;id=parent[id]){
      for(const adjacent of [id,...faces[id].neighbors.map(n=>n.id)]){
        faces[adjacent].land=true;faces[adjacent].height=Math.max(.12,faces[adjacent].height);
      }
    }
    mainland=flood(root);
  }
  for(const f of faces)if(!mainland.has(f.id)){f.land=false;f.height=Math.min(f.height,0);}
  const coasts=[],waterFaces=faces.filter(f=>!f.land);
  for(const f of faces.filter(f=>f.land)){
    for(const edge of f.neighbors){
      const water=faces[edge.id];
      if(water.land)continue;
      const [a,b]=f.tri.filter(v=>water.tri.includes(v));
      const normal=unit(cross(a,b));
      coasts.push({a,b,normal,from:cross(normal,a),to:cross(b,normal)});
    }
  }
  function landFace(p){
    if(!valid(p))return -1;
    const face=faces[topology.locate(p)];
    if(face.land)return face.id;
    if(!face.planes.some(n=>Math.abs(dot(n,p))<1e-10))return -1;
    // Coast edges belong to land. On an exact vertex the dry incident face
    // need not share a whole edge with the face selected by the hierarchy.
    const contains=f=>f.land&&f.planes.every(n=>dot(n,p)>=-1e-10);
    for(const n of face.neighbors)if(contains(faces[n.id]))return n.id;
    if(face.planes.filter(n=>Math.abs(dot(n,p))<1e-10).length>=2)return faces.findIndex(contains);
    return -1;
  }
  function isLand(p){return landFace(p)!==-1;}
  function clearance(p,radius=0){
    if(!isLand(p))return false;
    if(radius<=0)return true;
    const sin=Math.sin(radius),cos=Math.cos(radius);
    for(const edge of coasts){
      if(dot(p,edge.a)>cos||dot(p,edge.b)>cos)return false;
      // Test the perpendicular foot only when it lies on the finite coastal arc.
      if(dot(p,edge.from)>=0&&dot(p,edge.to)>=0&&Math.abs(dot(p,edge.normal))<sin)return false;
    }
    return true;
  }
  function nearestLand(p,radius=0){
    if(!valid(p))return null;
    if(clearance(p,radius))return [...p];
    const sorted=faces.filter(f=>f.land).sort((a,b)=>dot(b.p,p)-dot(a.p,p));
    return sorted.find(f=>clearance(f.p,radius))?.p.slice()??null;
  }
  function direct(a,b){
    const from=landFace(a),to=landFace(b);
    if(from<0||to<0)return false;
    const separation=dot(a,b);
    if(separation<-.9999999)return false;
    if(separation>.99999999999||from===to)return true;
    const mid=middle(a,b),maxDistance=angle(a,b)/2;
    const bound=Math.cos(maxDistance+.12); // Leaf circumradii are below 0.10 radians.
    // On a minor great-circle arc, normalized linear interpolation traces the
    // same points as slerp. Clip the unnormalized chord to water half-spaces.
    for(const f of waterFaces){
      if(dot(f.p,mid)<bound)continue;
      let lo=0,hi=1;
      for(let side=0;side<3;side++){
        const n=f.planes[side],start=dot(n,a),end=dot(n,b);
        if(Math.abs(start)<1e-11&&Math.abs(end)<1e-11){
          // A shared dry/wet coastline is navigable; a seam between two
          // water faces is still open water, including on equatorial routes.
          if(faces[f.edgeNeighbors[side]].land){lo=1;hi=0;break;}
          continue;
        }
        if(start<0&&end<0){lo=1;hi=0;break;}
        if(start<0)lo=Math.max(lo,start/(start-end));
        if(end<0)hi=Math.min(hi,start/(start-end));
      }
      if(hi-lo>1e-10)return false;
    }
    return true;
  }
  function route(a,b){
    if(!isLand(a)||!isLand(b))return [];
    if(direct(a,b))return [[...b]];
    const source=landFace(a),goal=landFace(b);
    const parent=new Int32Array(faces.length).fill(-1),portals=new Array(faces.length),queue=[source];
    parent[source]=source;
    for(let i=0;i<queue.length&&parent[goal]<0;i++)for(const n of faces[queue[i]].neighbors){
      if(!faces[n.id].land||parent[n.id]>=0)continue;
      parent[n.id]=queue[i];portals[n.id]=n.portal;queue.push(n.id);
    }
    if(parent[goal]<0)return [];
    const raw=[[...b]];
    for(let id=goal;id!==source;id=parent[id])raw.push(portals[id]);
    raw.reverse();
    const result=[];let anchor=a;
    for(let i=0;i<raw.length;){
      let end=i;
      while(end+1<raw.length&&direct(anchor,raw[end+1]))end++;
      result.push([...raw[end]]);anchor=raw[end];i=end+1;
    }
    return result;
  }
  return {homes,faces,isLand,clearance,nearestLand,direct,route};
}
