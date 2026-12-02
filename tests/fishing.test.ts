import { describe, expect, it } from 'vitest';
import { LAKE_FISH } from '../src/core/content/fish';
import { SPELLS } from '../src/core/content/spells';
import { CastAttempt, castBonusTimeSec, castGrade, castOutcome, castSpeedFactor, castSpeedMultiplier, rollFish, type HookedFish } from '../src/core/fishing/cast';
import { Fight } from '../src/core/fishing/fight';
import { MultiplierTracker } from '../src/core/fishing/multiplier';
import { mulberry32 } from '../src/core/util/rng';
import { BALANCE } from '../src/core/content/balance';
import { CAST_SIGILS } from '../src/core/content/sigils';
import { contourAccuracy, fitPath } from '../src/core/gesture/contour';
import { resample } from '../src/core/gesture/geometry';
import type { Point } from '../src/core/gesture/types';
import type { RecognitionResult } from '../src/core/gesture/recognizer';
import { AttemptLog, MemoryStorage } from '../src/core/log/attemptLog';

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
  it('скорость: ≤ fastMs → 1, ≥ slowMs → 0, между — 1 − t² (небольшое опоздание почти не наказывается)', () => {
    const scale = { fastMs: 300, slowMs: 2100 };
    expect(castSpeedFactor(200, scale)).toBe(1);
    expect(castSpeedFactor(300, scale)).toBe(1);
    expect(castSpeedFactor(750, scale)).toBeCloseTo(0.9375);
    expect(castSpeedFactor(1200, scale)).toBeCloseTo(0.75);
    expect(castSpeedFactor(1650, scale)).toBeCloseTo(0.4375);
    expect(castSpeedFactor(2100, scale)).toBe(0);
    expect(castSpeedFactor(20_000, scale)).toBe(0);
  });

  it('у каждой фигуры заброса своя шкала (по всем логам автора): одно и то же время — разная скорость', () => {
    const speed = (id: string) => CAST_SIGILS.find((s) => s.id === id)!.speed;
    expect(speed('cast_check')).toEqual({ fastMs: 250, slowMs: 750 });
    expect(speed('cast_z')).toEqual({ fastMs: 500, slowMs: 1300 });
    expect(speed('cast_circle')).toEqual({ fastMs: 530, slowMs: 1250 });
    // 0.5 с: для Зигзага — максимум, для Галочки — середина шкалы
    expect(castSpeedFactor(500, speed('cast_z'))).toBe(1);
    expect(castSpeedFactor(500, speed('cast_check'))).toBeCloseTo(0.75);
    for (const s of CAST_SIGILS) expect(s.speed.slowMs).toBeGreaterThan(s.speed.fastMs);
  });

  it('результат = точность × (70% + 30% × скорость): скорость только снижает, не больше чем на 30%', () => {
    const scale = { fastMs: 500, slowMs: 1300 };
    expect(castSpeedMultiplier(1)).toBe(1);
    expect(castSpeedMultiplier(0)).toBeCloseTo(0.7);
    expect(castSpeedMultiplier(0.5)).toBeCloseTo(0.85);
    // случай со скриншота: Зигзаг, точность 91%, 0.50 с — результат не выше точности
    expect(castOutcome(0.91, 500, scale).result).toBeCloseTo(0.91);
    expect(castOutcome(0.91, 1300, scale).result).toBeCloseTo(0.637);
    expect(castOutcome(0.91, 900, scale).result).toBeCloseTo(0.91 * 0.925); // середина шкалы: скорость 0.75
    expect(castOutcome(0.6, 500, scale).result).toBeCloseTo(0.6);
    expect(castOutcome(1, 500, scale).result).toBe(1);
  });

  it('результат никогда не выше точности и не растёт от замедления или потери точности', () => {
    const scale = { fastMs: 500, slowMs: 1300 };
    for (let acc = 0.5; acc <= 1.0001; acc += 0.05) {
      let prev = Infinity;
      for (let ms = 0; ms <= 2000; ms += 50) {
        const r = castOutcome(acc, ms, scale).result;
        expect(r).toBeLessThanOrEqual(acc + 1e-9);
        expect(r).toBeLessThanOrEqual(prev + 1e-9);
        expect(r).toBeGreaterThanOrEqual(castOutcome(acc - 0.05, ms, scale).result);
        prev = r;
      }
    }
  });

  it('бонус времени 0…8 с', () => {
    expect(castBonusTimeSec(1)).toBe(8);
    expect(castBonusTimeSec(0)).toBe(0);
    expect(castBonusTimeSec(0.5)).toBe(4);
  });

  it('бонус по оценке (в секундах): «Отличный» всегда +8 с, «Хороший» +2.5…4 с, «Обычный» и «Слабый» — нет', () => {
    const sec = (r: number) => castBonusTimeSec(castOutcome(r, 0, { fastMs: 500, slowMs: 1300 }).bonus);
    expect(sec(1)).toBeCloseTo(8);
    expect(sec(0.95)).toBeCloseTo(8);
    expect(sec(0.9)).toBeCloseTo(8); // даже ровно 90% — полный бонус
    expect(sec(0.75)).toBeCloseTo(2.5);
    expect(sec(0.8)).toBeCloseTo(3);
    expect(sec(0.85)).toBeCloseTo(3.5);
    expect(sec(0.899)).toBeCloseTo(3.99, 2);
    expect(sec(0.74)).toBe(0);
    expect(sec(0.5)).toBe(0);
    expect(sec(0.3)).toBe(0);
    // бонус для шанса редкой/крупной рыбы — то же время в долях от 8 с
    expect(castOutcome(0.8, 0, { fastMs: 500, slowMs: 1300 }).bonus).toBeCloseTo(3 / 8);
    expect(castGrade(0.9).id).toBe('perfect');
    expect(castGrade(0.89).id).toBe('great');
    expect(castGrade(0.74).id).toBe('good');
    expect(castGrade(0.49).id).toBe('weak');
  });

  it('качество улова: «Отличный» — 1.5 (размер в среднем 80%, сом ~18%), остальные — как бонус времени', () => {
    const s = { fastMs: 500, slowMs: 1300 };
    expect(castOutcome(0.9, 0, s).fishQuality).toBe(1.5);
    expect(castOutcome(1, 0, s).fishQuality).toBe(1.5);
    expect(castOutcome(0.8, 0, s).fishQuality).toBeCloseTo(3 / 8);
    expect(castOutcome(0.6, 0, s).fishQuality).toBe(0);
    const rng = mulberry32(7);
    let sizeT = 0, cats = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const f = rollFish(LAKE_FISH, 1.5, rng);
      sizeT += f.sizeT;
      if (f.species.rarity === 'legendary') cats++;
    }
    expect(sizeT / n).toBeCloseTo(0.8, 1);
    expect(cats / n).toBeGreaterThan(0.165);
    expect(cats / n).toBeLessThan(0.19);
  });

  it('бонус не убывает с ростом результата', () => {
    let prev = -1;
    for (let r = 0; r <= 1.0001; r += 0.005) {
      const b = castOutcome(r, 0, { fastMs: 500, slowMs: 1300 }).bonus;
      expect(b).toBeGreaterThanOrEqual(prev);
      prev = b;
    }
  });

  it('таймер стартует с первого касания и не останавливается между попытками', () => {
    const a = new CastAttempt({ fastMs: 300, slowMs: 2100 });
    expect(a.elapsedMs(5_000)).toBe(0); // фигура показана, игрок думает — время не идёт
    a.beginStroke(10_000);
    expect(a.started).toBe(true);
    expect(a.elapsedMs(10_500)).toBe(500);
    const miss = a.submit(0.4, 11_000);
    expect(miss).toMatchObject({ ok: false, reason: 'low' });
    a.beginStroke(12_000); // второй штрих таймер не сбрасывает
    const hit = a.submit(0.9, 12_500);
    expect(hit.ok).toBe(true);
    if (!hit.ok) return;
    expect(hit.outcome.elapsedMs).toBe(2_500);
    expect(hit.outcome.attempts).toBe(2);
    expect(a.elapsedMs(99_999)).toBe(2_500); // после засчитанного заброса время замирает
  });

  it('штрих не засчитывается ниже 50%', () => {
    const a = new CastAttempt({ fastMs: 300, slowMs: 2100 });
    a.beginStroke(0);
    expect(a.submit(0.49, 100)).toMatchObject({ ok: false, reason: 'low' });
    expect(a.submit(0.2, 300, true)).toMatchObject({ ok: false, reason: 'other' });
    expect(a.submit(0.5, 400).ok).toBe(true);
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

  it('строгий допуск: отклонение 13.3% размера → 50% (порог), 8% → 70%, 1.33% → 95%', () => {
    expect(BALANCE.cast.minAccuracy).toBe(0.5);
    expect(1 - 0.1333 / zero).toBeCloseTo(0.5, 2);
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
    expect(contourAccuracy(move(c, size * 0.4, 0), c, zero).accuracy).toBeLessThan(BALANCE.cast.minAccuracy);
    expect(contourAccuracy(move(c, 0, 0, 0.5), c, zero).accuracy).toBeLessThan(BALANCE.cast.minAccuracy);
    expect(contourAccuracy(move(c, 0, 0, 1.6), c, zero).accuracy).toBeLessThan(BALANCE.cast.minAccuracy);
    // маленькая фигура у края экрана (случай из плейтеста)
    expect(contourAccuracy(move(c, 650, 150, 0.25), c, zero).accuracy).toBe(0);
  });

  it('треть круга не засчитывается; половина при пороге 50% проходит, но с низкой точностью', () => {
    const c = contour('cast_circle');
    expect(contourAccuracy(c.slice(0, Math.floor(c.length / 3)), c, zero).accuracy).toBeLessThan(BALANCE.cast.minAccuracy);
    expect(contourAccuracy(c.slice(0, Math.floor(c.length / 2)), c, zero).accuracy).toBeLessThan(0.7);
  });
});

