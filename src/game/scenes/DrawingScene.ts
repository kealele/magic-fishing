import * as Phaser from 'phaser';
import type { Point } from '@core/gesture/types';
import { StrokeCapture } from '../input/StrokeCapture';
import { computeLayout, type Layout } from '../layout';
import { Shake } from '../view/fx';
import { StrokeRenderer } from '../view/StrokeRenderer';

/**
 * Общая основа сцен, где игрок рисует: раскладка с пересчётом при ресайзе,
 * захват штриха, отрисовка штриха, тряска камеры.
 */
export abstract class DrawingScene extends Phaser.Scene {
  protected layout!: Layout;
  protected capture!: StrokeCapture;
  protected strokes!: StrokeRenderer;
  protected shake!: Shake;

  protected setupDrawing(): void {
    this.layout = computeLayout(this.scale.width, this.scale.height);
    this.strokes = new StrokeRenderer(this);
    this.shake = new Shake(this.cameras.main);
    const canvas = this.game.canvas;
    this.capture = new StrokeCapture(
      canvas,
      () => this.layout.draw,
      (cx, cy) => {
        const r = canvas.getBoundingClientRect();
        return { x: ((cx - r.left) * this.scale.width) / r.width, y: ((cy - r.top) * this.scale.height) / r.height };
      },
      {
        onStart: (p) => this.onStrokeStart(p),
        onMove: (pts) => this.strokes.setLive(pts),
        onEnd: (pts) => this.onStroke(pts),
        onCancel: () => this.strokes.clearLive(),
        isBlocked: (x, y) => this.isBlocked(x, y),
      },
    );
    const onResize = () => {
      this.layout = computeLayout(this.scale.width, this.scale.height);
      this.cameras.main.setSize(this.layout.width, this.layout.height);
      this.onLayout(this.layout);
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.capture.destroy();
      this.strokes.destroy();
    });
  }

  override update(_: number, delta: number): void {
    this.strokes.update();
    this.shake.update(delta);
  }

  /** Точка занята интерфейсом поверх зоны рисования. */
  protected isBlocked(_x: number, _y: number): boolean {
    return false;
  }

  /** Игрок начал штрих (нажал в зоне рисования). */
  protected onStrokeStart(_p: Point): void {}

  /** Штрих завершён (кнопку/палец отпустили). */
  protected abstract onStroke(points: Point[]): void;

  /** Раскладка изменилась — переставить интерфейс. */
  protected abstract onLayout(layout: Layout): void;
}
