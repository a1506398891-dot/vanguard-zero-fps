import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { applySkinToWeaponObject, applySkinToHeroObject } from "./weapon-skins.js";

import { bindDragon, poseDragon } from "./dragon.js";
const ARMORY_ITEMS = [
  {
    key: "qinglong", title: "青龙 · 司雷天君", subtitle: "错金鹿角 / 悬珠雷印 / 三十二节游龙甲",
    desc: "长须与下颌随吐息开合。蓄雷时，连续击中眉心的金红雷珠可打断施法。趁青龙低头，追击雷珠。二阶起留心左右两道落雷，三阶另有前后两道。",
    camPos:[6,4.1,19.6],target:[-.9,2.45,-3.5],scale:1,
  },
  {
    key: "player_hero",
    title: "墨影御卫 · 宋风青衫侠客",
    subtitle: "玄青斗笠 / 金羽披肩 / 朱绫双尾",
    desc: "三十六根笠骨撑起玄青斗笠，披肩背面绣有金羽纹。按 T 切换越肩视角，奔跑时可看到分片衣摆与双尾朱绫随步伐摆动。",
    camPos: [2.32, 1.51, -2.76],
    target: [0, 1.02, 0],
    scale: 1.05,
  },
  {
    key: "rifle",
    title: "墨锋 · 青瓷机关连铳",
    subtitle: "卷云嵌金 / 月洞望山 / 弧形弹匣",
    desc: "青瓷护筒外覆两片弧形护翼，机匣两侧嵌金丝卷云纹。月洞望山内的朱砂点用于瞄准，左侧拉栓与下方弧形弹匣可独立活动。",
    camPos: [1.05, 0.34, 0.86],
    target: [0, 0.03, -0.10],
    scale: 1.32,
  },
  {
    key: "railgun",
    title: "破云 · 观星泼墨神臂炮",
    subtitle: "精密狙击 · 浑天斜环 / 泼墨双骨长轨 / 手卷雷火鼓",
    desc: "泼墨宣瓷双刃长轨配五道斜置鎏金浑天星仪环与双螺旋游墨气带，上置瓜棱青铜琉璃目镜观星筒，下悬展开墨梅书法手卷雷火鼓，托尾镶微型蘸墨狼毫笔锋。",
    camPos: [1.12, 0.36, 0.92],
    target: [0, 0.03, -0.14],
    scale: 1.24,
  },
  {
    key: "shotgun",
    title: "碎玉 · 砚台墨竹霹雳铳",
    subtitle: "近战爆发 · 四节玉竹重膛 / 青铜莲蓬口 / 玉璧望山",
    desc: "端溪乌砚与泼墨宣瓷铳匣侧挂四枚玉竹朱砂墨丸弹，四节翠玉重竹膛配青铜十瓣莲蓬散射口与倒卷飞墨气浪，辅以古青瓷玉璧云耳望山与竹节拉泵滑套。",
    camPos: [1.02, 0.32, 0.84],
    target: [0, 0.02, -0.12],
    scale: 1.32,
  },
  {
    key: "rocket",
    title: "惊雷 · 泼墨苍龙出水筒",
    subtitle: "重型爆破 · 陈容泼墨苍龙首 / 翻涌墨云 / 莲苞火弹",
    desc: "取意南宋陈容《九龙图》：瓜棱青铜宣瓷炮筒缠绕双股翻涌 3D 墨云飘带，筒口精雕鹿角长须怒吼苍龙首、口衔六瓣盛放朱漆鎏金莲苞高爆火弹，侧挂琉璃目镜观星筒。",
    camPos: [1.26, 0.40, 1.04],
    target: [0, 0.04, -0.10],
    scale: 1.12,
  },
  {
    key: "modao",
    title: "断墨 · 泼墨龙渊陌刀",
    subtitle: "近战重刃 · 起脊微弧宣瓷刀锋 / 绕刃活墨 / 狼毫鐏尾",
    desc: "真起脊微弧双开锋重陌刀：金缮泼墨宣瓷主脊配焦墨血槽与错金锋刃，活体 3D 飞白墨气绕刃盘旋，剑格雕流云螭龙双翼与青铜饕餮吞口，乌木竹节长柄尾化蘸墨狼毫笔锋。",
    camPos: [1.18, 0.36, 1.02],
    target: [0, 0.02, -0.14],
    scale: 1.16,
  },
  {
    key: "crossbow",
    title: "穿云 · 墨鹤青竹诸葛连弩",
    subtitle: "机关劲弩 · 墨羽玉竹反曲强弓 / 墨梅手卷箭匣",
    desc: "泼墨宣瓷墨鹤弩身配翠烟玉竹反曲强弓与层叠浓墨鹤羽翼片，顶置宋式弧顶鎏金墨梅书法手卷箭匣与瓜棱青瓷扭力轴，12 连发竹节羽箭可抛物线一箭四穿。",
    camPos: [1.14, 0.38, 0.96],
    target: [0, 0.05, -0.08],
    scale: 1.24,
  },
  {
    key: "mech",
    title: "镇岳机关甲士",
    subtitle: "双角兽面 / 层叠札甲 / 三管臂铳",
    desc: "鎏金双角下方的朱目是甲士弱点。盾臂和三管臂铳可以分别击落，胸前的青玉圆盘是护心甲。",
    camPos: [2.15, 2.18, 4.06],
    target: [0, 1.35, 0],
    scale: 1.0,
  },
  {
    key: "sniper",
    title: "青瓷灵鹤弩傀",
    subtitle: "远程威胁 · 宋式展脚幞头 / 三弓床子长弩",
    desc: "官窑天青瓷修长傀身配宣纸竹骨仙鹤双翼，横持两米宋代三弓神臂床子弩，蓄力时射出朱砂预警丝线，击破眉心天眼可打断狙杀。",
    camPos: [3.2, 2.2, 3.6],
    target: [0, 1.55, 0],
    scale: 0.96,
  },
  {
    key: "crawler",
    title: "青铜赤蛊蛛鼎",
    subtitle: "六足机关蛛 · 翡翠琉璃蛊鼎连锁殉爆",
    desc: "饕餮青铜毒螯配六条乌木青铜榫卯蛛足疾行突袭，背负通透翡翠琉璃炼丹蛊鼎——远程精准点爆蛊鼎可引发剧烈翡翠毒雾连锁殉爆。",
    camPos: [1.65, 0.95, 1.85],
    target: [0, 0.35, 0],
    scale: 1.15,
  },
  {
    key: "drone",
    title: "墨家机关木鸢",
    subtitle: "金喙 / 双旋翼 / 青羽长尾",
    desc: "木鸢的双翼各有八枚覆羽，内藏反向旋转的风轮。瞄准金喙下的赤色核心，能在它俯冲前造成暴击。",
    camPos: [1.24, 1.02, 2.95],
    target: [0, 0.0, 0],
    scale: 1.1,
  },
  {
    key: "boss",
    title: "饕餮镇世巨像",
    subtitle: "第 3/12 波降临 · 4.2m 青铜饕餮神兽 / 八卦铜钱盾阵",
    desc: "上古青铜饕餮巨首配弯曲冲天鎏金双角、双肩青铜龙头重火炮、胸嵌火灵宝珠弱点，周身四枚公转鎏金方孔八卦古铜钱盾护体。",
    camPos: [4.8, 3.1, 5.4],
    target: [0, 2.1, 0],
    scale: 0.9,
  },
  {
    key: "xuanwu",
    title: "玄武镇海巨像",
    subtitle: "第 6/15 波降临 · 龟甲青瓷重铠 / 双盘蛇玄冰炮",
    desc: "北方四象镇海巨兽：弧形青瓷错金龟甲穹顶覆盖重铠，双肩盘踞鎏金玄冰蛇首重炮，周身公转水墨玄波八卦盾环，三阶释放寒渊冰雾冲击波迟缓敌手（按 E 瞬步破冰）。",
    camPos: [5.0, 3.2, 5.6],
    target: [0, 2.1, 0],
    scale: 0.88,
  },
  {
    key: "zhuque",
    title: "朱雀焚天明王",
    subtitle: "第 9/18 波降临 · 5 万面精雕 / 十六瓣太阳日轮 / 双层展翼",
    desc: "南方四象离火神禽：凌空展开双层九羽赤金大翼与五尾飞天凤翎，背悬十六瓣炽盛光太阳日轮，双侧悬浮离火凤炉炮。实战中可降下焦土墨火阵与焚天火浪，需灵活运用 E 瞬步走位破阵！",
    camPos: [2.4, 3.1, 7.6],
    target: [0, 1.85, 0],
    scale: 0.78,
  },
];

