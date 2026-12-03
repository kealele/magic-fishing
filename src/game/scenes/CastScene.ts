import * as Phaser from 'phaser';
import { BALANCE } from '@core/content/balance';
import { LAKE_FISH } from '@core/content/fish';
import { locationById } from '@core/content/locations';
import { CAST_SIGILS, type CastSigilDef } from '@core/content/sigils';
import { CastAttempt, castBonusTimeSec, castGrade, castSpeedFactor, rollFish, type CastOutcome } from '@core/fishing/cast';
import { contourAccuracy } from '@core/gesture/contour';
import type { Point, Rect } from '@core/gesture/types';
import type { Layout } from '../layout';
import { services } from '../services';
import { THEME, css, textStyle } from '../theme';
import { burst, floatText } from '../view/fx';
import { strokePolyline } from '../view/draw';
import { drawSigilIcon, fitPath } from '../view/sigilIcon';
import { DrawingScene } from './DrawingScene';
import { endTrip, tripTimeUp } from '../flow';
import { Button } from '../ui/Button';

export interface FightSceneData {
  fish: ReturnType<typeof rollFish>;
  cast: CastOutcome;
  timeLimitSec: number;
}

/**
 * ready — фигура показана, таймер стоит; drawing — игрок начал рисовать, таймер идёт; casting — заброс засчитан;
 * leaving — вылазка кончилась (время вышло / «В хаб»), идём к итогам.
 */
type State = 'ready' | 'drawing' | 'casting' | 'leaving';

/** Где кончик удочки (маг стоит на берегу слева). */
export const rodTip = (l: Layout): Point => ({ x: l.draw.x + 16, y: l.waterY - Math.min(90, l.draw.height * 0.12) });

/**
 * Заброс (GAME_CONCEPT п. 5, docs/cast.md): на экране простая фигура, игрок повторяет её одним штрихом.
 * Точность — обводка контура по центру (положение и размер важны).
 * Таймер стартует с первого касания и не останавливается. Результат = точность × (70% + 30% × скорость):
 * скорость только снижает. Результат влияет на время вываживания и на размер/редкость рыбы. Правила — в `CastAttempt` (src/core).
 */
export class CastScene extends DrawingScene {
  private target!: CastSigilDef;
  private state: State = 'ready';
  private attempt!: CastAttempt;
  private ghost!: Phaser.GameObjects.Graphics;
  /** Контур, который нужно обвести: по нему считается точность (экранные координаты). */
  private ghostPts: Point[] = [];
  private ghostRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private side!: Phaser.GameObjects.Graphics;
  private title!: Phaser.GameObjects.Text;
  private targetName!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private watch!: Phaser.GameObjects.Text;
  private hud!: Phaser.GameObjects.Text;
  private gold!: Phaser.GameObjects.Text;
  private line!: Phaser.GameObjects.Graphics;
  /** «В хаб» — закончить вылазку раньше (без штрафа); только пока заброс не начат. */
  private hubBtn!: Button;

  constructor() {
    super('Cast');
  }

