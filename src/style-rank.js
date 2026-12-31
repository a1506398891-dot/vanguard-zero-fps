/**
 * VANGUARD ZERO · 墨影 — 第 15 轮「水墨画境」战斗连评系统 (Style Rank)
 * 五阶书法评阶：D 写意 → C 泼墨 → B 丹青 → A 惊鸿 → S 墨神
 * 机制：鼓励换兵轮转、破心暴击、折臂断机、陌刀弹反、连弩穿杨、兵锋秘式与无伤身法，赋予可感知实战增益！
 */

export const STYLE_TIERS = [
  {
    id: "D",
    idx: 0,
    name: "写意",
    stamp: "写",
    min: 0,
    max: 100,
    decay: 5.5,
    color: "#6b7480",
    glow: "rgba(107, 116, 128, 0.35)",
    perk: "初落淡墨",
    moveMult: 1.0,
    qiMult: 1.0,
    reloadMult: 1.0,
    scoreMult: 1.0,
    shieldOnKill: 0,
    goldenInk: false,
  },
  {
    id: "C",
    idx: 1,
    name: "泼墨",
    stamp: "泼",
    min: 100,
    max: 240,
    decay: 8.5,
    color: "#1d7f84",
    glow: "rgba(29, 127, 132, 0.42)",
    perk: "聚气 +10%",
    moveMult: 1.03,
    qiMult: 1.10,
    reloadMult: 1.0,
    scoreMult: 1.08,
    shieldOnKill: 0,
    goldenInk: false,
  },
  {
    id: "B",
    idx: 2,
    name: "丹青",
    stamp: "丹",
    min: 240,
    max: 430,
    decay: 12.0,
    color: "#2a8c5c",
    glow: "rgba(42, 140, 92, 0.48)",
    perk: "步法 +10% · 聚气 +20%",
    moveMult: 1.10,
    qiMult: 1.20,
    reloadMult: 1.06,
    scoreMult: 1.16,
    shieldOnKill: 0,
    goldenInk: false,
  },
  {
    id: "A",
    idx: 3,
    name: "惊鸿",
    stamp: "鸿",
    min: 430,
    max: 660,
    decay: 16.5,
    color: "#c8861e",
    glow: "rgba(200, 134, 30, 0.55)",
    perk: "速装 +15% · 赏金 +25%",
    moveMult: 1.13,
    qiMult: 1.28,
    reloadMult: 1.15,
    scoreMult: 1.25,
    shieldOnKill: 0,
    goldenInk: false,
  },
  {
    id: "S",
    idx: 4,
    name: "墨神",
    stamp: "神",
    min: 660,
    max: 920,
    decay: 22.0,
    color: "#c92820",
    glow: "rgba(201, 40, 32, 0.68)",
    perk: "速装 +25% · 赏金 +40% · 斩杀回盾 · 御墨金芒",
    moveMult: 1.16,
    qiMult: 1.36,
    reloadMult: 1.25,
    scoreMult: 1.40,
    shieldOnKill: 8,
    goldenInk: true,
  },
];

export class StyleRankSystem {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.score = 0;
    this.tierIdx = 0;
    this.peakTierIdx = 0;
    this.graceTimer = 0;
    this.pulseTimer = 0;
    this.lastWeaponId = null;
    this.recentTags = []; // { text, color, ttl }
  }

  getTier() {
    return STYLE_TIERS[this.tierIdx] || STYLE_TIERS[0];
  }

  getBuffs() {
    const t = this.getTier();
    const span = Math.max(1, t.max - t.min);
    const progress = Math.max(0, Math.min(1, (this.score - t.min) / span));
    return {
      tier: t,
      rankId: t.id,
      rankName: t.name,
      stamp: t.stamp,
      perk: t.perk,
      color: t.color,
      glow: t.glow,
      score: Math.round(this.score),
      progress,
      active: this.score > 8,
      pulse: this.pulseTimer,
      recentTags: this.recentTags,
      moveMult: t.moveMult,
      qiMult: t.qiMult,
      reloadMult: t.reloadMult,
      scoreMult: t.scoreMult,
      shieldOnKill: t.shieldOnKill,
      goldenInk: t.goldenInk,
    };
  }

  /** 记录精彩战斗招式，返回实际增幅后的画境墨意点数 */
  addAction(basePoints, label = "", weaponId = null, color = "#d49a24") {
    let pts = basePoints;
    let varietyBonus = false;
    if (weaponId && this.lastWeaponId && weaponId !== this.lastWeaponId && basePoints >= 45) {
      pts = Math.round(pts * 1.35);
      varietyBonus = true;
    }
    if (weaponId && basePoints >= 40) {
      this.lastWeaponId = weaponId;
    }

    const prevIdx = this.tierIdx;
    this.score = Math.min(920, this.score + pts);
    this.graceTimer = Math.max(this.graceTimer, 1.85);
    this.pulseTimer = 1.0;

    if (label) {
      this._pushTag(`+${pts} ${label}`, color);
    }
    if (varietyBonus) {
      this._pushTag("兵锋轮转 ×1.35", "#248c84");
    }

    this._recomputeTier(prevIdx);
    return pts;
  }

  /** 受击扣减画境墨意值（鼓励瞬步闪避与陌刀弹反） */
  onPlayerDamaged(dmg) {
    if (this.score <= 0) return;
    const prevIdx = this.tierIdx;
    const penalty = Math.max(42, Math.round(dmg * 2.6));
    this.score = Math.max(0, this.score - penalty);
    this.graceTimer = 0.25;
    this._pushTag(`破势 -${penalty}`, "#b83024");
    this._recomputeTier(prevIdx);
  }

  _pushTag(text, color) {
    this.recentTags.unshift({ text, color, ttl: 2.3 });
    if (this.recentTags.length > 4) this.recentTags.pop();
  }

  _recomputeTier(prevIdx) {
    let idx = 0;
    for (let i = STYLE_TIERS.length - 1; i >= 0; i--) {
      if (this.score >= STYLE_TIERS[i].min) {
        idx = i;
        break;
      }
    }
    this.tierIdx = idx;
    if (idx > this.peakTierIdx) this.peakTierIdx = idx;

    if (idx > prevIdx) {
      const t = STYLE_TIERS[idx];
      this.pulseTimer = 1.35;
      this.game.sound?.playStyleRankUp?.(idx);
      if (idx === 4) {
        this.game.achievements?.recordSRank?.();
        this.game.hud?.pushFeed("画境登峰：【S · 墨神】降临！全兵器御墨金芒 + 斩杀回盾！", "#d93424");
      } else if (idx >= 2) {
        this.game.hud?.pushFeed(`画境跃升：【${t.id} · ${t.name}】${t.perk}`, t.color);
      }
    }
  }

  update(dt) {
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt * 2.6);
    }
    for (let i = this.recentTags.length - 1; i >= 0; i--) {
      this.recentTags[i].ttl -= dt;
      if (this.recentTags[i].ttl <= 0) this.recentTags.splice(i, 1);
    }
    if (this.score <= 0) return;

    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
      return;
    }

    const prevIdx = this.tierIdx;
    const t = this.getTier();
    this.score = Math.max(0, this.score - t.decay * dt);
    this._recomputeTier(prevIdx);
  }
}
