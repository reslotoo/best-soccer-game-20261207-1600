// physics.js — ball + player movement, collisions, curl, wind, goals.
// One job: move things and report what happened (goal, out of bounds, foul).
import { PITCH, BALL_R, PLAYER_R, clamp, dist } from './config.js';

export class Ball {
  constructor() { this.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2); }
  reset(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.z = 0; this.vz = 0;           // z = height above the pitch (chip / rising shots)
    this.spin = 0;                     // curl: lateral acceleration while airborne / rolling
    this.owner = null;                 // player dribbling it, or null when loose
    this.lastTouch = null;
    this.trail = [];
  }
  kick(angle, power, lift, spin) {
    this.owner = null;
    this.vx = Math.cos(angle) * power;
    this.vy = Math.sin(angle) * power;
    this.vz = lift || 0;
    this.spin = spin || 0;
    this.noCatch = 0.35;          // the kicker cannot instantly re-catch its own kick
    this.noCatchPlayer = null;
  }
  update(dt, wind) {
    if (this.noCatch > 0) this.noCatch -= dt;
    if (this.owner) {
      const o = this.owner;
      this.x = o.x + Math.cos(o.face) * (PLAYER_R + BALL_R - 2);
      this.y = o.y + Math.sin(o.face) * (PLAYER_R + BALL_R - 2);
      this.vx = 0; this.vy = 0; this.z = 0; this.vz = 0; this.spin = 0;
      return;
    }
    // Wind (ash storm) pushes the ball; spin curls it sideways.
    this.vx += wind.x * dt * 0.55;
    this.vy += wind.y * dt * 0.55;
    const perp = Math.atan2(this.vy, this.vx) + Math.PI / 2;
    const speed = Math.hypot(this.vx, this.vy);
    if (this.spin !== 0 && speed > 40) {
      this.vx += Math.cos(perp) * this.spin * dt;
      this.vy += Math.sin(perp) * this.spin * dt;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Friction: ash slows the ball; a bouncing ball loses more.
    const fr = this.z > 2 ? 0.55 : 0.86;
    const f = Math.pow(fr, dt * 60 / 16);
    this.vx *= f; this.vy *= f; this.spin *= Math.pow(0.9, dt * 60 / 16);
    if (Math.hypot(this.vx, this.vy) < 6) { this.vx = 0; this.vy = 0; }
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dt;
      this.vz -= 900 * dt;             // gravity on the lifted ball
      if (this.z <= 0) { this.z = 0; this.vz = Math.abs(this.vz) > 120 ? -this.vz * 0.32 : 0; }
    }
    this.trail.push({ x: this.x, y: this.y, z: this.z });
    if (this.trail.length > 14) this.trail.shift();
  }
  // Goal mouth check: inside the goal opening past the goal line, below the bar.
  goalCheck() {
    const top = PITCH.y + PITCH.h / 2 - PITCH.goalHalf;
    const bot = PITCH.y + PITCH.h / 2 + PITCH.goalHalf;
    if (this.y > top && this.y < bot && this.z < 46) {
      if (this.x < PITCH.x - 2) return 'away';   // left goal belongs to away? no: left goal is HOME's to defend
      if (this.x > PITCH.x + PITCH.w + 2) return 'home';
    }
    return null;
  }
  clampToPitch() {
    // Bounce off the top/bottom touchlines; ends are open (goals / out).
    if (this.y < PITCH.y + BALL_R) { this.y = PITCH.y + BALL_R; this.vy = Math.abs(this.vy) * 0.55; }
    if (this.y > PITCH.y + PITCH.h - BALL_R) { this.y = PITCH.y + PITCH.h - BALL_R; this.vy = -Math.abs(this.vy) * 0.55; }
  }
}

export class Player {
  constructor(team, role, x, y, number) {
    this.team = team; this.role = role; // 'gk' | 'field'
    this.homeX = x; this.homeY = y;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.face = team === 'home' ? 0 : Math.PI;
    this.speed = role === 'gk' ? 235 : 265;
    this.stamina = 100;
    this.number = number;
    this.controlled = false;   // human is driving this one
    this.sprint = false;
    this.tackleCd = 0;
    this.stumble = 0;          // seconds of stumble after a failed tackle / foul
    this.kickAnim = 0;         // seconds of follow-through shown after a kick
    this.runTarget = null;     // {x, y} a supporting run committed to after a pass
    this.diving = false;       // keeper is mid-dive (rendered stretched)
    this.diveDir = 1;
  }
  update(dt, ax, ay, wantSprint) {
    if (this.stumble > 0) { this.stumble -= dt; ax = 0; ay = 0; }
    const sprinting = wantSprint && this.stamina > 1 && (ax !== 0 || ay !== 0);
    let sp = this.speed * (sprinting ? 1.42 : 1);
    if (this.stamina < 25) sp *= 0.62;
    this.sprint = sprinting;
    if (sprinting) this.stamina = Math.max(0, this.stamina - 26 * dt);
    else this.stamina = Math.min(100, this.stamina + 14 * dt);
    const target_vx = ax * sp, target_vy = ay * sp;
    const k = Math.min(1, dt * 10);
    this.vx += (target_vx - this.vx) * k;
    this.vy += (target_vy - this.vy) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (ax !== 0 || ay !== 0) this.face = Math.atan2(ay, ax);
    this.x = clamp(this.x, PITCH.x - PITCH.goalDepth - 6, PITCH.x + PITCH.w + PITCH.goalDepth + 6);
    this.y = clamp(this.y, PITCH.y - 26, PITCH.y + PITCH.h + 26);
    if (this.tackleCd > 0) this.tackleCd -= dt;
    if (this.kickAnim > 0) this.kickAnim -= dt;
    if (this.runTarget && dist(this.x, this.y, this.runTarget.x, this.runTarget.y) < 24) this.runTarget = null;
  }
  // Can this player pick the ball up? Only when it is low and close.
  canReceive(ball) {
    return ball.z < 26 && dist(this.x, this.y, ball.x, ball.y) < PLAYER_R + BALL_R + 6;
  }
}

// Resolve player-player and player-ball contacts after movement.
// onSave fires when a goalkeeper claims a fast ball (a save worth showing).
export function resolveContacts(players, ball, onSave) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER_R * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
  if (!ball.owner && ball.z < 26) {
    const incomingSpeed = Math.hypot(ball.vx, ball.vy);
    for (const p of players) {
      if (ball.noCatch > 0 && p === ball.noCatchPlayer) continue;
      if (p.canReceive(ball)) {
        ball.owner = p;
        ball.lastTouch = p;
        if (p.role === 'gk' && incomingSpeed > 300 && onSave) onSave(p, incomingSpeed);
        break;
      }
    }
  }
}
