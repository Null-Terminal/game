import type { MovementModule, MovementRegistration } from "#game/characters/person-object/motion/types";

export abstract class Movement<Actor, Settings> implements MovementModule {
  readonly settings: Settings;

  protected readonly actor: Actor;

  constructor(actor: Actor, settings: Settings) {
    this.settings = settings;
    this.actor = actor;
  }

  abstract register(context: MovementRegistration): void;
}
