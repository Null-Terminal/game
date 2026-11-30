import type { ProjectSettings } from "#game/settings/types";

export const defaultDistanceScreens = {
  sleep: 3
} as const;

export const minBackgroundDensity = 0.25;

export const defaultProjectSettings: ProjectSettings = {
  renderer: "webgl",
  dynamicEffects: true,
  backgroundDensity: 1,
  gamepadId: "",
  gamepadLayout: "playstation",
  vibrationIntensity: 1,
  menuGamepadProfiles: [],
  controls: {
    keyboard: {
      left: "ArrowLeft",
      right: "ArrowRight",
      jump: "Space",
      jetpack: "ArrowUp",
      use: "KeyE",
      pause: "Escape"
    },

    gamepad: {
      left: [{ axis: 0, direction: -1 }, { button: 14 }],
      right: [{ axis: 0, direction: 1 }, { button: 15 }],
      jump: [{ button: 0 }],
      jetpack: [{ button: 1 }],
      use: [{ button: 2 }],
      pause: [{ button: 9 }]
    }
  }
};
