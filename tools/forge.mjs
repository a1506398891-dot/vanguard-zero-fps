// Rebuild the articulated models with Node 22+ from the vendored Three library.
// Coordinates are metres. Every joint is a separate GLB node. Batch once here,
// retaining vertex occlusion, UVs, indexed normals and animation anchors in game.
import * as T from '../vendor/three/build/three.module.js';
import {writeFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
const {sin,cos,PI,abs,sqrt,pow,max,min,sign}=Math, tau=PI*2, sides=[-1,1];
const v=a=>new T.Vector3(...a), dot=(a,b,t)=>a+(b-a)*t;
const mat={
  ink:['InkSilk',0x152431,.04,.73], cloth:['SongCeladon',0x235365,.1,.52],
  red:['SongLacquerRed',0xbc1921,.12,.48], hide:['Cordovan',0x452328,.08,.59],
  black:['SongEbony',0x101921,.35,.45], steel:['BlueSteel',0x32485b,.69,.32],
  jade:['InkJadeBamboo',0x11605e,.42,.28], ivory:['InkWashPorcelain',0xb1d9cb,.2,.24],
  gold:['SongGilt',0xc38b42,.76,.31], bronze:['SongBronze',0x80532d,.7,.38],
  silk:['SilkGold',0xe9b85d,.56,.39], iron:['BurnishedIron',0x8da7ac,.78,.27],
  ruby:['Cinnabar',0x982323,.38,.31], bone:['WarmIvory',0xedd8a8,.27,.38],
  fire:['GlowRed',0xff4a12,.12,.26,0xff2606],hot:['AmberCore',0xffdc7f,.08,.34,0xffab38],
  aura:['InkCyanAura',0x30ffd6,.18,.25,0x1fc79a],glass:['OpticGlass',0x78b0b4,.1,.18,0,.075],
  iris:['HoloReticleMat',0x26aeab,.16,.22,0x1d9382],dot:['HoloDotMat',0xff340e,.1,.28,0xe73212],
  skin:['SunBaked',0xb87953,.04,.65],
};
const separate={glass:'OpticGlass',iris:'HoloReticleRing',dot:'HoloReticleDot'};
let nodes=[],meshes=[],buckets=[],primitives=0;
function joint(parent,name,...translation) {
  const node={name,children:[],translation:translation.length?translation:[0,0,0]};
  const id=nodes.push(node)-1;
  if(parent!=null)nodes[parent].children.push(id);else node.extras={forged:true};
  buckets[id]=new Map();
  return id;
}
function batch(p,m,g) {
  const b=buckets[p];
  if(!b.has(m))b.set(m,{pos:[],nor:[],uv:[],tone:[],ind:[]});
  const h=b.get(m),base=h.pos.length/3;
  const {position,normal,uv,shade}=g.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    h.pos.push(x,y,z);
    h.nor.push(normal.getX(i),normal.getY(i),normal.getZ(i));
    h.uv.push(uv.getX(i),uv.getY(i));
    const f=shade?shade.getX(i):1;
    const q=min(255,Math.round(255*f));
    h.tone.push(q,q,q,255);
  }
  for(let i=0;i<(g.index?.count??position.count);i++)h.ind.push(base+(g.index?g.index.getX(i):i));
  g.dispose();
}
function surface(p,m,n,k,fn,seam=false) {
  const pos=[],uv=[],tone=[],ix=[];
  for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
    const u=i/n,w=j/k,[x,y,z,f=1,s=u,t=w]=fn(u,w,j,i);
    pos.push(x,y,z);uv.push(s,t);tone.push(f);
    if(j&&i){const d=j*(n+1)+i,a=d-n-2;ix.push(a,a+1,d,a,d,d-1);}
  }
  const g=new T.BufferGeometry();
  for(const [id,arr,num] of [['position',pos,3],['uv',uv,2],['shade',tone,1]])g.setAttribute(id,new T.Float32BufferAttribute(arr,num));
  g.setIndex(ix);g.computeVertexNormals();
  if(seam){
    const a=g.attributes.normal;
    for(let j=0;j<=k;j++){
      const i=j*(n+1),l=i+n;
      const q=new T.Vector3().fromBufferAttribute(a,i).add(new T.Vector3().fromBufferAttribute(a,l)).normalize();
      for(const t of [i,l])a.setXYZ(t,q.x,q.y,q.z);
    }
  }
  batch(p,m,g);
}
const spow=(q,e)=>sign(q)*abs(q)**e;
// [height, half width, half depth, offset x, offset z, shade]. Superellipse sections.
function loft(p,m,rows,n=18,e=1,deform=null) {
  const cap=r=>[r[0],.00002,.00002,r[3],r[4],.58], rr=[cap(rows[0]),...rows,cap(rows.at(-1))];
  surface(p,m,n,rr.length-1,(u,w,j)=>{
    const [y,rx,rz=rx,cx=0,cz=0,f=1]=rr[j],a=u*tau;
    const pt=[cx+rx*spow(sin(a),e),y,cz+rz*spow(cos(a),e),f];
    return deform?deform(pt,a,j,w):pt;
  },true)
}
function bead(p,m,at,sc,n=12,k=8) {
  if(typeof sc==='number')sc=[sc,sc,sc];
  batch(p,m,new T.SphereGeometry(1,n,k).scale(...sc).translate(...at));
}
function axis(a,b) {
  const d=v(b).sub(v(a)).normalize();
  const t=abs(d.x)>.97?new T.Vector3(0,0,1):new T.Vector3(1,0,0);
  const z=t.clone().cross(d).normalize(),x=d.clone().cross(z);
  return [x,d,z];
}
function rod(p,m,a,b,r,rt=r,n=12,border=.13,e=1) {
  const [x,d,z]=axis(a,b),L=v(b).distanceTo(v(a));
  if(!Array.isArray(r))r=[r,r];if(!Array.isArray(rt))rt=[rt,rt];
  const f=min(.24,border*min(...r,...rt)/L);
  const profile=[[0,.0001,.6],[0,1-border,.76],[f,1,.97],[1-f,1,1],[1,1-border,.86],[1,.0001,.6]];
  surface(p,m,n,5,(u,w,j)=>{
    const [t,s,h]=profile[j],ang=u*tau;
    const pt=v(a).addScaledVector(d,t*L).addScaledVector(x,dot(r[0],rt[0],t)*s*spow(sin(ang),e))
      .addScaledVector(z,dot(r[1],rt[1],t)*s*spow(cos(ang),e));
    return [...pt.toArray(),h,u,t];
  },true)
}
function ring(p,m,at,r,b,ax='z',n=32,k=7) {
  const g=new T.TorusGeometry(r,b,k,n);
  if(ax==='x')g.rotateY(PI/2);
  if(ax==='y')g.rotateX(PI/2);
  batch(p,m,g.translate(...at));
}
function wire(p,m,pts,r,n=0,k=6) {
  const curve=new T.CatmullRomCurve3(pts.map(v));
  batch(p,m,new T.TubeGeometry(curve,n||max(6,pts.length*2),r,k,false));
}
// Tileable damask, hammer marks and fine brushed grain. Embedded sRGB tiles
// also travel with the model when opened in an external glTF viewer.
function finish(kind){
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
  const chunk=(id,bytes)=>{
    const body=Buffer.concat([Buffer.from(id),bytes]);
    return Buffer.concat([u32(bytes.length),body,u32(crc32(body))]);
  };
  const N=192,raster=Buffer.alloc((1+3*N)*N);
  let seed=35;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  for(let y=0;y<N;y++) {
    const grain=noise();
    for(let x=0;x<N;x++) {
      const u=x/N*tau,w=y/N*tau, i=y*(3*N+1)+1+x*3;
      const a=cos(7*u+3*sin(w*4))*.5+.5,b=cos(w*8+u+sin(u*7)*2)*.5+.5;
      const cell=abs(cos(6*u)+cos(6*w));
      const line=cell<.14||abs(cell-.39)<.095;
      let f;
      if(kind==='damask'){
        f=186+(line?32:0)+16*((x+y)%2)+22*noise();
      }else if(kind==='metal'){
        f=199+19*grain+16*noise()+14*a*b+7*b;
      }else{
        f=184+29*a*b+13*grain+23*noise()+8*b;
      }
      raster[i]=min(255,f+(line&&kind==='damask'?10:0));raster[i+1]=f;raster[i+2]=f;
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(N),u32(N),Buffer.from([8,2,0,0,0])])),
    chunk('IDAT',deflateSync(raster)),chunk('IEND',Buffer.alloc(0))]);
}
function exportGLB(file) {
  const materials=[],accessors=[],bufferViews=[],pieces=[];
  const images=[],textures=[];
  let bytes=0;
  const texture=name=>{
    let i=images.findIndex(a=>a.name===name);
    if(i!==-1)return i;
    const buf=finish(name),extra=(4-buf.length%4)%4;
    const bufferView=bufferViews.push({buffer:0,byteOffset:bytes,byteLength:buf.length})-1;
    pieces.push(buf,Buffer.alloc(extra));bytes+=buf.length+extra;
    images.push({name,bufferView,mimeType:'image/png'});
    return textures.push({source:images.length-1})-1;
  };
  function push(arr,type,componentType,normalized=false,bounds=false){
    const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type];
    const buf=Buffer.from(arr.buffer);
    const bufferView=bufferViews.push({buffer:0,byteOffset:bytes,byteLength:buf.length,target:type==='SCALAR'?34963:34962})-1;
    const a={bufferView,type,componentType,count:arr.length/size};
    if(normalized)a.normalized=true;
    if(bounds){
      a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(()=>-Infinity);
      arr.forEach((q,i)=>{if(!Number.isFinite(q))throw Error('Invalid coordinate in '+file);const j=i%3;a.min[j]=min(q,a.min[j]);a.max[j]=max(q,a.max[j]);});
    }
    const extra=(4-buf.length%4)%4;
    pieces.push(buf,Buffer.alloc(extra));bytes+=buf.length+extra;
    return accessors.push(a)-1;
  }
  const col=x=>new T.Color(x).toArray();
  for(const [id,bucket] of buckets.entries())for(const [key,b] of bucket){
    const [name,c,metallicFactor,roughnessFactor,glow=0,alpha=1]=mat[key];
    let material=materials.findIndex(m=>m.name===name);
    if(material<0){
      const m={name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...col(c),alpha],metallicFactor,roughnessFactor},emissiveFactor:col(glow)};
      if(['ink','cloth','red'].includes(key))m.pbrMetallicRoughness.baseColorTexture={index:texture('damask')};
      if(['steel','bronze','gold','iron','black'].includes(key))m.pbrMetallicRoughness.baseColorTexture={index:texture('metal')};
      if(['jade','hide','ruby'].includes(key))m.pbrMetallicRoughness.baseColorTexture={index:texture('enamel')};
      if(alpha<1)m.alphaMode='BLEND';
      material=materials.push(m)-1;
    }
    const tag=separate[key]||(nodes[id].name==='Torso'&&key==='cloth'?'HeroTunicTorso':nodes[id].name+'_'+key);
    const attributes={
      POSITION:push(new Float32Array(b.pos),'VEC3',5126,false,true),
      NORMAL:push(new Float32Array(b.nor),'VEC3',5126),
      TEXCOORD_0:push(new Uint16Array(b.uv.map(x=>Math.round(min(1,max(0,x))*65535))),'VEC2',5123,true),
      COLOR_0:push(new Uint8Array(b.tone),'VEC4',5121,true)
    };
    const indices=b.pos.length/3<65536?push(new Uint16Array(b.ind),'SCALAR',5123):push(new Uint32Array(b.ind),'SCALAR',5125);
    const mesh=meshes.push({name:tag,primitives:[{attributes,indices,material}]})-1;
    nodes[id].children.push(nodes.push({name:tag,mesh})-1);
    primitives+=b.ind.length/3;
  }
  for(const n of nodes)if(!n.children?.length)delete n.children;
  const json={asset:{version:'2.0',generator:'Moying / Forge'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,materials,accessors,bufferViews,buffers:[{byteLength:bytes}]};
  if(images.length)Object.assign(json,{images,textures});
  let txt=JSON.stringify(json);while(Buffer.byteLength(txt)%4)txt+=' ';
  const j=Buffer.from(txt);
  const header=(...numbers)=>Buffer.from(new Uint32Array(numbers).buffer);
  const bin=Buffer.concat([header(0x46546c67,2,28+j.length+bytes,j.length,0x4e4f534a),j,header(bytes,0x004e4942),...pieces]);
  writeFileSync(new URL('../assets/models/'+file+'.glb',import.meta.url),bin);
  console.log(file,primitives,'triangles',meshes.length,'batches',bin.length,'bytes');
  nodes=[];buckets=[];meshes=[];primitives=0;
}

