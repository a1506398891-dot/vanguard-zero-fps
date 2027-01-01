import * as T from "three";
import { Lacquer, PI, TAU, vec } from "./lacquer.js";

const ink=0x0b2330, jade=0x107878, azure=0x125060, sea=0x27b6a1, bronze=0x9f5824;
const gold=0xe8ac4d, leaf=0xffda72, bone=0xffebac, red=0x98211e;
const both=[-1,1], count=32;
const shell=()=>new T.MeshStandardMaterial({vertexColors:true, metalness:.39, roughness:.41});
const lit=()=>new T.MeshBasicMaterial({vertexColors:true});

// 龙首朝向局部 +Z。上下颌、眉心雷珠、两缕长须都以骨节为轴。
function head() {
  const mask=new Lacquer(), jaw=new Lacquer(), fire=new Lacquer();
  mask.orb(ink,0,.15,-.18,1.54,1.39,1.81);
  mask.orb(azure,0,.5,.24,1.46,1.2,1.37);
  mask.orb(jade,0,.11,1.41,.83,.65,1.23,0,-.18);
  mask.orb(ink,0,-.31,1.85,.94,.26,1.21);
  mask.orb(gold,0,-.16,1.86,1,.28,1.1);
  mask.orb(azure,0,-.045,2.23,1.02,.46,.82);
  mask.orb(ink,0,-.43,.9,.84,.58,.97);
  mask.orb(red,0,-.54,1.23,.73,.24,1.15);
  jaw.orb(bronze,0,-.14,1.09,.81,.3,1.28);
  jaw.orb(jade,0,-.15,1.13,.76,.35,1.17);
  jaw.orb(gold,0,.015,1.2,.81,.16,1.22);
  jaw.orb(red,0,.12,1.16,.69,.11,1.15);
  for (const s of both) {
    const sweep=(target,c,points,flat=1,n=13)=>target.sweep(c,points.map(([x,...v])=>[s*x,...v]),7,n,flat);
    mask.orb(jade,1.17*s,-.09,.49,.54,.7,.97,.3*s);
    mask.orb(ink,.91*s,.48,1.095,.64,.38,.245,.38*s,-.07,.25*s);
    fire.orb(0xff6e0f,.91*s,.51,1.19,.506,.213,.18,.45*s,-.08,.26*s);
    fire.orb(0xffed6f,.9*s,.51,1.26,.402,.136,.143,.45*s,-.08,.26*s);
    fire.orb(ink,.86*s,.505,1.413,.048,.129,.029);
    // 眼角的金眉与侧颊的分层鬃毛
    sweep(mask,gold,[[.38,.52,1.53,.04],[.79,.81,1.35,.2],[1.49,1.26,.52,.18],[2.2,1.43,-.24,.08],[2.71,1.82,-.61,0]]);
    sweep(mask,sea,[[.52,.78,1.3,.06],[1.06,1.18,.92,.31],[1.56,1.48,.06,.22],[1.84,2.15,-.82,0]],.7);
    sweep(mask,gold,[[.65,.18,1.24,.035],[1.39,.43,.96,.115],[1.99,.87,.04,0]]);
    for(let i=0;i<8;i++){
      const y=1.2-i*.305, tip=y*1.76+.54;
      const x=2.7+Math.sin(i*1.8)*.54;
      sweep(mask,[ink,azure,jade,ink][i%4],[[1.06,y,.18,.35],[1.76,y*1.2,-.34,.49],[x,tip,-1.5,.24],[x+.32,tip-.04,-2.4,0]],.75);
      sweep(mask,i%2?gold:sea,[[1.34,y+.1,.58,.02],[1.87,y*1.2+.09,.06,.084],[x+.12,tip+.09,-1.31,.058],[x+.45,tip+.06,-2.38,0]]);
    }
    sweep(mask,gold,[[.85,-.46,1.46,.12],[1.43,-.32,1.02,.14],[2.32,-.08,.42,.11],[2.8,.29,-.4,0]]);
    // 鹿角的主干、三枚分叉及鎏金套箍
    sweep(mask,gold,[[.86,1.04,-.33,.32],[1.34,1.93,-.84,.26],[1.55,2.35,-1.51,.22],[2.43,3.24,-2.4,.145],[2.96,3.92,-3.67,0]]);
    sweep(mask,leaf,[[1.25,1.91,-.76,.184],[1.88,2.39,-.43,.11],[2.15,2.98,-.28,0]]);
    sweep(mask,gold,[[1.55,2.45,-1.59,.178],[1.41,3.01,-1.68,.125],[1.62,3.85,-2.03,0]]);
    sweep(mask,leaf,[[2.06,2.88,-2.06,.14],[2.77,3.08,-1.94,.09],[3.43,3.64,-1.89,0]]);
    mask.rod(bronze,[.87*s,1.1,-.3],[1.17*s,1.63,-.61],.39,.31);
    mask.rod(leaf,[1.12*s,1.55,-.56],[1.18*s,1.65,-.62],.346,.336);
    mask.orb(jade,.45*s,.13,2.52,.53,.39,.55,.25*s);
    mask.orb(gold,.458*s,.26,2.92,.273,.20,.12,.4*s);
    mask.orb(ink,.458*s,.27,2.98,.213,.142,.099,.4*s);
    sweep(mask,bone,[[.655,-.25,2.28,.167],[.7,-.68,2.43,.137],[.58,-1.14,2.5,0]]);
    for(let k=0;k<5;k++) {
      const z=1+k*.255;
      mask.rod(bone,[s*.76,-.32,z],[s*.74,-.62-.111*(k%2),z-.05],.123,.006);
      jaw.rod(bone,[s*.64,.058,z-.5],[s*.67,.38,z-.59],.102,.006);
    }
    jaw.rod(bone,[s*.515,0,1.96],[s*.64,.6,2.009],.138,.003);
    for (let i=0;i<4;i++) {
      sweep(jaw,[jade,azure,ink,gold][i],[[i*.14,-.3,1.91,.16],[.21+i*.17,-.79,1.61,.14],[.12+i*.27,-1.48,.8,.077],[.27+i*.36,-1.87,.41,0]]);
    }
  }
  for(let k=0;k<5;k++){
    mask.orb(k%2?bronze:gold,0,.57+.12*k,2.09-k*.206,.235,.105,.28,0,.46);
  }
  mask.sweep(jade,[[0,1.22,.4,.38],[0,2.02,-.37,.41],[0,2.68,-1.35,.22],[0,3.3,-2.6,0]]);
  mask.ring(ink,0,1.18,1.28,.65,.17,-.28);
  mask.ring(gold,0,1.18,1.34,.596,.096,-.28);
  for(let i=0;i<8;i++){
    const a=i*PI/4;
    mask.box(leaf,.655*Math.cos(a),1.18+.655*Math.sin(a),1.42-.18*Math.sin(a),.14,.14,.14,0,a+.785);
  }
  // 下探的獠牙与鼻翼描金保持张口时的辨识度。
  for (const s of both) {
    mask.sweep(bone,[[s*.76,-.24,2.56,.18],[s*.77,-.68,2.72,.143],[s*.58,-1.21,2.81,0]]);
    mask.sweep(ink,[[s*.48,.55,1.36,.07],[s*.78,.719,1.42,.089],[s*1.42,.996,.98,0]]);
  }
  const root=mask.mesh("LongMask",shell());
  const chin=jaw.mesh("Jaw",shell());
  chin.position.set(0,-.68,.36);
  root.add(chin,fire.mesh("DragonEyes",lit()));
  const orb=new Lacquer();
  orb.orb(0xff4621,0,0,0,.534,.534,.534,0,0,0,20);
  orb.orb(0xffae20,0,.01,.188,.383);
  orb.orb(0xffffa3,0,.045,.29,.31);
  orb.ring(0xfff892,0,0,.24,.48,.029);
  const pearl=orb.mesh("Weakpoint",lit());
  pearl.position.set(0,1.18,1.47);
  root.add(pearl);
  for(const s of both) {
    const whisker = new Lacquer();
    whisker.sweep(gold,[[0,0,0,.105],[s,0,.36,.087],[2.8*s,-.5,.25,.067],[3.9*s,-.2,-.45,.04],[4.2*s,.42,-.99,.032],[3.78*s,.73,-1.09,.016],[3.53*s,.51,-1,0]],6,32);
    const obj=whisker.mesh("Whisker"+s,shell());
    obj.position.set(.78*s,-.04,2.32);
    root.add(obj);
  }
  return root;
}

