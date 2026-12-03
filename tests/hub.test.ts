import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/core/content/balance';
import { BUILDINGS } from '../src/core/content/buildings';
import { LOCATIONS } from '../src/core/content/locations';
import { Trip } from '../src/core/hub/trip';

describe('Хаб: контент', () => {
  it('четыре здания с уникальными id, Пристань — последняя (у воды)', () => {
    expect(BUILDINGS.map((b) => b.id)).toEqual(['tower', 'shop', 'board', 'pier']);
    expect(new Set(BUILDINGS.map((b) => b.name)).size).toBe(4);
  });

  it('первая локация бесплатна и в ней есть рыба', () => {
    expect(LOCATIONS[0]!.price).toBe(0);
    expect(LOCATIONS[0]!.fish.length).toBeGreaterThan(0);
    expect(new Set(LOCATIONS.map((l) => l.id)).size).toBe(LOCATIONS.length);
  });
});

describe('Вылазка', () => {
  const trip = () => new Trip('lake', BALANCE.trip.durationSec * 1000);

  it('время копится и не уходит за длительность; время вышло — timeUp', () => {
    const t = trip();
    t.advance(1000);
    expect(t.remainingMs).toBe(299_000);
    expect(t.timeUp).toBe(false);
    t.advance(10_000_000);
    expect(t.elapsedMs).toBe(t.durationMs);
    expect(t.remainingMs).toBe(0);
    expect(t.timeUp).toBe(true);
    expect(t.ended).toBe(false); // итоги — только когда игрок доловил и вышел
  });

  it('отрицательное и нечисловое время игнорируется', () => {
    const t = trip();
    t.advance(-500);
    t.advance(Number.NaN);
    expect(t.elapsedMs).toBe(0);
  });

  it('считает забросы, улов, сорвавшихся и положенное в сумку', () => {
    const t = trip();
    t.recordCast(); t.recordFight(true); t.recordKept(40);
    t.recordCast(); t.recordFight(false);
    t.recordCast(); t.recordFight(true);
    expect(t.stats).toEqual({ casts: 3, caught: 2, escaped: 1, kept: 1, keptValue: 40 });
  });

  it('завершение: первая причина остаётся, после завершения ничего не считается и время стоит', () => {
    const t = trip();
    t.end('manual');
    t.end('timeout');
    expect(t.endReason).toBe('manual');
    t.advance(5000);
    t.recordCast();
    expect(t.elapsedMs).toBe(0);
    expect(t.stats.casts).toBe(0);
  });
});
