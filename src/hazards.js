import * as THREE from "three";

/**
 * 战场互动机关：宋风朱砂青铜火药坛（CourtyardHazardSystem）
 * 每波自动在三境庭院开阔要冲布置 4 只火药坛：射击、刀斩、箭穿或爆炸波及均可引爆，
 * 释放 9.5m 朱砂墨焰连爆（240 范围重伤 + 连锁引爆邻近火药坛/赤蛊蛛鼎），零额外 DrawCall 压力！
 */
export class CourtyardHazardSystem {
  constructor(game) {
    this.game = game;
    this.jars = [];
    this._ray = new THREE.Ray();
    this._sphere = new THREE.Sphere();
    this._hitPt = new THREE.Vector3();
    this._buildJarPool();
  }

  /** 生成宣纸红印「火」字朱砂封条贴图，绕贴于宋风釉陶火药宝坛坛腹 */
  _createTalismanTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    // 官窑朱砂釉底 + 错金上下云雷腰带
    ctx.fillStyle = "#b51f18";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#dca83e";
    ctx.fillRect(0, 8, 256, 7);
    ctx.fillRect(0, 113, 256, 7);
    ctx.fillStyle = "#7a1410";
    ctx.fillRect(0, 18, 256, 3);
    ctx.fillRect(0, 107, 256, 3);

