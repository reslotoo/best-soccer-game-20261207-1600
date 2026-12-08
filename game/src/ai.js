// ai.js — CPU brains for teammates, opponents and goalkeepers.
// One job: decide where each uncontrolled player runs and when it shoots/passes.
import { PITCH, clamp, dist, angleTo, rand } from './config.js';

// Chip opportunity, shared by the carrier's chip choice and the chipper
// support run (ONE predicate, both consumers). doChip kicks power 430 with
// lift 320; gravity is 900 and airborne drag is heavy, so a lob travels
// only ~186px and its height at the goal line decides everything:
//   - too close: still above the bar (z>=46, goalCheck) -> sails over
//   - in-window: arrives 26<=z<46 -> too high to catch (canReceive needs
//     z<26), low enough to count -> a real scoring lob
//   - further: arrives low (z<26) -> the keeper catches it; past ~186px the
//     ball lands short and the keeper collects it.
// Calm window measured by simulating the game's own Ball.update, with
// boundary checks immediately inside/outside both thresholds (chip-sim.mjs):
// d=139 over the bar, d=140/141/151/152 GOAL, d=153 catchable -> [140, 152].
// Wind shifts AND widens/narrows the window (gusts push the ball while
// airborne): measured GOAL windows are wind -260 -> [155,171], -130 ->
// [148,161], 0 -> [140,152], +130 -> [133,142], +260 -> [126,132]
// (along-kick wind; tailwind carries the lob further before it drops, so
// both edges move out and the window widens). The predicate fits both
// edges linearly (lower 0.056/unit, upper 0.075/unit) and the sim
// re-validates the fitted bounds at all five wind strengths, in both
// attack directions: every checked point just inside a bound scores, just
// outside does not. Crosswind does NOT change eligibility: max lateral
// drift is ~9px at center aim, ~35px even aiming at the far post against
// a full 130 crosswind, inside the 62px goal mouth — so only windX is
// consumed. Keeper POSITION is deliberately not part of the predicate: he
// always reaches the crossing point (dive at sprint speed, ball takes
// 0.38-0.67s to the line), so his position cannot make a chip viable.
export function chipOpportunity(carrier, oppGoalX, oppGoalY, windX = 0) {
  const d = dist(carrier.x, carrier.y, oppGoalX, oppGoalY);
  const dir = Math.sign(oppGoalX - carrier.x) || 1;
  const along = windX * dir; // >0: tailwind, carries the lob further
  const lo = 140 + along * 0.056;
  const hi = 152 + along * 0.075;
  return d >= lo && d <= hi;
}

export function nearestFieldPlayer(players, team, ball) {
  let best = null, bd = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role !== 'field') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

export function keeperHome(team) {
  return team === 'home'
    ? { x: PITCH.x + 14, y: PITCH.y + PITCH.h / 2 }
    : { x: PITCH.x + PITCH.w - 14, y: PITCH.y + PITCH.h / 2 };
}

// Move a goalkeeper along its line, tracking the ball, rushing loose balls nearby,
// and diving at a fast shot heading for its goal.
export function keeperMove(p, ball, dt) {
  const home = keeperHome(p.team);
  const attackX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  let tx = home.x, ty = home.y;
  const goalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingAtGoal = !ball.owner && ballSpeed > 260 &&
    ((p.team === 'home' && ball.vx < -80) || (p.team === 'away' && ball.vx > 80));
  if (headingAtGoal) {
    // Dive: run to where the ball will cross the goal line.
    const t = Math.abs((goalX - ball.x) / (ball.vx || 1));
    ty = clamp(ball.y + ball.vy * t, PITCH.y + PITCH.h / 2 - 70, PITCH.y + PITCH.h / 2 + 70);
    tx = goalX + (p.team === 'home' ? 8 : -8);
    p.diving = true;                 // renderer stretches the body into a dive
    p.diveDir = Math.sign(ty - p.y) || 1;
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) { p.update(dt, dx / d, dy / d, true); return null; }
    p.update(dt, 0, 0, false);
    return null;
  }
  p.diving = false;
  if (!ball.owner && dBall < 190 && Math.abs(ball.x - attackX) > PITCH.w * 0.55) {
    tx = ball.x; ty = ball.y;   // rush a loose ball in the box
  } else {
    ty = clamp(ball.y, PITCH.y + PITCH.h / 2 - 58, PITCH.y + PITCH.h / 2 + 58);
    tx = home.x + (ball.x < PITCH.x + PITCH.w / 2 ? 0 : 0);
  }
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) p.update(dt, dx / d, dy / d, false);
  else p.update(dt, 0, 0, false);
  return null;
}

