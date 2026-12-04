import type { LocationDef } from '../content/locations';

/**
 * Прогресс по локациям (docs/locations.md, решения автора 2026-12-04):
 * - открытие разовое: заплатил — локация открыта навсегда;
 * - сначала уровень, потом покупка: пока уровень мал, купить нельзя;
 * - пойманные виды: секретная рыба видна на Пристани только после первой поимки.
 * Голду не трогает — списание делает вызывающий (Services.buyLocation).
 */
export interface LocationProgressState {
  /** Купленные локации (бесплатные сюда не пишутся). */
  unlocked: string[];
  /** Виды, пойманные хотя бы раз (вытащены — неважно, забраны или отпущены). */
  caught: string[];
}

/**
 * Состояние локации для игрока:
 * - open — можно рыбачить;
 * - buyable — уровень есть, голды хватает: можно открыть;
 * - no-gold — уровень есть, голды не хватает;
 * - no-level — уровень мал (купить нельзя, даже если голды хватает).
 */
export type LocationStatus = 'open' | 'buyable' | 'no-gold' | 'no-level';

export class LocationProgress {
  private readonly unlocked = new Set<string>();
  private readonly caught = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor(state?: Partial<LocationProgressState> | null) {
    this.load(state);
  }

  load(state?: Partial<LocationProgressState> | null): void {
    this.unlocked.clear();
    this.caught.clear();
    for (const id of Array.isArray(state?.unlocked) ? state.unlocked : []) if (typeof id === 'string') this.unlocked.add(id);
    for (const id of Array.isArray(state?.caught) ? state.caught : []) if (typeof id === 'string') this.caught.add(id);
  }

  toJSON(): LocationProgressState {
    return { unlocked: [...this.unlocked], caught: [...this.caught] };
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  status(loc: LocationDef, level: number, gold: number): LocationStatus {
    if (level < loc.minLevel) return 'no-level';
    if (loc.price <= 0 || this.unlocked.has(loc.id)) return 'open';
    return gold >= loc.price ? 'buyable' : 'no-gold';
  }

  /** Открыть локацию, если её можно купить. Возвращает, сколько голды списать (0 — не открыта). */
  unlock(loc: LocationDef, level: number, gold: number): number {
    if (this.status(loc, level, gold) !== 'buyable') return 0;
    this.unlocked.add(loc.id);
    this.emit();
    return loc.price;
  }

  isCaught(speciesId: string): boolean {
    return this.caught.has(speciesId);
  }

  /** Вид пойман. true — впервые. */
  markCaught(speciesId: string): boolean {
    if (this.caught.has(speciesId)) return false;
    this.caught.add(speciesId);
    this.emit();
    return true;
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
