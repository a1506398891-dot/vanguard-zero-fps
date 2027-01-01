/**
 * VANGUARD ZERO · 墨影 — 全局水墨画卷配置、四境地图、难度、商店、设置持久化与排行榜
 */

export const MAPS = {
  gate: {
    id: "gate",
    name: "悬天龙阙 · 云上斗法台",
    subtitle: "鎏金双阙与八卦玉台，天门之外是浮空楼阁",
    skyUrl: "./assets/env/arena_sky.hdr",
    thumbUrl: "./assets/renders/view_gate.webp",
    fallbackTheme: {
      fog_color: "#d9e3d7", fog_density: .0094, sun_color:"#ffe9c3", sun_intensity:3,
      hemi_sky:"#d4f1ed", hemi_ground:"#365363", accent_light:"#62dad6",
      paper_tint:"#f6eed6", night_mode:0, dust_color:"#bd8a38",
    },
  },
  arena: {
    id: "arena",
    name: "云海墨山 · 宋风演武场",
    subtitle: "重檐凌云阁、汉白玉石阶高台与开阔青绿远山",
    modelUrl: "./assets/models/arena_map.glb",
    collidersUrl: "./assets/models/arena_colliders.json",
    skyUrl: "./assets/env/arena_sky.hdr",
    thumbUrl: "./assets/renders/view_arena.webp",
    fallbackTheme: {
      fog_color: "#ddd6c6",
      fog_density: 0.0044,
      sun_color: "#ffe4be",
      sun_intensity: 2.95,
      hemi_sky: "#e2dccb",
      hemi_ground: "#2a353d",
      accent_light: "#488e88",
      paper_tint: "#f5ebd6",
      night_mode: 0.0,
      dust_color: "#263b42",
    },
  },
  foundry: {
    id: "foundry",
    name: "赤壁熔金 · 冶铁古坊",
    subtitle: "宋风青铜双鼎炉、朱瓦木构飞廊与丹霞赤壁远峰",
    modelUrl: "./assets/models/map_foundry.glb",
    collidersUrl: "./assets/models/map_foundry_colliders.json",
    skyUrl: "./assets/env/sky_foundry.hdr",
    thumbUrl: "./assets/renders/view_foundry.webp",
    fallbackTheme: {
      fog_color: "#e6b482",
      fog_density: 0.0050,
      sun_color: "#ffbe78",
      sun_intensity: 3.2,
      hemi_sky: "#f2c288",
      hemi_ground: "#482218",
      accent_light: "#e6481e",
      paper_tint: "#f8e4c4",
      night_mode: 0.04,
      dust_color: "#802a14",
    },
  },
  skyport: {
    id: "skyport",
    name: "月夜青黛 · 天穹观星台",
    subtitle: "宋风重檐观星浑天仪、冰裂八卦地刻与孤月远峰",
    modelUrl: "./assets/models/map_skyport.glb",
    collidersUrl: "./assets/models/map_skyport_colliders.json",
    skyUrl: "./assets/env/sky_skyport.hdr",
    thumbUrl: "./assets/renders/view_skyport.webp",
    fallbackTheme: {
      fog_color: "#18304d",
      fog_density: 0.0048,
      sun_color: "#b4d6ff",
      sun_intensity: 2.85,
      hemi_sky: "#4c88c4",
      hemi_ground: "#121f36",
      accent_light: "#22b8c4",
      paper_tint: "#dae8f5",
      night_mode: 0.36,
      dust_color: "#98d8e6",
    },
  },
};

export const GAME_MODES = {
  duel: {id:"duel",name:"青龙降世",badge:"首领决斗",desc:"单挑青龙，击中眉心雷珠可打断蓄雷"},
  rush: {id:"rush",name:"四王连战",badge:"计时挑战",desc:"依次挑战饕餮、玄武、朱雀与青龙，斩将后自动补给"},
  endless: {
    id: "endless",
    name: "无尽演武",
    badge: "经典波次",
    desc: "波次递增 + 饕餮 / 玄武 / 朱雀三首领轮临 + 四象灵符 + 工坊淬炼",
  },
  censer: {
    id: "censer",
    name: "守护香炉",
    badge: "据点防御",
    desc: "守卫庭中青铜镇阵香炉（1000 HP），击退 3 波敌潮获胜",
  },
  blitz: {
    id: "blitz",
    name: "限时破阵",
    badge: "90秒突围",
    desc: "90 秒内疾斩 20 尊机关神兽，破心暴击额外 +2 秒",
  },
  sniper: {
    id: "sniper",
    name: "狙击试炼",
    badge: "破云神射",
    desc: "专精破云神臂炮（无限备弹），120 秒达成 15 点狙杀积分",
  },
  practice: {
    id: "practice",
    name: "演武靶场",
    badge: "自由试兵",
    desc: "免伤无限备弹试六兵、测 DPS，按 H 轮召饕餮 / 玄武 / 朱雀（不覆盖残卷存档）",
  },
};

