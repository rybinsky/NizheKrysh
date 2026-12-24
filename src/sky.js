import * as T from 'three';
import { breeze } from './weather.js';
import { roll, TAU } from './model.js';
// Ridge heights in the original mountain panorama. Only the terrain below
// the horizon participates in the sky pass. The atmosphere is computed live.
function silhouette() {
  const data = new Uint8Array(2172);
  const pts = [
    [0, 380],
    [26, 355],
    [65, 360],
    [114, 345],
    [185, 369],
    [237, 345],
    [277, 389],
    [325, 404],
    [392, 415],
    [485, 413],
    [561, 429],
    [615, 416],
    [654, 411],
    [702, 397],
    [747, 414],
    [779, 419],
    [850, 436],
    [896, 448],
    [932, 441],
    [1018, 401],
    [1073, 420],
    [1121, 403],
    [1182, 445],
    [1243, 443],
    [1318, 460],
    [1401, 464],
    [1446, 452],
    [1491, 437],
    [1559, 449],
    [1626, 404],
    [1677, 427],
    [1702, 413],
    [1722, 423],
    [1775, 392],
    [1835, 416],
    [1920, 440],
    [2004, 440],
    [2052, 408],
    [2116, 438],
    [2172, 454],
  ];
  let j = 1;
  for (let i = 0; i < data.length; i++) {
    if (i > pts[j][0]) j++;
    const [a, y] = pts[j - 1],
      [b, z] = pts[j];
    const k = (i - a) / (b - a);
    data[i] = 255 * (1 - (y + (z - y) * k + 1.42 * Math.sin(i * 0.26) + 0.62 * Math.sin(i * 0.53) + 6) / 724);
  }
  const texture = new T.DataTexture(data, data.length, 1, T.RedFormat);
  texture.needsUpdate = true;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  return texture;
}
// Periodic spectrum for cirrus, cumulus and local shadow estimates.
function turbulence() {
  const N = 512,
    p = new Uint8Array(N * N),
    a = new Float32Array(p.length);
  for (let scale = 4; scale <= N; scale *= 2) {
    const grid = Float32Array.from({ length: scale * scale }, () => roll() - 0.5);
    const at = (x, y) => grid[(x % scale) + scale * (y % scale)];
    const amp = 0.67 * (4 / scale) ** 0.78;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x * scale) / N,
          w = (y * scale) / N,
          i = Math.floor(u),
          j = Math.floor(w);
        let f = u - i,
          g = w - j;
        f = f * f * (3 - 2 * f);
        g = g * g * (3 - 2 * g);
        a[y * N + x] +=
          amp *
          ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) +
            (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g);
      }
  }
  for (let i = 0; i < a.length; i++) p[i] = Math.max(0, Math.min(255, (a[i] + 0.5) * 255));
  let texture = new T.DataTexture(p, N, N, T.RedFormat);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
