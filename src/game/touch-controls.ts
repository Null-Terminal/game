import type { Subscription } from "#lib/event-emitter";

import type { Game } from "#engine/game";

import styles from "#game/touch-controls/styles.css?raw";
import template from "#game/touch-controls/template.html?raw";

import type { GameInput, GameAction } from "#game/input";
import type { ProjectSettings } from "#game/settings";

const touchBindings = new Map<string, GameAction>([
  ['[data-action="left"]', "left"],
  ['[data-action="right"]', "right"],
  ['[data-action="sprint"]', "sprint"],
  ['[data-action="sneak"]', "sneak"],
  ['[data-action="use"]', "use"],
  ['[data-action="jetpack"]', "jetpack"],
  ['[data-action="jump"]', "jump"],
  ["#pause", "pause"]
]);

export class GameTouchControls extends HTMLElement {
  #game: Game<ProjectSettings> | null = null;
  #input: GameInput | null = null;
  #statusSubscription: Subscription | null = null;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.shadowRoot!.innerHTML = `<style>${styles}</style>${template}`;
  }

  disconnectedCallback() {
    this.#input?.detachTouch();
    this.#statusSubscription?.dispose();
    this.#statusSubscription = null;
  }

  mount(game: Game<ProjectSettings>, input: GameInput) {
    this.#game = game;
    this.#input = input;
    this.#input.attachTouch(this.shadowRoot!, touchBindings);
    this.#statusSubscription = game.status.events.change.on(this.#sync);
    this.#sync();
  }

  readonly #sync = () => {
    const game = this.#game;
    this.hidden = game == null || !game.status.active || !game.hasWorld;

    if (this.hidden) {
      this.#input?.touch?.clear();
    }
  };
}

customElements.define("game-touch-controls", GameTouchControls);
