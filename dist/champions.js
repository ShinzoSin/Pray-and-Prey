import {Mesh} from './mesh.js';
// Original faceted meshes use Y up and face +Z. Each face belongs to a rigid rig part.
const meshCache = new Map();
const loaders = {
  Humans: () => import('./champion-Humans.js'),
  Dragons: () => import('./champion-Dragons.js'),
  Demons: () => import('./champion-Demons.js'),
  Gnomes: () => import('./champion-Gnomes.js'),
  Shapeshifters: () => import('./champion-Shapeshifters.js')
};
export const skillDuration = 1.35;
const numericColor = new Map();
function channels(color) {
  if (!numericColor.has(color)) {
    const hex = color.slice(1);
    const full = hex.length === 3 ? [...hex].map(c => c+c).join('') : hex;
    const n = parseInt(full,16);
    numericColor.set(color,[n >> 16 & 255,n >> 8 & 255,n & 255]);
  }
  return numericColor.get(color);
}
const clamp = v => Math.max(0, Math.min(v,1));
export {Mesh};
export async function loadChampion(race){
  let entry=meshCache.get(race);
  if(!entry&&loaders[race]){
    entry={};meshCache.set(race,entry);
    entry.ready=loaders[race]().then(({default:build})=>{
      const mesh=new Mesh();build(mesh,false);entry.mesh=mesh;
      if(race==='Shapeshifters'){const guard=new Mesh();build(guard,true);entry.guard=guard;}
      return mesh;
    }).catch(error=>{meshCache.delete(race);throw error;});
  }
  return entry?.ready;
}

function posed(v,bone,race,t){
  if(t<0||t>1)return v;
  let [x,y,z]=v;
  const wave=Math.sin(Math.PI*t), early=Math.sin(Math.PI*clamp(t/.55));
  if(race==='Humans'){
    if(bone==='standard')y+=wave*.47;
    const rear=wave*.30*(bone==='hindleg'?clamp((y-.22)/1.12):1);
    if(bone==='foreleg'){
      const tuck=clamp((1.16-y)/.95)*wave;
      y+=.40*tuck;z-=.23*tuck;
    }
    const h=y-.94,d=z+.73;
    y=.94+h*Math.cos(rear)+d*Math.sin(rear);
    z=-.73+d*Math.cos(rear)-h*Math.sin(rear);
  }else if(race==='Dragons'){
    const crouch=Math.sin(Math.PI*clamp(t/.30));
    const lift=Math.sin(Math.PI*clamp((t-.24)/.58));
    const land=Math.sin(Math.PI*clamp((t-.82)/.18));
    if(bone==='wing'){
      const span=clamp((Math.abs(x)-.42)/1.72);
      const sweep=.24*crouch-.76*Math.sin(Math.PI*clamp((t-.24)/.43))+.27*land;
      const pivot=1.56,h=y-pivot;
      const d=Math.abs(x)-.42,angle=sweep*(.62+.38*span);
      x=Math.sign(x)*(.42+d*Math.cos(angle)-h*Math.sin(angle));
      y=pivot+d*Math.sin(angle)+h*Math.cos(angle);
    }
    if(bone==='neck'||bone==='jaw')y-=crouch*.23*clamp(z/2);
    if(bone==='jaw')y-=.15*(crouch+lift)*clamp((z-1.24)/.8);
    if(bone.startsWith('tail')){
      const delay=Number(bone.slice(-1))*.055;
      const follow=Math.sin(Math.PI*clamp((t-.24-delay)/.53));
      y+=.25*follow*(Math.abs(z)-.8);x+=.11*follow*(Math.abs(z)-.8);
    }
    if(bone==='legs')z-=lift*.22*clamp(1-y);
    y=y*(1-crouch*.13-land*.11)+lift*.69;
  }else if(race==='Demons'){
    if(bone==='claw'){x*=1-early*.42;y+=early*.44;z+=early*.20;}
    y+=wave*.07;
  }else if(race==='Gnomes'){
    if(bone==='tool'){z+=wave*.48;y-=wave*.31;}
    y*=1-wave*.11;
  }else if(race==='Shapeshifters'){
    y*=1-wave*.23;x*=1+wave*.17;
  }
  return [x,y,z];
}

