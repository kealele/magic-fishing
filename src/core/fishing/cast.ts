import { BALANCE } from '../content/balance';
import { RARITY_QUALITY_BOOST, type FishSpecies } from '../content/fish';
import type { SpeedScale } from '../content/sigils';
import { clamp, lerp, type Rng } from '../util/rng';

export type CastConfig = typeof BALANCE.cast;

/** Точность 0..1: доля пути от порога засчитывания (70%) до «идеала» (95%). */
export function castAccuracyFactor(accuracy: number, cfg: CastConfig = BALANCE.cast): number {
  return clamp((accuracy - cfg.minAccuracy) / (cfg.perfectAccuracy - cfg.minAccuracy), 0, 1);
}

/** Скорость 0..1 по времени заброса и шкале фигуры: ≤ fastMs — 1, ≥ slowMs — 0, между — линейно. */
export function castSpeedFactor(elapsedMs: number, scale: SpeedScale): number {
  return clamp(1 - (elapsedMs - scale.fastMs) / (scale.slowMs - scale.fastMs), 0, 1);
}

export interface CastOutcome {
  /** Точность обводки показанного контура, 0..1 («процент до идеала», см. contourAccuracy). */
  accuracy: number;
  /** Время заброса, мс: от первого касания до отпускания удачного штриха. */
  elapsedMs: number;
  /** Сколько штрихов понадобилось. */
  attempts: number;
  accuracyFactor: number;
  speedFactor: number;
  /** Итог заброса 0..1: точность и скорость с весами 65/35. Влияет на время вываживания и на рыбу. */
  result: number;
}

export function castOutcome(accuracy: number, elapsedMs: number, speed: SpeedScale, attempts = 1, cfg: CastConfig = BALANCE.cast): CastOutcome {
  const accuracyFactor = castAccuracyFactor(accuracy, cfg);
  const speedFactor = castSpeedFactor(elapsedMs, speed);
  const result = cfg.accuracyWeight * accuracyFactor + (1 - cfg.accuracyWeight) * speedFactor;
  return { accuracy, elapsedMs, attempts, accuracyFactor, speedFactor, result };
}

export type StrokeVerdict =
  | { ok: true; outcome: CastOutcome }
  /** reason: 'low' — точность ниже порога; 'other' — распознавателем уверенно опознана другая фигура заброса. */
  | { ok: false; reason: 'low' | 'other'; accuracy: number };

/**
 * Попытка заброса (GAME_CONCEPT, п. 5 и решения 2026-12-02):
 *  - таймер стартует с первого касания, а не с появления фигуры; дальше не останавливается,
 *    в том числе между неудачными штрихами;
 *  - штрих засчитывается, если точность обводки показанного контура ≥ minAccuracy
 *    (положение и размер важны, направление — нет; распознаватель здесь не решает).
 * Время — в одной шкале (мс), источник времени передаётся снаружи.
 */
export class CastAttempt {
  private startedAtMs: number | null = null;
  private strokes = 0;
  private done: CastOutcome | null = null;

  /** speed — шкала скорости показанной фигуры. */
  constructor(private readonly speed: SpeedScale, private readonly cfg: CastConfig = BALANCE.cast) {}

  get started(): boolean { return this.startedAtMs !== null; }
  get finished(): CastOutcome | null { return this.done; }
  get attempts(): number { return this.strokes; }

  /** Игрок коснулся зоны рисования. Повторные вызовы таймер не сбрасывают. */
  beginStroke(nowMs: number): void {
    if (this.startedAtMs === null) this.startedAtMs = nowMs;
  }

  elapsedMs(nowMs: number): number {
    if (this.done) return this.done.elapsedMs;
    return this.startedAtMs === null ? 0 : Math.max(0, nowMs - this.startedAtMs);
  }

  /**
   * Штрих завершён. accuracy — точность обводки контура (0..1),
   * otherMatch — штрих распознан как другая фигура заброса (только для подсказки игроку).
   */
  submit(accuracy: number, endMs: number, otherMatch = false): StrokeVerdict {
    if (this.done) return { ok: true, outcome: this.done };
    this.beginStroke(endMs);
    this.strokes++;
    if (accuracy >= this.cfg.minAccuracy) {
      this.done = castOutcome(accuracy, this.elapsedMs(endMs), this.speed, this.strokes, this.cfg);
      return { ok: true, outcome: this.done };
    }
    return { ok: false, reason: otherMatch ? 'other' : 'low', accuracy };
  }
}

export interface CastGrade {
  label: string;
  color: number;
}

export function castGrade(result: number): CastGrade {
  if (result >= 0.9) return { label: 'Идеальный заброс!', color: 0xffe066 };
  if (result >= 0.6) return { label: 'Отличный заброс', color: 0x9dff9d };
  if (result >= 0.3) return { label: 'Хороший заброс', color: 0xbfe3ff };
  return { label: 'Слабый заброс', color: 0xc0c0c0 };
}

/** Бонус ко времени вываживания от результата заброса, секунды. */
export const castBonusTimeSec = (result: number): number => clamp(result, 0, 1) * BALANCE.cast.maxBonusTimeSec;

export interface HookedFish {
  species: FishSpecies;
  /** Размер, см. */
  size: number;
  /** 0..1 — где размер в диапазоне вида. */
  sizeT: number;
  /** Цена без множителя (с учётом размера). */
  basePrice: number;
}

/**
 * Какая рыба клюнула (клюёт всегда): результат заброса 0..1 повышает шанс редкой рыбы и смещает размер к крупному.
 */
export function rollFish(pool: readonly FishSpecies[], quality: number, rng: Rng): HookedFish {
  const weights = pool.map((f) => f.weight * (1 + RARITY_QUALITY_BOOST[f.rarity] * quality));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  let species = pool[pool.length - 1]!;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]!;
    if (r < 0) { species = pool[i]!; break; }
  }
  const sizeT = rng() ** (1 / (1 + BALANCE.catch.sizeQualityBias * quality));
  const size = Math.round(lerp(species.minSize, species.maxSize, sizeT));
  const basePrice = Math.round(species.basePrice * lerp(BALANCE.catch.minSizePriceFactor, BALANCE.catch.maxSizePriceFactor, sizeT));
  return { species, size, sizeT, basePrice };
}