// Front of the hero is -Z. Garments use a draped surface with seams and piping
// sampled from the same function so the edging follows individual folds.
function piping(p,m,fn,thick,count=24) {
  wire(p,m,Array.from({length:count+1},(_,i)=>fn(i/count).slice(0,3)),thick,count,5);
}
function drape(p,m,fn,nu,nv,edge,thick){
  surface(p,m,nu,nv,fn);
  if(!edge)return;
  for(const i of [0,1])piping(p,edge,t=>fn(i,t),thick,nv);
  for(const d of [1,.953])piping(p,edge,t=>fn(t,d),d===1?thick:thick*.5,nu);
}
function crest(p,c,r) {
  const [x,y,z]=c;
  const point=(a,b)=>[x+a*r,y+b*r,z+.006*(1-a*a-b*b)];
  ring(p,'gold',c,r,r*.046,'z',48);
  ring(p,'gold',[x,y,z+.002],r*.84,r*.018,'z',48);
  for(const s of sides){
    for(let i=0;i<3;i++){
      const q=.13*i;
      const seq=[[.02,-.34-q],[.28-q*.3,.14-q*1.2],[.61,.22-q*1.42],[.76,.46-q*1.52]];
      surface(p,'silk',3,1,(u,t,j,k)=>point((seq[k][0]-.065*t)*s,seq[k][1]+t*[0,.095,.075,0][k]));
    }
  }
  wire(p,'silk',[point(-.09,-.53),point(.035,-.08),point(-.09,.27),point(-.04,.49),point(.26,.46)],r*.042);
  bead(p,'ruby',point(0,.56),r*.115);
}
function hero(){
  const root=joint(null,'HeroRoot'),pel=joint(root,'Pelvis',0,.95,0),t=joint(pel,'Torso',0,.1,0);
  for(const s of sides){
    const side=s===1?'R':'L',l=joint(root,'Leg'+side,s*.117,.935,s*.037),k=joint(l,'Shin'+side,s*.023,-.446,-.038);
    loft(l,'ink',[[-.47,.074,.081,s*.021,-.03],[-.4,.091,.102,s*.02,-.03],[-.335,.104,.12,s*.014,-.023],[-.29,.093,.102,s*.014],[-.21,.113,.13],[-.06,.121,.126],[.052,.099,.106]],24,1,([x,y,z],a,j)=>[x*(1+.047*cos(a*7+j)),y,z,.8+.17*cos(a*7+j)]);
    loft(k,'black',[[-.475,.081,.127,0,-.04],[-.435,.083,.139,0,-.042],[-.391,.076,.126,0,-.04],[-.354,.069,.078],[-.292,.058,.064],[-.206,.071,.086,0,.012],[-.105,.081,.104],[-.031,.084,.08],[.052,.079,.082]],20,.78);
    loft(k,'hide',[[-.482,.081,.14,0,-.045],[-.46,.087,.147,0,-.045],[-.438,.083,.142,0,-.045]],18,.65);
    for(const a of [-.35,-.305,-.235,-.169,-.103])loft(k,'hide',[[a,.081,.092],[a+.022,.081,.093]],14);
    loft(k,'steel',[[-.348,.048,.025,0,-.066],[-.29,.061,.038,0,-.068],[-.154,.072,.041,0,-.081],[-.066,.08,.036,0,-.078]],10,.82);
    wire(k,'gold',[[0,-.326,-.096],[0,-.163,-.123],[0,-.063,-.117]],.004);
    bead(k,'steel',[0,-.038,-.069],[.083,.094,.057]);
    for(const a of [-.338,-.119])loft(k,'gold',[[a,.085,.101],[a+.009,.084,.103]],16);
    // Mantle panels split at both hips. Left and right leg panels follow stride.
    drape(l,'ink',(u,w)=>{
      const a=(u-.37)*2.44,amp=.016*sin(u*18+.7*w)+.008*cos(26*u-2*w);
      return [s*(.024+sin(a)*(.104+.082*w+amp)),.02-w*(.53+.09*sin(4*u)+.08*u),-.018-cos(a)*(.154+.052*w+amp),.73+.2*sin(18*u+.7*w)];
    },24,15,'bronze',.004);
  }
  loft(pel,'ink',[[-.14,.221,.143],[.015,.209,.131],[.144,.158,.111]]);
  // Pleated back coat. Separate panels create a moving gap instead of a cylinder.
  for(const s of sides){
    const skirt=joint(pel,s<0?'CoatL':'CoatR',0,.06,.012);
    const fn=(u,w)=>{
      const a=s*(u*1.65+.032+w*.12),f=sin(21*u+2*w)+.45*sin(36*u-3*w);
      const amp=.012*f*(1+w*.8),len=.765-.23*u+.046*sin(u*5.1);
      return [sin(a)*(.23+.122*w+amp)+.055*w*w,-len*w,cos(a)*(.169+.13*w+amp)+.168*w*w,.70+.18*f];
    };
    drape(skirt,'cloth',fn,36,16,'gold',.005);
    for(const q of [.84,.87])piping(skirt,'bronze',x=>fn(x,q+.034*cos(6*x)),.003,32);
    for(let i=0;i<5;i++){
      const u=.09+i*.19;
      piping(skirt,'gold',x=>fn(u+.047*sin(tau*x),.91+.028*cos(tau*x)),.0024,10);
    }
  }
  // Wrapped doublet, leather belt and segmented clasp
  loft(t,'cloth',[[-.096,.173,.118],[.042,.165,.114],[.17,.194,.129],[.294,.226,.15],[.376,.235,.127],[.433,.216,.108],[.478,.113,.093]],32,1,([x,y,z],a,j)=>[x,y,z+.006*sin(9*a+j*.7),.84+.13*cos(9*a+j*.7)]);
  for(const s of sides){
    const a=[[s*.098,.46,-.061],[s*.104,.403,-.115],[s*.063,.318,-.15],[-s*.034,.191,-.138],[-s*.112,.08,-.104]];
    wire(t,'ink',a,.029);
    wire(t,'silk',a.map(([x,y,z])=>[x+s*.017,y,z-.024]),.004);
  }
  for(let i=0;i<3;i++){
    const y=.031+i*.046;
    loft(t,'steel',[[y,.19,.141],[y+.011,.194,.144],[y+.068,.186+i*.005,.135+i*.004]],20,.81);
    loft(t,'bronze',[[y,.192,.142],[y+.008,.195,.146]],20,.81);
  }
  loft(pel,'red',[[-.055,.223,.154],[.012,.211,.145],[.071,.2,.143],[.133,.19,.14]],24);
  loft(pel,'hide',[[-.028,.252,.185],[.015,.253,.183],[.081,.244,.174],[.093,.22,.165]],24);
  for(let i=0;i<16;i++){
    const a=i*PI/8;
    bead(pel,'gold',[sin(a)*.247,.048,cos(a)*.178],[.014,.017,.014],8,5);
  }
  for(const s of sides){ring(pel,'gold',[0,.05,s*.184],.043,.009);bead(pel,'jade',[0,.05,s*.185],[.039,.039,.015]);}
  drape(pel,'cloth',(u,w)=>[(u-.5)*(.22+.056*w),-.012-w*(.39+.106*sin(u*PI)),-.181-.067*w-.009*sin(15*u+w),.8+.17*cos(15*u+w)],18,12,'gold',.003);
  for(const s of sides)wire(pel,'gold',[[0,-.426,-.249],[s*.092,-.36,-.244],[0,-.294,-.243]],.0035);
  // Folded capelet over the shoulder blades
  drape(t,'ink',(u,w)=>{
    const a=(u-.5)*3.58,q=sin(27*u+2*w)*.014;
    return [sin(a)*(.176+.153*w+q),.485-w*(.249+.076*cos(a*1.5)),.012+cos(a)*(.115+.08*w+q),.76+.18*sin(27*u+2*w)];
  },44,13,'gold',.005);
  crest(t,[0,.298,.209],.087);
  for(const s of sides){
    const hand=s===1?[.21, .293,-.287]:[.182,.285,-.635];
    const shoulder=[s*.242,.401,0],p=joint(t,'Arm'+(s===1?'R':'L'),...shoulder);
    const elbow=s===1?[.084,-.242,.035]:[-.015,-.246,-.275];
    const grip=v(hand).sub(v(shoulder)).toArray(),at=q=>v(elbow).lerp(v(grip),q).toArray();
    rod(p,'ink',[0,0,0],elbow,.104,.087,16);
    bead(p,'ink',elbow,[.092,.101,.097]);
    rod(p,'ink',elbow,grip,.089,.046,14);
    rod(p,'steel',at(.25),at(.81),.092,.059,14,.15,.75);
    for(const u of [.24,.37,.7,.8])rod(p,'gold',at(u),at(u+.026),.11-.05*u,.11-.05*u);
    bead(p,'hide',grip,[.055,.064,.047]);
    for(let j=0;j<4;j++)bead(p,'black',[grip[0]-s*.019,grip[1]+(j-1.5)*.023,grip[2]-.032],[.037,.014,.02],9,6);
    bead(p,'black',[grip[0]+s*.026,grip[1]+.028,grip[2]],[.024,.024,.04]);
    if(s===1)joint(p,'WeaponAnchor',grip[0],grip[1]+.055,grip[2]-.025);
    // Four overlapping lames with rolled edging and brass rivets
    for(let i=0;i<4;i++){
      const y=.046-i*.044;
      const f=(u,w)=>{
        const a=(u-.5)*3.73;
        return [s*(cos(a)*(.135+w*.027)+.019+i*.011),y+.066-w*.081-.046*sin(a)**2,.145*sin(a)-.012*i,.6+.4*w];
      };
      surface(p,i===0?'jade':'steel',18,4,f);
      piping(p,i===0?'gold':'bronze',u=>f(u,1),.006,18);
      for(const u of [.22,.5,.78])bead(p,'gold',f(u,.7).slice(0,3),.009,8,5);
    }
    bead(p,'steel',[0,.033,0],[.13,.082,.131]);
  }
  // Neck, angular mask, brow and narrow eyes
  const h=joint(t,'Head',0,.487,0);
  loft(h,'black',[[-.11,.081,.083],[.02,.078,.081],[.073,.081,.101,0,-.017],[.143,.104,.103],[.208,.096,.103],[.257,.055,.076]],24);
  loft(h,'skin',[[.066,.081,.092,0,-.028],[.111,.091,.106,0,-.024],[.16,.096,.101,0,-.014]],22,.78);
  for(const s of sides){
    wire(h,'black',[[s*.006,.121,-.132],[s*.046,.131,-.13],[s*.078,.14,-.101]],.008);
    bead(h,'black',[s*.039,.111,-.128],[.027,.007,.005]);
    bead(h,'gold',[s*.038,.112,-.133],.0032);
    wire(h,'ink',[[s*.083,.164,-.087],[s*.103,.115,-.071],[s*.096,.064,-.094],[s*.089,.017,-.093]],.012);
  }
  loft(h,'ink',[[-.018,.062,.087,0,-.043],[.046,.09,.109,0,-.037],[.083,.098,.116,0,-.038],[.103,.092,.112,0,-.042]],22,.82,([x,y,z])=>[x,y-.22*abs(x),z]);
  for(let i=0;i<4;i++){
    const r=.129+.016*sin(i*1.5);
    loft(t,'red',[[.422+i*.022,r,.135],[.45+i*.022,r+.011,.142],[.478+i*.022,r,.131]],28,1,([x,y,z],a,j)=>[x,y+.013*sin(2*a+i*.77),z,.71+.22*cos(a+i+j)]);
  }
  const tail=joint(t,'HeroScarfCape',-.077,.476,.097);
  for(const i of [0,1]){
    const f=(u,w)=>{
      const q=u-.5,d=(i===0?.46:.34)*w;
      return [-d+.093*sin(w*6)+q*.083,.012+sin(w*5)*.054-.6*w+.18*i*w+q*(.152-.062*w)+.037*w**5*sin(u*6),.092+.39*w+.037*sin(3*w+u*5)+.09*i*w,.76+.2*cos(w*6+u*4)];
    };
    drape(tail,'red',f,8,32,'ruby',.003);
    for(const a of [.88,.91])piping(tail,'silk',u=>f(u,a),.0023,9);
  }
  // Ribbed travelling hat with concave silk canopy, ferrule and raised brim
  const hat=joint(h,'Hat',0,.17,0);
  const shade=(u,w)=>{
    const a=u*tau,r=.019+.391*w,k=cos(36*a);
    return [r*sin(a),.141*(1-w)**1.7+.029*(1-w)+.009*w*w+.0028*w*k+.034*r*cos(a),r*cos(a),.76+.17*k];
  };
  surface(hat,'ink',144,12,shade,true);
  for(let i=0;i<36;i++)piping(hat,i%6?'steel':'bronze',w=>shade(i/36,w),.0025,10);
  for(const q of [1,.976,.885,.34,.183])piping(hat,q===1?'gold':'bronze',u=>shade(u,q),q===1?.005:.002,104);
  rod(hat,'gold',[0,.14,0],[0,.185,0],.052,.023,24);
  bead(hat,'jade',[0,.186,0],.024);
  exportGLB('player_hero');
}
hero();

