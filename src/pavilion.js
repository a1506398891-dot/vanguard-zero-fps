import * as T from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

// Pillar centre radius, floor, eave support and inner window radius.
// All the extra joinery stays inside the existing tower footprint.
const floors = {
  arena: [[3.25,1.52,5.42,2.34],[2.565,6.4,9.7,1.84],[1.955,10.75,13.45,1.44]],
  skyport: [[2.355,7.6,11.2,1.955]],
};

export function addJoinery(group,id) {
  if(!floors[id]) return;
  const parts=[], lights=[];
  const wood = 0x572a21, red=0x952f1b, ink=0x173541, trim=0xd19449;
  function add(g, color, glowing=false) {
    const rgb=new T.Color(color), n=g.attributes.position.count, c=new Float32Array(n*3);
    for(let i=0;i<n;i++)rgb.toArray(c,3*i);
    g.setAttribute("color",new T.BufferAttribute(c,3));
    (glowing?lights:parts).push(g);
  }
  for (const [R,floor,ceiling,wall] of floors[id]){
    const width=r=>2*r*Math.tan(Math.PI/8);
    const face=R*Math.cos(Math.PI/8);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4,b=a+Math.PI/8;
      const post=(y,h,r,t,color)=>{
        const g=new T.CylinderGeometry(t,r,h,12);
        add(g.translate(R*Math.sin(b),y,R*Math.cos(b)),color);
      };
      const beam=(x,y,z,w,h,d,color,lit=false,angle=0)=>{
        const g=new T.BoxGeometry(w,h,d);
        g.rotateZ(angle).translate(x,y,z).rotateY(a);
        add(g,color,lit);
      };
      // Stone plinth and bands under the column capital.
      post(floor+.105,.21,.32,.3,ink);
      post(floor+.25,.105,.296,.221,trim);
      post(floor+.36,.13,.232,.209,wood);
      post(ceiling-.49,.085,.221,.24,trim);
      post(ceiling-.33,.27,.231,.325,wood);
      post(ceiling-.169,.108,.324,.323,trim);
      const full=width(face);
      beam(0,ceiling-.19,face,full,.28,.23,ink);
      beam(0,ceiling-.34,face,full,.042,.26,trim);
      for(const s of [-1,1]){
        // Alternating bracket arms, projecting layered cornice and diagonal braces.
        for(let j=0;j<3;j++) {
          beam(s*full*.48,ceiling-.39+j*.129,face+.08+j*.067,.36+j*.258,.135,.48+j*.123,j===1?red:wood);
        }
        beam(s*(full*.5-.32),ceiling-.584,face,.72,.086,.13,wood,false,s*-.64);
      }
      // Deep-set glowing paper windows with timber lattice.
      const mid=(ceiling+floor)*.5,H=ceiling-floor,ww=width(wall);
      beam(0,mid,wall,ww,H,.074,wood);
      beam(0,mid+.03,wall+.048,ww*.862,H*.527,.036,0xffbc67,true);
      for(let j=-4;j<=4;j++){
        beam(j*ww*.104,mid+.03,wall+.078,.047,H*.556,.062,wood);
      }
      for(const r of [-.272,-.177,.173,.273]){
        beam(0,mid+r*H+.03,wall+.082,ww*.93,.064,.069,wood);
      }
      for(const s of [-1,1]){
        beam(0,mid+s*.317*H,wall+.036,ww,.123,.16,ink);
        beam(0,mid+s*.348*H,wall+.042,ww,.035,.155,trim);
      }
      // Perimeter balustrade.
      beam(0,floor+.118,face,full,.18,.14,wood);
      beam(0,floor+.67,face,full,.092,.129,red);
      beam(0,floor+.726,face,full,.032,.131,trim);
      for(let j=-2;j<=2;j++)beam(j*full*.163,floor+.423,face,.062,.51,.08,wood);
    }
  }
  // Two batches per pagoda, no per-frame geometry work or additional lights.
  for(const [pieces,material] of [
    [parts,new T.MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.66})],
    [lights,new T.MeshBasicMaterial({vertexColors:true})],
  ]){
    const mesh=new T.Mesh(mergeGeometries(pieces,false),material);
    mesh.name=pieces===parts?"PavilionTimber":"WindowPaper";
    mesh.receiveShadow=pieces===parts;
    mesh.castShadow=false;
    group.add(mesh);
    pieces.forEach(g=>g.dispose());
  }
}
