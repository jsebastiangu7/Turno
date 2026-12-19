# Infraestructura de Turnea: pasos en Render, DNS y proveedores

Servicios actuales: API `turno-2bgw` (https://turno-2bgw.onrender.com) y web estática `turnosite` (https://turnosite.onrender.com).
En los ejemplos el dominio es `turnea.co`; cámbialo si usas otro.

Después de cada bloque, entra como administrador a **Administración → Diagnóstico**: muestra qué variable falta o está mal y tiene dos botones de prueba real (correo y documentos).

---

## 1. Correo (SMTP) con Resend

**Por qué Resend:** gratis hasta 100 correos/día y 3.000/mes, SMTP estándar, buena entrega y verificación de dominio sencilla. Alcanza de sobra para la etapa sin clientes. Alternativa: Brevo (300/día gratis).

> Render bloquea los puertos SMTP solo en servicios **Free**. La API está en **Starter**, así que 587 funciona. Si algún día la bajas a Free, los correos dejan de salir.

1. Crea la cuenta en resend.com → **Domains → Add Domain** → `turnea.co`.
2. Resend te muestra 3 o 4 registros DNS (MX y TXT en el subdominio `send`, y un TXT `resend._domainkey`). Créalos en el DNS del dominio (en SiteGround: *Site Tools → Domain → DNS Zone Editor*). No tocan el correo que ya tengas en `@turnea.co`.
3. Espera a que Resend marque el dominio como **Verified**.
4. **API Keys → Create API Key** con permiso *Sending access*. Cópiala (empieza por `re_`).
5. En Render → servicio **turno-2bgw** → **Environment**:

   | Variable | Valor |
   |---|---|
   | `SMTP_HOST` | `smtp.resend.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_USER` | `resend` |
   | `SMTP_PASSWORD` | la API key `re_…` |
   | `SMTP_FROM` | `Turnea <no-responder@turnea.co>` |
   | `WEB_URL` | `https://turnosite.onrender.com` (luego `https://app.turnea.co`) |

6. **Save, rebuild and deploy**. Al terminar, Diagnóstico → **Enviar correo de prueba**. Si llega a spam, el dominio aún no está verificado.

`WEB_URL` es el origen de la web, sin `/` ni ruta al final: con él se arman los enlaces de "recuperar contraseña" y de las cuentas de cobro.

## 2. Auto-Deploy del sitio estático

Render → servicio **turnosite** → **Settings → Build & Deploy → Auto-Deploy**:

- Elige **After CI Checks Pass**. El repositorio ya tiene CI (pruebas de API y web en GitHub Actions); así un cambio que rompa la compilación no llega a producción.
- Confirma que **Branch** sea `main`.
- Haz lo mismo en **turno-2bgw** (API).

Desde ese momento, cada PR fusionado en `main` se publica solo en unos minutos. Para forzar uno: **Manual Deploy → Deploy latest commit**.

## 3. Subdominios `app.` y `api.` (sesión estable en iPhone/Safari y Brave)

Hoy web y API viven en dos `*.onrender.com` distintos, que para el navegador son sitios distintos: Safari y Brave descartan la cookie de sesión y piden login al recargar. Con `app.turnea.co` y `api.turnea.co` son el mismo sitio y la cookie pasa a ser de primer nivel (`COOKIE_SAMESITE=lax`).

Haz los pasos **en este orden**. Si cambias `COOKIE_SAMESITE` antes de que la web use el dominio nuevo, nadie podrá iniciar sesión.

1. **Render → turnosite → Settings → Custom Domains → Add** → `app.turnea.co`.
   **Render → turno-2bgw → Settings → Custom Domains → Add** → `api.turnea.co`.
2. **DNS (SiteGround → DNS Zone Editor → CNAME):**

   | Nombre | Tipo | Apunta a |
   |---|---|---|
   | `app` | CNAME | `turnosite.onrender.com` |
   | `api` | CNAME | `turno-2bgw.onrender.com` |

   Si los nameservers del dominio no son de SiteGround, crea los registros donde estén.
3. En Render, en cada dominio, pulsa **Verify** hasta que aparezca el certificado emitido (de minutos a una hora).
4. **API (turno-2bgw) → Environment**:
   - `CORS_ORIGINS` = `https://app.turnea.co,https://turnosite.onrender.com` (las dos durante la transición)
   - `WEB_URL` = `https://app.turnea.co`
   - `API_PUBLIC_URL` = `https://api.turnea.co`
   - Guarda y despliega. `COOKIE_SAMESITE` sigue en `none` por ahora.
5. **Web (turnosite) → Environment**: `VITE_API_URL` = `https://api.turnea.co/api` → **Save, rebuild and deploy** (Vite la incrusta al compilar; sin recompilar no cambia).
6. **API → Environment**: `COOKIE_SAMESITE` = `lax` → guarda y despliega.
7. Abre `https://app.turnea.co`, inicia sesión, recarga (también desde un iPhone). Diagnóstico debe mostrar todo en **Bien**.
8. Cuando todo funcione, quita `https://turnosite.onrender.com` de `CORS_ORIGINS`. Con `lax`, la dirección vieja ya no puede mantener la sesión; usa solo `app.turnea.co`.

**Volver atrás:** `COOKIE_SAMESITE=none` y `VITE_API_URL=https://turno-2bgw.onrender.com/api` (recompilando la web).

## 4. Documentos en Cloudflare R2

Los documentos se suben a la API, que los guarda en R2. El navegador nunca habla directo con R2 para subir, así que **no hace falta configurar CORS en el bucket**. Para ver un documento se usa una URL firmada de 5 minutos.

1. Cloudflare → **R2 → turno-documentos** debe existir y ser privado (sin acceso público).
2. **R2 → Manage API tokens → Create API token**: permiso **Object Read & Write**, aplicado solo a `turno-documentos`. Copia *Access Key ID* y *Secret Access Key*.
3. **API → Environment**:
   - `STORAGE_DRIVER` = `s3`
   - `STORAGE_ENDPOINT` = `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (el Account ID está en la página de R2)
   - `STORAGE_REGION` = `auto`
   - `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` = los del token
   - `STORAGE_BUCKET` = `turno-documentos`
4. Diagnóstico → **Probar almacenamiento**: sube un archivo, lo descarga con URL firmada, compara el contenido y lo borra. Si falla, el paso en rojo dice qué variable revisar.
5. Prueba final como usuario: registra una persona de prueba, sube su cédula y ábrela desde **Administración → Documentos**.
