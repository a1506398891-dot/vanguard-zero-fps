import { formatKeyCode, BLESSINGS } from "./config.js";

/**
 * VANGUARD ZERO — 增强版战术 HUD
 * 新增：360° 受击方向红色弧线指示器、4 种自定义准星样式与颜色、4 槽武器栏、信用点 CR、慢动作提示、新手交互引导
 */
export class HUDManager {
  constructor() {
    this.el = {
      hud: document.getElementById("hud"),
      hpBar: document.getElementById("hp-fill"),
      hpText: document.getElementById("hp-text"),
      shieldBar: document.getElementById("shield-fill"),
      shieldText: document.getElementById("shield-text"),
      dashBar: document.getElementById("dash-fill"),
      dashText: document.getElementById("dash-text"),
      artBar: document.getElementById("art-fill"),
      artText: document.getElementById("art-text"),
      artWrap: document.getElementById("art-pill-wrap"),
      qiBar: document.getElementById("qi-fill"),
      qiText: document.getElementById("qi-text"),
      qiWrap: document.getElementById("qi-pill-wrap"),
      stylePanel: document.getElementById("style-rank-panel"),
      styleSeal: document.getElementById("style-seal"),
      styleId: document.getElementById("style-rank-id"),
      styleName: document.getElementById("style-rank-name"),
      stylePerk: document.getElementById("style-rank-perk"),
      styleFill: document.getElementById("style-bar-fill"),
      styleTags: document.getElementById("style-tags"),
      ammoCur: document.getElementById("ammo-cur"),
      ammoRes: document.getElementById("ammo-res"),
      ammoTicks: document.getElementById("ammo-ticks"),
      focus: document.getElementById("target-focus"),
      focusLabel: document.querySelector("#target-focus b"),
      focusRange: document.querySelector("#target-focus span"),
      focusLife: document.querySelector("#target-focus i"),
      weaponName: document.getElementById("weapon-name"),
      reloadBarWrap: document.getElementById("reload-bar-wrap"),
      reloadBarFill: document.getElementById("reload-bar-fill"),
      lowAmmoHint: document.getElementById("low-ammo-hint"),
      blessingStrip: document.getElementById("blessing-hud-strip"),
      waveNum: document.getElementById("wave-num"),
      enemiesLeft: document.getElementById("enemies-left"),
      scoreVal: document.getElementById("score-val"),
      creditsVal: document.getElementById("credits-val"),
      killsVal: document.getElementById("kills-val"),
      fpsVal: document.getElementById("fps-val"),
      crosshair: document.getElementById("crosshair"),
      hitmarker: document.getElementById("hitmarker"),
      scopeOverlay: document.getElementById("scope-overlay"),
      scopeTag: document.getElementById("scope-tag"),
      scopeDist: document.getElementById("scope-dist"),
      scopeBreathLabel: document.getElementById("scope-breath-label"),
      scopeBreathFill: document.getElementById("scope-breath-fill"),
      damageArcWrap: document.getElementById("damage-arc-wrap"),
      calliPopups: document.getElementById("calligraphy-popups"),
      streakSeal: document.getElementById("streak-seal"),
      invulnTag: document.getElementById("invuln-tag"),
      slowmoTag: document.getElementById("slowmo-tag"),
      alert: document.getElementById("thunder-alert"),
      bossWrap: document.getElementById("boss-bar-wrap"),
      bossFill: document.getElementById("boss-bar-fill"),
      bossName: document.getElementById("boss-name"),
      bossWeakpoint: document.getElementById("boss-weakpoint"),
      modeObjWrap: document.getElementById("mode-objective"),
      modeObjLabel: document.getElementById("mode-obj-label"),
      modeObjVal: document.getElementById("mode-obj-val"),
      modeObjFill: document.getElementById("mode-obj-fill"),
      weatherTag: document.getElementById("weather-tag"),
      audioSubtitles: document.getElementById("audio-subtitles"),
      banner: document.getElementById("wave-banner"),
      killfeed: document.getElementById("killfeed"),
      damagePopups: document.getElementById("damage-popups"),
      radarCanvas: document.getElementById("radar-canvas"),
      slots: {
        rifle: document.getElementById("slot-1"),
        railgun: document.getElementById("slot-2"),
        shotgun: document.getElementById("slot-3"),
        rocket: document.getElementById("slot-4"),
        modao: document.getElementById("slot-5"),
        crossbow: document.getElementById("slot-6"),
      },
      tutorialBox: document.getElementById("tutorial-box"),
      tutorialText: document.getElementById("tutorial-text"),
      tutorialStep: document.getElementById("tutorial-step"),
    };

    this.radarCtx = this.el.radarCanvas.getContext("2d");
    this.hitTimer = 0;
    this.bannerTimer = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fpsDisplay = 60;
    this.colorblindMode = false;
    this.audioSubtitlesEnabled = false;
    this._subtitleThrottle = new Map();
    this._lastBlessingsKey = "";
    // 脏检查缓存与 30Hz 雷达重绘节流，避免 240 FPS 下每帧无谓重算浏览器样式与重画小地图
    this._domCache = {};
    this._radarAccum = 0.05;
    this._radarDraws = 0;

    // 预分配 12 个复用伤害数字 DOM 池
    this.dmgPool = [];
    this.dmgCursor = 0;
    for (let i = 0; i < 12; i++) {
      const span = document.createElement("div");
      span.className = "dmg-pop";
      span.style.opacity = "0";
      this.el.damagePopups.appendChild(span);
      this.dmgPool.push({ el: span, life: 0, maxLife: 0.65, x: 0, y: 0 });
    }

    // 预分配 8 个复用书法击杀飞字池（斩 / 破 / 绝，零 GC！）
    this.calliPool = [];
    this.calliCursor = 0;
    if (this.el.calliPopups) {
      for (let i = 0; i < 8; i++) {
        const el = document.createElement("div");
        el.className = "calli-word";
        el.style.opacity = "0";
        this.el.calliPopups.appendChild(el);
        this.calliPool.push({ el, life: 0, maxLife: 0.92, x: 0, y: 0, rot: 0 });
      }
    }
    this.streakSealTimer = 0;

    // 预分配 4 个毛笔枯笔飞白朱砂受击方向弧池（SVG 笔触代替生硬圆弧！）
    this.dirArcs = [];
    this.dirCursor = 0;
    const brushArcSvg = `
      <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 46 36 C 72 13, 128 13, 154 36 C 145 43, 134 33, 122 28 C 106 23, 94 23, 78 28 C 66 33, 56 42, 46 36 Z" fill="#c92820" opacity="0.95"/>
        <path d="M 58 29 C 82 17, 118 17, 144 30" stroke="#7a120e" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="16 5 28 4 12" opacity="0.82"/>
        <circle cx="40" cy="40" r="2.6" fill="#c92820" opacity="0.78"/>
        <circle cx="161" cy="40" r="2.0" fill="#c92820" opacity="0.70"/>
      </svg>`;
    if (this.el.damageArcWrap) {
      for (let i = 0; i < 4; i++) {
        const arc = document.createElement("div");
        arc.className = "dmg-arc";
        arc.innerHTML = brushArcSvg;
        arc.style.opacity = "0";
        this.el.damageArcWrap.appendChild(arc);
        this.dirArcs.push({ el: arc, life: 0, maxLife: 0.92, srcPos: null });
      }
    }
  }

