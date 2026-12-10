import type { Step } from "#engine/motion/chain";

export function command<Context, Result>(step: Step<Context, Result>): () => Step<Context, Result> {
  return () => step;
}
