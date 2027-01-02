import * as THREE from "three";

/**
 * VANGUARD ZERO · 墨影 — 零卡顿对象池化水墨泼墨粒子、墨迹弹道、惊雷火箭弹、朱砂预警丝线与断肢系统
 * 关键视觉原则：
 * 1. 所有非实心特效挂入 `this.vfxGroup`，由 RenderPipeline 法线勾线预通道自动排除，杜绝透明片出现黑色方框！
 * 2. 采用 NormalBlending 松烟焦墨外笔锋 + 高饱和国画矿彩核心（朱砂/石青/泥金/石绿），在浅色宣纸云雾与暗调月夜下均清晰锐利！
 */
export class ParticleSystem {
  constructor(worldScene) {
    this.scene = worldScene;
    // 专属特效容器：供法线/深度勾线预通道临时跳过
    this.vfxGroup = new THREE.Group();
    this.vfxGroup.name = "VFX_NoOutline";
    this.scene.add(this.vfxGroup);

    this.beams = [];
    this.bolts = [];
    this.sparks = [];
    this.rings = [];
    this.flashes = [];
    this.mists = [];
    this.decals = [];
    this.debris = [];
    this.flyingLimbs = [];
    this.rockets = [];
    this.slashes = [];
    this.arrows = [];
    this.bladeWaves = [];
    this.fireZones = [];

    // 共享几何体 (精致小碎石/铁片，绝不出现巨大棱角块贴脸挡视野!)
    this.geoUnitBeam = new THREE.CylinderGeometry(1, 0.65, 1, 6, 1, true);
    this.geoUnitBeam.rotateX(Math.PI / 2);
    this.geoSpark = new THREE.BoxGeometry(0.052, 0.052, 0.26);
    this.geoDebris = new THREE.DodecahedronGeometry(0.085, 0);
    this.geoRing = new THREE.RingGeometry(0.30, 0.56, 36);
    this.geoSlash = new THREE.RingGeometry(0.88, 1.56, 28, 1, -0.92, 1.84);
    this.geoSphere = new THREE.SphereGeometry(1, 14, 10);
    this.geoDecal = new THREE.PlaneGeometry(1, 1);
    this.geoRocket = new THREE.ConeGeometry(0.11, 0.54, 8);
    this.geoRocket.rotateX(Math.PI / 2);

    // 共享着色器时间 uniform（单次每帧写入，驱动全部飞白刀气、渗墨冲击环与朱雀墨火阵）
    this.uVfxTime = { value: 0 };

    this.inkSplatTex = this._createInkSplatTexture();
    this.inkMistTex = this._createInkMistTexture();

    // 泼墨弹道尾迹池 (NormalBlending，浓墨笔锋清晰横贯宣纸天空!)
    this.beamPool = this._makePool(56, this.geoUnitBeam, () =>
      new THREE.MeshBasicMaterial({
        color: 0x151b23,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
      this.vfxGroup
    );
    // 飞行弹丸芯池 (朱砂/泥金/石青矿彩核心，与深墨尾迹形成强烈书画对比!)
    this.boltPool = this._makePool(40, this.geoUnitBeam, () =>
      new THREE.MeshBasicMaterial({
        color: 0xd93424,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      }),
      this.vfxGroup
    );
    // 水墨宣纸渗墨扩散冲击波池（定制 GLSL：毛笔晕边波纹 + 焦墨内沿 + 矿彩外锋，告别硬边几何圆环！）
    this.ringPool = this._makePool(
      32,
      this.geoRing,
      () =>
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: this.uVfxTime,
            uColor: { value: new THREE.Color(0x1a2029) },
            uOpacity: { value: 0.78 },
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          vertexShader: `
            varying vec2 vLocalPos;
            void main() {
              vLocalPos = position.xy;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            uniform float uOpacity;
            varying vec2 vLocalPos;
            void main() {
              float r = length(vLocalPos);
              float ang = atan(vLocalPos.y, vLocalPos.x);
              float wob = sin(ang * 11.0 + uTime * 3.2) * 0.065 + cos(ang * 19.0 - uTime * 4.4) * 0.042;
              float rn = clamp((r - 0.30) / 0.26 + wob, 0.0, 1.0);
              float innerFade = smoothstep(0.02, 0.48, rn);
              float outerEdge = 1.0 - smoothstep(0.70, 0.98, rn);
              float bristle = 0.76 + 0.24 * sin(ang * 29.0 + rn * 10.0) * cos(ang * 13.0 - uTime * 2.0);
              float crest = smoothstep(0.45, 0.82, rn);
              vec3 inkCore = mix(vec3(0.07, 0.10, 0.14), uColor, 0.55 + 0.45 * crest);
              vec3 finalCol = inkCore * (0.92 + 0.32 * crest);
              float alpha = innerFade * outerEdge * bristle * uOpacity;
              if (alpha < 0.01) discard;
              gl_FragColor = vec4(finalCol, alpha);
            }
          `,
        }),
      this.vfxGroup
    );
    // 泼墨浓烟/朱砂焰爆炸球池
    this.flashPool = this._makePool(20, this.geoSphere, () =>
      new THREE.MeshBasicMaterial({
        color: 0x161b22,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
      this.vfxGroup
    );

    // 64 个循环复用泼墨弹孔/灼痕贴花对象池（挂在 vfxGroup 免法线黑框，零 Z-fighting！）
    this.decalPool = this._makePool(64, this.geoDecal, () =>
      new THREE.MeshBasicMaterial({
        map: this.inkSplatTex,
        color: 0x111720,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      this.vfxGroup
    );
    this.decalCursor = 0;

    // 36 个沿破云炮束/爆炸飘散的水墨烟雾团对象池
    this.mistPool = this._makePool(36, this.geoDecal, () =>
      new THREE.MeshBasicMaterial({
        map: this.inkMistTex,
        color: 0x18222e,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      this.vfxGroup
    );

    // 8 个朱雀焚天明王「焦土墨火阵」定制 GLSL 符阵对象池（旋转八卦离火符环 + 焦墨灼边 + 翻涌离火流焰，单 DrawCall 零纯色感！）
    this.geoFireDisc = new THREE.CircleGeometry(1, 36);
    this.geoFireDisc.rotateX(-Math.PI / 2);
    this.fireZonePool = [];
    for (let i = 0; i < 8; i++) {
      const grp = new THREE.Group();
      const shaderMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.uVfxTime,
          uProgress: { value: 0.0 },
          uIgnited: { value: 0.0 },
          uFade: { value: 1.0 },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uProgress;
          uniform float uIgnited;
          uniform float uFade;
          varying vec2 vUv;

          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float r = length(p);
            float ang = atan(p.y, p.x);

            // 有机焦墨宣纸灼边扰动
            float wob = 0.036 * sin(ang * 9.0 + uTime * 2.1) + 0.020 * cos(ang * 15.0 - uTime * 3.0);
            float rr = r + wob;
            if (rr > 0.99) discard;

            // 外圈锐利旋转八段朱砂/鎏金八卦符纹火环 + 细焦墨灼痕外缘
            float rotAng = ang + uTime * mix(1.15, -1.55, uIgnited);
            float runeSeg = smoothstep(0.16, 0.36, abs(sin(rotAng * 4.0)));
            float outerRing = smoothstep(0.83, 0.865, rr) * (1.0 - smoothstep(0.895, 0.935, rr));
            float innerSeal = smoothstep(0.57, 0.595, rr) * (1.0 - smoothstep(0.61, 0.635, rr));
            float charRim = smoothstep(0.89, 0.94, rr) * (1.0 - smoothstep(0.955, 0.99, rr));
            float runeMask = outerRing * (0.28 + 0.72 * runeSeg) + innerSeal * 0.50;

            // 焦墨边缘晕染 + 翻涌离火流焰纹理
            float swirl1 = sin(p.x * 8.5 + sin(p.y * 7.2 + uTime * 2.4) * 1.6 - uTime * 1.8);
            float swirl2 = cos(p.y * 9.0 - cos(p.x * 7.6 - uTime * 2.9) * 1.5 + uTime * 2.1);
            float flame = clamp(0.5 + 0.32 * swirl1 + 0.24 * swirl2, 0.0, 1.0);
            float radialGlow = 1.0 - smoothstep(0.08, 0.90, rr);

            // 预警阶段：内圈随 uProgress 扩张蓄力波 + 锐利金朱预警符环
            float warnSweep = (1.0 - smoothstep(max(0.02, uProgress * 0.84 - 0.06), max(0.06, uProgress * 0.84 + 0.02), r));
            float warnCrest = smoothstep(max(0.0, uProgress * 0.84 - 0.10), max(0.04, uProgress * 0.84), r) * warnSweep;
            vec3 warnCol = mix(vec3(0.14, 0.06, 0.05), vec3(0.96, 0.64, 0.18), clamp(warnCrest * 1.2 + runeMask, 0.0, 1.0));
            float warnAlpha = clamp(warnSweep * 0.20 + warnCrest * 0.45 + runeMask * 0.88 + charRim * 0.32, 0.0, 0.88);

            // 轰燃阶段：外缘焦墨灼痕 + 炽烈朱砂焰海 + 锐利鎏金符脉
            vec3 scorchInk = vec3(0.08, 0.045, 0.045);
            vec3 vermilion = vec3(0.86, 0.18, 0.09);
            vec3 moltenGold = vec3(1.0, 0.76, 0.24);
            vec3 burnCol = mix(scorchInk, vermilion, smoothstep(0.20, 0.74, flame * 0.74 + radialGlow * 0.44));
            burnCol = mix(burnCol, moltenGold, smoothstep(0.68, 0.96, flame * (0.62 + 0.55 * radialGlow)) + runeMask * 0.78);
            burnCol = mix(burnCol, scorchInk, charRim * 0.78);
            float burnBody = (1.0 - smoothstep(0.76, 0.96, rr)) * (0.34 + 0.36 * flame);
            float burnAlpha = clamp(burnBody + runeMask * 0.84 + charRim * 0.52, 0.0, 0.90);

            vec3 col = mix(warnCol, burnCol, uIgnited);
            float alpha = mix(warnAlpha, burnAlpha, uIgnited) * uFade;
            if (alpha < 0.01) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const disc = new THREE.Mesh(this.geoFireDisc, shaderMat);
      grp.add(disc);
      grp.visible = false;
      grp.frustumCulled = false;
      this.vfxGroup.add(grp);
      this.fireZonePool.push({ grp, disc, shaderMat });
    }

    // 惊鸿狙击机甲朱砂预警红丝线池
    this.laserPool = this._makePool(6, this.geoUnitBeam, () =>
      new THREE.MeshBasicMaterial({
        color: 0xc81e1e,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }),
      this.vfxGroup
    );

    // 实心火箭弹实体池 (直接留在 worldScene 中，享有焦墨轮廓勾线!)
    this.rocketMat = new THREE.MeshStandardMaterial({
      color: 0xc93022,
      emissive: 0xd84818,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.rocketPool = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.geoRocket, this.rocketMat);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.rocketPool.push(m);
    }

    // 断墨陌刀挥砍与「孤鸿斩月波」定制 GLSL 狼毫飞白新月刀气池（尖锋收尾 + 狼毫飞白枯笔 + S·墨神御墨金芒！）
    this.slashPool = this._makePool(
      8,
      this.geoSlash,
      () =>
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: this.uVfxTime,
            uColor: { value: new THREE.Color(0x229e96) },
            uInkSpine: { value: new THREE.Color(0x10161e) },
            uOpacity: { value: 0.90 },
          },
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          vertexShader: `
            varying vec2 vLocalPos;
            void main() {
              vLocalPos = position.xy;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            uniform vec3 uInkSpine;
            uniform float uOpacity;
            varying vec2 vLocalPos;
            void main() {
              float r = length(vLocalPos);
              float rn = clamp((r - 0.88) / 0.68, 0.0, 1.0);
              float ang = atan(vLocalPos.y, vLocalPos.x);
              float an = clamp((ang + 0.92) / 1.84, 0.0, 1.0);

              // 中锋起笔、回锋收尖：两端自然削成凌厉月牙锋尖
              float tipTaper = smoothstep(0.0, 0.24, an) * (1.0 - smoothstep(0.74, 1.0, an));
              // 狼毫飞白丝缕（沿刀弧纵向劈开浓淡笔触）
              float bristle = 0.56 + 0.44 * sin(rn * 36.0 + sin(an * 11.0 - uTime * 7.0) * 1.4) * cos(rn * 19.0 - an * 8.0);
              float edgeMask = smoothstep(0.05, 0.52, rn) * (1.0 - smoothstep(0.84, 1.0, rn));
              float razorRim = smoothstep(0.66, 0.92, rn);

              vec3 bodyCol = mix(uInkSpine, uColor, smoothstep(0.18, 0.72, rn));
              vec3 finalCol = mix(bodyCol, mix(uColor, vec3(1.0, 0.94, 0.78), 0.42), razorRim);
              float alpha = tipTaper * edgeMask * mix(0.45, 1.0, bristle) * uOpacity;
              if (alpha < 0.015) discard;
              gl_FragColor = vec4(finalCol, alpha);
            }
          `,
        }),
      this.vfxGroup
    );

    // 穿云诸葛连弩实体羽箭池（24 支复用，含青铜箭簇 + 竹杆 + 朱砂箭羽，享有焦墨轮廓！）
    this.arrowPool = [];
    const shaftGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6);
    shaftGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.ConeGeometry(0.036, 0.16, 6);
    headGeo.rotateX(Math.PI / 2);
    const fletchGeo = new THREE.BoxGeometry(0.095, 0.012, 0.14);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x4e3b24, roughness: 0.55 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe2b24e, emissive: 0x8a6418, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.25 });
    const fletchMat = new THREE.MeshBasicMaterial({ color: 0xd93022 });
    for (let i = 0; i < 24; i++) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.z = 0.40;
      const f1 = new THREE.Mesh(fletchGeo, fletchMat);
      f1.position.z = -0.26;
      const f2 = new THREE.Mesh(fletchGeo, fletchMat);
      f2.position.z = -0.26;
      f2.rotation.z = Math.PI / 2;
      g.add(shaft, head, f1, f2);
      g.visible = false;
      g.frustumCulled = false;
      this.scene.add(g);
      this.arrowPool.push(g);
    }

