export default function skinchanger(m,guard){
  // Both forms share vertex topology. Each construction point has a wolf and werewolf position.
  const form=(wolf,werewolf)=>guard?werewolf:wolf;
  const fur='#81796c',dark='#514e47',ruff='#a0a28a',bone='#d5c8aa',eye='#e6d685';
  m.barrel(form([
    [-.92,.87,.17,.16],[-.68,.95,.30,.29],[-.18,1.01,.28,.25],[.26,1.08,.34,.35],[.46,1.23,.28,.29]
  ],[
    [-.39,1.85,.32,.34],[-.22,1.86,.48,.62],[0,1.88,.59,.71],[.20,2.02,.62,.56],[.33,2.22,.47,.35]
  ]),fur);
  m.gem(form([0,1.28,.39],[0,2.43,.13]),form([.35,.38,.39],[.61,.38,.32]),ruff);
  m.barrel(form([[.38,1.38,.21,.21],[.58,1.51,.26,.22],[.79,1.48,.24,.20],[.98,1.40,.14,.12],[1.12,1.40,.11,.09]],
    [[.08,2.71,.22,.21],[.28,2.81,.32,.27],[.52,2.77,.27,.22],[.75,2.64,.18,.13],[.84,2.62,.14,.10]]),fur);
  m.gem(form([0,1.41,1.105],[0,2.65,.84]),form([.105,.08,.075],[.13,.095,.082]),dark,6);
  m.gem(form([0,1.32,.9],[0,2.51,.61]),form([.16,.075,.18],[.20,.095,.19]),bone,6);
  for(const s of [-1,1]){
    const point=(a,b)=>form(a,b).map((v,i)=>i===0?v*s:v);
    const hind=s<0?'hindLeft':'hindRight',fore=s<0?'foreLeft':'foreRight';
    const rearHip=point([.22,.93,-.60],[.30,1.55,-.10]),knee=point([.26,.53,-.44],[.40,.94,.05]),hock=point([.26,.27,-.78],[.44,.48,-.22]),foot=point([.26,.09,-.65],[.45,.12,-.04]);
    m.spar(rearHip,knee,form(.18,.25),form(.115,.17),fur,hind);
    m.spar(knee,hock,form(.115,.18),form(.07,.10),dark,hind);
    m.spar(hock,foot,form(.078,.12),form(.065,.094),fur,hind);
    m.gem(foot,form([.10,.08,.145],[.15,.11,.23]),dark,6,hind);
    const shoulder=point([.23,1.12,.32],[.55,2.36,.04]),elbow=point([.23,.62,.19],[.84,1.85,-.07]),wrist=point([.23,.15,.32],[.86,1.32,.23]),hand=point([.23,.09,.42],[.88,1.20,.34]);
    m.gem(shoulder,form([.13,.21,.19],[.34,.29,.27]),ruff);
    m.gem(point([.15,1.12,.48],[.28,2.17,.24]),form([.14,.16,.10],[.31,.21,.18]),fur,6);
    m.spar(shoulder,elbow,form(.13,.22),form(.081,.14),fur,fore);
    m.spar(elbow,wrist,form(.077,.18),form(.050,.105),dark,fore);
    m.gem(hand,form([.095,.07,.14],[.17,.17,.15]),fur,6,fore);
    for(const d of [-1,0,1]){
      const finger=point([.23+.046*d,.082,.49],[.88+.085*d,1.13,.38]);
      const claw=point([.23+.046*d,.047,.55],[.86+.093*d,.88+.03*Math.abs(d),.46]);
      m.spar(finger,claw,form(.019,.042),.002,bone,fore);
    }
    m.spar(point([.16,1.63,.52],[.19,2.98,.19]),point([.22,1.91,.44],[.30,3.32,.08]),form(.12,.15),.008,fur);
    m.gem(point([.19,1.52,.81],[.24,2.81,.53]),[.037,.033,.055],eye,5);
    m.spar(point([.175,1.57,.77],[.20,2.85,.57]),point([.20,1.58,.70],[.33,2.94,.35]),form(.034,.061),form(.036,.078),dark);
    m.spar(point([.19,1.42,.90],[.20,2.65,.72]),point([.17,1.34,.91],[.19,2.45,.74]),form(.027,.04),.002,bone);
    for(let i=0;i<3;i++){
      m.spar(point([.2,1.34-i*.09,.42],[.36+i*.07,2.48-i*.11,.16]),
        point([.27,1.34-i*.15,.17],[.65+i*.09,2.51-i*.18,-.03]),form(.095,.14),.009,i===1?'team':ruff);
    }
  }
  m.spar(form([0,.93,-.72],[0,1.52,-.19]),form([.10,.72,-1.14],[.10,1.38,-.42]),form(.145,.12),form(.16,.10),fur);
  m.spar(form([.10,.72,-1.14],[.10,1.38,-.42]),form([.19,.57,-1.57],[.17,1.33,-.63]),form(.16,.10),.025,ruff);
}
