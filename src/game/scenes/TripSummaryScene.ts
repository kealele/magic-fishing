import * as Phaser from 'phaser';
import { locationById } from '@core/content/locations';
import { returnToHub } from '../flow';
import { services } from '../services';
import { THEME, textStyle } from '../theme';
import { Button } from '../ui/Button';

/** Итоги вылазки (docs/hub.md, решение автора 2026-12-03): окно поверх фона рыбалки → «В хаб». */
export class TripSummaryScene extends Phaser.Scene {
  constructor() {
    super('TripSummary');
  }

  create(): void {
    const trip = services.trip;
    const W = this.scale.width, H = this.scale.height;
    const pw = Math.min(480, W - 32), ph = Math.min(420, H - 32);
    const x = (W - pw) / 2, y = (H - ph) / 2, cx = W / 2;
    this.add.rectangle(0, 0, W, H, 0x02080e, 0.6).setOrigin(0).setInteractive();
    const g = this.add.graphics();
    g.fillStyle(THEME.panel, 0.97).fillRoundedRect(x, y, pw, ph, 20);
    g.lineStyle(2, THEME.panelBorder, 0.9).strokeRoundedRect(x, y, pw, ph, 20);

    const title = trip?.endReason === 'manual' ? 'Возвращение в хаб' : 'Время вылазки вышло';
    this.add.text(cx, y + 24, title, textStyle(28, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    const place = trip ? locationById(trip.locationId)?.name ?? '' : '';
    this.add.text(cx, y + 64, place, textStyle(17, THEME.textDim)).setOrigin(0.5, 0);

    const s = trip?.stats;
    const inv = services.inventory;
    const lines = s
      ? [
          `Забросов: ${s.casts}`,
          `Поймано: ${s.caught}   ·   сорвалось: ${s.escaped}`,
          `В сумку: ${s.kept} на ${s.keptValue} зол.`,
          '',
          inv.items.length ? `В сумке сейчас рыб: ${inv.items.length} на ${inv.totalValue} зол.\nПродать — в Рыбной лавке.` : 'Сумка пуста.',
        ]
      : [];
    this.add.text(cx, y + 108, lines.join('\n'), textStyle(18, THEME.text, { align: 'center', lineSpacing: 8, wordWrap: { width: pw - 40 } })).setOrigin(0.5, 0);
    new Button(this, cx, y + ph - 50, 'В хаб [Enter]', () => returnToHub(this), { width: 260, color: 0x9dff9d, key: 'ENTER' });
  }
}
