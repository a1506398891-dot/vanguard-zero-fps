import * as THREE from "three";
import { applySkinToWeaponObject, applySkinToHeroObject } from "./weapon-skins.js";

export const WEAPON_ORDER = ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"];

/** F 键 · 六兵器专属「兵锋秘式」配置（短冷却独立主动绝技，无需消耗弹药且大幅抬升画境评阶！） */
export const WEAPON_ARTS = {
  rifle: {
    id: "rifle",
    name: "墨针三连突",
    cooldown: 5.5,
    desc: "瞬发 3 枚零扩散穿甲金墨连珠",
  },
  railgun: {
    id: "railgun",
    name: "观星贯日炮",
    cooldown: 7.5,
    desc: "全穿透宽幅青金星束 + 强力击退",
  },
  shotgun: {
    id: "shotgun",
    name: "碎玉震雷轰",
    cooldown: 6.5,
    desc: "12 丸宽扇翡翠震雷轰击 + 强硬直击飞",
  },
  rocket: {
    id: "rocket",
    name: "火龙三莲散",
    cooldown: 8.0,
    desc: "三连扇形莲苞火龙弹齐射覆盖阵地",
  },
  modao: {
    id: "modao",
    name: "孤鸿斩月波",
    cooldown: 5.0,
    desc: "斩出 20m 飞驰弯月剑气波穿透敌阵并弹反飞弹",
  },
  crossbow: {
    id: "crossbow",
    name: "墨鹤五矢扇",
    cooldown: 6.0,
    desc: "瞬发 5 支扇形穿云羽箭齐射穿透",
  },
};

export const WEAPON_CONFIGS = {
  rifle: {
    id: "rifle",
    slot: 1,
    name: "墨锋 · 青瓷机关连铳",
    shortName: "墨锋连铳",
    auto: true,
    fireRate: 0.095,
    damage: 27,
    critMultiplier: 2.2,
    magSize: 32,
    reserveMax: 192,
    initReserve: 160,
    reloadTime: 1.42,
    spreadHip: 0.014,
    spreadAds: 0.002,
    recoilPitch: 0.019,
    recoilYaw: 0.008,
    recoilKickZ: 0.058,
    hipPos: new THREE.Vector3(0.17, -0.18, -0.38),
    adsFallback: new THREE.Vector3(0.0, -0.124, -0.155),
    adsEyeOffsetZ: 0.16,
    hipFov: 75,
    adsFov: 50,
    tracerColor: 0x1d7f84,
    muzzleColor: 0xd94c26,
    type: "hitscan",
    pellets: 1,
    staggerPower: 0.35,
  },
  railgun: {
    id: "railgun",
    slot: 2,
    name: "破云 · 错金雷火神臂炮",
    shortName: "破云神臂",
    auto: false,
    fireRate: 0.78,
    damage: 124,
    critMultiplier: 2.6,
    magSize: 6,
    reserveMax: 36,
    initReserve: 24,
    reloadTime: 1.82,
    spreadHip: 0.005,
    spreadAds: 0.0,
    recoilPitch: 0.072,
    recoilYaw: 0.014,
    recoilKickZ: 0.125,
    hipPos: new THREE.Vector3(0.19, -0.19, -0.42),
    adsFallback: new THREE.Vector3(0.0, -0.125, -0.20),
    adsEyeOffsetZ: 0.18,
    hipFov: 75,
    adsFov: 28,
    tracerColor: 0xd42c22,
    muzzleColor: 0xd42c22,
    type: "railgun",
    isRailgun: true,
    pellets: 1,
    staggerPower: 1.0,
  },
  shotgun: {
    id: "shotgun",
    slot: 3,
    name: "碎玉 · 朱漆霹雳霰弹铳",
    shortName: "碎玉霹雳",
    auto: false,
    fireRate: 0.74,
    damage: 20, // 8 颗弹丸 = 160 近战爆发，暴击更高
    critMultiplier: 1.8,
    magSize: 8,
    reserveMax: 56,
    initReserve: 40,
    reloadTime: 1.65,
    spreadHip: 0.068,
    spreadAds: 0.042,
    recoilPitch: 0.088,
    recoilYaw: 0.022,
    recoilKickZ: 0.14,
    hipPos: new THREE.Vector3(0.18, -0.19, -0.37),
    adsFallback: new THREE.Vector3(0.0, -0.105, -0.18),
    adsEyeOffsetZ: 0.20,
    hipFov: 75,
    adsFov: 58,
    tracerColor: 0xe08e24,
    muzzleColor: 0xd96820,
    type: "shotgun",
    pellets: 8,
    staggerPower: 0.95,
  },
  rocket: {
    id: "rocket",
    slot: 4,
    name: "惊雷 · 火龙出水巨筒",
    shortName: "惊雷火龙",
    auto: false,
    fireRate: 1.28,
    damage: 210,
    splashRadius: 7.2,
    rocketSpeed: 38,
    critMultiplier: 1.35,
    magSize: 3,
    reserveMax: 18,
    initReserve: 12,
    reloadTime: 2.15,
    spreadHip: 0.008,
    spreadAds: 0.001,
    recoilPitch: 0.115,
    recoilYaw: 0.024,
    recoilKickZ: 0.18,
    hipPos: new THREE.Vector3(0.24, -0.20, -0.38),
    adsFallback: new THREE.Vector3(0.0, -0.10, -0.22),
    adsEyeOffsetZ: 0.24,
    hipFov: 75,
    adsFov: 46,
    tracerColor: 0xd43022,
    muzzleColor: 0xd43022,
    type: "rocket",
    pellets: 1,
    staggerPower: 1.2,
  },
  modao: {
    id: "modao",
    slot: 5,
    name: "断墨 · 陌刀",
    shortName: "断墨陌刀",
    auto: true,
    isMelee: true,
    fireRate: 0.44,
    damage: 135,
    critMultiplier: 1.75,
    magSize: 1,
    reserveMax: 0,
    initReserve: 0,
    reloadTime: 0.1,
    spreadHip: 0.0,
    spreadAds: 0.0,
    recoilPitch: 0.025,
    recoilYaw: 0.012,
    recoilKickZ: 0.04,
    hipPos: new THREE.Vector3(0.30, -0.24, -0.62),
    adsFallback: new THREE.Vector3(0.0, -0.14, -0.52),
    adsEyeOffsetZ: 0.24,
    hipFov: 75,
    adsFov: 72,
    tracerColor: 0x229e96,
    muzzleColor: 0x229e96,
    type: "melee",
    range: 5.2,
    deflectRange: 5.8,
    pellets: 1,
    staggerPower: 1.65,
  },
  crossbow: {
    id: "crossbow",
    slot: 6,
    name: "穿云 · 诸葛连弩",
    shortName: "诸葛连弩",
    auto: true,
    fireRate: 0.25,
    damage: 78,
    critMultiplier: 2.35,
    magSize: 12,
    reserveMax: 96,
    initReserve: 72,
    reloadTime: 1.55,
    spreadHip: 0.008,
    spreadAds: 0.001,
    recoilPitch: 0.028,
    recoilYaw: 0.006,
    recoilKickZ: 0.055,
    hipPos: new THREE.Vector3(0.18, -0.19, -0.38),
    adsFallback: new THREE.Vector3(0.0, -0.145, -0.18),
    adsEyeOffsetZ: 0.19,
    hipFov: 75,
    adsFov: 56,
    tracerColor: 0x1a7e82,
    muzzleColor: 0xe2b24e,
    type: "crossbow",
    arrowSpeed: 48,
    arrowSpeedAds: 58,
    arrowGravity: 11.5,
    maxPierce: 4,
    pellets: 1,
    staggerPower: 0.72,
  },
};

