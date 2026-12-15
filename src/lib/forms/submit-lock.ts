import { useCallback, useRef, useState } from "react";

/**
 * Stops a form being sent twice. React state (`busy`) updates on the next render, so two very fast
 * clicks or Enter presses could both start a request before the button is disabled. The lock is a
 * plain variable that is set at once, so the second call is ignored.
 */
export function createSubmitLock() {
  let locked = false;
  return {
    get locked() {
      return locked;
    },
    /** Runs `fn` unless a previous run is still going. Returns false when it was ignored. */
    async run(fn: () => Promise<unknown>): Promise<boolean> {
      if (locked) return false;
      locked = true;
      try {
        await fn();
      } finally {
        locked = false;
      }
      return true;
    },
  };
}

/** React version: `busy` for the button's look, `run` for the guarded work. */
export function useSubmitLock() {
  const lock = useRef(createSubmitLock());
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    return lock.current.run(async () => {
      setBusy(true);
      try {
        await fn();
      } finally {
        setBusy(false);
      }
    });
  }, []);
  return { busy, run };
}
