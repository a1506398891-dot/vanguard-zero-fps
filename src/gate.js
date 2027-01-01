import * as T from "three";
import { Lacquer, PI, TAU } from "./lacquer.js";

const stone=0x638288, dark=0x173744, tile=0x105960, white=0xb3c6bb, brass=0xb87931;
const gilt=0xe4a74a, bright=0xffdc86, red=0xa12e20, ink=0x0d2534;
const sides=[-1,1];

function pagoda(x,z,y,size,levels,rock){
  const p=rock;
  p.drum(dark,x,y-2.1*size,z,2.9*size,4.2*size,4*size,8);
  p.drum(ink,x,y-8.1*size,z,.16*size,8*size,3*size,7);
  for(let i=0;i<7;i++){
    const a=i*2.4;
    const dx=Math.cos(a)*2.65*size,dz=Math.sin(a)*2.65*size;
    p.drum(i%2?stone:dark,x+dx,y-2*size,z+dz,size, (4+Math.sin(i))*size,1.8*size,6);
    p.drum(i%2?dark:tile,x+dx,y-5*size,z+dz,.06*size,6*size,1.3*size,6);
  }
  p.drum(white,x,y+.17*size,z,4.35*size,.32*size,4.36*size,8);
  for(let i=0;i<levels;i++) {
    const h=y+size*(i*2.25), r=size*(3.8-i*.42);
    p.drum(red,x,h+size,z,r*.6,2*size,r*.56,8);
    p.drum(bright,x,h+1.16*size,z,r*.61,.87*size,r*.59,8);
    p.drum(gilt,x,h+1.72*size,z,r,.14*size,r,8);
    p.drum(ink,x,h+2.2*size,z,r,.91*size,r*.43,8);
    for(let k=0;k<8;k++){
      const a=(k+.5)*PI/4, u=Math.sin(a), v=Math.cos(a);
      p.box(dark,x+u*r*.574,h+size,z+v*r*.574,.24*size,1.64*size,.24*size,a);
      p.rod(tile,[x+u*r*.65,h+size*2.02,z+v*r*.65],[x+u*r*1.28,h+size*2.45,z+v*r*1.28],.32*size,.01*size,5);
    }
  }
  p.drum(gilt,x,y+size*(levels*2.25+1.4),z,size*.69,3*size,.03*size,8);
}