// Decide a field player's movement target + intent. Returns {ax, ay, wantShoot, wantPass, wantThrough}.
export function fieldDecision(p, players, ball, diff, time, wind = { x: 0, y: 0 }) {
  // A committed run dies the moment the opponent owns the ball.
  if (p.runTarget && ball.owner && ball.owner.team !== p.team) p.runTarget = null;
  const myGoalX = p.team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const oppGoalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const oppGoalY = PITCH.y + PITCH.h / 2;
  const hasBall = ball.owner === p;
  const teamHas = ball.owner && ball.owner.team === p.team;
  const dBall = dist(p.x, p.y, ball.x, ball.y);

  if (hasBall) {
    // Dribble toward goal, shoot when in range, pass when pressed.
    // The team's style shapes the choice: direct sides shoot early and thread
    // through-balls, chippers lob the keeper, patient sides only shoot close.
    const dGoal = dist(p.x, p.y, oppGoalX, oppGoalY);
    const nearestOpp = nearestOpponent(p, players);
    const pressed = nearestOpp && dist(p.x, p.y, nearestOpp.x, nearestOpp.y) < 70;
    const style = diff.style || 'direct';
    const shootRange = style === 'patient' ? 190 : style === 'chipper' ? 280 : 310;
    if (style === 'chipper' && chipOpportunity(p, oppGoalX, oppGoalY, wind.x) && Math.random() < 0.5 * diff.aiReact) {
      return { ax: 0, ay: 0, wantShoot: false, wantPass: false, wantThrough: false, wantChip: true };
    }
    if (dGoal < shootRange && Math.random() < 0.5 * diff.aiReact) {
      return { ax: 0, ay: 0, wantShoot: true, wantPass: false, wantThrough: false };
    }
    if (pressed && Math.random() < (style === 'patient' ? 0.75 : 0.6) * diff.aiReact) {
      return { ax: 0, ay: 0, wantShoot: false, wantPass: true, wantThrough: Math.random() < (style === 'direct' ? 0.6 : 0.4) };
    }
    const a = angleTo(p.x, p.y, oppGoalX + (p.team === 'home' ? -40 : 40), oppGoalY + Math.sin(time * 0.7 + p.number) * 60);
    return { ax: Math.cos(a), ay: Math.sin(a), wantShoot: false, wantPass: false, wantThrough: false };
  }

  if (teamHas) {
    // Off the ball: a committed supporting run. If the carrier is pressed, sprint
    // into the channel for a through-ball; otherwise hold a passing angle ahead.
    // A runTarget set by a give-and-go pass overrides the default lane.
    // League styles make the support OBSERVABLE: patient sides recycle (a mate
    // drops behind the carrier for a safe back-pass), direct sides always
    // threaten the forward channel with a sprinting runner.
    const carrier = ball.owner;
    if (p.runTarget) {
      const d = moveToward(p, p.runTarget.x, p.runTarget.y);
      d.sprint = true;
      return d;
    }
    const dir = p.team === 'home' ? 1 : -1;
    const style = diff.style || 'balanced';
    if (style === 'patient') {
      // Recycling option: drop behind the carrier, on the far side, for a safe
      // back-pass that restarts the move instead of forcing it forward.
      const rx = clamp(carrier.x - dir * 130, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const ry = clamp(carrier.y + (p.number === 7 ? 110 : -110), PITCH.y + 40, PITCH.y + PITCH.h - 40);
      return moveToward(p, rx, ry);
    }
    if (style === 'direct') {
      // Always threaten: sprint into the forward channel so the carrier's
      // through-ball has a runner to hit, pressed or not. The run target is
      // FIXED when assigned (a point 250px ahead of the carrier, shallow
      // angle) and followed with a sprint, so the runner actually gets AHEAD
      // of the dribbling carrier instead of chasing a receding diagonal.
      // When he arrives, a fresh point is picked ahead of the carrier again
      // (leapfrog runs). The top-of-branch runTarget follow drives him there.
      if (!p.runTarget) {
        p.runTarget = {
          x: clamp(carrier.x + dir * 250, PITCH.x + 30, PITCH.x + PITCH.w - 30),
          y: clamp(carrier.y + (p.number === 7 ? -80 : 80), PITCH.y + 40, PITCH.y + PITCH.h - 40),
        };
      }
      const d = moveToward(p, p.runTarget.x, p.runTarget.y);
      d.sprint = true;
      return d;
    }
    if (style === 'chipper') {
      // When the carrier has the lob on, crash toward a rebound/second-ball
      // spot near the goal mouth; if the keeper spills the chip, the
      // supporter is first to it. The trigger is the SAME chipOpportunity
      // predicate the carrier uses, so the supporter only commits when the
      // carrier actually has the lob available, plus the extra requirement
      // that the keeper does not already cover the rebound spot. Outside
      // the window, or when the keeper covers the spot, hold the lane below.
      const goalX = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
      const goalY = PITCH.y + PITCH.h / 2;
      const rx = clamp(goalX - dir * 120, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const ry = clamp(goalY + (p.number === 7 ? -110 : 110), PITCH.y + 40, PITCH.y + PITCH.h - 40);
      const keeper = players.find(q => q.team !== p.team && q.role === 'gk');
      const keeperCovers = keeper && dist(keeper.x, keeper.y, rx, ry) <= 90;
      if (chipOpportunity(carrier, goalX, goalY, wind.x) && !keeperCovers) {
        const d = moveToward(p, rx, ry);
        d.sprint = true;
        return d;
      }
    }
    const carrierPressed = nearestOpponent(carrier, players) &&
      dist(carrier.x, carrier.y, nearestOpponent(carrier, players).x, nearestOpponent(carrier, players).y) < 95;
    if (carrierPressed) {
      // Break into the channel behind the press for the through-ball.
      const runX = clamp(carrier.x + dir * 210, PITCH.x + 30, PITCH.x + PITCH.w - 30);
      const runY = clamp(carrier.y + (p.number === 7 ? -140 : 140), PITCH.y + 40, PITCH.y + PITCH.h - 40);
      const d = moveToward(p, runX, runY);
      d.sprint = true;
      return d;
    }
    const aheadX = clamp(carrier.x + dir * 170 * (p.number === 7 ? 1 : 0.6), PITCH.x + 30, PITCH.x + PITCH.w - 30);
    const laneY = clamp(carrier.y + (p.number === 7 ? -130 : 130), PITCH.y + 40, PITCH.y + PITCH.h - 40);
    return moveToward(p, aheadX, laneY);
  }

  // Defending: nearest chases, other cuts the passing lane / marks goal-side.
  const chaser = nearestFieldPlayer(players, p.team, ball);
  if (chaser === p) return moveToward(p, ball.x, ball.y, true);
  const midX = (ball.x + myGoalX) / 2;
  const markY = clamp(ball.y + (p.number === 7 ? 90 : -90), PITCH.y + 40, PITCH.y + PITCH.h - 40);
  return moveToward(p, midX, markY);
}

function nearestOpponent(p, players) {
  let best = null, bd = Infinity;
  for (const q of players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

function moveToward(p, tx, ty, sprint) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { ax: 0, ay: 0, wantShoot: false, wantPass: false, wantThrough: false };
  return { ax: dx / d, ay: dy / d, wantShoot: false, wantPass: false, wantThrough: false, sprint: !!sprint && d > 120 };
}

// Pick the best pass target: a teammate in space, preferring forward runs.
export function choosePassTarget(p, players) {
  let best = null, bestScore = -Infinity;
  for (const q of players) {
    if (q.team !== p.team || q === p || q.role !== 'field') continue;
    const forward = p.team === 'home' ? q.x - p.x : p.x - q.x;
    const d = dist(p.x, p.y, q.x, q.y);
    let score = forward * 0.8 - d * 0.25 + rand(0, 40);
    const opp = nearestOpponent(q, players);
    if (opp) score += dist(q.x, q.y, opp.x, opp.y) * 0.5;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

// A through-ball aims ahead of a running teammate, into the channel.
export function chooseThroughTarget(p, players, ball) {
  const t = choosePassTarget(p, players);
  if (!t) return null;
  const dir = p.team === 'home' ? 1 : -1;
  return { x: clamp(t.x + dir * 130, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: t.y, mate: t };
}
