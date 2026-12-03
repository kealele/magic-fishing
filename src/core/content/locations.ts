import { LAKE_FISH, type FishSpecies } from './fish';

/**
 * Локации рыбалки (GAME_CONCEPT п. 8): первая бесплатна, остальные платные, в дорогих — более редкая рыба.
 * Выбираются на Пристани (docs/hub.md). Платные локации и их цены — ещё не проработаны (отдельный чат).
 */
export interface LocationDef {
  id: string;
  name: string;
  /** Цена входа в голде; 0 — бесплатно. */
  price: number;
  /** Какая рыба здесь водится. */
  fish: readonly FishSpecies[];
}

export const LOCATIONS: readonly LocationDef[] = [
  { id: 'lake', name: 'Тихое озеро', price: 0, fish: LAKE_FISH },
];

/**
 * Сколько закрытых карточек «???» показать на Пристани рядом с открытыми локациями —
 * место под будущие платные локации (решение автора 2026-12-03). Уйдёт, когда локации будут проработаны.
 */
export const LOCKED_LOCATION_SLOTS = 3;

export const locationById = (id: string): LocationDef | undefined => LOCATIONS.find((l) => l.id === id);
