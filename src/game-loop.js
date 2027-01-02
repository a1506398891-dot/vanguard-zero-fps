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
    this.hitstopTimer = 0;
    this.lastScopeBlend = 0;
    this._focus = null;
    this._aimCheckAccum = .04;
    this._aimState = 0;
    this._running = false;
    this._bgDirty = true;
    this._bgResetCamera = true;
    this.worldRenderCount = 0;


    window.addEventListener("resize", () => this.requestBackgroundRender(this.game.mode === "menu"));
    if (this.game.pipeline) {
      this.game.pipeline.onContextRestored = () => this.requestBackgroundRender(this.game.mode === "menu");
    }
  }

  /** 请求在非战斗态按需重绘 1 帧 3D 山水背景（切图/调画质/resize 时触发，其余时刻 0 耗电） */
  requestBackgroundRender(resetMenuCamera = false) {
    this._bgDirty = true;
    if (resetMenuCamera) this._bgResetCamera = true;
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
    this.hitstopTimer = 0;
    this.lastScopeBlend = 0;
    this._focus = null;
    this._aimCheckAccum = .04;
    this._aimState = 0;
  }

  resetSlowMo() {
    this.slowMoTimer = 0;
    this.hitstopTimer = 0;
  }

  /** 世界微顿帧（Micro-Hitstop）：28~65ms 瞬凝敌军与特效、镜头仍保持 240 FPS 丝滑操控，凸显斩铁断金与破雷打击感 */
  triggerHitstop(duration = 0.038) {
    const g = this.game;
    if (!g.settings.slowMoEnabled) return;
    this.hitstopTimer = Math.max(this.hitstopTimer, Math.min(0.075, duration));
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
    const frameTime = this.clock.getDelta();
    const realDt = Math.min(frameTime, 0.05);

    if (g.mode === "playing") {
      // 击杀慢动作与斩铁微顿帧平滑过渡（玩家视角始终保持 240 FPS 丝滑响应，仅瞬凝世界敌军与粒子）
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - realDt);
        this.slowMoScale = THREE.MathUtils.lerp(this.slowMoScale, 0.28, Math.min(1, realDt * 22));
      } else {
        this.slowMoScale = THREE.MathUtils.lerp(this.slowMoScale, 1.0, Math.min(1, realDt * 9));
      }
      let worldDt = realDt * this.slowMoScale;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - realDt);
        worldDt = realDt * 0.04;
      }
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

      // 开镜状态下执行 <0.01ms 解析测距；非开镜状态 30Hz 轻量锁敌检测驱动准星微高亮
      let scopeRangeInfo = null;
      if (scopeBlend > 0.12) {
        scopeRangeInfo = g.combat.sampleScopeRange(g.player.getEyePosition(), g.player.getLookDirection());
        this._focus = scopeRangeInfo;
        this._aimState = scopeRangeInfo?.targetName ? (scopeRangeInfo.isCritAim ? 2 : 1) : 0;
      } else {
        this._aimCheckAccum += realDt;
        if (this._aimCheckAccum >= 0.033) {
          this._aimCheckAccum = 0;
          const info = g.combat.sampleScopeRange(g.player.getEyePosition(), g.player.getLookDirection());
          this._focus = info;
          this._aimState = info?.targetName ? (info.isCritAim ? 2 : 1) : 0;
        }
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
          this.triggerHitstop(0.060);
          g.hud.showBanner(title, desc, true);
          g.hud.pushSubtitle("boss_phase", title, g.enemies.getActiveBoss()?.group.position || null, g.player, true);
          g.achievements?.recordBossPhaseBreak();
        },
        onProjectileDeflected: (proj) => g.combat.onProjectileDeflected(proj),
        onDeflectedHit: (res, pt) => g.combat.onDeflectedHit(res, pt),
        onAudioCue: (key, label, pos, urgent) => g.hud.pushSubtitle(key, label, pos, g.player, urgent),
        onFireZoneSpawn: (pos, radius, warnDur, burnDur) => {
          g.mp?.broadcastVfx?.("firezone", {
            to: [Number(pos.x.toFixed(2)), Number(pos.y.toFixed(2)), Number(pos.z.toFixed(2))],
            radius,
            warnDur,
            burnDur,
          });
        },
        onWaveClear: (clearedWave) => {
          if (g.mp?.onHostCoopWaveClear(clearedWave)) return;
          if (!g.modes?.onWaveCleared(clearedWave)) {
            g.shop.open(clearedWave);
          }
        },
      });

      g.modes?.update(worldDt, realDt);
      g.hazards?.update(worldDt);
      g.mp?.update(worldDt);
      g.particles.update(worldDt, (p0, p1) => g.combat.rocketHitCheck(p0, p1), g.pipeline.camera.position);
      g.weather?.update(worldDt, g.player.pos);
      g.tutorial.update(realDt);
      g.touchControls?.syncLiveState?.();
      g.achievements?.update(realDt);
      g.hud.update(worldDt, realDt, g.player, g.weapons, g.enemies, g.stats, scopeBlend, slowMoBlend, scopeRangeInfo, {
        modeObjective: g.modes?.getHudObjective() || null,
        weatherLabel: g.weather?.getLabel() || "",
        censerPos: g.modes?.modeId === "censer" && g.modes.censerGroup?.visible ? g.modes.censerPos : null,
        jarPositions: g.hazards?.getActivePositions() || [],
        remotePlayers: g.mp?.isActive() ? g.mp.avatars.getRadarEntries() : [],
        blessings: g.blessings || {},
        styleRank: styleBuffs,
        aimState: this._aimState,
        focus: this._focus,
        frameTime,
      });

      const hpRatio = g.player.health / Math.max(1, g.player.maxHealth);
      const lowHpBlend = hpRatio < 0.45 ? THREE.MathUtils.clamp((0.45 - hpRatio) / 0.45, 0, 1) : 0;
      if (g.pipeline.landscape.scene.visible) g.pipeline.landscape.details.groundEnemies(g.enemies.enemies);
      g.pipeline.render(realDt, this.elapsed, scopeBlend, g.player.isSprinting, slowMoBlend, lowHpBlend);
      this.worldRenderCount++;
      g.pipeline.weaponPass.enabled = true;
    } else if (g.mode === "armory") {
      g.localHero?.setVisible(false);
      g.sound.setMusicState("explore", false);
      g.achievements?.update(realDt);
      g.armory.render(realDt);
    } else if (g.mode !== "loading") {
      // 菜单 / 暂停 / 工坊 / 设置 / 成就 / 风云榜 / 结算界面：
      // 彻底停用持续 3D 空转渲染（省电降温 0 GPU 占用），仅在切图/调画质/resize 时按需重绘 1 帧！
      const ducked = g.mode === "paused" || g.mode === "shop";
      g.sound.setMusicState(ducked ? g.sound.musicState : "explore", ducked);
      g.achievements?.update(realDt);
      if (this._bgDirty) {
        this._bgDirty = false;
        const isMenuLike =
          g.mode === "menu" ||
          g.mode === "settings" ||
          g.mode === "leaderboard" ||
          g.mode === "achievements" ||
          g.mode === "multiplayer";
        if (this._bgResetCamera && isMenuLike) {
          this._bgResetCamera = false;
          // 定格黄金山水画卷机位（正面远眺宋风主阁与层峦，零空转且三境构图一眼可辨）
          const camera = g.pipeline.camera;
          camera.position.set(11, 7.2, 21.5);
          camera.lookAt(0, 6.5, 0);
          if (g.activeMapId==="gate") {
            camera.position.set(4,5.6,11);
            camera.lookAt(0,7.9,-29);
          }
          if (camera.aspect > 1.1) camera.rotateY(Math.atan(camera.aspect * .32));
        }
        const prevWp = g.pipeline.weaponPass.enabled;
        if (isMenuLike) g.pipeline.weaponPass.enabled = false;
        g.pipeline.render(0.016, this.elapsed, 0, false, 0);
        this.worldRenderCount++;
        g.pipeline.weaponPass.enabled = prevWp;
      }
    }
  }
}
