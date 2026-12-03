/**
 * Инвентарь-сетка в духе DREDGE (GAME_CONCEPT п. 7, docs/inventory.md):
 * у каждого вида рыбы своя фигура из клеток, фигуру можно поворачивать на 90°,
 * рыбы не пересекаются и не выходят за сетку. Чистая логика, без Phaser/DOM.
 */

export interface Cell {
  x: number;
  y: number;
}

/** Поворот по часовой стрелке: 0, 90, 180, 270°. */
export type Rotation = 0 | 1 | 2 | 3;

/** Пойманная рыба: всё, что нужно сетке и лавке. Цена фиксируется в момент улова. */
export interface CaughtFish {
  speciesId: string;
  /** Размер, см. */
  size: number;
  /** Цена продажи в голде (база × размер × множитель вываживания). */
  price: number;
}

export interface Placement {
  x: number;
  y: number;
  rot: Rotation;
}

export interface InventoryItem extends CaughtFish, Placement {
  /** Уникальный номер в этой сетке. */
  uid: number;
}

export interface InventoryState {
  cols: number;
  rows: number;
  items: InventoryItem[];
}

/** Строки вида '##.' → клетки фигуры ('#' — занято). */
export function parseShape(rows: readonly string[]): Cell[] {
  const cells: Cell[] = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') cells.push({ x, y }); }));
  if (cells.length === 0) throw new Error('Пустая фигура');
  return cells;
}

/** Поворот фигуры на rot × 90° по часовой, затем сдвиг к (0,0). */
export function rotateCells(cells: readonly Cell[], rot: Rotation): Cell[] {
  let out = cells.map((c) => ({ ...c }));
  for (let i = 0; i < rot; i++) {
    const h = Math.max(...out.map((c) => c.y)) + 1;
    out = out.map((c) => ({ x: h - 1 - c.y, y: c.x }));
  }
  const mx = Math.min(...out.map((c) => c.x)), my = Math.min(...out.map((c) => c.y));
  return out.map((c) => ({ x: c.x - mx, y: c.y - my }));
}

export function shapeBounds(cells: readonly Cell[]): { width: number; height: number } {
  return { width: Math.max(...cells.map((c) => c.x)) + 1, height: Math.max(...cells.map((c) => c.y)) + 1 };
}

/** Повороты, дающие разные фигуры (у прямоугольника 180° = 0°). */
export function distinctRotations(cells: readonly Cell[]): Rotation[] {
  const seen = new Set<string>();
  const out: Rotation[] = [];
  for (const r of [0, 1, 2, 3] as Rotation[]) {
    const key = rotateCells(cells, r).map((c) => `${c.x},${c.y}`).sort().join(';');
    if (!seen.has(key)) { seen.add(key); out.push(r); }
  }
  return out;
}

/** Где взять фигуру вида (без вида — undefined: такую рыбу в сетку не положить). */
export type ShapeLookup = (speciesId: string) => readonly string[] | undefined;

export class Inventory {
  private list: InventoryItem[] = [];
  private nextUid = 1;
  private readonly listeners = new Set<() => void>();
  private readonly shapeCache = new Map<string, Cell[]>();

  constructor(readonly cols: number, readonly rows: number, private readonly shapes: ShapeLookup) {}

  get items(): readonly InventoryItem[] { return this.list; }
  get usedCells(): number { return this.list.reduce((s, it) => s + this.shape(it.speciesId).length, 0); }
  get totalCells(): number { return this.cols * this.rows; }
  /** Сколько стоит весь улов в сетке. */
  get totalValue(): number { return this.list.reduce((s, it) => s + it.price, 0); }

  /** Подписка на любое изменение (для сохранения и перерисовки). */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Клетки фигуры вида без поворота. */
  shape(speciesId: string): Cell[] {
    let c = this.shapeCache.get(speciesId);
    if (!c) {
      const rows = this.shapes(speciesId);
      if (!rows) throw new Error(`Нет фигуры для вида ${speciesId}`);
      c = parseShape(rows);
      this.shapeCache.set(speciesId, c);
    }
    return c;
  }

  /** Клетки сетки, которые займёт вид при таком размещении. */
  cellsAt(speciesId: string, p: Placement): Cell[] {
    return rotateCells(this.shape(speciesId), p.rot).map((c) => ({ x: c.x + p.x, y: c.y + p.y }));
  }

  get(uid: number): InventoryItem | undefined {
    return this.list.find((it) => it.uid === uid);
  }

  itemAt(x: number, y: number): InventoryItem | undefined {
    return this.list.find((it) => this.cellsAt(it.speciesId, it).some((c) => c.x === x && c.y === y));
  }

