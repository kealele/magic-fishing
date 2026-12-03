import type * as Phaser from 'phaser';
import type { BuildingId } from '@core/content/buildings';
import type { Point, Rect } from '@core/gesture/types';

/** Что нужно сцене хаба от рисунка здания: область клика, огоньки (мерцают), цвет подсветки. Всё — в локальных координатах. */
export interface BuildingArt {
  hit: Rect;
  lights: Point[];
  color: number;
}

/**
 * Процедурные здания хаба (визуал прототипа — без ассетов, GAME_CONCEPT п. 10.12; потом заменяются спрайтами).
 * Начало координат — точка на земле под центром здания, вверх — минус y. u — масштаб (≈ ширина здания).
 * shoreDx / waterDy — где от точки начинается вода (нужно Пристани).
 */
export function drawBuilding(g: Phaser.GameObjects.Graphics, id: BuildingId, u: number, env: { shoreDx: number; waterDy: number }): BuildingArt {
  switch (id) {
    case 'tower': return tower(g, u);
    case 'shop': return shop(g, u);
    case 'board': return board(g, u);
    case 'pier': return pier(g, u, env);
  }
}

const WARM = 0xffe6a8;

/** Залить многоугольник (fillPoints в Phaser 4 требует Vector2). */
export function fillPoly(g: Phaser.GameObjects.Graphics, pts: ReadonlyArray<{ x: number; y: number }>): Phaser.GameObjects.Graphics {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  return g.closePath().fillPath();
}

function tower(g: Phaser.GameObjects.Graphics, u: number): BuildingArt {
  fillPoly(g.fillStyle(0x2b3557, 1), [{ x: -0.36 * u, y: 0 }, { x: 0.36 * u, y: 0 }, { x: 0.28 * u, y: -1.6 * u }, { x: -0.28 * u, y: -1.6 * u }]);
  g.lineStyle(2, 0x3b4a75, 0.7);
  for (let k = 1; k <= 3; k++) {
    const y = -0.4 * k * u, half = (0.36 - 0.05 * k) * u;
    g.lineBetween(-half, y, half, y);
  }
  g.fillStyle(0x3b4a75, 1).fillRect(-0.36 * u, -1.68 * u, 0.72 * u, 0.1 * u);
  g.fillStyle(0x5a3d8f, 1).fillTriangle(-0.44 * u, -1.64 * u, 0.44 * u, -1.64 * u, 0, -2.4 * u);
  g.fillStyle(0x15182a, 1).fillRoundedRect(-0.12 * u, -0.36 * u, 0.24 * u, 0.36 * u, { tl: 0.12 * u, tr: 0.12 * u, bl: 0, br: 0 });
  g.fillStyle(WARM, 1).fillEllipse(0, -0.85 * u, 0.14 * u, 0.22 * u).fillEllipse(0, -1.3 * u, 0.12 * u, 0.18 * u);
  g.fillStyle(0xd7b8ff, 1).fillCircle(0, -2.46 * u, 0.05 * u);
  return { hit: { x: -0.46 * u, y: -2.6 * u, width: 0.92 * u, height: 2.6 * u }, lights: [{ x: 0, y: -0.85 * u }, { x: 0, y: -1.3 * u }, { x: 0, y: -2.46 * u }], color: 0xb06cff };
}

function shop(g: Phaser.GameObjects.Graphics, u: number): BuildingArt {
  g.fillStyle(0x3b2f45, 1).fillRect(-0.6 * u, -0.85 * u, 1.2 * u, 0.85 * u);
  g.fillStyle(0x4a2f2a, 1).fillRect(0.28 * u, -1.42 * u, 0.13 * u, 0.4 * u);
  g.fillStyle(0x7a3e2e, 1).fillTriangle(-0.72 * u, -0.85 * u, 0.72 * u, -0.85 * u, 0, -1.45 * u);
  // эмблема-рыба на фронтоне
  g.fillStyle(0xffd36b, 0.95).fillEllipse(-0.02 * u, -1.08 * u, 0.2 * u, 0.1 * u);
  g.fillTriangle(0.07 * u, -1.08 * u, 0.15 * u, -1.14 * u, 0.15 * u, -1.02 * u);
  g.fillStyle(0x7a3e2e, 1).fillCircle(-0.07 * u, -1.09 * u, 0.012 * u);
  // полосатый навес
  const n = 6, x0 = -0.58 * u, w = (1.16 * u) / n;
  for (let i = 0; i < n; i++) g.fillStyle(i % 2 ? 0x8a5a2b : 0xffd36b, 1).fillRect(x0 + i * w, -0.66 * u, w, 0.12 * u);
  g.fillStyle(WARM, 1).fillRect(-0.46 * u, -0.46 * u, 0.32 * u, 0.26 * u);
  g.fillStyle(0x1a1420, 1).fillRect(0.08 * u, -0.5 * u, 0.26 * u, 0.5 * u);
  return { hit: { x: -0.74 * u, y: -1.5 * u, width: 1.48 * u, height: 1.5 * u }, lights: [{ x: -0.3 * u, y: -0.33 * u }, { x: 0, y: -1.08 * u }], color: 0xffd36b };
}

