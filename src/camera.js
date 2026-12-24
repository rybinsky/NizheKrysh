import { lowerBody } from './stance.js';
import { dip } from './parkour.js';
import * as T from 'three';
import { clamp, delta } from './route.js';
export function chaseState() {
  return { angle: null, zoom: 1, speed: 0, radius: 11.9, deck: false };
}
// Mesh occluders yield the centre of the view. Neither their collision shape
// nor their shadow/depth geometry moves. Reflected views still see the city.
export function clearSight(roots) {
  const uniforms = { keepClear: { value: 0 }, viewport: { value: new T.Vector2(1, 1) } };
  const seen = new Set();
  for (const root of roots)
    root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || seen.has(o.material) || o.material.userData?.roadSurface)
        return;
      const m = o.material;
      seen.add(m);
      const old = m.onBeforeCompile,
        cacheKey = m.customProgramCacheKey();
      m.customProgramCacheKey = () => cacheKey + '-sight-v1';
      m.onBeforeCompile = function (sh, renderer) {
        old.call(m, sh, renderer);
        Object.assign(sh.uniforms, uniforms);
        sh.fragmentShader =
          'uniform float keepClear;uniform vec2 viewport;\n' +
          sh.fragmentShader.replace(
            '#include <clipping_planes_fragment>',
            `
   #include <clipping_planes_fragment>
   if(cameraPosition.y>0. && keepClear>0. && gl_FragCoord.w>0.){
    vec2 p=gl_FragCoord.xy/viewport;
    float zView=1./gl_FragCoord.w;
    float radial=length((p-vec2(.5,.395))*vec2(1.14,.82));
    float mask=1.-smoothstep(.287,.558,radial);
    float fade=mask*(1.-smoothstep(keepClear-1.2,keepClear+.1,zView));
    fade=max(fade,1.-smoothstep(.97,2.08,zView));
    if(fade>0. && fade>fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
   }`,
          );
      };
    });
  return (state, canvas) => {
    uniforms.keepClear.value = state.deck ? 0 : state.radius - 1.64;
    uniforms.viewport.value.set(canvas.width, canvas.height);
  };
}
export function follow(camera, state, b, dt, { view = 0, tilt = 0, zoom = 1, reduced = false } = {}) {
  const ease = 1 - Math.exp(-dt * 6.4);
  state.zoom += ease * (zoom - state.zoom);
  state.speed += ease * (Math.abs(b.speed) - state.speed);
  const base = b.yaw + 0.18 * Math.exp(-state.speed * 0.32);
  if (state.angle === null) state.angle = base;
  state.angle = delta(state.angle + delta(base - state.angle) * (1 - Math.exp(-dt * 9)));
  const angle = state.angle + view;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const sway = reduced ? 0 : b.y * 0.31;
  if (state.deck) {
    // Standing on the foredeck. The horizon stays level, even in a tight turn.
    const f = b.yaw + clamp(view, -1.39, 1.39);
    const h = 2.125 + (reduced ? 0 : b.y + 1.4 * b.pitch);
    camera.position.set(b.x + 2.39 * Math.sin(b.yaw), h, b.z - 2.39 * Math.cos(b.yaw));
    camera.lookAt(
      camera.position.x + 12 * Math.sin(f),
      h - 0.96 - clamp(tilt, -2.9, 2.9),
      camera.position.z - 12 * Math.cos(f),
    );
  } else {
    const r = (state.radius = clamp(11.94 * state.zoom + 0.119 * state.speed, 10.35, 18.6));
    const h = clamp(
      4.83 + (r < 11.94 ? 0.51 : 0.215) * (r - 11.94) + tilt + sway,
      1.36,
      Math.min(7.6, r * 0.51),
    );
    const pitch = clamp(0.106 + 0.047 * tilt + 0.012 * (r - 11.94), -0.071, 0.288);
    camera.position.set(b.x - sin * r, h, b.z + cos * r);
    camera.lookAt(b.x + sin * 4, h - Math.tan(pitch) * (r + 4), b.z - cos * 4);
  }
  camera.updateMatrixWorld();
}

// Camera moves towards the shoulder as soon as the swept near plane hits
// masonry. It regains distance more slowly to avoid popping at doorways.
export function shoulders() {
  const pivot = new T.Vector3(),
    offset = new T.Vector3(),
    right = new T.Vector3(),
    back = new T.Vector3();
  let reach = 4,
    eyeY = null;
  return (cam, p, geo, fight, dt, indoor) => {
    const a = fight.aim,
      pitch = clamp(p.pitch + fight.recoil * 0.026 + (fight.impact || 0) * 0.012, -1.13, 0.8);
    cam.rotation.set(pitch, -p.yaw, 0, 'YXZ');
    const height = p.y + (p.swimming ? 1.37 : 1.4 + 0.14 * a - lowerBody(p)) + p.offset - dip(p);
    if (eyeY === null || Math.abs(height - eyeY) > 0.72) eyeY = height;
    eyeY += (height - eyeY) * (1 - Math.exp(-dt * (p.transition ? 18 : 13)));
    pivot.set(p.x, eyeY, p.z);
    const d = (indoor ? 2.52 : 3.23) * (1 - a) + a * 1.31;
    right.set(Math.cos(p.yaw), 0, Math.sin(p.yaw));
    back.set(0, 0, 1).applyQuaternion(cam.quaternion);
    offset
      .copy(back)
      .multiplyScalar(d)
      .addScaledVector(right, (indoor ? 0.58 : 0.74) * (1 - a) + 0.47 * a);
    // Keep the boom out of the water even on a steep upward look.
    offset.y = Math.max(offset.y, 0.34 - pivot.y);
    const len = offset.length();
    offset.normalize();
    const hit = geo.ray(pivot, offset, len, 0.14);
    let limit = hit ? Math.max(0, hit.distance - 0.02) : len;
    reach = Math.min(limit, reach + (limit - reach) * (1 - Math.exp(-dt * 9)));
    // At very short distances keep the barrel side clear of the centre.
    const shoulderShift = Math.max(0, 0.51 - reach * offset.dot(right)) * (1 - a * 0.25);
    if (shoulderShift > 0.005) {
      const slide = offset.clone().multiplyScalar(reach).addScaledVector(right, shoulderShift);
      const d = slide.length();
      if (!geo.ray(pivot, slide.normalize(), d, 0.115)) cam.position.copy(pivot).addScaledVector(slide, d);
      else cam.position.copy(pivot).addScaledVector(offset, reach);
    } else cam.position.copy(pivot).addScaledVector(offset, reach);
    cam.updateMatrixWorld();
    return reach;
  };
}
