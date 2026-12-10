import {paintStrikes} from './ink-effects.js';
import {drawTroop} from './troops.js';
import {getTerrain} from './terrain.mjs';
import {balance} from './sim.mjs';
// Orthographic, geodesic terrain. All camera input and unit orders use unit vectors.
let championRenderer,loadingChampions=false;
function drawBattleChampion(ctx,entity,color,time){
  if(championRenderer){championRenderer(ctx,entity,color,time);return;}
  if(loadingChampions)return;
  loadingChampions=true;
  import('./champions.js').then(module=>{championRenderer=module.drawBattleChampion;})
    .catch(()=>{}).finally(()=>{loadingChampions=false;});
}
const TAU = Math.PI * 2;
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const unit = p => { const length = Math.hypot(...p) || 1; return p.map(x => x / length); };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const hash = value => {
  let h = 2166136261;
  for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
function random(seed) {
  let h = hash(seed);
  return () => { h = (Math.imul(1664525, h) + 1013904223) >>> 0; return h / 4294967296; };
}
function rgb(color, light = 1) {
  return 'rgb(' + color.map(v => Math.round(clamp(v * light, 0, 255))).join(',') + ')';
}
function polygon(ctx, points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i=1; i<points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = color; ctx.fill();
}
// The same heraldic mark identifies a city, a dropped bundle, and its cargo.
function ownerCrest(c,x,y,seat,color){
  c.save();c.translate(x,y);
  polygon(c,[[-4.6,-5.6],[4.6,-5.6],[4.6,1.1],[0,5.5],[-4.6,1.1]],'#1d292d',color);
  c.strokeStyle=color;c.lineWidth=1.35;c.beginPath();
  if(seat===0){c.moveTo(0,-3.1);c.lineTo(0,2.1);}
  else if(seat===1){c.moveTo(-2.5,1.2);c.lineTo(0,-2.8);c.lineTo(2.5,1.2);}
  else if(seat===2){c.moveTo(-2,-2.8);c.lineTo(2,1.5);c.moveTo(2,-2.8);c.lineTo(-2,1.5);}
  else if(seat===3){c.rect(-1.8,-2.6,3.6,3.4);}
  else{c.arc(0,-.8,1.8,0,Math.PI*2);}
  c.stroke();c.restore();
}
const soulColors={
 neutral:{fill:'#a0f9dc',shade:'#49b9ad',glow:'rgba(116,243,216,.17)'},
 friendly:{fill:'#f6d57b',shade:'#b79246',glow:'rgba(255,213,105,.20)'},
 enemy:{fill:'#ff655e',shade:'#ad263b',glow:'rgba(255,51,57,.32)'}
};
export function soulRelation(bundle,viewer){
 return bundle.originalOwner==null?'neutral':bundle.originalOwner===viewer?'friendly':'enemy';
}
function bundleMarker(c,x,y,bundle,players,carried,viewer){
  const seat=players.findIndex(p=>p.id===bundle.originalOwner);
  const relation=soulRelation(bundle,viewer),color=soulColors[relation].fill;
  const value=String(bundle.value);
  c.save();c.translate(x,y);
  c.font='bold 11px system-ui';c.textAlign='left';c.textBaseline='middle';
  const width=Math.ceil(c.measureText(value).width)+(seat>=0?25:14);
  c.translate(-width/2,0);
  c.fillStyle='#112527';c.fillRect(0,-7,width,14);
  c.strokeStyle=color;c.lineWidth=1;c.strokeRect(.5,-6.5,width-1,13);
  if(relation==='enemy'){
    polygon(c,[[2,-4],[6,-1],[10,-4],[8,2],[6,5],[4,2]],color);
  }else if(carried){
    c.strokeStyle='#c3f2d1';c.lineWidth=1.1;c.strokeRect(4,-4,5,4);
    polygon(c,[[2,-2],[10,-2],[10,4],[2,4]],'#8fc3a7');
  }else{
    polygon(c,[[3,0],[6,-4],[9,0],[6,4]],'#a0f9dc');
  }
  if(seat>=0)ownerCrest(c,16,0,seat,players[seat].color);
  c.fillStyle='#f4f9e8';c.fillText(value,seat>=0?23:12,0);
  c.restore();
  return width;
}
function manaStructure(c, captured, color) {
  ellipse(c,0,1,10,4,'#264c51');
  ellipse(c,0,0,8.5,2.9,'#74e3dd');
  polygon(c,[[-8,-1],[-6,-4],[1,-5],[6,-2],[2,0]],'#95b2ae');
  if(captured){
    polygon(c,[[-6,0],[-6,-5],[-3,-10],[-2,-19],[0,-23],[4,-18],[4,-9],[7,-4],[6,0],[0,2]],color);
    polygon(c,[[0,-23],[4,-18],[4,-9],[7,-4],[6,0],[1,1],[2,-9]],'#394b52');
    polygon(c,[[-2,-12],[0,-18],[2,-12],[0,-7]],'#aefff0');
  } else {
    polygon(c,[[-4,-8],[0,-18],[5,-10],[1,-4]],'#b1f3e7');
    polygon(c,[[0,-18],[5,-10],[1,-4]],'#60aaa9');
  }
}
const biomes = {
  humans: [131,158,76], dragons: [130,77,56], demons: [110,65,87],
  gnomes: [160,128,78], shapeshifters: [74,139,102]
};
const green = [97,142,87], forest = [70,120,87], hill = [151,151,101];
const beach = [177,167,116], shoal = [56,132,133], sea = [36,101,114], deep = [29,80,99];

function makeWorld(seed, playerCount) {
  const shared=getTerrain(seed,playerCount),rng=random(seed),terrain=[],props=[];
  for(const f of shared.faces){
    const {tri,p,land,height,wet,jitter}=f;
    let color;
    if(!land)color=height<-.35?deep:height<-.08?sea:shoal;
    else if(height<.11)color=beach;
    else if(height>.65)color=hill;
    else color=wet<-.18?forest:green;
    if(land && Math.abs(p[1])>.93)color=[178,192,173];
    // Trace the curved shared shoreline on the globe. Inland triangle edges
    // remain straight on screen to retain the faceted art style.
    const outline=[];
    for(let side=0;side<3;side++){
      const a=tri[side],b=tri[(side+1)%3];
      outline.push(a);
      if(shared.faces[f.edgeNeighbors[side]].land!==land){
        for(let i=1;i<4;i++)outline.push(unit(a.map((v,k)=>v*(4-i)+b[k]*i)));
      }
    }
    terrain.push({tri:outline,p,land,color,jitter});
    const roll=rng();
    if(land && f.homeDot<.988 && height>.14){
      if(height>.63 && roll<.30)props.push({p,type:'peak',scale:.045+rng()*.06,k:rng()});
      else if(wet<.3 && roll<.57)props.push({p,type:'grove',scale:.021+rng()*.025,k:rng()});
      else if(roll<.12)props.push({p,type:'stone',scale:.012+rng()*.018,k:rng()});
    }else if(!land && height<-.10 && roll<.06)props.push({p,type:'wave',scale:.024+rng()*.013,k:rng()});
  }
  return {terrain,props};
}
function tower(c,x,y,w,h,roof,royal) {
  polygon(c,[[x-w,y-h],[x,y-h+w*.36],[x,y+w*.38],[x-w,y]],'#c7c0a1');
  polygon(c,[[x,y-h+w*.36],[x+w,y-h],[x+w,y],[x,y+w*.38]],'#7b8376');
  polygon(c,[[x-w*1.2,y-h],[x,y-h-w*1.25],[x+w*1.2,y-h],[x,y-h+w*.4]],roof);
  polygon(c,[[x,y-h-w*1.25],[x+w*1.2,y-h],[x,y-h+w*.4]],'rgba(15,31,37,.29)');
  c.fillStyle='#273d40'; c.fillRect(x-w*.55,y-h*.7,w*.22,h*.27);
  if (royal) {
    c.fillStyle='#e4c383'; c.fillRect(x-.45,y-h-w*1.25-6,.9,7);
    polygon(c,[[x,y-h-w*1.25-6],[x+6,y-h-w*1.25-5],[x,y-h-w*1.25-2]],roof);
  }
}
function city(c,race,color) {
  if (race === 'dragons' || race === 'demons') {
    const wall = race === 'dragons' ? '#8a7160' : '#766278';
    polygon(c,[[-13,1],[-8,-9],[-5,-24],[0,-12],[5,-19],[7,-8],[14,0],[0,6]],wall);
    polygon(c,[[-5,-24],[-2,-1],[0,6],[0,-12]],'#464b53');
    polygon(c,[[5,-19],[4,-3],[10,1],[7,-8]],'#493f4b');
    polygon(c,[[-3,-3],[0,-10],[4,-3],[0,1]],color);
  } else if (race === 'shapeshifters') {
    polygon(c,[[-7,5],[-2,-7],[-4,-22],[0,-16],[6,-24],[4,-9],[9,3],[0,5]],'#846e55');
    for (const [x,y,s] of [[-7,-14,8],[6,-16,8],[0,-24,8]]) {
      polygon(c,[[x-s,y],[x-s*.4,y-s],[x+s*.55,y-s],[x+s,y],[x,y+s*.4]],'#91ab73');
      polygon(c,[[x,y+s*.4],[x+s*.55,y-s],[x+s,y]],'#526f52');
    }
    polygon(c,[[-3,-2],[0,-9],[3,-2],[0,2]],color);
  } else if (race === 'gnomes') {
    tower(c,-5,0,7,9,'#bc8964'); tower(c,6,-2,4,17,color,true);
    ellipse(c,-4,-11,6,4,'#c3965e'); ellipse(c,-4,-11,2.7,2,'#666b61');
  } else {
    tower(c,-6,-2,5,11,color); tower(c,1,-4,6,17,color,true); tower(c,8,1,4,11,color);
  }
}
function character(c,e,color,viewer) {
  const k = String(e.kind || '').toLowerCase();
  if (e.type === 'soul') {
    const palette=soulColors[soulRelation(e,viewer)];
    ellipse(c,0,-4,8,8,palette.glow);
    if(e.originalOwner!=null){
      polygon(c,[[-7,-6],[-5,-12],[-2,-5],[-5,-1]],palette.shade,palette.fill);
      polygon(c,[[2,-7],[6,-14],[8,-7],[5,0]],palette.fill,palette.shade);
    }
    polygon(c,[[-3,-4],[0,-11],[4,-4],[0,0]],palette.fill);
    polygon(c,[[0,-11],[4,-4],[0,0]],palette.shade);
  } else if (e.type === 'mob' && k==='ancient') {
    polygon(c,[[-10,0],[-9,-8],[-6,-14],[0,-16],[7,-12],[10,-6],[9,1],[4,2],[3,-2],[-3,-2],[-4,2]],'#838985');
    polygon(c,[[-6,-14],[0,-16],[7,-12],[1,-8]],'#b7af93');
    polygon(c,[[0,-16],[3,-22],[5,-14]],'#dec789');ellipse(c,3,-10,1.3,1,'#ffce75');
  } else if (e.type === 'mob') {
    polygon(c,[[-7,0],[-7,-5],[-3,-8],[3,-6],[6,-10],[8,-9],[7,-3],[3,-1],[2,2],[0,2],[0,-1],[-4,-1],[-5,2],[-7,2]],'#c7ad83');
    polygon(c,[[5,-8],[4,-13],[6,-11],[8,-13],[7,-8]],'#eee1b9');
  } else if (e.type === 'station' || /ram|walker|mortar/.test(k)) {
    ellipse(c,-4,0,3,3,'#242e30'); ellipse(c,4,0,3,3,'#242e30');
    polygon(c,[[-7,-2],[-5,-8],[4,-9],[8,-4],[6,-1],[-4,0]],color);
    polygon(c,[[-2,-8],[5,-14],[8,-12],[2,-6]],'#a8aba0');
  } else if (/wing|drake|fiend|imp|prowler/.test(k)) {
    polygon(c,[[-9,-3],[-4,-4],[-5,-12],[0,-8],[4,-9],[7,-13],[8,-6],[4,-2],[1,-1],[0,2],[-2,1],[-2,-2]],color);
    polygon(c,[[-4,-4],[-5,-12],[0,-8]],'#b4bc9c');
  } else {

    polygon(c,[[-5,1],[-3,-8],[0,-12],[4,-8],[6,1],[0,-1]],color);
    polygon(c,[[0,-11],[4,-8],[6,1],[0,-1]],'rgba(26,31,34,.26)');
    ellipse(c,0,-11,2.8,3,'#e4d6af');
    if(k==='longbow'||k==='rivet scout'){
      c.strokeStyle='#e5cfa0';c.lineWidth=1.2;c.beginPath();c.moveTo(4,-12);c.quadraticCurveTo(11,-9,5,-1);c.closePath();c.stroke();
    }else if(k==='warden'||k==='barkhide'){
      polygon(c,[[-7,-8],[-2,-9],[0,-6],[-1,-1],[-4,1],[-7,-2]],'#c8bb90');
    }
  }
}

export class Planet {
  constructor(canvas) {
    this.canvas=canvas; this.ctx=canvas.getContext('2d');
    this.layer=document.createElement('canvas');this.fog=document.createElement('canvas');
    this.lon=.24; this.lat=.24; this.magnification=1; this.quality='normal';
    this.entities=[]; this.painted=[]; this.routes=new Map(); this.refreshBasis();
    // Restoration clears pixels even when canvas dimensions and camera stay identical.
    const invalidate=()=>{this.cacheKey='';this.fogKey='';};
    for(const surface of [canvas,this.layer,this.fog])surface.addEventListener('contextrestored',invalidate);
    this.terrainContext=this.layer.getContext('2d');
    this.fogContext=this.fog.getContext('2d');
  }
  refreshBasis() {
    const a=this.lon,b=this.lat,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    this.forward=[sa*cb,sb,ca*cb]; this.right=[ca,0,-sa]; this.up=[-sa*sb,cb,-ca*sb];
    this.cacheKey='';
  }
  setQuality(q) { this.quality=q; this.cacheKey=''; }
  focus(p) { this.focusMotion=null; if (!p) return; this.lon=Math.atan2(p[0],p[2]); this.lat=Math.asin(clamp(p[1],-1,1)); this.refreshBasis(); }
  focusSmooth(p) {
    if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches){this.focus(p);return;}
    const angle=Math.atan2(p[0],p[2])-this.lon;
    this.focusMotion={start:performance.now(),lon:this.lon,lat:this.lat,dlon:Math.atan2(Math.sin(angle),Math.cos(angle)),dlat:Math.asin(clamp(p[1],-1,1))-this.lat};
  }
  rotate(dx,dy) { this.focusMotion=null; const r=this.r || 240; this.lon-=dx/r; this.lat=clamp(this.lat+dy/r,-Math.PI/2,Math.PI/2); this.refreshBasis(); }
  zoom(factor) { if (!(factor>0)) return; this.magnification=clamp(this.magnification*factor,.7,3.8); this.cacheKey=''; }
  screen(p) {
    const z=dot(p,this.forward);
    return {x:this.cx+this.r*dot(p,this.right), y:this.cy-this.r*dot(p,this.up), z, visible:z>=0};
  }
  pick(x,y) {
    const u=(x-this.cx)/this.r, v=(this.cy-y)/this.r, sq=1-u*u-v*v;
    const hit=this.painted.slice().reverse().find(s => ((x-s.x)/s.rx)**2+((y-s.y)/s.ry)**2 <= 1);
    if (hit) return {point:hit.entity.pos,entity:hit.entity};
    if (!(sq>=0)) return null;
    const w=Math.sqrt(sq);
    return {point:this.forward.map((n,i)=>n*w+this.right[i]*u+this.up[i]*v),entity:null};
  }
  layout() {
    const w=this.canvas.clientWidth || 800,h=this.canvas.clientHeight || 600;
    const dpr=this.quality==='low'?.85:Math.min(window.devicePixelRatio || 1,1.5);
    const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
    if(this.canvas.width!==bw || this.canvas.height!==bh){
      this.canvas.width=bw; this.canvas.height=bh;
      this.layer.width=bw; this.layer.height=bh; this.fog.width=Math.max(1,Math.ceil(w/3));this.fog.height=Math.max(1,Math.ceil(h/3));this.cacheKey='';this.fogKey='';
    }
    const lobby=this.canvas.dataset.view==='lobby'||this.canvas.classList.contains('lobby');
    this.w=w;this.h=h;this.dpr=dpr;
    this.cx=w*(lobby?(w<670?.60:.72):.50); this.cy=h*(lobby?(w<670?.30:.45):.50);
    this.r=lobby?Math.min(w*(w<670?.32:.25),h*.33,(w-this.cx)*.84,this.cy*.84):Math.min(w,h)*.42*this.magnification;
    this.lobby=lobby;
  }
  draw(state={},me,selectedIds=[]) {
    const motion=this.focusMotion;
    if(motion){
      const t=clamp((performance.now()-motion.start)/420,0,1),ease=t*t*(3-2*t);
      this.lon=motion.lon+motion.dlon*ease;this.lat=motion.lat+motion.dlat*ease;this.refreshBasis();
      if(t===1)this.focusMotion=null;
    }
    this.layout();
    const players=state.players || [];
    const signature=String(state.seed ?? 37)+'|'+players.length;
    if (signature!==this.worldKey) {
      this.worldKey=signature; this.world=makeWorld(state.seed ?? 37,players.length); this.cacheKey='';this.routes.clear();
    }
    const time=state.time || 0;
    const sources=[];
    const owners=new Map(players.map(p=>[p.id,p]));
    const source=(e,pos,race,age,fade=1)=>{
      const color=biomes[String(race).toLowerCase()];
      if(!color)return;
      const radius=Math.min(balance.biomeMax,balance.biomeInitial+Math.max(age,0)*balance.biomeGrowth);
      sources.push({id:e,pos,color,limit:Math.cos(radius),fade});
    };
    for(const p of players){
      if(p.home && p.alive!==false)source(p.id,p.home,p.race,time);
    }
    for(const e of state.entities || []){
      if(e.type==='conduit')source(e.id,e.pos,owners.get(e.owner)?.race,time-e.builtAt);
      if(e.type==='fountain' && e.faded && !e.claimed){
        const fade=1-(time-e.faded.at)/balance.fadeSeconds;
        if(fade>0)source(e.id,e.pos,e.faded.race,e.faded.at-e.faded.builtAt,Math.min(fade,1));
      }
    }
    const biomeKey=sources.map(s=>[s.id,s.color.join(','),s.limit.toFixed(3),s.fade.toFixed(1)].join('/')).join(';');
    if(this.territoryKey!==biomeKey || this.territoryWorld!==this.world){
      this.territoryKey=biomeKey;this.territoryWorld=this.world;
      for(const f of this.world.terrain){
        if(!f.land){f.tint=f.color;continue;}
        let best=-1,claim,ghost;
        for(const s of sources){
          const d=dot(f.p,s.pos);
          if(d<=s.limit)continue;
          if(s.fade<1){ghost=s;continue;}
          if(d>best){best=d;claim=s;}
        }
        f.tint=claim?.color || (ghost?f.color.map((v,i)=>v+(ghost.color[i]-v)*ghost.fade):f.color);
      }
    }
    const key=[this.lon,this.lat,this.r,this.cx,this.cy,this.quality,biomeKey].join(':');
    if (this.cacheKey!==key) { this.paintTerrain(); this.cacheKey=key; }
    const c=this.ctx;
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,this.canvas.width,this.canvas.height);c.drawImage(this.layer,0,0);
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    this.painted=[];
    const selection=selectedIds instanceof Set?selectedIds:new Set(selectedIds || []);
    this.entities=(state.entities || []).filter(e=>Array.isArray(e.pos)&&(!this.lobby||e.type==='city'));
    const myId=typeof me==='object'?me?.id:me;
    this.recallingHero=this.entities.find(e=>e.owner===myId && e.type==='champion' && e.recallUntil>time);
    if(!this.lobby && owners.get(myId)?.alive) {
      this.paintFog(this.entities.filter(e=>e.owner===myId),[this.lon,this.lat,this.r,this.cx,this.cy].join(':'));
      c.drawImage(this.fog,0,0,this.w,this.h);
    }
    const visible=this.entities.map(e=>({e,s:this.screen(e.pos)})).filter(o=>o.s.visible).sort((a,b)=>a.s.y-b.s.y);
    const scale=clamp(this.r/260,.6,2);
    if (!this.lobby) {
      for(const e of this.entities){
        const age=time-e.arrivalAt;
        if(e.departure && age>=0 && age<1 && this.screen(e.departure).visible){
          this.drawRange(e.departure,.015+.12*(1-age),'#b9e9ff');
        }
      }
      for (const marker of state.known || []) {
        if (marker.cleared || !marker.pos || this.entities.some(e=>e.id===marker.id || (e.type===marker.type && dot(e.pos,marker.pos)>.995))) continue;
        const s=this.screen(marker.pos); if(!s.visible)continue;
        c.save();c.translate(s.x,s.y);c.scale(scale,scale);c.globalAlpha=.65;
        if(marker.type==='city') tower(c,0,0,4,9,'#788c80',false);
        else if(marker.type==='fountain'){
          polygon(c,[[0,-13],[4,-8],[0,-2],[-4,-8]],'#607d7b','#aac2b4');
        }
        else {c.setLineDash([2,3]);c.strokeStyle='#dfd2ab';c.beginPath();c.ellipse(0,0,6,3,0,0,TAU);c.stroke();}
        c.restore();
      }
      const shownPosts=new Set();
      for (const {e} of visible) {
        if (e.goal && selection.has(e.id)) {
          const surface=getTerrain(state.seed,players.length);
          const goalKey=e.goal.join(',');
          let path=this.routes.get(e.id);
          if(!path || path.goal!==goalKey || time<path.time || time-path.time>.5){
            path={goal:goalKey,time,points:surface.route(e.pos,e.goal)};
            this.routes.set(e.id,path);
          }
          let origin=e.pos;
          for(const next of path.points){this.drawRoute(origin,next,'#f6e1aa',true);origin=next;}
        }else this.routes.delete(e.id);

        if(e.type==='champion' && e.recallUntil>time){
          this.drawRange(e.pos,balance.recallRadius,'#a4dcff');
        }
      }
      const selectedPosts=this.entities.filter(e=>selection.has(e.id)&&['city','conduit'].includes(e.type));
      for(const post of selectedPosts)shownPosts.add(post.id);
      for(const guard of this.entities){
        if(!guard.guardPost || (!selection.has(guard.id) && !selection.has(guard.guardPost)))continue;
        const post=this.entities.find(e=>e.id===guard.guardPost);
        if(!post)continue;
        this.drawRoute(guard.pos,post.pos,'#b4f0d7',true);
        shownPosts.add(post.id);
      }
      for(const id of shownPosts){
        const post=this.entities.find(e=>e.id===id);
        this.drawRange(post.pos,balance.guardRadius,'#ade0cd');
      }
    }
    for (const {e,s} of visible) {
      if(e.type==='fountain'&&e.claimed)continue;
      const player=owners.get(e.owner), color=player?.color || '#dec38e', cityType=e.type==='city';
      const size=scale*(cityType?1.2:1);
      if(cityType) this.cityRing(c,e.pos,color,.11);
      if(e.type==='conduit')this.cityRing(c,e.pos,color,.055);
      c.save();c.translate(s.x,s.y);c.scale(size,size);
      ellipse(c,1,1,cityType?14:6,cityType?4:2,'rgba(10,25,27,.43)');
      if(selection.has(e.id)) {
        c.strokeStyle='#fdf6c9'; c.lineWidth=1.6;c.beginPath();c.ellipse(0,1,cityType?17:9,cityType?7:4,0,0,TAU);c.stroke();
      }
      if(e.charge>state.time || e.shield>0 || e.frenzy>0){
        c.strokeStyle=e.shield>0?'#a9ddf0':'#ed966a';c.lineWidth=1.3;c.beginPath();c.arc(0,-4,10,0,TAU);c.stroke();
      }
      const actor=e.type==='champion'||e.type==='unit'||e.type==='mob'||e.type==='doctor';
      if(actor){
        c.save();
        // Lean the billboard's vertical axis toward the local surface normal at the limb.
        const tilt=Math.atan2(dot(e.pos,this.right),1.18+dot(e.pos,this.up));
        c.rotate(tilt);
        const forward=e.heading||[0,0,1];
        const dx=dot(forward,this.right),dy=-dot(forward,this.up);
        const side=dx*Math.cos(tilt)+dy*Math.sin(tilt),front=dy*Math.cos(tilt)-dx*Math.sin(tilt);
        const angle=Math.atan2(side,front/.30);
        e.renderTurn=(Math.round(angle*8/Math.PI)+16)%16;
      }
      if(e.type==='champion'){
        drawBattleChampion(c,e,color,state.time);
      }else if(cityType)city(c,String(player?.race).toLowerCase(),color);
      else if(e.type==='fountain'||e.type==='conduit')manaStructure(c,e.type==='conduit',color);
      else if((e.type!=='unit'&&e.type!=='mob'&&e.type!=='doctor')||!drawTroop(c,e,color,time))character(c,e,color,myId);
      if(actor)c.restore();
      if((cityType || e.type==='conduit') && player){
        const seat=players.findIndex(o=>o.id===e.owner);
        ownerCrest(c,13,-11,seat,color);
      }
      if ((e.hp<e.maxHp && e.hp>0) || selection.has(e.id) || e.type==='conduit') {
        const y=cityType?-34:e.type==='conduit'?-26:e.type==='champion'?-22:-16;
        c.fillStyle='rgba(11,24,26,.9)'; c.fillRect(-8,y,16,2.5);
        c.fillStyle=color; c.fillRect(-8,y,16*clamp(e.hp/e.maxHp || 0,0,1),2.5);
      }
      if(cityType && myId===e.owner) {
        polygon(c,[[-2,-39],[0,-36],[2,-39]],'#fae7ae');
      }
      if(e.progress>0){
        c.strokeStyle='#a3f7d5';c.lineWidth=2;c.beginPath();c.arc(0,-7,10,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,e.progress/1.25));c.stroke();
      }
      if(e.type==='fountain' && e.builder){
        const progress=clamp(1-(e.finishAt-time)/balance.buildSeconds,0,1);
        c.strokeStyle=owners.get(e.builder)?.color || '#fff1b4';c.lineWidth=2;
        c.beginPath();c.arc(0,-10,10,-Math.PI/2,-Math.PI/2+TAU*progress);c.stroke();
        c.setLineDash([2,2]);c.strokeRect(-6,-16,12,15);c.setLineDash([]);
      }
      if(e.type==='unit' && e.owner===myId){
        const h=this.recallingHero;
        if(h && !e.guardPost && dot(h.pos,e.pos)>Math.cos(balance.recallRadius)){
          c.strokeStyle='#a4dcff';c.lineWidth=1.5;c.beginPath();c.ellipse(0,1,9.5,3.5,0,0,TAU);c.stroke();
        }
      }
      if(e.guardPost || e.isGuard){
        polygon(c,[[4.5,-13],[13,-13],[13,-8],[8.8,-4],[4.5,-8]],e.onPost?'#bdeadd':'#435c67','#e7eece');
        c.fillStyle=e.onPost?'#477060':'#dcebd5';c.fillRect(8,-11,1.5,4);
      }
      if(e.recallUntil>time){
        const progress=clamp(1-(e.recallUntil-time)/balance.recallSeconds,0,1);
        c.strokeStyle='#ccf4ff';c.lineWidth=2;c.beginPath();c.arc(0,-9,13,-Math.PI/2,-Math.PI/2+TAU*progress);c.stroke();
      }
      const age=time-(e.arrivalAt??e.spawnAt??-10);
      if(age>=0 && age<1){
        c.globalAlpha=1-age;c.strokeStyle=e.arrivalAt!=null?'#b9e9ff':'#ebd99b';c.lineWidth=2;
        c.beginPath();c.ellipse(0,0,4+age*15,2+age*6,0,0,TAU);c.stroke();c.globalAlpha=1;
      }
      c.restore();
      const structure=cityType || e.type==='conduit' || e.type==='fountain';
      this.painted.push({entity:e,x:s.x,y:s.y-(structure?10:5)*size,rx:(structure?14:10)*size,ry:(structure?17:10)*size});
    }
    if(!this.lobby)paintStrikes(this,state.strikes||[],time);
    for(const {e,s} of visible){
      const carried=!!e.cargo,bundle=carried?e.cargo:e;
      if(!carried && (e.type!=='soul'||e.originalOwner==null))continue;
      if(!(bundle.value>0))continue;
      const y=s.y-(carried?(e.type==='champion'?39:25):24)*scale;
      if(carried&&e.type==='doctor'){
        const glow=1+Math.sin(time*5)*.15;
        ellipse(c,s.x,y+9*scale,5*scale*glow,6*scale*glow,'rgba(115,244,224,.45)');
        polygon(c,[[s.x,y+4*scale],[s.x+3*scale,y+9*scale],[s.x,y+14*scale],[s.x-3*scale,y+9*scale]],'#cdfff2');
      }
      const width=bundleMarker(c,s.x,y,bundle,players,carried,myId);
      this.painted.push({entity:e,x:s.x,y,rx:width*.56,ry:8});
    }
  }
  paintFog(allies,terrainKey) {
    const cache=terrainKey+allies.map(e=>e.pos.map(v=>Math.round(v*100)).join(',')+e.kind).join('|');
    if(cache===this.fogKey)return;
    this.fogKey=cache;
    const c=this.fogContext,r=this.r;
    c.setTransform(this.fog.width/this.w,0,0,this.fog.height/this.h,0,0);c.clearRect(0,0,this.w,this.h);
    ellipse(c,this.cx,this.cy,r,r,'rgba(8,23,31,.38)');
    c.save();c.globalCompositeOperation='destination-out';
    for(const e of allies) {
      const angle=e.type==='city'?.8:e.kind==='Rivet Scout'?.95:.64;
      const s=this.screen(e.pos);
      if(s.z < -Math.sin(angle))continue;
      // The orthographic image of a spherical cap is an ellipse; around the
      // horizon the far boundary follows the edge of the visible hemisphere.
      const radial=Math.atan2(s.y-this.cy,s.x-this.cx);
      const delta=Math.acos(clamp(s.z,-1,1));
      const outer=Math.sin(Math.min(delta+angle,Math.PI/2));
      const inner=Math.sin(delta-angle);
      const center=(outer+inner)*r/2,rx=Math.max(1,(outer-inner)*r/2),ry=r*Math.sin(angle);
      c.save();c.translate(this.cx+Math.cos(radial)*center,this.cy+Math.sin(radial)*center);
      c.rotate(radial);c.scale(rx,ry);
      const g=c.createRadialGradient(0,0,.7,0,0,1);
      g.addColorStop(0,'#000');g.addColorStop(1,'transparent');ellipse(c,0,0,1,1,g);c.restore();
    }
    c.restore();
  }
  drawRoute(a,b,color='#f6e1aa',dashed=true) {
    const angle=Math.acos(clamp(dot(a,b),-1,1));
    if(angle<.001)return;
    const helper=Math.abs(a[1])>.95?[1,0,0]:[0,1,0];
    const vector=angle>Math.PI-.0001?helper:b;
    const along=unit(vector.map((n,i)=>n-dot(a,vector)*a[i]));
    const parts=Math.max(2,Math.ceil(angle*25));
    const c=this.ctx;c.save();c.beginPath();let drawing=false;
    for(let i=0;i<=parts;i++){
      const t=i*angle/parts,s=this.screen(a.map((v,k)=>v*Math.cos(t)+along[k]*Math.sin(t)));
      if(s.visible){if(drawing)c.lineTo(s.x,s.y);else c.moveTo(s.x,s.y);drawing=true;}else drawing=false;
    }
    c.strokeStyle=color;c.lineWidth=dashed?1.3:2.2;if(dashed)c.setLineDash([3,4]);c.stroke();c.restore();
  }
  drawRange(point,radius,color='#a4dcff') { this.cityRing(this.ctx,point,color,radius); }
  cityRing(c,p,color,angle) {
    const t=unit(Math.abs(p[1])>.95?[0,p[2],-p[1]]:[-p[2],0,p[0]]);
    const u=[p[1]*t[2]-p[2]*t[1],p[2]*t[0]-p[0]*t[2],p[0]*t[1]-p[1]*t[0]];
    let drawing=false;
    c.save();c.beginPath();
    for(let i=0;i<=32;i++){
      const a=i*TAU/32,v=p.map((n,k)=>n*Math.cos(angle)+(t[k]*Math.cos(a)+u[k]*Math.sin(a))*Math.sin(angle));
      const s=this.screen(v);
      if(s.visible){if(drawing)c.lineTo(s.x,s.y);else c.moveTo(s.x,s.y);drawing=true;}else drawing=false;
    }
    c.strokeStyle=color;c.lineWidth=1.6;c.globalAlpha=.85;c.stroke();c.restore();
  }
  decoration(c,type) {
      if(type==='grove') {
        for(const [tx,ty,n] of [[-.34,-.03,.66],[.35,-.02,.74],[0,.12,1]]){
          c.save();c.translate(tx,ty);c.scale(n,n);
          polygon(c,[[-.32,0],[0,-1.15],[.38,0],[0,.11]],'#2e6957');
          polygon(c,[[0,-1.15],[.38,0],[0,.11]],'#24534c');
          polygon(c,[[-.27,-.29],[0,-1.15],[0,-.22]],'#538564');
          c.restore();
        }
      }else if(type==='peak'){
        polygon(c,[[-.78,0],[-.36,-.29],[.07,-1.10],[.58,-.18],[.77,0],[.10,.15]],'#beb8a0');
        polygon(c,[[.07,-1.10],[.58,-.18],[.77,0],[.10,.15],[-.06,-.32]],'#777e78');
        polygon(c,[[-.21,-.59],[.07,-1.10],[.34,-.61],[.10,-.69],[.03,-.60],[-.07,-.72]],'#e5e3d1');
      }else if(type==='stone'){
        polygon(c,[[-.6,0],[-.3,-.55],[.25,-.49],[.52,0],[.14,.14]],'#b3ad94');
        polygon(c,[[.25,-.49],[.52,0],[.14,.14],[.06,-.28]],'#818879');
      }else{
        polygon(c,[[-.8,0],[-.18,-.13],[.72,-.05],[.12,.02]],'rgba(164,210,195,.48)');
      }
  }
  paintTerrain() {
    const c=this.terrainContext,r=this.r,x=this.cx,y=this.cy;
    c.setTransform(this.dpr,0,0,this.dpr,0,0); c.clearRect(0,0,this.w,this.h);
    const glow=c.createRadialGradient(x,y,r*.93,x,y,r*1.18);
    glow.addColorStop(0,'rgba(147,211,171,0)');glow.addColorStop(.29,'rgba(124,202,174,.20)');glow.addColorStop(1,'rgba(92,173,152,0)');
    ellipse(c,x,y,r*1.18,r*1.18,glow);
    ellipse(c,x,y,r,r,'#336475');
    c.save();c.beginPath();c.arc(x,y,r,0,TAU);c.clip();
    c.lineJoin='round';c.lineWidth=.65;
    const batches=new Map();
    for(const f of this.world.terrain) {
      const z=dot(f.p,this.forward);
      if(z<-.045)continue;
      const light=(.92 + .16*dot(f.p,this.up)-.18*dot(f.p,this.right)+.03*z)*f.jitter;
      const color=rgb(f.tint,Math.round(light*24)/24);
      let path=batches.get(color);
      if(!path){path=new Path2D();batches.set(color,path);}
      const first=f.tri[0];
      path.moveTo(x+r*dot(first,this.right),y-r*dot(first,this.up));
      for(let i=1;i<f.tri.length;i++){
        const v=f.tri[i];path.lineTo(x+r*dot(v,this.right),y-r*dot(v,this.up));
      }
      path.closePath();
    }
    for(const [color,path] of batches){
      c.fillStyle=c.strokeStyle=color;c.fill(path);c.stroke(path);
    }
    const shade=c.createRadialGradient(x-r*.43,y-r*.46,r*.18,x-r*.22,y-r*.28,r*1.45);
    shade.addColorStop(0,'rgba(246,241,173,.09)');shade.addColorStop(.54,'rgba(17,57,66,0)');shade.addColorStop(1,'rgba(3,20,34,.65)');
    ellipse(c,x,y,r,r,shade);
    c.restore();
    const visible=this.world.props.map(p=>({p,s:this.screen(p.p)})).filter(({s})=>s.z>.04).sort((a,b)=>a.s.y-b.s.y);
    for(const {p,s} of visible){
      if(this.quality==='low' && p.k<.35)continue;
      const h=p.scale*r*(.78+.22*s.z),tilt=(s.x-x)/r*.72;
      c.save();c.translate(s.x,s.y);c.rotate(tilt);c.scale(h,h);
      this.decoration(c,p.type);
      c.restore();
    }
  }
}
