import { describe, expect, it } from 'vitest';
import { ALL_FISH, LAKE_FISH, RARITY_QUALITY_BOOST } from '../src/core/content/fish';
import { BALANCE } from '../src/core/content/balance';
import { LOCATIONS, locationById, secretFishOf } from '../src/core/content/locations';
import { rollFish } from '../src/core/fishing/cast';
import { parseShape, shapeBounds } from '../src/core/inventory/inventory';
import { LocationProgress } from '../src/core/progress/locations';
import { mulberry32 } from '../src/core/util/rng';

const loc = (id: string) => locationById(id)!;

describe('Локации: контент (решения автора 2026-12-04)', () => {
  it('озеро бесплатно; болото 1000 зол. с 1 ур.; фьорд 5000 зол. с 5 ур.', () => {
    expect(LOCATIONS.map((l) => [l.id, l.price, l.minLevel])).toEqual([['lake', 0, 1], ['swamp', 1000, 1], ['fjord', 5000, 5]]);
  });

  it('в каждой локации 4 обычных вида разной редкости + ровно одна секретная; виды не повторяются', () => {
    for (const l of LOCATIONS) {
      expect(l.fish.map((f) => f.rarity)).toEqual(['common', 'uncommon', 'rare', 'legendary', 'secret']);
      expect(secretFishOf(l)?.rarity).toBe('secret');
    }
    expect(new Set(ALL_FISH.map((f) => f.id)).size).toBe(ALL_FISH.length);
  });

  it('цены: болото ×1.5, фьорд ×2.5 к озеру; секретная = легендарная ×3', () => {
    const k = { swamp: 1.5, fjord: 2.5 } as const;
    for (const id of ['swamp', 'fjord'] as const) {
      loc(id).fish.forEach((f, i) => expect(f.basePrice).toBe(Math.round(LAKE_FISH[i]!.basePrice * k[id])));
    }
    for (const l of LOCATIONS) expect(secretFishOf(l)!.basePrice).toBe(l.fish[3]!.basePrice * 3);
  });

  it('HP: болото +15%, фьорд +30%; секретная = легендарная ×1.2', () => {
    const k = { swamp: 1.15, fjord: 1.3 } as const;
    for (const id of ['swamp', 'fjord'] as const) {
      loc(id).fish.slice(0, 4).forEach((f, i) => expect(f.hp).toBe(Math.round(LAKE_FISH[i]!.hp * k[id])));
    }
    for (const l of LOCATIONS) expect(secretFishOf(l)!.hp).toBe(Math.round(l.fish[3]!.hp * 1.2));
  });

  it('каждая рыба помещается в сумку (с поворотом или без)', () => {
    const { cols, rows } = BALANCE.inventory;
    for (const f of ALL_FISH) {
      const b = shapeBounds(parseShape(f.shape));
      expect((b.width <= cols && b.height <= rows) || (b.height <= cols && b.width <= rows), f.id).toBe(true);
    }
  });

  it('секретная клюёт ≈1% при обычном забросе и чаще — при хорошем', () => {
    expect(RARITY_QUALITY_BOOST.secret).toBe(RARITY_QUALITY_BOOST.legendary);
    const share = (q: number) => {
      const rng = mulberry32(5);
      let s = 0;
      const n = 40000;
      for (let i = 0; i < n; i++) if (rollFish(loc('swamp').fish, q, rng).species.rarity === 'secret') s++;
      return s / n;
    };
    const normal = share(0);
    expect(normal).toBeGreaterThan(0.007);
    expect(normal).toBeLessThan(0.013);
    expect(share(1)).toBeGreaterThan(normal * 2);
  });
});

describe('Прогресс по локациям', () => {
  it('бесплатная открыта сразу; платная — сначала уровень, потом голда', () => {
    const p = new LocationProgress();
    expect(p.status(loc('lake'), 1, 0)).toBe('open');
    expect(p.status(loc('swamp'), 1, 999)).toBe('no-gold');
    expect(p.status(loc('swamp'), 1, 1000)).toBe('buyable');
    expect(p.status(loc('fjord'), 1, 99_999)).toBe('no-level'); // голды хватает, но уровня нет
    expect(p.status(loc('fjord'), 5, 4999)).toBe('no-gold');
    expect(p.status(loc('fjord'), 5, 5000)).toBe('buyable');
  });

  it('открытие разовое: возвращает цену, повторно не списывает; без голды или уровня — 0', () => {
    const p = new LocationProgress();
    expect(p.unlock(loc('swamp'), 1, 500)).toBe(0);
    expect(p.unlock(loc('fjord'), 4, 10_000)).toBe(0);
    expect(p.unlock(loc('swamp'), 1, 1200)).toBe(1000);
    expect(p.status(loc('swamp'), 1, 0)).toBe('open');
    expect(p.unlock(loc('swamp'), 1, 5000)).toBe(0);
  });

  it('пойманные виды: markCaught — true только в первый раз; сохраняется и загружается', () => {
    const p = new LocationProgress();
    let changes = 0;
    p.onChange(() => changes++);
    expect(p.isCaught('wisp')).toBe(false);
    expect(p.markCaught('wisp')).toBe(true);
    expect(p.markCaught('wisp')).toBe(false);
    p.unlock(loc('swamp'), 1, 1000);
    expect(changes).toBe(2);
    const q = new LocationProgress(JSON.parse(JSON.stringify(p.toJSON())));
    expect(q.isCaught('wisp')).toBe(true);
    expect(q.status(loc('swamp'), 1, 0)).toBe('open');
  });

  it('битое сохранение не ломает загрузку', () => {
    const p = new LocationProgress({ unlocked: 'x' as unknown as string[], caught: [1 as unknown as string, 'starcarp'] });
    expect(p.toJSON()).toEqual({ unlocked: [], caught: ['starcarp'] });
  });
});
