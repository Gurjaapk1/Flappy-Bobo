export function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
  const nearestX = clamp(cx, rx, rx + rw);
  const nearestY = clamp(cy, ry, ry + rh);
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return (dx * dx + dy * dy) <= r * r;
}

export function randBetween(min, max) {
  return Math.random() * (max - min) + min;
}
