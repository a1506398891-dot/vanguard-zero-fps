// 静态部件以顶点色合并，铰接部位单独保留局部坐标。
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const PI = Math.PI, TAU = PI*2;
const up = vec(0,1,0);

export class Lacquer {
  shapes = [];

  add(geo, color, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
    const tint = new T.Color(color);
    const g = geo.index ? geo : geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
    g.deleteAttribute("uv");
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,"YXZ")));
    g.translate(x,y,z);
    const rgb = new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
    g.setAttribute("color",new T.BufferAttribute(rgb,3));
    this.shapes.push(g);
    return g;
  }
  orb(c,x,y,z,w,h=w,d=w,rz=0,rx=0,ry=0,n=12) {
    this.add(new T.SphereGeometry(1,n,Math.max(4,n*.625|0)).scale(w,h,d),c,x,y,z,rx,ry,rz);
  }
  box(c,x,y,z,w,h,d,ry=0,rz=0,rx=0) {
    this.add(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  }
  drum(c,x,y,z,r,h,t=r,n=12) {
    this.add(new T.CylinderGeometry(t,r,h,n),c,x,y,z);
  }
  ring(c,x,y,z,r,w,rx=0,ry=0,rz=0,n=48) {
    this.add(new T.TorusGeometry(r,w,6,n),c,x,y,z,rx,ry,rz);
  }
  rod(c,a,b,r,s=r,n=8) {
    const p=vec(...a), axis=vec(...b).sub(p);
    const g=new T.CylinderGeometry(s,r,axis.length(),n);
    p.addScaledVector(axis,.5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
    this.add(g,c,p.x,p.y,p.z);
  }
  // 按控制点的半径插值。紧贴轮廓的细棱形成描金边。
  sweep(c,points,sides=7,steps=14,flat=1) {
    const path = new T.CatmullRomCurve3(points.map(([x,y,z])=>vec(x,y,z)));
    const positions=[], indices=[];
    let tangent=path.getTangent(0);
    let axis=vec().crossVectors(tangent,Math.abs(tangent.y)>.97 ? vec(0,0,1) : up).normalize();
    for(let i=0;i<=steps;i++){
      const f=i/steps, p=path.getPoint(f), t=path.getTangent(f);
      axis.applyQuaternion(new T.Quaternion().setFromUnitVectors(tangent,t));
      const across=vec().crossVectors(t,axis);
      tangent=t;
      const k=f*(points.length-1), j=Math.min(k|0,points.length-2);
      const r=Math.max(.001,T.MathUtils.lerp(points[j][3],points[j+1][3],k-j));
      for(let m=0;m<sides;m++){
        const a=TAU*m/sides;
        positions.push(...p.clone().addScaledVector(axis,r*Math.cos(a)).addScaledVector(across,r*flat*Math.sin(a)).toArray());
        if(i>0) {
          const v=i*sides+m, w=i*sides+(m+1)%sides;
          indices.push(v-sides,w-sides,v,w-sides,w,v);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    this.add(g,c);
  }
  mesh(name, material) {
    const geo = mergeGeometries(this.shapes);
    this.shapes.length=0;
    const mesh = new T.Mesh(geo,material ?? new T.MeshStandardMaterial({vertexColors:true, metalness:.35,roughness:.52}));
    mesh.name=name;
    return mesh;
  }
}
