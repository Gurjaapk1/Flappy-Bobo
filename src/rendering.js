import { PIPE_SPRITE_SRC_H, PIPE_SPRITE_SRC_W, PIPE_CAP_SRC_RATIO } from "./constants";

export function drawPipeSprite(ctx, img, x, y, w, h, flipped = false) {
  if (!img || w <= 0 || h <= 0) return;

  const srcH = img.naturalHeight || img.height || PIPE_SPRITE_SRC_H;
  const srcW = img.naturalWidth || img.width || PIPE_SPRITE_SRC_W;
  let capSrcH = Math.max(1, Math.round(srcH * PIPE_CAP_SRC_RATIO));
  const bodySrcH = Math.max(0, srcH - capSrcH);

  const scaleX = w / srcW;
  let capDestH = Math.max(2, Math.round(capSrcH * scaleX));
  if (capDestH > h) capDestH = h;
  const bodyDestH = Math.max(0, h - capDestH);

  if (!flipped) {
    if (bodyDestH > 0 && bodySrcH > 0) {
      ctx.drawImage(
        img,
        0, capSrcH, srcW, bodySrcH,
        x, y + capDestH, w, bodyDestH
      );
    }
    ctx.drawImage(
      img,
      0, 0, srcW, capSrcH,
      x, y, w, capDestH
    );
  } else {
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

export function drawGroundRow(ctx, img, canvasWidth, groundHeight, destY) {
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

export function getDigitSprites(images) {
  const map = {};
  for (let d = 0; d <= 9; d++) {
    map[String(d)] = images[`digit${d}`] || null;
  }
  return map;
}

export function drawScoreWithSprites(ctx, value, centerX, baselineY, digitSprites, opts = {}) {
  const text = String(value);
  const digits = [...text];
  const hasAll = digits.every(ch => digitSprites[ch]);
  if (!hasAll) return false;

  const height = opts.height ?? 36;
  const gap = opts.gap ?? 2;
  const shadow = opts.shadow ?? true;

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

  for (const s of sizes) {
    ctx.drawImage(s.img, x, baselineY - height, s.drawW, height);
    x += s.drawW + gap;
  }
  return true;
}