export class ArmoryViewer {
  constructor(canvas, models, envTexture) {
    this.canvas = canvas;
    this.models = models;
    this.active = false;
    this.wireframe = false;
    this.autoRotate = true;
    this.currentKey = "rifle";
    this.activeSkin = "default";

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = null;
    if (envTexture) {
      this.scene.environment = envTexture;
      this.scene.environmentIntensity = 1.15;
    }

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 90);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.5;

    const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
    key.position.set(4, 6, 4);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x66aab0, 1.5);
    rim.position.set(-5, 3, -4);
    this.scene.add(rim);
    this.scene.add(new THREE.HemisphereLight(0xf3ebdb, 0x454d58, 1.05));

    const fill = new THREE.DirectionalLight(0xffedda, 2.8);
    fill.position.set(3, 4, -4);
    this.scene.add(fill);
    this.grid = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1,1.035,.055,96),
      new THREE.MeshStandardMaterial({color:0x24404a, metalness:.42, roughness:.5}));
    base.position.y = -.03;
    this.grid.add(base);
    for(const radius of [.83,.88,1.012]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius,radius>1?.012:.0038,6,96),
        new THREE.MeshStandardMaterial({color:0xd8a95a,metalness:.68,roughness:.38}));
      rim.rotation.x = Math.PI/2;
      rim.position.y = radius>1?-.026:0;
      this.grid.add(rim);
    }
    this.grid.position.y = -0.35;
    this.scene.add(this.grid);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.currentObj = null;
    this.stats = { meshes: 0, triangles: 0 };
    this.animT = 0;
    this.sizeObserver = new ResizeObserver(() => this.resize());
    this.sizeObserver.observe(this.canvas);
  }

  getItems() {
    return ARMORY_ITEMS;
  }

  setEnvironment(envTexture) {
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 1.3;
  }

  /** 释放当前鉴赏模型的全部独立克隆材质，防止反复切换 15 件兵器谱时产生 GPU 显存泄漏 */
  _disposeCurrentObj() {
    if (!this.currentObj) return;
    const disposed = new Set();
    this.currentObj.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const list = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of list) {
        if (m && !disposed.has(m)) {
          disposed.add(m);
          try {
            m.dispose();
          } catch (_) {}
        }
      }
    });
    this.pivot.remove(this.currentObj);
    this.currentObj = null;
  }

  showModel(key) {
    const info = ARMORY_ITEMS.find((i) => i.key === key) || ARMORY_ITEMS[0];
    this.currentKey = info.key;
    this._disposeCurrentObj();
    const tpl = this.models[info.key];
    if (!tpl) return info;

    const clone = tpl.clone(true);
    clone.scale.setScalar(info.scale);
    if (info.key === "player_hero" && this.models.rifle) {
      const weapon = this.models.rifle.clone(true);
      weapon.position.set(0, .02, -.04);
      weapon.scale.setScalar(1.02);
      clone.getObjectByName("WeaponAnchor")?.add(weapon);
    }

    let meshes = 0;
    let triangles = 0;
    clone.traverse((c) => {
      if (c.isMesh) {
        meshes++;
        const geo = c.geometry;
        triangles += geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
        c.material = c.material.clone();
        c.material.wireframe = this.wireframe;
      }
    });
    this.stats = { meshes, triangles: Math.round(triangles) };

    this.currentObj = clone;
    this.dragon=key==="qinglong" ? bindDragon(clone) : null;
    this.pivot.add(clone);
    const isWeapon = ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"].includes(info.key);
    if (isWeapon && this.activeSkin !== "default") {
      applySkinToWeaponObject(clone, this.activeSkin);
    } else if (info.key === "player_hero" && this.activeSkin !== "default") {
      applySkinToHeroObject(clone, this.activeSkin);
    }
    this.grid.position.y = isWeapon ? -0.34 : info.key === "drone" ? -0.6 : 0;
    this.grid.visible = !this.dragon && !isWeapon && info.key !== "drone" && info.key !== "zhuque";
    this.grid.scale.setScalar(info.key==="player_hero" ? .68 : info.key==="mech" ? 1.05 : Math.max(.6,info.target[1]*.75));

    this.camera.position.set(...info.camPos);
    this.controls.target.set(...info.target);
    this.controls.update();
    return info;
  }

  /** 兵器谱 3D 鉴赏台实时切换兵器 & 墨影侠客丹青涂装预览 */
  setWeaponSkin(skinId = "default") {
    this.activeSkin = skinId || "default";
    if (!this.currentObj) return;
    if (["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"].includes(this.currentKey)) {
      applySkinToWeaponObject(this.currentObj, this.activeSkin);
    } else if (this.currentKey === "player_hero") {
      applySkinToHeroObject(this.currentObj, this.activeSkin);
    }
  }

  toggleWireframe() {
    this.wireframe = !this.wireframe;
    if (this.currentObj) {
      this.currentObj.traverse((c) => {
        if (c.isMesh && c.material) c.material.wireframe = this.wireframe;
      });
    }
    return this.wireframe;
  }

  toggleAutoRotate() {
    this.autoRotate = !this.autoRotate;
    this.controls.autoRotate = this.autoRotate;
    return this.autoRotate;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.camera.aspect = rect.width / rect.height;
    const wide = ["qinglong","drone","rifle","rocket","shotgun","modao","crossbow","railgun","zhuque"].includes(this.currentKey);
    // Leave room for the wings and weapon stocks on portrait screens.
    this.camera.zoom = Math.min(1, this.camera.aspect / (wide ? 1.6 : .8));
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    if (!this.active) return;
    this.animT += dt;
    if (this.currentObj) {
      if (this.dragon) poseDragon(this.dragon,this.animT);
      const sring = this.currentObj.getObjectByName("ShieldRing");
      if (sring) sring.rotation.y += dt * 1.4;
      const wL = this.currentObj.getObjectByName("WingL");
      const wR = this.currentObj.getObjectByName("WingR");
      if (wL && wR) {
        const flap = Math.sin(this.animT * 2.4) * 0.22;
        wL.rotation.y = flap;
        wR.rotation.y = -flap;
      }
      const halo = this.currentObj.getObjectByName("ZhuqueSunHalo");
      if (halo) halo.rotation.z += dt * 0.55;
      const rL = this.currentObj.getObjectByName("RotorL");
      const rR = this.currentObj.getObjectByName("RotorR");
      if (rL) rL.rotation.y += dt * 18;
      if (rR) rR.rotation.y -= dt * 18;
      for (let k = 0; k < 6; k++) {
        const leg = this.currentObj.getObjectByName(`Leg_${k}`);
        if (leg) leg.rotation.z = Math.sin(this.animT * 6 + k * 1.1) * 0.25 * (k % 2 === 0 ? 1 : -1);
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
