import type { CameraOptions, MusicTrack, World, WorldObjects } from "#engine/game";
import type { GameObject, StateValue } from "#engine/game-objects";

import type { Arena } from "#engine/game/arena/arena";
import type { Arenas } from "#engine/game/arena/arenas";

export interface ArenaDefinition {
  objects: WorldObjects;

  music?: MusicTrack | null;
  camera?: CameraOptions;

  arrivals?: Readonly<{ default: ArenaArrival } & Record<string, ArenaArrival>>;

  // При переходе остаются целевая арена и перечисленные загруженные арены
  keepLoadedOnArrival?: readonly ArenaRef[];

  // Автоматическая выгрузка, когда все удерживающие арену объекты уснули
  autoUnload?: boolean;
}

export interface ArenaArrival {
  // Центр объекта по горизонтали и нижняя граница по вертикали
  spawn: { x: number; y: number };
  cameraFocus?: { x: number; y: number };

  afterEnter?(context: ArenaTransitionContext): void | Promise<void>;
}

export type ArenaSource = (signal: AbortSignal) =>
  ArenaDefinition | Promise<ArenaDefinition>;

export interface ArenaRef<T extends ArenaSource = ArenaSource> {
  readonly name?: string;
  readonly source: T;
}

export type ArenaRefs<T extends Record<string, ArenaSource>> = {
  readonly [K in keyof T]: ArenaRef<T[K]>;
};

export interface ArenasDeclaration<
  T extends Record<string, ArenaSource> = Record<string, ArenaSource>
> {
  readonly refs: ArenaRefs<T>;

  preload(...refs: ArenaRef[]): this;
  create(world: World): Arenas<T>;
}

export interface ArenaUnloadOptions {
  // Интервал проверки арен, готовых к выгрузке, в миллисекундах
  checkInterval?: number;
}

export interface ArenasOptions {
  unload?: ArenaUnloadOptions;
}

export type ResolvedArenasOptions = Omit<ArenasOptions, "unload"> & {
  unload: Required<ArenaUnloadOptions>;
};

export interface ArenaTransitionContext {
  arena: Arena;
  actor: GameObject;
}

export interface ArenaTransitionOptions<Context = ArenaTransitionContext> {
  arrivalName?: string | undefined;
  signal?: AbortSignal;

  // false отменяет переход до загрузки целевой арены
  beforeLeave?(context: Context): boolean | void | Promise<boolean | void>;
}

export type ArenaEntranceOptions = Omit<
  ArenaTransitionOptions<ArenaTransitionContext & { owner: GameObject }>,
  "signal"
>;

export type ArenaObjectSnapshot =
  | { destroyed: true }
  | { destroyed: false; state: StateValue };

export interface ArenaSnapshot {
  version: 1;
  objects: Record<string, ArenaObjectSnapshot>;
}
