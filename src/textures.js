import * as T from 'three';
import { canvas, group, put, mesh, rod, v } from './model.js';
const keys = [
  'leaves_diff',
  'leaves_nor_gl',
  'leaves_rough',
  'locals',
  'crew',
  'field',
  'horizon',
  'facade',
  'surfaces',
  'interior',
  'cabin',
];
export function decoded() {
  const images = keys.map((key) => document.getElementById(key));
  return Promise.all(
    [...images, ...document.querySelectorAll('[data-botany]')].map((image) => image.decode()),
  );
}
const cache = new Map();
// Upload only the selected tile of a material atlas. Inset UVs keep the borders
// of adjoining materials out of mip levels, even on very small hardware.
export function photo(key, tile = -1) {
  const id = key + tile;
  if (!cache.has(id)) {
    const img = document.getElementById?.(key);
    if (!img) return new T.Texture();
    let tex;
    if (tile < 0) {
      tex = new T.Texture(img);
      tex.needsUpdate = true;
    } else {
      const w = img.naturalWidth / 2,
        h = img.naturalHeight / 2;
      tex = canvas(w, h, (c) =>
        c.drawImage(
          img,
          w * ((tile % 2) + 0.04),
          h * (Math.floor(tile / 2) + 0.04),
          w * 0.92,
          h * 0.92,
          0,
          0,
          w,
          h,
        ),
      );
    }
    tex.anisotropy = 6;
    tex.colorSpace = T.SRGBColorSpace;
    cache.set(id, tex);
  }
  return cache.get(id);
}
export function surface(
  tile,
  color = 0xffffff,
  roughness = 0.53,
  metalness = 0.15,
  scale = 0.018,
  atlas = 'surfaces',
) {
  const map = photo(atlas, tile);
  return new T.MeshStandardMaterial({ color, map, roughness, metalness, bumpMap: map, bumpScale: scale });
}
let haloMap;
export function halo(p, x, y, z, size = 1, color = 0xffa353, opacity = 0.45) {
  if (!haloMap)
    haloMap = canvas(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let [r, a] of [
        [0, 1],
        [0.08, 0.83],
        [0.19, 0.37],
        [0.42, 0.135],
        [0.73, 0.031],
        [1, 0],
      ])
        g.addColorStop(r, 'rgba(255,255,255,' + a + ')');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
  let o = new T.Sprite(
    new T.SpriteMaterial({
      map: haloMap,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity,
      color,
    }),
  );
  o.scale.set(size, size, 1);
  return put(p, o, x, y, z);
}
export function wire(p, material, points, r = 0.018) {
  let curve = new T.CatmullRomCurve3(points.map((a) => v(...a)));
  return mesh(p, new T.TubeGeometry(curve, Math.max(12, points.length * 3), r, 6, false), material, 0, 0, 0);
}
