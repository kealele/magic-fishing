import type * as Phaser from 'phaser';
import type { LocationArt } from '@core/content/locations';
import type { Rect } from '@core/gesture/types';
import { mulberry32, type Rng } from '@core/util/rng';

/**
 * Процедурный рисунок локации (docs/locations.md): небо, вода и пейзаж на горизонте.
 * Один и тот же рисунок — картинка в карточке на Пристани и неподвижный фон вылазки (BackgroundScene),
 * поэтому всё считается в долях прямоугольника и высоты неба. Случайность — с фиксированным зерном: рисунок не «прыгает».
 * `sceneryTop` — откуда считать небо для пейзажа (на фоне вылазки верх экрана закрыт HUD — пейзаж ниже, в зоне рисования).
 * Позже заменяется картинками.
 */
export function drawLocationScene(g: Phaser.GameObjects.Graphics, art: LocationArt, r: Rect, horizonY: number, sceneryTop = r.y): void {
  const waterH = Math.max(1, r.y + r.height - horizonY);
  const rng = mulberry32(art.scenery.length * 7919 + 13);
  g.fillGradientStyle(art.skyTop, art.skyTop, art.skyBottom, art.skyBottom, 1).fillRect(r.x, r.y, r.width, Math.max(1, horizonY - r.y));
  const top = Math.min(Math.max(r.y, sceneryTop), horizonY - 1);
  const s: Scene = { g, art, r: { ...r, y: top, height: r.y + r.height - top }, hy: horizonY, skyH: horizonY - top, waterH, rng };
  if (art.scenery === 'lake') lake(s);
  else if (art.scenery === 'swamp') swamp(s);
  else fjord(s);
}

interface Scene {
  g: Phaser.GameObjects.Graphics;
  art: LocationArt;
  r: Rect;
  hy: number;
  skyH: number;
  waterH: number;
  rng: Rng;
}

const water = ({ g, art, r, hy, waterH }: Scene): void => {
  g.fillGradientStyle(art.waterTop, art.waterTop, art.waterBottom, art.waterBottom, 1).fillRect(r.x, hy, r.width, waterH);
};

const stars = ({ g, r, skyH, rng }: Scene, n: number, top = 0.75): void => {
  const size = Math.max(0.8, Math.min(1.6, skyH * 0.01));
  for (let i = 0; i < n; i++) g.fillStyle(0xeaf4ff, 0.25 + rng() * 0.4).fillCircle(r.x + rng() * r.width, r.y + rng() * skyH * top, size * (0.6 + rng() * 0.6));
};

const moon = ({ g, r, skyH }: Scene, fx: number, color: number, alpha: number): void => {
  const x = r.x + r.width * fx, y = r.y + skyH * 0.42;
  const rad = Math.max(5, Math.min(16, skyH * 0.09));
  g.fillStyle(color, 0.08).fillCircle(x, y, rad * 2.9);
  g.fillStyle(color, alpha).fillCircle(x, y, rad);
};

/** Дорожка от луны на воде. */
const moonPath = ({ g, r, hy, waterH }: Scene, fx: number, color: number): void => {
  const x = r.x + r.width * fx;
  for (let i = 0; i < 5; i++) {
    const y = hy + waterH * (0.06 + i * 0.09);
    g.fillStyle(color, 0.16 - i * 0.025).fillEllipse(x, y, r.width * (0.06 + i * 0.02), Math.max(1.5, waterH * 0.018));
  }
};

/** Тихое озеро: звёзды, луна, пологие холмы на том берегу. */
function lake(s: Scene): void {
  const { g, r, hy, skyH } = s;
  stars(s, 22);
  moon(s, 0.78, 0xeaf4ff, 0.85);
  for (const [fx, fw, fh, c] of [[0.15, 0.55, 0.32, 0x0e2236], [0.55, 0.6, 0.24, 0x0b1d2e], [0.95, 0.5, 0.36, 0x0e2236]] as const) {
    g.fillStyle(c, 1).fillEllipse(r.x + r.width * fx, hy, r.width * fw, skyH * fh * 2);
  }
  water(s);
  moonPath(s, 0.78, 0xeaf4ff);
}

