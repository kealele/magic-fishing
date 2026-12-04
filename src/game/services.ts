import { BALANCE } from '@core/content/balance';
import { speciesById } from '@core/content/fish';
import { CAST_SIGILS, FIGHT_SIGILS } from '@core/content/sigils';
import type { Fight } from '@core/fishing/fight';
import { DEFAULT_RECOGNIZER_CONFIG, SigilRecognizer, type RecognitionResult, type RecognizerConfig } from '@core/gesture/recognizer';
import type { Point } from '@core/gesture/types';
import { Trip } from '@core/hub/trip';
import { Inventory, type InventoryState } from '@core/inventory/inventory';
import { AttemptLog, LocalStorageStorage, type AttemptRecord } from '@core/log/attemptLog';
import { newCharacter, type CharacterState } from '@core/progress/character';
import { LocationProgress, type LocationProgressState } from '@core/progress/locations';
import type { LocationDef } from '@core/content/locations';

type Listener<T> = (v: T) => void;

class Signal<T> {
  private readonly ls = new Set<Listener<T>>();
  on(fn: Listener<T>): () => void { this.ls.add(fn); return () => this.ls.delete(fn); }
  emit(v: T): void { for (const l of this.ls) l(v); }
}

const CONFIG_KEY = 'magic-fishing.recognizer.v1';
const GOLD_KEY = 'magic-fishing.gold.v1';
const INVENTORY_KEY = 'magic-fishing.inventory.v1';
const LOCATIONS_KEY = 'magic-fishing.locations.v1';

/**
 * Общие сервисы игры: распознаватели, лог попыток, настройки, голда, инвентарь (сохраняются в браузере).
 * Единая точка, через которую сцены и отладочная панель работают с ядром.
 */
export class Services {
  readonly castRecognizer: SigilRecognizer;
  readonly fightRecognizer: SigilRecognizer;
  readonly log = new AttemptLog(new LocalStorageStorage());
  readonly onAttempt = new Signal<{ record: AttemptRecord; result: RecognitionResult }>();
  readonly onConfig = new Signal<RecognizerConfig>();
  readonly onGold = new Signal<number>();
  /** Сетка улова (docs/inventory.md). */
  readonly inventory = new Inventory(BALANCE.inventory.cols, BALANCE.inventory.rows, (id) => speciesById(id)?.shape);
  /** Режим разметки: какой сигил игрок сейчас намеренно рисует (для калибровки по логам). */
  labelSigil: string | null = null;
  /** Текущее вываживание (для отладочной панели). */
  currentFight: Fight | null = null;
  /** Текущая вылазка (docs/hub.md); null — игрок в хабе. Не сохраняется: перезагрузка возвращает в хаб. */
  trip: Trip | null = null;
  /** Уровень и экспа — пока заглушка для HUD хаба (src/core/progress/character.ts). */
  readonly character: CharacterState = newCharacter();
  /** Открытые локации и пойманные виды (docs/locations.md), сохраняются. */
  readonly locations = new LocationProgress(loadJSON<LocationProgressState>(LOCATIONS_KEY));
  private goldValue: number;

  constructor() {
    const saved = loadJSON<Partial<RecognizerConfig>>(CONFIG_KEY) ?? {};
    const cfg = { ...DEFAULT_RECOGNIZER_CONFIG, ...saved };
    this.castRecognizer = new SigilRecognizer(CAST_SIGILS, cfg);
    this.fightRecognizer = new SigilRecognizer(FIGHT_SIGILS, cfg);
    this.goldValue = Number(localStorage.getItem(GOLD_KEY) ?? 0) || 0;
    this.inventory.load(loadJSON<InventoryState>(INVENTORY_KEY));
    this.inventory.onChange(() => localStorage.setItem(INVENTORY_KEY, JSON.stringify(this.inventory.toJSON())));
    this.locations.onChange(() => localStorage.setItem(LOCATIONS_KEY, JSON.stringify(this.locations.toJSON())));
  }

  get config(): Readonly<RecognizerConfig> {
    return this.fightRecognizer.getConfig();
  }

  setConfig(patch: Partial<RecognizerConfig>): void {
    this.castRecognizer.setConfig(patch);
    this.fightRecognizer.setConfig(patch);
    localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
    this.onConfig.emit(this.config);
  }

  resetConfig(): void {
    localStorage.removeItem(CONFIG_KEY);
    this.setConfig({ ...DEFAULT_RECOGNIZER_CONFIG });
  }

  /** Распознать штрих и записать попытку в лог. */
  recognize(context: 'cast' | 'fight', stroke: readonly Point[], expected: string | null, extra: Partial<AttemptRecord> = {}): RecognitionResult {
    const rec = context === 'cast' ? this.castRecognizer : this.fightRecognizer;
    const result = rec.recognize(stroke);
    const record = this.log.add(context, expected ?? (context === 'fight' ? this.labelSigil : null), stroke, result, extra);
    this.onAttempt.emit({ record, result });
    return result;
  }

  /** Начать вылазку в локацию (длительность — BALANCE.trip). */
  startTrip(locationId: string): Trip {
    this.trip = new Trip(locationId, BALANCE.trip.durationSec * 1000);
    return this.trip;
  }

  get gold(): number { return this.goldValue; }

  /** Состояние локации для текущего уровня и голды. */
  locationStatus(loc: LocationDef) {
    return this.locations.status(loc, this.character.level, this.gold);
  }

  /** Купить локацию (разово). false — нельзя (уровень, голда или уже открыта). */
  buyLocation(loc: LocationDef): boolean {
    const cost = this.locations.unlock(loc, this.character.level, this.gold);
    if (cost <= 0) return false;
    this.addGold(-cost);
    return true;
  }

  /** Отладка: закрыть купленные локации и забыть пойманные виды. */
  resetLocations(): void {
    this.locations.load(null);
    localStorage.removeItem(LOCATIONS_KEY);
  }

  addGold(v: number): void {
    this.goldValue += v;
    localStorage.setItem(GOLD_KEY, String(this.goldValue));
    this.onGold.emit(this.goldValue);
  }
}

function loadJSON<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}

/** Единственный экземпляр на игру. */
export const services = new Services();
