const sub = (a,b) => a.map((v,i)=>v-b[i]);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a => {const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
export class Mesh {
  constructor(){this.faces=[];}
  face(verts,color,bone='body'){
    this.faces.push({verts,color,bone});
  }
  // Cross-sections running from tail to nose, with a separate height at each station.
  barrel(stations,color,bone='body',sides=8){
    const rows=stations.map(([z,y,w,h])=>Array.from({length:sides},(_,i)=>{
      const a=(i+.5)*2*Math.PI/sides;
      return [w*Math.cos(a),y+h*Math.sin(a),z];
    }));
    for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
      const k=(i+1)%sides;
      this.face([rows[j-1][i],rows[j-1][k],rows[j][k],rows[j][i]],color,bone);
    }
    this.face(rows[0],color,bone);this.face(rows.at(-1),color,bone);
  }
  // A stack of polygon rings, including rings of zero radius at a pointed end.
  rings(center,layers,color,n=7,bone='body'){
    const [x,y,z]=center;
    const rows=layers.map(([h,w,d,shift=0])=>Array.from({length:n},(_,i)=>{
      const a=(i+.5)*Math.PI*2/n;
      return [x+w*Math.cos(a),y+h,z+shift+d*Math.sin(a)];
    }));
    for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
      const k=(i+1)%n;
      this.face([rows[j-1][i],rows[j][i],rows[j][k],rows[j-1][k]],color,bone);
    }
    this.face(rows[0],color,bone);this.face(rows.at(-1),color,bone);
  }
  gem(pos,radii,color,n=7,bone='body'){
    const [w,h,d]=radii;
    this.rings(pos,[[-h,w*.4,d*.4],[-h*.34,w,d],[h*.37,w*.92,d*.94],[h,w*.38,d*.38]],color,n,bone);
  }
  spar(a,b,r1,r2,color,bone='body',n=5){
    const axis=unit(sub(b,a)), side=unit(cross(axis,Math.abs(axis[1])>.8?[1,0,0]:[0,1,0])),top=cross(axis,side);
    const ring=(v,r)=>Array.from({length:n},(_,i)=>{
      const angle=i*Math.PI*2/n;
      return v.map((x,j)=>x+r*(side[j]*Math.cos(angle)+top[j]*Math.sin(angle)));
    });
    const lo=ring(a,r1),hi=ring(b,r2);
    for(let i=0;i<n;i++){const k=(i+1)%n;this.face([lo[i],lo[k],hi[k],hi[i]],color,bone);}
    this.face(lo,color,bone);this.face(hi,color,bone);
  }
  plate(outline,z,thickness,color,bone='body'){
    const front=outline.map(([x,y])=>[x,y,z]);
    const back=front.map(([x,y])=>[x,y,z-thickness]);
    this.face(front,color,bone);this.face(back,color,bone);
    for(let i=0;i<front.length;i++){const k=(i+1)%front.length;this.face([front[i],front[k],back[k],back[i]],color,bone);}
  }
}
