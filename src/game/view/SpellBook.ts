import * as Phaser from 'phaser';
import { sigilById } from '@core/content/sigils';
import type { SpellDef } from '@core/content/spells';
import type { Rect } from '@core/gesture/types';
import { THEME, css, textStyle } from '../theme';
import { drawSigilIcon } from './sigilIcon';

interface Row {
  spell: SpellDef;
  rect: Rect;
  name: Phaser.GameObjects.Text;
  info: Phaser.GameObjects.Text;
}

/**
 * Книга заклинаний: всегда видна сбоку (на телефоне — снизу).
 * Для каждого заклинания: форма сигила, название, сколько множителя даст следующий каст
 * (с учётом штрафа за повтор) и урон.
 */
export class SpellBook {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly icons: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private rows: Row[] = [];
  private rect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private portrait = false;

  constructor(private readonly scene: Phaser.Scene, spells: readonly SpellDef[]) {
    this.bg = scene.add.graphics().setDepth(20);
    this.icons = scene.add.graphics().setDepth(21);
    this.title = scene.add.text(0, 0, 'Книга заклинаний', textStyle(18, THEME.textDim)).setDepth(21);
    this.rows = spells.map((spell) => ({
      spell,
      rect: { x: 0, y: 0, width: 0, height: 0 },
      name: scene.add.text(0, 0, spell.name, textStyle(17, css(spell.color), { fontStyle: 'bold' })).setDepth(21),
      info: scene.add.text(0, 0, '', textStyle(14, THEME.text)).setDepth(21),
    }));
  }

  layout(r: Rect, portrait: boolean): void {
    this.rect = r;
    this.portrait = portrait;
    const pad = 10;
    const top = portrait ? 0 : 34;
    this.title.setPosition(r.x + pad + 4, r.y + 8).setVisible(!portrait);
    const cols = portrait ? 3 : 1;
    const rowsN = Math.ceil(this.rows.length / cols);
    const cw = (r.width - pad * (cols + 1)) / cols;
    const ch = (r.height - top - pad * (rowsN + 1)) / rowsN;
    this.rows.forEach((row, i) => {
      const cx = i % cols, cy = Math.floor(i / cols);
      row.rect = { x: r.x + pad + cx * (cw + pad), y: r.y + top + pad + cy * (ch + pad), width: cw, height: ch };
      const iconSize = this.iconSize(row.rect);
      const tx = row.rect.x + iconSize + (portrait ? 8 : 14);
      row.name.setPosition(tx, row.rect.y + (portrait ? 4 : Math.max(2, ch / 2 - 22)));
      row.info.setPosition(tx, row.rect.y + (portrait ? 22 : Math.max(20, ch / 2)));
      row.name.setFontSize(portrait ? 14 : 17);
      row.info.setFontSize(portrait ? 12 : 14);
    });
    this.redraw(null);
  }

  /** Обновить подписи; highlight — только что сработавшее заклинание. */
  refresh(previewMult: (s: SpellDef) => number, timesUsed: (s: SpellDef) => number, highlight: string | null = null): void {
    for (const row of this.rows) {
      const next = previewMult(row.spell);
      const used = timesUsed(row.spell);
      const penalty = used > 0 ? ` (повтор ×${used})` : '';
      row.info.setText(this.portrait ? `+${fmt(next)}×\nурон ${row.spell.damage}` : `след.: +${fmt(next)}×${penalty}\nурон ${row.spell.damage}`);
      row.info.setColor(used > 0 ? THEME.textDim : THEME.text);
    }
    this.redraw(highlight);
  }

  private redraw(highlight: string | null): void {
    const r = this.rect;
    this.bg.clear();
    this.bg.fillStyle(THEME.panel, 0.85).fillRoundedRect(r.x, r.y, r.width, r.height, 16);
    this.bg.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(r.x, r.y, r.width, r.height, 16);
    this.icons.clear();
    for (const row of this.rows) {
      const hl = row.spell.id === highlight;
      this.bg.fillStyle(row.spell.color, hl ? 0.28 : 0.07).fillRoundedRect(row.rect.x, row.rect.y, row.rect.width, row.rect.height, 10);
      if (hl) this.bg.lineStyle(2, row.spell.color, 0.9).strokeRoundedRect(row.rect.x, row.rect.y, row.rect.width, row.rect.height, 10);
      const iconSize = this.iconSize(row.rect);
      const shape = sigilById(row.spell.sigilId);
      if (shape) drawSigilIcon(this.icons, shape.path, { x: row.rect.x + 6, y: row.rect.y + (row.rect.height - iconSize) / 2, width: iconSize, height: iconSize }, row.spell.color, 1, 2.5);
    }
  }

  private iconSize(r: Rect): number {
    return this.portrait ? Math.min(r.height - 10, r.width * 0.34) : Math.min(r.height - 8, 64);
  }

  /** Подсветить строку на короткое время. */
  flash(spellId: string, refresh: () => void): void {
    this.redraw(spellId);
    this.scene.time.delayedCall(450, refresh);
  }
}

const fmt = (v: number): string => (v >= 0.1 ? v.toFixed(v < 1 ? 2 : 1) : v.toFixed(3)).replace(/\.?0+$/, '') || '0';
