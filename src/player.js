import * as THREE from "three";

/**
 * VANGUARD ZERO — 增强版第一人称物理与手感控制器
 * 新增：自定义键位绑定、落地微沉反馈、横移镜头侧倾、受击镜头冲击、多地图碰撞体切换、商店升级属性
 */
export class PlayerController {
  constructor(camera, colliders, sound, keyMap) {
    this.camera = camera;
    this.colliders = colliders;
    this.sound = sound;
    this.keyMap = keyMap || {
      forward: "KeyW",
      backward: "KeyS",
      left: "KeyA",
      right: "KeyD",
      jump: "Space",
      sprint: "ShiftLeft",
    };

    this.radius = 0.52;
    this.eyeHeight = 1.68;
    this.playerHeight = 1.90;

    this.pos = new THREE.Vector3(-7.5, 0, 23.5);
    this.vel = new THREE.Vector3();
    this.yaw = -0.22;
    this.pitch = 0;
    this.sensitivity = 0.0021;

    this.onGround = true;
    this.wasOnGround = true;
    this.coyoteTimer = 0;
    this.stepTimer = 0;
    this.bobPhase = 0;
    this.isMoving = false;
    this.isSprinting = false;

    // 可升级属性 (波间商店)
    this.baseMaxHealth = 100;
    this.baseMaxShield = 100;
    this.maxHealth = 100;
    this.health = 100;
    this.maxShield = 100;
    this.shield = 100;
    this.moveSpeedMult = 1.0;
    this.styleMoveMult = 1.0;
    this.shieldRegenRate = 20;
    this.shieldRegenDelay = 0;
    this.spawnInvulnTimer = 0;
    this.practiceImmortal = false;
    this.alive = true;

    // 墨影瞬步（E 键高速无敌闪避）与墨韵绝技气槽（Q 键泼墨江山）
    this.dashTimer = 0;
    this.dashDuration = 0.18;
    this.dashCooldown = 0;
    this.dashMaxCooldown = 2.8;
    this.dashSpeed = 28.0;
    this.dashDir = new THREE.Vector3();
    this.dashHasteTimer = 0; // 青龙瞬步灵符加速窗口
    this.chillTimer = 0; // 玄武寒渊冰波迟缓计时（E 键瞬步可瞬间解除！）
    this.qi = 0;
    this.maxQi = 100;
    this.blessings = {};

    // 破云墨镜自然呼吸晃动与 Shift 屏息稳镜系统
    this.breathStamina = 1.0;
    this.breathExhausted = false;
    this.isHoldingBreath = false;
    this.swayPhase = 0;
    this.scopeSwayX = 0;
    this.scopeSwayY = 0;
    this.scopeBlend = 0;

    // 第一人称 / 第三人称越肩侠客视角切换（按 T 键实时切换 + 5 射线包络防穿墙裁剪）
    this.thirdPerson = false;
    this.cameraClipFn = null;
    this._tpAnchor = new THREE.Vector3();
    this._tpDesired = new THREE.Vector3();
    this._tpCurrentDist = 2.85;
    // 240 FPS 热循环零 GC 复用向量池（消除每秒 2000+ 临时 Vector3 堆分配）
    this._vFwd = new THREE.Vector3();
    this._vRight = new THREE.Vector3();
    this._vUp = new THREE.Vector3();
    this._vWish = new THREE.Vector3();
    this._vShoulder = new THREE.Vector3();
    this._vSafeShoulder = new THREE.Vector3();
    this._vDesiredEnd = new THREE.Vector3();
    this._vArmDir = new THREE.Vector3();

    // 相机扎实后坐力、受击顿挫、横移侧倾、落地微沉
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilRoll = 0;
    this.strafeRoll = 0;
    this.landDip = 0;
    this.shakeTime = 0;
    this.shakeMaxTime = 0.18;
    this.shakeStrength = 0;
    this.disableScreenShake = false;

    // 输入状态（含电脑快速点射输入缓冲与移动端触控虚拟摇杆通道）
    this.keys = {};
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.fireBufferTimer = 0;
    this.fireTapCount = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchJump = false;
    this.locked = false;
    this.playing = false;

    this._bindEvents();
    this.reset();
  }

