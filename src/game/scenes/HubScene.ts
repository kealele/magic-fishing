import * as Phaser from 'phaser';
import { BUILDINGS, type BuildingId } from '@core/content/buildings';
import { services } from '../services';
import { THEME, textStyle } from '../theme';
import { Button } from '../ui/Button';
import { drawBuilding, fillPoly } from '../hub/buildingArt';
import type { BuildingSceneData } from './BuildingScene';
import type { InventorySceneData } from './InventoryScene';

/** Минимальная ширина деревни; экран уже (телефон в портрете) — панорама листается пальцем. */
const MIN_WORLD_W = 980;
/** Где стоят здания — доли ширины деревни, слева направо (порядок — BUILDINGS). */
const SLOT: Record<BuildingId, number> = { tower: 0.13, shop: 0.35, board: 0.56, pier: 0.83 };
/** С какой доли ширины начинается вода. */
const WATER_FROM = 0.71;

/**
 * Хаб — деревня магов-рыболовов (docs/hub.md): панорама сбоку как в Darkest Dungeon.
 * Здания открываются окном поверх хаба (BuildingScene), сумка — оверлеем (InventoryScene, режим bag).
 * Сверху HUD: уровень и экспа (пока заглушка), голда, кнопка «Сумка».
 */
export class HubScene extends Phaser.Scene {
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private waves!: Phaser.GameObjects.Graphics;
  private glows: Array<{ img: Phaser.GameObjects.Image; base: number; phase: number }> = [];
  private hudLevel!: Phaser.GameObjects.Text;
  private hudGold!: Phaser.GameObjects.Text;
  private hudBag!: Phaser.GameObjects.Text;
  private hint: Phaser.GameObjects.Text | null = null;
  private world = { width: 0, waterX: 0, waterY: 0, u: 0 };
  private t = 0;
  private hudKey = '';
  /** Панорама листается: нажатие → перетаскивание не открывает здание. */
  private pan: { x: number; scroll: number } | null = null;
  private panned = false;

  constructor() {
    super('Hub');
  }