  /** Можно ли положить вид сюда; ignoreUid — рыба, которую сейчас перекладывают (её клетки считаются свободными). */
  canPlace(speciesId: string, p: Placement, ignoreUid?: number): boolean {
    const occupied = this.occupancy(ignoreUid);
    return this.cellsAt(speciesId, p).every((c) => c.x >= 0 && c.y >= 0 && c.x < this.cols && c.y < this.rows && !occupied.has(key(c)));
  }

  /**
   * Первое свободное место: сначала без поворота (строки сверху вниз, клетки слева направо),
   * потом с поворотом. null — места нет.
   */
  findSpot(speciesId: string, ignoreUid?: number): Placement | null {
    for (const rot of distinctRotations(this.shape(speciesId))) {
      for (let y = 0; y < this.rows; y++) {
        for (let x = 0; x < this.cols; x++) {
          const p = { x, y, rot };
          if (this.canPlace(speciesId, p, ignoreUid)) return p;
        }
      }
    }
    return null;
  }

  /** Положить рыбу: в указанное место или в первое свободное. null — не помещается. */
  add(fish: CaughtFish, at?: Placement): InventoryItem | null {
    const p = at ?? this.findSpot(fish.speciesId);
    if (!p || !this.canPlace(fish.speciesId, p)) return null;
    const item: InventoryItem = { speciesId: fish.speciesId, size: fish.size, price: fish.price, x: p.x, y: p.y, rot: p.rot, uid: this.nextUid++ };
    this.list.push(item);
    this.emit();
    return item;
  }

  /** Переложить рыбу (в т. ч. с поворотом). false — туда нельзя, рыба осталась на месте. */
  move(uid: number, p: Placement): boolean {
    const it = this.get(uid);
    if (!it || !this.canPlace(it.speciesId, p, uid)) return false;
    it.x = p.x; it.y = p.y; it.rot = p.rot;
    this.emit();
    return true;
  }

  /**
   * Повернуть рыбу на 90° по часовой на месте; если не влезает — ищем ближайшее место с новым поворотом.
   * false — повёрнутая фигура не помещается нигде.
   */
  rotate(uid: number): boolean {
    const it = this.get(uid);
    if (!it) return false;
    const rot = ((it.rot + 1) % 4) as Rotation;
    let best: Placement | null = null;
    let bestD = Infinity;
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const p = { x, y, rot };
        const d = Math.abs(x - it.x) + Math.abs(y - it.y);
        if (d < bestD && this.canPlace(it.speciesId, p, uid)) { best = p; bestD = d; }
      }
    }
    return best ? this.move(uid, best) : false;
  }

  remove(uid: number): InventoryItem | null {
    const i = this.list.findIndex((it) => it.uid === uid);
    if (i < 0) return null;
    const [it] = this.list.splice(i, 1);
    this.emit();
    return it ?? null;
  }

  /** Убрать всё (продажа всего улова). Возвращает убранное. */
  clear(): InventoryItem[] {
    const all = this.list;
    this.list = [];
    if (all.length) this.emit();
    return all;
  }

  toJSON(): InventoryState {
    return { cols: this.cols, rows: this.rows, items: this.list.map((it) => ({ ...it })) };
  }

  /**
   * Восстановить из сохранения в сетку текущего размера. Рыбы неизвестных видов, вылезающие за сетку
   * или пересекающиеся с уже положенными пропускаются, а если не встают на своё место — кладутся в свободное.
   * Возвращает рыб, которые не поместились совсем.
   */
  load(state: Partial<InventoryState> | null | undefined): CaughtFish[] {
    this.list = [];
    const lost: CaughtFish[] = [];
    for (const raw of state?.items ?? []) {
      if (!raw || typeof raw.speciesId !== 'string' || !this.shapes(raw.speciesId)) continue;
      const fish: CaughtFish = { speciesId: raw.speciesId, size: Number(raw.size) || 0, price: Number(raw.price) || 0 };
      const rot = ([0, 1, 2, 3] as const).includes(raw.rot) ? raw.rot : 0;
      const at = { x: Math.trunc(Number(raw.x)), y: Math.trunc(Number(raw.y)), rot };
      const placed = (Number.isFinite(at.x) && Number.isFinite(at.y) && this.canPlace(fish.speciesId, at) && this.addSilent(fish, at)) || this.addSilent(fish);
      if (!placed) lost.push(fish);
    }
    this.emit();
    return lost;
  }

  private addSilent(fish: CaughtFish, at?: Placement): boolean {
    const p = at ?? this.findSpot(fish.speciesId);
    if (!p) return false;
    this.list.push({ ...fish, ...p, uid: this.nextUid++ });
    return true;
  }

  private occupancy(ignoreUid?: number): Set<string> {
    const s = new Set<string>();
    for (const it of this.list) if (it.uid !== ignoreUid) for (const c of this.cellsAt(it.speciesId, it)) s.add(key(c));
    return s;
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}

const key = (c: Cell): string => `${c.x},${c.y}`;
