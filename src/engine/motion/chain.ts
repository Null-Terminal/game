import type { Condition } from "#engine/motion/transitions";

export type Step<Context, Result = void> = (context: Context) => Result;

interface Rule<Context> {
  when: Condition<Context>;
  run: Step<Context>;
}

export function seq<Context>(...steps: Step<Context>[]): Step<Context> {
  return (context) => {
    for (const step of steps) {
      step(context);
    }
  };
}

export function when<Context>(condition: Condition<Context>, ...steps: Step<Context>[]): Rule<Context> {
  return { when: condition, run: seq(...steps) };
}

export function fallback<Context>(...steps: Step<Context>[]): Rule<Context> {
  return when(() => true, ...steps);
}

export function match<Context>(...rules: Rule<Context>[]): Step<Context> {
  return (context) => rules.find((rule) => rule.when(context))?.run(context);
}
