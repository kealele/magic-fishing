import * as Phaser from 'phaser';
import { createTextures } from '../view/textures';

/** Подготовка общих ресурсов и запуск фона + первой игровой сцены. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    createTextures(this);
    this.scene.launch('Background');
    this.scene.start('Cast');
  }
}
