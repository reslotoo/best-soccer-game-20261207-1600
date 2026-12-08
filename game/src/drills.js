// drills.js — the 24 training trials: setup, moving targets, scoring.
// One job: own drill mode. Match delegates; it never scores a drill itself.
import { PITCH, BALL_R, clamp, dist, rand } from './config.js';
import { PHASE } from './match.js';
import { resolveContacts } from './physics.js';

export function startDrill(m, drill) {
  m.drill = drill;
  m.drillScore = 0;
  m.drillTime = drill.time;
  m.drillTargets = [];
  for (let i = 0; i < drill.targets; i++) {
    const tx = PITCH.x + PITCH.w * rand(0.55, 0.95);
    m.drillTargets.push({
      x: tx, baseX: tx,
      y: PITCH.y + rand(60, PITCH.h - 60),
      r: 26 - drill.level, hit: false, born: 0,
    });
  }
  m.ball.reset(PITCH.x + PITCH.w * 0.3, PITCH.y + PITCH.h / 2);
  m.ball.owner = m.players[1];
  // Everyone else waits on the left touchline, clear of the targets.
  m.players[2].x = PITCH.x + 120; m.players[2].y = PITCH.y + 60;
  m.players[3].x = PITCH.x + 120; m.players[3].y = PITCH.y + PITCH.h - 60;
  m.players[4].x = PITCH.x + 200; m.players[4].y = PITCH.y + 90;
  m.players[5].x = PITCH.x + 200; m.players[5].y = PITCH.y + PITCH.h - 90;
  m.setPhase(PHASE.DRILL, `${drill.family} drill ${drill.level} — hit ${drill.targets} targets`);
}

export function updateDrill(m, dt, input, diff) {
  m.drillTime -= dt;
  if (m.drill.level >= 5) {
    for (const t of m.drillTargets) {
      if (t.hit) continue;
      t.x = clamp(t.baseX + Math.sin(m.phaseT * 1.1 + t.y) * 55, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    }
  }
  const p = m.players[1];
  p.controlled = true;
  m.controlled.home = p;
  m.drivePlayer(p, input, 'p1', diff, dt);
  m.ball.update(dt, m.wind);
  resolveContacts(m.players, m.ball);
  // Target hits: a fast ball passing through a target pops it.
  for (const t of m.drillTargets) {
    if (t.hit) continue;
    if (!m.ball.owner && dist(m.ball.x, m.ball.y, t.x, t.y) < t.r + BALL_R && Math.hypot(m.ball.vx, m.ball.vy) > 120) {
      t.hit = true;
      m.drillScore++;
      m.crowd = Math.min(1, m.crowd + 0.15);
      m.sound.kick(0.8);
    }
  }
  // Ball out of the drill area: reset it to the shooter.
  if (m.ball.x < PITCH.x - 40 || m.ball.x > PITCH.x + PITCH.w + 40 || m.ball.y < PITCH.y - 40 || m.ball.y > PITCH.y + PITCH.h + 40) {
    m.ball.reset(PITCH.x + PITCH.w * 0.3, PITCH.y + PITCH.h / 2);
    m.ball.owner = p;
  }
  if (m.drillTime <= 0 || m.drillScore >= m.drill.targets) {
    const passed = m.drillScore >= Math.ceil(m.drill.targets * 0.6);
    m.drillResult = { passed, score: m.drillScore, total: m.drill.targets };
    m.setPhase(PHASE.FULLTIME, passed ? 'DRILL PASSED!' : 'DRILL OVER', `${m.drillScore}/${m.drill.targets} targets — ${m.drill.label}`);
    m.sound.whistle(true);
  }
}
