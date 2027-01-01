/** Node 24+. Export the procedural dragon including a seamless 6 second idle loop. */
import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";
import * as T from "../vendor/three/build/three.module.js";

registerHooks({
  resolve(name,context,next) {
    let source=null;
    if (name==="three") source="../vendor/three/build/three.module.js";
    if (name.startsWith("three/addons/")) source=name.replace("three/addons/","../vendor/three/examples/jsm/");
    if(source) return {url:new URL(source,import.meta.url).href,shortCircuit:true};
    return next(name,context);
  }
});
const { buildDragon, bindDragon, poseDragon }=await import("../src/dragon.js");
const root=buildDragon(), rig=bindDragon(root);
const data={
  asset:{version:"2.0",generator:"Vanguard Zero / Qinglong"},
  scene:0,scenes:[{nodes:[0]}],nodes:[],meshes:[],
  extensionsUsed:["KHR_materials_unlit"],
  materials:[
    {name:"Celadon and brass",pbrMetallicRoughness:{metallicFactor:.39,roughnessFactor:.41}},
    {name:"Thunder pearl",extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.8}}
  ],
  bufferViews:[],accessors:[],buffers:[],
};
const parts=[];
let offset=0;
function accessor(array,type,target=0,bounds=false){
  const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
  const view={buffer:0,byteOffset:offset,byteLength:bytes.length};
  if(target) view.target=target;
  const width={SCALAR:1,VEC3:3,VEC4:4}[type];
  const item={bufferView:data.bufferViews.push(view)-1, count:array.length/width,
    componentType:array instanceof Float32Array?5126:5125,type};
  if(bounds) {
    item.min=Array(width).fill(Infinity);
    item.max=Array(width).fill(-Infinity);
    for(let i=0;i<array.length;i++) {
      const j=i%width;
      item.min[j]=Math.min(item.min[j],array[i]);
      item.max[j]=Math.max(item.max[j],array[i]);
    }
  }
  parts.push(bytes);
  offset+=bytes.length;
  return data.accessors.push(item)-1;
}
const meshes=new Map(), nodes=[];
root.traverse(n=>nodes.push(n));
for(const [index,n] of nodes.entries()){
  const item={name:n.name==="Claw"?"Claw_"+index:n.name,translation:n.position.toArray(),
    rotation:n.quaternion.toArray(),scale:n.scale.toArray()};
  if(n.children.length) item.children=n.children.map(k=>nodes.indexOf(k));
  if(n.isMesh) {
    const g=n.geometry;
    if(!meshes.has(g)){
      const primitive={attributes:{
        POSITION:accessor(g.attributes.position.array,"VEC3",34962,true),
        NORMAL:accessor(g.attributes.normal.array,"VEC3",34962),
        COLOR_0:accessor(g.attributes.color.array,"VEC3",34962)},
        indices:accessor(new Uint32Array(g.index.array),"SCALAR",34963), material:n.material.isMeshBasicMaterial?1:0};
      meshes.set(g,data.meshes.push({name:item.name,primitives:[primitive]})-1);
    }
    item.mesh=meshes.get(g);
  }
  data.nodes.push(item);
}
const anim={name:"Qinglong_Float",samplers:[],channels:[]};
const frames=144, seconds=6, keys=nodes.map(()=>({rotation:[],translation:[],scale:[]}));
const times=Float32Array.from({length:frames+1},(_,i)=>i*seconds/frames);
const input=accessor(times,"SCALAR",0,true);
for(let i=0;i<=frames;i++){
  const phase=(i%frames)*2*Math.PI/frames;
  poseDragon(rig,1.32+1.24*Math.sin(phase));
  root.position.y=.4*Math.sin(phase*2);
  root.rotation.y=.19*Math.sin(phase);
  rig.chin.rotation.x=.34+.13*Math.sin(phase*3);
  rig.left.rotation.z=.14*Math.sin(phase*2);
  rig.right.rotation.z=.12*Math.cos(phase*2);
  for(const [node,n] of nodes.entries()) {
    const f=keys[node], q=n.quaternion.clone().normalize();
    if(i && q.dot(new T.Quaternion().fromArray(f.rotation,(i-1)*4))<0) q.set(-q.x,-q.y,-q.z,-q.w);
    f.rotation.push(...q.toArray());
    f.translation.push(...n.position.toArray());
    f.scale.push(...n.scale.toArray());
  }
}
for(const [node,tracks] of keys.entries()){
  for(const [path,values] of Object.entries(tracks)){
    const width=path==="rotation"?4:3;
    if(values.every((v,i)=>Math.abs(v-values[i%width])<1e-7))continue;
    const output=accessor(new Float32Array(values),width===4?"VEC4":"VEC3");
    const sampler=anim.samplers.push({input,output,interpolation:"LINEAR"})-1;
    anim.channels.push({sampler,target:{node,path}});
  }
}
data.animations=[anim];
data.buffers.push({byteLength:offset});
const binary=Buffer.concat(parts);
let json=JSON.stringify(data);
while(Buffer.byteLength(json)%4)json+=" ";
const meta=Buffer.from(json);
const size=28+meta.length+binary.length;
const header=Buffer.alloc(20),chunk=Buffer.alloc(8);
[0x46546c67,2,size,meta.length,0x4e4f534a].forEach((v,i)=>header.writeUInt32LE(v,i*4));
chunk.writeUInt32LE(binary.length,0);
chunk.writeUInt32LE(0x004e4942,4);
const file=Buffer.concat([header,meta,chunk,binary]);

// Reload the exact byte stream with the game's glTF loader and test every keyframe.
const {GLTFLoader}=await import("../vendor/three/examples/jsm/loaders/GLTFLoader.js");
const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),"");
const mixer=new T.AnimationMixer(gltf.scene);
const clip=gltf.animations[0];
mixer.clipAction(clip).play();
let triangles=0;
gltf.scene.traverse(n=>{if(n.isMesh)triangles+=n.geometry.index.count/3;});
if(!gltf.scene.getObjectByName("Weakpoint") || triangles!==66640 || clip.duration!==seconds)throw Error("Unexpected rig");
for(const time of times) {
  mixer.setTime(time);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(n=>{if(!n.matrixWorld.elements.every(Number.isFinite))throw Error(n.name);});
}
writeFileSync(process.argv[2] || "Qinglong.glb",file);
console.log({size,nodes:nodes.length,triangles,tracks:clip.tracks.length,seconds});
