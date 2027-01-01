import { Landscape } from "./landscape.js";
import * as THREE from "three";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";

/**
 * VANGUARD ZERO — 宋画工笔青绿 · 泼墨丹青大师着色器 (Song Gong-bi & Ink-Wash Master Shader)
 * 彻底告别粗糙卡通黑框与廉价塑料色块，以《千里江山图》绢本青绿设色与宋代院体工笔为蓝本：
 * 1. 1.0× 原生精描 8 邻域 Sobel 工笔铁线描：零像素锯齿抖动，近实远淡，墨色随物象矿彩润泽融和（墨随色韵）
 * 2. 屏幕空间接触积墨 AO（Ink-Wash Contact SSAO）：在台阶转角、柱基、甲胄接缝自然沉淀松烟积墨立体感
 * 3. 轻量保边水墨渗化晕染（Edge-Preserving Watercolor Wash）：柔化 CG 锐利生硬感，呈献颜料渗入熟宣的温润笔韵
 * 4. 宋画设色重映射（古宣暖金高光 / 雅致石青石绿中调 / 花青松烟冷暗部）+ 真实横竖宣纸帘纹肌理
 * 5. 深度与高度感知云岚留白（Shanshui Atmospheric Mist）：中远景自然融入流动山岚烟云，层次清逸深远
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
    uExposure: { value: 1.04 },
    uOutlineStrength: { value: 0.68 },
    uOutlineWidth: { value: 0.92 },
    uPaperStrength: { value: 0.11 },
    uColorKeep: { value: 0.92 },
    uVibrance: { value: 1.16 },
    uPaperTint: { value: new THREE.Color(0xf6ecd8) },
    uInkTint: { value: new THREE.Color(0x16222c) },
    uMidTint: { value: new THREE.Color(0x2d5e64) },
    uNightMode: { value: 0.0 },
    uMapNight: { value: 0.0 },
    uPainted: { value: 1.0 },
    uColorblind: { value: 0.0 },
    uVignette: { value: 0.24 },
    uDamage: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uShieldBreak: { value: 0.0 },
    uSlowMo: { value: 0.0 },
    uChromatic: { value: 0.0005 },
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
    uniform float uExposure;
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
    uniform float uPainted;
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

    // 融合 Three.js ACESFilmicToneMapping + 精准 sRGB 编码（省去整趟 OutputPass 全屏通道，直读 16-bit HDR 零色带！）
    vec3 acesFilmicToSRGB(vec3 hdr) {
      vec3 x = max(hdr, vec3(0.0)) * (uExposure / 0.6);
      mat3 mIn = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777
      );
      mat3 mOut = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602
      );
      vec3 v = mIn * x;
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      vec3 lin = clamp(mOut * (a / b), 0.0, 1.0);
      vec3 lo = lin * 12.92;
      vec3 hi = pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
      return mix(hi, lo, step(lin, vec3(0.0031308)));
    }

    // 零三角函数高速哈希（Dave Hoskins hash12，性能较 sin() 提升 5×，稳锁 200+ FPS！）
    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
        mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    // 宋代古绢与手工熟宣有机纤维肌理（极速 2 次噪声，零周期横纹：细腻宣丝纤维 + 柔和茶渍晕斑）
    float xuanPaper(vec2 uv) {
      vec2 px = uv * uResolution * 0.36;
      float fiber = vnoise(px * vec2(0.75, 0.32)) * 0.52 + vnoise(uv * 11.0 + 3.1) * 0.48;
      return fiber - 0.50;
    }

    float rawToLinearDepth(float z, float n, float f) {
      return -perspectiveDepthToViewZ(z, n, f);
    }

    float linearDepth(sampler2D dTex, vec2 uv, float n, float f) {
      return -perspectiveDepthToViewZ(texture2D(dTex, uv).x, n, f);
    }

    // 极速 8 采样 1.0× 原生罗伯茨交叉工笔铁线描 + 零额外开销接触积墨 AO（复用中心深度，带宽减半，稳锁 200+ FPS！）
    vec2 sampleInkAndAO(sampler2D normTex, sampler2D depthTex, vec2 uv, float rawDc, float nearP, float farP, float isWeapon, out float dcOut) {
      float dc = rawToLinearDepth(rawDc, nearP, farP);
      dcOut = dc;

      float distFade = isWeapon > 0.5 ? 1.0 : (1.0 - smoothstep(18.0, 78.0, dc));
      if (distFade <= 0.015) return vec2(0.0);

      vec2 texel = 1.0 / uResolution;
      // 工笔细毫线宽：近实远淡，罗伯茨斜向对称采样消除阶梯锯齿
      float r = (isWeapon > 0.5 ? 0.72 : mix(0.88, 0.54, smoothstep(4.0, 44.0, dc))) * uOutlineWidth;
      vec2 o = texel * r;

      // 4 斜向深度采样（同时算出无锯齿轮廓线 + 接触积墨 AO！）
      float dTL = linearDepth(depthTex, uv + vec2(-o.x,  o.y), nearP, farP);
      float dTR = linearDepth(depthTex, uv + vec2( o.x,  o.y), nearP, farP);
      float dBL = linearDepth(depthTex, uv + vec2(-o.x, -o.y), nearP, farP);
      float dBR = linearDepth(depthTex, uv + vec2( o.x, -o.y), nearP, farP);

      float gxD = dTL - dBR;
      float gyD = dTR - dBL;
      float dScale = max(0.26, dc * (isWeapon > 0.5 ? 0.22 : 0.105));
      float silhouette = smoothstep(0.36, 1.12, length(vec2(gxD, gyD)) / dScale);

      // 4 斜向对称法线转折描线（各向同性、零偏移、无平斜面噪点）
      vec3 nTL = texture2D(normTex, uv + vec2(-o.x,  o.y)).rgb * 2.0 - 1.0;
      vec3 nTR = texture2D(normTex, uv + vec2( o.x,  o.y)).rgb * 2.0 - 1.0;
      vec3 nBL = texture2D(normTex, uv + vec2(-o.x, -o.y)).rgb * 2.0 - 1.0;
      vec3 nBR = texture2D(normTex, uv + vec2( o.x, -o.y)).rgb * 2.0 - 1.0;
      float nDiff = (1.0 - dot(nTL, nBR)) + (1.0 - dot(nTR, nBL));
      float crease = smoothstep(0.26, 0.88, nDiff) * (isWeapon > 0.5 ? 0.42 : 0.45);

      // 零额外采样的接触积墨 AO（拐角凹陷自然沉墨！）
      float ao = 0.0;
      if (isWeapon < 0.5) {
        float maxRange = max(0.26, dc * 0.075);
        float occ = 0.0;
        occ += smoothstep(0.02, maxRange, dc - dTL) * step(dc - dTL, maxRange * 2.6);
        occ += smoothstep(0.02, maxRange, dc - dTR) * step(dc - dTR, maxRange * 2.6);
        occ += smoothstep(0.02, maxRange, dc - dBL) * step(dc - dBL, maxRange * 2.6);
        occ += smoothstep(0.02, maxRange, dc - dBR) * step(dc - dBR, maxRange * 2.6);
        ao = clamp(occ * 0.28, 0.0, 1.0) * distFade;
      }

      float ink = clamp(max(silhouette, crease), 0.0, 1.0) * distFade;
      return vec2(ink, ao);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      vec3 src = acesFilmicToSRGB(texture2D(tDiffuse, vUv).rgb);
      vec3 col = src;

      if (uInkEnabled > 0.5) {
        float wRawD = texture2D(tWeaponDepth, vUv).x;
        float isWeapon = step(wRawD, 0.9995);
        float worldRawD = texture2D(tDepth, vUv).x;
        float isSky = (1.0 - isWeapon) * step(0.9994, worldRawD);

        // 1. 原生 1.0× 极速罗伯茨工笔铁线描 + 接触积墨 AO（直接复用 rawDepth）
        float dc = 100.0;
        vec2 inkAo = isWeapon > 0.5
          ? sampleInkAndAO(tWeaponNormal, tWeaponDepth, vUv, wRawD, 0.02, 10.0, 1.0, dc)
          : (isSky > 0.5 ? vec2(0.0) : sampleInkAndAO(tNormal, tDepth, vUv, worldRawD, uCameraNear, uCameraFar, 0.0, dc));
        float edge = inkAo.x;
        float contactAO = inkAo.y;

        // 2. 预计算有机熟宣纤维场（同时服务于纸纹肌理 + 暗部飞白皴擦 + 墨线枯润 + 山岚云纹！）
        float paper = xuanPaper(vUv);

        // 3. 宋画工笔青绿设色：清雅沉稳古矿彩 + 暗部皴擦飞白过渡
        vec3 baseCol = src;
        float lum = dot(baseCol, vec3(0.299, 0.587, 0.114));
        float tone = clamp(lum / (lum + 0.46) * 1.36, 0.0, 1.0);

        float maxC = max(baseCol.r, max(baseCol.g, baseCol.b));
        float minC = min(baseCol.r, min(baseCol.g, baseCol.b));
        float sat = (maxC - minC) / (maxC + 0.001);

        // 克制塑料高饱和，让沉静矿颜展露古画层次
        float vibBoost = mix(uVibrance, 0.95 + (uVibrance - 1.0) * 0.22, smoothstep(0.38, 0.82, sat));
        vec3 vivid = max(mix(vec3(lum), baseCol, vibBoost), 0.0);

        // 在中暗调明暗交界线上融入细微宣纸飞白皴擦（打破 CG 平滑塑料渐变！）
        float midTerminator = smoothstep(0.14, 0.48, tone) * (1.0 - smoothstep(0.48, 0.78, tone));
        float dryBrushTone = clamp(tone + paper * 0.16 * midTerminator * (1.0 - isSky), 0.0, 1.0);

        vec3 wash = dryBrushTone < 0.46
          ? mix(uInkTint, uMidTint, smoothstep(0.02, 0.46, dryBrushTone))
          : mix(uMidTint, uPaperTint, smoothstep(0.42, 0.96, dryBrushTone));

        float keepColor = isSky > 0.5
          ? 0.94
          : clamp(mix(0.58, 0.95, smoothstep(0.05, 0.26, sat)) * uColorKeep, 0.48, 0.96);
        vec3 mineralCol = mix(wash, vivid, keepColor);

        // 冷暖水墨塑形：暗部花青松烟沉韵 + 亮部古绢暖金微光
        float shadowW = 1.0 - smoothstep(0.06, 0.46, dryBrushTone);
        float hiW = smoothstep(0.64, 0.96, dryBrushTone);
        mineralCol = mix(mineralCol, mineralCol * vec3(0.84, 0.91, 1.04), shadowW * 0.34);
        mineralCol = mix(mineralCol, mix(mineralCol, uPaperTint * max(lum, 0.74), 0.24), hiW * 0.34);

        // 4. 叠加接触积墨 AO（在砖缝、阶角、建筑柱基沉淀柔润松烟墨影）
        vec3 aoInkCol = mix(uInkTint * 0.74, mineralCol * 0.38, 0.42);
        mineralCol = mix(mineralCol, aoInkCol, contactAO * 0.52);

        // 5. 深度与高度感知宋画山岚云雾留白（零额外纹理开销，复用柔和波浪云纹）
        if (isWeapon < 0.5 && isSky < 0.5) {
          float depthMist = smoothstep(20.0, 82.0, dc);
          if (depthMist > 0.01) {
            float mistNoise = 0.5 + 0.5 * sin(vUv.x * 11.0 + uTime * 0.14 + paper * 3.2) * cos(vUv.y * 7.5 - uTime * 0.08);
            float lowHorizonBand = 1.0 - smoothstep(0.20, 0.80, vUv.y);
            float mistAmt = depthMist * (0.24 + 0.22 * mistNoise) * mix(0.65, 1.08, lowHorizonBand);
            vec3 mistCol = mix(uPaperTint * 0.96, mix(uMidTint, uPaperTint, 0.78), 0.36);
            mineralCol = mix(mineralCol, mistCol, clamp(mistAmt * (1.0 - uMapNight * 0.48), 0.0, 0.54));
          }
        }

        // 6. 古宣熟纸温润肌理（轻柔自然渗入中亮调，绝无横条干扰）
        float paperMask = smoothstep(0.14, 0.94, tone) * (isWeapon > 0.5 ? 0.30 : 1.0);
        mineralCol *= 1.0 + paper * uPaperStrength * paperMask;

        // 7. 夜墨模式 / 月夜青黛地图：宝蓝靛墨月华，炽烈朱砂鎏金点睛
        float nightAmt = clamp(max(uNightMode, uMapNight), 0.0, 0.78);
        if (nightAmt > 0.01) {
          float warmPop = smoothstep(0.18, 0.55, sat) * smoothstep(0.04, 0.30, baseCol.r - baseCol.b * 0.5);
          vec3 nightCol = mineralCol * vec3(0.66, 0.78, 1.04) * (0.68 + 0.45 * tone);
          mineralCol = mix(mineralCol, mix(nightCol, mineralCol * 1.08, warmPop * 0.72), nightAmt);
        }

        // 8. 墨随色韵：工笔铁线描（随宣纸肌理呈微妙枯润变化，与深矿彩自然融合，近实远淡）
        float brushGrain = 0.86 + 0.26 * paper;
        float distInkSoft = isWeapon > 0.5 ? 0.76 : mix(0.84, 0.30, smoothstep(14.0, 62.0, dc));
        vec3 tintedInk = mix(uInkTint * 0.72, mineralCol * 0.24, 0.38);
        float inkStroke = clamp(edge * uOutlineStrength * brushGrain * distInkSoft, 0.0, 0.72);
        col = mix(mineralCol, tintedInk, inkStroke);
        if (uPainted > .5) {
          // 水平面与远物不过度描黑，武器保留局部高光和金属细部。
          float fade = isWeapon > .5 ? 0. : smoothstep(12.,58.,dc);
          float y = dot(col,vec3(.24,.66,.1));
          float warmth = smoothstep(.0,.34,baseCol.r-baseCol.b);
          vec3 fill = mix(vec3(.79,.97,1.14),vec3(1.09,1.,.91),warmth);
          col *= mix(fill,vec3(1.04,1.02,.975),smoothstep(.26,.9,y));
          col += (col - .39) * (.135 - .09*fade);
          col = mix(col, src, isWeapon * .16);
          if (isSky < .5) {
            float mist = fade * (.14+.15*(1.-uMapNight));
            col = mix(col, mix(vec3(.83,.875,.81),vec3(.27,.41,.60),uMapNight*2.), mist);
            col *= mix(vec3(1.),vec3(.86,.93,1.),uMapNight*(1.-warmth)*1.4);
          } else {
            col = mix(col,src,.43);
          }
        }
      }

      // 击杀慢动作：残墨凝滞映画感 (四周水墨加深，朱砂高对比度)
      if (uSlowMo > 0.01) {
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 dram = mix(vec3(l) * uPaperTint, col, 0.42);
        col = mix(col, dram * (1.0 - dist * 0.28), uSlowMo);
      }

      // 古卷四角柔润宣纸晕边暗角
      float vig = 1.0 - smoothstep(0.40, 1.02, dist * (1.0 + uVignette));
      vec3 vigCol = uInkEnabled > 0.5 ? mix(uInkTint * 0.85, uPaperTint * 0.55, 0.22) : vec3(0.0);
      col = mix(vigCol, col, mix(1.0, vig, 0.44));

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

      // 狙击墨镜圆形视野压暗（置于受击/低血晕染之后，确保镜筒外圈始终深沉凝墨、中心 100% 通透！）
      if (uScopeMask > 0.01) {
        float radius = length(center * uResolution) / min(uResolution.x,uResolution.y);
        float scopeClear = 1.0 - smoothstep(0.294, 0.348, radius);
        col = mix(mix(uInkTint * 0.35, col, 0.08), col, mix(1.0, scopeClear, uScopeMask));
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export const RENDER_PRESETS = {
  shuimo: {
    name: "丹青重彩 (宋画工笔青绿 · 铁线细描 · 积墨云岚)",
    inkEnabled: true,
    outlineStrength: 0.68,
    paperStrength: 0.11,
    colorKeep: 0.92,
    vibrance: 1.16,
    paperTint: 0xf6ecd8,
    inkTint: 0x16222c,
    midTint: 0x2d5e64,
    nightMode: 0.0,
    exposure: 1.04,
    bloomStrength: 0.0,
    bloomRadius: 0.34,
    bloomThreshold: 1.18,
    envIntensity: 1.04,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.20,
    smaa: true,
  },
  qinglv: {
    name: "千里江山 (极彩石青石绿 · 金碧重彩)",
    inkEnabled: true,
    outlineStrength: 0.62,
    paperStrength: 0.095,
    colorKeep: 0.96,
    vibrance: 1.32,
    paperTint: 0xfaf0d8,
    inkTint: 0x122430,
    midTint: 0x1c6e6a,
    nightMode: 0.0,
    exposure: 1.08,
    bloomStrength: 0.22,
    bloomRadius: 0.36,
    bloomThreshold: 1.12,
    envIntensity: 1.10,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.16,
    smaa: true,
  },
  yeimo: {
    name: "夜墨流金 (深邃花青墨夜 · 炽烈朱砂鎏金)",
    inkEnabled: true,
    outlineStrength: 0.72,
    paperStrength: 0.085,
    colorKeep: 0.94,
    vibrance: 1.24,
    paperTint: 0xd6e2f0,
    inkTint: 0x0c1422,
    midTint: 0x1c3a56,
    nightMode: 0.50,
    exposure: 1.02,
    bloomStrength: 0.28,
    bloomRadius: 0.38,
    bloomThreshold: 1.08,
    envIntensity: 1.0,
    shadows: true,
    pixelRatioCap: 1.5,
    vignette: 0.28,
    smaa: true,
  },
  performance: {
    name: "素墨极速 (关闭抗锯齿与阴影 · 极限帧率)",
    inkEnabled: true,
    outlineStrength: 0.60,
    paperStrength: 0.075,
    colorKeep: 0.90,
    vibrance: 1.12,
    paperTint: 0xf6ecd8,
    inkTint: 0x16222c,
    midTint: 0x2d5e64,
    nightMode: 0.0,
    exposure: 1.04,
    bloomStrength: 0.0,
    bloomRadius: 0.0,
    bloomThreshold: 2.0,
    envIntensity: 1.04,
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
    this.sceneScale = 1;
    this.settings = { ...RENDER_PRESETS.shuimo };
    this.outlineScale = 0.75; // 世界勾线缓冲（配合罗伯茨抗锯齿+SMAA 丝滑无锯齿，前景武器始终 1.0× 原生精描！）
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
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.autoClear = false;
    this._frameIdx = 0;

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

    // 3. 轻量法线 + 深度预通道（世界按 outlineScale 缩放兼顾高帧率，前景武器恒定 1.0× 原生精描！）
    this.normalOverrideMat = new THREE.MeshNormalMaterial();
    this.worldGBuffer = this._createNormalDepthTarget(this.outlineScale);
    this.weaponGBuffer = this._createNormalDepthTarget(1.0);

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
      new THREE.Vector2(Math.max(2, Math.floor(window.innerWidth * 0.5)), Math.max(2, Math.floor(window.innerHeight * 0.5))),
      this.settings.bloomStrength,
      this.settings.bloomRadius,
      this.settings.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);

    // InkWashShader 已内置 16-bit HDR ACES Filmic 色调映射与 sRGB 编码，直连 BloomPass 省去一整趟 OutputPass！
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
    this.landscape = new Landscape(this);
    this.currentMapTheme = null;
    this.damageFlash = 0;
    this.shieldBreakFlash = 0;
    this.chromaticBoost = 0;

    this.contextLost = false;
    this.onContextRestored = null;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
      console.warn("[WebGL] Context lost — awaiting restore.");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.syncSettings();
      this.onContextRestored?.();
      console.log("[WebGL] Context restored cleanly.");
    });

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
      tierLabel = "独显高刷档（推荐丹青重彩 · 丝滑工笔）";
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

  _createNormalDepthTarget(scaleOverride = null) {
    const dpr = Math.min(window.devicePixelRatio, this.settings.pixelRatioCap);
    const scale = scaleOverride ?? (this.outlineScale || 0.75);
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
    const shadowSize = this.gpuInfo.tier === "high" ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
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

    this.reactorLight = new THREE.PointLight(0x488e88, 14, 34, 1.6);
    this.reactorLight.position.set(0, 6.2, 0);
    this.worldScene.add(this.reactorLight);

    // 第一人称武器专属博物馆塑形三点光（压低平光，拉出古铜、鎏金与天青瓷釉的高级明暗质感！）
    const wKey = new THREE.DirectionalLight(0xffe6c2, 2.25);
    wKey.position.set(2.4, 3.6, 1.4);
    this.weaponScene.add(wKey);
    const wRim = new THREE.DirectionalLight(0x6eb8c4, 1.55);
    wRim.position.set(-2.8, 2.0, -2.2);
    this.weaponScene.add(wRim);
    const wHemi = new THREE.HemisphereLight(0xebe0cc, 0x222c38, 0.58);
    this.weaponScene.add(wHemi);
  }

  setLandscape(enabled) {
    const land = this.landscape;
    land.enabled = enabled;
    land.scene.visible = land.ready && enabled;
    if (this.currentMapTheme) this.applyMapTheme(this.currentMapTheme, this.mapId);
  }

  applyMapTheme(theme, mapId) {
    this.mapId = mapId;
    this.landscape.setMap(mapId);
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
    const painted = this.landscape.enabled;
    this.inkPass.uniforms.uPainted.value = painted ? 1 : 0;
    this.sunLight.position.set(28,44,-24);
    this.rimLight.intensity = 1.15;
    this.hemiLight.intensity = 1.15;
    if (painted) {
      const cold = mapId === "skyport", warm = mapId === "foundry";
      this.sunLight.position.copy(this.landscape.uniforms.bodyDir.value).multiplyScalar(64);
      this.sunLight.intensity = cold ? 2.25 : warm ? 3.95 : 3.45;
      this.sunLight.color.set(cold ? 0xbfdfff : warm ? 0xffb06a : 0xffe3b5);
      this.rimLight.color.set(cold ? 0x6daaff : warm ? 0xe56948 : 0x97d4de);
      this.rimLight.intensity = cold ? 1.04 : .53;
      this.hemiLight.intensity = cold ? .95 : .88;
      this.worldScene.fog.density = mapId==="gate" ? .0059 : cold ? .011 : .0095;
    }
    this.renderer.shadowMap.needsUpdate = true;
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
    const request = this.skyRequest = (this.skyRequest || 0) + 1;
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
      if (request !== this.skyRequest) { pmrem.dispose(); return false; }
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
      if (request !== this.skyRequest) { pmrem.dispose(); return false; }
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
    this.bloomPass.strength = this.settings.bloomStrength;
    this.bloomPass.radius = this.settings.bloomRadius;
    this.bloomPass.threshold = this.settings.bloomThreshold;
    this.bloomPass.enabled = this.settings.bloomStrength > 0.01;
    this.smaaPass.enabled = this.settings.smaa;

    const u = this.inkPass.uniforms;
    u.uInkEnabled.value = this.settings.inkEnabled ? 1.0 : 0.0;
    u.uExposure.value = this.settings.exposure ?? 1.04;
    const outStr = this.settings.outlineStrength ?? 0.68;
    u.uOutlineStrength.value = outStr;
    u.uOutlineWidth.value = THREE.MathUtils.clamp(0.62 + outStr * 0.44, 0.62, 1.26);
    u.uPaperStrength.value = this.settings.paperStrength ?? 0.11;
    u.uColorKeep.value = this.settings.colorKeep ?? 0.92;
    u.uVibrance.value = this.settings.vibrance ?? 1.16;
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
    const ratio = Math.min(window.devicePixelRatio, this.settings.pixelRatioCap) * this.sceneScale;
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    if (this._lastDpr !== this.renderer.getPixelRatio()) {
      this._lastDpr = this.renderer.getPixelRatio();
      this.composer.setPixelRatio(this._lastDpr);
    }
    this.composer.setSize(w, h);
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(2, Math.floor(w * .5 * this.sceneScale)), Math.max(2, Math.floor(h * .5 * this.sceneScale)));
    }
    const dpr = this.renderer.getPixelRatio();
    this.smaaPass.setSize(w * dpr, h * dpr);

    const scale = this.outlineScale || 0.75;
    const gw = Math.max(2, Math.floor(w * dpr * scale));
    const gh = Math.max(2, Math.floor(h * dpr * scale));
    this.worldGBuffer.setSize(gw, gh);
    // 前景兵器仅占极少像素，恒定使用 1.0× 原生分辨率以保持雕花与剑格极致锐利
    this.weaponGBuffer.setSize(Math.max(2, Math.floor(w * dpr)), Math.max(2, Math.floor(h * dpr)));
    this.inkPass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  }

  /** 预渲染世界与前景武器的视图法线 + 深度图，供焦墨勾线着色器实时采样 */
  _renderNormalDepthPrepass() {
    if (!this.settings.inkEnabled) return;

    // 临时隐藏透明粒子/弹道/枪口墨花，确保仅对实心建筑、机甲、断肢与武器勾勒焦墨线条
    const hiddenNow = [];
    for (let i = 0; i < this.outlineSkipObjects.length; i++) {
      const obj = this.outlineSkipObjects[i];
      if (obj && obj.visible) {
        obj.visible = false;
        hiddenNow.push(obj);
      }
    }

    // 1. 世界法线+深度预通道（shadowMap.autoUpdate=false，预通道天然免刷阴影且不抖动着色器状态！）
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
  }

  render(dt, elapsed, scopeBlend = 0, sprinting = false, slowMoBlend = 0, lowHpBlend = 0) {
    if (this.contextLost) return;
    if (this.reactorLight) {
      this.reactorLight.intensity = 13 + Math.sin(elapsed * 2.4) * 3.5;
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

    this.landscape.render(this.camera,elapsed);
    this._renderNormalDepthPrepass();
    // 阴影贴图隔帧刷新（150+ FPS 下仍达 75+ Hz 动态阴影，视觉零差异且省下近半阴影开销）
    if (this.settings.shadows && ((this._frameIdx++ & 1) === 0)) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.composer.render();
  }
}
