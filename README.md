# Auto Domains — POC "Generación de Propuesta"

Implementación del POC del punto 1.2 del plan estratégico (ver
[`plans/03-poc-propuesta-generacion.md`](plans/03-poc-propuesta-generacion.md)): el cliente entra a un enlace único
(`/propuesta/:token`), escribe su **idea de negocio** y **ciudad**, el backend genera ~20 candidatos de dominio con
**peso** (motor híbrido: algoritmo propio + Gemini opcional), el visitante elige cuáles consultar contra **Cloudflare**
(máx 10), se verifica la disponibilidad real **solo de los seleccionados** en una vista dual (nube de palabras + lista de
checkboxes ligadas), elige **uno** y confirma. El flujo se detiene **antes del pago**: el elegido se envía a
`POST /api/provisionar` que responde **501 Not Implemented**.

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
| `GEMINI_API_KEY` | no | — | Si falta, el POC funciona solo con el generador propio. |
| `GEMINI_MODEL` | no | `gemini-3.5-flash-lite` | Modelo Flash Lite (configurable). |
| `POC_TOKEN` | no | `poc-demo-001` | Token fijo del enlace `/propuesta/:token`. |
| `DATABASE_URL` | para el flujo | — | Neon (Postgres). Si falta, arranca con aviso pero los endpoints de persistencia responden 500 claro. |
| `CORS_ORIGIN` | no | `http://localhost:4200` | Origen permitido por CORS (URL de Vercel en producción). |
| `MAX_VERIFY_CANDIDATES` | no | `10` | Máximo de dominios por verificación (1–20). |

Ver [`backend/.env.example`](backend/.env.example) como referencia.

### Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Estado del backend + conexión a Neon. |
| `POST` | `/api/propuesta/generar` | `{ idea, ciudad }` → `{ propuestaId, candidatos: [{ dominio, peso }] }`. Crea la propuesta en Neon (no crea filas de dominios). Requiere token (`?token=` o header `x-poc-token`). |
| `POST` | `/api/propuesta/verificar` | `{ propuestaId, dominios[] }` (máx 10) → consulta Cloudflare solo de esos, persiste `preguntado → disponible/no_disponible` y devuelve solo disponibles con `pesoNormalizado` y `tier`. |
| `POST` | `/api/propuesta/confirmar` | `{ propuestaId, dominio }` → valida que esté `disponible`, lo marca `solicitado` y devuelve `{ dominio, estado: 'solicitado', siguientePaso: 'pago' }`. |
| `POST` | `/api/provisionar` | `{ propuestaId, dominio }` → **501 Not Implemented** (fin visible del POC, sin pago). |

`express-rate-limit` protege `generar` y `verificar` (el enlace es público y cada llamada cuesta Cloudflare/Gemini).

### Base de datos (Neon + Drizzle)

El POC **no funciona sin Neon** (persiste propuestas y dominios con la máquina de estados).

```bash
cd backend
# Con DATABASE_URL definida:
npm run db:generate   # genera migración desde src/db/schema.ts
npm run db:migrate    # aplica migraciones en Neon
npm run db:push       # alternativa: empuja el esquema directo
```

Tablas: `propuestas` (id, idea, ciudad, token, creada_en) y `dominios`
(id, propuesta_id, dominio, peso, estado, tier, reason, timestamps). Estados:
`preguntado → disponible/no_disponible → solicitado → asignado` (asignado solo en el MVP tras pago).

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
`zone.js`**), `httpResource` con **fetch nativo** (`provideHttpClient(withFetch())`, sin rxjs en el código de la app)
y **Tailwind CSS v4**.

> **Tailwind v4 (sin Vite):** el pipeline de PostCSS del builder esbuild de Angular no completa la generación de
> utilidades (deja `@tailwind utilities` sin resolver), por lo que el CSS se **precompila** con
> `scripts/tailwind-build.mjs` (usa `@tailwindcss/postcss`) y `ng build` empaqueta el resultado
> (`src/styles.tailwind.css`). El comando `npm run build` ya ejecuta el precompilado antes de Angular.