  create(): void {
    this.setupDrawing();
    this.state = 'ready';
    this.target = Phaser.Utils.Array.GetRandom(CAST_SIGILS);
    this.attempt = new CastAttempt(this.target.speed);
    this.ghost = this.add.graphics().setAlpha(0);
    this.side = this.add.graphics();
    this.line = this.add.graphics().setDepth(5);
    this.title = this.add.text(0, 0, 'Заброс', textStyle(22, THEME.textDim)).setOrigin(0.5, 0);
    this.targetName = this.add.text(0, 0, this.target.name, textStyle(30, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    this.hint = this.add.text(0, 0, this.target.hint, textStyle(16, THEME.textDim, { align: 'center' })).setOrigin(0.5, 0);
    this.watch = this.add.text(0, 0, '', textStyle(34, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0);
    this.hud = this.add.text(0, 0, 'Повтори фигуру точно и быстро — рисуй в любом месте зоны. Таймер пойдёт с первого касания', textStyle(20, THEME.text));
    this.gold = this.add.text(0, 0, '', textStyle(22, '#ffd36b', { fontStyle: 'bold' })).setOrigin(1, 0);
    this.hubBtn = new Button(this, 0, 0, 'В хаб [H]', () => this.toHub(), { width: 170, height: 44, color: 0xffd36b, key: 'H' });
    this.onLayout(this.layout);
    this.capture.setEnabled(false);
    this.watch.setText('0.0 с').setColor(THEME.textDim);
    this.time.delayedCall(300, () => this.reveal());
  }

  override update(time: number, delta: number): void {
    super.update(time, delta);
    // Время вылазки вышло до начала заброса — новую рыбу уже не ловим (начатый заброс доводится до конца).
    if (this.state === 'ready' && tripTimeUp()) { this.state = 'leaving'; endTrip(this, 'timeout'); return; }
    if (this.state === 'drawing') {
      const ms = this.attempt.elapsedMs(performance.now());
      this.watch.setText(`${(ms / 1000).toFixed(1)} с`).setColor(css(castGrade(castSpeedFactor(ms, this.target.speed)).color));
    }
  }

  protected onLayout(l: Layout): void {
    const s = l.side;
    this.side.clear();
    this.side.fillStyle(THEME.panel, 0.85).fillRoundedRect(s.x, s.y, s.width, s.height, 16);
    this.side.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(s.x, s.y, s.width, s.height, 16);
    const cx = s.x + s.width / 2;
    if (l.portrait) {
      const icon = { x: s.x + 10, y: s.y + 10, width: s.height - 20, height: s.height - 20 };
      drawSigilIcon(this.side, this.target.path, icon, THEME.accent, 1, 3);
      const tx = icon.x + icon.width + (s.width - icon.width) / 2;
      this.title.setPosition(tx, s.y + 10);
      this.targetName.setPosition(tx, s.y + 36);
      this.hint.setPosition(tx, s.y + 76).setWordWrapWidth(s.width - icon.width - 40);
      this.watch.setPosition(tx, s.y + s.height - 52);
    } else {
      const size = Math.min(s.width - 40, s.height * 0.4);
      drawSigilIcon(this.side, this.target.path, { x: cx - size / 2, y: s.y + 60, width: size, height: size }, THEME.accent, 1, 4);
      this.title.setPosition(cx, s.y + 16);
      this.targetName.setPosition(cx, s.y + 70 + size);
      this.hint.setPosition(cx, s.y + 112 + size).setWordWrapWidth(s.width - 30);
      this.watch.setPosition(cx, s.y + s.height - 70);
    }
    const inv = services.inventory;
    if (l.portrait) {
      // телефон: строка «голда · сумка | В хаб», под ней подсказка во всю ширину
      this.hubBtn.setPosition(l.hud.x + l.hud.width - 6 - 85, l.hud.y + 6 + 22);
      this.gold.setText(`${services.gold} зол.
Сумка ${inv.usedCells}/${inv.totalCells}`).setFontSize(17).setAlign('left').setOrigin(0, 0.5).setPosition(l.hud.x + 12, l.hud.y + 28);
      this.hud.setFontSize(14).setPosition(l.hud.x + 12, l.hud.y + 54).setWordWrapWidth(l.hud.width - 24);
    } else {
      this.hubBtn.setPosition(l.hud.x + l.hud.width - 12 - 85, l.hud.y + l.hud.height / 2);
      this.gold.setText(`${services.gold} зол.
Сумка ${inv.usedCells}/${inv.totalCells}`).setFontSize(22).setAlign('right').setOrigin(1, 0).setPosition(l.hud.x + l.hud.width - 12 - 170 - 14, l.hud.y + 10);
      this.hud.setFontSize(20).setPosition(l.hud.x + 12, l.hud.y + 12).setWordWrapWidth(l.hud.width - 330);
    }
    this.drawGhost();
  }

  private drawGhost(): void {
    const d = this.layout.draw;
    const size = Math.min(d.width, d.height) * 0.5;
    this.ghost.clear();
    const r = { x: d.x + d.width / 2 - size / 2, y: d.y + d.height / 2 - size / 2 + d.height * 0.05, width: size, height: size };
    const pts = fitPath(this.target.path, r);
    this.ghostPts = pts;
    this.ghostRect = r;
    this.ghost.lineStyle(26, THEME.accent, 0.06);
    strokePolyline(this.ghost, pts);
    this.ghost.lineStyle(4, THEME.accent, 0.35);
    strokePolyline(this.ghost, pts);
    this.ghost.fillStyle(0xffffff, 0.6).fillCircle(pts[0]!.x, pts[0]!.y, 7);
  }

  private reveal(): void {
    this.capture.setEnabled(true);
    this.tweens.add({ targets: this.ghost, alpha: 1, duration: 200 });
    this.tweens.add({ targets: this.ghost, alpha: 0.55, duration: 700, yoyo: true, repeat: -1, delay: 200 });
  }

  /** Таймер заброса стартует с первого касания (время pointer-события, а не кадра). */
  protected override onStrokeStart(p: Point): void {
    if (this.state === 'casting' || this.state === 'leaving') return;
    this.attempt.beginStroke(p.t ?? performance.now());
    this.state = 'drawing';
    this.hubBtn.setVisible(false);
  }

  /** Вернуться в хаб раньше времени (docs/hub.md): без штрафа, улов в сумке остаётся. */
  private toHub(): void {
    if (this.state !== 'ready') return;
    this.state = 'leaving';
    endTrip(this, 'manual');
  }

  protected onStroke(points: Point[]): void {
    if (this.state !== 'drawing') return;
    const endMs = points[points.length - 1]?.t ?? performance.now();
    // Точность — по показанному контуру (положение и размер важны). Распознаватель — только для подсказок и лога.
    const m = contourAccuracy(points, this.ghostPts, BALANCE.cast.contourZeroDeviation);
    const r = services.recognize('cast', points, this.target.id, {
      cast: { accuracy: round3(m.accuracy), deviation: round3(m.deviation), target: roundRect(this.ghostRect) },
    });
    const otherMatch = r.outcome === 'match' && r.id !== this.target.id;
    const v = this.attempt.submit(m.accuracy, endMs, otherMatch);
    if (v.ok) {
      const o = v.outcome;
      services.log.annotateLastCast({ elapsedMs: Math.round(o.elapsedMs), speed: round3(o.speedFactor), result: round3(o.result), grade: o.grade });
      this.success(points, this.ghostPts, v.outcome);
      return;
    }
    this.strokes.fail(points);
    this.shake.add(0.15);
    const mid = { x: this.layout.draw.x + this.layout.draw.width / 2, y: this.layout.draw.y + this.layout.draw.height * 0.25 };
    const pct = `${Math.round(v.accuracy * 100)}%`;
    const min = `${Math.round(BALANCE.cast.minAccuracy * 100)}%`;
    const sameShape = r.outcome === 'match' && r.id === this.target.id;
    if (v.accuracy >= services.config.nearThreshold) floatText(this, mid.x, mid.y, `Почти: ${pct}, нужно от ${min}`, css(THEME.near), 26);
    else if (sameShape) floatText(this, mid.x, mid.y, `Обводи контур в центре: ${pct}`, css(THEME.near), 24);
    else if (otherMatch) floatText(this, mid.x, mid.y, `Это «${CAST_SIGILS.find((s) => s.id === r.id)?.name}», а нужен «${this.target.name}»`, css(THEME.fail), 22);
    else floatText(this, mid.x, mid.y, `Не похоже: ${pct}`, css(THEME.fail), 24);
  }

  private success(drawn: Point[], snapped: Point[], cast: CastOutcome): void {
    this.state = 'casting';
    this.capture.setEnabled(false);
    this.tweens.killTweensOf(this.ghost);
    this.tweens.add({ targets: this.ghost, alpha: 0, duration: 200 });
    services.trip?.recordCast();
    const q = cast.result;
    const grade = castGrade(q);
    const c = this.strokes.snap(drawn, snapped, THEME.accent);
    burst(this, c.x, c.y, THEME.accent, 24, 260);
    this.shake.add(0.25);
    this.watch.setText(`${(cast.elapsedMs / 1000).toFixed(2)} с`).setColor(css(castGrade(cast.speedFactor).color));
    this.hint
      .setText(
        `Точность ${Math.round(cast.accuracy * 100)}%\nВремя ${(cast.elapsedMs / 1000).toFixed(2)} с` +
          (cast.speedMultiplier < 0.995 ? ` (−${Math.round((1 - cast.speedMultiplier) * 100)}%)` : '') +
          (cast.attempts > 1 ? `\nПопыток: ${cast.attempts}` : '') +
          `\nРезультат ${Math.round(q * 100)}%` +
          (cast.bonus > 0 ? '' : '\nБез бонуса'),
      )
      .setColor(THEME.text);
    floatText(this, c.x, c.y - 40, `${grade.label} ${Math.round(q * 100)}%`, css(grade.color), 32, 80);
    // Бонус (время и шанс редкой рыбы) зависит от оценки: «Отличный» +8 с, «Хороший» +2.5…4 с, ниже — нет.
    const bonus = castBonusTimeSec(cast.bonus);
    const bonusText = bonus > 0 ? `+${bonus.toFixed(1)} с на вываживание` : 'Без бонуса к вываживанию';
    floatText(this, c.x, c.y + 10, bonusText, css(THEME.accent), 20, 50);
    this.throwBobber(q, () => {
      const pool = locationById(services.trip?.locationId ?? '')?.fish ?? LAKE_FISH;
      const fish = rollFish(pool, cast.fishQuality, Math.random);
      const data: FightSceneData = { fish, cast, timeLimitSec: BALANCE.fight.baseTimeSec + bonus };
      this.scene.start('Fight', data);
    });
  }

  /** Поплавок летит по дуге: чем лучше заброс, тем дальше. Затем поклёвка. */
  private throwBobber(q: number, onBite: () => void): void {
    const l = this.layout;
    const tip = rodTip(l);
    const land = { x: l.draw.x + l.draw.width * (0.3 + 0.55 * q), y: l.waterY + 4 };
    const bob = this.add.container(tip.x, tip.y).setDepth(6);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillCircle(0, -4, 7);
    g.fillStyle(0xff4d4d, 1).fillCircle(0, 4, 7);
    bob.add(g);
    const p = { t: 0 };
    const peak = Math.min(tip.y, land.y) - l.draw.height * 0.25;
    this.tweens.add({
      targets: p, t: 1, duration: 650, ease: 'Sine.Out',
      onUpdate: () => {
        const t = p.t;
        bob.x = Phaser.Math.Linear(tip.x, land.x, t);
        bob.y = (1 - t) * (1 - t) * tip.y + 2 * (1 - t) * t * peak + t * t * land.y;
        this.drawLine(tip, bob);
      },
      onComplete: () => {
        burst(this, land.x, land.y, 0x9fe8ff, 12, 120);
        this.time.delayedCall(650, () => {
          floatText(this, land.x, land.y - 40, 'Клюёт!', '#ffe066', 34, 50);
          this.tweens.add({ targets: bob, y: land.y + 14, duration: 90, yoyo: true, repeat: 3, onUpdate: () => this.drawLine(tip, bob) });
          this.time.delayedCall(800, onBite);
        });
      },
    });
  }

  private drawLine(tip: Point, bob: { x: number; y: number }): void {
    this.line.clear().lineStyle(1.5, 0xdfefff, 0.7).lineBetween(tip.x, tip.y, bob.x, bob.y);
  }
}

const round3 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : -1);
const roundRect = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });
