import { useSyncExternalStore } from "react";

// WHILE A FINGER MOVES SOMETHING ON THE CARD (the quote, the small photo),
// the page under it does not scroll: the scroll and the drag fought for the
// same finger (Dec 26 2026 review). The card says when a drag starts and
// ends; every typing page (src/FormScreen.tsx) reads it, and a gesture that
// never became active never holds the page (dragLock below).
let dragging = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function cardDragStart(): void {
  dragging++;
  emit();
}

export function cardDragEnd(): void {
  dragging = Math.max(0, dragging - 1);
  emit();
}

export function useCardDragging(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => dragging > 0
  );
}

// One gesture's part: on() when it becomes active, off() when it ends, and
// never more than one hold per gesture, however its callbacks arrive.
export function dragLock(): { on: () => void; off: () => void } {
  let held = false;
  return {
    on: () => {
      if (held) return;
      held = true;
      cardDragStart();
    },
    off: () => {
      if (!held) return;
      held = false;
      cardDragEnd();
    },
  };
}
