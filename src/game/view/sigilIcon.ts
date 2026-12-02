import type * as Phaser from 'phaser';
import { fitPath } from '@core/gesture/contour';
import type { Point, Rect } from '@core/gesture/types';

export { fitPath };
import { strokePolyline } from './draw';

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