    // 坛身两侧正反双面宣纸菱形「火」字封条（任意角度一眼识破可引爆！）
    for (const cx of [64, 192]) {
      ctx.save();
      ctx.translate(cx, 64);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#f4ebd7";
      ctx.fillRect(-26, -26, 52, 52);
      ctx.strokeStyle = "#181d24";
      ctx.lineWidth = 3;
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();

      ctx.fillStyle = "#c42018";
      ctx.font = "900 34px STKaiti, KaiTi, Songti SC, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("火", cx, 66);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  _buildJarPool() {
    // 宋式釉陶梅瓶火药宝坛（LatheGeometry 优雅收腰曲线 + 须弥底座 + 双兽耳铜环 + 莲瓣封口 + 燃绳火花）
    const profile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.30, 0.12),
      new THREE.Vector2(0.42, 0.34),
      new THREE.Vector2(0.49, 0.58),
      new THREE.Vector2(0.44, 0.80),
      new THREE.Vector2(0.24, 0.96),
      new THREE.Vector2(0.29, 1.08),
      new THREE.Vector2(0.21, 1.12),
    ];
    const bodyGeo = new THREE.LatheGeometry(profile, 16);
    const footGeo = new THREE.CylinderGeometry(0.34, 0.38, 0.11, 8);
    const bandGeo = new THREE.TorusGeometry(0.485, 0.032, 8, 20);
    bandGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.TorusGeometry(0.26, 0.035, 8, 16);
    rimGeo.rotateX(Math.PI / 2);
    const handleGeo = new THREE.TorusGeometry(0.095, 0.022, 8, 14);
    const capGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.14, 10);
    const wickGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.18, 6);
    const fuseGeo = new THREE.OctahedronGeometry(0.105, 1);

    const jarTex = this._createTalismanTexture();
    const jarMat = new THREE.MeshStandardMaterial({ map: jarTex, roughness: 0.34, metalness: 0.14 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x264b46, roughness: 0.40, metalness: 0.72 });
    const giltMat = new THREE.MeshStandardMaterial({ color: 0xdca83e, roughness: 0.26, metalness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b261c, roughness: 0.65, metalness: 0.05 });
    const fuseMat = new THREE.MeshBasicMaterial({ color: 0xffa634 });

    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.name = `GunpowderJar_${i}`;

      const foot = new THREE.Mesh(footGeo, bronzeMat);
      foot.position.y = 0.055;
      foot.castShadow = true;
      g.add(foot);

      const body = new THREE.Mesh(bodyGeo, jarMat);
      body.position.y = 0.04;
      body.castShadow = true;
      g.add(body);

      const band = new THREE.Mesh(bandGeo, giltMat);
      band.position.y = 0.62;
      g.add(band);

      const rim = new THREE.Mesh(rimGeo, giltMat);
      rim.position.y = 1.11;
      g.add(rim);

      // 左右青铜鎏金兽耳铺首提环
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(handleGeo, giltMat);
        ear.position.set(sx * 0.46, 0.78, 0);
        ear.rotation.y = Math.PI / 2;
        g.add(ear);
      }

      const cap = new THREE.Mesh(capGeo, woodMat);
      cap.position.y = 1.16;
      g.add(cap);

      const wick = new THREE.Mesh(wickGeo, bronzeMat);
      wick.position.set(0.03, 1.27, 0);
      wick.rotation.z = -0.26;
      g.add(wick);

      const fuse = new THREE.Mesh(fuseGeo, fuseMat);
      fuse.position.set(0.06, 1.36, 0);
      g.add(fuse);

      g.visible = false;
      this.game.pipeline.worldScene.add(g);
      this.jars.push({
        id: i,
        mesh: g,
        fuse,
        pos: new THREE.Vector3(),
        alive: false,
        phase: i * 1.5,
      });
    }
  }

  /** 根据当前地图碰撞体自动挑选 4 处不阻挡建筑的庭院战略位刷新火药坛 */
  resetForWave(colliders) {
    const candidates = [
      [11.5, 0, 11.5],
      [-11.5, 0, 11.5],
      [11.5, 0, -11.5],
      [-11.5, 0, -11.5],
      [0, 0, 15.5],
      [0, 0, -15.5],
      [15.5, 0, 0],
      [-15.5, 0, 0],
    ];
    const boxes = colliders?.boxes || [];
    const chosen = [];
    for (const [cx, cy, cz] of candidates) {
      let blocked = false;
      for (const b of boxes) {
        if (b.tag === "perimeter" || b.max[1] < 0.25) continue;
        if (cx + 1.1 > b.min[0] && cx - 1.1 < b.max[0] && cz + 1.1 > b.min[2] && cz - 1.1 < b.max[2]) {
          blocked = true;
          break;
        }
      }
      if (!blocked) chosen.push([cx, cy, cz]);
      if (chosen.length >= this.jars.length) break;
    }

    for (let i = 0; i < this.jars.length; i++) {
      const jar = this.jars[i];
      const pt = chosen[i];
      if (pt) {
        jar.pos.set(pt[0], pt[1], pt[2]);
        jar.mesh.position.copy(jar.pos);
        jar.mesh.visible = true;
        jar.alive = true;
      } else {
        jar.mesh.visible = false;
        jar.alive = false;
      }
    }
  }

  hideAll() {
    for (const j of this.jars) {
      j.alive = false;
      j.mesh.visible = false;
    }
  }

  /** 高速解析射线检测是否击中任一存活的朱砂火药坛 */
  raycastJars(origin, dir, maxDist = 160) {
    const ray = this._ray.set(origin, dir);
    let best = null;
    let bestDist = maxDist;
    for (const j of this.jars) {
      if (!j.alive) continue;
      this._sphere.center.set(j.pos.x, j.pos.y + 0.65, j.pos.z);
      this._sphere.radius = 0.72;
      if (ray.intersectSphere(this._sphere, this._hitPt)) {
        const d = origin.distanceTo(this._hitPt);
        if (d > 0.1 && d < bestDist) {
          bestDist = d;
          best = { jar: j, distance: d, point: this._hitPt.clone() };
        }
      }
    }
    return best;
  }

  /** 检测某爆炸中心或近战挥砍是否波及存活火药坛并连锁引爆 */
  detonateInRadius(center, radius) {
    let triggered = 0;
    for (const j of this.jars) {
      if (!j.alive) continue;
      if (j.pos.distanceTo(center) <= radius + 0.7) {
        this.detonateJar(j);
        triggered++;
      }
    }
    return triggered;
  }

  /** 引爆指定朱砂火药坛：9.5m 朱砂墨焰巨爆 + 240 溅射重伤 + 连锁引爆邻近火药坛（支持联机全房同步） */
  detonateJar(jar, fromNetwork = false) {
    if (!jar || !jar.alive) return 0;
    jar.alive = false;
    jar.mesh.visible = false;

    const g = this.game;
    if (!fromNetwork) g.mp?.broadcastJarDetonate?.(jar.id);
    const blastCenter = jar.pos.clone().add(new THREE.Vector3(0, 0.75, 0));
    g.particles.spawnExplosion(blastCenter, 2.5, 0xd93220);
    g.particles.spawnInkDecal(jar.pos.clone(), new THREE.Vector3(0, 1, 0), 2.3, 6.5, 0x10141c);
    g.particles.spawnInkMist(blastCenter.clone().add(new THREE.Vector3(0, 0.6, 0)), 1.75, 1.4, 0x3b1a14, 0.62);
    g.sound.playExplosion(true, g.sound.computePan(blastCenter, g.player.pos, g.player.yaw));
    g.player.addShake(0.15, 0.28);

    const jarCfg = { id: "jar", type: "hazard", critMultiplier: 1.5, staggerPower: 1.8 };
    let kills = 0;
    if (!fromNetwork && g.mp?.isPvp()) {
      for (const av of g.mp.avatars.avatars.values()) {
        if (!av.alive) continue;
        const d = av.pos.distanceTo(blastCenter);
        if (d <= 9.5) {
          const falloff = Math.max(0.35, 1.0 - d / 10.0);
          g.mp.reportPvpHit(av.peerId, Math.round(145 * falloff), false, "jar", av.pos.clone().add(new THREE.Vector3(0, 1.1, 0)));
        }
      }
    }
    if (!g.mp?.isCoopGuest()) {
      g.enemies.applySplashDamage(blastCenter, 9.5, 240, null, (res) => {
        if (res.killed) kills++;
        g.combat.processDamageResult(res, res.enemy.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), jarCfg);
      });
    }

    g.hud.pushFeed(
      kills > 0 ? `朱砂火药坛引爆 · 借火斩落 ${kills} 尊敌机！` : "朱砂火药坛引爆 · 烈焰席卷庭院！",
      "#e06824"
    );
    if (kills > 0) g.achievements?.recordJarKill?.(kills);

    // 连锁引爆 9.5m 内的其他火药坛
    this.detonateInRadius(blastCenter, 9.5);
    return kills;
  }

  getActivePositions() {
    return this.jars.filter((j) => j.alive).map((j) => j.pos);
  }

  update(dt) {
    for (const j of this.jars) {
      if (!j.alive) continue;
      j.phase += dt * 5.2;
      const pulse = 0.85 + Math.sin(j.phase) * 0.22;
      j.fuse.scale.setScalar(pulse);
    }
  }
}