/**
 * VANGUARD ZERO — 四武器第一人称视图模型与真实机械动画控制器
 * 支持：SightPoint 自动对齐开镜、KR-12 泵动拉栓动画、HX-3 弹头装填动画、商店升级倍率、扎实弹簧后坐力
 */
/** 第一人称侠客双手（HandL / HandR）对六把兵器的毫米级人体工学握持姿态表 */
const FP_HAND_POSES = {
  rifle: {
    lPos: [-0.018, -0.044, -0.27],
    lRot: [0.16, 0.36, 1.38],
    rPos: [0.022, -0.092, 0.068],
    rRot: [-0.32, -0.16, -0.42],
    scale: 0.90,
  },
  railgun: {
    lPos: [-0.024, -0.042, -0.25],
    lRot: [0.14, 0.36, 1.42],
    rPos: [0.024, -0.094, 0.078],
    rRot: [-0.32, -0.16, -0.42],
    scale: 0.90,
  },
  shotgun: {
    lPos: [-0.020, -0.036, -0.34],
    lRot: [0.12, 0.30, 1.48],
    rPos: [0.024, -0.094, 0.084],
    rRot: [-0.32, -0.16, -0.42],
    scale: 0.90,
  },
  rocket: {
    lPos: [-0.032, -0.084, -0.29],
    lRot: [-0.10, 0.30, 1.28],
    rPos: [0.032, -0.088, -0.036],
    rRot: [-0.24, -0.16, -0.42],
    scale: 0.92,
  },
  modao: {
    lPos: [-0.020, -0.024, 0.255],
    lRot: [0.12, 0.24, 1.15],
    rPos: [0.022, -0.018, 0.015],
    rRot: [0.08, -0.18, -1.05],
    scale: 0.90,
  },
  crossbow: {
    lPos: [-0.020, -0.056, -0.24],
    lRot: [0.12, 0.34, 1.42],
    rPos: [0.024, -0.092, 0.082],
    rRot: [-0.32, -0.16, -0.42],
    scale: 0.90,
  },
};

export class WeaponManager {
  constructor(weaponCamera, worldScene, sound, particles) {
    this.weaponCamera = weaponCamera;
    this.worldScene = worldScene;
    this.sound = sound;
    this.particles = particles;

    this.holder = new THREE.Group();
    this.weaponCamera.add(this.holder);

    // 第一人称精雕侠客双手臂容器（挂载于 holder 内，随开火后坐力/拉泵/换弹/陌刀三连斩自然联动！）
    this.fpArmsGroup = new THREE.Group();
    this.fpArmsGroup.name = "FirstPersonHeroArms";
    this.holder.add(this.fpArmsGroup);
    this.handL = null;
    this.handR = null;
    this.showFpArms = true;

    this.models = {};
    this.states = {};
    for (const id of WEAPON_ORDER) {
      const c = WEAPON_CONFIGS[id];
      this.states[id] = { ammo: c.magSize, reserve: c.initReserve };
    }

    // 商店升级倍率与四象灵符叠加
    this.damageMult = 1.0;
    this.magMult = 1.0;
    this.reloadSpeedMult = 1.0;
    this.styleReloadMult = 1.0;
    this.blessings = {};

    this.currentId = "rifle";
    this.activeSkin = "default";
    this.modeOverrides = null;
    this.fireCooldown = 0;
    this.artCooldown = 0;
    this.artMaxCooldown = WEAPON_ARTS.rifle.cooldown;
    this.reloading = false;
    this.reloadProgress = 0;
    this.adsBlend = 0;
    this.switchAnim = 0;
    this.pumpTimer = 0;
    this.slashTimer = 0;
    this.slashDur = 0.28;
    this.slashCombo = 0;
    this.deflectWindow = 0;
    this.guardBlend = 0;
    this.triggerLatch = false;
    this._lastConsumedTap = 0;
    this._autoReloadTimer = 0;
    this._vBasePos = new THREE.Vector3();

    this.kickZ = 0;
    this.kickPitch = 0;
    this.kickRoll = 0;
    this.currentSpread = 0;

    this._buildMuzzleFlash();
    this.muzzleTimer = 0;
  }

