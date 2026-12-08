// render.js — draws everything on one canvas: ash pitch, lava lines, crowd, players,
// ball with shadow + trail, HUD scoreboard + clock, banners, menus, full-time screen.
// One job: paint the current match state. No game logic lives here.
import { VIEW_W, VIEW_H, PITCH, BALL_R, PLAYER_R, TEAMS, LEAGUE_RUNGS, DRILLS } from './config.js';
import { PHASE } from './match.js';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.embers = [];
    for (let i = 0; i < 90; i++) {
      this.embers.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, s: Math.random() * 2.2 + 0.6, v: Math.random() * 22 + 8, drift: Math.random() * 12 - 6, hue: Math.random() < 0.7 ? 28 : 48 });
    }
    this.crowdDots = [];
    for (let i = 0; i < 420; i++) {
      this.crowdDots.push({ x: 20 + Math.random() * (VIEW_W - 40), y: 0, row: i % 2, ph: Math.random() * Math.PI * 2, c: ['#ffd23f', '#ff5a1f', '#2ec4ff', '#ffffff', '#ff8fb0'][i % 5] });
    }
  }

  draw(match, ui, time) {
    const c = this.ctx;
    c.clearRect(0, 0, VIEW_W, VIEW_H);
    this.drawSky(c, time, match);
    this.drawCrowd(c, match, time);
    this.drawPitch(c, match, time);
    if (match.phase === PHASE.MENU) { this.drawMenu(c, match, ui, time); this.drawEmbers(c, time, 1); return; }
    this.drawGoals(c);
    this.drawTargets(c, match);
    this.drawPlayers(c, match, time);
    this.drawBall(c, match);
    this.drawHud(c, match);
    if (match.banner && match.phase !== PHASE.FULLTIME) this.drawBanner(c, match.banner);
    if (match.saveFlash) {
      c.save();
      c.globalAlpha = Math.min(1, match.saveFlash.t);
      c.textAlign = 'center';
      c.font = 'bold 40px sans-serif';
      c.shadowColor = '#2ec4ff'; c.shadowBlur = 20;
      c.fillStyle = '#fff';
      c.fillText(match.saveFlash.text, VIEW_W / 2, 250);
      c.shadowBlur = 0;
      c.font = '17px sans-serif';
      c.fillStyle = '#bfe9ff';
      c.fillText(match.saveFlash.sub, VIEW_W / 2, 280);
      c.restore();
    }
    if (match.phase === PHASE.FULLTIME) this.drawFullTime(c, match, ui);
    if (ui.menuOpen) this.drawPauseMenu(c, match, ui);
    this.drawEmbers(c, time, match.wind.active ? 2.2 : 1);
    this.drawStormVignette(c, match);
  }

  drawSky(c, time, match) {
    const g = c.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#1a0b12');
    g.addColorStop(0.45, '#2b1220');
    g.addColorStop(1, '#12060c');
    c.fillStyle = g;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    // The volcano on the horizon, glowing.
    c.fillStyle = '#241019';
    c.beginPath();
    c.moveTo(60, 150); c.lineTo(210, 18); c.lineTo(360, 150); c.closePath(); c.fill();
    c.fillStyle = '#3a1420';
    c.beginPath();
    c.moveTo(950, 150); c.lineTo(1080, 40); c.lineTo(1210, 150); c.closePath(); c.fill();
    const glow = c.createRadialGradient(210, 26, 2, 210, 26, 90);
    glow.addColorStop(0, 'rgba(255,90,31,0.85)');
    glow.addColorStop(1, 'rgba(255,90,31,0)');
    c.fillStyle = glow;
    c.fillRect(110, -60, 200, 180);
    // Rising smoke column.
    c.fillStyle = 'rgba(120,110,120,0.16)';
    for (let i = 0; i < 5; i++) {
      const w = 26 + i * 14 + Math.sin(time * 0.6 + i) * 6;
      c.beginPath(); c.ellipse(210 + Math.sin(time * 0.4 + i * 1.3) * 10, 20 - i * 12, w, 9, 0, 0, Math.PI * 2); c.fill();
    }
  }

  drawCrowd(c, match, time) {
    // Two stands, top and bottom, packed with dots that jump with excitement.
    const exc = match.crowd;
    for (const d of this.crowdDots) {
      const top = d.row === 0;
      const baseY = top ? 96 + (d.y % 26) : 668 + (d.y % 26);
      const jump = Math.sin(time * (4 + exc * 10) + d.ph) * exc * 7;
      c.fillStyle = d.c;
      c.globalAlpha = 0.9;
      c.fillRect(d.x, (top ? baseY + jump : baseY - jump), 5, 7);
    }
    c.globalAlpha = 1;
    // Stand rails.
    c.fillStyle = '#3d2430';
    c.fillRect(0, 128, VIEW_W, 6);
    c.fillRect(0, VIEW_H - 66, VIEW_W, 6);
  }

  drawPitch(c, match, time) {
    const p = PITCH;
    // Ash-dark turf with mow stripes and a faint lava glow under the lines.
    c.fillStyle = '#23201d';
    c.fillRect(p.x - 8, p.y - 8, p.w + 16, p.h + 16);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#26221e' : '#201d1a';
      c.fillRect(p.x + (i * p.w) / 10, p.y, p.w / 10, p.h);
    }
    // Scattered ash patches.
    c.fillStyle = 'rgba(200,190,180,0.05)';
    for (let i = 0; i < 26; i++) {
      const x = p.x + ((i * 173) % p.w), y = p.y + ((i * 97) % p.h);
      c.beginPath(); c.ellipse(x, y, 26 + (i % 5) * 8, 12 + (i % 3) * 5, 0, 0, Math.PI * 2); c.fill();
    }
    // Glowing lava touchlines.
    c.strokeStyle = 'rgba(255,90,31,0.75)';
    c.lineWidth = 3;
    c.shadowColor = '#ff5a1f'; c.shadowBlur = 12;
    c.strokeRect(p.x, p.y, p.w, p.h);
    c.shadowBlur = 0;
    // Centre line + circle + spot.
    c.beginPath(); c.moveTo(p.x + p.w / 2, p.y); c.lineTo(p.x + p.w / 2, p.y + p.h); c.stroke();
    c.beginPath(); c.arc(p.x + p.w / 2, p.y + p.h / 2, p.centerR, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#ff5a1f';
    c.beginPath(); c.arc(p.x + p.w / 2, p.y + p.h / 2, 4, 0, Math.PI * 2); c.fill();
    // Penalty boxes, six-yard boxes, penalty spots, arcs.
    for (const side of [0, 1]) {
      const bx = side === 0 ? p.x : p.x + p.w - p.boxW;
      c.strokeRect(bx, p.y + (p.h - p.boxH) / 2, p.boxW, p.boxH);
      const sx = side === 0 ? p.x : p.x + p.w - p.sixYardW;
      c.strokeRect(sx, p.y + (p.h - p.sixYardH) / 2, p.sixYardW, p.sixYardH);
      const spotX = side === 0 ? p.x + 104 : p.x + p.w - 104;
      c.beginPath(); c.arc(spotX, p.y + p.h / 2, 4, 0, Math.PI * 2); c.fill();
      c.beginPath();
      c.arc(spotX, p.y + p.h / 2, 62, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
      c.stroke();
    }
    // Corner arcs.
    for (const [cx, cy] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) {
      c.beginPath(); c.arc(cx, cy, 16, 0, Math.PI * 2); c.stroke();
    }
    c.lineWidth = 1;
  }

  drawGoals(c) {
    const p = PITCH;
    const cy = p.y + p.h / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? p.x : p.x + p.w;
      const dir = side === 0 ? -1 : 1;
      // Net box.
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(Math.min(gx, gx + dir * p.goalDepth), cy - p.goalHalf, p.goalDepth, p.goalHalf * 2);
      c.strokeStyle = '#e8e8e8'; c.lineWidth = 3;
      c.strokeRect(Math.min(gx, gx + dir * p.goalDepth), cy - p.goalHalf, p.goalDepth, p.goalHalf * 2);
      // Net mesh.
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        c.beginPath(); c.moveTo(gx + dir * (p.goalDepth * i) / 4, cy - p.goalHalf); c.lineTo(gx + dir * (p.goalDepth * i) / 4, cy + p.goalHalf); c.stroke();
      }
      for (let i = 1; i < 4; i++) {
        c.beginPath(); c.moveTo(gx, cy - p.goalHalf + (p.goalHalf * 2 * i) / 4); c.lineTo(gx + dir * p.goalDepth, cy - p.goalHalf + (p.goalHalf * 2 * i) / 4); c.stroke();
      }
      // Posts glow orange.
      c.fillStyle = '#ff5a1f';
      c.fillRect(gx - 3, cy - p.goalHalf - 3, 6, 6);
      c.fillRect(gx - 3, cy + p.goalHalf - 3, 6, 6);
    }
  }

  drawTargets(c, match) {
    if (match.phase !== PHASE.DRILL) return;
    for (const t of match.drillTargets) {
      if (t.hit) continue;
      const pulse = 1 + Math.sin(performance.now() / 180 + t.x) * 0.08;
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.arc(t.x, t.y, t.r * pulse, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ff5a1f';
      c.beginPath(); c.arc(t.x, t.y, t.r * pulse * 0.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(t.x, t.y, t.r * pulse * 0.25, 0, Math.PI * 2); c.fill();
    }
  }

  drawPlayers(c, match, time) {
    for (const p of match.players) {
      const team = TEAMS[p.team];
      // Shadow.
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(p.x, p.y + PLAYER_R * 0.85, PLAYER_R * 0.9, PLAYER_R * 0.35, 0, 0, Math.PI * 2); c.fill();
      // Body: kit circle with trim ring, number, skin-tone head.
      // A diving keeper stretches out horizontally toward the dive.
      const bob = p.vx !== 0 || p.vy !== 0 ? Math.sin(time * 14 + p.number) * 1.5 : 0;
      if (p.diving && p.role === 'gk') {
        c.save();
        c.translate(p.x, p.y + bob);
        c.rotate(p.diveDir * 0.35);
        c.fillStyle = team.kit;
        c.beginPath(); c.ellipse(0, 0, PLAYER_R * 1.55, PLAYER_R * 0.62, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = team.trim; c.lineWidth = 2.5;
        c.beginPath(); c.ellipse(0, 0, PLAYER_R * 1.55, PLAYER_R * 0.62, 0, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#2b1a12';
        c.beginPath(); c.arc(PLAYER_R * 0.9, -4, 7.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff';
        c.font = 'bold 13px sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(p.number), 0, 6);
        c.restore();
      } else {
      c.fillStyle = team.kit;
      c.beginPath(); c.arc(p.x, p.y + bob, PLAYER_R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = team.trim; c.lineWidth = 2.5;
      c.beginPath(); c.arc(p.x, p.y + bob, PLAYER_R - 1, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#2b1a12';
      c.beginPath(); c.arc(p.x, p.y + bob - 4, 7.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 13px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(p.number), p.x, p.y + bob + 8);
      }
      // Facing tick.
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
      c.beginPath();
      c.moveTo(p.x + Math.cos(p.face) * (PLAYER_R - 4), p.y + bob + Math.sin(p.face) * (PLAYER_R - 4));
      c.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 5), p.y + bob + Math.sin(p.face) * (PLAYER_R + 5));
      c.stroke();
      // Kick follow-through: a white swoosh in the facing direction.
      if (p.kickAnim > 0) {
        const a = Math.min(1, p.kickAnim / 0.6);
        c.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(p.x, p.y + bob, PLAYER_R + 10 + (1 - a) * 10, p.face - 0.5, p.face + 0.5);
        c.stroke();
        c.fillStyle = `rgba(255,210,63,${0.7 * a})`;
        c.beginPath();
        c.arc(p.x + Math.cos(p.face) * (PLAYER_R + 12), p.y + bob + Math.sin(p.face) * (PLAYER_R + 12), 3.5, 0, Math.PI * 2);
        c.fill();
      }
      // Controlled ring + stamina bar.
      if (p.controlled) {
        c.strokeStyle = '#ffd23f'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(p.x, p.y + bob, PLAYER_R + 6, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.moveTo(p.x, p.y + bob - PLAYER_R - 16); c.lineTo(p.x - 6, p.y + bob - PLAYER_R - 26); c.lineTo(p.x + 6, p.y + bob - PLAYER_R - 26); c.closePath();
        c.fillStyle = '#ffd23f'; c.fill();
        const w = 34;
        c.fillStyle = 'rgba(0,0,0,0.55)';
        c.fillRect(p.x - w / 2, p.y + bob + PLAYER_R + 8, w, 5);
        c.fillStyle = p.stamina < 25 ? '#ff3b30' : '#7dff5e';
        c.fillRect(p.x - w / 2, p.y + bob + PLAYER_R + 8, w * (p.stamina / 100), 5);
      }
      // Stumble stars.
      if (p.stumble > 0) {
        c.fillStyle = '#ffd23f';
        c.font = '16px sans-serif';
        c.fillText('✦', p.x + 14, p.y - PLAYER_R - 4);
      }
    }
  }

  drawBall(c, match) {
    const b = match.ball;
    // Trail: the ball reads at speed.
    for (let i = 0; i < b.trail.length; i++) {
      const t = b.trail[i];
      c.fillStyle = `rgba(255,255,255,${0.05 + (i / b.trail.length) * 0.16})`;
      c.beginPath(); c.arc(t.x, t.y - t.z * 0.9, BALL_R * (0.4 + (i / b.trail.length) * 0.5), 0, Math.PI * 2); c.fill();
    }
    const lift = b.z * 0.9;
    // Shadow shrinks as the ball rises.
    const shScale = Math.max(0.35, 1 - b.z / 160);
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath(); c.ellipse(b.x, b.y + BALL_R * 0.8, BALL_R * shScale, BALL_R * 0.4 * shScale, 0, 0, Math.PI * 2); c.fill();
    // Ball: white with ember-orange pentagons.
    c.fillStyle = '#f5f0e8';
    c.beginPath(); c.arc(b.x, b.y - lift, BALL_R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1c1c1c'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(b.x, b.y - lift, BALL_R, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#ff5a1f';
    c.beginPath(); c.arc(b.x - 3, b.y - lift - 2, 3.4, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(b.x + 4, b.y - lift + 3, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1c1c1c';
    c.beginPath(); c.arc(b.x + 3, b.y - lift - 4, 2, 0, Math.PI * 2); c.fill();
    // Shot-charge ring while the human winds up.
    if (match.charging && match.ball.owner === match.controlled.home) {
      c.strokeStyle = '#ffd23f'; c.lineWidth = 4;
      c.beginPath(); c.arc(b.x, b.y - lift, BALL_R + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * match.shotCharge); c.stroke();
    }
  }

  drawHud(c, match) {
    // Scoreboard: dark plate, kits, score, clock, mode, wind + crowd meter.
    const x = VIEW_W / 2 - 260, y = 8, w = 520, h = 52;
    c.fillStyle = 'rgba(12,8,10,0.88)';
    c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill();
    c.strokeStyle = 'rgba(255,90,31,0.6)'; c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(x, y, w, h, 10); c.stroke();
    c.textBaseline = 'middle';
    c.font = 'bold 20px sans-serif';
    c.fillStyle = TEAMS.home.kit;
    c.fillRect(x + 14, y + 16, 18, 18);
    c.fillStyle = '#fff'; c.textAlign = 'left';
    c.fillText('EMBER FC', x + 40, y + 26);
    c.textAlign = 'center';
    c.font = 'bold 26px sans-serif';
    c.fillText(`${match.score.home} : ${match.score.away}`, VIEW_W / 2, y + 26);
    c.font = 'bold 20px sans-serif';
    c.fillStyle = TEAMS.away.kit;
    c.fillRect(x + w - 32, y + 16, 18, 18);
    c.fillStyle = '#fff'; c.textAlign = 'right';
    c.fillText('ASH UTD', x + w - 40, y + 26);
    // Clock under the score.
    c.textAlign = 'center';
    c.font = 'bold 15px monospace';
    c.fillStyle = match.clock < 30 && match.phase === PHASE.PLAY ? '#ff5a1f' : '#ffd23f';
    c.fillText(match.overtime ? `GOLDEN GOAL ${match.clockText()}` : match.clockText(), VIEW_W / 2, y + h - 4);
    // Crowd meter (left) + wind arrow (right).
    this.drawCrowdMeter(c, match, 16, y + 6);
    this.drawWind(c, match, VIEW_W - 150, y + 6);
    // Mode + league rung line.
    c.textAlign = 'left';
    c.font = '13px sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.75)';
    const modeLabel = match.mode === 'league' ? `LEAGUE — rung ${match.leagueRung + 1}/8 ${LEAGUE_RUNGS[match.leagueRung]} vs ${match.leagueOpponentName()}` : match.mode === 'drill' ? `DRILL ${match.drill ? match.drill.label : ''} — ${match.drillScore}/${match.drill ? match.drill.targets : 0}${match.drill && match.drill.level >= 5 ? ' · targets MOVE — lead them!' : ''}` : match.mode === 'versus' ? '2P VERSUS — P1 WASD+J/K, P2 Arrows+,/.' : 'QUICK MATCH — WASD move · J pass · K shoot (hold+curl) · L through · U chip · X tackle';
    c.fillText(modeLabel, 16, VIEW_H - 14);
    c.textAlign = 'right';
    c.fillText('ASHFALL CUP · volcano-ash soccer', VIEW_W - 16, VIEW_H - 14);
    // Shot / pass stats, bottom-left above the mode line.
    c.textAlign = 'left';
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.font = '12px monospace';
    c.fillText(`SHOTS ${match.stats.shots.home}-${match.stats.shots.away}  PASSES ${match.stats.passes.home}-${match.stats.passes.away}  FOULS ${match.stats.fouls.home}-${match.stats.fouls.away}`, 16, VIEW_H - 32);
  }

  drawCrowdMeter(c, match, x, y) {
    c.fillStyle = 'rgba(255,255,255,0.65)';
    c.font = 'bold 11px sans-serif'; c.textAlign = 'left';
    c.fillText('CROWD', x, y + 8);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(x, y + 16, 110, 8);
    c.fillStyle = match.crowd > 0.8 ? '#ff5a1f' : '#ffd23f';
    c.fillRect(x, y + 16, 110 * match.crowd, 8);
  }

  drawWind(c, match, x, y) {
    c.fillStyle = 'rgba(255,255,255,0.65)';
    c.font = 'bold 11px sans-serif'; c.textAlign = 'left';
    const warning = !match.wind.active && match.wind.nextIn <= 5 && match.phase === PHASE.PLAY;
    c.fillText(match.wind.active ? 'ASH STORM' : warning ? 'STORM INCOMING' : 'WIND', x, y + 8);
    if (match.wind.active || warning) {
      const a = Math.atan2(match.wind.y || match.wind.dirY, match.wind.x || match.wind.dirX);
      c.strokeStyle = warning ? '#ffd23f' : '#ff5a1f'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + 10, y + 26); c.lineTo(x + 10 + Math.cos(a) * 34, y + 26 + Math.sin(a) * 34); c.stroke();
      c.fillStyle = warning ? '#ffd23f' : '#ff5a1f';
      c.beginPath(); c.arc(x + 10 + Math.cos(a) * 34, y + 26 + Math.sin(a) * 34, 4, 0, Math.PI * 2); c.fill();
      if (warning) {
        c.fillStyle = '#ffd23f';
        c.font = 'bold 11px sans-serif';
        c.fillText(`${Math.ceil(match.wind.nextIn)}s`, x + 52, y + 30);
      }
    } else {
      c.fillStyle = 'rgba(255,255,255,0.4)';
      c.fillText('calm', x, y + 28);
    }
  }

  drawBanner(c, banner) {
    const a = Math.min(1, banner.t);
    c.save();
    c.globalAlpha = Math.min(1, a * 2);
    c.textAlign = 'center';
    c.font = 'bold 64px sans-serif';
    c.shadowColor = '#ff5a1f'; c.shadowBlur = 26;
    c.fillStyle = '#fff';
    c.fillText(banner.text, VIEW_W / 2, 300);
    c.shadowBlur = 0;
    c.font = '20px sans-serif';
    c.fillStyle = '#ffd23f';
    c.fillText(banner.sub, VIEW_W / 2, 336);
    c.restore();
  }

  drawMenu(c, match, ui, time) {
    // Title plate over the pitch.
    c.fillStyle = 'rgba(10,5,8,0.72)';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    c.textAlign = 'center';
    c.font = 'bold 84px sans-serif';
    c.shadowColor = '#ff5a1f'; c.shadowBlur = 30;
    c.fillStyle = '#fff';
    c.fillText('ASHFALL CUP', VIEW_W / 2, 190);
    c.shadowBlur = 0;
    c.font = '22px sans-serif';
    c.fillStyle = '#ffd23f';
    c.fillText('Volcano-ash 3v3 soccer — curl it, chip it, outrun the storm', VIEW_W / 2, 228);
    c.font = '15px sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillText('Curl + chip + through-ball · stamina · ash-storm gusts · corners, free kicks & penalties', VIEW_W / 2, 258);
    c.fillText('8-rung league ladder · 24 drills · a crowd that erupts when the ball crosses the line', VIEW_W / 2, 280);
    if (ui.showingDrills) {
      c.font = 'bold 20px sans-serif';
      c.fillStyle = '#ffd23f';
      c.fillText('DRILLS — pick a trial (↑↓ + Enter, Esc back)', VIEW_W / 2, 322);
      const lines = ui.drillListLines();
      const start = Math.max(0, Math.min(ui.drillSel - 5, lines.length - 10));
      lines.slice(start, start + 10).forEach((line, i) => {
        const y = 352 + i * 30;
        const sel = start + i === ui.drillSel;
        c.fillStyle = sel ? '#ff5a1f' : 'rgba(255,255,255,0.85)';
        c.font = `${sel ? 'bold ' : ''}16px monospace`;
        c.fillText(line, VIEW_W / 2, y);
      });
      c.font = '14px sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText('Showing 10 of 24 drills — scroll to see them all', VIEW_W / 2, 670);
      return;
    }
    const items = ui.menuItems;
    items.forEach((it, i) => {
      const y = 330 + i * 46;
      const sel = i === ui.menuSel;
      if (sel) {
        c.fillStyle = 'rgba(255,90,31,0.9)';
        c.beginPath(); c.roundRect(VIEW_W / 2 - 260, y - 20, 520, 38, 8); c.fill();
      }
      c.fillStyle = sel ? '#fff' : 'rgba(255,255,255,0.85)';
      c.font = `${sel ? 'bold ' : ''}19px sans-serif`;
      c.fillText(it.label, VIEW_W / 2, y + 5);
    });
    c.font = '14px sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fillText('↑↓ choose · Enter start · M mute · Esc pause', VIEW_W / 2, 330 + items.length * 46 + 18);
    c.fillText('P1: WASD move · J pass · K shoot (hold, curl with A/D) · L through-ball · U chip · X tackle · C switch', VIEW_W / 2, 330 + items.length * 46 + 42);
    c.fillText('2P versus: P2 plays Arrows + , pass · . shoot · / through · M tackle', VIEW_W / 2, 330 + items.length * 46 + 64);
  }

  drawFullTime(c, match, ui) {
    c.fillStyle = 'rgba(10,5,8,0.78)';
    c.fillRect(0, 150, VIEW_W, 300);
    c.textAlign = 'center';
    c.font = 'bold 56px sans-serif';
    c.fillStyle = '#fff';
    const title = match.banner ? match.banner.text : 'FULL TIME';
    c.fillText(title, VIEW_W / 2, 240);
    c.font = 'bold 40px sans-serif';
    c.fillStyle = '#ffd23f';
    c.fillText(`${match.score.home} : ${match.score.away}`, VIEW_W / 2, 300);
    c.font = '18px sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.85)';
    const sub = match.banner ? match.banner.sub : '';
    c.fillText(sub, VIEW_W / 2, 336);
    c.fillText(`Shots ${match.stats.shots.home}-${match.stats.shots.away} · Passes ${match.stats.passes.home}-${match.stats.passes.away} · Fouls ${match.stats.fouls.home}-${match.stats.fouls.away}`, VIEW_W / 2, 366);
    if (match.mode === 'league') c.fillText(`League rung: ${match.leagueRung + 1}/8 — ${LEAGUE_RUNGS[match.leagueRung]}`, VIEW_W / 2, 394);
    c.fillStyle = '#ffd23f';
    c.fillText('Press R to play again · Esc for menu', VIEW_W / 2, 428);
  }

  drawPauseMenu(c, match, ui) {
    c.fillStyle = 'rgba(10,5,8,0.8)';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    c.textAlign = 'center';
    c.font = 'bold 44px sans-serif';
    c.fillStyle = '#fff';
    c.fillText('PAUSED', VIEW_W / 2, 240);
    c.font = '18px sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillText('Esc resume · R restart match · Q quit to menu', VIEW_W / 2, 290);
    c.fillText(`${match.score.home} : ${match.score.away} — ${match.clockText()} left`, VIEW_W / 2, 320);
  }

  drawEmbers(c, time, mult) {
    for (const e of this.embers) {
      const x = (e.x + Math.sin(time * 0.5 + e.y) * 8 + e.drift * time * 0.1) % VIEW_W;
      const y = (e.y - e.v * time * 0.12 * mult) % VIEW_H;
      const yy = y < 0 ? y + VIEW_H : y;
      c.fillStyle = `hsla(${e.hue}, 95%, 60%, 0.75)`;
      c.beginPath(); c.arc(x < 0 ? x + VIEW_W : x, yy, e.s, 0, Math.PI * 2); c.fill();
    }
  }

  drawStormVignette(c, match) {
    if (!match.wind.active) return;
    const g = c.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    g.addColorStop(0, 'rgba(255,90,31,0)');
    g.addColorStop(1, 'rgba(255,90,31,0.22)');
    c.fillStyle = g;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
