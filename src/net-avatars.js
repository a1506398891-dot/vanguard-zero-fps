import * as THREE from "three";

const WEAPON_TINT = {
  rifle: 0x26928c,
  railgun: 0xdca83e,
  shotgun: 0xc92c22,
  rocket: 0xd96020,
  modao: 0x34c6b8,
  crossbow: 0xa67428,
};

const WEAPON_SHORT = {
  rifle: "墨锋",
  railgun: "破云",
  shotgun: "碎玉",
  rocket: "惊雷",
  modao: "陌刀",
  crossbow: "连弩",
};

/**
 * 联机远程侠客 3D 替身渲染器（RemoteAvatarManager）
 * 升级精雕：
 *   - LatheGeometry 宋式反曲竹编斗笠（带翘檐金顶与黑纱边）+ 护心宝镜山文甲 + 三片吊腿战裙 + 飘逸朱砂披帛
 *   - 完整双臂与六兵器辨识轮廓（含反曲连弩弓翼、陌刀流云剑格双刃与开火/挥砍动作联动）
 *   - 2D 屏幕投影锐利宣纸名牌与实时血盾条（零焦墨勾线穿透、远近清晰可读且实时显示距离！）
 */
export class RemoteAvatarManager {
  constructor(game) {
    this.game = game;
    this.avatars = new Map(); // peerId -> avatar record
    this._ray = new THREE.Ray();
    this._sphere = new THREE.Sphere();
    this._box = new THREE.Box3();
    this._hitPt = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this.plateContainer = document.getElementById("mp-nameplates");

    this._initSharedResources();
  }

  _initSharedResources() {
    // 优雅反曲宋风竹编斗笠轮廓
    const hatPts = [
      new THREE.Vector2(0.0, 0.25),
      new THREE.Vector2(0.07, 0.22),
      new THREE.Vector2(0.20, 0.13),
      new THREE.Vector2(0.36, 0.05),
      new THREE.Vector2(0.49, 0.01),
      new THREE.Vector2(0.51, -0.01),
      new THREE.Vector2(0.46, -0.02),
    ];
    this.geo = {
      torso: new THREE.CylinderGeometry(0.26, 0.32, 0.72, 8),
      belt: new THREE.CylinderGeometry(0.33, 0.34, 0.12, 8),
      tassetFront: new THREE.BoxGeometry(0.30, 0.36, 0.06),
      tassetSide: new THREE.BoxGeometry(0.06, 0.32, 0.26),
      chestMirror: new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12),
      hatDome: new THREE.LatheGeometry(hatPts, 16),
      hatFinial: new THREE.SphereGeometry(0.05, 10, 8),
      hatRim: new THREE.TorusGeometry(0.48, 0.022, 8, 22),
      head: new THREE.SphereGeometry(0.18, 12, 10),
      visor: new THREE.BoxGeometry(0.25, 0.065, 0.13),
      leg: new THREE.CylinderGeometry(0.10, 0.082, 0.72, 8),
      boot: new THREE.BoxGeometry(0.18, 0.12, 0.28),
      shoulder: new THREE.SphereGeometry(0.145, 10, 8),
      arm: new THREE.CylinderGeometry(0.072, 0.064, 0.46, 8),
      scarf: new THREE.BoxGeometry(0.18, 0.62, 0.035),
      weaponGun: new THREE.BoxGeometry(0.095, 0.115, 0.74),
      weaponRail: new THREE.BoxGeometry(0.085, 0.095, 0.96),
      weaponBow: new THREE.BoxGeometry(0.76, 0.05, 0.08),
      weaponBlade: new THREE.BoxGeometry(0.055, 0.085, 1.38),
      weaponGuard: new THREE.BoxGeometry(0.24, 0.08, 0.06),
      halo: new THREE.RingGeometry(0.48, 0.62, 24),
    };
    this.geo.chestMirror.rotateX(Math.PI / 2);
    this.geo.hatRim.rotateX(Math.PI / 2);
    this.geo.halo.rotateX(-Math.PI / 2);

