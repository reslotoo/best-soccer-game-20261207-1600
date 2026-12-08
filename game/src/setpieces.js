// setpieces.js — throw-ins, corners, goal kicks, free kicks, penalties.
// One job: own every dead-ball restart. Match delegates; it never places pieces itself.
import { PITCH, clamp, dist, rand } from './config.js';
import { PHASE } from './match.js';
import { keeperMove, nearestFieldPlayer } from './ai.js';
import { resolveContacts } from './physics.js';

export function awardFreeKick(m, team, x, y, fouler) {
  m.stats.fouls[fouler.team]++;
  const inBox = m.inBox(x, y, team === 'home' ? 'away' : 'home');
  if (inBox) {
    m.setPiece = { kind: 'penalty', team, x: PITCH.x + (team === 'home' ? PITCH.w - 170 : 170), y: PITCH.y + PITCH.h / 2 };
    m.setPhase(PHASE.PENALTY, 'PENALTY!', `${team === 'home' ? 'EMBER FC' : 'ASH UNITED'} from the spot`);
  } else {
    m.setPiece = { kind: 'freekick', team, x: clamp(x, PITCH.x + 60, PITCH.x + PITCH.w - 60), y: clamp(y, PITCH.y + 40, PITCH.y + PITCH.h - 40) };
    m.setPhase(PHASE.FREEKICK, 'FREE KICK', `${team === 'home' ? 'EMBER FC' : 'ASH UNITED'} — K to shoot, J to pass`);
  }
  m.sound.whistle(false);
  m.placeForSetPiece();
}

export function placeForSetPiece(m) {
  const sp = m.setPiece;
  m.ball.reset(sp.x, sp.y);
  const taker = nearestFieldPlayer(m.players, sp.team, m.ball);
  taker.x = sp.x - (sp.team === 'home' ? 24 : -24);
  taker.y = sp.y;
  m.ball.owner = taker;
  m.ball.lastTouch = taker;
  // Defenders stand off 60px; keeper guards the line.
  for (const p of m.players) {
    if (p === taker) continue;
    if (p.role === 'gk') { const h = p.team === 'home' ? PITCH.x + 14 : PITCH.x + PITCH.w - 14; p.x = h; p.y = PITCH.y + PITCH.h / 2; }
    else if (p.team !== sp.team && dist(p.x, p.y, sp.x, sp.y) < 60) { p.x = sp.x + (p.team === 'home' ? -70 : 70); p.y = clamp(sp.y + 80, PITCH.y + 40, PITCH.y + PITCH.h - 40); }
  }
}

export function checkOutOfBounds(m) {
  const b = m.ball;
  if (b.owner) return;
  const cy = PITCH.y + PITCH.h / 2;
  const inMouth = b.y > cy - PITCH.goalHalf && b.y < cy + PITCH.goalHalf;
  if (b.x < PITCH.x - PITCH.goalDepth || b.x > PITCH.x + PITCH.w + PITCH.goalDepth) {
    if (inMouth) return; // goalCheck already handled it
    const last = b.lastTouch;
    const attackingRight = b.x > PITCH.x + PITCH.w;
    const endTeam = attackingRight ? 'home' : 'away'; // team attacking that end
    if (!last || last.team === endTeam) {
      // Attacker's touch last: goal kick for the defending side.
      m.setPiece = { kind: 'goalkick', team: endTeam === 'home' ? 'away' : 'home', x: PITCH.x + (endTeam === 'home' ? 130 : PITCH.w - 130), y: cy };
      m.setPhase(PHASE.GOALKICK, 'GOAL KICK', '');
    } else {
      // Defender touched it last: corner for the attacking side (endTeam).
      m.setPiece = { kind: 'corner', team: endTeam, x: attackingRight ? PITCH.x + PITCH.w - 24 : PITCH.x + 24, y: b.y < cy ? PITCH.y + 24 : PITCH.y + PITCH.h - 24 };
      m.setPhase(PHASE.CORNER, 'CORNER!', `${endTeam === 'home' ? 'EMBER FC' : 'ASH UNITED'} to take it`);
    }
    m.placeForSetPiece();
    return;
  }
  if (b.y < PITCH.y - 4 || b.y > PITCH.y + PITCH.h + 4) {
    const last = b.lastTouch;
    const team = last ? (last.team === 'home' ? 'away' : 'home') : 'home';
    m.setPiece = { kind: 'throw', team, x: clamp(b.x, PITCH.x + 40, PITCH.x + PITCH.w - 40), y: b.y < PITCH.y ? PITCH.y + 8 : PITCH.y + PITCH.h - 8 };
    m.setPhase(PHASE.THROW, 'THROW-IN', `${team === 'home' ? 'EMBER FC' : 'ASH UNITED'}`);
    m.placeForSetPiece();
  }
}

export function updateSetPiece(m, dt, input, diff) {
  // The taker is the controlled player (or AI). Any pass/shoot/click takes it.
  const sp = m.setPiece;
  if (!sp) { m.setPhase(PHASE.PLAY, null); return; }
  const taker = m.ball.owner;
  if (m.phaseT > 12) { // dawdling: auto-take it down the line
    if (taker) m.doPass(taker);
    m.setPhase(PHASE.PLAY, null);
    return;
  }
  const isHuman = taker && taker === m.controlled.home;
  if (isHuman) {
    const keys = { pass: 'KeyJ', shoot: 'KeyK', through: 'KeyL', chip: 'KeyU' };
    if (input.wasPressed(keys.pass) || input.mouse.clicked) { m.doPass(taker); m.setPhase(PHASE.PLAY, null); }
    else if (input.wasPressed(keys.shoot) || input.wasPressed(keys.chip)) {
      if (sp.kind === 'penalty') m.doShoot(taker, 0.95, rand(-0.3, 0.3));
      else if (input.wasPressed(keys.chip)) m.doChip(taker);
      else m.doShoot(taker, 0.85, rand(-0.6, 0.6));
      m.setPhase(PHASE.PLAY, null);
    } else if (input.wasPressed(keys.through)) { m.doThrough(taker); m.setPhase(PHASE.PLAY, null); }
  } else if (taker) {
    // AI takes the set piece after a short beat.
    if (m.phaseT > 0.9) {
      if (sp.kind === 'penalty') m.doShoot(taker, 0.9, rand(-0.4, 0.4));
      else if (Math.random() < 0.5) m.doPass(taker);
      else m.doShoot(taker, 0.7, rand(-0.5, 0.5));
      m.setPhase(PHASE.PLAY, null);
    }
  }
  // Everyone else holds shape; keeper tracks the ball.
  for (const p of m.players) {
    if (p === taker) continue;
    if (p.role === 'gk') keeperMove(p, m.ball, dt);
    else p.update(dt, 0, 0, false);
  }
  m.ball.update(dt, m.wind);
  resolveContacts(m.players, m.ball, (p, s) => m.onSave(p, s));
  m.checkGoal();
}
