import { Vector3 } from 'three';
const rim = Array.from({ length: 8 }, (_, i) => [Math.cos((Math.PI * i) / 4), Math.sin((Math.PI * i) / 4)]);

// The movement system pads its boxes for the camera. It deliberately keeps
// broken windows in that query, so only use it to reject empty space. Thin
// rays against the live geometry decide whether a strike actually connects.
export function sweptCover(ray) {
  const right = new Vector3(),
    up = new Vector3(),
    start = new Vector3();
  const axis = new Vector3(),
    point = new Vector3();
  return (origin, direction, length, radius) => {
    if (!radius) return ray(origin, direction, length);
    const broad = ray(origin, direction, length, radius);
    if (!broad) return null;
    let best = ray(origin, direction, length);
    // A direct face hit already has the correct surface point for the decal.
    if (best?.solid && best.solid === broad.solid) return best;
    // A narrow slit may clear the centre of the weapon while catching its
    // edge. Test along the rim and verify each contact from the shoulder so
    // that a sample on the wrong side of a wall cannot hit through it.
    if (Math.abs(direction.y) > 0.99) right.set(1, 0, 0);
    else right.set(-direction.z, 0, direction.x).normalize();
    up.crossVectors(right, direction).normalize();
    right.crossVectors(direction, up).normalize();
    for (const [x, y] of rim) {
      start
        .copy(origin)
        .addScaledVector(right, x * radius)
        .addScaledVector(up, y * radius);
      const edge = ray(start, direction, best?.distance ?? length);
      if (!edge || edge.distance < 0.0001) continue;
      point.copy(start).addScaledVector(direction, edge.distance);
      axis.copy(point).sub(origin);
      const range = axis.length();
      if (range >= (best?.distance ?? length)) continue;
      const contact = ray(origin, axis.normalize(), range + 0.001);
      if (contact && contact.distance < (best?.distance ?? length))
        best = { ...contact, direction: axis.clone() };
    }
    return best;
  };
}

// Integrate exponential drag exactly. Resolve the normal component against
// the floor/clearance query and preserve the slide along an obstacle.
export function knockback(b, ground, dt) {
  const drag = Math.exp(-dt * 9);
  const dx = (b.pushX * (1 - drag)) / 9,
    dz = (b.pushZ * (1 - drag)) / 9;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  const free = (x, z) => {
    const h = ground(x, z);
    return h != null && h - b.y < 0.32;
  };
  for (let i = 0; i < steps; i++) {
    const x = b.x + dx / steps,
      z = b.z + dz / steps;
    if (b.pushX && free(x, b.z)) b.x = x;
    else b.pushX = 0;
    if (b.pushZ && free(b.x, z)) b.z = z;
    else b.pushZ = 0;
  }
  b.pushX *= drag;
  b.pushZ *= drag;
}
