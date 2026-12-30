import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

/**
 * VANGUARD ZERO — 实时水墨丹青核心着色器 (Shuimo / Ink-Wash Master Shader)
 * 1. 深度 + 视图法线双通道 Sobel 边缘检测 -> 模拟狼毫手绘变宽焦墨勾线 (带有机墨韵微抖)
 * 2. 墨分五色 (焦、浓、重、淡、清) 色调重映射 -> 暖宣纸高光、青黛中间调、松烟柔黑暗部
 * 3. 选择性矿彩留色 (朱砂红 / 石青 / 泥金 / 翠绿) -> 高饱和点睛元素跃然纸上，绝不变成枯燥黑白滤镜!
 * 4. 程序化宣纸纤维肌理 + 水墨晕染 + 狙击墨镜压暗 + 朱砂受击飞溅 + 子弹时间残墨映画
 */
const InkWashShader = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tDepth: { value: null },
    tWeaponNormal: { value: null },
    tWeaponDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1440, 900) },
    uInkEnabled: { value: 1.0 },
    uOutlineStrength: { value: 0.84 },
    uOutlineWidth: { value: 1.0 },
    uPaperStrength: { value: 0.085 },
    uColorKeep: { value: 0.92 },
    uVibrance: { value: 1.42 },
    uPaperTint: { value: new THREE.Color(0xf7efe0) },
    uInkTint: { value: new THREE.Color(0x101824) },
    uMidTint: { value: new THREE.Color(0x285a68) },
    uNightMode: { value: 0.0 },
    uMapNight: { value: 0.0 },
    uColorblind: { value: 0.0 },
    uVignette: { value: 0.30 },
    uDamage: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uShieldBreak: { value: 0.0 },
    uSlowMo: { value: 0.0 },
    uChromatic: { value: 0.0008 },
    uTime: { value: 0.0 },
    uScopeMask: { value: 0.0 },
    uCameraNear: { value: 0.1 },
    uCameraFar: { value: 240.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform sampler2D tDepth;
    uniform sampler2D tWeaponNormal;
    uniform sampler2D tWeaponDepth;
    uniform vec2 uResolution;
    uniform float uInkEnabled;
    uniform float uOutlineStrength;
    uniform float uOutlineWidth;
    uniform float uPaperStrength;
    uniform float uColorKeep;
    uniform float uVibrance;
    uniform vec3 uPaperTint;
    uniform vec3 uInkTint;
    uniform vec3 uMidTint;
    uniform float uNightMode;
    uniform float uMapNight;
    uniform float uColorblind;
    uniform float uVignette;
    uniform float uDamage;
    uniform float uLowHp;
    uniform float uShieldBreak;
    uniform float uSlowMo;
    uniform float uChromatic;
    uniform float uTime;
    uniform float uScopeMask;
    uniform float uCameraNear;
    uniform float uCameraFar;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    // 真实宣纸细纤维 + 柔和淡墨水晕纹理 (细腻丝滑如熟宣，绝不显粗糙噪点!)
    float xuanPaper(vec2 uv) {
      vec2 px = uv * uResolution * 0.44;
      float f1 = vnoise(px * vec2(1.8, 0.28));
      float f2 = vnoise(px * vec2(0.24, 1.75) + 17.3);
      float mottle = vnoise(uv * 9.0) * 0.55 + vnoise(uv * 22.0) * 0.30 + vnoise(uv * 54.0) * 0.15;
      return (f1 * 0.30 + f2 * 0.30 + mottle * 0.40) - 0.5;
    }

    float linearDepth(sampler2D dTex, vec2 uv, float n, float f) {
      float z = texture2D(dTex, uv).x;
      float viewZ = perspectiveDepthToViewZ(z, n, f);
      return -viewZ;
    }

    // 双通道 (深度 + 法线) 焦墨笔触勾线
    float sampleInkEdge(sampler2D normTex, sampler2D depthTex, vec2 uv, float nearP, float farP, float isWeapon) {
      vec2 texel = 1.0 / uResolution;
      // 极细腻毛笔晕染微抖，让直线变成活的手绘墨线
      float wobble = (vnoise(uv * 95.0) - 0.5) * 0.65;
      vec2 p = uv + texel * wobble;

      float dc = linearDepth(depthTex, p, nearP, farP);
      // 远处淡墨收细，近处焦墨扎实
      float distFade = isWeapon > 0.5 ? 1.0 : (1.0 - smoothstep(18.0, 88.0, dc));
      if (distFade <= 0.02) return 0.0;

      float r = (isWeapon > 0.5 ? 1.05 : mix(1.35, 0.85, smoothstep(5.0, 45.0, dc))) * uOutlineWidth;
      vec2 o1 = vec2(texel.x * r, 0.0);
      vec2 o2 = vec2(0.0, texel.y * r);

      // 深度边缘 (勾勒外轮廓与层叠关系)
      float dL = linearDepth(depthTex, p - o1, nearP, farP);
      float dR = linearDepth(depthTex, p + o1, nearP, farP);
      float dU = linearDepth(depthTex, p + o2, nearP, farP);
      float dD = linearDepth(depthTex, p - o2, nearP, farP);
      float dScale = max(0.35, dc * (isWeapon > 0.5 ? 0.14 : 0.075));
      float dEdge = (abs(dL - dR) + abs(dU - dD)) / dScale;
      float silhouette = smoothstep(0.45, 1.35, dEdge);

      // 法线折痕边缘 (勾勒装甲接缝、武器倒角与机甲关节)
      vec3 nL = texture2D(normTex, p - o1).rgb;
      vec3 nR = texture2D(normTex, p + o1).rgb;
      vec3 nU = texture2D(normTex, p + o2).rgb;
      vec3 nD = texture2D(normTex, p - o2).rgb;
      float nEdge = length(nL - nR) + length(nU - nD);
      float crease = smoothstep(0.44, 1.18, nEdge) * 0.66;

      return clamp(max(silhouette, crease), 0.0, 1.0) * distFade;
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // 纯正水墨画卷彻底去除红青相机色差重影，宣纸画面澄净素雅!
      vec3 src = texture2D(tDiffuse, vUv).rgb;
      vec3 col = src;

      if (uInkEnabled > 0.5) {
        // 区分前景武器 / 世界实心建筑机甲 / 远景山水天空
        float wRawD = texture2D(tWeaponDepth, vUv).x;
        float isWeapon = step(wRawD, 0.9995);
        float worldRawD = texture2D(tDepth, vUv).x;
        float isSky = (1.0 - isWeapon) * step(0.9994, worldRawD);

        // 1. 计算焦墨手绘轮廓线 (天空远山保持墨韵不描死黑边)
        float edge = isWeapon > 0.5
          ? sampleInkEdge(tWeaponNormal, tWeaponDepth, vUv, 0.02, 10.0, 1.0)
          : (isSky > 0.5 ? 0.0 : sampleInkEdge(tNormal, tDepth, vUv, uCameraNear, uCameraFar, 0.0));

        // 2. 重彩水墨丹青色彩引擎：绝不把画面洗灰褪色，而是提炼「墨韵冷暗 + 宣纸暖光 + 浓丽国画矿彩」!
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float tone = clamp(lum / (lum + 0.46) * 1.42, 0.0, 1.0);

        // 先对原始色彩做自然饱和度提鲜 (Vibrance：温和提亮石青/石绿/朱砂/泥金，防止过曝溢出)
        float maxC = max(col.r, max(col.g, col.b));
        float minC = min(col.r, min(col.g, col.b));
        float sat = (maxC - minC) / (maxC + 0.001);
        float vibBoost = mix(uVibrance, 1.0 + (uVibrance - 1.0) * 0.45, smoothstep(0.45, 0.92, sat));
        vec3 vivid = max(mix(vec3(lum), col, vibBoost), 0.0);

        // 轻微水墨色块凝练感 (让大面体块呈现工笔渲染层次，同时色彩饱满鲜润!)
        float stepL = floor(tone * 6.0 + 0.5) / 6.0;
        float shadeGain = mix(1.0, (stepL + 0.08) / max(0.08, tone + 0.08), isSky > 0.5 ? 0.04 : 0.18);
        vivid *= clamp(shadeGain, 0.86, 1.16);

        // 三段冷暖墨韵调色盘：暗部注入清雅花青墨影，中调融入青绿丹青，亮部透出温润暖宣金光
        vec3 wash = tone < 0.48
          ? mix(uInkTint, uMidTint, smoothstep(0.03, 0.48, tone))
          : mix(uMidTint, uPaperTint, smoothstep(0.45, 0.96, tone));

        // 仅在极低饱和的纯灰石/白墙区域轻微融入宣纸青黛墨韵，有色矿彩几乎完整且更鲜明地保留！
        float keepColor = isSky > 0.5
          ? 0.94
          : clamp(mix(0.48, 0.98, smoothstep(0.06, 0.28, sat)) * uColorKeep, 0.38, 0.98);
        vec3 mineralCol = mix(wash, vivid, keepColor);

        // 为暗部叠加一层细腻的花青墨蓝深度、亮部叠加极轻的暖金宣辉，拉满国画重彩对比度！
        float shadowW = 1.0 - smoothstep(0.08, 0.42, tone);
        float hiW = smoothstep(0.65, 0.96, tone);
        mineralCol = mix(mineralCol, mineralCol * vec3(0.84, 0.93, 1.08), shadowW * 0.35);
        mineralCol = mix(mineralCol, mineralCol * mix(vec3(1.0), uPaperTint * 1.06, 0.45), hiW * 0.30);

        // 4. 极清雅的细熟宣纹理 (点到为止，绝不发灰脏画面)
        float paper = xuanPaper(vUv);
        float paperMask = smoothstep(0.20, 0.90, tone) * (1.0 - isWeapon * 0.55);
        mineralCol *= 1.0 + paper * uPaperStrength * paperMask;

        // 5. 夜墨模式 / 月夜青黛地图：深邃宝蓝靛墨夜境，突显炽烈朱砂与流金!
        float nightAmt = clamp(max(uNightMode, uMapNight), 0.0, 0.78);
        if (nightAmt > 0.01) {
          float warmPop = smoothstep(0.18, 0.55, sat) * smoothstep(0.04, 0.30, col.r - col.b * 0.5);
          vec3 nightCol = mineralCol * vec3(0.66, 0.78, 1.04) * (0.68 + 0.45 * tone);
          mineralCol = mix(mineralCol, mix(nightCol, mineralCol * 1.08, warmPop * 0.72), nightAmt);
        }

        // 6. 叠加狼毫焦墨勾线 (带墨迹干湿浓淡变化，锐利托出重彩矿颜!)
        float brushDry = 0.80 + 0.25 * vnoise(vUv * 68.0);
        float inkStroke = clamp(edge * uOutlineStrength * brushDry, 0.0, 0.88);
        col = mix(mineralCol, uInkTint * 0.62, inkStroke);
      }

      // 击杀慢动作：残墨凝滞映画感 (四周水墨加深，朱砂高对比度)
      if (uSlowMo > 0.01) {
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 dram = mix(vec3(l) * uPaperTint, col, 0.42);
        col = mix(col, dram * (1.0 - dist * 0.28), uSlowMo);
      }

      // 古卷四角水墨晕边暗角
      float vig = 1.0 - smoothstep(0.36, 0.98, dist * (1.0 + uVignette));
      vec3 vigCol = uInkEnabled > 0.5 ? uInkTint * 0.9 : vec3(0.0);
      col = mix(vigCol, col, mix(1.0, vig, 0.54));

      // 狙击墨镜圆形视野压暗 (严格 edge0 < edge1，中心 100% 通透!)
      if (uScopeMask > 0.01) {
        float scopeClear = 1.0 - smoothstep(0.30, 0.44, dist);
        col = mix(mix(uInkTint * 0.5, col, 0.12), col, mix(1.0, scopeClear, uScopeMask));
      }

      // 护盾碎裂：石青水墨电晕
      if (uShieldBreak > 0.001) {
        float e = smoothstep(0.22, 0.72, dist);
        col = mix(col, vec3(0.16, 0.62, 0.66), e * uShieldBreak * 0.68);
      }

      // 低血量 (<45%)：四边随呼吸慢慢晕开沉凝淡墨与暗朱砂压迫感（色弱模式切为高对比琥珀橙）
      if (uLowHp > 0.005) {
        float pulse = 0.80 + 0.20 * sin(uTime * 3.8);
        float inkCreep = 0.72 + 0.42 * vnoise(vUv * 12.0 + vec2(uTime * 0.22, -uTime * 0.16));
        float lowEdge = smoothstep(0.24, 0.74, dist * inkCreep);
        vec3 warnCol = mix(vec3(0.46, 0.07, 0.06), vec3(0.78, 0.36, 0.02), uColorblind);
        vec3 lowInkCol = mix(uInkTint * 0.55, warnCol, 0.32 * pulse);
        col = mix(col, lowInkCol, lowEdge * uLowHp * 0.78 * pulse);
      }

      // 受击警告：朱砂泼墨飞溅边缘（色弱模式切换为高对比琥珀橙）
      if (uDamage > 0.001) {
        float splashNoise = 0.72 + 0.45 * vnoise(vUv * 18.0 + uTime * 2.0);
        float e = smoothstep(0.20, 0.70, dist * splashNoise);
        vec3 dmgCol = mix(vec3(0.78, 0.12, 0.10), vec3(0.96, 0.48, 0.03), uColorblind);
        col = mix(col, dmgCol, e * uDamage * 0.76);
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export const RENDER_PRESETS = {
  shuimo: {
    name: "丹青重彩 (青绿山水 · 焦墨勾线 · 浓丽朱砂泥金)",
    inkEnabled: true,
    outlineStrength: 0.84,
    paperStrength: 0.085,
    colorKeep: 0.96,
    vibrance: 1.44,
    paperTint: 0xf8efe0,
    inkTint: 0x0f1824,
    midTint: 0x265f6e,
    nightMode: 0.0,
    exposure: 1.08,
    bloomStrength: 0.22,
    bloomRadius: 0.30,
    bloomThreshold: 1.15,
    envIntensity: 1.10,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.22,
    smaa: true,
  },
  qinglv: {
    name: "千里江山 (极彩石青石绿 · 金碧重彩)",
    inkEnabled: true,
    outlineStrength: 0.78,
    paperStrength: 0.07,
    colorKeep: 1.0,
    vibrance: 1.65,
    paperTint: 0xfbf2dc,
    inkTint: 0x0c1d28,
    midTint: 0x167872,
    nightMode: 0.0,
    exposure: 1.12,
    bloomStrength: 0.26,
    bloomRadius: 0.32,
    bloomThreshold: 1.10,
    envIntensity: 1.16,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.18,
    smaa: true,
  },
  yeimo: {
    name: "夜墨流金 (深邃花青墨夜 · 炽烈朱砂鎏金)",
    inkEnabled: true,
    outlineStrength: 0.90,
    paperStrength: 0.07,
    colorKeep: 0.96,
    vibrance: 1.52,
    paperTint: 0xd8e4f2,
    inkTint: 0x080e1a,
    midTint: 0x1c3a56,
    nightMode: 0.52,
    exposure: 1.04,
    bloomStrength: 0.30,
    bloomRadius: 0.36,
    bloomThreshold: 1.05,
    envIntensity: 1.02,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.32,
    smaa: true,
  },
  performance: {
    name: "素墨极速 (关闭抗锯齿与阴影 · 极限帧率)",
    inkEnabled: true,
    outlineStrength: 0.74,
    paperStrength: 0.06,
    colorKeep: 0.94,
    vibrance: 1.38,
    paperTint: 0xf7efe0,
    inkTint: 0x101824,
    midTint: 0x2a5a68,
    nightMode: 0.0,
    exposure: 1.08,
    bloomStrength: 0.0,
    bloomRadius: 0.0,
    bloomThreshold: 2.0,
    envIntensity: 1.10,
    shadows: false,
    pixelRatioCap: 1.0,
    vignette: 0.14,
    smaa: false,
  },
};

/**
 * VANGUARD ZERO — 双场景水墨丹青实时渲染引擎
 * 包含：世界 & 武器独立法线/深度预渲染通道 -> 双场景无穿模 PBR -> 克制矿彩辉光 -> 实时焦墨勾线宣纸着色器 -> ACES -> SMAA
 */
export class RenderPipeline {
  constructor(canvas) {
    this.canvas = canvas;
    this.presetKey = "shuimo";
    this.settings = { ...RENDER_PRESETS.shuimo };
    this.outlineScale = 0.75; // 可调勾线法线/深度缓冲分辨率倍率（0.5 / 0.75 / 1.0）
    this.colorblindMode = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.gpuInfo = this._detectGpuTier();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.settings.pixelRatioCap));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    // 1. 世界场景与水墨云雾
    this.worldScene = new THREE.Scene();
    this.worldScene.background = new THREE.Color(0xdcd6c8);
    this.worldScene.fog = new THREE.FogExp2(0xd8d2c4, 0.012);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 240);
    this.worldScene.add(this.camera);

    // 2. 第一人称武器独立场景 (永不穿墙 + 独立焦墨勾线!)
    this.weaponScene = new THREE.Scene();
    this.weaponCamera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.02, 10);
    this.weaponScene.add(this.weaponCamera);

    this._setupLighting();

    // 3. 轻量法线 + 深度预通道 (用于精确手绘焦墨轮廓勾线，仅耗 ~0.4ms!)
    this.normalOverrideMat = new THREE.MeshNormalMaterial();
    this.worldGBuffer = this._createNormalDepthTarget();
    this.weaponGBuffer = this._createNormalDepthTarget();

    // 4. HDR EffectComposer
    const dpr = this.renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(window.innerWidth * dpr, window.innerHeight * dpr, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(this.renderer, rt);

    this.worldPass = new RenderPass(this.worldScene, this.camera);
    this.worldPass.clear = true;
    this.composer.addPass(this.worldPass);

    this.weaponPass = new RenderPass(this.weaponScene, this.weaponCamera);
    this.weaponPass.clear = false;
    this.weaponPass.clearDepth = true;
    this.composer.addPass(this.weaponPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      this.settings.bloomStrength,
      this.settings.bloomRadius,
      this.settings.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);

    // OutputPass 先将 HDR 映射到 ACES Filmic sRGB，再由水墨丹青着色器做精准墨阶/宣纸/焦墨勾线!
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.inkPass = new ShaderPass(InkWashShader);
    this.inkPass.uniforms.tNormal.value = this.worldGBuffer.texture;
    this.inkPass.uniforms.tDepth.value = this.worldGBuffer.depthTexture;
    this.inkPass.uniforms.tWeaponNormal.value = this.weaponGBuffer.texture;
    this.inkPass.uniforms.tWeaponDepth.value = this.weaponGBuffer.depthTexture;
    this.inkPass.uniforms.uResolution.value.set(window.innerWidth * dpr, window.innerHeight * dpr);
    this.composer.addPass(this.inkPass);

    this.smaaPass = new SMAAPass(window.innerWidth * dpr, window.innerHeight * dpr);
    this.composer.addPass(this.smaaPass);

    this.envTexture = null;
    this.hdrCache = new Map();
    this.outlineSkipObjects = [];
    this.currentMapTheme = null;
    this.damageFlash = 0;
    this.shieldBreakFlash = 0;
    this.chromaticBoost = 0;

    this.syncSettings();
    window.addEventListener("resize", () => this.onResize());
  }

  /** 注册在法线/深度勾线预通道中跳过的透明特效组，防止粒子/烟雾/枪口火光出现黑框描边 */
  registerOutlineSkip(obj) {
    if (obj && !this.outlineSkipObjects.includes(obj)) {
      this.outlineSkipObjects.push(obj);
    }
  }

  /** 自动检测当前设备 GPU 档位（低端/核显/软件渲染默认推荐素墨极速 + 0.5× 勾线缓冲） */
  _detectGpuTier() {
    let rendererStr = "WebGL2 GPU";
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        rendererStr = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || rendererStr;
      }
    } catch (_) {}

    const lowRe = /swiftshader|llvmpipe|software|basic render|intel.*hd\s*(2|3|4|5)\d{2}|mali-4|adreno\s*3/i;
    const highRe = /rtx|gtx\s*(10[6-9]|16|20|30|40|50)|radeon\s*rx|apple\s*m\d|arc\s*a\d|quadro|titan/i;
    const maxTex = this.renderer.capabilities?.maxTextureSize || 4096;
    const cores = navigator.hardwareConcurrency || 4;

    let tier = "medium";
    let tierLabel = "均衡性能档";
    let recommendedPreset = "shuimo";
    let recommendedOutlineScale = 0.75;

    if (lowRe.test(rendererStr) || maxTex < 4096 || cores <= 2) {
      tier = "low";
      tierLabel = "省电核显档（推荐素墨极速）";
      recommendedPreset = "performance";
      recommendedOutlineScale = 0.5;
    } else if (highRe.test(rendererStr) && maxTex >= 8192) {
      tier = "high";
      tierLabel = "独显高刷档（推荐丹青重彩）";
      recommendedPreset = "shuimo";
      recommendedOutlineScale = 0.75;
    }
    return { renderer: rendererStr, tier, tierLabel, recommendedPreset, recommendedOutlineScale };
  }

  /** 动态调整法线/深度勾线缓冲分辨率（0.5 / 0.75 / 1.0） */
  setOutlineScale(scale) {
    const allowed = [0.5, 0.75, 1.0];
    const next = allowed.includes(Number(scale)) ? Number(scale) : 0.75;
    if (this.outlineScale !== next) {
      this.outlineScale = next;
      this.onResize();
    }
  }

  /** 开启/关闭色弱高对比渲染模式（朱砂受击/低血晕改琥珀橙） */
  setColorblindMode(enabled) {
    this.colorblindMode = Boolean(enabled);
    if (this.inkPass) {
      this.inkPass.uniforms.uColorblind.value = this.colorblindMode ? 1.0 : 0.0;
    }
  }

  _createNormalDepthTarget() {
    const dpr = Math.min(window.devicePixelRatio, this.settings.pixelRatioCap);
    const scale = this.outlineScale || 0.75;
    const w = Math.max(2, Math.floor(window.innerWidth * dpr * scale));
    const h = Math.max(2, Math.floor(window.innerHeight * dpr * scale));
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture,
    });
  }

  _setupLighting() {
    // 宣纸柔光斜阳主光 (拉出干净明暗体积与地面墨影)
    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.85);
    this.sunLight.position.set(28, 44, -24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 120;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.04;
    this.worldScene.add(this.sunLight);

    // 清雅青黛轮廓补光
    this.rimLight = new THREE.DirectionalLight(0x8bb6c8, 1.15);
    this.rimLight.position.set(-30, 24, 28);
    this.worldScene.add(this.rimLight);

    // 宣纸天光与淡墨地反光 (提亮暗部，避免死黑一片，呈现墨分五色!)
    this.hemiLight = new THREE.HemisphereLight(0xeee6d6, 0x3b444e, 1.15);
    this.worldScene.add(this.hemiLight);

    this.reactorLight = new THREE.PointLight(0x3ab8b0, 36, 42, 1.6);
    this.reactorLight.position.set(0, 6.2, 0);
    this.worldScene.add(this.reactorLight);

    // 第一人称武器专属清亮三点打光
    const wKey = new THREE.DirectionalLight(0xfff2df, 2.35);
    wKey.position.set(2.5, 3.2, 1.8);
    this.weaponScene.add(wKey);
    const wRim = new THREE.DirectionalLight(0x7ac2cc, 1.25);
    wRim.position.set(-2.5, 1.8, -2.0);
    this.weaponScene.add(wRim);
    const wHemi = new THREE.HemisphereLight(0xf0e8d8, 0x38404a, 1.05);
    this.weaponScene.add(wHemi);
  }

  applyMapTheme(theme) {
    if (!theme) return;
    this.currentMapTheme = theme;
    if (theme.fog_color) this.worldScene.fog.color.set(theme.fog_color);
    if (typeof theme.fog_density === "number") this.worldScene.fog.density = theme.fog_density;
    if (theme.sun_color) this.sunLight.color.set(theme.sun_color);
    if (typeof theme.sun_intensity === "number") this.sunLight.intensity = theme.sun_intensity;
    if (theme.hemi_sky) this.hemiLight.color.set(theme.hemi_sky);
    if (theme.hemi_ground) this.hemiLight.groundColor.set(theme.hemi_ground);
    if (theme.accent_light) {
      this.reactorLight.color.set(theme.accent_light);
      this.rimLight.color.set(theme.accent_light);
    }
    if (this.inkPass) {
      if (theme.paper_tint) {
        this.inkPass.uniforms.uPaperTint.value.set(theme.paper_tint);
      } else {
        this.inkPass.uniforms.uPaperTint.value.setHex(this.settings.paperTint ?? 0xefe8d8);
      }
      this.inkPass.uniforms.uMapNight.value = typeof theme.night_mode === "number" ? theme.night_mode : 0.0;
    }
  }

  async loadBlenderHDRI(url) {
    if (this.hdrCache.has(url)) {
      const cached = this.hdrCache.get(url);
      this.envTexture = cached.envTexture;
      this.worldScene.environment = cached.envTexture;
      this.worldScene.background = cached.hdr;
      this.worldScene.backgroundBlurriness = 0.005;
      this.worldScene.backgroundIntensity = 0.94;
      this.weaponScene.environment = cached.envTexture;
      this._applyEnvIntensity();
      return true;
    }

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    try {
      const rgbe = new RGBELoader();
      const hdr = await rgbe.loadAsync(url);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const envRT = pmrem.fromEquirectangular(hdr);
      const envTexture = envRT.texture;
      this.hdrCache.set(url, { hdr, envTexture });
      this.envTexture = envTexture;
      this.worldScene.environment = envTexture;
      this.worldScene.background = hdr;
      this.worldScene.backgroundBlurriness = 0.005;
      this.worldScene.backgroundIntensity = 0.94;
      this.weaponScene.environment = envTexture;
      this._applyEnvIntensity();
      pmrem.dispose();
      console.log("[SHUIMO] Loaded Blender Shanshui HDRI:", url);
      return true;
    } catch (err) {
      console.warn("[SHUIMO] HDRI fallback:", err);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.envTexture = envRT.texture;
      this.worldScene.environment = this.envTexture;
      this.weaponScene.environment = this.envTexture;
      pmrem.dispose();
      return false;
    }
  }

  _applyEnvIntensity() {
    this.worldScene.environmentIntensity = this.settings.envIntensity;
    this.weaponScene.environmentIntensity = this.settings.envIntensity * 1.1;
  }

  applyPreset(key) {
    const p = RENDER_PRESETS[key] || RENDER_PRESETS.shuimo;
    this.presetKey = RENDER_PRESETS[key] ? key : "shuimo";
    this.settings = { ...p };
    this.syncSettings();
  }

  syncSettings() {
    this.renderer.toneMappingExposure = this.settings.exposure;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.sunLight.castShadow = this.settings.shadows;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.settings.pixelRatioCap));
    this.bloomPass.strength = this.settings.bloomStrength;
    this.bloomPass.radius = this.settings.bloomRadius;
    this.bloomPass.threshold = this.settings.bloomThreshold;
    this.bloomPass.enabled = this.settings.bloomStrength > 0.01;
    this.smaaPass.enabled = this.settings.smaa;

    const u = this.inkPass.uniforms;
    u.uInkEnabled.value = this.settings.inkEnabled ? 1.0 : 0.0;
    const outStr = this.settings.outlineStrength ?? 0.84;
    u.uOutlineStrength.value = outStr;
    u.uOutlineWidth.value = THREE.MathUtils.clamp(0.55 + outStr * 0.56, 0.55, 1.48);
    u.uPaperStrength.value = this.settings.paperStrength ?? 0.085;
    u.uColorKeep.value = this.settings.colorKeep ?? 0.96;
    u.uVibrance.value = this.settings.vibrance ?? 1.44;
    u.uColorblind.value = this.colorblindMode ? 1.0 : 0.0;
    u.uPaperTint.value.setHex(this.settings.paperTint ?? 0xefe8d8);
    if (this.currentMapTheme && this.currentMapTheme.paper_tint) {
      u.uPaperTint.value.set(this.currentMapTheme.paper_tint);
    }
    u.uInkTint.value.setHex(this.settings.inkTint ?? 0x13171d);
    u.uMidTint.value.setHex(this.settings.midTint ?? 0x52626d);
    u.uNightMode.value = this.settings.nightMode ?? 0.0;
    u.uMapNight.value = this.currentMapTheme && typeof this.currentMapTheme.night_mode === "number"
      ? this.currentMapTheme.night_mode
      : 0.0;
    u.uVignette.value = this.settings.vignette;

    this._applyEnvIntensity();
    this.onResize();
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  triggerDamageFlash(amount = 0.85) {
    this.damageFlash = Math.min(1.0, Math.max(this.damageFlash, amount));
  }

  triggerShieldBreakFlash() {
    this.shieldBreakFlash = 1.0;
    this.chromaticBoost = Math.max(this.chromaticBoost, 0.012);
  }

  triggerChromaticPunch(amount = 0.006) {
    this.chromaticBoost = Math.max(this.chromaticBoost, amount);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.weaponCamera.aspect = w / h;
    this.weaponCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    const dpr = this.renderer.getPixelRatio();
    this.smaaPass.setSize(w * dpr, h * dpr);

    const scale = this.outlineScale || 0.75;
    const gw = Math.max(2, Math.floor(w * dpr * scale));
    const gh = Math.max(2, Math.floor(h * dpr * scale));
    this.worldGBuffer.setSize(gw, gh);
    this.weaponGBuffer.setSize(gw, gh);
    this.inkPass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  }

  /** 预渲染世界与前景武器的视图法线 + 深度图，供焦墨勾线着色器实时采样 */
  _renderNormalDepthPrepass() {
    if (!this.settings.inkEnabled) return;

    const prevShadow = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = false;

    // 临时隐藏透明粒子/弹道/枪口墨花，确保仅对实心建筑、机甲、断肢与武器勾勒焦墨线条
    const hiddenNow = [];
    for (let i = 0; i < this.outlineSkipObjects.length; i++) {
      const obj = this.outlineSkipObjects[i];
      if (obj && obj.visible) {
        obj.visible = false;
        hiddenNow.push(obj);
      }
    }

    // 1. 世界法线+深度预通道
    const prevWorldBg = this.worldScene.background;
    this.worldScene.background = null;
    this.worldScene.overrideMaterial = this.normalOverrideMat;
    this.renderer.setRenderTarget(this.worldGBuffer);
    this.renderer.setClearColor(0x8080ff, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.worldScene, this.camera);
    this.worldScene.overrideMaterial = null;
    this.worldScene.background = prevWorldBg;

    // 2. 前景武器法线+深度预通道 (若处于主菜单或全屏狙击镜则清成远平面深度 1.0)
    this.renderer.setRenderTarget(this.weaponGBuffer);
    this.renderer.setClearColor(0x8080ff, 1);
    this.renderer.clear(true, true, false);
    if (this.weaponPass.enabled) {
      this.weaponScene.overrideMaterial = this.normalOverrideMat;
      this.renderer.render(this.weaponScene, this.weaponCamera);
      this.weaponScene.overrideMaterial = null;
    }

    for (let i = 0; i < hiddenNow.length; i++) {
      hiddenNow[i].visible = true;
    }

    this.renderer.setRenderTarget(null);
    this.renderer.shadowMap.enabled = prevShadow;
  }

  render(dt, elapsed, scopeBlend = 0, sprinting = false, slowMoBlend = 0, lowHpBlend = 0) {
    if (this.reactorLight) {
      this.reactorLight.intensity = 34 + Math.sin(elapsed * 2.4) * 8;
    }

    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.shieldBreakFlash = Math.max(0, this.shieldBreakFlash - dt * 2.0);
    this.chromaticBoost = Math.max(0, this.chromaticBoost - dt * 0.024);
    const baseCA = sprinting ? 0.0022 : 0.0005;

    const u = this.inkPass.uniforms;
    u.uDamage.value = this.damageFlash;
    u.uLowHp.value = THREE.MathUtils.lerp(u.uLowHp.value, lowHpBlend, Math.min(1, dt * 4.5));
    u.uShieldBreak.value = this.shieldBreakFlash;
    u.uSlowMo.value = slowMoBlend;
    u.uChromatic.value = baseCA + this.chromaticBoost;
    u.uTime.value = elapsed;
    u.uScopeMask.value = scopeBlend;

    this._renderNormalDepthPrepass();
    this.composer.render();
  }
}
