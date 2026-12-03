import { describe, expect, it } from 'vitest';
import { BALANCE } from '../src/core/content/balance';
import { LAKE_FISH, speciesById } from '../src/core/content/fish';
import { Inventory, distinctRotations, parseShape, rotateCells, shapeBounds } from '../src/core/inventory/inventory';

const shapes = (id: string) => speciesById(id)?.shape;
const inv = () => new Inventory(BALANCE.inventory.cols, BALANCE.inventory.rows, shapes);
const fish = (speciesId: string, price = 10) => ({ speciesId, size: 20, price });

describe('Фигуры', () => {
  it('у каждого вида фигура задана и влезает в сетку', () => {
    for (const f of LAKE_FISH) {
      const b = shapeBounds(parseShape(f.shape));
      expect(Math.min(b.width, b.height)).toBeLessThanOrEqual(BALANCE.inventory.rows);
      expect(Math.max(b.width, b.height)).toBeLessThanOrEqual(BALANCE.inventory.cols);
    }
  });

  it('поворот на 90° меняет ширину и высоту, у прямоугольника 2 разных поворота', () => {
    const pike = parseShape(['####']);
    expect(shapeBounds(rotateCells(pike, 1))).toEqual({ width: 1, height: 4 });
    expect(distinctRotations(pike)).toEqual([0, 1]);
    expect(distinctRotations(parseShape(['##', '##']))).toEqual([0]);
    expect(distinctRotations(parseShape(['##', '#.']))).toEqual([0, 1, 2, 3]);
  });
});

describe('Инвентарь', () => {
  it('рыба кладётся в первое свободное место, рыбы не пересекаются', () => {
    const g = inv();
    const a = g.add(fish('mooncat'))!;
    expect(a).toMatchObject({ x: 0, y: 0, rot: 0 });
    const b = g.add(fish('runeperch'))!;
    expect(b).toMatchObject({ x: 4, y: 0 });
    expect(g.itemAt(0, 1)?.uid).toBe(a.uid);
    expect(g.itemAt(5, 1)?.uid).toBe(b.uid);
    expect(g.usedCells).toBe(12);
  });

  it('если без поворота не влезает — пробует с поворотом', () => {
    const g = inv();
    // занять колонки так, чтобы горизонтальная щука (4×1) не влезала, а вертикальная (1×4) — да
    g.add(fish('mooncat'), { x: 0, y: 0, rot: 0 });
    g.add(fish('mooncat'), { x: 0, y: 2, rot: 0 });
    g.add(fish('sparkfin'), { x: 4, y: 0, rot: 1 });
    const pike = g.add(fish('witchpike'))!;
    expect(pike).toMatchObject({ x: 5, y: 0, rot: 1 });
  });

  it('нет места — add возвращает null, сетка не меняется', () => {
    const g = inv();
    for (let i = 0; i < 3; i++) expect(g.add(fish('mooncat'))).not.toBeNull();
    expect(g.findSpot('mooncat')).toBeNull();
    expect(g.add(fish('mooncat'))).toBeNull();
    expect(g.items).toHaveLength(3);
    expect(g.add(fish('sparkfin'))).toBeNull(); // 3 сома × 8 клеток = все 24
  });

  it('перекладка: нельзя за край и поверх другой рыбы, можно на своё же место со сдвигом', () => {
    const g = inv();
    const cat = g.add(fish('mooncat'))!;
    const perch = g.add(fish('runeperch'))!;
    expect(g.move(perch.uid, { x: 5, y: 0, rot: 0 })).toBe(false); // за край
    expect(g.move(perch.uid, { x: 2, y: 0, rot: 0 })).toBe(false); // поверх сома
    expect(g.move(cat.uid, { x: 1, y: 2, rot: 0 })).toBe(true); // сом сдвигается частично на свои же клетки
    expect(g.move(perch.uid, { x: 0, y: 0, rot: 0 })).toBe(true);
  });

  it('поворот на месте, а если не влезает — в ближайшее место', () => {
    const g = inv();
    const pike = g.add(fish('witchpike'), { x: 0, y: 3, rot: 0 })!;
    expect(g.rotate(pike.uid)).toBe(true);
    expect(g.get(pike.uid)).toMatchObject({ rot: 1, x: 0, y: 0 });
  });

  it('продажа всего: clear возвращает всех и считает цену', () => {
    const g = inv();
    g.add(fish('sparkfin', 12));
    g.add(fish('witchpike', 90));
    expect(g.totalValue).toBe(102);
    const sold = g.clear();
    expect(sold.reduce((s, f) => s + f.price, 0)).toBe(102);
    expect(g.items).toHaveLength(0);
  });

  it('сохранение и загрузка: места, повороты и цены восстанавливаются, мусор отбрасывается', () => {
    const g = inv();
    g.add(fish('mooncat', 300));
    g.add(fish('witchpike', 50), { x: 5, y: 0, rot: 1 });
    const state = JSON.parse(JSON.stringify(g.toJSON()));
    state.items.push({ speciesId: 'nope', x: 0, y: 0, rot: 0, size: 1, price: 1, uid: 99 });
    state.items.push({ speciesId: 'sparkfin', x: 0, y: 0, rot: 0, size: 15, price: 7, uid: 100 }); // пересекается — переедет
    const h = inv();
    const lost = h.load(state);
    expect(lost).toEqual([]);
    expect(h.items).toHaveLength(3);
    expect(h.items[1]).toMatchObject({ speciesId: 'witchpike', x: 5, y: 0, rot: 1, price: 50 });
    expect(h.items[2]).toMatchObject({ speciesId: 'sparkfin', x: 0, y: 2 });
    expect(h.totalValue).toBe(357);
  });

  it('изменения оповещают подписчиков', () => {
    const g = inv();
    let n = 0;
    g.onChange(() => n++);
    const a = g.add(fish('sparkfin'))!;
    g.rotate(a.uid);
    g.remove(a.uid);
    expect(n).toBe(3);
  });
});
