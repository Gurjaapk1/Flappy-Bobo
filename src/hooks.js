import { useEffect, useRef } from "react";

export function useEvent(target, type, handler, options) {
  useEffect(() => {
    if (!target) return;
    target.addEventListener(type, handler, options);
    return () => target.removeEventListener(type, handler, options);
  }, [target, type, handler, options]);
}

export function useRaf(active, cb) {
  const cbRef = useRef(cb);
  cbRef.current = cb;

  useEffect(() => {
    if (!active) return;
    let rafId, last = performance.now();
    const loop = (t) => {
      const dt = (t - last) / 1000;
      last = t;
      cbRef.current?.(dt);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [active]);
}
