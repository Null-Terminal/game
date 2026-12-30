import { expect, test } from "@playwright/test";

import { createInteractionScene } from "#game/tests/browser";

test("a lever changes state once per use key press", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createControl, destroy }) => {
    const lever = createControl("floorLever");

    lever.visit(player);
    const withoutInput = lever.active;

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    lever.visit(player);
    const activated = lever.active && lever.animation.nowPlaying === lever.options.showActivate;

    lever.visit(player);
    const onlyOnce = lever.active;

    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    lever.visit(player);
    const deactivated = !lever.active && lever.animation.nowPlaying === lever.options.showDeactivate;

    destroy();

    return { withoutInput, activated, onlyOnce, deactivated };
  });

  expect(result).toEqual({
    withoutInput: false,
    activated: true,
    onlyOnce: true,
    deactivated: true
  });
});

test("a button without a deactivate animation does not latch active", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createControl, destroy }) => {
    const button = createControl("accessButton");

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    button.visit(player);

    const showingPress = button.animation.nowPlaying === button.options.showActivate;
    const { active } = button;

    destroy();

    return { showingPress, active };
  });

  expect(result).toEqual({
    showingPress: true,
    active: false
  });
});

test("a terminal restores its active state with its arena", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(async ({ game, player, ControlObject, destroy }) => {
    const { world } = game;
    const arena = await world.arenas.loadArena(() => ({
      objects: [[ControlObject, { kind: "aiTerminal", key: "test-terminal", x: 400, y: 100 }]]
    }));

    const first = world.objects.get(ControlObject.kind, 0);

    if (!(first instanceof ControlObject)) {
      throw new Error("Expected a terminal in the arena");
    }

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    first.visit(player);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));

    await world.arenas.unloadArena(arena);
    const snapshot = arena.serialize();
    await world.arenas.restoreArena(arena);

    const restored = world.objects.get(ControlObject.kind, 0);

    if (!(restored instanceof ControlObject)) {
      throw new Error("Expected a restored terminal");
    }

    const result = {
      savedActive: snapshot.objects["key:test-terminal"],
      active: restored.active,
      animationRestored: restored.animation.nowPlaying === restored.options.showActivate
    };

    destroy();

    return result;
  });

  expect(result.savedActive).toMatchObject({ destroyed: false, state: { active: true } });
  expect(result.active).toBe(true);
  expect(result.animationRestored).toBe(true);
});

test("a terminal beeps only when used", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createControl, destroy }) => {
    const terminal = createControl("aiTerminal");
    let plays = 0;

    terminal.sound.play = () => ++plays;

    terminal.state.restore({ active: true });
    const afterRestore = plays;

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    terminal.visit(player);
    terminal.visit(player);
    const afterFirstPress = plays;

    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }));
    terminal.visit(player);

    destroy();
    return { afterRestore, afterFirstPress, afterSecondPress: plays };
  });

  expect(result).toEqual({ afterRestore: 0, afterFirstPress: 1, afterSecondPress: 2 });
});
