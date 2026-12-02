import { BALANCE } from '../content/balance';
import type { SpellDef } from '../content/spells';
import type { HookedFish } from './cast';
import { MultiplierTracker, type MultiplierEntry } from './multiplier';

/**
 * Вываживание — чистая модель без движка (GAME_CONCEPT, п. 4 и решения п. 10; спецификация — docs/fight.md):
 *  - fighting: рыба сопротивляется; заклинания снимают HP и добавляют множитель;
 *  - stunned: HP = 0, рыба уже не сорвётся; можно добирать множитель до конца таймера или вытащить;
 *  - caught: рыба поймана (таймер кончился в stunned или игрок вытащил);
 *  - escaped: таймер кончился, а HP > 0 — сорвалась.
 * Время во время рисования идёт как обычно.
 */
export type FightPhase = 'fighting' | 'stunned' | 'caught' | 'escaped';

export interface FightOptions {
  timeLimitSec: number;
  repeatFactor?: number;
}

export interface SpellCastResult {
  spell: SpellDef;
  damage: number;
  entry: MultiplierEntry;
  /** Этим заклинанием рыба оглушена. */
  stunnedNow: boolean;
}

export type FightEvent =
  | { type: 'spell'; result: SpellCastResult }
  | { type: 'phase'; phase: FightPhase };

export class Fight {
  readonly fish: HookedFish;
  readonly maxHp: number;
  readonly timeLimitMs: number;
  private hpLeft: number;
  private remainingMs: number;
  private currentPhase: FightPhase = 'fighting';
  private readonly mult: MultiplierTracker;
  private readonly listeners = new Set<(e: FightEvent) => void>();

  constructor(fish: HookedFish, opts: FightOptions) {
    this.fish = fish;
    this.maxHp = fish.species.hp;
    this.hpLeft = this.maxHp;
    this.timeLimitMs = opts.timeLimitSec * 1000;
    this.remainingMs = this.timeLimitMs;
    this.mult = new MultiplierTracker(opts.repeatFactor ?? BALANCE.fight.repeatFactor);
  }

  on(fn: (e: FightEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get phase(): FightPhase { return this.currentPhase; }
  get hp(): number { return this.hpLeft; }
  get timeLeftMs(): number { return this.remainingMs; }
  get multiplier(): number { return this.mult.total; }
  get multiplierHistory(): readonly MultiplierEntry[] { return this.mult.history; }
  get isActive(): boolean { return this.currentPhase === 'fighting' || this.currentPhase === 'stunned'; }
  get finalPrice(): number { return Math.round(this.fish.basePrice * this.mult.total); }

  timesUsed(spellId: string): number { return this.mult.timesUsed(spellId); }
  previewMultiplier(spell: SpellDef): number { return this.mult.preview(spell.id, spell.multiplier); }

  update(dtMs: number): void {
    if (!this.isActive) return;
    this.remainingMs = Math.max(0, this.remainingMs - dtMs);
    if (this.remainingMs === 0) this.setPhase(this.currentPhase === 'stunned' ? 'caught' : 'escaped');
  }

  cast(spell: SpellDef): SpellCastResult | null {
    if (!this.isActive) return null;
    const damage = Math.min(this.hpLeft, spell.damage);
    this.hpLeft -= damage;
    const entry = this.mult.add(spell.id, spell.multiplier);
    const stunnedNow = this.currentPhase === 'fighting' && this.hpLeft <= 0;
    const result = { spell, damage, entry, stunnedNow };
    this.emit({ type: 'spell', result });
    if (stunnedNow) this.setPhase('stunned');
    return result;
  }

  /** Добавить время (заготовка под эффекты вроде «заморозки» и прокачку; сейчас — отладка). */
  addTime(sec: number): void {
    if (!this.isActive) return;
    this.remainingMs += sec * 1000;
  }

  /** Вытащить оглушённую рыбу досрочно. */
  reelIn(): boolean {
    if (this.currentPhase !== 'stunned') return false;
    this.setPhase('caught');
    return true;
  }

  private setPhase(p: FightPhase): void {
    if (p === this.currentPhase) return;
    this.currentPhase = p;
    this.emit({ type: 'phase', phase: p });
  }

  private emit(e: FightEvent): void {
    for (const l of this.listeners) l(e);
  }
}
