import { atmosphere } from './sky.js';
import { breeze } from './weather.js';
import { surfaceGLSL, surge } from './hydrodynamics.js';
import { wakes } from './wake.js';
import * as T from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { roll, canvas, v } from './model.js';
import { coastline, reflectionDue, shoreSpan } from './shore.js';
import { photo } from './textures.js';
const sun = v(-0.35, 0.292, -0.944).normalize();
function noise(normal = false) {
  const size = 256,
    values = new Float32Array(size * size);
  for (let i = 0; i < values.length; i++) values[i] = roll();
  const at = (x, y) => values[(x & 255) + ((y & 255) << 8)];
  let tex = canvas(size, size, (ctx, w, h) => {
    const d = ctx.createImageData(w, h);
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++) {
        let i = (y * w + x) * 4;
        d.data[i] = normal ? 128 + (at(x + 1, y) - at(x - 1, y)) * 48 : at(x, y) * 255;
        d.data[i + 1] = normal ? 128 + (at(x, y + 1) - at(x, y - 1)) * 56 : 0;
        d.data[i + 2] = 250;
        d.data[i + 3] = 255;
      }
    ctx.putImageData(d, 0, 0);
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.NoColorSpace;
  return tex;
}
function cacheReflection(sea) {
  const capture = sea.onBeforeRender;
  const position = new T.Vector3(),
    rotation = new T.Quaternion(),
    projection = new T.Matrix4();
  const uniforms = sea.material.uniforms;
  let captured = -Infinity;
  sea.onBeforeRender = (renderer, scene, cam) => {
    const now = uniforms.time.value;
    const eye = uniforms.eye.value.setFromMatrixPosition(cam.matrixWorld);
    if (eye.y < 0) return;
    if (
      projection.equals(cam.projectionMatrix) &&
      !reflectionDue(
        now - captured,
        position.distanceToSquared(eye),
        Math.abs(rotation.dot(cam.quaternion)),
        eye.y,
      )
    )
      return;
    capture(renderer, scene, cam);
    position.copy(eye);
    rotation.copy(cam.quaternion);
    projection.copy(cam.projectionMatrix);
    captured = now;
  };
}
export function air(s, compact = false) {
  const env = photo('horizon');
  const lightProbe = env.clone();
  lightProbe.mapping = T.EquirectangularReflectionMapping;
  s.environment = lightProbe;
  s.environmentIntensity = 0.56;
  s.fog = new T.FogExp2(0xc0c4b9, 0.0053);
  const hemi = new T.HemisphereLight(0xffefdb, 0x6e8c9a, 1.34);
  s.add(hemi);
  const key = new T.DirectionalLight(0xffd197, 4.85);
  key.position.copy(sun).multiplyScalar(340);
  s.add(key);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 1, far: 540 });
  key.shadow.mapSize.setScalar(compact ? 2048 : 3072);
  key.shadow.bias = -0.000105;
  key.shadow.normalBias = 0.037;
  if (compact) {
    key.shadow.normalBias = 0.012;
    key.shadow.bias = -0.000033;
    Object.assign(key.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34 });
    key.shadow.camera.updateProjectionMatrix();
    s.add(key.target);
  }
  const light = atmosphere(s, env, sun, key, hemi);
  let sea = new Water(new T.PlaneGeometry(900, 900, 224, 224), {
    textureWidth: compact ? 864 : 1280,
    textureHeight: compact ? 512 : 768,
    waterNormals: noise(true),
    sunDirection: sun,
    sunColor: 0xffe1a8,
    waterColor: 0x096a68,
    distortionScale: 2.45,
    fog: true,
  });
  sea.rotation.x = -Math.PI / 2;
  if (compact) cacheReflection(sea);
  const shore = new T.DataTexture(new Uint8Array([255]), 1, 1, T.RedFormat);
  shore.minFilter = shore.magFilter = T.LinearFilter;
  shore.needsUpdate = true;
  sea.material.uniforms.shore = { value: shore };
  sea.material.uniforms.squall = breeze.squall;
  sea.material.uniforms.surge = surge;

  sea.material.uniforms.size.value = 1.48;
  sea.material.uniforms.sunsetLight = { value: 1 };
  sea.material.uniforms.boatShadow = { value: new T.Vector3() };
  // Fresnel falloff and two smaller bands of capillary waves, in world units.
  sea.material.fragmentShader = sea.material.fragmentShader
    .replace(
      'vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );',
      `vec2 uv = worldPosition.xz;
 vec2 wind = vec2(.035,-.067)*time;
 vec2 rip = (texture2D(normalSampler, uv*vec2(.013,.042)+wind*.23).xy-.5);
 vec2 ripple=texture2D(normalSampler, uv*vec2(.085,.142)-wind).xy-.5;
 vec2 chop=noise.xy*vec2(.57,.74)+rip*vec2(.215,.36)+ripple*vec2(.069,.118);
 vec2 slope=chop*(1.+.32*squall)-waveSlope*.55;
 vec3 surfaceNormal=normalize(vec3(slope.x,1.,slope.y));`,
    )
    .replace('0.001 + 1.0 / distance', '0.008 + 0.58 / distance')
    .replace('float rf0 = 0.3;', 'float rf0 = .082;')
    .replace(
      'vec3 outgoingLight = albedo;',
      `
 float detail = smoothstep(.04,.46,theta);
 float glint=pow(max(.0,dot(eyeDirection,reflect(-sunDirection,surfaceNormal))),480.);
 float glint2=pow(max(.0,dot(eyeDirection,reflect(-sunDirection,surfaceNormal))),44.);
 float foaminess=.5+.5*sin(uv.x*1.8+sin(uv.y*2.2-.7*time)+time);
 vec3 deep=mix(vec3(.012,.084,.086),vec3(.003,.036,.041),detail);
 float shadow=getShadowMask();
 vec3 outgoingLight=mix(deep*(.54+.55*shadow)*(.86+.14*foaminess),
 reflectionSample*vec3(.86,.967,.966),clamp(.032+reflectance*.86+.105*(1.-detail),0.,.96));
 vec2 q=uv-boatShadow.xy;
 float a=boatShadow.z;
 q=vec2(dot(q,vec2(cos(a),sin(a))),dot(q,vec2(-sin(a),cos(a))));
 vec2 gap=abs(q-vec2(0.,.14))-vec2(1.14,2.97);
 float contact=length(max(gap,vec2(0.)))+min(max(gap.x,gap.y),0.)-.45;
 outgoingLight*=mix(.23,1.,smoothstep(-.12,.96,contact))*(.226+.774*sunsetLight);
 outgoingLight+=vec3(1.,.56,.16)*(glint*4.2+.15*glint2)*shadow*sunColor.r;
 float bank=4.*texture2D(shore,uv/${shoreSpan.toFixed(1)}+.5).r-1.;
 // Ambient occlusion under a quay and broken foam where crests rebound.
 float ebb=bank+noise.x*.4+rip.x*.26;
 float crest=smoothstep(-.075,.12,worldPosition.y);
 float wash=.08+.32*crest+.17*squall;
 float foam=1.-smoothstep(wash, wash+.18,abs(ebb));
 foam*=smoothstep(-.11,.18,rip.y+.64*ripple.x+.54*noise.y+.095*crest);
 foam+=.38*(1.-smoothstep(.0,.086,abs(ebb-wash-.16)))*crest;
 outgoingLight*=.58+.42*smoothstep(.0,1.34,bank);
 outgoingLight+=vec3(.41,.57,.55)*foam*(.18+.53*crest+.26*squall)*(.22+.78*shadow)*(.12+.88*sunsetLight);`,
    );
  s.add(sea);

  const plume = wakes(s);
  const grid = sea.geometry;
  const pos = grid.attributes.position;
  // Concentrate vertices near the player without moving the wave phases.
  for (let i = 0; i < pos.count; i++) {
    for (let axis of [0, 1]) {
      let a = pos.getComponent(i, axis) / 450;
      pos.setComponent(i, axis, 43 * a + 407 * Math.pow(a, 9));
    }
  }
  pos.needsUpdate = true;
  sea.material.vertexShader =
    surfaceGLSL +
    'varying vec2 waveSlope;\n' +
    sea.material.vertexShader
      .replace(
        'worldPosition = mirrorCoord.xyzw;',
        `worldPosition = mirrorCoord.xyzw;
 vec3 wave=waveField(worldPosition.xz,time);
 waveSlope=wave.yz;
 float h=wave.x;
 worldPosition.y+=h;
 mirrorCoord.y+=h;`,
      )
      .replace('modelViewMatrix * vec4( position, 1.0 )', 'modelViewMatrix * vec4( position.xy, h, 1.0 )');
  sea.material.fragmentShader =
    'varying vec2 waveSlope; uniform float sunsetLight,squall; uniform vec3 boatShadow; uniform sampler2D shore;\n' +
    sea.material.fragmentShader;
  const tick = (t, cam, b, dt, clock) => {
    cam.userData.hullX = b.onFoot ? 999 : b.x;
    cam.userData.hullZ = b.z;
    cam.userData.hullYaw = b.yaw;
    light(cam, clock, dt, sea);
    if (compact) {
      key.target.position.set(Math.round(b.x * 16) / 16, 0, Math.round(b.z * 16) / 16);
      key.position.add(key.target.position);
    }
    sea.position.set(Math.round(b.x / 2) * 2, 0, Math.round(b.z / 2) * 2);
    sea.material.uniforms.time.value = t;
    plume(b.onFoot ? { ...b, speed: b.swimming ? b.speed : 0, scale: 0.18, hit: 0, load: 0 } : b, t, dt);
  };
  tick.shoreline = (blocks) => {
    const size = 3072;
    shore.image = { data: coastline(blocks, size), width: size, height: size };
    shore.needsUpdate = true;
  };
  return tick;
}