    this.mats = {
      ebony: new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.44, metalness: 0.28 }),
      celadon: new THREE.MeshStandardMaterial({ color: 0x24827d, roughness: 0.26, metalness: 0.34 }),
      crimson: new THREE.MeshStandardMaterial({ color: 0xb8241e, roughness: 0.38, metalness: 0.20 }),
      bamboo: new THREE.MeshStandardMaterial({ color: 0xc8a460, roughness: 0.58, metalness: 0.08 }),
      gilt: new THREE.MeshStandardMaterial({ color: 0xe0ae42, roughness: 0.24, metalness: 0.86 }),
      visorAlly: new THREE.MeshBasicMaterial({ color: 0x56f5de }),
      visorRival: new THREE.MeshBasicMaterial({ color: 0xff4c3b }),
      haloAlly: new THREE.MeshBasicMaterial({ color: 0x2cd8b8, transparent: true, opacity: 0.70, side: THREE.DoubleSide }),
      haloRival: new THREE.MeshBasicMaterial({ color: 0xe63628, transparent: true, opacity: 0.76, side: THREE.DoubleSide }),
    };
  }

  /** 创建 2D 锐利投影 HUD 名牌 DOM（彻底避免全屏焦墨勾线穿透与模糊！） */
  _createDomPlate(name, isRival) {
    if (!this.plateContainer) this.plateContainer = document.getElementById("mp-nameplates");
    const el = document.createElement("div");
    el.className = `mp-plate ${isRival ? "rival" : "ally"}`;
    el.style.opacity = "0";
    el.innerHTML = `
      <div class="mp-plate-top">
        <span class="mp-plate-name"></span>
        <span class="mp-plate-meta"></span>
      </div>
      <div class="mp-plate-bars">
        <div class="mp-plate-track"><div class="mp-plate-fill shd"></div></div>
        <div class="mp-plate-track"><div class="mp-plate-fill hp"></div></div>
      </div>
    `;
    this.plateContainer?.appendChild(el);
    const rec = {
      el,
      nameEl: el.querySelector(".mp-plate-name"),
      metaEl: el.querySelector(".mp-plate-meta"),
      shdFill: el.querySelector(".mp-plate-fill.shd"),
      hpFill: el.querySelector(".mp-plate-fill.hp"),
    };
    rec.nameEl.textContent = (name || "墨影侠客").slice(0, 10);
    return rec;
  }

  ensureAvatar(peerId, name = "墨影侠客", isRival = false) {
    let av = this.avatars.get(peerId);
    if (av) {
      av.name = name || av.name;
      av.isRival = isRival;
      av.halo.material = isRival ? this.mats.haloRival : this.mats.haloAlly;
      if (av.visor) av.visor.material = isRival ? this.mats.visorRival : this.mats.visorAlly;
      if (av.tunicMesh) av.tunicMesh.material = isRival ? this.mats.crimson : this.mats.celadon;
      if (av.tassetFront) av.tassetFront.material = isRival ? this.mats.crimson : this.mats.celadon;
      av.domPlate.el.className = `mp-plate ${isRival ? "rival" : "ally"}`;
      av.domPlate.nameEl.textContent = av.name.slice(0, 10);
      return av;
    }

    const group = new THREE.Group();
    group.name = `RemoteWarrior_${peerId}`;

    // 优先装配完整侠客模型，未载入时使用程序化替身
    const heroTpl = this.game.models?.player_hero;
    if (heroTpl) {
      const heroClone = heroTpl.clone(true);
      let visorMesh = null;
      let tunicMesh = null;
      heroClone.traverse((ch) => {
        if (!ch.isMesh) return;
        ch.castShadow = true;
        ch.receiveShadow = false;
        if (ch.name === "Visor") {
          visorMesh = ch;
          ch.material = isRival ? this.mats.visorRival : this.mats.visorAlly;
        } else if (ch.name === "HeroTunicTorso") {
          tunicMesh = ch;
          ch.material = isRival ? this.mats.crimson : this.mats.celadon;
        }
      });
      group.add(heroClone);

      const legL = heroClone.getObjectByName("LegL") || new THREE.Group();
      const legR = heroClone.getObjectByName("LegR") || new THREE.Group();
      const shinL = heroClone.getObjectByName("ShinL") || null;
      const shinR = heroClone.getObjectByName("ShinR") || null;
      const torso = heroClone.getObjectByName("Torso") || heroClone;
      const headPivot = heroClone.getObjectByName("Head") || new THREE.Group();
      const scarf = heroClone.getObjectByName("HeroScarfCape") || new THREE.Group();
      const weaponPivot = heroClone.getObjectByName("WeaponAnchor") || heroClone.getObjectByName("ArmR") || new THREE.Group();

      const weaponMat = new THREE.MeshStandardMaterial({ color: WEAPON_TINT.rifle, roughness: 0.30, metalness: 0.68 });
      const weaponGun = new THREE.Mesh(this.geo.weaponGun, weaponMat);
      weaponGun.position.z = -0.24;
      const weaponRail = new THREE.Mesh(this.geo.weaponRail, weaponMat);
      weaponRail.position.z = -0.34;
      weaponRail.visible = false;
      const weaponBow = new THREE.Mesh(this.geo.weaponBow, this.mats.gilt);
      weaponBow.position.set(0, 0.02, -0.44);
      weaponBow.visible = false;
      const weaponBladeGroup = new THREE.Group();
      const bladeMesh = new THREE.Mesh(this.geo.weaponBlade, weaponMat);
      bladeMesh.position.set(0, 0.14, -0.54);
      bladeMesh.rotation.x = 0.30;
      const guardMesh = new THREE.Mesh(this.geo.weaponGuard, this.mats.gilt);
      guardMesh.position.set(0, 0.02, -0.10);
      weaponBladeGroup.add(bladeMesh, guardMesh);
      weaponBladeGroup.visible = false;
      weaponPivot.add(weaponGun, weaponRail, weaponBow, weaponBladeGroup);

      // 联机远程侠客优先装配全部 6 把真实 3D 精雕兵器（与本地第三人称侠客共享几何/材质零额外显存！）
      const realWeapons = {};
      for (const wid of ["rifle", "railgun", "shotgun", "rocket", "modao", "crossbow"]) {
        const wTpl = this.game.models?.[wid];
        if (!wTpl) continue;
        const wWrap = new THREE.Group();
        const wClone = wTpl.clone(true);
        wWrap.add(wClone);
        if (wid === "modao") {
          wWrap.scale.setScalar(1.26);
          wWrap.position.set(0.04, 0.04, -0.08);
          wWrap.rotation.set(0.28, -0.32, -0.22);
        } else if (wid === "rocket") {
          wWrap.scale.setScalar(1.08);
          wWrap.position.set(0.02, 0.06, 0.08);
        } else {
          wWrap.scale.setScalar(1.02);
          wWrap.position.set(0.0, 0.02, -0.04);
        }
        wWrap.visible = wid === "rifle";
        weaponPivot.add(wWrap);
        realWeapons[wid] = wWrap;
      }
      if (Object.keys(realWeapons).length > 0) {
        weaponGun.visible = false;
      }

      const halo = new THREE.Mesh(this.geo.halo, isRival ? this.mats.haloRival : this.mats.haloAlly);
      halo.position.y = 0.04;
      group.add(halo);
      this.game.pipeline.registerOutlineSkip?.(halo);
      this.game.pipeline.worldScene.add(group);
      const domPlate = this._createDomPlate(name, isRival);

      av = {
        peerId,
        name: name || "墨影侠客",
        isRival,
        group,
        legL,
        legR,
        shinL,
        shinR,
        torso,
        tunicMesh,
        realWeapons,
        rightArm: heroClone.getObjectByName("ArmR"),
        leftArm: heroClone.getObjectByName("ArmL"),
        tassetFront: null,
        scarf,
        headPivot,
        visor: visorMesh,
        weaponPivot,
        weaponGun,
        weaponRail,
        weaponBow,
        weaponBladeGroup,
        weaponMat,
        halo,
        domPlate,
        pos: new THREE.Vector3(0, 0, 18),
        targetPos: new THREE.Vector3(0, 0, 18),
        yaw: 0,
        targetYaw: 0,
        pitch: 0,
        targetPitch: 0,
        hp: 100,
        maxHp: 100,
        shd: 100,
        maxShd: 100,
        alive: true,
        weaponId: "rifle",
        walkPhase: 0,
        hitFlash: 0,
        actionKick: 0,
        initialized: false,
      };
      this.avatars.set(peerId, av);
      return av;
    }

    // 1. 双腿与云头战靴
    const legL = new THREE.Group();
    legL.position.set(-0.16, 0.72, 0);
    const legLMesh = new THREE.Mesh(this.geo.leg, this.mats.ebony);
    legLMesh.position.y = -0.34;
    legLMesh.castShadow = true;
    const bootL = new THREE.Mesh(this.geo.boot, this.mats.gilt);
    bootL.position.set(0, -0.66, -0.04);
    legL.add(legLMesh, bootL);

    const legR = new THREE.Group();
    legR.position.set(0.16, 0.72, 0);
    const legRMesh = new THREE.Mesh(this.geo.leg, this.mats.ebony);
    legRMesh.position.y = -0.34;
    legRMesh.castShadow = true;
    const bootR = new THREE.Mesh(this.geo.boot, this.mats.gilt);
    bootR.position.set(0, -0.66, -0.04);
    legR.add(legRMesh, bootR);
    group.add(legL, legR);

    // 2. 宋风青瓷/朱砂山文甲躯干 + 鎏金腰带 + 护心宝镜 + 三片战裙 + 飘逸朱砂披帛
    const torso = new THREE.Mesh(this.geo.torso, isRival ? this.mats.crimson : this.mats.celadon);
    torso.position.y = 1.08;
    torso.castShadow = true;
    group.add(torso);

    const belt = new THREE.Mesh(this.geo.belt, this.mats.gilt);
    belt.position.y = 0.75;
    group.add(belt);

    const tassetFront = new THREE.Mesh(this.geo.tassetFront, isRival ? this.mats.crimson : this.mats.celadon);
    tassetFront.position.set(0, 0.56, -0.26);
    tassetFront.rotation.x = -0.14;
    group.add(tassetFront);
    for (const sx of [-0.30, 0.30]) {
      const sideSkirt = new THREE.Mesh(this.geo.tassetSide, this.mats.ebony);
      sideSkirt.position.set(sx, 0.58, 0);
      sideSkirt.rotation.z = sx > 0 ? -0.14 : 0.14;
      group.add(sideSkirt);
    }

    const chestMirror = new THREE.Mesh(this.geo.chestMirror, this.mats.gilt);
    chestMirror.position.set(0, 1.14, -0.26);
    group.add(chestMirror);

    for (const sx of [-0.36, 0.36]) {
      const sh = new THREE.Mesh(this.geo.shoulder, this.mats.gilt);
      sh.position.set(sx, 1.36, 0);
      group.add(sh);
    }

    const armL = new THREE.Mesh(this.geo.arm, this.mats.ebony);
    armL.position.set(-0.36, 1.10, -0.12);
    armL.rotation.x = 0.62;
    const armR = new THREE.Mesh(this.geo.arm, this.mats.ebony);
    armR.position.set(0.36, 1.12, -0.14);
    armR.rotation.x = 0.92;
    group.add(armL, armR);

    const scarf = new THREE.Mesh(this.geo.scarf, this.mats.crimson);
    scarf.position.set(0, 1.10, 0.28);
    scarf.rotation.x = 0.24;
    group.add(scarf);

    // 3. 头部与反曲宋式竹编斗笠（带鎏金笠顶与黑金笠边）
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.56, 0);
    const head = new THREE.Mesh(this.geo.head, this.mats.ebony);
    headPivot.add(head);
    const visor = new THREE.Mesh(this.geo.visor, isRival ? this.mats.visorRival : this.mats.visorAlly);
    visor.position.set(0, 0.02, -0.16);
    headPivot.add(visor);
    const hat = new THREE.Mesh(this.geo.hatDome, this.mats.bamboo);
    hat.position.y = 0.14;
    hat.castShadow = true;
    headPivot.add(hat);
    const hatFinial = new THREE.Mesh(this.geo.hatFinial, this.mats.gilt);
    hatFinial.position.y = 0.40;
    headPivot.add(hatFinial);
    const hatRim = new THREE.Mesh(this.geo.hatRim, this.mats.ebony);
    hatRim.position.y = 0.14;
    headPivot.add(hatRim);
    group.add(headPivot);

    // 4. 右手持握六兵器精修代理（可随切换呈现连铳 / 破云长轨 / 诸葛反曲弓 / 陌刀云格双刃！）
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.34, 1.14, -0.24);
    const weaponMat = new THREE.MeshStandardMaterial({ color: WEAPON_TINT.rifle, roughness: 0.30, metalness: 0.68 });
    const weaponGun = new THREE.Mesh(this.geo.weaponGun, weaponMat);
    weaponGun.position.z = -0.24;
    const weaponRail = new THREE.Mesh(this.geo.weaponRail, weaponMat);
    weaponRail.position.z = -0.34;
    weaponRail.visible = false;
    const weaponBow = new THREE.Mesh(this.geo.weaponBow, this.mats.gilt);
    weaponBow.position.set(0, 0.02, -0.44);
    weaponBow.visible = false;
    const weaponBladeGroup = new THREE.Group();
    const bladeMesh = new THREE.Mesh(this.geo.weaponBlade, weaponMat);
    bladeMesh.position.set(0, 0.14, -0.54);
    bladeMesh.rotation.x = 0.30;
    const guardMesh = new THREE.Mesh(this.geo.weaponGuard, this.mats.gilt);
    guardMesh.position.set(0, 0.02, -0.10);
    weaponBladeGroup.add(bladeMesh, guardMesh);
    weaponBladeGroup.visible = false;
    weaponPivot.add(weaponGun, weaponRail, weaponBow, weaponBladeGroup);
    group.add(weaponPivot);

    // 5. 脚下阵营光环（跳过勾线预通道）
    const halo = new THREE.Mesh(this.geo.halo, isRival ? this.mats.haloRival : this.mats.haloAlly);
    halo.position.y = 0.04;
    group.add(halo);
    this.game.pipeline.registerOutlineSkip?.(halo);

    this.game.pipeline.worldScene.add(group);
    const domPlate = this._createDomPlate(name, isRival);

    av = {
      peerId,
      name: name || "墨影侠客",
      isRival,
      group,
      legL,
      legR,
      torso,
      tassetFront,
      scarf,
      headPivot,
      visor,
      weaponPivot,
      weaponGun,
      weaponRail,
      weaponBow,
      weaponBladeGroup,
      weaponMat,
      halo,
      domPlate,
      pos: new THREE.Vector3(0, 0, 18),
      targetPos: new THREE.Vector3(0, 0, 18),
      yaw: 0,
      targetYaw: 0,
      pitch: 0,
      targetPitch: 0,
      hp: 100,
      maxHp: 100,
      shd: 100,
      maxShd: 100,
      alive: true,
      weaponId: "rifle",
      walkPhase: 0,
      hitFlash: 0,
      actionKick: 0,
      initialized: false,
    };
    this.avatars.set(peerId, av);
    return av;
  }

  updateFromNetwork(peerId, state, name, isRival) {
    const av = this.ensureAvatar(peerId, name, isRival);
    av.targetPos.set(state.x || 0, state.y || 0, state.z || 0);
    av.targetYaw = state.yaw || 0;
    av.targetPitch = state.pitch || 0;
    av.hp = state.hp ?? 100;
    av.maxHp = state.mhp ?? 100;
    av.shd = state.shd ?? 100;
    av.maxShd = state.mshd ?? 100;
    av.alive = state.alive !== false;
    av.weaponId = state.w || "rifle";

    if (!av.initialized) {
      av.initialized = true;
      av.pos.copy(av.targetPos);
      av.yaw = av.targetYaw;
      av.pitch = av.targetPitch;
      av.group.position.copy(av.pos);
    }

    const wid = av.weaponId;
    const hasReal = Boolean(av.realWeapons?.[wid]);
    if (av.realWeapons) {
      for (const [k, obj] of Object.entries(av.realWeapons)) {
        obj.visible = k === wid;
      }
    }
    av.weaponBladeGroup.visible = !hasReal && wid === "modao";
    av.weaponRail.visible = !hasReal && (wid === "railgun" || wid === "rocket");
    av.weaponGun.visible = !hasReal && (wid === "rifle" || wid === "shotgun" || wid === "crossbow");
    av.weaponBow.visible = !hasReal && wid === "crossbow";
    av.weaponMat.color.setHex(WEAPON_TINT[wid] || 0x26928c);
    av.group.visible = av.alive;

    const shdPct = Math.max(0, Math.min(100, Math.round((av.shd / Math.max(1, av.maxShd)) * 100)));
    const hpPct = Math.max(0, Math.min(100, Math.round((av.hp / Math.max(1, av.maxHp)) * 100)));
    av.domPlate.shdFill.style.width = `${shdPct}%`;
    av.domPlate.hpFill.style.width = `${hpPct}%`;
  }

  flashHit(peerId) {
    const av = this.avatars.get(peerId);
    if (av) av.hitFlash = 0.14;
  }

  /** 回放远程玩家的枪火、炮束、刀气、瞬步残影与泼墨江山特效，同时驱动持兵后坐/挥砍动画 */
  playRemoteVfx(msg) {
    const g = this.game;
    const sender = msg.from ? this.avatars.get(msg.from) : null;
    if (sender) sender.actionKick = msg.kind === "slash" ? 0.30 : 0.16;
    if (!g.particles) return;
    const from = msg.fromPos ? new THREE.Vector3(...msg.fromPos) : msg.from && Array.isArray(msg.from) ? new THREE.Vector3(...msg.from) : null;
    const to = msg.to && Array.isArray(msg.to) ? new THREE.Vector3(...msg.to) : null;
    if (msg.kind === "railgun" && from && to) {
      g.particles.spawnRailgunBeam(from, to);
    } else if (msg.kind === "tracer" && from && to) {
      g.particles.spawnBulletTracer(from, to, msg.color || 0x1d7f84, 0.038, 2.8, 125);
    } else if (msg.kind === "explosion" && to) {
      g.particles.spawnExplosion(to, msg.scale || 1.9, msg.color || 0xd43022);
    } else if (msg.kind === "slash" && from && msg.dir) {
      const dir = new THREE.Vector3(...msg.dir).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(dir, up).normalize();
      g.particles.spawnBladeSlash(from, dir, right, up, msg.combo || 0);
    } else if (msg.kind === "dash" && from) {
      g.particles.spawnInkMist(from.clone().add(new THREE.Vector3(0, 1.0, 0)), 0.85, 0.7, 0x1d7f84, 0.54);
    } else if (msg.kind === "ult" && from) {
      g.particles.spawnBossShockwave(from, 16.0);
    } else if (msg.kind === "beacon" && from) {
      g.particles.spawnInkMist(from.clone().add(new THREE.Vector3(0, 1.6, 0)), 1.3, 1.2, 0xe2b24e, 0.65);
    } else if (msg.kind === "firezone" && to) {
      g.particles.spawnFireZone(to, msg.radius || 4.2, msg.warnDur || 1.05, msg.burnDur || 4.6, 22, () => {
        g.sound?.playFireZoneIgnite?.(g.sound.computePan(to, g.player.pos, g.player.yaw));
      });
    }
  }

  removeAvatar(peerId) {
    const av = this.avatars.get(peerId);
    if (!av) return;
    this.game.pipeline.worldScene.remove(av.group);
    av.domPlate.el.remove();
    av.weaponMat.dispose();
    this.avatars.delete(peerId);
  }

  clearAll() {
    for (const id of [...this.avatars.keys()]) {
      this.removeAvatar(id);
    }
  }

  /** PvP 高速解析射线检测（命中头部斗笠区 2.0× 破心暴击，躯干标准伤害） */
  raycastPlayersAnalytical(origin, dir, maxDist = 160) {
    const ray = this._ray.set(origin, dir);
    const hits = [];
    for (const av of this.avatars.values()) {
      if (!av.alive || !av.group.visible) continue;
      const p = av.pos;
      this._sphere.center.set(p.x, p.y + 1.62, p.z);
      this._sphere.radius = 0.34;
      if (ray.intersectSphere(this._sphere, this._hitPt)) {
        const d = origin.distanceTo(this._hitPt);
        if (d > 0.1 && d < maxDist) {
          hits.push({ peerId: av.peerId, avatar: av, distance: d, point: this._hitPt.clone(), isCrit: true });
          continue;
        }
      }
      this._box.min.set(p.x - 0.44, p.y, p.z - 0.44);
      this._box.max.set(p.x + 0.44, p.y + 1.85, p.z + 0.44);
      if (ray.intersectBox(this._box, this._hitPt)) {
        const d = origin.distanceTo(this._hitPt);
        if (d > 0.1 && d < maxDist) {
          hits.push({ peerId: av.peerId, avatar: av, distance: d, point: this._hitPt.clone(), isCrit: false });
        }
      }
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  getRadarEntries() {
    const out = [];
    for (const av of this.avatars.values()) {
      if (!av.alive || !av.group.visible) continue;
      out.push({ pos: av.pos, isRival: av.isRival, name: av.name });
    }
    return out;
  }

  update(dt, camera = null, localPos = null) {
    const smooth = Math.min(1, dt * 15);
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (const av of this.avatars.values()) {
      if (!av.alive) {
        av.group.visible = false;
        av.domPlate.el.style.opacity = "0";
        continue;
      }
      av.group.visible = true;
      const dx = av.targetPos.x - av.pos.x;
      const dz = av.targetPos.z - av.pos.z;
      const speed = Math.hypot(dx, dz) / Math.max(0.008, dt);
      av.pos.lerp(av.targetPos, smooth);
      av.group.position.copy(av.pos);

      let dyaw = av.targetYaw - av.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      av.yaw += dyaw * smooth;
      av.pitch = THREE.MathUtils.lerp(av.pitch, av.targetPitch, smooth);

      av.group.rotation.y = av.yaw;
      av.headPivot.rotation.x = THREE.MathUtils.clamp(av.pitch * 0.65, -0.5, 0.5);

      if (av.actionKick > 0) av.actionKick = Math.max(0, av.actionKick - dt);
      const kickPitch = av.weaponId === "modao" ? -Math.sin(av.actionKick * 10) * 0.85 : av.actionKick * 1.4;
      const pitch = THREE.MathUtils.clamp(av.pitch * 0.85, -0.65, 0.65) + kickPitch;
      if (av.rightArm && av.leftArm) {
        av.rightArm.rotation.x = pitch;
        av.leftArm.rotation.x = av.weaponId === "modao" ? -.55 : pitch;
      } else {
        av.weaponPivot.rotation.x = pitch;
      }

      if (speed > 0.35) {
        av.walkPhase += dt * Math.min(14, 5 + speed * 0.8);
        const swing = Math.sin(av.walkPhase) * 0.50;
        av.legL.rotation.x = swing;
        av.legR.rotation.x = -swing;
        if (av.shinL) av.shinL.rotation.x = Math.max(0, -swing) * 0.55;
        if (av.shinR) av.shinR.rotation.x = Math.max(0, swing) * 0.55;
        if (av.scarf) av.scarf.rotation.x = -.25 - Math.abs(swing) * .48;
      } else {
        av.legL.rotation.x *= 0.85;
        av.legR.rotation.x *= 0.85;
        if (av.shinL) av.shinL.rotation.x *= 0.85;
        if (av.shinR) av.shinR.rotation.x *= 0.85;
        if (av.scarf) av.scarf.rotation.x = THREE.MathUtils.lerp(av.scarf.rotation.x, 0, smooth);
      }

      if (av.hitFlash > 0) {
        av.hitFlash = Math.max(0, av.hitFlash - dt);
        av.torso.scale.setScalar(1.0 + av.hitFlash * 0.55);
      } else {
        av.torso.scale.setScalar(1.0);
      }

      // 将头顶坐标实时投影到 2D 屏幕更新锐利名牌
      if (camera) {
        this._projVec.set(av.pos.x, av.pos.y + 2.28, av.pos.z).project(camera);
        const inFront = this._projVec.z > -1 && this._projVec.z < 1;
        if (inFront) {
          const sx = (this._projVec.x * 0.5 + 0.5) * vw;
          const sy = (-this._projVec.y * 0.5 + 0.5) * vh;
          const dist = localPos ? Math.round(localPos.distanceTo(av.pos)) : 0;
          const wShort = WEAPON_SHORT[av.weaponId] || "";
          av.domPlate.metaEl.textContent = dist > 0 ? `${wShort} · ${dist}m` : wShort;
          av.domPlate.el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
          av.domPlate.el.style.opacity = dist > 55 ? "0.45" : "1";
        } else {
          av.domPlate.el.style.opacity = "0";
        }
      }
    }
  }
}
