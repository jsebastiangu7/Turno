import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** Aire entre la cabecera fija y el inicio de la sección. */
const HEADER_OFFSET = 88;

/**
 * Lleva a la sección del hash (#precios) al pulsar un enlace o al abrir la página con ese hash.
 * El salto es inmediato a propósito: ocurre mientras el menú aún tapa la página y no depende de un
 * desplazamiento animado de miles de píxeles a través de las secciones con movimiento. Las secciones que se completan con el scroll
 * llevan data-land="end" para caer donde su contenido ya se ve.
 */
export function useHashSections() {
  const { hash, key } = useLocation();
  const action = useNavigationType();
  const first = useRef(true);

  useEffect(() => {
    const isFirst = first.current;
    first.current = false;
    // Con atrás/adelante el navegador ya restaura la posición
    if (!hash || (action === 'POP' && !isFirst)) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!el) return;
    const { top, height } = el.getBoundingClientRect();
    const toEnd = el.dataset.land === 'end' && height > window.innerHeight;
    const offset = toEnd ? height - window.innerHeight : -HEADER_OFFSET;
    window.scrollTo({ top: window.scrollY + top + offset, behavior: 'instant' });
    // El teclado y los lectores de pantalla continúan desde la sección, no desde el menú
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }, [hash, key, action]);
}
