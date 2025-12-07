import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";

/**
 * Flappy Bird – Modular React Single‑File App
 * -----------------------------------------------------------
 * This file is intentionally organized in **modules** inside one file
 * so you can copy/paste into a larger project or split into files later.
 *
 * MODULES (search for headings):
 *   1) constants
 *   2) utils/collision
 *   3) hooks/useRaf, hooks/useEvent
 *   4) core/pipeFactory, core/physics
 *   5) ui/HUD
 *   6) Game component (canvas renderer + loop)
 *
 * Quick start: Drop this file into a React project and render <FlappyBird />.
 * No external assets or libs required. Tailwind classes are used for UI polish,
 * but you can remove them if you don’t use Tailwind.
 */

// -----------------------------------------------------------
// 1) constants
// -----------------------------------------------------------
const GAME_W = 420;
const GAME_H = 680;
const PX_RATIO = typeof window !== "undefined" ? Math.max(1, Math.floor(window.devicePixelRatio || 1)) : 1;

const GRAVITY = 1900; // px/s^2
const JUMP_VELOCITY = -480; // px/s
const TERMINAL_VY = 900; // clamp

const PIPE_SPEED = 180; // px/s leftward
const PIPE_SPAWN_EVERY = 1200; // ms
const PIPE_GAP_MIN = 125;
const PIPE_GAP_MAX = 200;
const PIPE_WIDTH = 70;
const GROUND_HEIGHT = 90;
const BIRD_RADIUS = 29;
// Use a slightly smaller radius for collision to account for transparent padding in bird sprites
const BIRD_COLLISION_RADIUS = Math.round(BIRD_RADIUS * 0.6);
// Pipe sprite source dimensions and fixed cap height (for 52x320 sprite)
const PIPE_SPRITE_SRC_W = 52;
const PIPE_SPRITE_SRC_H = 320;
const PIPE_CAP_SRC_PX = 26; // source pixels for the pipe mouth/cap
const PIPE_CAP_SRC_RATIO = PIPE_CAP_SRC_PX / PIPE_SPRITE_SRC_H; // ~0.08125

const COLORS = {
  bg: "#87CEEB", // sky
  groundTop: "#8B5A2B",
  ground: "#D2B48C",
  pipe: "#4CAF50",
  pipeDark: "#2E7D32",
  bird: "#FFD166",
  birdBeak: "#F2994A",
  text: "#0f172a",
};

// Optional image assets from /public (swap these paths or drop files with same names)
// You can replace .svg with .png/.jpg as desired.
const ASSET_PATHS = {
  bg: "/images/background-night.png",
  // Dog head sprites: closed mouth vs tongue out
  birdClosed: "/images/Bobo-rg.png", // update if your filename/path differs
  birdTongue: "/images/Bobo-tg.png", // update if your filename/path differs
  // Fallback bird sprite
  bird: "/images/bird.svg",
  pipeTexture: "/images/pipe-green.png",
  groundTexture: "/images/base.png",
  // Optional digit sprites for score. Place files in /public/images/digits/0.png ... 9.png
  // Update these paths to match your filenames if different.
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

// -----------------------------------------------------------
// 2) utils/collision
// -----------------------------------------------------------
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

/** Circle vs AABB collision */
function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
  const nearestX = clamp(cx, rx, rx + rw);
  const nearestY = clamp(cy, ry, ry + rh);
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return (dx * dx + dy * dy) <= r * r;
}

// -----------------------------------------------------------
// 3) hooks/useRaf, hooks/useEvent
// -----------------------------------------------------------
function useEvent(target, type, handler, options) {
  useEffect(() => {
    if (!target) return;
    target.addEventListener(type, handler, options);
    return () => target.removeEventListener(type, handler, options);
  }, [target, type, handler, options]);
}

function useRaf(active, cb) {
  const cbRef = useRef(cb);
  cbRef.current = cb;

  useEffect(() => {
    if (!active) return;
    let rafId, last = performance.now();
    const loop = (t) => {
      const dt = (t - last) / 1000; // seconds
      last = t;
      cbRef.current?.(dt);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [active]);
}

// Load images from the public folder. Returns a map of HTMLImageElement or null if failed.
function useImages(paths) {
  const [imgs, setImgs] = useState({});

  useEffect(() => {
    let mounted = true;
    const entries = Object.entries(paths || {});
    if (!entries.length) return setImgs({});

    Promise.all(entries.map(([key, src]) => new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve([key, img]);
      img.onerror = () => resolve([key, null]);
      img.src = src;
    }))).then(pairs => {
      if (!mounted) return;
      const map = Object.fromEntries(pairs);
      setImgs(map);
    });

    return () => { mounted = false; };
  }, [JSON.stringify(paths)]);

  return imgs;
}

