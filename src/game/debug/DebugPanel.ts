import { FIGHT_SIGILS } from '@core/content/sigils';
import { RECOGNIZER_PRESETS, type RecognitionResult, type RecognizerConfig, type RecognizerPreset } from '@core/gesture/recognizer';
import type { Services } from '../services';

interface Slider {
  key: keyof RecognizerConfig;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: Slider[] = [
  { key: 'cleanThreshold', label: 'Порог «чистого» рисунка', min: 0.3, max: 0.95, step: 0.01 },
  { key: 'cleanMargin', label: 'Отрыв для чистого', min: 0, max: 0.4, step: 0.01 },
  { key: 'roughThreshold', label: 'Порог «кривого» рисунка', min: 0.2, max: 0.9, step: 0.01 },
  { key: 'roughMargin', label: 'Отрыв для кривого', min: 0, max: 0.5, step: 0.01 },
  { key: 'nearThreshold', label: 'Порог «почти»', min: 0, max: 0.9, step: 0.01 },
  { key: 'rotationRangeDeg', label: 'Допуск наклона, °', min: 0, max: 60, step: 1 },
  { key: 'closedMaxGap', label: 'Макс. разрыв замкнутой', min: 0.05, max: 0.8, step: 0.01 },
  { key: 'openMinGap', label: 'Мин. разрыв открытой', min: 0, max: 0.5, step: 0.01 },
  { key: 'cornerTolerance', label: 'Допуск по углам ±', min: 0, max: 4, step: 1 },
  { key: 'cornerAngleDeg', label: 'Порог угла, °', min: 20, max: 90, step: 1 },
  { key: 'minPathLengthPx', label: 'Мин. длина штриха, px', min: 10, max: 200, step: 5 },
];

const CSS = `
#dbg-toggle{position:fixed;left:6px;top:50%;opacity:.7;z-index:20;width:40px;height:40px;border-radius:10px;border:1px solid #2f6a8a;background:#0b2233cc;color:#9fe8ff;font-size:20px;cursor:pointer}
#dbg{position:fixed;left:52px;top:10px;z-index:20;width:340px;max-height:calc(100vh - 20px);overflow:auto;background:#06141fef;border:1px solid #2f6a8a;border-radius:12px;color:#d8ecf7;font:13px system-ui,sans-serif;padding:12px;display:none}
#dbg h3{margin:10px 0 6px;font-size:13px;color:#9fe8ff;text-transform:uppercase;letter-spacing:.05em}
#dbg label{display:grid;grid-template-columns:1fr 54px;gap:2px 8px;align-items:center;margin:4px 0}
#dbg input[type=range]{grid-column:1/3;width:100%}
#dbg select,#dbg button{background:#0b2233;color:#d8ecf7;border:1px solid #2f6a8a;border-radius:6px;padding:4px 8px;font:inherit;cursor:pointer}
#dbg table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
#dbg td{padding:2px 4px;border-bottom:1px solid #12344a}
#dbg .ok{color:#9dff9d}#dbg .bad{color:#ff8a8a}#dbg .mid{color:#ffd36b}#dbg .dim{color:#7d9db0}
#dbg .row{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
`;

/**
 * Отладочная панель (кнопка ⚙ или клавиша `): настройка погрешности на лету,
 * оценки всех кандидатов по последнему штриху, разметка попыток и экспорт лога для калибровки.
 */
export class DebugPanel {
  private readonly root: HTMLDivElement;
  private readonly last: HTMLDivElement;
  private readonly logInfo: HTMLDivElement;
  private readonly inputs = new Map<keyof RecognizerConfig, { range: HTMLInputElement; out: HTMLElement }>();

  constructor(private readonly s: Services) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);

    const toggle = document.createElement('button');
    toggle.id = 'dbg-toggle';
    toggle.title = 'Настройки распознавания (`)';
    toggle.textContent = '⚙';
    toggle.onclick = () => this.toggle();
    document.body.append(toggle);

    this.root = document.createElement('div');
    this.root.id = 'dbg';
    this.root.innerHTML = `
      <h3>Строгость</h3>
      <div class="row">
        <select id="dbg-preset"><option value="">— пресет —</option><option value="soft">Мягко</option><option value="normal">Нормально</option><option value="strict">Строго</option></select>
        <button id="dbg-reset">Сброс</button>
      </div>
      <label><span><input type="checkbox" id="dbg-gates"> Жёсткие проверки (замкнутость, углы)</span></label>
      <div id="dbg-sliders"></div>
      <h3>Последний штрих</h3>
      <div id="dbg-last" class="dim">Нарисуй что-нибудь</div>
      <h3>Разметка и лог</h3>
      <div class="row"><span>Я рисую:</span><select id="dbg-label"><option value="">— не размечать —</option>${FIGHT_SIGILS.map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</select></div>
      <div id="dbg-log" class="dim"></div>
      <div class="row"><button id="dbg-export">Скачать лог (JSON)</button><button id="dbg-clear">Очистить лог</button></div>
      <h3>Вываживание</h3>
      <div class="row"><button id="dbg-time">+10 с</button></div>
      <h3>Вылазка</h3>
      <div class="row"><button id="dbg-trip">−60 с</button><button id="dbg-trip-end">Время вышло</button></div>
      <h3>Локации</h3>
      <div class="row"><button id="dbg-gold">+1000 зол.</button><button id="dbg-lvl-up">Ур. +1</button><button id="dbg-lvl-down">Ур. −1</button></div>
      <div class="row"><button id="dbg-loc-reset">Закрыть локации, забыть уловы</button></div>
      <div class="dim">Уровень не сохраняется. Пристань перерисуется при следующем открытии.</div>`;
    document.body.append(this.root);

