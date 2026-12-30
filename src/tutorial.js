import { formatKeyCode, saveSettings } from "./config.js";

/**
 * 演武新手引导控制器
 * 负责 3 阶段交互引导（战术机动 -> 破心崩甲 -> 四兵切换）、进度检测与持久化
 */
export class TutorialController {
  constructor(game) {
    this.game = game;
    this.stage = game.settings.tutorialDone ? 99 : 0;
    this.track = { moved: 0, fired: 0, switched: false };
  }

  /** 新战局开始时按设置状态初始化引导卡片 */
  resetForMatch() {
    if (!this.game.settings.tutorialDone) {
      this.stage = 0;
      this.track = { moved: 0, fired: 0, switched: false };
      this.refreshUI();
    } else {
      this.stage = 99;
      this.game.hud.setTutorial("", "", false);
    }
  }

  /** 略过当前演武引导并记录已完成 */
  skip() {
    this.stage = 99;
    this.game.settings.tutorialDone = true;
    saveSettings(this.game.settings);
    this.game.hud.setTutorial("", "", false);
  }

  /** 在设置面板中重置引导状态，下次入阵重新展示 */
  replay() {
    this.game.settings.tutorialDone = false;
    this.stage = 0;
    this.track = { moved: 0, fired: 0, switched: false };
    saveSettings(this.game.settings);
    this.game.hud.pushFeed("已重置演武引导，下次入阵将重新提示", "#1d7f84");
  }

  onShotFired() {
    this.track.fired++;
  }

  onWeaponSwitched() {
    this.track.switched = true;
  }

  /** 根据当前绑定键位动态刷新引导宣笺文字 */
  refreshUI() {
    if (this.stage >= 4) {
      this.game.hud.setTutorial("", "", false);
      return;
    }
    const km = this.game.settings.keys;
    const steps = [
      [
        "演武引导 1 / 3 · 战术机动",
        `按 <kbd>${formatKeyCode(km.forward)}${formatKeyCode(km.left)}${formatKeyCode(km.backward)}${formatKeyCode(km.right)}</kbd> 移动，按 <kbd>${formatKeyCode(km.jump)}</kbd> 跳跃并沿斜坡登上高台掩体`,
      ],
      [
        "演武引导 2 / 3 · 破心崩甲",
        `左键击发、右键开镜；瞄准神兽朱砂核心/蛊鼎可造成 <strong>2.2× 破心暴击</strong>，击崩机关双臂更有额外战功！`,
      ],
      [
        "演武引导 3 / 3 · 四兵切换",
        `按 <kbd>${formatKeyCode(km.weapon1)}</kbd>墨锋 <kbd>${formatKeyCode(km.weapon2)}</kbd>破云 <kbd>${formatKeyCode(km.weapon3)}</kbd>碎玉 <kbd>${formatKeyCode(km.weapon4)}</kbd>惊雷 或滚轮切换；清波后自动开启工坊淬炼！`,
      ],
    ];
    const [title, desc] = steps[this.stage] || steps[0];
    this.game.hud.setTutorial(title, desc, true);
  }

  /** 每帧检测玩家是否完成当前演武阶段 */
  update(dt) {
    if (this.stage >= 3) return;
    if (this.stage === 0 && this.game.player.isMoving) {
      this.track.moved += dt;
      if (this.track.moved > 1.4) {
        this.stage = 1;
        this.refreshUI();
      }
    } else if (this.stage === 1 && this.track.fired >= 2) {
      this.stage = 2;
      this.refreshUI();
    } else if (this.stage === 2 && this.track.switched) {
      this.stage = 99;
      this.game.settings.tutorialDone = true;
      saveSettings(this.game.settings);
      this.game.hud.setTutorial("", "", false);
      this.game.hud.pushFeed("演武引导已毕，且看诸君泼墨破阵！", "#268c52");
    }
  }
}
