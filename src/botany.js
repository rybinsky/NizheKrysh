import * as T from 'three';
import { canvas } from './model.js';
import { photo } from './textures.js';
import { breeze } from './weather.js';

export function sequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Pack the scanned colour and opacity channels only once. No readbacks in
// the render loop, no second sampler or alpha fetch in the shadow pass.
function cutouts(id) {
  const pixels = document.getElementById?.(id + '_diff');
  if (!pixels) return null;
  const a = document.createElement('canvas');
  const w = (a.width = pixels.naturalWidth),
    h = (a.height = pixels.naturalHeight);
  const c = a.getContext('2d', { willReadFrequently: true });
  c.drawImage(pixels, 0, 0);
  const diffuse = c.getImageData(0, 0, w, h);
  c.drawImage(document.getElementById(id + '_alpha'), 0, 0, w, h);
  const mask = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < mask.length; i += 4) diffuse.data[i + 3] = mask[i + 1];
  c.putImageData(diffuse, 0, 0);
  return a;
}

// Two independent branch arrangements per family. Geometry bends these
// smaller sprays around scaffolds, with gaps between the secondary shoots.
function branchAtlas() {
  const fir = cutouts('fir_tree_01_twig'),
    leaf = cutouts('island_tree_01_leaves');
  const random = sequence(7900);
  const atlas = canvas(2048, 2048, (c) => {
    if (!fir || !leaf) return;
    c.lineCap = 'round';
    function stem(x, y, u, v, r) {
      c.strokeStyle = '#544638';
      c.lineWidth = r;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    }
    function shoot(x, y, a, w, h, conifer) {
      const [sx, sy, sw, sh] = conifer
        ? [
            [0.647, 0.032, 0.298, 0.35],
            [0.632, 0.437, 0.331, 0.397],
            [0.19, 0.033, 0.245, 0.284],
          ][Math.floor(random() * 3)]
        : [
            [0.005, 0.009, 0.147, 0.501],
            [0.158, 0.017, 0.185, 0.386],
            [0.36, 0.022, 0.125, 0.352],
            [0.503, 0.024, 0.151, 0.375],
            [0.203, 0.56, 0.16, 0.439],
          ][Math.floor(random() * 5)];
      const image = conifer ? fir : leaf;
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.scale(random() > 0.5 ? 1 : -1, 1);
      c.drawImage(
        image,
        sx * image.width,
        sy * image.height,
        sw * image.width,
        sh * image.height,
        -w * 0.5,
        -h * 0.97,
        w,
        h,
      );
      c.restore();
    }
    for (let i = 0; i < 4; i++) {
      const conifer = i < 2;
      c.save();
      c.translate((i % 2) * 1024, Math.floor(i / 2) * 1024);
      c.beginPath();
      c.rect(4, 4, 1016, 1016);
      c.clip();
      let prevX = 512,
        prevY = 1021;
      const count = conifer ? 20 : 21;
      for (let j = 0; j <= count; j++) {
        const k = j / count,
          y = 985 - k * 850,
          x = 512 + Math.sin(k * 5) * 24;
        stem(prevX, prevY, x, y, 4 + 10 * (1 - k));
        prevX = x;
        prevY = y;
        const side = j % 2 ? 1 : -1;
        const angle = side * (1.18 - k * 0.64 + (random() - 0.5) * 0.7);
        const length = (0.63 + random() * 0.37) * Math.min(460, 108 + (1 - k) * 610);
        let u = x,
          v = y;
        const n = Math.ceil(length / 44);
        for (let b = 1; b <= n; b++) {
          const a = angle + Math.sin((3 * b) / n) * side * 0.16;
          const px = u + (Math.sin(a) * length) / n,
            py = v - (Math.cos(a) * length) / n;
          stem(u, v, px, py, 7 - (b / n) * 4);
          const size = (conifer ? 148 : 107) * (0.59 + random() * 0.5);
          const theta = a + (b % 2 === 0 ? 0.88 : -0.88) * (0.57 + random() * 0.65);
          shoot(u, v, theta, size * (conifer ? 1 : 0.43 + random() * 0.37), size, conifer);
          if (random() > 0.46)
            shoot(u, v, 2 * a - theta, size * (conifer ? 0.93 : 0.55), size * 0.9, conifer);
          u = px;
          v = py;
        }
        shoot(u, v, angle, conifer ? 133 : 69, conifer ? 141 : 107, conifer);
        if (conifer && j % 3 === 0) shoot(x, y, angle * 0.34, 170, 155, true);
      }
      c.restore();
    }
  });
  atlas.anisotropy = 4;
  return atlas;
}

