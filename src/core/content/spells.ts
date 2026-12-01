/**
 * Заклинания вываживания. Сигил (форма) и заклинание (эффект) — разные сущности:
 * так одну форму можно переназначить, а эффекты прокачивать отдельно (GAME_CONCEPT, п. 6.2).
 */
export type SpellElement = 'fire' | 'lightning' | 'ice' | 'charm' | 'water' | 'arcane';

export interface SpellDef {
  id: string;
  sigilId: string;
  name: string;
  element: SpellElement;
  /** Уровень сложности фигуры 1..3 — от него множитель. */
  tier: 1 | 2 | 3;
  /** Урон по HP рыбы. */
  damage: number;
  /** Вклад в множитель цены при первом применении за вываживание. */
  multiplier: number;
  /** Цвет эффекта (0xRRGGBB). */
  color: number;
}

export const SPELLS: SpellDef[] = [
  { id: 'fire', sigilId: 'fire', name: 'Пламя', element: 'fire', tier: 1, damage: 30, multiplier: 0.5, color: 0xff7a2f },
  { id: 'lightning', sigilId: 'lightning', name: 'Молния', element: 'lightning', tier: 1, damage: 30, multiplier: 0.5, color: 0xffe14d },
  { id: 'ice', sigilId: 'ice', name: 'Лёд', element: 'ice', tier: 2, damage: 25, multiplier: 1, color: 0x7fe3ff },
  { id: 'charm', sigilId: 'charm', name: 'Чары', element: 'charm', tier: 2, damage: 25, multiplier: 1, color: 0xff6fcf },
  { id: 'whirlpool', sigilId: 'whirlpool', name: 'Водоворот', element: 'water', tier: 3, damage: 20, multiplier: 1.5, color: 0x3f8cff },
  { id: 'star', sigilId: 'star', name: 'Звезда', element: 'arcane', tier: 3, damage: 20, multiplier: 1.5, color: 0xc89bff },
];

export const spellBySigil = (sigilId: string): SpellDef | undefined => SPELLS.find((s) => s.sigilId === sigilId);
