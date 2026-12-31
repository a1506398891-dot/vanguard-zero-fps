/**
 * 移动端 / 触控屏宋风水墨虚拟摇杆与动作键控制器（TouchControlsController）
 * - 支持多指独立触摸：左侧虚拟摇杆控制移动（推满自动冲刺）、右侧半屏滑动瞄准镜头、独立动作按钮群
 * - 电脑键鼠默认隐藏零干扰；触控设备自动启用，亦可在设置面板手动切换（auto / on / off）
 */
export class TouchControlsController {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById("touch-controls");
    this.joyZone = document.getElementById("touch-joy-zone");
    this.joyKnob = document.getElementById("touch-joy-knob");
    this.lookZone = document.getElementById("touch-look-zone");

    this.enabled = false;
    this.isTouchDevice = this._detectTouchDevice();
    this.joyTouchId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyMaxRadius = 46;
    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };
    this.adsToggled = false;
    this.fireHoldCount = 0;

    this._bind();
  }

  _detectTouchDevice() {
    try {
      return Boolean(
        window.matchMedia?.("(pointer: coarse)")?.matches ||
          "ontouchstart" in window ||
          (navigator.maxTouchPoints || 0) > 0
      );
    } catch (_) {
      return false;
    }
  }

  /** 根据设置（auto / on / off）与当前模式刷新触控层显隐 */
  syncVisibility() {
    const pref = this.game.settings?.touchControls || "auto";
    const shouldEnable = pref === "on" || (pref === "auto" && this.isTouchDevice);
    this.enabled = shouldEnable;
    const show = shouldEnable && this.game.mode === "playing";
    if (this.root) {
      this.root.classList.toggle("hidden", !show);
    }
    document.body.classList.toggle("touch-mode", shouldEnable);
    if (!show) this.resetInputs();
  }

  /** 战斗帧同步触控开镜/格挡按钮状态（阵亡复生、换弹结束或切换陌刀/远程兵器时自动保持一致） */
  syncLiveState() {
    if (!this.enabled) return;
    const p = this.game.player;
    const w = this.game.weapons;
    const adsBtn = document.getElementById("touch-btn-ads");
    if (!p || !adsBtn) return;

    if (!p.alive || (this.adsToggled && !p.rightMouseDown)) {
      this.adsToggled = false;
      p.rightMouseDown = false;
      adsBtn.classList.remove("active");
    }
    const wantLabel = w?.config?.isMelee ? "格挡" : "开镜";
    if (adsBtn.textContent !== wantLabel) {
      adsBtn.textContent = wantLabel;
    }
  }

  resetInputs() {
    this.joyTouchId = null;
    this.lookTouchId = null;
    this.fireHoldCount = 0;
    this.adsToggled = false;
    if (this.joyKnob) this.joyKnob.style.transform = "translate(0px, 0px)";
    const adsBtn = document.getElementById("touch-btn-ads");
    if (adsBtn) adsBtn.classList.remove("active");
    const p = this.game.player;
    if (p) {
      p.touchMoveX = 0;
      p.touchMoveY = 0;
      p.touchSprint = false;
      p.touchJump = false;
      p.mouseDown = false;
      p.rightMouseDown = false;
    }
  }

  _updateJoy(clientX, clientY) {
    const dx = clientX - this.joyCenter.x;
    const dy = clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.joyMaxRadius);
    const ang = Math.atan2(dy, dx);
    const ox = dist > 0.5 ? Math.cos(ang) * clamped : 0;
    const oy = dist > 0.5 ? Math.sin(ang) * clamped : 0;
    if (this.joyKnob) {
      this.joyKnob.style.transform = `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
    }
    const normX = ox / this.joyMaxRadius;
    const normY = -oy / this.joyMaxRadius; // 向上推为前进 (+1)
    const p = this.game.player;
    if (p) {
      p.touchMoveX = Math.abs(normX) < 0.12 ? 0 : normX;
      p.touchMoveY = Math.abs(normY) < 0.12 ? 0 : normY;
      p.touchSprint = normY > 0.82 && Math.abs(normX) < 0.55;
    }
  }

  _bind() {
    if (!this.root) return;

    // 1. 左侧虚拟移动摇杆（支持 Pointer 与 Touch 双轨事件，兼容手机端与桌面模拟验证）
    const onJoyDown = (id, x, y) => {
      if (this.joyTouchId !== null) return;
      this.joyTouchId = id;
      const rect = this.joyZone.getBoundingClientRect();
      this.joyCenter = { x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 };
      this._updateJoy(x, y);
    };
    const onJoyMove = (id, x, y) => {
      if (this.joyTouchId !== id) return;
      this._updateJoy(x, y);
    };
    const onJoyUp = (id) => {
      if (this.joyTouchId !== id) return;
      this.joyTouchId = null;
      if (this.joyKnob) this.joyKnob.style.transform = "translate(0px, 0px)";
      const p = this.game.player;
      if (p) {
        p.touchMoveX = 0;
        p.touchMoveY = 0;
        p.touchSprint = false;
      }
    };

    this.joyZone?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try { this.joyZone.setPointerCapture?.(e.pointerId); } catch (_) {}
      onJoyDown(e.pointerId, e.clientX, e.clientY);
    });
    this.joyZone?.addEventListener("pointermove", (e) => {
      if (this.joyTouchId === e.pointerId) {
        e.preventDefault();
        onJoyMove(e.pointerId, e.clientX, e.clientY);
      }
    });
    this.joyZone?.addEventListener("pointerup", (e) => onJoyUp(e.pointerId));
    this.joyZone?.addEventListener("pointercancel", (e) => onJoyUp(e.pointerId));

    // 2. 右侧半屏触控划屏瞄准区
    this.lookZone?.addEventListener("pointerdown", (e) => {
      if (this.lookTouchId !== null) return;
      e.preventDefault();
      try { this.lookZone.setPointerCapture?.(e.pointerId); } catch (_) {}
      this.lookTouchId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    this.lookZone?.addEventListener("pointermove", (e) => {
      if (this.lookTouchId !== e.pointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lookLast.x;
      const dy = e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
      const p = this.game.player;
      if (p && p.alive) {
        const mult = p.rightMouseDown ? 0.55 : 1.0;
        const sens = p.sensitivity * 1.45 * mult;
        p.yaw -= dx * sens;
        p.pitch = Math.max(-Math.PI * 0.47, Math.min(Math.PI * 0.47, p.pitch - dy * sens));
      }
    });
    const endLook = (e) => {
      if (this.lookTouchId === e.pointerId) this.lookTouchId = null;
    };
    this.lookZone?.addEventListener("pointerup", endLook);
    this.lookZone?.addEventListener("pointercancel", endLook);

    // 3. 动作按钮群（开火支持长按连射与极速点射缓冲；开镜/格挡点按切换；其余一键触发）
    const bindHold = (id, onDown, onUp) => {
      const el = document.getElementById(id);
      if (!el) return;
      let activeId = null;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { el.setPointerCapture?.(e.pointerId); } catch (_) {}
        activeId = e.pointerId;
        el.classList.add("pressed");
        onDown();
      });
      const release = (e) => {
        if (activeId !== e.pointerId) return;
        activeId = null;
        el.classList.remove("pressed");
        onUp();
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointercancel", release);
    };

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add("pressed");
        fn(el);
        setTimeout(() => el.classList.remove("pressed"), 120);
      });
    };

    bindHold(
      "touch-btn-fire",
      () => {
        const p = this.game.player;
        if (!p) return;
        this.fireHoldCount++;
        p.mouseDown = true;
        p.triggerFireTap(0.18);
      },
      () => {
        const p = this.game.player;
        this.fireHoldCount = Math.max(0, this.fireHoldCount - 1);
        if (p && this.fireHoldCount === 0) p.mouseDown = false;
      }
    );

    bindHold(
      "touch-btn-jump",
      () => {
        if (this.game.player) this.game.player.touchJump = true;
      },
      () => {
        if (this.game.player) this.game.player.touchJump = false;
      }
    );

    bindTap("touch-btn-ads", (el) => {
      const p = this.game.player;
      if (!p) return;
      this.adsToggled = !this.adsToggled;
      p.rightMouseDown = this.adsToggled;
      el.classList.toggle("active", this.adsToggled);
    });

    bindTap("touch-btn-reload", () => this.game.weapons?.startReload());
    bindTap("touch-btn-dash", () => this.game.combat?.triggerInkDash());
    bindTap("touch-btn-art", () => this.game.combat?.triggerWeaponArt());
    bindTap("touch-btn-ult", () => this.game.combat?.triggerInkUltimate());
    bindTap("touch-btn-view", () => {
      const tp = this.game.player?.toggleThirdPerson();
      this.game.hud?.pushFeed(tp ? "切换至【第三人称 · 越肩侠客】视角" : "切换至【第一人称 · 精雕双手】视角", "#1d7f84");
    });
    bindTap("touch-btn-weapon", () => {
      this.game.weapons?.cycleWeapon(1);
      this.game.tutorial?.onWeaponSwitched();
    });
    bindTap("touch-btn-pause", () => {
      if (this.game.mode === "playing") this.game.setMode("paused");
    });
  }
}
