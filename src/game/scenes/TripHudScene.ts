import * as Phaser from 'phaser';
import { locationById } from '@core/content/locations';
import { computeLayout } from '../layout';
import { services } from '../services';
import { THEME, css, textStyle } from '../theme';

/** Сколько секунд до конца вылазки подсвечивать таймер. */
const WARN_SEC = 30;

/**
 * Таймер вылазки (docs/hub.md) — плашка сверху зоны рисования, над забросом и вываживанием.
 * Работает всё время вылазки (и на экране улова, и в сумке) и двигает время вылазки: игра на паузе — время стоит.
 */
export class TripHudScene extends Phaser.Scene {
  private bg!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Text;
  private shownKey = '';

  constructor() {
    super('TripHud');
  }

  create(): void {
    this.bg = this.add.graphics();
    this.text = this.add.text(0, 0, '', textStyle(18, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5);
    this.shownKey = '';
  }

  override update(_: number, delta: number): void {
    const trip = services.trip;
    if (!trip) return;
    trip.advance(delta);
    const sec = Math.ceil(trip.remainingMs / 1000);
    const l = computeLayout(this.scale.width, this.scale.height);
    const key = `${sec}|${l.width}|${l.height}`;
    if (key === this.shownKey) return;
    this.shownKey = key;
    this.cameras.main.setSize(l.width, l.height);
    const place = locationById(trip.locationId)?.name ?? '';
    const warn = sec <= WARN_SEC;
    const label = trip.timeUp ? 'Время вылазки вышло — долови рыбу' : `${place} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    this.text.setText(label).setColor(trip.timeUp ? '#ff8a8a' : warn ? css(THEME.near) : THEME.text);
    const cx = l.draw.x + l.draw.width / 2, cy = l.draw.y + 24;
    this.text.setPosition(cx, cy);
    const w = this.text.width + 32, h = 36;
    this.bg.clear();
    this.bg.fillStyle(THEME.panel, 0.85).fillRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
    this.bg.lineStyle(2, trip.timeUp ? THEME.fail : warn ? THEME.near : THEME.panelBorder, 0.9).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  }
}
