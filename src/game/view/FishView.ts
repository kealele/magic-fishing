import * as Phaser from 'phaser';
import type { FishSpecies } from '@core/content/fish';
import type { Rect } from '@core/gesture/types';

/** Цвет силуэта ещё не пойманной секретной рыбы. */
const SILHOUETTE = 0x020509;

/**
 * Процедурный рисунок рыбы, смотрит вправо, центр тела в (0,0), длина len. Позже заменяется спрайтом.
 * Форма — `species.look` (высота тела, усы, рог). Габарит без свечения: от −0.62·len (хвост) до +0.45·len
 * (рог нарвала — до +0.8·len), по высоте ≈ ±0.36·len у самой высокой.
 * `silhouette` — чёрный контур без деталей: секретная рыба, которую ещё не ловили (docs/locations.md).
 */
export function drawFish(g: Phaser.GameObjects.Graphics, species: FishSpecies, len: number, opts: { glow?: boolean; silhouette?: boolean } = {}): void {
  const sil = opts.silhouette === true;
  const body = sil ? SILHOUETTE : species.colors.body;
  const fin = sil ? SILHOUETTE : species.colors.fin;
  const glow = species.colors.glow;
  const look = species.look ?? {};
  const h = len * (look.bodyH ?? 0.36);
  g.clear();
  // свечение
  if (opts.glow !== false && !sil) g.fillStyle(glow, 0.12).fillEllipse(0, 0, len * 1.25, h * 1.8);
  // рог (нарвал)
  if (look.horn) {
    g.fillStyle(sil ? SILHOUETTE : 0xf4fbff, 1).fillTriangle(len * 0.4, -h * 0.12, len * 0.4, h * 0.02, len * 0.8, -h * 0.1);
  }
  // хвост
  g.fillStyle(fin, 1).fillTriangle(-len * 0.38, 0, -len * 0.62, -h * 0.55, -len * 0.62, h * 0.55);
  // спинной и брюшной плавники
  g.fillTriangle(-len * 0.1, -h * 0.42, len * 0.12, -h * 0.45, -len * 0.18, -h * 0.85);
  g.fillTriangle(-len * 0.05, h * 0.4, len * 0.1, h * 0.42, -len * 0.12, h * 0.72);
  // тело
  g.fillStyle(body, 1).fillEllipse(0, 0, len * 0.9, h);
  // усы
  if (look.whiskers) {
    g.lineStyle(2, fin, 0.9);
    g.lineBetween(len * 0.42, h * 0.05, len * 0.62, h * 0.35);
    g.lineBetween(len * 0.42, h * 0.08, len * 0.55, h * 0.45);
  }
  if (sil) return;
  g.fillStyle(0xffffff, 0.12).fillEllipse(len * 0.05, -h * 0.18, len * 0.6, h * 0.3);
  // руны на боку
  g.lineStyle(Math.max(1.5, len * 0.012), glow, 0.8);
  for (let i = 0; i < 3; i++) {
    const x = -len * 0.18 + i * len * 0.12;
    g.lineBetween(x, -h * 0.12, x + len * 0.04, h * 0.1);
    g.lineBetween(x + len * 0.04, h * 0.1, x + len * 0.07, -h * 0.06);
  }
  // глаз
  g.fillStyle(0xffffff, 1).fillCircle(len * 0.3, -h * 0.1, Math.max(2.5, len * 0.035));
  g.fillStyle(0x06121c, 1).fillCircle(len * 0.31, -h * 0.1, Math.max(1.5, len * 0.018));
}

/**
 * Рыба на крючке: плавает внутри области воды, дёргается при попадании, «плывёт» в оглушении.
 */
export class FishView {
  readonly container: Phaser.GameObjects.Container;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Graphics;
  private readonly stunFx: Phaser.GameObjects.Graphics;
  private moveTween: Phaser.Tweens.Tween | null = null;
  private stunned = false;
  private t = 0;
  private area: Rect;
  readonly length: number;

