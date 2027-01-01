import { WEAPON_SKINS } from "./config.js";

const STORAGE_ACHIEVEMENTS = "vz_achievements_v1";

/**
 * 44 项国风战功成就全录（累计达 3 / 8 / 15 / 20 项分别解锁青花瓷、错金银、朱漆描金、墨神泼金青绿侠客与兵器皮肤）
 */
export const ACHIEVEMENT_DEFS = [
  // 一、斩敌建功（5 项）
  { id: "kill_1", name: "初试墨锋", desc: "累计斩落 1 尊机关神兽", icon: "斩", check: (s) => s.kills >= 1 },
  { id: "kill_10", name: "墨染千军", desc: "累计斩落 10 尊机关神兽", icon: "锋", check: (s) => s.kills >= 10 },
  { id: "kill_30", name: "破阵先锋", desc: "累计斩落 30 尊机关神兽", icon: "阵", check: (s) => s.kills >= 30 },
  { id: "kill_80", name: "丹青战将", desc: "累计斩落 80 尊机关神兽", icon: "将", check: (s) => s.kills >= 80 },
  { id: "kill_200", name: "镇世墨圣", desc: "累计斩落 200 尊机关神兽", icon: "圣", check: (s) => s.kills >= 200 },

  // 二、破心折臂（6 项）
  { id: "crit_1", name: "一点破心", desc: "累计完成 1 次弱点破心斩杀", icon: "破", check: (s) => s.headshots >= 1 },
  { id: "crit_10", name: "百步穿杨", desc: "累计完成 10 次弱点破心斩杀", icon: "杨", check: (s) => s.headshots >= 10 },
  { id: "crit_40", name: "神目如炬", desc: "累计完成 40 次弱点破心斩杀", icon: "炬", check: (s) => s.headshots >= 40 },
  { id: "dismember_1", name: "折臂断机", desc: "累计击崩 1 次敌军机关双臂", icon: "折", check: (s) => s.dismembers >= 1 },
  { id: "dismember_10", name: "巧解鲁班", desc: "累计击崩 10 次敌军机关双臂", icon: "解", check: (s) => s.dismembers >= 10 },
  { id: "chain_1", name: "连环蛊爆", desc: "引爆青铜赤蛊蛛鼎触发连锁斩杀", icon: "爆", check: (s) => s.chainKills >= 1 },

  // 三、连斩神威（4 项）
  { id: "streak_2", name: "双斩落印", desc: "达成 2 连斩触发「双斩」朱砂印", icon: "双", check: (s) => s.maxStreak >= 2 },
  { id: "streak_3", name: "三绝连锋", desc: "达成 3 连斩触发「三绝」朱砂印", icon: "绝", check: (s) => s.maxStreak >= 3 },
  { id: "streak_5", name: "五连神锋", desc: "达成 5 连斩触发「五连神锋」", icon: "神", check: (s) => s.maxStreak >= 5 },
  { id: "streak_8", name: "墨影无双", desc: "达成 8 连斩触发「无双」传说印", icon: "双", check: (s) => s.maxStreak >= 8 },

  // 四、四兵宗师（5 项）
  { id: "rifle_15", name: "青瓷连珠", desc: "使用墨锋青瓷连铳斩获 15 敌", icon: "铳", check: (s) => s.weaponKills.rifle >= 15 },
  { id: "railgun_10", name: "贯日神臂", desc: "使用破云错金神臂炮斩获 10 敌", icon: "炮", check: (s) => s.weaponKills.railgun >= 10 },
  { id: "shotgun_10", name: "霹雳碎玉", desc: "使用碎玉朱漆霰弹铳斩获 10 敌", icon: "玉", check: (s) => s.weaponKills.shotgun >= 10 },
  { id: "rocket_8", name: "火龙出水", desc: "使用惊雷火龙出水筒斩获 8 敌", icon: "龙", check: (s) => s.weaponKills.rocket >= 8 },
  { id: "breath_3", name: "屏息凝神", desc: "开镜屏息稳镜状态下完成 3 次斩杀", icon: "息", check: (s) => s.breathKills >= 3 },

  // 五、首领与波次（5 项）
  { id: "wave_1", name: "初定风波", desc: "清空第 1 波敌军进入工坊淬炼", icon: "波", check: (s) => s.maxWaveCleared >= 1 },
  { id: "wave_3", name: "三波立威", desc: "清空第 3 波敌军", icon: "威", check: (s) => s.maxWaveCleared >= 3 },
  { id: "wave_6", name: "六阵长驱", desc: "清空第 6 波敌军", icon: "驱", check: (s) => s.maxWaveCleared >= 6 },
  { id: "boss_phase", name: "破盾碎阵", desc: "击破首领巨像阶段切换至二阶或三阶", icon: "盾", check: (s) => s.bossPhaseBreaks >= 1 },
  { id: "boss_1", name: "屠灭饕餮", desc: "斩落三阶段饕餮镇世巨像", icon: "饕", check: (s) => s.bossKills >= 1 },

  // 六、新模式、游历与工坊（5 项）
  { id: "mode_duel", name: "龙门点睛", desc: "单挑击败青龙司雷天君", icon: "龙", check: (s) => s.modeWins.duel >= 1 },
  { id: "mode_rush", name: "四王尽破", desc: "在四王连战中一命通关", icon: "王", check: (s) => s.modeWins.rush >= 1 },
  { id: "mode_censer", name: "香炉永燃", desc: "在「守护香炉」模式守阵大捷", icon: "炉", check: (s) => s.modeWins.censer >= 1 },
  { id: "mode_blitz", name: "疾风破阵", desc: "在「限时破阵」模式时限内大捷", icon: "疾", check: (s) => s.modeWins.blitz >= 1 },
  { id: "mode_sniper", name: "穿云宗师", desc: "在「狙击试炼」模式试炼大捷", icon: "狙", check: (s) => s.modeWins.sniper >= 1 },
  { id: "maps_all", name: "踏遍三境", desc: "在云海墨山、赤壁熔金、月夜青黛均曾入阵", icon: "境", check: (s) => ["arena","foundry","skyport"].every(id=>s.mapsVisited.includes(id)) },
  { id: "shop_5", name: "工坊巧匠", desc: "累计在波间工坊完成 5 次淬炼升级", icon: "匠", check: (s) => s.shopBuys >= 5 },
  { id: "modao_deflect", name: "陌刀弹锋", desc: "使用断墨陌刀挥砍或格挡弹反敌方飞弹", icon: "刀", check: (s) => (s.deflects || 0) >= 1 },
  { id: "crossbow_pierce", name: "连弩穿杨", desc: "使用诸葛连弩一箭连续穿透 2 名以上敌军", icon: "弩", check: (s) => (s.crossbowPierces || 0) >= 1 },
  { id: "ink_dash_5", name: "缩地成寸", desc: "累计施展 5 次「墨影瞬步」闪避身法", icon: "瞬", check: (s) => (s.dashes || 0) >= 5 },
  { id: "ink_ult_1", name: "泼墨江山", desc: "首次满气释放绝技「泼墨江山 · 墨龙破阵」", icon: "墨", check: (s) => (s.ultimates || 0) >= 1 },
  { id: "ink_ult_triple", name: "墨龙荡寇", desc: "单次「泼墨江山」绝技同时斩落 3 尊以上敌军", icon: "龙", check: (s) => (s.maxUltKills || 0) >= 3 },
  { id: "xuanwu_slayer", name: "镇海伏玄武", desc: "斩落三阶段玄武镇海巨像", icon: "玄", check: (s) => (s.xuanwuKills || 0) >= 1 },
  { id: "jar_kill", name: "借火破阵", desc: "引爆庭院朱砂火药坛炸毁敌军机关", icon: "火", check: (s) => (s.jarKills || 0) >= 1 },
  { id: "blessing_3", name: "四象加身", desc: "累计在波间工坊恭请 3 次四象丹青灵符", icon: "符", check: (s) => (s.blessingsPicked || 0) >= 3 },
  { id: "weapon_art_5", name: "兵锋宗师", desc: "累计施展 5 次 F 键「兵锋秘式」兵器绝招", icon: "秘", check: (s) => (s.weaponArts || 0) >= 5 },
  { id: "style_s", name: "画境墨神", desc: "在实战连斩中登临最高评阶「S · 墨神」", icon: "神", check: (s) => (s.sRanks || 0) >= 1 },
  { id: "zhuque_slayer", name: "焚天折翼", desc: "斩落三阶段南方神兽「朱雀焚天明王」", icon: "雀", check: (s) => (s.zhuqueKills || 0) >= 1 },
  { id: "dual_view_kill", name: "侠影纵横", desc: "按 T 切换第三人称侠客视角完成 3 次斩杀", icon: "侠", check: (s) => (s.thirdPersonKills || 0) >= 3 },
];

