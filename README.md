# Auto Domains — MVP "Flujo del Visitante en 3 Secciones"

Implementación del **MVP** basada en el POC del punto 1.2 del plan estratégico (ver
[`plans/04-plan-mvp-3-secciones.md`](plans/04-plan-mvp-3-secciones.md)). El visitante entra a un enlace único
(`/propuesta/:token`) y recorre un **asistente de 3 secciones**:

1. **Definir palabras de partida**: idea + ciudad + una categoría; nube de palabras sincronizada con checkboxes.
2. **Generar y editar nombres**: ciclo **en el frontend** con `unique-names-generator` (las palabras elegidas son los
   diccionarios), edición de texto de cada base, elección de TLDs múltiples y marcado de **elegidos** (máx 10). Botón
   **"Con IA"** (Gemini) desde el 2.º ciclo y **calificación automática** que reordena por prioridad cuando la lista
   supera el límite configurable.
3. **Validar contra Cloudflare**: vista dual (nube + checkboxes), seleccionar hasta 10 dominios completos, verificar
   disponibilidad real, resultados **solo disponibles** con selección única, **advertencia definitiva** y confirmar.

El flujo se detiene **antes del pago**: el elegido se envía a `POST /api/provisionar` que responde **501 Not Implemented**.

---

## Estructura del repositorio

```
auto-domains/
├── plans/                     # planes y documentación (incluye el RTF del endpoint de disponibilidad)
├── backend/                   # autónomo, se despliega en Railway (Node + TS + Express + Drizzle + Neon)
│   └── src/shared/models.ts   # fuente única de TODOS los modelos (secciones [COMPARTIDOS]/[SOLO BACKEND]/[SOLO FRONTEND])
└── frontend/                  # autónomo, se despliega en Vercel (Angular v22 standalone + Tailwind v4)
```

Cada carpeta tiene su propio `package.json` y `node_modules`; la **autonomía aplica solo a las librerías**
(dependencias de npm). Los **modelos compartidos** viven en un solo archivo dentro del backend
([`backend/src/shared/models.ts`](backend/src/shared/models.ts)) y el frontend los importa desde fuera de su
directorio (`../../../../backend/src/shared/models`), lo cual Vercel resuelve sin problema (el build de Railway
permanece contenido dentro de `backend/`).

---

## Backend (`backend/`)

### Stack
Node LTS (20+), TypeScript (ESM), Express, `express-rate-limit`, `cors`, `drizzle-orm` + `postgres` (Neon),
`@google/genai` (opcional) y consultas reales al Registrar API de Cloudflare (`domain-check`, read-only).

### Instalación y arranque

```bash
cd backend
npm install
npm run dev        # desarrollo (tsx watch)
npm run build      # compilación a dist/
npm start          # producción (node dist/index.js)
```

> **No se usa `dotenv`.** El backend lee las variables de `process.env`; en producción las define Railway y hay
> **valores por defecto hardcodeados para desarrollo local** (ver [`backend/src/config.ts`](backend/src/config.ts)).
> Para desarrollo local define las variables en tu shell, p. ej. PowerShell:
> ```powershell
> $env:DATABASE_URL="postgres://..."; $env:CLOUDFLARE_API_TOKEN="..."; $env:CLOUDFLARE_ACCOUNT_ID="..."; npm run dev
> ```

### Variables de entorno

| Variable | Requerida | Default | Descripción |
|---|---|---|---|
| `PORT` | no | `3000` | Puerto del servidor. |
| `TRUST_PROXY` | no | `1` | Saltos de proxy a confiar (Express `trust proxy`). Detrás de Railway/Vercel evita el error `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` de `express-rate-limit`. Acepta número, `true` o `false`. |
| `CLOUDFLARE_API_TOKEN` | para verificar | — | Token con permisos de lectura del Registrar API (`domain-check`). |
| `CLOUDFLARE_ACCOUNT_ID` | para verificar | — | ID de cuenta Cloudflare. |
| `GEMINI_API_KEY` | no | — | Si falta, el MVP funciona sin IA (enriquecer devuelve vacío y calificar usa orden determinista). |
| `GEMINI_MODEL` | no | `gemini-3.5-flash-lite` | Modelo Flash Lite (configurable). |
| `POC_TOKEN` | no | `poc-demo-001` | Token fijo del enlace `/propuesta/:token`. |
| `DATABASE_URL` | para el flujo | — | Neon (Postgres). Si falta, arranca con aviso pero los endpoints de persistencia responden 500 claro. |
| `CORS_ORIGIN` | no | `http://localhost:4200` | Origen permitido por CORS (URL de Vercel en producción). |
| `MAX_VERIFY_CANDIDATES` | no | `10` | Máximo de dominios por verificación **y máximo de "elegidos"** de la Sección 2 (1–20). |
| `MAX_BASES` | no | `40` | Tope de nombres base de la Sección 2 (valida guardar-candidatos). |
| `GEMINI_REDUCE_LIMIT` | no | `30` | Límite de opciones que dispara la calificación automática (reordenar). |