  setKeyMap(keyMap) {
    this.keyMap = keyMap;
  }

  setColliders(colliders) {
    this.colliders = colliders;
  }

  toggleThirdPerson(forceState = null) {
    this.thirdPerson = forceState === null ? !this.thirdPerson : Boolean(forceState);
    this._syncCamera(0);
    return this.thirdPerson;
  }

  applyUpgrades(upgrades) {
    const armorLv = upgrades.armor || 0;
    const mobLv = upgrades.mobility || 0;
    const aegisStacks = this.blessings?.xuanwu_aegis || 0;
    const newMaxHp = this.baseMaxHealth + armorLv * 25 + aegisStacks * 35;
    const newMaxShd = this.baseMaxShield + armorLv * 25 + aegisStacks * 35;
    if (newMaxHp > this.maxHealth) this.health += newMaxHp - this.maxHealth;
    if (newMaxShd > this.maxShield) this.shield += newMaxShd - this.maxShield;
    this.maxHealth = newMaxHp;
    this.maxShield = newMaxShd;
    this.moveSpeedMult = 1.0 + mobLv * 0.09;
    this.shieldRegenRate = 20 + mobLv * 8;
  }

  /** 应用四象赐福叠加到角色属性（玄武不动如山等） */
  setBlessings(blessings, upgrades = {}) {
    this.blessings = blessings || {};
    this.applyUpgrades(upgrades);
  }

  /** 玄武三阶寒渊冰雾冲击波施加 2.2s 霜冻迟缓 */
  applyChill(duration = 2.2) {
    if (this.spawnInvulnTimer > 0) return;
    this.chillTimer = Math.max(this.chillTimer, duration);
  }

  /** 记录一次快速点射输入缓冲（同帧按下并松开或略早于冷却结束也 100% 必发不漏弹） */
  triggerFireTap(bufferSec = 0.18) {
    if (!this.alive) return;
    this.fireBufferTimer = Math.max(this.fireBufferTimer, bufferSec);
    this.fireTapCount++;
  }

  _bindEvents() {
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
    window.addEventListener("mousemove", (e) => {
      if (!this.alive) return;
      if (!this.locked && !(this.playing && (e.buttons & 1 || e.buttons & 2))) return;
      const mult = this.rightMouseDown ? 0.52 : 1.0;
      this.yaw -= e.movementX * this.sensitivity * mult;
      this.pitch -= e.movementY * this.sensitivity * mult;
      const lim = Math.PI * 0.47;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    });
    window.addEventListener("mousedown", (e) => {
      if (!this.locked && !this.playing) return;
      if (e.target && e.target.id !== "game-canvas") return;
      if (e.button === 0) {
        this.mouseDown = true;
        this.triggerFireTap(0.18);
      }
      if (e.button === 2) this.rightMouseDown = true;
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.rightMouseDown = false;
    });
    window.addEventListener("contextmenu", (e) => {
      if (this.locked || this.playing) e.preventDefault();
    });
    window.addEventListener("blur", () => {
      this.keys = {};
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.fireBufferTimer = 0;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchSprint = false;
      this.touchJump = false;
    });
  }

