# Flappy Bobo

A fast, canvas‑powered Flappy Bird–style game built with React + Vite. Optimized for 60fps, full‑screen play, and mobile/touch. Currently in web app phase. 

## Overview
- Single‑player arcade gameplay with hit/drop/ground game‑over flow.
- Responsive full‑screen layout with GPU‑accelerated canvas.
- Anonymous local leaderboard (top 10) stored in `localStorage`.
- Assets loaded from `public/images/` with safe fallbacks.

## Controls
- `Space` / Click / Tap: Flap
- `R`: Restart
- `P`: Pause/Resume

## Quick Start
```bash
npm install
npm run dev
```
App runs at `http://localhost:5173` by default.

## Build
```bash
npm run build
```
Outputs production assets to `dist/`.

## Deploy
Choose any static host. Common options:
- Netlify: Build `npm run build`, Publish `dist/`
- Vercel: Framework `Vite`, Output `dist/`
- GitHub Pages: set `base` in `vite.config.js` if deploying under a subpath (e.g., `/flappy-bird/`)

Example `vite.config.js` base setting:
```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
	plugins: [react()],
	base: '/flappy-bird/',
})
```

## Assets
Place images in `public/images/` and keep the filenames used by the game or update `ASSET_PATHS` in `src/constants.js`.

Expected files:
- Background: `/images/background-night.png`
- Bird sprites: `/images/Bobo-rg.png`, `/images/Bobo-tg.png`
- Pipe texture: `/images/pipe-green.png`
- Ground texture: `/images/base.png`
- Digit sprites: `/images/digits/0.png` … `/images/digits/9.png`

If an image doesn’t load, rendering falls back to vector shapes and colors.

## Project Structure
```
src/
	App.jsx              // game orchestrator (state, loops, rendering)
	constants.js         // game config and asset paths
	hooks.js             // useRaf, useEvent
	useImages.js         // image loader
	gameLogic.js         // physics and pipe logic
	rendering.js         // canvas drawing utils
	components/UI.jsx    // HUD + Leaderboard
```

## Leaderboard
Scores are saved locally as `{ playerId, score }` and the top 10 are displayed. A player ID is generated automatically on first run and reused for highlighting.

## License
MIT. See `LICENSE`.

