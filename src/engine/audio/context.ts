let context: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (context != null) {
    return context;
  }

  context = new AudioContext();

  const resume = () => {
    if (context?.state === "suspended") {
      void context.resume().catch(() => {});
    }
  };

  document.addEventListener("keydown", resume, { capture: true });
  document.addEventListener("pointerdown", resume, { capture: true });

  return context;
}