  /** 生成国风泼墨飞白 + 朱砂赤金火芯枪口贴图 (NormalBlending，永不刺眼发白且与水墨风格浑然一体!) */
  _createMuzzleTexture() {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;

    // 外圈松烟飞墨晕染
    const inkGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx * 0.94);
    inkGrad.addColorStop(0.0, "rgba(255, 224, 175, 0.95)");
    inkGrad.addColorStop(0.22, "rgba(220, 62, 34, 0.80)");
    inkGrad.addColorStop(0.46, "rgba(28, 34, 42, 0.62)");
    inkGrad.addColorStop(0.76, "rgba(22, 28, 36, 0.18)");
    inkGrad.addColorStop(1.0, "rgba(22, 28, 36, 0.0)");
    ctx.fillStyle = inkGrad;
    ctx.fillRect(0, 0, size, size);

    // 6 道飞白墨锋与朱砂星芒
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      const sg = ctx.createLinearGradient(0, 0, cx * 0.90, 0);
      sg.addColorStop(0.0, "rgba(255, 232, 185, 0.85)");
      sg.addColorStop(0.32, "rgba(216, 56, 32, 0.65)");
      sg.addColorStop(0.68, "rgba(24, 30, 38, 0.42)");
      sg.addColorStop(1.0, "rgba(24, 30, 38, 0.0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -4.2);
      ctx.lineTo(cx * 0.90, 0);
      ctx.lineTo(0, 4.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _buildMuzzleFlash() {
    this.muzzleGroup = new THREE.Group();
    this.muzzleGroup.name = "MuzzleFlash_NoOutline";
    const tex = this._createMuzzleTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const planeGeo = new THREE.PlaneGeometry(0.115, 0.115);
    const frontPlane = new THREE.Mesh(planeGeo, mat);
    this.muzzleGroup.add(frontPlane);

    const sideGeo = new THREE.PlaneGeometry(0.056, 0.135);
    const sideA = new THREE.Mesh(sideGeo, mat);
    sideA.rotation.x = Math.PI / 2;
    sideA.position.z = -0.048;
    this.muzzleGroup.add(sideA);
    const sideB = new THREE.Mesh(sideGeo, mat);
    sideB.rotation.x = Math.PI / 2;
    sideB.rotation.z = Math.PI / 2;
    sideB.position.z = -0.048;
    this.muzzleGroup.add(sideB);

    this.muzzleGroup.visible = false;
    this.holder.add(this.muzzleGroup);

    // 温润朱砂暖光映照枪身金属边锋
    this.muzzleLight = new THREE.PointLight(0xd96028, 0, 3.6, 2);
    this.muzzleLight.visible = true;
    this.holder.add(this.muzzleLight);
    this.muzzleMat = mat;
  }

  attachWeaponModel(id, gltfScene) {
    const wrapper = new THREE.Group();
    wrapper.add(gltfScene);

    // 清除旧模型 (支持热重载/重新挂载)
    if (this.models[id]) {
      this.holder.remove(this.models[id].wrapper);
    }

    gltfScene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
        if (child.material && child.material.isMeshStandardMaterial) {
          child.material.envMapIntensity = 1.25;
        }
        if (child.name === "OpticGlass") {
          child.material = child.material.clone();
          child.material.transparent = true;
          child.material.opacity = 0.06;
          child.material.emissiveIntensity = 0.0;
          child.material.roughness = 0.08;
          child.material.depthWrite = false;
        } else if (child.name === "HoloReticleRing") {
          child.material = child.material.clone();
          child.material.color.setHex(0x1b5e63);
          child.material.emissive.setHex(0x1d7f84);
          child.material.emissiveIntensity = 0.85;
        } else if (child.name === "HoloReticleDot") {
          child.material = child.material.clone();
          child.material.color.setHex(0xc92820);
          child.material.emissive.setHex(0xd82c20);
          child.material.emissiveIntensity = 1.15;
        } else if (child.name === "OpticSideGlow") {
          child.material = child.material.clone();
          child.material.emissiveIntensity = 0.65;
        }
      }
    });

    wrapper.updateMatrixWorld(true);
    const muzzleNode = gltfScene.getObjectByName("MuzzlePoint");
    const sightNode = gltfScene.getObjectByName("SightPoint");
    const magNode = gltfScene.getObjectByName("Magazine");
    const boltNode = gltfScene.getObjectByName("SlideBolt");
    const pumpNode = gltfScene.getObjectByName("Pump");

