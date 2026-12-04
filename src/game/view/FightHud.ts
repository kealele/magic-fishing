import * as Phaser from 'phaser';
import { RARITY_LABEL } from '@core/content/fish';
import type { Fight } from '@core/fishing/fight';
import type { Rect } from '@core/gesture/types';
import { THEME, textStyle } from '../theme';

const RARITY_COLOR = { common: '#cfe3ee', uncommon: '#9dff9d', rare: '#c89bff', legendary: '#ffd36b', secret: '#ff9be6' } as const;

/** Верхняя полоса: рыба и её HP слева, таймер по центру, множитель справа. */
export class FightHud {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fishName: Phaser.GameObjects.Text;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private readonly multText: Phaser.GameObjects.Text;
  private readonly multLabel: Phaser.GameObjects.Text;
  private r: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private portrait = false;
  private shownHp: number;

  constructor(private readonly scene: Phaser.Scene, private readonly fight: Fight) {
    this.g = scene.add.graphics().setDepth(20);
    const sp = fight.fish.species;
    this.fishName = scene.add.text(0, 0, `${sp.name} · ${RARITY_LABEL[sp.rarity]} · ${fight.fish.size} см`, textStyle(17, RARITY_COLOR[sp.rarity], { fontStyle: 'bold' })).setDepth(21);
    this.hpText = scene.add.text(0, 0, '', textStyle(14, THEME.text)).setDepth(21);
    this.timeText = scene.add.text(0, 0, '', textStyle(26, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0).setDepth(21);
    this.multLabel = scene.add.text(0, 0, 'множитель', textStyle(14, THEME.textDim)).setOrigin(1, 0).setDepth(21);
    this.multText = scene.add.text(0, 0, '×1', textStyle(34, '#ffe066', { fontStyle: 'bold' })).setOrigin(1, 0).setDepth(21);
    this.shownHp = fight.hp;
  }

  layout(r: Rect, portrait: boolean): void {
    this.r = r;
    this.portrait = portrait;
    this.fishName.setPosition(r.x + 14, r.y + 8).setFontSize(portrait ? 14 : 17).setWordWrapWidth(portrait ? r.width * 0.62 : r.width * 0.34);
    this.hpText.setFontSize(portrait ? 12 : 14).setWordWrapWidth(portrait ? r.width * 0.62 : r.width * 0.34);
    if (portrait) {
      // узкий экран: таймер справа под множителем, полоса таймера — во всю ширину снизу
      this.timeText.setOrigin(1, 0).setFontSize(18).setPosition(r.x + r.width - 14, r.y + 46);
      this.multLabel.setVisible(false);
      this.multText.setFontSize(28).setPosition(r.x + r.width - 14, r.y + 8);
    } else {
      this.timeText.setOrigin(0.5, 0).setFontSize(26).setPosition(r.x + r.width / 2, r.y + 6);
      this.multLabel.setVisible(true).setPosition(r.x + r.width - 14, r.y + 6);
      this.multText.setFontSize(34).setPosition(r.x + r.width - 14, r.y + 22);
    }
  }

  /** Анимация «пульса» множителя при росте. */
  popMultiplier(): void {
    this.multText.setScale(1.35);
    this.scene.tweens.add({ targets: this.multText, scale: 1, duration: 260, ease: 'Back.Out' });
  }

  update(dtMs: number): void {
    const f = this.fight;
    const r = this.r;
    // HP плавно догоняет реальное значение
    this.shownHp = Phaser.Math.Linear(this.shownHp, f.hp, Math.min(1, dtMs / 120));
    const g = this.g;
    g.clear();
    g.fillStyle(THEME.panel, 0.85).fillRoundedRect(r.x, r.y, r.width, r.height, 14);
    g.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(r.x, r.y, r.width, r.height, 14);
    // HP
    const hpW = Math.min(260, r.width * (this.portrait ? 0.55 : 0.3)), hpY = r.y + (this.portrait ? 30 : 34), hpH = this.portrait ? 10 : 12;
    g.fillStyle(0x000000, 0.4).fillRoundedRect(r.x + 14, hpY, hpW, hpH, 6);
    const hpK = this.shownHp / f.maxHp;
    if (hpK > 0.005) g.fillStyle(f.phase === 'stunned' ? 0xfff3a0 : 0xff5d73, 1).fillRoundedRect(r.x + 14, hpY, Math.max(6, hpW * hpK), hpH, 6);
    this.hpText.setText(f.phase === 'stunned' ? 'Оглушена! Добирай множитель или вытаскивай' : `Сопротивление ${Math.ceil(f.hp)} / ${f.maxHp}`);
    this.hpText.setPosition(r.x + 14, hpY + hpH + 4);
    // таймер
    const tW = this.portrait ? r.width - 28 : Math.min(360, r.width * 0.3);
    const tX = this.portrait ? r.x + 14 : r.x + r.width / 2 - tW / 2;
    const tY = r.y + r.height - (this.portrait ? 14 : 18);
    const tk = Math.min(1, f.timeLeftMs / f.timeLimitMs);
    const urgent = f.timeLeftMs < 5000;
    g.fillStyle(0x000000, 0.4).fillRoundedRect(tX, tY, tW, 8, 4);
    g.fillStyle(urgent ? 0xff6b6b : THEME.accent, 1).fillRoundedRect(tX, tY, Math.max(4, tW * tk), 8, 4);
    this.timeText.setText(`${(f.timeLeftMs / 1000).toFixed(1)} с`).setColor(urgent ? '#ff8a8a' : THEME.text);
    this.multText.setText(`×${f.multiplier.toFixed(2)}`);
  }
}
