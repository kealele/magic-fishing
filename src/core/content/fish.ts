export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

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
}

/** Рыба первой (бесплатной) локации — «Тихое озеро». Фигуры в сетке — решение автора 2026-12-03 (docs/inventory.md). */
export const LAKE_FISH: FishSpecies[] = [
  { id: 'sparkfin', name: 'Искрянка', rarity: 'common', weight: 50, hp: 55, basePrice: 10, minSize: 12, maxSize: 25, shape: ['##'], colors: { body: 0x9fc7d8, fin: 0xffd36b, glow: 0xfff2a8 } },
  { id: 'runeperch', name: 'Рунный окунь', rarity: 'uncommon', weight: 30, hp: 75, basePrice: 18, minSize: 20, maxSize: 40, shape: ['##', '##'], colors: { body: 0x7fa86a, fin: 0xff8a5c, glow: 0xb8ffb0 } },
  { id: 'witchpike', name: 'Щука-ведьма', rarity: 'rare', weight: 15, hp: 100, basePrice: 45, minSize: 50, maxSize: 95, shape: ['####'], colors: { body: 0x5c6f8f, fin: 0xb06cff, glow: 0xd7b8ff } },
  { id: 'mooncat', name: 'Лунный сом', rarity: 'legendary', weight: 5, hp: 130, basePrice: 120, minSize: 90, maxSize: 160, shape: ['####', '####'], colors: { body: 0x3d4466, fin: 0xcfd8ff, glow: 0xeaf0ff } },
];

/** Насколько качество заброса (0..1) усиливает шанс редкой рыбы: вес × (1 + k·q). */
export const RARITY_QUALITY_BOOST: Record<Rarity, number> = { common: 0, uncommon: 0.5, rare: 2, legendary: 4 };

export const RARITY_LABEL: Record<Rarity, string> = { common: 'Обычная', uncommon: 'Необычная', rare: 'Редкая', legendary: 'Легендарная' };

export const speciesById = (id: string): FishSpecies | undefined => LAKE_FISH.find((f) => f.id === id);
