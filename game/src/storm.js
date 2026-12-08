// storm.js — the ash-storm weather system: warning, wind, gusts.
// One job: own the storm lifecycle. Match delegates; it never schedules wind itself.
import { STORM, rand } from './config.js';

export function updateStorm(m, dt) {
  if (m.wind.active) {
    m.wind.t -= dt;
    const s = Math.sin(m.wind.t * 2.2) * 0.4 + 0.6;
    m.wind.x = m.wind.dirX * STORM.maxWind * s;
    m.wind.y = m.wind.dirY * STORM.maxWind * s * 0.5;
    if (m.wind.t <= 0) { m.wind.active = false; m.wind.x = 0; m.wind.y = 0; m.wind.nextIn = STORM.everySeconds; }
  } else {
    m.wind.nextIn -= dt;
    if (m.wind.nextIn <= STORM.warningSeconds && !m.wind.warned) {
      m.wind.warned = true;
      const a = rand(0, Math.PI * 2);
      m.wind.dirX = Math.cos(a); m.wind.dirY = Math.sin(a);
    }
    if (m.wind.nextIn <= 0) {
      m.wind.active = true; m.wind.t = STORM.durationSeconds;
      m.wind.warned = false;
      m.banner = { text: 'ASH STORM!', sub: 'Wind bends every ball', t: 2.6 };
      m.sound.stormRumble();
    }
  }
}
