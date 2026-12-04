import * as Phaser from 'phaser';
import type { FishSpecies, Rarity } from '@core/content/fish';
import { rotateCells, shapeBounds, parseShape, type Rotation } from '@core/inventory/inventory';
import { textStyle } from '../theme';
import { drawFish } from './FishView';

export const RARITY_COLOR: Record<Rarity, number> = { common: 0x8fb3c9, uncommon: 0x7fd88a, rare: 0xb98cff, legendary: 0xffd36b, secret: 0xff7ad9 };

/**
 * Рыба в сетке инвентаря: клетки фигуры с подложкой цвета редкости, рисунок рыбы, цена.
 * Центр контейнера — центр габарита фигуры (удобно таскать). Позже рисунок заменяется спрайтом.
 */
export class FishTile extends Phaser.GameObjects.Container {
  readonly tileW: number;
  readonly tileH: number;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly cellsLocal: { x: number; y: number }[];
  private readonly color: number;

  constructor(scene: Phaser.Scene, readonly species: FishSpecies, readonly rot: Rotation, readonly cell: number, price?: number) {
    super(scene, 0, 0);
    const cells = rotateCells(parseShape(species.shape), rot);
    const b = shapeBounds(cells);
    this.tileW = b.width * cell;
    this.tileH = b.height * cell;
    this.cellsLocal = cells.map((c) => ({ x: c.x * cell - this.tileW / 2, y: c.y * cell - this.tileH / 2 }));
    this.color = RARITY_COLOR[species.rarity];

    this.frame = scene.add.graphics();
    this.drawFrame(false);
    // Рыба вдоль длинной стороны фигуры без поворота; поворот фигуры = поворот рисунка.
    const base = shapeBounds(parseShape(species.shape));
    const long = Math.max(base.width, base.height) * cell, short = Math.min(base.width, base.height) * cell;
    const fish = scene.add.graphics();
    // без свечения, чтобы не вылезать за клетки; сдвиг на 0.085·len — центр габарита рисунка в центр фигуры
    const len = Math.min(long * 0.75, short * 1.3);
    drawFish(fish, species, len, { glow: false });
    const angle = (rot * Math.PI) / 2 + (base.height > base.width ? Math.PI / 2 : 0);
    fish.setRotation(angle).setPosition(Math.cos(angle) * len * 0.085, Math.sin(angle) * len * 0.085);
    this.add([this.frame, fish]);
    if (price !== undefined) {
      const t = scene.add.text(this.tileW / 2 - 5, this.tileH / 2 - 3, `${price}`, textStyle(Math.max(11, Math.round(cell * 0.2)), '#ffd36b', { fontStyle: 'bold', stroke: '#03101a', strokeThickness: 3 })).setOrigin(1, 1);
      this.add(t);
    }
    this.setSize(this.tileW, this.tileH);
    scene.add.existing(this);
  }

  /** Подсветка выбранной рыбы. */
  setSelected(v: boolean): this {
    this.drawFrame(v);
    return this;
  }

  private drawFrame(selected: boolean): void {
    const g = this.frame, pad = 3, c = this.cell;
    g.clear();
    for (const p of this.cellsLocal) {
      g.fillStyle(this.color, selected ? 0.32 : 0.16).fillRoundedRect(p.x + pad, p.y + pad, c - 2 * pad, c - 2 * pad, 8);
    }
    g.lineStyle(selected ? 3 : 2, selected ? 0xffffff : this.color, selected ? 0.95 : 0.7).strokeRoundedRect(-this.tileW / 2 + pad, -this.tileH / 2 + pad, this.tileW - 2 * pad, this.tileH - 2 * pad, 10);
  }
}
