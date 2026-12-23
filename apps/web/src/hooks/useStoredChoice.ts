import { useCallback, useState } from 'react';

/** Preferencia de interfaz guardada en este navegador (tema, tipo de vista). Si no hay storage, vive en memoria. */
export function useStoredChoice<T extends string>(key: string, options: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key) as T | null;
      return saved && options.includes(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  });
  const choose = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Modo privado o storage bloqueado: la elección dura lo que dure la página
      }
    },
    [key],
  );
  return [value, choose] as const;
}
