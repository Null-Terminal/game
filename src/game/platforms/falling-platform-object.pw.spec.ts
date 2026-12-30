import { expect, test, type JSHandle, type Page } from "@playwright/test";

import type * as fixture from "#game/platforms/tests/falling-platform";

test("a plank splits after its delay and the player falls between the adjacent planks", async ({ page }) => {
  const scene = await createScene(page, 0.07);

  const result = await scene.evaluate(({ left, middle, right, player, world, PlankFragmentsObject, step, destroy }) => {
    try {
      player.x = middle.x + 100;
      player.y = middle.y + middle.height + 2;
      player.updateStats(() => ({ vy: -200 }));

      for (let frame = 1; frame <= 4; frame++) {
        step(1 / 60, frame * 16);
      }

      const waitedOnPlank = !middle.destroyed && player.stats.onGround;
      for (let frame = 5; frame <= 16; frame++) {
        step(1 / 60, frame * 16);
      }

      const fragments = world.objects.get(PlankFragmentsObject.kind, 0);
      return {
        waitedOnPlank,
        split: fragments instanceof PlankFragmentsObject && fragments.options.animation === middle.options.showBroken,
        fellThrough: middle.destroyed && player.y < middle.y,
        neighborsIntact: !left.destroyed && !right.destroyed
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ waitedOnPlank: true, split: true, fellThrough: true, neighborsIntact: true });
});

test("repeated contact only starts one plank split", async ({ page }) => {
  const scene = await createScene(page, 0.07);

  const result = await scene.evaluate(({ world, middle, player, CollisionStatus, PlankFragmentsObject, step, destroy }) => {
    try {
      middle.options.showBroken = middle.options.show;
      middle.options.brokenFragments = { fadeDuration: 40, dropAcceleration: 280 };
      middle.visit(player, CollisionStatus.BottomCollision);
      middle.visit(player, CollisionStatus.BottomCollision);

      for (let frame = 1; frame <= 8; frame++) {
        step(1 / 60, frame * 16);
      }

      const fragments = world.objects.get(PlankFragmentsObject.kind, 0);
      return {
        split: fragments instanceof PlankFragmentsObject && fragments.options.animation === middle.options.showBroken,
        effects: fragments instanceof PlankFragmentsObject && {
          fadeDuration: fragments.options.fadeDuration,
          dropAcceleration: fragments.options.dropAcceleration
        },
        duplicate: world.objects.get(PlankFragmentsObject.kind, 1) != null
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({ split: true, effects: { fadeDuration: 40, dropAcceleration: 280 }, duplicate: false });
});

for (const gap of [0.5, 12]) {
  test(`a fast landing shatters the plank without stopping the fall (gap=${gap})`, async ({ page }) => {
    const scene = await createScene(page, 0.35);

    const result = await scene.evaluate(({ middle, player, world, PlankFragmentsObject, step, destroy }, gap) => {
      try {
        const { x, y, width, height } = middle;
        const top = middle.options.show.getCollisionBounds([x, y, x + width, y + height], middle.effects.scale)[3];

        player.x = x + 100;
        player.y = top + gap;
        player.updateStats(() => ({ vy: -1000 }));

        step(1 / 60, 16);

        const fragments = world.objects.get(PlankFragmentsObject.kind, 0);

        return {
          destroyed: middle.destroyed,
          shattered: fragments instanceof PlankFragmentsObject && fragments.options.animation === middle.options.showCrushed,
          passedThrough: player.y < top && player.stats.vy < -1000 && !player.stats.onGround
        };
      } finally {
        destroy();
      }
    }, gap);

    expect(result).toEqual({ destroyed: true, shattered: true, passedThrough: true });
  });
}

for (const { launchSpeed, hardImpact } of [
  { launchSpeed: 360, hardImpact: false },
  { launchSpeed: 750, hardImpact: true }
]) {
  test(`ceiling impact at speed ${launchSpeed} only damages on a hard fall`, async ({ page }) => {
    const scene = await createScene(page);

    const result = await scene.evaluate(({ middle, player, ceilingImpact, step, destroy }, launchSpeed) => {
      try {
        player.x = middle.x + 100;
        player.y = middle.y - player.height - 2;
        player.updateStats(() => ({ vy: launchSpeed }));
        const { hp, gravity } = player.stats;

        step(1 / 60, 16);
        const stopped = player.stats.vy === 0;
        const damage = hp - player.stats.hp;
        step(1 / 60, 32);
        const fell = player.animation.nowPlaying === player.animations.fall;

        let landedHard = false;
        for (let frame = 3; frame <= 60 && !landedHard; frame++) {
          step(1 / 60, frame * 16);
          landedHard = player.animation.nowPlaying === player.animations.land;
        }

        return {
          stopped, fell, landedHard, boardIntact: middle.animation.nowPlaying === middle.options.show,
          damage, gravity, damagePerSpeedUnit: ceilingImpact.damagePerSpeedUnit
        };
      } finally {
        destroy();
      }
    }, launchSpeed);

    expect(result).toMatchObject({ stopped: true, fell: hardImpact, landedHard: hardImpact, boardIntact: true });
    const impactSpeed = launchSpeed + result.gravity / 60;
    expect(result.damage).toBeCloseTo(hardImpact ? impactSpeed * result.damagePerSpeedUnit : 0);
  });
}

test("a fast jetpack impact shatters the plank immediately and preserves thrust", async ({ page }) => {
  const scene = await createScene(page);
  const result = await scene.evaluate(({ world, middle, player, PlankFragmentsObject, step, destroy }) => {
    try {
      player.x = middle.x + 100;
      player.y = 35;
      const hpBefore = player.stats.hp;
      player.input.press("test:thrust", "jetpack");
      player.input.press("test:boost", "sprint");

      let frame = 0;
      while (frame < 45 && !middle.destroyed) {
        step(1 / 60, ++frame * 1000 / 60);
      }

      const fragments = world.objects.get(PlankFragmentsObject.kind, 0);
      const removedImmediately = middle.destroyed;
      const started = fragments instanceof PlankFragmentsObject && fragments.options.animation === middle.options.showCrushed;

      const impactY = player.y;
      const keptThrust = player.isJetpackThrustActive && player.stats.vy > 0;

      for (let remaining = 30; remaining > 0; remaining--) {
        step(1 / 60, ++frame * 1000 / 60);
      }

      return {
        removedImmediately, started, keptThrust, tookDamage: player.stats.hp < hpBefore,
        clearToRise: player.y > impactY + middle.height,
        finished: fragments?.destroyed
      };
    } finally {
      destroy();
    }
  });

  expect(result).toEqual({
    removedImmediately: true, started: true, keptThrust: true, tookDamage: false, clearToRise: true, finished: true
  });
});

for (const boosted of [false, true]) {
  test(`a slow jetpack impact leaves the plank intact (boosted=${boosted})`, async ({ page }) => {
    const scene = await createScene(page);

    const result = await scene.evaluate(({ middle, player, step, destroy }, boosted) => {
      try {
        player.x = middle.x + 100;
        player.y = middle.y - player.height - 1;
        player.updateStats(() => ({ vy: 180 }));
        const hpBefore = player.stats.hp;
        player.input.press("test:thrust", "jetpack");
        if (boosted) {
          player.input.press("test:boost", "sprint");
        }

        step(1 / 60, 16);

        return {
          stopped: player.stats.vy === 0 && !player.isJetpackThrustActive,
          intact: !middle.destroyed,
          tookDamage: player.stats.hp < hpBefore
        };
      } finally {
        destroy();
      }
    }, boosted);

    expect(result).toEqual({ stopped: true, intact: true, tookDamage: false });
  });
}

for (const boosted of [false, true]) {
  test(`a solid ceiling cuts thrust and causes a hard fall only at boost speed (boosted=${boosted})`, async ({ page }) => {
    const scene = await createScene(page);

    const result = await scene.evaluate(({ left, player, step, destroy }, boosted) => {
      try {
        player.x = left.x + 100;
        player.y = 35;
        left.move(0, 100);
        const hpBefore = player.stats.hp;
        player.input.press("test:thrust", "jetpack");
        if (boosted) {
          player.input.press("test:boost", "sprint");
        }

        let frame = 0;
        let rose = false;
        let cutThrust = false;
        while (frame < 45 && !cutThrust) {
          step(1 / 60, ++frame * 1000 / 60);
          rose ||= player.stats.vy > 0;
          cutThrust = rose && !player.isJetpackThrustActive && player.stats.vy === 0;
        }

        const tookDamage = player.stats.hp < hpBefore;
        step(1 / 60, ++frame * 1000 / 60);
        const fell = player.animation.nowPlaying === player.animations.fall && player.stats.vy < 0;

        for (let remaining = 60; remaining > 0 && !player.stats.onGround; remaining--) {
          step(1 / 60, ++frame * 1000 / 60);
        }
        step(1 / 60, ++frame * 1000 / 60);

        const landedHard = player.animation.nowPlaying === player.animations.land;
        const thrustStillOff = !player.isJetpackThrustActive;

        player.x = 800;
        player.y = 170;
        player.input.release("test:thrust");
        step(1 / 60, ++frame * 1000 / 60);
        player.input.press("test:thrust", "jetpack");
        step(1 / 60, ++frame * 1000 / 60);

        return { cutThrust, tookDamage, fell, landedHard, thrustStillOff, thrustResumed: player.isJetpackThrustActive };
      } finally {
        destroy();
      }
    }, boosted);

    expect(result).toEqual({
      cutThrust: true, tookDamage: boosted, fell: boosted, landedHard: boosted, thrustStillOff: true, thrustResumed: true
    });
  });
}

test("a side contact leaves the plank intact", async ({ page }) => {
  const scene = await createScene(page);

  const intact = await scene.evaluate(({ middle, player, CollisionStatus, destroy }) => {
    try {
      middle.visit(player, CollisionStatus.LeftCollision);
      middle.visit(player, CollisionStatus.RightCollision);
      return middle.animation.nowPlaying === middle.options.show;
    } finally {
      destroy();
    }
  });

  expect(intact).toBe(true);
});

async function createScene(page: Page, fallAfterSeconds = 0): Promise<JSHandle<fixture.FallingPlatformScene>> {
  await page.goto("/tests/fixture.html");

  return page.evaluateHandle(async ({ url, fallAfterSeconds }) => {
    const { createFallingPlatformScene } = await import(url) as typeof fixture;
    return createFallingPlatformScene(fallAfterSeconds);
  }, { url: "/src/game/platforms/tests/falling-platform.ts", fallAfterSeconds });
}
