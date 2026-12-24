import * as T from 'three';
import { roads } from './geography.js';
import { photo } from './textures.js';
import { breeze } from './weather.js';

// Both terrain meshes use these world-space fields. The first stores distance
// to the centreline so tyre wear, the broken edge and the gravel follow bends.
// The much smaller field at the clearing resolves foot traffic at 6 cm.
function field(w, h, left, north, scale) {
  const data = new Uint8Array(w * h);
  function stroke(x, z, u, v, r) {
    const dx = u - x,
      dz = v - z,
      len = dx * dx + dz * dz;
    const maxX = Math.min(w, Math.ceil((Math.max(x, u) + r - left) * scale));
    const maxZ = Math.min(h, Math.ceil((Math.max(z, v) + r - north) * scale));
    for (let j = Math.max(0, Math.floor((Math.min(z, v) - r - north) * scale)); j < maxZ; j++) {
      const b = north + (j + 0.5) / scale - z;
      for (let i = Math.max(0, Math.floor((Math.min(x, u) - r - left) * scale)); i < maxX; i++) {
        const a = left + (i + 0.5) / scale - x;
        const t = len ? Math.min(1, Math.max(0, (a * dx + b * dz) / len)) : 0;
        const distance = Math.sqrt((a - dx * t) ** 2 + (b - dz * t) ** 2);
        const index = j * w + i;
        data[index] = Math.max(data[index], Math.round(255 * (1 - distance / r)));
      }
    }
  }
  const texture = new T.DataTexture(data, w, h, T.RedFormat);
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return { stroke, texture };
}

function roadField() {
  const lane = field(1280, 704, -640, 0, 1);
  for (const [x, z, u, v] of roads) lane.stroke(x, z, u, v, 8);
  lane.stroke(-110, 90, 110, 90, 8);
  lane.stroke(0, 72, 0, 116, 8);
  // Parking aprons and the twin turning circles in the port atlas.
  for (const x of [-99, 99]) lane.stroke(x, 90, x, 90, 15.68);
  for (const [x, u, end] of [
    [70, 89, 104],
    [-89, -69, 108],
    [-54, -32, 113],
  ]) {
    for (let i = x + 1; i < u; i++) lane.stroke(i, 93, i, end - 1, 1.8);
  }
  return lane.texture;
}

function footField() {
  const camp = field(512, 512, 22, 127, 16);
  function path(r, ...points) {
    for (let i = 1; i < points.length; i++) camp.stroke(...points[i - 1], ...points[i], r);
  }
  path(1.65, [38.7, 152], [38.4, 148], [37.45, 144.3], [37.2, 140], [37.3, 136.38]);
  path(1.25, [37.77, 146.1], [35.4, 142.1], [34.25, 141.16], [31.81, 140.84], [30.3, 139.45]);
  path(1.07, [35.12, 141.7], [35.16, 140.24], [34.4, 139.06], [33.32, 139.23], [32.45, 140.63]);
  path(
    1.1,
    [35.2, 140.1],
    [36.8, 138],
    [37.49, 137.89],
    [40.66, 138.2],
    [43.71, 139.36],
    [45.88, 139.04],
    [45.9, 136.26],
  );
  path(1.17, [38.32, 146.8], [40.5, 144.42], [42.67, 141.62], [43.17, 139.18]);
  path(1.65, [35.4, 135.9], [37.52, 136.09], [39.3, 136.5]);
  path(1.38, [43.58, 136.1], [46.18, 136.3]);
  return camp.texture;
}

let layers;
function groundLayers() {
  const sampler = (id) => {
    const q = photo(id);
    q.wrapS = q.wrapT = T.RepeatWrapping;
    if (!id.endsWith('_diff')) q.colorSpace = T.NoColorSpace;
    q.anisotropy = 4;
    return { value: q };
  };
  return {
    forestColor: sampler('leaves_diff'),
    forestNormal: sampler('leaves_nor_gl'),
    forestRough: sampler('leaves_rough'),
    mossMap: sampler('rocky_terrain_02_diff'),
    mossNormal: sampler('rocky_terrain_02_nor_gl'),
    mudMap: sampler('brown_mud_leaves_01_diff'),
    mudNormal: sampler('brown_mud_leaves_01_nor_gl'),
    asphaltMap: sampler('worn_asphalt_diff'),
    asphaltNormal: sampler('worn_asphalt_nor_gl'),
    laneMap: { value: roadField() },
    footMap: { value: footField() },
    rainLevel: breeze.squall,
    groundTime: breeze.time,
  };
}

