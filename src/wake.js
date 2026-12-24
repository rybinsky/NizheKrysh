import * as T from 'three';
import { armStroke, swimCycle, drive } from './swim.js';
import { height, gravity, surfaceGLSL, surge } from './hydrodynamics.js';
import { breeze } from './weather.js';
import { roll } from './model.js';
export function wakes(scene) {
  // Per-particle world positions: successive turns leave independent ribbons
  // of foam. Spray is ballistic until it falls back onto the moving surface.
  const N = 5800,
    geo = new T.BufferGeometry();
  const pts = new Float32Array(N * 3),
    attr = new Float32Array(N * 3),
    drift = new Float32Array(N * 4);
  geo.setDrawRange(0, 0);
  geo.setAttribute('position', new T.BufferAttribute(pts, 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('data', new T.BufferAttribute(attr, 3).setUsage(T.DynamicDrawUsage));
  const foam = new T.ShaderMaterial({
    uniforms: { surge, night: breeze.darkness, uTime: { value: 0 }, pixels: { value: 800 } },
    transparent: true,
    depthWrite: false,
    vertexShader:
      surfaceGLSL +
      `
 varying float slope;attribute vec3 data;uniform float pixels,uTime;varying vec3 info;
 void main(){
  vec3 p=position;info=data;
  if(data.z<.5)p.y=waveField(p.xz,uTime).x+.022;
  vec4 m=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*m;
  slope=clamp(cameraPosition.y/max(1.,length(m.xyz)),.12,.94);
  gl_PointSize=clamp(pixels*data.y/-m.z,1.,data.z>.5&&data.z<1.5?12.:160.);
  if(data.z>.5&&data.z<1.5)info.x*=smoothstep(.12,.62,-m.z);
  if(data.x<=0.)gl_Position=vec4(2.,2.,2.,1.);
 }`,
    fragmentShader: `varying vec3 info;varying float slope;uniform float night;
 void main(){
 vec2 uv=gl_PointCoord-.5;
 // Flatten foam onto the surface, retaining round airborne spray.
 if(info.z<.5)uv.y/=slope;else if(info.z<1.5)uv.x*=1.55;
 float d=length(uv);
 if(d>.5)discard;
 float dotNoise=fract(sin(dot(floor(gl_PointCoord*25.),vec2(127.1,311.7)))*43758.545);
 float bubbles=sin(uv.y*29.+sin(uv.x*16.))*cos(uv.x*21.+uv.y*5.);
 float f=(1.-smoothstep(.08,.5,d))*(.53+.59*dotNoise);
 if(info.z<.5)f*=smoothstep(-.55,.86,bubbles+dotNoise*.74);
 vec3 color=mix(vec3(.52,.79,.74),vec3(1.,.992,.9),min(1.,info.x*1.23));
 if(info.z>1.5)color=vec3(.21,.232,.236);
 gl_FragColor=vec4(color*(1.-.85*night),f*info.x);
 }`,
  });
  const spr = new T.Points(geo, foam);
  spr.visible = false;
  spr.frustumCulled = false;
  spr.renderOrder = 3;
  scene.add(spr);
  let count = 0,
    cursor = 0,
    budget = 0,
    smoke = 0,
    lastT = 0;
  function spawn(b, t, dt, exhaust, splash = null) {
    const i = count < N ? count++ : cursor++ % N,
      j = i * 3,
      k = i * 4,
      side = splash?.side ?? (roll() > 0.5 ? 1 : -1);
    const spd = Math.abs(b.speed),
      flow = Math.min(1, spd / 9);
    const prop = roll() < 0.34,
      jet = splash ? roll() < 0.72 : !prop && roll() < (b.swimming && !b.splash ? 0.06 : 0.34);
    const offset = roll() * dt * spd;
    let z = exhaust ? 0.62 : prop ? 3.58 + roll() * 0.82 : jet ? -2.44 + roll() * 1.48 : -1.42 + roll() * 4.7;
    let u = exhaust
      ? side * 0.95
      : prop
        ? (roll() - 0.5) * 2.53
        : side * (1.61 + roll() * 0.33 - (z < -1.5 ? 0.12 : 0));
    z *= b.scale || 1;
    u *= b.scale || 1;
    if (b.swimming) {
      u = splash ? side * 0.18 + splash.hand.x + (roll() - 0.5) * 0.122 : side * (0.15 + 0.18 * roll());
      z = splash ? splash.hand.z - 0.13 + (roll() - 0.5) * 0.113 : jet ? 0.78 + 0.52 * roll() : roll() * 1.09;
    }
    const cs = Math.cos(b.yaw),
      sn = Math.sin(b.yaw);
    z += offset * Math.sign(b.speed);
    const x = b.x + u * cs - z * sn,
      posZ = b.z + u * sn + z * cs;
    pts[j] = x;
    pts[j + 2] = posZ;
    pts[j + 1] = exhaust ? 3.28 + b.y : height(x, posZ, t) + 0.047;
    const sideways = splash
      ? side * (roll() - 0.2) * 1.05
      : side * (0.07 + roll() * 0.27 + flow * (jet ? roll() * 1.32 + 1 : prop ? 0.65 * roll() : 2.16));
    const fwd = splash
      ? b.speed * (splash.entry ? 0.23 : 0.48) - roll() * 0.57
      : jet
        ? b.speed * 0.57
        : prop
          ? -Math.sign(b.speed) * roll() * 1.6
          : 0;
    drift[k] = exhaust ? 0.53 + roll() * 0.2 : sideways * cs + fwd * sn;
    drift[k + 1] = exhaust ? 0.78 : jet ? (0.65 + roll() * 2.25) * flow : 0;
    drift[k + 2] = exhaust ? 0.26 : sideways * sn - fwd * cs;
    drift[k + 3] = exhaust ? 0.92 : jet ? 1.3 : 1.4 + roll() * 2.46;
    attr[j] = exhaust ? 0.096 : jet ? 0.89 : (0.21 + flow * 0.6) * (0.5 + 0.5 * roll());
    attr[j + 1] = exhaust ? 0.15 : jet ? 0.025 + roll() * 0.066 : roll() ** 2 * 0.56 + 0.09;
    if (b.swimming) {
      attr[j + 1] *= 0.55;
      drift[k + 3] *= 0.53;
      if (splash && jet) {
        drift[k + 1] = (0.37 + 1.68 * roll()) * splash.power;
        attr[j + 1] = 0.004 + 0.014 * roll();
        attr[j] = 0.87;
      }
      if (b.splash && jet) {
        drift[k + 1] += roll() * 3.6 * b.splash;
        drift[k] += side * 0.64;
        drift[k + 2] += (roll() - 0.5) * 1.5;
      }
    }
    attr[j + 2] = exhaust ? 2 : jet ? 1 : 0;
  }
  return (b, t, dt) => {
    if (t < lastT) {
      count = cursor = budget = smoke = 0;
    }
    lastT = t;
    budget += (Math.min(1, Math.abs(b.speed) / 8) * (b.swimming ? 535 : 2310) + 850 * b.hit) * dt;
    // Emit spray when a hand actually enters or leaves the water. Quantise
    // crossings, not the whole stroke, so a slower device still sees both.
    if (b.swimming && b.speed > 0.33 && dt > 0) {
      const cycle = swimCycle(t, b.stepPhase);
      const previous = cycle - dt * (2.1 + b.speed * 1.36 * 0.78);
      for (const side of [-1, 1]) {
        for (const entry of [true, false]) {
          const phase = (side === 1 ? 0 : Math.PI) + (entry ? 0 : Math.PI + 0.14);
          if (Math.floor((cycle - phase) / (2 * Math.PI)) === Math.floor((previous - phase) / (2 * Math.PI)))
            continue;
          const { hand } = armStroke(phase, side, b.speed);
          const power = drive(b.speed) * (entry ? 1 : 0.73);
          const stroke = { side, hand, power, entry };
          for (let j = 0; j < Math.floor(42 * power); j++) spawn(b, t, dt, false, stroke);
        }
      }
    }
    if (!b.onFoot && b.scale !== 0.55) smoke += dt * (15 + Math.abs(b.load) * 35);
    budget += (b.splash || 0) * 145;
    while (budget > 1) {
      spawn(b, t, dt, false);
      budget--;
    }
    while (smoke > 1) {
      spawn(b, t, dt, true);
      smoke--;
    }
    spr.visible = count > 0;
    if (!spr.visible) return;
    foam.uniforms.pixels.value = document.getElementById('world').height;
    foam.uniforms.uTime.value = t;
    const drag = Math.exp(-dt * 0.31),
      fade = Math.exp(-dt * 1.04),
      exhaustFade = Math.exp(-dt * 2.75);
    // Keep a dense active prefix. Swap the last live particle into a dead
    // slot and simulate that replacement on this frame too.
    for (let i = 0; i < count; i++) {
      const j = i * 3,
        k = i * 4;
      const mode = attr[j + 2];
      if ((drift[k + 3] -= dt) < 0) {
        --count;
        if (i !== count) {
          pts.copyWithin(j, count * 3, count * 3 + 3);
          attr.copyWithin(j, count * 3, count * 3 + 3);
          drift.copyWithin(k, count * 4, count * 4 + 4);
          --i;
        }
        continue;
      }
      pts[j] += dt * drift[k];
      pts[j + 2] += dt * drift[k + 2];
      if (mode === 1) {
        drift[k + 1] -= dt * gravity;
        pts[j + 1] += drift[k + 1] * dt;
        if (pts[j + 1] < height(pts[j], pts[j + 2], t)) {
          attr[j + 2] = 0;
          attr[j + 1] = 0.11;
          attr[j] = 0.67;
          drift[k] *= 0.4;
          drift[k + 2] *= 0.4;
        }
      } else if (mode === 0) {
        drift[k] *= drag;
        drift[k + 2] *= drag;
        attr[j + 1] += dt * 0.139;
        attr[j] *= fade;
      } else {
        pts[j + 1] += drift[k + 1] * dt;
        attr[j + 1] += dt * 0.94;
        attr[j] *= exhaustFade;
      }
    }
    geo.setDrawRange(0, count);
    spr.visible = count > 0;
    if (!spr.visible) return;
    for (const attribute of [geo.attributes.position, geo.attributes.data]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * 3);
      attribute.needsUpdate = true;
    }
  };
}
