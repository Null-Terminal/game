import { expect, it } from "vitest";

import { World } from "#engine/game";

it("requires mounting before accessing the world game or canvas", () => {
  using world = new World({ persistentObjects: [] });
  expect(() => world.game).toThrow("not mounted");
  expect(() => world.canvas).toThrow("not mounted");
});