// Swept variable-section castings: horns, cheek blades, flight feathers.
// Each station is [x,y,z, half-span, half-thickness].
function casting(p,m,rows,broad=[0,1,0],n=8){
  surface(p,m,n,rows.length-1,(u,w,j)=>{
    const row=rows[j],dir=v(rows[min(rows.length-1,j+1)]).sub(v(rows[max(0,j-1)])).normalize();
    const b=dir.clone().cross(v(broad)).normalize(),a=b.clone().cross(dir);
    const pt=v(row).addScaledVector(a,cos(u*tau)*row[3]).addScaledVector(b,sin(u*tau)*row[4]);
    return [...pt.toArray(),.78+.2*sin(u*tau*2)];
  },true);
}
function disk(p,m,x,y,z,r,d,n=16){rod(p,m,[x,y,z-d],[x,y,z],r,r,n)}
function mech(){
  const root=joint(null,'MechRoot'),pel=joint(root,'Pelvis',0,1.18,0),t=joint(pel,'Torso',0,.22,0);
  loft(pel,'black',[[-.25,.22,.168],[-.19,.33,.194],[-.12,.386,.227],[.024,.378,.231],[.225,.258,.19]],14,.63);
  loft(pel,'ruby',[[-.05,.396,.247],[-.022,.417,.259],[.083,.403,.25],[.105,.366,.235]],20,.72);
  for(const y of [-.042,.074])loft(pel,'gold',[[y,.419,.261],[y+.018,.417,.261]],20,.72);
  disk(pel,'bronze',0,.02,.288,.111,.068,8);
  disk(pel,'gold',0,.02,.314,.081,.045,8);
  disk(pel,'jade',0,.02,.319,.055,.011,4);
  loft(t,'black',[[-.205,.31,.217],[-.052,.324,.225],[.188,.364,.238],[.52,.52,.29],[.648,.48,.289],[.716,.29,.208]],18,.67);
  for(let i=0;i<4;i++){
    const y=-.12+.095*i,r=.32+.028*i;
    const wrap=([x,h,z])=>[x,h+.11*abs(x),z];
    loft(t,'steel',[[y,r,.25],[y+.075,r+.035,.266],[y+.129,r,.24]],14,.63,wrap);
    loft(t,'bronze',[[y+.059,r+.034,.267],[y+.078,r+.036,.269]],14,.63,wrap);
  }
  // Split breastplate, radial bronze ribs around a dark jade wheel
  loft(t,'jade',[[.147,.274,.26],[.312,.477,.329],[.52,.535,.331],[.655,.475,.264],[.715,.301,.248]],16,.62);
  disk(t,'black',0,.386,.373,.227,.091,24);
  ring(t,'bronze',[0,.386,.366],.215,.027);
  ring(t,'gold',[0,.386,.391],.167,.014);
  disk(t,'jade',0,.386,.39,.144,.032,12);
  for(const s of sides){
    wire(t,'bronze',[[s*.104,.437,.395],[s*.069,.397,.397],[s*.016,.387,.398],[s*.022,.334,.397],[0,.312,.397]],.014,12);
    bead(t,'gold',[s*.069,.359,.395],.013);
  }
  disk(t,'gold',0,.459,.406,.031,.02,4);
  // Connected hip guards above the moving thigh plates
  loft(pel,'steel',[[-.159,.406,.218],[-.091,.443,.245],[-.039,.391,.228]],16,.72);
  for(const s of sides) {
    const panel=(u,w)=>[s*(.019+(.197+.054*w)*u+.032*w),-.046-.277*w+.061*u*w,.247+.066*w-.034*u*u,.68+.32*w];
    drape(pel,'ruby',panel,8,6,'bronze',.009);
    for(const j of [.27,.56])piping(pel,'gold',u=>panel(u,j),.006,8);
  }
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    rod(t,'gold',[.187*sin(a),.386+.187*cos(a),.375],[.226*sin(a),.386+.226*cos(a),.384],.012,.01,6);
  }
  for(const s of sides){
    const side=s<0?'L':'R';
    for(let i=0;i<3;i++){
      const y=.283+.132*i;
      const f=(u,w)=>[s*(.171+u*.344),y+.148*u-.072*w+.045*sin(u*PI),.345-.105*u**3+.029*w-.023*i,.67+.33*w];
      surface(t,'steel',12,3,f);
      piping(t,'gold',u=>f(u,1),.013,12);
      for(const u of [.21,.81])bead(t,'bronze',f(u,.57).slice(0,3),.022,8,5);
    }
    const l=joint(root,'Leg'+side,s*.258,1.14,0),k=joint(l,'Shin'+side,s*.047,-.54,.059);
    rod(l,'black',[0,.048,0],[s*.046,-.55,.062],.142,.127,12);
    loft(l,'steel',[[-.474,.137,.172,s*.037,.033],[-.39,.158,.182,s*.037,.028],[-.146,.176,.174],[-.083,.143,.138]],12,.71);
    for(let i=0;i<3;i++){
      const f=(u,w)=>{
        const a=(u-.5)*2.99,r=.196+.032*w;
        return [s*(.078+.034*i+r*sin(a+.41)),.036-i*.123-.148*w-.04*cos(a),r*cos(a+.41)+.057,.58+.39*w];
      };
      surface(l,i===0?'ruby':'jade',12,3,f);
      piping(l,'bronze',u=>f(u,1),.013,12);
    }
    bead(k,'black',[0,0,0],[.134,.143,.149]);
    rod(k,'bronze',[-.172,0,0],[.172,0,0],.106,.106,12);
    loft(k,'black',[[-.56,.175,.229,0,.018],[-.42,.141,.164,0,-.017],[-.237,.13,.129,0,-.061],[.023,.132,.147]],12,.68);
    loft(k,'steel',[[-.45,.119,.109,0,.012],[-.382,.169,.158,0,-.012],[-.151,.182,.189],[-.094,.155,.149]],12,.59);
    loft(k,'jade',[[-.39,.074,.045,0,.105],[-.31,.122,.048,0,.126],[-.087,.149,.063,0,.158],[.075,.129,.065,0,.156],[.119,.038,.04,0,.14]],8,.82);
    wire(k,'gold',[[0,-.354,.167],[0,-.08,.225],[0,.086,.219]],.011,6);
    disk(k,'gold',0,-.024,.234,.054,.026,8);
    for(const x of [-.108,.108])rod(k,'bronze',[x,-.409,-.097],[x,-.115,-.162],.025,.035,8);
    loft(k,'black',[[-.596,.185,.264,0,.089],[-.559,.199,.271,0,.089],[-.488,.177,.224,0,.075]],16,.55);
    loft(k,'jade',[[-.54,.191,.264,0,.095],[-.471,.18,.255,0,.086],[-.443,.15,.218,0,.071],[-.381,.128,.142,0,.009]],16,.54);
    loft(k,'bronze',[[-.556,.199,.274,0,.089],[-.536,.199,.273,0,.089]],12,.56);
    // Arm pivots match the breakaway volumes. The gauntlet moves with the arm.
    const a=joint(t,'Arm'+side,s*.58,.64,.02);
    bead(a,'black',[0,-.038,0],.211);
    rod(a,'black',[0,0,0],[s*.088,-.479,-.041],.141,.131);
    rod(a,'bronze',[0,-.235,.041],[s*.084,-.114,.05],.171,.171);
    for(let i=0;i<4;i++){
      const r=.238+.023*i;
      const f=(u,w)=>{
        const b=(u-.5)*3.71;
        return [s*(.012+(r+.052*w)*cos(b)),.173-i*.093-.116*w-.068*sin(b)**2+.04*cos(b),(.261+.035*w)*sin(b),.52+.46*w];
      };
      surface(a,i===0?'ruby':'steel',16,4,f);
      piping(a,i===0?'gold':'bronze',u=>f(u,1),.015,16);
      for(const u of [.23,.5,.77])bead(a,'gold',f(u,.68).slice(0,3),.02,8,5);
    }
    loft(a,'jade',[[.041,.251,.252],[.176,.249,.256],[.226,.155,.162],[.247,.059,.057]],14,.81);
    casting(a,'gold',[[0,.222,0,.055,.13],[s*.133,.22,0,.052,.14],[s*.258,.265,-.05,.034,.078],[s*.374,.377,-.107,0,0]]);
    const end=[s*.088,-.473,-.025];
    bead(a,'black',end,.159);
    rod(a,'steel',[s*.087,-.474,-.097],[s*.084,-.48,.361],.154,.21,12);
    if(s===1){
      disk(a,'black',.083,-.48,.476,.216,.198,12);
      for(let i=0;i<3;i++){
        const x=.083+.104*sin(i*tau/3),y=-.48+.104*cos(i*tau/3);
        disk(a,'steel',x,y,.77,.082,.36,10);
        disk(a,'bronze',x,y,.81,.089,.113,10);
        disk(a,'black',x,y,.818,.062,.052,12);
        disk(a,'fire',x,y,.823,.035,.013,12);
      }
      for(const z of [.34,.579,.636])ring(a,'gold',[.083,-.48,z],.198,.019,'z',24,6);
    }else{
      disk(a,'bronze',-.095,-.47,.408,.344,.114,10);
      disk(a,'jade',-.095,-.47,.443,.318,.076,10);
      disk(a,'black',-.095,-.47,.457,.238,.021,10);
      for(let i=0;i<10;i++){
        const b=tau*i/10;
        bead(a,'gold',[-.095+sin(b)*.276,-.47+cos(b)*.276,.447],.018,7,5);
      }
      ring(a,'gold',[-.095,-.47,.46],.181,.014,'z',20);
      disk(a,'bronze',-.095,-.47,.522,.136,.103,8);
      disk(a,'steel',-.095,-.47,.565,.092,.069,8);
    }
  }
  // The two glowing eyes and forehead gem sit at the original head weak point.
  const h=joint(t,'Weakpoint',0,.92,.04);
  loft(h,'black',[[-.211,.115,.113,0,.043],[-.159,.161,.158,0,.046],[.087,.192,.179,0,.043],[.202,.119,.126]],12,.7);
  loft(h,'jade',[[.025,.243,.234],[.068,.228,.213],[.159,.202,.195],[.217,.129,.128],[.235,.038,.067]],16,.83);
  loft(h,'bronze',[[.027,.257,.249],[.054,.255,.247]],16,.8);
  for(const s of sides){
    casting(h,'gold',[[s*.023,.077,.248,.044,.036],[s*.167,.1,.231,.071,.05],[s*.276,.185,.193,.052,.047],[s*.355,.306,.144,.03,.025],[s*.411,.447,.093,0,0]]);
    casting(h,'hot',[[s*.018,-.058,.234,0,0],[s*.075,-.034,.231,.03,.022],[s*.152,-.003,.189,.021,.014],[s*.19,.02,.173,0,0]]);
    casting(h,'bronze',[[s*.027,-.034,.252,.018,.016],[s*.135,.019,.231,.031,.025],[s*.23,.045,.15,.024,.016],[s*.284,.083,.083,0,0]]);
    casting(h,'ruby',[[s*.193,-.01,.112,.014,.049],[s*.164,-.083,.175,.052,.055],[s*.119,-.152,.193,.043,.051],[s*.089,-.204,.188,.004,.005]],[1,0,0]);
    casting(h,'bone',[[s*.079,-.157,.202,.035,.023],[s*.109,-.129,.245,.022,.022],[s*.138,-.064,.272,0,0]],[1,0,0]);
    for(let i=0;i<3;i++)rod(h,'bronze',[s*(.015+i*.021),-.086,.237],[s*(.012+i*.02),-.155,.227],.009,.006,6);
  }
  disk(h,'gold',0,.091,.259,.088,.085,4);
  disk(h,'fire',0,.091,.267,.056,.02,4);
  disk(h,'hot',0,.091,.27,.032,.013,4);
  exportGLB('enemy_mech');
}
mech();