describe("Пороги оценок заброса (лог 18:56)", () => {
  it("результат ниже 75% — никогда не «Хороший»: Зигзаг 86% за 1.07 с → 73%, «Обычный», без бонуса", () => {
    const z = CAST_SIGILS.find((s) => s.id === "cast_z")!.speed;
    const o = castOutcome(0.86, 1070, z);
    expect(o.result).toBeCloseTo(0.729, 3);
    expect(o.grade).toBe("good");
    expect(castGrade(o.result).label).toBe("Обычный заброс");
    expect(castBonusTimeSec(o.bonus)).toBe(0); // «Обычный» — без бонуса
    for (let r = 0; r <= 1.0001; r += 0.005) {
      const g = castGrade(r).id;
      expect(g).toBe(r >= 0.9 ? "perfect" : r >= 0.75 ? "great" : r >= 0.5 ? "good" : "weak");
    }
  });

  it("в лог заброса пишется итог: время, скорость, результат, оценка", () => {
    const log = new AttemptLog(new MemoryStorage());
    const r = { outcome: "match", id: "cast_z", score: 0.9, margin: 0.5, reason: "", features: null, candidates: [] } as unknown as RecognitionResult;
    log.add("cast", "cast_z", [{ x: 0, y: 0, t: 0 }, { x: 1, y: 1, t: 500 }], r, { cast: { accuracy: 0.86, deviation: 0.04, target: { x: 0, y: 0, width: 1, height: 1 } } });
    log.annotateLastCast({ elapsedMs: 1070, speed: 0.492, result: 0.729, grade: "good" });
    expect(log.all().at(-1)!.cast).toMatchObject({ accuracy: 0.86, elapsedMs: 1070, result: 0.729, grade: "good" });
  });
});
