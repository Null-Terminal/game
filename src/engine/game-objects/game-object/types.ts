import type { Animation, FrameEffects } from "#engine/animation";
import type { KindedGameObjectCtor } from "#engine/game-object-pool";
import type { BBoxTuple } from "#engine/rtree";

import type { GameObject } from "#engine/game-objects/game-object";
import type { CollisionMode } from "#engine/game-objects/collision-mode";

import type { GameObjectDebugOptions } from "#engine/game-objects/game-object/debug";
import type { MovementOptions } from "#engine/game-objects/game-object/movement";
import type { GameObjectVisitors } from "#engine/game-objects/visitors/types";

export type { GameObjectDebugOptions } from "#engine/game-objects/game-object/debug";

export type * from "#engine/game-objects/game-object/animation";
export type * from "#engine/game-objects/game-object/movement";
export type * from "#engine/game-objects/game-object/render";

export interface GameObjectQuestions {
  collisionMode(actor: GameObject): CollisionMode;
  stepUp(actor: GameObject, height: number): boolean;
  restOn(actor: GameObject, bounds: BBoxTuple): boolean | null;
  consumeInteraction(owner: GameObject): boolean;
}

export interface Effects extends FrameEffects {
  speed?: number;
}

export interface DefaultGameObjectOptions {
  // Имя для отладки
  name?: string;

  // Стабильный ключ, уникальный в своей арене или среди персистентных объектов мира
  key?: string;

  // Начальная анимация или её имя
  show?: string | Animation;

  // Дополнительные обработчики контакта, вызываемые после визиторов анимации
  visitors?: GameObjectVisitors | null;

  // Настройки движения при создании объекта
  movement?: MovementOptions;

  // Может ли объект уходить в сон при удалении от viewport
  sleep?: boolean;

  // Удерживает ли бодрствующий объект арену от выгрузки
  keepArenaLoaded?: boolean;

  // Дочерние объекты, которые создаются вместе с этим объектом
  accept?: WithMap | null;

  // Родительский объект в композиции
  acceptor?: GameObject | null;

  // Эффекты отрисовки и скорость анимации
  effects?: Effects;

  // Настройки отладочного отображения
  debug?: GameObjectDebugOptions;
}

export type GameObjectOptions<T = DefaultGameObjectOptions> =
  | { x?: number; y?: number } & T
  | { bbox?: BBoxTuple } & T;

export type AbstractGameObjectCtor = abstract new (...args: any[]) => GameObject;

export type CreateParameters<T extends AbstractGameObjectCtor = typeof GameObject> =
  Parameters<InstanceType<T>["create"]>;

export type CreateOptionsOf<C extends AbstractGameObjectCtor> =
  NonNullable<CreateParameters<C>[2]>;

type ChildOptions = Tb.IntersectionOf<GameObjectOptions>;

export type WithEntry = readonly [
  KindedGameObjectCtor<typeof GameObject>,

  // Именованные интерфейсы и объектные литералы с дополнительными опциями
  (ChildOptions | (ChildOptions & Record<string, unknown>))?
];

export type WithMap<T = never> = Record<string, WithEntry | ((opts: T) => WithEntry | null)>;

type ResolveWith<T> = T extends (...args: never[]) => infer R ? R : T;

type WithInstance<T> = T extends readonly [infer C extends AbstractGameObjectCtor, ...any]
  ? InstanceType<C>
  : never;

export type Refs<T extends WithMap> = {
  [K in keyof T]?: WithInstance<ResolveWith<T[K]>> | null;
};

type TypedWithEntry<E> = E extends readonly [infer C extends KindedGameObjectCtor<typeof GameObject>, ...any]
  ? readonly [C, CreateOptionsOf<C>?]
  : E;

export type RefOf<O, E> = E extends (opts: O) => infer R
  ? (opts: O) => TypedWithEntry<R>
  : TypedWithEntry<E>;
