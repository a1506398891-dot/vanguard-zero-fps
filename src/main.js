import { shadePaving } from "./courtyard.js";
import { addJoinery } from "./pavilion.js";
import * as THREE from "three";
import { buildGate } from "./gate.js";
import { buildDragon } from "./dragon.js";
import { createThunderZoneMaterial } from "./thunder.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  MAPS,
  DIFFICULTIES,
  hasSavedSettings,
  loadSettings,
  saveRunProgress,
  loadRunProgress,
  clearRunProgress,
} from "./config.js";
import { RenderPipeline } from "./renderer.js";
import { SoundEngine } from "./audio.js";
import { ParticleSystem } from "./particles.js";
import { PlayerController } from "./player.js";
import { WeaponManager, WEAPON_ORDER } from "./weapons.js";
import { EnemyManager } from "./enemies.js";
import { HUDManager } from "./hud.js";
import { TutorialController } from "./tutorial.js";
import { ShopController } from "./shop.js";
import { MenuUIController } from "./ui-menu.js";
import { CombatSystem } from "./combat.js";
import { GameLoop } from "./game-loop.js";
import { WeatherSystem } from "./weather.js";
import { GameModeController } from "./modes.js";
import { AchievementSystem } from "./achievements.js";
import { CourtyardHazardSystem } from "./hazards.js";
import { MultiplayerController } from "./multiplayer.js";
import { StyleRankSystem } from "./style-rank.js";
import { LocalHeroController } from "./hero-avatar.js";
import { TouchControlsController } from "./touch-controls.js";

const RESUMABLE_MODES = new Set(["endless", "censer"]);

/**
 * 墨影先锋 VANGUARD ZERO — 主引擎装配与资产调度入口
 * 业务逻辑已按职责拆分为：
 *   - ui-menu.js  : 卷首菜单、设置、改键、兵器谱与风云榜
 *   - shop.js     : 波间工坊淬炼商店与残卷自动存档
 *   - tutorial.js : 三阶段演武引导
 *   - combat.js   : 解析弹道、四兵器结算、书法斩字与受击反馈
 *   - game-loop.js: 实时帧循环与残墨慢动作调度
 */
class VanguardZeroGame {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    const hadSaved = hasSavedSettings();
    this.settings = loadSettings();
    this.pipeline = new RenderPipeline(this.canvas);
    // 首次冷启动根据 GPU 自动分档（低端核显/软件渲染默认素墨极速 + 0.5× 勾线缓冲）
    if (!hadSaved && this.pipeline.gpuInfo) {
      this.settings.renderPreset = this.pipeline.gpuInfo.recommendedPreset;
      this.settings.outlineScale = this.pipeline.gpuInfo.recommendedOutlineScale;
    }
    this.sound = new SoundEngine();
    this.particles = new ParticleSystem(this.pipeline.worldScene);
    this.hud = new HUDManager();
    this.loader = new GLTFLoader();
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath("./vendor/three/examples/jsm/libs/draco/gltf/");
    this.loader.setDRACOLoader(this.dracoLoader);

    this.mode = "loading"; // loading | menu | playing | paused | shop | armory | settings | leaderboard | gameover
    this._hadPointerLock = false;
    this.isResumedRun = false;
    this.bootLoadMs = 0;

    this.models = {};
    this.mapCache = new Map(); // mapId -> { mesh, colliders }
    this.mapLoadPromises = new Map(); // 单飞锁：防止快速切换地图并立即开战时重复下载与竞态卡顿
    this.activeMapId = this.settings.selectedMap || "arena";
    this.activeDifficultyId = this.settings.selectedDifficulty || "elite";
    this.activeModeId = this.settings.selectedMode || "endless";
    this.arenaRoot = null;
    this.colliders = null;

    this.player = null;
    this.weapons = null;
    this.enemies = null;
    this.armory = null;

