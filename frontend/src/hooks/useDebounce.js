import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Delays updating the returned value until `delay` ms have passed
 * since the last change (prevents firing an API call on every keystroke).
 */
export function useDebounce(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/**
 * Ensures `fn` runs at most once every `delay` ms (throttles rapid clicks/actions).
 */
export function useThrottleCallback(fn, delay = 1000) {
  const lastRunRef = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  return useCallback(
    (...args) => {
      const now = Date.now();
      if (now - lastRunRef.current < delay) {
        return undefined;
      }
      lastRunRef.current = now;
      return fnRef.current(...args);
    },
    [delay]
  );
}


/**
 * Throttles a rapidly changing value so updates propagate at most once every `limit` ms.
 */
export function useThrottle(value, limit = 400) {
  const [throttled, setThrottled] = useState(value);
  const lastRanRef = useRef(Date.now());

  useEffect(() => {
    const elapsed = Date.now() - lastRanRef.current;
    if (elapsed >= limit) {
      lastRanRef.current = Date.now();
      setThrottled(value);
      return undefined;
    }
    const timer = setTimeout(() => {
      lastRanRef.current = Date.now();
      setThrottled(value);
    }, limit - elapsed);
    return () => clearTimeout(timer);
  }, [value, limit]);

  return throttled;
}