    // 根据 Blender 导出的 SightPoint 自动计算毫米级精确 ADS 对齐坐标!
    const cfg = WEAPON_CONFIGS[id];
    let computedAdsPos = cfg.adsFallback.clone();
    if (sightNode) {
      const sp = new THREE.Vector3();
      sightNode.getWorldPosition(sp);
      // 让 SightPoint 对齐到相机中心 (0, 0, -adsEyeOffsetZ)
      computedAdsPos.set(-sp.x, -sp.y, -cfg.adsEyeOffsetZ - sp.z);
    }

    // 算出 MuzzlePoint 相对 wrapper 的准确局部坐标
    const muzzleLocal = new THREE.Vector3(0, 0.03, -0.66);
    if (muzzleNode) {
      muzzleNode.getWorldPosition(muzzleLocal);
    }

    this.models[id] = {
      wrapper,
      muzzleLocal,
      computedAdsPos,
      magNode,
      magOrigPos: magNode ? magNode.position.clone() : new THREE.Vector3(),
      boltNode,
      boltOrigPos: boltNode ? boltNode.position.clone() : new THREE.Vector3(),
      pumpNode,
      pumpOrigPos: pumpNode ? pumpNode.position.clone() : new THREE.Vector3(),
    };

    wrapper.visible = id === this.currentId;
    if (this.activeSkin && this.activeSkin !== "default") {
      applySkinToWeaponObject(wrapper, this.activeSkin);
    }
    this.holder.add(wrapper);
  }

  /** 挂载 2.9 万面 Blender 第一人称精雕侠客双手臂（青瓷护腕 + 联珠袖箍 + 五指护手） */
  attachArmsModel(armsScene) {
    if (!armsScene) return;
    while (this.fpArmsGroup.children.length > 0) {
      this.fpArmsGroup.remove(this.fpArmsGroup.children[0]);
    }
    armsScene.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
        if (child.material && child.material.isMeshStandardMaterial) {
          child.material.envMapIntensity = 1.2;
        }
      }
    });
    const hL = armsScene.getObjectByName("HandL");
    const hR = armsScene.getObjectByName("HandR");
    if (hL) {
      this.handL = hL;
      this.fpArmsGroup.add(hL);
    }
    if (hR) {
      this.handR = hR;
      this.fpArmsGroup.add(hR);
    }
    this._syncFpHandPose(0, 0);
    if (this.activeSkin && this.activeSkin !== "default") {
      applySkinToHeroObject(this.fpArmsGroup, this.activeSkin);
    }
  }

  /** 实时驱动第一人称双手贴合当前兵器握把/护木，并与拉泵、换弹、开镜隐匿精准联动 */
  _syncFpHandPose(pumpPull = 0, reloadDip = 0) {
    if (!this.handL || !this.handR) return;
    const pose = FP_HAND_POSES[this.currentId] || FP_HAND_POSES.rifle;
    const sc = pose.scale || 0.92;
    // 开镜瞄准时双臂略微下沉避让光学准心
    const adsDrop = this.adsBlend * 0.028;

    this.handL.scale.setScalar(sc);
    this.handL.position.set(
      pose.lPos[0],
      pose.lPos[1] - adsDrop - reloadDip * 0.9,
      pose.lPos[2] + (this.currentId === "shotgun" ? pumpPull * 0.075 : 0)
    );
    this.handL.rotation.set(pose.lRot[0] - reloadDip * 1.4, pose.lRot[1], pose.lRot[2]);

    this.handR.scale.setScalar(sc);
    this.handR.position.set(pose.rPos[0], pose.rPos[1] - adsDrop, pose.rPos[2]);
    this.handR.rotation.set(pose.rRot[0], pose.rRot[1], pose.rRot[2]);
  }

  /** 为全部六把国风兵器 + 第一人称精雕双手护腕实时同步换装丹青涂装 */
  applySkin(skinId = "default") {
    this.activeSkin = skinId || "default";
    for (const m of Object.values(this.models)) {
      applySkinToWeaponObject(m.wrapper, this.activeSkin);
    }
    if (this.fpArmsGroup) {
      applySkinToHeroObject(this.fpArmsGroup, this.activeSkin);
    }
  }

  /** 关卡模式专属兵器覆写（如狙击试炼锁定破云神臂炮 + 无限备弹 + 加快拉栓） */
  setModeOverrides(overrides) {
    this.modeOverrides = overrides || null;
  }

  /** 是否正处于陌刀右键格挡弹反架势 */
  isGuarding() {
    return this.currentId === "modao" && this.guardBlend > 0.42;
  }

  /** 是否正处于陌刀挥砍或格挡的弹反飞弹有效窗口 */
  isMeleeDeflectActive() {
    return this.currentId === "modao" && (this.deflectWindow > 0 || this.guardBlend > 0.42);
  }

  applyUpgrades(upgrades) {
    this.damageMult = 1.0 + (upgrades.damage || 0) * 0.14;
    this.magMult = 1.0 + (upgrades.mag || 0) * 0.20;
    this.reloadSpeedMult = 1.0 + (upgrades.reload || 0) * 0.15;
  }

  /** 应用四象灵符对兵器的专属增益（白虎·断墨反噬提升陌刀斩伤） */
  setBlessings(blessings = {}) {
    this.blessings = blessings || {};
  }

  getMagSize(id = this.currentId) {
    return Math.round(WEAPON_CONFIGS[id].magSize * this.magMult);
  }

  getReserveMax(id = this.currentId) {
    return Math.round(WEAPON_CONFIGS[id].reserveMax * this.magMult);
  }

  getDamage(id = this.currentId) {
    let dmg = WEAPON_CONFIGS[id].damage * this.damageMult;
    if (id === "modao" && (this.blessings?.baihu_modao || 0) > 0) {
      dmg *= 1.0 + 0.35 * this.blessings.baihu_modao;
    }
    return Math.round(dmg);
  }

  get config() {
    return WEAPON_CONFIGS[this.currentId];
  }

  get state() {
    return this.states[this.currentId];
  }

  reset(keepUpgrades = false) {
    if (!keepUpgrades) {
      this.damageMult = 1.0;
      this.magMult = 1.0;
      this.reloadSpeedMult = 1.0;
    }
    for (const id of WEAPON_ORDER) {
      const c = WEAPON_CONFIGS[id];
      this.states[id] = {
        ammo: this.getMagSize(id),
        reserve: Math.round(c.initReserve * this.magMult),
      };
    }
    this.reloading = false;
    this.reloadProgress = 0;
    this._autoReloadTimer = 0;
    this.modeOverrides = null;
    this.fireCooldown = 0;
    this.artCooldown = 0;
    this.artMaxCooldown = WEAPON_ARTS.rifle.cooldown;
    this.styleReloadMult = 1.0;
    this.adsBlend = 0;
    this.pumpTimer = 0;
    this.slashTimer = 0;
    this.slashCombo = 0;
    this.deflectWindow = 0;
    this.guardBlend = 0;
    this.switchWeapon("rifle", true);
  }

  refillAllAmmo() {
    for (const id of WEAPON_ORDER) {
      this.states[id].ammo = this.getMagSize(id);
      this.states[id].reserve = this.getReserveMax(id);
    }
  }

  addAmmo(mult = 1.0) {
    const addMap = { rifle: 64, railgun: 8, shotgun: 16, rocket: 4, modao: 0, crossbow: 24 };
    for (const id of WEAPON_ORDER) {
      const st = this.states[id];
      st.reserve = Math.min(this.getReserveMax(id), st.reserve + Math.round((addMap[id] || 0) * mult));
    }
  }

  cycleWeapon(delta) {
    const idx = WEAPON_ORDER.indexOf(this.currentId);
    const nextIdx = (idx + delta + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[nextIdx]);
  }

  switchWeapon(id, silent = false) {
    if (this.modeOverrides?.lockedWeapon && id !== this.modeOverrides.lockedWeapon) return;
    if (!WEAPON_CONFIGS[id] || id === this.currentId) return;
    this.reloading = false;
    this.reloadProgress = 0;
    this._autoReloadTimer = 0;
    this.pumpTimer = 0;
    this.currentId = id;
    this.switchAnim = 1.0;
    this.fireCooldown = 0.22;
    for (const key of Object.keys(this.models)) {
      const m = this.models[key];
      m.wrapper.visible = key === id;
      if (m.magNode) m.magNode.position.copy(m.magOrigPos);
      if (m.pumpNode) m.pumpNode.position.copy(m.pumpOrigPos);
    }
    if (!silent) this.sound.playWeaponSwitch(id);
  }

  startReload() {
    if (this.reloading || this.config.isMelee) return;
    const maxMag = this.getMagSize();
    const st = this.state;
    const hasReserve = st.reserve > 0 || Boolean(this.modeOverrides?.infiniteReserve);
    if (st.ammo >= maxMag || !hasReserve) return;
    this._autoReloadTimer = 0;
    this.reloading = true;
    this.reloadProgress = 0;
    this.sound.playReload(this.currentId);
  }

  getWorldMuzzlePos(mainCamera) {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(mainCamera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(mainCamera.quaternion);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(mainCamera.quaternion);
    const sideOffset = THREE.MathUtils.lerp(0.20, 0.0, this.adsBlend);
    const downOffset = THREE.MathUtils.lerp(-0.15, -0.06, this.adsBlend);
    return mainCamera.position
      .clone()
      .addScaledVector(right, sideOffset)
      .addScaledVector(up, downOffset)
      .addScaledVector(fwd, 0.88);
  }

  getArtSpec(id = this.currentId) {
    return WEAPON_ARTS[id] || WEAPON_ARTS.rifle;
  }

  /** 触发 F 键「兵锋秘式」：校验冷却、播放六兵专属秘式音效与视图冲击动效，返回释放参数 */
  triggerWeaponArt(player, renderPipeline) {
    if (!player?.alive || this.artCooldown > 0) return { ok: false };
    const cfg = this.config;
    const art = this.getArtSpec(this.currentId);
    this.artMaxCooldown = art.cooldown;
    this.artCooldown = art.cooldown;
    this.reloading = false;
    this.reloadProgress = 0;
    this._autoReloadTimer = 0;
    this.fireCooldown = Math.max(this.fireCooldown, 0.24);

    if (cfg.isMelee) {
      this.slashTimer = 0.34;
      this.slashDur = 0.34;
      this.slashCombo = 2;
      this.deflectWindow = 0.42;
    } else {
      this.muzzleTimer = 0.075;
      this.muzzleGroup.visible = true;
      this.muzzleGroup.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleLight.color.setHex(0xf0b840);
      this.muzzleLight.intensity = 6.2;
      if (cfg.type === "shotgun") this.pumpTimer = 0.36;
    }

    this.kickZ = Math.min(0.24, this.kickZ + cfg.recoilKickZ * 1.45);
    this.kickPitch = Math.min(0.26, this.kickPitch + cfg.recoilPitch * 1.35);
    player.addRecoil(cfg.recoilPitch * 0.9, (Math.random() - 0.5) * cfg.recoilYaw * 0.6);
    player.addShake(0.08, 0.16);
    renderPipeline?.triggerChromaticPunch?.(0.008);
    this.sound.playWeaponArt(this.currentId);

    const modaoBonus = cfg.isMelee ? 1.0 + (this.blessings?.baihu_modao || 0) * 0.35 : 1.0;
    const scaledDamage = Math.round(cfg.damage * this.damageMult * modaoBonus);
    return { ok: true, weaponId: this.currentId, cfg, art, scaledDamage };
  }

  update(dt, player, renderPipeline, onFireCallback) {
    const cfg = this.config;
    const st = this.state;
    const modelInfo = this.models[this.currentId];

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.artCooldown = Math.max(0, this.artCooldown - dt);
    this.switchAnim = Math.max(0, this.switchAnim - dt * 4.2);
    this.slashTimer = Math.max(0, this.slashTimer - dt);
    this.deflectWindow = Math.max(0, this.deflectWindow - dt);

    const isMelee = Boolean(cfg.isMelee);
    const wantAds = !isMelee && player.rightMouseDown && !this.reloading && this.switchAnim < 0.2;
    const wantGuard = isMelee && player.rightMouseDown && this.switchAnim < 0.2;
    this.adsBlend = THREE.MathUtils.lerp(this.adsBlend, wantAds ? 1 : 0, Math.min(1, dt * 13));
    this.guardBlend = THREE.MathUtils.lerp(this.guardBlend, wantGuard ? 1 : 0, Math.min(1, dt * 15));
    const sprintFov = player.isSprinting ? 8 : 0;
    const breathZoom = player.isHoldingBreath ? -2.6 : 0;
    const targetFov = THREE.MathUtils.lerp(cfg.hipFov + sprintFov, cfg.adsFov + breathZoom, this.adsBlend);
    renderPipeline.setFov(THREE.MathUtils.lerp(renderPipeline.camera.fov, targetFov, Math.min(1, dt * 14)));

    // 换弹进度 + 独立 Magazine 节点动画 (受波间工坊速装与画境 A/S 评阶双重加速！)
    if (this.reloading) {
      const reloadDur = cfg.reloadTime / (this.reloadSpeedMult * (this.styleReloadMult || 1.0));
      this.reloadProgress += dt / reloadDur;
      if (modelInfo && modelInfo.magNode) {
        const p = this.reloadProgress;
        let offset = 0;
        if (p < 0.35) offset = p / 0.35;
        else if (p < 0.65) offset = 1.0;
        else offset = Math.max(0, 1.0 - (p - 0.65) / 0.35);

        if (cfg.type === "rocket") {
          modelInfo.magNode.position.set(
            modelInfo.magOrigPos.x,
            modelInfo.magOrigPos.y,
            modelInfo.magOrigPos.z - offset * 0.28
          );
        } else if (cfg.type === "crossbow") {
          modelInfo.magNode.position.set(
            modelInfo.magOrigPos.x,
            modelInfo.magOrigPos.y + offset * 0.20,
            modelInfo.magOrigPos.z
          );
        } else {
          modelInfo.magNode.position.set(
            modelInfo.magOrigPos.x,
            modelInfo.magOrigPos.y - offset * 0.22,
            modelInfo.magOrigPos.z
          );
        }
      }
      if (this.reloadProgress >= 1.0) {
        const need = this.getMagSize() - st.ammo;
        const inf = Boolean(this.modeOverrides?.infiniteReserve);
        const take = inf ? need : Math.min(need, st.reserve);
        st.ammo += take;
        if (!inf) st.reserve -= take;
        this.reloading = false;
        this.reloadProgress = 0;
        if (modelInfo && modelInfo.magNode) {
          modelInfo.magNode.position.copy(modelInfo.magOrigPos);
        }
      }
    }

    // 霰弹枪 KR-12 真实机械拉泵护木动画 (Pump 节点沿 +Z 后拉 7cm 再前推上膛!)
    if (this.pumpTimer > 0) {
      this.pumpTimer = Math.max(0, this.pumpTimer - dt * this.reloadSpeedMult);
      if (modelInfo && modelInfo.pumpNode) {
        const total = 0.36;
        const t = 1.0 - this.pumpTimer / total; // 0 -> 1
        const pull = t < 0.5 ? t * 2 : (1.0 - t) * 2;
        modelInfo.pumpNode.position.set(
          modelInfo.pumpOrigPos.x,
          modelInfo.pumpOrigPos.y,
          modelInfo.pumpOrigPos.z + pull * 0.075
        );
      }
    } else if (modelInfo && modelInfo.pumpNode) {
      modelInfo.pumpNode.position.copy(modelInfo.pumpOrigPos);
    }

    // 帧驱动空弹自动换弹（替代原始 setTimeout：暂停/切枪/阵亡自动中止，绝不误播换弹音效！）
    if (this._autoReloadTimer > 0) {
      if (!player.alive || this.reloading || st.ammo > 0) {
        this._autoReloadTimer = 0;
      } else {
        this._autoReloadTimer -= dt;
        if (this._autoReloadTimer <= 0) {
          this._autoReloadTimer = 0;
          this.startReload();
        }
      }
    }

    // 射击触发检测（结合输入点击缓冲：同帧按下并松开或略早于冷却结束的快速点射 100% 必发、零漏弹！）
    const tapCount = player.fireTapCount || 0;
    const hasFreshTap = tapCount !== this._lastConsumedTap && (player.fireBufferTimer || 0) > 0;
    if (!player.mouseDown && !hasFreshTap) {
      this.triggerLatch = false;
    }
    const wantsFire = cfg.auto
      ? player.mouseDown || hasFreshTap
      : hasFreshTap || (player.mouseDown && !this.triggerLatch);
    if (wantsFire && !this.reloading && this.fireCooldown <= 0 && player.alive) {
      this._lastConsumedTap = tapCount;
      player.fireBufferTimer = 0;
      if (st.ammo > 0) {
        this._fire(player, renderPipeline, onFireCallback);
        if (!cfg.auto) this.triggerLatch = true;
      } else {
        this.startReload();
      }
    }

    // 扎实弹簧后坐力阻尼回正
    this.kickZ = THREE.MathUtils.lerp(this.kickZ, 0, Math.min(1, dt * 13));
    this.kickPitch = THREE.MathUtils.lerp(this.kickPitch, 0, Math.min(1, dt * 11));
    this.kickRoll = THREE.MathUtils.lerp(this.kickRoll, 0, Math.min(1, dt * 11));
    const desiredSpread = player.isHoldingBreath
      ? 0.0
      : THREE.MathUtils.lerp(cfg.spreadHip, cfg.spreadAds, this.adsBlend) + (player.isMoving ? 0.008 * (1 - this.adsBlend) : 0);
    this.currentSpread = THREE.MathUtils.lerp(this.currentSpread, desiredSpread, Math.min(1, dt * 10));

    if (modelInfo && modelInfo.boltNode) {
      modelInfo.boltNode.position.set(
        modelInfo.boltOrigPos.x,
        modelInfo.boltOrigPos.y,
        modelInfo.boltOrigPos.z + this.kickZ * 0.65
      );
    }

    const adsTarget = modelInfo ? modelInfo.computedAdsPos : cfg.adsFallback;
    const basePos = this._vBasePos.copy(cfg.hipPos).lerp(adsTarget, this.adsBlend);
    const t = performance.now() * 0.001;
    const moveFactor = player.isMoving && player.onGround ? (player.isSprinting ? 1.6 : 1.0) : 0.0;
    const swayAmt = 1.0 - this.adsBlend * (this.currentId === "rifle" ? 1 : .88);
    const bobX = Math.cos(player.bobPhase * 0.5) * 0.014 * moveFactor * swayAmt;
    const bobY = Math.abs(Math.sin(player.bobPhase * 0.5)) * -0.015 * moveFactor * swayAmt;
    const idleY = Math.sin(t * 2.1) * 0.003 * swayAmt;

    const reloadDip = this.reloading ? Math.sin(this.reloadProgress * Math.PI) * 0.11 : 0;
    const switchDip = this.switchAnim * 0.24;

    if (isMelee) {
      // 断墨陌刀：第一人称完整展现长柄、鎏金螭龙剑格、朱砂流苏与青瓷鎏金双刃，三式挥砍均横贯屏幕中央！
      const sp = this.slashTimer > 0 ? Math.sin((1 - this.slashTimer / this.slashDur) * Math.PI) : 0;
      const g = this.guardBlend;
      const activeCombo = (this.slashCombo + 2) % 3; // 对应刚刚触发的招式（0: 右上斜劈 / 1: 左横扫 / 2: 竖劈重斩）
      const isHeavy = activeCombo === 2;

      const slashX = isHeavy ? -0.28 * sp : activeCombo === 0 ? -0.44 * sp : -0.36 * sp;
      const slashY = isHeavy ? -0.14 * sp : activeCombo === 0 ? 0.04 * sp : 0.10 * sp;
      const slashZ = -0.14 * sp;

      this.holder.position.set(
        THREE.MathUtils.lerp(basePos.x, 0.02, g) + bobX + slashX,
        THREE.MathUtils.lerp(basePos.y, -0.16, g) + bobY + idleY - switchDip + slashY,
        THREE.MathUtils.lerp(basePos.z, -0.52, g) + slashZ
      );
      this.holder.rotation.set(
        THREE.MathUtils.lerp(0.96, 0.28, g) - sp * (isHeavy ? 1.15 : 0.58) - this.switchAnim * 0.5,
        THREE.MathUtils.lerp(0.18, -1.10, g) + sp * (activeCombo === 1 ? -0.95 : 1.05),
        THREE.MathUtils.lerp(0.32, 1.32, g) + sp * (isHeavy ? -0.15 : activeCombo === 0 ? 0.85 : -0.75) + bobX * 1.4
      );
    } else {
      this.holder.position.set(
        basePos.x + bobX,
        basePos.y + bobY + idleY - reloadDip - switchDip,
        basePos.z + this.kickZ
      );

      const sprintTiltY = player.isSprinting ? 0.36 * (1 - this.adsBlend) : 0;
      const sprintTiltX = player.isSprinting ? -0.14 * (1 - this.adsBlend) : 0;
      const reloadRoll = this.reloading ? Math.sin(this.reloadProgress * Math.PI) * (cfg.type === "rocket" ? -0.25 : 0.52) : 0;

      this.holder.rotation.set(
        this.kickPitch + sprintTiltX - this.switchAnim * 0.5,
        sprintTiltY,
        reloadRoll + this.kickRoll + bobX * 1.4
      );
    }

    // 轻盈克制的枪口火光 (开镜时进一步收小，绝不挡视线/抢走弹道存在感!)
    const useFullScope = cfg.type === "railgun" || cfg.type === "rocket";
    const hideInScope = useFullScope && this.adsBlend > 0.52;
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleGroup.visible = !hideInScope;
      this.muzzleGroup.rotation.z += dt * 42;
      const adsShrink = THREE.MathUtils.lerp(1.0, 0.45, this.adsBlend);
      const s = (0.72 + Math.random() * 0.36) * adsShrink * (cfg.type === "rifle" ? 0.85 : 1.15);
      this.muzzleGroup.scale.setScalar(s);
      const ratio = Math.max(0, this.muzzleTimer / 0.045);
      this.muzzleMat.opacity = 0.58 * ratio;
      this.muzzleLight.intensity = hideInScope ? 0 : 2.8 * ratio;
    } else {
      this.muzzleGroup.visible = false;
      this.muzzleLight.intensity = 0;
    }

    if (modelInfo) {
      modelInfo.wrapper.visible = !hideInScope;
    }
    const pumpPull = this.pumpTimer > 0 ? (1.0 - this.pumpTimer / 0.36 < 0.5 ? (1.0 - this.pumpTimer / 0.36) * 2 : (this.pumpTimer / 0.36) * 2) : 0;
    this._syncFpHandPose(pumpPull, reloadDip);
    if (this.fpArmsGroup) {
      this.fpArmsGroup.visible = this.showFpArms && !hideInScope;
    }

    return useFullScope ? Math.max(0, (this.adsBlend - 0.35) / 0.65) : 0;
  }

  _fire(player, renderPipeline, onFireCallback) {
    const cfg = this.config;
    const st = this.state;

    // 断墨陌刀：近战三段挥砍 + 0.34s 主动弹反飞弹窗口，不消耗弹药
    if (cfg.type === "melee") {
      this.fireCooldown = cfg.fireRate;
      this.slashTimer = this.slashDur;
      this.deflectWindow = 0.34;
      const isHeavy = this.slashCombo === 2;
      this.sound.playBladeSlash(isHeavy, this.slashCombo);
      player.addShake(isHeavy ? 0.065 : 0.04, 0.12);
      if (onFireCallback) {
        onFireCallback(cfg, 0, Math.round(this.getDamage(this.currentId) * (isHeavy ? 1.35 : 1.0)));
      }
      this.slashCombo = (this.slashCombo + 1) % 3;
      return;
    }

    st.ammo--;
    const rateScale = (cfg.type === "shotgun" ? 1.0 / this.reloadSpeedMult : 1.0) * (this.modeOverrides?.fireRateMult || 1.0);
    this.fireCooldown = cfg.fireRate * rateScale;

    // 扎实武器与镜头后坐力反馈
    this.kickZ = Math.min(0.22, this.kickZ + cfg.recoilKickZ);
    this.kickPitch = Math.min(0.26, this.kickPitch + cfg.recoilPitch * 1.55);
    this.kickRoll = (Math.random() - 0.5) * cfg.recoilPitch * 1.4;
    const yawKick = (Math.random() - 0.5) * cfg.recoilYaw * (1 - this.adsBlend * 0.45);
    player.addRecoil(cfg.recoilPitch * (1 - this.adsBlend * 0.35), yawKick);
    this.currentSpread = Math.min(0.085, this.currentSpread + (cfg.type === "shotgun" ? 0.032 : cfg.type === "rifle" ? 0.008 : 0.025));

    if (cfg.type === "railgun") {
      this.sound.playRailgunShot();
      renderPipeline.triggerChromaticPunch(0.012);
      player.addShake(0.065, 0.16);
    } else if (cfg.type === "shotgun") {
      this.sound.playShotgunShot();
      this.pumpTimer = 0.36;
      renderPipeline.triggerChromaticPunch(0.009);
      player.addShake(0.075, 0.16);
    } else if (cfg.type === "rocket") {
      this.sound.playRocketLaunch();
      renderPipeline.triggerChromaticPunch(0.016);
      player.addShake(0.11, 0.24);
    } else if (cfg.type === "crossbow") {
      this.sound.playCrossbowShot();
      player.addShake(0.028, 0.09);
    } else {
      const maxMag = Math.max(1, this.getMagSize(this.currentId));
      this.sound.playRifleShot(st.ammo / maxMag);
      renderPipeline.triggerChromaticPunch(0.0024);
    }

    // 诸葛连弩为机械弦箭发射，无火药枪口火光
    if (cfg.type !== "crossbow") {
      const modelInfo = this.models[this.currentId];
      if (modelInfo) {
        this.muzzleGroup.position.copy(modelInfo.muzzleLocal);
      } else {
        this.muzzleGroup.position.set(0, 0.03, -0.66);
      }
      this.muzzleLight.position.copy(this.muzzleGroup.position);
      this.muzzleMat.color.setHex(0xffffff);
      this.muzzleLight.color.setHex(cfg.muzzleColor);
      this.muzzleTimer = cfg.type === "rifle" ? 0.036 : 0.055;
    }

    if (onFireCallback) {
      onFireCallback(cfg, this.currentSpread, this.getDamage(this.currentId));
    }

    if (st.ammo === 0 && (st.reserve > 0 || this.modeOverrides?.infiniteReserve)) {
      this._autoReloadTimer = 0.24;
    }
  }
}
