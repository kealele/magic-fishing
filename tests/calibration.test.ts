import { describe, expect, it } from 'vitest';
import { CAST_SIGILS, FIGHT_SIGILS, type SigilDef } from '../src/core/content/sigils';
import { RECOGNIZER_PRESETS, SigilRecognizer, type RecognizerPreset } from '../src/core/gesture/recognizer';
import { DISTRACTORS, SLOPPY_LEVELS, sloppyStroke, type SloppyOptions } from '../src/core/gesture/synthetic';
import { mulberry32 } from '../src/core/util/rng';

/**
 * Калибровка погрешности на синтетических кривых штрихах (CLAUDE.md, п. 3):
 *  - честные попытки должны проходить (~95%),
 *  - неправильное заклинание (путаница) — почти никогда (≤1%),
 *  - фигуры-«не сигилы» не должны срабатывать часто.
 * Печатает матрицу путаницы: строки — что рисовали, столбцы — что распознано.
 */
const SAMPLES = 150;

interface Stats {
  hit: number;
  wrong: number;
  miss: number;
  total: number;
  matrix: Map<string, Map<string, number>>;
}

function evaluate(set: SigilDef[], preset: RecognizerPreset, level: SloppyOptions, seed = 42): Stats {
  const rec = new SigilRecognizer(set, RECOGNIZER_PRESETS[preset]);
  const rng = mulberry32(seed);
  const matrix = new Map<string, Map<string, number>>();
  let hit = 0, wrong = 0, miss = 0;
  for (const s of set) {
    const row = new Map<string, number>();
    matrix.set(s.id, row);
    for (let i = 0; i < SAMPLES; i++) {
      const r = rec.recognize(sloppyStroke(s.path, s.closed, rng, level));
      const key = r.outcome === 'match' ? r.id! : `(${r.outcome})`;
      row.set(key, (row.get(key) ?? 0) + 1);
      if (r.outcome === 'match' && r.id === s.id) hit++;
      else if (r.outcome === 'match') wrong++;
      else miss++;
    }
  }
  return { hit, wrong, miss, total: set.length * SAMPLES, matrix };
}

function falsePositives(set: SigilDef[], preset: RecognizerPreset, seed = 7): { rate: number; by: Record<string, string> } {
  const rec = new SigilRecognizer(set, RECOGNIZER_PRESETS[preset]);
  const rng = mulberry32(seed);
  let fp = 0, total = 0;
  const by: Record<string, string> = {};
  for (const [name, d] of Object.entries(DISTRACTORS)) {
    const counts = new Map<string, number>();
    for (let i = 0; i < SAMPLES; i++) {
      const r = rec.recognize(sloppyStroke(d.path, d.closed, rng, SLOPPY_LEVELS.normal));
      total++;
      if (r.outcome === 'match') { fp++; counts.set(r.id!, (counts.get(r.id!) ?? 0) + 1); }
    }
    by[name] = [...counts].map(([k, v]) => `${k}:${v}`).join(' ') || '—';
  }
  return { rate: fp / total, by };
}

function printMatrix(title: string, s: Stats): void {
  const lines = [`\n${title}: верно ${((100 * s.hit) / s.total).toFixed(1)}%, путаница ${((100 * s.wrong) / s.total).toFixed(1)}%, не распознано ${((100 * s.miss) / s.total).toFixed(1)}%`];
  for (const [id, row] of s.matrix) lines.push(`  ${id.padEnd(12)} → ${[...row].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('  ')}`);
  console.log(lines.join('\n'));
}

describe.each([
  ['Заброс', CAST_SIGILS],
  ['Вываживание', FIGHT_SIGILS],
] as const)('Калибровка: %s', (title, set) => {
  it('нормальный пресет: аккуратные и обычные штрихи', () => {
    const neat = evaluate(set, 'normal', SLOPPY_LEVELS.neat);
    const normal = evaluate(set, 'normal', SLOPPY_LEVELS.normal);
    const sloppy = evaluate(set, 'normal', SLOPPY_LEVELS.sloppy);
    printMatrix(`${title} / normal / аккуратно`, neat);
    printMatrix(`${title} / normal / обычно`, normal);
    printMatrix(`${title} / normal / небрежно`, sloppy);
    expect(neat.hit / neat.total).toBeGreaterThan(0.98);
    expect(normal.hit / normal.total).toBeGreaterThan(0.95);
    expect(normal.wrong / normal.total).toBeLessThan(0.01);
    expect(sloppy.wrong / sloppy.total).toBeLessThan(0.02);
  });

  it('ложные срабатывания на фигурах-не-сигилах', () => {
    const fp = falsePositives(set, 'normal');
    console.log(`\n${title} / ложные срабатывания: ${(fp.rate * 100).toFixed(1)}%`, fp.by);
    // На забросе засчитывается только показанная фигура, поэтому там это справочная цифра.
    // На вываживании основной источник — «8», которая честно похожа на песочные часы (Лёд).
    if (set === FIGHT_SIGILS) expect(fp.rate).toBeLessThan(0.25);
  });

  it('пресеты: мягкий пропускает больше, строгий — меньше', () => {
    const soft = evaluate(set, 'soft', SLOPPY_LEVELS.sloppy);
    const strict = evaluate(set, 'strict', SLOPPY_LEVELS.sloppy);
    printMatrix(`${title} / soft / небрежно`, soft);
    printMatrix(`${title} / strict / небрежно`, strict);
    expect(soft.hit).toBeGreaterThanOrEqual(strict.hit);
  });
});
