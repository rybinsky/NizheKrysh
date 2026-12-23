import * as T from 'three';
import { height, gravity } from './hydrodynamics.js';

// Resolve a small thrown object along the entire arc, including frame stalls.
// First impact makes a sound. Subsequent bounces lose normal and tangential energy.
export function advanceStone(a, geo, dt, t, impact) {
  const n = Math.max(1, Math.ceil(dt * 100)),
    h = dt / n;
  const dir = new T.Vector3();
  for (let i = 0; i < n && a.life > 0; i++) {
    a.life -= h;
    a.vel.y -= gravity * h;
    const step = a.vel.length() * h;
    if (!step) continue;
    dir.copy(a.vel).normalize();
    const hit = geo.ray(a.pos, dir, step);
    a.pos.addScaledVector(dir, hit ? Math.max(0, hit.distance - 0.003) : step);
    const water = a.pos.y < height(a.pos.x, a.pos.z, t);
    if (!hit && !water) continue;
    if (!a.bounces++) impact(a.pos, water, hit);
    if (water || a.bounces >= 3 || hit?.pane) {
      a.life = 0;
      break;
    }
    const o = hit.solid;
    const dx = Math.abs(Math.abs(a.pos.x - o.x) - o.w * 0.5);
    const dz = Math.abs(Math.abs(a.pos.z - o.z) - o.d * 0.5);
    const dy = Math.min(Math.abs(a.pos.y - o.top), Math.abs(a.pos.y - o.bottom));
    const axis = dy <= dx && dy <= dz ? 'y' : dx < dz ? 'x' : 'z';
    a.vel.multiplyScalar(0.61);
    a.vel[axis] *= -0.57;
  }
}

export function lure(scene, geo, fight, tell, tone, smash) {
  const rock = new T.Mesh(
    new T.IcosahedronGeometry(0.056, 1),
    new T.MeshStandardMaterial({ color: 0xa49880, roughness: 0.91 }),
  );
  rock.scale.set(1, 0.79, 0.84);
  rock.visible = false;
  rock.castShadow = true;
  scene.add(rock);
  const a = { pos: rock.position, vel: new T.Vector3(), life: 0, bounces: 0 };
  let until = 0;
  return {
    toss(p, cam, t) {
      if (
        t < until ||
        a.life > 0 ||
        p.swimming ||
        p.driving ||
        p.transition ||
        fight.reloading ||
        fight.swing
      )
        return;
      if (p.energy < 6) {
        tell('Переведи дух', 1);
        return;
      }
      a.pos.set(p.x, p.y + 1.44 - 0.46 * (p.duck || 0), p.z);
      const dir = cam.getWorldDirection(a.vel);
      const hit = geo.ray(cam.position, dir, 15);
      dir
        .multiplyScalar(hit?.distance ?? 15)
        .add(cam.position)
        .sub(a.pos);
      if (dir.dot(cam.getWorldDirection(new T.Vector3())) <= 0) cam.getWorldDirection(dir);
      dir.normalize().multiplyScalar(14);
      a.vel.y += 4.25;
      a.vel.x += p.vx * 0.65;
      a.vel.z += p.vz * 0.65;
      a.life = 3;
      a.bounces = 0;
      rock.visible = true;
      p.energy -= 6;
      until = t + 1.35;
      tone(340, 0.065, 0.042);
    },
    tick(dt, t) {
      if (a.life <= 0) return;
      advanceStone(a, geo, dt, t, (point, water, hit) => {
        if (hit?.pane) smash(hit.pane);
        else {
          const heard = fight.distract(point.x, point.z, water ? 11 : 18);
          if (heard) tell('Патруль проверяет шум', 1.4);
          tone(water ? 160 : 860, 0.06, 0.08);
          tone(water ? 220 : 520, 0.1, 0.05, 0.06);
        }
      });
      rock.rotation.x += 16 * dt;
      rock.rotation.y += 11 * dt;
      rock.visible = a.life > 0;
    },
  };
}
