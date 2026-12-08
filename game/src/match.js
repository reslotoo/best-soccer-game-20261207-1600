// match.js — the match state machine: kickoff, play, goals, set pieces, storm, clock.
// One job: own the score, the clock, the phase, and every restart.
import { PITCH, BALL_R, MATCH_SECONDS, STORM, DIFFICULTY, LEAGUE_OPPONENTS, clamp, dist, angleTo, rand, pick } from './config.js';
import { Ball, Player, resolveContacts } from './physics.js';
import { keeperMove, fieldDecision, nearestFieldPlayer, choosePassTarget, chooseThroughTarget } from './ai.js';
import { awardFreeKick as awardFreeKickImpl, placeForSetPiece as placeForSetPieceImpl, checkOutOfBounds as checkOutOfBoundsImpl, updateSetPiece as updateSetPieceImpl } from './setpieces.js';
import { startDrill as startDrillImpl, updateDrill as updateDrillImpl } from './drills.js';
import { updateStorm as updateStormImpl } from './storm.js';

export const PHASE = {
  MENU: 'menu', KICKOFF: 'kickoff', PLAY: 'play', GOAL: 'goal',
  THROW: 'throw', CORNER: 'corner', GOALKICK: 'goalkick', FREEKICK: 'freekick',
  PENALTY: 'penalty', FULLTIME: 'fulltime', DRILL: 'drill',
};

export class Match {
  constructor(sound) {
    this.sound = sound;
    this.ball = new Ball();
    this.players = [];
    this.phase = PHASE.MENU;
    this.phaseT = 0;
    this.score = { home: 0, away: 0 };
    this.clock = MATCH_SECONDS;      // seconds left
    this.overtime = false;
    this.mode = 'quick';             // quick | league | drill | versus
    this.difficulty = 'normal';
    this.twoPlayer = false;
    this.wind = { x: 0, y: 0, active: false, t: 0, nextIn: STORM.everySeconds };
    this.crowd = 0.45;               // 0..1 excitement, drives the stands
    this.banner = null;              // {text, sub, t}
    this.lastEvent = '';
    this.goalScorer = null;
    this.setPiece = null;           // {kind, team, x, y}
    this.stats = { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, fouls: { home: 0, away: 0 } };
    this.leagueRung = 0;
    this.drill = null;
    this.drillTargets = [];
    this.drillScore = 0;
    this.drillTime = 0;
    this.controlled = { home: null, away: null };
    this.kickoffTeam = 'home';
    this.shotCharge = 0;            // hold-to-charge shot power
    this.charging = false;
    this.buildTeams();
  }

  buildTeams() {
    this.players = [];
    const mk = (team, n, x, y, role) => {
      const p = new Player(team, role, x, y, n);
      this.players.push(p);
      return p;
    };
    const cy = PITCH.y + PITCH.h / 2;
    mk('home', 1, PITCH.x + 16, cy, 'gk');
    mk('home', 7, PITCH.x + PITCH.w * 0.42, cy - 110, 'field');
    mk('home', 9, PITCH.x + PITCH.w * 0.42, cy + 110, 'field');
    mk('away', 1, PITCH.x + PITCH.w - 16, cy, 'gk');
    mk('away', 7, PITCH.x + PITCH.w * 0.58, cy - 110, 'field');
    mk('away', 9, PITCH.x + PITCH.w * 0.58, cy + 110, 'field');
    this.controlled.home = this.players[1];
    this.controlled.home.controlled = true;
  }

  startMatch(mode, difficulty, twoPlayer) {
    this.mode = mode;
    this.difficulty = difficulty || 'normal';
    this.twoPlayer = !!twoPlayer;
    this.score = { home: 0, away: 0 };
    this.clock = MATCH_SECONDS;
    this.overtime = false;
    this.stats = { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, fouls: { home: 0, away: 0 } };
    this.crowd = 0.45;
    this.wind = { x: 0, y: 0, active: false, t: 0, nextIn: STORM.everySeconds };
    this.kickoffTeam = 'home';
    for (const p of this.players) { p.x = p.homeX; p.y = p.homeY; p.stamina = 100; p.vx = 0; p.vy = 0; }
    this.setPhase(PHASE.KICKOFF, 'Kick-off — EMBER FC to start');
  }

