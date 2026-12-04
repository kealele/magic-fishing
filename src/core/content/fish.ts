export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'secret';

export interface FishSpecies {
  id: string;
  name: string;
  rarity: Rarity;
  /** Вес при выборе (до учёта качества заброса). */
  weight: number;
  /** HP — сколько урона нужно, чтобы оглушить. Немного: основное время — на множитель. */
  hp: number;
  /** Базовая цена в голде. */
  basePrice: number;
  /** Размер, см. */
  minSize: number;
  maxSize: number;
  /** Фигура в сетке инвентаря (вид сверху, рыба смотрит вправо): строки, '#' — занятая клетка. */
  shape: readonly string[];
  /** Цвета процедурного рисунка. */
  colors: { body: number; fin: number; glow: number };
  /** Форма процедурного рисунка: высота тела в долях длины (по умолчанию 0.36), усы, рог. */
  look?: { bodyH?: number; whiskers?: boolean; horn?: boolean };
}

/*
 * Рыба локаций (решения автора 2026-12-04, docs/locations.md):
 * - в каждой локации 4 своих вида (обычная / необычная / редкая / легендарная) + 1 секретная, виды не повторяются;
 * - веса 50 / 30 / 15 / 5, секретная — 1 (≈1% при обычном забросе);
 * - цена той же редкости: болото ×1.5, фьорд ×2.5 к озеру; HP: болото +15%, фьорд +30%;
 * - секретная: цена = легендарная той же локации ×3, HP = легендарная ×1.2.
 * Названия, размеры, фигуры и цвета новых рыб придуманы, автор поправит.
 */

/** «Тихое озеро» — бесплатная локация. Фигуры обычных рыб — решение автора 2026-12-03 (docs/inventory.md). */
export const LAKE_FISH: FishSpecies[] = [
  { id: 'sparkfin', name: 'Искрянка', rarity: 'common', weight: 50, hp: 55, basePrice: 10, minSize: 12, maxSize: 25, shape: ['##'], colors: { body: 0x9fc7d8, fin: 0xffd36b, glow: 0xfff2a8 } },
  { id: 'runeperch', name: 'Рунный окунь', rarity: 'uncommon', weight: 30, hp: 75, basePrice: 18, minSize: 20, maxSize: 40, shape: ['##', '##'], colors: { body: 0x7fa86a, fin: 0xff8a5c, glow: 0xb8ffb0 } },
  { id: 'witchpike', name: 'Щука-ведьма', rarity: 'rare', weight: 15, hp: 100, basePrice: 45, minSize: 50, maxSize: 95, shape: ['####'], colors: { body: 0x5c6f8f, fin: 0xb06cff, glow: 0xd7b8ff }, look: { bodyH: 0.26 } },
  { id: 'mooncat', name: 'Лунный сом', rarity: 'legendary', weight: 5, hp: 130, basePrice: 120, minSize: 90, maxSize: 160, shape: ['####', '####'], colors: { body: 0x3d4466, fin: 0xcfd8ff, glow: 0xeaf0ff }, look: { bodyH: 0.42, whiskers: true } },
  { id: 'starcarp', name: 'Звёздный карп', rarity: 'secret', weight: 1, hp: 156, basePrice: 360, minSize: 60, maxSize: 110, shape: ['###', '###'], colors: { body: 0x2b2f6b, fin: 0xffe27a, glow: 0xfff6c8 }, look: { bodyH: 0.44 } },
];