export function sunPosition(seconds) {
  // Accelerated latitude arc. The direction is shared by the shadows and water shader.
  const q = (seconds * TAU) / 560 - 0.535;
  const elevation = 0.047 - 0.371 * Math.sin(q);
  const azimuth = q + 0.291;
  return new T.Vector3(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    -Math.cos(azimuth) * Math.cos(elevation),
  );
}
export function atmosphere(scene, env, sun, key, hemi) {
  const uniforms = {
    rain: breeze.squall,
    terrain: { value: env },
    sun: { value: sun },
    ridge: { value: silhouette() },
    clouds: { value: turbulence() },
    time: { value: 0 },
    fogTint: { value: new T.Color() },
    wind: { value: 0 },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(810, 32, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
 varying vec3 ray;
 uniform sampler2D terrain,clouds,ridge;
 uniform vec3 sun,fogTint;
 uniform float rain,time,wind;
 float field(vec2 p){
  vec2 offset=vec2(wind,.54*wind);
  float shape=texture2D(clouds,p-offset).r;
  float detail=texture2D(clouds,p*2.7+vec2(.08,.37)-1.83*offset).r;
  float wisp=texture2D(clouds,p*8.1-5.6*offset).r;
   wisp+=.43*(texture2D(clouds,p*22.1-13.*offset).r-.5);
  return shape*.65+detail*.25+wisp*.1;
 }
 vec3 skyColor(vec3 n,float day,float d,out float layer){
   float alt=max(0.,n.y),twilight=1.-smoothstep(-.04,.42,sun.y);
   vec3 gold=vec3(1.,.50,.152);
   vec3 warm=mix(vec3(.81,.92,1.04),vec3(1.14,.363,.105),.61*twilight+.33*exp(-d*1.8));
   vec3 high=mix(vec3(.006,.011,.027),vec3(.052,.173,.326),day);
   vec3 low=mix(vec3(.023,.034,.066),warm,day);
   vec3 clear=mix(low,high,1.-exp(-alt*2.35));
   float glow=exp(-d*2.67);
   vec2 p=n.xz/(.19+alt)*.178+vec2(.1,.3);
   vec2 toward=(sun.xz/(.19+max(.0,sun.y))*.178+vec2(.1,.3)-p);
   vec2 stepS=normalize(toward+vec2(.00002))*.015;
   layer=field(p);
   float density=smoothstep(.301,.687,layer+.2*rain-.05*glow);
   float edge=clamp(.25+5.8*(layer-field(p+stepS))+.91*(.51-layer),0.,1.);
   float lit=clamp(edge*.78+glow*.4,0.,1.);
   vec3 shade=mix(vec3(.023,.033,.062),vec3(.105,.149,.207),day);
   vec3 tint=mix(vec3(.74,.755,.78),vec3(1.18,.53,.19),clamp(glow+.51*twilight,0.,1.));
   vec3 cloud=mix(shade,tint,lit*day*(1.-rain*.84));
   cloud+=vec3(1.,.62,.27)*pow(1.-density,2.)*day*glow*2.;
   vec3 result=mix(clear,cloud,density);
   result+=vec3(1.,.362,.064)*day*(1.-density*.62)*.021/(.026+d*d);
   result=mix(result,vec3(.026,.056,.087)+.19*cloud,rain*.88);
   float star=fract(sin(dot(floor(n.xy*1300.),vec2(127.1,91.4)))*43758.545);
   result+=step(.9987,star)*(1.-day)*(1.-density)*.39;
   return result;
 }
 void main(){
  vec3 n=normalize(ray);float az=atan(n.x,-n.z),el=asin(n.y);
  // Fold the terrain in the lee of two ridges. Periodicity keeps the
  // southern seam closed even when the camera turns across 180 degrees.
  float u=.014+.972*abs(fract(az/6.283185+.254+.055*sin(az)) * 2.-1.);
  float f=clamp(el*(1.79+.25*max(0.,n.z)+.046*sin(az*11.))+.047,.001,.995);
  float rim=texture2D(ridge,vec2(u,.5)).r;
  float land=1.-smoothstep(rim-.013,rim+.002,f);
  float day=smoothstep(-.118,.112,sun.y);
  float d=length(n-sun);
  float layer;
  vec3 rgb=skyColor(n,day,d,layer);
  vec3 rock=texture2D(terrain,vec2(u,f)).rgb;
  float gray=dot(rock,vec3(.29,.54,.17));
  float oldGlow=1.-smoothstep(.004,.124,length(vec2((u-.353)*2.3,(f-.449)*.71)));
  rock=mix(rock,vec3(min(.186,gray*.385))*vec3(.86,.79,.74),oldGlow);
  rock=mix(vec3(gray*.74,gray*.856,gray)*(1.-.86*oldGlow),rock,.19+.64*exp(-d*5.)*day);
  rock*=mix(vec3(.027,.05,.086),vec3(.93,.986,.99),day);
  // Haze differs by valley depth. The lower, forested ridges stay
  // readable behind the trees without drawing a dark horizontal band.
  float valley=.051*texture2D(clouds,n.xz*.89+vec2(.13,.28)).r;
  float aerial=smoothstep(-.036,.15+valley,el);
  rock=mix(fogTint,rock,(.26+.54*aerial)*(.99-.89*rain));
  rgb=mix(rgb,rock,land);
  float disc=(1.-smoothstep(.007,.009,d))*15.;
  float sunVisibility=smoothstep(.17,.24,sun.y)*(1.-rain);
  float shaft=.0089/(d*d+.00082)+.146*exp(-4.3*d);
  float occlusion=1.-.85*smoothstep(.45,.682,layer);
  rgb+=vec3(1.,.43,.073)*sunVisibility*occlusion*(disc*(1.-land)+shaft*(1.-.74*land));
  rgb=mix(rgb,fogTint,(1.-smoothstep(.00,.28,el))*rain*.78);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
 }`,
    }),
  );
  // Opaque geometry writes depth first; only uncovered pixels need clouds.
  sky.renderOrder = 100;
  scene.add(sky);
  const light = new T.Color(0xffcd8e),
    blue = new T.Color(0xabbfe5),
    sunlight = new T.Color(0xfff4e9),
    mist = new T.Color(0xa7b2b7),
    overcast = new T.Color(0x566b79);
  let wind = 0;
  return (cam, clock, dt, water) => {
    const wet = breeze.squall.value;
    wind += dt * (0.0027 + 0.0023 * breeze.gust.value);
    uniforms.wind.value = wind;
    uniforms.time.value = clock;
    sun.copy(sunPosition(clock));
    breeze.sun.copy(sun);
    const day = T.MathUtils.smoothstep(sun.y, -0.118, 0.112),
      beam = T.MathUtils.smoothstep(sun.y, 0.135, 0.235) * (1 - wet);
    breeze.darkness.value = 1 - day;
    sky.position.copy(cam.position);
    key.position.copy(sun).multiplyScalar(340);
    if (sun.y < 0) key.position.negate();
    key.color.copy(blue).lerp(light, day);
    key.intensity = 0.19 + 4.7 * beam * (0.91 + 0.09 * Math.cos(46 * wind));
    hemi.intensity = 0.24 + day * (1.23 - 0.6 * wet);
    hemi.color.set(0xadc3e4).lerp(sunlight, day * (1 - wet));
    scene.environmentIntensity = 0.12 + day * (0.44 - 0.23 * wet);
    scene.fog.density = 0.0049 + wet * 0.011;
    scene.fog.color.set(0x182536).lerp(mist, day).lerp(overcast, wet);
    uniforms.fogTint.value.copy(scene.fog.color);
    water.material.uniforms.sunDirection.value.copy(sun);
    water.material.uniforms.sunColor.value.set(0xffdba1).multiplyScalar(beam);
    water.material.uniforms.sunsetLight.value = day;
    water.material.uniforms.boatShadow.value.set(
      cam.userData.hullX,
      cam.userData.hullZ,
      cam.userData.hullYaw,
    );
    water.material.uniforms.distortionScale.value = 2.11 + 0.29 * breeze.gust.value;
  };
}
