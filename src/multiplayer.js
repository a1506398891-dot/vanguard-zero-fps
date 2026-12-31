import * as THREE from "three";
import { MAPS, DIFFICULTIES } from "./config.js";
import { RemoteAvatarManager } from "./net-avatars.js";

const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PEER_PREFIX = "vz-ink-";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
};

function randomRoomCode() {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

function randomPlayerName() {
  const titles = ["青衫", "墨客", "云鹤", "断水", "玄甲", "长风", "惊鸿", "听雨"];
  return `${titles[Math.floor(Math.random() * titles.length)]}${Math.floor(10 + Math.random() * 89)}`;
}

/**
 * 方案 A：零服务器纯前端 WebRTC P2P + 同源 BroadcastChannel 双通道联机引擎（MultiplayerController）
 * - 公网跨设备：通过本地托管 PeerJS + 公共 STUN 房号直连，无需自建服务器，直接运行于 GitHub Pages
 * - 同机多标签 / 离线实测：同步开启 BroadcastChannel 毫秒级直连，零外部抖动
 * - 支持双人/四人合作共斗（Co-op 共战波次与饕餮/玄武/朱雀三首领）与墨影演武对决（PvP 率先十斩大捷）
 */
export class MultiplayerController {
  constructor(game) {
    this.game = game;
    this.avatars = new RemoteAvatarManager(game);

    this.active = false;
    this.inMatch = false;
    this.isHost = false;
    this.roomCode = "";
    this.localId = `p_${Math.random().toString(36).slice(2, 9)}`;
    this.localName = localStorage.getItem("vz_mp_name") || randomPlayerName();

    this.netMode = "coop"; // "coop" | "pvp"
    this.mapId = "arena";
    this.difficultyId = "elite";
    this.pvpKillGoal = 10;

    // 房间全部侠客成员表（含自己）: id -> { id, name, isHost, kills, deaths, score, alive, hp, shd }
    this.roster = new Map();

    // 传输通道：PeerJS WebRTC 连接 + 同源 BroadcastChannel
    this.peer = null;
    this.peerReady = false;
    this.peerConns = new Map(); // remotePeerId -> DataConnection
    this.hostConn = null;
    this.bc = null;

    this._poseAccum = 0;
    this._enemySyncAccum = 0;
    this._coopNextWaveTimer = 0;
    this._pingAccum = 0;
    this.pingMs = null;
    this._calloutCooldown = 0;
    this._msgSeq = 0;
    this._seenMsgIds = new Set();
    this._seenMsgQueue = [];
    this.respawnTimer = 0;
    this.statusText = "未连接联机房间";
  }

  /** 返回合作模式下全部存活远程队友的坐标表，供房主 AI 仇恨与弹丸命中判定 */
  getCoopAllyTargets() {
    if (!this.isActive() || !this.isHost || this.netMode !== "coop") return [];
    const out = [];
    for (const av of this.avatars.avatars.values()) {
      if (av.alive) out.push({ id: av.peerId, pos: av.pos });
    }
    return out;
  }

  /** 房主将敌军命中队友的伤害包实时转发给对应房客 */
  forwardCoopEnemyDamage(targetId, dmg, srcPos) {
    if (!this.isActive() || !this.isHost || this.netMode !== "coop") return;
    this._broadcast({
      t: "coop_dmg",
      targetId,
      dmg,
      srcPos: srcPos ? [Number(srcPos.x.toFixed(2)), Number(srcPos.y.toFixed(2)), Number(srcPos.z.toFixed(2))] : null,
    });
  }

  /** 联机快捷宋风战吼信号（Z 集合 / X 集火首领 / C 留意火药坛 / V 称赞） */
  sendQuickCallout(idx) {
    if (!this.isActive() || this._calloutCooldown > 0) return false;
    const msgs = [
      "集合阵前，并肩破敌！",
      "集火首领弱点，一举破盾！",
      "留意庭院朱砂火药宝坛！",
      "同袍好身手，墨锋无双！",
    ];
    const text = msgs[idx] || msgs[0];
    this._calloutCooldown = 1.6;
    const p = this.game.player.pos;
    const posArr = [Number(p.x.toFixed(2)), Number(p.y.toFixed(2)), Number(p.z.toFixed(2))];
    this.game.sound.playPickup(true);
    this.game.hud.pushFeed(`【战吼】${this.localName}：${text}`, "#e2b24e");
    this._broadcast({ t: "callout", name: this.localName, text, pos: posArr });
    this.broadcastVfx("beacon", { fromPos: posArr });
    return true;
  }

  isActive() {
    return this.active && this.inMatch;
  }

  isCoopGuest() {
    return this.active && this.inMatch && !this.isHost && this.netMode === "coop";
  }

  isPvp() {
    return this.active && this.inMatch && this.netMode === "pvp";
  }

  setLocalName(name) {
    const clean = (name || "").trim().slice(0, 12) || randomPlayerName();
    this.localName = clean;
    try {
      localStorage.setItem("vz_mp_name", clean);
    } catch (_) {}
    if (this.roster.has(this.localId)) {
      this.roster.get(this.localId).name = clean;
    }
  }

  /** 启动时检测 URL 是否带有 ?room=XXXXXX 邀请码，有则自动呼出联机大厅并预填房号 */
  checkUrlInvite() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const code = (sp.get("room") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      if (code.length === 6) {
        const input = document.getElementById("mp-join-code");
        if (input) input.value = code;
        this.openLobby();
        this._setStatus(`已识别邀请房号 ${code}，点击「加入此房」即可入阵联机！`);
      }
    } catch (_) {}
  }

  openLobby() {
    const nameInput = document.getElementById("mp-player-name");
    if (nameInput && !nameInput.value) nameInput.value = this.localName;
    this.game.setMode("multiplayer");
    this.renderLobbyUI();
  }

  getInviteUrl() {
    const base = `${window.location.origin}${window.location.pathname}`;
    return this.roomCode ? `${base}?room=${this.roomCode}` : base;
  }

  /** 房主：创建 6 位房号联机大厅（WebRTC PeerJS + 同源 BroadcastChannel 双通道同时就绪） */
  createRoom(opts = {}) {
    this.leaveRoom(true);
    this.setLocalName(opts.playerName || document.getElementById("mp-player-name")?.value || this.localName);
    this.roomCode = (opts.roomCode || randomRoomCode()).toUpperCase();
    this.netMode = opts.netMode || document.getElementById("mp-mode-select")?.value || "coop";
    this.mapId = opts.mapId || document.getElementById("mp-map-select")?.value || this.game.activeMapId || "arena";
    this.difficultyId = opts.difficultyId || this.game.activeDifficultyId || "elite";
    this.pvpKillGoal = opts.pvpKillGoal || 10;

    this.active = true;
    this.inMatch = false;
    this.isHost = true;
    this.roster.clear();
    this.roster.set(this.localId, {
      id: this.localId,
      name: this.localName,
      isHost: true,
      kills: 0,
      deaths: 0,
      score: 0,
      alive: true,
      hp: 100,
      shd: 100,
    });

    this._openBroadcastChannel();
    this._openPeerHost();
    this._setStatus(`房间 ${this.roomCode} 已创建！分享房号或邀请链接，好友即可加入`);
    this.renderLobbyUI();
    return this.roomCode;
  }

  /** 房客：输入 6 位房号加入好友房间 */
  joinRoom(code, playerName = null) {
    const cleanCode = (code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    if (cleanCode.length < 4) {
      this._setStatus("请输入 6 位有效联机房号！");
      this.renderLobbyUI();
      return false;
    }
    this.leaveRoom(true);
    this.setLocalName(playerName || document.getElementById("mp-player-name")?.value || this.localName);
    this.roomCode = cleanCode;
    this.active = true;
    this.inMatch = false;
    this.isHost = false;
    this.roster.clear();
    this.roster.set(this.localId, {
      id: this.localId,
      name: this.localName,
      isHost: false,
      kills: 0,
      deaths: 0,
      score: 0,
      alive: true,
      hp: 100,
      shd: 100,
    });

    this._setStatus(`正在连接房间 ${this.roomCode}（WebRTC P2P / 本地直连）...`);
    this._openBroadcastChannel();
    // 同源多标签毫秒级握手
    this._sendBC({ t: "join_req", from: this.localId, name: this.localName });
    // 公网 WebRTC PeerJS 连接房主
    this._openPeerGuest();
    this.renderLobbyUI();
    return true;
  }

  /** 断开全部 P2P 与频道连接，回归单人模式 */
  leaveRoom(silent = false) {
    if (this.active && !silent) {
      this._broadcast({ t: "leave", from: this.localId });
    }
    this.active = false;
    this.inMatch = false;
    this.isHost = false;
    this.roomCode = "";
    this.respawnTimer = 0;
    this._coopNextWaveTimer = 0;
    this.roster.clear();
    this.avatars.clearAll();

    for (const c of this.peerConns.values()) {
      try { c.close(); } catch (_) {}
    }
    this.peerConns.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch (_) {}
      this.hostConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.peerReady = false;
    if (this.bc) {
      try { this.bc.close(); } catch (_) {}
      this.bc = null;
    }

    if (this.game.enemies) this.game.enemies.remoteSynced = false;
    document.getElementById("mp-scoreboard")?.classList.add("hidden");
    document.getElementById("mp-respawn-banner")?.classList.add("hidden");
    if (!silent) {
      this._setStatus("已退出联机房间");
      this.renderLobbyUI();
    }
  }

  _openBroadcastChannel() {
    if (typeof BroadcastChannel === "undefined" || !this.roomCode) return;
    try {
      this.bc = new BroadcastChannel(`vz-ink-bc-${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.from === this.localId) return;
        if (msg.to && msg.to !== this.localId) return;
        this._handleMessage(msg, null);
      };
    } catch (_) {}
  }

  _sendBC(msg) {
    if (!this.bc) return;
    try {
      this.bc.postMessage({ ...msg, from: this.localId });
    } catch (_) {}
  }

  _openPeerHost() {
    if (typeof window.Peer !== "function") return;
    try {
      this.peer = new window.Peer(`${PEER_PREFIX}${this.roomCode}`, { config: ICE_CONFIG });
      this.peer.on("open", () => {
        this.peerReady = true;
        this._setStatus(`房间 ${this.roomCode} 公网 P2P 已就绪！等待好友输入房号或点击邀请链接`);
        this.renderLobbyUI();
      });
      this.peer.on("connection", (conn) => {
        conn.on("open", () => {
          this.peerConns.set(conn.peer, conn);
        });
        conn.on("data", (data) => {
          if (data && typeof data === "object") this._handleMessage(data, conn);
        });
        conn.on("close", () => {
          const pid = conn._vzPlayerId;
          this.peerConns.delete(conn.peer);
          if (pid) this._handlePeerLeft(pid);
        });
      });
      this.peer.on("error", (err) => {
        // 即使公网信令暂不可达，同源 BroadcastChannel 仍无缝可用
        this._setStatus(`房间 ${this.roomCode} 已就绪（公网信令提示：${err.type || "offline"}，本地直连可用）`);
        this.renderLobbyUI();
      });
    } catch (_) {}
  }

  _openPeerGuest() {
    if (typeof window.Peer !== "function") return;
    try {
      this.peer = new window.Peer(undefined, { config: ICE_CONFIG });
      this.peer.on("open", () => {
        this.peerReady = true;
        const conn = this.peer.connect(`${PEER_PREFIX}${this.roomCode}`, { reliable: true });
        this.hostConn = conn;
        conn.on("open", () => {
          conn.send({ t: "join_req", from: this.localId, name: this.localName });
        });
        conn.on("data", (data) => {
          if (data && typeof data === "object") this._handleMessage(data, conn);
        });
        conn.on("close", () => {
          if (this.active && !this.isHost) {
            this._setStatus("与房主断开连接");
            this.renderLobbyUI();
          }
        });
      });
      this.peer.on("error", () => {
        // 若同源已连上则静默忽略公网错误
        if (this.roster.size <= 1) {
          this._setStatus(`公网信令暂未找到房间 ${this.roomCode}（请确认房主已开房）`);
          this.renderLobbyUI();
        }
      });
    } catch (_) {}
  }

  _stampMsg(msg) {
    if (msg.mid) return msg;
    this._msgSeq += 1;
    return { ...msg, from: msg.from || this.localId, mid: `${this.localId}_${this._msgSeq}` };
  }

  /** 向房间内所有其他玩家发送消息（同时经 WebRTC DataChannel 与同源 BroadcastChannel，带唯一 mid 去重） */
  _broadcast(msg, excludeId = null) {
    const payload = this._stampMsg(msg);
    this._sendBC(payload);
    if (this.isHost) {
      for (const conn of this.peerConns.values()) {
        if (excludeId && conn._vzPlayerId === excludeId) continue;
        if (conn.open) {
          try { conn.send(payload); } catch (_) {}
        }
      }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(payload); } catch (_) {}
    }
  }

  _sendToHost(msg) {
    const payload = this._stampMsg(msg);
    this._sendBC(payload);
    if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(payload); } catch (_) {}
    }
  }

  /** 房主修改房间模式或地图并实时广播同步 */
  updateHostConfig(netMode, mapId) {
    if (!this.isHost || !this.active) return;
    if (netMode) this.netMode = netMode;
    if (mapId && MAPS[mapId]) this.mapId = mapId;
    this._broadcastRoomState();
    this.renderLobbyUI();
  }

  _broadcastRoomState() {
    if (!this.isHost) return;
    this._broadcast({
      t: "room_state",
      roomCode: this.roomCode,
      netMode: this.netMode,
      mapId: this.mapId,
      difficultyId: this.difficultyId,
      pvpKillGoal: this.pvpKillGoal,
      inMatch: this.inMatch,
      roster: [...this.roster.values()],
    });
  }

  /** 房主号令开战：广播开战指令并双方同步入阵！ */
  async hostStartMatch() {
    if (!this.isHost || !this.active) return;
    for (const p of this.roster.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.score = 0;
      p.alive = true;
    }
    this._broadcast({
      t: "start_match",
      netMode: this.netMode,
      mapId: this.mapId,
      difficultyId: this.difficultyId,
      pvpKillGoal: this.pvpKillGoal,
      roster: [...this.roster.values()],
    });
    await this._enterMultiplayerMatch();
  }

  /** 房主与房客共同进入联机战局 */
  async _enterMultiplayerMatch() {
    const g = this.game;
    this.inMatch = false;
    this.respawnTimer = 0;
    this._coopNextWaveTimer = 0;
    this.avatars.clearAll();

    g.activeMapId = this.mapId;
    g.activeDifficultyId = this.difficultyId;
    g.activeModeId = this.netMode === "pvp" ? "pvp" : "endless";

    g.sound.init();
    await g.loadAndActivateMap(this.mapId);
    g.particles.reset();
    g.stats = {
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
    g.upgrades = { damage: 0, mag: 0, reload: 0, armor: 0, mobility: 0, resupply: 0 };
    g.blessings = {};
    g.loop.resetMatchTimers();
    g.hud.clearBanner();

    g.enemies.setDifficulty(DIFFICULTIES[this.difficultyId] || DIFFICULTIES.elite);
    g.modes?.deactivate?.();
    g.player.reset(false);
    g.weapons.reset(false);
    g.applyAllBlessings();
    g.weapons.applySkin(g.settings.selectedSkin || "default");
    g.enemies.reset(0);
    g.hazards?.resetForWave(g.colliders);
    g.tutorial.skip();

    // 根据加入顺序为每位侠客分配不同初始站位，避免重叠出生
    const ids = [...this.roster.keys()];
    const myIdx = Math.max(0, ids.indexOf(this.localId));
    this._placePlayerAtSlot(myIdx);

    if (this.netMode === "pvp") {
      g.enemies.remoteSynced = false;
      g.enemies.setModeRules({ type: "pvp" });
      g.hud.showBanner(
        `墨影演武对决 · 房号 ${this.roomCode}`,
        `率先斩获 ${this.pvpKillGoal} 击杀者大捷！六兵器与火药宝坛全开放`,
        false
      );
    } else {
      g.enemies.remoteSynced = !this.isHost;
      g.enemies.setModeRules({ type: "endless", coopPlayers: Math.max(1, this.roster.size) });
      g.hud.showBanner(
        `联机合作共斗 · 房号 ${this.roomCode}`,
        this.isHost ? `房主主阵 · 与 ${this.roster.size - 1} 位同袍并肩迎战机关神兽！` : "已随房主踏入阵中 · 并肩共斩机关神兽！",
        false
      );
    }

    g._hadPointerLock = false;
    this.inMatch = true;
    g.setMode("playing");
    g.tryPointerLock();
    this._renderScoreboardHUD();
  }

  _placePlayerAtSlot(slotIdx) {
    const g = this.game;
    const pts = g.colliders?.spawn_points || [[-8, 0, 22], [8, 0, -22], [20, 0, 8], [-20, 0, -8]];
    const sp = slotIdx === 0 && this.netMode === "coop"
      ? (g.colliders?.player_spawn || [-7.5, 0, 23.5])
      : pts[slotIdx % pts.length];
    g.player.pos.set(sp[0], sp[1] || 0, sp[2]);
    g.player.vel.set(0, 0, 0);
    // 朝向庭院中心并立即同步相机位姿
    g.player.yaw = Math.atan2(-sp[0], -sp[2]);
    g.player.pitch = 0;
    g.player._syncCamera?.(0);
  }

  _handlePeerLeft(peerId) {
    const rec = this.roster.get(peerId);
    this.roster.delete(peerId);
    this.avatars.removeAvatar(peerId);
    if (rec && this.inMatch) {
      this.game.hud.pushFeed(`同袍「${rec.name}」已离阵`, "#e2b24e");
    }
    if (this.isHost) this._broadcastRoomState();
    this.renderLobbyUI();
    this._renderScoreboardHUD();
  }

  _handleMessage(msg, conn) {
    if (msg.mid) {
      if (this._seenMsgIds.has(msg.mid)) return;
      this._seenMsgIds.add(msg.mid);
      this._seenMsgQueue.push(msg.mid);
      if (this._seenMsgQueue.length > 320) {
        const old = this._seenMsgQueue.shift();
        this._seenMsgIds.delete(old);
      }
    }
    const g = this.game;
    switch (msg.t) {
      case "join_req": {
        if (!this.isHost) return;
        if (this.roster.size >= 4 && !this.roster.has(msg.from)) return;
        if (conn) conn._vzPlayerId = msg.from;
        this.roster.set(msg.from, {
          id: msg.from,
          name: (msg.name || "侠客").slice(0, 12),
          isHost: false,
          kills: 0,
          deaths: 0,
          score: 0,
          alive: true,
          hp: 100,
          shd: 100,
        });
        this._setStatus(`侠客「${msg.name}」已加入房间 ${this.roomCode}（当前 ${this.roster.size}/4 人）`);
        this._broadcastRoomState();
        this.renderLobbyUI();
        if (this.inMatch) {
          // 中途加入自动拉入战局
          this._broadcast({
            t: "start_match",
            to: msg.from,
            netMode: this.netMode,
            mapId: this.mapId,
            difficultyId: this.difficultyId,
            pvpKillGoal: this.pvpKillGoal,
            roster: [...this.roster.values()],
          });
          this._renderScoreboardHUD();
        }
        break;
      }

      case "leave": {
        this._handlePeerLeft(msg.from);
        break;
      }

      case "room_state": {
        if (this.isHost) return;
        this.netMode = msg.netMode || this.netMode;
        this.mapId = msg.mapId || this.mapId;
        this.difficultyId = msg.difficultyId || this.difficultyId;
        this.pvpKillGoal = msg.pvpKillGoal || 10;
        if (Array.isArray(msg.roster)) {
          this.roster.clear();
          for (const p of msg.roster) this.roster.set(p.id, p);
        }
        this._setStatus(`已加入房间 ${this.roomCode}（${this.roster.size}/4 人），等待房主号令开战...`);
        this.renderLobbyUI();
        this._renderScoreboardHUD();
        break;
      }

      case "start_match": {
        if (this.isHost) return;
        this.netMode = msg.netMode || "coop";
        this.mapId = msg.mapId || "arena";
        this.difficultyId = msg.difficultyId || "elite";
        this.pvpKillGoal = msg.pvpKillGoal || 10;
        if (Array.isArray(msg.roster)) {
          this.roster.clear();
          for (const p of msg.roster) this.roster.set(p.id, p);
        }
        this._enterMultiplayerMatch();
        break;
      }

      case "pose": {
        if (!this.inMatch) return;
        const rec = this.roster.get(msg.from);
        if (rec) {
          rec.alive = msg.alive !== false;
          rec.hp = msg.hp ?? 100;
          rec.shd = msg.shd ?? 100;
        }
        this.avatars.updateFromNetwork(msg.from, msg, rec?.name || msg.name || "侠客", this.netMode === "pvp");
        // 房主中继其他成员姿态给全房（多于 2 人时确保全员可见）
        if (this.isHost && this.roster.size > 2) {
          this._broadcast(msg, msg.from);
        }
        break;
      }

      case "vfx": {
        if (!this.inMatch) return;
        this.avatars.playRemoteVfx(msg);
        if (this.isHost && this.roster.size > 2) this._broadcast(msg, msg.from);
        break;
      }

      case "enemies_snap": {
        if (!this.isCoopGuest()) return;
        g.enemies.syncFromHost(msg.list || [], msg.wave || 1);
        break;
      }

      case "hit_enemy": {
        // 房主权威结算房客对机关神兽造成的伤害
        if (!this.isHost || !this.inMatch || this.netMode !== "coop") return;
        const enemy = g.enemies.enemies.find((e) => e.id === msg.id && e.alive);
        if (!enemy) return;
        const pt = msg.pt ? new THREE.Vector3(...msg.pt) : enemy.group.position.clone().add(new THREE.Vector3(0, 1.2, 0));
        const res = g.enemies.damageEnemy(enemy, msg.dmg || 25, Boolean(msg.isCrit), msg.critMult || 2.0, pt, new THREE.Vector3(0, 1, 0), {
          staggerPower: msg.staggerPower || 0.5,
          hitLimb: msg.hitLimb || null,
        });
        if (res && res.killed) {
          const killer = this.roster.get(msg.from);
          if (killer) {
            killer.kills += 1;
            killer.score += res.score || 100;
          }
          this._broadcast({
            t: "coop_kill",
            killerId: msg.from,
            killerName: killer?.name || "同袍",
            enemyName: res.enemy.spec.name,
            isCrit: res.isCrit,
            score: res.score || 100,
            roster: [...this.roster.values()],
          });
          g.hud.pushFeed(`同袍「${killer?.name || "侠客"}」斩落 ${res.enemy.spec.name}！`, "#28a688");
          this._renderScoreboardHUD();
        }
        break;
      }

      case "coop_kill": {
        if (Array.isArray(msg.roster)) {
          for (const p of msg.roster) this.roster.set(p.id, p);
        }
        if (msg.killerId === this.localId) {
          g.stats.kills += 1;
          g.stats.score += msg.score || 100;
          g.player.addQi(msg.isCrit ? 22 : 16);
          g.hud.triggerHitmarker(msg.isCrit, true);
          g.hud.pushFeed(`斩落 ${msg.enemyName} +${msg.score}`, msg.isCrit ? "#c92820" : "#1d7f84");
        } else {
          g.hud.pushFeed(`同袍「${msg.killerName}」斩落 ${msg.enemyName}`, "#28a688");
        }
        this._renderScoreboardHUD();
        break;
      }

      case "jar_boom": {
        const jar = g.hazards?.jars?.[msg.jarId];
        if (jar && jar.alive) {
          g.hazards.detonateJar(jar, true);
        }
        if (this.isHost) this._broadcast(msg, msg.from);
        break;
      }

      case "wave_banner": {
        if (!this.isHost && this.inMatch) {
          g.hud.showBanner(msg.title, msg.sub, Boolean(msg.isBoss));
          g.sound.playWaveStart(Boolean(msg.isBoss));
          g.hazards?.resetForWave(g.colliders);
          if (msg.healAll) {
            g.player.refillFull();
            g.weapons.refillAllAmmo();
          }
        }
        break;
      }

      case "pvp_hit": {
        if (!this.inMatch || this.netMode !== "pvp") return;
        if (msg.targetId !== this.localId) {
          if (this.isHost) this._broadcast(msg, msg.from);
          return;
        }
        if (!g.player.alive) return;
        const effDmg = g.weapons?.isGuarding?.() ? Math.max(1, Math.round((msg.dmg || 20) * 0.55)) : (msg.dmg || 20);
        const { dead, shieldBroken, blocked } = g.player.takeDamage(effDmg);
        if (blocked) return;
        g.sound.playPlayerHurt(shieldBroken);
        if (shieldBroken) g.pipeline.triggerShieldBreakFlash();
        else g.pipeline.triggerDamageFlash(0.82);
        if (msg.srcPos) g.hud.triggerDamageIndicator(new THREE.Vector3(...msg.srcPos));
        if (dead) {
          this._onLocalPlayerEliminated(msg.from, msg.weaponId, msg.isCrit);
        }
        break;
      }

      case "pvp_kill": {
        if (!this.inMatch) return;
        if (this.isHost) {
          const killer = this.roster.get(msg.killerId);
          const victim = this.roster.get(msg.victimId);
          if (killer && msg.killerId !== msg.victimId) {
            killer.kills += 1;
            killer.score += msg.isCrit ? 150 : 100;
          }
          if (victim) victim.deaths += 1;
          const winner = killer && killer.kills >= this.pvpKillGoal ? killer : null;
          this._broadcast({
            t: "pvp_score",
            killerId: msg.killerId,
            killerName: killer?.name || "侠客",
            victimName: victim?.name || "侠客",
            isCrit: Boolean(msg.isCrit),
            winnerId: winner?.id || null,
            winnerName: winner?.name || null,
            roster: [...this.roster.values()],
          });
          this._applyPvpScoreUpdate(msg.killerId, killer?.name, victim?.name, msg.isCrit, winner?.id, winner?.name);
        }
        break;
      }

      case "pvp_score": {
        if (Array.isArray(msg.roster)) {
          for (const p of msg.roster) this.roster.set(p.id, p);
        }
        this._applyPvpScoreUpdate(msg.killerId, msg.killerName, msg.victimName, msg.isCrit, msg.winnerId, msg.winnerName);
        break;
      }

      case "coop_dmg": {
        if (!this.isCoopGuest() || msg.targetId !== this.localId) return;
        const src = msg.srcPos ? new THREE.Vector3(...msg.srcPos) : null;
        g.combat.onPlayerHit(msg.dmg || 14, src);
        break;
      }

      case "callout": {
        if (!this.inMatch) return;
        g.sound.playPickup(true);
        g.hud.pushFeed(`【战吼】${msg.name || "同袍"}：${msg.text || "集合！"}`, "#e2b24e");
        if (msg.pos) this.avatars.playRemoteVfx({ kind: "beacon", fromPos: msg.pos });
        if (this.isHost && this.roster.size > 2) this._broadcast(msg, msg.from);
        break;
      }

      case "ping": {
        if (this.isHost) {
          this._broadcast({ t: "pong", to: msg.from, ts: msg.ts });
        }
        break;
      }

      case "pong": {
        if (msg.to === this.localId && typeof msg.ts === "number") {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
          this._renderScoreboardHUD();
        }
        break;
      }
    }
  }

  _applyPvpScoreUpdate(killerId, killerName, victimName, isCrit, winnerId, winnerName) {
    const g = this.game;
    if (killerId === this.localId) {
      g.stats.kills += 1;
      g.stats.score += isCrit ? 150 : 100;
      g.player.addQi(30);
      g.hud.triggerHitmarker(Boolean(isCrit), true);
    }
    g.hud.pushFeed(
      `【演武】${killerName || "侠客"} ${isCrit ? "破心斩落" : "击败"} ${victimName || "对手"}！`,
      killerId === this.localId ? "#c92820" : "#e2b24e"
    );
    this._renderScoreboardHUD();
    if (winnerId) {
      const won = winnerId === this.localId;
      const acc = g.stats.shotsFired > 0 ? Math.round((g.stats.shotsHit / g.stats.shotsFired) * 100) : 0;
      this.inMatch = false;
      g.combat.finishAndRecordMatch(acc, {
        victory: won,
        subtitle: won ? `墨影演武大捷 · 率先达成 ${this.pvpKillGoal} 斩！` : `侠客「${winnerName}」率先达成 ${this.pvpKillGoal} 斩夺魁`,
      });
    }
  }

  /** 本地玩家阵亡时的联机复生处理（PvP 2.8s 复生；Co-op 5.0s 调息复生，全员阵亡才终局） */
  onLocalPlayerDead() {
    if (!this.isActive()) return false;
    if (this.netMode === "pvp") {
      this._onLocalPlayerEliminated(null, "hazard", false);
      return true;
    }
    // Co-op：若有存活队友（或单人房内测试），5 秒调息复生
    this.respawnTimer = 5.0;
    const banner = document.getElementById("mp-respawn-banner");
    if (banner) {
      banner.classList.remove("hidden");
      banner.textContent = "内息受创 · 同袍掩护中，5.0s 后调息复生...";
    }
    return true;
  }

  _onLocalPlayerEliminated(killerId, weaponId, isCrit) {
    this.respawnTimer = 2.8;
    const banner = document.getElementById("mp-respawn-banner");
    if (banner) {
      banner.classList.remove("hidden");
      banner.textContent = "已落败 · 2.8s 后重入演武场...";
    }
    if (this.isHost) {
      this._handleMessage({ t: "pvp_kill", killerId, victimId: this.localId, weaponId, isCrit }, null);
    } else {
      this._sendToHost({ t: "pvp_kill", killerId, victimId: this.localId, weaponId, isCrit });
    }
  }

  /** 合作模式房主清波回调：全员回满气血弹药并无缝开启下一波（不弹单人暂停商店） */
  onHostCoopWaveClear(clearedWave) {
    if (!this.isActive() || !this.isHost || this.netMode !== "coop") return false;
    const g = this.game;
    g.player.refillFull();
    g.weapons.refillAllAmmo();
    g.hazards?.resetForWave(g.colliders);
    const title = `第 ${clearedWave} 波大捷 · 全员调息补弹！`;
    const sub = `4 秒后迎战第 ${clearedWave + 1} 波机关敌潮`;
    g.hud.showBanner(title, sub, false);
    this._broadcast({ t: "wave_banner", title, sub, isBoss: false, healAll: true });
    this._coopNextWaveTimer = 4.0;
    return true;
  }

  /** 发送本地枪火/刀气/瞬步/绝技给联机伙伴呈现视觉特效 */
  broadcastVfx(kind, data = {}) {
    if (!this.isActive()) return;
    this._broadcast({ t: "vfx", kind, ...data });
  }

  /** 房客向房主上报命中同步敌军 */
  reportGuestEnemyHit(enemy, dmg, isCrit, critMult, hitPoint, hitLimb, staggerPower) {
    if (!this.isCoopGuest() || !enemy) return;
    enemy.hitFlash = 0.09;
    this.game.sound.playHitConfirm(isCrit);
    this.game.hud.triggerHitmarker(isCrit, false);
    this.game.hud.spawnDamageNumber(hitPoint, this.game.pipeline.camera, dmg, isCrit);
    this._sendToHost({
      t: "hit_enemy",
      id: enemy.id,
      dmg,
      isCrit,
      critMult,
      hitLimb,
      staggerPower,
      pt: [Number(hitPoint.x.toFixed(2)), Number(hitPoint.y.toFixed(2)), Number(hitPoint.z.toFixed(2))],
    });
  }

  /** PvP 命中远程对手并向对方发送伤害包 */
  reportPvpHit(peerId, dmg, isCrit, weaponId, hitPoint) {
    if (!this.isPvp() || !peerId) return;
    const finalDmg = Math.round(dmg * (isCrit ? 1.85 : 1.0));
    this.avatars.flashHit(peerId);
    this.game.sound.playHitConfirm(isCrit);
    this.game.hud.triggerHitmarker(isCrit, false);
    this.game.hud.spawnDamageNumber(hitPoint, this.game.pipeline.camera, finalDmg, isCrit);
    const p = this.game.player.pos;
    this._broadcast({
      t: "pvp_hit",
      targetId: peerId,
      dmg: finalDmg,
      isCrit,
      weaponId,
      srcPos: [Number(p.x.toFixed(2)), Number(p.y.toFixed(2)), Number(p.z.toFixed(2))],
    });
  }

  /** 同步火药坛引爆给联机房内全员 */
  broadcastJarDetonate(jarId) {
    if (!this.isActive()) return;
    this._broadcast({ t: "jar_boom", jarId });
  }

  /** 房主记录自身合作击杀到全房共享战功榜 */
  recordHostCoopKill(score = 100) {
    if (!this.isActive() || !this.isHost || this.netMode !== "coop") return;
    const me = this.roster.get(this.localId);
    if (me) {
      me.kills += 1;
      me.score += score;
      this._renderScoreboardHUD();
    }
  }

  /** 主帧循环驱动：姿态广播、敌军快照同步、复生倒计时与远程侠客插值 */
  update(dt) {
    if (!this.isActive()) return;
    const g = this.game;

    // 1. 远程侠客 3D 替身丝滑插值 + 2D 锐利名牌投影
    this.avatars.update(dt, g.pipeline.camera, g.player.pos);
    if (this._calloutCooldown > 0) this._calloutCooldown = Math.max(0, this._calloutCooldown - dt);

    // 1B. 房客每 2 秒测量一次往返延迟 RTT
    if (!this.isHost) {
      this._pingAccum += dt;
      if (this._pingAccum >= 2.0) {
        this._pingAccum = 0;
        this._sendToHost({ t: "ping", ts: performance.now() });
      }
    }

    // 2. 复生倒计时
    if (this.respawnTimer > 0) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      const banner = document.getElementById("mp-respawn-banner");
      if (banner) {
        banner.textContent =
          this.netMode === "pvp"
            ? `已落败 · ${this.respawnTimer.toFixed(1)}s 后重入演武场...`
            : `内息受创 · ${this.respawnTimer.toFixed(1)}s 后调息复生...`;
      }
      if (this.respawnTimer <= 0) {
        banner?.classList.add("hidden");
        g.player.alive = true;
        g.player.refillFull();
        g.player.spawnInvulnTimer = 2.0;
        const ids = [...this.roster.keys()];
        const idx = Math.floor(Math.random() * 4) + Math.max(0, ids.indexOf(this.localId));
        this._placePlayerAtSlot(idx);
        g.hud.pushFeed("调息复生 · 重返演武阵中！", "#28a688");
      }
    }

    // 3. 合作模式房主波次自动衔接
    if (this.isHost && this.netMode === "coop" && this._coopNextWaveTimer > 0) {
      this._coopNextWaveTimer -= dt;
      if (this._coopNextWaveTimer <= 0) {
        g.enemies.startNextWave((wave, isBoss, count) => {
          const cyc = Math.floor(wave / 3) % 3;
          const bossLabel = cyc === 0 ? "朱雀焚天明王降临" : cyc === 2 ? "玄武镇海巨像降临" : "饕餮镇世巨像降临";
          const title = isBoss ? `警讯：第 ${wave} 波 · ${bossLabel}` : `第 ${wave} 波 机关神兽来袭`;
          const sub = `侦得 ${count} 尊敌方机关神兽踏入阵中`;
          g.hud.showBanner(title, sub, isBoss);
          this._broadcast({ t: "wave_banner", title, sub, isBoss });
        });
      }
    }

    // 4. 20 Hz 广播本地玩家姿态
    this._poseAccum += dt;
    if (this._poseAccum >= 0.05) {
      this._poseAccum = 0;
      const p = g.player;
      const me = this.roster.get(this.localId);
      if (me) {
        me.hp = Math.ceil(p.health);
        me.shd = Math.ceil(p.shield);
        me.alive = p.alive;
      }
      this._broadcast({
        t: "pose",
        name: this.localName,
        x: Number(p.pos.x.toFixed(2)),
        y: Number(p.pos.y.toFixed(2)),
        z: Number(p.pos.z.toFixed(2)),
        yaw: Number(p.yaw.toFixed(3)),
        pitch: Number(p.pitch.toFixed(3)),
        hp: Math.ceil(p.health),
        mhp: p.maxHealth,
        shd: Math.ceil(p.shield),
        mshd: p.maxShield,
        alive: p.alive,
        w: g.weapons.currentId,
      });
    }

    // 5. 合作模式房主 15 Hz 广播场上敌军权威快照
    if (this.isHost && this.netMode === "coop") {
      this._enemySyncAccum += dt;
      if (this._enemySyncAccum >= 0.066) {
        this._enemySyncAccum = 0;
        const list = g.enemies.enemies
          .filter((e) => e.alive)
          .map((e) => ({
            id: e.id,
            t: e.typeId,
            x: Number(e.group.position.x.toFixed(2)),
            y: Number(e.group.position.y.toFixed(2)),
            z: Number(e.group.position.z.toFixed(2)),
            yaw: Number(e.group.rotation.y.toFixed(2)),
            hp: Math.ceil(e.hp),
            mhp: e.maxHp,
            ph: e.bossPhase || 1,
            shd: e.nodes.shieldRing ? e.nodes.shieldRing.visible : false,
          }));
        this._broadcast({ t: "enemies_snap", wave: g.enemies.wave, list });
      }
    }
  }

  _setStatus(text) {
    this.statusText = text;
    const el = document.getElementById("mp-status-text");
    if (el) el.textContent = text;
  }

  renderLobbyUI() {
    const statusEl = document.getElementById("mp-status-text");
    if (statusEl) statusEl.textContent = this.statusText;

    const codeDisplay = document.getElementById("mp-room-code-val");
    const roomPanel = document.getElementById("mp-room-active-panel");
    const entryPanel = document.getElementById("mp-entry-panel");
    const startBtn = document.getElementById("btn-mp-start");
    const hostCfgWrap = document.getElementById("mp-host-config");
    const rosterEl = document.getElementById("mp-roster-list");

    const inRoom = this.active && Boolean(this.roomCode);
    roomPanel?.classList.toggle("hidden", !inRoom);
    entryPanel?.classList.toggle("hidden", inRoom);

    if (inRoom) {
      if (codeDisplay) codeDisplay.textContent = this.roomCode;
      if (startBtn) {
        startBtn.classList.toggle("hidden", !this.isHost);
        startBtn.textContent =
          this.netMode === "pvp"
            ? `号令开战 · 演武对决 (${this.roster.size} 人)`
            : `号令开战 · 合作共斗 (${this.roster.size} 人)`;
      }
      if (hostCfgWrap) hostCfgWrap.classList.toggle("hidden", !this.isHost);
      const modeSel = document.getElementById("mp-mode-select");
      const mapSel = document.getElementById("mp-map-select");
      if (modeSel) modeSel.value = this.netMode;
      if (mapSel) mapSel.value = this.mapId;

      const roomSummary = document.getElementById("mp-room-meta");
      if (roomSummary) {
        const mName = MAPS[this.mapId]?.name || this.mapId;
        const modeTxt = this.netMode === "pvp" ? `墨影演武对决（先 ${this.pvpKillGoal} 斩胜）` : "双人/四人合作共斗（共斩神兽与三首领）";
        roomSummary.textContent = `玩法：${modeTxt}  |  战境：${mName}`;
      }

      if (rosterEl) {
        rosterEl.innerHTML = "";
        for (const p of this.roster.values()) {
          const li = document.createElement("div");
          li.className = `mp-roster-item ${p.id === this.localId ? "me" : ""}`;
          li.innerHTML = `
            <span class="mp-badge">${p.isHost ? "房主" : "同袍"}</span>
            <strong>${p.name}${p.id === this.localId ? "（我）" : ""}</strong>
            <span class="mp-ready-tag">已入座</span>
          `;
          rosterEl.appendChild(li);
        }
      }
    }
  }

  _renderScoreboardHUD() {
    const el = document.getElementById("mp-scoreboard");
    if (!el) return;
    if (!this.isActive()) {
      el.classList.add("hidden");
      return;
    }
    el.classList.remove("hidden");
    const rows = [...this.roster.values()].sort((a, b) => b.kills - a.kills || b.score - a.score);
    const pingBadge = this.isHost
      ? `<span class="mp-ping">房主</span>`
      : this.pingMs !== null
        ? `<span class="mp-ping">${this.pingMs <= 3 ? "直连 <3ms" : `${this.pingMs}ms`}</span>`
        : `<span class="mp-ping">联机中</span>`;
    const title = this.netMode === "pvp" ? `演武对决 · ${this.roomCode} (先${this.pvpKillGoal}斩)` : `结阵共斗 · ${this.roomCode}`;
    el.innerHTML = `
      <div class="mp-sb-head"><span>${title}</span>${pingBadge}</div>
      ${rows
        .map(
          (p) => `
        <div class="mp-sb-row ${p.id === this.localId ? "me" : ""}">
          <span>${p.name}</span>
          <strong>${p.kills} 斩</strong>
        </div>`
        )
        .join("")}
      <div class="mp-sb-hint">Z 集合 · X 集火 · C 火药坛 · V 称赞</div>
    `;
  }
}
