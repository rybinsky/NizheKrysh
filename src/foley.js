import { footstep } from './sound.js';
import { breeze } from './weather.js';
import { drive, swimCycle } from './swim.js';
import { MathUtils } from 'three';

const { clamp, lerp, smoothstep } = MathUtils;
const states = new WeakMap();

// Two contacts per cycle of the retargeted walk (31 frames) and run (21).
// Match the blend in actors.move even when the body is hidden in first person.
function contactsPerSecond(speed) {
  return (
    2 *
    lerp(
      clamp(speed / 1.52, 0.42, 1.49) * (30 / 31),
      clamp(speed / 4, 0.6, 1.31) * (30 / 21),
      smoothstep(speed, 1.85, 3.72),
    )
  );
}

export function foley(p, dt, indoor) {
  if (!(dt > 0)) return;
  let state = states.get(p);
  if (!state) {
    state = { phase: 0, land: -1, roll: -1, rest: 0 };
    states.set(p, state);
  }
  const lastRoll = state.roll,
    lastLand = state.land;
  state.roll = p.roll?.u ?? -1;
  state.land = p.landPower > 0 ? p.landTime : -1;
  state.rest = Math.max(0, state.rest - dt);
  const before = state.phase;
  state.phase = 0;
  if (p.driving || p.transition || p.hp <= 0) return;
  if (p.splash > 0) {
    footstep('water', clamp(0.44 + p.splash * 0.56, 0.4, 1.28), 0, 'splash');
    state.rest = 0.36;
    return;
  }
  if (p.swimming) {
    // Entry alternates every half cycle, exactly as in wake.js.
    const phase = swimCycle(breeze.time.value, p.stepPhase);
    const prev = phase - dt * (2.1 + p.speed * 1.36 * 0.78);
    if (p.speed > 0.33 && !state.rest && Math.floor(phase / Math.PI) !== Math.floor(prev / Math.PI))
      footstep('water', drive(p.speed) * (0.44 + p.speed * 0.066));
    return;
  }
  if (!p.grounded) return;
  const surface = indoor ? 'boards' : p.y >= 0.66 && p.y < 1.24 ? 'pier' : 'concrete';
  const wet = indoor ? 0 : breeze.squall.value;
  if (p.roll) {
    // Shoulders, pack and boot. When a frame spans several contacts the
    // latest one wins, avoiding a burst of sounds after a long stall.
    const prev = lastRoll > state.roll ? -1 : lastRoll;
    if (state.roll >= 0.76 && prev < 0.76) footstep(surface, 0.69, wet);
    else if (state.roll >= 0.4 && prev < 0.4) footstep(surface, 0.72, wet, 'land');
    else if (state.roll >= 0.13 && prev < 0.13) footstep(surface, 0.89, wet, 'roll');
    return;
  }
  if (state.land >= 0 && (lastLand < 0 || lastLand > state.land)) {
    footstep(surface, 0.53 + 0.62 * p.landPower, wet, 'land');
    state.rest = 0.145;
    return;
  }
  if (state.rest || !(p.speed > 0.34)) return;
  const next = before + dt * contactsPerSecond(p.speed);
  state.phase = next % 1;
  if (next >= 1) {
    const strength = (1 - 0.62 * (p.duck || 0)) * clamp(0.29 + 0.11 * p.speed, 0.35, 0.94);
    footstep(surface, strength, wet);
  }
}