    // 国画矿彩墨点与火星材质 (NormalBlending，在宣纸留白上极度醒目!)
    this.sparkMats = {
      ink: new THREE.MeshBasicMaterial({ color: 0x141920, transparent: true, opacity: 0.88, depthWrite: false }),
      teal: new THREE.MeshBasicMaterial({ color: 0x1d7f84, transparent: true, opacity: 0.92, depthWrite: false }),
      cinnabar: new THREE.MeshBasicMaterial({ color: 0xd42c22, transparent: true, opacity: 0.95, depthWrite: false }),
      gold: new THREE.MeshBasicMaterial({ color: 0xe09a28, transparent: true, opacity: 0.95, depthWrite: false }),
      jade: new THREE.MeshBasicMaterial({ color: 0x269952, transparent: true, opacity: 0.92, depthWrite: false }),
      paper: new THREE.MeshBasicMaterial({ color: 0xf7efe0, transparent: true, opacity: 0.90, depthWrite: false }),
    };

    // 焦墨玄铁与暗朱漆碎屑 (精致克制，无大块纯红多面体!)
    this.debrisMats = [
      new THREE.MeshLambertMaterial({ color: 0x1a2028, emissive: 0x12161c, emissiveIntensity: 0.2 }),
      new THREE.MeshLambertMaterial({ color: 0x423836, emissive: 0x5c1a14, emissiveIntensity: 0.35 }),
    ];

