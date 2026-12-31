import * as THREE from "three";

/**
 * 实时帧循环与时间缩放调度器
 * 负责主渲染循环、残墨慢动作过渡、低血量晕墨权重计算以及菜单/兵器谱/实战三态切换调度
 */
export class GameLoop {
  constructor(game) {
    this.game = game;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.lastScopeBlend = 0;
    this._running = false;
  }

  start() {
    if (this._running) return;
    this._running = true;
    this.clock.getDelta();
    this._tick();
  }

  resetMatchTimers() {
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.lastScopeBlend = 0;
  }

  resetSlowMo() {
    this.slowMoTimer = 0;
  }

  triggerSlowMo(duration = 0.36) {
    const g = this.game;
    if (!g.settings.slowMoEnabled) return;
    if (this.slowMoTimer <= 0.05) g.sound.playSlowMoPulse();
    this.slowMoTimer = Math.max(this.slowMoTimer, duration);
  }

  _tick() {
    requestAnimationFrame(() => this._tick());
    const g = this.game;
    const realDt = Math.min(this.clock.getDelta(), 0.05);

    if (g.mode === "playing") {
      // 击杀慢动作时间缩放平滑过渡（保持玩家视角流畅，减缓世界弹道/爆炸/机关倒飞）
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - realDt);
        this.slowMoScale = THREE.MathUtils.lerp(this.slowMoScale, 0.28, Math.min(1, realDt * 22));
      } else {
        this.slowMoScale = THREE.MathUtils.lerp(this.slowMoScale, 1.0, Math.min(1, realDt * 9));
      }
      const worldDt = realDt * this.slowMoScale;
      const slowMoBlend = THREE.MathUtils.clamp((1.0 - this.slowMoScale) / 0.72, 0, 1);
      this.elapsed += worldDt;

      // 三段动态五声国风配乐状态实时联动（探索 / 交战 / 首领）
      const activeBoss = g.enemies.getActiveBoss();
      const targetBgm = activeBoss ? "boss" : g.enemies.enemies.length > 0 || g.enemies.waveActive ? "combat" : "explore";
      g.sound.setMusicState(targetBgm, false);

      g.styleRank?.update(realDt);
      const styleBuffs = g.styleRank?.getBuffs?.() || null;
      if (g.player) g.player.styleMoveMult = styleBuffs?.moveMult || 1.0;
      if (g.weapons) g.weapons.styleReloadMult = styleBuffs?.reloadMult || 1.0;

      g.player.update(realDt * (0.55 + 0.45 * this.slowMoScale), this.lastScopeBlend);
      const scopeBlend = g.weapons.update(realDt, g.player, g.pipeline, (cfg, spread, dmg) =>
        g.combat.handlePlayerShot(cfg, spread, dmg)
      );
      this.lastScopeBlend = scopeBlend;

      // 第一人称精雕双手 ↔ 第三人称越肩墨影侠客实时同步（开镜时自动切回光学镜视角）
      const showThirdPerson = Boolean(g.player.thirdPerson && scopeBlend < 0.25);
      g.localHero?.setVisible(showThirdPerson);
      if (showThirdPerson) {
        g.localHero.update(realDt, g.player, g.weapons);
      }
      g.pipeline.weaponPass.enabled = !showThirdPerson;

      // 开镜状态下执行 <0.01ms 解析测距
      let scopeRangeInfo = null;
      if (scopeBlend > 0.12) {
        scopeRangeInfo = g.combat.sampleScopeRange(g.player.getEyePosition(), g.player.getLookDirection());
      }

