import { World, toggleArena } from "#engine/game";

import { ControlObject } from "#game/interactables/control-object";
import { terminalArena } from "#game/levels/demo/arenas/terminal";
import { streetConfig } from "#game/levels/demo/arenas/street/config";

export function createStreetControls(leverX: number) {
  const { groundY } = streetConfig;

  return World.of([
    [ControlObject, { kind: "floorLever", x: leverX, y: groundY }],
    [ControlObject, { kind: "wallLever", x: 1450, y: groundY }],
    [ControlObject, { kind: "emergencyButton", x: 2500, y: groundY }],
    [ControlObject, { kind: "accessButton", x: 3300, y: groundY }],

    [ControlObject, {
      kind: "aiTerminal",
      x: 4790,
      y: groundY,
      onToggle: toggleArena(terminalArena)
    }],

    [ControlObject, { kind: "resistanceTerminal", x: 6480, y: 276 }]
  ]);
}