// Draw a pipe as two slices: a fixed-height cap (mouth) and a stretchable body.
// flipped=false => bottom pipe (cap at top). flipped=true => top pipe (cap at bottom, mirrored).
function drawPipeSprite(ctx, img, x, y, w, h, flipped = false) {
  if (!img || w <= 0 || h <= 0) return;

  // Compute source slice heights based on actual image height
  const srcH = img.naturalHeight || img.height || PIPE_SPRITE_SRC_H;
  const srcW = img.naturalWidth || img.width || PIPE_SPRITE_SRC_W;
  let capSrcH = Math.max(1, Math.round(srcH * PIPE_CAP_SRC_RATIO));
  const bodySrcH = Math.max(0, srcH - capSrcH);

  // Scale cap height proportionally to width; body will fill remaining height
  const scaleX = w / srcW;
  let capDestH = Math.max(2, Math.round(capSrcH * scaleX));
  if (capDestH > h) capDestH = h; // very short pipe: cap only
  const bodyDestH = Math.max(0, h - capDestH);

  if (!flipped) {
    // Bottom pipe: draw body below the cap
    if (bodyDestH > 0 && bodySrcH > 0) {
      ctx.drawImage(
        img,
        0, capSrcH, srcW, bodySrcH,
        x, y + capDestH, w, bodyDestH
      );
    }
    // Cap at the top of the pipe rect
    ctx.drawImage(
      img,
      0, 0, srcW, capSrcH,
      x, y, w, capDestH
    );
  } else {
    // Top pipe: mirror vertically so cap sits at the bottom opening
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(1, -1);
    const dx = -w / 2;
    const dy = -h / 2;

    if (bodyDestH > 0 && bodySrcH > 0) {
      ctx.drawImage(
        img,
        0, capSrcH, srcW, bodySrcH,
        dx, dy + capDestH, w, bodyDestH
      );
    }
    ctx.drawImage(
      img,
      0, 0, srcW, capSrcH,
      dx, dy, w, capDestH
    );
    ctx.restore();
  }
}

// Draw the ground by scaling the base texture to the target ground height
// and tiling it horizontally across the canvas width (no vertical tiling).
function drawGroundRow(ctx, img, canvasWidth, groundHeight, destY) {
  if (!img) return;
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return;
  const scale = groundHeight / srcH;
  const tileW = Math.max(1, Math.ceil(srcW * scale));
  for (let x = 0; x < canvasWidth; x += tileW) {
    ctx.drawImage(img, 0, 0, srcW, srcH, x, destY, tileW, groundHeight);
  }
}

// Build a digit image map ["0".."9"] -> HTMLImageElement | null
function getDigitSprites(images) {
  const map = {};
  for (let d = 0; d <= 9; d++) {
    map[String(d)] = images[`digit${d}`] || null;
  }
  return map;
}

// Draw numeric text using digit sprites centered at (centerX, baselineY)
// Options: height (px), gap (px between digits), shadow (boolean)
function drawScoreWithSprites(ctx, value, centerX, baselineY, digitSprites, opts = {}) {
  const text = String(value);
  const digits = [...text];
  const hasAll = digits.every(ch => digitSprites[ch]);
  if (!hasAll) return false; // signal caller to fallback to text

  const height = opts.height ?? 36;
  const gap = opts.gap ?? 2;
  const shadow = opts.shadow ?? true;

  // Measure widths using each sprite's intrinsic aspect ratio
  const sizes = digits.map(ch => {
    const img = digitSprites[ch];
    const w = img.naturalWidth || img.width || 10;
    const h = img.naturalHeight || img.height || 10;
    const aspect = w / h || 1;
    const drawW = Math.round(height * aspect);
    return { ch, img, drawW };
  });
  const totalWidth = sizes.reduce((acc, s, i) => acc + s.drawW + (i ? gap : 0), 0);
  let x = Math.round(centerX - totalWidth / 2);

  // Optional drop shadow pass
  if (shadow) {
    const sx = 2, sy = 2;
    ctx.globalAlpha = 0.18;
    for (const s of sizes) {
      ctx.drawImage(s.img, x + sx, baselineY - height + sy, s.drawW, height);
      x += s.drawW + gap;
    }
    ctx.globalAlpha = 1;
    x = Math.round(centerX - totalWidth / 2);
  }

  // Main pass
  for (const s of sizes) {
    ctx.drawImage(s.img, x, baselineY - height, s.drawW, height);
    x += s.drawW + gap;
  }
  return true;
}

