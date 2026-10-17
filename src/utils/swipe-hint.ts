// After a pet is created, Home shows once that its activity cards slide: the
// first card peeks open to its actions and settles back. Set by the Add a pet
// flow on its way to Home, taken by Home once.

let waiting = false;

/** Asks Home to show the swipe hint the next time it's shown. */
export function requestSwipeHint() {
  waiting = true;
}

/** Whether the hint is waiting, handed over once: the next call returns false. */
export function takeSwipeHint(): boolean {
  const asked = waiting;
  waiting = false;
  return asked;
}
