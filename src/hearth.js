import * as T from 'three';
import { sequence } from './botany.js';
import { breeze } from './weather.js';

// A small tiling scalar field. Interpolate in hardware so the flame has
// depth from all viewing angles and the smoke can use the same noise.
function eddies() {
  const random = sequence(22654);
  const noise = new T.Data3DTexture(
    Uint8Array.from({ length: 32 ** 3 }, () => random() * 256),
    32,
    32,
    32,
  );
  noise.format = T.RedFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = T.RepeatWrapping;
  noise.magFilter = noise.minFilter = T.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

// Integrate the luminous gas inside one small bounding box. The front
// surface limits fragment work to pixels that see the hearth.
export function flames(pit) {
  const uniforms = {
    field: { value: eddies() },
    clock: { value: 0 },
    wind: breeze.gust,
    heat: { value: 1 },
    topY: { value: 0.94 },
  };
  const volume = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 local,eye;
      void main(){
        local=position;
        eye=cameraPosition-modelMatrix[3].xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 local,eye;
      uniform highp sampler3D field;
      uniform float clock,wind,heat,topY;
      float whirl(vec3 q){return texture(field,q/32.).r-.5;}
      void main(){
        vec3 d=normalize(local-eye);
        vec3 endFace=mix(vec3(-.55,.1,-.55),vec3(.55,topY,.55),step(vec3(0.),d));
        vec3 dist=abs(endFace-local)/max(abs(d),vec3(.0001));
        float stepSize=min(min(dist.x,dist.y),dist.z)/22.;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
        vec3 q=local+d*stepSize*jitter;
        float energy=0.;
        for(int i=0;i<22;i++,q+=d*stepSize){
          float u=(q.y-.1)/(topY-.1);
          float r=length(q.xz);
          // The hanging pot blocks sight of the hot gases behind it.
          if(q.y>.665&&r<.246)break;
          vec2 center=vec2(wind*.108,.028)*u*u;
          vec3 flow=vec3(q.xz-center,q.y*.56-clock*1.09);
          float n=whirl(flow*7.9);
          float curl=whirl(flow*16.4+vec3(n,n*.46,clock*4.));
          float fine=whirl(flow*38.+curl*1.3);
          float density=.83-u*.92-length(q.xz-center)*1.93+n*.98+curl*.58+fine*.235;
          density*=smoothstep(0.,.15,u)*(1.-smoothstep(.72,1.,u));
          energy+=stepSize*smoothstep(.02,.51,density)*smoothstep(.08,.23,q.y);
        }
        if(energy<.002)discard;
        float hot=1.-exp(-energy*heat*5.6);
        vec3 col=mix(vec3(1.,.027,.001),vec3(1.36,.48,.026),smoothstep(.06,.63,hot));
        col=mix(col,vec3(1.95,1.39,.55),smoothstep(.55,.96,hot));
        gl_FragColor=vec4(col,smoothstep(.004,.63,hot)*.985);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geo = new T.BoxGeometry(1.1, 0.84, 1.1).translate(0, 0.52, 0);
  const fire = new T.Mesh(geo, volume);
  fire.name = 'Пламя';
  fire.renderOrder = 1;
  pit.add(fire);
  const smoke = plume(pit, uniforms);
  return (time, heat) => {
    uniforms.clock.value = time;
    if (uniforms.heat.value !== heat) {
      uniforms.heat.value = heat;
      const top = (uniforms.topY.value = 0.1 + 0.84 * heat);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.3) pos.setY(i, top);
      pos.needsUpdate = true;
    }
    smoke.visible = heat > 0.1;
  };
}

// Small staggered puffs escape from the lee side of the pot. The material
// uses normal blending so smoke subtly dims the sky behind it in daylight.
function plume(parent, uniforms) {
  const geometry = new T.PlaneGeometry(1, 1);
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float wind,clock;
      varying vec2 tex;
      varying float age,seed;
      void main(){
        seed=float(gl_InstanceID);
        age=fract(seed/19.+clock*.244);
        float a=seed*2.4+age*2.;
        vec3 center=vec3(cos(a)*.21+wind*age*(.58+1.12*age),.39+age*3.97,sin(a)*(.2+.43*age));
        vec4 view=modelViewMatrix*vec4(center,1.);
        tex=position.xy;
        view.xy+=position.xy*(.57+age*1.62);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform highp sampler3D field;
      uniform float clock, heat;
      varying vec2 tex;
      varying float age,seed;
      void main(){
        vec3 uvw=vec3(tex.x,tex.y-age*.6,seed*.71+clock*.12);
        float n=texture(field,uvw*.19).r*.71+texture(field,uvw*.42).r*.29;
        float k=1.-smoothstep(.02,.5,length(tex));
        float a=k*smoothstep(.022,.17,age)*(1.-smoothstep(.28,1.,age))*.205*smoothstep(.22,.72,n);
        gl_FragColor=vec4(mix(vec3(.27,.27,.26),vec3(.11,.089,.065),heat),a);
        #include <colorspace_fragment>
      }`,
  });
  const smoke = new T.InstancedMesh(geometry, material, 19);
  smoke.name = 'Дым';
  smoke.renderOrder = 2;
  smoke.boundingSphere = new T.Sphere(new T.Vector3(2, 2, 0), 5.2);
  parent.add(smoke);
  return smoke;
}
