// Small ink silhouettes drawn on twos: tapered strokes, broken contours and flat color.
const flame=new Set(['Dragons','Cinder Drake','Emberwing','Demons']);
const arrows=new Set(['Longbow','Rivet Scout','Bolt Walker','Gnomes']);
const heavy=new Set(['Mortar Cart','Ram','Siegeborn','Ancient','Barkhide']);
function shape(c,points,color){
 c.beginPath();c.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
 c.closePath();c.fillStyle=color;c.fill();
}
function burst(c,x,y,s,seed,n,color){
 c.save();c.translate(x,y);
 for(let i=0;i<n;i++){
  const angle=(i/n)*6.28+seed*.47,r=s*(.72+.28*Math.sin(i*3+seed));
  c.save();c.rotate(angle);shape(c,[r*.46,0,r,-1,r+2.6,0,r*.52,1.4],color);c.restore();
 }
 c.restore();
}
export function paintStrikes(planet,strikes,time){
 const c=planet.ctx,low=planet.quality==='low',scale=Math.min(2,Math.max(.65,planet.r/260));
 for(let i=Math.max(0,strikes.length-(low?20:48));i<strikes.length;i++){
  const e=strikes[i],age=time-e.time;if(age<0||age>=.64)continue;
  const a=planet.screen(e.from),b=planet.screen(e.to);if(!a.visible||!b.visible)continue;
  const t=Math.floor(age*18)/11,k=e.id%9,ax=a.x,ay=a.y-8*scale,bx=b.x,by=b.y-6*scale;
  const dx=(bx-ax)/scale,dy=(by-ay)/scale,len=Math.hypot(dx,dy);
  c.save();c.translate(ax,ay);c.scale(scale,scale);c.rotate(Math.atan2(dy,dx));c.globalAlpha=Math.min(1,(1-t)*3);
  if(flame.has(e.kind)&&e.type!=='city'){
   const l=Math.max(3,len*Math.min(1,.18+t*3.2)),w=(3+5*Math.sin(Math.min(1,t)*Math.PI))*(e.kind==='Emberwing'?.62:1);
   const flick=Math.sin(k+Math.floor(t*11)*2)*w*.32;
   shape(c,[0,-1,l*.43,-w*.55,l*.34,-w,l*.74,-w*.71,l*.60,-w*1.12,l,flick,l*.72,w*.76,l*.82,w*.92,l*.36,w*.53,1,1],'#ac4537');
   shape(c,[1,0,l*.40,-w*.35,l*.30,-w*.55,l*.82,-w*.38,l*.96,flick,l*.53,w*.47,l*.63,w*.24],'#ffb552');
   if(!low){shape(c,[1,0,l*.38,-2,l*.32,-3,l*.66,0,l*.29,2],'#fff0b7');burst(c,l,flick,w*(.7+t),k,4,'#ffd779');}
  }else if(e.kind==='Mortar Cart'){
   const p=Math.min(1,t*2.8),y=-Math.sin(p*Math.PI)*14;
   if(p<1)shape(c,[len*p-5,y+1,len*p,y-3,len*p+3,y,len*p,y+3],'#d6a867');
  }else if(arrows.has(e.kind)||e.type==='city'){
   const head=len*Math.min(1,t*3+.16);
   if(t<.48)shape(c,[Math.max(0,head-16),0,head-4,-1,head-5,-2.5,head+1,0,head-5,2.5,head-4,1],'#f4dda5');
  }else if(t<.60){
   const w=5*Math.sin(Math.min(1,t+.1)*Math.PI);
   shape(c,[len-12,-7,len-4,-5-w,len+4,-2,len+7,6,len+1,1,len-5,-4],'#fff0cb');
  }
  if(t>=.27){
   const size=heavy.has(e.kind)?15:8;
   burst(c,len,0,size*(.35+t),k,low?3:6,heavy.has(e.kind)?'#d2ac83':'#ffdd9c');
   if(heavy.has(e.kind)&&!low){c.strokeStyle='#a98b70';c.lineWidth=1.4;c.beginPath();c.ellipse(len,0,size*t+2,5*t+1,0,.2,4.6);c.stroke();}
  }
  c.restore();
 }
}
