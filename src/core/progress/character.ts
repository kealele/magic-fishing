/**
 * Прогресс персонажа (GAME_CONCEPT п. 6.1). Пока заглушка для HUD хаба: уровень и экспа не начисляются
 * и не сохраняются — откуда берётся экспа и что даёт уровень, прорабатывается в чате про Башню мага (docs/hub.md).
 */
export interface CharacterState {
  level: number;
  xp: number;
}

export const newCharacter = (): CharacterState => ({ level: 1, xp: 0 });
