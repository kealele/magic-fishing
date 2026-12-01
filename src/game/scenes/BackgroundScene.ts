import * as Phaser from 'phaser';
import { computeLayout, type Layout } from '../layout';
import { THEME } from '../theme';

/** Фон, общий для всех сцен: небо, вода с волнами, рамка зоны рисования. Работает параллельно снизу. */
export class BackgroundScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  private waves!: Phaser.GameObjects.Graphics;
  private frame!: Phaser.GameObjects.Graphics;
  private layout!: Layout;
  private t = 0;
  private motes: Array<{ x: number; y: number; r: number; s: number }> = [];

  constructor() {
    super('Background');
  }

  create(): void {
    this.sky = this.add.graphics();
    this.waves = this.add.graphics();
    this.frame = this.add.graphics();
    this.relayout();
    this.scale.on('resize', this.relayout, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.relayout, this));
  }

  override update(_: number, delta: number): void {
    this.t += delta / 1000;
    const { draw, waterY, width } = this.layout;
    const g = this.waves;
    g.clear();
    // волны на поверхности
    for (let k = 0; k < 3; k++) {
      g.lineStyle(2, 0x9fe8ff, 0.18 - k * 0.05);
      g.beginPath();
      for (let x = 0; x <= width; x += 12) {
        const y = waterY + k * 10 + Math.sin(x * 0.02 + this.t * (1.4 + k * 0.4)) * (3 + k) + Math.sin(x * 0.007 - this.t * 0.8) * 2;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    }
    // магические частицы в воде
    for (const m of this.motes) {
      m.y -= m.s * (delta / 1000);
      if (m.y < waterY + 10) { m.y = draw.y + draw.height; m.x = Math.random() * width; }
      g.fillStyle(0x9fe8ff, 0.25).fillCircle(m.x + Math.sin(this.t + m.r * 10) * 6, m.y, m.r);
    }
  }

  private relayout(): void {
    this.layout = computeLayout(this.scale.width, this.scale.height);
    const { width, height, waterY, draw } = this.layout;
    this.cameras.main.setSize(width, height);
    const g = this.sky;
    g.clear();
    g.fillGradientStyle(THEME.skyTop, THEME.skyTop, THEME.skyBottom, THEME.skyBottom, 1).fillRect(0, 0, width, waterY);
    g.fillGradientStyle(THEME.waterTop, THEME.waterTop, THEME.waterBottom, THEME.waterBottom, 1).fillRect(0, waterY, width, height - waterY);
    // луна
    const moonX = draw.x + draw.width * 0.78, moonY = draw.y + (waterY - draw.y) * 0.45;
    g.fillStyle(0xeaf4ff, 0.08).fillCircle(moonX, moonY, 40);
    g.fillStyle(0xeaf4ff, 0.85).fillCircle(moonX, moonY, 14);
    // рамка зоны рисования — «рисуй здесь»
    this.frame.clear();
    this.frame.lineStyle(2, THEME.accent, 0.18).strokeRoundedRect(draw.x, draw.y, draw.width, draw.height, 18);
    this.motes = Array.from({ length: 28 }, () => ({
      x: Math.random() * width, y: waterY + Math.random() * (height - waterY), r: 1 + Math.random() * 2.2, s: 8 + Math.random() * 18,
    }));
  }
}
