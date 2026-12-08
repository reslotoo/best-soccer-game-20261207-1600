// ASHFALL CUP — volcano-ash 3v3 soccer.
// config.js — every tunable number, team, league rung and drill of the game.
// One job: constants. No DOM, no canvas, no imports.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Pitch (canvas coordinates). Goals on the left / right ends.
export const PITCH = {
  x: 90, y: 150, w: 1100, h: 500,
  goalDepth: 34, goalHalf: 62,
  boxW: 150, boxH: 220,           // penalty box depth / height
  sixYardW: 64, sixYardH: 120,
  centerR: 80,
};
export const BALL_R = 11;
export const PLAYER_R = 17;

// Match: 3 minutes of real play, shown as a 90:00-style clock.
export const MATCH_SECONDS = 180;
export const OVERTIME_GOLDEN_GOAL = true;

export const TEAMS = {
  home: { name: 'EMBER FC', short: 'EMB', kit: '#ff5a1f', trim: '#ffd23f', skin: '#f2c184' },
  away: { name: 'ASH UNITED', short: 'ASH', kit: '#2ec4ff', trim: '#ffffff', skin: '#8a5a3b' },
};

// Stamina: sprint drains, jogging restores.
export const STAMINA = { max: 100, sprintDrain: 26, regen: 14, lowAt: 25, slowFactor: 0.62 };

// Ash-storm gusts: a wind event every ~45 s, lasting ~8 s.
export const STORM = { everySeconds: 45, durationSeconds: 8, maxWind: 260, warningSeconds: 5 };

// League ladder: 8 rungs, each with its own opponent and AI profile.
// Win a league match to climb one rung.
export const LEAGUE_RUNGS = [
  'Cinder Rookie', 'Ash Amateur', 'Smoke Semi-Pro', 'Ember Contender',
  'Lava League', 'Magma Master', 'Obsidian Elite', 'Ashfall Champion',
];
export const LEAGUE_OPPONENTS = [
  { name: 'Pebble Town', diff: 'easy', press: 0.6, depth: 0.45, style: 'patient' },
  { name: 'Cinder XI', diff: 'easy', press: 0.75, depth: 0.5, style: 'patient' },
  { name: 'Smoke Rovers', diff: 'normal', press: 0.8, depth: 0.55, style: 'direct' },
  { name: 'Ember Athletic', diff: 'normal', press: 0.9, depth: 0.6, style: 'direct' },
  { name: 'Lava City', diff: 'normal', press: 1.0, depth: 0.65, style: 'chipper' },
  { name: 'Magma United', diff: 'hard', press: 1.0, depth: 0.7, style: 'chipper' },
  { name: 'Obsidian FC', diff: 'hard', press: 1.1, depth: 0.75, style: 'direct' },
  { name: 'Ashfall Royal', diff: 'hard', press: 1.2, depth: 0.8, style: 'direct' },
];

// Drills: 24 trials = 3 drill families x 8 levels.
export const DRILLS = [];
for (let level = 1; level <= 8; level++) {
  DRILLS.push({ id: `shoot-${level}`, family: 'Shooting', level, label: `Target shooting ${level}`, targets: 2 + level, time: 25 + level * 2 });
  DRILLS.push({ id: `pass-${level}`, family: 'Passing', level, label: `Passing lanes ${level}`, targets: 2 + level, time: 30 + level * 2 });
  DRILLS.push({ id: `fk-${level}`, family: 'Free kicks', level, label: `Free-kick curl ${level}`, targets: 1 + level, time: 30 + level * 2 });
}

export const DIFFICULTY = {
  easy: { name: 'Cinder', aiSpeed: 0.82, aiReact: 0.55, aiShot: 0.5 },
  normal: { name: 'Ember', aiSpeed: 0.95, aiReact: 0.8, aiShot: 0.7 },
  hard: { name: 'Magma', aiSpeed: 1.08, aiReact: 1.0, aiShot: 0.9 },
};

export const CONTROLS = {
  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', pass: 'KeyJ', shoot: 'KeyK', sprint: 'ShiftLeft', through: 'KeyL', tackle: 'KeyX', switch: 'KeyC' },
  p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', pass: 'Comma', shoot: 'Period', sprint: 'ShiftRight', through: 'Slash', tackle: 'KeyM', switch: 'KeyN' },
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
export function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
export function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
