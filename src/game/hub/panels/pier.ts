import { BALANCE } from '@core/content/balance';
import { LOCATIONS, LOCKED_LOCATION_SLOTS, type LocationDef } from '@core/content/locations';
import type { Rect } from '@core/gesture/types';
import { startTrip } from '../../flow';
import { THEME, textStyle } from '../../theme';
import { Button } from '../../ui/Button';
import type { BuildingPanel, PanelContext } from '../panels';

/**
 * Пристань — выбор локации и выход на вылазку (docs/hub.md).
 * Открытые локации — карточки с «Рыбачить»; рядом закрытые «???» — место под платные локации (отдельный чат).
 */
export const pierPanel: BuildingPanel = {
  tabs: [{ label: 'Локации', render: renderPier }],
};

const MIN_CARD_W = 150;

function renderPier(ctx: PanelContext): void {
  const { scene, area: a, add } = ctx;
  const minutes = Math.round(BALANCE.trip.durationSec / 60);
  const intro = add(scene.add.text(a.x + a.width / 2, a.y, `Выбери, где рыбачить. Вылазка длится ${minutes} мин, потом — обратно в хаб.`, textStyle(17, THEME.textDim, { align: 'center', wordWrap: { width: a.width - 20 } })).setOrigin(0.5, 0));
  const count = LOCATIONS.length + LOCKED_LOCATION_SLOTS;
  const gap = 16;
  const cols = Math.max(1, Math.min(count, Math.floor((a.width + gap) / (MIN_CARD_W + gap))));
  const rows = Math.ceil(count / cols);
  const top = a.y + intro.height + 16;
  const cw = Math.min(280, (a.width - gap * (cols - 1)) / cols);
  const ch = Math.min(300, (a.y + a.height - top - gap * (rows - 1)) / rows);
  const x0 = a.x + (a.width - (cw * cols + gap * (cols - 1))) / 2;
  const y0 = top + Math.max(0, (a.y + a.height - top - (ch * rows + gap * (rows - 1))) / 2);
  for (let i = 0; i < count; i++) {
    const r = { x: x0 + (i % cols) * (cw + gap), y: y0 + Math.floor(i / cols) * (ch + gap), width: cw, height: ch };
    const loc = LOCATIONS[i];
    if (loc) openCard(ctx, r, loc, i === 0);
    else lockedCard(ctx, r);
  }
}

function openCard(ctx: PanelContext, r: Rect, loc: LocationDef, primary: boolean): void {
  const { scene, add } = ctx;
  const cx = r.x + r.width / 2;
  const g = add(scene.add.graphics());
  g.fillStyle(0x04131e, 0.8).fillRoundedRect(r.x, r.y, r.width, r.height, 14);
  g.lineStyle(2, THEME.accent, 0.8).strokeRoundedRect(r.x, r.y, r.width, r.height, 14);
  // «озеро» — эмблема локации
  const iy = r.y + Math.min(56, r.height * 0.2);
  const ir = Math.min(34, r.height * 0.13);
  g.fillStyle(THEME.waterTop, 1).fillEllipse(cx, iy, ir * 2.6, ir * 1.4);
  g.lineStyle(2, 0x9fe8ff, 0.6).strokeEllipse(cx, iy, ir * 2.6, ir * 1.4);
  let y = iy + ir + 10;
  const name = add(scene.add.text(cx, y, loc.name, textStyle(20, THEME.text, { fontStyle: 'bold', align: 'center', wordWrap: { width: r.width - 20 } })).setOrigin(0.5, 0));
  y += name.height + 4;
  add(scene.add.text(cx, y, loc.price > 0 ? `${loc.price} зол.` : 'Бесплатно', textStyle(16, loc.price > 0 ? '#ffd36b' : '#9dff9d')).setOrigin(0.5, 0));
  const bh = 44;
  add(new Button(scene, cx, r.y + r.height - bh / 2 - 12, primary && r.width >= 210 ? 'Рыбачить [Enter]' : 'Рыбачить', () => startTrip(scene, loc.id), { width: r.width - 24, height: bh, color: 0x9dff9d, key: primary ? 'ENTER' : undefined }));
}

function lockedCard(ctx: PanelContext, r: Rect): void {
  const { scene, add } = ctx;
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const g = add(scene.add.graphics());
  g.fillStyle(0x04131e, 0.45).fillRoundedRect(r.x, r.y, r.width, r.height, 14);
  g.lineStyle(2, THEME.panelBorder, 0.4).strokeRoundedRect(r.x, r.y, r.width, r.height, 14);
  add(scene.add.text(cx, cy - 6, '???', textStyle(32, THEME.textDim, { fontStyle: 'bold' })).setOrigin(0.5, 1));
  add(scene.add.text(cx, cy + 6, 'Скоро', textStyle(16, THEME.textDim)).setOrigin(0.5, 0));
}
