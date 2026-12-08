// Orthographic, geodesic terrain. All camera input and unit orders use unit vectors.
const TAU = Math.PI * 2;
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const unit = p => { const length = Math.hypot(...p) || 1; return p.map(x => x / length); };
const midpoint = (a, b) => unit(a.map((n, i) => n + b[i]));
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
const biomes = {
  humans: [131,158,76], dragons: [130,77,56], demons: [110,65,87],
  gnomes: [160,128,78], shapeshifters: [74,139,102]
};
const green = [97,142,87], forest = [70,120,87], hill = [151,151,101];
const beach = [177,167,116], shoal = [56,132,133], sea = [36,101,114], deep = [29,80,99];

function makeWorld(seed, players) {
  const rng = random(seed);
  const phases = Array.from({length:8}, () => rng()*TAU);
  const pins = players.filter(p => Array.isArray(p.home));
  const golden = (1 + Math.sqrt(5))/2;
  const verts = [[-1,golden,0],[1,golden,0],[-1,-golden,0],[1,-golden,0],
    [0,-1,golden],[0,1,golden],[0,-1,-golden],[0,1,-golden],
    [golden,0,-1],[golden,0,1],[-golden,0,-1],[-golden,0,1]].map(unit);
  let faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],
    [11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
    [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(f => f.map(i => verts[i]));
  for (let step = 0; step < 3; step++) {
    const next = [];
    for (const [a,b,c] of faces) {
      const ab = midpoint(a,b), bc = midpoint(b,c), ca = midpoint(c,a);
      next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);
    }
    faces = next;
  }
  const terrain = [], props = [];
  for (const tri of faces) {
    const p = unit(tri[0].map((v,i) => v+tri[1][i]+tri[2][i]));
    const [x,y,z] = p;
    const n = Math.sin(x*4.8+y*1.4+z*2.7+phases[0])*.38 +
      Math.sin(x*1.2-y*4.3+z*4.1+phases[1])*.35 +
      Math.cos(x*5.3+y*4.3-z*1.4+phases[2])*.25 +
      Math.sin(y*10+z*7+phases[3])*.13;
    let influence = -1, owner = null;
    for (const pin of pins) {
      const d = dot(pin.home,p);
      if (d > influence) { influence = d; owner = pin; }
    }
    const level = Math.max(n+.12, (influence-.88)*4.2);
    const wet = Math.sin(y*5+z*4+x*3+phases[4]);
    let color;
    if (level < -.35) color = deep;
    else if (level < -.08) color = sea;
    else if (level < .035) color = shoal;
    else if (level < .11) color = beach;
    else if (level > .65) color = hill;
    else color = wet < -.18 ? forest : green;
    if (Math.abs(y) > .93 && level > .035) color = [178,192,173];
    const jitter = .93+rng()*.13;
    terrain.push({tri,p,color,jitter,influence,biome:biomes[String(owner?.race).toLowerCase()]});
    const roll = rng();
    if (influence < .988 && level > .14) {
      if (level > .63 && roll < .30) props.push({p,type:'peak',scale:.045+rng()*.06,k:rng()});
      else if (wet < .3 && roll < .57) props.push({p,type:'grove',scale:.021+rng()*.025,k:rng()});
      else if (roll < .12) props.push({p,type:'stone',scale:.012+rng()*.018,k:rng()});
    } else if (level < -.10 && roll < .06) props.push({p,type:'wave',scale:.024+rng()*.013,k:rng()});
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
function character(c,e,color) {
  const k = String(e.kind || '').toLowerCase();
  if (e.type === 'soul') {
    ellipse(c,0,-4,7,7,'rgba(116,243,216,.17)');
    polygon(c,[[-3,-4],[0,-11],[4,-4],[0,0]],'#a0f9dc');
    polygon(c,[[0,-11],[4,-4],[0,0]],'#49b9ad');
  } else if (e.type === 'mob' && k==='ancient') {
    polygon(c,[[-10,0],[-9,-8],[-6,-14],[0,-16],[7,-12],[10,-6],[9,1],[4,2],[3,-2],[-3,-2],[-4,2]],'#838985');
    polygon(c,[[-6,-14],[0,-16],[7,-12],[1,-8]],'#b7af93');
    polygon(c,[[0,-16],[3,-22],[5,-14]],'#dec789');ellipse(c,3,-10,1.3,1,'#ffce75');
  } else if (e.type === 'mob') {
    polygon(c,[[-7,0],[-7,-5],[-3,-8],[3,-6],[6,-10],[8,-9],[7,-3],[3,-1],[2,2],[0,2],[0,-1],[-4,-1],[-5,2],[-7,2]],'#c7ad83');
    polygon(c,[[5,-8],[4,-13],[6,-11],[8,-13],[7,-8]],'#eee1b9');
  } else if(e.type==='champion' && k==='dragons'){
    polygon(c,[[-12,-3],[-4,-6],[-8,-17],[-1,-12],[1,-7],[5,-12],[6,-19],[8,-16],[11,-18],[10,-11],[6,-9],[4,-3],[1,-1],[1,2],[-2,2],[-3,-2]],color);
    polygon(c,[[-8,-17],[-1,-12],[1,-7],[-3,-11]],'#eed9a3');
    polygon(c,[[2,-9],[2,-15],[6,-19],[5,-12]],'#738d80');
  } else if(e.type==='champion' && k==='demons'){
    polygon(c,[[-8,-7],[-5,-11],[-2,-12],[-5,-18],[-2,-17],[0,-14],[2,-14],[6,-18],[5,-13],[4,-10],[8,-7],[5,-2],[2,-4],[4,2],[-5,2],[-3,-5],[-6,-3]],color);
    polygon(c,[[-5,-18],[-2,-17],[0,-14],[-2,-13]],'#e4c189');
    ellipse(c,2,-10,1.5,.7,'#f0d47e');
  } else if(e.type==='champion' && k==='gnomes'){
    polygon(c,[[-6,0],[-6,-7],[-3,-9],[-3,-13],[0,-17],[4,-13],[4,-9],[7,-7],[6,0]],color);
    polygon(c,[[-3,-8],[4,-9],[2,-3],[0,-2]],'#dfd2ad');
    c.fillStyle='#c8a46c';c.fillRect(6,-11,1.6,12);polygon(c,[[4,-14],[11,-14],[11,-10],[5,-10]],'#a3aca4');
  } else if (e.type === 'station' || /ram|walker|mortar/.test(k)) {
    ellipse(c,-4,0,3,3,'#242e30'); ellipse(c,4,0,3,3,'#242e30');
    polygon(c,[[-7,-2],[-5,-8],[4,-9],[8,-4],[6,-1],[-4,0]],color);
    polygon(c,[[-2,-8],[5,-14],[8,-12],[2,-6]],'#a8aba0');
  } else if (/wing|drake|fiend|imp|prowler/.test(k)) {
    polygon(c,[[-9,-3],[-4,-4],[-5,-12],[0,-8],[4,-9],[7,-13],[8,-6],[4,-2],[1,-1],[0,2],[-2,1],[-2,-2]],color);
    polygon(c,[[-4,-4],[-5,-12],[0,-8]],'#b4bc9c');
  } else if(e.type==='champion' && k==='shapeshifters') {
    const s=e.guard?1.3:.88;c.scale(s,s);
    polygon(c,[[-9,-5],[-12,-11],[-8,-9],[-5,-7],[2,-8],[5,-14],[6,-10],[9,-13],[9,-7],[5,-3],[4,2],[1,2],[1,-2],[-5,-2],[-6,2],[-8,2]],color);
    if(e.guard)polygon(c,[[-7,-8],[-6,-14],[-4,-11],[-1,-15],[1,-9]],'#9fb487');
  } else {
    const hero = e.type === 'champion';
    polygon(c,[[-5,1],[-3,-8],[0,-12],[4,-8],[6,1],[0,-1]],color);
    polygon(c,[[0,-11],[4,-8],[6,1],[0,-1]],'rgba(26,31,34,.26)');
    ellipse(c,0,-11,2.8,3,'#e4d6af');
    if (hero) {
      polygon(c,[[-3,-13],[-4,-17],[-1,-15],[0,-18],[2,-15],[4,-17],[3,-13]],'#f9d988');
      polygon(c,[[5,-2],[8,-13],[9,-14],[9,-10],[6,-2]],'#e5e9d3');
    }else if(k==='longbow'||k==='rivet scout'){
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
    this.entities=[]; this.painted=[]; this.sprites=new Map(); this.refreshBasis();
  }
  refreshBasis() {
    const a=this.lon,b=this.lat,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    this.forward=[sa*cb,sb,ca*cb]; this.right=[ca,0,-sa]; this.up=[-sa*sb,cb,-ca*sb];
    this.cacheKey='';
  }
  setQuality(q) { this.quality=q; this.cacheKey=''; }
  focus(p) { if (!p) return; this.lon=Math.atan2(p[0],p[2]); this.lat=Math.asin(clamp(p[1],-1,1)); this.refreshBasis(); }
  rotate(dx,dy) { const r=this.r || 240; this.lon-=dx/r; this.lat=clamp(this.lat+dy/r,-Math.PI/2,Math.PI/2); this.refreshBasis(); }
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
    const dpr=Math.min(window.devicePixelRatio || 1,this.quality==='low'?1:1.5);
    const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
    if(this.canvas.width!==bw || this.canvas.height!==bh){
      this.canvas.width=bw; this.canvas.height=bh;
      this.layer.width=bw; this.layer.height=bh; this.fog.width=bw;this.fog.height=bh;this.cacheKey='';this.fogKey='';
    }
    const lobby=this.canvas.dataset.view==='lobby'||this.canvas.classList.contains('lobby');
    this.w=w;this.h=h;this.dpr=dpr;
    this.cx=w*(lobby?(w<670?.60:.72):.50); this.cy=h*(lobby?(w<670?.30:.45):.50);
    this.r=(lobby?Math.min(w*(w<670?.32:.25),h*.33):Math.min(w,h)*.42)*this.magnification;
    this.lobby=lobby;
  }
  draw(state={},me,selectedIds=[]) {
    this.layout();
    const players=state.players || [];
    const signature=String(state.seed ?? 37)+'|'+players.map(p=>[p.id,p.race,p.home?.join(',')].join('/')).join(';');
    if (signature!==this.worldKey) {
      this.worldKey=signature; this.world=makeWorld(state.seed ?? 37,players); this.cacheKey='';
    }
    const biomeStep=Math.min(25,Math.floor((state.time || 0)/10));
    const key=[this.lon,this.lat,this.r,this.cx,this.cy,this.quality,biomeStep].join(':');
    if (this.cacheKey!==key) { this.paintTerrain(biomeStep); this.cacheKey=key; }
    const c=this.ctx;
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,this.canvas.width,this.canvas.height);c.drawImage(this.layer,0,0);
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    this.painted=[];
    const selection=selectedIds instanceof Set?selectedIds:new Set(selectedIds || []);
    const owners=new Map(players.map(p=>[p.id,p]));
    this.entities=(state.entities || []).filter(e=>Array.isArray(e.pos));
    const myId=typeof me==='object'?me?.id:me;
    if(!this.lobby && owners.get(myId)?.alive) {
      this.paintFog(this.entities.filter(e=>e.owner===myId),key);
      c.drawImage(this.fog,0,0,this.w,this.h);
    }
    const visible=this.entities.map(e=>({e,s:this.screen(e.pos)})).filter(o=>o.s.visible).sort((a,b)=>a.s.y-b.s.y);
    const scale=clamp(this.r/260,.6,2);
    if (!this.lobby) {
      for (const marker of state.known || []) {
        if (!marker.pos || this.entities.some(e=>e.id===marker.id || (e.type===marker.type && dot(e.pos,marker.pos)>.995))) continue;
        const s=this.screen(marker.pos); if(!s.visible)continue;
        c.save();c.translate(s.x,s.y);c.scale(scale,scale);c.globalAlpha=.65;
        if(marker.type==='city') tower(c,0,0,4,9,'#788c80',false);
        else {c.setLineDash([2,3]);c.strokeStyle='#dfd2ab';c.beginPath();c.ellipse(0,0,6,3,0,0,TAU);c.stroke();
          if(marker.recovery>0){c.fillStyle='#ffebbe';c.font='12px system-ui';c.textAlign='center';c.fillText(Math.ceil(marker.recovery)+'s',0,15);}}
        c.restore();
      }
      for (const {e} of visible) {
        if (e.goal && selection.has(e.id)) this.drawRoute(e.pos,e.goal,'#f6e1aa',true);
        if (e.beam && state.time-e.fired<.26) this.drawRoute(e.pos,e.beam,'#f9d79a',false);
      }
    }
    for (const {e,s} of visible) {
      const player=owners.get(e.owner), color=player?.color || '#dec38e', cityType=e.type==='city';
      const size=scale*(cityType?1.2:1);
      if(cityType) this.cityRing(c,e.pos,color,.11);
      c.save();c.translate(s.x,s.y);c.scale(size,size);
      ellipse(c,1,1,cityType?14:6,cityType?4:2,'rgba(10,25,27,.43)');
      if(selection.has(e.id)) {
        c.strokeStyle='#fdf6c9'; c.lineWidth=1.6;c.beginPath();c.ellipse(0,1,cityType?17:9,cityType?7:4,0,0,TAU);c.stroke();
      }
      if(e.charge>state.time || e.shield>0 || e.frenzy>0){
        c.strokeStyle=e.shield>0?'#a9ddf0':'#ed966a';c.lineWidth=1.3;c.beginPath();c.arc(0,-4,10,0,TAU);c.stroke();
      }
      const key=[e.type,e.kind,color,e.guard===true].join('|');
      let sprite=this.sprites.get(key);
      if(!sprite){
        sprite=document.createElement('canvas');sprite.width=120;sprite.height=114;
        const paint=sprite.getContext('2d');paint.setTransform(3,0,0,3,60,96);
        if(cityType)city(paint,String(player?.race).toLowerCase(),color);
        else character(paint,e,color);
        this.sprites.set(key,sprite);
      }
      c.drawImage(sprite,-20,-32,40,38);
      if(cityType && player){
        const seat=players.findIndex(o=>o.id===e.owner);
        c.save();c.translate(13,-11);
        polygon(c,[[-4,-5],[4,-5],[4,1],[0,5],[-4,1]],'#273a38');
        c.strokeStyle=color;c.lineWidth=1.4;c.beginPath();
        if(seat===0){c.moveTo(0,-3);c.lineTo(0,2);}
        else if(seat===1){c.moveTo(-2,1);c.lineTo(0,-2);c.lineTo(2,1);}
        else if(seat===2){c.moveTo(-2,-3);c.lineTo(2,1);c.moveTo(2,-3);c.lineTo(-2,1);}
        else if(seat===3){c.rect(-1.5,-2.5,3,3);}
        else{c.arc(0,-.8,1.7,0,TAU);}
        c.stroke();c.restore();
      }
      if ((e.hp<e.maxHp && e.hp>0) || selection.has(e.id)) {
        const y=cityType?-34:e.type==='champion'?-22:-16;
        c.fillStyle='rgba(11,24,26,.9)'; c.fillRect(-8,y,16,2.5);
        c.fillStyle=color; c.fillRect(-8,y,16*clamp(e.hp/e.maxHp || 0,0,1),2.5);
      }
      if(cityType && myId===e.owner) {
        polygon(c,[[-2,-39],[0,-36],[2,-39]],'#fae7ae');
      }
      if(e.progress>0){
        c.strokeStyle='#a3f7d5';c.lineWidth=2;c.beginPath();c.arc(0,-7,10,-Math.PI/2,-Math.PI/2+TAU*Math.min(1,e.progress/1.25));c.stroke();
      }
      c.restore();
      this.painted.push({entity:e,x:s.x,y:s.y-(cityType?11:5)*size,rx:(cityType?17:10)*size,ry:(cityType?21:10)*size});
    }
  }
  paintFog(allies,terrainKey) {
    const cache=terrainKey+allies.map(e=>e.pos.map(v=>Math.round(v*100)).join(',')+e.kind).join('|');
    if(cache===this.fogKey)return;
    this.fogKey=cache;
    const c=this.fog.getContext('2d'),r=this.r;
    c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.w,this.h);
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
  paintTerrain(biomeStep) {
    const c=this.layer.getContext('2d'),r=this.r,x=this.cx,y=this.cy;
    c.setTransform(this.dpr,0,0,this.dpr,0,0); c.clearRect(0,0,this.w,this.h);
    const glow=c.createRadialGradient(x,y,r*.93,x,y,r*1.18);
    glow.addColorStop(0,'rgba(147,211,171,0)');glow.addColorStop(.29,'rgba(124,202,174,.20)');glow.addColorStop(1,'rgba(92,173,152,0)');
    ellipse(c,x,y,r*1.18,r*1.18,glow);
    ellipse(c,x,y,r,r,'#336475');
    c.save();c.beginPath();c.arc(x,y,r,0,TAU);c.clip();
    c.lineJoin='round';c.lineWidth=.65;
    for(const f of this.world.terrain) {
      const z=dot(f.p,this.forward);
      if(z<-.045)continue;
      const light=(.92 + .16*dot(f.p,this.up)-.18*dot(f.p,this.right)+.03*z)*f.jitter;
      const active=f.biome && f.influence>Math.cos(.21+biomeStep*.01);
      const color=rgb(active?f.biome:f.color,light);
      const pts=f.tri.map(v=>[x+r*dot(v,this.right),y-r*dot(v,this.up)]);
      polygon(c,pts,color,color);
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
      if(p.type==='grove') {
        for(const [tx,ty,n] of [[-.34,-.03,.66],[.35,-.02,.74],[0,.12,1]]){
          c.save();c.translate(tx,ty);c.scale(n,n);
          polygon(c,[[-.32,0],[0,-1.15],[.38,0],[0,.11]],'#2e6957');
          polygon(c,[[0,-1.15],[.38,0],[0,.11]],'#24534c');
          polygon(c,[[-.27,-.29],[0,-1.15],[0,-.22]],'#538564');
          c.restore();
        }
      }else if(p.type==='peak'){
        polygon(c,[[-.78,0],[-.36,-.29],[.07,-1.10],[.58,-.18],[.77,0],[.10,.15]],'#beb8a0');
        polygon(c,[[.07,-1.10],[.58,-.18],[.77,0],[.10,.15],[-.06,-.32]],'#777e78');
        polygon(c,[[-.21,-.59],[.07,-1.10],[.34,-.61],[.10,-.69],[.03,-.60],[-.07,-.72]],'#e5e3d1');
      }else if(p.type==='stone'){
        polygon(c,[[-.6,0],[-.3,-.55],[.25,-.49],[.52,0],[.14,.14]],'#b3ad94');
        polygon(c,[[.25,-.49],[.52,0],[.14,.14],[.06,-.28]],'#818879');
      }else{
        polygon(c,[[-.8,0],[-.18,-.13],[.72,-.05],[.12,.02]],'rgba(164,210,195,.48)');
      }
      c.restore();
    }
  }
}
