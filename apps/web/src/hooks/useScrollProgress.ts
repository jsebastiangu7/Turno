import { useEffect, useRef, type RefObject } from 'react';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Avance del scroll (0 a 1) dentro de una sección, suavizado para que el movimiento tenga inercia.
 * Se publica en la variable CSS --p del elemento y, si se pasa, en `onProgress`.
 * - Sección más alta que la pantalla: 0 cuando su borde superior llega arriba, 1 cuando termina.
 * - Sección más baja: 0 cuando asoma por debajo, 1 cuando sale por arriba.
 * Con "reducir movimiento" no se escucha el scroll: queda fijo en `restAt`.
 */
export function useScrollProgress<T extends HTMLElement>(
  onProgress?: (p: number) => void,
  restAt = 1,
): RefObject<T | null> {
  const ref = useRef<T>(null);
  const callback = useRef(onProgress);
  useEffect(() => {
    callback.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const publish = (p: number) => {
      el.style.setProperty('--p', p.toFixed(4));
      callback.current?.(p);
    };
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      publish(restAt);
      return;
    }

    let frame = 0;
    let current = -1;
    const target = () => {
      const { top, height } = el.getBoundingClientRect();
      const vh = window.innerHeight;
      return height > vh * 1.2 ? clamp01(-top / (height - vh)) : clamp01((vh - top) / (vh + height));
    };
    const tick = () => {
      const goal = target();
      current = current < 0 || Math.abs(goal - current) < 0.0004 ? goal : current + (goal - current) * 0.16;
      publish(current);
      frame = current === goal ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    // Solo se escucha el scroll mientras la sección está cerca de la pantalla
    const io = new IntersectionObserver(
      ([entry]) => {
        wake();
        if (entry.isIntersecting) window.addEventListener('scroll', wake, { passive: true });
        else window.removeEventListener('scroll', wake);
      },
      { rootMargin: '20% 0px' },
    );
    io.observe(el);
    window.addEventListener('resize', wake);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', wake);
    };
  }, [restAt]);

  return ref;
}
