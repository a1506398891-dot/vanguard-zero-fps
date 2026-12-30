import * as THREE from "three";
import { addLeaderboardEntry, clearRunProgress } from "./config.js";

/**
 * 实战弹道、解析碰撞、伤害反馈与受击结算系统
 * 全程采用零三角网格遍历的解析射线检测，确保四兵器连射与开镜测距稳定 200+ FPS
 */
export class CombatSystem {
  constructor(game) {
    this.game = game;
    this._ray = new THREE.Ray();
    this._tmpVec = new THREE.Vector3();
    this._tmpBox = new THREE.Box3();
    this._tmpDir = new THREE.Vector3();
  }

  /** 对地图地面、静态包围盒与斜坡楔体执行高速解析射线检测 */
  raycastWorldAnalytical(origin, dir, maxDist = 160) {
    const colliders = this.game.colliders;
    if (!colliders) return null;

    const ray = this._ray;
    ray.origin.copy(origin);
    ray.direction.copy(dir);

    let bestDist = maxDist;
    let bestPoint = null;
    let bestNormal = null;
    const tmp = this._tmpVec;
    const box = this._tmpBox;

    // 1. 地面平面求交
    if (dir.y < -0.0001 && origin.y > 0) {
      const t = -origin.y / dir.y;
      if (t > 0.05 && t < bestDist) {
        bestDist = t;
        bestPoint = origin.clone().addScaledVector(dir, t);
        bestNormal = new THREE.Vector3(0, 1, 0);
      }
    }

    // 2. 建筑与掩体 AABB 包围盒求交
    for (const b of colliders.boxes || []) {
      box.min.set(b.min[0], b.min[1], b.min[2]);
      box.max.set(b.max[0], b.max[1], b.max[2]);
      if (ray.intersectBox(box, tmp)) {
        const d = origin.distanceTo(tmp);
        if (d > 0.05 && d < bestDist) {
          bestDist = d;
          bestPoint = tmp.clone();
          const eps = 0.04;
          if (Math.abs(tmp.y - b.max[1]) < eps) bestNormal = new THREE.Vector3(0, 1, 0);
          else if (Math.abs(tmp.y - b.min[1]) < eps) bestNormal = new THREE.Vector3(0, -1, 0);
          else if (Math.abs(tmp.x - b.min[0]) < eps) bestNormal = new THREE.Vector3(-1, 0, 0);
          else if (Math.abs(tmp.x - b.max[0]) < eps) bestNormal = new THREE.Vector3(1, 0, 0);
          else if (Math.abs(tmp.z - b.min[2]) < eps) bestNormal = new THREE.Vector3(0, 0, -1);
          else bestNormal = new THREE.Vector3(0, 0, 1);
        }
      }
    }

    // 3. 检测斜坡楔体实心表面与侧面（防止子弹穿透斜坡侧面）
    for (const ramp of colliders.ramps || []) {
      box.min.set(ramp.x_min, 0, ramp.z_min);
      box.max.set(ramp.x_max, ramp.height, ramp.z_max);
      if (ray.intersectBox(box, tmp)) {
        const d = origin.distanceTo(tmp);
        if (d > 0.05 && d < bestDist) {
          const t = THREE.MathUtils.clamp((tmp.x - ramp.x_low) / (ramp.x_high - ramp.x_low), 0, 1);
          if (tmp.y <= t * ramp.height + 0.12) {
            bestDist = d;
            bestPoint = tmp.clone();
            bestNormal = new THREE.Vector3(0, 1, 0);
          }
        }
      }
    }

    return bestPoint ? { distance: bestDist, point: bestPoint, normal: bestNormal } : null;
  }

  /** 开镜状态下执行 <0.01ms 解析测距，驱动星盘实时测距与破心锁敌读数 */
  sampleScopeRange(eye, dir) {
    const wHit = this.raycastWorldAnalytical(eye, dir, 160);
    const maxD = wHit ? wHit.distance : 160;
    const eHits = this.game.enemies.raycastEnemiesAnalytical(eye, dir, maxD);
    if (eHits.length > 0) {
      return {
        dist: eHits[0].distance,
        targetName: eHits[0].enemy.spec.name,
        isCritAim: eHits[0].isCrit,
      };
    }
    return { dist: maxD, targetName: null, isCritAim: false };
  }