> **Modelos compartidos:** los modelos viven en [`backend/src/shared/models.ts`](backend/src/shared/models.ts)
> (auto-contenido, con secciones `[COMPARTIDOS]`, `[SOLO BACKEND]` y `[SOLO FRONTEND]`). El frontend los importa
> desde fuera de su directorio (`frontend/src/app/propuesta/models.ts` re-exporta `../../../../backend/src/shared/models`).
> Para que el builder de Angular resuelva el archivo fuera del root, el `tsconfig` del frontend usa
> `"rootDir": ".."` e incluye `../../backend/src/shared/**/*.ts` en `tsconfig.app.json`. Al ser tipos puros
> (sin runtime), el bundle de JS no cambia.

### Instalación y arranque

```bash
cd frontend
npm install
npm start          # http://localhost:4200 (usa environment.development.ts → apiUrl http://localhost:3000)
npm run build      # build estático (CSR) para Vercel
```

### Configuración
- `src/environments/environment.ts` → producción (ajusta `apiUrl` a la URL pública de Railway antes de desplegar).
- `src/environments/environment.development.ts` → desarrollo (`http://localhost:3000`).
- `pocToken` debe coincidir con `POC_TOKEN` del backend (default `poc-demo-001`).

### Flujo de la página
1. `/propuesta/:token` → si el token no coincide, "Enlace no válido".
2. Formulario (idea + ciudad) → "Generar propuestas".
3. Paso 3a: vista dual ligada (nube + checkboxes), multi-selección máx 10, ciclo repetible de edición/regeneración **sin** consultar Cloudflare.
4. "Verificar disponibilidad" → solo viajan los seleccionados.
5. Paso 3c: solo disponibles, peso normalizado, **selección única**.
6. "Confirmar dominio" → `solicitado` → resumen → `POST /api/provisionar` → **501** (fin del POC, sin pago).

---

## Despliegue "como en producción"

### 1. Neon (obligatorio)
1. Crea un proyecto Neon (ej. `auto-domains-poc`) y obtén la `DATABASE_URL`.
2. Aplica las migraciones Drizzle (sección anterior).

### 2. Railway (backend)
1. Crea un proyecto y conecta el subfolder `backend/` (o usa el `Dockerfile` / Railway CLI desde `backend/`).
2. Variables: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GEMINI_API_KEY` (opcional), `GEMINI_MODEL`,
   `POC_TOKEN`, `DATABASE_URL`, `CORS_ORIGIN`, `PORT`, `MAX_VERIFY_CANDIDATES`.
3. Anota la URL pública del backend.

### 3. Vercel (frontend)
1. Importa el subfolder `frontend/` (preset Angular) como proyecto separado.
2. Ajusta `apiUrl` en `src/environments/environment.ts` a la URL de Railway y despliega.

### 4. Verificación post-deploy
- `GET /health` responde 200 y reporta DB.
- Abre `https://<frontend>/propuesta/poc-demo-001` y recorre el flujo completo.

---

## Validación (sin pruebas unitarias)

El POC **no incluye pruebas unitarias ni Vite/Vitest** (ni en backend ni frontend). La validación es manual sobre el
deploy con llamadas reales, más la prueba vía `curl` del endpoint `domain-check` (sección Backend).

1. Abre `https://<frontend>/propuesta/poc-demo-001`.
2. Idea/ciudad (ej. "Carpintería y muebles" / "Monterrey") → generar.
3. En la vista dual marca varios; verifica la sincronización nube↔lista, el máximo de 10, y el ciclo editar/regenerar **sin** Cloudflare.
4. "Verificar disponibilidad" → solo los seleccionados viajan a Cloudflare.
5. Resultados: solo disponibles, pesos normalizados, selección única.
6. Confirma un dominio → en Neon queda `solicitado`.
7. `POST /api/provisionar` responde **501** (llamado desde la UI) y el flujo termina sin solicitar pago.
8. Guardrail Cloudflare: sin compras ni zonas creadas en el dashboard.