  setVisible(show) {
    this.el.hud.classList.toggle("hidden", !show);
    if (!show) { this.el.focus.classList.add("hidden"); this._domCache.focusVisible = false; }
  }

  /** 无障碍色弱模式：切换罗盘与受击指示为高对比琥珀橙 + 钴蓝配色 */
  setColorblindMode(enabled) {
    this.colorblindMode = Boolean(enabled);
  }

  /** 开启/关闭无障碍音效方向字幕 */
  setAudioSubtitles(enabled) {
    this.audioSubtitlesEnabled = Boolean(enabled);
    if (this.el.audioSubtitles) {
      this.el.audioSubtitles.classList.toggle("hidden", !this.audioSubtitlesEnabled);
      if (!this.audioSubtitlesEnabled) this.el.audioSubtitles.innerHTML = "";
    }
  }

  /** 计算声源相对玩家朝向的八方位角并输出无障碍音效方向字幕（内置节流防刷屏） */
  pushSubtitle(key, label, sourceWorldPos = null, player = null, urgent = false) {
    if (!this.audioSubtitlesEnabled || !this.el.audioSubtitles) return;
    const now = performance.now() * 0.001;
    const last = this._subtitleThrottle.get(key) || 0;
    if (now - last < (urgent ? 0.45 : 0.72)) return;
    this._subtitleThrottle.set(key, now);

    let dirTag = "全域";
    if (sourceWorldPos && player) {
      const dx = sourceWorldPos.x - player.pos.x;
      const dz = sourceWorldPos.z - player.pos.z;
      const cosY = Math.cos(player.yaw);
      const sinY = Math.sin(player.yaw);
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const deg = ((Math.atan2(rx, -rz) * 180) / Math.PI + 360) % 360;
      const sectors = ["正前 ↑", "右前 ↗", "右侧 →", "右后 ↘", "后方 ↓", "左后 ↙", "左侧 ←", "左前 ↖"];
      dirTag = sectors[Math.round(deg / 45) % 8];
    }

    const row = document.createElement("div");
    row.className = `sub-item ${urgent ? "urgent" : ""}`;
    row.innerHTML = `<span class="sub-dir">[${dirTag}]</span><span>${label}</span>`;
    this.el.audioSubtitles.appendChild(row);
    while (this.el.audioSubtitles.children.length > 3) {
      this.el.audioSubtitles.removeChild(this.el.audioSubtitles.firstChild);
    }
    setTimeout(() => row.remove(), 2200);
  }

  /** 应用自定义准星样式 (cross/dot/circle/tactical) 与颜色 */
  applyCrosshairSettings(style, color) {
    const ch = this.el.crosshair;
    if (!ch) return;
    ch.dataset.style = style || "cross";
    ch.style.setProperty("--ch-color", color || "#c92820");
  }

  /** 同步自定义快捷键标签到武器栏 */
  syncKeyHints(keys) {
    const pairs = [
      ["rifle", keys.weapon1],
      ["railgun", keys.weapon2],
      ["shotgun", keys.weapon3],
      ["rocket", keys.weapon4],
      ["modao", keys.weapon5],
      ["crossbow", keys.weapon6],
    ];
    for (const [id, code] of pairs) {
      const slot = this.el.slots[id];
      const kbd = slot?.querySelector("kbd");
      if (kbd) kbd.textContent = formatKeyCode(code);
    }
  }

  /** 触发受击方向指示弧 (记录攻击者世界坐标，每帧随玩家视角实时旋转指向!) */
  triggerDamageIndicator(sourceWorldPos) {
    if (!sourceWorldPos || !this.dirArcs.length) return;
    const slot = this.dirArcs[this.dirCursor % this.dirArcs.length];
    this.dirCursor++;
    slot.srcPos = sourceWorldPos.clone();
    slot.life = slot.maxLife;
    slot.el.style.opacity = "1";
  }