    this.sparkPool = [];
    for (let i = 0; i < 140; i++) {
      const m = new THREE.Mesh(this.geoSpark, this.sparkMats.ink);
      m.visible = false;
      m.frustumCulled = false;
      this.vfxGroup.add(m);
      this.sparkPool.push(m);
    }
    this.debrisPool = [];
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(this.geoDebris, this.debrisMats[i % 2]);
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      this.debrisPool.push(m);
    }

    // 2 盏永久 visible=true 的克制暖色闪光点光源 (杜绝着色器重编译!)
    this.lightPool = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xe87030, 0, 16, 2);
      l.visible = true;
      l.position.set(0, -50, 0);
      this.scene.add(l);
      this.lightPool.push({ light: l, life: 0, maxLife: 0.2, peak: 10 });
    }
    this.lightCursor = 0;

    this._createAmbientDust();
  }

  _makePool(count, geo, matFactory, parent) {
    const arr = [];
    const host = parent || this.scene;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, matFactory());
      m.visible = false;
      m.frustumCulled = false;
      host.add(m);
      arr.push(m);
    }
    return arr;
  }

  _acquire(pool) {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].visible) {
        pool[i].visible = true;
        return pool[i];
      }
    }
    return null;
  }

  /** 飘逸的淡墨烟絮 / 山岚飞尘 (NormalBlending，轻盈衬托山水纵深!) */
  _createAmbientDust() {
    const count = 320;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 68;
      pos[i * 3 + 1] = 0.6 + Math.random() * 14.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x26303a,
      size: 0.12,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });
    this.dust = new THREE.Points(geo, mat);
    this.vfxGroup.add(this.dust);
  }

  setDustColor(hexStr) {
    if (this.dust && this.dust.material) {
      this.dust.material.color.set(hexStr);
    }
  }

  /** 生成自然手绘飞白泼墨弹孔贴图（不规则主墨团 + 飞溅小墨滴） */
  _createInkSplatTexture() {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;

    // 主墨核（多层微偏心椭圆营造宣纸渗墨边缘）
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.34);
    grad.addColorStop(0.0, "rgba(255,255,255,0.96)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.82)");
    grad.addColorStop(0.75, "rgba(255,255,255,0.34)");
    grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // 不规则渗墨瓣 + 四散泼墨飞点（确定性伪随机，造型潇洒耐看）
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + rand() * 0.4;
      const dist = size * (0.12 + rand() * 0.16);
      const rx = size * (0.04 + rand() * 0.08);
      const ry = size * (0.03 + rand() * 0.06);
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(255,255,255,${(0.55 + rand() * 0.38).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 16; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = size * (0.28 + rand() * 0.19);
      const r = 1.6 + rand() * 4.2;
      ctx.fillStyle = `rgba(255,255,255,${(0.45 + rand() * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /** 生成柔和云雾状水墨烟岚贴图（用于破云神臂炮空中散逸的残墨烟雾） */
  _createInkMistTexture() {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    const blobs = [
      [0, 0, 0.44, 0.72],
      [-0.14, -0.08, 0.30, 0.48],
      [0.16, 0.06, 0.32, 0.45],
      [0.04, -0.16, 0.26, 0.40],
      [-0.10, 0.15, 0.28, 0.42],
    ];
    for (const [ox, oy, rr, op] of blobs) {
      const bx = cx + ox * size;
      const by = cy + oy * size;
      const rad = rr * size;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, rad);
      g.addColorStop(0.0, `rgba(255,255,255,${op})`);
      g.addColorStop(0.55, `rgba(255,255,255,${(op * 0.45).toFixed(2)})`);
      g.addColorStop(1.0, "rgba(255,255,255,0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  reset() {
    for (const b of this.beams) b.mesh.visible = false;
    for (const bt of this.bolts) bt.mesh.visible = false;
    for (const r of this.rings) r.mesh.visible = false;
    for (const f of this.flashes) f.mesh.visible = false;
    for (const m of this.mists) m.mesh.visible = false;
    for (const dc of this.decalPool) dc.visible = false;
    for (const s of this.sparks) s.mesh.visible = false;
    for (const d of this.debris) d.mesh.visible = false;
    for (const rk of this.rockets) rk.mesh.visible = false;
    for (const sl of this.slashes) sl.mesh.visible = false;
    for (const ar of this.arrows) ar.mesh.visible = false;
    for (const l of this.laserPool) l.visible = false;
    for (const fz of this.fireZonePool) fz.grp.visible = false;
    for (const fl of this.flyingLimbs) this._disposeFlyingLimb(fl);
    this.beams = [];
    this.bolts = [];
    this.rings = [];
    this.flashes = [];
    this.mists = [];
    this.decals = [];
    this.sparks = [];
    this.debris = [];
    this.rockets = [];
    this.slashes = [];
    this.arrows = [];
    this.bladeWaves = [];
    this.fireZones = [];
    this.flyingLimbs = [];
  }

  /** 在建筑墙面/地面留下一枚循环复用的手绘泼墨弹孔/炮渍贴花（对象池 64 个！） */
  spawnInkDecal(pos, normal, scale = 0.28, duration = 6.0, tintHex = 0x111720) {
    if (!pos || !normal) return;
    const mesh = this.decalPool[this.decalCursor % this.decalPool.length];
    this.decalCursor++;
    const n = normal.clone().normalize();
    mesh.visible = true;
    mesh.material.color.setHex(tintHex);
    mesh.material.opacity = 0.86;
    mesh.position.copy(pos).addScaledVector(n, 0.018);
    // 朝向法线方向并随机旋转墨点角度
    const lookTarget = mesh.position.clone().add(n);
    mesh.up.set(Math.abs(n.y) > 0.92 ? 1 : 0, Math.abs(n.y) > 0.92 ? 0 : 1, 0);
    mesh.lookAt(lookTarget);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(scale * (0.85 + Math.random() * 0.32));

    // 若该 mesh 已在 decals 活跃队列中则原地刷新寿命，否则推入
    const existing = this.decals.find((d) => d.mesh === mesh);
    if (existing) {
      existing.life = duration;
      existing.maxLife = duration;
      existing.startOp = 0.86;
    } else {
      this.decals.push({ mesh, life: duration, maxLife: duration, startOp: 0.86 });
    }
  }

  /** 在空中释放一团缓缓膨大、飘散淡出的水墨云雾 */
  spawnInkMist(pos, scale = 0.7, duration = 0.95, tintHex = 0x1a2430, startOp = 0.52) {
    const mesh = this._acquire(this.mistPool);
    if (!mesh) return;
    mesh.material.color.setHex(tintHex);
    mesh.material.opacity = startOp;
    mesh.position.copy(pos);
    mesh.rotation.set(0, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
    mesh.scale.setScalar(scale);
    this.mists.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.45 + Math.random() * 0.65, (Math.random() - 0.5) * 0.9),
      life: duration,
      maxLife: duration,
      startScale: scale,
      growRate: 1.45,
      startOp,
    });
  }

  clearSniperLasers() {
    for (let i = 0; i < this.laserPool.length; i++) {
      this.laserPool[i].visible = false;
    }
  }

  drawSniperLaser(slotIndex, start, end, chargeRatio) {
    const mesh = this.laserPool[slotIndex % this.laserPool.length];
    if (!mesh) return;
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.1) return;
    mesh.visible = true;
    const pulse = chargeRatio > 0.72 ? (Math.sin(performance.now() * 0.045) > 0 ? 1.0 : 0.42) : 0.84;
    mesh.material.color.setHex(chargeRatio > 0.78 ? 0xf24a2e : 0xc21e1e);
    mesh.material.opacity = (0.48 + chargeRatio * 0.48) * pulse;
    const rad = 0.014 + (1.0 - chargeRatio) * 0.018;
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.lookAt(end);
    mesh.scale.set(rad, rad, len);
  }

  spawnFlashLight(pos, colorHex, intensity = 12, duration = 0.16) {
    const slot = this.lightPool[this.lightCursor % this.lightPool.length];
    this.lightCursor++;
    slot.light.position.copy(pos);
    slot.light.color.setHex(colorHex);
    slot.light.intensity = intensity * 0.7;
    slot.life = duration;
    slot.maxLife = duration;
    slot.peak = intensity * 0.7;
  }

  /** 水墨笔锋弹道：外层松烟浓墨笔痕 + 飞驰的朱砂/石青/泥金弹丸芯 */
  spawnBulletTracer(start, end, colorHex = 0x1d7f84, boltRadius = 0.032, boltLen = 2.6, speed = 135) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const totalLen = dir.length();
    if (totalLen < 0.2) return;
    const udir = dir.clone().divideScalar(totalLen);
    const launchStart = start.clone().addScaledVector(udir, Math.min(0.42, totalLen * 0.14));
    const travelLen = launchStart.distanceTo(end);

    // 1. 清晰凌厉的松烟焦墨笔触尾迹 (在明亮宣纸天空下 100% 清晰可见!)
    this.spawnTracer(launchStart, end, 0x161c24, boltRadius * 0.58, 0.20, false, 0.58);

    // 2. 高速飞行的国画矿彩弹丸芯
    const bolt = this._acquire(this.boltPool);
    if (!bolt) return;
    const len = Math.min(boltLen, Math.max(0.65, travelLen * 0.52));
    bolt.material.color.setHex(colorHex);
    bolt.material.opacity = 0.96;
    bolt.scale.set(boltRadius * 1.15, boltRadius * 1.15, len);
    bolt.position.copy(launchStart).addScaledVector(udir, len * 0.5);
    bolt.lookAt(end);
    this.bolts.push({
      mesh: bolt,
      start: launchStart,
      dir: udir,
      traveled: 0,
      maxDist: travelLen,
      speed,
      len,
      radius: boltRadius * 1.15,
    });
  }

  spawnTracer(start, end, colorHex = 0x161c24, radius = 0.024, duration = 0.12, grow = false, startOpacity = 0.85) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.05) return;

    const mesh = this._acquire(this.beamPool);
    if (!mesh) return;
    mesh.material.color.setHex(colorHex);
    mesh.material.opacity = startOpacity;
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.lookAt(end);
    mesh.scale.set(radius, radius, len);
    this.beams.push({ mesh, life: duration, maxLife: duration, baseRadius: radius, len, grow, startOpacity });
  }

  /** 破云错金神臂炮 / 青瓷灵鹤弩傀：0.72~0.90s 长留存焦墨朱砂贯日炮束 + 沿线水墨烟雾散逸！ */
  spawnRailgunBeam(start, end, coreColor = 0xd93224, outerColor = 0x12171f) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.1) return;

    // 1. 0.72s 朱砂红锋核心 + 0.90s 焦墨重笔外晕（清晰留存并缓缓散开！）
    this.spawnTracer(start, end, coreColor, 0.050, 0.72, false, 0.96);
    this.spawnTracer(start, end, outerColor, 0.135, 0.90, true, 0.76);

    const udir = dir.clone().normalize();
    // 2. 沿途扩散水墨晕环
    const count = Math.min(6, Math.max(2, Math.floor(len / 4.5)));
    for (let i = 1; i <= count; i++) {
      const ring = this._acquire(this.ringPool);
      if (!ring) break;
      const d = (len * i) / (count + 1);
      ring.material.uniforms.uColor.value.setHex(i % 2 === 0 ? coreColor : 0x181f28);
      ring.material.uniforms.uOpacity.value = 0.84;
      ring.position.copy(start).addScaledVector(udir, d);
      ring.lookAt(end);
      ring.scale.setScalar(0.32);
      this.rings.push({ mesh: ring, life: 0.56, maxLife: 0.56, expandRate: 3.4 });
    }

    // 3. 沿炮束路径铺开 6~10 团缓缓升腾散逸的水墨烟雾
    const mistCount = Math.min(10, Math.max(4, Math.floor(len / 3.4)));
    for (let i = 1; i <= mistCount; i++) {
      const d = (len * i) / (mistCount + 0.5);
      const mp = start.clone().addScaledVector(udir, d);
      this.spawnInkMist(mp, 0.58 + Math.random() * 0.35, 0.85 + Math.random() * 0.45, i % 3 === 0 ? 0x3b2420 : 0x161f2a, 0.50);
    }

    this.spawnFlashLight(end, coreColor, 16, 0.24);
  }

  spawnRocket(start, dir, speed, damage, splashRadius, onDetonate) {
    const mesh = this._acquire(this.rocketPool);
    if (!mesh) return;
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(dir));
    this.rockets.push({
      mesh,
      vel: dir.clone().multiplyScalar(speed),
      damage,
      splashRadius,
      life: 4.0,
      trailTimer: 0,
      onDetonate,
    });
  }

  /** 断墨陌刀挥砍飞白水墨刀气弧（焦墨外刃 + 翡翠/朱砂/S·墨神御墨金芒双层新月横扫！） */
  spawnBladeSlash(origin, forward, right, up, comboStep = 0, golden = false) {
    const accent = golden ? 0xf2be42 : comboStep === 2 ? 0xd93022 : 0x229e96;
    const layers = [
      { col: golden ? 0xc88a20 : 0x18242e, spine: 0x0d1218, scale: 1.08, op: 0.90, life: 0.25, dist: 1.35 },
      { col: accent, spine: 0x121922, scale: 0.94, op: 0.96, life: 0.21, dist: 1.42 },
    ];
    const rollAngle = comboStep === 0 ? -0.42 : comboStep === 1 ? 0.36 : Math.PI * 0.48;
    for (const ly of layers) {
      const m = this._acquire(this.slashPool);
      if (!m) break;
      m.material.uniforms.uColor.value.setHex(ly.col);
      m.material.uniforms.uInkSpine.value.setHex(ly.spine);
      m.material.uniforms.uOpacity.value = ly.op;
      m.position.copy(origin).addScaledVector(forward, ly.dist).addScaledVector(up, -0.14);
      m.lookAt(m.position.clone().add(up));
      m.rotateZ(rollAngle);
      m.scale.setScalar(ly.scale);
      this.slashes.push({
        mesh: m,
        vel: forward.clone().multiplyScalar(4.8),
        life: ly.life,
        maxLife: ly.life,
        startOp: ly.op,
        spin: comboStep === 1 ? -5.2 : 5.2,
      });
    }
  }

  /** 断墨陌刀 F 键秘式「孤鸿斩月波」：向前飞驰 20m 的巨型飞白弯月青金/御墨金芒剑气波（穿透敌阵并顺带弹反沿途敌弹！） */
  spawnBladeWave(origin, dir, speed = 34, maxDist = 20, damage = 195, onStep = null, golden = false) {
    const outer = this._acquire(this.slashPool);
    const inner = this._acquire(this.slashPool);
    if (!outer) return;
    const udir = dir.clone().normalize();
    const pos = origin.clone().addScaledVector(udir, 1.35);

    outer.material.uniforms.uColor.value.setHex(golden ? 0xd49622 : 0x1a5662);
    outer.material.uniforms.uInkSpine.value.setHex(0x0e141c);
    outer.material.uniforms.uOpacity.value = 0.94;
    outer.position.copy(pos);
    outer.lookAt(pos.clone().add(new THREE.Vector3(0, 1, 0)));
    outer.scale.setScalar(1.52);

    if (inner) {
      inner.material.uniforms.uColor.value.setHex(golden ? 0xffd458 : 0x24c6ba);
      inner.material.uniforms.uInkSpine.value.setHex(golden ? 0x643c0c : 0x122630);
      inner.material.uniforms.uOpacity.value = 0.98;
      inner.position.copy(pos);
      inner.lookAt(pos.clone().add(new THREE.Vector3(0, 1, 0)));
      inner.scale.setScalar(1.26);
    }

    this.bladeWaves.push({
      mesh: outer,
      innerMesh: inner || null,
      vel: udir.clone().multiplyScalar(speed),
      dir: udir,
      traveled: 0,
      maxDist,
      damage,
      hitIds: new Set(),
      trailTimer: 0,
      life: maxDist / Math.max(1, speed) + 0.08,
      onStep,
    });
    this.spawnFlashLight(pos, golden ? 0xf2be42 : 0x20b2a8, 16, 0.20);
  }

  /** 穿云诸葛连弩重力抛物线穿透羽箭 */
  spawnArrow(start, dir, speed, gravity, damage, maxPierce, onStep) {
    const mesh = this._acquire(this.arrowPool);
    if (!mesh) return;
    mesh.position.copy(start);
    mesh.lookAt(start.clone().add(dir));
    this.arrows.push({
      mesh,
      vel: dir.clone().multiplyScalar(speed),
      gravity,
      damage,
      maxPierce,
      pierced: 0,
      hitIds: new Set(),
      life: 3.4,
      trailTimer: 0,
      onStep,
    });
  }

  /** 释放已飞出消散的 3D 断肢节点及其独立克隆材质，避免长局游玩产生 GPU 材质堆积 */
  _disposeFlyingLimb(fl) {
    if (!fl) return;
    if (fl.mesh) this.scene.remove(fl.mesh);
    if (Array.isArray(fl.clonedMats)) {
      for (const m of fl.clonedMats) {
        try {
          m?.dispose?.();
        } catch (_) {}
      }
      fl.clonedMats.length = 0;
    }
  }

  /** 机甲断肢飞出：实心 3D 手臂享有焦墨轮廓，伴随泼墨烟尘与朱砂金火星（独立克隆材质与宿主解耦） */
  spawnFlyingLimb(limbNode, impulseDir) {
    if (!limbNode) return;
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    limbNode.updateWorldMatrix(true, false);
    limbNode.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    const detached = limbNode.clone(true);
    const clonedMats = [];
    detached.traverse((c) => {
      if (c.isMesh && c.material) {
        if (Array.isArray(c.material)) {
          c.material = c.material.map((m) => {
            const cm = m.clone();
            clonedMats.push(cm);
            return cm;
          });
        } else {
          const cm = c.material.clone();
          clonedMats.push(cm);
          c.material = cm;
        }
      }
    });
    detached.position.copy(worldPos);
    detached.quaternion.copy(worldQuat);
    detached.scale.copy(worldScale);
    detached.visible = true;
    this.scene.add(detached);

    const vel = impulseDir.clone().normalize().multiplyScalar(5.5 + Math.random() * 4.0);
    vel.x += (Math.random() - 0.5) * 5.0;
    vel.y = 4.5 + Math.random() * 4.2;
    vel.z += (Math.random() - 0.5) * 5.0;

    this.flyingLimbs.push({
      mesh: detached,
      clonedMats,
      vel,
      rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
      life: 2.4,
      sparkTimer: 0,
    });
    this.spawnImpactSparks(worldPos, vel.clone().normalize(), 0xd42c22, 16);
  }

  _pickSparkMat(colorHex) {
    if (colorHex === 0xd42c22 || colorHex === 0xc8241e || colorHex === 0xff2244 || colorHex === 0xff4422) {
      return this.sparkMats.cinnabar;
    }
    if (colorHex === 0x269952 || colorHex === 0x55ff44 || colorHex === 0x33ff66) {
      return this.sparkMats.jade;
    }
    if (colorHex === 0x1d7f84 || colorHex === 0x33ddff || colorHex === 0x44eeff) {
      return this.sparkMats.teal;
    }
    if (colorHex === 0xe09a28 || colorHex === 0xffaa33 || colorHex === 0xff8822) {
      return this.sparkMats.gold;
    }
    return this.sparkMats.ink;
  }

  /** 命中泼墨飞溅：焦墨墨点 + 国画矿彩火星双层迸发 */
  spawnImpactSparks(pos, normal, colorHex = 0xe09a28, count = 10) {
    const n = normal ? normal.clone().normalize() : new THREE.Vector3(0, 1, 0);
    const primaryMat = this._pickSparkMat(colorHex);
    for (let i = 0; i < count; i++) {
      const m = this._acquire(this.sparkPool);
      if (!m) break;
      // 约 40% 为松烟焦墨飞溅墨点，60% 为朱砂/石青/泥金点睛火星
      m.material = i % 5 < 2 ? this.sparkMats.ink : primaryMat;
      m.position.copy(pos);
      m.scale.setScalar(0.95 + Math.random() * 0.45);
      const vel = n.clone().multiplyScalar(3.5 + Math.random() * 5.2);
      vel.x += (Math.random() - 0.5) * 7.2;
      vel.y += Math.random() * 4.2;
      vel.z += (Math.random() - 0.5) * 7.2;
      const life = 0.22 + Math.random() * 0.24;
      this.sparks.push({ mesh: m, vel, life, maxLife: life });
    }
    this.spawnFlashLight(pos, colorHex, 6, 0.09);
  }

  /** 水墨泼墨惊雷爆：外层翻涌浓墨云球 + 内核朱砂/石绿烈焰 + 地面墨晕扩散环 */
  spawnExplosion(pos, scale = 1.0, colorHex = 0xd43022) {
    this.spawnFlashLight(pos, colorHex, 24 * scale, 0.34);

    // 1. 外层翻涌焦墨云团 (在水墨浅天中拥有极强体量与冲击感!)
    const inkCloud = this._acquire(this.flashPool);
    if (inkCloud) {
      inkCloud.material.color.setHex(0x161b23);
      inkCloud.material.opacity = 0.82;
      inkCloud.position.copy(pos);
      inkCloud.scale.setScalar(0.45 * scale);
      this.flashes.push({ mesh: inkCloud, life: 0.46, maxLife: 0.46, targetScale: 3.1 * scale, startOp: 0.82 });
    }

    // 2. 内核炽烈朱砂/翡翠矿彩焰心
    const coreFlame = this._acquire(this.flashPool);
    if (coreFlame) {
      coreFlame.material.color.setHex(colorHex);
      coreFlame.material.opacity = 0.92;
      coreFlame.position.copy(pos);
      coreFlame.scale.setScalar(0.28 * scale);
      this.flashes.push({ mesh: coreFlame, life: 0.28, maxLife: 0.28, targetScale: 1.95 * scale, startOp: 0.92 });
    }

    // 3. 地面扩散焦墨冲击晕圈
    const ring = this._acquire(this.ringPool);
    if (ring) {
      ring.material.uniforms.uColor.value.setHex(colorHex === 0x269952 || colorHex === 0x55ff44 ? 0x269952 : 0x161c24);
      ring.material.uniforms.uOpacity.value = 0.86;
      ring.position.copy(pos);
      ring.rotation.set(-Math.PI / 2, 0, 0);
      ring.scale.setScalar(0.55 * scale);
      this.rings.push({ mesh: ring, life: 0.48, maxLife: 0.48, expandRate: 11.8 * scale });
    }

    this.spawnImpactSparks(
      pos,
      new THREE.Vector3(0, 1, 0),
      colorHex === 0x269952 || colorHex === 0x55ff44 ? 0x269952 : 0xd42c22,
      Math.min(22, Math.round(15 * scale))
    );

    const debrisCount = Math.min(8, Math.round(6 * scale));
    for (let i = 0; i < debrisCount; i++) {
      const m = this._acquire(this.debrisPool);
      if (!m) break;
      m.position.copy(pos);
      const baseScale = Math.min(1.05, (0.55 + Math.random() * 0.55) * Math.min(scale, 1.35));
      m.scale.setScalar(baseScale);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14 * scale,
        3.5 + Math.random() * 9.0 * scale,
        (Math.random() - 0.5) * 14 * scale
      );
      const rotVel = new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      const life = 1.0 + Math.random() * 0.6;
      this.debris.push({ mesh: m, vel, rotVel, life, maxLife: life, baseScale });
    }
  }

  /** 饕餮首领三阶狂暴砸地墨渊冲击波（双层地面墨朱扩散环 + 焦痕 + 四周升腾墨雾） */
  spawnBossShockwave(pos, maxRadius = 14) {
    const groundPos = pos.clone();
    groundPos.y = Math.max(0.08, groundPos.y);
    this.spawnFlashLight(groundPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xd42c22, 28, 0.45);
    this.spawnInkDecal(groundPos, new THREE.Vector3(0, 1, 0), 3.2, 6.5, 0x10141c);

    const specs = [
      { col: 0x121820, op: 0.88, life: 0.72, rate: maxRadius * 2.15, y: 0.14 },
      { col: 0xd93022, op: 0.92, life: 0.58, rate: maxRadius * 2.45, y: 0.22 },
      { col: 0xe2b24e, op: 0.76, life: 0.48, rate: maxRadius * 1.85, y: 0.28 },
    ];
    for (const sp of specs) {
      const ring = this._acquire(this.ringPool);
      if (!ring) break;
      ring.material.uniforms.uColor.value.setHex(sp.col);
      ring.material.uniforms.uOpacity.value = sp.op;
      ring.position.set(groundPos.x, groundPos.y + sp.y, groundPos.z);
      ring.rotation.set(-Math.PI / 2, 0, 0);
      ring.scale.setScalar(1.2);
      this.rings.push({ mesh: ring, life: sp.life, maxLife: sp.life, expandRate: sp.rate });
    }

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const mp = new THREE.Vector3(
        groundPos.x + Math.cos(ang) * 2.4,
        groundPos.y + 0.65,
        groundPos.z + Math.sin(ang) * 2.4
      );
      this.spawnInkMist(mp, 1.35, 1.25, i % 2 === 0 ? 0x141a22 : 0x451c18, 0.58);
    }
    this.spawnImpactSparks(groundPos.clone().add(new THREE.Vector3(0, 0.4, 0)), new THREE.Vector3(0, 1, 0), 0xd42c22, 22);
  }

  /** 首领砸地前摇地面朱砂预警环（提示玩家起跳或上高台躲避） */
  spawnGroundWarningRing(pos, radius = 4.2, colorHex = 0xd93022) {
    const ring = this._acquire(this.ringPool);
    if (!ring) return;
    ring.material.uniforms.uColor.value.setHex(colorHex);
    ring.material.uniforms.uOpacity.value = 0.78;
    ring.position.set(pos.x, Math.max(0.1, pos.y + 0.14), pos.z);
    ring.rotation.set(-Math.PI / 2, 0, 0);
    ring.scale.setScalar(radius);
    this.rings.push({ mesh: ring, life: 0.36, maxLife: 0.36, expandRate: 6.8 });
  }

  /** 朱雀焚天明王「焦土墨火阵」：先 1.05s 八卦符阵预警蓄力，再持续 4.6s 离火焦土灼烧（GLSL 实时演绎！） */
  spawnFireZone(pos, radius = 4.2, warnDur = 1.05, burnDur = 4.6, dps = 22, onIgnite = null) {
    const slot = this.fireZonePool.find((s) => !s.grp.visible);
    if (!slot) return null;
    slot.grp.visible = true;
    slot.grp.position.set(pos.x, Math.max(0.08, pos.y + 0.08), pos.z);
    slot.grp.scale.setScalar(radius);
    slot.shaderMat.uniforms.uProgress.value = 0.05;
    slot.shaderMat.uniforms.uIgnited.value = 0.0;
    slot.shaderMat.uniforms.uFade.value = 1.0;
    const zone = {
      slot,
      pos: new THREE.Vector3(pos.x, Math.max(0.05, pos.y), pos.z),
      radius,
      warnLeft: warnDur,
      warnDur,
      burnLeft: burnDur,
      burnDur,
      ignited: false,
      dps,
      sparkTimer: 0,
      onIgnite,
    };
    this.fireZones.push(zone);
    return zone;
  }

  update(dt, hitCheckFn = null, cameraPos = null) {
    this.uVfxTime.value += dt;
    if (this.dust) {
      this.dust.rotation.y += dt * 0.022;
      this.dust.position.y = Math.sin(performance.now() * 0.0005) * 0.35;
    }

    for (const slot of this.lightPool) {
      if (slot.life > 0) {
        slot.life -= dt;
        if (slot.life <= 0) {
          slot.light.intensity = 0;
        } else {
          const t = slot.life / slot.maxLife;
          slot.light.intensity = slot.peak * t * t;
        }
      }
    }

    // 惊雷火箭弹飞行与墨云尾焰
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      rk.life -= dt;
      const prevPos = rk.mesh.position.clone();
      rk.mesh.position.addScaledVector(rk.vel, dt);

      rk.trailTimer -= dt;
      if (rk.trailTimer <= 0) {
        rk.trailTimer = 0.020;
        const m = this._acquire(this.sparkPool);
        if (m) {
          m.material = Math.random() < 0.55 ? this.sparkMats.ink : Math.random() < 0.5 ? this.sparkMats.cinnabar : this.sparkMats.gold;
          m.position.copy(prevPos);
          m.scale.setScalar(1.55);
          const v = new THREE.Vector3((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4);
          this.sparks.push({ mesh: m, vel: v, life: 0.24, maxLife: 0.24 });
        }
      }

      let hit = rk.life <= 0;
      let hitPos = rk.mesh.position.clone();
      if (!hit && hitCheckFn) {
        const res = hitCheckFn(prevPos, rk.mesh.position);
        if (res) {
          hit = true;
          hitPos = res;
        }
      }

      if (hit) {
        rk.mesh.visible = false;
        this.rockets.splice(i, 1);
        if (rk.onDetonate) rk.onDetonate(hitPos, rk.damage, rk.splashRadius);
      }
    }

    // 诸葛连弩重力抛物线穿透羽箭推进
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const ar = this.arrows[i];
      ar.life -= dt;
      const prevPos = ar.mesh.position.clone();
      ar.vel.y -= ar.gravity * dt;
      ar.mesh.position.addScaledVector(ar.vel, dt);
      ar.mesh.lookAt(ar.mesh.position.clone().add(ar.vel));

      ar.trailTimer -= dt;
      if (ar.trailTimer <= 0) {
        ar.trailTimer = 0.018;
        this.spawnTracer(prevPos, ar.mesh.position, ar.pierced > 0 ? 0xd93022 : 0x1a7e82, 0.018, 0.24, false, 0.65);
      }

      let stop = ar.life <= 0 || ar.mesh.position.y < 0.02;
      if (!stop && ar.onStep) {
        stop = Boolean(ar.onStep(prevPos, ar.mesh.position, ar));
      }
      if (stop) {
        ar.mesh.visible = false;
        this.arrows.splice(i, 1);
      }
    }

    // 断墨陌刀挥砍新月刀气弧消散
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.mesh.visible = false;
        this.slashes.splice(i, 1);
      } else {
        const t = sl.life / sl.maxLife;
        sl.mesh.position.addScaledVector(sl.vel, dt);
        sl.mesh.scale.addScalar(dt * 3.8);
        sl.mesh.rotateZ(sl.spin * dt * 0.35);
        sl.mesh.material.uniforms.uOpacity.value = t * sl.startOp;
      }
    }

    // 断墨陌刀 F 键秘式「孤鸿斩月波」高速推进（逐帧回调穿透杀敌 + 自动弹反敌方飞弹！）
    for (let i = this.bladeWaves.length - 1; i >= 0; i--) {
      const bw = this.bladeWaves[i];
      bw.life -= dt;
      const prevPos = bw.mesh.position.clone();
      const stepVec = bw.vel.clone().multiplyScalar(dt);
      bw.mesh.position.add(stepVec);
      bw.traveled += stepVec.length();
      bw.mesh.rotateZ(dt * 3.2);
      const fade = Math.max(0.15, Math.min(1, 1.0 - bw.traveled / bw.maxDist));
      bw.mesh.material.uniforms.uOpacity.value = 0.94 * fade;
      if (bw.innerMesh) {
        bw.innerMesh.position.copy(bw.mesh.position);
        bw.innerMesh.rotation.copy(bw.mesh.rotation);
        bw.innerMesh.material.uniforms.uOpacity.value = 0.98 * fade;
      }

      bw.trailTimer -= dt;
      if (bw.trailTimer <= 0) {
        bw.trailTimer = 0.028;
        this.spawnInkMist(bw.mesh.position.clone(), 0.62, 0.42, 0x1a5a64, 0.42);
      }

      let stop = bw.life <= 0 || bw.traveled >= bw.maxDist;
      if (!stop && bw.onStep) {
        stop = Boolean(bw.onStep(prevPos, bw.mesh.position, bw));
      }
      if (stop) {
        bw.mesh.visible = false;
        if (bw.innerMesh) bw.innerMesh.visible = false;
        this.bladeWaves.splice(i, 1);
      }
    }

    // 断肢飞溅物理与墨烟火星拖尾
    for (let i = this.flyingLimbs.length - 1; i >= 0; i--) {
      const fl = this.flyingLimbs[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this._disposeFlyingLimb(fl);
        this.flyingLimbs.splice(i, 1);
      } else {
        fl.vel.y -= 20.0 * dt;
        fl.mesh.position.addScaledVector(fl.vel, dt);
        if (fl.mesh.position.y < 0.18) {
          fl.mesh.position.y = 0.18;
          fl.vel.y = Math.abs(fl.vel.y) * 0.42;
          fl.vel.x *= 0.68;
          fl.vel.z *= 0.68;
          fl.rotVel.multiplyScalar(0.75);
        }
        fl.mesh.rotation.x += fl.rotVel.x * dt;
        fl.mesh.rotation.y += fl.rotVel.y * dt;
        fl.mesh.rotation.z += fl.rotVel.z * dt;

        fl.sparkTimer -= dt;
        if (fl.sparkTimer <= 0 && fl.life > 0.6) {
          fl.sparkTimer = 0.08;
          const m = this._acquire(this.sparkPool);
          if (m) {
            m.material = Math.random() < 0.5 ? this.sparkMats.ink : this.sparkMats.cinnabar;
            m.position.copy(fl.mesh.position);
            m.scale.setScalar(1.0);
            this.sparks.push({
              mesh: m,
              vel: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4),
              life: 0.24,
              maxLife: 0.24,
            });
          }
        }
        if (fl.life < 0.45) {
          fl.mesh.scale.multiplyScalar(0.92);
        }
      }
    }

    // 飞行弹丸推进
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bt = this.bolts[i];
      bt.traveled += bt.speed * dt;
      if (bt.traveled >= bt.maxDist) {
        bt.mesh.visible = false;
        this.bolts.splice(i, 1);
      } else {
        const remain = bt.maxDist - bt.traveled;
        const curLen = Math.min(bt.len, Math.max(0.28, remain));
        bt.mesh.scale.set(bt.radius, bt.radius, curLen);
        bt.mesh.position.copy(bt.start).addScaledVector(bt.dir, bt.traveled + curLen * 0.5);
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.mesh.visible = false;
        this.beams.splice(i, 1);
      } else {
        const t = b.life / b.maxLife;
        b.mesh.material.opacity = t * (b.startOpacity ?? 0.85);
        if (b.grow) {
          const r = b.baseRadius * (1.0 + (1.0 - t) * 1.65);
          b.mesh.scale.set(r, r, b.len);
        }
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        this.rings.splice(i, 1);
      } else {
        const t = r.life / r.maxLife;
        r.mesh.scale.addScalar(r.expandRate * dt);
        r.mesh.material.uniforms.uOpacity.value = t * 0.84;
      }
    }

    // 朱雀焚天明王「焦土墨火阵」演进（GLSL 八卦符阵预警蓄力 -> 离火轰燃 -> 升腾火星与焦墨淡出）
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const fz = this.fireZones[i];
      const u = fz.slot.shaderMat.uniforms;
      if (!fz.ignited) {
        fz.warnLeft -= dt;
        const pct = 1.0 - Math.max(0, fz.warnLeft) / Math.max(0.1, fz.warnDur);
        u.uProgress.value = pct;
        u.uIgnited.value = 0.0;
        u.uFade.value = 1.0;
        if (fz.warnLeft <= 0) {
          fz.ignited = true;
          u.uProgress.value = 1.0;
          u.uIgnited.value = 1.0;
          this.spawnInkMist(fz.pos.clone().add(new THREE.Vector3(0, 0.45, 0)), fz.radius * 0.45, 0.75, 0xc8301c, 0.46);
          if (fz.onIgnite) fz.onIgnite(fz);
        }
      } else {
        fz.burnLeft -= dt;
        u.uFade.value = Math.min(1.0, fz.burnLeft / 0.85);
        fz.sparkTimer -= dt;
        if (fz.sparkTimer <= 0 && fz.burnLeft > 0.3) {
          fz.sparkTimer = 0.14;
          const ang = Math.random() * Math.PI * 2;
          const rr = Math.sqrt(Math.random()) * fz.radius * 0.88;
          const sp = this._acquire(this.sparkPool);
          if (sp) {
            sp.material = Math.random() < 0.65 ? this.sparkMats.cinnabar : this.sparkMats.gold;
            sp.position.set(fz.pos.x + Math.cos(ang) * rr, fz.pos.y + 0.16, fz.pos.z + Math.sin(ang) * rr);
            sp.scale.setScalar(1.4);
            this.sparks.push({
              mesh: sp,
              vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 3.6 + Math.random() * 2.8, (Math.random() - 0.5) * 1.8),
              life: 0.42,
              maxLife: 0.42,
            });
          }
        }
        if (fz.burnLeft <= 0) {
          fz.slot.grp.visible = false;
          this.fireZones.splice(i, 1);
        }
      }
    }

    // 沿炮束/爆炸飘散的水墨烟雾团（面向玩家缓慢升腾晕散）
    for (let i = this.mists.length - 1; i >= 0; i--) {
      const m = this.mists[i];
      m.life -= dt;
      if (m.life <= 0) {
        m.mesh.visible = false;
        this.mists.splice(i, 1);
      } else {
        const p = 1.0 - m.life / m.maxLife;
        m.mesh.position.addScaledVector(m.vel, dt);
        if (cameraPos) m.mesh.lookAt(cameraPos);
        m.mesh.scale.setScalar(m.startScale * (1.0 + p * m.growRate));
        m.mesh.material.opacity = (1.0 - p) * (1.0 - p) * m.startOp;
      }
    }

    // 墙面/地面泼墨弹孔与炮渍贴花（后 30% 寿命平滑淡出）
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        this.decals.splice(i, 1);
      } else if (d.life < d.maxLife * 0.32) {
        d.mesh.material.opacity = (d.life / (d.maxLife * 0.32)) * d.startOp;
      }
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        this.flashes.splice(i, 1);
      } else {
        const p = 1.0 - f.life / f.maxLife;
        f.mesh.scale.setScalar(0.35 + p * f.targetScale);
        f.mesh.material.opacity = (1.0 - p) * (1.0 - p) * (f.startOp ?? 0.86);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        this.sparks.splice(i, 1);
      } else {
        s.vel.y -= 19.0 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        if (s.mesh.position.y < 0.05) {
          s.mesh.position.y = 0.05;
          s.vel.y = Math.abs(s.vel.y) * 0.45;
          s.vel.x *= 0.7;
          s.vel.z *= 0.7;
        }
        s.mesh.scale.setScalar(Math.max(0.18, s.life / s.maxLife));
      }
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        this.debris.splice(i, 1);
      } else {
        d.vel.y -= 21.0 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y < 0.12) {
          d.mesh.position.y = 0.12;
          d.vel.y = Math.abs(d.vel.y) * 0.35;
          d.vel.x *= 0.65;
          d.vel.z *= 0.65;
        }
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        if (d.life < 0.35) {
          d.mesh.scale.setScalar(d.baseScale * (d.life / 0.35));
        }
      }
    }
  }
}
