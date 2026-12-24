// Deep-water gravity waves. Units are metres, seconds and radians. Use the
// same phases in JS and GLSL so the water and the buoyancy samples agree.
export const gravity = 9.81;
const waveTrain = [
  [13.1, 0.068, 0.78, -0.41],
  [7.35, 0.054, -0.59, -0.82],
  [4.5, 0.028, 0.35, 0.8],
  [2.72, 0.016, 0.72, -0.9],
  [1.59, 0.009, 0.3, 0.6],
].map(([length, a, x, z]) => {
  const k = (Math.PI * 2) / length,
    q = k / Math.hypot(x, z);
  return { kx: x * q, kz: z * q, a, w: Math.sqrt(gravity * k) };
});
export const surge = { value: 0 };
export function setSurge(n) {
  surge.value = Math.max(0, Math.min(1, n));
}
export function height(x, z, t) {
  let h = 0;
  for (const w of waveTrain) h += w.a * Math.sin(w.kx * x + w.kz * z - w.w * t);
  return h * (1 + surge.value * 1.8) + surge.value * 0.22;
}
export const surfaceGLSL = `
uniform float surge;
vec3 waveField(vec2 p,float clock){
 vec3 v=vec3(0.0);
 ${waveTrain
   .map(
     ({ kx, kz, a, w }) => `{
 vec2 k=vec2(${kx},${kz});
 float arg=dot(p,k)-${w}*clock;
 v+=vec3(sin(arg),k*cos(arg))*${a};
 }`,
   )
   .join('\n')}
 return v*(1.0+surge*1.8)+vec3(surge*.22,0.,0.);
}`;
export const dynamics = () => ({
  y: 0,
  roll: 0,
  pitch: 0,
  vy: 0,
  vroll: 0,
  vpitch: 0,
  drift: 0,
  rudder: 0,
  yawRate: 0,
  accel: 0,
  hit: 0,
  load: 0,
});
// A freight case displaces a larger fraction of a skiff than of the cutter.
export function massRatio(b) {
  return 1 + (b.freight || 0) * (b.scale < 1 ? 0.22 : 0.16);
}
// The six buoyancy stations form three independent modes by symmetry.
// Sample their wave heights once at mid-frame and integrate the hull springs
// at <= 10 ms. This avoids 8x wave evaluations per boat on slow frames.
export function floatHull(b, t, dt) {
  const cos = Math.cos(b.yaw),
    sin = Math.sin(b.yaw);
  const span = b.scale || 1,
    beam = 1.28 * span,
    reach = 2.55 * span;
  let lift = 0,
    roll = 0,
    pitch = 0;
  for (let x = -beam; x <= beam; x += 2 * beam)
    for (let z = -reach; z <= reach; z += reach) {
      const h = height(b.x + x * cos - z * sin, b.z + x * sin + z * cos, t - dt * 0.5);
      lift += h;
      pitch -= h * z;
      roll += h * x;
    }
  const load = b.freight || 0,
    mass = massRatio(b);
  const draft = load * (span < 1 ? 0.06 : 0.04);
  // Cases sit aft in the cutter and forward in a skiff. A single case is
  // stowed on the port side, the second balances it across the keel.
  const trim = load * (span < 1 ? -0.012 : 0.009);
  const list = load === 1 ? 0.009 / span : 0;
  const n = Math.max(1, Math.ceil(dt * 100)),
    step = dt / n;
  const pitchStiffness = (4 * reach * reach) / (25.9 * span * span);
  const rollStiffness = (6 * beam * beam) / (10 * span * span);
  const targetPitch = pitch / (4 * reach * reach) + trim;
  const targetRoll = roll / (6 * beam * beam) + list;
  for (let i = 0; i < n; i++) {
    b.vy += (step / mass) * (58 * (lift / 6 - draft - b.y) - 8.4 * b.vy + Math.abs(b.speed) * 0.16);
    b.vpitch +=
      (step / mass) *
      (pitchStiffness * (58 * (targetPitch - b.pitch) - 8.4 * b.vpitch) + b.accel * 0.18 + b.speed * 0.11);
    b.vroll +=
      (step / mass) *
      (rollStiffness * (58 * (targetRoll - b.roll) - 8.4 * b.vroll) +
        b.speed * b.yawRate * (0.84 + load * 0.08));
    b.y += step * b.vy;
    b.roll += step * b.vroll;
    b.pitch += step * b.vpitch;
  }
}
export function driveHull(b, throttle, helm, dt, brake) {
  const aim = brake ? 0 : throttle;
  b.load += (aim - b.load) * (1 - Math.exp(-dt * (brake ? 15 : 4.6)));
  b.rudder += (helm - b.rudder) * (1 - Math.exp(-dt * 10));
  const old = b.speed,
    mass = massRatio(b);
  const drag = 0.22 * b.speed + 0.038 * Math.abs(b.speed) * b.speed;
  const thrust = b.load * (b.load > 0 ? 7.4 : 2.8) * (b.engine ? 1.35 : 1);
  b.speed +=
    (dt / mass) *
    (thrust -
      drag * (1 + (mass - 1) * 0.32) -
      b.speed * (brake ? 4.3 : 0) -
      0.09 * b.speed * Math.abs(b.rudder));
  b.accel = Math.max(-10, Math.min(9, (b.speed - old) / Math.max(0.0001, dt)));
  const rate = b.rudder * (1.37 - 0.043 * Math.abs(b.speed));
  b.yawRate += (rate - b.yawRate) * (1 - Math.exp((-dt * 11) / mass));
  b.yaw += b.yawRate * dt;
  // Lateral velocity lags the heading in a turn. Local positive X is starboard.
  b.drift += (-b.speed * b.yawRate - (3.6 / mass) * b.drift) * dt;
  b.hit *= Math.exp(-dt * 7);
  return [
    dt * (Math.sin(b.yaw) * b.speed + Math.cos(b.yaw) * b.drift),
    dt * (-Math.cos(b.yaw) * b.speed + Math.sin(b.yaw) * b.drift),
  ];
}
