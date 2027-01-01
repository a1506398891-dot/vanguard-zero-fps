import { formatKeyCode, saveSettings } from "./config.js";

/**
 * 演武新手引导控制器
 * 负责 3 阶段交互引导（身法机动与双视角 -> 破心崩甲与兵锋绝技 -> 六兵切换与三首领）、进度检测与持久化
 */
export class TutorialController {
  constructor(game) {
    this.game = game;
    this.stage = game.settings.tutorialDone ? 99 : 0;
    this.track = { moved: 0, fired: 0, switched: false };
  }

  /** 新战局开始时按设置状态初始化引导卡片 */
  resetForMatch() {
    if (!this.game.settings.tutorialDone && !this.game.modes?.trial) {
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

  /** 根据当前绑定键位动态刷新引导宣笺文字（完整同步六兵器、身法秘式、三首领与双视角） */
  refreshUI() {
    if (this.stage >= 4) {
      this.game.hud.setTutorial("", "", false);
      return;
    }
    const km = this.game.settings.keys;
    if (this.game.touchControls?.enabled) {
      const tips = [
        ["移动与视角","左手推摇杆移动，右手滑动转向。点「瞬步」闪避。"],
        ["瞄准与击发","按住「击发」射击，点「镜/挡」开镜。金色准星表示弱点。"],
        ["切换兵器","点「切兵」轮换武器。陌刀可以格挡，连弩可以穿透。"],
      ];
      const [title,text] = tips[this.stage] || tips[0];
      this.game.hud.setTutorial(`${this.stage+1} / 3 · ${title}`,text,true);
      return;
    }
    const steps = [
      [
        "演武引导 1 / 3 · 身法机动与双视角",
        `按 <kbd>${formatKeyCode(km.forward)}${formatKeyCode(km.left)}${formatKeyCode(km.backward)}${formatKeyCode(km.right)}</kbd> 移动、<kbd>${formatKeyCode(km.jump)}</kbd> 跃上高台；按 <kbd>${formatKeyCode(km.dash)}</kbd> 施展<strong>墨影瞬步</strong>无敌闪避，按 <kbd>${formatKeyCode(km.toggleCamera)}</kbd> 切换第一/第三人称侠客视角！`,
      ],
      [
        "演武引导 2 / 3 · 破心崩甲与绝技",
        `左键击发、右键开镜/陌刀格挡；瞄准神兽朱砂核心享 <strong>2.2× 破心暴击</strong>，按 <kbd>${formatKeyCode(km.weaponArt)}</kbd> 释放六兵专属<strong>兵锋秘式</strong>，满气按 <kbd>${formatKeyCode(km.ult)}</kbd> 施展泼墨江山！`,
      ],
      [
        "演武引导 3 / 3 · 六兵切换与三首领",
        `按 <kbd>${formatKeyCode(km.weapon1)}</kbd>墨锋 <kbd>${formatKeyCode(km.weapon2)}</kbd>破云 <kbd>${formatKeyCode(km.weapon3)}</kbd>碎玉 <kbd>${formatKeyCode(km.weapon4)}</kbd>惊雷 <kbd>${formatKeyCode(km.weapon5)}</kbd>陌刀(弹反) <kbd>${formatKeyCode(km.weapon6)}</kbd>连弩(穿透) 或滚轮切换；每 3 波轮临饕餮/玄武/朱雀三首领！`,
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
