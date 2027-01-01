import { MAPS, DIFFICULTIES, GAME_MODES, saveSettings, loadRunProgress, loadLeaderboard } from "./config.js";
import { isTrial, timeLabel } from "./trial.js";
import { ACHIEVEMENT_DEFS } from "./achievements.js";

const paths = {
  duel: "M3 2l1 6 4 2 4-3 4 3 4-2 1-6m-2 8 2 5-4-1-2 6-3 2-3-2-2-6-4 1 2-5m3 2 2 2m6-2-2 2m-3 4h2M8 7 6 3m10 4 2-4",
  rush: "M3 21h18M4 17 2 6l6 5 4-9 4 9 6-5-2 11ZM12 11v2",
  endless: "M12 12C9 8 8 7 6 7a5 5 0 0 0 0 10c4 0 8-10 12-10a5 5 0 1 1 0 10c-2 0-3-1-6-5Z",
  censer: "M12 2 3 5v6q0 6 9 11 9-5 9-11V5ZM12 6v11M8 10l4-4 4 4",
  blitz: "M9 2h6m-3 0v3m6 2 2-2M12 5a8.5 8.5 0 1 1-8.5 8.5A8.5 8.5 0 0 1 12 5ZM12 9v5l3 2",
  sniper: "M12 3.5a8.5 8.5 0 1 1-8.5 8.5A8.5 8.5 0 0 1 12 3.5ZM12 1v6m0 10v6M1 12h6m10 0h6M12 11v2m-1-1h2",
  practice: "M20 11a8.5 8.5 0 1 1-8-8M16 12a4.5 4.5 0 1 1-5-5m0 5L21 2m-5 5V4l4-3v3h3l-3 3Z",
  armory: "M4 2l3 1 12 13-3 3L3 6ZM14 20l6-6m-2 4 4 4M10 20l-6-6m2 4-4 4M5 16l4-4m5-5 4-4 4-1-1 4-4 4",
  trophy: "M6 3h12v5q0 7-6 8-6-1-6-8ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 4v4m-5 1h10",
  medal: "M12 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM7 14l-2 8 7-4 7 4-2-8M12 6l2 3-2 3-2-3Z",
  settings: "M9 3l.5-1h5l.7 2.7 2.2 1.2 2.6-.8 2.3 4-2 2v2l2 2-2.4 4-2.6-.7-2.2 1.3-.6 2.3h-5l-.7-2.6-2.1-1.2-2.6.8-2.4-4 2-2v-2l-2-2 2.4-4 2.6.8 2.1-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
  party: "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20q0-6 7-6t7 6M16 4q6 4 0 8m2 2q4 1 4 6",
  go: "M2 12h19m-7-7 7 7-7 7",
  audio: "M3 9h4l6-5v16l-6-5H3ZM17 8q4 4 0 8m2-11q6 7 0 14",
  silent: "M3 9h4l6-5v16l-6-5H3ZM17 9l5 6m-5 0 5-6",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6",
  shrink: "M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6",
  camera: "M2 7h5l2-3h6l2 3h5v13H2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  pause: "M8 5v14m8-14v14",
  tick: "M4 12l5 5 11-11",
};
function icon(name) {
  return `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

const byId = (id) => document.getElementById(id);
const notes = {
  duel: "击中眉心雷珠打断蓄雷，移出雷圈避伤",
  rush: "饕餮、玄武、朱雀、青龙，逐战补给",
  endless: "每 3 波挑战一位首领，清场后可强化兵器",
  censer: "守住庭院中的香炉，击退 3 波敌军",
  blitz: "90 秒内击败 20 名敌人，破心加时 2 秒",
  sniper: "120 秒内狙杀得 15 分，破心得双分",
  practice: "免伤、无限备弹，可召唤三位首领试招",
};
const diffNotes = {
  rookie: "敌人较弱 · 战功 ×0.85", elite: "标准挑战 · 战功 ×1.0", nightmare: "敌人更快更强 · 战功 ×1.5",
};
export class Lobby {
  constructor(game) {
    this.game = game;
    document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });
    const sound = byId("btn-sound"), full = byId("btn-fullscreen");
    sound.onclick = () => {
      game.sound.toggleMute();
      this.syncAudio();
    };
    if (!document.fullscreenEnabled) full.hidden = true;
    full.onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { this.notify("浏览器未允许切换全屏"); }
    };
    document.addEventListener("fullscreenchange", () => {
      const active = !!document.fullscreenElement;
      full.title = full.ariaLabel = active ? "退出全屏" : "全屏";
      full.innerHTML = icon(active ? "shrink" : "expand");
    });
    const dialog = byId("replace-run");
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "discard") game.discardSavedRun();
    });
  }

  syncAudio() {
    const b = byId("btn-sound"), muted = this.game.sound.muted;
    b.title = b.ariaLabel = muted ? "恢复声音" : "静音";
    b.innerHTML = icon(muted ? "silent" : "audio");
  }

  notify(text, sticky = false) {
    const el = byId("start-status");
    clearTimeout(this._timer);
    el.classList.toggle("hidden", !text);
    el.textContent = text;
    if (!sticky && text) this._timer = setTimeout(() => this.notify(""), 4200);
  }

  setProgress(pct) {
    byId("loading-bar-fill").style.width = pct + "%";
    byId("play-text").textContent = pct < 100 ? `准备中  ${pct}%` : "开始战斗";
    document.querySelectorAll("[data-wait]").forEach(el => { el.disabled = pct < 100; });
    byId("menu-screen").classList.toggle("preparing", pct < 100);
  }

  confirmDiscard() {
    const run = loadRunProgress();
    if (!run) return;
    byId("save-warning").textContent = `「${MAPS[run.mapId]?.name.split(" · ")[0] || "上局"}」第 ${run.wave+1} 波的进度将被删除，成就和战绩会保留。`;
    const dialog = byId("replace-run");
    dialog.returnValue = "cancel";
    dialog.showModal();
  }

  async changeMap(item) {
    const g = this.game;
    byId("menu-screen").dataset.map = item.id;
    if (g.mode === "loading") return;
    try {
      await g.loadAndActivateMap(item.id);
    } catch (err) {
      if (g.activeMapId === item.id) this.notify("战境预览加载失败，开战时会重试。");
    }
  }

  async launch(resume) {
    if (this.busy || this.game.mode === "loading") return;
    this.busy = true;
    const screen = document.querySelector(".overlay-screen:not(.hidden)");
    if (screen) screen.inert = true;
    const delay = setTimeout(() => this.notify("正在进入战境…", true), 150);
    const g = this.game;
    const before = [g.activeMapId, g.activeModeId, g.activeDifficultyId];
    try {
      if (resume) await g.continueSavedMatch();
      else await g.startNewMatch();
      this.notify("");
    } catch (error) {
      [g.activeMapId, g.activeModeId, g.activeDifficultyId] = before;
      console.error("战局启动失败", error);
      this.notify("战境加载失败，进度已保留。请检查网络后重试。");
    } finally {
      clearTimeout(delay);
      if (screen) screen.inert = false;
      this.busy = false;
    }
  }

  refresh() {
    const g = this.game;
    byId("menu-screen").dataset.map = g.activeMapId;
    const refreshRecord=()=>{
      const s=g.settings;
      const key=[s.selectedMode,s.selectedMap,s.selectedDifficulty].join(".");
      const best=g.achievements.profile.stats.trialTimes?.[key];
      const note=diffNotes[s.selectedDifficulty] || diffNotes.elite;
      byId("diff-note").textContent=(isTrial(s.selectedMode) && Number(best)>0 ? "最佳 "+timeLabel(best)+"　" : "")+note;
    };
    const build = (group, items, key, draw) => {
      const wrap = byId(group + "-selector");
      const field = "active" + key + "Id";
      const select = (item) => {
        for (const b of wrap.children) {
          const active = b.dataset[group + "Id"] === item.id;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        }
        byId(group + "-note").textContent = group === "map" ? item.name.split(" · ")[1]
          : group === "mode" ? notes[item.id] : diffNotes[item.id];
      };
      wrap.replaceChildren();
      Object.values(items).forEach((item, i) => {
        const b = document.createElement("button");
        b.className = group === "map" ? "map-card" : group + "-btn";
        b.dataset[group + "Id"] = item.id;
        b.innerHTML = draw(item, i);
        b.title = item.subtitle || item.desc;
        b.onclick = () => {
          g.settings["selected" + key] = item.id;
          if (key !== "Map" || g.mode !== "loading") g[field] = item.id;
          saveSettings(g.settings);
          select(item);
          refreshRecord();
          if (key === "Map") this.changeMap(item);
        };
        wrap.appendChild(b);
      });
      select(items[g[field]] || Object.values(items)[0]);
    };
    build("map", MAPS, "Map", m => `
      <img src="${m.thumbUrl}" alt=""><strong>${m.name.split(" · ")[0]}</strong><i>${icon("tick")}</i>`);
    build("mode", GAME_MODES, "Mode", m => `${icon(m.id)}<strong>${m.name}</strong>`);
    build("diff", DIFFICULTIES, "Difficulty", (d,i) =>
      `<span aria-hidden="true">${"<i></i>".repeat(i+1)}</span>${d.name}`);
    const run = loadRunProgress();
    refreshRecord();
    const cont = byId("btn-continue");
    byId("continue-row").classList.toggle("hidden", !(run?.wave >= 1));
    if (run?.wave >= 1) cont.textContent = `继续上局　·　${MAPS[run.mapId]?.name.split(" · ")[0] || "云海墨山"}　${GAME_MODES[run.modeId]?.name || "无尽演武"}　·　第 ${run.wave+1} 波　→`;
    const best = loadLeaderboard()[0]?.score;
    let fallback = 0;
    try { fallback = Number(localStorage.getItem("vz_best_score")) || 0; } catch {}
    byId("best-score-val").textContent = (best ?? fallback).toLocaleString();
    byId("achievement-count").textContent = `${g.achievements.getUnlockedCount()}/${ACHIEVEMENT_DEFS.length}`;
    this.syncAudio();
  }
}

