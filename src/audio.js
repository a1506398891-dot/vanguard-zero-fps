/**
 * VANGUARD ZERO · 墨影 — Web Audio API 程序化国风配乐与战斗音效引擎
 * 支持：
 *  - 三段动态五声音阶国风配乐（探索：古琴+洞箫 / 交战：战鼓+滚拂+竹板 / 首领：双擂战鼓+编钟+高亢箫鸣）
 *  - 六兵器专属开火/换弹/切兵音效、折臂崩甲、破心玉磬、首领震地冲击波、成就解锁编钟与护盾碎裂声
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.noiseBuffer = null;
    this.crackBuffer = null;
    this.sfxDry = null;
    this.sfxPunch = null;
    this.sfxHeavy = null;
    this.sfxReverb = null;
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

    // 预生成粉红加权爆发噪声音池（用于炮膛轰鸣与烈焰喷射，较纯白噪更厚实耐听）
    this.crackBuffer = this.ctx.createBuffer(1, sr * 2, sr);
    const cdata = this.crackBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < cdata.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.099;
      b1 = 0.985 * b1 + w * 0.296;
      b2 = 0.950 * b2 + w * 0.570;
      cdata[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 0.42));
    }

    // 搭建共享武器音频总线：直达干声 / 紧致中度饱和 / 狂暴重炮饱和 / 宋风青石庭院立体声卷积混响
    this.sfxDry = this.ctx.createGain();
    this.sfxDry.gain.value = 1.0;
    this.sfxDry.connect(this.master);

    this.sfxPunch = this.ctx.createGain();
    const shaperPunch = this.ctx.createWaveShaper();
    shaperPunch.curve = this._makeDriveCurve(2.6);
    shaperPunch.oversample = "2x";
    const punchOut = this.ctx.createGain();
    punchOut.gain.value = 0.88;
    this.sfxPunch.connect(shaperPunch);
    shaperPunch.connect(punchOut);
    punchOut.connect(this.master);

    this.sfxHeavy = this.ctx.createGain();
    const shaperHeavy = this.ctx.createWaveShaper();
    shaperHeavy.curve = this._makeDriveCurve(5.2);
    shaperHeavy.oversample = "2x";
    const heavyOut = this.ctx.createGain();
    heavyOut.gain.value = 0.86;
    this.sfxHeavy.connect(shaperHeavy);
    shaperHeavy.connect(heavyOut);
    heavyOut.connect(this.master);

    // 预计算 1.35 秒宋风开阔石砌庭院立体声脉冲响应（早期石壁回弹 + 柔润远山尾韵）
    this.sfxReverb = this.ctx.createGain();
    this.sfxReverb.gain.value = 0.68;
    const conv = this.ctx.createConvolver();
    conv.normalize = true;
    conv.buffer = this._createCourtyardIR(sr, 1.35);
    const revHp = this.ctx.createBiquadFilter();
    revHp.type = "highpass";
    revHp.frequency.value = 175;
    const revLp = this.ctx.createBiquadFilter();
    revLp.type = "lowpass";
    revLp.frequency.value = 3400;
    this.sfxReverb.connect(conv);
    conv.connect(revHp);
    revHp.connect(revLp);
    revLp.connect(this.master);

    this._startAmbient();
    this._startDynamicBgm();
  }

  /** 生成模拟软削波驱动曲线，让合成枪声拥有扎实的火药瞬态与谐波颗粒感 */
  _makeDriveCurve(drive = 3.0) {
    const n = 512;
    const curve = new Float32Array(n);
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  /** 合成宋风演武场青石高台立体声脉冲响应（早期石壁回弹 + 柔润远山尾韵） */
  _createCourtyardIR(sr, duration = 1.35) {
    const len = Math.floor(sr * duration);
    const buf = this.ctx.createBuffer(2, len, sr);
    const earlyTaps = [
      [0.022, 0.28, 0.16],
      [0.038, 0.15, 0.26],
      [0.064, 0.20, 0.12],
      [0.105, 0.12, 0.18],
      [0.165, 0.11, 0.09],
      [0.240, 0.08, 0.10],
    ];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 3.1) * 0.45 + Math.exp(-t * 11.0) * 0.30;
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.46 + raw * 0.54;
        d[i] = lp;
      }
      for (const [sec, lAmp, rAmp] of earlyTaps) {
        const idx = Math.floor(sec * sr);
        const amp = ch === 0 ? lAmp : rAmp;
        for (let k = 0; k < 24 && idx + k < len; k++) {
          d[idx + k] += (Math.random() * 2 - 1) * amp * (1 - k / 24);
        }
      }
    }
    return buf;
  }

  /** 根据声源三维坐标与监听者位置/偏航角计算立体声声像 (-0.88 左 ~ +0.88 右) */
  computePan(sourcePos, playerPos, playerYaw = 0) {
    if (!sourcePos || !playerPos) return 0;
    const dx = sourcePos.x - playerPos.x;
    const dz = sourcePos.z - playerPos.z;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.25) return 0;
    const inv = 1 / Math.sqrt(lenSq);
    const rx = Math.cos(playerYaw);
    const rz = -Math.sin(playerYaw);
    const dot = (dx * rx + dz * rz) * inv;
    return Math.max(-0.88, Math.min(0.88, dot * 0.88));
  }

  /** 为远端战场音效挂载轻量 StereoPannerNode（居中声源零开销直连母线） */
  _routeWithPan(pan = 0, bus = null) {
    const target = bus || this.sfxDry || this.master;
    if (!this.ctx || Math.abs(pan) < 0.03 || typeof this.ctx.createStereoPanner !== "function") {
      return target;
    }
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(target);
    return panner;
  }

  /** 物理模态谐振发声器（用于玉竹中空敲击、官窑青瓷脆响、青铜星仪钟鸣与陌刀百炼钢音） */
  _modalRing(freqs, amps, decays, t0, wetSend = 0.15, bus = null) {
    if (!this.ctx) return;
    const outDry = bus || this.sfxDry || this.master;
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(Math.max(20, freqs[i]), t0);
      const a = Math.max(0.0005, amps[i]);
      const d = Math.max(0.015, decays[i]);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(a, t0 + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + d);
      osc.connect(g);
      g.connect(outDry);
      if (wetSend > 0.01 && this.sfxReverb) {
        const wg = this.ctx.createGain();
        wg.gain.value = wetSend;
        g.connect(wg);
        wg.connect(this.sfxReverb);
      }
      osc.start(t0);
      osc.stop(t0 + d + 0.02);
    }
  }

  /** 扫频动态噪声音层（支持白噪/粉噪、起止频率扫描、饱和总线路由与庭院混响发送） */
  _sweepNoise({
    t0 = null,
    dur = 0.12,
    fStart = 1800,
    fEnd = 400,
    q = 1.0,
    type = "bandpass",
    attack = 0.002,
    gainPeak = 0.4,
    usePink = false,
    bus = null,
    wetSend = 0.18,
  }) {
    if (!this.ctx || !this.noiseBuffer) return;
    const start = t0 ?? this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = usePink && this.crackBuffer ? this.crackBuffer : this.noiseBuffer;
    src.loop = true;

    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(Math.max(30, fStart), start);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), start + dur);
    flt.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), start + Math.min(attack, dur * 0.45));
    g.gain.exponentialRampToValueAtTime(0.0006, start + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(bus || this.sfxDry || this.master);
    if (wetSend > 0.01 && this.sfxReverb) {
      const wg = this.ctx.createGain();
      wg.gain.value = wetSend;
      g.connect(wg);
      wg.connect(this.sfxReverb);
    }
    src.start(start, Math.random() * 1.1);
    src.stop(start + dur + 0.03);
  }

  /** 瞬态冲击振荡器（支持起止频率下滑、波形选择、驱动总线与混响） */
  _punchOsc({
    t0 = null,
    dur = 0.12,
    fStart = 200,
    fEnd = 45,
    type = "triangle",
    attack = 0.002,
    gainPeak = 0.45,
    bus = null,
    wetSend = 0.0,
  }) {
    if (!this.ctx) return;
    const start = t0 ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, fEnd), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), start + Math.min(attack, dur * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
    osc.connect(g);
    g.connect(bus || this.sfxDry || this.master);
    if (wetSend > 0.01 && this.sfxReverb) {
      const wg = this.ctx.createGain();
      wg.gain.value = wetSend;
      g.connect(wg);
      wg.connect(this.sfxReverb);
    }
    osc.start(start);
    osc.stop(start + dur + 0.025);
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

  /** 浏览器标签页切到后台时自动挂起音频引擎，避免后台空播配乐与音符堆积 */
  suspendForBackground() {
    if (!this.ctx) return;
    if (this.ctx.state === "running") {
      this._suspendedByBg = true;
      this.ctx.suspend?.().catch?.(() => {});
    }
  }

  /** 标签页切回前台时自动恢复音频引擎并校准前瞻时钟 */
  resumeFromBackground() {
    if (!this.ctx || !this._suspendedByBg) return;
    this._suspendedByBg = false;
    if (this.ctx.state === "suspended") {
      this.ctx.resume?.().then(() => {
        this._nextNoteTime = this.ctx.currentTime + 0.08;
      }).catch?.(() => {});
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

  /**
   * 1 键 · 墨锋 · 泼墨玉竹连铳：
   * 紧致清脆的高射速机关连发 —— 玉竹中空膛爆 + 饱和火药短击 + 青瓷机栓微鸣 + 低弹量瓷磐预警
   */
  playRifleShot(ammoRatio = 1.0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.94 + Math.random() * 0.12;

    // 1. 瞬态冲击底鼓（紧致有力，全自动连射极具节奏颗粒感）
    this._punchOsc({
      t0: now, dur: 0.12, fStart: 295 * j, fEnd: 58, type: "triangle",
      gainPeak: 0.86, bus: this.sfxPunch, wetSend: 0.18,
    });
    // 2. 玉竹中空膛室“啪嗒”共鸣（墨锋连铳专属竹木声纹！）
    this._punchOsc({
      t0: now, dur: 0.072, fStart: 780 * j, fEnd: 310 * j, type: "sine",
      gainPeak: 0.50, bus: this.sfxDry, wetSend: 0.20,
    });
    // 3. 锐利火药破风裂爆（2700 -> 680Hz 扫频）
    this._sweepNoise({
      t0: now, dur: 0.13, fStart: 2700 * j, fEnd: 680, q: 0.95, type: "bandpass",
      gainPeak: 0.84, usePink: true, bus: this.sfxPunch, wetSend: 0.28,
    });
    // 4. 极细高频枪口裂尖（0~35ms）
    this._sweepNoise({
      t0: now, dur: 0.036, fStart: 5000 * j, fEnd: 2400, q: 0.8, type: "highpass",
      gainPeak: 0.34, bus: this.sfxDry, wetSend: 0.12,
    });
    // 5. 延迟 26ms 官窑青瓷×青铜复进机栓轻磕（极佳机械反馈！）
    this._modalRing([2280 * j, 3640 * j], [0.11, 0.065], [0.042, 0.030], now + 0.026, 0.10);

    // 6. 弹匣将尽（<=25%）叠加逐渐升高的清越青瓷低弹提示音
    if (ammoRatio <= 0.26) {
      const pitchBoost = 1.0 + (0.26 - Math.max(0, ammoRatio)) * 1.4;
      this._modalRing([1320 * pitchBoost, 2640 * pitchBoost], [0.18, 0.09], [0.12, 0.08], now + 0.014, 0.18);
    }
  }

  /**
   * 2 键 · 破云 · 观星泼墨神臂炮：
   * 惊雷裂空 + 超音速撕帛 + 青铜浑天星仪长鸣 + 远山回荡 + 蓄能回音
   */
  playRailgunShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. 瞬发霹雳电弧鞭裂（0~35ms 极锐高能起手）
    this._sweepNoise({
      t0: now, dur: 0.042, fStart: 7200, fEnd: 1600, q: 0.85, type: "highpass",
      gainPeak: 0.56, bus: this.sfxHeavy, wetSend: 0.42,
    });
    // 2. 震胸惊雷超低频长潜（210 -> 24Hz，厚重极具威慑力）
    this._punchOsc({
      t0: now, dur: 0.48, fStart: 210, fEnd: 24, type: "sine",
      gainPeak: 0.82, bus: this.sfxHeavy, wetSend: 0.35,
    });
    // 3. FM 超音速贯日撕空尖啸（模拟雷火破云直贯千尺）
    const car = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modG = this.ctx.createGain();
    const cg = this.ctx.createGain();
    const cFlt = this.ctx.createBiquadFilter();
    car.type = "sawtooth";
    mod.type = "sine";
    car.frequency.setValueAtTime(3400, now);
    car.frequency.exponentialRampToValueAtTime(145, now + 0.30);
    mod.frequency.setValueAtTime(520, now);
    mod.frequency.exponentialRampToValueAtTime(85, now + 0.28);
    modG.gain.setValueAtTime(980, now);
    modG.gain.exponentialRampToValueAtTime(20, now + 0.26);
    cFlt.type = "bandpass";
    cFlt.frequency.setValueAtTime(2600, now);
    cFlt.frequency.exponentialRampToValueAtTime(380, now + 0.30);
    cFlt.Q.value = 1.6;
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(0.32, now + 0.006);
    cg.gain.exponentialRampToValueAtTime(0.0006, now + 0.32);
    mod.connect(modG);
    modG.connect(car.frequency);
    car.connect(cFlt);
    cFlt.connect(cg);
    cg.connect(this.sfxPunch || this.master);
    if (this.sfxReverb) {
      const wg = this.ctx.createGain();
      wg.gain.value = 0.55;
      cg.connect(wg);
      wg.connect(this.sfxReverb);
    }
    car.start(now);
    mod.start(now);
    car.stop(now + 0.34);
    mod.stop(now + 0.34);

    // 4. 宽广雷鸣爆裂尾浪（粉噪扫频 + 大庭院山谷回声）
    this._sweepNoise({
      t0: now + 0.008, dur: 0.42, fStart: 1950, fEnd: 240, q: 0.75, type: "bandpass",
      gainPeak: 0.62, usePink: true, bus: this.sfxHeavy, wetSend: 0.62,
    });
    // 5. 青铜浑天星仪非整数金属共鸣长余韵（D 调编钟星仪特征！）
    this._modalRing([440, 1188, 1936, 2948], [0.18, 0.12, 0.075, 0.04], [0.62, 0.48, 0.34, 0.22], now + 0.015, 0.50);

    // 6. 击发后星仪重新校准的空灵五声上行蓄能吟（+0.20s ~ +0.62s）
    const whine = this.ctx.createOscillator();
    const wg = this.ctx.createGain();
    whine.type = "sine";
    whine.frequency.setValueAtTime(392.0, now + 0.20);
    whine.frequency.exponentialRampToValueAtTime(783.99, now + 0.58);
    wg.gain.setValueAtTime(0.0005, now + 0.20);
    wg.gain.linearRampToValueAtTime(0.075, now + 0.38);
    wg.gain.exponentialRampToValueAtTime(0.0005, now + 0.64);
    whine.connect(wg);
    wg.connect(this.sfxDry || this.master);
    whine.start(now + 0.20);
    whine.stop(now + 0.66);
  }

  /**
   * 3 键 · 碎玉 · 砚台墨竹霹雳铳：
   * 阔厚莲蓬重炮轰鸣 + 八丸碎玉晶裂泼洒 + 两段式竹节青铜拉泵“咔嚓—铿锵”
   */
  playShotgunShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.96 + Math.random() * 0.08;

    // 1. 双层厚重莲蓬炮膛轰击（极宽厚的低中频压迫感！）
    this._punchOsc({
      t0: now, dur: 0.24, fStart: 148 * j, fEnd: 27, type: "triangle",
      gainPeak: 0.85, bus: this.sfxHeavy, wetSend: 0.32,
    });
    this._punchOsc({
      t0: now, dur: 0.16, fStart: 98 * j, fEnd: 34, type: "sine",
      gainPeak: 0.58, bus: this.sfxHeavy, wetSend: 0.20,
    });
    // 2. 阔口散射火药怒吼（粉噪重饱和低通急扫，极具面状冲击力）
    this._sweepNoise({
      t0: now, dur: 0.28, fStart: 2400 * j, fEnd: 290, q: 0.65, type: "lowpass",
      gainPeak: 0.78, usePink: true, bus: this.sfxHeavy, wetSend: 0.45,
    });
    // 3. 「碎玉」专属：3 簇错峰微延迟高频翡翠脆裂泼洒（0ms / 16ms / 34ms）
    [0.0, 0.016, 0.034].forEach((dtOff, idx) => {
      this._sweepNoise({
        t0: now + dtOff, dur: 0.065, fStart: (4200 + idx * 750) * j, fEnd: 1650, q: 1.4,
        type: "bandpass", gainPeak: 0.28 - idx * 0.04, bus: this.sfxDry, wetSend: 0.22,
      });
      this._modalRing(
        [2950 + idx * 520, 4420 + idx * 380],
        [0.065, 0.04],
        [0.055, 0.04],
        now + dtOff,
        0.16
      );
    });

    // 4. 真实两段式竹木×青铜拉泵机械动作（+0.22s 后拉退壳“咔嚓” + +0.36s 前推闭锁“铿锵”）
    const tPull = now + 0.22;
    this._sweepNoise({
      t0: tPull, dur: 0.065, fStart: 1450, fEnd: 2350, q: 2.6, type: "bandpass",
      gainPeak: 0.26, bus: this.sfxDry, wetSend: 0.08,
    });
    this._modalRing([520, 1340], [0.14, 0.09], [0.045, 0.035], tPull, 0.06);

    const tPush = now + 0.365;
    this._sweepNoise({
      t0: tPush, dur: 0.055, fStart: 2800, fEnd: 1650, q: 2.8, type: "bandpass",
      gainPeak: 0.28, bus: this.sfxDry, wetSend: 0.10,
    });
    this._modalRing([780, 2120, 3260], [0.15, 0.10, 0.05], [0.055, 0.042, 0.03], tPush, 0.08);
  }

  /**
   * 4 键 · 惊雷 · 泼墨苍龙出水筒：
   * 空腔青铜巨筒“咚噗”气爆 + 苍龙咽喉喷焰怒哮 + 莲苞火箭尾焰升空嘶鸣
   */
  playRocketLaunch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. 巨型青铜龙筒标志性空腔“THOOMP!”闷震（严控峰值避免数字削波，饱满浑厚！）
    this._punchOsc({
      t0: now, dur: 0.19, fStart: 175, fEnd: 52, type: "sine",
      gainPeak: 0.45, bus: this.sfxPunch, wetSend: 0.40,
    });
    // 管腔共振气柱峰（215Hz 窄带通“噗咚”炮筒质感）
    this._sweepNoise({
      t0: now, dur: 0.17, fStart: 260, fEnd: 150, q: 4.5, type: "bandpass",
      gainPeak: 0.40, usePink: true, bus: this.sfxPunch, wetSend: 0.42,
    });
    // 2. 龙口青铜颌震颤低鸣
    this._modalRing([295, 780, 1420], [0.12, 0.07, 0.035], [0.18, 0.12, 0.08], now, 0.28);

    // 3. 苍龙喷焰低频震颤咆哮（34Hz 火焰扑动调制的 FM 龙哮！）
    const roar = this.ctx.createOscillator();
    const flutter = this.ctx.createOscillator();
    const fltG = this.ctx.createGain();
    const rg = this.ctx.createGain();
    const rFlt = this.ctx.createBiquadFilter();
    roar.type = "sawtooth";
    flutter.type = "sine";
    roar.frequency.setValueAtTime(118, now + 0.015);
    roar.frequency.exponentialRampToValueAtTime(54, now + 0.52);
    flutter.frequency.value = 34;
    fltG.gain.value = 26;
    rFlt.type = "lowpass";
    rFlt.frequency.setValueAtTime(640, now + 0.015);
    rFlt.frequency.exponentialRampToValueAtTime(220, now + 0.52);
    rg.gain.setValueAtTime(0.001, now + 0.015);
    rg.gain.linearRampToValueAtTime(0.30, now + 0.08);
    rg.gain.exponentialRampToValueAtTime(0.0006, now + 0.55);
    flutter.connect(fltG);
    fltG.connect(roar.frequency);
    roar.connect(rFlt);
    rFlt.connect(rg);
    rg.connect(this.sfxHeavy || this.master);
    if (this.sfxReverb) {
      const wg = this.ctx.createGain();
      wg.gain.value = 0.48;
      rg.connect(wg);
      wg.connect(this.sfxReverb);
    }
    roar.start(now + 0.015);
    flutter.start(now + 0.015);
    roar.stop(now + 0.58);
    flutter.stop(now + 0.58);

    // 4. 莲苞火弹点火加速升空推进尾焰（先扬后抑的喷气嘶鸣）
    this._sweepNoise({
      t0: now + 0.025, dur: 0.58, fStart: 520, fEnd: 1580, q: 0.95, type: "bandpass",
      attack: 0.085, gainPeak: 0.40, usePink: true, bus: this.sfxPunch, wetSend: 0.54,
    });
    this._sweepNoise({
      t0: now + 0.06, dur: 0.48, fStart: 3200, fEnd: 1100, q: 0.8, type: "highpass",
      attack: 0.06, gainPeak: 0.18, bus: this.sfxDry, wetSend: 0.34,
    });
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

  /** 五声音阶连斩青铜编钟/玉磬清响（宫商角徵羽随连斩步步攀升，5 连斩或斩首领奏响全和弦！） */
  playKillChime(streak = 1, isCrit = false, isBoss = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // D 宫调五声音阶（宫 D5 · 商 E5 · 角 F#5 · 徵 A5 · 羽 B5 · 清宫 D6 · 清商 E6 · 清角 F#6）
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];
    const idx = Math.max(0, Math.min(scale.length - 1, (streak || 1) - 1));
    const root = scale[idx];

    if (isBoss) {
      this._modalRing(
        [root * 0.5, root, root * 1.25, root * 1.5, root * 2.0],
        [0.24, 0.28, 0.16, 0.20, 0.12],
        [0.62, 0.52, 0.42, 0.36, 0.28],
        now + 0.012,
        0.34
      );
    } else if (streak >= 5) {
      this._modalRing(
        [root, root * 1.25, root * 1.5, root * 2.0],
        [0.22, 0.14, 0.16, 0.10],
        [0.34, 0.28, 0.24, 0.18],
        now + 0.010,
        0.24
      );
    } else {
      const freqs = isCrit ? [root, root * 1.5, root * 2.0] : [root, root * 1.5];
      const amps = isCrit ? [0.18, 0.12, 0.08] : [0.15, 0.09];
      const decs = isCrit ? [0.24, 0.18, 0.14] : [0.20, 0.15];
      this._modalRing(freqs, amps, decs, now + 0.010, 0.18);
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

  playExplosion(heavy = false, pan = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = heavy ? 1.0 : 0.58;
    const out = this._routeWithPan(pan, this.sfxHeavy || this.master);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(heavy ? 115 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + dur);
    g.gain.setValueAtTime(heavy ? 0.72 : 0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    this._sweepNoise({
      t0: now,
      dur,
      fStart: heavy ? 780 : 1120,
      fEnd: heavy ? 140 : 220,
      q: 0.75,
      type: "lowpass",
      gainPeak: heavy ? 0.62 : 0.42,
      usePink: true,
      bus: out,
      wetSend: heavy ? 0.36 : 0.22,
    });
  }

  playEnemyShot(distance = 15, pan = 0) {
    if (!this.ctx) return;
    const atten = Math.max(0.06, Math.min(0.45, 5.5 / (distance + 4.0)));
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.master);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(720, now);
    o.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.14);
  }

  /** 狙击机甲蓄力狙击爆裂音（支持左右立体声空间定位） */
  playSniperShot(distance = 22, pan = 0) {
    if (!this.ctx) return;
    const atten = Math.max(0.12, Math.min(0.52, 8.0 / (distance + 6.0)));
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.master);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(2200, now);
    o.frequency.exponentialRampToValueAtTime(140, now + 0.24);
    g.gain.setValueAtTime(atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.28);
    this._sweepNoise({
      t0: now,
      dur: 0.18,
      fStart: 3200,
      fEnd: 1100,
      q: 0.9,
      type: "highpass",
      gainPeak: atten * 0.72,
      bus: out,
      wetSend: 0.18,
    });
  }

  /** 自爆虫贴脸高频报警嘀嗒声（支持左右立体声空间定位） */
  playCrawlerBeep(urgency = 0.5, pan = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.master);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "square";
    o.frequency.value = 950 + urgency * 900;
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    o.connect(g);
    g.connect(out);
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

  /** 按兵器区分的专属宋风机械换弹声（手卷插匣 / 星仪落锁 / 逐发装竹弹 / 莲苞入膛 / 连弩落矢） */
  playReload(weaponId = "rifle") {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (weaponId === "railgun") {
      // 破云神臂炮：拆鼓卸气 -> 嵌入新雷火手卷鼓 -> 浑天星仪五声定音
      this._sweepNoise({ t0: now + 0.05, dur: 0.14, fStart: 1800, fEnd: 650, q: 1.8, gainPeak: 0.18, wetSend: 0.12 });
      this._modalRing([320, 640], [0.14, 0.08], [0.14, 0.10], now + 0.62, 0.15);
      this._modalRing([587.33, 880.0, 1760.0], [0.12, 0.09, 0.05], [0.22, 0.18, 0.12], now + 1.18, 0.22);
    } else if (weaponId === "shotgun") {
      // 碎玉霹雳铳：连续 3 声清脆玉竹火药弹装填 + 末尾拉泵闭锁
      [0.10, 0.40, 0.70].forEach((off, idx) => {
        this._modalRing([580 + idx * 45, 1420], [0.13, 0.07], [0.045, 0.032], now + off, 0.06);
        this._sweepNoise({ t0: now + off, dur: 0.04, fStart: 1700, fEnd: 900, q: 2.2, gainPeak: 0.14, wetSend: 0.05 });
      });
      this._modalRing([760, 2150], [0.16, 0.10], [0.06, 0.045], now + 1.12, 0.10);
    } else if (weaponId === "rocket") {
      // 惊雷火龙筒：沉重莲苞弹头滑入青铜炮筒 + 龙口卡扣重响
      this._sweepNoise({ t0: now + 0.12, dur: 0.28, fStart: 360, fEnd: 210, q: 3.4, gainPeak: 0.26, usePink: true, wetSend: 0.16 });
      this._punchOsc({ t0: now + 0.85, dur: 0.12, fStart: 140, fEnd: 52, type: "triangle", gainPeak: 0.34, wetSend: 0.15 });
      this._modalRing([260, 620, 1240], [0.16, 0.10, 0.05], [0.22, 0.14, 0.09], now + 1.35, 0.22);
    } else if (weaponId === "crossbow") {
      // 穿云诸葛连弩：掀开弧顶箭匣盖 -> 整匣竹箭落槽 -> 绞弦上机括
      this._modalRing([920, 1680], [0.12, 0.07], [0.045, 0.035], now + 0.08, 0.06);
      this._modalRing([680, 1220], [0.13, 0.08], [0.06, 0.045], now + 0.54, 0.08);
      this._punchOsc({ t0: now + 1.02, dur: 0.09, fStart: 240, fEnd: 340, type: "triangle", gainPeak: 0.18, wetSend: 0.08 });
      this._modalRing([1520, 2980], [0.11, 0.06], [0.04, 0.03], now + 1.12, 0.06);
    } else {
      // 墨锋连铳：抽出旧手卷弹匣 -> 插入新匣青瓷轻响 -> 狼毫拉栓上膛
      this._sweepNoise({ t0: now + 0.06, dur: 0.08, fStart: 1600, fEnd: 900, q: 2.0, gainPeak: 0.16, wetSend: 0.06 });
      this._modalRing([640, 1520], [0.13, 0.08], [0.055, 0.04], now + 0.58, 0.08);
      this._modalRing([1180, 2380], [0.14, 0.09], [0.065, 0.045], now + 0.98, 0.10);
    }
  }

  /** 按兵器区分的拔兵/切换音效（六兵各异：陌刀出鞘龙吟、连弩张弦、龙筒扛肩、星仪定音、竹铳拉栓） */
  playWeaponSwitch(weaponId = "rifle") {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (weaponId === "modao") {
      // 断墨陌刀：百炼钢刃出鞘寒吟！
      this._sweepNoise({ t0: now, dur: 0.16, fStart: 1400, fEnd: 4600, q: 2.2, gainPeak: 0.28, wetSend: 0.22 });
      this._modalRing([1174.66, 2349.32, 3520.0], [0.18, 0.12, 0.06], [0.24, 0.17, 0.12], now + 0.018, 0.24);
    } else if (weaponId === "crossbow") {
      // 穿云连弩：紧绷蚕丝弦轻拨 + 乌木机括就位
      this._punchOsc({ t0: now, dur: 0.085, fStart: 245, fEnd: 330, type: "triangle", gainPeak: 0.24, wetSend: 0.10 });
      this._modalRing([960, 1860], [0.20, 0.12], [0.065, 0.045], now + 0.025, 0.10);
    } else if (weaponId === "rocket") {
      // 惊雷火龙筒：沉重青铜炮筒扛肩闷震 + 空腔回响
      this._punchOsc({ t0: now, dur: 0.14, fStart: 145, fEnd: 72, type: "sine", gainPeak: 0.34, wetSend: 0.18 });
      this._sweepNoise({ t0: now + 0.02, dur: 0.10, fStart: 380, fEnd: 190, q: 3.0, gainPeak: 0.22, usePink: true, wetSend: 0.14 });
    } else if (weaponId === "railgun") {
      // 破云神臂炮：青铜浑天星仪定音清鸣
      this._punchOsc({ t0: now, dur: 0.10, fStart: 210, fEnd: 130, type: "triangle", gainPeak: 0.24, wetSend: 0.16 });
      this._modalRing([587.33, 1174.66, 1760.0], [0.16, 0.11, 0.06], [0.18, 0.13, 0.09], now + 0.03, 0.22);
    } else if (weaponId === "shotgun") {
      // 碎玉霹雳铳：宽厚木托起枪 + 短促青铜护木磕响
      this._punchOsc({ t0: now, dur: 0.085, fStart: 260, fEnd: 120, type: "triangle", gainPeak: 0.26, wetSend: 0.12 });
      this._modalRing([540, 1480], [0.20, 0.12], [0.07, 0.048], now + 0.032, 0.10);
    } else {
      // 墨锋连铳：轻灵青瓷拉栓清脆就位
      this._sweepNoise({ t0: now, dur: 0.065, fStart: 2200, fEnd: 1200, q: 2.0, gainPeak: 0.22, wetSend: 0.08 });
      this._modalRing([860, 1920], [0.22, 0.13], [0.075, 0.052], now + 0.02, 0.10);
    }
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

  /** 饕餮/玄武三阶狂暴砸地冲击波（支持左右立体声空间定位） */
  playBossSlam(pan = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.sfxHeavy || this.master);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(110, now);
    o.frequency.exponentialRampToValueAtTime(22, now + 0.65);
    g.gain.setValueAtTime(0.76, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.70);
    o.connect(g);
    g.connect(out);
    o.start(now);
    o.stop(now + 0.74);
    this._sweepNoise({
      t0: now,
      dur: 0.62,
      fStart: 540,
      fEnd: 110,
      q: 0.7,
      type: "lowpass",
      gainPeak: 0.60,
      usePink: true,
      bus: out,
      wetSend: 0.36,
    });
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

  /**
   * 5 键 · 断墨 · 泼墨龙渊陌刀：
   * 三式连斩音色递进（左撩清锋 / 右斩疾风 / 三式重劈龙吟墨浪）—— 刀风撕裂 + 泼墨飞沫 + 百炼钢刃清鸣
   */
  playBladeSlash(heavy = false, comboIdx = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const isSecond = !heavy && comboIdx === 1;

    // 1. 挥刀斩风中低频劲风躯干（赋予长柄陌刀十足的厚重刀势！）
    this._punchOsc({
      t0: now + 0.01,
      dur: heavy ? 0.24 : 0.16,
      fStart: heavy ? 165 : isSecond ? 260 : 220,
      fEnd: heavy ? 38 : isSecond ? 92 : 76,
      type: "sine",
      attack: 0.018,
      gainPeak: heavy ? 0.56 : 0.38,
      bus: this.sfxPunch,
      wetSend: heavy ? 0.36 : 0.22,
    });
    // 2. 宽幅挥刃破风弧（三式起止频率迥异，听感行云流水！）
    this._sweepNoise({
      t0: now,
      dur: heavy ? 0.30 : 0.21,
      fStart: heavy ? 320 : isSecond ? 540 : 420,
      fEnd: heavy ? 2250 : isSecond ? 3100 : 2550,
      q: heavy ? 0.85 : 0.95,
      type: "bandpass",
      attack: 0.026,
      gainPeak: heavy ? 0.72 : 0.68,
      usePink: true,
      bus: this.sfxPunch,
      wetSend: heavy ? 0.42 : 0.28,
    });
    // 3. 活墨刀气湿润飞白嘶鸣
    this._sweepNoise({
      t0: now + 0.018,
      dur: heavy ? 0.24 : 0.16,
      fStart: heavy ? 3600 : 4200,
      fEnd: 1100,
      q: 0.95,
      type: "bandpass",
      gainPeak: heavy ? 0.38 : 0.34,
      bus: this.sfxDry,
      wetSend: 0.28,
    });
    // 4. 百炼陌刀钢锋清越共振（第三式叠加浑厚龙渊剑吟！）
    if (heavy) {
      this._modalRing([587.33, 1174.66, 2093.0, 3322.0], [0.22, 0.18, 0.11, 0.055], [0.42, 0.34, 0.25, 0.16], now + 0.02, 0.42);
    } else {
      const baseF = isSecond ? 1760 : 1480;
      this._modalRing([baseF, baseF * 1.58, baseF * 2.32], [0.20, 0.13, 0.065], [0.24, 0.17, 0.11], now + 0.015, 0.28);
    }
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

  /**
   * 6 键 · 穿云 · 墨鹤青竹诸葛连弩：
   * 纯机械无火药 —— 乌木青铜机括脆扣 + 绷紧蚕丝弓弦拨颤 + 玉竹弓臂回弹闷敲 + 羽箭高速哨风 + 箭匣自动落矢微响
   */
  playCrossbowShot() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const j = 0.96 + Math.random() * 0.08;

    // 1. 悬刀青铜机括释扣（极干脆的 22ms 机关短咔哒！）
    this._modalRing([1780 * j, 3260 * j], [0.34, 0.22], [0.028, 0.020], now, 0.08);

    // 2. 绷紧蚕丝强弓弦弹颤（饱满基频+二次+三次谐波带张力释放下滑，纯正弓弦响！）
    [1.0, 2.01, 3.03].forEach((ratio, idx) => {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(325 * ratio * j, now + 0.004);
      osc.frequency.exponentialRampToValueAtTime(226 * ratio * j, now + 0.052);
      osc.frequency.exponentialRampToValueAtTime(215 * ratio * j, now + 0.24);
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(3200 / (idx + 1), now + 0.004);
      flt.frequency.exponentialRampToValueAtTime(520, now + 0.24);
      const peak = [0.64, 0.30, 0.14][idx];
      g.gain.setValueAtTime(0.0005, now + 0.004);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.25 - idx * 0.03);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxDry || this.master);
      if (this.sfxReverb && idx === 0) {
        const wg = this.ctx.createGain();
        wg.gain.value = 0.20;
        g.connect(wg);
        wg.connect(this.sfxReverb);
      }
      osc.start(now + 0.004);
      osc.stop(now + 0.27);
    });

    // 3. 翠玉竹弓臂回弹浑厚木腔敲击
    this._punchOsc({
      t0: now + 0.003, dur: 0.085, fStart: 215 * j, fEnd: 104, type: "sine",
      gainPeak: 0.54, bus: this.sfxPunch, wetSend: 0.12,
    });
    // 4. 穿云羽箭划破长空的窄带高频哨风（4800 -> 1750Hz 疾飞破空！）
    this._sweepNoise({
      t0: now + 0.015, dur: 0.17, fStart: 4800 * j, fEnd: 1750, q: 2.6, type: "bandpass",
      attack: 0.010, gainPeak: 0.48, bus: this.sfxDry, wetSend: 0.20,
    });
    // 5. 延迟 95ms 顶置手卷箭匣重力落矢轻磕（真实诸葛连弩自动供箭听感！）
    this._modalRing([1160 * j, 2240 * j], [0.16, 0.08], [0.034, 0.024], now + 0.095, 0.06);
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

  /** 画境评阶跃升五声玉磬清鸣（D→C→B→A→S 逐阶拔高，登顶「墨神」加双声编钟泛音！） */
  playStyleRankUp(rankIdx = 1) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [329.63, 440.0, 587.33, 783.99, 1174.66];
    const base = notes[Math.max(0, Math.min(notes.length - 1, rankIdx))];
    const chord = rankIdx >= 4 ? [base * 0.5, base, base * 1.5, base * 2.0] : [base, base * 1.5];
    const amps = rankIdx >= 4 ? [0.32, 0.34, 0.20, 0.13] : [0.28, 0.16];
    const decs = rankIdx >= 4 ? [0.54, 0.46, 0.34, 0.24] : [0.28, 0.20];
    this._modalRing(chord, amps, decs, now, rankIdx >= 4 ? 0.38 : 0.18);
  }

  /**
   * F 键 · 六兵器专属「兵锋秘式」独立声纹：
   * rifle 墨针三连突 | railgun 观星贯日炮 | shotgun 碎玉震雷轰 | rocket 火龙三莲散 | modao 孤鸿斩月波 | crossbow 墨鹤五矢扇
   */
  playWeaponArt(weaponId = "rifle") {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (weaponId === "rifle") {
      // 墨针三连突：0 / 68 / 136ms 递升青瓷穿甲三连点射
      [0, 0.068, 0.136].forEach((off, i) => {
        const p = 1.0 + i * 0.13;
        this._punchOsc({ t0: now + off, dur: 0.095, fStart: 320 * p, fEnd: 68, type: "triangle", gainPeak: 0.68, bus: this.sfxPunch, wetSend: 0.20 });
        this._sweepNoise({ t0: now + off, dur: 0.09, fStart: 3200 * p, fEnd: 880, q: 1.0, gainPeak: 0.58, usePink: true, bus: this.sfxPunch, wetSend: 0.24 });
        this._modalRing([1680 * p, 3120 * p], [0.16, 0.09], [0.09, 0.06], now + off + 0.012, 0.18);
      });
    } else if (weaponId === "railgun") {
      // 观星贯日炮：双频雷霆贯日 + 青铜大编钟星仪和鸣
      this._punchOsc({ t0: now, dur: 0.56, fStart: 240, fEnd: 22, type: "sine", gainPeak: 0.78, bus: this.sfxHeavy, wetSend: 0.45 });
      this._sweepNoise({ t0: now, dur: 0.46, fStart: 5600, fEnd: 280, q: 0.8, gainPeak: 0.56, usePink: true, bus: this.sfxHeavy, wetSend: 0.56 });
      this._modalRing([293.66, 587.33, 1174.66, 2349.32], [0.22, 0.18, 0.12, 0.07], [0.68, 0.52, 0.38, 0.24], now + 0.01, 0.52);
    } else if (weaponId === "shotgun") {
      // 碎玉震雷轰：双层震地低爆 + 五簇高频翡翠玉片飞溅
      this._punchOsc({ t0: now, dur: 0.30, fStart: 155, fEnd: 24, type: "triangle", gainPeak: 0.78, bus: this.sfxHeavy, wetSend: 0.42 });
      this._sweepNoise({ t0: now, dur: 0.32, fStart: 2800, fEnd: 240, q: 0.65, type: "lowpass", gainPeak: 0.70, usePink: true, bus: this.sfxHeavy, wetSend: 0.48 });
      [0, 0.018, 0.038, 0.062].forEach((off, idx) => {
        this._modalRing([2800 + idx * 480, 4400 + idx * 360], [0.11, 0.06], [0.08, 0.05], now + off, 0.22);
      });
    } else if (weaponId === "rocket") {
      // 火龙三莲散：三连错峰青铜龙筒“咚噗-咚噗-咚噗”齐射 + 烈焰怒涛
      [0, 0.078, 0.156].forEach((off, idx) => {
        const p = 0.94 + idx * 0.08;
        this._punchOsc({ t0: now + off, dur: 0.17, fStart: 168 * p, fEnd: 48, type: "sine", gainPeak: 0.46, bus: this.sfxPunch, wetSend: 0.36 });
        this._sweepNoise({ t0: now + off, dur: 0.22, fStart: 280 * p, fEnd: 145, q: 3.8, gainPeak: 0.38, usePink: true, bus: this.sfxPunch, wetSend: 0.38 });
      });
      this._sweepNoise({ t0: now + 0.04, dur: 0.56, fStart: 620, fEnd: 1750, q: 0.9, attack: 0.08, gainPeak: 0.42, usePink: true, bus: this.sfxPunch, wetSend: 0.48 });
    } else if (weaponId === "modao") {
      // 孤鸿斩月波：拔刀蓄势旋风 + 龙渊弯月刀气凌空破啸
      this._punchOsc({ t0: now, dur: 0.26, fStart: 190, fEnd: 42, type: "sine", gainPeak: 0.62, bus: this.sfxPunch, wetSend: 0.40 });
      this._sweepNoise({ t0: now, dur: 0.36, fStart: 360, fEnd: 3400, q: 1.1, attack: 0.025, gainPeak: 0.66, usePink: true, bus: this.sfxPunch, wetSend: 0.46 });
      this._modalRing([587.33, 1174.66, 1760.0, 2936.65], [0.24, 0.20, 0.13, 0.07], [0.50, 0.40, 0.30, 0.20], now + 0.015, 0.48);
    } else {
      // 墨鹤五矢扇：五连清脆蚕丝弦连拨 + 群羽穿云哨风
      [0, 0.020, 0.040, 0.060, 0.080].forEach((off, idx) => {
        const p = 0.92 + idx * 0.065;
        this._punchOsc({ t0: now + off, dur: 0.14, fStart: 315 * p, fEnd: 205 * p, type: "triangle", gainPeak: 0.34, bus: this.sfxDry, wetSend: 0.18 });
        this._modalRing([1620 * p, 3020 * p], [0.14, 0.08], [0.032, 0.022], now + off, 0.08);
      });
      this._sweepNoise({ t0: now + 0.02, dur: 0.24, fStart: 5000, fEnd: 1600, q: 2.2, gainPeak: 0.48, bus: this.sfxDry, wetSend: 0.26 });
    }
  }

  /** 朱雀焚天明王专属：空灵清越凤鸣清啸 + 烈焰翼风（支持左右立体声空间定位） */
  playPhoenixCry(pan = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.sfxDry || this.master);
    // 三重共振凤鸣（基频滑音 + 泛音金石振鸣，清越不刺耳）
    [
      { f0: 1180, f1: 2040, f2: 1480, peak: 0.22, type: "triangle" },
      { f0: 1770, f1: 3060, f2: 2220, peak: 0.11, type: "sine" },
      { f0: 590, f1: 1020, f2: 740, peak: 0.16, type: "sine" },
    ].forEach((layer) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = layer.type;
      o.frequency.setValueAtTime(layer.f0, now);
      o.frequency.exponentialRampToValueAtTime(layer.f1, now + 0.18);
      o.frequency.exponentialRampToValueAtTime(layer.f2, now + 0.72);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(layer.peak, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
      o.connect(g);
      g.connect(out);
      if (this.sfxReverb) {
        const wg = this.ctx.createGain();
        wg.gain.value = 0.42;
        g.connect(wg);
        wg.connect(this.sfxReverb);
      }
      o.start(now);
      o.stop(now + 0.82);
    });
    // 烈焰凤翼扑展热风
    this._sweepNoise({
      t0: now + 0.04, dur: 0.56, fStart: 460, fEnd: 2200, q: 1.0, type: "bandpass",
      attack: 0.08, gainPeak: 0.34, usePink: true, bus: out, wetSend: 0.36,
    });
  }

  /** 朱雀焦土焚阵燃起：低频热浪轰燃 + 朱砂火芯爆裂声（支持左右立体声空间定位） */
  playFireZoneIgnite(pan = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const out = this._routeWithPan(pan, this.sfxPunch || this.master);
    this._punchOsc({
      t0: now, dur: 0.34, fStart: 155, fEnd: 38, type: "sine",
      gainPeak: 0.52, bus: out, wetSend: 0.28,
    });
    this._sweepNoise({
      t0: now, dur: 0.44, fStart: 320, fEnd: 1650, q: 0.9, type: "bandpass",
      attack: 0.04, gainPeak: 0.42, usePink: true, bus: out, wetSend: 0.32,
    });
    this._modalRing([880, 1760], [0.10, 0.06], [0.22, 0.14], now + 0.02, 0.24);
  }
}
