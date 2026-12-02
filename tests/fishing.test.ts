import { describe, expect, it } from 'vitest';
import { LAKE_FISH } from '../src/core/content/fish';
import { SPELLS } from '../src/core/content/spells';
import { CastAttempt, castAccuracyFactor, castBonusTimeSec, castOutcome, castSpeedFactor, rollFish, type HookedFish } from '../src/core/fishing/cast';
import { Fight } from '../src/core/fishing/fight';
import { MultiplierTracker } from '../src/core/fishing/multiplier';
import { mulberry32 } from '../src/core/util/rng';
import { BALANCE } from '../src/core/content/balance';
import { CAST_SIGILS } from '../src/core/content/sigils';
import { contourAccuracy, fitPath } from '../src/core/gesture/contour';
import { resample } from '../src/core/gesture/geometry';
import type { Point } from '../src/core/gesture/types';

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
  it('точность: 70% → 0, 95% и выше → 1, между — линейно', () => {
    expect(castAccuracyFactor(0.69)).toBe(0);
    expect(castAccuracyFactor(0.7)).toBe(0);
    expect(castAccuracyFactor(0.825)).toBeCloseTo(0.5);
    expect(castAccuracyFactor(0.95)).toBe(1);
    expect(castAccuracyFactor(0.99)).toBe(1);
  });

  it('скорость: ≤ fastMs → 1, ≥ slowMs → 0, между — линейно', () => {
    const scale = { fastMs: 300, slowMs: 2100 };
    expect(castSpeedFactor(200, scale)).toBe(1);
    expect(castSpeedFactor(300, scale)).toBe(1);
    expect(castSpeedFactor(1200, scale)).toBeCloseTo(0.5);
    expect(castSpeedFactor(2100, scale)).toBe(0);
    expect(castSpeedFactor(20_000, scale)).toBe(0);
  });

  it('у каждой фигуры заброса своя шкала: одно и то же время — разная скорость', () => {
    const speed = (id: string) => CAST_SIGILS.find((s) => s.id === id)!.speed;
    expect(speed('cast_check')).toEqual({ fastMs: 300, slowMs: 2100 });
    expect(speed('cast_z')).toEqual({ fastMs: 550, slowMs: 3900 });
    expect(speed('cast_circle')).toEqual({ fastMs: 550, slowMs: 3900 });
    // 0.55 с: для Зигзага и Круга — максимум, для Галочки уже нет
    expect(castSpeedFactor(550, speed('cast_z'))).toBe(1);
    expect(castSpeedFactor(550, speed('cast_check'))).toBeLessThan(1);
    for (const s of CAST_SIGILS) expect(s.speed.slowMs).toBeGreaterThan(s.speed.fastMs);
  });

  it('результат: точность 65% + скорость 35%; бонус времени 0…8 с', () => {
    const scale = { fastMs: 300, slowMs: 2100 };
    expect(castOutcome(0.95, 300, scale).result).toBe(1);
    expect(castOutcome(0.7, 2100, scale).result).toBe(0);
    expect(castOutcome(0.95, 2100, scale).result).toBeCloseTo(0.65);
    expect(castOutcome(0.7, 300, scale).result).toBeCloseTo(0.35);
    expect(castBonusTimeSec(1)).toBe(8);
    expect(castBonusTimeSec(0)).toBe(0);
    expect(castBonusTimeSec(0.5)).toBe(4);
  });

  it('таймер стартует с первого касания и не останавливается между попытками', () => {
    const a = new CastAttempt({ fastMs: 300, slowMs: 2100 });
    expect(a.elapsedMs(5_000)).toBe(0); // фигура показана, игрок думает — время не идёт
    a.beginStroke(10_000);
    expect(a.started).toBe(true);
    expect(a.elapsedMs(10_500)).toBe(500);
    const miss = a.submit(0.6, 11_000);
    expect(miss).toMatchObject({ ok: false, reason: 'low' });
    a.beginStroke(12_000); // второй штрих таймер не сбрасывает
    const hit = a.submit(0.9, 12_500);
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    expect(hit.outcome.elapsedMs).toBe(2_500);
    expect(hit.outcome.attempts).toBe(2);
    expect(a.elapsedMs(99_999)).toBe(2_500); // после засчитанного заброса время замирает
  });

  it('штрих не засчитывается ниже 70%', () => {
    const a = new CastAttempt({ fastMs: 300, slowMs: 2100 });
    a.beginStroke(0);
    expect(a.submit(0.69, 100)).toMatchObject({ ok: false, reason: 'low' });
    expect(a.submit(0.2, 300, true)).toMatchObject({ ok: false, reason: 'other' });
    expect(a.submit(0.7, 400).ok).toBe(true);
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

describe('Точность заброса по контуру', () => {
  const zero = BALANCE.cast.contourZeroDeviation;
  const box = { x: 800, y: 500, width: 580, height: 580 };
  const contour = (id: string) => fitPath(CAST_SIGILS.find((s) => s.id === id)!.path, box);
  const noisy = (pts: Point[], amp: number, seed = 3) => {
    const rng = mulberry32(seed);
    return resample(pts, 200).map((p) => ({ x: p.x + (rng() - 0.5) * 2 * amp, y: p.y + (rng() - 0.5) * 2 * amp }));
  };
  const move = (pts: Point[], dx: number, dy: number, k = 1) => {
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    return pts.map((p) => ({ x: cx + (p.x - cx) * k + dx, y: cy + (p.y - cy) * k + dy }));
  };

  it('строгий допуск: отклонение 8% размера → 70%, 1.33% → 95%', () => {
    expect(1 - 0.08 / zero).toBeCloseTo(0.7);
    expect(1 - 0.0133 / zero).toBeCloseTo(0.95, 2);
  });

  it.each(CAST_SIGILS.map((s) => s.id))('%s: точная обводка ~100%, в любом направлении', (id) => {
    const c = contour(id);
    expect(contourAccuracy(c, c, zero).accuracy).toBeGreaterThan(0.98);
    expect(contourAccuracy([...c].reverse(), c, zero).accuracy).toBeGreaterThan(0.98);
  });

  it.each(CAST_SIGILS.map((s) => s.id))('%s: аккуратная обводка с дрожанием проходит', (id) => {
    const c = contour(id);
    expect(contourAccuracy(noisy(c, 6), c, zero).accuracy).toBeGreaterThan(0.85);
  });

  it.each(CAST_SIGILS.map((s) => s.id))('%s: та же фигура не на месте или не того размера — не засчитывается', (id) => {
    const c = contour(id);
    const size = 580 * 0.76;
    expect(contourAccuracy(move(c, size * 0.25, 0), c, zero).accuracy).toBeLessThan(0.7);
    expect(contourAccuracy(move(c, 0, 0, 0.5), c, zero).accuracy).toBeLessThan(0.7);
    expect(contourAccuracy(move(c, 0, 0, 1.6), c, zero).accuracy).toBeLessThan(0.7);
    // маленькая фигура у края экрана (случай из плейтеста)
    expect(contourAccuracy(move(c, 650, 150, 0.25), c, zero).accuracy).toBe(0);
  });

  it('половина круга не засчитывается', () => {
    const c = contour('cast_circle');
    expect(contourAccuracy(c.slice(0, Math.floor(c.length / 2)), c, zero).accuracy).toBeLessThan(0.7);
  });
});
