import type * as Phaser from 'phaser';
import type { Point } from '@core/gesture/types';

/** Ломаная по точкам (strokePoints в типах Phaser требует Vector2[], а нам хватает {x, y}). */
export function strokePolyline(g: Phaser.GameObjects.Graphics, pts: readonly Point[]): void {
  if (pts.length < 2) return;
  g.beginPath();
  g.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
  g.strokePath();
}