  constructor(private readonly scene: Phaser.Scene, species: FishSpecies, sizeT: number, area: Rect) {
    this.area = area;
    this.length = Phaser.Math.Clamp(Math.min(area.width, area.height) * (0.22 + 0.16 * sizeT) * (species.rarity === 'legendary' || species.rarity === 'secret' ? 1.25 : 1), 70, 260);
    this.gfx = scene.add.graphics();
    drawFish(this.gfx, species, this.length);
    this.flash = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.flash.fillStyle(0xffffff, 1).fillEllipse(0, 0, this.length * 0.95, this.length * 0.4);
    this.stunFx = scene.add.graphics().setAlpha(0);
    this.container = scene.add.container(area.x + area.width / 2, area.y + area.height / 2, [this.gfx, this.flash, this.stunFx]).setDepth(10);
    this.pickTarget();
  }

  get x(): number { return this.container.x; }
  get y(): number { return this.container.y; }

  /** Где у рыбы рот (куда идёт леска). */
  mouth(): { x: number; y: number } {
    const dir = this.container.scaleX >= 0 ? 1 : -1;
    return { x: this.container.x + dir * this.length * 0.42, y: this.container.y + this.gfx.y };
  }

  setArea(area: Rect): void {
    this.area = area;
    this.container.x = Phaser.Math.Clamp(this.container.x, area.x, area.x + area.width);
    this.container.y = Phaser.Math.Clamp(this.container.y, area.y, area.y + area.height);
  }

  update(dtMs: number): void {
    this.t += dtMs / 1000;
    const wobble = this.stunned ? 0.4 : 1;
    this.gfx.y = Math.sin(this.t * 3.1) * 4 * wobble;
    this.gfx.rotation = Math.sin(this.t * 2.3) * 0.06 * wobble + (this.stunned ? 0.35 : 0);
    if (this.stunned) {
      this.stunFx.clear();
      for (let i = 0; i < 3; i++) {
        const a = this.t * 3 + (i * Math.PI * 2) / 3;
        this.stunFx.fillStyle(0xfff3a0, 0.9).fillCircle(Math.cos(a) * this.length * 0.25, -this.length * 0.32 + Math.sin(a) * 6, 4);
      }
    }
  }

  hit(): void {
    this.flash.setAlpha(0.9);
    this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 260 });
    this.gfx.setScale(1.12, 0.9);
    this.scene.tweens.add({ targets: this.gfx, scaleX: 1, scaleY: 1, duration: 300, ease: 'Back.Out' });
    // краткий «рывок» в сторону от удара
    const dx = (Math.random() < 0.5 ? -1 : 1) * this.length * 0.25;
    this.scene.tweens.add({ targets: this.container, x: Phaser.Math.Clamp(this.container.x + dx, this.area.x, this.area.x + this.area.width), duration: 180, ease: 'Quad.Out' });
  }

  setStunned(v: boolean): void {
    this.stunned = v;
    this.stunFx.setAlpha(v ? 1 : 0);
    if (v) {
      this.moveTween?.stop();
      this.moveTween = this.scene.tweens.add({ targets: this.container, y: this.area.y + this.area.height * 0.2, duration: 1200, ease: 'Sine.InOut' });
    } else {
      this.pickTarget();
    }
  }

  /** Финал: вытаскиваем вверх или рыба уплывает. */
  exit(caught: boolean, onDone: () => void): void {
    this.moveTween?.stop();
    const target = caught
      ? { y: this.area.y - this.length, angle: -40 }
      : { x: this.container.x + (this.container.scaleX >= 0 ? 1 : -1) * this.area.width, alpha: 0 };
    this.scene.tweens.add({ targets: this.container, ...target, duration: caught ? 700 : 900, ease: 'Quad.In', onComplete: onDone });
  }

  destroy(): void {
    this.moveTween?.stop();
    this.container.destroy();
  }

  private pickTarget(): void {
    if (this.stunned || !this.container.active) return;
    const a = this.area;
    const tx = Phaser.Math.Between(Math.round(a.x + a.width * 0.15), Math.round(a.x + a.width * 0.85));
    const ty = Phaser.Math.Between(Math.round(a.y + a.height * 0.2), Math.round(a.y + a.height * 0.85));
    this.container.setScale(tx >= this.container.x ? 1 : -1, 1);
    const dist = Phaser.Math.Distance.Between(this.container.x, this.container.y, tx, ty);
    this.moveTween = this.scene.tweens.add({
      targets: this.container, x: tx, y: ty,
      duration: Math.max(700, dist * 6), ease: 'Sine.InOut',
      onComplete: () => this.scene.time.delayedCall(Phaser.Math.Between(150, 600), () => this.pickTarget()),
    });
  }
}
