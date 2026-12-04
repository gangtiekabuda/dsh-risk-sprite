/** The dial is a circular viewport over every retained call, without phase pages. */
export function wrapPosition(position: number, count: number): number {
  if (count <= 0 || !Number.isFinite(position)) return 0;
  return ((position % count) + count) % count;
}
export function angleDelta(angle: number, previous: number): number {
  return wrapPosition(angle - previous + 180, 360) - 180;
}
export function ringWindow(count: number, position: number, limit = 21) {
  const visible = Math.min(count, Math.max(1, limit));
  if (!visible) return [];
  const rounded = Math.round(position),
    center = wrapPosition(rounded, count),
    fraction = position - rounded,
    spacing = 360 / visible,
    first = -Math.floor((visible - 1) / 2);
  return Array.from({ length: visible }, (_, slot) => {
    const offset = first + slot;
    return {
      index: wrapPosition(center + offset, count),
      angle: -90 + (offset - fraction) * spacing,
      offset,
    };
  });
}
