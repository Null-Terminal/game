import { EventEmitter, handler } from "#lib/event-emitter";

import type { Game } from "#engine/game";
import type { World } from "#engine/game/world";

enum State {
  Playing,
  Paused,
  Finished,
  Restarting,
}

export class GameStatus {
  static readonly State = State;

  readonly game: Game;
  readonly emitter = new EventEmitter({ change: handler<void>() });
  readonly events = this.emitter.events;

  get playing() {
    return this.#state === State.Playing;
  }

  get active() {
    return this.playing && !this.loadingLevel;
  }

  get paused() {
    return this.#state === State.Paused;
  }

  get finished() {
    return this.#state === State.Finished;
  }

  get restarting() {
    return this.#state === State.Restarting;
  }

  get loadingLevel() {
    return this.#loadingLevel;
  }

  #state: State = State.Playing;
  #loadingLevel = false;

  constructor(game: Game) {
    this.game = game;
  }

  async runLevelLoad(load: () => Promise<World>): Promise<World> {
    const { game } = this;
    const { events } = game;

    if (game.destroyed || this.#loadingLevel) {
      throw new Error(`${this.constructor.name}: game is destroyed or a level is already loading`);
    }

    this.#loadingLevel = true;

    try {
      this.#sync();
      events.levelLoading.emit(null);

      let world: World;

      try {
        world = await load();

      } catch (err) {
        events.levelLoadFailed.emit(err);
        throw err;
      }

      events.levelLoaded.emit(world);
      return world;

    } finally {
      this.#loadingLevel = false;

      if (!game.destroyed) {
        this.#sync();
      }
    }
  }

  pause() {
    if (!this.playing) {
      return;
    }

    this.#set(State.Paused);
  }

  resume() {
    if (!this.paused) {
      return;
    }

    this.#set(State.Playing);
  }

  togglePause() {
    if (this.paused) {
      this.resume();

    } else {
      this.pause();
    }
  }

  finish() {
    if (!this.playing) {
      return;
    }

    this.#set(State.Finished);
  }

  async restart() {
    if (this.restarting || this.loadingLevel) {
      return;
    }

    this.#set(State.Restarting);

    try {
      await this.game.reloadLevel();
      this.#set(State.Playing);

    } catch (err) {
      if (!this.game.destroyed) {
        this.#set(State.Finished);
      }

      throw err;
    }
  }

  #set(state: State) {
    if (this.game.destroyed) {
      throw new Error(`${this.constructor.name}: called on destroyed game`);
    }

    this.#state = state;
    this.#sync();
  }

  #sync() {
    if (this.active) {
      this.game.canvas.resume();

    } else {
      this.game.canvas.pause();
    }

    this.events.change.emit();
  }
}