export function paintChampion(ctx,race,color,options={}){
  const {yaw=.46,scale=1,guard=false,elapsed=-1,stride=-1}=options;
  const t=elapsed/skillDuration,active=t>=0&&t<=1;
  const entry=meshCache.get(race);
  if(!entry?.mesh){if(!entry)loadChampion(race).catch(()=>{});return false;}
  const mesh=(guard&&entry.guard)||entry.mesh;
  const from=race==='Shapeshifters'&&active?(guard?entry.mesh:entry.guard):null;
  const morph=clamp((t-.06)/.86);
  const blend=morph*morph*(3-2*morph);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=.96,st=.28;
  const project=([x,y,z])=>{
    const forward=z*cy-x*sy;
    return [(x*cy+z*sy)*scale,(-y*ct+forward*st)*scale,forward*ct+y*st];
  };
  const lit=[], projected=new Map();
  const projectVertex=(v,bone,other)=>{
    const cached=projected.get(v);
    if(cached?.bone===bone)return cached.point;
    const vertex=other?v.map((n,i)=>other[i]+(n-other[i])*blend):v;
    let posedVertex=posed(vertex,bone,race,t);
    if(race==='Shapeshifters'&&!active&&stride>=0){
      let [x,y,z]=posedVertex;
      const phase=stride*Math.PI*2;
      if(bone.startsWith('fore')||bone.startsWith('hind')){
        const fore=bone.startsWith('fore');
        const swing=Math.sin(phase+(fore?Math.PI:0)+(bone.endsWith('Left')?(guard?Math.PI:.84):0));
        const pivot=fore?(guard?2.36:1.12):(guard?1.55:.93);
        const weight=clamp((pivot-y)/pivot);
        z+=swing*weight*(guard?.33:.43);
        y+=Math.max(0,swing)*weight*(guard?.10:.17);
      }
      posedVertex=[x,y+.065*Math.abs(Math.sin(phase)),z];
    }
    if(race!=='Shapeshifters'&&!active&&stride>=0){
      let [x,y,z]=posedVertex;const wave=Math.sin(stride*Math.PI*2);
      const horse=race==='Humans',dragon=race==='Dragons';
      const leg=horse?bone.endsWith('leg'):dragon?bone==='legs':y<(race==='Gnomes'?.5:1);
      if(leg){const swing=wave*Math.sign(x)*(horse&&bone==='hindleg'||dragon&&z<0?-1:1);
        const weight=clamp(1-y/(horse?1.21:dragon?1:race==='Gnomes'?.50:1));
        z+=swing*weight*.46;y+=Math.max(0,swing)*weight*.18;}
      if(dragon&&bone==='wing')y+=wave*.44*Math.max(0,Math.abs(x)-.42);
      posedVertex=[x,y+.065*Math.abs(wave),z];
    }
    const point=project(posedVertex);
    projected.set(v,{bone,point});
    return point;
  };
  for(const [index,face] of mesh.faces.entries()){
    const points=face.verts.map((v,j)=>projectVertex(v,face.bone,from?.faces[index].verts[j]));
    const a=points[0],b=points[1],c=points[2];
    const bx=(b[0]-a[0])/scale,by=(a[1]-b[1])/scale,bz=b[2]-a[2];
    const cx=(c[0]-a[0])/scale,cy=(a[1]-c[1])/scale,cz=c[2]-a[2];
    const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx;
    const sign=nz<0?-1:1;
    const light=.76+.32*sign*(-nx*.37+ny*.74+nz*.45)/(Math.hypot(nx,ny,nz)||1);
    const rgb=channels(face.color==='team'?color:face.color);
    const fill='rgb('+rgb.map(v=>Math.round(Math.min(255,v*light))).join(',')+')';
    lit.push({points,fill,depth:points.reduce((n,p)=>n+p[2],0)/points.length});
  }
  lit.sort((a,b)=>a.depth-b.depth);
  ctx.save();
  function ring(x,y,r,stroke){
    ctx.beginPath();ctx.ellipse(x*scale,-y*scale,r*scale,r*scale*.27,0,0,Math.PI*2);
    ctx.lineWidth=Math.max(1,scale*.022);ctx.strokeStyle=stroke;ctx.stroke();
  }
  for(const {points,fill} of lit){
    ctx.beginPath();ctx.moveTo(...points[0].slice(0,2));
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  if(active){
    if(race==='Humans'&&t>.46){
      const [x,y]=project(posed([.40,3.5,.18],'standard',race,t));
      const release=(t-.46)/.54;
      ctx.globalAlpha=1-release;
      ring(x/scale,-y/scale,.025+release*.82,'#fff0ad');
    }
    if(race==='Dragons'&&t>.80){ctx.globalAlpha=(1-t)*5;ring(0,0,.28+(t-.80)*4,'#f6ddab');}
    if(race==='Demons'){
      const r=t<.52?1.1*(1-t/.52):1.7*(t-.52)/.48;
      ctx.globalAlpha=Math.sin(Math.PI*t);
      for(let i=0;i<6;i++){const a=i*Math.PI/3+t;ctx.fillStyle='#ff9894';ctx.beginPath();ctx.arc(Math.cos(a)*r*scale,(-1.5+Math.sin(a)*r*.4)*scale,Math.max(1,.052*scale),0,Math.PI*2);ctx.fill();}
    }
    if(race==='Gnomes'){
      const unfold=clamp(t/.7);ctx.fillStyle='#ac9868';ctx.fillRect(scale*.64,-scale*.26,scale*.47,scale*.20);
      for(const s of [-1,1]){ctx.strokeStyle='#c0ceb5';ctx.lineWidth=Math.max(1,scale*.048);ctx.beginPath();ctx.moveTo(.88*scale,-.21*scale);ctx.lineTo((.88+.32*s*unfold)*scale,0);ctx.stroke();}
      ring(.88,.27,.17*unfold,'#7cf0db');
    }
    if(race==='Shapeshifters'){ctx.globalAlpha=waveAlpha(t);ring(0,.15,.9*waveAlpha(t)+.14,'#c3e39a');}
  }
  ctx.restore();return true;
}
function waveAlpha(t){return Math.sin(t*Math.PI);}
// Conservative orthographic bounds include all turns, cast poses and effects.
// The flying tail and banner pulse remain inside the same fixed sprite frame.
const bounds={
  Humans:[1.9,4.70,.54], Dragons:[3.30,3.69,.73], Demons:[1.78,3.05,.43],
  Gnomes:[1.43,1.95,.43], Shapeshifters:[1.76,3.40,.49]
};
export function championFrame(race,w,h){
  const [radius,above,below]=bounds[race];
  const padding=Math.min(12,.045*Math.min(w,h));
  const scale=Math.min((w-2*padding)/(radius*2),(h-2*padding)/(above+below));
  return {x:w*.5,y:h*.5+(above-below)*scale*.5,scale};
}
// Pack combat poses into one bounded backing store shared by all five factions.
const frames=new Map(),columns=8,rows=6,frameWidth=180,frameHeight=146;
let atlas,atlasContext;
function ensureAtlas(){
  if(atlas)return;
  atlas=document.createElement('canvas');
  atlas.width=columns*frameWidth;atlas.height=rows*frameHeight;
  atlasContext=atlas.getContext('2d');
  atlas.addEventListener('contextrestored',()=>frames.clear());
}
export function drawBattleChampion(ctx,e,color,time){
  const elapsed=Number.isFinite(e.castAt)?time-e.castAt:-1;
  const frame=elapsed>=0&&elapsed<skillDuration?Math.floor(elapsed*12):-1;
  const running=frame<0&&e.walkAt!=null&&time-e.walkAt<.35;
  const stride=running?Math.floor((e.walkDistance||0)*110+(parseInt(String(e.id).slice(1),10)||0))%8:-1;
  const turn=e.renderTurn??2;
  const key=[e.kind,color,Boolean(e.guard),frame,stride,turn].join('/');
  if(!meshCache.get(e.kind)?.mesh){loadChampion(e.kind).catch(()=>{});return;}
  ensureAtlas();
  const fit=championFrame(e.kind,frameWidth,frameHeight);
  let slot=frames.get(key);
  if(slot===undefined){
    if(frames.size<columns*rows)slot=frames.size;
    else{
      const oldest=frames.keys().next().value;
      slot=frames.get(oldest);frames.delete(oldest);
    }
    const x=slot%columns*frameWidth,y=Math.floor(slot/columns)*frameHeight;
    atlasContext.clearRect(x,y,frameWidth,frameHeight);
    atlasContext.save();atlasContext.translate(x+fit.x,y+fit.y);
    paintChampion(atlasContext,e.kind,color,{yaw:turn*Math.PI/8,scale:fit.scale,guard:e.guard,elapsed:frame/12,stride:stride/8});
    atlasContext.restore();
  }else frames.delete(key);
  frames.set(key,slot);
  ctx.drawImage(atlas,slot%columns*frameWidth,Math.floor(slot/columns)*frameHeight,frameWidth,frameHeight,
    -fit.x/4,-fit.y/4,frameWidth/4,frameHeight/4);
}
