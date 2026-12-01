import type * as Phaser from 'phaser';
import { boundingBox } from '@core/gesture/geometry';
import type { Point, Rect } from '@core/gesture/types';
import { strokePolyline } from './draw';

/** Вписать форму сигила в прямоугольник с сохранением пропорций. */
export function fitPath(path: readonly Point[], r: Rect, padding = 0.12): Point[] {
  const b = boundingBox(path);
  const s = Math.min((r.width * (1 - 2 * padding)) / (b.width || 1), (r.height * (1 - 2 * padding)) / (b.height || 1));
  const ox = r.x + r.width / 2 - (b.x + b.width / 2) * s;
  const oy = r.y + r.height / 2 - (b.y + b.height / 2) * s;
  return path.map((p) => ({ x: p.x * s + ox, y: p.y * s + oy }));
}

/** Иконка сигила: контур + точка старта (подсказка, откуда удобно начинать). */
export function drawSigilIcon(g: Phaser.GameObjects.Graphics, path: readonly Point[], r: Rect, color: number, alpha = 1, lineWidth = 3): void {
  const pts = fitPath(path, r);
  g.lineStyle(lineWidth * 3, color, 0.15 * alpha);
  strokePolyline(g, pts);
  g.lineStyle(lineWidth, color, alpha);
  strokePolyline(g, pts);
  const s = pts[0]!;
  g.fillStyle(0xffffff, alpha).fillCircle(s.x, s.y, Math.max(2.5, lineWidth));
}