/** Туманное болото: тусклая луна, мёртвые деревья, камыш, туман над водой, кувшинки. */
function swamp(s: Scene): void {
  const { g, r, hy, skyH, waterH, rng } = s;
  stars(s, 8, 0.5);
  moon(s, 0.55, 0xd8f0c0, 0.55);
  const lw = Math.max(1.5, Math.min(5, r.width * 0.006));
  for (const fx of [0.07, 0.19, 0.64, 0.9]) {
    const x = r.x + r.width * fx, h = skyH * (0.5 + rng() * 0.3);
    g.lineStyle(lw * 1.6, 0x0a140f, 1).lineBetween(x, hy, x + lw, hy - h);
    for (let b = 0; b < 3; b++) {
      const by = hy - h * (0.45 + b * 0.18), dir = b % 2 === 0 ? 1 : -1, len = h * (0.35 - b * 0.07);
      g.lineStyle(lw, 0x0a140f, 1).lineBetween(x + lw * 0.5, by, x + dir * len, by - len * 0.5);
    }
  }
  // камыш у берегов
  for (let i = 0; i < 40; i++) {
    const left = i < 20;
    const x = r.x + r.width * (left ? rng() * 0.3 : 0.72 + rng() * 0.28);
    const h = skyH * (0.12 + rng() * 0.2);
    g.lineStyle(Math.max(1, lw * 0.5), 0x0f2116, 1).lineBetween(x, hy + 2, x + (rng() - 0.5) * h * 0.3, hy - h);
  }
  water(s);
  for (let i = 0; i < 6; i++) {
    g.fillStyle(0x1d4a26, 0.9).fillEllipse(r.x + r.width * (0.1 + rng() * 0.8), hy + waterH * (0.12 + rng() * 0.5), r.width * 0.05, Math.max(2, waterH * 0.03));
  }
  // туман
  for (let i = 0; i < 5; i++) {
    g.fillStyle(0xdff5e0, 0.05 + rng() * 0.03).fillEllipse(r.x + r.width * (0.1 + i * 0.2), hy + (rng() - 0.6) * skyH * 0.25, r.width * 0.45, skyH * 0.22);
  }
}

/** Ледяной фьорд: северное сияние, звёзды, заснеженные скалы, льдины. */
function fjord(s: Scene): void {
  const { g, r, hy, skyH, waterH, rng } = s;
  stars(s, 26);
  // северное сияние
  for (const [fy, c, a] of [[0.18, 0x6bffb8, 0.13], [0.28, 0x7fe3ff, 0.1], [0.36, 0xb98cff, 0.07]] as const) {
    g.lineStyle(Math.max(4, skyH * 0.09), c, a);
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = r.x + (r.width * i) / 24;
      const y = r.y + skyH * fy + Math.sin(i * 0.7 + fy * 20) * skyH * 0.06;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokePath();
  }
  // скалы: дальний ряд светлее, ближний темнее; снежные шапки
  const peaks = (n: number, hMin: number, hMax: number, color: number): void => {
    for (let i = 0; i < n; i++) {
      const cx = r.x + r.width * ((i + 0.2 + rng() * 0.6) / n);
      const h = skyH * (hMin + rng() * (hMax - hMin));
      const half = Math.min(r.width / n, h * 0.9);
      const lx = Math.max(r.x, cx - half), rx = Math.min(r.x + r.width, cx + half);
      g.fillStyle(color, 1).fillTriangle(lx, hy, cx, hy - h, rx, hy);
      const k = 0.28;
      g.fillStyle(0xeef7ff, 0.85).fillTriangle(cx - (cx - lx) * k, hy - h * (1 - k), cx, hy - h, cx + (rx - cx) * k, hy - h * (1 - k));
    }
  };
  peaks(5, 0.45, 0.7, 0x3b5a7e);
  peaks(3, 0.35, 0.6, 0x13213a);
  water(s);
  // льдины
  for (let i = 0; i < 6; i++) {
    const x = r.x + r.width * (0.08 + rng() * 0.84), y = hy + waterH * (0.06 + rng() * 0.3), w = r.width * (0.05 + rng() * 0.07);
    const h = Math.max(2, waterH * 0.035);
    g.fillStyle(0xdff4ff, 0.75).fillEllipse(x, y, w, h);
    g.fillStyle(0xffffff, 0.9).fillEllipse(x - w * 0.08, y - h * 0.2, w * 0.6, h * 0.45);
  }
}
