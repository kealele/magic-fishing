import * as Phaser from 'phaser';
import { BALANCE } from '@core/content/balance';
import type { FishSpecies } from '@core/content/fish';
import { LOCATIONS, type LocationDef } from '@core/content/locations';
import type { Rect } from '@core/gesture/types';
import type { LocationStatus } from '@core/progress/locations';
import { startTrip } from '../../flow';
import { services } from '../../services';
import { THEME, css, textStyle } from '../../theme';
import { Button } from '../../ui/Button';
import { RARITY_COLOR } from '../../view/FishTile';
import { drawFish } from '../../view/FishView';
import { burst, floatText } from '../../view/fx';
import { drawLocationScene } from '../../view/locationArt';
import type { BuildingPanel, PanelContext } from '../panels';

/**
 * Пристань — выбор локации и выход на вылазку (docs/hub.md, docs/locations.md).
 * Карточка локации: картинка, название, цена / уровень, пул рыб (обводка — цвет редкости, при наведении — название;
 * секретная до первой поимки — чёрный силуэт «???»), кнопка по состоянию:
 * «Рыбачить» / «Открыть · N зол.» → «Точно открыть?» / неактивная «Открыть · N зол.» (не хватает голды) / «Нужен ур. N».
 * Широкое окно — карточки в ряд, узкое (телефон) — столбиком, картинка слева.
 */
export const pierPanel: BuildingPanel = {
  tabs: [{ label: 'Локации', render: renderPier, close: () => { confirmId = null; } }],
};

/** Какую локацию игрок собирается купить (ждём второго нажатия). */
let confirmId: string | null = null;

const MIN_CARD_W = 220;
const GOLD = 0xffd36b;
const OPEN = 0x9dff9d;

function renderPier(ctx: PanelContext): void {
  const { scene, area: a, add } = ctx;
  const minutes = Math.round(BALANCE.trip.durationSec / 60);
  const intro = add(scene.add.text(a.x + a.width / 2, a.y, `Выбери, где рыбачить. Вылазка длится ${minutes} мин, потом — обратно в хаб.`, textStyle(17, THEME.textDim, { align: 'center', wordWrap: { width: a.width - 20 } })).setOrigin(0.5, 0));
  const n = LOCATIONS.length;
  const gap = 16;
  const wide = a.width >= n * MIN_CARD_W + (n - 1) * gap;
  const top = a.y + intro.height + 14;
  const free = a.y + a.height - top;
  const tip = new Tooltip(ctx);
  if (wide) {
    const cw = Math.min(340, (a.width - gap * (n - 1)) / n);
    const ch = Math.min(460, free);
    const x0 = a.x + (a.width - (cw * n + gap * (n - 1))) / 2;
    const y0 = top + Math.max(0, (free - ch) / 2);
    LOCATIONS.forEach((loc, i) => card(ctx, tip, { x: x0 + i * (cw + gap), y: y0, width: cw, height: ch }, loc, i, true));
  } else {
    const cw = Math.min(560, a.width);
    const ch = Math.min(220, (free - gap * (n - 1)) / n);
    const x0 = a.x + (a.width - cw) / 2;
    LOCATIONS.forEach((loc, i) => card(ctx, tip, { x: x0, y: top + i * (ch + gap), width: cw, height: ch }, loc, i, false));
  }
  tip.bringToTop();
}

