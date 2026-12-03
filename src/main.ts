import * as Phaser from 'phaser';
import { DebugPanel } from './game/debug/DebugPanel';
import { BackgroundScene } from './game/scenes/BackgroundScene';
import { BootScene } from './game/scenes/BootScene';
import { BuildingScene } from './game/scenes/BuildingScene';
import { CastScene } from './game/scenes/CastScene';
import { FightScene } from './game/scenes/FightScene';
import { HubScene } from './game/scenes/HubScene';
import { InventoryScene } from './game/scenes/InventoryScene';
import { ResultScene } from './game/scenes/ResultScene';
import { TripHudScene } from './game/scenes/TripHudScene';
import { TripSummaryScene } from './game/scenes/TripSummaryScene';
import { services } from './game/services';

const params = new URLSearchParams(location.search);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#07131f',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  // Порядок = порядок отрисовки: фон снизу, хаб и рыбалка, таймер вылазки, затем окна (улов, здание, сумка — она же вставка в лавку), итоги.
  scene: [BootScene, BackgroundScene, HubScene, CastScene, FightScene, TripHudScene, ResultScene, BuildingScene, InventoryScene, TripSummaryScene],
  input: { activePointers: 1 },
  disableContextMenu: true,
  banner: false,
  render: { antialias: true },
  // ?timeoutloop — игровой цикл на setTimeout: работает в фоновой/скрытой вкладке (автотесты).
  fps: params.has('timeoutloop') ? { forceSetTimeOut: true, target: 60 } : {},
});

// Phaser сам не замечает, если контейнер вырос из нулевого размера (скрытая вкладка, встраивание в страницу).
new ResizeObserver(() => game.scale.refresh()).observe(document.getElementById('game')!);

new DebugPanel(services);

// Доступ из консоли/автотестов в dev-сборке (в прод-сборку не попадает).
if (import.meta.env.DEV) void import('./game/debug/testDriver').then((m) => m.installTestDriver(game, services));

// HMR: не плодить канвасы при горячей перезагрузке
if (import.meta.hot) import.meta.hot.dispose(() => game.destroy(true));
