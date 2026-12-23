import { MathUtils } from 'three';
const { smoothstep, clamp } = MathUtils;

// The simulation counts down. The camera rig, body rig and enemy use this
// same normalised clock, so the contact frame is independent of frame rate.
export function stroke(axe, swing, hand = 1, impact = 0) {
  const u = clamp(1 - swing, 0, 1);
  const ready = axe ? 0.34 : 0.21,
    hit = axe ? 0.53 : 0.42,
    through = axe ? 0.67 : 0.56;
  const cock = smoothstep(u, 0, ready) * (1 - smoothstep(u, ready, hit));
  // Let the fist / blade meet its contact pose first. The elbow yields
  // after impact and the rib cage follows, without snapping back on frame 1.
  const recoil = 4 * impact * (1 - impact);
  const reach =
    smoothstep(u, ready * 0.91, hit) * (1 - smoothstep(u, hit, axe ? 0.91 : 0.81)) * (1 - 0.22 * recoil);
  const follow = smoothstep(u, hit, through) * (1 - smoothstep(u, through, 1)) * (1 - 0.88 * impact);
  const drive = smoothstep(u, ready * 0.65, hit) * (1 - smoothstep(u, through, 1)) * (1 - 0.09 * recoil);
  const guard = smoothstep(u, 0, ready) * (1 - smoothstep(u, through, 1));
  const side = axe || hand !== -1 ? 1 : -1;
  // Hips and rib cage initiate the turn before the wrist accelerates.
  const turn = side * ((axe ? -0.56 : -0.3) * cock + (axe ? 0.56 : 0.48) * drive + 0.15 * follow);
  const lean = 0.068 * cock - (axe ? 0.21 : 0.15) * drive - 0.087 * follow + 0.034 * impact;
  return { side, cock, reach, follow, drive, guard, turn, lean, impact };
}

// Lower the old item before showing the next one. Aimed or live attacks
// always use the weapon selected by the simulation, even on the swap frame.
export function equipMotion() {
  let held = null,
    progress = 0;
  return (weapon, dt, immediate = false) => {
    if (!held || immediate) {
      held = weapon;
      progress = 0;
    } else if (held !== weapon) {
      progress = Math.min(1, progress + dt / 0.095);
      if (progress === 1) held = weapon;
    } else progress = Math.max(0, progress - dt / 0.157);
    return { held, lower: smoothstep(progress, 0, 1) };
  };
}

// Angles are relative to the wrist. The tool's authored grip already has
// a small forward rake. The cutting edge leads on the downward diagonal.
export function axeAngles({ cock, reach, follow, impact }, pitch = 0) {
  return [
    -0.43 + 1.52 * cock - 0.18 * reach - 1.21 * follow + 0.093 * impact + 0.52 * pitch * reach,
    -0.2 - 0.39 * cock + 0.32 * reach + 0.72 * follow,
    -0.31 - 0.32 * cock + 0.33 * reach + 0.06 * follow,
  ];
}