function card(ctx: PanelContext, tip: Tooltip, r: Rect, loc: LocationDef, index: number, vertical: boolean): void {
  const { scene, add } = ctx;
  const status = services.locationStatus(loc);
  const open = status === 'open';
  const pad = vertical ? 12 : 10;
  const g = add(scene.add.graphics());
  g.fillStyle(0x04131e, open ? 0.8 : 0.6).fillRoundedRect(r.x, r.y, r.width, r.height, 14);
  const border = open ? THEME.accent : status === 'buyable' ? GOLD : THEME.panelBorder;
  g.lineStyle(2, border, open || status === 'buyable' ? 0.8 : 0.5).strokeRoundedRect(r.x, r.y, r.width, r.height, 14);

  // картинка
  const img: Rect = vertical
    ? { x: r.x + pad, y: r.y + pad, width: r.width - 2 * pad, height: Math.round(Math.min((r.width - 2 * pad) * 0.6, r.height * 0.38)) }
    : { x: r.x + pad, y: r.y + pad, width: Math.round(r.width * 0.34), height: r.height - 2 * pad };
  const art = add(scene.add.graphics());
  drawLocationScene(art, loc.art, img, img.y + img.height * 0.56);
  if (!open) {
    art.fillStyle(0x02080e, 0.5).fillRect(img.x, img.y, img.width, img.height);
    drawLock(art, img.x + img.width / 2, img.y + img.height / 2, Math.min(44, img.height * 0.38), status === 'buyable' ? GOLD : 0xcfe3ee);
  }
  art.lineStyle(2, border, 0.5).strokeRect(img.x, img.y, img.width, img.height);

  // текст справа от картинки (телефон) или под ней
  const info: Rect = vertical
    ? { x: r.x + pad, y: img.y + img.height + 10, width: r.width - 2 * pad, height: r.y + r.height - pad - (img.y + img.height + 10) }
    : { x: img.x + img.width + 12, y: r.y + pad, width: r.x + r.width - pad - (img.x + img.width + 12), height: r.height - 2 * pad };
  const cx = info.x + info.width / 2;
  const align = vertical ? 0.5 : 0;
  const tx = vertical ? cx : info.x;
  let y = info.y;
  const name = add(scene.add.text(tx, y, loc.name, textStyle(vertical ? 22 : 18, THEME.text, { fontStyle: 'bold', align: vertical ? 'center' : 'left', wordWrap: { width: info.width } })).setOrigin(align, 0));
  y += name.height + 4;
  const st = statusLine(loc, status);
  const stText = add(scene.add.text(tx, y, st.text, textStyle(vertical ? 16 : 14, st.color, { align: vertical ? 'center' : 'left', wordWrap: { width: info.width } })).setOrigin(align, 0));
  y += stText.height + (vertical ? 12 : 8);

  // кнопка внизу
  const bh = vertical ? 46 : 38;
  const by = info.y + info.height - bh / 2;
  // пул рыб — между статусом и кнопкой
  const rowH = by - bh / 2 - 8 - y;
  const count = loc.fish.length;
  const fgap = vertical ? 8 : 6;
  const box = Math.max(24, Math.min(vertical ? 58 : 44, rowH, (info.width - fgap * (count - 1)) / count));
  const rowW = box * count + fgap * (count - 1);
  const fx0 = vertical ? cx - rowW / 2 : info.x;
  const fy = y + Math.max(0, (rowH - box) / 2);
  loc.fish.forEach((sp, i) => fishIcon(ctx, tip, sp, { x: fx0 + i * (box + fgap), y: fy, width: box, height: box }));

  const bw = info.width;
  const bx = vertical ? cx : info.x + bw / 2;
  const fontSize = vertical ? 19 : 16;
  if (open) {
    const primary = index === 0;
    add(new Button(scene, bx, by, primary && bw >= 210 ? 'Рыбачить [Enter]' : 'Рыбачить', () => startTrip(scene, loc.id), { width: bw, height: bh, color: OPEN, key: primary ? 'ENTER' : undefined, fontSize }));
  } else if (status === 'buyable') {
    const confirming = confirmId === loc.id;
    add(new Button(scene, bx, by, confirming ? 'Точно открыть?' : `Открыть · ${loc.price} зол.`, () => {
      if (!confirming) { confirmId = loc.id; ctx.refresh(); return; }
      confirmId = null;
      if (services.buyLocation(loc)) {
        burst(scene, img.x + img.width / 2, img.y + img.height / 2, GOLD, 26, 240);
        floatText(scene, img.x + img.width / 2, img.y + img.height / 2, 'Открыто!', css(OPEN), 26, 60);
      }
      ctx.refresh();
    }, { width: bw, height: bh, color: GOLD, fontSize }));
  } else if (status === 'no-gold') {
    add(new Button(scene, bx, by, `Открыть · ${loc.price} зол.`, () => {}, { width: bw, height: bh, disabled: true, fontSize }));
  } else {
    add(new Button(scene, bx, by, `Нужен ур. ${loc.minLevel}`, () => {}, { width: bw, height: bh, disabled: true, fontSize }));
  }
}