  reset(keepUpgrades = false) {
    const sp = this.colliders?.player_spawn || [-7.5, 0, 23.5];
    this.pos.set(sp[0], sp[1] || 0, sp[2]);
    this.vel.set(0, 0, 0);
    this.yaw = typeof this.colliders?.player_yaw === "number" ? this.colliders.player_yaw : -0.22;
    this.pitch = 0;

    if (!keepUpgrades) {
      this.maxHealth = this.baseMaxHealth;
      this.maxShield = this.baseMaxShield;
      this.moveSpeedMult = 1.0;
    this.styleMoveMult = 1.0;
      this.shieldRegenRate = 20;
    }
    this.health = this.maxHealth;
    this.shield = this.maxShield;
    this.shieldRegenDelay = 0;
    this.spawnInvulnTimer = 3.0; // 开局 3 秒护体罡气无敌
    this.practiceImmortal = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashHasteTimer = 0;
    this.chillTimer = 0;
    this.qi = 0;
    if (!keepUpgrades) this.blessings = {};
    this.breathStamina = 1.0;
    this.breathExhausted = false;
    this.isHoldingBreath = false;
    this.scopeSwayX = 0;
    this.scopeSwayY = 0;
    this.scopeBlend = 0;

    // 保留已绑定的防穿墙 cameraClipFn（修复旧版 reset 清空 cameraClipFn 导致贴墙穿模的隐患！）
    this.thirdPerson = false;
    this._tpCurrentDist = 2.85;
    this.alive = true;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilRoll = 0;
    this.strafeRoll = 0;
    this.landDip = 0;
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.fireBufferTimer = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchJump = false;
    this._syncCamera(0);
  }

  addRecoil(pitchKick, yawKick, rollKick = 0) {
    this.recoilPitch += pitchKick;
    this.recoilYaw += yawKick;
    this.recoilRoll += rollKick || (Math.random() - 0.5) * pitchKick * 0.65;
    this.pitch = Math.min(Math.PI * 0.47, this.pitch + pitchKick * 0.48);
    this.yaw += yawKick * 0.45;
  }

  addShake(strength = 0.08, duration = 0.18) {
    if (this.disableScreenShake) return;
    if (strength >= this.shakeStrength || this.shakeTime <= 0) {
      this.shakeStrength = strength;
      this.shakeTime = duration;
      this.shakeMaxTime = duration;
    }
  }

  /** 积蓄墨韵气槽（0 ~ 100），受朱雀·墨韵涌泉加成，满气可按 Q 释放「泼墨江山」 */
  addQi(amount) {
    if (!this.alive || amount <= 0) return;
    const qiMult = 1.0 + (this.blessings?.zhuque_qi || 0) * 0.40;
    this.qi = Math.min(this.maxQi, this.qi + amount * qiMult);
  }

  /** 触发「墨影瞬步」：0.18s 高速位移 + 0.24s 无敌帧 + 瞬间解除玄武霜冻迟缓！ */
  tryDash() {
    if (!this.alive || this.dashCooldown > 0 || this.dashTimer > 0) {
      return { ok: false };
    }
    const km = this.keyMap;
    const keyF = (this.keys[km.forward] ? 1 : 0) - (this.keys[km.backward] ? 1 : 0);
    const keyR = (this.keys[km.right] ? 1 : 0) - (this.keys[km.left] ? 1 : 0);
    const moveF = THREE.MathUtils.clamp(keyF + (this.touchMoveY || 0), -1, 1);
    const moveR = THREE.MathUtils.clamp(keyR + (this.touchMoveX || 0), -1, 1);
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.dashDir.set(0, 0, 0);
    if (Math.hypot(moveF, moveR) > 0.1) {
      this.dashDir.addScaledVector(forward, moveF).addScaledVector(right, moveR).normalize();
    } else {
      this.dashDir.copy(forward).normalize();
    }
    this.dashTimer = this.dashDuration;
    const qlStacks = this.blessings?.qinglong_dash || 0;
    const cdScale = Math.pow(0.78, qlStacks);
    this.dashMaxCooldown = Math.max(1.15, (2.8 - (this.moveSpeedMult - 1.0) * 3.2) * cdScale);
    this.dashCooldown = this.dashMaxCooldown;
    this.spawnInvulnTimer = Math.max(this.spawnInvulnTimer, 0.24);
    this.chillTimer = 0; // 瞬步破冰解控！
    if (qlStacks > 0) this.dashHasteTimer = 2.5;
    this.vel.x = this.dashDir.x * this.dashSpeed;
    this.vel.z = this.dashDir.z * this.dashSpeed;
    return { ok: true, dir: this.dashDir.clone() };
  }

