import { useLayoutEffect, type RefObject } from 'react';
import { prefersReducedMotion } from './useScrollProgress';

/**
 * Marca con .in los elementos [data-reveal] cuando entran en pantalla. El estado oculto solo
 * existe bajo .reveal-on, que se añade aquí: sin JavaScript o con "reducir movimiento" todo se ve.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    el.classList.add('reveal-on');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.1 },
    );
    el.querySelectorAll('[data-reveal]').forEach((n) => io.observe(n));
    return () => {
      io.disconnect();
      el.classList.remove('reveal-on');
    };
  }, [root]);
}
