import "#game/menu";
import "#game/touch-controls";

import { Camera, Game, RenderCanvas } from "#engine/game";
import { createGameStorage } from "#engine/storage";

import { GameInput } from "#game/input";
import { loadProjectSettings } from "#game/settings";

import type { GameMenu } from "#game/menu";
import type { GameTouchControls } from "#game/touch-controls";

const query = new URLSearchParams(location.search);

const demoLevel = import("#game/levels/demo");
const settings = await loadProjectSettings(createGameStorage());

const canvas = new RenderCanvas(document.getElementById("game") as HTMLCanvasElement, {
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: "#080E1F",
  showFPS: true,
  backend: settings.get("renderer")
});

window.addEventListener("resize", () => {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
});

const game = Game
  .camera(new Camera({
    smoothness: 0.3,
    deadZone: { left: 40, right: 40, top: 25, bottom: 25 },
    limit: { y: 0 }
  }))

  .settings(settings)
  .input((game) => new GameInput(game))
  .create(canvas, { startPaused: true });

const menu = document.querySelector("game-menu") as GameMenu;
menu.mount(game, loadInitialWorld);

const touchControls = document.querySelector("game-touch-controls") as GameTouchControls;
touchControls.mount(game, game.input);

const loading = document.getElementById("loading")!;
const loadingMessage = document.getElementById("loading-message")!;

game.onLevelLoad(
  () => {
    loading.hidden = false;
    loading.classList.remove("loading-error");
    loadingMessage.textContent = "Загрузка мира…";
  },

  () => {
    loading.hidden = true;
  },

  () => {
    loading.hidden = true;
  }
);

async function loadInitialWorld() {
  await game.loadLevel(async () => {
    const { createLevel } = await demoLevel;
    return createLevel({
      canvas,
      debug: query.get("debug") === "1",
      showSeams: query.get("seams") === "1"
    });
  });
}
