import * as THREE from "three";
import { applySkinToWeaponObject, applySkinToHeroObject } from "./weapon-skins.js";

/**
 * 本地玩家第三人称 3D 精雕侠客化身控制器（LocalHeroController）
 * 驱动分节模型 `player_hero.glb`：
 *   - 步态/奔跑双腿四关节迈步动画 + 瞬步前倾 + 视角俯仰联动的头部与持兵右臂
 *   - 右手 `WeaponAnchor` 真实挂载全部 6 把国风兵器 3D 模型（同步支持武器丹青皮肤与陌刀挥砍！）
 */
export class LocalHeroController {
  constructor(worldScene, heroTemplate, weaponTemplates) {
    this.scene = worldScene;
    this.visible = false;
    this.currentWeaponId = "rifle";
    this.activeSkin = "default";
    this.weaponModels = {};
    this._tmpWorld = new THREE.Vector3();

    this.root = new THREE.Group();
    this.root.name = "LocalPlayerHero";
    this.root.visible = false;

    if (heroTemplate) {
      this.model = heroTemplate.clone(true);
      this.model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = false;
          if (child.material && child.material.isMeshStandardMaterial) {
            child.material.envMapIntensity = 1.25;
          }
        }
      });
      this.root.add(this.model);
    } else {
      this.model = new THREE.Group();
      this.root.add(this.model);
    }

    this.nodes = {
      pelvis: this.model.getObjectByName("Pelvis"),
      torso: this.model.getObjectByName("Torso"),
      head: this.model.getObjectByName("Head"),
      scarf: this.model.getObjectByName("HeroScarfCape"),
      coatL: this.model.getObjectByName("CoatL"),
      coatR: this.model.getObjectByName("CoatR"),
      armL: this.model.getObjectByName("ArmL"),
      armR: this.model.getObjectByName("ArmR"),
      weaponAnchor: this.model.getObjectByName("WeaponAnchor"),
      legL: this.model.getObjectByName("LegL"),
      shinL: this.model.getObjectByName("ShinL"),
      legR: this.model.getObjectByName("LegR"),
      shinR: this.model.getObjectByName("ShinR"),
    };
    this._basePelvisY = this.nodes.pelvis ? this.nodes.pelvis.position.y : 0.96;

    // 在右手 WeaponAnchor 挂载全部 6 把精雕兵器真实模型（缩放贴合 1.8m 人物握持尺度！）
    const anchor = this.nodes.weaponAnchor || this.nodes.armR || this.root;
    const weaponIds = ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"];
    for (const id of weaponIds) {
      const tpl = weaponTemplates?.[id];
      if (!tpl) continue;
      const wClone = tpl.clone(true);
      wClone.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = false;
        }
      });
      const wrap = new THREE.Group();
      wrap.add(wClone);
      if (id === "modao") {
        wrap.scale.setScalar(1.26);
        wrap.position.set(0.04, 0.04, -0.08);
        wrap.rotation.set(0.28, -0.32, -0.22);
      } else if (id === "rocket") {
        wrap.scale.setScalar(1.08);
        wrap.position.set(0.02, 0.06, 0.08);
      } else {
        wrap.scale.setScalar(1.02);
        wrap.position.set(0.0, 0.02, -0.04);
      }
      wrap.visible = id === this.currentWeaponId;
      anchor.add(wrap);
      this.weaponModels[id] = wrap;
    }

    this.scene.add(this.root);
  }

  setVisible(show) {
    this.visible = Boolean(show);
    this.root.visible = this.visible;
  }

  setWeapon(weaponId) {
    if (!weaponId || weaponId === this.currentWeaponId) return;
    this.currentWeaponId = weaponId;
    for (const [id, wrap] of Object.entries(this.weaponModels)) {
      wrap.visible = id === weaponId;
    }
  }

  applySkin(skinId = "default") {
    this.activeSkin = skinId || "default";
    // 兵器和服装分开着色
    for (const wrap of Object.values(this.weaponModels)) {
      applySkinToWeaponObject(wrap, this.activeSkin);
    }
    // 避开 WeaponAnchor 内已着色的兵器模型，精准为侠客本尊袍服/护甲/披帛/斗笠换装
    const weaponRoots = new Set(Object.values(this.weaponModels));
    const skinHeroNode = (node) => {
      if (weaponRoots.has(node)) return;
      if (node.isMesh) {
        applySkinToHeroObject(node, this.activeSkin);
        return;
      }
      for (const ch of node.children || []) skinHeroNode(ch);
    };
    if (this.model) skinHeroNode(this.model);
  }

  /** 获取第三人称状态下真实持握兵器的世界枪口位置，使弹道射线从侠客手中精雕兵器射出 */
  getWorldMuzzlePos(fallbackPos) {
    const wrap = this.weaponModels[this.currentWeaponId];
    if (!wrap || !this.visible) return fallbackPos;
    const mp = wrap.getObjectByName("MuzzlePoint");
    if (mp) {
      this.root.updateMatrixWorld(true);
      mp.getWorldPosition(this._tmpWorld);
      return this._tmpWorld.clone();
    }
    return fallbackPos;
  }

  update(dt, player, weapons) {
    if (!this.visible || !player) return;
    if (weapons?.currentId) this.setWeapon(weapons.currentId);

    this.root.position.copy(player.pos);
    this.root.rotation.y = player.yaw;

    const speed = Math.hypot(player.vel.x, player.vel.z);
    const moving = speed > 0.65 && player.onGround;
    const stride = moving ? Math.sin(player.bobPhase) : 0;
    const strideAmp = player.isSprinting ? 0.68 : 0.45;
    const isDash = player.dashTimer > 0;
    const flow = isDash ? 1 : moving ? Math.min(1, speed / 10) : 0;
    const wind = Math.sin(performance.now() * .003 + player.bobPhase * .4);
    const ease = 1 - Math.exp(-9 * dt);
    if (this.nodes.scarf) {
      const r = this.nodes.scarf.rotation;
      r.x += (-flow * .62 + .045 * wind - r.x) * ease;
      r.y += (.15 * wind - r.y) * ease;
    }
    for(const side of [-1,1]) {
      const panel = side < 0 ? this.nodes.coatL : this.nodes.coatR;
      if (!panel) continue;
      const r = panel.rotation;
      r.x += (-flow * .32 + stride * .15 * side - r.x) * ease;
      r.z += (side * flow * .075 + wind * .025 - r.z) * ease;
    }

    // 1. 双腿与小腿四关节自然行进摆幅
    if (this.nodes.legL && this.nodes.legR) {
      const targetL = isDash ? -0.45 : stride * strideAmp;
      const targetR = isDash ? 0.55 : -stride * strideAmp;
      this.nodes.legL.rotation.x = THREE.MathUtils.lerp(this.nodes.legL.rotation.x, targetL, Math.min(1, dt * 15));
      this.nodes.legR.rotation.x = THREE.MathUtils.lerp(this.nodes.legR.rotation.x, targetR, Math.min(1, dt * 15));
      if (this.nodes.shinL) {
        this.nodes.shinL.rotation.x = moving ? Math.max(0, -stride) * 0.55 : 0;
      }
      if (this.nodes.shinR) {
        this.nodes.shinR.rotation.x = moving ? Math.max(0, stride) * 0.55 : 0;
      }
    }

    // 2. 躯干律动、冲刺前倾与后坐起伏
    if (this.nodes.pelvis) {
      const bounce = moving ? Math.abs(Math.cos(player.bobPhase)) * 0.045 : Math.sin(performance.now() * 0.0022) * 0.012;
      this.nodes.pelvis.position.y = this._basePelvisY + bounce;
    }
    if (this.nodes.torso) {
      const lean = isDash ? -0.34 : player.isSprinting ? -0.14 : 0;
      this.nodes.torso.rotation.x = THREE.MathUtils.lerp(this.nodes.torso.rotation.x, lean, Math.min(1, dt * 12));
      this.nodes.torso.rotation.y = moving ? stride * 0.08 : 0;
    }

    // 3. 头部随俯仰望向瞄准点 + 右臂随枪口抬升与陌刀挥砍！
    const pitchClamped = THREE.MathUtils.clamp(player.pitch, -0.75, 0.75);
    if (this.nodes.head) {
      this.nodes.head.rotation.x = pitchClamped * 0.65;
    }
    const isMelee = Boolean(weapons?.config?.isMelee);
    const slashP =
      isMelee && weapons.slashTimer > 0
        ? Math.sin((1 - weapons.slashTimer / Math.max(0.05, weapons.slashDur)) * Math.PI)
        : 0;
    const kick = weapons?.kickPitch || 0;

    if (this.nodes.armR) {
      if (isMelee) {
        this.nodes.armR.rotation.x = pitchClamped * 0.55 - 0.35 + slashP * 1.45;
        this.nodes.armR.rotation.y = -0.25 + slashP * 1.10;
      } else {
        this.nodes.armR.rotation.x = pitchClamped * 0.85 + kick * 1.2;
        this.nodes.armR.rotation.y = 0;
      }
    }
    if (this.nodes.armL) {
      this.nodes.armL.rotation.x = isMelee ? -0.55 + slashP * 0.25 : pitchClamped * .85 + kick * 1.2;
      this.nodes.armL.rotation.y = isMelee ? 0.68 : 0;
    }
  }
}
