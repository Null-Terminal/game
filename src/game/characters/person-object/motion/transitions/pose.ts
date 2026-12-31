import type { Step } from "#engine/motion";

import type { StepContext } from "#game/characters/person-object/motion/context";
import type { MovementPose } from "#game/characters/person-object/motion/types";

export function createPoseSteps(applyPose: (pose: MovementPose) => void) {
  const show = (pose: MovementPose) => () => applyPose(pose);

  const showAfter = <Result>(
    operation: Step<StepContext, Result>,
    selectPose: (result: Result) => MovementPose | undefined
  ): Step<StepContext> => (frame) => {
    const pose = selectPose(operation(frame));

    if (pose != null) {
      applyPose(pose);
    }
  };

  return { applyPose, show, showAfter };
}