  /** 返回 { dead, shieldBroken, blocked } 以便触发护盾破碎或开局无敌格挡反馈 */
  takeDamage(amount) {
    if (!this.alive) return { dead: false, shieldBroken: false, blocked: false };
    if (this.spawnInvulnTimer > 0 || this.practiceImmortal) {
      return { dead: false, shieldBroken: false, blocked: true };
    }
    // 玄武·不动如山减伤（每层 -14%，上限 45%）
    const aegisStacks = this.blessings?.xuanwu_aegis || 0;
    if (aegisStacks > 0) {
      amount = Math.max(1, Math.round(amount * Math.max(0.55, 1.0 - aegisStacks * 0.14)));
    }
    this.shieldRegenDelay = 3.0;
    const hadShield = this.shield > 0;
    let shieldBroken = false;

    this.addShake(Math.min(0.16, 0.05 + amount * 0.0028), 0.22);
    if (!this.disableScreenShake) {
      this.recoilRoll += (Math.random() < 0.5 ? -1 : 1) * 0.032;
    }

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
      if (hadShield && this.shield <= 0.01) {
        this.shield = 0;
        shieldBroken = true;
        this.addShake(0.14, 0.28);
      }
    }
    if (amount > 0) {
      this.health = Math.max(0, this.health - amount);
    }
    if (this.health <= 0) {
      this.alive = false;
      this.mouseDown = false;
      this.rightMouseDown = false;
      return { dead: true, shieldBroken };
    }
    return { dead: false, shieldBroken };
  }

  heal(hpAmount, shieldAmount = 35) {
    this.health = Math.min(this.maxHealth, this.health + hpAmount);
    this.shield = Math.min(this.maxShield, this.shield + shieldAmount);
  }

  refillFull() {
    this.health = this.maxHealth;
    this.shield = this.maxShield;
  }

  _getSupportHeight(x, z, feetY) {
    let support = 0.0;
    const rBox = this.radius * 0.92;
    const rRampX = this.radius * 0.85;

    // 1. 斜坡表面线性插值 (严格收紧 Z 侧缘余量，防止贴斜坡外侧行走时被错误吸附抬升)
    for (const ramp of this.colliders.ramps || []) {
      if (x >= ramp.x_min - rRampX && x <= ramp.x_max + rRampX && z >= ramp.z_min - 0.12 && z <= ramp.z_max + 0.12) {
        const t = THREE.MathUtils.clamp((x - ramp.x_low) / (ramp.x_high - ramp.x_low), 0, 1);
        const h = t * ramp.height;
        if (h <= feetY + 0.55) {
          support = Math.max(support, h);
        }
      }
    }

    for (const box of this.colliders.boxes || []) {
      if (box.tag === "perimeter") continue;
      if (x >= box.min[0] - rBox && x <= box.max[0] + rBox && z >= box.min[2] - rBox && z <= box.max[2] + rBox) {
        if (box.max[1] <= feetY + 0.62) {
          support = Math.max(support, box.max[1]);
        }
      }
    }
    return support;
  }

  /**
   * 圆形角色 vs AABB 最小穿透向量 (MTV) 平滑推离算法：
   * 无论玩家从高台边缘下落、撞向斜角角落还是紧贴掩体，都会沿最短方向平滑推至墙外并保留沿墙切向速度，
   * 数学上彻底消除「轻微穿透后锁死在原地动弹不得」的物理死锁！
   */
  _pushOutFromAABB(minX, maxX, minZ, maxZ, r) {
    const cx = THREE.MathUtils.clamp(this.pos.x, minX, maxX);
    const cz = THREE.MathUtils.clamp(this.pos.z, minZ, maxZ);
    const dx = this.pos.x - cx;
    const dz = this.pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;

    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const push = r - d + 0.001;
      const nx = dx / d;
      const nz = dz / d;
      this.pos.x += nx * push;
      this.pos.z += nz * push;
      const vn = this.vel.x * nx + this.vel.z * nz;
      if (vn < 0) {
        this.vel.x -= vn * nx;
        this.vel.z -= vn * nz;
      }
    } else {
      // 极端情况圆心已侵入箱内：沿最短逃逸面立即推出
      const penL = this.pos.x - minX + r;
      const penR = maxX - this.pos.x + r;
      const penB = this.pos.z - minZ + r;
      const penT = maxZ - this.pos.z + r;
      const m = Math.min(penL, penR, penB, penT);
      if (m === penL) {
        this.pos.x = minX - r - 0.002;
        if (this.vel.x > 0) this.vel.x = 0;
      } else if (m === penR) {
        this.pos.x = maxX + r + 0.002;
        if (this.vel.x < 0) this.vel.x = 0;
      } else if (m === penB) {
        this.pos.z = minZ - r - 0.002;
        if (this.vel.z > 0) this.vel.z = 0;
      } else {
        this.pos.z = maxZ + r + 0.002;
        if (this.vel.z < 0) this.vel.z = 0;
      }
    }
    return true;
  }

  _resolveHorizontalCollisions(feetY) {
    const r = this.radius;
    const lim = (this.colliders.arena_half || 36) - r - 0.1;
    const headY = feetY + this.playerHeight;

    // 3 次迭代解决所有墙角/双障碍夹角与斜坡侧面的复合推离
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;

      // 1. 实体箱子碰撞推离 (掩体 / 反应堆 / 高台主体)
      for (const box of this.colliders.boxes || []) {
        if (box.tag === "perimeter") continue;
        if (feetY >= box.max[1] - 0.56 || headY <= box.min[1] + 0.05) continue;

        if (box.tag === "platform") {
          let onAdjacentRamp = false;
          for (const ramp of this.colliders.ramps || []) {
            if (
              this.pos.x >= ramp.x_min - 0.65 &&
              this.pos.x <= ramp.x_max + 0.65 &&
              this.pos.z >= ramp.z_min - 0.28 &&
              this.pos.z <= ramp.z_max + 0.28
            ) {
              onAdjacentRamp = true;
              break;
            }
          }
          if (onAdjacentRamp && feetY > box.max[1] - 1.2) continue;
        }

        if (this._pushOutFromAABB(box.min[0], box.max[0], box.min[2], box.max[2], r)) {
          moved = true;
        }
      }

      // 2. 斜坡侧面/背面防穿模推离 (高出脚底 > 0.50m 时作为实心楔墙推离，低端上坡畅通无阻)
      for (const ramp of this.colliders.ramps || []) {
        if (
          this.pos.x + r > ramp.x_min &&
          this.pos.x - r < ramp.x_max &&
          this.pos.z + r > ramp.z_min &&
          this.pos.z - r < ramp.z_max
        ) {
          const t = THREE.MathUtils.clamp((this.pos.x - ramp.x_low) / (ramp.x_high - ramp.x_low), 0, 1);
          if (t * ramp.height > feetY + 0.50) {
            if (this._pushOutFromAABB(ramp.x_min, ramp.x_max, ramp.z_min, ramp.z_max, r)) {
              moved = true;
            }
          }
        }
      }

      // 3. 战区外围边界硬限位 (绝不锁死反方向脱离!)
      if (this.pos.x > lim) {
        this.pos.x = lim;
        if (this.vel.x > 0) this.vel.x = 0;
        moved = true;
      } else if (this.pos.x < -lim) {
        this.pos.x = -lim;
        if (this.vel.x < 0) this.vel.x = 0;
        moved = true;
      }
      if (this.pos.z > lim) {
        this.pos.z = lim;
        if (this.vel.z > 0) this.vel.z = 0;
        moved = true;
      } else if (this.pos.z < -lim) {
        this.pos.z = -lim;
        if (this.vel.z < 0) this.vel.z = 0;
        moved = true;
      }

      if (!moved) break;
    }
  }

  update(dt, scopeBlend = 0) {
    if (!this.alive) return;
    this.scopeBlend = scopeBlend;

    if (this.spawnInvulnTimer > 0) {
      this.spawnInvulnTimer = Math.max(0, this.spawnInvulnTimer - dt);
    }
    if (this.fireBufferTimer > 0) {
      this.fireBufferTimer = Math.max(0, this.fireBufferTimer - dt);
    }

    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate * dt);
    }

    const km = this.keyMap;
    let moveF = 0;
    let moveR = 0;
    if (this.keys[km.forward] || this.keys["ArrowUp"]) moveF += 1;
    if (this.keys[km.backward] || this.keys["ArrowDown"]) moveF -= 1;
    if (this.keys[km.right] || this.keys["ArrowRight"]) moveR += 1;
    if (this.keys[km.left] || this.keys["ArrowLeft"]) moveR -= 1;
    // 融合手机端虚拟摇杆输入
    if (Math.abs(this.touchMoveY || 0) > 0.01) moveF = THREE.MathUtils.clamp(moveF + this.touchMoveY, -1, 1);
    if (Math.abs(this.touchMoveX || 0) > 0.01) moveR = THREE.MathUtils.clamp(moveR + this.touchMoveX, -1, 1);

    const inputLen = Math.hypot(moveF, moveR);
    this.isMoving = inputLen > 0.01;
    const sprintHeld = Boolean(this.keys[km.sprint] || this.keys["ShiftRight"] || this.touchSprint);
    this.isSprinting = this.isMoving && moveF > 0 && sprintHeld && !this.rightMouseDown;

    // 破云墨镜 / 惊雷测距镜：Shift 屏住呼吸稳镜（最长 3.5s，松开迅速回息）
    const inFullScope = scopeBlend > 0.25 && this.rightMouseDown;
    const wantsHold = inFullScope && sprintHeld && !this.breathExhausted && this.breathStamina > 0.01;
    if (wantsHold) {
      this.isHoldingBreath = true;
      this.breathStamina = Math.max(0, this.breathStamina - dt / 3.5);
      if (this.breathStamina <= 0.005) {
        this.breathStamina = 0;
        this.breathExhausted = true;
        this.isHoldingBreath = false;
      }
    } else {
      this.isHoldingBreath = false;
      this.breathStamina = Math.min(1.0, this.breathStamina + dt / 2.5);
      if (this.breathExhausted && this.breathStamina >= 0.25) {
        this.breathExhausted = false;
      }
    }

    // 镜内 8 字呼吸自然微晃：屏息时稳镜衰减至 8%!
    this.swayPhase += dt * (this.isMoving ? 2.4 : 1.55);
    const swayMult = inFullScope ? (this.isHoldingBreath ? 0.08 : 1.0) * (this.isMoving ? 1.45 : 1.0) * scopeBlend : 0;
    const targetSwayX = Math.sin(this.swayPhase * 0.95) * 0.0075 * swayMult;
    const targetSwayY = Math.cos(this.swayPhase * 1.85) * 0.0058 * swayMult;
    this.scopeSwayX = THREE.MathUtils.lerp(this.scopeSwayX, targetSwayX, Math.min(1, dt * 10));
    this.scopeSwayY = THREE.MathUtils.lerp(this.scopeSwayY, targetSwayY, Math.min(1, dt * 10));

    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.dashHasteTimer > 0) this.dashHasteTimer = Math.max(0, this.dashHasteTimer - dt);
    const chillMult = this.chillTimer > 0 ? 0.58 : 1.0;
    const hasteMult = this.dashHasteTimer > 0 ? 1.20 : 1.0;
    const styleMult = this.styleMoveMult || 1.0;
    const baseSpeed = (this.rightMouseDown ? 5.2 : this.isSprinting ? 12.8 : 8.7) * this.moveSpeedMult * chillMult * hasteMult * styleMult;
    const forward = this._vFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = this._vRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const wish = this._vWish.set(0, 0, 0);
    if (this.isMoving) {
      wish.addScaledVector(forward, moveF / inputLen);
      wish.addScaledVector(right, moveR / inputLen);
      wish.multiplyScalar(baseSpeed);
    }

    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.vel.x = this.dashDir.x * this.dashSpeed;
      this.vel.z = this.dashDir.z * this.dashSpeed;
    } else {
      const accel = this.onGround ? 14.5 : 4.6;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, wish.x, Math.min(1, accel * dt));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, wish.z, Math.min(1, accel * dt));
    }

    if (this.onGround) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if ((this.keys[km.jump] || this.touchJump) && this.coyoteTimer > 0) {
      this.vel.y = 8.6;
      this.onGround = false;
      this.coyoteTimer = 0;
    }

    const prevVelY = this.vel.y;
    this.wasOnGround = this.onGround;
    this.vel.y -= 22.0 * dt;

    // 1. 先执行水平移动并做 MTV 推离解算
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this._resolveHorizontalCollisions(this.pos.y);

    // 2. 执行垂直落地与斜坡贴合
    const supportY = this._getSupportHeight(this.pos.x, this.pos.z, this.pos.y);
    this.pos.y += this.vel.y * dt;

    if (this.pos.y <= supportY) {
      this.pos.y = supportY;
      if (!this.wasOnGround && prevVelY < -5.2) {
        this.landDip = Math.min(0.18, Math.abs(prevVelY) * 0.015);
        this.sound.playLandThud();
      }
      this.vel.y = 0;
      this.onGround = true;
    } else if (this.onGround && this.pos.y - supportY < 0.45 && this.vel.y <= 0) {
      this.pos.y = supportY;
      this.vel.y = 0;
    } else {
      this.onGround = false;
    }

    // 3. 垂直高度变化后再次 MTV 推离 (从高台/掩体边缘落下时瞬间平滑滑出墙面，永不卡死!)
    this._resolveHorizontalCollisions(this.pos.y);

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horizSpeed > 1.2) {
      const rate = this.isSprinting ? 12.6 : 8.8;
      this.bobPhase += dt * rate;
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.sound.playFootstep(this.isSprinting);
        this.stepTimer = this.isSprinting ? 0.29 : 0.43;
      }
    } else {
      this.stepTimer = 0.08;
    }

    // 丝滑横移侧倾 + 弹簧回正后坐力与落地微沉
    const targetBank = -moveR * (this.rightMouseDown ? 0.006 : 0.022);
    this.strafeRoll = THREE.MathUtils.lerp(this.strafeRoll, targetBank, Math.min(1, dt * 10));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 11));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * 11));
    this.recoilRoll = THREE.MathUtils.lerp(this.recoilRoll, 0, Math.min(1, dt * 10));
    this.landDip = THREE.MathUtils.lerp(this.landDip, 0, Math.min(1, dt * 12));

    this._syncCamera(dt);
  }

  _syncCamera(dt) {
    const noShake = Boolean(this.disableScreenShake);
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    const bobAmp = !noShake && this.onGround && horizSpeed > 1.0 ? (this.rightMouseDown ? 0.010 : this.isSprinting ? 0.068 : 0.036) : 0;
    const bobY = Math.sin(this.bobPhase) * bobAmp;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp * 0.5;

    let sx = 0;
    let sy = 0;
    let sRoll = 0;
    if (!noShake && this.shakeTime > 0) {
      this.shakeTime -= dt;
      const ratio = Math.max(0, this.shakeTime / (this.shakeMaxTime || 0.18));
      const amp = this.shakeStrength * ratio * ratio;
      sx = (Math.random() - 0.5) * amp;
      sy = (Math.random() - 0.5) * amp;
      sRoll = (Math.random() - 0.5) * amp * 0.35;
    } else if (noShake) {
      this.shakeTime = 0;
    }

    const dip = noShake ? 0 : this.landDip;
    const roll = noShake ? 0 : this.strafeRoll + this.recoilRoll + sRoll;
    const swayX = noShake ? 0 : this.scopeSwayX;
    const swayY = noShake ? 0 : this.scopeSwayY;

    const finalYaw = this.yaw + this.recoilYaw * 0.25 + bobX * 0.06 + swayX;
    const finalPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch * 0.38 + swayY, -Math.PI * 0.48, Math.PI * 0.48);

    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = finalYaw;
    this.camera.rotation.x = finalPitch;
    this.camera.rotation.z = roll;

    if (this.thirdPerson && this.scopeBlend < 0.25) {
      // 第三人称越肩侠客机位：先做右肩安全偏移，再用 5 射线近平面包络防穿墙（全程零堆分配！）
      this._tpAnchor.set(this.pos.x, this.pos.y + 1.56 - dip, this.pos.z);
      const fwd = this._vFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const right = this._vRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = this._vUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

      this._vShoulder.copy(this._tpAnchor).addScaledVector(right, 0.54);
      this._vSafeShoulder.copy(this._vShoulder);
      if (typeof this.cameraClipFn === "function") {
        const sClip = this.cameraClipFn(this._tpAnchor, this._vShoulder, right, up, 0.20);
        if (sClip) this._vSafeShoulder.copy(sClip);
      }

      const maxArm = 2.85;
      this._vDesiredEnd.copy(this._vSafeShoulder).addScaledVector(fwd, -maxArm);
      this._vDesiredEnd.y += 0.20;
      const minY = Math.max(0.38, this._getSupportHeight(this._vDesiredEnd.x, this._vDesiredEnd.z, this._vDesiredEnd.y) + 0.36);
      if (this._vDesiredEnd.y < minY) this._vDesiredEnd.y = minY;

      let clippedPos = this._vDesiredEnd;
      if (typeof this.cameraClipFn === "function") {
        const cPos = this.cameraClipFn(this._vSafeShoulder, this._vDesiredEnd, right, up, 0.26);
        if (cPos) clippedPos = cPos;
      }
      const targetDist = this._vSafeShoulder.distanceTo(clippedPos);
      // 贴墙缩短距离瞬间响应（零穿模），离墙恢复拉距平滑舒展
      if (targetDist < this._tpCurrentDist || dt <= 0) {
        this._tpCurrentDist = targetDist;
      } else {
        this._tpCurrentDist = THREE.MathUtils.lerp(this._tpCurrentDist, targetDist, Math.min(1, dt * 9.5));
      }
      this._vArmDir.subVectors(this._vDesiredEnd, this._vSafeShoulder);
      const armLen = this._vArmDir.length();
      if (armLen > 0.001) {
        this._tpDesired.copy(this._vSafeShoulder).addScaledVector(this._vArmDir.divideScalar(armLen), Math.min(armLen, this._tpCurrentDist));
      } else {
        this._tpDesired.copy(this._vSafeShoulder);
      }
      const finalMinY = Math.max(0.38, this._getSupportHeight(this._tpDesired.x, this._tpDesired.z, this._tpDesired.y) + 0.36);
      if (this._tpDesired.y < finalMinY) this._tpDesired.y = finalMinY;

      this.camera.position.set(this._tpDesired.x + sx * 0.4, this._tpDesired.y + sy * 0.4, this._tpDesired.z);
    } else {
      this.camera.position.set(this.pos.x + sx, this.pos.y + this.eyeHeight + bobY - dip + sy, this.pos.z);
    }
  }

  getEyePosition() {
    return this.camera.position.clone();
  }

  getLookDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.quaternion);
    return dir.normalize();
  }
}
