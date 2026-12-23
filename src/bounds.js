// The separate canal story takes place inside a closed harbour.
export const worldLimit = 790;
export const harbourLimit = 121;
export function banks(edge) {
  const size = edge * 2 + 8;
  return [-1, 1].flatMap((sign) => [
    { x: 0, z: sign * (edge + 2), w: size, d: 4 },
    { x: sign * (edge + 2), z: 0, w: 4, d: size },
  ]);
}
export const harbourBanks = banks(harbourLimit);
export const outerBanks = banks(worldLimit);