  /** 结算单次命中/折臂/击杀奖励、残墨慢动作、书法大字与连斩朱砂印章 */
  processDamageResult(res, hitPoint, weaponCfg) {
    if (!res) return;
    const g = this.game;

    g.sound.playHitConfirm(res.isCrit);
    g.hud.triggerHitmarker(res.isCrit, res.killed);
    g.hud.spawnDamageNumber(hitPoint, g.pipeline.camera, res.damage, res.isCrit);
    g.modes?.recordPracticeDamage?.(res.damage, res.isCrit);

    // 命中/暴击/折臂持续积蓄墨韵绝技气槽
    g.player.addQi(res.isCrit ? 6 : 2);

    if (res.dismembered && !res.killed) {
      g.stats.dismembers++;
      g.stats.score += res.score;
      g.stats.credits += res.credits;
      g.player.addQi(12);
      g.achievements?.recordDismemberOnly();
      g.hud.pushFeed(`构件崩落 ${res.enemy.spec.name} +${res.score} / +${res.credits} CR`, "#c88224");
    }

    if (res.killed) {
      g.stats.kills++;
      if (res.isCrit) g.stats.headshots++;
      if (res.dismembered) g.stats.dismembers++;
      g.player.addQi(res.enemy.spec.isBoss ? 40 : res.isCrit ? 22 : 16);

      const now = performance.now() * 0.001;
      if (now - g.stats.lastKillTime < 4.5) g.stats.streak++;
      else g.stats.streak = 1;
      g.stats.lastKillTime = now;

      const streakBonus = g.stats.streak >= 2 ? (g.stats.streak - 1) * 50 : 0;
      const streakCr = g.stats.streak >= 2 ? (g.stats.streak - 1) * 10 : 0;
      g.stats.score += res.score + streakBonus;
      g.stats.credits += res.credits + streakCr;

      // 成就统计与新关卡模式目标进度推进
      g.achievements?.recordKill(res, weaponCfg.id, g.stats.streak, Boolean(g.player.isHoldingBreath));
      g.modes?.onEnemyKilled(res, g.loop.lastScopeBlend > 0.45);
      g.mp?.recordHostCoopKill?.(res.score + streakBonus);

      // 四象丹青灵符击杀触发：白虎嗜血 / 玄武满匣 / 朱雀爆裂
      const bl = g.blessings || {};
      if ((bl.baihu_leech || 0) > 0) {
        g.player.heal(8 * bl.baihu_leech, 12 * bl.baihu_leech);
      }
      if ((bl.xuanwu_ammo || 0) > 0 && g.weapons && !g.weapons.config.isMelee) {
        const maxMag = g.weapons.getMagSize();
        const refill = Math.max(1, Math.ceil(maxMag * 0.25 * bl.xuanwu_ammo));
        g.weapons.state.ammo = Math.min(maxMag, g.weapons.state.ammo + refill);
      }
      if ((bl.zhuque_blast || 0) > 0 && res.isCrit && weaponCfg.type !== "zhuque_blast") {
        const blastPos = res.enemy.group.position.clone();
        blastPos.y += res.enemy.spec.isFlying ? 0 : res.enemy.spec.height * 0.55;
        g.particles.spawnExplosion(blastPos, 1.45, 0xd93020);
        const zqCfg = { id: "zhuque", type: "zhuque_blast", critMultiplier: 1.0, staggerPower: 1.1 };
        g.enemies.applySplashDamage(blastPos, 5.5, 95 * bl.zhuque_blast, res.enemy.id, (sr) => {
          this.processDamageResult(sr, sr.enemy.group.position.clone().add(new THREE.Vector3(0, 1.2, 0)), zqCfg);
        });
      }

      // 触发残墨慢动作（首领击破 / 破云轨炮破心 / 三连斩及以上 / 折臂斩杀）
      if (res.enemy.spec.isBoss) {
        g.loop.triggerSlowMo(0.75);
      } else if ((weaponCfg.type === "railgun" && res.isCrit) || g.stats.streak >= 3 || res.dismembered) {
        g.loop.triggerSlowMo(0.32);
      }

      // 触发书法击杀飞字（普通「斩」、破心「破」、折臂/连锁/首领「绝」）与连斩朱砂印章
      const killPos = res.enemy.group.position.clone();
      killPos.y += res.enemy.spec.isFlying ? 0.3 : res.enemy.spec.height * 0.72;
      if (res.enemy.spec.isBoss || res.dismembered || res.chainKills > 0) {
        g.hud.spawnCalligraphyWord(killPos, g.pipeline.camera, "绝", "jue");
      } else if (res.isCrit) {
        g.hud.spawnCalligraphyWord(killPos, g.pipeline.camera, "破", "po");
      } else {
        g.hud.spawnCalligraphyWord(killPos, g.pipeline.camera, "斩", "zhan");
      }
      if (g.stats.streak >= 2) {
        g.hud.showStreakSeal(g.stats.streak);
      }

      const tags = [];
      if (res.isCrit) tags.push("破心");
      if (res.dismembered) tags.push("折臂");
      if (res.chainKills > 0) tags.push(`连爆×${res.chainKills}`);
      const tagStr = tags.length ? `【${tags.join("·")}】` : "";
      const streakTxt = g.stats.streak >= 3 ? ` · ${g.stats.streak}连斩!` : g.stats.streak === 2 ? " · 双斩!" : "";
      g.hud.pushFeed(
        `斩落 ${res.enemy.spec.name} ${tagStr}+${res.score + streakBonus} (+${res.credits + streakCr} CR)${streakTxt}`,
        res.isCrit ? "#c92820" : "#1d7f84"
      );
    }
  }

