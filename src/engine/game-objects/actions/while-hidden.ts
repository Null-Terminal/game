import type { GameObject } from "#engine/game-objects/game-object";

export async function whileHidden<T>(actor: GameObject, action: () => Promise<T>): Promise<T> {
  const { status } = actor;

  if (status.hidden) {
    return action();
  }

  const { abortSignal } = actor;
  status.hidden = true;

  try {
    return await action();

  } finally {
    if (!abortSignal.aborted) {
      status.hidden = false;
    }
  }
}
