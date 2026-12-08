export default function warDragon(m){
  const scale='#774a45',neck='#9e6552',belly='#b18769',spine='#d3b381',ridge='#493d44',wing='#85534e';
  m.barrel([[-1.10,.94,.22,.21],[-.76,1.03,.54,.40],[-.20,1.14,.66,.51],[.38,1.24,.70,.57],[.72,1.29,.47,.44]],scale);
  m.spar([0,1.32,.50],[0,1.77,.88],.38,.31,neck,'neck',8);
  m.spar([0,1.74,.84],[0,1.94,1.25],.31,.23,neck,'neck',8);
  m.barrel([[1.06,1.98,.23,.21],[1.27,2.02,.36,.24],[1.54,1.94,.37,.19],[1.95,1.81,.22,.12],[2.09,1.80,.16,.105]],scale,'neck');
  m.barrel([[1.26,1.84,.23,.105],[1.46,1.74,.28,.095],[1.95,1.65,.17,.07],[2.05,1.69,.13,.06]],ridge,'jaw');
  m.barrel([[1.45,1.81,.23,.052],[1.94,1.71,.14,.03]],'#9d6062','jaw');
  for(let i=0;i<6;i++){
    const z=-.93+i*.39,y=1.18+i*.14;
    m.spar([0,y,z],[0,y+.33+(i%2)*.09,z-.19],.135,.004,spine,i>3?'neck':'body');
  }
  m.spar([0,1.02,-.81],[.17,.81,-1.40],.32,.21,scale,'tail1',7);
  m.spar([.17,.81,-1.4],[.43,.74,-1.91],.21,.12,neck,'tail2',7);
  m.spar([.43,.74,-1.91],[.69,1.01,-2.37],.12,.016,spine,'tail3',6);
  for(const s of [-1,1]){
    m.spar([s*.25,2.14,1.31],[s*.46,2.39,.93],.125,.079,spine,'neck');
    m.spar([s*.46,2.39,.93],[s*.51,2.46,.57],.08,.005,spine,'neck');
    m.spar([s*.28,1.96,1.36],[s*.49,1.91,1.06],.092,.004,spine,'neck');
    m.gem([s*.30,2.015,1.54],[.064,.038,.095],'#ffd279',5,'neck');
    m.spar([s*.22,2.085,1.61],[s*.37,2.115,1.34],.069,.065,ridge,'neck');
    for(const [z,y] of [[1.69,1.83],[1.87,1.78]])m.spar([s*.21,y,z],[s*.20,y-.15,z+.025],.032,.002,spine,'neck');
    m.gem([s*.40,.93,-.57],[.32,.35,.40],scale,7);
    m.spar([s*.44,1.02,-.56],[s*.66,.63,-.27],.28,.19,neck,'legs',6);
    m.spar([s*.66,.64,-.27],[s*.68,.30,-.77],.18,.10,scale,'legs');
    m.spar([s*.68,.31,-.77],[s*.70,.13,-.54],.11,.085,belly,'legs');
    m.spar([s*.46,1.19,.52],[s*.64,.63,.38],.19,.12,neck,'legs',6);
    m.spar([s*.64,.63,.38],[s*.66,.14,.77],.13,.079,scale,'legs');
    for(const [x,z] of [[.70,-.47],[.66,.83]]){
      m.gem([s*x,.125,z],[.15,.087,.21],scale,6,'legs');
      for(const d of [-1,0,1])m.spar([s*x+d*.085,.13,z+.10],[s*x+d*.13,.065,z+.34-Math.abs(d)*.05],.047,.002,spine,'legs');
    }
    const root=[s*.43,1.56,.21], elbow=[s*.95,1.91,-.06],wrist=[s*1.44,2.54,.19];
    const tips=[[s*2.25,2.62,-.41],[s*2.03,1.89,-.98],[s*1.51,1.45,-1.15],[s*.86,1.28,-1.02]];
    m.face([root,elbow,wrist],'team','wing');
    m.face([root,wrist,tips.at(-1)],wing,'wing');
    for(let i=0;i<tips.length-1;i++){
      const a=tips[i],b=tips[i+1];
      const notch=[(a[0]+b[0])*.48,(a[1]+b[1])*.52,(a[2]+b[2])*.43];
      m.face([wrist,a,notch],i%2?wing:'team','wing');
      m.face([wrist,notch,b],wing,'wing');
    }
    m.spar(root,elbow,.135,.095,scale,'wing');
    m.spar(elbow,wrist,.098,.063,neck,'wing');
    m.spar(wrist,[s*1.53,2.76,.23],.065,.002,spine,'wing');
    for(const tip of tips)m.spar(wrist,tip,.044,.003,neck,'wing');
  }
}
