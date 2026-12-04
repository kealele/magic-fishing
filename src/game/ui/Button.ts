import * as Phaser from 'phaser';
import { THEME, textStyle } from '../theme';

/**
 * Простая кнопка: прямоугольник + текст, наведение/нажатие, опциональная горячая клавиша.
 * `disabled` — серая, не нажимается (например, «Нужен ур. 5» на Пристани).
 */
export class Button extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly bw: number;
  private readonly bh: number;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, opts: { width?: number; height?: number; color?: number; key?: string; fontSize?: number; disabled?: boolean } = {}) {
    super(scene, x, y);
    this.bw = opts.width ?? 200;
    this.bh = opts.height ?? 52;
    const disabled = opts.disabled === true;
    const color = disabled ? 0x4a5a66 : opts.color ?? THEME.accent;
    this.bg = scene.add.graphics();
    this.label = scene.add.text(0, 0, text, textStyle(opts.fontSize ?? 20, disabled ? THEME.textDim : THEME.text, { fontStyle: 'bold' })).setOrigin(0.5);
    this.add([this.bg, this.label]);
    this.draw(color, false);
    this.setSize(this.bw, this.bh);
    scene.add.existing(this);
    if (disabled) return;
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => this.draw(color, true));
    this.on('pointerout', () => this.draw(color, false));
    this.on('pointerdown', () => this.setScale(0.96));
    this.on('pointerup', () => { this.setScale(1); onClick(); });
    if (opts.key) scene.input.keyboard?.on(`keydown-${opts.key}`, () => { if (this.visible && this.active) onClick(); });
  }

  private draw(color: number, hover: boolean): void {
    this.bg.clear();
    this.bg.fillStyle(THEME.panel, 0.95).fillRoundedRect(-this.bw / 2, -this.bh / 2, this.bw, this.bh, 12);
    this.bg.fillStyle(color, hover ? 0.35 : 0.18).fillRoundedRect(-this.bw / 2, -this.bh / 2, this.bw, this.bh, 12);
    this.bg.lineStyle(2, color, hover ? 1 : 0.7).strokeRoundedRect(-this.bw / 2, -this.bh / 2, this.bw, this.bh, 12);
  }
}
