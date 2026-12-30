import * as THREE from "three";

const WEATHER_LABELS = {
  clear: "晴岚晓雾",
  rain: "江南烟雨",
  petals: "桃源落花",
  snow: "孤峰飞雪",
};

/**
 * 山水时辰与天气氛围系统（细雨 + 地面水墨微光倒影 / 落花 / 飞雪 / 晴岚）
 * 所有粒子几何体均挂入 particles.vfxGroup（跳过焦墨法线预通道，单 DrawCall 零黑框，稳守 200+ FPS）
 */
export class WeatherSystem {
  constructor(vfxGroup) {
    this.vfxGroup = vfxGroup;
    this.setting = "auto"; // auto | clear | rain | petals | snow
    this.activeWeather = "clear";
    this._origMatCache = new WeakMap();
    this._wetRoot = null;
    this._time = 0;

    this.group = new THREE.Group();
    this.group.name = "Weather_NoOutline";
    this.vfxGroup.add(this.group);

    this._buildRain();
    this._buildPetals();
    this._buildSnow();
    this._syncVisibility();
  }

  _createSoftDiscTexture(innerRgba, outerRgba, elongated = false) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    ctx.save();
    ctx.translate(32, 32);
    if (elongated) ctx.scale(1.25, 0.68);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.55, innerRgba);
    g.addColorStop(1.0, outerRgba);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  _buildRain() {
    this.rainCount = 420;
    this.rainPos = new Float32Array(this.rainCount * 6);
    this.rainSpeed = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i++) {
      this._resetRainDrop(i, true);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xd8e6ec,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);

    // 地面细雨水墨涟漪池（20 个极轻扩散环）
    const rippleGeo = new THREE.RingGeometry(0.16, 0.24, 18);
    rippleGeo.rotateX(-Math.PI / 2);
    this.ripples = [];
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(
        rippleGeo,
        new THREE.MeshBasicMaterial({
          color: 0xc8dfe2,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      m.position.set((Math.random() - 0.5) * 44, 0.06, (Math.random() - 0.5) * 44);
      m.visible = false;
      this.group.add(m);
      this.ripples.push({ mesh: m, life: Math.random() * 0.85, maxLife: 0.85 });
    }
  }

  _resetRainDrop(i, randomY = false) {
    const x = (Math.random() - 0.5) * 64;
    const y = randomY ? Math.random() * 22 : 18 + Math.random() * 7;
    const z = (Math.random() - 0.5) * 64;
    const len = 0.72 + Math.random() * 0.45;
    const idx = i * 6;
    this.rainPos[idx] = x;
    this.rainPos[idx + 1] = y;
    this.rainPos[idx + 2] = z;
    this.rainPos[idx + 3] = x - 0.14;
    this.rainPos[idx + 4] = y - len;
    this.rainPos[idx + 5] = z + 0.08;
    this.rainSpeed[i] = 24 + Math.random() * 9;
  }

  _buildPetals() {
    this.petalCount = 240;
    this.petalPos = new Float32Array(this.petalCount * 3);
    this.petalPhase = new Float32Array(this.petalCount);
    for (let i = 0; i < this.petalCount; i++) {
      this.petalPos[i * 3] = (Math.random() - 0.5) * 64;
      this.petalPos[i * 3 + 1] = 0.5 + Math.random() * 18;
      this.petalPos[i * 3 + 2] = (Math.random() - 0.5) * 64;
      this.petalPhase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.petalPos, 3));
    const mat = new THREE.PointsMaterial({
      map: this._createSoftDiscTexture("rgba(246, 178, 178, 0.95)", "rgba(232, 130, 140, 0.0)", true),
      color: 0xffd2d6,
      size: 0.30,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    this.petalPoints = new THREE.Points(geo, mat);
    this.petalPoints.frustumCulled = false;
    this.group.add(this.petalPoints);
  }

  _buildSnow() {
    this.snowCount = 340;
    this.snowPos = new Float32Array(this.snowCount * 3);
    this.snowPhase = new Float32Array(this.snowCount);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPos[i * 3] = (Math.random() - 0.5) * 66;
      this.snowPos[i * 3 + 1] = 0.5 + Math.random() * 20;
      this.snowPos[i * 3 + 2] = (Math.random() - 0.5) * 66;
      this.snowPhase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    const mat = new THREE.PointsMaterial({
      map: this._createSoftDiscTexture("rgba(248, 252, 255, 0.96)", "rgba(220, 236, 248, 0.0)", false),
      color: 0xf4f8fc,
      size: 0.24,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);
  }

  /** 根据地图与玩家设定解析当前天时，并同步地面雨后水墨微光反射 */
  applyWeather(setting, mapId = "arena", arenaRoot = null) {
    this.setting = setting || "auto";
    if (this.setting === "auto") {
      const pools = {
        arena: ["petals", "rain", "clear"],
        foundry: ["clear", "petals"],
        skyport: ["snow", "rain", "clear"],
      };
      const choices = pools[mapId] || ["clear", "rain", "petals"];
      this.activeWeather = choices[Math.floor(Math.random() * choices.length)];
    } else if (WEATHER_LABELS[this.setting]) {
      this.activeWeather = this.setting;
    } else {
      this.activeWeather = "clear";
    }
    this._syncVisibility();
    this.applyWetGroundReflection(arenaRoot);
    return this.activeWeather;
  }

  /** 雨天自动降低静景青砖地面粗糙度、提升环境山水倒影强度；晴天原样复原 */
  applyWetGroundReflection(arenaRoot) {
    if (this._wetRoot && this._wetRoot !== arenaRoot) {
      this._restoreRootMaterials(this._wetRoot);
    }
    this._wetRoot = arenaRoot;
    if (!arenaRoot) return;

    const isRain = this.activeWeather === "rain";
    arenaRoot.traverse((child) => {
      if (!child.isMesh || !child.material || !child.material.isMeshStandardMaterial) return;
      const mat = child.material;
      if (!this._origMatCache.has(mat)) {
        this._origMatCache.set(mat, {
          roughness: mat.roughness,
          metalness: mat.metalness,
          envMapIntensity: mat.envMapIntensity ?? 1.0,
        });
      }
      const orig = this._origMatCache.get(mat);
      if (isRain && orig.roughness > 0.35 && orig.metalness < 0.35) {
        // 细雨润石：表面水膜倒映山水天光
        mat.roughness = Math.min(orig.roughness, 0.16);
        mat.metalness = Math.max(orig.metalness, 0.12);
        mat.envMapIntensity = Math.max(orig.envMapIntensity, 1.85);
        mat.needsUpdate = true;
      } else {
        mat.roughness = orig.roughness;
        mat.metalness = orig.metalness;
        mat.envMapIntensity = orig.envMapIntensity;
      }
    });
  }

  _restoreRootMaterials(root) {
    root.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const orig = this._origMatCache.get(child.material);
      if (orig) {
        child.material.roughness = orig.roughness;
        child.material.metalness = orig.metalness;
        child.material.envMapIntensity = orig.envMapIntensity;
      }
    });
  }

  _syncVisibility() {
    const w = this.activeWeather;
    this.rainLines.visible = w === "rain";
    for (const r of this.ripples) r.mesh.visible = w === "rain";
    this.petalPoints.visible = w === "petals";
    this.snowPoints.visible = w === "snow";
  }

  getLabel() {
    return WEATHER_LABELS[this.activeWeather] || "晴岚晓雾";
  }

  update(dt, anchorPos = null) {
    this._time += dt;
    const cx = anchorPos ? anchorPos.x : 0;
    const cz = anchorPos ? anchorPos.z : 0;

    if (this.activeWeather === "rain") {
      const pos = this.rainPos;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        const dy = this.rainSpeed[i] * dt;
        const dx = -2.2 * dt;
        pos[idx] += dx;
        pos[idx + 1] -= dy;
        pos[idx + 3] += dx;
        pos[idx + 4] -= dy;
        if (pos[idx + 4] < 0.05) {
          this._resetRainDrop(i, false);
          pos[idx] = cx + (Math.random() - 0.5) * 58;
          pos[idx + 2] = cz + (Math.random() - 0.5) * 58;
          pos[idx + 3] = pos[idx] - 0.14;
          pos[idx + 5] = pos[idx + 2] + 0.08;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;

      for (const r of this.ripples) {
        r.life -= dt;
        if (r.life <= 0) {
          r.life = r.maxLife * (0.7 + Math.random() * 0.5);
          r.mesh.position.set(cx + (Math.random() - 0.5) * 34, 0.06, cz + (Math.random() - 0.5) * 34);
          r.mesh.scale.setScalar(0.4);
          r.mesh.material.opacity = 0.44;
        } else {
          const p = 1 - r.life / r.maxLife;
          r.mesh.scale.setScalar(0.4 + p * 2.6);
          r.mesh.material.opacity = (1 - p) * 0.44;
        }
      }
    } else if (this.activeWeather === "petals") {
      const pos = this.petalPos;
      for (let i = 0; i < this.petalCount; i++) {
        const idx = i * 3;
        const ph = this.petalPhase[i] + this._time * 1.4;
        pos[idx] += (Math.sin(ph) * 1.4 + 0.65) * dt;
        pos[idx + 1] -= (1.15 + Math.cos(ph * 0.7) * 0.35) * dt;
        pos[idx + 2] += Math.cos(ph * 0.8) * 1.1 * dt;
        if (pos[idx + 1] < 0.15) {
          pos[idx] = cx + (Math.random() - 0.5) * 60;
          pos[idx + 1] = 15 + Math.random() * 6;
          pos[idx + 2] = cz + (Math.random() - 0.5) * 60;
        }
      }
      this.petalPoints.geometry.attributes.position.needsUpdate = true;
    } else if (this.activeWeather === "snow") {
      const pos = this.snowPos;
      for (let i = 0; i < this.snowCount; i++) {
        const idx = i * 3;
        const ph = this.snowPhase[i] + this._time * 1.1;
        pos[idx] += (Math.sin(ph) * 0.9 - 0.45) * dt;
        pos[idx + 1] -= 2.35 * dt;
        pos[idx + 2] += Math.cos(ph * 0.9) * 0.85 * dt;
        if (pos[idx + 1] < 0.15) {
          pos[idx] = cx + (Math.random() - 0.5) * 62;
          pos[idx + 1] = 17 + Math.random() * 6;
          pos[idx + 2] = cz + (Math.random() - 0.5) * 62;
        }
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
