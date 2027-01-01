import { CourtyardDetails } from "./courtyard.js";
import * as THREE from "three";

// 远景与实际世界共用相机方位。保留每张图的 HDR 环境反射，画卷只替换可见天幕。
const skyFragment = `
  uniform sampler2D peaks;
  uniform float clockTime;
  uniform float region;
  uniform vec3 bodyDir;
  varying vec3 ray;
  float grain(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  void main() {
    vec3 dir = normalize(ray);
    float az = atan(dir.x, -dir.z);
    float angle = asin(clamp(dir.y,-1.,1.));
    float t = clockTime;
    float night = step(1.5,region);
    float heat = step(.5,region) - night;
    // 两段山脉沿经度接合。越过极区前完全过渡到天光。
    float u = .405 + az * .31830989 + region * .177;
    float v = clamp(.315 + angle * .87, .002, .998);
    vec3 ink = texture2D(peaks,vec2(u,v)).rgb;
    float lightness = dot(ink,vec3(.26,.61,.13));
    float sky = smoothstep(.64,.92,lightness)*smoothstep(.39,.78,v);
    float moor = smoothstep(.14,.96,lightness);
    vec3 jade = ink * ink * vec3(1.06,1.14,1.08);
    jade += vec3(.015,.038,.044)*(1.-lightness);
    jade = mix(jade,vec3(.38,.63,.68),.33*sky);
    vec3 copper = mix(vec3(.065,.023,.027),vec3(1.62,.66,.204),pow(moor,1.45));
    copper += vec3(.12,.075,.04) * ink;
    copper = mix(copper,vec3(.74,.21,.086),sky*.45);
    vec3 indigo = mix(vec3(.012,.018,.043),vec3(.16,.255,.38),moor);
    indigo += vec3(.01,.018,.04)*ink;
    indigo = mix(indigo,vec3(.014,.045,.121),sky*.87);
    vec3 color = mix(mix(jade,copper,heat),indigo,night);
    vec3 zenith = mix(mix(vec3(.176,.422,.466),vec3(.325,.077,.06),heat),vec3(.006,.012,.045),night);
    color = mix(color,zenith,smoothstep(.49,1.08,angle));
    float edge = 1. - smoothstep(.018,.36,abs(angle-.07));
    float mist = .5+.28*sin(dir.x*14.+dir.z*5.+t*.074)+.22*sin(dir.z*31.-t*.09+angle*11.);
    vec3 haze = mix(mix(vec3(.95,.947,.76),vec3(1.05,.52,.19),heat),vec3(.16,.27,.45),night);
    color=mix(color,haze,edge*(.13+.24*mist));
    if (night > .5 && dir.y > .29) {
      vec2 p=dir.xz*146.;
      vec2 f=fract(p)-.5;
      float seed=grain(floor(p));
      float star=(1.-smoothstep(.02,.17,length(f)))*step(.969,seed);
      color += vec3(.72,.9,1.) * star * smoothstep(.36,.78,dir.y)*(.66+.28*sin(seed*1142.+t*1.5));
    }
    // 日月的角直径独立于屏幕宽高比，云纹穿过日轮。
    vec3 viewBody = mat3(viewMatrix)*bodyDir;
    vec3 viewDir = mat3(viewMatrix)*dir;
    vec2 projBody = viewBody.xy/max(-viewBody.z,.02);
    vec2 delta = viewDir.xy/max(-viewDir.z,.02)-projBody;
    float d = viewBody.z < -.13 ? length(delta) : 10.;
    float radius = mix(.105,.112,night);
    float disc = 1. - smoothstep(radius-.0018,radius+.0018,d);
    float cloud = smoothstep(.61,.96,lightness);
    vec3 aura = mix(vec3(.82,.35,.085),vec3(.13,.28,.49),night);
    color += aura * (exp(-6.*d)*.56+exp(-19.*d)*.86);
    vec3 body = mix(mix(vec3(1.06,.078,.023),vec3(3.6,1.75,.44),heat),vec3(1.58,2.28,2.76),night);
    float grainMoon = grain(floor(delta*93.));
    body *= 1. - night * .22 * (1.-cloud+grainMoon*.22);
    color = mix(color,body,disc*(.29+.71*cloud));
    gl_FragColor = vec4(color,1.);
  }
`;

