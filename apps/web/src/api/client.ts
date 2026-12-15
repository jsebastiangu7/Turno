/**
 * Cliente REST de Turnea.
 * - El access token vive solo en memoria (no en localStorage) para reducir el impacto de XSS.
 * - El refresh token viaja en una cookie httpOnly que el navegador envía a /api/auth.
 * - Ante un 401 se intenta renovar la sesión una sola vez (petición compartida) y se reintenta.
 */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshing: Promise<string | null> | null = null;
let onSessionLost: (() => void) | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (t: string | null) => {
    accessToken = t;
  },
  onLost: (fn: () => void) => {
    onSessionLost = fn;
  },
};

export async function refreshSession(): Promise<{ accessToken: string; user: unknown } | null> {
  const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) return null;
  const body = (await res.json()) as { accessToken: string; user: unknown };
  accessToken = body.accessToken;
  return body;
}

async function refreshOnce(): Promise<string | null> {
  refreshing ??= refreshSession()
    .then((r) => r?.accessToken ?? null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown; query?: Record<string, unknown> };

function buildUrl(path: string, query?: Record<string, unknown>) {
  const url = `${API_URL}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) v.forEach((item) => params.append(k, String(item)));
    else params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function api<T = unknown>(path: string, opts: Options = {}, retried = false): Promise<T> {
  const { body, query, headers, ...rest } = opts;
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      ...rest,
      credentials: 'include',
      headers: {
        ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    // fetch solo falla así por red caída, CORS o servidor dormido: nunca dejar al usuario sin mensaje.
    throw new ApiError(0, 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo en unos segundos.');
  }

  if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
    const token = await refreshOnce();
    if (token) return api<T>(path, opts, true);
    onSessionLost?.();
  }

  if (res.status === 204) return undefined as T;
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const raw = (data as { message?: string | string[] })?.message;
    const message = Array.isArray(raw) ? raw.join('. ') : (raw ?? 'Ocurrió un error inesperado');
    throw new ApiError(res.status, message, data);
  }
  return data as T;
}
