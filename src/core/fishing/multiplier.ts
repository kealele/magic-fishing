/**
 * Множитель цены улова (GAME_CONCEPT, п. 4.1 и решения п. 10):
 *   итог = 1 + Σ вкладов;
 *   вклад заклинания = его множитель × repeatFactor^(сколько раз оно уже применялось в этом вываживании).
 * repeatFactor — 0.5 по умолчанию; прокачка «меньше пенальти за повтор» его увеличивает.
 */
export interface MultiplierEntry {
  spellId: string;
  /** Номер применения этого заклинания в вываживании (0 — первое). */
  repeatIndex: number;
  gained: number;
}

export class MultiplierTracker {
  private readonly uses = new Map<string, number>();
  private readonly entries: MultiplierEntry[] = [];
  private sum = 0;

  constructor(private readonly repeatFactor = 0.5) {}

  /** Сколько даст заклинание, если применить его сейчас. */
  preview(spellId: string, baseMultiplier: number, repeatFactor = this.repeatFactor): number {
    return baseMultiplier * repeatFactor ** (this.uses.get(spellId) ?? 0);
  }

  /** repeatFactor можно переопределить для конкретного заклинания (персональная прокачка скилла). */
  add(spellId: string, baseMultiplier: number, repeatFactor = this.repeatFactor): MultiplierEntry {
    const repeatIndex = this.uses.get(spellId) ?? 0;
    const gained = baseMultiplier * repeatFactor ** repeatIndex;
    this.uses.set(spellId, repeatIndex + 1);
    this.sum += gained;
    const e = { spellId, repeatIndex, gained };
    this.entries.push(e);
    return e;
  }

  timesUsed(spellId: string): number {
    return this.uses.get(spellId) ?? 0;
  }

  get total(): number {
    return 1 + this.sum;
  }

  get history(): readonly MultiplierEntry[] {
    return this.entries;
  }
}