function distantFlock() {
  // 每只飞鸟由身体、左右两片可弯折的翅膀组成，共用一个绘制批次。
  const positions=[], attributes=[];
  for(let i=0;i<11;i++) {
    const n=Math.ceil(i/2), side=i%2 ? 1 : -1;
    const x=-n*2.25, y=.64*Math.sin(i*13.2), z=side*n*2.35;
    function vertex(a,b,c,bend) {
      positions.push(x+a,y+b,z+c);
      attributes.push(i*3.31,bend);
    }
    for (const sign of [-1,1]) {
      vertex(.48,.025,0,0); vertex(-.42,0,0,0); vertex(.06,.18,.75*sign,.32);
      vertex(.06,.18,.75*sign,.32); vertex(-.42,0,0,0); vertex(-.56,.1,1.43*sign,.88);
      vertex(.6,0,0,0); vertex(-.52,-.11,0,0); vertex(-.3,0,.13*sign,0);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("flap",new THREE.Float32BufferAttribute(attributes,2));
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{ time:{value:0} }, side:THREE.DoubleSide,
    vertexShader:`
      attribute vec2 flap;
      uniform float time;
      void main(){
        vec3 p=position;
        p.y+=sin(time*.83+flap.x)*.45 + flap.y*sin(time*4.15+flap.x*.47);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.048,.065,.069,1.);}`,
  }));
}

export class Landscape {
  constructor(pipeline) {
    this.enabled = true;
    this.ready = false;
    this.scene = new THREE.Group();
    this.scene.visible = false;
    pipeline.worldScene.add(this.scene);
    pipeline.registerOutlineSkip(this.scene);
    this.uniforms = {
      peaks: {value:null}, region: {value:0}, clockTime: {value:0},
      bodyDir: {value:new THREE.Vector3()},
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(170,40,24),new THREE.ShaderMaterial({
      depthWrite:false, side:THREE.BackSide, uniforms:this.uniforms,
      vertexShader:`
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader:skyFragment
    }));
    // 等不透明物体写完深度再画远景，减少被墙体遮住的片元。
    this.sky.renderOrder = 100;
    this.details = new CourtyardDetails(this.scene);
    this.renderer = pipeline.renderer;
    this.flock = distantFlock();
    this.scene.add(this.sky, this.flock);
    this.setMap("arena");
    this.loaded = new THREE.TextureLoader().loadAsync("./assets/renders/peaks.webp").then(tex => {
      tex.wrapS = THREE.MirroredRepeatWrapping;
      this.uniforms.peaks.value = tex;
      this.ready = true;
      this.scene.visible = this.enabled;
    }).catch(() => console.warn("山水远景未载入，保留原有天空。"));
  }

  setMap(id) {
    const region = id === "skyport" ? 2 : id === "foundry" ? 1 : 0;
    this.details.setMap(id);
    this.uniforms.region.value = region;
    const az = id==="gate"?-.55:[-.295,1.08,-.229][region], el = id==="gate"?.35:[.368,.312,.414][region];
    this.uniforms.bodyDir.value.set(Math.sin(az)*Math.cos(el), Math.sin(el), -Math.cos(az)*Math.cos(el));
    this.flock.visible = region === 0;
  }

  render(camera,t) {
    if (!this.scene.visible) return;
    this.sky.position.copy(camera.position);
    this.details.update(t,this.renderer.domElement.height);
    this.uniforms.clockTime.value = t;
    const a=.79 + t*.041;
    this.flock.position.set(88*Math.sin(a),34+2.3*Math.sin(a*3.8),-88*Math.cos(a));
    this.flock.rotation.y=-a;
    this.flock.material.uniforms.time.value=t;
  }
}