// The rifle is built around the original FP sight axis. The magazine, bolt,
// trigger, grip, rail and butt overlap the casing at their seats.
function rifle(){
  const p=joint(null,'WeaponRoot'),mag=joint(p,'Magazine',0,-.045,-.101);
  const bolt=joint(p,'SlideBolt',0,.038,-.06),eye=joint(p,'OpticAssembly',0,.112,-.051);
  joint(p,'MuzzlePoint',0,.032,-.65);joint(p,'SightPoint',0,.112,-.051);
  const bar=(m,a,b,y,w,h=w,x=0,n=12,e=.62)=>rod(p,m,[x,y,a],[x,y,b],[w,h],[w,h],n,.09,e);
  bar('black',-.588,.144,.022,.031,.029,0,16);
  // Buttstock and cheek weld
  loft(p,'hide',[[-.105,.024,.016,0,.334],[-.071,.027,.054,0,.303],[-.033,.022,.109,0,.242],[.016,.028,.123,0,.226],[.034,.025,.11,0,.222]],16,.5);
  bar('black',.328,.358,-.037,.03,.079,0,12,.58);
  bar('bronze',.318,.33,-.036,.031,.078);
  bar('black',.123,.305,.025,.031,.026);
  bar('jade',.146,.292,.043,.029,.012);
  // Pistol grip, frame and trigger guard
  loft(p,'hide',[[-.163,.022,.034,0,.114],[-.146,.019,.031,0,.112],[-.093,.02,.029,0,.088],[-.051,.02,.025,0,.076],[-.024,.027,.033,0,.074],[.011,.032,.048,0,.075]],14,.65);
  for(let j=0;j<7;j++){
    const y=-.148+j*.014,z=.111-j*.0066;
    loft(p,j%3?'black':'bronze',[[y,.021,.032,0,z],[y+.007,.022,.032,0,z-.003]],14,.7);
  }
  wire(p,'black',[[0,-.028,-.042],[0,-.076,-.023],[0,-.081,.043],[0,-.052,.062]],.006);
  wire(p,'gold',[[0,-.008,.012],[0,-.043,.016],[0,-.066,.004]],.005);
  // Curved detachable magazine with brass foot and enamel ribs
  loft(mag,'steel',[[-.142,.024,.049,0,-.038],[-.087,.023,.045,0,-.015],[-.034,.023,.042,0,-.003],[.031,.024,.043]],12,.45);
  loft(mag,'bronze',[[-.156,.028,.054,0,-.043],[-.135,.028,.054,0,-.037]],12,.52);
  for(const s of sides)for(let i=-1;i<=1;i++){
    wire(mag,i?'black':'gold',[[s*.024,-.13,-.034+i*.022],[s*.024,-.073,-.01+i*.021],[s*.024,-.014,-.001+i*.02]],.0034);
  }
  bar('black',-.159,-.039,-.025,.033,.028);
  bar('bronze',-.157,-.042,-.048,.034,.007);
  // Receiver: forged frame, arched jade panels, layered brass fillets.
  bar('steel',-.21,.143,.012,.043,.049,0,16,.48);
  bar('black',-.224,.15,.052,.039,.013);
  bar('gold',-.228,-.212,.013,.045,.052,0,16,.5);
  bar('bronze',.124,.139,.012,.044,.05,0,16,.53);
  bar('jade',-.192,.111,.063,.023,.005);
  for(const s of sides){
    const plate=(u,w)=>{
      const a=sin(u*PI)**.7;
      return [s*(.043+.006*a*sin(PI*w)),.002+.04*w+.008*sin(u*PI*2)-.011*(1-a),-.204+.321*u-.017*w,.66+.31*w];
    };
    surface(p,'jade',22,6,plate);
    for(const j of [0,1])piping(p,'gold',u=>plate(u,j),.0027,22);
    // Gold cloud tracery on both flanks
    for(let i=0;i<3;i++){
      const pts=[];
      for(let j=0;j<22;j++){
        const t=j/21,a=t*PI*2.15,r=.014*(1-t*.86);
        pts.push([s*.049,.021+sin(a)*r,.078-i*.098+cos(a)*r]);
      }
      pts.unshift([s*.046,.029,-.002-i*.098],[s*.048,.013,.043-i*.098]);
      wire(p,'silk',pts,.00145,32,5);
    }
    for(const z of [.102,-.177,-.02]){
      rod(p,'bronze',[s*.039,.005,z],[s*.052,.005,z],.012,.011,12);
      rod(p,'gold',[s*.05,.005,z],[s*.054,.005,z],.006,.005,6);
    }
    bar('gold',-.221,.142,.058,.003,.004,s*.034);
    for(let i=0;i<6;i++)bar(i%2?'bronze':'black',.013+i*.018,.025+i*.018,.066,.011,.003,s*.019);
    bar('gold',.005,.137,.069,.0016,.002,s*.007);
  }
  bar('black',-.153,.09,-.025,.045,.011,-.003);
  rod(bolt,'bronze',[-.035,-.052,0],[-.073,-.052,.022],.007,.009);
  rod(bolt,'jade',[-.073,-.052,-.009],[-.073,-.052,.055],.013,.014);
  rod(bolt,'gold',[-.073,-.052,.054],[-.073,-.052,.061],.014,.012);
  // Cooling cage, twisted gold splines and ceramic inserts
  bar('jade',-.498,-.21,.016,.036,.037,0,20,1);
  bar('black',-.455,-.218,-.019,.03,.018,0,14,.72);
  for(const z of [-.469,-.395,-.315,-.25]){
    bar('bronze',z-.009,z+.011,.016,.041,.042,0,16,.8);
    bar('gold',z-.008,z-.004,.016,.0415,.043,0,16,.8);
  }
  for(const s of sides){
    for(let i=0;i<3;i++){
      const z=-.46+.074*i;
      bar('ivory',z,z+.058,.027,.005,.015,s*.035,10);
      bar('black',z+.007,z+.052,.027,.004,.006,s*.038,10);
    }
    const curve=(u,w)=>[s*(.02+.032*sin(PI*u)**.56),.013+.033*w+.017*sin(PI*u),-.19-.321*u+.018*w];
    surface(p,'steel',26,4,curve);
    piping(p,'gold',u=>curve(u,1),.0035,26);
    piping(p,'bronze',u=>curve(u,0),.002,26);
  }
  bar('steel',-.624,-.469,.032,.02,.02,0,16,1);
  for(const z of [-.525,-.557,-.591])ring(p,'bronze',[0,.032,z],.02,.003,'z',20);
  bar('bronze',-.641,-.585,.032,.031,.031,0,12,.92);
  for(let i=0;i<8;i++){
    const a=tau*i/8;
    bar('gold',-.642,-.593,.032+.027*cos(a),.005,.005,.027*sin(a),8);
  }
  bar('black',-.65,-.64,.032,.025,.025,0,24,1);
  bar('gold',-.65,-.646,.032,.019,.019,0,24,1);
  bar('black',-.651,-.648,.032,.014,.014,0,24,1);
  // Open jade moon sight. The centre remains clear through the whole ADS arc.
  bar('bronze',-.107,-.002,.069,.037,.006);
  bar('black',-.09,-.01,.077,.035,.006);
  ring(eye,'steel',[0,0,0],.035,.004,'z',48,8);
  for(const z of [-.0036,.0036])ring(eye,'gold',[0,0,z],.035,.00155,'z',48,7);
  for(const s of sides){
    rod(eye,'jade',[s*.028,-.034,0],[s*.036,.003,0],[.008,.013],[.005,.008],10);
    bead(eye,'gold',[s*.036,.001,.006],.0042);
  }
  bead(eye,'aura',[0,.035,.003],.0027);
  disk(eye,'glass',0,0,.0002,.031,.0005,40);
  ring(eye,'iris',[0,0,.001],.0051,.00039,'z',36,6);
  bead(eye,'dot',[0,0,.0014],.00104);
  // Twin silk cords and weighted vermilion tassel
  rod(p,'bronze',[-.028,-.026,-.175],[-.051,-.032,-.175],.009,.006);
  ring(p,'gold',[-.049,-.041,-.175],.012,.0026,'x',20);
  wire(p,'red',[[-.05,-.044,-.175],[-.058,-.067,-.173],[-.069,-.087,-.174]],.0025);
  bead(p,'jade',[-.066,-.08,-.174],.012);
  loft(p,'gold',[[-.101,.012,.012,-.07,-.174],[-.092,.008,.008,-.07,-.174]]);
  for(let i=0;i<10;i++){
    const a=tau*i/10;
    wire(p,i%4?'red':'ruby',[[-.069+.007*sin(a),-.098,-.174+.007*cos(a)],[-.079+.009*sin(a),-.135,-.155+.009*cos(a)],[-.096+.012*sin(a),-.17,-.121+.013*cos(a)]],.0036,8,5);
  }
  exportGLB('weapon_rifle');
}
rifle();

