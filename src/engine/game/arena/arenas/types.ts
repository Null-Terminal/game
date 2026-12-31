import type { Arena } from "#engine/game/arena/arena";
import type { ArenaArrival, ArenaDefinition, ArenaRef } from "#engine/game/arena/types";
import type { GameObject } from "#engine/game-objects";

export interface PreparedTransition {
  source: Arena;
  actor: GameObject;
  entry: ArenaEntry;
  definition: ArenaDefinition;
  arrival: ArenaArrival;
}

export type PendingCommit = {
  run(): void;
  reject(reason?: unknown): void;
};

export type ArenaGroup = {
  arenas: Set<Arena>;
};

export type ArenaEntry = {
  // Ссылка, по которой можно повторно запросить эту арену
  ref?: ArenaRef;

  // Экземпляр арены, который сохраняется при выгрузке
  arena?: Arena;

  // Подготовка определения и ресурсов арены
  definitionPromise?: Promise<ArenaDefinition>;

  // Общий результат для одновременных вызовов loadArena()
  loadPromise?: Promise<Arena>;

  // Последнее изменение арены, поставленное в очередь на границе кадра
  commitPromise?: Promise<unknown>;
};
