import { expect, test } from "@playwright/test";

import { createInteractionScene } from "#game/tests/browser";

test("fuel pickup refills a partial tank and disappears", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createPickup, destroy }) => {
    player.updateStats(() => ({ fuel: 900 }));
    let sounds = 0;
    player.sound.play = () => { sounds++; };

    const fuel = createPickup("fuel");
    fuel.visit(player);

    const result = {
      fuel: player.stats.fuel,
      consumed: fuel.destroyed,
      inPool: fuel.world.objects.has(...fuel.poolPointer),
      sounds
    };

    destroy();

    return result;
  });

  expect(result).toEqual({ fuel: 920, consumed: true, inPool: false, sounds: 1 });
});

test("a full tank does not consume fuel pickup", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createPickup, destroy }) => {
    let sounds = 0;
    player.sound.play = () => { sounds++; };

    const fuel = createPickup("fuel");
    fuel.visit(player);

    const result = {
      fuel: player.stats.fuel,
      fuelMax: player.stats.fuelMax,
      consumed: fuel.destroyed,
      sounds
    };

    destroy();

    return result;
  });

  expect(result.fuel).toBe(result.fuelMax);
  expect(result.consumed).toBe(false);
  expect(result.sounds).toBe(0);
});

test("a pickup without a sound on its current animation is silent", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createPickup, destroy }) => {
    player.updateStats(() => ({ fuel: 900 }));
    let sounds = 0;
    player.sound.play = () => { sounds++; };

    const pickup = createPickup("fuel");
    pickup.play(() => ({ draw() {} }));
    pickup.visit(player);

    const result = { fuel: player.stats.fuel, consumed: pickup.destroyed, sounds };
    destroy();
    return result;
  });

  expect(result).toEqual({ fuel: 920, consumed: true, sounds: 0 });
});

test("medkit heals up to the maximum health", async ({ page }) => {
  const scene = await createInteractionScene(page);

  const result = await scene.evaluate(({ player, createPickup, destroy }) => {
    player.updateStats(() => ({ hp: 90 }));
    let sounds = 0;
    player.sound.play = () => { sounds++; };

    const medkit = createPickup("medkit");
    medkit.visit(player);

    const result = { hp: player.stats.hp, consumed: medkit.destroyed, sounds };

    destroy();

    return result;
  });

  expect(result).toEqual({ hp: 100, consumed: true, sounds: 1 });
});
