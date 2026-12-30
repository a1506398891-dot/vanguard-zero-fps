import * as THREE from "three";

const WEAPON_TINT = {
  rifle: 0x26928c,
  railgun: 0xdca83e,
  shotgun: 0xc92c22,
  rocket: 0xd96020,
  modao: 0x34c6b8,
  crossbow: 0xa67428,
};

/**
 * 联机远程侠客 3D 替身渲染器（RemoteAvatarManager）
 * 为每位联机队友/对手构建宋风斗笠侠客 3D 造型（青瓷山文甲 + 宋式竹编斗笠 + 飘逸朱砂围巾 + 六兵器外观 + 头顶名牌血条），
 * 提供 240 FPS 丝滑位置插值、远程枪火/刀气/绝技特效回放以及 PvP 高速解析命中判定！
 */
export class RemoteAvatarManager {
  constructor(game) {
    this.game = game;
    this.avatars = new Map(); // peerId -> avatar record
    this._ray = new THREE.Ray();
    this._sphere = new THREE.Sphere();
    this._box = new THREE.Box3();
    this._hitPt = new THREE.Vector3();

    this._initSharedResources();
  }

  _initSharedResources() {
    this.geo = {
      torso: new THREE.CylinderGeometry(0.28, 0.34, 0.78, 8),
      chest: new THREE.BoxGeometry(0.46, 0.36, 0.30),
      hatCone: new THREE.ConeGeometry(0.44, 0.22, 12),
      hatRim: new THREE.TorusGeometry(0.43, 0.028, 8, 20),
      head: new THREE.SphereGeometry(0.19, 12, 10),
      visor: new THREE.BoxGeometry(0.26, 0.07, 0.14),
      leg: new THREE.CylinderGeometry(0.10, 0.085, 0.72, 8),
      shoulder: new THREE.SphereGeometry(0.14, 10, 8),
      scarf: new THREE.BoxGeometry(0.16, 0.56, 0.04),
      weaponGun: new THREE.BoxGeometry(0.10, 0.12, 0.72),
      weaponBlade: new THREE.BoxGeometry(0.06, 0.10, 1.35),
      halo: new THREE.RingGeometry(0.48, 0.62, 24),
    };
    this.geo.hatRim.rotateX(Math.PI / 2);
    this.geo.halo.rotateX(-Math.PI / 2);

    this.mats = {
      ebony: new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.45, metalness: 0.25 }),
      celadon: new THREE.MeshStandardMaterial({ color: 0x267e7a, roughness: 0.28, metalness: 0.32 }),
      crimson: new THREE.MeshStandardMaterial({ color: 0xb8241e, roughness: 0.40, metalness: 0.18 }),
      bamboo: new THREE.MeshStandardMaterial({ color: 0xc29e5c, roughness: 0.62, metalness: 0.08 }),
      gilt: new THREE.MeshStandardMaterial({ color: 0xdca83e, roughness: 0.28, metalness: 0.84 }),
      visorAlly: new THREE.MeshBasicMaterial({ color: 0x4ef0d8 }),
      visorRival: new THREE.MeshBasicMaterial({ color: 0xff4c3b }),
      haloAlly: new THREE.MeshBasicMaterial({ color: 0x2cd8b8, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
      haloRival: new THREE.MeshBasicMaterial({ color: 0xe63628, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    };
  }

  /** 绘制头顶宣纸墨框名牌 + 实时血条 Canvas 贴图 */
  _makeNameplateSprite(name, isRival) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.55, 0.44, 1);
    sprite.position.set(0, 2.38, 0);
    const plate = { canvas, ctx, tex, sprite, lastKey: "" };
    this._drawNameplate(plate, name, 100, 100, 100, 100, isRival);
    return plate;
  }

  _drawNameplate(plate, name, hp, maxHp, shd, maxShd, isRival) {
    const key = `${name}|${Math.round(hp)}/${maxHp}|${Math.round(shd)}/${maxShd}|${isRival ? 1 : 0}`;
    if (plate.lastKey === key) return;
    plate.lastKey = key;
    const { ctx, canvas } = plate;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 墨玉底牌 + 鎏金边
    ctx.fillStyle = "rgba(18, 22, 28, 0.84)";
    ctx.fillRect(8, 6, 240, 58);
    ctx.strokeStyle = isRival ? "#e03a2e" : "#e2b24e";
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 6, 240, 58);

