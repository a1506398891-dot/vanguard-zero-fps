/**
 * VANGUARD ZERO · 墨影 — Web Audio API 程序化国风配乐与战斗音效引擎
 * 支持：
 *  - 三段动态五声音阶国风配乐（探索：古琴+洞箫 / 交战：战鼓+滚拂+竹板 / 首领：双擂战鼓+编钟+高亢箫鸣）
 *  - 四兵器音效、折臂崩甲、破心玉磬、首领震地冲击波、成就解锁编钟与护盾碎裂声
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.7;
    this.musicEnabled = true;
    this.ambientGain = null;

    // 动态三段国风配乐状态：explore | combat | boss
    this.musicState = "explore";
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._nextNoteTime = 0;
    this._activeBgmMultiplier = 1.0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.musicEnabled ? 0.34 : 0.0001;
    this.bgmGain.connect(this.master);

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    const sr = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this._startAmbient();
    this._startDynamicBgm();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(
        this.musicEnabled ? 0.34 * this._activeBgmMultiplier : 0.0001,
        this.ctx.currentTime,
        0.18
      );
    }
  }

  /** 动态切换国风配乐段落（explore / combat / boss），带平滑音量 duck 过渡 */
  setMusicState(nextState, ducked = false) {
    const valid = nextState === "combat" || nextState === "boss" ? nextState : "explore";
    if (this.musicState !== valid) {
      this.musicState = valid;
    }
    this._activeBgmMultiplier = ducked ? 0.42 : 1.0;
    if (this.bgmGain && this.ctx) {
      const target = this.musicEnabled ? 0.34 * this._activeBgmMultiplier : 0.0001;
      this.bgmGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  /** 启动零卡顿前瞻调度器：按 D 羽五声音阶动态编织古琴、洞箫、战鼓与编钟 */
  _startDynamicBgm() {
    if (!this.ctx || this._bgmTimer) return;
    this._nextNoteTime = this.ctx.currentTime + 0.12;
    this._bgmStep = 0;
    this._bgmTimer = window.setInterval(() => this._scheduleBgmWindow(), 120);
  }

  _scheduleBgmWindow() {
    if (!this.ctx || this.ctx.state !== "running" || this.muted || !this.musicEnabled) return;
    const lookAhead = 0.28;
    const now = this.ctx.currentTime;
    if (this._nextNoteTime < now - 0.5) {
      this._nextNoteTime = now + 0.05;
    }
    while (this._nextNoteTime < now + lookAhead) {
      this._triggerBgmStep(this._bgmStep, this._nextNoteTime);
      const bpm = this.musicState === "boss" ? 132 : this.musicState === "combat" ? 112 : 76;
      const sixteenth = 60.0 / bpm / 4.0;
      this._nextNoteTime += sixteenth;
      this._bgmStep = (this._bgmStep + 1) % 32;
    }
  }

  _triggerBgmStep(step, t) {
    // D 五声音阶频率表（羽/宫调式：D3 E3 G3 A3 B3 D4 E4 G4 A4 B4 D5）
    const scale = [146.83, 164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33];
    const st = this.musicState;

    if (st === "explore") {
      // 探索段：疏朗古琴泛音 + 偶发山涧洞箫长鸣
      const guqinExplore = {
        0: 0, 4: 3, 6: 5, 10: 4, 14: 3, 16: 2, 20: 5, 24: 6, 28: 5, 30: 3,
      };
      if (guqinExplore[step] !== undefined) {
        this._playGuqinPluck(scale[guqinExplore[step]], t, 1.35, 0.24, step === 0 || step === 16);
      }
      if (step === 0 || step === 16) {
        this._playXiaoBreath(scale[step === 0 ? 8 : 7], t, 2.4, 0.14);
      }
    } else if (st === "combat") {
      // 交战段：紧锣战鼓 + 疾促古琴滚拂 + 洞箫高昂主旋 + 竹板节拍
      const drumSteps = [0, 6, 8, 14, 16, 22, 24, 28, 30];
      if (drumSteps.includes(step)) {
        const accent = step % 8 === 0;
        this._playWarDrum(t, accent ? 0.42 : 0.25, accent ? 88 : 108);
      }
      if (step % 4 === 2) {
        this._playWoodblock(t, 0.10);
      }
      const guqinCombat = [0, 3, 5, 3, 6, 5, 4, 3, 2, 5, 7, 5, 8, 7, 6, 5];
      if (step % 2 === 0) {
        const idx = guqinCombat[(step >> 1) % guqinCombat.length];
        this._playGuqinPluck(scale[idx], t, 0.55, 0.20, false);
      }
      const xiaoCombat = { 0: 8, 8: 9, 16: 10, 24: 8 };
      if (xiaoCombat[step] !== undefined) {
        this._playXiaoBreath(scale[xiaoCombat[step]], t, 1.1, 0.15);
      }
    } else {
      // 首领段（饕餮镇世）：密集重鼓连擂 + 苍凉青铜编钟 + 急促琴音与高八度箫啸
      const heavyDrums = [0, 3, 4, 6, 8, 11, 12, 14, 16, 19, 20, 22, 24, 26, 28, 30];
      if (heavyDrums.includes(step)) {
        const accent = step % 4 === 0;
        this._playWarDrum(t, accent ? 0.52 : 0.28, accent ? 76 : 102);
      }
      if (step === 0 || step === 16) {
        this._playBronzeBell(step === 0 ? 146.83 : 110.0, t, 2.2, 0.22);
      }
      const guqinBoss = [0, 5, 3, 5, 6, 5, 4, 3, 0, 7, 5, 7, 8, 7, 6, 5];
      const note = scale[guqinBoss[step % guqinBoss.length]];
      if (step % 2 === 0 || step % 8 === 7) {
        this._playGuqinPluck(note, t, 0.36, 0.22, false);
      }
      const xiaoBoss = { 0: 10, 12: 9, 16: 8, 24: 10 };
      if (xiaoBoss[step] !== undefined) {
        this._playXiaoBreath(scale[xiaoBoss[step]], t, 0.95, 0.18);
      }
    }
  }

  /** 古琴拨弦音色（基波+泛音+轻微指滑与木腔低通衰减） */
  _playGuqinPluck(freq, t, dur = 1.1, amp = 0.22, slide = false) {
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = "triangle";
    overtone.type = "sine";
    if (slide) {
      osc.frequency.setValueAtTime(freq * 0.93, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
    } else {
      osc.frequency.setValueAtTime(freq, t);
    }
    overtone.frequency.setValueAtTime(freq * 2.0, t);

    flt.type = "lowpass";
    flt.frequency.setValueAtTime(Math.min(2800, freq * 5.2), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    const og = this.ctx.createGain();
    og.gain.value = 0.28;

    osc.connect(flt);
    overtone.connect(og);
    og.connect(flt);
    flt.connect(g);
    g.connect(this.bgmGain);

    osc.start(t);
    overtone.start(t);
    osc.stop(t + dur + 0.05);
    overtone.stop(t + dur + 0.05);
  }

  /** 洞箫气声长鸣（柔三角主音 + 气声颤音 + 窄带通呼吸白噪） */
  _playXiaoBreath(freq, t, dur = 1.5, amp = 0.14) {
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.985, t);
    osc.frequency.linearRampToValueAtTime(freq, t + 0.14);

    lfo.frequency.value = 5.2;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    flt.type = "lowpass";
    flt.frequency.value = freq * 2.4;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.22);
    g.gain.setValueAtTime(amp * 0.85, t + Math.max(0.26, dur - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.bgmGain);

    // 极轻洞箫吹口气声
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      n.loop = true;
      const nFlt = this.ctx.createBiquadFilter();
      nFlt.type = "bandpass";
      nFlt.frequency.value = freq * 2.0;
      nFlt.Q.value = 4.5;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(amp * 0.18, t + 0.18);
      ng.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      n.connect(nFlt);
      nFlt.connect(ng);
      ng.connect(this.bgmGain);
      n.start(t, Math.random());
      n.stop(t + dur + 0.04);
    }

    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
  }

  /** 宋军大堂战鼓（浑厚鼓腔低频下潜 + 鼓皮捶击瞬间） */
  _playWarDrum(t, amp = 0.38, startFreq = 92) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.24);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + 0.30);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.value = 420;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(amp * 0.35, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      n.connect(flt);
      flt.connect(ng);
      ng.connect(this.bgmGain);
      n.start(t, Math.random());
      n.stop(t + 0.09);
    }
  }

  /** 清脆竹板/梆子节拍 */
  _playWoodblock(t, amp = 0.11) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.035);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  /** 厚重青铜编钟（首领战氛围基音 + 非整数金属泛音） */
  _playBronzeBell(freq, t, dur = 2.0, amp = 0.22) {
    [1.0, 2.01, 2.98].forEach((ratio, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq * ratio, t);
      const a = amp / (idx + 1);
      g.gain.setValueAtTime(a, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur / (idx * 0.6 + 1));
      osc.connect(g);
      g.connect(this.bgmGain);
      osc.start(t);
      osc.stop(t + dur + 0.06);
    });
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  /** 国风沉静山岚古琴五声低频铺底 (D2=73.4Hz + A2=110Hz 五度空灵共鸣) */
  _startAmbient() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.value = 73.42;
    osc2.type = "sine";
    osc2.frequency.value = 110.0;
    filter.type = "lowpass";
    filter.frequency.value = 165;
    gain.gain.value = 0.042;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc1.start(now);
    osc2.start(now);
    this.ambientGain = gain;
  }

  _noise(duration, filterType, freq, q = 1.0, gainStart = 0.4, gainEnd = 0.001, delay = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, t0);
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainStart, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainEnd), t0 + duration);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t0, Math.random() * 1.2);
    src.stop(t0 + duration + 0.02);
  }

  playRifleShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.095);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);

    const pulse = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pulse.type = "triangle";
    pulse.frequency.setValueAtTime(1480 * jitter, now);
    pulse.frequency.exponentialRampToValueAtTime(250, now + 0.075);
    pg.gain.setValueAtTime(0.16, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    pulse.connect(pg);
    pg.connect(this.master);
    pulse.start(now);
    pulse.stop(now + 0.09);

    this._noise(0.10, "bandpass", 1550 * jitter, 0.9, 0.44, 0.001);
    this._noise(0.045, "highpass", 3100, 1.0, 0.25, 0.001);
  }

  playRailgunShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(170, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.44);
    sg.gain.setValueAtTime(0.72, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.50);

    const chirp = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chirp.type = "sawtooth";
    chirp.frequency.setValueAtTime(3500, now);
    chirp.frequency.exponentialRampToValueAtTime(170, now + 0.28);
    cg.gain.setValueAtTime(0.24, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    chirp.connect(cg);
    cg.connect(this.master);
    chirp.start(now);
    chirp.stop(now + 0.32);

    const whine = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    whine.type = "sine";
    whine.frequency.setValueAtTime(380, now + 0.14);
    whine.frequency.exponentialRampToValueAtTime(1250, now + 0.52);
    wg.gain.setValueAtTime(0.001, now + 0.14);
    wg.gain.linearRampToValueAtTime(0.07, now + 0.32);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    whine.connect(wg);
    wg.connect(this.master);
    whine.start(now + 0.14);
    whine.stop(now + 0.58);

    this._noise(0.32, "bandpass", 920, 0.7, 0.58, 0.001);
  }

  /** KR-12 破门者泵动霰弹枪：重炮轰鸣 + 延迟 0.26s 机械拉泵咔嚓双声 */
  playShotgunShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(155, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.24);
    tg.gain.setValueAtTime(0.75, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thump.connect(tg);
    tg.connect(this.master);
    thump.start(now);
    thump.stop(now + 0.28);

    this._noise(0.24, "lowpass", 1400, 0.6, 0.70, 0.001);
    this._noise(0.09, "bandpass", 2400, 1.0, 0.42, 0.001);

    // 泵动机械拉动：后拉咔哒 + 前推上膛咔哒
    this._noise(0.055, "bandpass", 1900, 2.2, 0.24, 0.001, 0.24);
    this._noise(0.06, "bandpass", 2600, 2.5, 0.26, 0.001, 0.39);
  }

  /** HX-3 地狱火火箭筒：尾喷点火啸叫 + 闷重发射冲击 */
  playRocketLaunch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(130, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    g.gain.setValueAtTime(0.50, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.40);

    // 火箭尾焰嘶鸣推进声
    this._noise(0.45, "bandpass", 780, 0.85, 0.55, 0.001);
    this._noise(0.32, "highpass", 1800, 0.7, 0.22, 0.001, 0.04);
  }

  playHitConfirm(isCrit = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isCrit ? "triangle" : "sine";
    osc.frequency.setValueAtTime(isCrit ? 1980 : 1140, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 2900 : 720, now + 0.06);
    g.gain.setValueAtTime(isCrit ? 0.30 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.13 : 0.065));
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.14);

    if (isCrit) {
      const bell = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bell.type = "sine";
      bell.frequency.setValueAtTime(2680, now + 0.025);
      bg.gain.setValueAtTime(0.24, now + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      bell.connect(bg);
      bg.connect(this.master);
      bell.start(now + 0.025);
      bell.stop(now + 0.20);
    }
  }

  /** 机械臂断肢撕裂金属声 */
  playDismember() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(520, now);
    o.frequency.exponentialRampToValueAtTime(95, now + 0.22);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.25);
    this._noise(0.18, "bandpass", 2200, 1.8, 0.36, 0.001);
  }

  /** 击杀慢动作低频电影时间膨胀音 */
  playSlowMoPulse() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(140, now);
    o.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.42);
  }

  /** 五声音阶清越玉磬击杀提示音 (D-A-D 羽宫清音) */
  playKillConfirm() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0, 1174.66].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      const t0 = now + i * 0.045;
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.20);
    });
  }

  playExplosion(heavy = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = heavy ? 1.0 : 0.58;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(heavy ? 115 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + dur);
    g.gain.setValueAtTime(heavy ? 0.78 : 0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    this._noise(dur, "lowpass", heavy ? 520 : 880, 0.8, heavy ? 0.70 : 0.46, 0.001);
  }

  playEnemyShot(distance = 15) {
    if (!this.ctx) return;
    const atten = Math.max(0.06, Math.min(0.45, 5.5 / (distance + 4.0)));
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(720, now);
    o.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.14);
  }

  /** 狙击机甲蓄力狙击爆裂音 */
  playSniperShot(distance = 22) {
    if (!this.ctx) return;
    const atten = Math.max(0.12, Math.min(0.52, 8.0 / (distance + 6.0)));
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(2200, now);
    o.frequency.exponentialRampToValueAtTime(140, now + 0.24);
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.28);
    this._noise(0.18, "highpass", 1800, 0.9, atten * 0.8, 0.001);
  }

  /** 自爆虫贴脸高频报警嘀嗒声 */
  playCrawlerBeep(urgency = 0.5) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "square";
    o.frequency.value = 950 + urgency * 900;
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.07);
  }

  playPlayerHurt(shieldBroken = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(165, now);
    o.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.22);
    this._noise(0.12, "bandpass", 600, 1.4, 0.28, 0.001);

    if (shieldBroken) {
      // 能量护盾破碎高频电弧碎裂声
      const sh = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sh.type = "sawtooth";
      sh.frequency.setValueAtTime(1850, now);
      sh.frequency.exponentialRampToValueAtTime(220, now + 0.35);
      sg.gain.setValueAtTime(0.32, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      sh.connect(sg);
      sg.connect(this.master);
      sh.start(now);
      sh.stop(now + 0.40);
      this._noise(0.28, "highpass", 2600, 1.2, 0.34, 0.001);
    }
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const clicks = [
      { t: 0.05, f1: 520, f2: 240, d: 0.05 },
      { t: 0.58, f1: 360, f2: 880, d: 0.06 },
      { t: 0.98, f1: 720, f2: 1420, d: 0.08 },
    ];
    for (const c of clicks) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "square";
      o.frequency.setValueAtTime(c.f1, now + c.t);
      o.frequency.exponentialRampToValueAtTime(c.f2, now + c.t + c.d);
      g.gain.setValueAtTime(0.12, now + c.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + c.t + c.d);
      o.connect(g);
      g.connect(this.master);
      o.start(now + c.t);
      o.stop(now + c.t + c.d + 0.02);
    }
  }

  playWeaponSwitch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(320, now);
    o.frequency.exponentialRampToValueAtTime(760, now + 0.09);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.11);
  }

  /** 五声音阶 (D-E-G-A-B) 补给拾取古琴泛音 */
  playPickup(isHealth = true) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isHealth ? [392.0, 440.0, 587.33, 783.99] : [329.63, 440.0, 659.25];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = now + i * 0.055;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.24);
    });
  }

  /** 书画商铺成交编钟五声清响 */
  playShopBuy() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [440.0, 587.33, 880.0].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t = now + i * 0.048;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.24);
    });
  }

  /** 战鼓号角与五声战令 (首领波次加入厚重铜钟低鸣) */
  playWaveStart(isBoss = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const seq = isBoss ? [146.83, 130.81, 110.0, 73.42] : [293.66, 329.63, 440.0, 587.33];
    seq.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = isBoss ? "sawtooth" : "triangle";
      o.frequency.value = f;
      const t = now + i * (isBoss ? 0.17 : 0.095);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.46);
    });
  }

  playFootstep(sprint = false) {
    if (!this.ctx) return;
    this._noise(0.045, "lowpass", sprint ? 380 : 280, 1.2, sprint ? 0.13 : 0.08, 0.001);
  }

  playLandThud() {
    if (!this.ctx) return;
    this._noise(0.09, "lowpass", 210, 1.1, 0.22, 0.001);
  }

  /** 饕餮首领转阶段苍凉铜钟震鸣与战鼓齐发 */
  playBossPhaseShift() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [146.83, 220.0, 293.66, 110.0].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i % 2 === 0 ? "sawtooth" : "triangle";
      o.frequency.setValueAtTime(f, now + i * 0.08);
      g.gain.setValueAtTime(0.24, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.72);
      o.connect(g);
      g.connect(this.master);
      o.start(now + i * 0.08);
      o.stop(now + i * 0.08 + 0.76);
    });
    this._noise(0.55, "lowpass", 360, 0.9, 0.45, 0.001);
  }

  /** 饕餮三阶狂暴砸地冲击波 */
  playBossSlam() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(110, now);
    o.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    g.gain.setValueAtTime(0.82, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.70);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.74);
    this._noise(0.62, "lowpass", 440, 0.7, 0.68, 0.001);
  }

  /** 成就解锁清越五声玉磐连响 */
  playAchievementUnlock() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 659.25, 880.0, 1174.66].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t0 = now + i * 0.065;
      g.gain.setValueAtTime(0.20, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.45);
    });
  }

  /** 香炉受袭/限时紧迫警钟 */
  playObjectiveWarning() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(440, now);
    o.frequency.exponentialRampToValueAtTime(329.63, now + 0.28);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.32);
  }

  /** 断墨陌刀挥砍破风声（重斩第三式叠加青铜锋鸣） */
  playBladeSlash(heavy = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noise(heavy ? 0.24 : 0.17, "bandpass", heavy ? 1180 : 1650, 1.35, heavy ? 0.52 : 0.38, 0.001);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(heavy ? 680 : 940, now);
    o.frequency.exponentialRampToValueAtTime(heavy ? 185 : 290, now + (heavy ? 0.22 : 0.15));
    g.gain.setValueAtTime(heavy ? 0.24 : 0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.17));
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.26);
  }

  /** 陌刀弹反敌军飞弹：清越古铜剑鸣 + 五声泛音反弹冲激 */
  playBladeDeflect() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [1174.66, 1760.0, 2349.32].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.18);
      g.gain.setValueAtTime(0.26 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      o.connect(g);
      g.connect(this.master);
      o.start(now);
      o.stop(now + 0.36);
    });
    this._noise(0.10, "highpass", 3200, 1.2, 0.26, 0.001);
  }

  /** 穿云诸葛连弩：紧绷弓弦崩响 + 机关木榫弹扣 + 羽箭破空 */
  playCrossbowShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const twang = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    twang.type = "triangle";
    twang.frequency.setValueAtTime(340, now);
    twang.frequency.exponentialRampToValueAtTime(142, now + 0.14);
    tg.gain.setValueAtTime(0.38, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    twang.connect(tg);
    tg.connect(this.master);
    twang.start(now);
    twang.stop(now + 0.18);

    // 木榫机括清脆短响 + 羽箭高速呼啸
    this._noise(0.045, "bandpass", 2400, 2.2, 0.24, 0.001);
    this._noise(0.11, "highpass", 2900, 0.9, 0.18, 0.001, 0.02);
  }

  /** 墨影瞬步（E 键闪避）：迅疾水墨破风 + 清亮五声风铃点缀 */
  playInkDash() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._noise(0.19, "bandpass", 1350, 1.1, 0.44, 0.001);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(587.33, now);
    o.frequency.exponentialRampToValueAtTime(1174.66, now + 0.16);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    o.connect(g);
    g.connect(this.master);
    o.start(now);
    o.stop(now + 0.21);
  }

  /** 泼墨江山绝技（Q 键满气大招）：古刹洪钟低震 + 五声古琴上行扫弦 + 墨浪爆发 */
  playInkUltimate() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(146.83, now);
    sub.frequency.exponentialRampToValueAtTime(36.71, now + 0.85);
    sg.gain.setValueAtTime(0.75, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.95);

    [293.66, 329.63, 440.0, 587.33, 880.0, 1174.66].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      const t0 = now + i * 0.045;
      g.gain.setValueAtTime(0.20, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      o.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.58);
    });
    this._noise(0.65, "lowpass", 620, 0.7, 0.58, 0.001);
  }
}
