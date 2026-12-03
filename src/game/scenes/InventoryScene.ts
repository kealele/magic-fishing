import * as Phaser from 'phaser';
import { RARITY_LABEL, speciesById } from '@core/content/fish';
import type { Rect } from '@core/gesture/types';
import { rotateCells, shapeBounds, type CaughtFish, type InventoryItem, type Placement, type Rotation } from '@core/inventory/inventory';
import { continueTrip, tripTimeUp } from '../flow';
import { services } from '../services';
import { THEME, css, textStyle } from '../theme';
import { Button } from '../ui/Button';
import { FishTile, RARITY_COLOR } from '../view/FishTile';
import { burst, floatText } from '../view/fx';

/**
 * stash — на вылазке после «Забрать»: улов кладётся в сетку сам, если есть место; иначе рыба «в руке» —
 * переложи/выбрось кого-то и перетащи её в сетку или отпусти. «Дальше» — следующий заброс или итоги вылазки.
 * bag — сумка из хаба (кнопка «Сумка»): посмотреть, переложить, выбросить; закрывается обратно в хаб.
 * shop — продажа во вкладке «Продать рыбу» Рыбной лавки (docs/hub.md): сцена рисуется внутри окна здания (frame),
 * без своей шапки и кнопки выхода — окно закрывает здание.
 */
export type InventorySceneData = { mode: 'stash'; incoming?: CaughtFish } | { mode: 'bag' } | { mode: 'shop'; frame: () => Rect };

type Selection = { kind: 'item'; uid: number } | { kind: 'incoming' } | null;

interface DragState {
  tile: FishTile;
  source: 'item' | 'incoming';
  uid?: number;
  speciesId: string;
  startRot: Rotation;
  /** Поворотов на 90° во время перетаскивания (клавиша R). */
  turns: number;
  /** Смещение центра плитки от указателя. */
  dx: number;
  dy: number;
}

/**
 * Инвентарь-сетка в духе DREDGE (GAME_CONCEPT п. 7, docs/inventory.md) и лавка на берегу.
 * Правила сетки — `Inventory` в src/core; сцена только рисует и передаёт ввод.
 * Перетаскивание — мышь/палец; поворот — R (и во время перетаскивания) или кнопка «Повернуть».
 */
export class InventoryScene extends Phaser.Scene {
  private mode: InventorySceneData['mode'] = 'stash';
  /** Область внутри окна здания (режим shop); null — сцена на весь экран. */
  private frame: (() => Rect) | null = null;
  private incoming: CaughtFish | null = null;
  private incomingRot: Rotation = 0;
  private sel: Selection = null;
  private message = '';
  private pulseUid: number | null = null;
  private confirmDiscard = false;
  private dirty = false;
  private drag: DragState | null = null;