  create(): void {
    this.build();
    const onResize = () => this.build();
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    const cam = this.cameras.main;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.pan = { x: p.x, scroll: cam.scrollX }; this.panned = false; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.pan || !p.isDown) return;
      const dx = p.x - this.pan.x;
      if (Math.abs(dx) > 8) this.panned = true;
      if (this.panned) { cam.scrollX = this.pan.scroll - dx; this.hideHint(); }
    });
    this.input.on('pointerup', () => { this.pan = null; });
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => { cam.scrollX += dx + dy; this.hideHint(); });

    const keys: Array<[string, () => void]> = [
      ['I', () => this.openBag()],
      ...BUILDINGS.map((b, i): [string, () => void] => [['ONE', 'TWO', 'THREE', 'FOUR'][i]!, () => this.open(b.id)]),
    ];
    for (const [k, fn] of keys) this.input.keyboard?.on(`keydown-${k}`, () => { if (!this.overlayOpen()) fn(); });
  }

  override update(_: number, delta: number): void {
    this.t += delta / 1000;
    const { waterX, waterY, width } = this.world;
    const g = this.waves;
    g.clear();
    for (let k = 0; k < 3; k++) {
      g.lineStyle(2, 0x9fe8ff, 0.2 - k * 0.05);
      g.beginPath();
      for (let x = waterX; x <= width + 12; x += 12) {
        const y = waterY + 6 + k * 12 + Math.sin(x * 0.03 + this.t * (1.3 + k * 0.4)) * (2 + k);
        if (x === waterX) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokePath();
    }
    for (const l of this.glows) l.img.setAlpha(l.base * (0.8 + 0.2 * Math.sin(this.t * 3.1 + l.phase) * Math.sin(this.t * 1.7 + l.phase * 2)));
    this.refreshHud();
  }

  private overlayOpen(): boolean {
    return this.scene.isActive('Building') || this.scene.isActive('Inventory');
  }

  private open(id: BuildingId): void {
    if (this.overlayOpen()) return;
    const data: BuildingSceneData = { id };
    this.scene.launch('Building', data);
  }

  private openBag(): void {
    if (this.overlayOpen()) return;
    const data: InventorySceneData = { mode: 'bag' };
    this.scene.launch('Inventory', data);
  }

  // ───────────────────────── раскладка ─────────────────────────

  private build(): void {
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    this.glows = [];
    this.hint = null;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.dyn.push(o); return o; };
    const W = this.scale.width, H = this.scale.height;
    const portrait = H > W * 1.1;
    const m = Math.round(Math.max(8, Math.min(W, H) * 0.015));
    const hudH = portrait ? 92 : 76;
    const worldW = Math.max(W, MIN_WORLD_W);
    const groundY = Math.round(H * (portrait ? 0.68 : 0.72));
    const top = m + hudH + m;
    const u = Phaser.Math.Clamp(Math.min((groundY - top) / 2.75, worldW / 8.5), 56, 170);
    const waterX = Math.round(worldW * WATER_FROM);
    const waterY = groundY + Math.round(0.28 * u);
    this.world = { width: worldW, waterX, waterY, u };
    const cam = this.cameras.main;
    cam.setSize(W, H).setBounds(0, 0, worldW, H);

    // небо (неподвижно), звёзды и луна — с лёгким параллаксом
    const sky = add(this.add.graphics().setScrollFactor(0));
    sky.fillGradientStyle(THEME.skyTop, THEME.skyTop, THEME.skyBottom, THEME.skyBottom, 1).fillRect(0, 0, W, waterY);
    const stars = add(this.add.graphics().setScrollFactor(0.15));
    const rnd = new Phaser.Math.RandomDataGenerator(['hub-stars']);
    for (let i = 0; i < 70; i++) stars.fillStyle(0xeaf4ff, rnd.realInRange(0.2, 0.7)).fillCircle(rnd.between(0, worldW), rnd.between(top, groundY - u), rnd.realInRange(0.6, 1.6));
    const moon = add(this.add.graphics().setScrollFactor(0.1));
    const mx = W * 0.78, my = top + (groundY - top) * 0.22;
    moon.fillStyle(0xeaf4ff, 0.08).fillCircle(mx, my, 46).fillStyle(0xeaf4ff, 0.85).fillCircle(mx, my, 16);
    // дальние холмы
    const hills = add(this.add.graphics().setScrollFactor(0.5));
    hills.fillStyle(0x0b1a2b, 1).beginPath().moveTo(0, groundY);
    for (let x = 0; x <= worldW + 40; x += 40) hills.lineTo(x, groundY - u * (0.55 + 0.25 * Math.sin(x * 0.006) + 0.12 * Math.sin(x * 0.017 + 1)));
    hills.lineTo(worldW + 40, groundY).closePath().fillPath();

    // вода справа, берег слева
    const water = add(this.add.graphics());
    water.fillGradientStyle(THEME.waterTop, THEME.waterTop, THEME.waterBottom, THEME.waterBottom, 1).fillRect(waterX - u, waterY, worldW - waterX + u + 40, H - waterY);
    const ground = add(this.add.graphics());
    fillPoly(ground.fillStyle(0x0d2219, 1), [{ x: -40, y: groundY }, { x: waterX, y: groundY }, { x: waterX + 0.3 * u, y: waterY + 4 }, { x: waterX + 0.3 * u, y: H }, { x: -40, y: H }]);
    ground.lineStyle(3, 0x1f4a33, 1).lineBetween(-40, groundY, waterX, groundY);
    ground.fillStyle(0x2a3a2e, 0.6).fillRect(-40, groundY + 0.12 * u, waterX + 40, 0.1 * u); // тропинка
    this.waves = add(this.add.graphics());

    // здания
    for (const b of BUILDINGS) {
      const x = Math.round(worldW * SLOT[b.id]);
      const g = this.add.graphics();
      const art = drawBuilding(g, b.id, u, { shoreDx: waterX - x, waterDy: waterY - groundY });
      const cx = x + art.hit.x + art.hit.width / 2;
      const glow = add(this.add.image(cx, groundY + art.hit.y + art.hit.height * 0.55, 'glow').setTint(art.color).setBlendMode(Phaser.BlendModes.ADD));
      glow.setDisplaySize(art.hit.width * 1.8, art.hit.height * 1.4).setAlpha(0.12);
      add(g.setPosition(x, groundY));
      for (const p of art.lights) {
        const img = add(this.add.image(x + p.x, groundY + p.y, 'glow').setTint(0xffe6a8).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(u * 0.5, u * 0.5));
        this.glows.push({ img, base: 0.55, phase: Math.random() * 6 });
      }
      // табличка с названием
      const labelY = waterY + Math.max(16, 0.32 * u);
      const label = add(this.add.text(cx, labelY, b.name, textStyle(portrait ? 17 : 19, THEME.text, { fontStyle: 'bold' })).setOrigin(0.5, 0));
      const plate = add(this.add.graphics());
      const drawPlate = (hover: boolean) => {
        plate.clear();
        plate.fillStyle(THEME.panel, 0.88).fillRoundedRect(cx - label.width / 2 - 12, labelY - 6, label.width + 24, label.height + 12, 10);
        plate.lineStyle(2, hover ? art.color : THEME.panelBorder, hover ? 1 : 0.7).strokeRoundedRect(cx - label.width / 2 - 12, labelY - 6, label.width + 24, label.height + 12, 10);
      };
      drawPlate(false);
      label.setDepth(1);
      // кликабельно всё здание вместе с табличкой
      const hitTop = groundY + art.hit.y;
      const hitBottom = labelY + label.height + 8;
      const zone = add(this.add.zone(cx, (hitTop + hitBottom) / 2, Math.max(art.hit.width, label.width + 24), hitBottom - hitTop).setInteractive({ useHandCursor: true }));
      zone.on('pointerover', () => { drawPlate(true); glow.setAlpha(0.32); });
      zone.on('pointerout', () => { drawPlate(false); glow.setAlpha(0.12); });
      zone.on('pointerup', () => { if (!this.panned) this.open(b.id); });
    }

    // HUD
    const hud = add(this.add.graphics().setScrollFactor(0).setDepth(50));
    hud.fillStyle(THEME.panel, 0.85).fillRoundedRect(m, m, W - 2 * m, hudH, 16);
    hud.lineStyle(2, THEME.panelBorder, 0.8).strokeRoundedRect(m, m, W - 2 * m, hudH, 16);
    const bagBtn = add(new Button(this, W - m - 12 - 80, m + hudH / 2, 'Сумка [I]', () => this.openBag(), { width: 160, height: 44 }));
    bagBtn.setScrollFactor(0).setDepth(51);
    this.hudLevel = add(this.add.text(m + 16, m + hudH / 2, '', textStyle(portrait ? 18 : 22, THEME.text, { fontStyle: 'bold' })).setOrigin(0, 0.5).setScrollFactor(0).setDepth(51));
    const goldX = portrait ? m + 16 : W / 2;
    this.hudGold = add(this.add.text(goldX, m + (portrait ? 14 : 12), '', textStyle(portrait ? 18 : 22, '#ffd36b', { fontStyle: 'bold' })).setOrigin(portrait ? 0 : 0.5, 0).setScrollFactor(0).setDepth(51));
    this.hudBag = add(this.add.text(goldX, m + (portrait ? 62 : 44), '', textStyle(portrait ? 13 : 15, THEME.textDim)).setOrigin(portrait ? 0 : 0.5, 0).setScrollFactor(0).setDepth(51));
    if (portrait) this.hudLevel.setOrigin(0, 0).setPosition(m + 16, m + 38);
    this.hudKey = '';
    this.refreshHud();

    if (worldW > W) {
      this.hint = add(this.add.text(W / 2, H - m - 8, 'Листай деревню пальцем →', textStyle(15, THEME.textDim)).setOrigin(0.5, 1).setScrollFactor(0).setDepth(51));
    }
  }

  private hideHint(): void {
    if (!this.hint) return;
    const h = this.hint;
    this.hint = null;
    this.tweens.add({ targets: h, alpha: 0, duration: 300 });
  }

  /** HUD обновляется только при изменении (голда, сумка). */
  private refreshHud(): void {
    const inv = services.inventory;
    const c = services.character;
    const key = `${c.level}|${c.xp}|${services.gold}|${inv.items.length}|${inv.totalValue}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.hudLevel.setText(`Ур. ${c.level} · ${c.xp} эксп.`);
    this.hudGold.setText(`${services.gold} зол.`);
    this.hudBag.setText(inv.items.length ? `В сумке рыб: ${inv.items.length} на ${inv.totalValue} зол.` : 'Сумка пуста');
  }
}
