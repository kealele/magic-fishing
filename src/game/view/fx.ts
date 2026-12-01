import * as Phaser from 'phaser';

/**
 * «Сочность» по правилам game-feel: тряска камеры по модели trauma (сила ~ trauma²,
 * затухание в реальном времени), всплывающий текст, вспышки частиц.
 */
export class Shake {
  private trauma = 0;
  private t = 0;
  constructor(private readonly cam: Phaser.Cameras.Scene2D.Camera, private readonly maxOffset = 10, private readonly decayPerSec = 1.4) {}

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dtMs: number): void {
    this.t += dtMs / 1000;
    if (this.trauma <= 0) { this.cam.setScroll(0, 0); return; }
    this.trauma = Math.max(0, this.trauma - this.decayPerSec * (dtMs / 1000));
    const k = this.trauma * this.trauma * this.maxOffset;
    // сумма синусов с несоизмеримыми частотами — плавнее, чем случайное значение каждый кадр
    const ox = k * (Math.sin(this.t * 47.3) * 0.6 + Math.sin(this.t * 83.1) * 0.4);
    const oy = k * 0.7 * (Math.sin(this.t * 59.7) * 0.6 + Math.sin(this.t * 91.9) * 0.4);
    this.cam.setScroll(ox, oy);
  }
}

export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color: string, size = 26, rise = 60): void {
  const t = scene.add.text(x, y, text, {
    fontFamily: 'system-ui, "Segoe UI", sans-serif', fontSize: `${size}px`, color, fontStyle: 'bold',
    stroke: '#03101a', strokeThickness: 5, resolution: Math.min(2, window.devicePixelRatio || 1),
  }).setOrigin(0.5).setDepth(80).setScale(0.6);
  scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.Out' });
  scene.tweens.add({ targets: t, y: y - rise, alpha: 0, delay: 500, duration: 600, ease: 'Quad.In', onComplete: () => t.destroy() });
}

export function burst(scene: Phaser.Scene, x: number, y: number, color: number, count = 16, speed = 220, texture = 'glow'): void {
  const e = scene.add.particles(x, y, texture, {
    speed: { min: speed * 0.3, max: speed },
    lifespan: { min: 300, max: 700 },
    scale: { start: texture === 'glow' ? 0.35 : 0.9, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: color,
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  }).setDepth(70);
  e.explode(count);
  scene.time.delayedCall(900, () => e.destroy());
}