Ver [`backend/.env.example`](backend/.env.example) como referencia.

### Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Estado del backend + conexión a Neon. |
| `POST` | `/api/propuestas` | `crear` — `{ idea, ciudad, categoria, palabras[] }` → `{ propuestaId }`. Crea la propuesta (inicio de la Sección 1). |
| `PATCH` | `/api/propuestas/:id` | `actualizar` — actualiza la Sección 1 sobre la misma propuesta. |
| `GET` | `/api/propuestas/:id` | `rehidratar` — devuelve propuesta + dominios guardados para retomar la sesión al recargar. |
| `POST` | `/api/propuestas/:id/enriquecer` | Botón **"Con IA"** — `{ base[] }` → `{ candidatos: [{ base, peso }] }`. Gemini agrega nombres base. |
| `POST` | `/api/propuestas/:id/calificar` | Automática — `{ base: [{ base, peso }] }` → `{ candidatos: [{ base, peso }] }` reordenados por prioridad. |
| `POST` | `/api/propuestas/:id/candidatos` | `guardar-candidatos` — `{ candidatos: [{ base, tlds[], peso }] }` → persiste en estado `candidato` → `{ dominios[] }`. |
| `POST` | `/api/propuestas/:id/verificar` | `{ dominios[] }` (máx 10) → consulta Cloudflare solo de esos, transiciona `candidato → preguntado → disponible/no_disponible` y devuelve solo disponibles con `pesoNormalizado` y `tier`. |
| `POST` | `/api/propuestas/:id/confirmar` | `{ dominio }` → valida que esté `disponible`, lo marca `solicitado` y devuelve `{ dominio, estado: 'solicitado', siguientePaso: 'pago' }`. |
| `POST` | `/api/provisionar` | `{ dominio }` → **501 Not Implemented** (fin visible del MVP, sin pago). |

Todas las rutas de `/api/propuestas*` requieren token (`?token=` o header `x-poc-token`).
`express-rate-limit` protege `enriquecer`, `calificar` y `verificar` (el enlace es público y cada llamada cuesta
Cloudflare/Gemini).

### Base de datos (Neon + Drizzle)

El MVP **no funciona sin Neon** (persiste propuestas y dominios con la máquina de estados).

```bash
cd backend
# Con DATABASE_URL definida:
npm run db:generate   # genera migración desde src/db/schema.ts
npm run db:migrate    # aplica migraciones en Neon
npm run db:push       # alternativa: empuja el esquema directo
```

Tablas:
- `propuestas` (id, idea, ciudad, **categoria**, **palabras[]**, token, creada_en).
- `dominios` (id, propuesta_id, **base**, **tld**, dominio, peso, estado, tier, reason, timestamps).

Estados por dominio: `candidato → preguntado → disponible/no_disponible → solicitado → asignado` (asignado solo en el
MVP tras pago).

> **Migración:** el cambio de esquema (columnas nuevas + estado `candidato`) requiere regenerar/aplicar migraciones
> en Neon antes de desplegar.

### Prueba viva de disponibilidad (Cloudflare)

Verificación temprana del endpoint real (documentado en
[`plans/external/Cloudflare-API-domain-availability.rtf`](plans/external/Cloudflare-API-domain-availability.rtf)):

```bash
curl -X POST "https://api.cloudflare.com/client/v4/accounts/{account_id}/registrar/domain-check" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"domains":["example.com"]}'
```

> **Guardrail:** `domain-check` es de solo lectura. Nunca se compran dominios ni se crean zonas/DNS.

---

## Frontend (`frontend/`)

### Stack
Angular v22 standalone, Signals, detección de cambios **zoneless** (`provideZonelessChangeDetection()`, **sin
`zone.js`**), `httpResource` con **fetch nativo** (`provideHttpClient(withFetch())`, sin rxjs en el código de la app),
**Tailwind CSS v4** y **`unique-names-generator`** para la generación de nombres en el cliente (Sección 2).

