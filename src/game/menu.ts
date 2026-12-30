import "#game/menu/settings";

import { cache } from "#utils/decorators/cache";

import type { Subscription } from "#lib/event-emitter";

import type { Game } from "#engine/game";

import { MenuActions } from "#game/menu/actions";
import { MenuInput } from "#game/menu/input";

import styles from "#game/menu/styles.css?raw";
import template from "#game/menu/template.html?raw";

import type { GameSettingsPanel } from "#game/menu/settings";
import type { ProjectSettings } from "#game/settings";

export class GameMenu extends HTMLElement {
  get game(): Game<ProjectSettings> | null {
    return this.#game;
  }

  @cache
  get menuScreen() {
    return this.shadowRoot!.getElementById("menu-screen")!;
  }

  @cache
  get settingsScreen() {
    return this.shadowRoot!.getElementById("settings-screen")!;
  }

  @cache
  get gameOverScreen() {
    return this.shadowRoot!.getElementById("game-over-screen")!;
  }

  @cache
  get restartButton() {
    return this.shadowRoot!.getElementById("restart") as HTMLButtonElement;
  }

  @cache
  get startButton() {
    return this.shadowRoot!.getElementById("start") as HTMLButtonElement;
  }

  @cache
  get pauseRestartButton() {
    return this.shadowRoot!.getElementById("pause-restart") as HTMLButtonElement;
  }

  @cache
  get settingsButton() {
    return this.shadowRoot!.getElementById("settings") as HTMLButtonElement;
  }

  @cache
  get backButton() {
    return this.shadowRoot!.getElementById("back") as HTMLButtonElement;
  }

  @cache
  get gamepadStatus() {
    return this.shadowRoot!.getElementById("gamepad-status")!;
  }

  @cache
  get settingsPanel() {
    return this.shadowRoot!.querySelector("game-settings-panel") as GameSettingsPanel;
  }

  #game: Game<ProjectSettings> | null = null;
  #loadInitialWorld: (() => Promise<void>) | null = null;
  #startingWithoutMenu = false;

  #input: MenuInput | null = null;
  #actions: MenuActions | null = null;
  #statusSubscription: Subscription | null = null;

  @cache
  get #error() {
    return this.shadowRoot!.getElementById("error")!;
  }

  @cache
  get #restartError() {
    return this.shadowRoot!.getElementById("restart-error")!;
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    if (!this.shadowRoot!.hasChildNodes()) {
      this.shadowRoot!.innerHTML = `<style>${styles}</style>${template}`;
    }

    this.#actions = new MenuActions(this);

    const { game } = this;
    const loadInitialWorld = this.#loadInitialWorld;

    if (game != null && loadInitialWorld != null) {
      queueMicrotask(() => {
        if (this.isConnected && this.#input == null) {
          this.mount(game, loadInitialWorld);
        }
      });
    }
  }

  disconnectedCallback() {
    this.#statusSubscription?.dispose();
    this.#statusSubscription = null;
    this.#input?.destroy();
    this.#input = null;
    this.#actions?.destroy();
    this.#actions = null;
  }

  mount(game: Game<ProjectSettings>, loadInitialWorld: () => Promise<void>) {
    this.#statusSubscription?.dispose();
    this.#input?.destroy();

    this.#game = game;
    this.#loadInitialWorld = loadInitialWorld;
    this.settingsPanel.mount(game);
    this.#input = new MenuInput(this);
    this.#statusSubscription = game.status.events.change.on(this.#sync);

    const wasHidden = this.hidden;
    this.#sync();

    if (!this.hidden && !wasHidden) {
      this.#input.activate();
    }
  }

  async playGame({ skipMenu = false } = {}) {
    const { game } = this;

    if (game == null || game.status.loadingLevel) {
      return;
    }

    this.#error.textContent = "";

    if (game.hasWorld) {
      game.status.resume();
      return;
    }

    try {
      this.#startingWithoutMenu = skipMenu;
      const loading = this.#loadInitialWorld?.();
      this.#sync();
      await loading;
      game.status.resume();

    } catch (err) {
      this.#error.textContent = "Не удалось загрузить игру. Попробуйте ещё раз.";
      console.error(err);

    } finally {
      this.#startingWithoutMenu = false;
      this.#sync();
    }
  }

  async restartGame() {
    const { game } = this;

    if (game == null || !game.hasWorld) {
      return;
    }

    const { status } = game;
    const canRestart = status.finished || status.paused;

    if (!canRestart || status.loadingLevel) {
      return;
    }

    this.#restartError.textContent = "";

    try {
      const restarting = status.restart();
      this.#sync();
      await restarting;

    } catch (err) {
      this.#restartError.textContent = "Не удалось начать заново. Попробуйте ещё раз.";
      console.error(err);

    } finally {
      this.#sync();

      if (status.finished) {
        this.restartButton.focus();
      }
    }
  }

  openSettings() {
    this.menuScreen.hidden = true;
    this.settingsScreen.hidden = false;
    this.settingsPanel.syncGamepadDevices();
    this.settingsPanel.sync();
    this.backButton.focus();
  }

  closeSettings() {
    this.settingsPanel.cancelBindingCapture();
    this.settingsScreen.hidden = true;
    this.menuScreen.hidden = false;
    this.settingsButton.focus();
  }

  readonly #sync = () => {
    const { game } = this;

    if (game == null) {
      return;
    }

    const { status } = game;

    const gameOver = status.finished || (status.restarting && !this.gameOverScreen.hidden);
    const visible = (status.paused && !this.#startingWithoutMenu) || status.restarting || gameOver;
    const wasHidden = this.hidden;

    this.hidden = !visible;

    if (gameOver) {
      this.menuScreen.hidden = true;
      this.settingsScreen.hidden = true;
      this.gameOverScreen.hidden = false;

    } else if (!this.gameOverScreen.hidden) {
      this.gameOverScreen.hidden = true;
      this.menuScreen.hidden = false;
    }

    this.startButton.textContent = game.hasWorld ? "Продолжить" : "Начать игру";
    this.startButton.disabled = status.loadingLevel || status.restarting;
    this.pauseRestartButton.hidden = !game.hasWorld;
    this.pauseRestartButton.disabled = this.startButton.disabled;
    this.restartButton.disabled = status.restarting;

    if (visible && wasHidden) {
      (gameOver ? this.restartButton : this.startButton).focus();
      this.#input?.activate();

    } else if (!visible && !wasHidden) {
      this.#input?.deactivate();
    }
  };
}

customElements.define("game-menu", GameMenu);
