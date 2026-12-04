import { useEffect, useState } from 'react';

/** Hora actual que se actualiza sola (por defecto cada 30 s), para avisos como "empieza en 20 min". */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
