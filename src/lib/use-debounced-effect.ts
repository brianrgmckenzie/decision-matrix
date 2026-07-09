import { useEffect, useRef } from "react";

// Runs `effect` `delayMs` after `deps` last changed, skipping the very
// first render (so mounting with initial server-fetched data never fires
// a spurious write).
export function useDebouncedEffect(
  effect: () => void,
  deps: React.DependencyList,
  delayMs: number,
) {
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const timer = setTimeout(effect, delayMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
