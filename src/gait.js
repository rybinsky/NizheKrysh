import { clamp } from './route.js';

export const sprintSpeed = 7.6;
const reserve = 24;

// Ease into a sustainable pace before the player runs out of breath.
// Leave enough stamina for a roll on arrival, even after a long crossing.
export function targetPace(p, input, sprint) {
  const boost = clamp((p.energy - reserve) / 28, 0, 1);
  if (p.swimming) return sprint ? 3.05 + 0.95 * boost : 2.55;
  if (p.crouch) return 1.38;
  if (input.aim) return 1.78;
  if (input.melee) return 2.3;
  if (input.indoor) return sprint ? 4.1 + 1.3 * boost : 3.35;
  return sprint ? sprintSpeed - 2 * (1 - boost) : 4.45;
}

export function exertion(p, dt, moving, sprint, distance, pace) {
  const supply = (p.water ? 1.25 : 1) * (p.thirst < 15 ? 0.45 : 1);
  if (sprint && distance > 0.35 * dt) {
    if (p.energy > reserve)
      p.energy = Math.max(reserve, p.energy - ((p.swimming ? 6.5 : 3.8) * distance) / pace);
    else p.energy = Math.min(reserve, p.energy + 4 * dt * supply);
  } else p.energy = Math.min(100, p.energy + (moving ? 8 : 17) * supply * dt);
}

// Cycles per second, two footfalls per cycle. Above a fast jog, let both
// step length and cadence grow instead of playing a walk at sprint speed.
export function cadence(speed) {
  const walk = Math.min(speed / 1.57, 1.36);
  const run = 1.34 + 0.145 * Math.max(0, speed - 2.8);
  const u = clamp((speed - 1.85) / 1.87, 0, 1);
  return walk + (Math.min(run, 2.14) - walk) * u * u * (3 - 2 * u);
}

// The captured runner's boot travels back at 2.3 m/cycle during stance.
// Compress the support phase to keep the foot planted at higher speeds.
// Leave the additional time in flight, centred between the two contacts.
export function runPhase(phase, speed) {
  const rate = Math.max(1, cadence(speed));
  const stretch = clamp(speed / (2.3 * rate) - 1, 0, 0.72);
  const step = 4 * Math.PI;
  return (phase + 1 + (stretch * Math.sin((phase - 0.06) * step)) / step) % 1;
}

// Render inertia is separate from travel speed. The physical stride clock
// stops at a barrier, but the captured upper body takes time to settle.
export function gaitBlend() {
  let velocity = 0;
  return {
    run: 0,
    speed: 0,
    dt: 0,
    update(speed, dt) {
      const x = clamp((speed - 2.25) / 2.45, 0, 1);
      const target = x * x * (3 - 2 * x);
      this.dt = dt;
      const rate = 34;
      const error = this.run - target;
      const impulse = (velocity + rate * error) * dt;
      const decay = Math.exp(-rate * dt);
      velocity = (velocity - rate * impulse) * decay;
      this.run = target + (error + impulse) * decay;
      if (Math.abs(this.run - target) < 0.00001 && Math.abs(velocity) < 0.001) this.run = target;
      if (speed >= 2.25 || !this.run) this.speed = speed;
    },
  };
}
