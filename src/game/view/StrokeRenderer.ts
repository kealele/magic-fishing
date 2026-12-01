import * as Phaser from 'phaser';
import { resample } from '@core/gesture/geometry';
import type { Point } from '@core/gesture/types';
import { THEME } from '../theme';
import { strokePolyline } from './draw';

/** Светящаяся линия: широкое полупрозрачное гало + яркая сердцевина. */
export function drawGlowPath(g: Phaser.GameObjects.Graphics, pts: readonly Point[], color: number, alpha = 1, width = 1): void {
  if (pts.length < 2) return;
  g.lineStyle(18 * width, color, 0.12 * alpha);
  strokePolyline(g, pts);
  g.lineStyle(9 * width, color, 0.35 * alpha);
  strokePolyline(g, pts);
  g.lineStyle(3.5 * width, 0xffffff, 0.95 * alpha);
  strokePolyline(g, pts);
}

/**
 * Отрисовка штриха игрока и обратной связи (CLAUDE.md, п. 4):
 *  - во время рисования — живая светящаяся линия;
 *  - успех — «защёлкивание» кривого штриха в идеальный сигил и вспышка;
 *  - «почти» — подсказка контуром шаблона;
 *  - неудача — штрих тускнеет и вздрагивает.
 */
export class StrokeRenderer {
  private readonly live: Phaser.GameObjects.Graphics;
  private livePoints: readonly Point[] = [];
  private dirty = false;

  constructor(private readonly scene: Phaser.Scene, depth = 50) {
    this.live = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  }

  setLive(points: readonly Point[]): void {
    this.livePoints = points;
    this.dirty = true;
  }

  clearLive(): void {
    this.livePoints = [];
    this.live.clear();
  }

  /** Вызывать из update(): перерисовка не чаще кадра. */
  update(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.live.clear();
    drawGlowPath(this.live, this.livePoints, THEME.stroke);
  }

  /** Успех: штрих перетекает в идеальную форму, затем вспыхивает. Возвращает центр сигила. */
  snap(drawn: readonly Point[], target: readonly Point[], color: number, onDone?: () => void): Point {
    this.clearLive();
    const n = target.length;
    const from = resample(drawn, n);
    const c = target.reduce((a, p) => ({ x: a.x + p.x / n, y: a.y + p.y / n }), { x: 0, y: 0 });
    const g = this.scene.add.graphics().setDepth(51).setBlendMode(Phaser.BlendModes.ADD).setPosition(c.x, c.y);
    const rel = (pts: readonly Point[]) => pts.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
    const a = rel(from), b = rel(target);
    const state = { t: 0 };
    const lerpColor = (k: number): number => {
      const o = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(THEME.stroke), Phaser.Display.Color.ValueToColor(color), 1, k);
      return Phaser.Display.Color.GetColor(o.r, o.g, o.b);
    };
    const drawMorph = (alpha: number, width: number) => {
      const k = Phaser.Math.Easing.Cubic.Out(state.t);
      const pts = a.map((p, i) => ({ x: p.x + (b[i]!.x - p.x) * k, y: p.y + (b[i]!.y - p.y) * k }));
      g.clear();
      drawGlowPath(g, pts, lerpColor(k), alpha, width);
    };
    this.scene.tweens.add({
      targets: state, t: 1, duration: 170, ease: 'Linear',
      onUpdate: () => drawMorph(1, 1),
      onComplete: () => {
        drawMorph(1, 1.4);
        this.scene.tweens.add({
          targets: g, scale: 1.18, alpha: 0, duration: 420, ease: 'Quad.Out',
          onComplete: () => { g.destroy(); onDone?.(); },
        });
      },
    });
    return c;
  }

  /** Неудача: штрих краснеет, вздрагивает и гаснет. */
  fail(drawn: readonly Point[], color: number = THEME.fail): void {
    this.clearLive();
    const g = this.scene.add.graphics().setDepth(50).setBlendMode(Phaser.BlendModes.ADD);
    drawGlowPath(g, drawn, color, 0.7);
    this.scene.tweens.add({ targets: g, x: { from: -6, to: 6 }, duration: 50, yoyo: true, repeat: 2 });
    this.scene.tweens.add({ targets: g, alpha: 0, delay: 150, duration: 350, onComplete: () => g.destroy() });
  }

  /** «Почти»: показать контур шаблона там, где рисовали. */
  ghost(template: readonly Point[], color: number = THEME.near, duration = 1100): void {
    const g = this.scene.add.graphics().setDepth(49);
    g.lineStyle(10, color, 0.15);
    strokePolyline(g, template);
    g.lineStyle(2, color, 0.8);
    strokePolyline(g, template);
    g.setAlpha(0);
    this.scene.tweens.add({ targets: g, alpha: 1, duration: 150, yoyo: true, hold: duration, onComplete: () => g.destroy() });
  }

  destroy(): void {
    this.live.destroy();
  }
}