  private dyn: Phaser.GameObjects.GameObject[] = [];
  private sideDyn: Phaser.GameObjects.GameObject[] = [];
  private tiles = new Map<FishTile, { source: 'item' | 'incoming'; uid?: number }>();
  private grid = { x: 0, y: 0, cell: 64 };
  private side = { x: 0, y: 0, width: 0, height: 0 };
  private infoY = 0;
  private preview!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Inventory');
  }

  create(data: InventorySceneData): void {
    const inv = services.inventory;
    this.mode = data.mode;
    this.frame = data.mode === 'shop' ? data.frame : null;
    this.incoming = null;
    this.incomingRot = 0;
    this.sel = null;
    this.pulseUid = null;
    this.confirmDiscard = false;
    this.drag = null;
    this.dyn = [];
    this.sideDyn = [];
    this.tiles.clear();

    if (data.mode === 'stash' && data.incoming) {
      const name = speciesById(data.incoming.speciesId)?.name ?? '';
      const placed = inv.add(data.incoming);
      if (placed) {
        services.trip?.recordKept(placed.price);
        this.sel = { kind: 'item', uid: placed.uid };
        this.pulseUid = placed.uid;
        this.message = `«${name}» в сумке. Перетаскивай рыб, чтобы переложить; R — повернуть.`;
      } else {
        this.incoming = data.incoming;
        this.sel = { kind: 'incoming' };
        this.message = `Нет места для «${name}». Переложи или выбрось рыбу и перетащи новую в сетку — или отпусти её.`;
      }
    } else if (data.mode === 'shop') {
      this.message = 'Выбери рыбу и продай её — или продай весь улов сразу.';
    } else if (data.mode === 'bag') {
      this.message = 'Перетаскивай рыб, чтобы переложить; R — повернуть. Продать улов можно в Рыбной лавке.';
    } else {
      this.message = 'Перетаскивай рыб, чтобы переложить; R — повернуть.';
    }

    this.input.dragDistanceThreshold = 6;
    // Положение плитки считаем от указателя (не от dragX): отпускание без последнего pointermove тоже кладёт рыбу туда, где палец.
    this.input.on('dragstart', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => this.onDragStart(p, obj));
    this.input.on('drag', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => this.onDrag(p, obj));
    this.input.on('dragend', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject) => this.onDragEnd(p, obj));
    this.input.keyboard?.on('keydown-R', () => this.rotate());
    this.input.keyboard?.on('keydown-ENTER', () => this.leave());
    this.input.keyboard?.on('keydown-ESC', () => { if (this.mode === 'bag') this.leave(); });

    const off = inv.onChange(() => { this.dirty = true; });
    const onResize = () => { this.dirty = true; };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => { off(); this.scale.off('resize', onResize); });
    this.build();
  }

  override update(): void {
    if (this.dirty && !this.drag) { this.dirty = false; this.build(); }
  }

  // ───────────────────────── раскладка ─────────────────────────

  private build(): void {
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    this.tiles.clear();
    const inv = services.inventory;
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W * 1.1;
    const m = Math.round(Math.max(8, Math.min(W, H) * 0.02));
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.dyn.push(o); return o; };

    const embedded = this.frame !== null;
    let px: number, py: number, pw: number, ph: number;
    if (this.frame) {
      // вставка в окно здания: окно и шапку рисует BuildingScene; клик мимо рыбы снимает выбор
      ({ x: px, y: py, width: pw, height: ph } = this.frame());
      add(this.add.rectangle(px, py, pw, ph, 0, 0).setOrigin(0).setInteractive()).on('pointerdown', () => { if (this.sel) this.select(null); });
    } else {
      // перехват кликов; клик мимо рыбы снимает выбор
      add(this.add.rectangle(0, 0, W, H, 0x02080e, 0.72).setOrigin(0).setInteractive()).on('pointerdown', () => { if (this.sel) this.select(null); });
      px = m; py = m; pw = W - 2 * m; ph = H - 2 * m;
      const bg = add(this.add.graphics());
      bg.fillStyle(THEME.panel, 0.97).fillRoundedRect(px, py, pw, ph, 20);
      bg.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(px, py, pw, ph, 20);
    }

    // шапка
    const inset = embedded ? 0 : 20;
    if (!embedded) add(this.add.text(px + 20, py + 14, 'Сумка с уловом', textStyle(portrait ? 24 : 28, THEME.text, { fontStyle: 'bold' })));
    add(this.add.text(px + pw - inset, py + (embedded ? 0 : 18), `${services.gold} зол.`, textStyle(22, '#ffd36b', { fontStyle: 'bold' })).setOrigin(1, 0));
    const msgY = embedded ? py + 2 : py + (portrait ? 48 : 54);
    const msg = add(this.add.text(px + inset, msgY, this.message, textStyle(16, THEME.textDim, { wordWrap: { width: pw - 2 * inset - (embedded ? 130 : 0) } })));
    const headerH = msg.y + msg.height + 12 - py;

    // тело: сетка + боковая панель (в портрете — снизу)
    const footerH = this.mode === 'shop' && !inv.items.length ? 0 : 74;
    const bodyInset = embedded ? 0 : 16;
    const body = { x: px + bodyInset, y: py + headerH, width: pw - 2 * bodyInset, height: ph - headerH - footerH };
    let gridArea: { x: number; y: number; width: number; height: number };
    if (portrait) {
      const sideH = Math.round(Math.max(200, body.height * 0.4));
      gridArea = { x: body.x, y: body.y, width: body.width, height: body.height - sideH - 12 };
      this.side = { x: body.x, y: gridArea.y + gridArea.height + 12, width: body.width, height: sideH };
    } else {
      const sideW = Math.round(Phaser.Math.Clamp(W * 0.28, 260, 360));
      gridArea = { x: body.x, y: body.y, width: body.width - sideW - 16, height: body.height };
      this.side = { x: gridArea.x + gridArea.width + 16, y: body.y, width: sideW, height: body.height };
    }
    const cell = Math.floor(Math.min(gridArea.width / inv.cols, gridArea.height / inv.rows, 112));
    this.grid = { cell, x: Math.round(gridArea.x + (gridArea.width - cell * inv.cols) / 2), y: Math.round(gridArea.y + (gridArea.height - cell * inv.rows) / 2) };

    const g = add(this.add.graphics());
    g.fillStyle(0x04131e, 0.9).fillRoundedRect(this.grid.x - 6, this.grid.y - 6, cell * inv.cols + 12, cell * inv.rows + 12, 12);
    for (let y = 0; y < inv.rows; y++) {
      for (let x = 0; x < inv.cols; x++) {
        g.fillStyle(0x123248, 0.9).fillRoundedRect(this.grid.x + x * cell + 2, this.grid.y + y * cell + 2, cell - 4, cell - 4, 6);
      }
    }
    this.preview = add(this.add.graphics().setDepth(20));

    for (const it of inv.items) {
      const tile = this.makeTile(it.speciesId, it.rot, it.price, { source: 'item', uid: it.uid });
      const b = this.bounds(it.speciesId, it.rot);
      tile.setPosition(this.grid.x + (it.x + b.width / 2) * cell, this.grid.y + (it.y + b.height / 2) * cell);
      if (this.pulseUid === it.uid) {
        burst(this, tile.x, tile.y, RARITY_COLOR[tile.species.rarity], 18, 160);
        this.tweens.add({ targets: tile, scale: 1.08, duration: 180, yoyo: true, repeat: 2 });
      }
    }
    this.pulseUid = null;

    // боковая панель
    const sg = add(this.add.graphics());
    sg.fillStyle(0x04131e, 0.6).fillRoundedRect(this.side.x, this.side.y, this.side.width, this.side.height, 14);
    this.infoY = this.side.y + 14;
    if (this.incoming) {
      add(this.add.text(this.side.x + 14, this.side.y + 10, 'Новая рыба — перетащи в сетку', textStyle(15, css(THEME.near), { fontStyle: 'bold' })));
      const tile = this.makeTile(this.incoming.speciesId, this.incomingRot, this.incoming.price, { source: 'incoming' });
      const trayH = Math.min(cell * 2, this.side.height * 0.45);
      const k = Math.min(1, (this.side.width - 28) / tile.tileW, (trayH - 8) / tile.tileH);
      tile.setScale(k).setPosition(this.side.x + this.side.width / 2, this.side.y + 36 + trayH / 2);
      tile.setData('restScale', k);
      this.infoY = this.side.y + 44 + trayH;
    }

    // подвал
    const fy = py + ph - footerH / 2 - 4;
    const cx = px + pw / 2;
    if (this.mode === 'shop') {
      if (inv.items.length) add(new Button(this, cx, fy, `Продать всё · ${inv.totalValue} зол.`, () => this.sellAll(), { width: 280, color: 0xffd36b }));
    } else if (this.mode === 'bag') {
      add(new Button(this, cx, fy, 'Закрыть [Esc]', () => this.leave(), { width: 240, color: 0x8fb3c9 }));
    } else {
      // время вылазки вышло — «Дальше» ведёт к итогам, а не к новому забросу
      const next = tripTimeUp() ? 'итоги' : 'дальше';
      const label = this.incoming ? `Отпустить и ${next} [Enter]` : tripTimeUp() ? 'Итоги вылазки [Enter]' : 'Дальше [Enter]';
      add(new Button(this, cx, fy, label, () => this.leave(), { width: 300, color: this.incoming ? 0x8fb3c9 : 0x9dff9d }));
    }
    this.buildSide();
  }

  private makeTile(speciesId: string, rot: Rotation, price: number, meta: { source: 'item' | 'incoming'; uid?: number }): FishTile {
    const sp = speciesById(speciesId)!;
    const tile = new FishTile(this, sp, rot, this.grid.cell, price).setDepth(10);
    tile.setInteractive({ useHandCursor: true, draggable: true });
    tile.on('pointerdown', () => this.select(meta.source === 'item' ? { kind: 'item', uid: meta.uid! } : { kind: 'incoming' }));
    tile.setSelected(this.isSelected(meta));
    this.tiles.set(tile, meta);
    this.dyn.push(tile);
    return tile;
  }

  /** Описание выбранной рыбы и действия с ней — перерисовывается без пересборки сетки (не ломает перетаскивание). */
  private buildSide(): void {
    for (const o of this.sideDyn) o.destroy();
    this.sideDyn = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.sideDyn.push(o); return o; };
    const inv = services.inventory;
    const s = this.side, x = s.x + 14, cx = s.x + s.width / 2;
    let y = this.infoY;
    const fish = this.selectedFish();
    if (fish) {
      const sp = speciesById(fish.speciesId)!;
      add(this.add.text(x, y, sp.name, textStyle(22, THEME.text, { fontStyle: 'bold' })));
      add(this.add.text(x, y + 30, `${RARITY_LABEL[sp.rarity]} · ${fish.size} см`, textStyle(16, css(RARITY_COLOR[sp.rarity]))));
      add(this.add.text(x, y + 54, `Цена: ${fish.price} зол.`, textStyle(18, '#ffd36b', { fontStyle: 'bold' })));
      y += 88;
      const bw = Math.min(s.width - 28, 260), bh = 42;
      const btn = (label: string, fn: () => void, color?: number) => { add(new Button(this, cx, y + bh / 2, label, fn, { width: bw, height: bh, color })); y += bh + 10; };
      btn('Повернуть [R]', () => this.rotate());
      if (this.sel?.kind === 'incoming') {
        if (inv.findSpot(fish.speciesId)) btn('Найти место', () => this.placeIncoming(), 0x9dff9d);
        btn('Отпустить', () => this.releaseIncoming(), 0x8fb3c9);
      } else if (this.mode === 'shop') {
        btn(`Продать · ${fish.price} зол.`, () => this.sellSelected(), 0xffd36b);
      } else {
        btn(this.confirmDiscard ? 'Точно выбросить?' : 'Выбросить', () => this.discardSelected(), THEME.fail);
      }
    } else {
      add(this.add.text(x, y, inv.items.length ? 'Нажми на рыбу, чтобы выбрать её.' : 'Сумка пуста.', textStyle(16, THEME.textDim, { wordWrap: { width: s.width - 28 } })));
    }
    add(this.add.text(x, s.y + s.height - 12, `Занято ${inv.usedCells}/${inv.totalCells} клеток\nУлов на ${inv.totalValue} зол.`, textStyle(15, THEME.textDim, { lineSpacing: 2 })).setOrigin(0, 1));
  }

  // ───────────────────────── выбор и действия ─────────────────────────

  private isSelected(meta: { source: 'item' | 'incoming'; uid?: number }): boolean {
    if (!this.sel) return false;
    return this.sel.kind === 'incoming' ? meta.source === 'incoming' : meta.source === 'item' && meta.uid === this.sel.uid;
  }

  private select(sel: Selection): void {
    this.sel = sel;
    this.confirmDiscard = false;
    for (const [tile, meta] of this.tiles) tile.setSelected(this.isSelected(meta));
    this.buildSide();
  }

  private selectedFish(): (CaughtFish & { rot: Rotation }) | InventoryItem | null {
    if (this.sel?.kind === 'incoming') return this.incoming && { ...this.incoming, rot: this.incomingRot };
    if (this.sel?.kind === 'item') return services.inventory.get(this.sel.uid) ?? null;
    return null;
  }

  private rotate(): void {
    if (this.drag) { this.turnDragged(); return; }
    if (this.sel?.kind === 'incoming' && this.incoming) {
      this.incomingRot = ((this.incomingRot + 1) % 4) as Rotation;
      this.dirty = true;
    } else if (this.sel?.kind === 'item') {
      const it = services.inventory.get(this.sel.uid);
      if (it && !services.inventory.rotate(it.uid)) this.toast('Повёрнутой не помещается', THEME.fail);
    }
  }

  private placeIncoming(): void {
    if (!this.incoming) return;
    const it = services.inventory.add(this.incoming);
    if (it) this.stored(it);
  }

  private stored(it: InventoryItem): void {
    services.trip?.recordKept(it.price);
    const name = speciesById(it.speciesId)?.name ?? '';
    this.incoming = null;
    this.sel = { kind: 'item', uid: it.uid };
    this.pulseUid = it.uid;
    this.message = `«${name}» в сумке.`;
    this.dirty = true;
  }

  private releaseIncoming(): void {
    if (!this.incoming) return;
    this.incoming = null;
    this.sel = null;
    this.message = 'Рыба отпущена.';
    this.dirty = true;
  }

  private discardSelected(): void {
    if (this.sel?.kind !== 'item') return;
    if (!this.confirmDiscard) { this.confirmDiscard = true; this.buildSide(); return; }
    const it = services.inventory.remove(this.sel.uid);
    this.sel = this.incoming ? { kind: 'incoming' } : null;
    this.confirmDiscard = false;
    if (it) this.message = `«${speciesById(it.speciesId)?.name}» выброшена.` + (this.incoming ? ' Теперь перетащи новую рыбу в сетку.' : '');
  }

  private sellSelected(): void {
    if (this.sel?.kind !== 'item') return;
    const tile = [...this.tiles].find(([, m]) => m.uid === (this.sel as { uid: number }).uid)?.[0];
    const it = services.inventory.remove(this.sel.uid);
    if (!it) return;
    services.addGold(it.price);
    if (tile) floatText(this, tile.x, tile.y, `+${it.price} зол.`, '#ffd36b', 26);
    this.sel = null;
    this.message = `Продано: «${speciesById(it.speciesId)?.name}» за ${it.price} зол.`;
  }

  private sellAll(): void {
    const sold = services.inventory.clear();
    const sum = sold.reduce((s, f) => s + f.price, 0);
    if (!sum && !sold.length) return;
    services.addGold(sum);
    floatText(this, this.grid.x + (this.grid.cell * services.inventory.cols) / 2, this.grid.y + (this.grid.cell * services.inventory.rows) / 2, `+${sum} зол.`, '#ffd36b', 34);
    this.sel = null;
    this.message = `Продано рыб: ${sold.length} за ${sum} зол.`;
  }

  private leave(): void {
    if (this.drag) return;
    if (this.mode === 'stash') continueTrip(this);
    else if (this.mode === 'bag') this.scene.stop();
    // shop: выход — крестик окна Рыбной лавки
  }

  private toast(text: string, color: number): void {
    floatText(this, this.grid.x + (this.grid.cell * services.inventory.cols) / 2, this.grid.y - 4, text, css(color), 22, 30);
  }

  // ───────────────────────── перетаскивание ─────────────────────────

  private bounds(speciesId: string, rot: Rotation): { width: number; height: number } {
    return shapeBounds(rotateCells(services.inventory.shape(speciesId), rot));
  }

  private onDragStart(pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const tile = obj as FishTile;
    const meta = this.tiles.get(tile);
    if (!meta) return;
    const rot = meta.source === 'item' ? services.inventory.get(meta.uid!)!.rot : this.incomingRot;
    // уменьшенную плитку из лотка берём за центр, из сетки — там, где взяли
    const k = tile.scale;
    const dx = meta.source === 'incoming' ? 0 : (tile.x - pointer.downX) / k;
    const dy = meta.source === 'incoming' ? 0 : (tile.y - pointer.downY) / k;
    this.drag = { tile, source: meta.source, uid: meta.uid, speciesId: tile.species.id, startRot: rot, turns: 0, dx, dy };
    this.tweens.killTweensOf(tile);
    tile.setScale(1).setDepth(100).setAlpha(0.92);
    this.onDrag(pointer, obj);
  }

  private onDrag(pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const d = this.drag;
    if (!d || obj !== d.tile) return;
    d.tile.setPosition(pointer.x + d.dx, pointer.y + d.dy);
    this.drawPreview();
  }

  private onDragEnd(pointer: Phaser.Input.Pointer, obj: Phaser.GameObjects.GameObject): void {
    const d = this.drag;
    if (!d || obj !== d.tile) return;
    d.tile.setPosition(pointer.x + d.dx, pointer.y + d.dy);
    this.drag = null;
    this.preview.clear();
    // Отпустили над сеткой — пробуем положить (правила проверяет Inventory); мимо сетки — плитка вернётся на место.
    const p = this.snap(d);
    const inv = services.inventory;
    if (p) {
      if (d.source === 'item' && !inv.move(d.uid!, p)) this.toast('Сюда не помещается', THEME.fail);
      if (d.source === 'incoming' && this.incoming) {
        const it = inv.add(this.incoming, p);
        if (it) this.stored(it);
        else this.toast('Сюда не помещается', THEME.fail);
      }
    }
    if (d.source === 'incoming') this.incomingRot = this.dragRot(d);
    this.dirty = true; // вернуть плитку на место / нарисовать новое положение
  }

  private dragRot(d: DragState): Rotation {
    return ((d.startRot + d.turns) % 4) as Rotation;
  }

  private turnDragged(): void {
    const d = this.drag!;
    d.turns++;
    d.tile.setAngle(d.turns * 90);
    [d.dx, d.dy] = [-d.dy, d.dx]; // точка хвата поворачивается вместе с плиткой
    this.drawPreview();
  }

  /** Куда встанет перетаскиваемая рыба (левый верхний угол в клетках); null — плитка не над сеткой. */
  private snap(d: DragState): Placement | null {
    const rot = this.dragRot(d);
    const b = this.bounds(d.speciesId, rot);
    const c = this.grid.cell, inv = services.inventory;
    const x = Math.round((d.tile.x - (b.width * c) / 2 - this.grid.x) / c);
    const y = Math.round((d.tile.y - (b.height * c) / 2 - this.grid.y) / c);
    if (x + b.width <= 0 || y + b.height <= 0 || x >= inv.cols || y >= inv.rows) return null;
    return { x, y, rot };
  }

  private drawPreview(): void {
    const d = this.drag!;
    this.preview.clear();
    const p = this.snap(d);
    if (!p) return;
    const inv = services.inventory, c = this.grid.cell;
    const ok = inv.canPlace(d.speciesId, p, d.uid);
    for (const cell of inv.cellsAt(d.speciesId, p)) {
      if (cell.x < 0 || cell.y < 0 || cell.x >= inv.cols || cell.y >= inv.rows) continue;
      this.preview.fillStyle(ok ? 0x9dff9d : THEME.fail, 0.28).fillRoundedRect(this.grid.x + cell.x * c + 2, this.grid.y + cell.y * c + 2, c - 4, c - 4, 6);
    }
  }
}
