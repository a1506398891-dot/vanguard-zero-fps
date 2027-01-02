import * as T from "three";
import { bindDragon, poseDragon } from "./dragon.js";
import { vec, PI } from "./lacquer.js";

// 青龙专属旋转鎏金八卦雷符阵 GLSL 着色器（每处 smoothstep 严格保证 edge0 < edge1）
export function createThunderZoneMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uRemain: { value: 1 },
      uDanger: { value: 1 },
      uColorblind: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uRemain;
      uniform float uDanger;
      uniform float uColorblind;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.02) discard;
        float ang = atan(p.y, p.x);
        float urgency = clamp(1.0 - uRemain, 0.0, 1.0);
        float rem = clamp(uRemain, 0.05, 0.94);

        // 1. 精确判定边界外环 + 焦墨外廓
        float outerEdge = smoothstep(0.925, 0.96, r) * (1.0 - smoothstep(0.975, 1.0, r));
        float inkRim = smoothstep(0.965, 0.985, r) * (1.0 - smoothstep(0.995, 1.018, r));

        // 2. 旋转八段八卦雷符纹带
        float rotA = ang + uTime * (1.05 + 1.55 * urgency);
        float seg = fract((rotA + 3.14159265) / 0.78539816);
        float runeGap = smoothstep(0.08, 0.14, seg) * (1.0 - smoothstep(0.86, 0.92, seg));
        float barIdx = fract((r - 0.80) / 0.033);
        float triBar = smoothstep(0.16, 0.32, barIdx) * (1.0 - smoothstep(0.68, 0.84, barIdx));
        float splitBar = 1.0 - 0.65 * smoothstep(0.42, 0.48, seg) * (1.0 - smoothstep(0.52, 0.58, seg));
        float runeBand = smoothstep(0.79, 0.81, r) * (1.0 - smoothstep(0.90, 0.92, r)) * runeGap * triBar * splitBar;

        // 3. 收缩倒计时锁雷光环 + 逆旋八角雷印
        float shrinkRing = (1.0 - smoothstep(0.0, 0.038, abs(r - rem))) * (0.82 + 0.18 * sin(uTime * 22.0));
        float inA = ang - uTime * 1.45;
        float starR = 0.31 + 0.034 * cos(inA * 8.0);
        float innerSeal = (1.0 - smoothstep(0.0, 0.022, abs(r - starR))) * (0.62 + 0.38 * urgency);

        // 4. 劈啪游走的程序化青白电弧脉络
        float boltWave = abs(sin(ang * 6.0 + sin(r * 15.0 - uTime * 15.0) * 1.6 + uTime * 5.4));
        float arcs = pow(max(0.0, 1.0 - boltWave), 9.0) * smoothstep(0.08, 0.24, r) * (1.0 - smoothstep(0.86, 0.96, r)) * (0.32 + 0.68 * urgency);

        // 5. 半透宣纸危险底晕（不遮挡八卦玉台地刻）
        float wash = (1.0 - smoothstep(0.91, 0.97, r)) * (0.14 + 0.15 * urgency + 0.045 * sin(uTime * 16.0 - r * 9.0));

        vec3 baseHot = uColorblind > 0.5 ? vec3(0.98, 0.54, 0.04) : vec3(0.94, 0.17, 0.07);
        vec3 baseSafe = uColorblind > 0.5 ? vec3(0.84, 0.50, 0.08) : vec3(0.84, 0.34, 0.10);
        vec3 washCol = mix(baseSafe * 0.72, baseHot, uDanger);
        vec3 goldCol = uColorblind > 0.5 ? vec3(1.0, 0.84, 0.24) : vec3(1.0, 0.80, 0.32);
        vec3 boltCol = mix(goldCol, vec3(0.62, 0.97, 1.0), 0.45 + 0.40 * urgency);

        vec3 col = washCol * wash;
        col = mix(col, vec3(0.05, 0.07, 0.10), inkRim * 0.78);
        col += mix(baseSafe * 1.12, baseHot * 1.32, uDanger) * outerEdge * 0.98;
        col += goldCol * (runeBand * 0.98 + innerSeal * 0.74);
        col += boltCol * (shrinkRing * 1.15 + arcs * 1.25);

        float alpha = clamp(
          wash + inkRim * 0.55 + outerEdge * 0.92 + runeBand * 0.88 + innerSeal * 0.72 + shrinkRing * 0.96 + arcs * 0.85,
          0.0, 0.96
        );
        gl_FragColor = vec4(col, alpha);
      }`,
  });
}

// 所有预警圈始终与伤害判定共用中心和半径。多个重叠圈只结算一次。
function warningGlyph(){
  const root=new T.Group();
  const shaderMat = createThunderZoneMaterial();
  const plate = new T.Mesh(new T.PlaneGeometry(2.04, 2.04).rotateX(-PI/2), shaderMat);
  plate.position.y = 0.026;
  root.add(plate);
  const shaftMat = new T.MeshBasicMaterial({color:0xffdf78,transparent:true,opacity:.82,depthWrite:false});
  const shaft=new T.Mesh(new T.CylinderGeometry(.011,.026,2.35,6),shaftMat);
  shaft.position.y=1.18;
  root.add(shaft);
  return {root,shaderMat,plate,shaft,shaftMat};
}

export function enterDragon(e,manager) {
  const markers=Array.from({length:5},warningGlyph);
  for(const m of markers){
    m.root.visible=false;
    manager.particles.vfxGroup.add(m.root);
  }
  e.dragon={
    rig:bindDragon(e.group), t:0, wait:4.1, charge:0, daze:0, recovery:0, marks:markers,
    interrupts:0, required:0, progress:0, duration:0, radius:3.35,
    side:1, shot:2.9, blocked:0, warning:false,
  };
}

export function leaveDragon(d) {
  const mats=new Set();
  for(const m of d.marks){
    m.root.removeFromParent();
    m.root.traverse(obj=>{ if(obj.isMesh) {obj.geometry.dispose(); mats.add(obj.material);} });
  }
  for(const mat of mats) mat.dispose();
}

const title=["","起云","引雷","天罚"];
export function thunderHint(e) {
  const d=e.dragon;
  let weakHint="瞄准眉心雷珠 · 蓄雷时可打断";
  if(d.daze>0) weakHint="雷阵已破 · 追击雷珠  "+d.daze.toFixed(1)+" 秒";
  if(d.charge>0) weakHint="射击雷珠打断蓄雷　"+Math.floor(100*d.progress/d.required)+"%";
  return {phase:e.bossPhase,title:"青龙 · 司雷天君　"+["","壹","贰","叁"][e.bossPhase]+" / "+title[e.bossPhase],weakHint};
}

function clearSigns(d) {
  for(const m of d.marks) m.root.visible=false;
  d.warning=false;
  d.charge=0;
}

export function countBreak(e,dmg,manager) {
  const d=e.dragon;
  if(d.charge<=0) return;
  d.progress+=dmg;
  if(d.progress<d.required) return;
  clearSigns(d);
  d.daze=2.15;
  d.interrupts++;
  d.shot=1.15;
  d.wait=3;
  manager.sound.playBladeDeflect();
  const pearlPos = d.rig.pearl.getWorldPosition(vec());
  manager.particles.spawnImpactSparks(pearlPos,vec(0,1,0),0xffca52,28);
  manager.particles.spawnShockwaveRing?.(pearlPos, 0x38d8c8, 3.8, 0.44);
}

function cast(d,e,player,manager,callbacks) {
  d.duration=d.charge=[0,2.1,1.94,1.82][e.bossPhase]*Math.sqrt(manager.difficulty.fireRateMult);
  d.required=Math.round([0,122,161,205][e.bossPhase]*Math.sqrt(manager.difficulty.enemyHpMult));
  d.progress=0;
  d.warning=true;
  d.radius=3.28+.18*e.bossPhase;
  const a=Math.atan2(e.group.position.z-player.pos.z,e.group.position.x-player.pos.x);
  d.castPhase=e.bossPhase;
  const total=d.castPhase*2-1;
  for(let i=0;i<total;i++) {
    const m=d.marks[i];
    const angle=a+[0,PI/2,-PI/2,0,PI][i];
    const offset=i===0?0:6.5;
    m.root.position.set(player.pos.x+Math.cos(angle)*offset,player.pos.y+.128,player.pos.z+Math.sin(angle)*offset);
    m.root.scale.set(d.radius,1,d.radius);
    m.root.visible=true;
  }
  manager.sound.playObjectiveWarning();
  callbacks.onAudioCue?.("dragon_warning","天雷锁定，撤离雷圈或射击雷珠",player.pos,true);
}

function strike(d,e,player,manager,callbacks) {
  const fx=manager.particles;
  for(const m of d.marks){
    if(!m.root.visible) continue;
    const p=m.root.position;
    let start=p.clone();
    for(let k=1;k<=7;k++){
      const next=p.clone().add(vec((Math.random()-.5)*2.5,2.6*k,(Math.random()-.5)*2.5));
      fx.spawnTracer(start,next,0x98f8ff,.191,.29,true,.77);
      fx.spawnTracer(start,next,0xfff4a6,.093,.38,false,1);
      start=next;
    }
    fx.spawnImpactSparks(p,vec(0,1,0),0x53e7e6,17);
  }
  manager.sound.playBossSlam();
  if(d.warning && player.alive) {
    callbacks.onPlayerHit?.(Math.round((31+d.castPhase*5)*manager.difficulty.enemyDmgMult),e.group.position);
  }
  clearSigns(d);
  d.recovery=.83;
  d.shot=1.05;
  d.wait=4.7-e.bossPhase*.47;
}

function fly(e, d, dt, player, manager) {
  const p=e.group.position, focus=player.pos, diff=manager.difficulty;
  const dx=focus.x-p.x, dz=focus.z-p.z;
  const dist=Math.hypot(dx,dz)||.01;
  const dir=vec(dx/dist,0,dz/dist);
  const los=manager.hasLineOfSight(p,focus.clone().add(vec(0,1.4,0)));
  d.blocked=los?0:d.blocked+dt;
  const angular=Math.atan2(dx,dz)-e.group.rotation.y;
  e.group.rotation.y+=Math.atan2(Math.sin(angular),Math.cos(angular))*Math.min(1,dt*5.1);
  const floor=d.daze>0 ? 2.25 : d.charge>0 ? 4.48 : 4.12+1.05*Math.sin(d.t*1.13);
  let targetY=floor+Math.min(3.5,focus.y);
  // 在旧地图遇到中央高塔时绕行，并在被遮挡时升高。
  if(d.blocked>.45) targetY+=Math.min(d.blocked*2,5.4);
  const limit=manager.colliders.arena_half-3.25;
  if(d.daze<=0 && d.charge<=0 && d.t>1.1) {
    const speed=diff.enemySpeedMult*(e.bossPhase*.57+2.17);
    const drift=d.side*(1.16*Math.sin(.92*d.t)+.33);
    const forward=T.MathUtils.clamp((dist-16)/4,-1.56,1.56);
    const move=dir.clone().multiplyScalar(forward).addScaledVector(vec(-dir.z,0,dir.x),los?drift:d.side*1.35);
    move.multiplyScalar(speed*dt);
    let x=T.MathUtils.clamp(p.x+move.x,-limit,limit), z=T.MathUtils.clamp(p.z+move.z,-limit,limit);
    for(const b of manager.colliders.boxes){
      if(b.max[1]<2.25 || b.tag==="perimeter") continue;
      if(x>b.min[0]-2 && x<b.max[0]+2 && z>b.min[2]-2 && z<b.max[2]+2) {
        if(b.max[1]<5) targetY=Math.max(targetY,b.max[1]+2.5);
        else {
          if(p.x<=b.min[0]-2 || p.x>=b.max[0]+2) x=p.x;
          else z=p.z;
        }
      }
    }
    p.x=x; p.z=z;
  }
  p.y+=(targetY-p.y)*(1-Math.exp(-dt*3.6));
  poseDragon(d.rig,d.t,d.charge>0?1-d.charge/d.duration:0,Math.min(1,d.daze*2));
  return los;
}

export function updateDragon(e,dt,player,manager,callbacks) {
  const d=e.dragon;
  d.t+=dt;
  const hp=e.hp/e.maxHp;
  const phase=hp>2/3?1:hp>1/3?2:3;
  if(phase>e.bossPhase){
    e.bossPhase=phase;
    d.side*=-1;
    d.wait=Math.min(1.72,d.wait);
    manager.sound.playBossPhaseShift();
    manager.particles.spawnFlashLight(e.group.position,0xe8b05d,14,.35);
    callbacks.onBossPhase?.(phase,phase===2?"青龙二阶 · 三雷齐落":"青龙三阶 · 五雷天罚",
      phase===2?"左右有雷，沿前后方向撤离":"雷阵呈十字分布，朝斜角瞬步");
  }
  const los=fly(e,d,dt,player,manager);
  if(!player.alive) return;
  if(d.daze>0){d.daze=Math.max(0,d.daze-dt);return;}
  if(d.recovery>0){d.recovery-=dt;return;}
  if(d.charge>0){
    d.charge-=dt;
    d.warning=false;
    const rem = Math.max(.01, d.charge / d.duration);
    const cb = typeof document !== "undefined" && document.body.classList.contains("colorblind-mode") ? 1 : 0;
    for(const m of d.marks){
      if(!m.root.visible) continue;
      const dx=m.root.position.x-player.pos.x,dz=m.root.position.z-player.pos.z;
      const inside = dx*dx+dz*dz<d.radius*d.radius;
      if(inside) d.warning=true;
      const u = m.shaderMat.uniforms;
      u.uTime.value = d.t;
      u.uRemain.value = rem;
      u.uDanger.value = inside ? 1 : 0;
      u.uColorblind.value = cb;
      if (m.shaftMat) {
        m.shaftMat.opacity = 0.52 + 0.45 * (1 - rem);
        m.shaft.scale.set(1 + (1 - rem) * 0.8, 1, 1 + (1 - rem) * 0.8);
      }
    }
    if(d.charge<=0) strike(d,e,player,manager,callbacks);
    return;
  }
  d.shot-=dt;
  d.wait-=dt;
  if(d.wait<=0) cast(d,e,player,manager,callbacks);
  else if(d.shot<=0 && los){
    const target=player.pos.clone().add(vec(0,1.23,0));
    manager._fireEnemyProjectile(e,target);
    d.shot=(1.69-phase*.19)*manager.difficulty.fireRateMult;
  }
}