// Mechanical kite. Blades are separate from the stationary wing spar and ducts.
function drone(){
  const p=joint(null,'DroneRoot');
  const core=joint(p,'Weakpoint',0,-.02,.46);
  rod(p,'black',[0,0,-.546],[0,0,.316],[.149,.136],[.299,.24],16,.34,.82);
  loft(p,'jade',[[-.207,.13,.232,0,.028],[-.101,.223,.414],[.102,.281,.441],[.187,.23,.406],[.249,.136,.344],[.266,.081,.207]],20,.96);
  disk(core,'bronze',0,0,-.016,.174,.182,24);
  ring(core,'gold',[0,0,-.011],.14,.019);
  bead(core,'fire',[0,0,-.015],[.128,.128,.076],20,12);
  bead(core,'hot',[0,0,.032],[.073,.073,.05],16,8);
  // Hooded raptor head, brows and hooked beak
  loft(p,'steel',[[.109,.13,.158,0,.259],[.201,.157,.201,0,.283],[.288,.116,.164,0,.261],[.319,.061,.134,0,.231]],16,.68);
  casting(p,'gold',[[0,.203,.38,.091,.073],[0,.193,.464,.068,.056],[0,.166,.52,.043,.036],[0,.105,.556,.013,.01],[0,.065,.541,0,0]],[1,0,0],10);
  for(const s of sides){
    casting(p,'fire',[[s*.023,.18,.495,0,0],[s*.082,.204,.474,.022,.022],[s*.159,.231,.38,.006,.008]]);
    casting(p,'gold',[[s*.014,.218,.475,.014,.026],[s*.116,.246,.424,.032,.036],[s*.186,.267,.243,.021,.022],[s*.244,.328,.031,0,0]]);
    rod(p,'bronze',[s*.158,-.141,-.084],[s*.229,-.191,.336],.049,.057,10);
    disk(p,'black',s*.229,-.191,.352,.038,.051,12);
    disk(p,'fire',s*.229,-.191,.356,.021,.032,12);
    const pod=joint(p,'RotorPod_'+(s<0?'L':'R'),s*.625,.157,-.02);
    const rotor=joint(pod,s<0?'RotorL':'RotorR');
    rod(p,'steel',[s*.131,.074,0],[s*.449,.158,0],[.064,.078],[.064,.133]);
    ring(pod,'steel',[0,0,0],.255,.041,'y',36,8);
    ring(pod,'gold',[0,.034,0],.264,.012,'y',36,6);
    ring(pod,'bronze',[0,-.034,0],.264,.01,'y',36,6);
    rod(rotor,'gold',[0,-.062,0],[0,.044,0],.066,.048,12);
    for(let j=0;j<5;j++){
      const a=tau*j/5;
      surface(rotor,'jade',6,3,(u,w)=>{
        const ang=a+.42*u+.57*w,r=.042+.168*u;
        return [sin(ang)*r,.032*w-.014,r*cos(ang)];
      });
    }
    // Staggered long flight feathers with a gilt leading edge
    for(let i=0;i<8;i++){
      const w=i/7,x=.83-.58*w,z=-.05-.24*w;
      const len=.69-.37*w,h=.278-.35*w;
      const at=(k,width,d)=>[s*(x+len*k),.156+h*k+.035*sin(PI*k)-.092*w,z-(.19+.45*w)*k,width,d];
      const rows=[at(0,.052,.026),at(.23,.102,.039),at(.53,.095,.034),at(.84,.048,.016),at(1,.001,.001)];
      casting(p,i%3===2?'jade':'steel',rows,[0,0,1],8);
      const a=rows.map(([x,y,z,w,d])=>[x,y+d,z]);
      wire(p,i%2?'bronze':'gold',a,.0057,12,5);
      casting(p,i%2?'bronze':'ivory',[at(.47,.004,.005),at(.61,.07,.038),at(.81,.046,.022),at(.98,0,0)],[0,0,1],6);
    }
    casting(p,'gold',[[s*.81,.155,-.022,.051,.036],[s*.99,.238,.016,.049,.063],[s*1.266,.357,-.044,.024,.052],[s*1.539,.444,-.236,0,0]]);
    casting(p,'jade',[[s*.059,.11,-.364,.061,.021],[s*.108,.119,-.69,.082,.026],[s*.241,.18,-.96,.061,.024],[s*.307,.237,-1.108,0,0]],[1,0,0]);
  }
  casting(p,'ruby',[[0,.12,-.25,.076,.025],[0,.15,-.671,.084,.026],[0,.117,-1,.056,.028],[0,.153,-1.188,0,0]],[1,0,0]);
  exportGLB('enemy_drone');
}
drone();
