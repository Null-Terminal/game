import { DomActionHandlers } from "#lib/dom-action-handlers";

import { GamepadInput } from "#engine/input";

import { audioChannels } from "#game/menu/settings/audio-channels";

import type { GameSettingsPanel } from "#game/menu/settings";

export class SettingsActions extends DomActionHandlers<GameSettingsPanel> {
  #reloadRequest: { save: () => Promise<void>; pending: Promise<void> | null } | null = null;

  get #settings() {
    return this.parent.game?.settings;
  }

  constructor(panel: GameSettingsPanel) {
    super(panel);
  }

  setAudio(event: Event) {
    const input = event.target;
    const settings = this.#settings;

    if (
      event.type !== "input" ||
      !(input instanceof HTMLInputElement) ||
      !audioChannels.some((channel) => channel === input.id) ||
      settings == null
    ) {
      return;
    }

    const audio = settings.get("audio");

    settings.set("audio", { ...audio, [input.id]: input.valueAsNumber });
  }

  setRenderer(event: Event) {
    const select = event.target;
    const { game } = this.parent;

    if (event.type !== "change" || !(select instanceof HTMLSelectElement) || game == null) {
      return;
    }

    const { value } = select;
    const { settings } = game;

    if ((value !== "webgl" && value !== "2d") || value === settings.get("renderer")) {
      return;
    }

    if (value === game.canvas.options.backend) {
      settings.set("renderer", value);
      return;
    }

    this.#requestReload(() => settings.set("renderer", value));
  }

  async reloadGame(event: Event) {
    const button = event.target;
    const request = this.#reloadRequest;
    const { reloadDialog } = this.parent;

    if (event.type !== "click" || !(button instanceof HTMLButtonElement) || request == null || !reloadDialog.open) {
      return;
    }

    const error = reloadDialog.querySelector<HTMLElement>("#reload-error")!;
    button.disabled = true;
    error.textContent = "";

    try {
      await (request.pending ??= request.save());

      if (reloadDialog.open && this.#reloadRequest === request) {
        location.reload();
      }

    } catch {
      if (this.#reloadRequest === request) {
        request.pending = null;
        button.disabled = false;
        error.textContent = "Не удалось сохранить настройки. Попробуйте ещё раз.";
      }
    }
  }

  setDynamicEffects(event: Event) {
    const input = event.target;

    if (event.type === "change" && input instanceof HTMLInputElement) {
      this.#settings?.set("dynamicEffects", input.checked);
    }
  }

  setBackgroundDensity(event: Event) {
    const input = event.target;
    const settings = this.#settings;

    if (event.type === "input" && input instanceof HTMLInputElement && settings != null &&
      input.valueAsNumber !== settings.get("backgroundDensity")) {
      settings.set("backgroundDensity", input.valueAsNumber);
    }
  }

  setDebugObjects(event: Event) {
    const input = event.target;
    const settings = this.#settings;

    if (event.type === "change" && input instanceof HTMLInputElement && settings != null) {
      settings.set("debug", { ...settings.get("debug"), objects: input.checked });
    }
  }

  setBackgroundSeams(event: Event) {
    const input = event.target;
    const settings = this.#settings;

    if (event.type === "change" && input instanceof HTMLInputElement && settings != null) {
      settings.set("debug", { ...settings.get("debug"), backgroundSeams: input.checked });
    }
  }

  setVibrationIntensity(event: Event) {
    const input = event.target;

    if (event.type === "input" && input instanceof HTMLInputElement && !input.disabled) {
      this.#settings?.set("vibrationIntensity", input.valueAsNumber);
    }
  }

  selectGamepad(event: Event) {
    const select = event.target;

    if (event.type === "change" && select instanceof HTMLSelectElement) {
      const id = GamepadInput.selectGamepad(Number(select.value));

      if (id != null) {
        this.#settings?.set("gamepadId", id);
      }

      this.parent.syncGamepadDevices();
    }
  }

  setGamepadLayout(event: Event) {
    const select = event.target;

    if (
      event.type === "change" &&
      select instanceof HTMLSelectElement &&
      (select.value === "playstation" || select.value === "xbox")
    ) {
      this.#settings?.set("gamepadLayout", select.value);
    }
  }

  setSleep(event: Event) {
    const input = event.target;

    if (event.type === "change" && input instanceof HTMLInputElement) {
      this.#settings?.set("sleep", input.checked ? { distanceScreens: this.parent.lastSleepDistance } : null);
    }
  }

  setSleepDistance(event: Event) {
    const input = event.target;
    const settings = this.#settings;

    if (event.type !== "change" || !(input instanceof HTMLInputElement) || settings == null) {
      return;
    }

    if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
      settings.set("sleep", { distanceScreens: input.valueAsNumber });

    } else {
      this.parent.sync();
    }
  }

  setArenaUnload(event: Event) {
    const input = event.target;

    if (event.type === "change" && input instanceof HTMLInputElement) {
      this.#settings?.set("arenas", { autoUnload: input.checked });
    }
  }

  protected initHandlers() {
    const root = this.parent.shadowRoot!;
    root.addEventListener("click", this.onAction, { signal: this.abortSignal });
    root.addEventListener("input", this.onAction, { signal: this.abortSignal });
    root.addEventListener("change", this.onAction, { signal: this.abortSignal });
  }

  #requestReload(save: () => Promise<void>) {
    const { game, reloadDialog } = this.parent;
    this.#reloadRequest = { save, pending: save() };

    reloadDialog.querySelector<HTMLElement>("#reload-progress")!.hidden = !game?.hasWorld;
    reloadDialog.querySelector<HTMLElement>("#reload-error")!.textContent = "";
    reloadDialog.querySelector<HTMLButtonElement>("#reload-game")!.disabled = false;

    if (!reloadDialog.open) {
      reloadDialog.showModal();
    }
  }
}