  triggerHitmarker(isCrit = false, killed = false) {
    this.hitTimer = killed ? 0.25 : 0.14;
    this.hitDuration = this.hitTimer;
    this.el.hitmarker.classList.remove("hidden", "crit", "kill");
    if (isCrit) this.el.hitmarker.classList.add("crit");
    if (killed) this.el.hitmarker.classList.add("kill");
  }

  showBanner(title, subtitle = "", isBoss = false) {
    this.el.banner.innerHTML = `<div class="banner-title ${isBoss ? "boss" : ""}">${title}</div><div class="banner-sub">${subtitle}</div>`;
    this.el.banner.classList.remove("hidden");
    this.bannerTimer = 3.0;
  }

  clearBanner() {
    this.bannerTimer = 0;
    this.el.banner?.classList.add("hidden");
  }

  pushFeed(text, color = "#c92820") {
    const item = document.createElement("div");
    item.className = "feed-item";
    item.style.borderLeftColor = color;
    item.textContent = text;
    this.el.killfeed.appendChild(item);
    while (this.el.killfeed.children.length > 5) {
      this.el.killfeed.removeChild(this.el.killfeed.firstChild);
    }
    setTimeout(() => item.remove(), 3400);
  }

  spawnDamageNumber(worldPos, camera, damage, isCrit) {
    const proj = worldPos.clone().project(camera);
    if (proj.z > 1) return;
    const x = (proj.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 26;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight - 12;
    const slot = this.dmgPool[this.dmgCursor % this.dmgPool.length];
    this.dmgCursor++;
    slot.x = x;
    slot.y = y;
    slot.life = slot.maxLife;
    slot.el.textContent = isCrit ? `${damage}!` : `${damage}`;
    slot.el.className = isCrit ? "dmg-pop crit" : "dmg-pop";
    slot.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    slot.el.style.opacity = "1";
  }

  /** 击杀瞬间在神兽投影位置弹出书法毛笔大字：斩 / 破 / 绝 */
  spawnCalligraphyWord(worldPos, camera, char = "斩", variant = "zhan") {
    if (!this.calliPool.length) return;
    const proj = worldPos.clone().project(camera);
    if (proj.z > 1) return;
    const x = Math.max(80, Math.min(window.innerWidth - 120, (proj.x * 0.5 + 0.5) * window.innerWidth - 28));
    const y = Math.max(90, Math.min(window.innerHeight - 140, (-proj.y * 0.5 + 0.5) * window.innerHeight - 36));
    const slot = this.calliPool[this.calliCursor % this.calliPool.length];
    this.calliCursor++;
    slot.x = x;
    slot.y = y;
    slot.rot = (Math.random() - 0.5) * 14;
    slot.life = slot.maxLife;
    slot.el.textContent = char;
    slot.el.className = variant === "jue" ? "calli-word jue" : variant === "po" ? "calli-word po" : "calli-word";
    slot.el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.42) rotate(${slot.rot}deg)`;
    slot.el.style.opacity = "1";
  }

  /** 连斩 >= 2 叠加正红朱砂篆印（双斩 / 三绝 / 四破 / 五连神锋 / 无双） */
  showStreakSeal(streak) {
    if (!this.el.streakSeal || streak < 2) return;
    const labels = { 2: "双斩", 3: "三绝", 4: "四破", 5: "五连神锋" };
    const text = labels[streak] || `无双 · ${streak}连`;
    this.el.streakSeal.textContent = text;
    this.el.streakSeal.classList.remove("hidden");
    // 重新触发盖印动画
    this.el.streakSeal.style.animation = "none";
    void this.el.streakSeal.offsetWidth;
    this.el.streakSeal.style.animation = "";
    this.streakSealTimer = 2.2;
  }

  setTutorial(stepLabel, text, visible) {
    if (!this.el.tutorialBox) return;
    this.el.tutorialBox.classList.toggle("hidden", !visible);
    if (visible) {
      if (this.el.tutorialStep) this.el.tutorialStep.textContent = stepLabel;
      if (this.el.tutorialText) this.el.tutorialText.innerHTML = text;
    }
  }

  _setText(key, el, val) {
    if (!el) return;
    const str = String(val);
    if (this._domCache[key] !== str) {
      this._domCache[key] = str;
      el.textContent = str;
    }
  }

  _setWidth(key, el, pctStr) {
    if (!el) return;
    if (this._domCache[key] !== pctStr) {
      this._domCache[key] = pctStr;
      el.style.width = pctStr;
    }
  }

  update(dt, realDt, player, weapons, enemies, stats, scopeBlend, slowMoBlend = 0, scopeRangeInfo = null, extra = null) {
    this.fpsAccum += extra?.frameTime ?? realDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.fpsDisplay = Math.round(this.fpsFrames / this.fpsAccum);
      this._setText("fps", this.el.fpsVal, `${this.fpsDisplay} FPS`);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // 生命、护盾与开局 3 秒护体罡气无敌提示（全部走脏检查缓存，数值不变零 DOM 写入！）
    const hpPct = `${Math.max(0, (player.health / Math.max(1, player.maxHealth)) * 100).toFixed(1)}%`;
    const shdPct = `${Math.max(0, (player.shield / Math.max(1, player.maxShield)) * 100).toFixed(1)}%`;
    this._setWidth("hpW", this.el.hpBar, hpPct);
    this._setText("hpT", this.el.hpText, `${Math.ceil(player.health)}/${player.maxHealth}`);
    this._setWidth("shdW", this.el.shieldBar, shdPct);
    this._setText("shdT", this.el.shieldText, `${Math.ceil(player.shield)}/${player.maxShield}`);
    if (this.el.invulnTag) {
      const inv = player.spawnInvulnTimer > 0.02;
      const chill = !inv && (player.chillTimer || 0) > 0.02;
      const tagState = inv ? 1 : chill ? 2 : 0;
      if (this._domCache.invState !== tagState) {
        this._domCache.invState = tagState;
        this.el.invulnTag.classList.toggle("hidden", tagState === 0);
        this.el.invulnTag.classList.toggle("chill", tagState === 2);
      }
      if (inv) {
        this._setText("invT", this.el.invulnTag, `护体罡气无敌 · ${player.spawnInvulnTimer.toFixed(1)}s`);
      } else if (chill) {
        this._setText("invT", this.el.invulnTag, `玄武寒霜迟缓 ${player.chillTimer.toFixed(1)}s · 按 E 瞬步破冰`);
      }
    }

    // 墨影瞬步（E 冷却）、兵锋秘式（F 专属绝招冷却）与墨韵绝技（Q 泼墨江山气槽）实时显示
    if (this.el.dashBar && this.el.dashText) {
      const cd = player.dashCooldown || 0;
      const maxCd = player.dashMaxCooldown || 2.8;
      const readyPct = cd <= 0.01 ? 100 : Math.round((1 - cd / maxCd) * 100);
      this._setWidth("dashW", this.el.dashBar, `${readyPct}%`);
      this._setText("dashT", this.el.dashText, cd <= 0.01 ? "E 瞬步就绪" : `瞬步 ${cd.toFixed(1)}s`);
    }
    if (this.el.artBar && this.el.artText) {
      const art = weapons.getArtSpec?.(weapons.currentId);
      const acd = weapons.artCooldown || 0;
      const amax = weapons.artMaxCooldown || art?.cooldown || 5.5;
      const aPct = acd <= 0.01 ? 100 : Math.round((1 - acd / amax) * 100);
      this._setWidth("artW", this.el.artBar, `${aPct}%`);
      const aReady = acd <= 0.01;
      this._setText("artT", this.el.artText, aReady ? `F ${art?.name || "兵锋秘式"}` : `秘式 ${acd.toFixed(1)}s`);
      if (this._domCache.artReady !== aReady) {
        this._domCache.artReady = aReady;
        this.el.artWrap?.classList.toggle("ready", aReady);
      }
    }
    if (this.el.qiBar && this.el.qiText) {
      const pct = Math.min(100, Math.round(((player.qi || 0) / (player.maxQi || 100)) * 100));
      this._setWidth("qiW", this.el.qiBar, `${pct}%`);
      const ready = pct >= 100;
      this._setText("qiT", this.el.qiText, ready ? "Q 泼墨江山!" : `墨韵 ${pct}%`);
      if (this._domCache.qiReady !== ready) {
        this._domCache.qiReady = ready;
        this.el.qiWrap?.classList.toggle("ready", ready);
      }
    }

    // 第 15 轮 · 水墨画境评阶（脏检查仅在数值或招式标签变化时更新 DOM，零帧耗！）
    if (this.el.stylePanel) {
      const sr = extra?.styleRank || null;
      const showSr = Boolean(sr && sr.active);
      if (showSr !== this._lastStyleShow) {
        this._lastStyleShow = showSr;
        this.el.stylePanel.classList.toggle("hidden", !showSr);
      }
      if (showSr) {
        if (sr.rankId !== this._lastStyleId) {
          this._lastStyleId = sr.rankId;
          this.el.stylePanel.style.setProperty("--style-c", sr.color);
          this.el.stylePanel.style.setProperty("--style-glow", sr.glow);
          this.el.stylePanel.classList.toggle("rank-s", sr.rankId === "S");
          if (this.el.styleSeal) this.el.styleSeal.textContent = sr.stamp;
          if (this.el.styleId) this.el.styleId.textContent = sr.rankId;
          if (this.el.styleName) this.el.styleName.textContent = sr.rankName;
          if (this.el.stylePerk) this.el.stylePerk.textContent = sr.perk;
        }
        const pct = Math.round(sr.progress * 100);
        if (pct !== this._lastStylePct) {
          this._lastStylePct = pct;
          if (this.el.styleFill) this.el.styleFill.style.width = `${pct}%`;
        }
        if (this.el.styleSeal) {
          const sc = Number((1.0 + Math.min(0.24, (sr.pulse || 0) * 0.18)).toFixed(2));
          if (sc !== this._lastStyleScale) {
            this._lastStyleScale = sc;
            this.el.styleSeal.style.transform = `scale(${sc})`;
          }
        }
        if (this.el.styleTags) {
          const tKey = sr.recentTags.map((t) => t.text).join("|");
          if (tKey !== this._lastStyleTagsKey) {
            this._lastStyleTagsKey = tKey;
            this.el.styleTags.innerHTML = sr.recentTags
              .map((t) => `<span class="style-tag-item" style="color:${t.color}">${t.text}</span>`)
              .join("");
          }
        }
      }
    }
    const cfg = weapons.config;
    const st = weapons.state;
    const maxMag = weapons.getMagSize();
    const ticks = this.el.ammoTicks;
    if (this._domCache.mag !== maxMag || this._domCache.tickAmmo !== st.ammo || this._domCache.melee !== !!cfg.isMelee) {
      ticks.classList.toggle("hidden", !!cfg.isMelee);
      if (!cfg.isMelee) {
        ticks.style.setProperty("--step", (100/Math.max(maxMag,1))+"%");
        ticks.style.setProperty("--fill", Math.min(100,100*st.ammo/Math.max(maxMag,1))+"%");
        ticks.classList.toggle("low", st.ammo <= Math.ceil(maxMag*.25));
      }
      this._domCache.tickAmmo = st.ammo;
      this._domCache.mag = maxMag;
      this._domCache.melee = !!cfg.isMelee;
    }
    // 只显示准星射线首先命中的存活目标。遮挡物、移开准星和死亡立即取消。
    const aim = extra?.focus;
    const visible = !!(aim?.enemy?.alive && !aim.enemy.spec.isBoss && scopeBlend < .12);
    if (visible !== this._domCache.focusVisible) {
      this.el.focus.classList.toggle("hidden", !visible);
      this._domCache.focusVisible = visible;
    }
    if (visible) {
      const hp = Math.max(0,aim.enemy.hp / Math.max(1,aim.enemy.maxHp));
      this._setText("focusN",this.el.focusLabel,aim.targetName);
      this._setText("focusD",this.el.focusRange,(aim.isCritAim ? "破心 · " : "")+Math.round(aim.dist)+" 米");
      this._setWidth("focusH",this.el.focusLife,(hp*100).toFixed(1)+"%");
      this.el.focus.classList.toggle("weak",!!aim.isCritAim);
    }
    this._setText("wName", this.el.weaponName, cfg.name);
    if (cfg.isMelee) {
      this._setText("ammoC", this.el.ammoCur, "∞");
      if (this._domCache.ammoLow !== false) {
        this._domCache.ammoLow = false;
        this.el.ammoCur.classList.remove("low");
      }
      this._setText("ammoR", this.el.ammoRes, weapons.isGuarding() ? "横刀格挡弹反中" : "左斩 · 右挡弹反");
    } else {
      this._setText("ammoC", this.el.ammoCur, st.ammo);
      const isLow = st.ammo <= Math.ceil(maxMag * 0.25);
      if (this._domCache.ammoLow !== isLow) {
        this._domCache.ammoLow = isLow;
        this.el.ammoCur.classList.toggle("low", isLow);
      }
      this._setText("ammoR", this.el.ammoRes, weapons.modeOverrides?.infiniteReserve ? "/ ∞" : `/ ${st.reserve}`);
    }

    if (this._domCache.activeSlot !== weapons.currentId) {
      this._domCache.activeSlot = weapons.currentId;
      for (const [id, el] of Object.entries(this.el.slots)) {
        if (el) el.classList.toggle("active", weapons.currentId === id);
      }
    }

    // 换弹条与弹尽提示
    if (this._domCache.reloading !== weapons.reloading) {
      this._domCache.reloading = weapons.reloading;
      this.el.reloadBarWrap.classList.toggle("hidden", !weapons.reloading);
    }
    if (weapons.reloading) {
      this._setWidth("relW", this.el.reloadBarFill, `${Math.min(100, weapons.reloadProgress * 100).toFixed(1)}%`);
    }
    if (this.el.lowAmmoHint) {
      const showEmpty = !cfg.isMelee && !weapons.reloading && st.ammo === 0;
      if (this._domCache.showEmpty !== showEmpty) {
        this._domCache.showEmpty = showEmpty;
        this.el.lowAmmoHint.classList.toggle("hidden", !showEmpty);
      }
      if (showEmpty) {
        this._setText("emptyT", this.el.lowAmmoHint, st.reserve > 0 ? "弹尽 · 按 R 装填弹匣" : "备弹耗尽 · 切换其他兵器");
      }
    }

    // 实战四象赐福徽标条（脏检查仅在请符变更时写入 DOM，0 帧耗！）
    if (this.el.blessingStrip && extra?.blessings) {
      const entries = Object.entries(extra.blessings).filter(([, v]) => v > 0);
      const key = entries.map(([k, v]) => `${k}:${v}`).join(",");
      if (key !== this._lastBlessingsKey) {
        this._lastBlessingsKey = key;
        this.el.blessingStrip.classList.toggle("hidden", entries.length === 0);
        this.el.blessingStrip.innerHTML = entries
          .map(([id, cnt]) => {
            const def = BLESSINGS.find((b) => b.id === id);
            if (!def) return "";
            return `<span class="bl-mini-seal" style="--bl-c:${def.color}" title="${def.name}：${def.desc}"><b>${def.icon}</b>${cnt > 1 ? `×${cnt}` : ""}</span>`;
          })
          .join("");
      }
    }

    // 波次 / 剩余敌数 / 分数 / 信用点（脏检查避免 240 FPS 重复写 DOM）
    const leftCount = enemies.enemies.length + enemies.pendingSpawns.length;
    const trial=enemies.modeRules?.trial;
    this._setText("waveN", this.el.waveNum, trial ? trial.label : `第 ${Math.max(1, enemies.wave)} 波`);
    document.getElementById("hud").classList.toggle("trial", Boolean(trial));
    this._setText("eLeft", this.el.enemiesLeft, leftCount);
    this._setText("scoreV", this.el.scoreVal, stats.score.toLocaleString());
    this._setText("credV", this.el.creditsVal, `${stats.credits} CR`);
    this._setText("killV", this.el.killsVal, stats.kills);

    // 准星锁敌态微高亮（30Hz 解析检测直传，瞄准敌军/弱点即时给手感反馈！）
    const aimState = extra?.aimState || 0; // 0=无目标, 1=锁定敌军, 2=锁定弱点破心
    if (this._domCache.aimState !== aimState) {
      this._domCache.aimState = aimState;
      this.el.crosshair.classList.toggle("on-target", aimState >= 1);
      this.el.crosshair.classList.toggle("on-crit", aimState >= 2);
    }
    const isRankS = Boolean(extra?.styleRank?.goldenInk);
    if (this._domCache.rankSAura !== isRankS) {
      this._domCache.rankSAura = isRankS;
      this.el.crosshair.classList.toggle("rank-s-aura", isRankS);
    }

    // 动态准星扩散 + 狙击/火箭筒光学镜（脏检查 + GPU transform 缩放，彻底消除开镜重绘掉帧！）
    const gap = Math.round(7 + weapons.currentSpread * 380);
    if (gap !== this._lastChGap) {
      this._lastChGap = gap;
      this.el.crosshair.style.setProperty("--gap", `${gap}px`);
    }
    const chOp = weapons.adsBlend > 0.65 ? "0.14" : "0.94";
    if (chOp !== this._lastChOp) {
      this._lastChOp = chOp;
      this.el.crosshair.style.opacity = chOp;
    }
    const scopeActive = scopeBlend > 0.12;
    const scopeOp = scopeActive ? Number(Math.min(1, (scopeBlend - 0.12) * 1.4).toFixed(2)) : 0;
    if (scopeActive !== this._lastScopeActive) {
      this._lastScopeActive = scopeActive;
      this.el.scopeOverlay.classList.toggle("active", scopeActive);
    }
    if (scopeOp !== this._lastScopeOp) {
      this._lastScopeOp = scopeOp;
      this.el.scopeOverlay.style.opacity = `${scopeOp}`;
    }
    if (this.el.scopeTag && scopeActive) {
      const tagTxt = cfg.type === "rocket" ? "惊雷测距镜 · 弹头待发" : "破云墨镜 2.7× · 锁敌";
      if (tagTxt !== this._lastScopeTag) {
        this._lastScopeTag = tagTxt;
        this.el.scopeTag.textContent = tagTxt;
      }
      this._scopeDistAccum = (this._scopeDistAccum || 0) + realDt;
      if (this.el.scopeDist && scopeRangeInfo && (this._scopeDistAccum >= 0.08 || !this._lastScopeDist)) {
        this._scopeDistAccum = 0;
        const dStr = scopeRangeInfo.dist < 155 ? `${scopeRangeInfo.dist.toFixed(1)} 米` : "远景";
        const locked = Boolean(scopeRangeInfo.targetName);
        const distTxt = locked
          ? `${dStr} · ${scopeRangeInfo.isCritAim ? "破心锁敌" : scopeRangeInfo.targetName}`
          : `测距 ${dStr}`;
        if (distTxt !== this._lastScopeDist) {
          this._lastScopeDist = distTxt;
          this.el.scopeDist.textContent = distTxt;
        }
        if (locked !== this._lastScopeLocked) {
          this._lastScopeLocked = locked;
          this.el.scopeDist.classList.toggle("locked", locked);
        }
      }
      if (this.el.scopeBreathFill) {
        const bScale = Number(Math.max(0, Math.min(1, player.breathStamina)).toFixed(2));
        if (bScale !== this._lastBreathScale) {
          this._lastBreathScale = bScale;
          this.el.scopeBreathFill.style.transform = `scaleX(${bScale})`;
        }
      }
      if (this.el.scopeBreathLabel) {
        const bLabel = player.isHoldingBreath
          ? "屏息凝神 · 稳镜中"
          : player.breathExhausted
            ? "调息回气中..."
            : "按住 SHIFT 屏息稳镜";
        if (bLabel !== this._lastBreathLabel) {
          this._lastBreathLabel = bLabel;
          this.el.scopeBreathLabel.textContent = bLabel;
        }
        if (Boolean(player.isHoldingBreath) !== this._lastBreathHolding) {
          this._lastBreathHolding = Boolean(player.isHoldingBreath);
          this.el.scopeBreathLabel.classList.toggle("holding", this._lastBreathHolding);
        }
      }
    }

    // 慢动作指示徽章
    if (this.el.slowmoTag) {
      this.el.slowmoTag.classList.toggle("hidden", slowMoBlend < 0.15);
    }

    // 受击方向指示弧更新 (根据玩家 yaw 实时换算相对方位角!)
    for (const arc of this.dirArcs) {
      if (arc.life > 0 && arc.srcPos) {
        arc.life -= realDt;
        if (arc.life <= 0) {
          arc.el.style.opacity = "0";
        } else {
          const dx = arc.srcPos.x - player.pos.x;
          const dz = arc.srcPos.z - player.pos.z;
          // 将世界向量转换到玩家前方 (-Z) / 右方 (+X) 坐标系
          const cosY = Math.cos(player.yaw);
          const sinY = Math.sin(player.yaw);
          const rx = dx * cosY - dz * sinY;
          const rz = dx * sinY + dz * cosY;
          const angleDeg = (Math.atan2(rx, -rz) * 180) / Math.PI;
          arc.el.style.transform = `translate(-50%, -50%) rotate(${angleDeg}deg)`;
          arc.el.style.opacity = `${Math.min(1, (arc.life / arc.maxLife) * 1.25)}`;
        }
      }
    }

    if (this.hitTimer > 0) {
      this.hitTimer -= realDt;
      const pulse = Math.max(0,this.hitTimer/this.hitDuration);
      this.el.hitmarker.style.transform = `scale(${1 + .62 * pulse ** 3})`;
      this.el.hitmarker.style.opacity = String(Math.min(1,pulse*3));
      if (this.hitTimer <= 0) this.el.hitmarker.classList.add("hidden");
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) this.el.banner.classList.add("hidden");
    }

    const boss = enemies.getActiveBoss();
    const storm=boss?.dragon, alert=this.el.alert;
    alert.classList.toggle("hidden",!storm?.charge);
    if (storm?.charge) {
      alert.classList.toggle("safe",!storm.warning);
      const hint=storm.warning ? ["","移出雷圈","前后撤离","斜向撤离"][storm.castPhase] : "已避开";
      this._setText("storm",alert.firstElementChild,hint+"  "+storm.charge.toFixed(1)+"s");
      alert.lastElementChild.style.transform="scaleX("+(storm.charge/storm.duration)+")";
    }
    if (boss) {
      this.el.bossWrap.classList.remove("hidden");
      this.el.bossWrap.classList.toggle("dragon", Boolean(boss.dragon));
      this.el.bossWrap.classList.toggle("casting", Boolean(boss.dragon?.charge && boss.dragon.warning));
      this.el.bossWrap.classList.toggle("xuanwu-boss", Boolean(boss.spec.isXuanwu));
      this.el.bossWrap.classList.toggle("zhuque-boss", Boolean(boss.spec.isZhuque));
      const info = enemies.getBossPhaseInfo ? enemies.getBossPhaseInfo(boss) : null;
      this.el.bossName.textContent = info ? info.title : boss.spec.name;
      if (this.el.bossWeakpoint) {
        this.el.bossWeakpoint.textContent = info ? info.weakHint : "瞄准胸前火灵宝珠";
      }
      this.el.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      this.el.bossWrap.classList.add("hidden");
      this.el.bossWrap.classList.remove("xuanwu-boss", "zhuque-boss");
    }

    // 关卡目标模式条（守护香炉 / 限时破阵 / 狙击试炼）与当前天时标签
    const modeObj = extra?.modeObjective || null;
    if (this.el.bossWrap) {
      this.el.bossWrap.classList.toggle("below-objective", Boolean(modeObj));
    }
    if (this.el.modeObjWrap) {
      this.el.modeObjWrap.classList.toggle("hidden", !modeObj);
      if (modeObj) {
        if (this.el.modeObjLabel) this.el.modeObjLabel.textContent = modeObj.label;
        if (this.el.modeObjVal) this.el.modeObjVal.textContent = modeObj.value;
        if (this.el.modeObjFill) this.el.modeObjFill.style.width = `${Math.round(modeObj.ratio * 100)}%`;
        this.el.modeObjWrap.classList.toggle("urgent", Boolean(modeObj.urgent));
      }
    }
    if (this.el.weatherTag && extra?.weatherLabel) {
      this.el.weatherTag.textContent = extra.weatherLabel;
    }

    for (const slot of this.dmgPool) {
      if (slot.life > 0) {
        slot.life -= realDt;
        if (slot.life <= 0) {
          slot.el.style.opacity = "0";
        } else {
          const p = 1 - slot.life / slot.maxLife;
          slot.el.style.transform = `translate3d(${slot.x}px, ${slot.y - p * 44}px, 0)`;
          slot.el.style.opacity = `${1 - p}`;
        }
      }
    }

    // 书法飞字动画（先弹冲收稳，再轻盈上浮淡出）
    for (const slot of this.calliPool) {
      if (slot.life > 0) {
        slot.life -= realDt;
        if (slot.life <= 0) {
          slot.el.style.opacity = "0";
        } else {
          const p = 1 - slot.life / slot.maxLife;
          const sc = p < 0.16 ? 1.45 - (p / 0.16) * 0.45 : 1.0 + (p - 0.16) * 0.12;
          const op = p < 0.55 ? 1.0 : Math.max(0, 1.0 - (p - 0.55) / 0.45);
          slot.el.style.transform = `translate3d(${slot.x}px, ${slot.y - p * 56}px, 0) scale(${sc.toFixed(2)}) rotate(${slot.rot}deg)`;
          slot.el.style.opacity = `${op.toFixed(2)}`;
        }
      }
    }

    if (this.streakSealTimer > 0) {
      this.streakSealTimer -= realDt;
      if (this.streakSealTimer <= 0 && this.el.streakSeal) {
        this.el.streakSeal.classList.add("hidden");
      }
    }

    // 墨盘罗盘限频至 30Hz（每 33ms 刷新一次，视觉丝滑且直接省下 87.5% 的 2D Canvas 重绘开销！）
    this._radarAccum += realDt;
    if (this._radarAccum >= 0.033) {
      this._radarAccum = 0;
      this._radarDraws++;
      this._drawRadar(player, enemies, extra?.censerPos || null, extra?.jarPositions || null, extra?.remotePlayers || null);
    }
  }

  _drawRadar(player, enemies, censerPos = null, jarPositions = null, remotePlayers = null) {
    const ctx = this.radarCtx;
    const w = this.el.radarCanvas.width;
    const h = this.el.radarCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = cx - 4;
    const range = 40.0;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    // 宣纸墨盘罗盘底盘（温润古纸晕染 + 焦墨外圈 + 泥金内环 + 子午卯酉四向宋篆！）
    const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    bgGrad.addColorStop(0, "rgba(250, 245, 232, 0.93)");
    bgGrad.addColorStop(0.76, "rgba(239, 230, 211, 0.90)");
    bgGrad.addColorStop(1, "rgba(218, 206, 184, 0.92)");
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(22, 27, 34, 0.90)";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 内缩泥金细环 + 八卦刻度短线
    ctx.beginPath();
    ctx.arc(cx, cy, rad - 3.8, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(184, 130, 40, 0.68)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.clip();

    // 淡墨同心测距环与十字罗盘线
    ctx.strokeStyle = "rgba(28, 34, 42, 0.19)";
    ctx.lineWidth = 1;
    for (const f of [0.34, 0.66]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, 12);
    ctx.lineTo(cx, h - 12);
    ctx.moveTo(12, cy);
    ctx.lineTo(w - 12, cy);
    ctx.stroke();

    // 随玩家朝向旋转的宋式四向地支方位铭（子北/午南/卯东/酉西）
    const cardinals = [
      { label: "子", wx: 0, wz: -1, col: "#b8241c" },
      { label: "午", wx: 0, wz: 1, col: "#3d4650" },
      { label: "卯", wx: 1, wz: 0, col: "#3d4650" },
      { label: "酉", wx: -1, wz: 0, col: "#3d4650" },
    ];
    const cosC = Math.cos(player.yaw);
    const sinC = Math.sin(player.yaw);
    ctx.font = "900 10px STKaiti, KaiTi, Songti SC, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const cd of cardinals) {
      const rx = cd.wx * cosC - cd.wz * sinC;
      const rz = cd.wx * sinC + cd.wz * cosC;
      ctx.fillStyle = cd.col;
      ctx.fillText(cd.label, cx + rx * (rad - 11.5), cy + rz * (rad - 11.5));
    }

    // 前方视野石青淡墨扇面
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rad, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fillStyle = "rgba(29, 127, 132, 0.16)";
    ctx.fill();

    const cosY = Math.cos(player.yaw);
    const sinY = Math.sin(player.yaw);

    // 守护香炉模式：金色菱形香炉信标
    if (censerPos) {
      const dx = censerPos.x - player.pos.x;
      const dz = censerPos.z - player.pos.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const dist = Math.hypot(rx, rz);
      const clamped = Math.min(dist, range - 2);
      const scale = dist > 0.01 ? clamped / dist : 0;
      const px = cx + ((rx * scale) / range) * rad;
      const py = cy + ((rz * scale) / range) * rad;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#e2b24e";
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = "#161b22";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    }

    // 庭院朱砂火药坛（橙红三角警示标）
    if (jarPositions && jarPositions.length) {
      for (const jp of jarPositions) {
        const dx = jp.x - player.pos.x;
        const dz = jp.z - player.pos.z;
        const rx = dx * cosY - dz * sinY;
        const rz = dx * sinY + dz * cosY;
        const px = cx + (rx / range) * rad;
        const py = cy + (rz / range) * rad;
        ctx.fillStyle = this.colorblindMode ? "#f5a623" : "#e05a1e";
        ctx.beginPath();
        ctx.moveTo(px, py - 4.2);
        ctx.lineTo(px - 3.6, py + 3.2);
        ctx.lineTo(px + 3.6, py + 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#14181e";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // 补给方印 (石绿/石青)
    for (const pk of enemies.pickups) {
      const dx = pk.mesh.position.x - player.pos.x;
      const dz = pk.mesh.position.z - player.pos.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const px = cx + (rx / range) * rad;
      const py = cy + (rz / range) * rad;
      ctx.fillStyle = pk.kind === "medkit" ? "#268c52" : "#1d7a82";
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.strokeStyle = "#14181e";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(px - 3, py - 3, 6, 6);
    }

    // 敌军朱砂/矿彩墨点
    for (const e of enemies.enemies) {
      if (!e.alive) continue;
      const dx = e.group.position.x - player.pos.x;
      const dz = e.group.position.z - player.pos.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const dist = Math.hypot(rx, rz);
      const clamped = Math.min(dist, range - 1.5);
      const scale = dist > 0.01 ? clamped / dist : 0;
      const px = cx + ((rx * scale) / range) * rad;
      const py = cy + ((rz * scale) / range) * rad;

      ctx.beginPath();
      const dotR = e.spec.isBoss ? 5.4 : e.spec.isSniper ? 4.2 : e.spec.isCrawler ? 3.4 : e.typeId === "mech" ? 4.0 : 3.0;
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      if (this.colorblindMode) {
        // 色弱高对比调色盘（琥珀橙 / 亮黄 / 钴蓝 / 深紫，彻底规避红绿混淆）
        ctx.fillStyle = e.spec.isBoss
          ? "#ff6a00"
          : e.spec.isCrawler
            ? "#0099e6"
            : e.spec.isSniper
              ? "#7a3ff2"
              : e.typeId === "mech"
                ? "#f5a623"
                : "#ff8811";
      } else {
        ctx.fillStyle = e.spec.isBoss
          ? "#9e1424"
          : e.spec.isCrawler
            ? "#268c48"
            : e.spec.isSniper
              ? "#6e2b7a"
              : e.typeId === "mech"
                ? "#c85818"
                : "#c92620";
      }
      ctx.fill();
      ctx.strokeStyle = e.spec.isBoss ? "#d8a034" : "#14181e";
      ctx.lineWidth = e.spec.isBoss ? 1.6 : 0.9;
      ctx.stroke();
    }

    // 联机队友（碧玉菱形）与 PvP 对手（朱砂金环点）
    if (remotePlayers && remotePlayers.length) {
      for (const rp of remotePlayers) {
        const dx = rp.pos.x - player.pos.x;
        const dz = rp.pos.z - player.pos.z;
        const rx = dx * cosY - dz * sinY;
        const rz = dx * sinY + dz * cosY;
        const dist = Math.hypot(rx, rz);
        const clamped = Math.min(dist, range - 2);
        const scale = dist > 0.01 ? clamped / dist : 0;
        const px = cx + ((rx * scale) / range) * rad;
        const py = cy + ((rz * scale) / range) * rad;
        ctx.save();
        ctx.translate(px, py);
        if (rp.isRival) {
          ctx.beginPath();
          ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
          ctx.fillStyle = "#d92620";
          ctx.fill();
          ctx.strokeStyle = "#f2c86a";
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = "#26c4a4";
          ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
          ctx.strokeStyle = "#14181e";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-4.2, -4.2, 8.4, 8.4);
        }
        ctx.restore();
      }
    }

    // 玩家焦墨中心指针
    ctx.fillStyle = "#14181f";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 4.5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx + 4.5, cy + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
