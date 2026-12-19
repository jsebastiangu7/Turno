# Turnea

Porque trabajo sí hay.

> Nombre comercial: **Turnea** (el repositorio y los servicios de Render conservan el nombre `turno`).

Marketplace geolocalizado de turnos de trabajo por horas: las empresas publican turnos (uno o varios cupos) y las personas cercanas los aceptan. Turnea es solo un puente entre empresas y personas; no actúa como empresa de servicios temporales (EST).

## Arquitectura

| Capa | Tecnología |
| --- | --- |
| Frontend | React + TypeScript + Vite, React Router, TanStack Query, React Hook Form + Zod |
| Backend | NestJS (TypeScript, ESM), API REST, DTOs con class-validator, Swagger en `/api/docs` |
| Base de datos | PostgreSQL + PostGIS, Prisma con migraciones versionadas |
| Archivos | Almacenamiento compatible S3: MinIO en desarrollo, Cloudflare R2 en producción |
| Despliegue | Render (API + web estática) + Neon (Postgres con PostGIS) |

```
apps/
  api/   NestJS: auth, RBAC, auditoría, documentos, turnos, matching, contratación
  web/   React: paneles Persona (#F28907), Empresa (#033F73) y Administración
render.yaml          Blueprint de Render
docker-compose.yml   Entorno de desarrollo completo
.env.example         Variables de entorno (sin secretos)
```

### Seguridad

- Autorización siempre en NestJS: guard global JWT (todo es privado salvo `@Public()`) + guard RBAC (`@Roles(...)`).
- Access token JWT corto (15 min) en memoria del navegador; refresh token opaco en cookie `httpOnly`, rotado en cada uso y guardado como hash. Reutilizar un refresh token viejo revoca toda la sesión.
- Contraseñas con Argon2id. Rate limiting, Helmet, CORS restringido, validación estricta de entradas (`whitelist` + `forbidNonWhitelisted`).
- Auditoría (`AuditLog`) de login, logout, cambios de contraseña y acciones críticas.

## Desarrollo local

Requisitos: Docker, o Node 22 + PostgreSQL 16 con PostGIS.

```bash
cp .env.example .env          # completa JWT_*, STORAGE_SECRET_KEY y ADMIN_*
docker compose up
```

- Web: http://localhost:5173
- API: http://localhost:3000/api · Swagger: http://localhost:3000/api/docs
- MinIO: http://localhost:9001

Sin Docker:

```bash
cd apps/api
npx -y npm@11 install
cp ../../.env.example .env     # ajusta DATABASE_URL a tu Postgres con PostGIS
npx prisma migrate deploy && npm run build && npm run seed
npm run start:dev

cd ../web && npx -y npm@11 install && npm run dev
```

> Se usa npm 11 (`npx -y npm@11`) porque el lockfile y la aprobación de scripts de instalación (`allowScripts`) dependen de esa versión.

## Pruebas

```bash
cd apps/api
npm test            # unitarias
npm run test:e2e    # e2e contra una base *_test (ver apps/api/.env.test)
cd ../web && npm test
```

## Despliegue (Render + Neon + Cloudflare R2)

1. **Neon**: crea el proyecto y la base `turno`. Activa PostGIS (la primera migración ejecuta `CREATE EXTENSION postgis`). Copia la cadena *pooled* (`DATABASE_URL`) y la directa (`DIRECT_DATABASE_URL`).
2. **Cloudflare R2**: crea el bucket `turno-documentos` (privado) y un token de API con permisos de lectura/escritura sobre ese bucket.
3. **Render**: *New → Blueprint* apuntando a este repositorio. Completa las variables marcadas como `sync: false` (Neon, R2, SMTP, `CORS_ORIGINS`, `VITE_API_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`). Los secretos JWT se generan solos.
4. **Dominio (SiteGround)**: en *Custom Domains* de Render agrega `app.tudominio.co` (web) y `api.tudominio.co` (API) y crea los registros CNAME que Render indique en el DNS de SiteGround. Con ambos bajo el mismo dominio, cambia `COOKIE_SAMESITE` a `lax`, actualiza `CORS_ORIGINS`/`WEB_URL` (API) y `VITE_API_URL` (web).
   - Mientras web y API vivan en dos `*.onrender.com`, la cookie de sesión es de terceros (`onrender.com` está en la Public Suffix List). Se envía como `Partitioned` (CHIPS) para que Chrome, Edge y Firefox la acepten, pero Safari/iPhone y Brave pueden seguir pidiendo login al recargar. El dominio propio es la solución definitiva.

Guía paso a paso de correo (Resend), Auto-Deploy, subdominios `app.`/`api.` y R2: [docs/infraestructura.md](docs/infraestructura.md). Para comprobar todo en producción: **Administración → Diagnóstico**.

## Fases

1. ✅ **Fundación** — arquitectura, React, NestJS, PostgreSQL/PostGIS, Docker, autenticación, RBAC.
2. ✅ **Registro y validación** — empresas, personas, documentos, panel administrativo.
3. ✅ **Marketplace** — turnos multi-cupo, búsqueda, ranking por proximidad, expansión progresiva del radio.
4. ✅ **Contratación** — aceptaciones, asignaciones, contraofertas, concurrencia atómica.
5. Operación · 6. Reputación · 7. Administración · 8. Producción.

### Concurrencia de cupos

Un cupo solo se ocupa con un `UPDATE shifts … WHERE filled_slots < required_slots AND status IN ('PUBLICADO','ABIERTO') RETURNING …`
dentro de la misma transacción que crea la `ShiftAssignment`. PostgreSQL bloquea la fila del turno: si dos personas
compiten por el último cupo, la segunda no afecta filas y recibe `409 El cupo acaba de ser ocupado por otra persona`.
Barreras adicionales en la base: `CHECK (filled_slots <= required_slots)`, índice único `(shift_id, person_id)` y un
índice único parcial que permite una sola contraoferta pendiente por persona. Orden de bloqueo fijo
(persona → turno → contraofertas) para evitar interbloqueos. Pruebas: `apps/api/test/hiring.e2e-spec.ts`.
