import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// 地砖下的积墨按碰撞体烘焙一遍，切换地图时复用。不需要额外的全屏通道。
export function shadePaving(root, colliders, active) {
  const size = 512, pixels = new Uint8Array(size*size);
  pixels.fill(255);
  for (const box of colliders.boxes) {
    if (box.min[1] > .25) continue;
    const reach = box.tag === "reactor" ? 4.5 : 2.2;
    const [x0,,z0]=box.min, [x1,,z1]=box.max;
    const edge=n=>Math.max(0,Math.min(size,Math.round(size*(.5+n/80))));
    const minX=edge(x0-reach), maxX=edge(x1+reach), minZ=edge(z0-reach), maxZ=edge(z1+reach);
    for(let v=minZ; v<maxZ; v++) {
      const z=(v+.5)*80/size-40;
      const dz=Math.max(0,z0-z,z-z1);
      for(let u=minX; u<maxX; u++) {
        const x=(u+.5)*80/size-40;
        const dx=Math.max(0,x0-x,x-x1);
        const d=Math.min(Math.hypot(dx,dz)/reach,1);
        const shade=255-108*(1-d)**3;
        pixels[v*size+u]=Math.min(pixels[v*size+u],shade);
      }
    }
  }
  const mask = new THREE.DataTexture(pixels,size,size,THREE.RedFormat);
  mask.minFilter = mask.magFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  root.traverse(mesh => {
    const mat = mesh.material;
    if (!mat || !/(Floor|Marble|MotifStone)/.test(mat.name)) return;
    mat.onBeforeCompile = shader => {
      shader.uniforms.inkContact = {value:mask};
      shader.uniforms.inkActive = active;
      shader.vertexShader = "varying vec3 pCourtyard;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "#include <begin_vertex>\n pCourtyard = position;");
      shader.fragmentShader = `
        uniform sampler2D inkContact;
        uniform float inkActive;
        varying vec3 pCourtyard;
      ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
        if(inkActive>.5 && pCourtyard.y<.65) {
          float shadow = texture2D(inkContact,pCourtyard.xz/80.+.5).r;
          outgoingLight *= mix(vec3(.12,.20,.29),vec3(1.),mix(shadow*shadow,1.,smoothstep(.06,.65,pCourtyard.y)));
        }
        #include <opaque_fragment>
      `);
    };
  });
}