export const WEATHERS = {
  auto: { id: "auto", name: "随境流转（随机天时）" },
  clear: { id: "clear", name: "晴岚晓雾" },
  rain: { id: "rain", name: "江南烟雨（地面水墨微光）" },
  petals: { id: "petals", name: "桃源落花" },
  snow: { id: "snow", name: "孤峰飞雪" },
};

export const WEAPON_SKINS = {
  default: {
    id: "default",
    name: "原器 · 乌木青瓷",
    reqCount: 0,
    desc: "宋风本色：紫光乌木、官窑青瓷与青铜错金原器",
    swatch: ["#2e221d", "#2a8a84", "#d4a84e"],
  },
  blue_white: {
    id: "blue_white",
    name: "青花瓷韵",
    reqCount: 3,
    desc: "解锁 3 项成就：景德镇莹白釉底配钴蓝缠枝青花纹饰",
    swatch: ["#f2f4f8", "#1d4c9c", "#9ab6dc"],
  },
  gold_inlay: {
    id: "gold_inlay",
    name: "错金银玄铁",
    reqCount: 8,
    desc: "解锁 8 项成就：深玄陨铁锻身嵌鎏金错银云雷暗纹",
    swatch: ["#181d26", "#e4b84a", "#cfd8e3"],
  },
  vermilion_gold: {
    id: "vermilion_gold",
    name: "朱漆描金御器",
    reqCount: 15,
    desc: "解锁 15 项成就：宫廷朱砂大漆覆身，描金游龙配翡翠点睛",
    swatch: ["#b81d18", "#ecc054", "#289c68"],
  },
  ink_god: {
    id: "ink_god",
    name: "墨神 · 泼金青绿",
    reqCount: 20,
    desc: "解锁 20 项成就：千里江山青绿泼墨与泥金笔锋御器典藏",
    swatch: ["#111720", "#1f9c88", "#f0c850"],
  },
};

export const DIFFICULTIES = {
  rookie: {
    id: "rookie",
    name: "初试锋芒",
    desc: "敌势平缓，适合熟悉兵器与山水走位",
    enemyHpMult: 0.8,
    enemyDmgMult: 0.72,
    enemySpeedMult: 0.9,
    fireRateMult: 1.2,
    creditMult: 1.15,
    scoreMult: 0.85,
  },
  elite: {
    id: "elite",
    name: "剑影争锋",
    desc: "攻守均衡的标准实战，推荐默认体验",
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemySpeedMult: 1.0,
    fireRateMult: 1.0,
    creditMult: 1.0,
    scoreMult: 1.0,
  },
  nightmare: {
    id: "nightmare",
    name: "绝境破阵",
    desc: "高伤疾行机关铁流，战绩积分 +50%",
    enemyHpMult: 1.32,
    enemyDmgMult: 1.38,
    enemySpeedMult: 1.14,
    fireRateMult: 0.82,
    creditMult: 1.25,
    scoreMult: 1.5,
  },
};

export const SHOP_UPGRADES = [
  {
    id: "damage",
    name: "淬火聚锋",
    desc: "全兵器攻击威力提升 +14% / 重",
    icon: "锋",
    baseCost: 220,
    stepCost: 160,
    maxLevel: 5,
  },
  {
    id: "mag",
    name: "玄铁扩容",
    desc: "全兵器弹匣与备弹上限 +20% / 重",
    icon: "匣",
    baseCost: 180,
    stepCost: 130,
    maxLevel: 4,
  },
  {
    id: "reload",
    name: "巧机速装",
    desc: "换弹与拉泵上膛提速 +15% / 重",
    icon: "机",
    baseCost: 170,
    stepCost: 120,
    maxLevel: 4,
  },
  {
    id: "armor",
    name: "金刚护身",
    desc: "最大罡气护盾与护甲各 +25 并回满",
    icon: "盾",
    baseCost: 200,
    stepCost: 150,
    maxLevel: 5,
  },
  {
    id: "mobility",
    name: "御风步法",
    desc: "奔行与闪避速度 +9%，罡气回充加快",
    icon: "风",
    baseCost: 190,
    stepCost: 140,
    maxLevel: 3,
  },
  {
    id: "resupply",
    name: "飞鸽补给",
    desc: "立即回满护甲罡气 + 补满全部兵器弹药",
    icon: "补",
    baseCost: 140,
    stepCost: 40,
    maxLevel: 99,
    consumable: true,
  },
];

