import { extractFeatures, type StrokeFeatures } from './features';
import { degToRad, normalize, pathDistance, radToDeg, resample, rotate } from './geometry';
import type { Point } from './types';

/**
 * Описание формы сигила для распознавателя. Ничего не знает о заклинаниях и игре.
 */
export interface SigilShape {
  id: string;
  /** Идеальная форма (один штрих). */
  path: Point[];
  /** Замкнутая фигура: старт в любой точке контура, проверка замкнутости. */
  closed: boolean;
  /** Ожидаемое число углов (для замкнутых — по контуру). Не задано — проверка углов отключена (плавные формы). */
  corners?: number;
  /** Принимать зеркальное отражение (например, спираль в обе стороны). */
  allowMirror?: boolean;
}

/** Настройки погрешности. Все пороги — в долях от «идеала» (score 1.0 = точное совпадение). */
export interface RecognizerConfig {
  /** Число точек ресэмплинга. */
  resampleCount: number;
  /** Допуск поворота ±градусов. Большой допуск путает V и ^, квадрат и ромб. */
  rotationRangeDeg: number;
  /** Сколько стартовых точек перебирать для замкнутых фигур. */
  closedStartOffsets: number;
  /** Зона 1: «чистый» рисунок — засчитываем при отрыве ≥ cleanMargin. */
  cleanThreshold: number;
  cleanMargin: number;
  /** Зона 2: «кривой» рисунок — засчитываем, только если он явно лучше остальных (отрыв ≥ roughMargin). */
  roughThreshold: number;
  roughMargin: number;
  /** Ниже порога распознавания, но выше этого — «почти», показываем подсказку. */
  nearThreshold: number;
  /** Минимальная длина штриха в пикселях (защита от случайных кликов). */
  minPathLengthPx: number;
  /** Включить жёсткие проверки признаков (замкнутость, углы). */
  useFeatureGates: boolean;
  /** Замкнутый сигил: разрыв старт–конец / диагональ должен быть не больше. */
  closedMaxGap: number;
  /** Открытый сигил: разрыв старт–конец / диагональ должен быть не меньше. */
  openMinGap: number;
  /** Допуск по числу углов ±. */
  cornerTolerance: number;
  /** Порог поворота (°) для подсчёта угла. */
  cornerAngleDeg: number;
  /**
   * Масштаб дистанции формы: score = 1 − d / shapeDistanceScale.
   * Меньше — оценки «растянуты» сильнее (в оригинальном $1 — половина диагонали, ≈0.707).
   */
  shapeDistanceScale: number;
}

/**
 * Пресеты строгости. Значения порогов подобраны перебором на синтетических штрихах
 * (tests/calibration.test.ts): score здесь в шкале shapeDistanceScale = 0.35,
 * поэтому «свой» небрежный сигил обычно 0.6–0.85, чужой — 0.2–0.5.
 */
export const RECOGNIZER_PRESETS = {
  soft: {
    resampleCount: 64, rotationRangeDeg: 30, closedStartOffsets: 16, shapeDistanceScale: 0.35,
    cleanThreshold: 0.6, cleanMargin: 0.05, roughThreshold: 0.45, roughMargin: 0.12, nearThreshold: 0.35,
    minPathLengthPx: 50, useFeatureGates: true, closedMaxGap: 0.4, openMinGap: 0.12, cornerTolerance: 2, cornerAngleDeg: 45,
  },
  normal: {
    resampleCount: 64, rotationRangeDeg: 25, closedStartOffsets: 16, shapeDistanceScale: 0.35,
    cleanThreshold: 0.65, cleanMargin: 0.08, roughThreshold: 0.5, roughMargin: 0.18, nearThreshold: 0.4,
    minPathLengthPx: 60, useFeatureGates: true, closedMaxGap: 0.3, openMinGap: 0.15, cornerTolerance: 1, cornerAngleDeg: 45,
  },
  strict: {
    resampleCount: 64, rotationRangeDeg: 20, closedStartOffsets: 16, shapeDistanceScale: 0.35,
    cleanThreshold: 0.72, cleanMargin: 0.12, roughThreshold: 0.6, roughMargin: 0.25, nearThreshold: 0.45,
    minPathLengthPx: 70, useFeatureGates: true, closedMaxGap: 0.22, openMinGap: 0.2, cornerTolerance: 1, cornerAngleDeg: 45,
  },
} as const satisfies Record<string, RecognizerConfig>;

export type RecognizerPreset = keyof typeof RECOGNIZER_PRESETS;
export const DEFAULT_RECOGNIZER_CONFIG: RecognizerConfig = { ...RECOGNIZER_PRESETS.normal };