function emberField() {
  const geo = new THREE.BufferGeometry();
  const points=[];
  for(let n=0;n<200;n++) {
    points.push(n%2 ? 9 : -9, n*1.9416, (n*.61803)%1);
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  const sparks = new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms:{t:{value:0}, pixelHeight:{value:768}}, transparent:true, depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float t;
      uniform float pixelHeight;
      varying float fade;
      void main(){
        float life=fract(t*(.16+.1*fract(position.y))+position.z);
        float phase=position.y+t*.148;
        float r=3.45+1.9*life+sin(phase*1.7)*.42;
        vec3 p=vec3(position.x+r*cos(phase),1.3+life*12.,r*sin(phase));
        p.x += .49*sin(phase*3.+life*9.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(.13*pixelHeight/max(eye.z*-1.,1.),1.,22.);
        fade=sin(3.141593*life)*smoothstep(1.,3.,-eye.z);
      }`,
    fragmentShader:`
      varying float fade;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float amp=exp(-dot(q,q)*18.)+.9*exp(-dot(q*vec2(3.,1.),q*vec2(3.,1.))*32.);
        gl_FragColor=vec4(1.82,.49,.075,fade*amp);
      }`
  }));
  sparks.frustumCulled=false;
  return sparks;
}

// 外墙飞檐上方架起四排灯索。用顶点色合批灯笼、铜环、丝穗与灯杆。
function makeLanterns() {
  const pieces=[], glows=[];
  const bronze = new THREE.Color(0x533626), gold = new THREE.Color(0xd29243);
  const cable = new THREE.Color(0x685044);
  function add(g,c) {
    const colors = [];
    for(let i=0;i<g.attributes.position.count;i++) {
      const intensity = typeof c==="function" ? c(g.attributes.position.getY(i)) : c;
      colors.push(intensity.r,intensity.g,intensity.b);
    }
    g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    pieces.push(g);
    return g;
  }
  function pipe(a,b,r,c) {
    const dir=b.clone().sub(a);
    const g=new THREE.CylinderGeometry(r,r,dir.length(),6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()));
    const pos=a.clone().lerp(b,.5);
    add(g,c).translate(pos.x,pos.y,pos.z);
  }
  const silk = new THREE.Color(0xc41c0a), light = new THREE.Color(1.98,.419,.025);
  const point = (side,x,y)=>new THREE.Vector3(x,y,-36.95).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI*.5*side);
  for(let side=0;side<4;side++) {
    for(let i=-1;i<=1;i++){
      const x=i*32;
      pipe(point(side,x,0),point(side,x,10.5),.128,bronze);
      pipe(point(side,x,10.45),point(side,x,10.84),.17,gold);
    }
    for(let k=-1;k<=0;k++) {
      const pos=t=>point(side,32*(t+k),10.1-9*t*(1-t));
      for(let j=0;j<12;j++) pipe(pos(j/12),pos((j+1)/12),.071,cable);
      for(let j=1;j<=5;j++) {
        const anchor=pos(j/6);
        const {x,y,z}=anchor.clone().add(new THREE.Vector3(0,-1,0));
        pipe(anchor,new THREE.Vector3(x,y+.5,z),.055,bronze);
        add(new THREE.SphereGeometry(1,12,10),v=>silk.clone().lerp(light, Math.pow(1-Math.abs(v),.67))).scale(.50,.72,.50).translate(x,y,z);
        for(const sign of [-1,1]) {
          add(new THREE.CylinderGeometry(.30,.30,.14,12),gold).translate(x,y+sign*.63,z);
        }
        add(new THREE.CylinderGeometry(.048,.095,.59,6),silk).translate(x,y-.98,z);
        glows.push(x,y,z);
      }
    }
  }
  const geom = mergeGeometries(pieces,false);
  for(const g of pieces) g.dispose();
  const row = new THREE.Mesh(geom,new THREE.MeshBasicMaterial({vertexColors:true,fog:false}));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(glows,3));
  const halo = new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms:{ height:{value:768}, strength:{value:1}, time:{value:0} },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float height;
      uniform float time;
      varying float vPulse;
      void main(){
        float ph = position.x * .37 + position.z * .53;
        vPulse = .84 + .16 * sin(time * 2.4 + ph) * cos(time * 1.15 - ph * .68);
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_PointSize=min(240.,height*projectionMatrix[1][1]*2.1*(.93+.09*vPulse)/max(-eye.z,1.));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float strength;
      varying float vPulse;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(1.,.26,.042,exp(-dot(p,p)*19.)*strength*vPulse);
      }`
  }));
  row.add(halo);
  return {row,halo};
}

export class CourtyardDetails {
  constructor(group) {
    this.embers=emberField();
    this.lanterns=makeLanterns();
    const shade = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      vertexShader:`
        varying vec2 tex;
        void main(){
          tex=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 tex;
        void main(){
          float density=max(0.,1.-dot(tex,tex));
          gl_FragColor=vec4(.014,.018,.023,.57*density*density);
        }`
    });
    this.shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),shade,64);
    this.shadow.count=0;
    this.shadow.frustumCulled=false;
    this.shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.matrix=new THREE.Matrix4();
    group.add(this.embers,this.lanterns.row,this.shadow);
  }
  groundEnemies(enemies) {
    let count=0;
    for (const enemy of enemies) {
      if(!enemy.alive || enemy.spec.isFlying) continue;
      const p=enemy.group.position;
      const radius=enemy.spec.radius*1.48;
      this.matrix.makeScale(radius,1,radius).setPosition(p.x,p.y+.046,p.z);
      this.shadow.setMatrixAt(count++,this.matrix);
      if (count===this.shadow.instanceMatrix.count) break;
    }
    this.shadow.count=count;
    if(count) this.shadow.instanceMatrix.needsUpdate=true;
  }
  setMap(id) {
    this.lanterns.row.visible=id!=="gate";
    this.embers.visible=id==="foundry";
    this.lanterns.row.scale.setScalar(id==="foundry" ? .949 : 1);
    this.lanterns.halo.material.uniforms.strength.value=id==="skyport" ? .54 : .14;
  }
  update(time,height) {
    this.embers.material.uniforms.t.value=time;
    this.embers.material.uniforms.pixelHeight.value=height;
    this.lanterns.halo.material.uniforms.height.value=height;
    this.lanterns.halo.material.uniforms.time.value=time;
  }
}