  /** 统一处理六把国风兵器的弹道、近战陌刀弹反、连弩抛物线穿透与墨渍反馈 */
  handlePlayerShot(weaponCfg, spread, scaledDamage) {
    const g = this.game;
    g.stats.shotsFired++;
    g.tutorial.onShotFired();

    const eye = g.player.getEyePosition();
    const baseDir = g.player.getLookDirection();
    const muzzleWorld = g.weapons.getWorldMuzzlePos(g.pipeline.camera);

    // 0A. 断墨 · 陌刀 -> 近战弧面横扫 + 主动弹反敌军飞弹！
    if (weaponCfg.type === "melee") {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(g.pipeline.camera.quaternion).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(g.pipeline.camera.quaternion).normalize();
      g.particles.spawnBladeSlash(eye, baseDir, right, up, g.weapons.slashCombo);
      g.mp?.broadcastVfx?.("slash", { fromPos: [eye.x, eye.y, eye.z], dir: [baseDir.x, baseDir.y, baseDir.z], combo: g.weapons.slashCombo });

      // 主动扫飞前方扇区全部敌军弹丸 + 顺势斩爆前方庭院火药坛
      g.enemies.deflectNearbyProjectiles(eye, baseDir, weaponCfg.deflectRange || 5.8, (proj) =>
        this.onProjectileDeflected(proj)
      );
      g.hazards?.detonateInRadius(eye.clone().addScaledVector(baseDir, 2.8), 3.4);

      // PvP 陌刀横扫远程侠客对手
      let hitAny = false;
      const range = weaponCfg.range || 5.2;
      if (g.mp?.isPvp()) {
        for (const av of g.mp.avatars.avatars.values()) {
          if (!av.alive) continue;
          const center = av.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
          const toA = center.clone().sub(eye);
          const dist = toA.length();
          if (dist > range + 0.6) continue;
          const dot = dist > 0.1 ? toA.clone().divideScalar(dist).dot(baseDir) : 1;
          if (dot < 0.25 && dist > 1.8) continue;
          hitAny = true;
          g.mp.reportPvpHit(av.peerId, scaledDamage, dot > 0.88 || g.weapons.slashCombo === 2, weaponCfg.id, center);
        }
      }

      // 横扫近战范围全部敌军（5.2m 弧形扇区，强硬直与折臂判定）
      for (const e of [...g.enemies.enemies]) {
        if (!e.alive) continue;
        const center = e.group.position.clone();
        center.y += e.spec.isFlying ? 0 : e.spec.height * 0.58;
        const toE = center.clone().sub(eye);
        const dist = toE.length();
        if (dist > range + e.spec.radius) continue;
        const dot = dist > 0.1 ? toE.clone().divideScalar(dist).dot(baseDir) : 1;
        if (dot < 0.25 && dist > 1.8) continue;

        hitAny = true;
        const isCrit = dot > 0.88 || g.weapons.slashCombo === 2;
        const hitLimb = e.spec.canDismember ? (Math.random() < 0.5 ? "armL" : "armR") : null;
        if (g.mp?.isCoopGuest()) {
          g.mp.reportGuestEnemyHit(e, scaledDamage, isCrit, weaponCfg.critMultiplier, center, hitLimb, weaponCfg.staggerPower || 1.65);
        } else {
          const res = g.enemies.damageEnemy(e, scaledDamage, isCrit, weaponCfg.critMultiplier, center, baseDir.clone().negate(), {
            staggerPower: weaponCfg.staggerPower || 1.65,
            hitLimb,
          });
          this.processDamageResult(res, center, weaponCfg);
        }
      }
      if (hitAny) g.stats.shotsHit++;
      return;
    }

    // 0B. 穿云 · 诸葛连弩 -> 真实重力抛物线 + 穿透多敌羽箭！
    if (weaponCfg.type === "crossbow") {
      const dir = baseDir.clone();
      if (spread > 0.0001) {
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();
      }
      // 轻仰角补偿使中近距准星直瞄精准落点，远距清晰呈现优雅重力抛物线！
      dir.y += 0.018;
      dir.normalize();
      const speed = g.weapons.adsBlend > 0.5 ? weaponCfg.arrowSpeedAds || 58 : weaponCfg.arrowSpeed || 48;
      let arrowScoredHit = false;

      g.particles.spawnArrow(
        muzzleWorld,
        dir,
        speed,
        weaponCfg.arrowGravity || 11.5,
        scaledDamage,
        weaponCfg.maxPierce || 4,
        (prevPos, nextPos, arrow) => {
          const seg = new THREE.Vector3().subVectors(nextPos, prevPos);
          const dist = seg.length();
          if (dist < 0.0005) return false;
          const segDir = seg.divideScalar(dist);

          const wHit = this.raycastWorldAnalytical(prevPos, segDir, dist + 0.14);
          const maxD = wHit ? wHit.distance : dist + 0.25;
          const jHit = g.hazards?.raycastJars(prevPos, segDir, maxD);
          if (jHit) {
            g.hazards.detonateJar(jHit.jar);
            if (!arrowScoredHit) {
              arrowScoredHit = true;
              g.stats.shotsHit++;
            }
            return true;
          }
          if (g.mp?.isPvp()) {
            const pHits = g.mp.avatars.raycastPlayersAnalytical(prevPos, segDir, maxD);
            if (pHits.length > 0 && !arrow.hitIds.has(pHits[0].peerId)) {
              arrow.hitIds.add(pHits[0].peerId);
              if (!arrowScoredHit) {
                arrowScoredHit = true;
                g.stats.shotsHit++;
              }
              g.mp.reportPvpHit(pHits[0].peerId, arrow.damage, pHits[0].isCrit, weaponCfg.id, pHits[0].point);
              return true;
            }
          }
          const eHits = g.enemies.raycastEnemiesAnalytical(prevPos, segDir, maxD);
          const pierceCritMult = weaponCfg.critMultiplier + (g.blessings?.qinglong_pierce || 0) * 0.45;

          for (const h of eHits) {
            const enemy = h.enemy;
            if (!enemy || !enemy.alive || arrow.hitIds.has(enemy.id)) continue;
            arrow.hitIds.add(enemy.id);
            arrow.pierced++;
            if (!arrowScoredHit) {
              arrowScoredHit = true;
              g.stats.shotsHit++;
            }
            // 每多穿透一敌，箭势增伤 +18%，鼓励穿糖葫芦排兵狙杀！
            const pierceMult = 1.0 + (arrow.pierced - 1) * 0.18;
            if (g.mp?.isCoopGuest()) {
              g.mp.reportGuestEnemyHit(enemy, Math.round(arrow.damage * pierceMult), h.isCrit, pierceCritMult, h.point, h.hitLimb, weaponCfg.staggerPower);
            } else {
              const res = g.enemies.damageEnemy(
                enemy,
                Math.round(arrow.damage * pierceMult),
                h.isCrit,
                pierceCritMult,
                h.point,
                h.normal,
                { staggerPower: weaponCfg.staggerPower, hitLimb: h.hitLimb }
              );
              this.processDamageResult(res, h.point, weaponCfg);
            }
            if (arrow.pierced >= 2) {
              g.hud.pushFeed(`穿云连弩 · 一箭穿杨 ×${arrow.pierced}！`, "#e2b24e");
              g.achievements?.recordCrossbowPierce?.(arrow.pierced);
            }
            if (arrow.pierced >= arrow.maxPierce) {
              return true;
            }
          }

          if (wHit) {
            g.particles.spawnImpactSparks(wHit.point, wHit.normal, 0x1a7e82, 7);
            g.particles.spawnInkDecal(wHit.point, wHit.normal, 0.22, 6.0, 0x141b24);
            return true;
          }
          return false;
        }
      );
      return;
    }

    // 1. 惊雷 · 火龙出水巨筒 -> 发射实体高爆火箭弹
    if (weaponCfg.type === "rocket") {
      const dir = baseDir.clone();
      if (spread > 0.0001) {
        dir.x += (Math.random() - 0.5) * spread;
        dir.y += (Math.random() - 0.5) * spread;
        dir.z += (Math.random() - 0.5) * spread;
        dir.normalize();
      }
      g.particles.spawnRocket(
        muzzleWorld,
        dir,
        weaponCfg.rocketSpeed || 38,
        scaledDamage,
        weaponCfg.splashRadius || 7.2,
        (hitPos, dmg, splashR) => {
          g.particles.spawnExplosion(hitPos, 2.2, 0xd43022);
          g.mp?.broadcastVfx?.("explosion", { to: [hitPos.x, hitPos.y, hitPos.z], scale: 2.2, color: 0xd43022 });
          g.particles.spawnInkDecal(hitPos, new THREE.Vector3(0, 1, 0), 1.65, 5.5, 0x10151c);
          g.particles.spawnInkMist(hitPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 1.6, 1.35, 0x181f28, 0.56);
          g.sound.playExplosion(true);
          g.player.addShake(0.14, 0.28);
          let hitOne = false;
          if ((g.hazards?.detonateInRadius(hitPos, splashR) || 0) > 0) hitOne = true;
          if (g.mp?.isPvp()) {
            for (const av of g.mp.avatars.avatars.values()) {
              if (!av.alive) continue;
              const d = av.pos.distanceTo(hitPos);
              if (d <= splashR + 0.8) {
                hitOne = true;
                const falloff = Math.max(0.35, 1.0 - d / (splashR + 1.0));
                g.mp.reportPvpHit(av.peerId, Math.round(dmg * falloff * 0.65), false, weaponCfg.id, av.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
              }
            }
          } else if (g.mp?.isCoopGuest()) {
            for (const e of g.enemies.enemies) {
              if (!e.alive) continue;
              const ep = e.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
              const d = ep.distanceTo(hitPos);
              if (d <= splashR + e.spec.radius) {
                hitOne = true;
                const falloff = Math.max(0.35, 1.0 - d / (splashR + e.spec.radius + 0.5));
                g.mp.reportGuestEnemyHit(e, Math.round(dmg * falloff), false, 1.0, ep, null, 1.2);
              }
            }
          } else {
            g.enemies.applySplashDamage(hitPos, splashR, dmg, null, (res) => {
              hitOne = true;
              this.processDamageResult(res, res.enemy.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), weaponCfg);
            });
          }
          if (hitOne) g.stats.shotsHit++;
        }
      );
      return;
    }

    // 2. 墨锋连铳 / 破云神臂炮 / 碎玉八弹丸霰弹铳
    const pellets = weaponCfg.pellets || 1;
    let anyPelletHit = false;

    for (let p = 0; p < pellets; p++) {
      const dir = baseDir.clone();
      if (spread > 0.0001) {
        const angle = Math.random() * Math.PI * 2;
        const mag = Math.sqrt(Math.random()) * spread;
        dir.x += Math.cos(angle) * mag;
        dir.y += Math.sin(angle) * mag;
        dir.z += (Math.random() - 0.5) * mag * 0.5;
        dir.normalize();
      }

      const worldHit = this.raycastWorldAnalytical(eye, dir, 160);
      const maxDist = worldHit ? worldHit.distance : 160;
      const jarHit = g.hazards?.raycastJars(eye, dir, maxDist);
      const pvpHits = g.mp?.isPvp() ? g.mp.avatars.raycastPlayersAnalytical(eye, dir, maxDist) : [];
      const enemyHits = g.enemies.raycastEnemiesAnalytical(eye, dir, maxDist);

      let beamEnd = worldHit ? worldHit.point.clone() : eye.clone().addScaledVector(dir, 140);
      let hitAny = false;
      const effectiveCritMult =
        weaponCfg.type === "railgun"
          ? weaponCfg.critMultiplier + (g.blessings?.qinglong_pierce || 0) * 0.45
          : weaponCfg.critMultiplier;

      if (jarHit) {
        g.hazards.detonateJar(jarHit.jar);
        hitAny = true;
        anyPelletHit = true;
        if (weaponCfg.type !== "railgun") {
          beamEnd = jarHit.point.clone();
        }
      }

      if (pvpHits.length > 0 && (!jarHit || pvpHits[0].distance < jarHit.distance)) {
        const ph = pvpHits[0];
        hitAny = true;
        anyPelletHit = true;
        g.mp.reportPvpHit(ph.peerId, scaledDamage, ph.isCrit, weaponCfg.id, ph.point);
        if (weaponCfg.type !== "railgun") beamEnd = ph.point.clone();
      }

      for (const h of enemyHits) {
        const enemy = h.enemy;
        if (!enemy || !enemy.alive) continue;
        if (jarHit && weaponCfg.type !== "railgun" && h.distance > jarHit.distance) break;
        hitAny = true;
        anyPelletHit = true;

        if (g.mp?.isCoopGuest()) {
          g.mp.reportGuestEnemyHit(enemy, scaledDamage, h.isCrit, effectiveCritMult, h.point, h.hitLimb, weaponCfg.staggerPower);
        } else {
          const res = g.enemies.damageEnemy(enemy, scaledDamage, h.isCrit, effectiveCritMult, h.point, h.normal, {
            staggerPower: weaponCfg.staggerPower,
            hitLimb: h.hitLimb,
          });
          this.processDamageResult(res, h.point, weaponCfg);
        }

        if (weaponCfg.type !== "railgun") {
          beamEnd = h.point.clone();
          break;
        }
      }

      if ((!hitAny || weaponCfg.type === "railgun") && worldHit) {
        g.particles.spawnImpactSparks(
          worldHit.point,
          worldHit.normal,
          weaponCfg.type === "railgun" ? 0xd42c22 : weaponCfg.type === "shotgun" ? 0xe09a28 : 0x1d7f84,
          weaponCfg.type === "railgun" ? 14 : weaponCfg.type === "shotgun" ? 4 : 8
        );
        // 墙面/地面泼墨弹孔与炮渍贴花（64 对象池循环复用，破云炮留下 3.5s 焦墨重渍）
        if (weaponCfg.type === "railgun") {
          g.particles.spawnInkDecal(worldHit.point, worldHit.normal, 0.76, 3.5, 0x12161e);
          g.particles.spawnInkMist(worldHit.point.clone().addScaledVector(worldHit.normal, 0.3), 0.95, 1.1, 0x1e252f, 0.54);
        } else if (weaponCfg.type === "shotgun") {
          if (p % 2 === 0) g.particles.spawnInkDecal(worldHit.point, worldHit.normal, 0.24, 5.5, 0x141a22);
        } else {
          g.particles.spawnInkDecal(worldHit.point, worldHit.normal, 0.28, 6.0, 0x121820);
        }
      }

      if (weaponCfg.type === "railgun") {
        g.particles.spawnRailgunBeam(muzzleWorld, beamEnd);
        g.mp?.broadcastVfx?.("railgun", { fromPos: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], to: [beamEnd.x, beamEnd.y, beamEnd.z] });
      } else if (weaponCfg.type === "shotgun") {
        g.particles.spawnBulletTracer(muzzleWorld, beamEnd, weaponCfg.tracerColor, 0.026, 2.0, 145);
        if (p === 0) g.mp?.broadcastVfx?.("tracer", { fromPos: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], to: [beamEnd.x, beamEnd.y, beamEnd.z], color: weaponCfg.tracerColor });
      } else {
        g.particles.spawnBulletTracer(muzzleWorld, beamEnd, weaponCfg.tracerColor, 0.036, 3.0, 130);
        g.mp?.broadcastVfx?.("tracer", { fromPos: [muzzleWorld.x, muzzleWorld.y, muzzleWorld.z], to: [beamEnd.x, beamEnd.y, beamEnd.z], color: weaponCfg.tracerColor });
      }
    }

    if (anyPelletHit) g.stats.shotsHit++;
  }

  /** 陌刀弹反敌军飞弹反馈：加分、充能墨韵（白虎灵符翻倍反伤与充能）、战报提示与成就记录 */
  onProjectileDeflected(proj = null) {
    const g = this.game;
    const baihu = g.blessings?.baihu_modao || 0;
    if (proj && baihu > 0) {
      proj.damage = Math.round(proj.damage * (1 + baihu));
    }
    g.stats.score += 45;
    g.player.addQi(22 * (1 + baihu));
    g.hud.triggerHitmarker(true, false);
    g.hud.pushFeed(
      baihu > 0 ? "断墨陌刀 · 白虎反噬弹反！+45" : "断墨陌刀 · 剑气弹反敌弹！+45",
      "#269952"
    );
    g.hud.pushSubtitle("blade_deflect", "断墨剑气弹反成功！", null, g.player, false);
    g.achievements?.recordDeflect?.();
  }

  /** E 键「墨影瞬步」：高速闪避 + 0.24s 无敌帧 + 三团水墨残影 */
  triggerInkDash() {
    const g = this.game;
    const res = g.player.tryDash();
    if (!res.ok) return false;
    g.sound.playInkDash();
    g.pipeline.triggerChromaticPunch(0.008);
    const origin = g.player.pos.clone();
    for (let i = 0; i < 3; i++) {
      const p = origin.clone().addScaledVector(res.dir, i * 0.75);
      p.y += 0.9 + i * 0.12;
      g.particles.spawnInkMist(p, 0.72 + i * 0.12, 0.65, i === 1 ? 0x1d7f84 : 0x141a22, 0.56);
    }
    g.achievements?.recordDash?.();
    g.mp?.broadcastVfx?.("dash", { fromPos: [origin.x, origin.y, origin.z] });
    return true;
  }

  /** Q 键「泼墨江山 · 墨龙破阵」满气绝技：清扫周身敌弹 + 18m 范围重创群敌 + 回盾 35 */
  triggerInkUltimate() {
    const g = this.game;
    if (!g.player.alive || g.player.qi < g.player.maxQi) return false;
    g.player.qi = 0;
    g.player.heal(0, 35);
    g.sound.playInkUltimate();
    g.loop.triggerSlowMo(0.45);
    g.player.addShake(0.16, 0.30);

    const center = g.player.pos.clone();
    g.particles.spawnBossShockwave(center, 18.0);
    g.mp?.broadcastVfx?.("ult", { fromPos: [center.x, center.y, center.z] });
    if (g.mp?.isPvp()) {
      for (const av of g.mp.avatars.avatars.values()) {
        if (av.alive && av.pos.distanceTo(center) <= 18.0) {
          g.mp.reportPvpHit(av.peerId, 130, false, "ultimate", av.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const mp = new THREE.Vector3(center.x + Math.cos(ang) * 4.2, center.y + 1.1, center.z + Math.sin(ang) * 4.2);
      g.particles.spawnInkMist(mp, 1.45, 1.3, i % 2 === 0 ? 0x121820 : 0x1d7f84, 0.62);
    }

    // 1. 清扫 18m 内全部敌方来袭飞弹
    let clearedProj = 0;
    for (let i = g.enemies.projectiles.length - 1; i >= 0; i--) {
      const pr = g.enemies.projectiles[i];
      if (!pr.deflected && pr.mesh.position.distanceTo(center) <= 18.0) {
        g.particles.spawnImpactSparks(pr.mesh.position, new THREE.Vector3(0, 1, 0), 0xe2b24e, 6);
        pr.mesh.visible = false;
        g.enemies.projectiles.splice(i, 1);
        clearedProj++;
      }
    }

    // 2. 18m 范围内重创全部机关神兽（260 伤害 + 强硬直，同时引爆范围内朱砂火药坛！）
    g.hazards?.detonateInRadius(center, 18.0);
    let ultKills = 0;
    const ultCfg = { id: "ultimate", type: "ultimate", critMultiplier: 1.5, staggerPower: 2.0 };
    g.enemies.applySplashDamage(center.clone().add(new THREE.Vector3(0, 1.2, 0)), 18.0, 260, null, (r) => {
      if (r.killed) ultKills++;
      this.processDamageResult(r, r.enemy.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)), ultCfg);
    });

    g.hud.showBanner(
      "泼墨江山 · 墨龙破阵！",
      `荡平 ${clearedProj} 枚敌弹 · 斩落 ${ultKills} 尊敌机 · 罡气 +35`,
      false
    );
    g.hud.pushFeed(`绝技【泼墨江山】释放！斩落 ${ultKills} 敌，清弹 ${clearedProj}`, "#e2b24e");
    g.achievements?.recordUltimate?.(ultKills);
    return true;
  }

  /** 弹反回去的翠金飞弹击中/斩杀敌军时走统一击杀与书法大字结算 */
  onDeflectedHit(res, hitPoint) {
    if (!res) return;
    this.processDamageResult(res, hitPoint, { id: "modao", type: "melee" });
  }

  /** 处理玩家受击、护体无敌拦截、陌刀格挡减伤、破盾提示与战败结算 */
  onPlayerHit(damage, sourcePos) {
    const g = this.game;
    // 持陌刀右键横刀格挡时减免 45% 爆炸/震地伤害
    const effectiveDmg = g.weapons?.isGuarding?.() ? Math.max(1, Math.round(damage * 0.55)) : damage;
    const { dead, shieldBroken, blocked } = g.player.takeDamage(effectiveDmg);
    if (blocked) return;

    g.sound.playPlayerHurt(shieldBroken);
    if (shieldBroken) {
      g.pipeline.triggerShieldBreakFlash();
      g.hud.pushFeed("警讯：护体罡气已碎！速借掩体调息", "#1d7f84");
    } else {
      g.pipeline.triggerDamageFlash(0.85);
    }
    g.pipeline.triggerChromaticPunch(0.012);
    if (sourcePos) g.hud.triggerDamageIndicator(sourcePos);

    if (dead) {
      if (g.mp?.onLocalPlayerDead()) return;
      const acc = g.stats.shotsFired > 0 ? Math.round((g.stats.shotsHit / g.stats.shotsFired) * 100) : 0;
      this.finishAndRecordMatch(acc, { victory: false, subtitle: "此卷已终 · 战绩刻入风云榜" });
    }
  }

  /** 统一结束本局战事（玩家阵亡或新模式大捷/失利），刻录风云榜并展示结算画卷 */
  finishAndRecordMatch(acc, opts = {}) {
    const g = this.game;
    clearRunProgress();
    addLeaderboardEntry({
      score: g.stats.score,
      mapId: g.activeMapId,
      difficultyId: g.activeDifficultyId,
      modeId: g.activeModeId || "endless",
      wave: Math.max(1, g.enemies.wave),
      kills: g.stats.kills,
      headshots: g.stats.headshots,
      acc,
    });
    document.exitPointerLock?.();
    g.ui.showGameOver(acc, opts);
  }

  /** 火箭弹飞行帧间扫掠碰撞检测 */
  rocketHitCheck(prevPos, nextPos) {
    const dir = this._tmpDir.subVectors(nextPos, prevPos);
    const dist = dir.length();
    if (dist < 0.001) return null;
    dir.divideScalar(dist);
    const wHit = this.raycastWorldAnalytical(prevPos, dir, dist + 0.25);
    if (wHit) return wHit.point;
    const eHits = this.game.enemies.raycastEnemiesAnalytical(prevPos, dir, dist + 0.35);
    if (eHits.length > 0) return eHits[0].point;
    return null;
  }
}