> **Tailwind v4 (sin Vite):** el pipeline de PostCSS del builder esbuild de Angular no completa la generación de
> utilidades (deja `@tailwind utilities` sin resolver), por lo que el CSS se **precompila** con
> `scripts/tailwind-build.mjs` (usa `@tailwindcss/postcss`) y `ng build` empaqueta el resultado
> (`src/styles.tailwind.css`). El comando `npm run build` ya ejecuta el precompilado antes de Angular.

> **Modelos compartidos:** los modelos viven en [`backend/src/shared/models.ts`](backend/src/shared/models.ts)
> (auto-contenido, con secciones `[COMPARTIDOS]`, `[SOLO BACKEND]` y `[SOLO FRONTEND]`). El frontend los importa
> desde fuera de su directorio (`frontend/src/app/propuesta/models.ts` re-exporta `../../../../backend/src/shared/models`).

### Instalación y arranque

```bash
cd frontend
npm install
npm start          # http://localhost:4200 (usa environment.development.ts → apiUrl http://localhost:3000)
npm run build      # build estático (CSR) para Vercel
```

### Configuración
- `src/environments/environment.ts` → producción (ajusta `apiUrl` a la URL pública de Railway antes de desplegar).
  Incluye `maxElegidos` (10), `maxBases` (40) y `geminiReduceLimit` (30), que deben coincidir con el backend.
- `src/environments/environment.development.ts` → desarrollo (`http://localhost:3000`).
- `pocToken` debe coincidir con `POC_TOKEN` del backend (default `poc-demo-001`).

### Componentes del flujo
- `propuesta.component` → asistente (stepper) que orquesta las 3 secciones, la persistencia de la Sección 1
  (crear/actualizar) y la rehidratación de la sesión al recargar.
- `seccion1-definir` → formulario (idea + ciudad), select de categoría y nube de palabras sincronizada.
- `seccion2-generar` → ciclo de generación en el cliente, edición de bases, TLDs, elegidos, "Con IA" y calificación
  automática.
- `seccion3-validar` → vista dual, verificar en Cloudflare, resultados, advertencia definitiva y confirmación → 501.
- `generador-nombres.service` → `unique-names-generator` + diccionarios (`palabras-por-categoria.ts`, port de
  `plans/raw/03-palabras-por-categoria.ts`).

---

## Despliegue "como en producción"

### 1. Neon (obligatorio)
1. Crea un proyecto Neon (ej. `auto-domains-mvp`) y obtén la `DATABASE_URL`.
2. Aplica las migraciones Drizzle (sección anterior) **con el nuevo esquema**.

### 2. Railway (backend)
1. Crea un proyecto y conecta el subfolder `backend/` (o usa el `Dockerfile` / Railway CLI desde `backend/`).
2. Variables: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GEMINI_API_KEY` (opcional), `GEMINI_MODEL`,
   `POC_TOKEN`, `DATABASE_URL`, `CORS_ORIGIN`, `PORT`, `MAX_VERIFY_CANDIDATES`, `MAX_BASES`, `GEMINI_REDUCE_LIMIT`.
3. Anota la URL pública del backend.

### 3. Vercel (frontend)
1. Importa el subfolder `frontend/` (preset Angular) como proyecto separado.
2. Ajusta `apiUrl` en `src/environments/environment.ts` a la URL de Railway y despliega (instala `unique-names-generator`).

### 4. Verificación post-deploy
- `GET /health` responde 200 y reporta DB.
- Abre `https://<frontend>/propuesta/poc-demo-001` y recorre el flujo completo de las 3 secciones.

---

## Validación (sin pruebas unitarias)

El MVP **no incluye pruebas unitarias ni Vite/Vitest** (ni en backend ni frontend). La validación es manual sobre el
deploy con llamadas reales, más la prueba vía `curl` del endpoint `domain-check` (sección Backend).

1. Abre `https://<frontend>/propuesta/poc-demo-001`.
2. **Sección 1:** idea + ciudad + categoría → selecciona palabras en la nube (verifica sincronía nube↔lista) → "Continuar".
3. **Sección 2:** revisa la generación en el cliente; edita un base (p. ej. recortar letras), marca TLDs y elegidos;
   comprueba que "Con IA" aparece desde el ciclo 2; supera el límite (30) y verifica la reordenación automática; el
   botón "Guardar y continuar" se deshabilita si elegidos > 10 o = 0.
4. Recarga la página y verifica que se retoma la sesión (rehidratación).
5. **Sección 3:** selecciona ≤10 dominios completos, verifica (solo viajan los seleccionados), resultados solo
   disponibles con selección única, advertencia definitiva, confirma → en Neon queda `solicitado`; `POST /api/provisionar` → **501**.
6. Guardrail Cloudflare: sin compras ni zonas creadas en el dashboard.
