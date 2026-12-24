import { useLayoutEffect, type RefObject } from 'react';

/**
 * Publica en --pill-x y --pill-w la posición del elemento .active de una navegación, para que el
 * fondo se deslice de una pestaña a otra. `key` es lo que cambia al navegar (la ruta).
 */
export function useSlidingPill(nav: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('.active');
      el.style.setProperty('--pill-x', `${active?.offsetLeft ?? 0}px`);
      el.style.setProperty('--pill-w', `${active?.offsetWidth ?? 0}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [nav, key]);
}
