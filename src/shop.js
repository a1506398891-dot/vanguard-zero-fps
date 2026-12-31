import { DIFFICULTIES, SHOP_UPGRADES, BLESSINGS } from "./config.js";

/**
 * 波间工坊淬炼商店控制器
 * 负责清波奖金结算、四象丹青灵符免费三选一、进度快照存录、6 项兵器/护甲淬炼升级与部署下一波战斗
 */
export class ShopController {
  constructor(game) {
    this.game = game;
    this.offeredBlessings = [];
    this.blessingPickedId = null;
  }

  /** 随机抽取 3 枚互不相同的四象丹青灵符供玩家免费择一 */
  _rollBlessings() {
    const pool = [...BLESSINGS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.offeredBlessings = pool.slice(0, 3);
    this.blessingPickedId = null;
  }

  /** 清波后开启工坊商店并自动保存残卷快照 */
  open(clearedWave) {
    const g = this.game;
    document.exitPointerLock?.();
    g._hadPointerLock = false;
    g.player.mouseDown = false;
    g.player.rightMouseDown = false;
    g.loop.resetSlowMo();

    // 发放清波奖金并自动保存进度快照
    const clearBonus = Math.round(
      (100 + clearedWave * 35) * (DIFFICULTIES[g.activeDifficultyId]?.creditMult || 1)
    );
    g.stats.credits += clearBonus;
    g.saveCurrentRun(clearedWave);

    document.getElementById("shop-wave-title").textContent =
      `第 ${clearedWave} 波已清空 · 通关奖励 +${clearBonus} CR`;
    document.getElementById("btn-next-wave").textContent =
      `部署第 ${clearedWave + 1} 波战斗`;
    this._rollBlessings();
    this.renderBlessings();
    this.renderGrid();
    g.setMode("shop");
  }

  /** 渲染四象丹青灵符 3 选 1 免费赐福条 */
  renderBlessings() {
    const g = this.game;
    const grid = document.getElementById("shop-blessing-grid");
    const hint = document.getElementById("shop-blessing-hint");
    if (!grid) return;
    grid.innerHTML = "";
    const picked = Boolean(this.blessingPickedId);
    if (hint) {
      hint.textContent = picked
        ? "已恭请本波四象赐福（可叠加增强）"
        : "清波赐福 · 免费择一灵符入身（可跨波叠加）";
    }

    for (const b of this.offeredBlessings) {
      const stacks = g.blessings?.[b.id] || 0;
      const isChosen = this.blessingPickedId === b.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = `blessing-card ${isChosen ? "picked" : picked ? "dimmed" : ""}`;
      card.dataset.blessingId = b.id;
      card.style.setProperty("--bl-color", b.color);
      card.disabled = picked;
      card.innerHTML = `
        <div class="bl-head">
          <span class="bl-seal">${b.icon}</span>
          <div>
            <strong>${b.name}</strong>
            <span class="bl-stack">${stacks > 0 ? `已持 ${stacks} 重` : `${b.symbol}赐福 · 免费`}</span>
          </div>
        </div>
        <p>${b.desc}</p>
        <span class="bl-cta">${isChosen ? "✓ 已请此符" : picked ? "本波已择" : "免费请符"}</span>
      `;
      card.addEventListener("click", () => {
        if (this.blessingPickedId) return;
        this.blessingPickedId = b.id;
        g.blessings = g.blessings || {};
        g.blessings[b.id] = (g.blessings[b.id] || 0) + 1;
        g.applyAllBlessings();
        g.sound.playShopBuy();
        g.achievements?.recordBlessingPick?.();
        g.saveCurrentRun(g.enemies.wave);
        this.renderBlessings();
      });
      grid.appendChild(card);
    }
  }

  /** 渲染 6 项工坊升级卡片与购买交互 */
  renderGrid() {
    const g = this.game;
    document.getElementById("shop-credits").textContent = `${g.stats.credits} CR`;
    const grid = document.getElementById("shop-grid");
    grid.innerHTML = "";

    for (const u of SHOP_UPGRADES) {
      const lv = g.upgrades[u.id] || 0;
      const cost = u.baseCost + lv * u.stepCost;
      const maxed = !u.consumable && lv >= u.maxLevel;
      const canBuy = !maxed && g.stats.credits >= cost;

      const card = document.createElement("div");
      card.className = `shop-item ${maxed ? "maxed" : canBuy ? "" : "locked"}`;
      card.innerHTML = `
        <div class="shop-item-head">
          <span class="shop-icon">${u.icon}</span>
          <div>
            <strong>${u.name}</strong>
            <span class="shop-lv">${u.consumable ? `已购买 ${lv} 次` : `LV ${lv} / ${u.maxLevel}`}</span>
          </div>
        </div>
        <p>${u.desc}</p>
        <button class="btn-buy" ${canBuy ? "" : "disabled"}>
          ${maxed ? "已满级" : `升级 · ${cost} CR`}
        </button>
      `;
      card.querySelector(".btn-buy").addEventListener("click", () => {
        if (!canBuy) return;
        g.stats.credits -= cost;
        g.upgrades[u.id] = lv + 1;
        g.sound.playShopBuy();
        g.achievements?.recordShopBuy();

        if (u.id === "resupply") {
          g.player.refillFull();
          g.weapons.refillAllAmmo();
        } else {
          g.weapons.applyUpgrades(g.upgrades);
          g.player.applyUpgrades(g.upgrades);
          if (u.id === "armor") g.player.refillFull();
          if (u.id === "mag") g.weapons.addAmmo(0.6);
        }
        g.saveCurrentRun(g.enemies.wave);
        this.renderGrid();
      });
      grid.appendChild(card);
    }
  }

  /** 关闭工坊、刷新庭院火药坛、重锁指针并部署下一波敌军 */
  closeAndStartNextWave() {
    const g = this.game;
    g.hazards?.resetForWave(g.colliders);
    g.setMode("playing");
    g.tryPointerLock();
    g.enemies.startNextWave((wave, isBoss, count) => {
      const cyc = Math.floor(wave / 3) % 3;
      const bossLabel = cyc === 0 ? "朱雀焚天明王降临" : cyc === 2 ? "玄武镇海巨像降临" : "饕餮镇世巨像降临";
      g.hud.showBanner(
        isBoss ? `警讯：第 ${wave} 波 · ${bossLabel}` : `第 ${wave} 波 机关神兽来袭`,
        `侦得 ${count} 尊敌方机关神兽踏入阵中`,
        isBoss
      );
    });
  }
}
