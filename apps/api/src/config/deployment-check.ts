/**
 * Revisión de coherencia de la configuración de despliegue (correo, dominio, cookies, archivos).
 * No detiene el arranque: devuelve avisos que se registran al iniciar y se muestran en
 * Administración → Diagnóstico. Nunca incluye valores secretos.
 */
export type CheckLevel = 'ok' | 'warn' | 'error';

export interface DeploymentCheck {
  key: string;
  level: CheckLevel;
  message: string;
}

type Env = Record<string, string | undefined>;

function parseUrl(value?: string): URL | undefined {
  if (!value) return undefined;
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

/** Dominio "registrable" aproximado: las dos últimas etiquetas, o tres si el sufijo es .com.co, .gov.co, etc. */
export function siteOf(host: string): string {
  if (host.endsWith('.onrender.com')) return host; // onrender.com está en la Public Suffix List
  const parts = host.split('.');
  const n = /^(com|net|org|gov|edu)$/.test(parts.at(-2) ?? '') && parts.at(-1)?.length === 2 ? 3 : 2;
  return parts.slice(-n).join('.');
}

/** apiUrl: dirección pública con la que el navegador llama a la API (si se conoce). */
export function checkDeployment(env: Env, apiUrl?: string): DeploymentCheck[] {
  const out: DeploymentCheck[] = [];
  const prod = env.NODE_ENV === 'production';
  const add = (key: string, level: CheckLevel, message: string) =>
    out.push({ key, level, message });

  // ── Enlaces en correos ──
  const web = parseUrl(env.WEB_URL);
  if (!env.WEB_URL) {
    add('WEB_URL', prod ? 'error' : 'warn', 'WEB_URL no está definida: los enlaces de los correos (recuperar contraseña, cuentas de cobro) quedarán rotos.');
  } else if (!web) {
    add('WEB_URL', 'error', `WEB_URL no es una URL válida. Ejemplo: https://app.tudominio.co`);
  } else if (prod && web.protocol !== 'https:') {
    add('WEB_URL', 'error', 'WEB_URL debe empezar por https:// en producción.');
  } else if (web.pathname !== '/' || web.search) {
    add('WEB_URL', 'warn', 'WEB_URL debe ser solo el origen, sin ruta. Ejemplo: https://app.tudominio.co');
  } else {
    add('WEB_URL', 'ok', `Los enlaces de los correos apuntan a ${web.origin}`);
  }

  // ── CORS ──
  const origins = (env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  if (web && !origins.includes(web.origin)) {
    add('CORS_ORIGINS', 'error', `CORS_ORIGINS no incluye ${web.origin}: el navegador bloqueará las llamadas de la web a la API.`);
  } else if (web) {
    add('CORS_ORIGINS', 'ok', `La web ${web.origin} puede llamar a la API.`);
  }

  // ── Cookies de sesión ──
  const sameSite = env.COOKIE_SAMESITE ?? 'lax';
  const api = parseUrl(apiUrl ?? env.API_PUBLIC_URL);
  if (web && api) {
    const sameSiteDomains = siteOf(web.hostname) === siteOf(api.hostname);
    if (sameSite === 'none' && sameSiteDomains) {
      add('COOKIE_SAMESITE', 'warn', `Web y API ya comparten dominio (${siteOf(web.hostname)}): cambia COOKIE_SAMESITE a lax para que Safari y Brave mantengan la sesión.`);
    } else if (sameSite !== 'none' && !sameSiteDomains) {
      add('COOKIE_SAMESITE', 'error', `Web (${web.hostname}) y API (${api.hostname}) están en dominios distintos: con COOKIE_SAMESITE=${sameSite} nadie podrá mantener la sesión al recargar. Usa none o pon ambos bajo tu dominio.`);
    } else {
      add('COOKIE_SAMESITE', 'ok', sameSite === 'none' ? 'Cookie de terceros (Partitioned): Safari y Brave pueden pedir login al recargar hasta usar dominio propio.' : `Cookie de sesión de primer nivel (${sameSite}) en ${siteOf(web.hostname)}.`);
    }
  }

  // ── Correo ──
  if (!env.SMTP_HOST) {
    add('SMTP', prod ? 'error' : 'warn', 'SMTP_HOST no está definida: no se envía ningún correo (recuperar contraseña, cuentas de cobro, avisos).');
  } else {
    const missing = ['SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM'].filter((k) => !env[k]);
    const port = Number(env.SMTP_PORT ?? 587);
    if (missing.length) add('SMTP', 'error', `Faltan ${missing.join(', ')}.`);
    else if (port === 25) add('SMTP', 'error', 'Render bloquea el puerto 25. Usa 587 o 465.');
    else if (env.SMTP_FROM && !/@/.test(env.SMTP_FROM)) add('SMTP', 'error', 'SMTP_FROM debe tener una dirección. Ejemplo: Turnea <no-responder@tudominio.co>');
    else add('SMTP', 'ok', `Correo por ${env.SMTP_HOST}:${port}. Usa "Enviar correo de prueba" para confirmarlo.`);
  }

  // ── Archivos ──
  if ((env.STORAGE_DRIVER ?? 's3') === 'memory') {
    add('STORAGE', prod ? 'error' : 'warn', 'STORAGE_DRIVER=memory: los documentos se pierden al reiniciar.');
  } else {
    const missing = ['STORAGE_ENDPOINT', 'STORAGE_ACCESS_KEY', 'STORAGE_SECRET_KEY'].filter((k) => !env[k]);
    if (missing.length) add('STORAGE', 'error', `Faltan ${missing.join(', ')}: no se podrán subir documentos.`);
    else add('STORAGE', 'ok', `Bucket ${env.STORAGE_BUCKET ?? 'turno-documentos'}. Usa "Probar almacenamiento" para confirmarlo.`);
  }

  return out;
}
