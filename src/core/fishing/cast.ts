import { BALANCE } from '../content/balance';
import { RARITY_QUALITY_BOOST, type FishSpecies } from '../content/fish';
import type { SpeedScale } from '../content/sigils';
import { clamp, lerp, type Rng } from '../util/rng';

export type CastConfig = typeof BALANCE.cast;

/**
 * Скорость 0..1 по времени заброса и шкале фигуры: ≤ fastMs — 1, ≥ slowMs — 0,
 * между — 1 − t^speedCurvePower (t — опоздание 0..1): чуть медленнее максимума почти не наказывается.
 */
export function castSpeedFactor(elapsedMs: number, scale: SpeedScale, cfg: CastConfig = BALANCE.cast): number {
  const t = clamp((elapsedMs - scale.fastMs) / (scale.slowMs - scale.fastMs), 0, 1);
  return 1 - t ** cfg.speedCurvePower;
}

/** Множитель результата от скорости: 1 при максимальной скорости, 1 − speedMaxPenalty (0.7) при нулевой. Никогда не больше 1. */
export function castSpeedMultiplier(speedFactor: number, cfg: CastConfig = BALANCE.cast): number {
  return 1 - cfg.speedMaxPenalty * (1 - clamp(speedFactor, 0, 1));
}

export interface CastOutcome {
  /** Точность обводки показанного контура, 0..1 («процент до идеала», см. contourAccuracy). */
  accuracy: number;
  /** Время заброса, мс: от первого касания до отпускания удачного штриха. */
  elapsedMs: number;
  /** Сколько штрихов понадобилось. */
  attempts: number;
  /** Скорость 0..1 по шкале фигуры. */
  speedFactor: number;
  /** Во сколько раз скорость уменьшила результат: 1 − speedMaxPenalty..1 (0.7..1). */
  speedMultiplier: number;
  /** Итог заброса 0..1 = точность × множитель скорости. Никогда не выше точности. */
  result: number;
  /** Оценка заброса по результату. */
  grade: CastGradeId;
  /** Бонус 0..1 = доп. время вываживания / maxBonusTimeSec (castBonus). */
  bonus: number;
  /** Качество улова для rollFish (шанс редкой и крупной рыбы): = bonus, если у оценки не задано своё fishQuality. */
  fishQuality: number;
}

export function castOutcome(accuracy: number, elapsedMs: number, speed: SpeedScale, attempts = 1, cfg: CastConfig = BALANCE.cast): CastOutcome {
  const speedFactor = castSpeedFactor(elapsedMs, speed, cfg);
  const speedMultiplier = castSpeedMultiplier(speedFactor, cfg);
  const result = clamp(accuracy, 0, 1) * speedMultiplier;
  const grade = gradeOf(result, cfg);
  const bonus = castBonus(result, cfg);
  const fishQuality = 'fishQuality' in grade ? grade.fishQuality : bonus;
  return { accuracy, elapsedMs, attempts, speedFactor, speedMultiplier, result, grade: grade.id, bonus, fishQuality };
}

export type StrokeVerdict =
  | { ok: true; outcome: CastOutcome }
  /** reason: 'low' — точность ниже порога; 'other' — распознавателем уверенно опознана другая фигура заброса. */
  | { ok: false; reason: 'low' | 'other'; accuracy: number };

/**
 * Попытка заброса (GAME_CONCEPT п. 5; правила и числа — docs/cast.md):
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

export type CastGradeId = CastConfig['grades'][number]['id'];

export interface CastGrade {
  id: CastGradeId;
  label: string;
  color: number;
}

const GRADE_VIEW: Record<CastGradeId, { label: string; color: number }> = {
  perfect: { label: 'Отличный заброс!', color: 0xffe066 },
  great: { label: 'Хороший заброс', color: 0x9dff9d },
  good: { label: 'Обычный заброс', color: 0xbfe3ff },
  weak: { label: 'Слабый заброс', color: 0xc0c0c0 },
};

function gradeIndex(result: number, cfg: CastConfig): number {
  const i = cfg.grades.findIndex((g) => result >= g.minResult);
  return i < 0 ? cfg.grades.length - 1 : i;
}

function gradeOf(result: number, cfg: CastConfig = BALANCE.cast): CastConfig['grades'][number] {
  return cfg.grades[gradeIndex(result, cfg)]!;
}

/**
 * Бонус заброса 0..1 по результату: доп. время вываживания / maxBonusTimeSec.
 * Время внутри оценки — линейно от bonusTimeSec[0] (нижняя граница) до bonusTimeSec[1] (порог следующей оценки).
 */
export function castBonus(result: number, cfg: CastConfig = BALANCE.cast): number {
  const i = gradeIndex(result, cfg);
  const g = cfg.grades[i]!;
  const upper = i === 0 ? 1 : cfg.grades[i - 1]!.minResult;
  const t = upper > g.minResult ? clamp((result - g.minResult) / (upper - g.minResult), 0, 1) : 0;
  return lerp(g.bonusTimeSec[0], g.bonusTimeSec[1], t) / cfg.maxBonusTimeSec;
}

/** Оценка заброса по результату 0..1 (пороги и множители бонуса — BALANCE.cast.grades). */
export function castGrade(result: number, cfg: CastConfig = BALANCE.cast): CastGrade {
  const g = gradeOf(result, cfg);
  return { id: g.id, ...GRADE_VIEW[g.id] };
}

/** Доп. время вываживания от бонуса заброса (CastOutcome.bonus), секунды. */
export const castBonusTimeSec = (bonus: number): number => clamp(bonus, 0, 1) * BALANCE.cast.maxBonusTimeSec;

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
 * Какая рыба клюнула (клюёт всегда): качество улова (CastOutcome.fishQuality, обычно 0..1, у «Отличного» 1.5)
 * повышает шанс редкой рыбы и смещает размер к крупному: средний размер = (1 + 2q) / (2 + 2q) диапазона вида.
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