  startDrill(drill) { startDrillImpl(this, drill); }


  setPhase(phase, bannerText, bannerSub) {
    this.phase = phase;
    this.phaseT = 0;
    if (bannerText) this.banner = { text: bannerText, sub: bannerSub || '', t: 2.6 };
    else this.banner = null;
  }

  kickoff(team) {
    this.kickoffTeam = team;
    for (const p of this.players) { p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.stamina = Math.min(100, p.stamina + 15); }
    this.ball.reset(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
    const taker = team === 'home' ? this.players[1] : this.players[4];
    taker.x = PITCH.x + PITCH.w / 2 - (team === 'home' ? 26 : -26);
    taker.y = PITCH.y + PITCH.h / 2;
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    this.setPhase(PHASE.KICKOFF, team === 'home' ? 'Kick-off — EMBER FC' : 'Kick-off — ASH UNITED');
  }

  // ---- actions the controlled player (or AI) can take with the ball ----
  doPass(p) {
    const target = choosePassTarget(p, this.players);
    if (!target) return false;
    const a = angleTo(p.x, p.y, target.x, target.y);
    const d = dist(p.x, p.y, target.x, target.y);
    this.ball.kick(a, 420 + d * 0.9, 0, 0);
    this.ball.noCatchPlayer = p;
    this.ball.lastTouch = p;
    p.kickAnim = 0.6;
    // Give-and-go: the passer keeps running into space for a return pass.
    const dir = p.team === 'home' ? 1 : -1;
    p.runTarget = { x: clamp(p.x + dir * 190, PITCH.x + 30, PITCH.x + PITCH.w - 30), y: clamp(p.y + (p.number === 7 ? -90 : 90), PITCH.y + 40, PITCH.y + PITCH.h - 40) };
    this.stats.passes[p.team]++;
    this.sound.pass();
    return true;
  }
  doThrough(p) {
    const t = chooseThroughTarget(p, this.players, this.ball);
    if (!t) return this.doPass(p);
    const a = angleTo(p.x, p.y, t.x, t.y);
    this.ball.kick(a, 640, 6, 0);
    this.ball.noCatchPlayer = p;
    this.ball.lastTouch = p;
    p.kickAnim = 0.6;
    const dir = p.team === 'home' ? 1 : -1;
    p.runTarget = { x: clamp(p.x + dir * 150, PITCH.x + 30, PITCH.x + PITCH.w - 30), y: p.y };
    this.stats.passes[p.team]++;
    this.sound.pass();
    return true;
  }
  doShoot(p, power, curl) {
    const gx = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2 + rand(-34, 34);
    const a = angleTo(p.x, p.y, gx, gy);
    const lift = power > 0.75 ? rand(120, 220) : rand(30, 90);
    this.ball.kick(a, 520 + power * 420, lift, curl * 260);
    this.ball.noCatchPlayer = p;
    this.ball.lastTouch = p;
    p.kickAnim = 0.6;
    this.stats.shots[p.team]++;
    this.sound.kick(0.6 + power * 0.4);
    return true;
  }
  doChip(p) {
    const gx = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2 + rand(-26, 26);
    const a = angleTo(p.x, p.y, gx, gy);
    this.ball.kick(a, 430, 320, 0);
    this.ball.noCatchPlayer = p;
    this.ball.lastTouch = p;
    p.kickAnim = 0.6;
    this.stats.shots[p.team]++;
    this.sound.kick(0.7);
    return true;
  }
  // A hard tackle: win the ball cleanly, or foul and concede a free kick.
  doTackle(p) {
    if (p.tackleCd > 0 || p.stumble > 0) return;
    p.tackleCd = 0.9;
    const b = this.ball;
    if (b.owner && b.owner.team !== p.team && dist(p.x, p.y, b.owner.x, b.owner.y) < 52) {
      if (Math.random() < 0.62) {
        b.owner = p; b.lastTouch = p;      // clean steal
        this.sound.pass();
      } else {
        b.owner.stumble = 0.7;
        this.awardFreeKick(b.owner.team, b.owner.x, b.owner.y, p);
      }
      return;
    }
    // Lunging at thin air: stumble, and a foul if you clip the carrier.
    p.stumble = 0.45;
  }
  awardFreeKick(team, x, y, fouler) { awardFreeKickImpl(this, team, x, y, fouler); }

  inBox(x, y, defendingTeam) {
    const boxX = defendingTeam === 'home' ? PITCH.x : PITCH.x + PITCH.w - PITCH.boxW;
    return x >= boxX && x <= boxX + PITCH.boxW && Math.abs(y - (PITCH.y + PITCH.h / 2)) < PITCH.boxH / 2;
  }
  placeForSetPiece() { placeForSetPieceImpl(this); }


  // League rungs carry their own opponent profile (pressing, depth, base tier).
  leagueDiff() {
    if (this.mode !== 'league') return null;
    const opp = LEAGUE_OPPONENTS[this.leagueRung];
    const base = DIFFICULTY[opp.diff];
    return { ...base, aiSpeed: base.aiSpeed * opp.press, aiReact: Math.min(1, base.aiReact * opp.press), aiShot: base.aiShot, style: opp.style };
  }
  leagueOpponentName() {
    return this.mode === 'league' ? LEAGUE_OPPONENTS[this.leagueRung].name : '';
  }

  // A goalkeeper claiming a fast ball is a save: flash it, lift the crowd.
  onSave(p, speed) {
    this.saveFlash = { text: 'SAVED!', sub: `${p.team === 'home' ? 'EMBER FC' : 'ASH UNITED'} keeper holds a ${Math.round(speed)} bullet`, t: 1.4 };
    this.crowd = Math.min(1, this.crowd + 0.2);
    this.sound.bounce();
  }

  // ---- per-frame update ----
  update(dt, input, diff) {
    diff = this.leagueDiff() || diff;
    this.phaseT += dt;
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
    if (this.saveFlash) { this.saveFlash.t -= dt; if (this.saveFlash.t <= 0) this.saveFlash = null; }
    this.crowd = Math.max(0.25, Math.min(1, this.crowd - dt * 0.012));

    if (this.phase === PHASE.PLAY || this.phase === PHASE.KICKOFF) this.updatePlay(dt, input, diff);
    else if (this.phase === PHASE.GOAL) {
      this.updateCelebration(dt);
      if (this.phaseT > 2.8) {
        if (this.overtimeWon) this.fullTime();
        else this.kickoff(this.kickoffTeam);
      }
    }
    else if ([PHASE.THROW, PHASE.CORNER, PHASE.GOALKICK, PHASE.FREEKICK, PHASE.PENALTY].includes(this.phase)) this.updateSetPiece(dt, input, diff);
    else if (this.phase === PHASE.DRILL) this.updateDrill(dt, input, diff);
    // MENU / FULLTIME: the ball rests, embers drift (render handles it).
  }

  updatePlay(dt, input, diff) {
    if (this.phase === PHASE.KICKOFF && this.phaseT > 0.9) this.setPhase(PHASE.PLAY, null);
    // Clock runs only in open play.
    if (this.phase === PHASE.PLAY) {
      this.clock -= dt;
      if (this.clock <= 0) {
        if (this.score.home === this.score.away && OVERTIME_GOLDEN_GOAL && !this.overtime) {
          this.overtime = true; this.clock = 60;
          this.setPhase(PHASE.PLAY, 'GOLDEN GOAL', 'Next goal wins the cup');
          this.sound.whistle(false);
        } else return this.fullTime();
      }
    }
    this.updateStorm(dt);
    this.updateControlled(dt, input, diff);
    this.updateAI(dt, diff);
    this.ball.update(dt, this.wind);
    this.ball.clampToPitch();
    resolveContacts(this.players, this.ball, (p, s) => this.onSave(p, s));
    this.checkGoal();
    this.checkOutOfBounds();
    this.checkFoulTackle(input);
    this.autoSwitchControl();
  }

  updateStorm(dt) { updateStormImpl(this, dt); }


  updateControlled(dt, input, diff) {
    // Player 1 always drives the home side; player 2 (if any) drives away.
    this.drivePlayer(this.controlled.home, input, 'p1', diff, dt);
    if (this.twoPlayer && this.controlled.away) this.drivePlayer(this.controlled.away, input, 'p2', diff, dt);
  }

  drivePlayer(p, input, slot, diff, dt) {
    if (!p) return;
    const keys = slot === 'p1'
      ? { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', pass: 'KeyJ', shoot: 'KeyK', sprint: 'ShiftLeft', through: 'KeyL', tackle: 'KeyX', switch: 'KeyC', chip: 'KeyU' }
      : { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', pass: 'Comma', shoot: 'Period', sprint: 'ShiftRight', through: 'Slash', tackle: 'KeyM', switch: 'KeyN', chip: 'KeyI' };
    const ax = input.axis(keys);
    const sprint = input.held(keys.sprint);
    // Give-and-go: with no movement key held, drift toward the run target
    // set by your own pass, so the return ball finds you in space.
    // The run dies the moment the opponent wins the ball.
    if (p.runTarget && this.ball.owner && this.ball.owner.team !== p.team) p.runTarget = null;
    let mx = ax.x, my = ax.y;
    if (mx === 0 && my === 0 && p.runTarget) {
      const dx = p.runTarget.x - p.x, dy = p.runTarget.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 10) { mx = dx / d; my = dy / d; }
    }
    p.update(dt, mx, my, sprint);
    if (this.ball.owner !== p) return;
    // With the ball: pass / through / shoot (hold K to charge + curl with A/D) / chip.
    if (input.wasPressed(keys.pass)) this.doPass(p);
    else if (input.wasPressed(keys.through)) this.doThrough(p);
    else if (input.wasPressed(keys.chip)) this.doChip(p);
    else if (input.held(keys.shoot)) {
      this.charging = true;
      this.shotCharge = Math.min(1, this.shotCharge + 0.02);
      this.shotCurl = (input.held(keys.left) ? -1 : 0) + (input.held(keys.right) ? 1 : 0);
    } else if (this.charging) {
      this.charging = false;
      this.doShoot(p, Math.max(0.35, this.shotCharge), this.shotCurl || 0);
      this.shotCharge = 0;
    }
    if (input.wasPressed(keys.tackle)) this.doTackle(p);
    // Mouse: click shoots toward the cursor when you own the ball.
    if (input.mouse.clicked && this.ball.owner === p) {
      const a = angleTo(p.x, p.y, input.mouse.clickX, input.mouse.clickY);
      const gx = p.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
      if (Math.abs(input.mouse.clickX - gx) < 160) this.doShoot(p, 0.8, 0);
      else { this.ball.kick(a, 560, 0, 0); this.ball.noCatchPlayer = p; this.ball.lastTouch = p; this.stats.passes[p.team]++; this.sound.pass(); }
    }
  }

  updateAI(dt, diff) {
    const d = diff || { aiSpeed: 0.95, aiReact: 0.8, aiShot: 0.7 };
    for (const p of this.players) {
      if (p.controlled) continue;
      if (p.role === 'gk') { keeperMove(p, this.ball, dt); continue; }
      const dec = fieldDecision(p, this.players, this.ball, d, this.phaseT, this.wind);
      p.update(dt, dec.ax, dec.ay, dec.sprint);
      if (this.ball.owner === p) {
        if (dec.wantShoot) this.doShoot(p, rand(0.55, 0.95), rand(-0.5, 0.5));
        else if (dec.wantChip) this.doChip(p);
        else if (dec.wantThrough) this.doThrough(p);
        else if (dec.wantPass) this.doPass(p);
      }
    }
    // Note: the away side's nearest field player is driven by the loop above
    // like every other uncontrolled player; there is no second branch for it
    // (an earlier version drove it twice per frame, doubling its speed).
  }

  autoSwitchControl() {
    // Control passes to the home field player nearest the ball when it is loose
    // or when the opponent owns it; the switch key forces it.
    const cur = this.controlled.home;
    if (!cur) return;
    const best = nearestFieldPlayer(this.players, 'home', this.ball);
    const ballLoose = !this.ball.owner || this.ball.owner.team !== 'home';
    if (!this.charging && best && best !== cur && ballLoose && dist(best.x, best.y, this.ball.x, this.ball.y) < dist(cur.x, cur.y, this.ball.x, this.ball.y) - 60) {
      cur.controlled = false;
      best.controlled = true;
      this.controlled.home = best;
    }
    if (!this.twoPlayer) {
      const awayBest = nearestFieldPlayer(this.players, 'away', this.ball);
      if (awayBest && awayBest !== this.controlled.away) {
        if (this.controlled.away) this.controlled.away.controlled = false;
        this.controlled.away = awayBest;
      }
    }
  }

  checkGoal() {
    const scorer = this.ball.goalCheck();
    if (!scorer) return;
    const scoringTeam = scorer; // 'home' means the home team scored (right goal)
    this.score[scoringTeam]++;
    this.goalScorer = this.ball.lastTouch;
    this.crowd = 1;
    this.lastEvent = `GOAL ${this.score.home}-${this.score.away}`;
    this.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
    this.sound.goalCheer();
    this.setPhase(PHASE.GOAL, 'GOAL!', `${scoringTeam === 'home' ? 'EMBER FC' : 'ASH UNITED'} — ${this.score.home} : ${this.score.away}`);
    if (this.overtime) {
      this.banner = { text: 'GOLDEN GOAL!', sub: `${scoringTeam === 'home' ? 'EMBER FC' : 'ASH UNITED'} win the cup`, t: 2.8 };
      this.overtimeWon = scoringTeam;
    }
  }

  checkOutOfBounds() { checkOutOfBoundsImpl(this); }


  checkFoulTackle(input) {
    // Human tackle key is handled in drivePlayer; AI fouls are rare and handled
    // in doTackle. Nothing extra needed here — kept for the outline.
  }

  updateSetPiece(dt, input, diff) { updateSetPieceImpl(this, dt, input, diff); }


  updateCelebration(dt) {
    // Players drift toward the scorer; the crowd stays at full roar.
    this.crowd = 1;
    this.ball.update(dt, this.wind);
    for (const p of this.players) {
      if (this.goalScorer && p.team === this.goalScorer.team && p.role === 'field') {
        const dx = this.goalScorer.x - p.x, dy = this.goalScorer.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 40) p.update(dt, dx / d, dy / d, false);
        else p.update(dt, 0, 0, false);
      } else p.update(dt, 0, 0, false);
    }
  }

  updateDrill(dt, input, diff) { updateDrillImpl(this, dt, input, diff); }


  fullTime() {
    this.clock = 0;
    const winner = this.score.home > this.score.away ? 'home' : this.score.away > this.score.home ? 'away' : null;
    if (this.overtimeWon) this.fullTimeWinner = this.overtimeWon;
    else this.fullTimeWinner = winner;
    if (this.mode === 'league' && winner === 'home') this.leagueRung = Math.min(7, this.leagueRung + 1);
    this.setPhase(PHASE.FULLTIME, winner ? `${winner === 'home' ? 'EMBER FC WIN!' : 'ASH UNITED WIN!'}` : 'FULL TIME — DRAW', `${this.score.home} : ${this.score.away} — press R to play again`);
    this.sound.whistle(true);
  }

  clockText() {
    const total = Math.max(0, Math.ceil(this.clock));
    const m = Math.floor(total / 60), s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${this.overtime ? ' GG' : ''}`;
  }
}
