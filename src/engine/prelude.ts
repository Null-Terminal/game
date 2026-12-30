import { registerSoundEffect } from "#engine/audio/effects";
import * as soundEffects from "#engine/audio/effects/catalog";

import { registerVisitor } from "#engine/game-objects/visitors";
import * as visitors from "#engine/game-objects/visitors/catalog";

import { registerAnimationHook } from "#engine/animation/hooks";
import * as animationHooks from "#engine/animation/hooks/catalog";

import { registerAnimationDecorator } from "#engine/animation/decorators";
import * as decorators from "#engine/animation/decorators/catalog";

for (const [name, factory] of Object.entries(decorators)) {
  registerAnimationDecorator(name, factory);
}

for (const [name, factory] of Object.entries(soundEffects)) {
  registerSoundEffect(name, factory);
}

for (const [name, factory] of Object.entries(visitors)) {
  registerVisitor(name, factory);
}

for (const [name, definition] of Object.entries(animationHooks)) {
  registerAnimationHook(name, definition);
}
