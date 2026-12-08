// main.js — boot, game loop, scene hooks for screenshots, self-test hooks.
// One job: wire input + match + renderer together and run the loop.
// Scene hooks (?scene=...) are real game states, used only to photograph the game:
//   kickoff | play | goal | storm | corner | fulltime | drill | menu
// They set up the same match code a player reaches by playing.
import { VIEW_W, VIEW_H, DIFFICULTY } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';
import { Ui } from './ui.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const sound = new SoundBank();
const match = new Match(sound);
const ui = new Ui(match, sound);
const renderer = new Renderer(canvas);
const input = new Input(canvas);

const params = new URLSearchParams(location.search);
const scene = params.get('scene');
let time = 0;
let last = performance.now();
let fps = 60;
let frames = 0;

function applyScene() {
  if (!scene) return;
  const d = DIFFICULTY[ui.difficulty];
  if (scene === 'menu') { match.setPhase(PHASE.MENU, null); return; }
  if (scene === 'kickoff') { match.startMatch('quick', 'normal', false); return; }
  if (scene === 'play') {
    match.startMatch('quick', 'normal', false);
    match.setPhase(PHASE.PLAY, null);
    // Mid-rally: ball loose and travelling, both teams converging, clock running.
    match.ball.owner = null;
    match.ball.x = 640; match.ball.y = 400; match.ball.vx = 320; match.ball.vy = -50;
    match.players[1].x = 560; match.players[1].y = 300;
    match.players[2].x = 620; match.players[2].y = 520;
    match.players[4].x = 790; match.players[4].y = 310;
    match.players[5].x = 830; match.players[5].y = 520;
    match.clock = 112;
    match.score = { home: 1, away: 1 };
    match.crowd = 0.7;
    return;
  }
  if (scene === 'goal') {
    match.startMatch('quick', 'normal', false);
    match.score = { home: 2, away: 1 };
    match.clock = 64;
    match.crowd = 1;
    match.goalScorer = match.players[2];
    match.ball.x = 1150; match.ball.y = 400; match.ball.owner = null;
    match.setPhase(PHASE.GOAL, 'GOAL!', 'EMBER FC — 2 : 1');
    return;
  }
  if (scene === 'storm') {
    match.startMatch('quick', 'normal', false);
    match.setPhase(PHASE.PLAY, null);
    match.wind = { x: 220, y: 90, active: true, t: 6, nextIn: 45, dirX: 0.9, dirY: 0.4 };
    match.ball.owner = null;
    match.ball.x = 480; match.ball.y = 320; match.ball.vx = 90; match.ball.vy = 50; match.ball.vz = 90;
    match.clock = 88;
    match.banner = { text: 'ASH STORM!', sub: 'Wind bends every ball', t: 99 };
    return;
  }
  if (scene === 'corner') {
    match.startMatch('quick', 'normal', false);
    match.setPiece = { kind: 'corner', team: 'home', x: 1166, y: 174 };
    match.placeForSetPiece();
    match.setPhase(PHASE.CORNER, 'CORNER!', 'EMBER FC to take it');
    match.clock = 141;
    return;
  }
  if (scene === 'fulltime') {
    match.startMatch('league', 'normal', false);
    match.score = { home: 3, away: 2 };
    match.clock = 0;
    match.leagueRung = 2;
    match.stats = { shots: { home: 9, away: 6 }, passes: { home: 41, away: 33 }, fouls: { home: 2, away: 3 } };
    match.setPhase(PHASE.FULLTIME, 'EMBER FC WIN!', '3 : 2 — press R to play again');
    return;
  }
  if (scene === 'drill') {
    match.startDrill({ id: 'shoot-3', family: 'Shooting', level: 3, label: 'Target shooting 3', targets: 5, time: 31 });
    match.drillScore = 2;
    return;
  }
}

applyScene();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  frames++;
  if (frames % 30 === 0) fps = Math.round(1 / Math.max(dt, 1e-3));

  if (match.phase === PHASE.MENU || ui.menuOpen || match.phase === PHASE.FULLTIME) {
    ui.handleMenuKey(input);
  } else if (match.phase !== PHASE.MENU) {
    ui.handleMenuKey(input);
    if (!ui.menuOpen) match.update(dt, input, DIFFICULTY[match.difficulty] || DIFFICULTY.normal);
  }

  renderer.draw(match, ui, time);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Self-test hooks for the local test harness (window.__ashfall).
window.__ashfall = {
  match, ui, input,
  get fps() { return fps; },
  get phase() { return match.phase; },
  get score() { return match.score; },
  get clock() { return match.clock; },
};