    // 侠客名号
    ctx.fillStyle = isRival ? "#ff988a" : "#f5ecd8";
    ctx.font = "900 22px STKaiti, KaiTi, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((name || "墨影侠客").slice(0, 10), 128, 24);

    // 罡气与护甲双细条
    const shdRatio = Math.max(0, Math.min(1, shd / Math.max(1, maxShd)));
    const hpRatio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(22, 41, 212, 7);
    ctx.fillRect(22, 51, 212, 8);
    ctx.fillStyle = "#4cd6dc";
    ctx.fillRect(22, 41, Math.round(212 * shdRatio), 7);
    ctx.fillStyle = isRival ? "#e64234" : "#4ec882";
    ctx.fillRect(22, 51, Math.round(212 * hpRatio), 8);

    plate.tex.needsUpdate = true;
  }

  ensureAvatar(peerId, name = "墨影侠客", isRival = false) {
    let av = this.avatars.get(peerId);
    if (av) {
      av.name = name || av.name;
      av.isRival = isRival;
      av.halo.material = isRival ? this.mats.haloRival : this.mats.haloAlly;
      av.visor.material = isRival ? this.mats.visorRival : this.mats.visorAlly;
      av.torso.material = isRival ? this.mats.crimson : this.mats.celadon;
      this._drawNameplate(av.plate, av.name, av.hp, av.maxHp, av.shd, av.maxShd, isRival);
      return av;
    }

    const group = new THREE.Group();
    group.name = `RemoteWarrior_${peerId}`;

    // 双腿
    const legL = new THREE.Mesh(this.geo.leg, this.mats.ebony);
    legL.position.set(-0.16, 0.36, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(this.geo.leg, this.mats.ebony);
    legR.position.set(0.16, 0.36, 0);
    legR.castShadow = true;
    group.add(legL, legR);

    // 宋风青瓷/朱砂山文甲躯干 + 鎏金肩甲 + 背后朱砂披帛
    const torso = new THREE.Mesh(this.geo.torso, isRival ? this.mats.crimson : this.mats.celadon);
    torso.position.y = 1.06;
    torso.castShadow = true;
    group.add(torso);

    const chest = new THREE.Mesh(this.geo.chest, this.mats.ebony);
    chest.position.set(0, 1.12, -0.06);
    group.add(chest);

    for (const sx of [-0.36, 0.36]) {
      const sh = new THREE.Mesh(this.geo.shoulder, this.mats.gilt);
      sh.position.set(sx, 1.32, 0);
      group.add(sh);
    }

    const scarf = new THREE.Mesh(this.geo.scarf, this.mats.crimson);
    scarf.position.set(0, 1.08, 0.24);
    scarf.rotation.x = 0.22;
    group.add(scarf);

    // 头部节点（含宋风竹编斗笠与发光眼眸）
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.56, 0);
    const head = new THREE.Mesh(this.geo.head, this.mats.ebony);
    headPivot.add(head);
    const visor = new THREE.Mesh(this.geo.visor, isRival ? this.mats.visorRival : this.mats.visorAlly);
    visor.position.set(0, 0.02, -0.16);
    headPivot.add(visor);
    const hat = new THREE.Mesh(this.geo.hatCone, this.mats.bamboo);
    hat.position.y = 0.22;
    hat.castShadow = true;
    headPivot.add(hat);
    const hatRim = new THREE.Mesh(this.geo.hatRim, this.mats.gilt);
    hatRim.position.y = 0.12;
    headPivot.add(hatRim);
    group.add(headPivot);

    // 右手持握六兵器视觉代理
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.32, 1.16, -0.20);
    const weaponMat = new THREE.MeshStandardMaterial({ color: WEAPON_TINT.rifle, roughness: 0.32, metalness: 0.65 });
    const weaponGun = new THREE.Mesh(this.geo.weaponGun, weaponMat);
    weaponGun.position.z = -0.22;
    const weaponBlade = new THREE.Mesh(this.geo.weaponBlade, weaponMat);
    weaponBlade.position.set(0, 0.12, -0.46);
    weaponBlade.rotation.x = 0.32;
    weaponBlade.visible = false;
    weaponPivot.add(weaponGun, weaponBlade);
    group.add(weaponPivot);

    // 脚下阵营光环与头顶名牌注册跳过焦墨勾线预通道，确保名牌锐利无黑边！
    const halo = new THREE.Mesh(this.geo.halo, isRival ? this.mats.haloRival : this.mats.haloAlly);
    halo.position.y = 0.05;
    group.add(halo);
    this.game.pipeline.registerOutlineSkip?.(halo);

    // 头顶宣纸名牌与实时血条
    const plate = this._makeNameplateSprite(name, isRival);
    group.add(plate.sprite);
    this.game.pipeline.registerOutlineSkip?.(plate.sprite);

    this.game.pipeline.worldScene.add(group);
    av = {
      peerId,
      name: name || "墨影侠客",
      isRival,
      group,
      legL,
      legR,
      torso,
      scarf,
      headPivot,
      visor,
      weaponPivot,
      weaponGun,
      weaponBlade,
      weaponMat,
      halo,
      plate,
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

    const isBlade = av.weaponId === "modao";
    av.weaponGun.visible = !isBlade;
    av.weaponBlade.visible = isBlade;
    av.weaponMat.color.setHex(WEAPON_TINT[av.weaponId] || 0x26928c);
    av.group.visible = av.alive;
    this._drawNameplate(av.plate, av.name, av.hp, av.maxHp, av.shd, av.maxShd, av.isRival);
  }

  flashHit(peerId) {
    const av = this.avatars.get(peerId);
    if (av) av.hitFlash = 0.14;
  }

  /** 回放远程玩家的枪火、炮束、刀气、瞬步残影与泼墨江山特效 */
  playRemoteVfx(msg) {
    const g = this.game;
    if (!g.particles) return;
    const from = msg.from ? new THREE.Vector3(...msg.from) : null;
    const to = msg.to ? new THREE.Vector3(...msg.to) : null;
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
    }
  }

  removeAvatar(peerId) {
    const av = this.avatars.get(peerId);
    if (!av) return;
    this.game.pipeline.worldScene.remove(av.group);
    av.plate.tex.dispose();
    av.plate.sprite.material.dispose();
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
      // 1. 头部弱点球检测
      this._sphere.set(new THREE.Vector3(p.x, p.y + 1.62, p.z), 0.34);
      if (ray.intersectSphere(this._sphere, this._hitPt)) {
        const d = origin.distanceTo(this._hitPt);
        if (d > 0.1 && d < maxDist) {
          hits.push({ peerId: av.peerId, avatar: av, distance: d, point: this._hitPt.clone(), isCrit: true });
          continue;
        }
      }
      // 2. 躯干包围盒检测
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

  update(dt) {
    const smooth = Math.min(1, dt * 15);
    for (const av of this.avatars.values()) {
      if (!av.alive) {
        av.group.visible = false;
        continue;
      }
      av.group.visible = true;
      const dx = av.targetPos.x - av.pos.x;
      const dz = av.targetPos.z - av.pos.z;
      const speed = Math.hypot(dx, dz) / Math.max(0.008, dt);
      av.pos.lerp(av.targetPos, smooth);
      av.group.position.copy(av.pos);

      // 最短角差平滑转向
      let dyaw = av.targetYaw - av.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      av.yaw += dyaw * smooth;
      av.pitch = THREE.MathUtils.lerp(av.pitch, av.targetPitch, smooth);

      av.group.rotation.y = av.yaw;
      av.headPivot.rotation.x = THREE.MathUtils.clamp(av.pitch * 0.65, -0.5, 0.5);
      av.weaponPivot.rotation.x = THREE.MathUtils.clamp(av.pitch * 0.85, -0.65, 0.65);

      if (speed > 0.35) {
        av.walkPhase += dt * Math.min(14, 5 + speed * 0.8);
        const swing = Math.sin(av.walkPhase) * 0.48;
        av.legL.rotation.x = swing;
        av.legR.rotation.x = -swing;
        av.scarf.rotation.x = 0.25 + Math.abs(swing) * 0.45;
      } else {
        av.legL.rotation.x *= 0.85;
        av.legR.rotation.x *= 0.85;
        av.scarf.rotation.x = THREE.MathUtils.lerp(av.scarf.rotation.x, 0.18, smooth);
      }

      if (av.hitFlash > 0) {
        av.hitFlash = Math.max(0, av.hitFlash - dt);
        av.torso.scale.setScalar(1.0 + av.hitFlash * 0.55);
      } else {
        av.torso.scale.setScalar(1.0);
      }
    }
  }
}