function defaultProfile() {
  return {
    unlocked: [],
    stats: {
      kills: 0,
      headshots: 0,
      dismembers: 0,
      chainKills: 0,
      maxStreak: 0,
      breathKills: 0,
      bossKills: 0,
      xuanwuKills: 0,
      zhuqueKills: 0,
      thirdPersonKills: 0,
      jarKills: 0,
      blessingsPicked: 0,
      bossPhaseBreaks: 0,
      maxWaveCleared: 0,
      shopBuys: 0,
      deflects: 0,
      crossbowPierces: 0,
      dashes: 0,
      weaponArts: 0,
      sRanks: 0,
      ultimates: 0,
      maxUltKills: 0,
      mapsVisited: [],
      weaponKills: { rifle: 0, railgun: 0, shotgun: 0, rocket: 0, modao: 0, crossbow: 0 },
      trialTimes: {},
      modeWins: { duel:0, rush:0, censer: 0, blitz: 0, sniper: 0 },
    },
  };
}

/**
 * 成就收藏与丹青武器皮肤解锁系统
 */
export class AchievementSystem {
  constructor(game) {
    this.game = game;
    this.profile = this._load();
    this.toastQueue = [];
    this.toastTimer = 0;
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_ACHIEVEMENTS);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw);
      const base = defaultProfile();
      return {
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
        stats: {
          ...base.stats,
          ...(parsed.stats || {}),
          weaponKills: { ...base.stats.weaponKills, ...(parsed.stats?.weaponKills || {}) },
          modeWins: { ...base.stats.modeWins, ...(parsed.stats?.modeWins || {}) },
          mapsVisited: Array.isArray(parsed.stats?.mapsVisited) ? parsed.stats.mapsVisited : [],
        },
      };
    } catch (_) {
      return defaultProfile();
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_ACHIEVEMENTS, JSON.stringify(this.profile));
    } catch (_) {}
  }

  getUnlockedCount() {
    return this.profile.unlocked.length;
  }

  isSkinUnlocked(skinId) {
    const skin = WEAPON_SKINS[skinId];
    if (!skin) return false;
    return this.getUnlockedCount() >= skin.reqCount;
  }

  _evaluate() {
    const unlockedSet = new Set(this.profile.unlocked);
    const newly = [];
    for (const def of ACHIEVEMENT_DEFS) {
      if (!unlockedSet.has(def.id) && def.check(this.profile.stats)) {
        this.profile.unlocked.push(def.id);
        unlockedSet.add(def.id);
        newly.push(def);
      }
    }
    if (newly.length > 0) {
      this._save();
      for (const ach of newly) {
        this.toastQueue.push(ach);
        this.game.sound.playAchievementUnlock();
      }
      // 检测是否刚刚达到某款武器皮肤解锁门槛
      const cnt = this.profile.unlocked.length;
      for (const skin of Object.values(WEAPON_SKINS)) {
        if (skin.reqCount > 0 && cnt >= skin.reqCount && cnt - newly.length < skin.reqCount) {
          this.game.hud.pushFeed(`丹青御器解锁：可在【成就涂装】换装「${skin.name}」！`, "#e2b24e");
        }
      }
    }
  }

  recordMapVisit(mapId) {
    if (!mapId) return;
    if (!this.profile.stats.mapsVisited.includes(mapId)) {
      this.profile.stats.mapsVisited.push(mapId);
      this._save();
      this._evaluate();
    }
  }

  recordKill(res, weaponId, streak, isHoldingBreath, isThirdPerson = false) {
    const s = this.profile.stats;
    s.kills += 1;
    if (res.isCrit) s.headshots += 1;
    if (res.dismembered) s.dismembers += 1;
    if (res.chainKills > 0) s.chainKills += res.chainKills;
    if (streak > s.maxStreak) s.maxStreak = streak;
    if (isHoldingBreath) s.breathKills += 1;
    if (isThirdPerson) s.thirdPersonKills = (s.thirdPersonKills || 0) + 1;
    if (res.enemy?.typeId==="boss") s.bossKills += 1;
    if (res.enemy?.spec?.isXuanwu) s.xuanwuKills = (s.xuanwuKills || 0) + 1;
    if (res.enemy?.spec?.isZhuque) s.zhuqueKills = (s.zhuqueKills || 0) + 1;
    if (weaponId && s.weaponKills[weaponId] !== undefined) {
      s.weaponKills[weaponId] += 1;
    }
    this._save();
    this._evaluate();
  }

  recordDismemberOnly() {
    this.profile.stats.dismembers += 1;
    this._save();
    this._evaluate();
  }

  recordWaveClear(wave) {
    if (wave > this.profile.stats.maxWaveCleared) {
      this.profile.stats.maxWaveCleared = wave;
    }
    this._save();
    this._evaluate();
  }

  recordBossPhaseBreak() {
    this.profile.stats.bossPhaseBreaks += 1;
    this._save();
    this._evaluate();
  }

  recordModeWin(modeId) {
    if (this.profile.stats.modeWins[modeId] !== undefined) {
      this.profile.stats.modeWins[modeId] += 1;
      this._save();
      this._evaluate();
    }
  }

  recordShopBuy() {
    this.profile.stats.shopBuys += 1;
    this._save();
    this._evaluate();
  }

  recordDeflect() {
    this.profile.stats.deflects = (this.profile.stats.deflects || 0) + 1;
    this._save();
    this._evaluate();
  }

  recordCrossbowPierce(pierceCount = 2) {
    if (pierceCount >= 2) {
      this.profile.stats.crossbowPierces = (this.profile.stats.crossbowPierces || 0) + 1;
      this._save();
      this._evaluate();
    }
  }

  recordDash() {
    this.profile.stats.dashes = (this.profile.stats.dashes || 0) + 1;
    this._save();
    this._evaluate();
  }

  recordUltimate(ultKills = 0) {
    this.profile.stats.ultimates = (this.profile.stats.ultimates || 0) + 1;
    if (ultKills > (this.profile.stats.maxUltKills || 0)) {
      this.profile.stats.maxUltKills = ultKills;
    }
    this._save();
    this._evaluate();
  }

  recordJarKill(count = 1) {
    if (count > 0) {
      this.profile.stats.jarKills = (this.profile.stats.jarKills || 0) + count;
      this._save();
      this._evaluate();
    }
  }

  recordBlessingPick() {
    this.profile.stats.blessingsPicked = (this.profile.stats.blessingsPicked || 0) + 1;
    this._save();
    this._evaluate();
  }

  recordWeaponArt() {
    this.profile.stats.weaponArts = (this.profile.stats.weaponArts || 0) + 1;
    this._save();
    this._evaluate();
  }

  recordSRank() {
    this.profile.stats.sRanks = (this.profile.stats.sRanks || 0) + 1;
    this._save();
    this._evaluate();
  }

  /** 每帧推进成就解锁宣纸横幅队列 */
  update(realDt) {
    const el = document.getElementById("achievement-toast");
    if (!el) return;
    if (this.toastTimer > 0) {
      this.toastTimer -= realDt;
      if (this.toastTimer <= 0) {
        el.classList.add("hidden");
      }
    } else if (this.toastQueue.length > 0) {
      const ach = this.toastQueue.shift();
      const titleEl = document.getElementById("ach-toast-title");
      const descEl = document.getElementById("ach-toast-desc");
      const iconEl = document.getElementById("ach-toast-icon");
      if (titleEl) titleEl.textContent = `成就达成 · ${ach.name}`;
      if (descEl) descEl.textContent = `${ach.desc}（已收集 ${this.profile.unlocked.length}/${ACHIEVEMENT_DEFS.length}）`;
      if (iconEl) iconEl.textContent = ach.icon;
      el.classList.remove("hidden");
      this.toastTimer = 3.2;
    }
  }
}
