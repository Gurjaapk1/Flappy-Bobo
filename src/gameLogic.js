import { GAME_H, GROUND_HEIGHT, PIPE_WIDTH, PIPE_SPEED, GRAVITY, TERMINAL_VY, PIPE_GAP_MIN, PIPE_GAP_MAX } from "./constants";
import { randBetween, clamp } from "./utils";

export function makePipePair(startX) {
  const gap = randBetween(PIPE_GAP_MIN, PIPE_GAP_MAX);
  const topHeight = randBetween(40, GAME_H - GROUND_HEIGHT - 40 - gap);
  return {
    x: startX,
    top: { x: startX, y: 0, w: PIPE_WIDTH, h: topHeight },
    bottom: { x: startX, y: topHeight + gap, w: PIPE_WIDTH, h: GAME_H - GROUND_HEIGHT - (topHeight + gap) },
    scored: false,
  };
}

export function updatePipes(pipes, dt) {
  const dx = PIPE_SPEED * dt;
  const moved = pipes.map(p => ({
    ...p,
    x: p.x - dx,
    top: { ...p.top, x: p.top.x - dx },
    bottom: { ...p.bottom, x: p.bottom.x - dx },
  }));
  return moved.filter(p => p.x + PIPE_WIDTH > -80);
}

export function applyBirdPhysics(bird, dt) {
  let vy = clamp(bird.vy + GRAVITY * dt, -Infinity, TERMINAL_VY);
  let y = bird.y + vy * dt;
  return { ...bird, vy, y };
}