/** 四象丹青灵符：每清一波进入工坊时免费三选一叠加的肉鸽赐福 */
export const BLESSINGS = [
  {
    id: "qinglong_dash",
    symbol: "青龙",
    icon: "龙",
    color: "#1d7f84",
    name: "青龙 · 疾风瞬步",
    desc: "墨影瞬步冷却缩短 -22%，瞬步后 2.5s 移速额外跃升 +20%",
  },
  {
    id: "qinglong_pierce",
    symbol: "青龙",
    icon: "贯",
    color: "#1d7f84",
    name: "青龙 · 穿云贯日",
    desc: "破云神臂炮与诸葛连弩的弱点破心暴击倍率额外 +0.45×",
  },
  {
    id: "baihu_leech",
    symbol: "白虎",
    icon: "虎",
    color: "#c87a24",
    name: "白虎 · 墨锋嗜血",
    desc: "每次斩杀敌军立刻回复 +12 罡气护盾与 +8 护甲",
  },
  {
    id: "baihu_modao",
    symbol: "白虎",
    icon: "刃",
    color: "#c87a24",
    name: "白虎 · 断墨反噬",
    desc: "断墨陌刀近战伤害 +35%，弹反飞弹反伤与墨韵充能翻倍",
  },
  {
    id: "zhuque_blast",
    symbol: "朱雀",
    icon: "雀",
    color: "#c92820",
    name: "朱雀 · 烈焰爆裂",
    desc: "弱点破心斩杀敌军时原地引爆 5.5m 朱砂烈焰（95 范围溅射）",
  },
  {
    id: "zhuque_qi",
    symbol: "朱雀",
    icon: "气",
    color: "#c92820",
    name: "朱雀 · 墨韵涌泉",
    desc: "所有途径获取的「泼墨江山」墨韵绝技充能速率 +40%",
  },
  {
    id: "xuanwu_aegis",
    symbol: "玄武",
    icon: "龟",
    color: "#2a6e9c",
    name: "玄武 · 不动如山",
    desc: "最大护甲与罡气立刻 +35，且全局所受伤害永久减免 14%",
  },
  {
    id: "xuanwu_ammo",
    symbol: "玄武",
    icon: "匣",
    color: "#2a6e9c",
    name: "玄武 · 满匣神机",
    desc: "每次斩杀敌军自动为当前兵器弹匣回填 25% 子弹（连杀不断弹）",
  },
];

export const DEFAULT_SETTINGS = {
  paintedSky: true,
  sceneScale: 1,
  renderPreset: "shuimo",
  outlineScale: 0.75, // 世界勾线缓冲（前景兵器恒定 1.0× 精描；0.75× 兼得无锯齿工笔与 200+ FPS）
  outlineStrength: 0.68, // 工笔铁线勾勒浓淡（0.0 ~ 1.4）
  paperStrength: 0.11, // 熟宣竹帘纤维纹理强度（0.0 ~ 0.25）
  vibrance: 1.16, // 宋画古矿彩饱和度（0.7 ~ 2.0）
  bloomStrength: 0.0,
  exposure: 1.04,
  sensitivity: 2.1,
  volume: 0.7,
  musicEnabled: true,
  slowMoEnabled: true,
  colorblindMode: false, // 无障碍色弱友好模式（朱砂红 -> 高对比琥珀橙）
  audioSubtitles: false, // 无障碍音效方向字幕
  disableScreenShake: false, // 无障碍关闭屏幕晃动与步态起伏
  touchControls: "auto", // 移动端触控按键显示策略：auto（自动探测） | on（始终显示） | off（关闭）
  crosshairStyle: "cross", // cross | dot | circle | tactical
  crosshairColor: "#c92820", // 朱砂红，在浅色宣纸与暗部均清晰醒目
  tutorialDone: false,
  selectedMap: "gate",
  selectedDifficulty: "elite",
  selectedMode: "duel",
  selectedWeather: "auto",
  selectedSkin: "default",
  keys: {
    forward: "KeyW",
    backward: "KeyS",
    left: "KeyA",
    right: "KeyD",
    jump: "Space",
    sprint: "ShiftLeft",
    dash: "KeyE",
    weaponArt: "KeyF",
    ult: "KeyQ",
    toggleCamera: "KeyT",
    reload: "KeyR",
    weapon1: "Digit1",
    weapon2: "Digit2",
    weapon3: "Digit3",
    weapon4: "Digit4",
    weapon5: "Digit5",
    weapon6: "Digit6",
    shop: "KeyB",
    mute: "KeyM",
  },
};