      g.enemies.update(worldDt, g.player, g.weapons, {
        onPlayerHit: (dmg, src) => g.combat.onPlayerHit(dmg, src),
        coopTargets: g.mp?.getCoopAllyTargets?.() || [],
        onCoopAllyHit: (allyId, dmg, src) => g.mp?.forwardCoopEnemyDamage?.(allyId, dmg, src),
        onPickup: (msg, col) => g.hud.pushFeed(msg, col),
        onWaveBanner: (wave, isBoss, count) => {
          const cyc = Math.floor(wave / 3) % 3;
          const bossLabel = cyc === 0 ? "朱雀焚天明王降临" : cyc === 2 ? "玄武镇海巨像降临" : "饕餮镇世巨像降临";
          g.hud.showBanner(
            isBoss ? `警讯：第 ${wave} 波 · ${bossLabel}` : `第 ${wave} 波 机关神兽来袭`,
            `侦得 ${count} 尊敌方机关神兽踏入阵中`,
            isBoss
          );
        },
        onBossPhase: (phase, title, desc) => {
          g.hud.showBanner(title, desc, true);
          g.hud.pushSubtitle("boss_phase", title, g.enemies.getActiveBoss()?.group.position || null, g.player, true);
          g.achievements?.recordBossPhaseBreak();
        },
        onProjectileDeflected: (proj) => g.combat.onProjectileDeflected(proj),
        onDeflectedHit: (res, pt) => g.combat.onDeflectedHit(res, pt),
        onAudioCue: (key, label, pos, urgent) => g.hud.pushSubtitle(key, label, pos, g.player, urgent),
        onWaveClear: (clearedWave) => {
          if (g.mp?.onHostCoopWaveClear(clearedWave)) return;
          if (!g.modes?.onWaveCleared(clearedWave)) {
            g.shop.open(clearedWave);
          }
        },
      });

      g.modes?.update(worldDt);
      g.hazards?.update(worldDt);
      g.mp?.update(worldDt);
      g.particles.update(worldDt, (p0, p1) => g.combat.rocketHitCheck(p0, p1), g.pipeline.camera.position);
      g.weather?.update(worldDt, g.player.pos);
      g.tutorial.update(realDt);
      g.achievements?.update(realDt);
      g.hud.update(worldDt, realDt, g.player, g.weapons, g.enemies, g.stats, scopeBlend, slowMoBlend, scopeRangeInfo, {
        modeObjective: g.modes?.getHudObjective() || null,
        weatherLabel: g.weather?.getLabel() || "",
        censerPos: g.modes?.modeId === "censer" && g.modes.censerGroup?.visible ? g.modes.censerPos : null,
        jarPositions: g.hazards?.getActivePositions() || [],
        remotePlayers: g.mp?.isActive() ? g.mp.avatars.getRadarEntries() : [],
        blessings: g.blessings || {},
        styleRank: styleBuffs,
      });

      const hpRatio = g.player.health / Math.max(1, g.player.maxHealth);
      const lowHpBlend = hpRatio < 0.45 ? THREE.MathUtils.clamp((0.45 - hpRatio) / 0.45, 0, 1) : 0;
      g.pipeline.render(realDt, this.elapsed, scopeBlend, g.player.isSprinting, slowMoBlend, lowHpBlend);
      g.pipeline.weaponPass.enabled = true;
    } else if (g.mode === "armory") {
      g.localHero?.setVisible(false);
      g.sound.setMusicState("explore", false);
      g.achievements?.update(realDt);
      g.armory.render(realDt);
    } else if (g.mode !== "loading") {
      // 卷首/暂停/商店/设置界面背后的实时宋风山水环绕镜头与柔和配乐衰减
      const ducked = g.mode === "paused" || g.mode === "shop";
      g.sound.setMusicState(ducked ? g.sound.musicState : "explore", ducked);
      this.elapsed += realDt;
      const ang = this.elapsed * 0.14;
      g.pipeline.camera.position.set(
        Math.sin(ang) * 23,
        8.8 + Math.sin(this.elapsed * 0.4) * 1.4,
        Math.cos(ang) * 23
      );
      g.pipeline.camera.lookAt(0, 3.6, 0);
      g.pipeline.weaponPass.enabled = false;
      g.particles.update(realDt);
      g.weather?.update(realDt);
      g.achievements?.update(realDt);
      g.pipeline.render(realDt, this.elapsed, 0, false, 0);
      g.pipeline.weaponPass.enabled = true;
    }
  }
}
