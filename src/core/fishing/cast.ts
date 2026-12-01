import { BALANCE } from '../content/balance';
import { RARITY_QUALITY_BOOST, type FishSpecies } from '../content/fish';
import { clamp, lerp, type Rng } from '../util/rng';

/** Качество заброса 0..1 по времени повторения фигуры: чем быстрее, тем лучше (GAME_CONCEPT, п. 5). */
export function castQuality(elapsedMs: number, perfectMs: number = BALANCE.cast.perfectMs, slowMs: number = BALANCE.cast.slowMs): number {
  if (elapsedMs <= perfectMs) return 1;
  return clamp(1 - (elapsedMs - perfectMs) / (slowMs - perfectMs), 0, 1);
}

export interface CastGrade {
  label: string;
  color: number;
}

export function castGrade(q: number): CastGrade {
  if (q >= 0.9) return { label: 'Идеальный заброс!', color: 0xffe066 };
  if (q >= 0.6) return { label: 'Отличный заброс', color: 0x9dff9d };
  if (q >= 0.3) return { label: 'Хороший заброс', color: 0xbfe3ff };
  return { label: 'Слабый заброс', color: 0xc0c0c0 };
}

/** Бонус ко времени вываживания от качества заброса, секунды. */
export const castBonusTimeSec = (q: number): number => q * BALANCE.cast.maxBonusTimeSec;

export interface HookedFish {
  species: FishSpecies;
  /** Размер, см. */
  size: number;
  /** 0..1 — где размер в диапазоне вида. */
  sizeT: number;
  /** Цена без множителя (с учётом размера). */
  basePrice: number;
}

/** Какая рыба клюнула: качество заброса повышает шанс редкой рыбы и смещает размер к крупному. */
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