export const KEY_LABELS = {
  forward: "向前行进",
  backward: "向后撤步",
  left: "向左横移",
  right: "向右横移",
  jump: "腾跃",
  sprint: "疾行冲刺",
  dash: "墨影瞬步（无敌闪避）",
  weaponArt: "兵锋秘式（六兵专属绝招）",
  ult: "泼墨江山（满气绝技）",
  toggleCamera: "切换第一/第三人称侠客视角",
  reload: "更换弹匣",
  weapon1: "兵器 1 · 墨锋青瓷连铳",
  weapon2: "兵器 2 · 破云错金神臂炮",
  weapon3: "兵器 3 · 碎玉朱漆霰弹铳",
  weapon4: "兵器 4 · 惊雷火龙出水筒",
  weapon5: "兵器 5 · 断墨陌刀（挥砍/弹反）",
  weapon6: "兵器 6 · 穿云诸葛连弩（抛物穿透）",
  shop: "波间开启/关闭工坊",
  mute: "静音切换",
};

export function formatKeyCode(code) {
  if (!code) return "-";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  const map = {
    Space: "SPACE",
    ShiftLeft: "L-SHIFT",
    ShiftRight: "R-SHIFT",
    ControlLeft: "L-CTRL",
    AltLeft: "L-ALT",
    Tab: "TAB",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  };
  return map[code] || code.toUpperCase();
}

const VALID_PRESETS = new Set(["shuimo", "qinglv", "yeimo", "performance"]);
const STORAGE_SETTINGS = "vz_settings_v5_gongbi";
const LEGACY_SETTINGS_V4 = "vz_settings_v4_danqing";
const STORAGE_LEADERBOARD = "vz_leaderboard_v2";
const STORAGE_SAVE = "vz_run_save_v2";
const STORAGE_ACHIEVEMENTS = "vz_achievements_v1";

/** 检测玩家本地是否已有保存过的画质/键位配置（用于首次冷启动自动 GPU 分档） */
export function hasSavedSettings() {
  try {
    return Boolean(localStorage.getItem(STORAGE_SETTINGS));
  } catch (_) {
    return false;
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (!raw) {
      // 从旧版 v4 平滑迁移：保留玩家按键、灵敏度、准星与皮肤偏好，并自动启用新版工笔水墨默认参数
      const legacyRaw = localStorage.getItem(LEGACY_SETTINGS_V4);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        const migrated = {
          ...DEFAULT_SETTINGS,
          sensitivity: legacy.sensitivity ?? DEFAULT_SETTINGS.sensitivity,
          volume: legacy.volume ?? DEFAULT_SETTINGS.volume,
          musicEnabled: legacy.musicEnabled ?? DEFAULT_SETTINGS.musicEnabled,
          slowMoEnabled: legacy.slowMoEnabled ?? DEFAULT_SETTINGS.slowMoEnabled,
          colorblindMode: legacy.colorblindMode ?? DEFAULT_SETTINGS.colorblindMode,
          audioSubtitles: legacy.audioSubtitles ?? DEFAULT_SETTINGS.audioSubtitles,
          disableScreenShake: legacy.disableScreenShake ?? DEFAULT_SETTINGS.disableScreenShake,
          crosshairStyle: legacy.crosshairStyle ?? DEFAULT_SETTINGS.crosshairStyle,
          crosshairColor: legacy.crosshairColor ?? DEFAULT_SETTINGS.crosshairColor,
          tutorialDone: legacy.tutorialDone ?? DEFAULT_SETTINGS.tutorialDone,
          selectedMap: legacy.selectedMap ?? DEFAULT_SETTINGS.selectedMap,
          selectedDifficulty: legacy.selectedDifficulty ?? DEFAULT_SETTINGS.selectedDifficulty,
          selectedMode: legacy.selectedMode ?? DEFAULT_SETTINGS.selectedMode,
          selectedWeather: legacy.selectedWeather ?? DEFAULT_SETTINGS.selectedWeather,
          selectedSkin: legacy.selectedSkin ?? DEFAULT_SETTINGS.selectedSkin,
          keys: { ...DEFAULT_SETTINGS.keys, ...(legacy.keys || {}) },
        };
        return migrated;
      }
      return structuredClone(DEFAULT_SETTINGS);
    }
    const parsed = JSON.parse(raw);
    const merged = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      keys: { ...DEFAULT_SETTINGS.keys, ...(parsed.keys || {}) },
    };
    if (!VALID_PRESETS.has(merged.renderPreset)) {
      merged.renderPreset = "shuimo";
    }
    return merged;
  } catch (_) {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  } catch (_) {}
}