const shared = `
varying vec3 fieldPoint;
uniform sampler2D forestColor,forestNormal,forestRough,mossMap,mossNormal;
uniform sampler2D mudMap,mudNormal,asphaltMap,asphaltNormal,laneMap,footMap;
uniform float rainLevel,groundTime;
`;

const sampleGround = `
#include <map_fragment>
vec2 groundUV=fieldPoint.xz*vec2(1.,-1.);
vec2 gradX=dFdx(groundUV),gradY=dFdy(groundUV);
vec3 baseTint=diffuseColor.rgb;
float rangeToEye=length(vViewPosition);
float reliefWeight=1.-smoothstep(27.,92.,rangeToEye);
float laneDist=8.*(1.-texture2D(laneMap,(fieldPoint.xz+vec2(640.,0.))/vec2(1280.,704.)).r);
vec2 trackCoord=(fieldPoint.xz-vec2(22.,127.))/32.;
float traffic=texture2D(footMap,trackCoord).r;

// Two unrelated scales break up repeated tiles and roughen both footpaths
// and shoulders without wobbling the lane markings.
float broad=texture2D(forestRough,groundUV*.0241).r-.786;
float chip=texture2D(forestRough,groundUV*.164+vec2(.33,.79)).r-.786;
float edgeNoise=1.23*broad+.65*chip;
float paved=1.-smoothstep(4.73,5.22,laneDist+edgeNoise);
float shoulderWear=1.-smoothstep(5.56,6.84,laneDist+edgeNoise);
float trodden=smoothstep(.14,.74,traffic+edgeNoise*.63)*smoothstep(0.,.15,traffic);
float rut=1.-smoothstep(.094,.343,min(abs(laneDist-1.58),abs(laneDist-3.13)));
float wear=max(trodden,shoulderWear);
vec3 soilAlbedo=vec3(0.);
vec2 soilTilt=vec2(0.);
float gritHeight=0.;
float soilRoughness=.88;
if(paved<.999){
  vec2 leafUV=groundUV*.307;
  vec2 mossUV=groundUV*.159;
  vec2 mudUV=groundUV*.386;
  vec3 leaf=textureGrad(forestColor,leafUV,gradX*.307,gradY*.307).rgb;
  vec3 moss=textureGrad(mossMap,mossUV,gradX*.159,gradY*.159).rgb;
  vec3 mud=textureGrad(mudMap,mudUV,gradX*.386,gradY*.386).rgb;
  vec2 leafTilt=textureGrad(forestNormal,leafUV,gradX*.307,gradY*.307).rg;
  vec2 mossTilt=textureGrad(mossNormal,mossUV,gradX*.159,gradY*.159).rg;
  vec2 mudTilt=textureGrad(mudNormal,mudUV,gradX*.386,gradY*.386).rg;
  float mossAmount=smoothstep(-.16,.23,broad*.8+chip*.51+.078*sin(groundUV.x*.64+groundUV.y*.37));
  float bare=max(wear,.64*smoothstep(-.068,.23,edgeNoise+mud.r*.37));
  vec3 litter=mix(leaf*vec3(1.04,1.28,1.24),moss*vec3(1.14,1.12,1.83),mossAmount);
  // Desaturate green shoots where repeated traffic has pressed down the soil.
  float loam=dot(mud,vec3(.53,.35,.12));
  vec3 worn=mix(mud,vec3(1.44,1.02,.627)*loam,wear);
  worn=mix(worn,moss*vec3(1.62,1.38,3.45),.55*shoulderWear);
  soilAlbedo=mix(litter,worn,bare)*clamp(.38+baseTint.g*3.65,.39,1.42);
  soilTilt=(mix(mix(leafTilt,mossTilt,mossAmount),mudTilt,bare)*2.-1.)*mix(.96,.68,trodden);
  gritHeight=loam-.114;
  soilRoughness=clamp(.873+chip*.41-wear*.14,.48,.98);
}
if(paved>.001){
  vec2 bitumenUV=groundUV*.421;
  vec3 stone=textureGrad(asphaltMap,bitumenUV,gradX*.421,gradY*.421).rgb;
  vec2 stoneTilt=textureGrad(asphaltNormal,bitumenUV,gradX*.421,gradY*.421).rg*2.-1.;
  vec3 asphalt=baseTint*clamp(.22+stone*vec3(12.4,18.6,26.6),vec3(.29),vec3(2.12));
  asphalt*=1.-.123*rut;
  soilAlbedo=mix(soilAlbedo,asphalt,paved);
  soilTilt=mix(soilTilt,stoneTilt*.78,paved);
  gritHeight=mix(gritHeight,stone.g-.044,paved);
  soilRoughness=mix(soilRoughness,.82-.114*rut+chip*.16,paved);
}
float wetness=0.,pool=0.;
if(rainLevel>.002){
  // Pool only on level, exposed patches. Ruts collect water earlier.
  float slope=1.-dot(normalize(vNormal),viewMatrix[1].xyz);
  float basin=texture2D(forestRough,groundUV*.0083,2.5).r-.786;
  float hollow=basin*.81+broad*.27+chip*.15+gritHeight*.37-.043*wear-.055*paved*rut;
  float waterline=mix(-.286,-.112,rainLevel);
  wetness=rainLevel*(1.-.49*smoothstep(-.03,.22,hollow));
  pool=(1.-smoothstep(waterline-.024,waterline+.014,hollow))*smoothstep(.16,.91,rainLevel);
  pool*=1.-smoothstep(.0007,.0048,slope);
  vec2 standRoof=abs(fieldPoint.xz-vec2(38.,135.))-vec2(3.76,1.96);
  vec2 cotRoof=abs(fieldPoint.xz-vec2(45.12,136.39))-vec2(2.44,1.81);
  vec2 woodRoof=abs(fieldPoint.xz-vec2(30.91,138.77))-vec2(1.75,.69);
  float exposed=min(max(woodRoof.x,woodRoof.y),min(max(standRoof.x,standRoof.y),max(cotRoof.x,cotRoof.y)));
  float cover=smoothstep(-.1,.33,exposed);
  pool*=cover;
  wetness*=.29+.71*cover;
  if(pool>.001){
    vec2 rainCell=fieldPoint.xz*2.86;
    vec3 seed=fract(floor(rainCell.xyx)*vec3(.1031,.103,.0973));
    seed+=dot(seed,seed.yzx+33.33);
    float phase=fract((seed.x+seed.y)*seed.z+1.55*groundTime);
    vec2 drop=fract(rainCell)-.5+(fract(seed.xy)-.5)*.15;
    float radius=length(drop);
    float ring=smoothstep(.011,.074,phase)*(1.-smoothstep(.45,.86,phase));
    vec2 ripple=drop*ring*(1.-smoothstep(.006,.051,abs(radius-phase*.46)))*.159;
    soilTilt=mix(soilTilt,ripple+.018*soilTilt,pool);
  }
}
diffuseColor.rgb=mix(baseTint,soilAlbedo,.6+.4*reliefWeight)*(1.-wetness*.39-pool*.23);
`;

export function gravel(map) {
  layers ??= groundLayers();
  const ground = new T.MeshStandardMaterial({ map, roughness: 0.9 });
  ground.userData.roadSurface = true;
  ground.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, layers);
    sh.vertexShader =
      'varying vec3 fieldPoint;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      fieldPoint=(modelMatrix*vec4(transformed,1.)).xyz;
    `,
      );
    sh.fragmentShader =
      shared +
      sh.fragmentShader
        .replace('#include <map_fragment>', sampleGround)
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(max(.26,soilRoughness-.41*wetness),.145,pool);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // The environment probe records clear sunset colours. Remove the
        // warm cast on rain pools according to the current cloud cover.
        float reflected=dot(totalSpecular,vec3(.2126,.7152,.0722));
        outgoingLight+=pool*.74*(reflected*vec3(.81,.98,1.20)-totalSpecular);
        #include <opaque_fragment>
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*vec3(soilTilt.x,0.,-soilTilt.y)*reliefWeight);
      `,
        );
  };
  return ground;
}