// -----------------------------------------------------------
// 4) core/pipeFactory, core/physics
// -----------------------------------------------------------
function randBetween(min, max) { return Math.random() * (max - min) + min; }

function makePipePair(startX) {
  const gap = randBetween(PIPE_GAP_MIN, PIPE_GAP_MAX);
  const topHeight = randBetween(40, GAME_H - GROUND_HEIGHT - 40 - gap);
  return {
    x: startX,
    top: { x: startX, y: 0, w: PIPE_WIDTH, h: topHeight },
    bottom: { x: startX, y: topHeight + gap, w: PIPE_WIDTH, h: GAME_H - GROUND_HEIGHT - (topHeight + gap) },
    scored: false,
  };
}

function updatePipes(pipes, dt) {
  // move left
  const dx = PIPE_SPEED * dt;
  const moved = pipes.map(p => ({
    ...p,
    x: p.x - dx,
    top: { ...p.top, x: p.top.x - dx },
    bottom: { ...p.bottom, x: p.bottom.x - dx },
  }));
  // cull offscreen
  return moved.filter(p => p.x + PIPE_WIDTH > -80);
}

function applyBirdPhysics(bird, dt) {
  let vy = clamp(bird.vy + GRAVITY * dt, -Infinity, TERMINAL_VY);
  let y = bird.y + vy * dt;
  return { ...bird, vy, y };
}

// -----------------------------------------------------------
// 5) ui/HUD
// -----------------------------------------------------------
function HUD({ score, best, running, gameOver, onReset, onPauseToggle, onFlap }) {
  return (
    <div className="absolute inset-0 pointer-events-none select-none">
      {/* Top bar */}
      <div className="flex items-center justify-between p-3 text-sm md:text-base">
        <div className="rounded-xl bg-white/70 backdrop-blur px-3 py-1 shadow pointer-events-auto">
          <span className="font-semibold">Score:</span> {score}
        </div>
        <div className="rounded-xl bg-white/70 backdrop-blur px-3 py-1 shadow pointer-events-auto">
          <span className="font-semibold">Best:</span> {best}
        </div>
      </div>

      {/* Center overlays */}
      {!running && !gameOver && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="pointer-events-auto rounded-2xl bg-white/80 backdrop-blur px-6 py-4 shadow-xl text-center">
            <h2 className="bobo-title text-2xl font-extrabold mb-1">Flappy Bobo</h2>
            <p className="text-sm opacity-80">Press <kbd>SPACE</kbd> / click / tap to start</p>
          </div>
        </div>
      )}

      {gameOver && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="pointer-events-auto rounded-2xl bg-white/90 backdrop-blur px-6 py-5 shadow-2xl text-center">
            <h2 className="text-xl font-extrabold mb-1">Game Over</h2>
            <p className="text-sm mb-3 opacity-80">Your score: <span className="font-semibold">{score}</span></p>
            <div className="flex gap-2 justify-center">
              <button onClick={onReset} className="pointer-events-auto rounded-xl px-4 py-2 bg-black text-white shadow active:scale-95">Restart</button>
              <button onClick={onFlap} className="pointer-events-auto rounded-xl px-4 py-2 bg-gray-900/80 text-white shadow active:scale-95">Flap</button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom buttons */}
      <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-3">
        <button onClick={onPauseToggle} className="pointer-events-auto rounded-full px-4 py-2 bg-white/80 backdrop-blur shadow">
          {running ? "Pause" : "Resume"}
        </button>
        <button onClick={onReset} className="pointer-events-auto rounded-full px-4 py-2 bg-white/80 backdrop-blur shadow">Reset</button>
        <button onClick={onFlap} className="pointer-events-auto rounded-full px-4 py-2 bg-white/80 backdrop-blur shadow">Flap</button>
      </div>
    </div>
  );
}

