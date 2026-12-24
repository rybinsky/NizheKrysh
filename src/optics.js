import { breeze } from './weather.js';
import * as T from 'three';
// Resolve linear scene radiance only once. Depth reconstruction lets contact
// occlusion reject distant silhouettes and differentiate sky from geometry.
export function optics(renderer, samples = 4) {
  const depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const rt = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
    samples: Math.min(samples, renderer.capabilities.maxSamples),
  });
  const screen = new T.Scene(),
    eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const size = new T.Vector2();
  const light = new T.Vector3();
  const uniforms = {
    shafts: { value: light },
    frame: { value: rt.texture },
    depthImage: { value: depthTexture },
    pixel: { value: new T.Vector2() },
    clip: { value: new T.Vector2() },
    focal: { value: 1 },
    submerged: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform vec3 shafts;uniform sampler2D frame,depthImage;uniform vec2 pixel,clip;uniform float submerged,focal;
 varying vec2 coord;
 float zAt(vec2 uv){return clip.x*clip.y/(clip.y-texture2D(depthImage,uv).x*(clip.y-clip.x));}
 float luma(vec3 c){return dot(c,vec3(.213,.715,.072));}
 float rand(vec2 v){return fract(52.982*fract(.06711056*v.x+.00583715*v.y));}
 float contact(float z){
  if(z>145.)return 1.;
  float radius=clamp(focal*mix(.66,.089,submerged)/z,3.,42.);
  float a=rand(gl_FragCoord.xy)*6.28318;
  vec2 dir=vec2(cos(a),sin(a));float sum=0.;
  for(int i=1;i<=8;i++){
    float r=1.+radius*float(i)/8.;
    vec2 off=pixel*dir*r;
    float f=(z-zAt(coord+off))*focal/(r*z);
    float b=(z-zAt(coord-off))*focal/(r*z);
    float v=clamp(max(f,b)-.22,0.,1.)*(1.-smoothstep(2.5,7.,max(f,b)));
    sum+=v*smoothstep(.02,.85,f+b);
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  return 1.-sum*.059;
 }
 // A short, jittered radial integration of visible sky. Geometry blocks
 // the beam. Limit the samples to a cone around the projected sun.
 float scattering(float z){
   vec2 ray=shafts.xy-coord;
   float cone=length(ray/(pixel*focal));
   if(shafts.z<=0.||cone>.72||z>430.||z<2.)return 0.;
   float jitter=rand(gl_FragCoord.yx);
   float sky=0.;
   for(int i=0;i<12;i++){
     vec2 tap=coord+ray*((float(i)+jitter)*.078);
     sky+=step(600.,zAt(tap));
   }
   return sky*shafts.z*(1.-smoothstep(.04,.72,cone))*smoothstep(2.,13.,z)*.0063;
 }
 void main(){
  vec3 c=texture2D(frame,coord).rgb;
  vec3 blur=textureLod(frame,coord,1.35).rgb;
  vec3 mid=textureLod(frame,coord,3.6).rgb;
  vec3 farLight=textureLod(frame,coord,5.6).rgb;
  float z=zAt(coord);
  c*=contact(z);
  c+=vec3(1.,.68,.34)*scattering(z);
  c+=vec3(.008,.011,.013)*(1.-smoothstep(.01,.14,luma(c)));
  // Cooler indirect light in shadows balances warm direct sunlight.
  c*=mix(vec3(.89,.976,1.115),vec3(1.),smoothstep(.025,.39,luma(c)));
  c+=.14*max(mid-.53,vec3(0.))+.127*max(farLight-.34,vec3(0.));
  c+=clamp(c-blur,vec3(-.045),vec3(.04))*.085;
  c=max(vec3(.0),c*1.079-.0018);
  float y=luma(c);
  c=mix(vec3(y),c,.935);
  c=clamp(c,vec3(0.),vec3(64.));
  vec3 high=max(vec3(0.),c-.58);
  c=min(c,vec3(.58))+.42*(1.-exp(-high*2.38));
  c=mix(c,vec3(luma(c)),.085*smoothstep(.5,1.,y));
  c*=1.-.34*dot(coord-.5,coord-.5);
  gl_FragColor=vec4(max(vec3(0.),c),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(rand(gl_FragCoord.yx)-.5)*.011;
 }`,
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat));
  return (scene, camera, wet) => {
    renderer.getDrawingBufferSize(size);
    if (size.x !== rt.width || size.y !== rt.height) rt.setSize(size.x, size.y);
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.clip.value.set(camera.near, camera.far);
    uniforms.focal.value = size.y * camera.projectionMatrix.elements[5] * 0.5;
    uniforms.submerged.value = wet ? 1 : 0;
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    light.copy(breeze.sun).transformDirection(camera.matrixWorldInverse);
    if (!wet && light.z < -0.16 && breeze.sun.y > 0.17) {
      light.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5);
      const edge = Math.max(Math.abs(light.x - 0.5), Math.abs(light.y - 0.5));
      light.z =
        T.MathUtils.smoothstep(breeze.sun.y, 0.17, 0.245) *
        (1 - breeze.squall.value) *
        (1 - T.MathUtils.smoothstep(edge, 0.42, 0.5));
    } else light.z = 0;
    renderer.setRenderTarget(null);
    renderer.render(screen, eye);
  };
}
