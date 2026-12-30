import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { applySkinToWeaponObject } from "./weapon-skins.js";

const ARMORY_ITEMS = [
  {
    key: "rifle",
    title: "墨锋 · 青瓷机关连铳",
    subtitle: "主战名器 · 乌木青瓷 / 鎏金刀镡与流苏",
    desc: "紫光乌木托身配官窑天青瓷护板、八角鎏金刀镡护手与朱砂流苏挂坠；鎏金雕花方棂瞄具视野通透，松烟墨锋弹道疾射如雨。",
    camPos: [1.05, 0.34, 0.86],
    target: [0, 0.03, -0.10],
    scale: 1.32,
  },
  {
    key: "railgun",
    title: "破云 · 错金雷火神臂炮",
    subtitle: "精密狙击 · 青铜望远星筒 / 贯日墨龙",
    desc: "乌木包青铜错金双龙骨长轨配 7 道鎏金铜钱感应箍与八卦雷火丹鼓，击发焦墨朱砂贯日重笔，一击洞穿敌阵。",
    camPos: [1.12, 0.36, 0.92],
    target: [0, 0.03, -0.14],
    scale: 1.24,
  },
  {
    key: "shotgun",
    title: "碎玉 · 朱漆霹雳霰弹铳",
    subtitle: "近战爆发 · 竹节火药弹 / 雕纹拉泵木柄",
    desc: "宽厚朱漆乌木铳身侧挂朱红竹节火药筒，配鎏金玉环望山照门与可动雕纹拉泵滑套，近距八丸碎玉直摧机关甲胄。",
    camPos: [1.02, 0.32, 0.84],
    target: [0, 0.02, -0.12],
    scale: 1.32,
  },
  {
    key: "rocket",
    title: "惊雷 · 火龙出水巨筒",
    subtitle: "重型爆破 · 鎏金龙首喷焰 / 莲苞火弹",
    desc: "仿《火龙经》古法铸造青铜龙脊巨筒，筒口鎏金龙首冲天双角、口衔朱漆莲苞高爆弹头，轰出翻涌浓墨云球与赤焰惊雷。",
    camPos: [1.26, 0.40, 1.04],
    target: [0, 0.04, -0.10],
    scale: 1.12,
  },
  {
    key: "modao",
    title: "断墨 · 陌刀",
    subtitle: "近战重刃 · 三式刀气横斩 / 挥砍格挡弹反飞弹",
    desc: "唐宋重步名兵：紫光乌木长柄配八角鎏金螭龙剑格、双开锋青瓷钢刃与朱砂长穗；左键三段横扫斩出墨朱刀气弧，挥砍或右键横刀格挡可将敌方朱砂弹丸直接弹反反杀敌军。",
    camPos: [1.18, 0.36, 1.02],
    target: [0, 0.02, -0.14],
    scale: 1.16,
  },
  {
    key: "crossbow",
    title: "穿云 · 诸葛连弩",
    subtitle: "机关劲弩 · 重力抛物线羽箭 / 穿透四敌连射",
    desc: "宋式神臂机关连弩：乌木雕纹弩身配双展青铜反曲强弓与顶部重力落矢箭匣，12 连发羽箭呈真实重力抛物线划空，单箭最高穿透 4 尊敌军且逐层叠加 18% 穿杨增伤。",
    camPos: [1.14, 0.38, 0.96],
    target: [0, 0.05, -0.08],
    scale: 1.24,
  },
  {
    key: "mech",
    title: "镇岳机关甲士",
    subtitle: "宋式山文铜甲 · 朱砂靠旗 / 双臂构件可崩落",
    desc: "古法青铜山文札甲、凤翅鎏金兜鍪、背后交叉朱砂靠旗、左持虎头铜盾火铳、右悬转轮神机连弩，兜鍪朱目为 2.2× 破心弱点。",
    camPos: [2.9, 2.0, 3.3],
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
    subtitle: "空域巡弋 · 竹木宣绢展翼 / 双风车旋翼",
    desc: "取意《墨子》飞天木鸢，乌木雕羽鸢身配宣纸竹骨展翼、翼中双风车机关旋翼与三叉青绿折扇尾羽，胸前朱砂灵珠为核心弱点。",
    camPos: [1.55, 0.85, 1.75],
    target: [0, 0.0, 0],
    scale: 1.1,
  },
  {
    key: "boss",
    title: "饕餮镇世巨像",
    subtitle: "第 3/9 波降临 · 4.2m 青铜饕餮神兽 / 八卦铜钱盾阵",
    desc: "上古青铜饕餮巨首配弯曲冲天鎏金双角、双肩青铜龙头重火炮、胸嵌火灵宝珠弱点，周身四枚公转鎏金方孔八卦古铜钱盾护体。",
    camPos: [4.8, 3.1, 5.4],
    target: [0, 2.1, 0],
    scale: 0.9,
  },
  {
    key: "xuanwu",
    title: "玄武镇海巨像",
    subtitle: "第 6/12 波降临 · 龟甲青瓷重铠 / 双盘蛇玄冰炮",
    desc: "北方四象镇海巨兽：弧形青瓷错金龟甲穹顶覆盖重铠，双肩盘踞鎏金玄冰蛇首重炮，周身公转水墨玄波八卦盾环，三阶释放寒渊冰雾冲击波迟缓敌手（按 E 瞬步破冰）。",
    camPos: [5.0, 3.2, 5.6],
    target: [0, 2.1, 0],
    scale: 0.88,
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
    this.scene.background = new THREE.Color(0xe6dfd0);
    if (envTexture) {
      this.scene.environment = envTexture;
      this.scene.environmentIntensity = 1.15;
    }

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 60);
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

    this.grid = new THREE.GridHelper(10, 20, 0x48525d, 0xc7bfb0);
    this.grid.position.y = -0.35;
    this.scene.add(this.grid);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.currentObj = null;
    this.stats = { meshes: 0, triangles: 0 };
    this.animT = 0;
  }

  getItems() {
    return ARMORY_ITEMS;
  }

  setEnvironment(envTexture) {
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 1.3;
  }

  showModel(key) {
    const info = ARMORY_ITEMS.find((i) => i.key === key) || ARMORY_ITEMS[0];
    this.currentKey = info.key;
    if (this.currentObj) {
      this.pivot.remove(this.currentObj);
      this.currentObj = null;
    }
    const tpl = this.models[info.key];
    if (!tpl) return info;

    const clone = tpl.clone(true);
    clone.scale.setScalar(info.scale);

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
    this.pivot.add(clone);
    const isWeapon = ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"].includes(info.key);
    if (isWeapon && this.activeSkin !== "default") {
      applySkinToWeaponObject(clone, this.activeSkin);
    }
    this.grid.position.y = isWeapon ? -0.34 : info.key === "drone" ? -0.6 : 0;

    this.camera.position.set(...info.camPos);
    this.controls.target.set(...info.target);
    this.controls.update();
    return info;
  }

  /** 兵器谱 3D 鉴赏台实时切换兵器丹青涂装预览 */
  setWeaponSkin(skinId = "default") {
    this.activeSkin = skinId || "default";
    if (this.currentObj && ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"].includes(this.currentKey)) {
      applySkinToWeaponObject(this.currentObj, this.activeSkin);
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
    const rect = this.canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    if (!this.active) return;
    this.animT += dt;
    if (this.currentObj) {
      const sring = this.currentObj.getObjectByName("ShieldRing");
      if (sring) sring.rotation.y += dt * 1.4;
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
