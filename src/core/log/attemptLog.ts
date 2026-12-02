import type { RecognitionResult } from '../gesture/recognizer';
import type { Point, Rect } from '../gesture/types';

/**
 * Лог всех попыток рисования — сырьё для калибровки погрешности по реальным игрокам
 * (CLAUDE.md, п. 3): точки, оценки всех кандидатов, решение и (если известен) задуманный сигил.
 * Хранилище подключаемое: сейчас localStorage, потом — сервер/аналитика.
 */
export interface AttemptRecord {
  ts: number;
  context: 'cast' | 'fight';
  /** Что игрок должен был нарисовать (заброс — показанная фигура; вываживание — из режима разметки). */
  expected: string | null;
  outcome: RecognitionResult['outcome'];
  recognized: string | null;
  score: number;
  margin: number;
  reason: string;
  scores: Record<string, number>;
  durationMs: number;
  points: Array<[number, number, number]>;
  /**
   * Заброс: точность обводки контура и где был контур (экранные координаты) — для калибровки.
   * У засчитанного штриха — ещё итог заброса: время от первого касания, скорость, результат и оценка.
   */
  cast?: { accuracy: number; deviation: number; target: Rect; elapsedMs?: number; speed?: number; result?: number; grade?: string };
}

export interface AttemptStorage {
  load(): AttemptRecord[];
  save(records: AttemptRecord[]): void;
}

export class MemoryStorage implements AttemptStorage {
  private data: AttemptRecord[] = [];
  load(): AttemptRecord[] { return this.data; }
  save(records: AttemptRecord[]): void { this.data = records; }
}

export class LocalStorageStorage implements AttemptStorage {
  constructor(private readonly key = 'magic-fishing.attempts.v1') {}
  load(): AttemptRecord[] {
    try { return JSON.parse(localStorage.getItem(this.key) ?? '[]') as AttemptRecord[]; } catch { return []; }
  }
  save(records: AttemptRecord[]): void {
    try { localStorage.setItem(this.key, JSON.stringify(records)); } catch { /* переполнение — не критично */ }
  }
}

export class AttemptLog {
  private records: AttemptRecord[];

  constructor(private readonly storage: AttemptStorage, private readonly limit = 1000) {
    this.records = storage.load();
  }

  add(context: AttemptRecord['context'], expected: string | null, stroke: readonly Point[], r: RecognitionResult, extra: Partial<AttemptRecord> = {}): AttemptRecord {
    const t0 = stroke[0]?.t ?? 0;
    const rec: AttemptRecord = {
      ts: Date.now(),
      context,
      expected,
      outcome: r.outcome,
      recognized: r.id,
      score: round(r.score),
      margin: round(r.margin),
      reason: r.reason,
      scores: Object.fromEntries(r.candidates.map((c) => [c.id, round(c.score)])),
      durationMs: Math.round((stroke[stroke.length - 1]?.t ?? t0) - t0),
      points: stroke.map((p) => [Math.round(p.x), Math.round(p.y), Math.round((p.t ?? t0) - t0)]),
      ...extra,
    };
    this.records.push(rec);
    if (this.records.length > this.limit) this.records.splice(0, this.records.length - this.limit);
    this.storage.save(this.records);
    return rec;
  }

  all(): readonly AttemptRecord[] { return this.records; }

  /** Дополнить данные заброса последней записи (итог известен только после проверки штриха). */
  annotateLastCast(extra: Partial<NonNullable<AttemptRecord["cast"]>>): void {
    const last = this.records[this.records.length - 1];
    if (!last?.cast) return;
    last.cast = { ...last.cast, ...extra };
    this.storage.save(this.records);
  }

  clear(): void {
    this.records = [];
    this.storage.save(this.records);
  }

  /** Статистика по размеченным попыткам (где известно задуманное). */
  stats(): { labeled: number; correct: number; wrong: number; missed: number } {
    let labeled = 0, correct = 0, wrong = 0, missed = 0;
    for (const r of this.records) {
      if (!r.expected) continue;
      labeled++;
      if (r.outcome !== 'match') missed++;
      else if (r.recognized === r.expected) correct++;
      else wrong++;
    }
    return { labeled, correct, wrong, missed };
  }

  toJSON(): string {
    return JSON.stringify(this.records);
  }
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
