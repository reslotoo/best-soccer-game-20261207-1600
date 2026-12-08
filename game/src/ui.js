// ui.js — menus, pause, restarts and the scene hooks the screenshots use.
// One job: turn keys into menu choices; the match owns the game itself.
import { PHASE } from './match.js';
import { DIFFICULTY, DRILLS } from './config.js';

export class Ui {
  constructor(match, sound) {
    this.match = match;
    this.sound = sound;
    this.menuSel = 0;
    this.menuOpen = false;      // pause menu
    this.difficulty = 'normal';
    this.drillSel = 0;
    this.showingDrills = false;
    this.menuItems = this.buildMenuItems();
  }

  buildMenuItems() {
    return [
      { id: 'quick', label: '▶  QUICK MATCH — Ember FC vs Ash United (3:00)' },
      { id: 'league', label: '🏆  LEAGUE LADDER — climb 8 rungs to Ashfall Champion' },
      { id: 'versus', label: '👥  2P VERSUS — P1 WASD vs P2 Arrows, same keyboard' },
      { id: 'drills', label: '🎯  DRILLS — 24 trials: shooting, passing, free kicks' },
      { id: 'diff', label: `⚙  DIFFICULTY — ${DIFFICULTY[this.difficulty].name} (Enter to change)` },
    ];
  }

  refreshMenu() { this.menuItems = this.buildMenuItems(); }

  // Menu keyboard. Returns true when a key was consumed as a menu key.
  handleMenuKey(input) {
    const m = this.match;
    if (m.phase === PHASE.MENU) {
      if (this.showingDrills) return this.handleDrillListKey(input);
      if (input.wasPressed('ArrowUp') || input.wasPressed('KeyW')) { this.menuSel = (this.menuSel + this.menuItems.length - 1) % this.menuItems.length; this.sound.click(); return true; }
      if (input.wasPressed('ArrowDown') || input.wasPressed('KeyS')) { this.menuSel = (this.menuSel + 1) % this.menuItems.length; this.sound.click(); return true; }
      if (input.wasPressed('Enter') || input.wasPressed('Space')) { this.activateMenuItem(); return true; }
      return false;
    }
    if (this.menuOpen) {
      if (input.wasPressed('Escape')) { this.menuOpen = false; return true; }
      if (input.wasPressed('KeyR')) { this.menuOpen = false; m.startMatch(m.mode, this.difficulty, m.twoPlayer); return true; }
      if (input.wasPressed('KeyQ')) { this.menuOpen = false; m.phase = PHASE.MENU; m.setPhase(PHASE.MENU, null); return true; }
      return false;
    }
    if (input.wasPressed('Escape')) { this.menuOpen = true; this.sound.click(); return true; }
    if (input.wasPressed('KeyR') && (m.phase === PHASE.FULLTIME || m.phase === PHASE.PLAY || m.phase === PHASE.KICKOFF)) {
      m.startMatch(m.mode, this.difficulty, m.twoPlayer); return true;
    }
    if (input.wasPressed('KeyM')) { this.sound.muted = !this.sound.muted; return true; }
    return false;
  }

  handleDrillListKey(input) {
    if (input.wasPressed('ArrowUp') || input.wasPressed('KeyW')) { this.drillSel = (this.drillSel + DRILLS.length - 1) % DRILLS.length; this.sound.click(); return true; }
    if (input.wasPressed('ArrowDown') || input.wasPressed('KeyS')) { this.drillSel = (this.drillSel + 1) % DRILLS.length; this.sound.click(); return true; }
    if (input.wasPressed('Enter') || input.wasPressed('Space')) {
      this.showingDrills = false;
      this.match.startDrill(DRILLS[this.drillSel]);
      this.sound.whistle(false);
      return true;
    }
    if (input.wasPressed('Escape')) { this.showingDrills = false; this.refreshMenu(); return true; }
    return false;
  }

  activateMenuItem() {
    const item = this.menuItems[this.menuSel];
    const m = this.match;
    this.sound.click();
    if (item.id === 'quick') m.startMatch('quick', this.difficulty, false);
    else if (item.id === 'league') m.startMatch('league', this.difficulty, false);
    else if (item.id === 'versus') m.startMatch('versus', this.difficulty, true);
    else if (item.id === 'drills') { this.showingDrills = true; }
    else if (item.id === 'diff') {
      this.difficulty = this.difficulty === 'easy' ? 'normal' : this.difficulty === 'normal' ? 'hard' : 'easy';
      this.refreshMenu();
    }
  }

  // Drill picker overlay: drawn by the renderer through this state.
  drillListLines() {
    return DRILLS.map((d, i) => `${i === this.drillSel ? '▶ ' : '   '}${d.family} ${d.level} — ${d.label} (${d.targets} targets, ${d.time}s)`);
  }
}