/** «Туманное болото» — 1000 зол., ур. 1. */
export const SWAMP_FISH: FishSpecies[] = [
  { id: 'mistling', name: 'Туманка', rarity: 'common', weight: 50, hp: 63, basePrice: 15, minSize: 10, maxSize: 22, shape: ['##'], colors: { body: 0xa9b8a0, fin: 0xd8e6c8, glow: 0xeefbe0 }, look: { bodyH: 0.34 } },
  { id: 'silttench', name: 'Тинный линь', rarity: 'uncommon', weight: 30, hp: 86, basePrice: 27, minSize: 25, maxSize: 50, shape: ['###'], colors: { body: 0x6b7f3a, fin: 0xc9a23f, glow: 0xe8ff9a }, look: { bodyH: 0.32 } },
  { id: 'mirageeel', name: 'Угорь-морок', rarity: 'rare', weight: 15, hp: 115, basePrice: 68, minSize: 60, maxSize: 120, shape: ['#####'], colors: { body: 0x4a5a4f, fin: 0x7fffd4, glow: 0xb8fff0 }, look: { bodyH: 0.2 } },
  { id: 'bogcat', name: 'Трясинный сом', rarity: 'legendary', weight: 5, hp: 150, basePrice: 180, minSize: 100, maxSize: 180, shape: ['###', '###'], colors: { body: 0x3b3a2a, fin: 0x9c8a4a, glow: 0xd8ffa0 }, look: { bodyH: 0.42, whiskers: true } },
  { id: 'wisp', name: 'Блуждающий огонёк', rarity: 'secret', weight: 1, hp: 180, basePrice: 540, minSize: 40, maxSize: 80, shape: ['.##.', '####', '.##.'], colors: { body: 0x1f4a3a, fin: 0x9dff6b, glow: 0xe6ffb0 }, look: { bodyH: 0.38 } },
];

/** «Ледяной фьорд» — 5000 зол., ур. 5. */
export const FJORD_FISH: FishSpecies[] = [
  { id: 'icelet', name: 'Ледянка', rarity: 'common', weight: 50, hp: 72, basePrice: 25, minSize: 12, maxSize: 26, shape: ['##'], colors: { body: 0xcfe8f5, fin: 0x8fd0ff, glow: 0xf0faff }, look: { bodyH: 0.3 } },
  { id: 'frostgrayling', name: 'Инеистый хариус', rarity: 'uncommon', weight: 30, hp: 98, basePrice: 45, minSize: 25, maxSize: 48, shape: ['##', '##'], colors: { body: 0x8aa6c0, fin: 0xb8f0ff, glow: 0xe0f8ff } },
  { id: 'aurorafish', name: 'Сполох', rarity: 'rare', weight: 15, hp: 130, basePrice: 113, minSize: 40, maxSize: 80, shape: ['###', '.#.'], colors: { body: 0x2f5a6a, fin: 0x6bffb8, glow: 0xb0ffe0 }, look: { bodyH: 0.34 } },
  { id: 'icesturgeon', name: 'Ледяной осётр', rarity: 'legendary', weight: 5, hp: 169, basePrice: 300, minSize: 120, maxSize: 220, shape: ['#####', '#####'], colors: { body: 0x5a7088, fin: 0xdff4ff, glow: 0xf4fbff }, look: { bodyH: 0.3, whiskers: true } },
  { id: 'crystalnarwhal', name: 'Хрустальный нарвал', rarity: 'secret', weight: 1, hp: 203, basePrice: 900, minSize: 150, maxSize: 260, shape: ['######'], colors: { body: 0xbfe6ff, fin: 0xffffff, glow: 0xffffff }, look: { bodyH: 0.34, horn: true } },
];

/** Вся рыба игры (для поиска по id — в сумке может лежать рыба из любой локации). */
export const ALL_FISH: readonly FishSpecies[] = [...LAKE_FISH, ...SWAMP_FISH, ...FJORD_FISH];

/** Насколько качество заброса (0..1) усиливает шанс редкой рыбы: вес × (1 + k·q). Секретная — как легендарная. */
export const RARITY_QUALITY_BOOST: Record<Rarity, number> = { common: 0, uncommon: 0.5, rare: 2, legendary: 4, secret: 4 };

export const RARITY_LABEL: Record<Rarity, string> = { common: 'Обычная', uncommon: 'Необычная', rare: 'Редкая', legendary: 'Легендарная', secret: 'Секретная' };

export const speciesById = (id: string): FishSpecies | undefined => ALL_FISH.find((f) => f.id === id);