export type Outcome = 'match' | 'near' | 'reject';

export interface CandidateScore {
  id: string;
  /** Похожесть 0..1 по лучшему варианту шаблона и повороту в пределах допуска. */
  score: number;
  /** Причина отсева жёсткими проверками; null — прошёл. */
  gate: string | null;
  /** Поворот штриха относительно шаблона, при котором достигнут score. */
  rotationDeg: number;
  /** Шаблон, к которому «защёлкивается» штрих, — в экранных координатах штриха. */
  snapped: Point[];
}

export interface RecognitionResult {
  outcome: Outcome;
  /** Распознанный сигил (match) или ближайший (near). */
  id: string | null;
  score: number;
  /** Отрыв лучшего прошедшего кандидата от второго. */
  margin: number;
  /** Человекочитаемая причина решения — для отладки и лога. */
  reason: string;
  features: StrokeFeatures | null;
  /** Все кандидаты, по убыванию score. */
  candidates: CandidateScore[];
}

interface Variant {
  points: Point[];
}

interface PreparedSigil {
  shape: SigilShape;
  variants: Variant[];
}

const PHI = 0.5 * (-1 + Math.sqrt(5));

/**
 * Распознаватель одиночного штриха: $1 Unistroke (Wobbrock et al.) с доработками под игру:
 *  - равномерное масштабирование (без растяжения до квадрата);
 *  - частичная инвариантность к повороту: поиск только в ±rotationRangeDeg (без «indicative angle»);
 *  - инвариантность к направлению и точке старта — через варианты шаблона;
 *  - двухзонный порог + обязательный отрыв от второго кандидата;
 *  - жёсткие проверки признаков (замкнутость, число углов).
 * Чистый TypeScript без зависимостей от движка.
 */
export class SigilRecognizer {
  private config: RecognizerConfig;
  private sigils: PreparedSigil[] = [];
  private readonly shapes: SigilShape[];

  constructor(shapes: readonly SigilShape[], config: Partial<RecognizerConfig> = {}) {
    this.shapes = [...shapes];
    this.config = { ...DEFAULT_RECOGNIZER_CONFIG, ...config };
    this.prepare();
  }

  getConfig(): Readonly<RecognizerConfig> {
    return this.config;
  }

  setConfig(patch: Partial<RecognizerConfig>): void {
    const needsRebuild =
      (patch.resampleCount !== undefined && patch.resampleCount !== this.config.resampleCount) ||
      (patch.closedStartOffsets !== undefined && patch.closedStartOffsets !== this.config.closedStartOffsets);
    this.config = { ...this.config, ...patch };
    if (needsRebuild) this.prepare();
  }

  get ids(): string[] {
    return this.shapes.map((s) => s.id);
  }

  private prepare(): void {
    const n = this.config.resampleCount;
    this.sigils = this.shapes.map((shape) => {
      const bases: Point[][] = [shape.path];
      if (shape.allowMirror) bases.push(shape.path.map((p) => ({ x: -p.x, y: p.y })));
      const variants: Variant[] = [];
      for (const base of bases) {
        const r = resample(base, n);
        const orders: Point[][] = [];
        if (shape.closed) {
          const loop = r.slice(0, n - 1);
          const m = loop.length;
          const offsets = Math.max(1, this.config.closedStartOffsets);
          for (let k = 0; k < offsets; k++) {
            const start = Math.round((k * m) / offsets);
            const rotated = [...loop.slice(start), ...loop.slice(0, start)];
            rotated.push({ ...rotated[0]! });
            orders.push(rotated);
          }
        } else {
          orders.push(r);
        }
        for (const o of orders) {
          variants.push({ points: normalize(o, n).points });
          variants.push({ points: normalize([...o].reverse(), n).points });
        }
      }
      return { shape, variants };
    });
  }