export function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(STORAGE_LEADERBOARD);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

export function addLeaderboardEntry(entry) {
  const list = loadLeaderboard();
  list.push({
    ...entry,
    date: new Date().toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }),
  });
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, 12);
  try {
    localStorage.setItem(STORAGE_LEADERBOARD, JSON.stringify(trimmed));
    if (trimmed.length > 0) {
      localStorage.setItem("vz_best_score", String(trimmed[0].score));
    }
  } catch (_) {}
  return trimmed;
}

export function clearLeaderboard() {
  try {
    localStorage.removeItem(STORAGE_LEADERBOARD);
  } catch (_) {}
}

export function saveRunProgress(snapshot) {
  try {
    localStorage.setItem(STORAGE_SAVE, JSON.stringify({ ...snapshot, savedAt: Date.now() }));
  } catch (_) {}
}

export function loadRunProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_SAVE);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function clearRunProgress() {
  try {
    localStorage.removeItem(STORAGE_SAVE);
  } catch (_) {}
}

/** 打包导出完整 JSON 存档（设置 + 44 项成就与皮肤进度 + 战绩风云榜 + 残卷进度） */
export function exportSaveBundle() {
  let achievements = null;
  try {
    const rawAch = localStorage.getItem(STORAGE_ACHIEVEMENTS);
    achievements = rawAch ? JSON.parse(rawAch) : null;
  } catch (_) {}

  return JSON.stringify(
    {
      schema: "vanguard-zero-save-v1",
      exportedAt: new Date().toISOString(),
      settings: loadSettings(),
      achievements,
      leaderboard: loadLeaderboard(),
      runSave: loadRunProgress(),
    },
    null,
    2
  );
}

/** 校验并导入 JSON 存档包，返回 { ok, summary, error } */
export function importSaveBundle(jsonText) {
  try {
    const data = JSON.parse(jsonText);
    if (!data || typeof data !== "object") {
      return { ok: false, error: "存档文件格式无效（非 JSON 对象）" };
    }
    if (data.settings && typeof data.settings === "object") {
      const merged = {
        ...DEFAULT_SETTINGS,
        ...data.settings,
        keys: { ...DEFAULT_SETTINGS.keys, ...(data.settings.keys || {}) },
      };
      if (!VALID_PRESETS.has(merged.renderPreset)) merged.renderPreset = "shuimo";
      saveSettings(merged);
    }
    if (data.achievements && typeof data.achievements === "object") {
      localStorage.setItem(STORAGE_ACHIEVEMENTS, JSON.stringify(data.achievements));
    }
    if (Array.isArray(data.leaderboard)) {
      localStorage.setItem(STORAGE_LEADERBOARD, JSON.stringify(data.leaderboard.slice(0, 12)));
    }
    if (data.runSave && typeof data.runSave === "object") {
      localStorage.setItem(STORAGE_SAVE, JSON.stringify(data.runSave));
    } else if (data.runSave === null) {
      clearRunProgress();
    }
    const achCount = Array.isArray(data.achievements?.unlocked) ? data.achievements.unlocked.length : 0;
    const lbCount = Array.isArray(data.leaderboard) ? data.leaderboard.length : 0;
    return {
      ok: true,
      summary: `已导入设置、${achCount} 项成就、${lbCount} 条风云榜战绩`,
    };
  } catch (err) {
    return { ok: false, error: `解析 JSON 失败：${err.message}` };
  }
}
