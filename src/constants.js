// Game dimensions and rendering
export const GAME_W = 420;
export const GAME_H = 680;
export const PX_RATIO = typeof window !== "undefined" ? Math.max(1, Math.floor(window.devicePixelRatio || 1)) : 1;

// Physics constants
export const GRAVITY = 1900; // px/s^2
export const JUMP_VELOCITY = -480; // px/s
export const TERMINAL_VY = 900; // clamp

// Pipe configuration
export const PIPE_SPEED = 180; // px/s leftward
export const PIPE_SPAWN_EVERY = 1200; // ms
export const PIPE_GAP_MIN = 125;
export const PIPE_GAP_MAX = 200;
export const PIPE_WIDTH = 70;

// Ground and bird
export const GROUND_HEIGHT = 90;
export const BIRD_RADIUS = 29;
export const BIRD_COLLISION_RADIUS = Math.round(BIRD_RADIUS * 0.6);

// Pipe sprite dimensions
export const PIPE_SPRITE_SRC_W = 52;
export const PIPE_SPRITE_SRC_H = 320;
export const PIPE_CAP_SRC_PX = 26;
export const PIPE_CAP_SRC_RATIO = PIPE_CAP_SRC_PX / PIPE_SPRITE_SRC_H;

// Fallback colors
export const COLORS = {
  bg: "#87CEEB",
  groundTop: "#8B5A2B",
  ground: "#D2B48C",
  pipe: "#4CAF50",
  pipeDark: "#2E7D32",
  bird: "#FFD166",
  birdBeak: "#F2994A",
  text: "#0f172a",
};

// Asset paths
export const ASSET_PATHS = {
  bg: "/images/background-night.png",
  birdClosed: "/images/Bobo-rg.png",
  birdTongue: "/images/Bobo-tg.png",
  bird: "/images/bird.svg",
  pipeTexture: "/images/pipe-green.png",
  groundTexture: "/images/base.png",
  digit0: "/images/digits/0.png",
  digit1: "/images/digits/1.png",
  digit2: "/images/digits/2.png",
  digit3: "/images/digits/3.png",
  digit4: "/images/digits/4.png",
  digit5: "/images/digits/5.png",
  digit6: "/images/digits/6.png",
  digit7: "/images/digits/7.png",
  digit8: "/images/digits/8.png",
  digit9: "/images/digits/9.png",
};