  recognize(stroke: readonly Point[]): RecognitionResult {
    const cfg = this.config;
    if (stroke.length < 2) return this.empty('Слишком короткий штрих');
    const features = extractFeatures(stroke, { n: cfg.resampleCount, window: Math.max(2, Math.round(cfg.resampleCount / 16)), angleDeg: cfg.cornerAngleDeg });
    if (features.pathLength < cfg.minPathLengthPx) return { ...this.empty(`Штрих короче ${cfg.minPathLengthPx}px`), features };

    const cand = normalize(stroke, cfg.resampleCount);
    const range = degToRad(cfg.rotationRangeDeg);

    const candidates: CandidateScore[] = this.sigils.map(({ shape, variants }) => {
      let bestD = Infinity;
      let bestTheta = 0;
      let bestVariant = variants[0]!;
      for (const v of variants) {
        const { d, theta } = distanceAtBestAngle(cand.points, v.points, -range, range, degToRad(2));
        if (d < bestD) { bestD = d; bestTheta = theta; bestVariant = v; }
      }
      const score = Math.max(0, 1 - bestD / cfg.shapeDistanceScale);
      // Шаблон в координатах штриха: штрих поворачивали на theta, значит шаблон — на −theta.
      const snapped = rotate(bestVariant.points, -bestTheta).map((p) => ({
        x: p.x * cand.scale + cand.center.x,
        y: p.y * cand.scale + cand.center.y,
      }));
      return { id: shape.id, score, gate: cfg.useFeatureGates ? gate(shape, features, cfg) : null, rotationDeg: radToDeg(bestTheta), snapped };
    });
    candidates.sort((a, b) => b.score - a.score);

    const passed = candidates.filter((c) => c.gate === null);
    const best = passed[0];
    const top = candidates[0]!;
    if (!best) {
      return this.decideNear(top, features, candidates, `Отсеяно проверками: ${top.gate ?? ''}`);
    }
    // Отрыв — от второго кандидата среди прошедших проверки: отсеянный признаками сигил
    // не может ни сработать, ни помешать.
    const second = passed[1];
    const margin = best.score - (second?.score ?? 0);

    if (best.score >= cfg.cleanThreshold && margin >= cfg.cleanMargin) {
      return { outcome: 'match', id: best.id, score: best.score, margin, reason: 'Чистый рисунок', features, candidates };
    }
    if (best.score >= cfg.roughThreshold && margin >= cfg.roughMargin) {
      return { outcome: 'match', id: best.id, score: best.score, margin, reason: 'Кривой, но однозначный', features, candidates };
    }
    const why =
      best.score < cfg.roughThreshold
        ? `Сходство ${best.score.toFixed(2)} ниже порога ${cfg.roughThreshold}`
        : `Неоднозначно: отрыв ${margin.toFixed(2)} от «${second?.id ?? '—'}»`;
    return this.decideNear(best, features, candidates, why, margin);
  }

  private decideNear(c: CandidateScore, features: StrokeFeatures, candidates: CandidateScore[], reason: string, margin = 0): RecognitionResult {
    const near = c.score >= this.config.nearThreshold;
    return { outcome: near ? 'near' : 'reject', id: near ? c.id : null, score: c.score, margin, reason, features, candidates };
  }

  private empty(reason: string): RecognitionResult {
    return { outcome: 'reject', id: null, score: 0, margin: 0, reason, features: null, candidates: [] };
  }
}

function gate(shape: SigilShape, f: StrokeFeatures, cfg: RecognizerConfig): string | null {
  if (shape.closed && f.gap > cfg.closedMaxGap) return `не замкнут (разрыв ${f.gap.toFixed(2)})`;
  if (!shape.closed && f.gap < cfg.openMinGap) return `замкнут, а нужен открытый (разрыв ${f.gap.toFixed(2)})`;
  if (shape.corners !== undefined) {
    const got = shape.closed ? f.cornersClosed : f.cornersOpen;
    // Если у фигуры есть углы, хотя бы один должен найтись: иначе прямая линия сойдёт за галочку.
    const tooFew = shape.corners > 0 && got === 0;
    if (tooFew || Math.abs(got - shape.corners) > cfg.cornerTolerance) return `углов ${got}, нужно ${shape.corners}±${cfg.cornerTolerance}`;
  }
  return null;
}

/** Golden Section Search минимальной дистанции по углу поворота штриха в [a, b] (из $1). */
function distanceAtBestAngle(points: Point[], tmpl: Point[], a: number, b: number, threshold: number): { d: number; theta: number } {
  let x1 = PHI * a + (1 - PHI) * b;
  let f1 = pathDistance(rotate(points, x1), tmpl);
  let x2 = (1 - PHI) * a + PHI * b;
  let f2 = pathDistance(rotate(points, x2), tmpl);
  while (Math.abs(b - a) > threshold) {
    if (f1 < f2) {
      b = x2; x2 = x1; f2 = f1;
      x1 = PHI * a + (1 - PHI) * b;
      f1 = pathDistance(rotate(points, x1), tmpl);
    } else {
      a = x1; x1 = x2; f1 = f2;
      x2 = (1 - PHI) * a + PHI * b;
      f2 = pathDistance(rotate(points, x2), tmpl);
    }
  }
  return f1 < f2 ? { d: f1, theta: x1 } : { d: f2, theta: x2 };
}