// -----------------------------------------------------------
// 6) Game component (canvas renderer + loop)
// -----------------------------------------------------------
export default function FlappyBird() {
  // optional images (served from /public)
  const images = useImages(ASSET_PATHS);
  // world state
  const [bird, setBird] = useState({ x: 120, y: GAME_H / 2, vy: 0 });
  const [pipes, setPipes] = useState([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("flappy_best") || 0));
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  // input state: whether SPACE is currently held down
  const [spaceDown, setSpaceDown] = useState(false);
  // Animation clock for canvas overlays (title/game over pulse)
  const timeRef = useRef(0);
  const [animTick, setAnimTick] = useState(0);

  const spawnTimerRef = useRef(0);
  const canvasRef = useRef(null);

  const startGame = useCallback(() => {
    if (gameOver) return; // allow resume only if paused
    setRunning(true);
  }, [gameOver]);

  const resetGame = useCallback(() => {
    setBird({ x: 120, y: GAME_H / 2, vy: 0 });
    setPipes([]);
    setScore(0);
    setRunning(false);
    setGameOver(false);
    spawnTimerRef.current = 0;
  }, []);

  const flap = useCallback(() => {
    setBird(b => ({ ...b, vy: JUMP_VELOCITY }));
    if (!running && !gameOver) setRunning(true);
  }, [running, gameOver]);

  const togglePause = useCallback(() => {
    if (gameOver) return;
    setRunning(r => !r);
  }, [gameOver]);

  // input bindings
  useEvent(window, "mousedown", () => flap());
  useEvent(window, "touchstart", () => flap(), { passive: true });
  useEvent(window, "keydown", (e) => {
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) flap();
      setSpaceDown(true);
    } else if (e.key?.toLowerCase() === "p") {
      togglePause();
    } else if (e.key?.toLowerCase() === "r") {
      resetGame();
    }
  });
  useEvent(window, "keyup", (e) => {
    if (e.code === "Space" || e.key === " ") setSpaceDown(false);
  });

  // main loop
  useRaf(running, (dt) => {
    setBird(b => applyBirdPhysics(b, dt));

    // spawn pipes
    spawnTimerRef.current += dt * 1000;
    if (spawnTimerRef.current >= PIPE_SPAWN_EVERY) {
      spawnTimerRef.current = 0;
      setPipes(prev => [...prev, makePipePair(GAME_W + 100)]);
    }

    // move pipes
    setPipes(prev => updatePipes(prev, dt));

    // scoring & collision
    setPipes(prev => {
      let didScore = false;
      const bx = birdRef.current?.x ?? bird.x;
      for (const p of prev) {
        if (!p.scored && p.x + PIPE_WIDTH < bx) {
          p.scored = true;
          didScore = true;
        }
      }
      if (didScore) setScore(s => s + 1);
      return [...prev];
    });

    // ground/ceiling collide
    setBird(b => {
      const maxY = GAME_H - GROUND_HEIGHT - BIRD_RADIUS;
      if (b.y >= maxY) {
        gameEnd();
        return { ...b, y: maxY };
      }
      if (b.y <= BIRD_RADIUS) return { ...b, y: BIRD_RADIUS, vy: 0 };
      return b;
    });

    // pipe collision
    const bNow = birdRef.current;
    const pNow = pipesRef.current;
    if (bNow && pNow) {
      const hit = pNow.some(p =>
        circleIntersectsRect(bNow.x, bNow.y, BIRD_COLLISION_RADIUS, p.top.x, p.top.y, p.top.w, p.top.h) ||
        circleIntersectsRect(bNow.x, bNow.y, BIRD_COLLISION_RADIUS, p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h)
      );
      if (hit) gameEnd();
    }
  });

  // Animate overlays (pulse) when not running or when game over
  useRaf(!running || gameOver, (dt) => {
    timeRef.current += dt;
    // bump a tiny state to re-run the draw effect periodically
    setAnimTick(t => t + dt);
  });

  // refs mirror state for inside RAF
  const birdRef = useRef(bird); useEffect(() => { birdRef.current = bird; });
  const pipesRef = useRef(pipes); useEffect(() => { pipesRef.current = pipes; });

  const gameEnd = useCallback(() => {
    setRunning(false);
    setGameOver(true);
    setBest(prev => {
      const next = Math.max(prev, scoreRef.current);
      localStorage.setItem("flappy_best", String(next));
      return next;
    });
  }, []);

  const scoreRef = useRef(score); useEffect(() => { scoreRef.current = score; });

  // drawing
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = PX_RATIO;
    c.width = GAME_W * dpr;
    c.height = GAME_H * dpr;
    c.style.width = GAME_W + "px";
    c.style.height = GAME_H + "px";

    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // background (image or solid color)
    if (images.bg) {
      ctx.drawImage(images.bg, 0, 0, GAME_W, GAME_H);
    } else {
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }

    // pipes
    for (const p of pipes) {
      if (images.pipeTexture) {
        const img = images.pipeTexture;
        // bottom pipe (upright)
        drawPipeSprite(ctx, img, p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h, false);
        // top pipe (flipped)
        drawPipeSprite(ctx, img, p.top.x, p.top.y, p.top.w, p.top.h, true);
        // Skip vector caps when using images
      } else {
        // vector fallback
        ctx.fillStyle = COLORS.pipe;
        ctx.fillRect(p.top.x, p.top.y, p.top.w, p.top.h);
        ctx.fillRect(p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h);
        ctx.fillStyle = COLORS.pipeDark;
        ctx.fillRect(p.top.x, Math.max(0, p.top.h - 10), p.top.w, 10);
        ctx.fillRect(p.bottom.x, p.bottom.y, p.bottom.w, 10);
      }
    }

    // ground
    if (images.groundTexture) {
      drawGroundRow(ctx, images.groundTexture, GAME_W, GROUND_HEIGHT, GAME_H - GROUND_HEIGHT);
    } else {
      ctx.fillStyle = COLORS.ground;
      ctx.fillRect(0, GAME_H - GROUND_HEIGHT, GAME_W, GROUND_HEIGHT);
    }
    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(0, GAME_H - GROUND_HEIGHT, GAME_W, 8);

  // bird
    ctx.save();
    const angle = clamp(bird.vy / 600, -0.6, 0.6); // tilt with velocity
    ctx.translate(bird.x, bird.y);
    ctx.rotate(angle);
    // choose sprite based on spacebar state
    const birdImg = (spaceDown ? images.birdTongue : images.birdClosed) || images.bird;
    if (birdImg) {
      const size = BIRD_RADIUS * 2;
      // draw centered at (0,0) after transform
      ctx.drawImage(birdImg, -BIRD_RADIUS, -BIRD_RADIUS, size, size);
    } else {
      // fallback vector bird
      ctx.fillStyle = COLORS.bird;
      ctx.beginPath();
      ctx.arc(0, 0, BIRD_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      // wing
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.beginPath();
      ctx.ellipse(-4, 0, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // eye
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(6, -4, 3, 0, Math.PI * 2);
      ctx.fill();
      // beak
      ctx.fillStyle = COLORS.birdBeak;
      ctx.beginPath();
      ctx.moveTo(BIRD_RADIUS - 2, 0);
      ctx.lineTo(BIRD_RADIUS + 10, 4);
      ctx.lineTo(BIRD_RADIUS + 10, -4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Title overlay on canvas when not running and not game over
    if (!running && !gameOver) {
      ctx.save();
      ctx.textAlign = "center";
      const t = timeRef.current || 0;
      const scale = 1 + 0.06 * Math.sin(t * 4);
      const baseFontPx = 36;
      ctx.translate(GAME_W / 2, GAME_H * 0.36);
      ctx.scale(scale, scale);
      ctx.font = `800 ${baseFontPx}px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillText("Flappy Bobo", 2, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("Flappy Bobo", 0, 0);
      ctx.font = `600 14px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillText("Press SPACE / click / tap to start", 0, baseFontPx + 18);
      ctx.restore();
    }

    // Game Over canvas overlay
    if (gameOver) {
      ctx.save();
      ctx.textAlign = "center";
      const t = timeRef.current || 0;
      const scale = 1 + 0.03 * Math.sin(t * 6);
      const baseFontPx = 40;
      ctx.translate(GAME_W / 2, GAME_H * 0.4);
      ctx.scale(scale, scale);
      ctx.font = `900 ${baseFontPx}px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillText("Game Over", 3, 3);
      ctx.fillStyle = "#ffe2e2";
      ctx.fillText("Game Over", 0, 0);
      ctx.font = `600 16px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillText("Press R to restart", 0, baseFontPx + 22);
      ctx.restore();
    }

    // score (sprites if available, else text)
    const digitSprites = getDigitSprites(images);
    const drewSprites = drawScoreWithSprites(ctx, score, GAME_W / 2, 54, digitSprites, { height: 36, gap: 2, shadow: true });
    if (!drewSprites) {
      // fallback text (shadowed)
      ctx.font = "bold 28px ui-sans-serif, system-ui, -apple-system";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,0.15)";
      ctx.fillText(String(score), GAME_W / 2 + 2, 54 + 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(score), GAME_W / 2, 54);
    }
  }, [pipes, bird, score, images, animTick, running, gameOver, spaceDown]);

  // container UI
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-slate-100">
      <div className="relative" onMouseDown={startGame} onTouchStart={startGame}>
        <canvas ref={canvasRef} className="rounded-2xl shadow-2xl border border-slate-300" />
        <HUD
          score={score}
          best={best}
          running={running}
          gameOver={gameOver}
          onReset={resetGame}
          onPauseToggle={togglePause}
          onFlap={flap}
        />
      </div>
    </div>
  );
}