// Shared by colour and depth, including the instanced seed. Slow gusts roll
// through whole crowns. Small, fast movement is confined to the outer tips.
function wind(material, leaf, ground = false) {
  material.customProgramCacheKey = () => (ground ? 'undergrowth' : leaf ? 'branch-light-1' : 'branch-wood-1');
  material.onBeforeCompile = (sh) => {
    sh.uniforms.gust = breeze.gust;
    sh.uniforms.windTime = breeze.time;
    sh.uniforms.trample = breeze.trample;
    sh.uniforms.bodyAxis = breeze.bodyAxis;
    sh.vertexShader =
      'uniform vec2 bodyAxis;uniform vec4 trample; uniform float gust, windTime; attribute float flex;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     mat4 frame=modelMatrix;
     #ifdef USE_INSTANCING
       frame*=instanceMatrix;
     #endif
     vec3 base=frame[3].xyz;
     float phase=windTime*1.54+dot(base.xz,vec2(.234,.147));
     float arc=position.y*position.y*(.0032+.0042*sin(phase)+.0018*cos(phase*.71));
     float flutter=flex*sin(phase*2.39+dot(position,vec3(24.,13.,21.)));
     // Orient every tree in the same prevailing wind regardless of yaw.
     vec3 drift=vec3(dot(frame[0].xz,vec2(1.,.42)),0.,dot(frame[2].xz,vec2(1.,.42)));
     transformed+=gust*(arc*drift/max(.001,length(drift))+flutter*vec3(.0025,.0031,.002));
     ${
       ground
         ? `
       vec2 away=(frame*vec4(position,1.)).xz-trample.xz;
       away-=bodyAxis*clamp(dot(away,bodyAxis)/max(dot(bodyAxis,bodyAxis),.001),-1.,1.);
       float pressure=(1.-smoothstep(.08,trample.w,length(away)))*(1.-smoothstep(.18,.78,abs(base.y-trample.y)));
       // Lean out from under a moving foot or vehicle. Keep the roots pinned.
       float amount=max(position.y,0.)*pressure;
       vec2 dir=away/max(length(away),.12);
       transformed.xz+=vec2(dot(dir,frame[0].xz),dot(dir,frame[2].xz))*amount*.57;
       transformed.y-=amount*.8;
     `
         : ''
     }
   `,
      );
    if (!leaf || material.isMeshDepthMaterial) return;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <clipping_planes_fragment>',
        `
        #include <clipping_planes_fragment>
        // A branch between the lens and the shoulder should not fill the view.
        float proximity=smoothstep(.21,.89,1./gl_FragCoord.w);
        if(proximity<1. && proximity<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `
     #include <normal_fragment_begin>
     normal=normalize(vNormal);
   `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
     #if NUM_DIR_LIGHTS > 0
       // Light transmitted through the leaf, strongest when looking into the sun.
       vec3 sunDir=directionalLights[0].direction;
       float alignment=max(0.,dot(-normalize(vViewPosition),sunDir));
       float transmission=.018+.085*pow(alignment,4.);
       outgoingLight+=diffuseColor.rgb*directionalLights[0].color*transmission;
     #endif
     #include <opaque_fragment>
   `,
      );
  };
  return material;
}

let library;
export function woodlandMaterials() {
  if (library) return library;
  const bark = photo('pine_tree_01_bark_diff'),
    normalMap = photo('pine_tree_01_bark_nor_gl');
  for (const map of [bark, normalMap]) map.wrapS = map.wrapT = T.RepeatWrapping;
  normalMap.colorSpace = T.NoColorSpace;
  const wood = wind(
    new T.MeshStandardMaterial({ map: bark, normalMap, roughness: 0.91, vertexColors: true }),
    false,
  );
  wood.normalScale.set(0.85, 0.85);
  const map = branchAtlas();
  const leaves = wind(
    new T.MeshStandardMaterial({
      map,
      alphaTest: 0.265,
      side: T.DoubleSide,
      roughness: 0.87,
      vertexColors: true,
    }),
    true,
  );
  const depth = (leaf) =>
    wind(
      new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        map: leaf ? map : null,
        side: leaf ? T.DoubleSide : T.FrontSide,
        alphaTest: leaf ? 0.265 : 0,
      }),
      leaf,
    );
  const shrub = wind(leaves.clone(), true, true);
  const shadow = depth(true);
  library = {
    wood,
    leaves,
    depth: [depth(false), shadow],
    bush: { mat: shrub, depth: wind(shadow.clone(), true, true) },
  };
  return library;
}

const grasses = new Map();
export function groundCover(id = 'grass_medium_01') {
  if (grasses.has(id)) return grasses.get(id);
  const cutout = cutouts(id);
  const map = cutout ? new T.CanvasTexture(cutout) : new T.Texture();
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const props = { map, alphaTest: 0.24, side: T.DoubleSide };
  const mat = wind(new T.MeshStandardMaterial({ ...props, vertexColors: true, roughness: 0.94 }), true, true);
  const depth = wind(new T.MeshDepthMaterial({ ...props, depthPacking: T.RGBADepthPacking }), true, true);
  const result = { mat, depth };
  grasses.set(id, result);
  return result;
}
