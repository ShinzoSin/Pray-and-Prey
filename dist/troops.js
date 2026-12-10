import {Mesh} from './mesh.js';

const steel='#8395a0', brass='#c39a5c', hide='#855542', bone='#e4d3a1', dark='#394451';
function gem(m,p,size,color){m.gem(p,size,color,5);}
function rod(m,a,b,w,color,end=w){m.spar(a,b,w,end,color,'body',5);}
function horn(m,a,b,w,color=bone){rod(m,a,b,w,color,.015);}
function body(m,tall,color){
 gem(m,[0,tall*.6,0],[.40,tall*.32,.28],color);
 gem(m,[0,tall*.94,0],[.25,.26,.24],bone);
 for(const s of [-1,1])rod(m,[.20*s,tall*.42,0],[.30*s,.05,.05],.15,dark);
}
function beast(m,width,height,length,skin){
 gem(m,[0,height,0],[width,height*.60,length],skin);
 for(const s of [-1,1])for(const z of [-.59,.59])rod(m,[s*width*.70,height,z*length],[s*width,.04,z*length+.08],width*.31,skin,.12);
}
function wheel(m,x,z,r){m.spar([x-.10,r,z],[x+.10,r,z],r,r,dark,'wheel',7);m.gem([x+Math.sign(x)*.10,r,z],[.06,r*.75,r*.18],brass,5,'wheel');}
function wheels(m,width,length,r){for(const x of [-width,width])for(const z of [-length,length])wheel(m,x,z,r);}
function wings(m,span,height){
 for(const s of [-1,1]){
  const root=[s*.25,height,0],tip=[s*span,height+.45,-.62],joint=[s*span*.57,height+.73,.25];
  m.face([root,joint,tip],'team');m.face([root,tip,[s*span*.5,height,-.63]],'#95644d');
  rod(m,root,joint,.075,bone,.04);
 }
}
export const troopModels={
 'Soul Doctor'(m){
  body(m,1.5,dark);
  m.rings([0,0,0],[[.28,.43,.32],[.95,.29,.24],[1.20,.36,.26]],'team');
  m.gem([0,1.47,0],[.32,.38,.31],'#e8eadc',7);
  horn(m,[0,1.45,.19],[0,1.29,.66],.17,brass);
  rod(m,[.46,.04,0],[.46,1.87,0],.045,brass);
  gem(m,[.46,1.91,0],[.16,.25,.16],'#83ead9');
 },
 Grazer(m){beast(m,.35,.62,.72,'#ba9c77');rod(m,[0,.65,.42],[0,1.05,.7],.17,'#ad8b66');gem(m,[0,1.1,.76],[.21,.18,.28],bone);for(const s of [-1,1])horn(m,[s*.12,1.19,.71],[s*.26,1.55,.50],.06);},
 Ancient(m){beast(m,.66,.76,.84,'#707973');gem(m,[0,1.02,0],[.74,.45,.83],'#999988');gem(m,[0,.87,.8],[.42,.33,.40],'#888c79');horn(m,[0,1,.97],[0,1.60,1.13],.17,brass);},
 Warden(m){body(m,1.55,steel);m.plate([[-.84,1.52],[.15,1.6],[.17,.71],[-.35,.32],[-.83,.73]],.52,.13,'team');horn(m,[.48,.60,.13],[.53,1.86,.22],.12,steel);},
 Longbow(m){body(m,1.65,'team');m.rings([0,1.68,0],[[0,.33,.33],[.39,.04,.07,-.12]],hide,5);
  const bow=[[.38,.11,.40],[.65,.58,.54],[.74,1.18,.62],[.65,1.67,.54],[.36,2.15,.39]];
  for(let i=1;i<bow.length;i++)rod(m,bow[i-1],bow[i],.063,brass);rod(m,bow[0],bow.at(-1),.023,bone);},
 Ram(m){wheels(m,.52,.69,.30);gem(m,[0,.56,0],[.63,.3,1.00],'team');rod(m,[0,.87,-1],[0,.87,1.43],.24,hide);horn(m,[0,.87,1.19],[0,.9,1.84],.33,steel);},
 Drakeguard(m){beast(m,.68,.71,.98,'#716c62');gem(m,[0,.84,.96],[.46,.32,.56],'team');for(const z of [-.65,-.17,.33])gem(m,[0,1.07,z],[.68,.25,.31],steel);horn(m,[0,.76,-.75],[0,.45,-1.57],.27);},
 Emberwing(m){gem(m,[0,1.06,0],[.30,.32,.82],hide);wings(m,1.62,1.07);gem(m,[0,1.3,.70],[.23,.25,.35],brass);horn(m,[0,1,-.62],[0,.80,-1.35],.2,'team');},
 'Cinder Drake'(m){beast(m,.69,.83,1.03,'#894b3f');rod(m,[0,.85,.58],[0,1.45,.86],.39,'team');gem(m,[0,1.50,1.10],[.59,.31,.55],dark);gem(m,[0,1.32,1.48],[.48,.10,.21],'#f7a458');for(const s of [-1,1])horn(m,[s*.38,1.62,.92],[s*.62,2.04,.52],.17);},
 Imp(m){body(m,1.04,'#b96351');gem(m,[0,1.24,.25],[.39,.30,.31],'team');for(const s of [-1,1])horn(m,[s*.22,1.42,.17],[s*.58,1.7,0],.14);horn(m,[0,.66,-.14],[.56,.98,-.88],.12,hide);},
 'Chain Fiend'(m){body(m,1.92,'#755267');for(const s of [-1,1]){
 rod(m,[s*.30,1.52,0],[s*.67,1.13,.13],.12,'team');
 for(let i=0;i<3;i++)gem(m,[s*(.66+.09*i),1.04-i*.25,.19+i*.09],[.11,.16,.09],steel);
 horn(m,[s*.88,.43,.40],[s*1.12,.73,.48],.13,bone);}},
 Siegeborn(m){body(m,1.74,'#805452');gem(m,[0,1.41,0],[.77,.52,.44],'team');
 for(const s of [-1,1]){gem(m,[s*.80,.93,.16],[.41,.62,.39],dark);horn(m,[s*.62,1.65,0],[s*.9,2.04,-.17],.20);}},
 'Rivet Scout'(m){wheels(m,.46,.5,.24);gem(m,[0,.45,0],[.54,.24,.78],'team');horn(m,[0,.62,0],[0,1.24,-.62],.08,brass);gem(m,[0,.62,.57],[.30,.17,.24],'#87dccb');},
 'Bolt Walker'(m){for(const s of [-1,1]){rod(m,[s*.34,1.13,0],[s*.55,.62,-.22],.14,brass);rod(m,[s*.55,.62,-.22],[s*.48,.11,.18],.11,steel);gem(m,[s*.48,.12,.20],[.21,.12,.32],dark);}
 gem(m,[0,1.35,0],[.51,.38,.42],'team');rod(m,[0,1.52,.26],[0,1.52,1.15],.16,steel);rod(m,[-.65,1.52,.62],[.65,1.52,.62],.08,brass);},
 'Mortar Cart'(m){wheels(m,.65,.52,.38);gem(m,[0,.54,0],[.73,.24,.78],'team');rod(m,[0,.62,-.4],[0,1.46,.47],.39,brass,.47);rod(m,[0,1.46,.47],[0,1.50,.51],.32,dark);},
 Prowler(m){beast(m,.34,.58,.87,'#777967');gem(m,[0,.76,.73],[.32,.25,.33],'team');for(const s of [-1,1])horn(m,[s*.19,.92,.66],[s*.26,1.19,.61],.12,dark);rod(m,[0,.61,-.70],[.31,.86,-1.30],.12,hide);horn(m,[.31,.86,-1.30],[.57,1.13,-1.42],.09);},
 Barkhide(m){beast(m,.67,.79,.92,'#776044');gem(m,[0,.98,.52],[.83,.68,.51],'team');gem(m,[0,.96,.99],[.42,.36,.43],hide);
 for(const s of [-1,1]){horn(m,[s*.46,1.25,.27],[s*.73,1.97,.05],.17,hide);horn(m,[s*.62,1.60,.17],[s*.94,1.79,.30],.10,bone);}},
 Mimic(m){body(m,1.48,'#586375');gem(m,[0,1.47,.14],[.32,.36,.30],'team');horn(m,[-.18,1.61,.03],[-.62,2.16,-.17],.22,'#86b8ad');horn(m,[.13,1.68,.04],[.31,2.29,.12],.17,bone);
 horn(m,[-.27,1.06,0],[-.94,.55,.50],.25,'team');horn(m,[.30,1.10,0],[.61,.28,.05],.14,steel);}
};