function scaleSegment(){
  const p=new Lacquer();
  p.orb(ink,0,0,0,1.02,1.04,1.16,0,0,0,12);
  p.ring(gold,0,0,.08,1.027,.056,0,0,0,14);
  for(let i=0;i<12;i++) {
    const a=i*TAU/12, x=Math.sin(a),y=Math.cos(a);
    const c=y<-.6 ? 0xe1c078 : (i%2?jade:azure);
    p.orb(c,x*.912,y*.912,-.293,.352,.19,.692,-a,0,0,7);
    p.orb(y<-.6?bone:sea,x*.99,y*.99,-.286,.115,.129,.496,-a,0,0,5);
  }
  p.sweep(gold,[[0,.87,.36,.235],[0,1.34,-.12,.22],[0,1.68,-.69,.12],[0,1.91,-1.24,0]],5,7);
  for(const s of both) p.rod(gold,[.86*s,.34,-.18],[1.5*s,.83,-1.1],.14,.002,6);
  return p.mesh("Vertebra",shell());
}

function talon(s) {
  const p=new Lacquer();
  p.rod(azure,[0,0,0],[s*1.09,-1.05,-.65],.42,.36);
  p.orb(gold,s*1.09,-1.05,-.65,.39);
  p.rod(jade,[s*1.09,-1.05,-.65],[s*1.77,-1.73,.42],.375,.26);
  p.rod(gold,[s*1.64,-1.6,.26],[s*1.78,-1.74,.43],.38,.36);
  p.orb(azure,s*1.87,-1.91,.67,.52,.31,.63);
  for(let i=-1;i<=1;i++){
    const x=(1.87+i*.39)*s;
    p.sweep(leaf,[[x,-1.87,.83,.18],[x+i*.1,-1.96,1.31,.136],[x+i*.15,-2.28,1.61,.095],[x+i*.12,-2.61,1.52,0]],6,9);
  }
  const foot=p.mesh("Claw",shell());
  foot.position.set(s*.68,-.21,0);
  return foot;
}

