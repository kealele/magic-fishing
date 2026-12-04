import * as Phaser from 'phaser';
import { RARITY_LABEL } from '@core/content/fish';
import { SPELLS } from '@core/content/spells';
import type { CaughtFish } from '@core/inventory/inventory';
import { services } from '../services';
import { THEME, css, textStyle } from '../theme';
import { Button } from '../ui/Button';
import { drawFish } from '../view/FishView';
import { RARITY_COLOR } from '../view/FishTile';
import { burst } from '../view/fx';
import type { ResultSceneData } from './FightScene';
import type { InventorySceneData } from './InventoryScene';
import { continueTrip, tripTimeUp } from '../flow';

/**
 * Экран улова (GAME_CONCEPT, п. 3.4 и п. 7): название, изображение, размер, цена,
 * «Отпустить» / «Забрать». «Забрать» открывает сумку (docs/inventory.md): улов ложится в сетку сам, если есть место,
 * иначе — переложить/выбросить. Голда — только при продаже в лавке.
 */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data: ResultSceneData): void {
    const f = data.fight;
    const caught = f.phase === 'caught';
    services.trip?.recordFight(caught);
    // вид пойман (забрали или отпустят — неважно): секретная рыба теперь видна на Пристани (docs/locations.md)
    const firstCatch = caught && services.locations.markCaught(f.fish.species.id);
    const secret = caught && f.fish.species.rarity === 'secret';
    const W = this.scale.width, H = this.scale.height;
    const pw = Math.min(520, W - 32), ph = Math.min(caught ? 560 : 300, H - 32);
    const x = (W - pw) / 2, y = (H - ph) / 2;
    const cx = W / 2;

    this.add.rectangle(0, 0, W, H, 0x02080e, 0.6).setOrigin(0).setInteractive(); // перехват кликов
    const g = this.add.graphics();
    g.fillStyle(THEME.panel, 0.97).fillRoundedRect(x, y, pw, ph, 20);
    g.lineStyle(secret ? 3 : 2, secret ? RARITY_COLOR.secret : caught ? 0x9dff9d : THEME.fail, 0.8).strokeRoundedRect(x, y, pw, ph, 20);

    const panel = this.add.container(0, 0);
    panel.add(g);
    if (!caught) {
      panel.add(this.add.text(cx, y + 36, 'Рыба сорвалась', textStyle(34, '#ff8a8a', { fontStyle: 'bold' })).setOrigin(0.5, 0));
      panel.add(this.add.text(cx, y + 92, `${f.fish.species.name} не ослаблена до конца вываживания.\nОглуши её заклинаниями быстрее — потом добирай множитель.`, textStyle(17, THEME.text, { align: 'center', wordWrap: { width: pw - 40 } })).setOrigin(0.5, 0));
      panel.add(new Button(this, cx, y + ph - 56, tripTimeUp() ? 'Итоги вылазки [Enter]' : 'Ещё заброс [Enter]', () => this.next(), { width: 240, key: 'ENTER' }));
    } else {
      const sp = f.fish.species;
      const pink = css(RARITY_COLOR.secret);
      panel.add(this.add.text(cx, y + 22, secret ? 'Секретная рыба!' : 'Улов!', textStyle(32, secret ? pink : '#9dff9d', { fontStyle: 'bold' })).setOrigin(0.5, 0));
      if (secret && firstCatch) {
        panel.add(this.add.text(cx, y + 60, 'Теперь она видна на Пристани', textStyle(15, '#ffd36b')).setOrigin(0.5, 0));
      }
      const fishG = this.add.graphics().setPosition(cx, y + 130);
      drawFish(fishG, sp, Math.min(pw * 0.55, 240));
      panel.add(fishG);
      if (secret) {
        // золотая вспышка (каждый раз) — секретная рыба очень редкая
        this.time.delayedCall(250, () => {
          burst(this, cx, y + 130, 0xffd36b, 40, 320);
          burst(this, cx, y + 130, RARITY_COLOR.secret, 24, 220);
        });
      }
      panel.add(this.add.text(cx, y + 200, sp.name, textStyle(26, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0));
      panel.add(this.add.text(cx, y + 234, `${RARITY_LABEL[sp.rarity]} · ${f.fish.size} см`, textStyle(17, secret ? pink : THEME.textDim)).setOrigin(0.5, 0));

      // разбор множителя
      const lines: string[] = [];
      for (const e of f.multiplierHistory) {
        const s = SPELLS.find((sp2) => sp2.id === e.spellId);
        lines.push(`${s?.name ?? e.spellId}${e.repeatIndex > 0 ? ` (повтор ${e.repeatIndex})` : ''}: +${round(e.gained)}`);
      }
      const summary = lines.length > 8 ? [...lines.slice(0, 7), `… и ещё ${lines.length - 7}`] : lines;
      panel.add(this.add.text(x + 28, y + 272, summary.join('\n') || 'Заклинаний не было', textStyle(15, THEME.text, { lineSpacing: 3 })));
      panel.add(this.add.text(x + pw - 28, y + 272, `База: ${f.fish.basePrice} зол.\nМножитель: ×${f.multiplier.toFixed(2)}`, textStyle(17, THEME.text, { align: 'right', lineSpacing: 6 })).setOrigin(1, 0));
      const price = this.add.text(x + pw - 28, y + 340, `${f.finalPrice} зол.`, textStyle(40, '#ffd36b', { fontStyle: 'bold' })).setOrigin(1, 0).setScale(0.5);
      panel.add(price);
      this.tweens.add({ targets: price, scale: 1, duration: 400, ease: 'Back.Out', delay: 200 });

      const by = y + ph - 50;
      const catchData: CaughtFish = { speciesId: sp.id, size: f.fish.size, price: f.finalPrice };
      const inv = services.inventory;
      const roomText = inv.findSpot(sp.id) ? `В сумке место есть (занято ${inv.usedCells}/${inv.totalCells})` : 'В сумке нет места — откроется сетка, чтобы переложить';
      panel.add(this.add.text(cx, by - 46, roomText, textStyle(14, inv.findSpot(sp.id) ? THEME.textDim : '#ffd36b')).setOrigin(0.5, 0.5));
      panel.add(new Button(this, cx - 120, by, 'Отпустить [R]', () => this.next(), { width: 200, color: 0x8fb3c9, key: 'R' }));
      panel.add(new Button(this, cx + 120, by, 'Забрать [Enter]', () => this.take(catchData), { width: 200, color: 0x9dff9d, key: 'ENTER' }));
    }
    panel.setAlpha(0).setY(20);
    this.tweens.add({ targets: panel, alpha: 1, y: 0, duration: 250, ease: 'Quad.Out' });
  }

  private take(fish: CaughtFish): void {
    this.scene.stop('Fight');
    const data: InventorySceneData = { mode: 'stash', incoming: fish };
    this.scene.start('Inventory', data);
  }

  private next(): void {
    this.scene.stop('Fight');
    continueTrip(this);
  }
}

const round = (v: number): string => String(Math.round(v * 1000) / 1000);