    const sl = this.root.querySelector<HTMLDivElement>('#dbg-sliders')!;
    for (const d of SLIDERS) {
      const label = document.createElement('label');
      label.innerHTML = `<span>${d.label}</span><b></b><input type="range" min="${d.min}" max="${d.max}" step="${d.step}">`;
      const range = label.querySelector('input')!;
      const out = label.querySelector('b')!;
      range.oninput = () => this.s.setConfig({ [d.key]: Number(range.value) });
      this.inputs.set(d.key, { range, out });
      sl.append(label);
    }
    this.last = this.root.querySelector('#dbg-last')!;
    this.logInfo = this.root.querySelector('#dbg-log')!;

    const preset = this.root.querySelector<HTMLSelectElement>('#dbg-preset')!;
    preset.onchange = () => {
      if (preset.value) this.s.setConfig({ ...RECOGNIZER_PRESETS[preset.value as RecognizerPreset] });
      preset.value = '';
    };
    this.root.querySelector<HTMLButtonElement>('#dbg-reset')!.onclick = () => this.s.resetConfig();
    const gates = this.root.querySelector<HTMLInputElement>('#dbg-gates')!;
    gates.onchange = () => this.s.setConfig({ useFeatureGates: gates.checked });
    const lbl = this.root.querySelector<HTMLSelectElement>('#dbg-label')!;
    lbl.onchange = () => { this.s.labelSigil = lbl.value || null; };
    this.root.querySelector<HTMLButtonElement>('#dbg-export')!.onclick = () => this.export();
    this.root.querySelector<HTMLButtonElement>('#dbg-clear')!.onclick = () => { this.s.log.clear(); this.renderLog(); };
    this.root.querySelector<HTMLButtonElement>('#dbg-time')!.onclick = () => this.s.currentFight?.addTime(10);
    this.root.querySelector<HTMLButtonElement>('#dbg-trip')!.onclick = () => this.s.trip?.advance(60_000);
    this.root.querySelector<HTMLButtonElement>('#dbg-trip-end')!.onclick = () => this.s.trip?.advance(this.s.trip.remainingMs);
    this.root.querySelector<HTMLButtonElement>('#dbg-gold')!.onclick = () => this.s.addGold(1000);
    this.root.querySelector<HTMLButtonElement>('#dbg-lvl-up')!.onclick = () => { this.s.character.level++; };
    this.root.querySelector<HTMLButtonElement>('#dbg-lvl-down')!.onclick = () => { this.s.character.level = Math.max(1, this.s.character.level - 1); };
    this.root.querySelector<HTMLButtonElement>('#dbg-loc-reset')!.onclick = () => this.s.resetLocations();

    window.addEventListener('keydown', (e) => { if (e.key === '`' || e.key === 'ё') this.toggle(); });
    s.onConfig.on(() => this.renderConfig());
    s.onAttempt.on(({ result }) => { this.renderLast(result); this.renderLog(); });
    this.renderConfig();
    this.renderLog();
  }

  private toggle(): void {
    this.root.style.display = this.root.style.display === 'block' ? 'none' : 'block';
  }

  private renderConfig(): void {
    const c = this.s.config;
    for (const [key, { range, out }] of this.inputs) {
      range.value = String(c[key]);
      out.textContent = String(c[key]);
    }
    this.root.querySelector<HTMLInputElement>('#dbg-gates')!.checked = c.useFeatureGates;
  }

  private renderLast(r: RecognitionResult): void {
    const cls = r.outcome === 'match' ? 'ok' : r.outcome === 'near' ? 'mid' : 'bad';
    const f = r.features;
    const rows = r.candidates.map((c) => `<tr><td>${c.id}</td><td>${c.score.toFixed(3)}</td><td class="${c.gate ? 'bad' : 'dim'}">${c.gate ?? `${c.rotationDeg.toFixed(0)}°`}</td></tr>`).join('');
    this.last.innerHTML = `
      <div class="${cls}"><b>${r.outcome.toUpperCase()}</b> ${r.id ?? ''} · score ${r.score.toFixed(3)} · отрыв ${r.margin.toFixed(3)}</div>
      <div class="dim">${r.reason}</div>
      ${f ? `<div class="dim">длина ${f.pathLength.toFixed(0)}px · разрыв ${f.gap.toFixed(2)} · углы ${f.cornersOpen}/${f.cornersClosed} (откр./замкн.)</div>` : ''}
      <table>${rows}</table>`;
  }

  private renderLog(): void {
    const st = this.s.log.stats();
    const pct = (v: number) => (st.labeled ? `${((100 * v) / st.labeled).toFixed(0)}%` : '—');
    this.logInfo.innerHTML = `Попыток в логе: ${this.s.log.all().length}. Размечено: ${st.labeled} —
      <span class="ok">верно ${pct(st.correct)}</span>, <span class="bad">не то ${pct(st.wrong)}</span>, <span class="mid">не распознано ${pct(st.missed)}</span>`;
  }

  private export(): void {
    const blob = new Blob([this.s.log.toJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sigil-attempts-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
