/**
 * Вылазка (docs/hub.md, решения автора 2026-12-03): выход из хаба на рыбалку с лимитом по времени.
 * - Таймер идёт всё время вылазки: заброс, вываживание, экран улова, сумка.
 * - Время вышло — текущую рыбу можно доловить (и разобрать улов), новый заброс уже не начать.
 * - Можно вернуться раньше без штрафа (только до начала заброса).
 * Время передаётся снаружи (`advance`), а не берётся из часов: игра на паузе (скрытая вкладка) — таймер стоит.
 */
export type TripEndReason = 'timeout' | 'manual';

export interface TripStats {
  /** Удачных забросов (рыба клюнула). */
  casts: number;
  /** Поймано (рыба оглушена и вытащена). */
  caught: number;
  /** Сорвалось. */
  escaped: number;
  /** Положено в сумку. */
  kept: number;
  /** Цена положенного в сумку, зол. */
  keptValue: number;
}

export class Trip {
  readonly stats: TripStats = { casts: 0, caught: 0, escaped: 0, kept: 0, keptValue: 0 };
  private elapsed = 0;
  private reason: TripEndReason | null = null;

  constructor(readonly locationId: string, readonly durationMs: number) {}

  /** Прошло времени, мс (не больше длительности). */
  get elapsedMs(): number { return this.elapsed; }
  get remainingMs(): number { return this.durationMs - this.elapsed; }
  /** Время вылазки вышло: новый заброс начинать нельзя. */
  get timeUp(): boolean { return this.elapsed >= this.durationMs; }
  /** Вылазка завершена (показаны итоги). */
  get ended(): boolean { return this.reason !== null; }
  get endReason(): TripEndReason | null { return this.reason; }

  advance(ms: number): void {
    if (this.ended || !(ms > 0)) return;
    this.elapsed = Math.min(this.durationMs, this.elapsed + ms);
  }

  recordCast(): void { if (!this.ended) this.stats.casts++; }

  recordFight(caught: boolean): void {
    if (this.ended) return;
    if (caught) this.stats.caught++; else this.stats.escaped++;
  }

  recordKept(price: number): void {
    if (this.ended) return;
    this.stats.kept++;
    this.stats.keptValue += price;
  }

  /** Завершить вылазку. Повторный вызов ничего не меняет (первая причина остаётся). */
  end(reason: TripEndReason): void {
    if (!this.ended) this.reason = reason;
  }
}
