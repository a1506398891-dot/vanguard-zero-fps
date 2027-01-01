import * as THREE from "three";
import { rayDragon } from "./dragon.js";
import { enterDragon, leaveDragon, thunderHint, countBreak, updateDragon } from "./thunder.js";

export const ENEMY_TYPES = {
  drone: {
    id: "drone",
    name: "墨家机关木鸢",
    hp: 68,
    speed: 6.5,
    hoverHeight: 3.1,
    fireRate: 1.75,
    damage: 11,
    projectileSpeed: 28,
    score: 120,
    credits: 35,
    radius: 0.78,
    height: 1.0,
    wpRadius: 0.34,
    preferredDist: 14,
    isFlying: true,
    explosionScale: 0.9,
  },
  mech: {
    id: "mech",
    name: "镇岳机关甲士",
    hp: 170,
    speed: 4.1,
    hoverHeight: 0,
    fireRate: 1.25,
    damage: 15,
    projectileSpeed: 32,
    score: 260,
    credits: 65,
    radius: 0.88,
    height: 2.55,
    wpRadius: 0.38,
    preferredDist: 17,
    isFlying: false,
    canDismember: true,
    explosionScale: 1.35,
  },
  crawler: {
    id: "crawler",
    name: "青铜赤蛊蛛鼎",
    hp: 62,
    speed: 8.4,
    hoverHeight: 0,
    fireRate: 99,
    damage: 38, // 贴脸自爆高伤
    splashRadius: 5.5,
    score: 160,
    credits: 45,
    radius: 0.72,
    height: 0.85,
    wpRadius: 0.42, // 背部脉动能量囊，打爆触发连锁爆炸!
    preferredDist: 1.6,
    isFlying: false,
    isCrawler: true,
    explosionScale: 1.45,
  },
  sniper: {
    id: "sniper",
    name: "青瓷灵鹤弩傀",
    hp: 135,
    speed: 4.6,
    hoverHeight: 0,
    fireRate: 3.4,
    chargeTime: 1.55, // 红光激光锁定 1.55s 后开火，给玩家躲掩体反应窗口
    damage: 32,
    score: 320,
    credits: 80,
    radius: 0.82,
    height: 3.0,
    wpRadius: 0.38,
    preferredDist: 28,
    isFlying: false,
    isSniper: true,
    canDismember: true,
    explosionScale: 1.3,
  },
  qinglong: {
    id:"qinglong", name:"青龙 · 司雷天君", hp:4450, speed:3.3, fireRate:1.35,
    damage:16, projectileSpeed:24, score:3100, credits:650, radius:1.9, height:4,
    wpRadius:.71, preferredDist:16, isFlying:true, isBoss:true, isDragon:true, explosionScale:3,
  },
  boss: {
    id: "boss",
    name: "饕餮镇世巨像",
    hp: 1200,
    speed: 2.9,
    hoverHeight: 0,
    fireRate: 0.85,
    damage: 22,
    projectileSpeed: 36,
    score: 1500,
    credits: 320,
    radius: 1.65,
    height: 4.2,
    wpRadius: 0.60,
    preferredDist: 19,
    isFlying: false,
    isBoss: true,
    canDismember: true,
    explosionScale: 2.6,
  },
  xuanwu: {
    id: "xuanwu",
    name: "玄武镇海巨像",
    hp: 1450,
    speed: 2.6,
    hoverHeight: 0,
    fireRate: 0.92,
    damage: 20,
    projectileSpeed: 34,
    score: 1800,
    credits: 380,
    radius: 1.85,
    height: 4.1,
    wpRadius: 0.64,
    preferredDist: 20,
    isFlying: false,
    isBoss: true,
    isXuanwu: true,
    canDismember: true,
    explosionScale: 2.8,
  },
  zhuque: {
    id: "zhuque",
    name: "朱雀焚天明王",
    hp: 1580,
    speed: 3.5,
    hoverHeight: 0.65,
    fireRate: 0.84,
    damage: 21,
    projectileSpeed: 37,
    score: 2100,
    credits: 440,
    radius: 1.75,
    height: 4.4,
    wpRadius: 0.68,
    preferredDist: 21,
    isFlying: false,
    isBoss: true,
    isZhuque: true,
    canDismember: true,
    explosionScale: 3.0,
  },
};

function cloneModelWithUniqueMaterials(template, castShadow = true) {
  const clone = template.clone(true);
  const matCache = new Map();
  const mats = [];
  const getCloned = (src) => {
    let dst = matCache.get(src);
    if (!dst) {
      dst = src.clone();
      matCache.set(src, dst);
      mats.push({ mat: dst, origEmissive: dst.emissive ? dst.emissive.clone() : null, origIntensity: dst.emissiveIntensity ?? 1 });
    }
    return dst;
  };
  clone.traverse((child) => {
    if (child.isMesh) {
      const isGlow = child.material && child.material.emissiveIntensity > 1.5;
      child.castShadow = castShadow && !isGlow;
      child.receiveShadow = false;
      if (Array.isArray(child.material)) {
        child.material = child.material.map(getCloned);
      } else if (child.material) {
        child.material = getCloned(child.material);
      }
    }
  });
  return { clone, mats };
}

/**
 * VANGUARD ZERO — 五种敌人 AI、受击硬直、机械臂断肢、自爆虫连锁引爆、狙击机甲红光预警与波次控制
 */
export class EnemyManager {
  constructor(worldScene, colliders, sound, particles, templates) {
    this.scene = worldScene;
    this.colliders = colliders;
    this.sound = sound;
    this.particles = particles;
    this.templates = templates; // { drone, mech, crawler, sniper, boss, medkit, ammo }

    this.difficulty = {
      enemyHpMult: 1,
      enemyDmgMult: 1,
      enemySpeedMult: 1,
      fireRateMult: 1,
      creditMult: 1,
      scoreMult: 1,
    };

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];

    this.wave = 0;
    this.waveActive = false;
    this.waveClearPending = false;
    this.waveCooldown = 0;
    this.pendingSpawns = [];
    this.spawnTimer = 0;

    // 关卡模式规则覆盖（endless / censer / blitz / sniper / practice / pvp）与联机房客傀儡同步标记
    this.modeRules = { type: "endless" };
    this.remoteSynced = false;

    // 敌军朱砂墨丸弹体池 (带焦墨勾线的高对比矿彩丸，在宣纸背景下极其醒目!)
    this.projGeo = new THREE.SphereGeometry(0.17, 10, 8);
    this.projMatRed = new THREE.MeshBasicMaterial({ color: 0xc8221e });
    this.projMatOrange = new THREE.MeshBasicMaterial({ color: 0xc86416 });
    this.projMatBoss = new THREE.MeshBasicMaterial({ color: 0x9c162e });
    this.projMatFrost = new THREE.MeshBasicMaterial({ color: 0x1ea8b8 });
    this.projMatSolar = new THREE.MeshBasicMaterial({ color: 0xf46a18 });
    this.projMatDeflected = new THREE.MeshBasicMaterial({ color: 0x26d8a8 });
    this._fireZoneBurnAccum = 0;
    this.projPool = [];
    for (let i = 0; i < 44; i++) {
      const m = new THREE.Mesh(this.projGeo, this.projMatRed);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.projPool.push(m);
    }

    // 补给对象池
    this.pickupPools = { medkit: [], ammo: [] };
    this._initPickupPools();