export function buildDragon() {
  const root=new T.Group();
  root.name="Qinglong";
  root.add(head());
  const tail=new Lacquer();
  for(let i=-2;i<=2;i++) {
    tail.sweep(i%2===0 ? jade : azure, [[0,0,0,.28],[i*.59,1.24,-1.3,.49],[i*.84,.85,-2.9,.38],[i*1.18,2.35,-4.68+.45*Math.abs(i),0]]);
    tail.sweep(gold,[[0,.33,.08,.139],[i*.59,1.72,-1.29,.121],[i*.89,1.14,-2.91,.103],[i*1.2,2.38,-4.76+.44*Math.abs(i),0]]);
  }
  const spine=scaleSegment();
  for(let i=0;i<count;i++) {
    const seg=spine.clone();
    seg.name="Spine"+i;
    if(i===4 || i===17) for(const s of both) seg.add(talon(s));
    if(i===count-1) {
      const fan=tail.mesh("TailFan",shell());
      fan.scale.set(1.66,.97,.61);
      seg.add(fan);
    }
    root.add(seg);
  }
  poseDragon(bindDragon(root),0);
  return root;
}

export function bindDragon(root) {
  const get=name=>root.getObjectByName(name);
  return {mask:get("LongMask"), chin:get("Jaw"), pearl:get("Weakpoint"),
    left:get("Whisker-1"), right:get("Whisker1"),
    spine:Array.from({length:count},(_,i)=>get("Spine"+i))};
}

// 等弧长采样让每节都紧接上一节。姿态在局部坐标中运算，身体跟随头部转动。
export function poseDragon(rig,t,charge=0,daze=0) {
  const {mask,chin,pearl,left,right,spine}=rig;
  mask.rotation.set(.18+.073*Math.sin(t*1.83)+.22*daze-.12*charge,.21*Math.sin(t*1.3+.4),.105*Math.cos(t*1.32));
  chin.rotation.x=.325+.123*Math.sin(t*3.33)+.36*charge;
  pearl.scale.setScalar(1+.05*Math.sin(5*t)+charge*.4);
  left.rotation.z=.134*Math.sin(t*2.37);
  right.rotation.z=.146*Math.cos(t*2.37);
  const wave=Math.sin(t*.94), drift=Math.cos(t*.82);
  const line=new T.CatmullRomCurve3([
    vec(0,0,-.62),vec(1.83,-.85+wave*.76,-3.34),vec(6.7+wave,-.44,-4.05),
    vec(8.4,3.48+drift,-6.3),vec(5.46,6.92+wave,-8.5),
    vec(.4+wave*2.25,6.98+drift,-8.56),vec(-4.18,4.27-wave*1.6,-6.8),
    vec(-7.52+drift,1.54,-4.4),vec(-9.62,1.55+wave*1.27,-3.4),
    vec(-11.83+wave*.82,4.1+drift,-4.34)
  ]);
  line.arcLengthDivisions=72;
  const pts=line.getSpacedPoints(count+1);
  const spacing=line.getLength()/(count+1);
  for (let i=0;i<count;i++) {
    const seg=spine[i], k=i/(count-1);
    seg.position.copy(pts[i+1]);
    const f=1.18-.29*k-.68*Math.pow(k,4);
    seg.scale.set(f,f,spacing*.925);
    // 直接设局部旋转，避免用世界坐标 lookAt 重复应用根节点朝向。
    const z=vec().subVectors(pts[i],pts[i+2]).normalize();
    const x=vec().crossVectors(vec(.03,.96,.12),z).normalize();
    seg.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,vec().crossVectors(z,x),z));
    for (const foot of seg.children) foot.rotation.x=.24*Math.sin(t*2.28+i);
  }
}

export function rayDragon(e, ray, maxDist, sphere, point) {
  const rig=e.dragon.rig;
  let hit=null;
  const check=(node,r,crit=false)=>{
    node.getWorldPosition(sphere.center);
    sphere.radius=r;
    if(!ray.intersectSphere(sphere,point)) return;
    const d=point.distanceTo(ray.origin);
    if(d>=maxDist || (hit && d>=hit.distance)) return;
    hit={enemy:e,point:point.clone(),distance:d,isCrit:crit,normal:ray.direction.clone().negate(),hitLimb:null};
  };
  check(rig.pearl,.71*rig.pearl.scale.x,true);
  if(hit) return hit;
  check(rig.mask,1.83);
  check(rig.chin,1.24);
  check(rig.right,.9);
  check(rig.left,.9);
  for(const seg of rig.spine) check(seg,seg.scale.x*1.09);
  return hit;
}
