import * as THREE from "three";

const SKIN_TEX_CACHE = {};

/** 生成 256×256 程序化国风丹青涂装纹理（青花瓷缠枝 / 错金银云雷 / 朱漆描金龙鳞） */
function getSkinTexture(skinId) {
  if (SKIN_TEX_CACHE[skinId]) return SKIN_TEX_CACHE[skinId];

  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  if (skinId === "blue_white") {
    // 景德镇青花瓷：莹白釉底 + 钴蓝缠枝宝相花与回纹边饰
    ctx.fillStyle = "#f1f4f9";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#1d4b9a";
    ctx.lineWidth = 4;
    for (let y = 24; y < size; y += 64) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const yy = y + Math.sin((x / size) * Math.PI * 4) * 12;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      for (let x = 32; x < size; x += 64) {
        ctx.fillStyle = "#2659b2";
        ctx.beginPath();
        ctx.arc(x, y + 18, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#153a7a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y + 18, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "#1b448e";
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, size - 12, size - 12);
  } else if (skinId === "gold_inlay") {
    // 错金银玄铁：深邃陨铁黑底 + 错金几何回纹与错银星线
    ctx.fillStyle = "#191e28";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#e2b646";
    ctx.lineWidth = 3;
    for (let y = 16; y < size; y += 48) {
      for (let x = 16; x < size; x += 48) {
        ctx.strokeRect(x, y, 28, 28);
        ctx.strokeRect(x + 7, y + 7, 14, 14);
      }
    }
    ctx.strokeStyle = "#cfd9e6";
    ctx.lineWidth = 1.5;
    for (let y = 40; y < size; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else if (skinId === "vermilion_gold") {
    // 朱漆描金御器：正红宫廷大漆 + 描金云纹鱼鳞与翡翠点睛
    ctx.fillStyle = "#a81b16";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#ecc052";
    ctx.lineWidth = 3;
    for (let row = 0; row < 8; row++) {
      const y = row * 34;
      const off = (row % 2) * 24;
      for (let x = -24; x < size + 24; x += 48) {
        ctx.beginPath();
        ctx.arc(x + off, y, 22, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#269a64";
    for (let y = 32; y < size; y += 64) {
      for (let x = 32; x < size; x += 64) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (skinId === "ink_god") {
    // 墨神 · 泼金青绿：深玄松烟墨底 + 千里江山青绿山水晕染 + 泥金狂草金线
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#101620");
    grad.addColorStop(0.5, "#143d48");
    grad.addColorStop(1, "#0d1c22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 5; row++) {
      const baseY = 44 + row * 48;
      ctx.fillStyle = row % 2 === 0 ? "rgba(32, 162, 140, 0.45)" : "rgba(24, 108, 128, 0.40)";
      ctx.beginPath();
      ctx.moveTo(0, baseY + 32);
      for (let x = 0; x <= size; x += 16) {
        const y = baseY - Math.abs(Math.sin((x / size) * Math.PI * 2 + row * 1.1)) * 28;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(size, baseY + 36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f0c850";
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    // 洒金星点
    ctx.fillStyle = "#f7dc7a";
    for (let i = 0; i < 42; i++) {
      const gx = (i * 67 + 19) % size;
      const gy = (i * 97 + 13) % size;
      ctx.fillRect(gx, gy, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  SKIN_TEX_CACHE[skinId] = tex;
  return tex;
}

const SKIP_MESH_NAMES = new Set(["OpticGlass", "HoloReticleRing", "HoloReticleDot", "OpticSideGlow"]);

/**
 * 将选定的国风武器丹青涂装无损应用到兵器 3D 节点树（自动备份原材质属性，切换回 default 完美复原）
 */
export function applySkinToWeaponObject(root, skinId = "default") {
  if (!root) return;
  const tex = skinId === "default" ? null : getSkinTexture(skinId);

  root.traverse((child) => {
    if (!child.isMesh || !child.material || SKIP_MESH_NAMES.has(child.name)) return;
    if (Array.isArray(child.material)) return;
    if (!child.material.isMeshStandardMaterial) return;

    // 首次应用时克隆独立材质并记录原器属性
    if (!child.userData._skinCloned) {
      child.material = child.material.clone();
      child.userData._skinCloned = true;
      child.userData._origSkin = {
        color: child.material.color.clone(),
        map: child.material.map,
        roughness: child.material.roughness,
        metalness: child.material.metalness,
        emissive: child.material.emissive.clone(),
        emissiveIntensity: child.material.emissiveIntensity,
      };
    }

    const orig = child.userData._origSkin;
    const mat = child.material;

    // 强自发光灵珠/准心光点保留原发光色
    if (orig.emissiveIntensity > 1.25) return;

    if (skinId === "default") {
      mat.color.copy(orig.color);
      mat.map = orig.map;
      mat.roughness = orig.roughness;
      mat.metalness = orig.metalness;
      mat.emissive.copy(orig.emissive);
      mat.emissiveIntensity = orig.emissiveIntensity;
      mat.needsUpdate = true;
      return;
    }

    mat.map = tex;
    if (skinId === "blue_white") {
      mat.color.setHex(0xffffff);
      mat.roughness = 0.16;
      mat.metalness = orig.metalness > 0.5 ? 0.65 : 0.12;
      mat.emissive.setHex(0x0b1c3a);
      mat.emissiveIntensity = 0.14;
    } else if (skinId === "gold_inlay") {
      mat.color.setHex(orig.metalness > 0.55 ? 0xffdf82 : 0xdce4ee);
      mat.roughness = 0.24;
      mat.metalness = 0.86;
      mat.emissive.setHex(0x3a280a);
      mat.emissiveIntensity = 0.18;
    } else if (skinId === "vermilion_gold") {
      mat.color.setHex(orig.metalness > 0.55 ? 0xffd268 : 0xf4ece0);
      mat.roughness = 0.20;
      mat.metalness = orig.metalness > 0.55 ? 0.82 : 0.26;
      mat.emissive.setHex(0x420b08);
      mat.emissiveIntensity = 0.20;
    } else if (skinId === "ink_god") {
      mat.color.setHex(orig.metalness > 0.55 ? 0xffe07a : 0xeaf6f4);
      mat.roughness = 0.18;
      mat.metalness = orig.metalness > 0.55 ? 0.88 : 0.34;
      mat.emissive.setHex(0x0c3438);
      mat.emissiveIntensity = 0.28;
    }
    mat.needsUpdate = true;
  });
}

const HERO_SKIP_NAMES = new Set(["Visor", "HeroMirrorCore", "OpticGlass", "HoloReticleRing", "HoloReticleDot", "OpticSideGlow"]);

/** 五套国风侠客与第一人称护腕定制换装方案（袍服色 / 丝绸披帛色 / 金属饰件色 / 护腕纹样） */
const HERO_SKIN_PALETTES = {
  blue_white: {
    tunic: 0xdfe8f6,
    scarf: 0x1c4da4,
    metal: 0xdce6f2,
    armor: 0xf4f7fc,
    emissive: 0x0b1c3a,
    emissiveInt: 0.12,
    roughMetal: 0.18,
    useTex: true,
  },
  gold_inlay: {
    tunic: 0x191f2a,
    scarf: 0x921b18,
    metal: 0xf4c852,
    armor: 0x262d38,
    emissive: 0x382608,
    emissiveInt: 0.16,
    roughMetal: 0.20,
    useTex: true,
  },
  vermilion_gold: {
    tunic: 0xa41c16,
    scarf: 0x1d7f5e,
    metal: 0xf0be44,
    armor: 0xc2281e,
    emissive: 0x420b08,
    emissiveInt: 0.18,
    roughMetal: 0.20,
    useTex: true,
  },
  ink_god: {
    tunic: 0x122a32,
    scarf: 0x1b9682,
    metal: 0xf8d86c,
    armor: 0xe6f4f0,
    emissive: 0x0b363a,
    emissiveInt: 0.24,
    roughMetal: 0.16,
    useTex: true,
  },
};

/**
 * 将五套国风丹青皮肤精细化应用到「墨影侠客全身模型 (player_hero.glb)」与「第一人称双手护腕 (player_arms_fp.glb)」
 * 自动区分袍服、披帛、金属鎏金饰件与官窑甲片/护腕，保留目镜发光色与原器无损复原能力！
 */
export function applySkinToHeroObject(root, skinId = "default") {
  if (!root) return;
  const pal = HERO_SKIN_PALETTES[skinId] || null;
  const tex = pal?.useTex ? getSkinTexture(skinId) : null;

  root.traverse((child) => {
    if (!child.isMesh || !child.material || HERO_SKIP_NAMES.has(child.name)) return;
    if (Array.isArray(child.material) || !child.material.isMeshStandardMaterial) return;

    if (!child.userData._heroSkinCloned) {
      child.material = child.material.clone();
      child.userData._heroSkinCloned = true;
      child.userData._origHeroSkin = {
        color: child.material.color.clone(),
        map: child.material.map,
        roughness: child.material.roughness,
        metalness: child.material.metalness,
        emissive: child.material.emissive.clone(),
        emissiveIntensity: child.material.emissiveIntensity,
        matName: child.material.name || "",
      };
    }

    const orig = child.userData._origHeroSkin;
    const mat = child.material;
    // 保留强自发光灵玉核心与游墨仙气
    if (orig.emissiveIntensity > 1.25) return;

    if (!pal || skinId === "default") {
      mat.color.copy(orig.color);
      mat.map = orig.map;
      mat.roughness = orig.roughness;
      mat.metalness = orig.metalness;
      mat.emissive.copy(orig.emissive);
      mat.emissiveIntensity = orig.emissiveIntensity;
      mat.needsUpdate = true;
      return;
    }

    const mName = orig.matName;
    const nName = child.name || "";
    const isScarf = nName.includes("Scarf") || nName.includes("SilkTail") || mName.includes("LacquerRed");
    const isMetal = orig.metalness > 0.58 || mName.includes("Gilt") || mName.includes("Bronze");
    const isPorcelainArmor = mName.includes("Porcelain") || nName.includes("Bracer") || nName.includes("ChestPlate");

    if (isScarf) {
      mat.map = orig.map;
      mat.color.setHex(pal.scarf);
      mat.roughness = 0.36;
      mat.metalness = 0.14;
      mat.emissive.setHex(pal.emissive);
      mat.emissiveIntensity = pal.emissiveInt * 0.9;
    } else if (isMetal) {
      mat.map = orig.map;
      mat.color.setHex(pal.metal);
      mat.roughness = pal.roughMetal;
      mat.metalness = 0.88;
      mat.emissive.setHex(pal.emissive);
      mat.emissiveIntensity = pal.emissiveInt * 0.8;
    } else if (isPorcelainArmor && tex) {
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.roughness = 0.20;
      mat.metalness = skinId === "gold_inlay" ? 0.62 : 0.18;
      mat.emissive.setHex(pal.emissive);
      mat.emissiveIntensity = pal.emissiveInt;
    } else if (mName.includes("Celadon") || nName.includes("Tunic") || nName.includes("Sleeve")) {
      mat.map = tex || orig.map;
      mat.color.setHex(pal.tunic);
      mat.roughness = 0.42;
      mat.metalness = 0.16;
      mat.emissive.setHex(pal.emissive);
      mat.emissiveIntensity = pal.emissiveInt * 0.7;
    } else {
      // 斗笠竹编 / 乌木玄甲 / 绑腿保持高级协调质感，微润色彩呼应主题
      mat.map = orig.map;
      mat.color.copy(orig.color).lerp(new THREE.Color(pal.armor), 0.32);
      mat.roughness = Math.min(0.62, orig.roughness);
      mat.metalness = orig.metalness;
      mat.emissive.setHex(pal.emissive);
      mat.emissiveIntensity = pal.emissiveInt * 0.5;
    }
    mat.needsUpdate = true;
  });
}
