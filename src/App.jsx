import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  GAME_W,
  GAME_H,
  PX_RATIO,
  JUMP_VELOCITY,
  PIPE_SPAWN_EVERY,
  PIPE_GAP_MIN,
  PIPE_GAP_MAX,
  PIPE_WIDTH,
  GROUND_HEIGHT,
  BIRD_RADIUS,
  BIRD_COLLISION_RADIUS,
  COLORS,
  ASSET_PATHS,
} from "./constants";
import { clamp, circleIntersectsRect } from "./utils";
import { useEvent, useRaf } from "./hooks";
import { useImages } from "./useImages";
import { drawPipeSprite, drawGroundRow, getDigitSprites, drawScoreWithSprites } from "./rendering";
import { makePipePair, updatePipes, applyBirdPhysics } from "./gameLogic";
import { HUD, Leaderboard } from "./components/UI";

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
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboard, setLeaderboard] = useState(() => {
    const saved = localStorage.getItem("flappy_leaderboard");
    return saved ? JSON.parse(saved) : [];
  });
  // input state: whether SPACE is currently held down
  const [spaceDown, setSpaceDown] = useState(false);
  // Animation clock for canvas overlays (title/game over pulse)
  const timeRef = useRef(0);
  const [animTick, setAnimTick] = useState(0);
  // Flash effect on collision (0 = no flash, 1 = full white)
  const [flash, setFlash] = useState(0);
  // Hit state - bird drops when hit but game continues until ground
  const [hit, setHit] = useState(false);

  const spawnTimerRef = useRef(0);
  const canvasRef = useRef(null);
  // scale to fit window while maintaining aspect ratio
  const [scale, setScale] = useState(1);

  // Refs to avoid reading state in RAF loop (major performance boost)
  const birdRef = useRef(bird);
  const pipesRef = useRef(pipes);
  const scoreRef = useRef(score);
  const runningRef = useRef(running);
  const gameOverRef = useRef(gameOver);
  const spaceDownRef = useRef(spaceDown);
  const flashRef = useRef(flash);
  const hitRef = useRef(hit);

  // Sync refs
  useEffect(() => { birdRef.current = bird; }, [bird]);
  useEffect(() => { pipesRef.current = pipes; }, [pipes]);
  useEffect(() => { scoreRef.current = score; }, [score]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { gameOverRef.current = gameOver; }, [gameOver]);
  useEffect(() => { spaceDownRef.current = spaceDown; }, [spaceDown]);
  useEffect(() => { flashRef.current = flash; }, [flash]);
  useEffect(() => { hitRef.current = hit; }, [hit]);

  useEffect(() => {
    let timeoutId;
    function updateScale() {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const scaleW = window.innerWidth / GAME_W;
        const scaleH = window.innerHeight / GAME_H;
        setScale(Math.min(scaleW, scaleH));
      }, 100);
    }
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  const startGame = useCallback(() => {
    if (gameOverRef.current) return;
    setRunning(true);
  }, []);

  const resetGame = useCallback(() => {
    setBird({ x: 120, y: GAME_H / 2, vy: 0 });
    setPipes([]);
    setScore(0);
    setRunning(false);
    setGameOver(false);
    setFlash(0);
    setHit(false);
    spawnTimerRef.current = 0;
    timeRef.current = 0;
  }, []);

  const flap = useCallback(() => {
    if (gameOverRef.current || hitRef.current) return;
    setBird(b => ({ ...b, vy: JUMP_VELOCITY }));
    if (!runningRef.current) setRunning(true);
  }, []);

  // Trigger a brief sprite change to tongue-out for mouse/touch/button flaps
  const tongueBurst = useCallback(() => {
    setSpaceDown(true);
    setTimeout(() => setSpaceDown(false), 140);
  }, []);

  // Compose a flap that also triggers the tongue burst (non-key inputs)
  const flapWithTongue = useCallback(() => {
    flap();
    tongueBurst();
  }, [flap, tongueBurst]);

  const togglePause = useCallback(() => {
    if (gameOverRef.current) return;
    setRunning(r => !r);
  }, []);

  // input bindings with memoized handlers
  const handleMouseDown = useCallback(() => flapWithTongue(), [flapWithTongue]);
  const handleTouchStart = useCallback(() => flapWithTongue(), [flapWithTongue]);
  const handleKeyDown = useCallback((e) => {
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) flap();
      setSpaceDown(true);
    } else if (e.key?.toLowerCase() === "p") {
      togglePause();
    } else if (e.key?.toLowerCase() === "r") {
      resetGame();
    }
  }, [flap, togglePause, resetGame]);
  const handleKeyUp = useCallback((e) => {
    if (e.code === "Space" || e.key === " ") setSpaceDown(false);
  }, []);

  useEvent(window, "mousedown", handleMouseDown);
  useEvent(window, "touchstart", handleTouchStart, { passive: true });
  useEvent(window, "keydown", handleKeyDown);
  useEvent(window, "keyup", handleKeyUp);

  // main loop - optimized with batched updates
  useRaf(running, (dt) => {
    // Calculate all changes using refs
    let newBird = applyBirdPhysics(birdRef.current, dt);
    let newPipes = pipesRef.current;
    let didScore = false;
    let didCollide = false;
    const isHit = hitRef.current;

    // spawn pipes only if not hit
    if (!isHit) {
      spawnTimerRef.current += dt * 1000;
      if (spawnTimerRef.current >= PIPE_SPAWN_EVERY) {
        spawnTimerRef.current = 0;
        newPipes = [...newPipes, makePipePair(GAME_W + 100)];
      }
    }

    // move pipes
    newPipes = updatePipes(newPipes, dt);

    // scoring only if not hit
    if (!isHit) {
      const bx = newBird.x;
      newPipes = newPipes.map(p => {
        if (!p.scored && p.x + PIPE_WIDTH < bx) {
          didScore = true;
          return { ...p, scored: true };
        }
        return p;
      });
    }

    // ground collision - ends game
    const maxY = GAME_H - GROUND_HEIGHT - BIRD_RADIUS;
    if (newBird.y >= maxY) {
      newBird = { ...newBird, y: maxY };
      if (!isHit) setFlash(1); // Flash on ground collision if not already hit
      didCollide = true; // End game when hitting ground
    } else if (newBird.y <= BIRD_RADIUS && !isHit) {
      newBird = { ...newBird, y: BIRD_RADIUS, vy: 0 };
    }

    // pipe collision - set hit state and flash, but keep bird falling
    if (!isHit && !didCollide) {
      const pipeHit = newPipes.some(p =>
        circleIntersectsRect(newBird.x, newBird.y, BIRD_COLLISION_RADIUS, p.top.x, p.top.y, p.top.w, p.top.h) ||
        circleIntersectsRect(newBird.x, newBird.y, BIRD_COLLISION_RADIUS, p.bottom.x, p.bottom.y, p.bottom.w, p.bottom.h)
      );
      if (pipeHit) {
        setHit(true);
        setFlash(1);
        // Force bird to drop fast
        newBird = { ...newBird, vy: 600 };
      }
    }

    // Batch all state updates at once
    setBird(newBird);
    setPipes(newPipes);
    if (didScore) setScore(s => s + 1);
    if (didCollide) {
      gameEnd();
    }
  });

  // Animate overlays (pulse) when not running or when game over at 60fps
  useRaf(!running || gameOver, (dt) => {
    timeRef.current += dt;
    // Update every frame for smooth 60fps animation
    setAnimTick(t => t + dt);
  });

  // Fade out flash effect
  useEffect(() => {
    if (flash > 0) {
      const timer = setTimeout(() => {
        setFlash(f => Math.max(0, f - 0.1));
      }, 16); // ~60fps
      return () => clearTimeout(timer);
    }
  }, [flash]);

  const gameEnd = useCallback(() => {
    setRunning(false);
    setGameOver(true);
    
    // Update personal best
    setBest(prev => {
      const next = Math.max(prev, scoreRef.current);
      localStorage.setItem("flappy_best", String(next));
      return next;
    });

    // Add to leaderboard
    const currentScore = scoreRef.current;
    if (currentScore > 0) {
      // Get or create anonymous player ID
      let playerId = localStorage.getItem("flappy_player_id");
      if (!playerId) {
        playerId = "Player_" + Math.random().toString(36).substr(2, 6).toUpperCase();
        localStorage.setItem("flappy_player_id", playerId);
      }

      setLeaderboard(prev => {
        const newEntry = {
          id: Date.now(),
          playerId,
          score: currentScore,
          date: new Date().toISOString(),
        };
        
        // Add new entry and sort by score descending
        const updated = [...prev, newEntry]
          .sort((a, b) => b.score - a.score)
          .slice(0, 10); // Keep top 10
        
        localStorage.setItem("flappy_leaderboard", JSON.stringify(updated));
        return updated;
      });
    }
  }, []);

  // Memoize digit sprites to avoid recalculating every frame
  const digitSprites = useMemo(() => getDigitSprites(images), [images]);

  // drawing
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = PX_RATIO;
    c.width = GAME_W * dpr;
    c.height = GAME_H * dpr;
    c.style.width = GAME_W + "px";
    c.style.height = GAME_H + "px";

    const ctx = c.getContext("2d", {
      alpha: false,        // No transparency = faster rendering
      desynchronized: true // Allow async rendering
    });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low"; // Faster than "high"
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
      ctx.font = `700 24px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fillText(`Score: ${score}`, 2, baseFontPx + 32);
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillText(`Score: ${score}`, 0, baseFontPx + 30);
      ctx.font = `600 16px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillText("Press R to restart", 0, baseFontPx + 52);
      ctx.restore();
    }

    // score (sprites if available, else text)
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

    // White flash overlay on collision
    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flash * 0.8})`;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }
  }, [pipes, bird, score, images, animTick, running, gameOver, spaceDown, flash, digitSprites]);

  // container UI
  const currentPlayerId = localStorage.getItem("flappy_player_id");

  return (
    <div className="app-fullscreen">
      <div
        className="game-stage"
        style={{ transform: `scale(${scale})`, transformOrigin: "center" }}
        onMouseDown={startGame}
        onTouchStart={startGame}
      >
        <canvas ref={canvasRef} className="game-canvas" />
        <HUD
          score={score}
          best={best}
          running={running}
          gameOver={gameOver}
          onReset={resetGame}
          onPauseToggle={togglePause}
          onFlap={flapWithTongue}
          onShowLeaderboard={() => setShowLeaderboard(true)}
        />
        {showLeaderboard && (
          <Leaderboard 
            leaderboard={leaderboard} 
            onClose={() => setShowLeaderboard(false)}
            currentPlayerId={currentPlayerId}
          />
        )}
      </div>
    </div>
  );
}

