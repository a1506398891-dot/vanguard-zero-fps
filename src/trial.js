import { vec, PI } from "./lacquer.js";

const order=["boss","xuanwu","zhuque","qinglong"];
const names={boss:"饕餮",xuanwu:"玄武",zhuque:"朱雀",qinglong:"青龙"};
export const isTrial=id=>id==="duel" || id==="rush";
export function timeLabel(t) {
  const centis=Math.round(t*100);
  return String(Math.floor(centis/6000)).padStart(2,"0")+":"+String(Math.floor(centis/100)%60).padStart(2,"0")+"."+String(centis%100).padStart(2,"0");
}

// 优先选视野内的落点，旧地图需避开高塔、平台和庭院边界。
function spawnPoint(g,boss) {
  const p=g.player.pos, flight=boss.spec.isDragon;
  const limit=g.colliders.arena_half-3.5;
  const radius=boss.spec.radius+.3;
  let best=null, cost=Infinity;
  for(const dist of [16.7,14,18,12,21,10,23,8]){
    for(let i=0;i<48;i++){
      const turn=Math.ceil(i/2)*(i%2?-1:1)*PI/24;
      const a=turn+g.player.yaw;
      const x=p.x-Math.sin(a)*dist,z=p.z-Math.cos(a)*dist;
      if(Math.max(Math.abs(x),Math.abs(z))>=limit) continue;
      const occupied=g.colliders.boxes.some(b=>b.max[1]>.2 &&
        x>b.min[0]-radius && x<b.max[0]+radius && z>b.min[2]-radius && z<b.max[2]+radius);
      if(occupied) continue;
      const clear=g.enemies.hasLineOfSight(p.clone().add(vec(0,1.57,0)),vec(x,flight?4:2.1,z));
      const score=(clear?0:30)+Math.abs(turn)*4+Math.abs(dist-16.7)*.18;
      if(score<cost) {cost=score; best=vec(x,flight?3.9:0,z);}
      if(!score) return best;
    }
  }
  return best || boss.group.position.clone();
}

export class Trial {
  constructor(g,id) {
    this.game=g;
    this.id=id;
    this.list=id==="rush" ? order : ["qinglong"];
    this.index=0;
    this.time=0;
    this.splits=[];
    this.gap=0;
    this.broken=0;
    this.key=[id,g.activeMapId,g.activeDifficultyId].join(".");
    this.best=g.achievements.profile.stats.trialTimes?.[this.key] || null;
    g.enemies.setModeRules({type:"trial",trial:this});
    g.weapons.setModeOverrides({infiniteReserve:true});
    this.spawn();
  }

  spawn() {
    const g=this.game, type=this.list[this.index];
    const manager=g.enemies;
    manager.reset(this.index+1);
    g.weapons.reloading=false;
    g.weapons._autoReloadTimer=0;
    g.weapons.reloadProgress=0;
    manager.waveActive=true;
    const b=manager.spawnEnemy(type,g.player.pos);
    this.boss=b;
    // 连战中的基础血量独立于无尽波次增幅。
    b.hp=b.maxHp=Math.round(b.spec.hp*manager.difficulty.enemyHpMult);
    b.group.position.copy(spawnPoint(g,b));
    b.baseY=b.group.position.y;
    b.group.rotation.y=Math.atan2(g.player.pos.x-b.group.position.x,g.player.pos.z-b.group.position.z);
    b.fireCooldown=Math.max(2.1,b.fireCooldown);
    g.player.yaw=Math.atan2(g.player.pos.x-b.group.position.x,g.player.pos.z-b.group.position.z);
    g.player.pitch=type==="qinglong"?.217:.034;
    g.player.spawnInvulnTimer=2.15;
    g.player._syncCamera(0);
    g.sound.playWaveStart(true);
    if(type==="zhuque") g.sound.playPhoenixCry(0);
    g.hud.clearBanner();
    this.start=this.time;
  }

  onBossDefeated(enemy) {
    const p=this.game.player;
    if (this.boss===enemy && p.alive) p.spawnInvulnTimer=3;
  }

  get label(){
    const label=this.id==="rush" ? "四王连战 "+(this.index+1)+"/4" : "青龙降世";
    return label+"　"+timeLabel(this.time);
  }

  update(dt) {
    const g=this.game;
    if(!g.player.alive || g.mode!=="playing") return;
    if(this.gap>0) {
      this.gap=Math.max(0,this.gap-dt);
      g.player.spawnInvulnTimer=1;
      if(this.gap===0) {
        g.particles.reset();
        g.weapons.refillAllAmmo();
        this.index++;
        this.spawn();
      }
      return;
    }
    this.time+=dt;
    const d=this.boss.dragon;
    if(d && d.interrupts>this.broken){
      this.broken=d.interrupts;
      g.loop?.triggerHitstop?.(0.048);
      g.sound?.playKillChime?.(5, true, false);
      g.player.heal(0,18);
      g.player.addQi(16);
      g.hud.pushFeed("雷阵已破 · 罡气 +18　墨韵 +16","#178a84");
      g.styleRank?.addAction(85,"破雷",g.weapons.currentId,"#28b8a8");
    }
    if(this.boss.alive) return;
    this.splits.push({name:names[this.boss.typeId],time:this.time-this.start});
    if(this.index+1===this.list.length){
      const s=g.achievements.profile.stats;
      const record=!this.best || this.time<this.best;
      if(record) {
        this.best=this.time;
        (s.trialTimes??={})[this.key]=this.best;
      }
      g.achievements.recordModeWin(this.id);
      g.stats.score+=Math.round((1200+this.broken*185+Math.max(0,60*this.list.length-this.time)*12)*g.enemies.difficulty.scoreMult);
      const text=this.id==="rush"?"四王尽破":"青龙伏雷";
      g.modes._finishMatch(true,text+"　"+timeLabel(this.time)+(record?" · 新纪录":""));
      return;
    }
    // 战间不计时。清除召唤物、流弹和灼烧区，保留玩家位置和墨韵。
    this.gap=2.35;
    g.enemies.reset(this.index+1);
    g.particles.reset();
    g.player.heal(46,g.player.maxShield);
    g.player.chillTimer=0;
    g.player.spawnInvulnTimer=3;
    g.weapons.refillAllAmmo();
    g.hud.showBanner(names[this.list[this.index]]+"已破 · 下一战 "+names[this.list[this.index+1]],
      "生命 +46　罡气与弹药已补满",false);
  }

  summary() {
    const completed=this.splits.map(s=>s.name+"\u00a0"+s.time.toFixed(2)+"\u00a0秒");
    if(this.boss.dragon) completed.push("破雷 "+this.broken+" 次");
    completed.push("最佳 "+(this.best?timeLabel(this.best):"未通关"));
    return completed.join("　·　");
  }
}
