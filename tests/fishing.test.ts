import { describe, expect, it } from 'vitest';
import { LAKE_FISH } from '../src/core/content/fish';
import { SPELLS } from '../src/core/content/spells';
import { castBonusTimeSec, castQuality, rollFish, type HookedFish } from '../src/core/fishing/cast';
import { Fight } from '../src/core/fishing/fight';
import { MultiplierTracker } from '../src/core/fishing/multiplier';
import { mulberry32 } from '../src/core/util/rng';

const spell = (id: string) => SPELLS.find((s) => s.id === id)!;
const fish = (hp = 60): HookedFish => ({ species: { ...LAKE_FISH[0]!, hp }, size: 20, sizeT: 0.5, basePrice: 100 });

describe('Множитель', () => {
  it('сумма вкладов + 1, каждый повтор делит вклад вдвое', () => {
    const m = new MultiplierTracker(0.5);
    expect(m.total).toBe(1);
    m.add('fire', 1);
    m.add('fire', 1);
    m.add('fire', 1);
    expect(m.history.map((e) => e.gained)).toEqual([1, 0.5, 0.25]);
    m.add('ice', 2);
    expect(m.total).toBeCloseTo(1 + 1 + 0.5 + 0.25 + 2);
  });

  it('разнообразие выгоднее повторов, но повторы тоже что-то дают', () => {
    const varied = new MultiplierTracker();
    const same = new MultiplierTracker();
    for (const s of SPELLS) varied.add(s.id, s.multiplier);
    for (let i = 0; i < SPELLS.length; i++) same.add('star', spell('star').multiplier);
    expect(varied.total).toBeGreaterThan(same.total);
    expect(same.total).toBeGreaterThan(1);
  });
});

describe('Вываживание', () => {
  it('HP = 0 → оглушена, можно добирать множитель, по таймеру — поймана', () => {
    const f = new Fight(fish(50), { timeLimitSec: 10 });
    f.cast(spell('fire'));
    expect(f.phase).toBe('fighting');
    const r = f.cast(spell('lightning'))!;
    expect(r.stunnedNow).toBe(true);
    expect(f.phase).toBe('stunned');
    f.cast(spell('star'));
    expect(f.multiplier).toBeCloseTo(1 + 0.5 + 0.5 + 1.5);
    f.update(10_000);
    expect(f.phase).toBe('caught');
    expect(f.finalPrice).toBe(Math.round(100 * 3.5));
  });

  it('таймер кончился при HP > 0 → сорвалась', () => {
    const f = new Fight(fish(500), { timeLimitSec: 5 });
    f.cast(spell('fire'));
    f.update(5_000);
    expect(f.phase).toBe('escaped');
    expect(f.cast(spell('fire'))).toBeNull();
  });

  it('«Вытащить» работает только в оглушении', () => {
    const f = new Fight(fish(10), { timeLimitSec: 5 });
    expect(f.reelIn()).toBe(false);
    f.cast(spell('fire'));
    expect(f.reelIn()).toBe(true);
    expect(f.phase).toBe('caught');
  });

  it('события фаз приходят подписчикам', () => {
    const f = new Fight(fish(10), { timeLimitSec: 5 });
    const phases: string[] = [];
    f.on((e) => { if (e.type === 'phase') phases.push(e.phase); });
    f.cast(spell('fire'));
    f.update(6000);
    expect(phases).toEqual(['stunned', 'caught']);
  });
});

describe('Заброс', () => {
  it('качество: быстро — 1, медленно — 0, монотонно', () => {
    expect(castQuality(500)).toBe(1);
    expect(castQuality(10_000)).toBe(0);
    expect(castQuality(2000)).toBeGreaterThan(castQuality(3000));
    expect(castBonusTimeSec(1)).toBeGreaterThan(castBonusTimeSec(0));
  });

  it('хороший заброс чаще даёт редкую и крупную рыбу', () => {
    const sample = (q: number) => {
      const rng = mulberry32(1);
      let rare = 0, size = 0;
      for (let i = 0; i < 4000; i++) {
        const f = rollFish(LAKE_FISH, q, rng);
        if (f.species.rarity === 'rare' || f.species.rarity === 'legendary') rare++;
        size += f.sizeT;
      }
      return { rare, size };
    };
    const bad = sample(0), good = sample(1);
    expect(good.rare).toBeGreaterThan(bad.rare * 1.5);
    expect(good.size).toBeGreaterThan(bad.size);
  });
});
