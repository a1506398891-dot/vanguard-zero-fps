import * as THREE from "three";
import { Trial, isTrial } from "./trial.js";
import { GAME_MODES } from "./config.js";

/**
 * 关卡目标模式控制器（无尽演武 / 守护香炉 / 限时破阵 / 狙击试炼）
 * 负责管理模式状态机、3D 镇阵青铜香炉实体、倒计时/目标进度校验与胜利/失败触发
 */
export class GameModeController {
  constructor(game) {
    this.game = game;
    this.modeId = "endless";
    this.active = false;
    this.finished = false;

    // 守护香炉状态
    this.censerGroup = null;
    this.censerAura = null;
    this.censerPos = new THREE.Vector3(0, 0, 12.5);
    this.censerHp = 1000;
    this.censerMaxHp = 1000;
    this.censerSmokeTimer = 0;
    this.censerWarnCooldown = 0;

    // 限时破阵 / 狙击试炼 / 演武靶场状态
    this.timeLeft = 0;
    this.progress = 0;
    this.targetCount = 0;
    this.sniperScopedKills = 0;
    this.practiceSamples = [];
    this.practicePeakHit = 0;
    this.practiceDps = 0;
    this._nextPracticeBoss = "boss";

    this._buildCenserMesh();
  }

  /** 构建宋风青铜错金镇阵香炉（底座 + 鼎腹 + 鎏金耳环 + 翡翠香烟芯 + 护阵金环） */
  _buildCenserMesh() {
    const group = new THREE.Group();
    group.name = "SacredCenser";

    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.55, metalness: 0.05 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2a5c54, roughness: 0.36, metalness: 0.72 });
    const giltMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.28, metalness: 0.85 });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x28b8a8,
      emissive: 0x1ea898,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });

    // 汉白玉八角须弥座
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.62, 0.42, 8), marbleMat);
    plinth.position.y = 0.21;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    // 三足青铜鼎身
    const legGeo = new THREE.CylinderGeometry(0.14, 0.10, 0.65, 8);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(legGeo, bronzeMat);
      leg.position.set(Math.sin(ang) * 0.62, 0.68, Math.cos(ang) * 0.62);
      group.add(leg);
    }

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 0.76, 0.92, 12), bronzeMat);
    bowl.position.y = 1.24;
    bowl.castShadow = true;
    group.add(bowl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.09, 8, 24), giltMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.70;
    group.add(rim);

    // 双侧冲天鎏金鼎耳
    const earGeo = new THREE.TorusGeometry(0.24, 0.055, 8, 16);
    for (const sx of [-1.06, 1.06]) {
      const ear = new THREE.Mesh(earGeo, giltMat);
      ear.position.set(sx, 1.56, 0);
      ear.rotation.y = Math.PI / 2;
      group.add(ear);
    }

    // 炉内碧玉灵火芯
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), emberMat);
    ember.scale.set(1.2, 0.45, 1.2);
    ember.position.y = 1.66;
    group.add(ember);

    // 护阵悬空金环（放在非遮挡视觉层）
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.045, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0xe2b24e, transparent: true, opacity: 0.72 })
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.48;
    group.add(aura);

    group.visible = false;
    this.censerGroup = group;
    this.censerAura = aura;
    this.game.pipeline.worldScene.add(group);
  }

  /** 在当前地图寻找不被静态碰撞体遮挡的开阔庭院落位放置香炉 */
  _findClearCenserSpot(colliders) {
    const candidates = [
      [0, 0, 12.8],
      [0, 0, 15.2],
      [9.5, 0, 12.0],
      [-9.5, 0, 12.0],
      [0, 0, -13.0],
    ];
    const boxes = colliders?.boxes || [];
    for (const [cx, cy, cz] of candidates) {
      let blocked = false;
      for (const b of boxes) {
        if (b.tag === "perimeter") continue;
        if (b.max[1] < 0.25) continue;
        if (cx + 2.0 > b.min[0] && cx - 2.0 < b.max[0] && cz + 2.0 > b.min[2] && cz - 2.0 < b.max[2]) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return new THREE.Vector3(cx, cy, cz);
    }
    return new THREE.Vector3(0, 0, 13.0);
  }

  /** 退出战局、返回卷首或切入联机前彻底停用单人玩法规则、隐藏 3D 香炉并解除武器锁定 */
  deactivate() {
    const g = this.game;
    this.trial=null;
    g.enemies?.reset();
    g.enemies?.setModeRules({type:"endless"});
    g.particles?.reset();
    g.localHero?.setVisible(false);
    this.active = false;
    this.finished = false;
    this.timeLeft = 0;
    this.progress = 0;
    if (this.censerGroup) this.censerGroup.visible = false;
    g.weapons?.setModeOverrides?.(null);
    if (g.player) g.player.practiceImmortal = false;
  }

  /** 每局开始时按选定模式初始化规则、武器限制与场景物体 */
  startMode(modeId) {
    const g = this.game;
    this.modeId = GAME_MODES[modeId] ? modeId : "endless";
    this.active = true;
    this.finished = false;
    this.progress = 0;
    this.sniperScopedKills = 0;
    this.censerWarnCooldown = 0;
    this.practiceSamples = [];
    this.practicePeakHit = 0;
    this.practiceDps = 0;
    this._nextPracticeBoss = "boss";

    // 清除旧武器限制与靶场免伤状态
    g.weapons.setModeOverrides(null);
    g.player.practiceImmortal = false;

    this.trial=null;
    this.censerGroup.visible=false;
    if (isTrial(this.modeId)) {
      this.trial=new Trial(g,this.modeId);
      return;
    }
    if (this.modeId === "censer") {
      this.censerMaxHp = 1000;
      this.censerHp = 1000;
      this.censerPos.copy(this._findClearCenserSpot(g.colliders));
      this.censerGroup.position.copy(this.censerPos);
      this.censerGroup.visible = true;
      g.enemies.setModeRules({
        type: "censer",
        censerPos: this.censerPos,
        censerAlive: true,
        onCenserHit: (dmg) => this.damageCenser(dmg),
      });
      g.hud.showBanner("守护香炉 · 守卫镇阵青铜炉", "击退 3 波机关敌潮，切莫令香炉损毁！", false);
    } else {
      this.censerGroup.visible = false;
      if (this.modeId === "blitz") {
        this.timeLeft = 90.0;
        this.targetCount = 20;
        g.enemies.setModeRules({ type: "blitz" });
        g.hud.showBanner("限时破阵 · 九十秒疾风突围", "限时内斩落 20 尊机关神兽，破心暴击 +2 秒！", false);
      } else if (this.modeId === "sniper") {
        this.timeLeft = 120.0;
        this.targetCount = 15;
        g.weapons.setModeOverrides({ lockedWeapon: "railgun", infiniteReserve: true, fireRateMult: 0.76 });
        g.weapons.switchWeapon("railgun", true);
        g.enemies.setModeRules({ type: "sniper" });
        g.hud.showBanner("狙击试炼 · 破云穿杨", "专精破云神臂炮（无限备弹），破心暴击记双倍进度！", false);
      } else if (this.modeId === "practice") {
        this.timeLeft = 0;
        this.targetCount = 0;
        g.player.practiceImmortal = true;
        g.player.qi = g.player.maxQi; // 入靶场即满气，随时体验 Q 泼墨江山与 E 瞬步
        g.weapons.setModeOverrides({ infiniteReserve: true });
        g.enemies.setModeRules({ type: "practice" });
        g.hud.showBanner("演武靶场 · 六兵自由试炼", "免伤无限备弹 · 实时测算 DPS · 按 H 轮流召唤饕餮 / 玄武 / 朱雀三首领！", false);
      } else {
        this.timeLeft = 0;
        this.targetCount = 0;
        g.enemies.setModeRules({ type: "endless" });
      }
    }
  }

  /** 返回 HUD 顶部模式目标徽章数据（null 表示无尽模式使用经典波次条即可） */
  getHudObjective() {
    if (!this.active || this.modeId === "endless") return null;
    if (this.modeId === "censer") {
      return {
        label: `守护香炉 · 第 ${Math.max(1, this.game.enemies.wave)}/3 波`,
        value: `${Math.max(0, Math.ceil(this.censerHp))} / ${this.censerMaxHp} HP`,
        ratio: Math.max(0, this.censerHp / this.censerMaxHp),
        urgent: this.censerHp < this.censerMaxHp * 0.35,
      };
    }
    if (this.modeId === "blitz") {
      return {
        label: `限时破阵 · 余 ${Math.ceil(Math.max(0, this.timeLeft))}s`,
        value: `斩获 ${this.progress} / ${this.targetCount}`,
        ratio: Math.min(1, this.progress / Math.max(1, this.targetCount)),
        urgent: this.timeLeft < 18,
      };
    }
    if (this.modeId === "sniper") {
      return {
        label: `狙击试炼 · 余 ${Math.ceil(Math.max(0, this.timeLeft))}s`,
        value: `狙杀积分 ${this.progress} / ${this.targetCount}`,
        ratio: Math.min(1, this.progress / Math.max(1, this.targetCount)),
        urgent: this.timeLeft < 20,
      };
    }
    if (this.modeId === "practice") {
      const nextLbl =
        this._nextPracticeBoss === "xuanwu" ? "玄武" : this._nextPracticeBoss === "zhuque" ? "朱雀" : "饕餮";
      return {
        label: `演武靶场 · 最高单击 ${this.practicePeakHit} | 按 H 召${nextLbl}`,
        value: `实时 DPS ${this.practiceDps}`,
        ratio: Math.min(1, this.practiceDps / 450),
        urgent: false,
      };
    }
    return null;
  }

  /** 记录靶场伤害采样并刷新 4 秒滑动窗口实时 DPS */
  recordPracticeDamage(dmg) {
    if (this.modeId !== "practice" || dmg <= 0) return;
    const now = performance.now() * 0.001;
    this.practiceSamples.push({ t: now, dmg });
    if (dmg > this.practicePeakHit) this.practicePeakHit = dmg;
    const cutoff = now - 4.0;
    while (this.practiceSamples.length > 0 && this.practiceSamples[0].t < cutoff) {
      this.practiceSamples.shift();
    }
    const total = this.practiceSamples.reduce((a, b) => a + b.dmg, 0);
    const span = Math.max(1.0, now - (this.practiceSamples[0]?.t ?? now));
    this.practiceDps = Math.round(total / span);
  }

  /** 演武靶场快捷键 H：轮流在庭院召唤三阶段饕餮 / 玄武首领用于试兵演练 */
  summonPracticeBoss() {
    if (this.modeId !== "practice" || !this.active) return false;
    const g = this.game;
    const curBoss = g.enemies.getActiveBoss();
    if (curBoss) {
      g.hud.pushFeed(`庭院中已有 ${curBoss.spec.name} 正在演练！`, "#e2b24e");
      return false;
    }
    const bossKey = this._nextPracticeBoss || "boss";
    const b = g.enemies.spawnEnemy(bossKey, g.player.pos);
    if (b) {
      this._nextPracticeBoss = bossKey === "boss" ? "xuanwu" : bossKey === "xuanwu" ? "zhuque" : "boss";
      g.sound.playWaveStart(true);
      if (bossKey === "zhuque") g.sound.playPhoenixCry(0);
      const isXw = bossKey === "xuanwu";
      const isZq = bossKey === "zhuque";
      g.hud.showBanner(
        isZq
          ? "靶场试炼 · 朱雀焚天明王降临"
          : isXw
            ? "靶场试炼 · 玄武镇海巨像降临"
            : "靶场试炼 · 饕餮镇世巨像降临",
        isZq
          ? "演练朱雀三阶段离火盾、焦土焚阵火圈与焚天凤翼火浪！"
          : isXw
            ? "演练玄武霜盾三阶段、寒霜震波减速与 E 瞬步破冰！"
            : "可自由演练三阶段破盾、陌刀弹反与绝技清场！",
        true
      );
      return true;
    }
    return false;
  }

  damageCenser(dmg) {
    if (this.finished || this.modeId !== "censer") return;
    this.censerHp = Math.max(0, this.censerHp - dmg);
    if (this.censerWarnCooldown <= 0) {
      this.censerWarnCooldown = 2.4;
      this.game.sound.playObjectiveWarning();
      this.game.hud.pushFeed(`警讯：镇阵香炉受袭！余 ${Math.ceil(this.censerHp)} HP`, "#d94624");
      this.game.hud.pushSubtitle("censer_hit", "警讯：镇阵青铜香炉正遭敌袭！", this.censerPos, this.game.player, true);
    }
    if (this.censerHp <= 0) {
      this.game.enemies.modeRules.censerAlive = false;
      this.game.particles.spawnExplosion(this.censerPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 2.5, 0xd43022);
      this.censerGroup.visible = false;
      this._finishMatch(false, "镇阵香炉已毁 · 守阵失利");
    }
  }

  /** 击杀回调：推进限时破阵与狙击试炼目标进度 */
  onEnemyKilled(res, isScoped = false) {
    if (!this.active || this.finished) return;
    if (this.modeId === "blitz") {
      this.progress += 1;
      if (res.isCrit) {
        this.timeLeft = Math.min(120, this.timeLeft + 2.0);
        this.game.hud.pushFeed("破心速斩 · 沙漏延展 +2.0s！", "#e2b24e");
      }
      if (this.progress >= this.targetCount) {
        const speedBonus = Math.round(this.timeLeft * 25);
        this.game.stats.score += 1200 + speedBonus;
        this.game.achievements.recordModeWin("blitz");
        this._finishMatch(true, `限时破阵大捷 · 结余 ${this.timeLeft.toFixed(1)}s（+${1200 + speedBonus} 分）`);
      }
    } else if (this.modeId === "sniper") {
      const gain = res.isCrit ? 2 : 1;
      this.progress += gain;
      if (isScoped) this.sniperScopedKills++;
      if (this.progress >= this.targetCount) {
        const bonus = 1500 + Math.round(this.timeLeft * 20);
        this.game.stats.score += bonus;
        this.game.achievements.recordModeWin("sniper");
        this._finishMatch(true, `神臂穿云大捷 · 狙击试炼通关（+${bonus} 分）`);
      }
    }
  }

  /** 清波回调：守护香炉守住第 3 波即大捷通关，否则正常进工坊 */
  onWaveCleared(clearedWave) {
    if (!this.active || this.finished) return false;
    this.game.achievements.recordWaveClear(clearedWave);
    if (this.modeId === "censer" && clearedWave >= 3) {
      const hpBonus = Math.round(this.censerHp * 1.5);
      this.game.stats.score += 1600 + hpBonus;
      this.game.achievements.recordModeWin("censer");
      this._finishMatch(true, `香炉永燃 · 守阵三波大捷（+${1600 + hpBonus} 分）`);
      return true; // 已拦截并结算胜利，无需打开工坊
    }
    return false;
  }

  update(dt, realDt=dt) {
    if (!this.active || this.finished) return;
    if (this.trial) {
      this.trial.update(realDt);
      return;
    }

    if (this.modeId === "censer" && this.censerGroup.visible) {
      if (this.censerAura) this.censerAura.rotation.z += dt * 1.4;
      if (this.censerWarnCooldown > 0) this.censerWarnCooldown -= dt;
      this.censerSmokeTimer -= dt;
      if (this.censerSmokeTimer <= 0) {
        this.censerSmokeTimer = 0.52;
        const p = this.censerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.95, (Math.random() - 0.5) * 0.4));
        this.game.particles.spawnInkMist(p, 0.52, 1.4, 0x1f6e72, 0.34);
      }
    }

    if (this.modeId === "practice") {
      const now = performance.now() * 0.001;
      const cutoff = now - 4.0;
      while (this.practiceSamples.length > 0 && this.practiceSamples[0].t < cutoff) {
        this.practiceSamples.shift();
      }
      if (this.practiceSamples.length === 0) this.practiceDps = 0;
    }

    if (this.modeId === "blitz" || this.modeId === "sniper") {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this._finishMatch(false, this.modeId === "blitz" ? "时辰已尽 · 破阵未竟" : "时辰已尽 · 试炼未竟");
      }
    }
  }

  _finishMatch(victory, subtitle) {
    if (this.finished) return;
    this.finished = true;
    const g = this.game;
    const acc = g.stats.shotsFired > 0 ? Math.round((g.stats.shotsHit / g.stats.shotsFired) * 100) : 0;
    g.combat.finishAndRecordMatch(acc, { victory, subtitle });
  }
}
