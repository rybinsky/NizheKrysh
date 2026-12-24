// YXZ rotation with local forward along -Z. Fit both angles to four
// supports. Roll is measured after pitch so a cross-slope cannot twist
// the two front contacts out of the same plane as the rear contacts.
export function supportPlane(sample, pose, halfLength, halfWidth) {
  const { x, z, yaw } = pose;
  const sn = Math.sin(yaw),
    cs = Math.cos(yaw);
  const wx = halfWidth * cs,
    wz = halfWidth * sn;
  const dx = halfLength * sn,
    dz = -halfLength * cs;
  const fl = sample(x + dx - wx, z + dz - wz),
    fr = sample(x + dx + wx, z + dz + wz);
  const rl = sample(x - dx - wx, z - dz - wz),
    rr = sample(x - dx + wx, z - dz + wz);
  const pitch = Math.atan((fl + fr - rl - rr) / (4 * halfLength));
  const sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  const roll = Math.atan(((fr + rr - fl - rl) * cp) / (4 * halfWidth));
  const sr = Math.sin(roll),
    cr = Math.cos(roll);
  const y = (fl + fr + rl + rr) * 0.25;
  // Local suspension travel still needed after tilting the rigid frame.
  // Project the vertical residual onto the normal, not the world Y axis.
  function offset(w, d) {
    const lateral = w * cr,
      depth = w * sr * sp + d * cp;
    const height = sample(x + lateral * cs - depth * sn, z + lateral * sn + depth * cs);
    return (height - y - (w * sr * cp - d * sp)) * cp * cr;
  }
  return { y, pitch, roll, offset };
}