function statusLine(loc: LocationDef, status: LocationStatus): { text: string; color: string } {
  switch (status) {
    case 'open': return loc.price > 0 ? { text: 'Открыто', color: css(OPEN) } : { text: 'Бесплатно', color: css(OPEN) };
    case 'buyable': return { text: `Открыть за ${loc.price} зол.`, color: css(GOLD) };
    case 'no-gold': return { text: `${loc.price} зол. · не хватает ${loc.price - services.gold}`, color: '#ff8a8a' };
    case 'no-level': return { text: `Нужен ур. ${loc.minLevel} · ${loc.price} зол.`, color: THEME.textDim };
  }
}

/** Иконка рыбы: обводка — цвет редкости; секретная до первой поимки — чёрный силуэт. Наведение/тап — название. */
function fishIcon(ctx: PanelContext, tip: Tooltip, sp: FishSpecies, b: Rect): void {
  const { scene, add } = ctx;
  const hidden = sp.rarity === 'secret' && !services.locations.isCaught(sp.id);
  const color = RARITY_COLOR[sp.rarity];
  const g = add(scene.add.graphics());
  g.fillStyle(hidden ? 0x1a2a36 : 0x04131e, 1).fillRoundedRect(b.x, b.y, b.width, b.height, 8);
  g.lineStyle(2, color, 0.9).strokeRoundedRect(b.x, b.y, b.width, b.height, 8);
  const fish = add(scene.add.graphics());
  // рисунок шире тела (хвост, у нарвала рог) — по центру габарита
  const len = b.width * (sp.look?.horn ? 0.62 : 0.78);
  drawFish(fish, sp, len, { glow: false, silhouette: hidden });
  fish.setPosition(b.x + b.width / 2 + len * (sp.look?.horn ? -0.09 : 0.085), b.y + b.height / 2);
  const zone = add(scene.add.zone(b.x + b.width / 2, b.y + b.height / 2, b.width, b.height).setInteractive());
  const label = hidden ? '???' : sp.name;
  zone.on('pointerover', () => tip.show(label, b, color));
  zone.on('pointerout', () => tip.hide());
  zone.on('pointerdown', () => tip.show(label, b, color, 1600)); // тач: показать на время
}

/** Подсказка над иконкой рыбы. */
class Tooltip {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private timer: Phaser.Time.TimerEvent | null = null;

  constructor(private readonly ctx: PanelContext) {
    this.bg = ctx.add(ctx.scene.add.graphics().setVisible(false));
    this.text = ctx.add(ctx.scene.add.text(0, 0, '', textStyle(15, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 1).setVisible(false));
  }

  bringToTop(): void {
    this.bg.setDepth(100);
    this.text.setDepth(101);
  }

  show(label: string, at: Rect, color: number, autoHideMs = 0): void {
    this.timer?.remove();
    this.timer = autoHideMs > 0 ? this.ctx.scene.time.delayedCall(autoHideMs, () => this.hide()) : null;
    const a = this.ctx.area;
    this.text.setText(label);
    const w = this.text.width + 16, h = this.text.height + 8;
    const x = Phaser.Math.Clamp(at.x + at.width / 2, a.x + w / 2, a.x + a.width - w / 2);
    const y = at.y - 6;
    this.text.setPosition(x, y - 4).setVisible(true);
    this.bg.clear().fillStyle(THEME.panel, 0.97).fillRoundedRect(x - w / 2, y - h, w, h, 8);
    this.bg.lineStyle(2, color, 0.9).strokeRoundedRect(x - w / 2, y - h, w, h, 8).setVisible(true);
  }

  hide(): void {
    this.timer?.remove();
    this.timer = null;
    if (this.text.active) this.text.setVisible(false);
    if (this.bg.active) this.bg.setVisible(false);
  }
}

/** Замок поверх картинки закрытой локации. */
function drawLock(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color: number): void {
  g.lineStyle(Math.max(3, s * 0.12), color, 0.95);
  g.beginPath();
  g.arc(x, y - s * 0.12, s * 0.26, Math.PI, 0, false);
  g.strokePath();
  g.lineBetween(x - s * 0.26, y - s * 0.12, x - s * 0.26, y + s * 0.02);
  g.lineBetween(x + s * 0.26, y - s * 0.12, x + s * 0.26, y + s * 0.02);
  g.fillStyle(color, 0.95).fillRoundedRect(x - s * 0.4, y, s * 0.8, s * 0.56, Math.max(3, s * 0.08));
  g.fillStyle(0x02080e, 0.9).fillCircle(x, y + s * 0.24, s * 0.08);
}