    // 战局统计与淬炼等级
    this.stats = {
      score: 0,
      credits: 0,
      kills: 0,
      headshots: 0,
      dismembers: 0,
      shotsFired: 0,
      shotsHit: 0,
      streak: 0,
      lastKillTime: 0,
    };
    this.upgrades = { damage: 0, mag: 0, reload: 0, armor: 0, mobility: 0, resupply: 0 };
    this.blessings = {};

    // 拆分后的业务子控制器（含天气、新模式、互动火药坛与成就皮肤）
    this.weather = new WeatherSystem(this.particles.vfxGroup);
    this.hazards = new CourtyardHazardSystem(this);
    this.mp = new MultiplayerController(this);
    this.modes = new GameModeController(this);
    this.achievements = new AchievementSystem(this);
    this.styleRank = new StyleRankSystem(this);
    this.tutorial = new TutorialController(this);
    this.shop = new ShopController(this);
    this.ui = new MenuUIController(this);
    this.touchControls = new TouchControlsController(this);
    this.combat = new CombatSystem(this);
    this.loop = new GameLoop(this);

    this.ui.bindUI();
    this._boot();
  }

  async _boot() {
    const loadText = document.getElementById("loading-status");
    this.ui.refreshMenuCards();
    document.getElementById("loading-screen").classList.add("hidden");
    document.getElementById("menu-screen").classList.remove("hidden");
    const setProgress = (pct, msg) => {
      this.ui.lobby.setProgress(pct);
      if (loadText) loadText.textContent = msg;
    };

    try {
      const bootStart = performance.now();
      setProgress(8, "正在并行加载天空光照、首境地图与 17 件精雕资产...");
      const initMap = MAPS[this.activeMapId] || MAPS.arena;

      // 17 件核心国风兵器、神兽机关敌军、侠客本尊与国风补给 GLB
      const assetList = [
        ["rifle", "./assets/models/weapon_rifle.glb", "墨锋 · 青瓷机关连铳", true],
        ["railgun", "./assets/models/weapon_railgun.glb", "破云 · 错金雷火神臂炮", true],
        ["shotgun", "./assets/models/weapon_shotgun.glb", "碎玉 · 朱漆霹雳霰弹铳", false],
        ["rocket", "./assets/models/weapon_rocket.glb", "惊雷 · 火龙出水巨筒", false],
        ["modao", "./assets/models/weapon_modao.glb", "断墨 · 宋风长柄陌刀", false],
        ["crossbow", "./assets/models/weapon_crossbow.glb", "穿云 · 诸葛机关连弩", false],
        ["drone", "./assets/models/enemy_drone.glb", "墨家机关木鸢", true],
        ["mech", "./assets/models/enemy_mech.glb", "镇岳机关甲士", true],
        ["crawler", "./assets/models/enemy_crawler.glb", "青铜赤蛊蛛鼎", false],
        ["sniper", "./assets/models/enemy_sniper.glb", "青瓷灵鹤弩傀", false],
        ["boss", "./assets/models/enemy_boss.glb", "饕餮镇世巨像", true],
        ["xuanwu", "./assets/models/enemy_xuanwu.glb", "玄武镇海巨像", false],
        ["zhuque", "./assets/models/enemy_zhuque.glb", "朱雀焚天明王", false],
        ["medkit", "./assets/models/pickup_medkit.glb", "回春青瓷宝葫芦", true],
        ["ammo", "./assets/models/pickup_ammo.glb", "官仓青铜弹匣", true],
        ["player_hero", "./assets/models/player_hero.glb", "墨影御卫 · 宋风侠客本尊", false],
        ["player_arms_fp", "./assets/models/player_arms_fp.glb", "墨影侠客 · 第一人称双手护腕", false],
      ];

      // 6 路并发工作池加速加载全部 17 件 GLB + 同步并行拉取首图 HDRI 与地图资产
      const totalTasks = assetList.length + 2;
      let doneTasks = 0;
      const bump = (label) => {
        doneTasks++;
        setProgress(10 + Math.round((doneTasks / totalTasks) * 78), `并行装载 (${doneTasks}/${totalTasks})：${label}`);
      };

      const hdriPromise = this.pipeline.loadBlenderHDRI(initMap.skyUrl).then(() => bump("山水 360° HDRI"));
      const mapPreloadPromise = this._preloadMapEntry(initMap).then(() => bump(initMap.name));

      const queue = [...assetList];
      const concurrency = 6;
      const workers = Array.from({ length: concurrency }, async () => {
        while (queue.length > 0) {
          const [key, url, label, required] = queue.shift();
          try {
            const gltf = await this.loader.loadAsync(url);
            this.models[key] = gltf.scene;
          } catch (err) {
            if (required) throw err;
            console.warn(`[ASSET] Optional asset ${url} fallback:`, err.message);
            this.models[key] = null;
          }
          bump(label);
        }
      });

      await Promise.all([hdriPromise, this.pipeline.landscape.loaded, mapPreloadPromise, ...workers]);
      // 可选资产失败回退补齐（确保并行完毕后核心引用已就绪）
      if (!this.models.shotgun) this.models.shotgun = this.models.rifle;
      if (!this.models.rocket) this.models.rocket = this.models.railgun;
      if (!this.models.xuanwu) this.models.xuanwu = this.models.boss;
      if (!this.models.zhuque) this.models.zhuque = this.models.boss;
      if (!this.models.crawler) this.models.crawler = this.models.drone;
      if (!this.models.sniper) this.models.sniper = this.models.mech;

      await this.loadAndActivateMap(this.activeMapId);

      setProgress(93, "正在预热全部 GPU 着色器、合批网格与对象池...");
      this._setupGameplay();
      this.ui.setupArmory();
      this.ui.applyAllSettings();
      this._prewarmShaders();
      this.bootLoadMs = Math.round(performance.now() - bootStart);

      setTimeout(() => {
        this.activeMapId = this.settings.selectedMap || "arena";
        document.getElementById("loading-screen").classList.add("hidden");
        this.ui.refreshMenuCards();
        this.setMode("menu");
        setProgress(100, "装载完成");
        if (this.activeMapId !== initMap.id) this.ui.lobby.changeMap(MAPS[this.activeMapId] || MAPS.arena);
        this.loop.requestBackgroundRender(true);
        this.mp?.checkUrlInvite();
      }, 180);

      this.loop.start();
    } catch (err) {
      console.error("Boot failed:", err);
      window.showBootError(`资源加载失败 · ${err.message}`);
    }
  }

  /** 单飞预载单张地图的网格与碰撞盒缓存（供启动并发预载与动态切图复用） */
  async _preloadMapEntry(cfg) {
    let entry = this.mapCache.get(cfg.id);
    if (entry) return { entry, newlyLoaded: false };
    if (cfg.id === "gate") {
      const loaded=buildGate();
      shadePaving(loaded.mesh,loaded.colliders,this.pipeline.inkPass.uniforms.uPainted);
      this.mapCache.set(cfg.id,loaded);
      return {entry:loaded,newlyLoaded:true};
    }
    let p = this.mapLoadPromises.get(cfg.id);
    if (!p) {
      p = Promise.all([fetch(cfg.collidersUrl), this.loader.loadAsync(cfg.modelUrl)]).then(async ([colResp, gltf]) => {
        const colliders = await colResp.json();
        const merged = this._mergeStaticGroupByMaterial(gltf.scene);
        addJoinery(merged, cfg.id);
        shadePaving(merged, colliders, this.pipeline.inkPass.uniforms.uPainted);
        const loaded = { mesh: merged, colliders };
        this.mapCache.set(cfg.id, loaded);
        return loaded;
      }).finally(() => this.mapLoadPromises.delete(cfg.id));
      this.mapLoadPromises.set(cfg.id, p);
    }
    entry = await p;
    return { entry, newlyLoaded: true };
  }

  /** 动态加载并切换 3 张宋风 Blender 地图（单飞防竞态缓存 + 首次切换即预编译着色器，首帧稳锁 240 FPS） */
  async loadAndActivateMap(mapId) {
    const cfg = MAPS[mapId] || MAPS.arena;
    this.activeMapId = cfg.id;

    const { entry, newlyLoaded } = await this._preloadMapEntry(cfg);

    // 若加载期间用户又切去了其他地图，避免旧请求反向覆盖
    if (this.activeMapId !== cfg.id) return;

    if (this.arenaRoot && this.arenaRoot !== entry.mesh) {
      this.pipeline.worldScene.remove(this.arenaRoot);
    }
    this.arenaRoot = entry.mesh;
    this.colliders = entry.colliders;
    if (!this.arenaRoot.parent) {
      this.pipeline.worldScene.add(this.arenaRoot);
    }

    const theme = { ...(cfg.fallbackTheme || {}), ...(this.colliders.theme || {}) };
    this.pipeline.applyMapTheme(theme, cfg.id);
    const dustCol = theme.dust_color || (theme.night_mode > 0.3 ? "#cad8e8" : "#28323e");
    this.particles.setDustColor(dustCol);

    const skyUrl = this.colliders.sky ? `./assets/env/${this.colliders.sky}` : cfg.skyUrl;
    await this.pipeline.loadBlenderHDRI(skyUrl);
    if (this.activeMapId !== cfg.id) return;
    if (this.armory) this.armory.setEnvironment(this.pipeline.envTexture);

    // 同步当前山水境天时氛围与细雨地面倒影
    this.weather.applyWeather(this.settings.selectedWeather, cfg.id, this.arenaRoot);

    if (newlyLoaded) {
      this.pipeline.renderer.compile(this.pipeline.worldScene, this.pipeline.camera);
    }

    if (this.player) this.player.setColliders(this.colliders);
    if (this.enemies) this.enemies.setColliders(this.colliders);
    // 切换地图后立即按需刷新一帧背景，确保静默节能模式下菜单画面即时切换
    this.loop?.requestBackgroundRender?.(this.mode === "menu");
  }

  /** 按材质合批静态地图网格，大幅降低 DrawCall */
  _mergeStaticGroupByMaterial(root) {
    root.updateMatrixWorld(true);
    const buckets = new Map();
    root.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const mat = child.material;
      if (!mat || Array.isArray(mat)) return;

      if (mat.isMeshStandardMaterial) {
        // 压低石材/木构/瓦檐的塑料泛白环境反光与太阳刺眼光斑，仅保留青铜/鎏金的古金属微光
        mat.envMapIntensity = mat.metalness > 0.35 ? 1.15 : 0.48;
        if (mat.metalness < 0.35) {
          if ("clearcoat" in mat) mat.clearcoat = 0;
          mat.roughness = Math.max(mat.roughness ?? 0.6, 0.62);
        }
        if (mat.emissiveIntensity > 1.85) {
          mat.emissiveIntensity = child.name.includes("ReactorCore") ? 1.60 : 1.75;
        }
      }

      let geo = child.geometry.clone();
      geo.applyMatrix4(child.matrixWorld);
      if (geo.index) geo = geo.toNonIndexed();
      for (const attr of Object.keys(geo.attributes)) {
        if (attr !== "position" && attr !== "normal" && attr !== "uv") {
          geo.deleteAttribute(attr);
        }
      }
      if (!geo.attributes.uv) {
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      }
      const key = mat.uuid + (child.name.includes("ReactorCore") ? "_core" : "") + (child.name.endsWith("Floor") ? "_floor" : "");
      if (!buckets.has(key)) buckets.set(key, { mat, geos: [], isGlow: mat.emissiveIntensity > 1.2, isFloor: child.name.endsWith("Floor") });
      buckets.get(key).geos.push(geo);
    });

    const mergedGroup = new THREE.Group();
    for (const { mat, geos, isGlow, isFloor } of buckets.values()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = !isGlow && !isFloor;
      mesh.receiveShadow = !isGlow;
      mergedGroup.add(mesh);
    }
    return mergedGroup;
  }

  /** 在保留关节层级（Torso/ArmL/Weakpoint/OpticGlass 等）的前提下合批同层级静态部件 */
  _mergeArticulatedModel(srcRoot) {
    const root = srcRoot.clone(true);
    // These GLBs are batched by joint at export. Keep indices and baked vertex shading.
    if (root.children[0]?.userData.forged) return root;
    root.updateMatrixWorld(true);
    const KEEP_SEPARATE = new Set(["OpticGlass", "HoloReticleRing", "HoloReticleDot", "OpticSideGlow", "Visor", "HeroTunicTorso", "HeroScarfCape"]);

    const mergeChildrenOf = (parent) => {
      const directMeshes = [];
      const childGroups = [];
      for (const ch of parent.children) {
        if (
          ch.isMesh &&
          ch.children.length === 0 &&
          ch.geometry &&
          ch.material &&
          !Array.isArray(ch.material) &&
          !KEEP_SEPARATE.has(ch.name)
        ) {
          directMeshes.push(ch);
        } else {
          childGroups.push(ch);
        }
      }
      if (directMeshes.length > 1) {
        const buckets = new Map();
        for (const m of directMeshes) {
          let geo = m.geometry.clone();
          m.updateMatrix();
          geo.applyMatrix4(m.matrix);
          if (geo.index) geo = geo.toNonIndexed();
          for (const attr of Object.keys(geo.attributes)) {
            if (attr !== "position" && attr !== "normal" && attr !== "uv") {
              geo.deleteAttribute(attr);
            }
          }
          if (!geo.attributes.uv) {
            geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
          }
          const key = m.material.uuid;
          if (!buckets.has(key)) buckets.set(key, { mat: m.material, geos: [] });
          buckets.get(key).geos.push(geo);
          parent.remove(m);
        }
        for (const { mat, geos } of buckets.values()) {
          const merged = mergeGeometries(geos, false);
          geos.forEach((g) => g.dispose());
          if (!merged) continue;
          parent.add(new THREE.Mesh(merged, mat));
        }
      }
      for (const g of childGroups) mergeChildrenOf(g);
    };

    mergeChildrenOf(root);
    return root;
  }

  /** 预编译全部模型、武器与粒子池着色器，消除首帧射击/刷怪卡顿 */
  _prewarmShaders() {
    const tempNodes = [];
    for (const key of ["drone", "mech", "crawler", "sniper", "boss", "xuanwu", "zhuque", "qinglong", "player_hero"]) {
      const tpl = this.enemies?.templates?.[key] || this.models[key];
      if (tpl) {
        const c = tpl.clone(true);
        c.traverse((m) => {
          if (m.isMesh) {
            m.castShadow = key === "mech" || key === "sniper" || key === "boss" || key === "xuanwu" || key === "zhuque";
            m.receiveShadow = false;
          }
        });
        c.position.set(0, 1.5, 16);
        this.pipeline.worldScene.add(c);
        tempNodes.push(c);
      }
    }
    const poolSamples = [
      this.particles.beamPool[0],
      this.particles.boltPool[0],
      this.particles.ringPool[0],
      this.particles.flashPool[0],
      this.particles.decalPool[0],
      this.particles.mistPool[0],
      this.particles.sparkPool[0],
      this.particles.debrisPool[0],
      this.particles.debrisPool[1],
      this.particles.laserPool[0],
      this.particles.rocketPool[0],
      this.particles.slashPool[0],
      this.particles.arrowPool[0],
      this.particles.fireZonePool[0]?.grp,
      this.enemies.projPool[0],
      this.enemies.pickupPools.medkit[0],
      this.enemies.pickupPools.ammo[0],
    ].filter(Boolean);
    for (const m of poolSamples) {
      m.position.set(0, 1.5, 16);
      m.visible = true;
    }

    const prevVis = {};
    for (const id of WEAPON_ORDER) {
      if (this.weapons.models[id]) {
        prevVis[id] = this.weapons.models[id].wrapper.visible;
        this.weapons.models[id].wrapper.visible = true;
      }
    }
    this.weapons.muzzleGroup.visible = true;

    const thunderWarmGeo = new THREE.PlaneGeometry(1, 1);
    const thunderWarmMat = createThunderZoneMaterial();
    const thunderWarmMesh = new THREE.Mesh(thunderWarmGeo, thunderWarmMat);
    thunderWarmMesh.position.set(0, 1.5, 16);
    this.pipeline.worldScene.add(thunderWarmMesh);
    tempNodes.push(thunderWarmMesh);

    this.pipeline.renderer.compile(this.pipeline.worldScene, this.pipeline.camera);
    this.pipeline.renderer.compile(this.pipeline.weaponScene, this.pipeline.weaponCamera);
    this.pipeline.render(0.016, 0.016, 0.5, false, 0.5);

    for (const m of poolSamples) m.visible = false;
    for (const n of tempNodes) this.pipeline.worldScene.remove(n);
    thunderWarmGeo.dispose();
    thunderWarmMat.dispose();
    for (const id of WEAPON_ORDER) {
      if (this.weapons.models[id]) this.weapons.models[id].wrapper.visible = prevVis[id];
    }
    this.weapons.muzzleGroup.visible = false;
  }

  _setupGameplay() {
    this.player = new PlayerController(this.pipeline.camera, this.colliders, this.sound, this.settings.keys);
    this.weapons = new WeaponManager(this.pipeline.weaponCamera, this.pipeline.worldScene, this.sound, this.particles);
    for (const id of WEAPON_ORDER) {
      if (this.models[id]) this.weapons.attachWeaponModel(id, this._mergeArticulatedModel(this.models[id]));
    }
    if (this.models.player_arms_fp) {
      this.weapons.attachArmsModel(this._mergeArticulatedModel(this.models.player_arms_fp));
    }
    // 装配第三人称侠客。按 T 切换越肩视角。
    if (this.models.player_hero) {
      this.models.player_hero = this._mergeArticulatedModel(this.models.player_hero);
    }
    this.localHero = new LocalHeroController(this.pipeline.worldScene, this.models.player_hero, this.models);
    // 第三人称 5 射线近平面包络防穿墙裁剪 + 墙体内点兜底保护（贴墙/墙角/斜坡零穿模 + 零堆分配！）
    const clipSeg = new THREE.Vector3();
    const clipDir = new THREE.Vector3();
    const clipRayStart = new THREE.Vector3();
    const clipOut = new THREE.Vector3();
    this.player.cameraClipFn = (anchor, desired, camRight = null, camUp = null, pad = 0.26) => {
      clipSeg.subVectors(desired, anchor);
      const dist = clipSeg.length();
      if (dist < 0.04) return desired;
      clipDir.copy(clipSeg).divideScalar(dist);

      // 构造 5 条包络射线（中心 + 上/下/左/右偏移）避免相机近平面边缘扎进墙角
      const offsets = [[0, 0]];
      if (camRight && camUp && pad > 0.01) {
        offsets.push([pad, 0], [-pad, 0], [0, pad * 0.85], [0, -pad * 0.85]);
      }

      let safeDist = dist;
      for (const [ox, oy] of offsets) {
        clipRayStart.copy(anchor);
        if (ox !== 0) clipRayStart.addScaledVector(camRight, ox);
        if (oy !== 0) clipRayStart.addScaledVector(camUp, oy);
        const hit = this.combat.raycastWorldAnalytical(clipRayStart, clipDir, dist + 0.42);
        if (hit && hit.distance < dist + 0.36) {
          safeDist = Math.min(safeDist, Math.max(0.18, hit.distance - 0.34));
        }
      }

      clipOut.copy(anchor).addScaledVector(clipDir, Math.min(dist, safeDist));
      // 最终点兜底检验：绝不允许相机坐标落入任何建筑/围墙 AABB 内部
      const lim = (this.colliders?.arena_half || 36) - 0.42;
      clipOut.x = THREE.MathUtils.clamp(clipOut.x, -lim, lim);
      clipOut.z = THREE.MathUtils.clamp(clipOut.z, -lim, lim);
      for (const b of this.colliders?.boxes || []) {
        const m = 0.22;
        if (
          clipOut.x > b.min[0] - m && clipOut.x < b.max[0] + m &&
          clipOut.y > b.min[1] - m && clipOut.y < b.max[1] + m &&
          clipOut.z > b.min[2] - m && clipOut.z < b.max[2] + m
        ) {
          return clipOut.copy(anchor).addScaledVector(clipDir, Math.max(0.15, Math.min(safeDist, 0.28)));
        }
      }
      return clipOut;
    };

    // 注册非实心特效组跳过焦墨法线勾线预通道，确保墨雾/弹道/枪口火光丝滑无黑框
    this.pipeline.registerOutlineSkip(this.particles.vfxGroup);
    this.pipeline.registerOutlineSkip(this.weapons.muzzleGroup);

    this.models.qinglong = buildDragon();
    this.enemies = new EnemyManager(this.pipeline.worldScene, this.colliders, this.sound, this.particles, {
      qinglong: this.models.qinglong,
      drone: this._mergeArticulatedModel(this.models.drone),
      mech: this._mergeArticulatedModel(this.models.mech),
      crawler: this._mergeArticulatedModel(this.models.crawler),
      sniper: this._mergeArticulatedModel(this.models.sniper),
      boss: this._mergeArticulatedModel(this.models.boss),
      xuanwu: this._mergeArticulatedModel(this.models.xuanwu || this.models.boss),
      zhuque: this._mergeArticulatedModel(this.models.zhuque || this.models.boss),
      medkit: this._mergeArticulatedModel(this.models.medkit),
      ammo: this._mergeArticulatedModel(this.models.ammo),
    });
  }

  /** 将当前四象灵符叠加状态同步至玩家属性与兵器系统 */
  applyAllBlessings() {
    this.player?.setBlessings?.(this.blessings, this.upgrades);
    this.weapons?.setBlessings?.(this.blessings);
  }

  setMode(newMode) {
    this.ui.setMode(newMode);
  }

  saveCurrentRun(completedWave) {
    // 仅无尽演武与守护香炉写入跨波次残卷存档，靶场/限时/狙击/联机绝不覆盖既有进度！
    if (this.mp?.active || !RESUMABLE_MODES.has(this.activeModeId)) return;
    this.isResumedRun = true;
    saveRunProgress({
      mapId: this.activeMapId,
      difficultyId: this.activeDifficultyId,
      modeId: this.activeModeId,
      wave: completedWave,
      stats: { ...this.stats },
      upgrades: { ...this.upgrades },
      blessings: { ...this.blessings },
      weaponStates: JSON.parse(JSON.stringify(this.weapons.states)),
    });
  }

  /** 仅允许玩家主动点击「放弃残卷」或续战残卷终局时清理存档 */
  discardSavedRun() {
    clearRunProgress();
    this.isResumedRun = false;
    this.ui?.refreshMenuCards?.();
  }

  tryPointerLock() {
    // 移动端触控模式下跳过无效 Pointer Lock 请求，避免系统提示与误暂停
    if (this.touchControls?.enabled) return;
    try {
      const res = this.canvas.requestPointerLock?.();
      if (res && typeof res.catch === "function") res.catch(() => {});
    } catch (_) {}
  }

  async startNewMatch() {
    if (this.mp?.active) this.mp.leaveRoom(true);
    this.sound.init();
    // 开新局或进演武靶场练枪时不再预先清空旧残卷进度！待新可续战局真正通关第 1 波后再安全覆盖
    this.isResumedRun = false;
    await this.loadAndActivateMap(this.activeMapId);
    this.particles.reset();
    this.stats = {
      score: 0,
      credits: 0,
      kills: 0,
      headshots: 0,
      dismembers: 0,
      shotsFired: 0,
      shotsHit: 0,
      streak: 0,
      lastKillTime: 0,
    };
    this.upgrades = { damage: 0, mag: 0, reload: 0, armor: 0, mobility: 0, resupply: 0 };
    this.blessings = {};
    this.styleRank.reset();
    this.loop.resetMatchTimers();

    this.enemies.setDifficulty(DIFFICULTIES[this.activeDifficultyId] || DIFFICULTIES.elite);
    this.hud.clearBanner();
    this.player.reset(false);
    this.weapons.reset(false);
    this.applyAllBlessings();
    this.weapons.applySkin(this.settings.selectedSkin || "default");
    this.localHero?.applySkin(this.settings.selectedSkin || "default");
    this.enemies.reset(0);
    this.hazards?.resetForWave(this.colliders);
    this.modes.startMode(this.activeModeId);
    this.weather.applyWeather(this.settings.selectedWeather, this.activeMapId, this.arenaRoot);
    this.achievements.recordMapVisit(this.activeMapId);
    this.tutorial.resetForMatch();

    this._hadPointerLock = false;
    this.setMode("playing");
    this.tryPointerLock();
  }

  async continueSavedMatch() {
    if (this.mp?.active) this.mp.leaveRoom(true);
    const saved = loadRunProgress();
    if (!saved) return this.startNewMatch();
    this.sound.init();
    this.isResumedRun = true;
    this.activeMapId = saved.mapId || "arena";
    this.activeDifficultyId = saved.difficultyId || "elite";
    this.activeModeId = saved.modeId || "endless";
    await this.loadAndActivateMap(this.activeMapId);
    this.particles.reset();

    this.stats = { ...this.stats, ...(saved.stats || {}) };
    this.upgrades = { ...this.upgrades, ...(saved.upgrades || {}) };
    this.blessings = { ...(saved.blessings || {}) };
    this.styleRank.reset();
    this.loop.resetMatchTimers();

    this.enemies.setDifficulty(DIFFICULTIES[this.activeDifficultyId] || DIFFICULTIES.elite);
    this.player.applyUpgrades(this.upgrades);
    this.player.reset(true);
    this.weapons.applyUpgrades(this.upgrades);
    this.weapons.reset(true);
    this.applyAllBlessings();
    this.weapons.applySkin(this.settings.selectedSkin || "default");
    this.localHero?.applySkin(this.settings.selectedSkin || "default");
    if (saved.weaponStates) {
      for (const id of WEAPON_ORDER) {
        if (saved.weaponStates[id]) this.weapons.states[id] = { ...saved.weaponStates[id] };
      }
    }
    this.enemies.reset(saved.wave || 0);
    this.hazards?.resetForWave(this.colliders);
    this.modes.startMode(this.activeModeId);
    this._hadPointerLock = false;
    this.setMode("playing");
    this.tryPointerLock();
    this.enemies.startNextWave((wave, isBoss, count) => {
      const cyc = Math.floor(wave / 3) % 3;
      const bossLabel = cyc === 0 ? "朱雀焚天明王降临" : cyc === 2 ? "玄武镇海巨像降临" : "饕餮镇世巨像降临";
      this.hud.showBanner(
        isBoss ? `续写残卷：第 ${wave} 波 · ${bossLabel}` : `续写残卷：第 ${wave} 波`,
        `侦得 ${count} 尊敌方机关神兽踏入阵中`,
        isBoss
      );
    });
  }

  resumePlay() {
    this.sound.init();
    this.setMode("playing");
    this.tryPointerLock();
  }

  /** 导入 JSON 存档后热重载全部设置、成就、皮肤与主菜单状态 */
  async reloadAfterSaveImport() {
    this.settings = loadSettings();
    this.activeMapId = this.settings.selectedMap || "arena";
    this.activeDifficultyId = this.settings.selectedDifficulty || "elite";
    this.activeModeId = this.settings.selectedMode || "endless";
    if (this.achievements) {
      this.achievements.profile = this.achievements._load();
    }
    await this.loadAndActivateMap(this.activeMapId);
    this.ui.applyAllSettings();
    this.ui.refreshMenuCards();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  try {
    window.__vanguardGame = new VanguardZeroGame();
  } catch (err) {
    console.error(err);
    window.showBootError("无法启动 3D 画面，请启用浏览器硬件加速并确认支持 WebGL 2。");
  }
});
