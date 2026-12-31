import {
  MAPS,
  GAME_MODES,
  WEATHERS,
  WEAPON_SKINS,
  DIFFICULTIES,
  DEFAULT_SETTINGS,
  KEY_LABELS,
  formatKeyCode,
  saveSettings,
  loadLeaderboard,
  clearLeaderboard,
  loadRunProgress,
  exportSaveBundle,
  importSaveBundle,
} from "./config.js";
import { ArmoryViewer } from "./armory.js";
import { ACHIEVEMENT_DEFS } from "./achievements.js";

/**
 * 菜单、设置、兵器谱、风云榜与全局 DOM 交互控制器
 * 统一管理非战斗态界面的切换、设置持久化、自定义改键与战局结算展示
 */
export class MenuUIController {
  constructor(game) {
    this.game = game;
    this.prevMode = "menu";
    this.rebindingAction = null;
  }

  /** 切换全屏界面模式，同步 HUD、玩家控制、指针锁与兵器谱渲染开关 */
  setMode(newMode) {
    const g = this.game;
    g.mode = newMode;
    if (newMode !== "playing" && document.pointerLockElement) {
      g._hadPointerLock = false;
      document.exitPointerLock?.();
    }
    const ids = {
      menu: "menu-screen",
      paused: "pause-screen",
      shop: "shop-screen",
      armory: "armory-screen",
      settings: "settings-screen",
      leaderboard: "leaderboard-screen",
      achievements: "achievements-screen",
      multiplayer: "multiplayer-screen",
      gameover: "gameover-screen",
    };
    for (const [m, elId] of Object.entries(ids)) {
      document.getElementById(elId)?.classList.toggle("hidden", newMode !== m);
    }
    g.hud.setVisible(newMode === "playing");
    document.body.classList.toggle("in-overlay", newMode !== "playing");
    if (g.player) g.player.playing = newMode === "playing";
    if (g.armory) g.armory.active = newMode === "armory";
    g.touchControls?.syncVisibility?.();
    if (newMode === "menu") {
      g.loop?.requestBackgroundRender?.(true);
    }
  }