function board(g: Phaser.GameObjects.Graphics, u: number): BuildingArt {
  g.fillStyle(0x5a3d26, 1).fillRect(-0.5 * u, -1.15 * u, 0.08 * u, 1.15 * u).fillRect(0.42 * u, -1.15 * u, 0.08 * u, 1.15 * u);
  g.fillStyle(0x7a5534, 1).fillRect(-0.55 * u, -1.05 * u, 1.1 * u, 0.65 * u);
  g.lineStyle(3, 0x4a2f20, 1).strokeRect(-0.55 * u, -1.05 * u, 1.1 * u, 0.65 * u);
  fillPoly(g.fillStyle(0x4a2f20, 1), [{ x: -0.66 * u, y: -1.05 * u }, { x: 0.66 * u, y: -1.05 * u }, { x: 0.5 * u, y: -1.26 * u }, { x: -0.5 * u, y: -1.26 * u }]);
  // листки заказов с булавками
  const papers: Array<[number, number, number, number]> = [[-0.46, -0.98, 0.26, 0.3], [-0.14, -0.96, 0.24, 0.24], [0.16, -0.99, 0.28, 0.34], [-0.2, -0.68, 0.22, 0.22]];
  for (const [px, py, pw, ph] of papers) {
    g.fillStyle(0xe8dcc0, 1).fillRect(px * u, py * u, pw * u, ph * u);
    g.fillStyle(0xff6b6b, 1).fillCircle((px + pw / 2) * u, (py + 0.03) * u, 0.025 * u);
  }
  g.lineStyle(2, 0x5a3d26, 1).lineBetween(0.62 * u, -1.1 * u, 0.62 * u, -0.98 * u);
  g.fillStyle(0xffe066, 1).fillCircle(0.62 * u, -0.93 * u, 0.06 * u);
  return { hit: { x: -0.68 * u, y: -1.3 * u, width: 1.36 * u, height: 1.3 * u }, lights: [{ x: 0.62 * u, y: -0.93 * u }], color: 0xffb86b };
}

function pier(g: Phaser.GameObjects.Graphics, u: number, env: { shoreDx: number; waterDy: number }): BuildingArt {
  const deckY = env.waterDy - 0.14 * u;
  const x0 = env.shoreDx - 0.25 * u, x1 = 0.8 * u;
  // сваи
  g.fillStyle(0x4a3220, 1);
  for (let x = x0 + 0.2 * u; x <= x1; x += 0.34 * u) g.fillRect(x - 0.03 * u, deckY, 0.06 * u, env.waterDy - deckY + 0.3 * u);
  // настил
  g.fillStyle(0x6b4a2e, 1).fillRect(x0, deckY - 0.08 * u, x1 - x0, 0.1 * u);
  g.lineStyle(1, 0x4a3220, 0.8);
  for (let x = x0 + 0.12 * u; x < x1; x += 0.12 * u) g.lineBetween(x, deckY - 0.08 * u, x, deckY + 0.02 * u);
  // указатель на берегу
  const sx = x0 + 0.12 * u;
  g.fillStyle(0x5a3d26, 1).fillRect(sx - 0.03 * u, deckY - 0.75 * u, 0.06 * u, 0.7 * u);
  fillPoly(g.fillStyle(0x8a6a45, 1), [{ x: sx - 0.05 * u, y: deckY - 0.72 * u }, { x: sx + 0.32 * u, y: deckY - 0.72 * u }, { x: sx + 0.42 * u, y: deckY - 0.63 * u }, { x: sx + 0.32 * u, y: deckY - 0.54 * u }, { x: sx - 0.05 * u, y: deckY - 0.54 * u }]);
  // фонарь на конце
  const lx = x1 - 0.08 * u;
  g.fillStyle(0x4a3220, 1).fillRect(lx - 0.025 * u, deckY - 0.95 * u, 0.05 * u, 0.88 * u);
  g.fillStyle(0xffe066, 1).fillCircle(lx, deckY - 1.0 * u, 0.07 * u);
  // лодка у пристани
  const bx = x1 + 0.45 * u, by = env.waterDy;
  fillPoly(g.fillStyle(0x5a3d26, 1), [{ x: bx - 0.36 * u, y: by - 0.12 * u }, { x: bx + 0.36 * u, y: by - 0.12 * u }, { x: bx + 0.24 * u, y: by + 0.04 * u }, { x: bx - 0.24 * u, y: by + 0.04 * u }]);
  return { hit: { x: x0, y: deckY - 1.12 * u, width: bx + 0.4 * u - x0, height: 1.12 * u + 0.3 * u }, lights: [{ x: lx, y: deckY - 1.0 * u }], color: 0x9fe8ff };
}
