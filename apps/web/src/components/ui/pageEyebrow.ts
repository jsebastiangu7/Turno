import { createContext } from 'react';

/** Etiqueta superior de las cabeceras de página (la define el layout según el perfil). */
export const PageEyebrowContext = createContext<string | undefined>(undefined);
