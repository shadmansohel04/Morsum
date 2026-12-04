import { useCallback, useRef } from 'react';

/**
 * Returns a callback wrapper that ignores rapid repeated taps within cooldownMs.
 */
export function usePressGuard(cooldownMs = 500) {
  const lastPressRef = useRef(0);

  return useCallback(
    <T extends unknown[]>(fn: (...args: T) => void) =>
      (...args: T) => {
        const now = Date.now();
        if (now - lastPressRef.current < cooldownMs) {
          return;
        }
        lastPressRef.current = now;
        fn(...args);
      },
    [cooldownMs]
  );
}