  /** 初始化 3D 兵器谱检视台与侧边栏列表 */
  setupArmory() {
    const g = this.game;
    const armoryCanvas = document.getElementById("armory-canvas");
    g.armory = new ArmoryViewer(armoryCanvas, g.models, g.pipeline.envTexture);
    const listWrap = document.getElementById("armory-model-list");
    listWrap.innerHTML = "";
    g.armory.getItems().forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.className = `armory-tab ${idx === 0 ? "active" : ""}`;
      btn.dataset.key = item.key;
      btn.innerHTML = `<span class="tab-title">${item.title}</span><span class="tab-sub">${item.subtitle}</span>`;
      btn.addEventListener("click", () => {
        listWrap.querySelectorAll(".armory-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const info = g.armory.showModel(item.key);
        this.updateArmoryInfo(info);
      });
      listWrap.appendChild(btn);
    });
    const first = g.armory.showModel("player_hero");
    this.updateArmoryInfo(first);
  }

  updateArmoryInfo(info) {
    const g = this.game;
    document.getElementById("armory-title").textContent = info.title;
    document.getElementById("armory-desc").textContent = info.desc;
    document.getElementById("armory-stats").textContent =
      `网格部件: ${g.armory.stats.meshes} 个  |  三角面片: ${g.armory.stats.triangles.toLocaleString()} tris  |  PBR: Albedo + Roughness + Normal + Emissive`;
  }

  toggleArmoryTab(tab) {
    const is3d = tab === "3d";
    document.getElementById("btn-armory-3d").classList.toggle("active", is3d);
    document.getElementById("btn-armory-gallery").classList.toggle("active", !is3d);
    document.getElementById("armory-3d-body").classList.toggle("hidden", !is3d);
    document.getElementById("armory-gallery-body").classList.toggle("hidden", is3d);
    document.getElementById("btn-armory-wire").classList.toggle("hidden", !is3d);
    document.getElementById("btn-armory-rot").classList.toggle("hidden", !is3d);
    if (is3d && this.game.armory) requestAnimationFrame(() => this.game.armory.resize());
  }

  openArmory() {
    this.setMode("armory");
    this.toggleArmoryTab("3d");
    if (this.game.armory) requestAnimationFrame(() => this.game.armory.resize());
  }

  openSettings(fromMode) {
    this.prevMode = fromMode;
    this.rebindingAction = null;
    this.applyAllSettings();
    this.setMode("settings");
  }

  openLeaderboard() {
    this.renderLeaderboardTable();
    this.setMode("leaderboard");
  }

  openAchievements() {
    this.renderAchievementsScreen();
    this.setMode("achievements");
  }

  /** 渲染 4 款武器丹青皮肤卡片与 30 项国风战功成就墙 */
  renderAchievementsScreen() {
    const g = this.game;
    const unlockedSet = new Set(g.achievements.profile.unlocked);
    const unlockedCnt = unlockedSet.size;
    const countEl = document.getElementById("ach-progress-summary");
    if (countEl) {
      countEl.textContent = `已达成 ${unlockedCnt} / ${ACHIEVEMENT_DEFS.length} 项战功成就`;
    }

    // 1. 武器丹青涂装选择栏
    const skinWrap = document.getElementById("skin-selector-grid");
    if (skinWrap) {
      skinWrap.innerHTML = "";
      for (const skin of Object.values(WEAPON_SKINS)) {
        const unlocked = g.achievements.isSkinUnlocked(skin.id);
        const equipped = (g.settings.selectedSkin || "default") === skin.id;
        const card = document.createElement("div");
        card.className = `skin-card ${equipped ? "equipped" : ""} ${unlocked ? "" : "locked"}`;
        card.dataset.skinId = skin.id;
        card.innerHTML = `
          <div class="skin-swatch-row">
            ${skin.swatch.map((c) => `<span class="skin-dot" style="background:${c}"></span>`).join("")}
            <span class="skin-req">${unlocked ? (equipped ? "已穿戴" : "已解锁") : `需 ${skin.reqCount} 成就`}</span>
          </div>
          <strong>${skin.name}</strong>
          <p>${skin.desc}</p>
          <button class="btn-buy skin-equip-btn" ${unlocked ? "" : "disabled"}>
            ${equipped ? "当前使用中" : unlocked ? "换装此涂装" : `尚差 ${Math.max(0, skin.reqCount - unlockedCnt)} 项成就`}
          </button>
        `;
        card.querySelector(".skin-equip-btn").addEventListener("click", () => {
          if (!unlocked) return;
          g.settings.selectedSkin = skin.id;
          saveSettings(g.settings);
          g.weapons?.applySkin(skin.id);
          g.localHero?.applySkin(skin.id);
          g.armory?.setWeaponSkin(skin.id);
          const sel = document.getElementById("armory-skin-select");
          if (sel) sel.value = skin.id;
          g.sound.playShopBuy();
          this.renderAchievementsScreen();
        });
        skinWrap.appendChild(card);
      }
    }

    // 2. 30 项成就篆印网格
    const grid = document.getElementById("achievements-grid");
    if (grid) {
      grid.innerHTML = "";
      for (const def of ACHIEVEMENT_DEFS) {
        const done = unlockedSet.has(def.id);
        const card = document.createElement("div");
        card.className = `ach-card ${done ? "unlocked" : "locked"}`;
        card.innerHTML = `
          <span class="ach-seal">${def.icon}</span>
          <div>
            <strong>${def.name}</strong>
            <p>${def.desc}</p>
          </div>
          <span class="ach-state">${done ? "已落印" : "未竟"}</span>
        `;
        grid.appendChild(card);
      }
    }
  }

  /** 将所有设置同步到渲染管线、操控、音效、无障碍开关、HUD 以及设置面板控件 */
  applyAllSettings() {
    const g = this.game;
    const s = g.settings;
    g.pipeline.applyPreset(s.renderPreset);
    g.pipeline.setOutlineScale(s.outlineScale ?? 0.75);
    g.pipeline.settings.bloomStrength = s.bloomStrength;
    g.pipeline.settings.exposure = s.exposure;
    g.pipeline.settings.outlineStrength = s.outlineStrength ?? g.pipeline.settings.outlineStrength;
    g.pipeline.settings.paperStrength = s.paperStrength ?? g.pipeline.settings.paperStrength;
    g.pipeline.settings.vibrance = s.vibrance ?? g.pipeline.settings.vibrance;
    g.pipeline.setColorblindMode(Boolean(s.colorblindMode));
    g.pipeline.syncSettings();

    // 无障碍：色弱高对比模式 + 音效方向字幕 + 关闭屏幕晃动
    const cb = Boolean(s.colorblindMode);
    document.body.classList.toggle("colorblind-mode", cb);
    g.hud.setColorblindMode(cb);
    g.hud.setAudioSubtitles(Boolean(s.audioSubtitles));

    if (g.player) {
      g.player.sensitivity = s.sensitivity * 0.001;
      g.player.disableScreenShake = Boolean(s.disableScreenShake);
      g.player.setKeyMap(s.keys);
    }
    g.sound.setVolume(s.volume);
    g.sound.setMusicEnabled(s.musicEnabled !== false);
    const effectiveChColor = cb && s.crosshairColor.toLowerCase() === "#c92820" ? "#ff8800" : s.crosshairColor;
    g.hud.applyCrosshairSettings(s.crosshairStyle, effectiveChColor);
    g.hud.syncKeyHints(s.keys);

    // 同步皮肤与天时（兵器 + 第一人称双手护腕 + 第三人称侠客 + 兵器谱四端同步）
    const validSkin = g.achievements?.isSkinUnlocked(s.selectedSkin) ? s.selectedSkin : "default";
    s.selectedSkin = validSkin;
    g.weapons?.applySkin(validSkin);
    g.localHero?.applySkin(validSkin);
    g.armory?.setWeaponSkin(validSkin);
    if (g.weather && g.arenaRoot) {
      g.weather.applyWeather(s.selectedWeather || "auto", g.activeMapId, g.arenaRoot);
    }

    // 显卡分档探测标签
    const gpuEl = document.getElementById("gpu-tier-badge");
    if (gpuEl && g.pipeline.gpuInfo) {
      const info = g.pipeline.gpuInfo;
      gpuEl.textContent = `显卡探测：${info.renderer.slice(0, 46)} · ${info.tierLabel}`;
    }

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("render-preset", s.renderPreset);
    setVal("outline-scale", String(s.outlineScale ?? 0.75));
    setVal("slider-outline", s.outlineStrength ?? 0.68);
    setVal("slider-paper", s.paperStrength ?? 0.11);
    setVal("slider-vibrance", s.vibrance ?? 1.16);
    setVal("slider-bloom", s.bloomStrength);
    setVal("slider-exposure", s.exposure);
    setVal("slider-sens", s.sensitivity);
    setVal("slider-vol", s.volume);
    setVal("crosshair-style", s.crosshairStyle);
    setVal("crosshair-color", s.crosshairColor);
    setVal("weather-select", s.selectedWeather || "auto");
    setVal("touch-controls-select", s.touchControls || "auto");
    setVal("armory-skin-select", validSkin);
    g.touchControls?.syncVisibility?.();
    g.loop?.requestBackgroundRender?.(g.mode === "menu");

    const setChk = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(v);
    };
    setChk("toggle-slowmo", s.slowMoEnabled);
    setChk("toggle-music", s.musicEnabled !== false);
    setChk("toggle-colorblind", s.colorblindMode);
    setChk("toggle-subtitles", s.audioSubtitles);
    setChk("toggle-no-shake", s.disableScreenShake);

    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };
    setTxt("val-outline", Number(s.outlineStrength ?? 0.68).toFixed(2));
    setTxt("val-paper", Number(s.paperStrength ?? 0.11).toFixed(3));
    setTxt("val-vibrance", Number(s.vibrance ?? 1.16).toFixed(2));
    setTxt("val-bloom", Number(s.bloomStrength).toFixed(2));
    setTxt("val-exposure", Number(s.exposure).toFixed(2));
    setTxt("val-sens", Number(s.sensitivity).toFixed(1));
    setTxt("val-vol", `${Math.round(s.volume * 100)}%`);
    this.updateCrosshairPreview(effectiveChColor);
    this.renderKeybindList();
  }

  updateCrosshairPreview(overrideColor = null) {
    const prev = document.getElementById("crosshair-preview");
    if (!prev) return;
    prev.dataset.style = this.game.settings.crosshairStyle;
    prev.style.setProperty("--ch-color", overrideColor || this.game.settings.crosshairColor);
  }

  renderKeybindList() {
    const wrap = document.getElementById("keybind-list");
    if (!wrap) return;
    wrap.innerHTML = "";
    for (const [action, label] of Object.entries(KEY_LABELS)) {
      const row = document.createElement("div");
      row.className = "keybind-row";
      const isBinding = this.rebindingAction === action;
      row.innerHTML = `<span>${label}</span><button class="btn-key ${isBinding ? "listening" : ""}" data-action="${action}">${isBinding ? "请按下新按键..." : formatKeyCode(this.game.settings.keys[action])}</button>`;
      row.querySelector("button").addEventListener("click", () => {
        this.rebindingAction = action;
        this.renderKeybindList();
      });
      wrap.appendChild(row);
    }
  }

  /** 刷新主菜单的三境山水地图卡、三档难度、残卷续战按钮与最高战绩 */
  refreshMenuCards() {
    const g = this.game;

    // 1. 地图选择卡片（精简仅保留短境名，突出左侧紧凑精致与右侧完整插画！）
    const menuEl = document.getElementById("menu-screen");
    if (menuEl) menuEl.dataset.map = g.activeMapId;
    const mapWrap = document.getElementById("map-selector");
    if (mapWrap) {
      mapWrap.innerHTML = "";
      for (const m of Object.values(MAPS)) {
        const shortName = m.name.split(" · ")[0];
        const card = document.createElement("button");
        card.className = `map-card ${g.activeMapId === m.id ? "active" : ""}`;
        card.dataset.mapId = m.id;
        card.title = `${m.name} — ${m.subtitle}`;
        card.innerHTML = `
          <img src="${m.thumbUrl}" alt="${m.name}" onerror="this.style.opacity='0.15'" />
          <div class="map-card-info">
            <strong>${shortName}</strong>
          </div>
        `;
        card.addEventListener("click", async () => {
          if (g.activeMapId === m.id) return;
          g.settings.selectedMap = m.id;
          saveSettings(g.settings);
          mapWrap.querySelectorAll(".map-card").forEach((c) => c.classList.remove("active"));
          card.classList.add("active");
          if (menuEl) menuEl.dataset.map = m.id;
          await g.loadAndActivateMap(m.id);
        });
        mapWrap.appendChild(card);
      }
    }

    const updateSelectionSummary = () => {
      const sumEl = document.getElementById("menu-selection-summary");
      if (!sumEl) return;
      const gm = GAME_MODES[g.activeModeId] || GAME_MODES.endless;
      const df = DIFFICULTIES[g.activeDifficultyId] || DIFFICULTIES.elite;
      sumEl.innerHTML = `<span class="sum-pill">${gm.name}</span><span>${gm.desc}</span><span class="sum-sep">·</span><strong>${df.name}</strong><span class="muted">${df.desc}</span>`;
    };

    // 2. 关卡目标模式紧凑胶囊选择
    const modeWrap = document.getElementById("mode-selector");
    if (modeWrap) {
      modeWrap.innerHTML = "";
      for (const gm of Object.values(GAME_MODES)) {
        const btn = document.createElement("button");
        btn.className = `mode-btn ${g.activeModeId === gm.id ? "active" : ""}`;
        btn.dataset.modeId = gm.id;
        btn.title = gm.desc;
        btn.innerHTML = `<strong>${gm.name}</strong><span class="mode-tag">${gm.badge}</span>`;
        btn.addEventListener("click", () => {
          g.activeModeId = gm.id;
          g.settings.selectedMode = gm.id;
          saveSettings(g.settings);
          modeWrap.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          updateSelectionSummary();
        });
        modeWrap.appendChild(btn);
      }
    }

    // 3. 难度紧凑胶囊选择
    const diffWrap = document.getElementById("diff-selector");
    if (diffWrap) {
      diffWrap.innerHTML = "";
      for (const d of Object.values(DIFFICULTIES)) {
        const btn = document.createElement("button");
        btn.className = `diff-btn ${g.activeDifficultyId === d.id ? "active" : ""}`;
        btn.dataset.diffId = d.id;
        btn.title = d.desc;
        btn.innerHTML = `<strong>${d.name}</strong>`;
        btn.addEventListener("click", () => {
          g.activeDifficultyId = d.id;
          g.settings.selectedDifficulty = d.id;
          saveSettings(g.settings);
          diffWrap.querySelectorAll(".diff-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          updateSelectionSummary();
        });
        diffWrap.appendChild(btn);
      }
    }
    updateSelectionSummary();

    // 4. 检测是否有未完成进度存档（支持一键续战或主动放弃，进靶场练枪永不丢档）
    const saved = loadRunProgress();
    const contRow = document.getElementById("continue-row");
    const btnCont = document.getElementById("btn-continue");
    if (btnCont) {
      if (saved && saved.wave >= 1) {
        const mapName = MAPS[saved.mapId]?.name || "云海墨山";
        const diffName = DIFFICULTIES[saved.difficultyId]?.name || "剑影争锋";
        const modeName = GAME_MODES[saved.modeId]?.name || "无尽演武";
        contRow?.classList.remove("hidden");
        btnCont.classList.remove("hidden");
        btnCont.textContent = `续写残卷（${modeName} · ${mapName.split(" · ")[0]} · ${diffName} · 第 ${saved.wave + 1} 波）`;
      } else {
        contRow?.classList.add("hidden");
        btnCont.classList.add("hidden");
      }
    }

    const lb = loadLeaderboard();
    const best = lb.length > 0 ? lb[0].score : Number(localStorage.getItem("vz_best_score") || "0");
    const el = document.getElementById("best-score-val");
    if (el) el.textContent = best.toLocaleString();
    const achBtn = document.getElementById("btn-open-achievements");
    if (achBtn && g.achievements) {
      achBtn.textContent = `成就涂装 (${g.achievements.getUnlockedCount()}/${ACHIEVEMENT_DEFS.length})`;
    }
  }

  renderLeaderboardTable() {
    const tbody = document.getElementById("leaderboard-body");
    if (!tbody) return;
    const list = loadLeaderboard();
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="lb-empty">暂无战绩记录，快去打完一局留下你的传奇！</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (r, i) => `
      <tr>
        <td class="rank-cell">#${i + 1}</td>
        <td><strong>${r.score.toLocaleString()}</strong></td>
        <td>${MAPS[r.mapId]?.name || r.mapId}</td>
        <td>${DIFFICULTIES[r.difficultyId]?.name || r.difficultyId}</td>
        <td>第 ${r.wave} 波</td>
        <td>${r.kills} (${r.acc}%)</td>
        <td class="muted-cell">${r.date || "-"}</td>
      </tr>`
      )
      .join("");
  }

  showGameOver(acc, opts = {}) {
    const g = this.game;
    this.setMode("gameover");
    const lb = loadLeaderboard();
    const best = lb.length > 0 ? lb[0].score : g.stats.score;
    const badge = document.getElementById("over-badge");
    const heading = document.getElementById("over-heading");
    if (badge) {
      badge.textContent = opts.victory ? "大捷落印 · VICTORY" : "笔尽墨收 · SIGNAL LOST";
      badge.classList.toggle("danger", !opts.victory);
    }
    if (heading) {
      heading.textContent = opts.subtitle || (opts.victory ? "凯旋大捷 · 战绩刻入风云榜" : "此卷已终 · 战绩刻入风云榜");
    }
    document.getElementById("over-wave").textContent = `第 ${Math.max(1, g.enemies.wave)} 波`;
    document.getElementById("over-score").textContent = g.stats.score.toLocaleString();
    document.getElementById("over-kills").textContent = `${g.stats.kills}`;
    document.getElementById("over-crits").textContent = `${g.stats.headshots} / 断肢 ${g.stats.dismembers}`;
    document.getElementById("over-acc").textContent = `${acc}%`;
    document.getElementById("over-best").textContent = best.toLocaleString();
    this.refreshMenuCards();
  }

  /** 绑定所有界面按钮、设置滑条、指针锁与全局快捷键 */
  bindUI() {
    const g = this.game;

    document.getElementById("btn-play").addEventListener("click", () => g.startNewMatch());
    document.getElementById("btn-open-mp")?.addEventListener("click", () => g.mp?.openLobby());
    document.getElementById("btn-close-mp")?.addEventListener("click", () => {
      if (g.mp?.active && !g.mp.inMatch) g.mp.leaveRoom();
      this.refreshMenuCards();
      this.setMode("menu");
    });
    document.getElementById("btn-mp-create")?.addEventListener("click", () => {
      g.mp?.createRoom({
        playerName: document.getElementById("mp-player-name")?.value,
        netMode: document.getElementById("mp-create-mode")?.value || "coop",
        mapId: document.getElementById("mp-create-map")?.value || g.activeMapId,
      });
    });
    document.getElementById("btn-mp-join")?.addEventListener("click", () => {
      const code = document.getElementById("mp-join-code")?.value || "";
      const name = document.getElementById("mp-player-name")?.value || "";
      g.mp?.joinRoom(code, name);
    });
    document.getElementById("mp-mode-select")?.addEventListener("change", (e) => {
      g.mp?.updateHostConfig(e.target.value, null);
    });
    document.getElementById("mp-map-select")?.addEventListener("change", (e) => {
      g.mp?.updateHostConfig(null, e.target.value);
    });
    document.getElementById("btn-mp-copy-link")?.addEventListener("click", async () => {
      const url = g.mp?.getInviteUrl() || "";
      try {
        await navigator.clipboard.writeText(url);
        g.mp?._setStatus(`已复制邀请链接：${url}`);
      } catch (_) {
        g.mp?._setStatus(`请手动复制邀请链接：${url}`);
      }
    });
    document.getElementById("btn-mp-copy-code")?.addEventListener("click", async () => {
      const code = g.mp?.roomCode || "";
      try {
        await navigator.clipboard.writeText(code);
        g.mp?._setStatus(`已复制房号 ${code}，发给好友即可进房！`);
      } catch (_) {
        g.mp?._setStatus(`当前房号：${code}`);
      }
    });
    document.getElementById("btn-mp-start")?.addEventListener("click", () => g.mp?.hostStartMatch());
    document.getElementById("btn-mp-leave")?.addEventListener("click", () => g.mp?.leaveRoom());
    document.getElementById("btn-continue").addEventListener("click", () => g.continueSavedMatch());
    document.getElementById("btn-discard-save")?.addEventListener("click", () => g.discardSavedRun());
    document.getElementById("btn-toggle-menu-cover")?.addEventListener("click", (e) => {
      const menu = document.getElementById("menu-screen");
      if (!menu) return;
      const show3d = menu.classList.toggle("preview-3d");
      e.target.textContent = show3d ? "返回卷首插画" : "实景窥境";
      if (show3d) g.loop?.requestBackgroundRender?.(true);
    });
    document.getElementById("btn-armory").addEventListener("click", () => this.openArmory());
    document.getElementById("btn-close-armory").addEventListener("click", () => this.setMode("menu"));
    document.getElementById("btn-open-settings").addEventListener("click", () => this.openSettings("menu"));
    document.getElementById("btn-pause-settings").addEventListener("click", () => this.openSettings("paused"));
    document.getElementById("btn-close-settings").addEventListener("click", () => this.setMode(this.prevMode));
    document.getElementById("btn-reset-keys").addEventListener("click", () => {
      g.settings.keys = { ...DEFAULT_SETTINGS.keys };
      saveSettings(g.settings);
      this.applyAllSettings();
    });

    document.getElementById("btn-open-leaderboard").addEventListener("click", () => this.openLeaderboard());
    document.getElementById("btn-close-leaderboard").addEventListener("click", () => this.setMode("menu"));
    document.getElementById("btn-open-achievements")?.addEventListener("click", () => this.openAchievements());
    document.getElementById("btn-close-achievements")?.addEventListener("click", () => {
      this.refreshMenuCards();
      this.setMode("menu");
    });
    document.getElementById("armory-skin-select")?.addEventListener("change", (e) => {
      const sid = e.target.value;
      if (!g.achievements.isSkinUnlocked(sid)) {
        g.hud.pushFeed(`「${WEAPON_SKINS[sid]?.name}」需先达成 ${WEAPON_SKINS[sid]?.reqCount} 项成就解锁`, "#c92820");
        e.target.value = g.settings.selectedSkin || "default";
        return;
      }
      g.settings.selectedSkin = sid;
      saveSettings(g.settings);
      g.weapons?.applySkin(sid);
      g.localHero?.applySkin(sid);
      g.armory?.setWeaponSkin(sid);
    });
    document.getElementById("btn-clear-leaderboard").addEventListener("click", () => {
      clearLeaderboard();
      this.renderLeaderboardTable();
      this.refreshMenuCards();
    });

    document.getElementById("btn-resume").addEventListener("click", () => g.resumePlay());
    document.getElementById("btn-restart").addEventListener("click", () => g.startNewMatch());
    document.getElementById("btn-back-menu").addEventListener("click", () => {
      if (g.mp?.active) g.mp.leaveRoom();
      g.modes?.deactivate?.();
      this.refreshMenuCards();
      this.setMode("menu");
    });

    document.getElementById("btn-retry").addEventListener("click", () => g.startNewMatch());
    document.getElementById("btn-over-menu").addEventListener("click", () => {
      if (g.mp?.active) g.mp.leaveRoom();
      g.modes?.deactivate?.();
      this.refreshMenuCards();
      this.setMode("menu");
    });

    // 波间升级商店 -> 开始下一波
    document.getElementById("btn-next-wave").addEventListener("click", () => g.shop.closeAndStartNextWave());

    // 略过演武引导
    document.getElementById("btn-skip-tutorial")?.addEventListener("click", () => g.tutorial.skip());

    // 兵器谱切换 3D 鉴赏 / 水墨光追画廊
    document.getElementById("btn-armory-3d").addEventListener("click", () => this.toggleArmoryTab("3d"));
    document.getElementById("btn-armory-gallery").addEventListener("click", () => this.toggleArmoryTab("gallery"));
    document.getElementById("btn-armory-wire").addEventListener("click", (e) => {
      const on = g.armory.toggleWireframe();
      e.target.classList.toggle("active", on);
      e.target.textContent = on ? "墨线骨架: 开" : "墨线骨架: 关";
    });
    document.getElementById("btn-armory-rot").addEventListener("click", (e) => {
      const on = g.armory.toggleAutoRotate();
      e.target.classList.toggle("active", on);
      e.target.textContent = on ? "自动旋观: 开" : "自动旋观: 关";
    });

    // 设置控件绑定（实时生效并自动持久化）
    document.getElementById("render-preset").addEventListener("change", (e) => {
      g.settings.renderPreset = e.target.value;
      g.pipeline.applyPreset(e.target.value);
      g.settings.bloomStrength = g.pipeline.settings.bloomStrength;
      g.settings.exposure = g.pipeline.settings.exposure;
      g.settings.outlineStrength = g.pipeline.settings.outlineStrength;
      g.settings.paperStrength = g.pipeline.settings.paperStrength;
      g.settings.vibrance = g.pipeline.settings.vibrance;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("outline-scale")?.addEventListener("change", (e) => {
      g.settings.outlineScale = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-outline")?.addEventListener("input", (e) => {
      g.settings.outlineStrength = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-paper")?.addEventListener("input", (e) => {
      g.settings.paperStrength = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-vibrance")?.addEventListener("input", (e) => {
      g.settings.vibrance = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-bloom").addEventListener("input", (e) => {
      g.settings.bloomStrength = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-exposure").addEventListener("input", (e) => {
      g.settings.exposure = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-sens").addEventListener("input", (e) => {
      g.settings.sensitivity = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("slider-vol").addEventListener("input", (e) => {
      g.settings.volume = Number(e.target.value);
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("crosshair-style").addEventListener("change", (e) => {
      g.settings.crosshairStyle = e.target.value;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("crosshair-color").addEventListener("input", (e) => {
      g.settings.crosshairColor = e.target.value;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("toggle-slowmo").addEventListener("change", (e) => {
      g.settings.slowMoEnabled = e.target.checked;
      saveSettings(g.settings);
    });
    document.getElementById("toggle-music")?.addEventListener("change", (e) => {
      g.settings.musicEnabled = e.target.checked;
      saveSettings(g.settings);
      g.sound.setMusicEnabled(e.target.checked);
    });
    document.getElementById("weather-select")?.addEventListener("change", (e) => {
      g.settings.selectedWeather = e.target.value;
      saveSettings(g.settings);
      g.weather?.applyWeather(e.target.value, g.activeMapId, g.arenaRoot);
      g.loop?.requestBackgroundRender?.(g.mode === "menu");
    });
    document.getElementById("touch-controls-select")?.addEventListener("change", (e) => {
      g.settings.touchControls = e.target.value;
      saveSettings(g.settings);
      g.touchControls?.syncVisibility?.();
    });
    // 无障碍开关绑定
    document.getElementById("toggle-colorblind")?.addEventListener("change", (e) => {
      g.settings.colorblindMode = e.target.checked;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("toggle-subtitles")?.addEventListener("change", (e) => {
      g.settings.audioSubtitles = e.target.checked;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    document.getElementById("toggle-no-shake")?.addEventListener("change", (e) => {
      g.settings.disableScreenShake = e.target.checked;
      saveSettings(g.settings);
      this.applyAllSettings();
    });
    // JSON 存档导出 / 导入
    document.getElementById("btn-export-save")?.addEventListener("click", () => {
      const jsonStr = exportSaveBundle();
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      a.href = url;
      a.download = `vanguard_zero_save_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const st = document.getElementById("save-io-status");
      if (st) st.textContent = `已导出存档 vanguard_zero_save_${stamp}.json`;
    });
    const importInput = document.getElementById("input-import-save");
    document.getElementById("btn-import-save")?.addEventListener("click", () => importInput?.click());
    importInput?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = importSaveBundle(text);
      const st = document.getElementById("save-io-status");
      if (res.ok) {
        await g.reloadAfterSaveImport();
        if (st) st.textContent = `导入成功：${res.summary}`;
      } else {
        if (st) st.textContent = `导入失败：${res.error}`;
      }
      importInput.value = "";
    });
    document.getElementById("btn-replay-tutorial")?.addEventListener("click", () => g.tutorial.replay());

    // PointerLock 状态联动（触控模式免受无指针锁误暂停干扰）
    document.addEventListener("pointerlockchange", () => {
      const locked = document.pointerLockElement === g.canvas;
      if (g.player) g.player.locked = locked;
      if (!locked && g.mode === "playing" && g._hadPointerLock && !g.touchControls?.enabled) {
        g._hadPointerLock = false;
        this.setMode("paused");
      } else if (locked) {
        g._hadPointerLock = true;
      }
    });

    g.canvas.addEventListener("mousedown", () => {
      if (g.mode === "playing" && document.pointerLockElement !== g.canvas && !g.touchControls?.enabled) {
        g.tryPointerLock();
      }
    });

    // 右下角 6 兵器槽支持点击/触摸直切（手机、平板与键鼠均能一键直选任意兵器）
    const slotMap = [
      ["slot-1", "rifle"],
      ["slot-2", "railgun"],
      ["slot-3", "shotgun"],
      ["slot-4", "rocket"],
      ["slot-5", "modao"],
      ["slot-6", "crossbow"],
    ];
    for (const [elId, wId] of slotMap) {
      document.getElementById(elId)?.addEventListener("pointerdown", (e) => {
        if (g.mode !== "playing") return;
        e.preventDefault();
        e.stopPropagation();
        g.weapons?.switchWeapon(wId);
        g.tutorial?.onWeaponSwitched();
      });
    }

    // 浏览器切后台自动暂停单机战局并挂起 Web Audio；切回前台恢复音频引擎
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (g.mode === "playing" && !g.mp?.active) {
          this.setMode("paused");
        }
        g.sound?.suspendForBackground?.();
      } else {
        g.sound?.resumeFromBackground?.();
      }
    });

    // 全局键盘：改键监听 + 实战快捷键
    window.addEventListener("keydown", (e) => {
      if (this.rebindingAction) {
        e.preventDefault();
        if (e.code !== "Escape") {
          g.settings.keys[this.rebindingAction] = e.code;
          saveSettings(g.settings);
          this.applyAllSettings();
        }
        this.rebindingAction = null;
        this.renderKeybindList();
        return;
      }

      if (g.mode === "shop" && (e.code === g.settings.keys.shop || e.code === "Escape")) {
        g.shop.closeAndStartNextWave();
        return;
      }
      if (g.mode !== "playing") return;

      const km = g.settings.keys;
      if (e.code === "Escape") {
        this.setMode("paused");
        return;
      }
      if (e.code === km.weapon1) {
        g.weapons.switchWeapon("rifle");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.weapon2) {
        g.weapons.switchWeapon("railgun");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.weapon3) {
        g.weapons.switchWeapon("shotgun");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.weapon4) {
        g.weapons.switchWeapon("rocket");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.weapon5) {
        g.weapons.switchWeapon("modao");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.weapon6) {
        g.weapons.switchWeapon("crossbow");
        g.tutorial.onWeaponSwitched();
      } else if (e.code === km.dash) {
        g.combat.triggerInkDash();
      } else if (e.code === (km.weaponArt || "KeyF")) {
        g.combat.triggerWeaponArt();
      } else if (e.code === km.ult) {
        g.combat.triggerInkUltimate();
      } else if (e.code === (km.toggleCamera || "KeyT")) {
        const tp = g.player.toggleThirdPerson();
        g.hud.pushFeed(tp ? "已切换至第三人称越肩侠客视角（按 T 切回第一人称）" : "已切回第一人称侠客双手视角", "#1d7f84");
      } else if (e.code === "KeyH" && g.modes?.modeId === "practice") {
        g.modes.summonPracticeBoss();
      } else if (e.code === km.reload) {
        g.weapons.startReload();
      } else if (e.code === km.mute) {
        const muted = g.sound.toggleMute();
        g.hud.pushFeed(muted ? "音频已静音" : "音频已恢复", "#b88228");
      } else if (g.mp?.isActive()) {
        if (e.code === "KeyZ") g.mp.sendQuickCallout(0);
        else if (e.code === "KeyX") g.mp.sendQuickCallout(1);
        else if (e.code === "KeyC") g.mp.sendQuickCallout(2);
        else if (e.code === "KeyV") g.mp.sendQuickCallout(3);
      }
    });

    window.addEventListener("wheel", (e) => {
      if (g.mode !== "playing") return;
      g.weapons.cycleWeapon(e.deltaY > 0 ? 1 : -1);
      g.tutorial.onWeaponSwitched();
    });
  }
}
