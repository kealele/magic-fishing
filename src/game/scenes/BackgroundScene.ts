import * as Phaser from 'phaser';
import { LOCATIONS, locationById, type LocationArt } from '@core/content/locations';
import { computeLayout, type Layout } from '../layout';
import { services } from '../services';
import { THEME } from '../theme';
import { drawLocationScene } from '../view/locationArt';

/**
 * Фон вылазки: рисунок локации (небо, вода, пейзаж — src/game/view/locationArt.ts), волны, частицы, рамка зоны рисования.
 * Работает параллельно снизу.
 */
export class BackgroundScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  private waves!: Phaser.GameObjects.Graphics;
  private frame!: Phaser.GameObjects.Graphics;
  private layout!: Layout;
  private t = 0;
  private motes: Array<{ x: number; y: number; r: number; s: number }> = [];
  private art: LocationArt = LOCATIONS[0]!.art;

  constructor() {
    super('Background');
  }

  create(): void {
    this.art = locationById(services.trip?.locationId ?? '')?.art ?? LOCATIONS[0]!.art;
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
      g.lineStyle(2, this.art.accent, 0.18 - k * 0.05);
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
      g.fillStyle(this.art.accent, 0.25).fillCircle(m.x + Math.sin(this.t + m.r * 10) * 6, m.y, m.r);
    }
  }

  private relayout(): void {
    this.layout = computeLayout(this.scale.width, this.scale.height);
    const { width, height, waterY, draw } = this.layout;
    this.cameras.main.setSize(width, height);
    this.sky.clear();
    drawLocationScene(this.sky, this.art, { x: 0, y: 0, width, height }, waterY, draw.y);
    // рамка зоны рисования — «рисуй здесь»
    this.frame.clear();
    this.frame.lineStyle(2, THEME.accent, 0.18).strokeRoundedRect(draw.x, draw.y, draw.width, draw.height, 18);
    this.motes = Array.from({ length: 28 }, () => ({
      x: Math.random() * width, y: waterY + Math.random() * (height - waterY), r: 1 + Math.random() * 2.2, s: 8 + Math.random() * 18,
    }));
  }
}