// Store model geometry once per type; team variants share the same projected faces.
const poses=new Map(),tiles=new Map(),size=96,columns=10,capacity=80;
let sheet,paint;
function project(kind,yaw,phase){
 if(!poses.has(kind)){const mesh=new Mesh();troopModels[kind](mesh);poses.set(kind,mesh);}
 const cy=Math.cos(yaw),sy=Math.sin(yaw),wave=Math.sin(phase);
 const cart=['Ram','Rivet Scout','Mortar Cart'].includes(kind);
 const quad=['Grazer','Ancient','Drakeguard','Cinder Drake','Prowler','Barkhide'].includes(kind);
 return poses.get(kind).faces.map(({verts,color,bone})=>{
  const points=verts.map(([x,y,z])=>{
   if(phase>=0){
    if(bone==='wheel'){
     const r=kind==='Ram'?.30:kind==='Mortar Cart'?.38:.24,axle=Math.sign(z)*(kind==='Ram'?.69:kind==='Mortar Cart'?.52:.5);
     const h=y-r,d=z-axle;y=r+h*Math.cos(phase)-d*wave;z=axle+d*Math.cos(phase)+h*wave;
    }else if(kind==='Emberwing'){y+=wave*Math.max(0,Math.abs(x)-.25)*.55+.09*wave;}
    else if(!cart){const weight=Math.max(0,1-y/(quad?.72:.85));
     const step=wave*Math.sign(x)*(quad?Math.sign(z):1);
     z+=step*weight*.34;y+=Math.max(0,step)*weight*.16+.045*Math.abs(wave);}
   }
   const front=z*cy-x*sy;return [x*cy+z*sy,-.95*y+.30*front,.95*front+.30*y];
  });
  const [a,b,c]=points,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const light=.83+.24*Math.sign(nz||1)*(-.42*nx-.69*ny+.47*nz)/(Math.hypot(nx,ny,nz)||1);
  return {points,color,light,depth:points.reduce((sum,p)=>sum+p[2],0)/points.length};
 }).sort((a,b)=>a.depth-b.depth);
}
export function drawTroop(ctx,e,color,time){
 if(!Object.hasOwn(troopModels,e.kind))return false;
 if(!sheet){sheet=document.createElement('canvas');sheet.width=columns*size;sheet.height=capacity/columns*size;
  paint=sheet.getContext('2d');sheet.addEventListener('contextrestored',()=>tiles.clear());}
 const turn=e.renderTurn??2;
 const phase=e.walkAt!=null&&time-e.walkAt<.35?Math.floor((e.walkDistance||0)*95+(parseInt(String(e.id).slice(1),10)||0))%6:-1;
 const key=[e.kind,color,turn,phase].join('/');
 let slot=tiles.get(key);
 if(slot===undefined){
  if(tiles.size===capacity)tiles.delete(tiles.keys().next().value);
  const occupied=new Set(tiles.values());slot=0;while(occupied.has(slot))slot++;
  const x=(slot%columns)*size,y=Math.floor(slot/columns)*size;
  paint.clearRect(x,y,size,size);paint.save();paint.translate(x+48,y+72);paint.scale(29,29);
  for(const face of project(e.kind,turn*Math.PI/8,phase<0?-1:phase*Math.PI/3)){
   const base=parseInt((face.color==='team'?color:face.color).slice(1),16);
   const rgb=[16,8,0].map(shift=>Math.min(255,Math.round(((base>>shift)&255)*face.light)));
   paint.fillStyle='rgb('+rgb.join(',')+')';paint.beginPath();
   face.points.forEach(([x,y],i)=>i?paint.lineTo(x,y):paint.moveTo(x,y));paint.closePath();paint.fill();
  }
  paint.restore();tiles.set(key,slot);
 }
 ctx.drawImage(sheet,slot%columns*size,Math.floor(slot/columns)*size,size,size,-16,-24,32,32);return true;
}
