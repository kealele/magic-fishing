import { FJORD_FISH, LAKE_FISH, SWAMP_FISH, type FishSpecies } from './fish';

/**
 * Локации рыбалки (GAME_CONCEPT п. 8, решения автора 2026-12-04 — docs/locations.md).
 * - Первая бесплатна, остальные открываются **разово** за голду — и только с нужного уровня персонажа.
 * - У каждой свой набор рыб и одна секретная (до первой поимки на Пристани — чёрный силуэт «???»).
 * Выбираются на Пристани (src/game/hub/panels/pier.ts).
 */
export interface LocationDef {
  id: string;
  name: string;
  /** Цена разового открытия в голде; 0 — открыта сразу. */
  price: number;
  /** С какого уровня персонажа локацию можно открыть (и рыбачить в ней). */
  minLevel: number;
  /** Какая рыба здесь водится (ровно одна — секретная). */
  fish: readonly FishSpecies[];
  /** Процедурный рисунок локации: карточка на Пристани и фон вылазки (src/game/view/locationArt.ts). */
  art: LocationArt;
}

export type Scenery = 'lake' | 'swamp' | 'fjord';

export interface LocationArt {
  scenery: Scenery;
  skyTop: number;
  skyBottom: number;
  waterTop: number;
  waterBottom: number;
  /** Волны, частицы в воде. */
  accent: number;
}

export const LOCATIONS: readonly LocationDef[] = [
  {
    id: 'lake', name: 'Тихое озеро', price: 0, minLevel: 1, fish: LAKE_FISH,
    art: { scenery: 'lake', skyTop: 0x0b1c33, skyBottom: 0x1d3f5e, waterTop: 0x0f4a63, waterBottom: 0x041722, accent: 0x9fe8ff },
  },
  {
    id: 'swamp', name: 'Туманное болото', price: 1000, minLevel: 1, fish: SWAMP_FISH,
    art: { scenery: 'swamp', skyTop: 0x0d1a16, skyBottom: 0x2c4234, waterTop: 0x23402c, waterBottom: 0x06120a, accent: 0xc8ff7a },
  },
  {
    id: 'fjord', name: 'Ледяной фьорд', price: 5000, minLevel: 5, fish: FJORD_FISH,
    art: { scenery: 'fjord', skyTop: 0x07122a, skyBottom: 0x2a4a72, waterTop: 0x1b5c7c, waterBottom: 0x03182a, accent: 0xdff4ff },
  },
];

export const locationById = (id: string): LocationDef | undefined => LOCATIONS.find((l) => l.id === id);

/** Секретная рыба локации. */
export const secretFishOf = (loc: LocationDef): FishSpecies | undefined => loc.fish.find((f) => f.rarity === 'secret');