// 悬天龙阙。场内所有可碰撞石台和石栏由同一份尺寸生成。
export function buildGate() {
  const root=new T.Group(), body=new Lacquer(), lights=new Lacquer(), floor=new Lacquer();
  const boxes=[],spawn_points=[];
  const block=(x,z,w,d,h,tag)=>boxes.push({min:[x-w/2,0,z-d/2],max:[x+w/2,h,z+d/2],tag});
  const colliders={player_spawn:[0,0,17],player_yaw:0,arena_half:27,boxes,ramps:[],spawn_points};
  floor.box(ink,0,-.48,0,55,.84,55);
  for(let i=-9;i<9;i++) for(let j=-9;j<9;j++) {
    const x=3*i+1.5,z=3*j+1.5;
    const tint=new T.Color(0x406574).multiplyScalar(.87+.17*Math.sin(i*38.6+j*25.1));
    floor.box(tint,x,-.07,z,2.977,.14,2.977);
  }
  for(let n=0;n<3;n++){
    const radius=[5.4,13.5,22.8][n];
    for(const offset of [0,.17,.82]) floor.ring(offset===0?bright:gilt,0,.014,0,radius+offset,.035,PI/2,0,0,144);
    for(let i=0;i<64;i++){
      const a=i*TAU/64, x=Math.sin(a), z=Math.cos(a),r=radius+.5;
      floor.box(i%4?brass:bright,x*r,.018,z*r,i%4?.058:.21,.027,i%4?.22:.48,a);
      if(!n&&i%4===0) floor.box(brass,x*3.3,.01,z*3.3,.16,.026,3.44,a);
      if(n===1&&i%8===0){
        for(let j=0;j<3;j++){
          const r=12.7-j*.43;
          if((i/8>>j)&1) floor.box(gilt,x*r,.018,z*r,2.6,.03,.25,a);
          else for(const s of sides) floor.box(gilt,x*r+.74*s*z,.018,z*r-.74*s*x,1.1,.03,.25,a);
        }
      }
    }
  }
  floor.drum(tile,0,-.022,0,1.7,.14,1.7,8);
  floor.ring(gilt,0,.048,0,1.6,.042,PI/2);
  for(const s of sides) {
    block(27*s,0,.65,54,1.12,"perimeter");
    block(0,27*s,54,.65,1.12,"perimeter");
    for(const turn of [0,1]){
      const post=(u,v)=>turn?[v*s,u]:[u,v*s];
      const line=(color,y,w,h)=>{
        const [x,z]=post(0,27);
        body.box(color,x,y,z,54,h,w,turn*PI/2);
      };
      line(dark,.21,.75,.48); line(gilt,.43,.78,.05); line(white,1.09,.58,.18);
      for(let j=-6;j<=6;j++){
        const [x,z]=post(4.45*j,27);
        const tall=j%3===0;
        body.box(stone,x,.76,z,.72,1.6,.72);
        body.box(white,x,1.58,z,.92,.2,.92);
        body.drum(gilt,x,1.8,z,.34,.31,.14,8);
        if(tall) {
          body.drum(ink,x,3.3,z,.131,3.3,.09,8);
          body.drum(gilt,x,4.17,z,.54,.19,.61,8);
          lights.drum(0xff631a,x,4.71,z,.43,1,.43,8);
          body.drum(ink,x,5.36,z,.86,.36,.16,6);
          body.orb(gilt,x,5.63,z,.15);
        } else for(const off of [-1,1]){
          const [xx,zz]=post(4.45*j+off*1.25,27);
          body.box(white,xx,.76,zz,.2,.64,.2);
        }
      }
      const [xx,zz]=post(0,23);
      spawn_points.push([xx,0,zz]);
      for(const flip of sides){
        const [x,z]=post(8.6*flip,18.8);
        block(x,z,turn?2:4,turn?4:2,1.96,"cover");
        for(const [c,y,w,h,d] of [[dark,.92,3.91,1.88,1.93],[brass,.15,4,.21,2],[gilt,1.6,4,.12,2],[stone,1.82,4.08,.23,2.07]]){
          body.box(c,x,y,z,w,h,d,turn*PI/2);
        }
        for(const off of [-1.32,0,1.32]){
          const [u,v]=post(8.6*flip+off,17.82);
          body.box(tile,u,.94,v,.87,.87,.09,turn*PI/2,PI/4);
          body.box(gilt,u,.94,v,.46,.46,.14,turn*PI/2,PI/4);
        }
        const [sx,sz]=post(19*flip,22);
        spawn_points.push([sx,0,sz]);
      }
    }
    // 悬空汉阙的双梁、斗拱与金色天轨
    for(const d of sides){
      const x=12.8*d,z=31*s;
      for(const [y,b,t,h,c] of [[1,3.6,2.65,3,dark],[2.6,3,3,.34,gilt],[3.44,2.55,2.14,1.44,stone],
          [11.35,1.77,1.41,15,red],[4.75,1.97,1.96,.4,brass],[5.13,1.9,1.87,.18,bright],[16.1,1.71,1.75,.44,gilt],
          [17.4,1.67,2.3,1.4,ink],[18.1,2.49,2.5,.28,gilt],[18.7,3.1,3.16,.76,red],[19.45,3.04,4.2,1,tile]]) {
        body.drum(c,x,y,z,b,h,t,12);
      }
      for(let k=0;k<4;k++) {
        const a=k*PI/2;
        body.box(dark,x,16.91+k*.71,z,6+k*.75,.54,.88,a);
      }
      for(let k=0;k<3;k++){
        const xn=x+3.8*d, yn=13.6-k*1.68;
        body.drum(ink,xn,yn,z,.83,.96,.83,8);
        lights.orb(0xff6325,xn,yn,z,1.04,.83,1.04);
        body.drum(gilt,xn,yn+.811,z,.53,.16,.53);
        body.drum(gilt,xn,yn-.81,z,.53,.16,.53);
      }
      body.drum(brass,x+3.8*d,14.23,z,.06,9);
    }
    body.box(red,0,17.14,31*s,34,1.18,1.23);
    body.box(gilt,0,17.68,31*s,34,.16,1.44);
    body.box(ink,0,20.1,31*s,39,1.5,2.43);
    for(let j=-16;j<=16;j++){
      const u=j*1.36, rise=3.4*Math.pow(j/16,6);
      body.box(tile,u,20.45+rise,31*s,1.45,.46,6,0,.63*(j/16)**5);
      body.box(gilt,u,20.28+rise,28.03*s,1.48,.185,.22,0,.63*(j/16)**5);
    }
    body.box(gilt,0,18.01,29.6*s,5.8,4,.43);
    body.box(tile,0,18.01,29.6*s,5.36,3.56,.55);
    body.ring(gilt,0,18.01,29.24*s,1.43,.13);
    lights.box(0xffd366,0,18.01,29.2*s,1.58,1.58,.16,0,PI/4);
    for(const r of [9.85,10.18,10.94]) body.ring(r===10.18?dark:gilt,0,7.3,31*s,r,r===10.18?.34:.122,0,0,0,96);
    for(let k=0;k<48;k++){
      const a=k*TAU/48;
      const x=10.6*Math.sin(a), y=7.3+10.6*Math.cos(a);
      body.box(gilt,x,y,s*31,.16,k%6?.8:2.11,.64,0,-a);
      if(k%6===0) lights.orb(0xff9828,x,y,s*30.5,.33);
    }
  }
  for(let i=0;i<12;i++){
    const a=(i+.5)*TAU/12, r=62+(i%3)*11;
    pagoda(r*Math.sin(a),r*Math.cos(a),2.8+6*Math.sin(i*2),1.16+(i%3)*.34,3+i%3,body);
  }
  const ground=floor.mesh("JadeFloor",new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.28}));
  ground.material.name="JadeFloor";
  ground.receiveShadow=true;
  const gates=body.mesh("CelestialGate");
  gates.castShadow=gates.receiveShadow=true;
  root.add(ground,gates,lights.mesh("SkyLanterns",new T.MeshBasicMaterial({vertexColors:true})));
  return {mesh:root,colliders};
}