    // 复用解析射线对象
    this._ray = new THREE.Ray();
    this._wpPos = new THREE.Vector3();
    this._hitPt = new THREE.Vector3();
    this._box = new THREE.Box3();
    this._sphere = new THREE.Sphere();
  }

  _initPickupPools() {
    for (const kind of ["medkit", "ammo"]) {
      const tpl = this.templates[kind];
      if (!tpl) continue;
      for (let i = 0; i < 6; i++) {
        const m = tpl.clone(true);
        m.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = false;
            c.receiveShadow = false;
          }
        });
        m.scale.setScalar(1.35);
        m.visible = false;
        this.scene.add(m);
        this.pickupPools[kind].push(m);
      }
    }
  }

  setColliders(colliders) {
    this.colliders = colliders;
  }

  setDifficulty(diffCfg) {
    if (diffCfg) this.difficulty = diffCfg;
  }

  setModeRules(rules) {
    this.modeRules = rules || { type: "endless" };
  }

  /** 读取当前首领（饕餮 / 玄武 / 朱雀）三阶段状态与弱点提示文案 */
  getBossPhaseInfo(boss = this.getActiveBoss()) {
    if (!boss) return null;
    const phase = boss.bossPhase || 1;
    if (boss.dragon) return thunderHint(boss);
    if (boss.spec.isZhuque) {
      if (phase === 1) {
        return {
          phase: 1,
          title: "朱雀焚天明王 · 一阶【赤羽八卦炎盾】",
          weakHint: "弱点：朱砂离火盾 / 胸前南明太阳心（三叉火羽弹 + 焦土火圈）",
        };
      }
      if (phase === 2) {
        return {
          phase: 2,
          title: "朱雀焚天明王 · 二阶【凤鸣召鸢 · 焦土焚阵】",
          weakHint: "弱点已切换：双侧悬浮【离火凤炉炮】！（按 E 瞬步躲离焦土火圈）",
        };
      }
      return {
        phase: 3,
        title: "朱雀焚天明王 · 三阶【焚天浴火 · 涅槃狂暴】",
        weakHint: "炎盾已碎！躲避焚天火浪与焦土阵，直击搏动【南明太阳心】2.8× 终结！",
      };
    }
    if (boss.spec.isXuanwu) {
      if (phase === 1) {
        return {
          phase: 1,
          title: "玄武镇海巨像 · 一阶【玄龟八卦水盾】",
          weakHint: "弱点：玄水卦盘 / 胸前镇海冰心（三连寒冰扇弹）",
        };
      }
      if (phase === 2) {
        return {
          phase: 2,
          title: "玄武镇海巨像 · 二阶【腾蛇蛊潮阵】",
          weakHint: "弱点切换：双肩盘踞腾蛇玄冰炮！谨防赤蛊蛛鼎！",
        };
      }
      return {
        phase: 3,
        title: "玄武镇海巨像 · 三阶【玄海怒涛冰渊】",
        weakHint: "弱点切换：暴露镇海冰心 · 按 E 瞬步破冰解缓！",
      };
    }
    if (phase === 1) {
      return {
        phase: 1,
        title: "饕餮镇世巨像 · 一阶【铜钱盾阵】",
        weakHint: "弱点：八卦铜钱盾环 / 胸前火灵宝珠",
      };
    }
    if (phase === 2) {
      return {
        phase: 2,
        title: "饕餮镇世巨像 · 二阶【墨鸢召阵】",
        weakHint: "弱点切换：双肩青铜龙头重炮！",
      };
    }
    return {
      phase: 3,
      title: "饕餮镇世巨像 · 三阶【狂暴震地】",
      weakHint: "弱点切换：暴露饕餮火心 · 跃起或瞬步躲冲击波！",
    };
  }

  /** 安全移除敌军实体并释放其克隆的 GPU 材质（保留模板共享几何体与贴图），防止长局游玩材质内存泄漏 */
  _disposeEnemy(enemy) {
    if (!enemy) return;
    if (enemy.dragon) leaveDragon(enemy.dragon);
    if (enemy.group) this.scene.remove(enemy.group);
    if (Array.isArray(enemy.mats)) {
      for (const item of enemy.mats) {
        try {
          item?.mat?.dispose?.();
        } catch (_) {}
      }
      enemy.mats.length = 0;
    }
  }

  /** 对非首领敌军施加带碰撞盒与边界裁剪的安全水平击退（彻底防止被震飞穿墙或掉出地图卡波！） */
  tryKnockbackEnemy(enemy, pushDir, maxDist = 1.8) {
    if (!enemy || !enemy.alive || enemy.spec.isBoss || !pushDir) return 0;
    const hx = pushDir.x;
    const hz = pushDir.z;
    const hLen = Math.hypot(hx, hz);
    if (hLen < 0.001) return 0;
    const ux = hx / hLen;
    const uz = hz / hLen;
    const steps = 6;
    const stepLen = maxDist / steps;
    const lim = (this.colliders?.arena_half || 36) - (enemy.spec.radius || 0.8) - 0.6;
    let moved = 0;
    for (let s = 0; s < steps; s++) {
      const nx = THREE.MathUtils.clamp(enemy.group.position.x + ux * stepLen, -lim, lim);
      const nz = THREE.MathUtils.clamp(enemy.group.position.z + uz * stepLen, -lim, lim);
      if (!enemy.spec.isFlying && this._collidesBox2D(nx, nz, enemy.spec.radius, enemy.group.position.y)) {
        break;
      }
      enemy.group.position.x = nx;
      enemy.group.position.z = nz;
      moved += stepLen;
    }
    return moved;
  }

  reset(startWave = 0) {
    for (const e of this.enemies) this._disposeEnemy(e);
    for (const p of this.projectiles) p.mesh.visible = false;
    for (const pk of this.pickups) pk.mesh.visible = false;
    this.particles.clearSniperLasers();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.pendingSpawns = [];
    this.wave = startWave;
    this.waveActive = false;
    this.waveClearPending = false;
    this.waveCooldown = 1.2;
    this.spawnTimer = 0;
  }

  getActiveBoss() {
    return this.enemies.find((e) => e.alive && e.spec.isBoss) || null;
  }

  /**
   * 极致高速解析射线命中检测 (< 0.01ms)
   * 返回命中列表，含弱点暴击标记与是否命中左右机械臂 (用于真实断肢判定!)
   */
  raycastEnemiesAnalytical(origin, dir, maxDist) {
    const ray = this._ray.set(origin, dir);
    const hits = [];
    const wpPos = this._wpPos;
    const hitPt = this._hitPt;
    const box = this._box;
    const sphere = this._sphere;
    const armPos = new THREE.Vector3();

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const spec = e.spec;
      const pos = e.group.position;

      if (e.dragon) {
        const hit=rayDragon(e,ray,maxDist,sphere,hitPt);
        if(hit) hits.push(hit);
        continue;
      }
      let bestDist = Infinity;
      let bestPoint = null;
      let isCrit = false;
      let hitLimb = null;

      // 1. 优先检测弱点球（饕餮首领三阶段按阶段动态切换弱点！）
      if (spec.isBoss) {
        const bp = e.bossPhase || 1;
        // 一阶：八卦铜钱盾阵外环或胸前宝珠皆为破盾暴击弱点
        if (bp === 1) {
          if (e.nodes.weakpoint) {
            e.nodes.weakpoint.getWorldPosition(wpPos);
            sphere.set(wpPos, spec.wpRadius || 0.62);
            if (ray.intersectSphere(sphere, hitPt)) {
              const d = origin.distanceTo(hitPt);
              if (d < maxDist && d < bestDist) {
                bestDist = d;
                bestPoint = hitPt.clone();
                isCrit = true;
              }
            }
          }
          if (!bestPoint && e.nodes.shieldRing && e.nodes.shieldRing.visible) {
            e.nodes.shieldRing.getWorldPosition(wpPos);
            // 4 枚公转铜钱盾位于盾环半径 ~2.1m 处
            const rotY = e.nodes.shieldRing.rotation.y + e.group.rotation.y;
            for (let k = 0; k < 4; k++) {
              const ang = rotY + (k * Math.PI) * 0.5;
              armPos.set(wpPos.x + Math.sin(ang) * 2.15, wpPos.y, wpPos.z + Math.cos(ang) * 2.15);
              sphere.set(armPos, 0.62);
              if (ray.intersectSphere(sphere, hitPt)) {
                const d = origin.distanceTo(hitPt);
                if (d < maxDist && d < bestDist) {
                  bestDist = d;
                  bestPoint = hitPt.clone();
                  isCrit = true;
                }
              }
            }
          }
        } else if (bp === 2) {
          // 二阶：双肩青铜龙头炮（armL / armR）成为核心弱点（2.4× 暴击！）
          for (const side of ["armL", "armR"]) {
            const armNode = e.nodes[side];
            if (!armNode || !armNode.visible) continue;
            armNode.getWorldPosition(armPos);
            sphere.set(armPos, 0.88);
            if (ray.intersectSphere(sphere, hitPt)) {
              const d = origin.distanceTo(hitPt);
              if (d < maxDist && d < bestDist) {
                bestDist = d;
                bestPoint = hitPt.clone();
                isCrit = true;
                hitLimb = side;
              }
            }
          }
        } else {
          // 三阶狂暴：盾阵崩碎，暴露超大饕餮火心（0.88m 半径，2.8× 终结弱点！）
          if (e.nodes.weakpoint) {
            e.nodes.weakpoint.getWorldPosition(wpPos);
            sphere.set(wpPos, 0.88);
            if (ray.intersectSphere(sphere, hitPt)) {
              const d = origin.distanceTo(hitPt);
              if (d < maxDist && d < bestDist) {
                bestDist = d;
                bestPoint = hitPt.clone();
                isCrit = true;
              }
            }
          }
        }
      } else if (e.nodes.weakpoint) {
        e.nodes.weakpoint.getWorldPosition(wpPos);
        sphere.set(wpPos, spec.wpRadius || 0.36);
        if (ray.intersectSphere(sphere, hitPt)) {
          const d = origin.distanceTo(hitPt);
          if (d < maxDist && d < bestDist) {
            bestDist = d;
            bestPoint = hitPt.clone();
            isCrit = true;
          }
        }
      }

      // 2. 检测左右机械臂 (仅对可断肢的机甲/狙击机甲/首领生效)
      if (!bestPoint && spec.canDismember) {
        for (const side of ["armL", "armR"]) {
          const armNode = e.nodes[side];
          if (!armNode || !armNode.visible) continue;
          armNode.getWorldPosition(armPos);
          sphere.set(armPos, spec.isBoss ? 0.68 : 0.42);
          if (ray.intersectSphere(sphere, hitPt)) {
            const d = origin.distanceTo(hitPt);
            if (d < maxDist && d < bestDist) {
              bestDist = d;
              bestPoint = hitPt.clone();
              hitLimb = side;
            }
          }
        }
      }

      // 3. 检测机身包围盒
      if (!bestPoint) {
        const r = spec.radius * 1.08;
        const yMin = spec.isFlying ? pos.y - 0.52 : pos.y;
        const yMax = spec.isFlying ? pos.y + 0.55 : pos.y + spec.height;
        box.min.set(pos.x - r, yMin, pos.z - r);
        box.max.set(pos.x + r, yMax, pos.z + r);
        if (ray.intersectBox(box, hitPt)) {
          const d = origin.distanceTo(hitPt);
          if (d < maxDist) {
            bestDist = d;
            bestPoint = hitPt.clone();
            isCrit = false;
          }
        }
      }

      if (bestPoint) {
        hits.push({
          enemy: e,
          distance: bestDist,
          point: bestPoint,
          normal: dir.clone().negate(),
          isCrit,
          hitLimb,
        });
      }
    }

    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  /** 对指定半径内的全部敌人造成范围溅射伤害 (火箭筒爆炸 & 自爆虫连锁引爆!) */
  applySplashDamage(center, radius, maxDamage, sourceEnemyId = null, onEachResult = null) {
    const results = [];
    for (const e of [...this.enemies]) {
      if (!e.alive || e.id === sourceEnemyId) continue;
      const ePos = e.group.position.clone();
      ePos.y += e.spec.isFlying ? 0 : e.spec.height * 0.5;
      if (e.dragon) {
        let closest=ePos.distanceToSquared(center);
        const test=new THREE.Vector3();
        for (const part of e.dragon.rig.spine) {
          part.getWorldPosition(test);
          const d=test.distanceToSquared(center);
          if(d<closest){closest=d; ePos.copy(test);}
        }
      }
      const dist = ePos.distanceTo(center);
      if (dist <= radius + e.spec.radius) {
        const falloff = Math.max(0.32, 1.0 - dist / (radius + e.spec.radius + 0.5));
        const dmg = Math.round(maxDamage * falloff);
        const dir = ePos.sub(center).normalize();
        const res = this.damageEnemy(e, dmg, false, 1.0, e.group.position.clone().add(new THREE.Vector3(0, 1, 0)), dir, {
          staggerPower: 1.2,
          hitLimb: Math.random() < 0.5 ? "armL" : "armR",
          isSplash: true,
        });
        if (res) {
          results.push(res);
          if (onEachResult) onEachResult(res);
        }
      }
    }
    return results;
  }

  startNextWave(onWaveBanner) {
    const modeType = this.modeRules?.type || "endless";
    if (modeType === "pvp" || this.remoteSynced) return;
    this.wave++;
    this.waveActive = true;
    this.waveClearPending = false;
    const isBossWave = modeType === "endless" ? this.wave % 3 === 0 : modeType === "censer" && this.wave === 3;

    this.pendingSpawns = [];
    if (modeType === "sniper") {
      // 狙击试炼：主打远距灵鹤弩傀、高空木鸢与甲士
      const sniperCount = 4 + Math.min(3, this.wave);
      const droneCount = 4 + Math.min(3, this.wave);
      const mechCount = 2;
      for (let i = 0; i < sniperCount; i++) this.pendingSpawns.push("sniper");
      for (let i = 0; i < droneCount; i++) this.pendingSpawns.push("drone");
      for (let i = 0; i < mechCount; i++) this.pendingSpawns.push("mech");
    } else if (modeType === "practice") {
      // 演武靶场：均衡配置 5 尊陪练目标，打完自动无缝补齐
      this.pendingSpawns.push("mech", "drone", "sniper", "mech", "crawler");
    } else if (modeType === "blitz") {
      // 限时破阵：密集轻中型机关神兽轮番涌入
      for (let i = 0; i < 6; i++) this.pendingSpawns.push("drone");
      for (let i = 0; i < 5; i++) this.pendingSpawns.push("crawler");
      for (let i = 0; i < 4; i++) this.pendingSpawns.push("mech");
      for (let i = 0; i < 3; i++) this.pendingSpawns.push("sniper");
    } else {
      const coopExtra = Math.max(0, (this.modeRules?.coopPlayers || 1) - 1);
      const droneCount = 2 + Math.min(5, Math.floor((this.wave + 1) * 0.7)) + coopExtra;
      const mechCount = 1 + Math.min(5, Math.floor(this.wave * 0.75)) + Math.floor(coopExtra * 0.8);
      const crawlerCount = this.wave >= 1 ? 1 + Math.min(5, Math.floor(this.wave * 0.85)) : 0;
      const sniperCount = this.wave >= 2 ? 1 + Math.min(3, Math.floor((this.wave - 1) * 0.55)) : 0;
      for (let i = 0; i < droneCount; i++) this.pendingSpawns.push("drone");
      for (let i = 0; i < mechCount; i++) this.pendingSpawns.push("mech");
      for (let i = 0; i < crawlerCount; i++) this.pendingSpawns.push("crawler");
      for (let i = 0; i < sniperCount; i++) this.pendingSpawns.push("sniper");
    }

    for (let i = this.pendingSpawns.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.pendingSpawns[i], this.pendingSpawns[j]] = [this.pendingSpawns[j], this.pendingSpawns[i]];
    }
    if (isBossWave) {
      // 第 3/12 波饕餮镇世巨像 -> 第 6/15 波玄武镇海巨像 -> 第 9/18 波朱雀焚天明王，三神兽循环降临！
      const cycle = Math.floor(this.wave / 3) % 3;
      let bossKey = "boss";
      if (cycle === 2 && this.templates.xuanwu) bossKey = "xuanwu";
      else if (cycle === 0 && this.templates.zhuque) bossKey = "zhuque";
      this.pendingSpawns.unshift(bossKey);
    }

    this.spawnTimer = modeType === "blitz" || modeType === "sniper" || modeType === "practice" ? 0.25 : 0.55;
    this.sound.playWaveStart(isBossWave);
    if (onWaveBanner) {
      onWaveBanner(this.wave, isBossWave, this.pendingSpawns.length);
    }
  }

  _pickSpawnPos(playerPos, isFlying, preferHigh = false) {
    const pts = this.colliders.spawn_points || [[0, 0, -26], [24, 0, 0], [-24, 0, 0]];
    const lim = (this.colliders.arena_half || 36) - 3;
    let best = pts[0];
    let bestScore = -Infinity;
    for (const pt of pts) {
      const dx = pt[0] - playerPos.x;
      const dz = pt[2] - playerPos.z;
      const dist = Math.hypot(dx, dz);
      let score = (dist > 15 ? 20 : -35) + Math.random() * 18;
      if (preferHigh && pt[1] > 1.5) score += 26;
      if (!preferHigh && pt[1] > 1.5) score -= 4;
      if (score > bestScore) {
        bestScore = score;
        best = pt;
      }
    }
    const jitterX = (Math.random() - 0.5) * 3.0;
    const jitterZ = (Math.random() - 0.5) * 3.0;
    return new THREE.Vector3(
      THREE.MathUtils.clamp(best[0] + jitterX, -lim, lim),
      isFlying ? best[1] + 3.4 + Math.random() * 1.5 : best[1],
      THREE.MathUtils.clamp(best[2] + jitterZ, -lim, lim)
    );
  }

  spawnEnemy(typeId, playerPos) {
    const spec = ENEMY_TYPES[typeId];
    const tpl = this.templates[typeId] || this.templates.mech;
    if (!spec || !tpl) return;

    const { clone, mats } = cloneModelWithUniqueMaterials(tpl, !spec.isFlying && !spec.isCrawler);
    const group = new THREE.Group();
    group.add(clone);
    const spawnPos = this._pickSpawnPos(playerPos, spec.isFlying, Boolean(spec.isSniper));
    group.position.copy(spawnPos);

    const waveScale = (1 + (this.wave - 1) * 0.15) * this.difficulty.enemyHpMult;
    const maxHp = Math.round(spec.hp * waveScale);

    const crawlerLegs = [];
    for (let k = 0; k < 6; k++) {
      const l = clone.getObjectByName(`Leg_${k}`);
      if (l) crawlerLegs.push(l);
    }

    const wave1Delay = this.wave === 1 ? 1.5 : 0.0;
    const wave1RateMult = this.wave === 1 ? (1.0 / 0.7) : 1.0;
    const censerMode = this.modeRules?.type === "censer";

    const enemy = {
      id: Math.random().toString(36).slice(2, 9),
      typeId,
      spec,
      group,
      mats,
      hp: maxHp,
      maxHp,
      alive: true,
      hitFlash: 0,
      isFlashing: false,
      staggerTimer: 0,
      staggerMax: 0.25,
      staggerDir: 1,
      dismemberedCount: 0,
      armDmgL: 0,
      armDmgR: 0,
      // 三神兽首领（饕餮 / 玄武 / 朱雀）三阶段状态机计时器
      bossPhase: 1,
      bossSummonTimer: 9.0,
      bossSlamCooldown: 4.6,
      bossSlamCharge: 0,
      bossSlamWarnSent: false,
      bossFireZoneTimer: 5.5,
      // 守护香炉模式中，约 60% 敌军（及全部自爆蛊蛛）优先袭击中央青铜香炉
      targetCenser: censerMode && (spec.isCrawler || Math.random() < 0.62),
      fireCooldown: (0.9 + Math.random() * 1.1) * this.difficulty.fireRateMult * wave1RateMult + wave1Delay,
      sniperCharge: 0,
      sniperLocking: false,
      crawlerFuse: 0,
      crawlerBeepTimer: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.5 + Math.random() * 2.2,
      animPhase: Math.random() * Math.PI * 2,
      baseY: spawnPos.y,
      nodes: {
        rotorL: clone.getObjectByName("RotorL"),
        rotorR: clone.getObjectByName("RotorR"),
        legL: clone.getObjectByName("LegL"),
        legR: clone.getObjectByName("LegR"),
        shinL: clone.getObjectByName("ShinL"),
        shinR: clone.getObjectByName("ShinR"),
        torso: clone.getObjectByName("Torso"),
        armL: clone.getObjectByName("ArmL"),
        armR: clone.getObjectByName("ArmR"),
        shieldRing: clone.getObjectByName("ShieldRing"),
        weakpoint: clone.getObjectByName("Weakpoint"),
        laserOrigin: clone.getObjectByName("LaserOrigin"),
        wingL: clone.getObjectByName("WingL"),
        wingR: clone.getObjectByName("WingR"),
        sunHalo: clone.getObjectByName("ZhuqueSunHalo"),
        crawlerLegs,
      },
    };

    if (spec.isDragon) enterDragon(enemy,this);
    this.scene.add(group);
    this.enemies.push(enemy);
    this.particles.spawnFlashLight(spawnPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x1d7f84, 10, 0.28);
    // 联机合作客机同步方法：直接按房主权威快照创建/平滑插值/清除敌军
    return enemy;
  }

  /** 联机合作客机：按房主广播的敌军快照同步实体存在、目标位姿、血量与首领阶段 */
  syncFromHost(list, wave) {
    if (typeof wave === "number" && wave > 0) this.wave = wave;
    const seen = new Set();
    for (const item of list) {
      seen.add(item.id);
      let e = this.enemies.find((x) => x.id === item.id);
      if (!e) {
        e = this.spawnEnemy(item.t || "mech", new THREE.Vector3(item.x || 0, item.y || 0, item.z || 0));
        if (!e) continue;
        e.id = item.id;
        e.group.position.set(item.x || 0, item.y || 0, item.z || 0);
        e.group.rotation.y = item.yaw || 0;
        e.syncTargetPos = new THREE.Vector3(item.x || 0, item.y || 0, item.z || 0);
        e.syncTargetYaw = item.yaw || 0;
      }
      e.maxHp = item.mhp || e.maxHp;
      e.hp = item.hp ?? e.hp;
      e.bossPhase = item.ph || 1;
      if (e.nodes.shieldRing) e.nodes.shieldRing.visible = Boolean(item.shd);
      if (!e.syncTargetPos) e.syncTargetPos = e.group.position.clone();
      e.syncTargetPos.set(item.x || 0, item.y || 0, item.z || 0);
      e.syncTargetYaw = item.yaw || 0;
      e.alive = true;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!seen.has(e.id)) {
        const deathPos = e.group.position.clone().add(new THREE.Vector3(0, e.spec.isFlying ? 0 : e.spec.height * 0.5, 0));
        this.particles.spawnExplosion(deathPos, e.spec.isBoss ? 2.2 : 1.0, 0xd43022);
        this._disposeEnemy(e);
        e.alive = false;
        this.enemies.splice(i, 1);
      }
    }
  }

  /**
   * 施加伤害，内置：饕餮三阶段护盾减伤/弱点倍率、受击硬直、真实 3D 机械臂断肢飞出、自爆虫连锁殉爆
   */
  damageEnemy(enemy, baseDamage, isCrit, critMult, hitPoint, hitNormal, opts = {}) {
    if (!enemy || !enemy.alive) return null;
    let effectiveMult = isCrit ? critMult : 1.0;
    if (enemy.spec.isBoss) {
      const bp = enemy.bossPhase || 1;
      if (bp === 1 && !isCrit) {
        // 一阶盾阵护体：饕餮减伤 38%，玄武玄龟重甲减伤 45%
        effectiveMult *= enemy.spec.isXuanwu ? 0.55 : 0.62;
      } else if (bp === 3 && isCrit) {
        effectiveMult = Math.max(effectiveMult, 2.8);
      }
    }
    const dmg = Math.max(1, Math.round(baseDamage * effectiveMult));
    enemy.hp -= dmg;
    if(enemy.dragon && isCrit && enemy.hp>0) countBreak(enemy,dmg,this);
    enemy.hitFlash = enemy.dragon ? .054 : .13;

    // 1. 机甲受击硬直 (重武器/暴击产生更强烈的后仰停顿，Boss 抗性更高)
    const staggerPower = (opts.staggerPower ?? 0.45) * (isCrit ? 1.55 : 1.0) * (enemy.spec.isBoss ? 0.35 : 1.0);
    if (staggerPower > 0.28) {
      const dur = Math.min(0.42, 0.14 + staggerPower * 0.16);
      enemy.staggerTimer = Math.max(enemy.staggerTimer, dur);
      enemy.staggerMax = Math.max(enemy.staggerMax, dur);
      enemy.staggerDir = Math.random() < 0.5 ? -1 : 1;
      // 打断狙击机甲蓄力!
      if (enemy.spec.isSniper && isCrit && enemy.sniperCharge > 0) {
        enemy.sniperCharge = Math.max(0, enemy.sniperCharge - 0.65);
      }
    }

    // 2. 真实 3D 机械臂断肢判定 (打飞整个 ArmL / ArmR 节点并飞出冒火花!)
    let dismembered = false;
    if (enemy.spec.canDismember && enemy.hp > 0) {
      const threshold = enemy.maxHp * 0.26;
      const targetArm = opts.hitLimb || (enemy.hp < enemy.maxHp * 0.62 ? (enemy.nodes.armL?.visible ? "armL" : enemy.nodes.armR?.visible ? "armR" : null) : null);
      if (targetArm && enemy.nodes[targetArm] && enemy.nodes[targetArm].visible) {
        if (targetArm === "armL") enemy.armDmgL += dmg;
        else enemy.armDmgR += dmg;
        const acc = targetArm === "armL" ? enemy.armDmgL : enemy.armDmgR;
        // 避免同时失去双臂后狙击机甲无枪口，Boss/突击机甲可双臂皆断，狙击机甲优先断左臂或低血量断右臂
        if (acc >= threshold || (enemy.hp < enemy.maxHp * 0.48 && (opts.staggerPower ?? 0) >= 0.9)) {
          const armNode = enemy.nodes[targetArm];
          this.particles.spawnFlyingLimb(armNode, hitNormal ? hitNormal.clone().negate() : new THREE.Vector3(0, 1, 0));
          armNode.visible = false;
          enemy.dismemberedCount++;
          enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.42);
          enemy.staggerMax = 0.42;
          dismembered = true;
          this.sound.playDismember();
        }
      }
    }

    const sparkCol = enemy.spec.isCrawler ? 0x269952 : isCrit ? 0xd42c22 : 0x1d7f84;
    this.particles.spawnImpactSparks(hitPoint, hitNormal, sparkCol, isCrit ? 18 : 10);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      const center = enemy.group.position.clone();
      center.y += enemy.spec.isFlying ? 0 : enemy.spec.height * 0.55;
      const expCol = enemy.spec.isCrawler ? 0x269952 : enemy.spec.isBoss ? 0xb81a2c : 0xd43620;
      this.particles.spawnExplosion(center, enemy.spec.explosionScale, expCol);
      const pan = this.sound.computePan(center, this._lastListenerPos, this._lastListenerYaw);
      this.sound.playExplosion(Boolean(enemy.spec.isBoss || enemy.spec.isCrawler), pan);
      this.sound.playKillConfirm();

      // 自爆虫被击杀(尤其弱点击爆)触发剧烈连锁酸液爆炸，炸伤周围其他敌军!
      let chainKills = 0;
      if (enemy.spec.isCrawler && !opts.isSplash) {
        const chainRes = this.applySplashDamage(center, 6.2, isCrit ? 145 : 85, enemy.id);
        chainKills = chainRes.filter((r) => r.killed).length;
      }

      const dropPos = enemy.group.position.clone();
      dropPos.y = Math.max(0, enemy.spec.isFlying ? 0 : dropPos.y);
      if (enemy.spec.isBoss) {
        this.spawnPickup("medkit", dropPos.clone().add(new THREE.Vector3(-1.1, 0, 0)));
        this.spawnPickup("ammo", dropPos.clone().add(new THREE.Vector3(1.1, 0, 0)));
      } else if (Math.random() < 0.42) {
        this.spawnPickup(Math.random() < 0.52 ? "medkit" : "ammo", dropPos);
      }

      if (enemy.spec.isBoss) this.modeRules?.trial?.onBossDefeated(enemy);
      this._disposeEnemy(enemy);
      const rawScore = (enemy.spec.score + (isCrit ? 50 : 0) + (dismembered ? 60 : 0)) * this.difficulty.scoreMult;
      const rawCredits = Math.round((enemy.spec.credits + (isCrit ? 15 : 0) + (dismembered ? 20 : 0)) * this.difficulty.creditMult);
      return {
        killed: true,
        isCrit,
        dismembered,
        chainKills,
        damage: dmg,
        score: Math.round(rawScore),
        credits: rawCredits,
        enemy,
      };
    }

    return {
      killed: false,
      isCrit,
      dismembered,
      chainKills: 0,
      damage: dmg,
      score: dismembered ? 60 : 0,
      credits: dismembered ? 20 : 0,
      enemy,
    };
  }

  spawnPickup(kind, pos) {
    const pool = this.pickupPools[kind];
    if (!pool) return;
    const mesh = pool.find((m) => !m.visible);
    if (!mesh) return;
    mesh.position.set(pos.x, pos.y + 0.15, pos.z);
    mesh.visible = true;
    this.pickups.push({ kind, mesh, baseY: pos.y + 0.25, life: 26.0, phase: Math.random() * 6.28 });
  }

  _collidesBox2D(x, z, r, y) {
    const lim = (this.colliders.arena_half || 36) - r - 0.5;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return true;
    for (const box of this.colliders.boxes || []) {
      if (box.tag === "perimeter") continue;
      if (y >= box.max[1] - 0.3 || y + 2.0 <= box.min[1]) continue;
      if (x + r > box.min[0] && x - r < box.max[0] && z + r > box.min[2] && z - r < box.max[2]) {
        return true;
      }
    }
    // 防止地面敌人从侧面穿进斜坡楔体内部
    for (const ramp of this.colliders.ramps || []) {
      if (x + r > ramp.x_min && x - r < ramp.x_max && z + r > ramp.z_min && z - r < ramp.z_max) {
        const t = THREE.MathUtils.clamp((x - ramp.x_low) / (ramp.x_high - ramp.x_low), 0, 1);
        if (t * ramp.height > y + 0.55) return true;
      }
    }
    return false;
  }

  _pointHitsWorldBox(p) {
    const lim = this.colliders.arena_half || 36;
    if (Math.abs(p.x) > lim || Math.abs(p.z) > lim || p.y < 0.05) return true;
    for (const box of this.colliders.boxes || []) {
      if (
        p.x >= box.min[0] && p.x <= box.max[0] &&
        p.y >= box.min[1] && p.y <= box.max[1] &&
        p.z >= box.min[2] && p.z <= box.max[2]
      ) {
        return true;
      }
    }
    for (const ramp of this.colliders.ramps || []) {
      if (p.x >= ramp.x_min && p.x <= ramp.x_max && p.z >= ramp.z_min && p.z <= ramp.z_max) {
        const t = THREE.MathUtils.clamp((p.x - ramp.x_low) / (ramp.x_high - ramp.x_low), 0, 1);
        if (p.y <= t * ramp.height) return true;
      }
    }
    return false;
  }

  /** 陌刀挥砍主动扫弹：将前方扇区内的敌方朱砂墨丸全部转化为己方翠金反弹弹丸！ */
  deflectNearbyProjectiles(playerEye, lookDir, range = 5.8, onDeflect = null) {
    let count = 0;
    for (const p of this.projectiles) {
      if (p.deflected) continue;
      const toProj = new THREE.Vector3().subVectors(p.mesh.position, playerEye);
      const dist = toProj.length();
      if (dist > range) continue;
      if (dist > 0.35 && toProj.normalize().dot(lookDir) < 0.15) continue;
      p.deflected = true;
      p.life = 3.2;
      p.damage = Math.max(185, p.damage * 8);
      p.mesh.material = this.projMatDeflected;
      p.mesh.scale.setScalar(1.45);
      p.vel.copy(lookDir).normalize().multiplyScalar(50);
      this.particles.spawnImpactSparks(p.mesh.position, lookDir, 0x269952, 14);
      count++;
      if (onDeflect) onDeflect(p);
    }
    if (count > 0) this.sound.playBladeDeflect();
    return count;
  }

  /** 判断两点间是否被竞技场掩体阻挡 (给狙击机甲红线与狙击判定用!) */
  hasLineOfSight(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const maxDist = dir.length();
    if (maxDist < 0.1) return true;
    dir.divideScalar(maxDist);
    const ray = this._ray.set(from, dir);
    const box = this._box;
    const hit = this._hitPt;
    for (const b of this.colliders.boxes || []) {
      if (b.tag === "perimeter") continue;
      box.min.set(b.min[0], b.min[1], b.min[2]);
      box.max.set(b.max[0], b.max[1], b.max[2]);
      if (ray.intersectBox(box, hit)) {
        if (from.distanceTo(hit) < maxDist - 0.4) return false;
      }
    }
    return true;
  }

  _fireEnemyProjectile(enemy, targetAimPos, targetCenser = false) {
    const spec = enemy.spec;
    const origin = enemy.group.position.clone();
    origin.y += spec.isFlying ? -0.1 : spec.height * 0.68;

    const toTarget = new THREE.Vector3().subVectors(targetAimPos, origin);
    const dist = toTarget.length();
    toTarget.normalize();

    const spread = spec.isBoss ? 0.032 : 0.045;
    toTarget.x += (Math.random() - 0.5) * spread;
    toTarget.y += (Math.random() - 0.5) * spread * 0.6;
    toTarget.z += (Math.random() - 0.5) * spread;
    toTarget.normalize();

    const mat = spec.isDragon ? this.projMatFrost : spec.isZhuque
      ? this.projMatSolar
      : spec.isXuanwu
        ? this.projMatFrost
        : spec.isBoss
          ? this.projMatBoss
          : spec.id === "mech"
            ? this.projMatOrange
            : this.projMatRed;
    // 玄武发射寒冥扇弹，朱雀发射炽金离火三叉/五叉凤羽弹，饕餮双肩齐射
    const dmg = Math.round(spec.damage * this.difficulty.enemyDmgMult);
    if (spec.isXuanwu || spec.isZhuque || spec.isDragon) {
      const fanAngles =
        (enemy.bossPhase || 1) >= 3
          ? spec.isZhuque
            ? [-0.30, -0.15, 0, 0.15, 0.30]
            : [-0.26, -0.13, 0, 0.13, 0.26]
          : spec.isZhuque
            ? [-0.18, 0, 0.18]
            : [-0.16, 0, 0.16];
      const up = new THREE.Vector3(0, 1, 0);
      for (const yawOff of fanAngles) {
        const mesh = this.projPool.find((m) => !m.visible);
        if (!mesh) break;
        const shotDir = toTarget.clone().applyAxisAngle(up, yawOff).normalize();
        mesh.material = mat;
        mesh.scale.setScalar(spec.isZhuque ? 1.52 : 1.45);
        mesh.position.copy(origin);
        mesh.visible = true;
        this.projectiles.push({
          mesh,
          vel: shotDir.multiplyScalar(spec.projectileSpeed),
          damage: dmg,
          life: 3.6,
          sourcePos: origin.clone(),
          targetCenser,
        });
      }
      this.sound.playEnemyShot(dist, this.sound.computePan(origin, this._lastListenerPos, this._lastListenerYaw));
      return;
    }

    const bolts = spec.isBoss && enemy.dismemberedCount < 1 ? [-0.95, 0.95] : [0];
    const side = new THREE.Vector3(-toTarget.z, 0, toTarget.x).normalize();

    for (const off of bolts) {
      const mesh = this.projPool.find((m) => !m.visible);
      if (!mesh) break;
      const start = origin.clone().addScaledVector(side, off);
      mesh.material = mat;
      mesh.scale.setScalar(spec.isBoss ? 1.55 : 1.0);
      mesh.position.copy(start);
      mesh.visible = true;
      this.projectiles.push({
        mesh,
        vel: toTarget.clone().multiplyScalar(spec.projectileSpeed),
        damage: dmg,
        life: 3.5,
        sourcePos: origin.clone(),
        targetCenser,
      });
    }
    this.sound.playEnemyShot(dist, this.sound.computePan(origin, this._lastListenerPos, this._lastListenerYaw));
  }

  /** 首领三阶段状态机推进：全面覆盖饕餮（震地波）、玄武（寒渊迟缓冰波）与朱雀（凤鸣焦土焚阵火圈 + 焚天火浪！） */
  _updateBossMechanics(e, dt, player, callbacks) {
    const { onPlayerHit, onBossPhase } = callbacks;
    const hpRatio = e.hp / Math.max(1, e.maxHp);
    const pos = e.group.position;
    const isXw = Boolean(e.spec.isXuanwu);
    const isZq = Boolean(e.spec.isZhuque);

    // 1. 阶段切换检测（66% -> 二阶，33% -> 三阶）
    if (e.bossPhase === 1 && hpRatio <= 0.66) {
      e.bossPhase = 2;
      e.bossSummonTimer = 13.5;
      e.bossFireZoneTimer = 2.4;
      if (isZq) {
        this.sound.playPhoenixCry(this.sound.computePan(pos, player.pos, player.yaw));
      } else {
        this.sound.playBossPhaseShift();
      }
      this.particles.spawnBossShockwave(pos, 10);
      const minion = isXw ? "crawler" : "drone";
      for (let k = 0; k < 2; k++) {
        if (this.enemies.length < 13) this.spawnEnemy(minion, player.pos);
      }
      if (onBossPhase) {
        onBossPhase(
          2,
          isZq ? "朱雀二阶 · 凤鸣召鸢 · 焦土焚阵" : isXw ? "玄武二阶 · 腾蛇蛊潮阵" : "饕餮二阶 · 墨鸢千翼召阵",
          isZq
            ? "凤鸣召鸢并降下双联焦土火圈！弱点切换至【双侧离火凤炉炮】，按 E 瞬步躲火！"
            : isXw
              ? "赤蛊蛛鼎潮涌！弱点已切换至【双肩盘踞腾蛇玄冰炮】"
              : "木鸢援军已现！弱点已切换至【双肩青铜龙头重炮】"
        );
      }
    } else if (e.bossPhase === 2 && hpRatio <= 0.33) {
      e.bossPhase = 3;
      e.bossSlamCooldown = 2.4;
      e.bossSlamCharge = 0;
      e.bossFireZoneTimer = 1.8;
      if (e.nodes.shieldRing) e.nodes.shieldRing.visible = false;
      if (isZq) {
        this.sound.playPhoenixCry(this.sound.computePan(pos, player.pos, player.yaw));
      } else {
        this.sound.playBossPhaseShift();
      }
      this.particles.spawnBossShockwave(pos, 13.5);
      if (onBossPhase) {
        onBossPhase(
          3,
          isZq ? "朱雀三阶 · 焚天浴火 · 涅槃狂暴" : isXw ? "玄武三阶 · 玄海怒涛冰渊" : "饕餮三阶 · 狂暴震地墨渊",
          isZq
            ? "赤羽炎盾已碎！五叉离火 + 焚天火浪 + 焦土焚阵，直击搏动【南明太阳心】！"
            : isXw
              ? "玄水卦盘已碎！五连冰弹 + 寒渊迟缓波，按 E 瞬步破冰直击【镇海冰心】！"
              : "八卦盾阵已碎！跃起或瞬步躲避地面冲击波，直击暴露【饕餮火心】！"
        );
      }
    }

    // 1B. 朱雀焚天明王专属机制：周期在玩家脚下施放带预警的「焦土墨火阵」（一阶单圈，二/三阶双圈！）
    if (isZq && player.alive) {
      e.bossFireZoneTimer = (e.bossFireZoneTimer ?? 5.5) - dt;
      if (e.bossFireZoneTimer <= 0) {
        const count = e.bossPhase >= 2 ? 2 : 1;
        const lim = (this.colliders.arena_half || 36) - 4.5;
        for (let fi = 0; fi < count; fi++) {
          const offsetX = fi === 0 ? 0 : (Math.random() - 0.5) * 9.0;
          const offsetZ = fi === 0 ? 0 : (Math.random() - 0.5) * 9.0;
          const fzPos = new THREE.Vector3(
            THREE.MathUtils.clamp(player.pos.x + offsetX, -lim, lim),
            player.pos.y,
            THREE.MathUtils.clamp(player.pos.z + offsetZ, -lim, lim)
          );
          const fzRadius = e.bossPhase === 3 ? 4.8 : 4.1;
          this.particles.spawnFireZone(
            fzPos,
            fzRadius,
            1.05,
            4.6,
            Math.round(22 * this.difficulty.enemyDmgMult),
            (zone) => {
              this.sound.playFireZoneIgnite(this.sound.computePan(zone.pos, player.pos, player.yaw));
            }
          );
          callbacks.onFireZoneSpawn?.(fzPos, fzRadius, 1.05, 4.6);
        }
        callbacks.onAudioCue?.("zhuque_firezone", "危急：朱雀焦土墨火阵预警！按 E 瞬步撤离火圈", player.pos, true);
        e.bossFireZoneTimer = e.bossPhase === 3 ? 5.2 : e.bossPhase === 2 ? 6.2 : 7.8;
      }
    }

    // 2. 二阶周期增援（饕餮/朱雀召木鸢，玄武召青铜赤蛊蛛鼎）
    if (e.bossPhase === 2) {
      if (e.nodes.shieldRing) {
        e.nodes.shieldRing.rotation.y += dt * 2.2;
        e.nodes.shieldRing.rotation.x = Math.sin(e.animPhase * 0.7) * 0.28;
      }
      e.bossSummonTimer -= dt;
      if (e.bossSummonTimer <= 0) {
        const minion = isXw ? "crawler" : "drone";
        const activeMinions = this.enemies.filter((x) => x.alive && x.typeId === minion).length;
        if (activeMinions < 3 && this.enemies.length < 12) {
          this.spawnEnemy(minion, player.pos);
          this.particles.spawnFlashLight(
            pos.clone().add(new THREE.Vector3(0, 3.2, 0)),
            isZq ? 0xf46a18 : isXw ? 0x1ea8b8 : 0xe2b24e,
            14,
            0.3
          );
        }
        e.bossSummonTimer = 14.0;
      }
    }

    // 3. 三阶终极震波（饕餮：砸地墨渊波；玄武：寒渊迟缓冰波；朱雀：焚天凤翼火浪 + 焦土焚阵！）
    if (e.bossPhase === 3) {
      if (e.nodes.weakpoint) {
        const pulse = 1.18 + Math.sin(e.animPhase * 4.0) * 0.16;
        e.nodes.weakpoint.scale.setScalar(pulse);
      }
      if (e.bossSlamCharge > 0) {
        e.bossSlamCharge -= dt;
        const chargePct = 1 - Math.max(0, e.bossSlamCharge) / 0.85;
        if (e.nodes.torso) {
          e.nodes.torso.rotation.x = -0.34 * Math.sin(chargePct * Math.PI);
        }
        if (!e.bossSlamWarnSent) {
          e.bossSlamWarnSent = true;
          this.particles.spawnGroundWarningRing(pos, 3.8, isZq ? 0xf46a18 : isXw ? 0x1ea8b8 : 0xd93022);
          callbacks.onAudioCue?.(
            "boss_slam",
            isZq
              ? "危急：朱雀焚天凤翼火浪将至！起跳或按 E 瞬步躲避"
              : isXw
                ? "危急：玄武寒渊冰波将至！按 E 瞬步躲避"
                : "危急：饕餮砸地冲击波将至！起跳躲避",
            pos,
            true
          );
        }
        if (e.bossSlamCharge <= 0) {
          e.bossSlamWarnSent = false;
          e.bossSlamCooldown = isZq ? 4.5 : isXw ? 4.8 : 5.2;
          if (isZq) {
            this.sound.playPhoenixCry(this.sound.computePan(pos, player.pos, player.yaw));
            this.sound.playFireZoneIgnite(this.sound.computePan(pos, player.pos, player.yaw));
          } else {
            this.sound.playBossSlam(this.sound.computePan(pos, player.pos, player.yaw));
          }
          this.particles.spawnBossShockwave(pos, isZq ? 15.0 : isXw ? 14.2 : 13.5);
          player.addShake(0.22, 0.36);

          const horizDist = Math.hypot(player.pos.x - pos.x, player.pos.z - pos.z);
          const maxR = isZq ? 15.0 : isXw ? 14.2 : 13.5;
          if (horizDist <= maxR && player.pos.y < pos.y + 1.05 && player.alive && onPlayerHit) {
            const falloff = Math.max(0.45, 1.0 - horizDist / (maxR + 0.5));
            if (isXw) player.applyChill(2.2);
            onPlayerHit(Math.round((isZq ? 29 : isXw ? 26 : 32) * this.difficulty.enemyDmgMult * falloff), pos.clone());
          }
        }
      } else {
        e.bossSlamCooldown -= dt;
        if (e.bossSlamCooldown <= 0 && player.alive) {
          e.bossSlamCharge = 0.85;
          e.bossSlamWarnSent = false;
        }
      }
    }
  }

  update(dt, player, weapons, callbacks) {
    const { onPlayerHit, onPickup, onWaveBanner, onWaveClear } = callbacks;
    const playerPos = player.pos;
    const playerEye = player.getEyePosition();
    this._lastListenerPos = playerPos;
    this._lastListenerYaw = player.yaw;
    const modeType = this.modeRules?.type || "endless";
    const censerPos = this.modeRules?.censerPos || null;
    const onCenserHit = this.modeRules?.onCenserHit || null;

    this.particles.clearSniperLasers();
    let laserSlot = 0;

    // 联机 PvP 模式不刷新 AI 敌军
    if (modeType === "pvp") return;

    // 联机合作客机模式：跳过本地 AI 寻路与刷怪，仅平滑插值房主权威快照与受击闪烁
    if (this.remoteSynced) {
      const smooth = Math.min(1, dt * 14);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.syncTargetPos) e.group.position.lerp(e.syncTargetPos, smooth);
        if (typeof e.syncTargetYaw === "number") {
          let dy = e.syncTargetYaw - e.group.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          e.group.rotation.y += dy * smooth;
        }
        if (e.nodes.rotorL) e.nodes.rotorL.rotation.y += dt * 26;
        if (e.nodes.rotorR) e.nodes.rotorR.rotation.y -= dt * 26;
        if (e.nodes.shieldRing && e.nodes.shieldRing.visible) e.nodes.shieldRing.rotation.y += dt * 1.45;
        if (e.nodes.wingL && e.nodes.wingR) {
          const flap = Math.sin(performance.now() * 0.0042) * 0.32;
          e.nodes.wingL.rotation.y = flap;
          e.nodes.wingR.rotation.y = -flap;
        }
        if (e.nodes.sunHalo) e.nodes.sunHalo.rotation.z += dt * 0.65;
        if (e.hitFlash > 0) {
          e.hitFlash -= dt;
          if (!e.isFlashing) {
            e.isFlashing = true;
            for (const item of e.mats) {
              if (item.origEmissive) {
                item.mat.emissive.setHex(0xf4e8d2);
                item.mat.emissiveIntensity = e.dragon ? .28 : 1.45;
              }
            }
          }
        } else if (e.isFlashing) {
          e.isFlashing = false;
          for (const item of e.mats) {
            if (item.origEmissive) {
              item.mat.emissive.copy(item.origEmissive);
              item.mat.emissiveIntensity = item.origIntensity;
            }
          }
        }
      }
      return;
    }

    // 1. 波次刷新与清波检测（支持无尽/守护香炉波次，以及限时破阵/狙击试炼持续补怪！）
    const aliveCount = this.enemies.reduce((acc, e) => acc + (e.alive ? 1 : 0), 0);
    if (this.pendingSpawns.length > 0) {
      this.spawnTimer -= dt;
      const cap = modeType === "blitz" ? 8 : modeType === "sniper" ? 7 : modeType === "practice" ? 6 : 11;
      if (this.spawnTimer <= 0 && aliveCount < cap) {
        const nextType = this.pendingSpawns.shift();
        this.spawnEnemy(nextType, playerPos);
        this.spawnTimer = nextType === "boss" ? 2.0 : modeType === "blitz" ? 0.85 : 1.2;
      }
    } else if (modeType === "blitz" || modeType === "sniper" || modeType === "practice") {
      // 限时破阵、狙击试炼与演武靶场无需弹商店，场上敌数不足时立即无缝续补目标
      if (this.wave === 0) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) this.startNextWave(onWaveBanner);
      } else if (aliveCount < (modeType === "practice" ? 3 : 4)) {
        this.startNextWave(null);
      }
    } else if (modeType!=="trial" && aliveCount === 0) {
      if (this.wave === 0) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) {
          this.startNextWave(onWaveBanner);
        }
      } else if (this.waveActive && !this.waveClearPending) {
        this.waveClearPending = true;
        this.waveCooldown = 1.6;
      } else if (this.waveClearPending) {
        this.waveCooldown -= dt;
        if (this.waveCooldown <= 0) {
          this.waveActive = false;
          this.waveClearPending = false;
          if (onWaveClear) onWaveClear(this.wave);
          else this.startNextWave(onWaveBanner);
        }
      }
    }

    // 2. 更新每个敌人的移动、硬直、骨骼动画与攻击 AI
    const lim = (this.colliders.arena_half || 36) - 2.5;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      // 受击暖宣纸高光闪烁 (柔和不过曝)
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        if (!e.isFlashing) {
          e.isFlashing = true;
          for (const item of e.mats) {
            if (item.origEmissive) {
              item.mat.emissive.setHex(0xf4e8d2);
              item.mat.emissiveIntensity = e.dragon ? .28 : 1.45;
            }
          }
        }
        if (e.hitFlash <= 0 && e.isFlashing) {
          e.isFlashing = false;
          for (const item of e.mats) {
            if (item.origEmissive) {
              item.mat.emissive.copy(item.origEmissive);
              item.mat.emissiveIntensity = item.origIntensity;
            }
          }
        }
      }

      // 受击硬直计时
      const inStagger = e.staggerTimer > 0;
      if (inStagger) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
      }

      if (e.dragon) {
        updateDragon(e,dt,player,this,callbacks);
        continue;
      }

      // 饕餮镇世巨像三阶段机制实时驱动
      if (e.spec.isBoss) {
        this._updateBossMechanics(e, dt, player, callbacks);
      }

      // 守护香炉模式优先袭击香炉；联机合作模式自动锁定场上最近的存活玩家（房主或同袍）！
      const attackingCenser = Boolean(e.targetCenser && censerPos && this.modeRules?.censerAlive);
      let focusPos = playerPos;
      let focusAim = playerEye;
      if (attackingCenser) {
        focusPos = censerPos;
        focusAim = new THREE.Vector3(censerPos.x, censerPos.y + 1.35, censerPos.z);
      } else if (callbacks.coopTargets && callbacks.coopTargets.length > 0) {
        let bestD2 = player.alive
          ? (playerPos.x - e.group.position.x) ** 2 + (playerPos.z - e.group.position.z) ** 2
          : Infinity;
        for (const ally of callbacks.coopTargets) {
          const ad2 = (ally.pos.x - e.group.position.x) ** 2 + (ally.pos.z - e.group.position.z) ** 2;
          if (ad2 < bestD2) {
            bestD2 = ad2;
            focusPos = ally.pos;
            focusAim = new THREE.Vector3(ally.pos.x, ally.pos.y + 1.55, ally.pos.z);
          }
        }
      }

      const toTarget = new THREE.Vector3(focusPos.x - e.group.position.x, 0, focusPos.z - e.group.position.z);
      const dist = toTarget.length();
      const dir = dist > 0.01 ? toTarget.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);
      const right = new THREE.Vector3(-dir.z, 0, dir.x);

      // 朝向玩家
      const targetYaw = Math.atan2(dir.x, dir.z);
      let diff = targetYaw - e.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      e.group.rotation.y += diff * Math.min(1, dt * (e.spec.isCrawler ? 10 : 6.0));

      // 战术横移
      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeDir *= -1;
        e.strafeTimer = 1.5 + Math.random() * 2.2;
      }

      const move = new THREE.Vector3();
      if (!inStagger && !e.sniperLocking) {
        if (e.spec.isCrawler) {
          // 自爆虫蛇形高频冲锋贴脸!
          move.addScaledVector(dir, 1.0);
          move.addScaledVector(right, Math.sin(e.animPhase * 0.45) * 0.42);
        } else if (dist > e.spec.preferredDist + 2.5) {
          move.addScaledVector(dir, 1.0);
          move.addScaledVector(right, e.strafeDir * 0.45);
        } else if (dist < e.spec.preferredDist - 4.5) {
          move.addScaledVector(dir, -0.6);
          move.addScaledVector(right, e.strafeDir * 0.9);
        } else {
          move.addScaledVector(right, e.strafeDir * 0.85);
        }
      }

      // 敌我分离
      for (const other of this.enemies) {
        if (other === e || !other.alive) continue;
        const dx = e.group.position.x - other.group.position.x;
        const dz = e.group.position.z - other.group.position.z;
        const d2 = dx * dx + dz * dz;
        const minSep = e.spec.radius + other.spec.radius + 1.1;
        if (d2 > 0.001 && d2 < minSep * minSep) {
          const d = Math.sqrt(d2);
          move.x += (dx / d) * 1.4;
          move.z += (dz / d) * 1.4;
        }
      }

      let movedSpeed = 0;
      const bossEnrageMult = e.spec.isBoss && e.bossPhase === 3 ? 1.38 : 1.0;
      const moveSpeed = e.spec.speed * this.difficulty.enemySpeedMult * bossEnrageMult * (e.crawlerFuse > 0 ? 1.22 : 1.0);
      if (move.lengthSq() > 0.001) {
        move.normalize().multiplyScalar(moveSpeed * dt);
        const nx = e.group.position.x + move.x;
        const nz = e.group.position.z + move.z;
        if (e.spec.isFlying) {
          e.group.position.x = THREE.MathUtils.clamp(nx, -lim, lim);
          e.group.position.z = THREE.MathUtils.clamp(nz, -lim, lim);
          movedSpeed = 1;
        } else {
          if (!this._collidesBox2D(nx, e.group.position.z, e.spec.radius, e.group.position.y)) {
            e.group.position.x = nx;
            movedSpeed = 1;
          } else {
            e.strafeDir *= -1;
          }
          if (!this._collidesBox2D(e.group.position.x, nz, e.spec.radius, e.group.position.y)) {
            e.group.position.z = nz;
            movedSpeed = 1;
          } else {
            e.strafeDir *= -1;
          }
        }
      }

      // 分层骨骼动画 (含受击后仰硬直、双膝关节 ShinL/ShinR 弯曲、6 足爬虫步态!)
      e.animPhase += dt * (e.spec.isCrawler ? 16.0 : e.spec.isFlying ? 3.2 : movedSpeed > 0 ? (e.spec.isBoss ? 4.2 : 6.8) : 1.5);
      const stagRatio = inStagger ? Math.sin((e.staggerTimer / (e.staggerMax || 0.25)) * Math.PI) : 0;

      if (e.spec.isFlying) {
        e.group.position.y = THREE.MathUtils.lerp(
          e.group.position.y,
          Math.max(2.6, playerPos.y + 2.4) + Math.sin(e.animPhase) * 0.45,
          Math.min(1, dt * 3.0)
        );
        e.group.rotation.x = -stagRatio * 0.35;
        if (e.nodes.rotorL) e.nodes.rotorL.rotation.y += dt * 26;
        if (e.nodes.rotorR) e.nodes.rotorR.rotation.y -= dt * 26;
      } else if (e.spec.isCrawler) {
        // 6 条节肢腿交替高频划动 + 引爆倒计时膨胀脉动!
        e.nodes.crawlerLegs.forEach((leg, idx) => {
          const sign = idx % 2 === 0 ? 1 : -1;
          leg.rotation.z = Math.sin(e.animPhase + idx * 1.1) * 0.42 * sign;
          leg.rotation.y = Math.cos(e.animPhase + idx * 1.1) * 0.25;
        });
        if (e.nodes.weakpoint && e.crawlerFuse > 0) {
          const pulse = 1.0 + Math.sin(e.crawlerFuse * 26) * 0.24;
          e.nodes.weakpoint.scale.setScalar(pulse);
        }
      } else if (e.spec.isZhuque) {
        // 朱雀焚天明王凌空振翅：双翼优雅扇动 + 背后 16 瓣太阳日轮缓旋 + 浮空起伏 + 凤爪微敛
        const flap = Math.sin(e.animPhase * 0.95) * (e.bossPhase === 3 ? 0.42 : 0.30);
        if (e.nodes.wingL) {
          e.nodes.wingL.rotation.y = flap;
          e.nodes.wingL.rotation.z = flap * 0.35;
        }
        if (e.nodes.wingR) {
          e.nodes.wingR.rotation.y = -flap;
          e.nodes.wingR.rotation.z = -flap * 0.35;
        }
        if (e.nodes.sunHalo) e.nodes.sunHalo.rotation.z += dt * (e.bossPhase === 3 ? 1.4 : 0.72);
        if (e.nodes.torso) {
          e.nodes.torso.position.y = 1.55 + Math.sin(e.animPhase * 0.95 - 0.5) * 0.28;
          e.nodes.torso.rotation.x = -stagRatio * 0.28;
        }
        if (e.nodes.legL) e.nodes.legL.rotation.x = 0.14 + Math.sin(e.animPhase * 0.95) * 0.12;
        if (e.nodes.legR) e.nodes.legR.rotation.x = 0.14 - Math.sin(e.animPhase * 0.95) * 0.12;
        if (e.nodes.shieldRing) e.nodes.shieldRing.rotation.y += dt * 1.65;
      } else {
        const stride = movedSpeed > 0 ? Math.sin(e.animPhase) * (e.spec.isBoss ? 0.34 : 0.50) : 0;
        if (e.nodes.legL) e.nodes.legL.rotation.x = stride;
        if (e.nodes.legR) e.nodes.legR.rotation.x = -stride;
        if (e.nodes.shinL) e.nodes.shinL.rotation.x = Math.max(0, -stride * 0.85);
        if (e.nodes.shinR) e.nodes.shinR.rotation.x = Math.max(0, stride * 0.85);
        if (e.nodes.torso) {
          e.nodes.torso.rotation.x = -stagRatio * 0.36;
          e.nodes.torso.rotation.z = stride * 0.08 + stagRatio * 0.18 * e.staggerDir;
        }
        if (e.nodes.shieldRing) e.nodes.shieldRing.rotation.y += dt * 1.45;
      }

      // 3. 差异化攻击行为
      if (e.spec.isCrawler) {
        // 距离目标（玩家或守护香炉）< 4.5m 启动 0.72s 自爆倒计时，进入 2.4m 直接引爆!
        if (dist < 4.5 && (attackingCenser || player.alive)) {
          e.crawlerFuse += dt;
          e.crawlerBeepTimer -= dt;
          if (e.crawlerBeepTimer <= 0) {
            this.sound.playCrawlerBeep(Math.min(1, e.crawlerFuse / 0.72), this.sound.computePan(e.group.position, playerPos, player.yaw));
            callbacks.onAudioCue?.("crawler_fuse", "危急：青铜赤蛊蛛鼎贴身引爆！", e.group.position, true);
            e.crawlerBeepTimer = Math.max(0.08, 0.26 - e.crawlerFuse * 0.24);
          }
          if (e.crawlerFuse >= 0.72 || dist < 2.2) {
            // 自爆!
            e.alive = false;
            const blastPos = e.group.position.clone().add(new THREE.Vector3(0, 0.6, 0));
            this.particles.spawnExplosion(blastPos, 1.85, 0x269952);
            this.sound.playExplosion(true, this.sound.computePan(blastPos, playerPos, player.yaw));
            this._disposeEnemy(e);
            if (attackingCenser && onCenserHit) {
              onCenserHit(Math.round(e.spec.damage * 1.45));
            }
            const pDist = Math.hypot(playerPos.x - blastPos.x, playerPos.z - blastPos.z);
            if (pDist < e.spec.splashRadius && onPlayerHit) {
              const falloff = Math.max(0.35, 1.0 - pDist / e.spec.splashRadius);
              onPlayerHit(Math.round(e.spec.damage * this.difficulty.enemyDmgMult * falloff), blastPos);
            }
            continue;
          }
        }
      } else if (e.spec.isSniper) {
        // 狙击机甲：激光瞄准蓄力预警 -> 高速光束狙击!
        const origin = new THREE.Vector3();
        if (e.nodes.laserOrigin) e.nodes.laserOrigin.getWorldPosition(origin);
        else origin.copy(e.group.position).add(new THREE.Vector3(0, 2.2, 0));

        const targetPt = playerEye.clone().add(new THREE.Vector3(0, -0.18, 0));
        const pDist = Math.hypot(playerPos.x - e.group.position.x, playerPos.z - e.group.position.z);
        const hasLOS = pDist < 56 && this.hasLineOfSight(origin, targetPt);

        if (e.sniperLocking) {
          if (!hasLOS || !player.alive) {
            e.sniperLocking = false;
            e.sniperCharge = 0;
          } else {
            e.sniperCharge += dt;
            const ratio = Math.min(1, e.sniperCharge / e.spec.chargeTime);
            this.particles.drawSniperLaser(laserSlot++, origin, targetPt, ratio);
            if (e.sniperCharge >= e.spec.chargeTime) {
              // 发射高能红色狙击光束!
              this.particles.spawnRailgunBeam(origin, targetPt, 0xd42c22, 0x161b22);
              this.sound.playSniperShot(pDist, this.sound.computePan(origin, playerPos, player.yaw));
              if (onPlayerHit) {
                onPlayerHit(Math.round(e.spec.damage * this.difficulty.enemyDmgMult), origin);
              }
              e.sniperLocking = false;
              e.sniperCharge = 0;
              e.fireCooldown = e.spec.fireRate * this.difficulty.fireRateMult;
            }
          }
        } else {
          e.fireCooldown -= dt;
          if (e.fireCooldown <= 0 && hasLOS && player.alive && !inStagger) {
            e.sniperLocking = true;
            e.sniperCharge = 0;
            callbacks.onAudioCue?.("sniper_lock", "警讯：青瓷灵鹤弩傀蓄力瞄准！", origin, true);
          }
        }
      } else {
        // 墨家机关木鸢 / 镇岳机关甲士 / 饕餮镇世巨像：常规弹道攻击 (第 1 波射速 ×0.7，构件崩落降速，首领三阶提速)
        e.fireCooldown -= dt;
        const armPenalty = 1.0 + e.dismemberedCount * 0.35;
        const wave1RateMult = this.wave === 1 ? (1.0 / 0.7) : 1.0;
        const bossPhaseRate = e.spec.isBoss && e.bossPhase === 3 ? 0.74 : 1.0;
        if (e.fireCooldown <= 0 && dist < 46 && (attackingCenser || player.alive) && !inStagger && !e.bossSlamCharge) {
          this._fireEnemyProjectile(e, focusAim, attackingCenser);
          callbacks.onAudioCue?.(`shot_${e.typeId}`, `${e.spec.name}开火`, e.group.position, false);
          e.fireCooldown =
            e.spec.fireRate *
            this.difficulty.fireRateMult *
            wave1RateMult *
            bossPhaseRate *
            armPenalty *
            (0.85 + Math.random() * 0.32);
        }
      }
    }

    // 4. 更新敌方朱砂墨丸 + 周期淡墨尾迹（含陌刀格挡/挥砍弹反 & 反弹弹丸击杀敌军！）
    const lookDir = player.getLookDirection();
    const deflectActive = Boolean(weapons?.isMeleeDeflectActive?.());
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const prev = p.mesh.position.clone();
      p.mesh.position.addScaledVector(p.vel, dt);
      p.trailTimer = (p.trailTimer || 0) - dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.045;
        this.particles.spawnTracer(prev, p.mesh.position, p.deflected ? 0x22b898 : 0x181e26, p.deflected ? 0.046 : 0.032, 0.16, false, p.deflected ? 0.85 : 0.42);
      }

      // 4A. 已弹反的翠金飞弹：反杀敌方机关神兽！
      if (p.deflected) {
        let hitEnemy = false;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const cy = e.group.position.y + (e.spec.isFlying ? 0 : e.spec.height * 0.55);
          const d = Math.hypot(p.mesh.position.x - e.group.position.x, p.mesh.position.y - cy, p.mesh.position.z - e.group.position.z);
          if (d < e.spec.radius + 0.72) {
            const res = this.damageEnemy(e, p.damage, true, 1.5, p.mesh.position.clone(), p.vel.clone().normalize().negate(), {
              staggerPower: 1.5,
            });
            this.particles.spawnExplosion(p.mesh.position.clone(), 0.95, 0x269952);
            if (callbacks.onDeflectedHit) callbacks.onDeflectedHit(res, p.mesh.position.clone());
            p.mesh.visible = false;
            this.projectiles.splice(i, 1);
            hitEnemy = true;
            break;
          }
        }
        if (hitEnemy) continue;
      } else {
        // 4B. 陌刀格挡/挥砍自动弹反迎面飞来的敌军墨丸！
        if (deflectActive) {
          const toP = new THREE.Vector3().subVectors(p.mesh.position, playerEye);
          const distP = toP.length();
          if (distP < 4.6 && (distP < 0.7 || toP.normalize().dot(lookDir) > 0.22)) {
            p.deflected = true;
            p.life = 3.2;
            p.damage = Math.max(185, p.damage * 8);
            p.mesh.material = this.projMatDeflected;
            p.mesh.scale.setScalar(1.45);
            p.vel.copy(lookDir).normalize().multiplyScalar(50);
            this.sound.playBladeDeflect();
            this.particles.spawnImpactSparks(p.mesh.position, lookDir, 0x269952, 14);
            if (callbacks.onProjectileDeflected) callbacks.onProjectileDeflected(p);
            continue;
          }
        }

        if (censerPos && this.modeRules?.censerAlive && onCenserHit) {
          const cdx = p.mesh.position.x - censerPos.x;
          const cdz = p.mesh.position.z - censerPos.z;
          const cdy = p.mesh.position.y - (censerPos.y + 1.2);
          if (cdx * cdx + cdz * cdz < 1.35 * 1.35 && Math.abs(cdy) < 1.4) {
            this.particles.spawnImpactSparks(p.mesh.position, new THREE.Vector3(0, 1, 0), 0xe2b24e, 8);
            p.mesh.visible = false;
            this.projectiles.splice(i, 1);
            onCenserHit(p.damage);
            continue;
          }
        }

        // 合作模式检测敌方飞弹命中远程同袍并实时转发伤害
        if (callbacks.coopTargets && callbacks.onCoopAllyHit) {
          let hitAlly = false;
          for (const ally of callbacks.coopTargets) {
            const adx = p.mesh.position.x - ally.pos.x;
            const adz = p.mesh.position.z - ally.pos.z;
            const ady = p.mesh.position.y - (ally.pos.y + 1.0);
            if (adx * adx + adz * adz < 0.62 * 0.62 && Math.abs(ady) < 1.08) {
              p.mesh.visible = false;
              this.projectiles.splice(i, 1);
              callbacks.onCoopAllyHit(ally.id, p.damage, p.sourcePos);
              hitAlly = true;
              break;
            }
          }
          if (hitAlly) continue;
        }

        const dx = p.mesh.position.x - playerPos.x;
        const dz = p.mesh.position.z - playerPos.z;
        const dy = p.mesh.position.y - (playerPos.y + 1.0);
        if (dx * dx + dz * dz < 0.58 * 0.58 && Math.abs(dy) < 1.05) {
          p.mesh.visible = false;
          this.projectiles.splice(i, 1);
          if (onPlayerHit) onPlayerHit(p.damage, p.sourcePos);
          continue;
        }
      }

      if (p.life <= 0 || this._pointHitsWorldBox(p.mesh.position)) {
        if (p.life > 0) {
          this.particles.spawnImpactSparks(p.mesh.position, new THREE.Vector3(0, 1, 0), p.deflected ? 0x269952 : 0xd42c22, 6);
        }
        p.mesh.visible = false;
        this.projectiles.splice(i, 1);
      }
    }

    // 4C. 朱雀焦土墨火阵区域持续灼伤检测（站在已燃起的火圈内每 0.45s 灼伤一次，瞬步无敌帧可免疫穿过，同步支持联机合作队友！）
    if (this.particles.fireZones?.length > 0) {
      if (player.alive && onPlayerHit) {
        let inFireDps = 0;
        let fireSrc = null;
        for (const fz of this.particles.fireZones) {
          if (!fz.ignited) continue;
          const fdist = Math.hypot(playerPos.x - fz.pos.x, playerPos.z - fz.pos.z);
          if (fdist <= fz.radius && Math.abs(playerPos.y - fz.pos.y) < 1.35) {
            if (fz.dps > inFireDps) {
              inFireDps = fz.dps;
              fireSrc = fz.pos;
            }
          }
        }
        if (inFireDps > 0) {
          this._fireZoneBurnAccum = (this._fireZoneBurnAccum || 0) + dt;
          if (this._fireZoneBurnAccum >= 0.45) {
            this._fireZoneBurnAccum = 0;
            onPlayerHit(Math.max(4, Math.round(inFireDps * 0.45)), fireSrc.clone());
          }
        } else {
          this._fireZoneBurnAccum = 0;
        }
      }

      if (callbacks.coopTargets?.length > 0 && callbacks.onCoopAllyHit) {
        this._coopFireZoneBurnAccum = (this._coopFireZoneBurnAccum || 0) + dt;
        if (this._coopFireZoneBurnAccum >= 0.45) {
          this._coopFireZoneBurnAccum = 0;
          for (const ally of callbacks.coopTargets) {
            let bestDps = 0;
            let bestSrc = null;
            for (const fz of this.particles.fireZones) {
              if (!fz.ignited) continue;
              const fd = Math.hypot(ally.pos.x - fz.pos.x, ally.pos.z - fz.pos.z);
              if (fd <= fz.radius && Math.abs(ally.pos.y - fz.pos.y) < 1.35 && fz.dps > bestDps) {
                bestDps = fz.dps;
                bestSrc = fz.pos;
              }
            }
            if (bestDps > 0) {
              callbacks.onCoopAllyHit(ally.id, Math.max(4, Math.round(bestDps * 0.45)), bestSrc);
            }
          }
        }
      }
    }

    // 5. 更新补给道具拾取
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.phase += dt * 2.8;
      pk.mesh.rotation.y += dt * 1.8;
      pk.mesh.position.y = pk.baseY + Math.sin(pk.phase) * 0.14;

      const distSq = (pk.mesh.position.x - playerPos.x) ** 2 + (pk.mesh.position.z - playerPos.z) ** 2;
      if (distSq < 2.2 * 2.2 && Math.abs(pk.mesh.position.y - (playerPos.y + 0.8)) < 2.2) {
        if (pk.kind === "medkit") {
          player.heal(35, 45);
          this.sound.playPickup(true);
          if (onPickup) onPickup("回春青瓷宝葫芦 +35 护甲 / +45 罡气", "#2a8c58");
        } else {
          weapons.addAmmo(1.0);
          this.sound.playPickup(false);
          if (onPickup) onPickup("官仓青铜弹匣 全兵器弹药已充盈", "#1f7a82");
        }
        pk.mesh.visible = false;
        this.pickups.splice(i, 1);
        continue;
      }
      if (pk.life <= 0) {
        pk.mesh.visible = false;
        this.pickups.splice(i, 1);
      }
    }
  }
}
