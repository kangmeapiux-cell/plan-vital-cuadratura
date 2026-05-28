# SCORING REPORT

## 1. RESULTADO GLOBAL

**Weighted Total Score: 71 / 100**

| Item | Role | Declared Files | Present | Missing | Critical Bugs | Score |
|------|------|---------------|---------|---------|---------------|-------|
| ITEM 1 — Foundation | role-tl | 9 | 9 | 0 | 1 | 92/100 |
| ITEM 2 — Backend Core | role-be | 4 | 3 | 1 | 3 | 58/100 |
| ITEM 3 — Backend Routers | role-be | 2 | 2 | 0 | 2 | 72/100 |
| ITEM 4 — Frontend Core | role-fe | 8 | 7 | 1 | 3 | 62/100 |
| ITEM 5 — Frontend Components | role-fe | 7 | 7 | 0 | 1 | 88/100 |
| ITEM 6 — Infrastructure | role-devops | 5 | 4 | 1 | 4 | 48/100 |

---

## 2. SCORING POR ITEM

---

### ITEM 1 — Foundation (Score: 92/100)

| File | Status | Notes |
|------|--------|-------|
| `backend/app/models.py` | ✅ Exists | All Pydantic models present and correct |
| `backend/app/utils/__init__.py` | ✅ Exists | Empty init present |
| `backend/app/utils/logger.py` | ✅ Exists | JSON formatter implemented correctly |
| `backend/app/services/__init__.py` | ✅ Exists | Empty init present |
| `backend/app/services/session_store.py` | ✅ Exists | TTL eviction, thread-safe, singleton |
| `backend/app/routers/__init__.py` | ✅ Exists | Empty init present |
| `backend/requirements.txt` | ✅ Exists | All pinned versions match spec |
| `backend/.env.example` | ⚠️ Exists with problems | Missing `APP_ENV`, `MAX_FILE_SIZE_MB`, `TOLERANCE` vars required by spec |
| `frontend/src/types/index.ts` | ✅ Exists | All TypeScript interfaces match spec exactly |

**Bug detail:**

- **`backend/.env.example` (lines 1–end):** The file is missing `APP_ENV`, `MAX_FILE_SIZE_MB`, and `TOLERANCE` environment variables that are declared as required in the development plan. The `upload.py` router reads `MAX_FILE_SIZE_MB` from env (line 14: `_MAX_FILE_SIZE_MB: float = float(os.environ.get("MAX_FILE_SIZE_MB", "10"))`), and `validator.py` uses a hardcoded default for tolerance rather than reading `TOLERANCE` from env. The `.env.example` template is incomplete.

**Penalty:** −8 pts (incomplete env template, missing vars that affect runtime behaviour)

---

### ITEM 2 — Backend Core (Score: 58/100)

| File | Status | Notes |
|------|--------|-------|
| `backend/app/main.py` | ✅ Exists | App factory, CORS, health endpoint present |
| `backend/app/services/validator.py` | ✅ Exists | Core logic correct |
| `backend/app/services/excel_writer.py` | ⚠️ Exists with problems | Signature mismatch — see below |
| `backend/Dockerfile` | ❌ Missing | No `backend/Dockerfile` in FILE TREE; only a root `Dockerfile` exists |

**Bug details:**

**BUG 1 — `backend/app/services/excel_writer.py` signature mismatch (critical):**
The plan and `upload.py` call `write_annotated_excel(file_bytes, report)` with two positional arguments (line 52 of `upload.py`: `annotated_path = write_annotated_excel(file_bytes, report)`), but the function signature in `excel_writer.py` is:
```python
def write_annotated_excel(
    report: ValidationReport,
    source_bytes: bytes,
    output_path: str,
) -> None:
```
This requires **three** arguments (`report`, `source_bytes`, `output_path`) and returns `None`, not a path string. The caller in `upload.py` passes only two arguments in the wrong order and expects a return value (the output path). This will raise a `TypeError` at runtime on every upload.

Additionally, `excel_writer.py` defines a separate `get_output_path()` helper but `upload.py` never calls it — the path is never computed before calling `write_annotated_excel`.

**BUG 2 — `backend/Dockerfile` missing (critical):**
The FILE TREE shows only a root-level `Dockerfile` (a combined monolith build), not `backend/Dockerfile`. The `docker-compose.yml` references `build: context: ./backend` (line 4), which requires a `Dockerfile` inside `./backend/`. Without it, `docker compose up --build` will fail for the backend service with "failed to read dockerfile".

**BUG 3 — `backend/app/main.py` double env validation (minor):**
`_validate_env_vars()` is called twice — once in `create_app()` (line 44) and once inside the `lifespan` context manager (line 22). This is redundant but not blocking.

**BUG 4 — `validator.py` does not read `TOLERANCE` from env:**
The plan specifies `TOLERANCE` as an env var. `validate_excel` accepts `tolerance` as a parameter with default `0.01`, but `upload.py` calls `validate_excel(file_bytes, filename)` without passing tolerance, and never reads `os.environ.get("TOLERANCE")`. The env var is effectively ignored.

**Penalties:** −20 pts (missing Dockerfile — critical blocker), −15 pts (signature mismatch — runtime TypeError on every upload), −7 pts (tolerance env var ignored)

---

### ITEM 3 — Backend Routers (Score: 72/100)

| File | Status | Notes |
|------|--------|-------|
| `backend/app/routers/upload.py` | ⚠️ Exists with problems | Calls `write_annotated_excel` with wrong args (see Item 2 bug) |
| `backend/app/routers/download.py` | ✅ Exists | Correct FileResponse, 404 handling, audit log |

**Bug details:**

**BUG 1 — `upload.py` line 52: wrong call to `write_annotated_excel`:**
```python
annotated_path = write_annotated_excel(file_bytes, report)
```
The function signature is `write_annotated_excel(report, source_bytes, output_path)` and returns `None`. This call:
1. Passes arguments in wrong order (bytes first, report second)
2. Omits the required `output_path` argument
3. Assigns `None` to `annotated_path` (since the function has no return value)
4. Then calls `session_store.save(report.session_id, report, annotated_path)` with `None` as the file path

**BUG 2 — `upload.py` line 14: `MAX_FILE_SIZE_MB` read at module load time:**
```python
_MAX_FILE_SIZE_MB: float = float(os.environ.get("MAX_FILE_SIZE_MB", "10"))
```
This is evaluated when the module is imported, before the lifespan startup hook runs. If the env var is set after import (e.g. via dotenv loaded in lifespan), the value will be the default `10` regardless. Minor issue since docker-compose passes env vars before process start.

**BUG 3 — `useValidation.jsx` error state is a string, not `ErrorResponse`:**
`upload.py` returns a proper `ErrorResponse` JSON (`{"detail": "...", "codigo": "..."}`), but `useValidation.jsx` (line 55) sets `setError(detail)` — a plain string — instead of the full `ErrorResponse` object. `ErrorBanner` expects `error.detail` and `error.codigo` (object shape). This means `ErrorBanner` will receive a string and `error.codigo` will be `undefined`. This is a frontend/backend integration bug surfaced by the router's correct response shape.

**Penalties:** −15 pts (wrong `write_annotated_excel` call — same root cause as Item 2 bug, blocks all uploads), −13 pts (error state shape mismatch breaks ErrorBanner)

---

### ITEM 4 — Frontend Core (Score: 62/100)

| File | Status | Notes |
|------|--------|-------|
| `frontend/package.json` | ✅ Exists | Correct versions, scripts present |
| `frontend/vite.config.js` | ⚠️ Exists with problems | Proxy config uses wrong paths — see below |
| `frontend/index.html` | ✅ Exists | Present in FILE TREE |
| `frontend/src/main.jsx` | ✅ Exists | Present in FILE TREE |
| `frontend/src/App.jsx` | ⚠️ Exists with problems | Hook API mismatch — see below |
| `frontend/src/services/api.js` | ✅ Exists | Present in FILE TREE |
| `frontend/src/hooks/useValidation.jsx` | ⚠️ Exists with problems | Exports mismatch, error shape bug |
| `frontend/.env.example` | ❌ Missing | Not in FILE TREE |

**Bug details:**

**BUG 1 — `vite.config.js` proxy paths (lines 10–22):**
The plan specifies the proxy should forward `/api` → `http://localhost:8000`. The actual config proxies `/upload`, `/download`, and `/health` directly. This is a deviation from the plan but functionally equivalent for dev — however `api.js` must call `/upload` and `/download` directly (not `/api/upload`). If `api.js` uses `/api/...` prefix, requests will 404. This needs cross-checking with `api.js` content (not shown), but the proxy config diverges from the plan spec.

**BUG 2 — `App.jsx` hook API mismatch (lines 8–14):**
`App.jsx` destructures `{ isLoading, report, error, sessionId, validate, reset, downloadReport }` from `useValidation()`, but `useValidation.jsx` exports `{ isLoading, report, error, sessionId, handleUpload, handleDownload, resetState }`. The names `validate`, `reset`, and `downloadReport` do not exist in the hook's return value. This will cause:
- `handleValidate` (line 30) calls `validate(selectedFile)` → `validate is not a function` runtime error
- `handleReset` (line 34) calls `reset()` → `reset is not a function`
- `DownloadButton` receives `onDownload={downloadReport}` → `downloadReport is not a function`

**BUG 3 — `useValidation.jsx` error state is string, not `ErrorResponse` object (lines 55, 60, 65):**
The hook sets `setError(detail)` (a string) or `setError('Error interno...')` (a string), but `ErrorBanner` expects `{ detail: string, codigo: string }`. In `App.jsx` line 55: `<ErrorBanner error={error} onDismiss={...}>` — `error.detail` will be `undefined` when `error` is a string, and `error.codigo` will also be `undefined`. The `ErrorBanner` will render but show no meaningful content.

**BUG 4 — `frontend/.env.example` missing:**
Not present in FILE TREE. Required by plan for `VITE_API_URL`, `VITE_APP_TITLE`, `VITE_MAX_FILE_SIZE_MB`.

**Penalties:** −20 pts (hook API name mismatch — runtime crash on upload/reset/download), −10 pts (error shape mismatch), −5 pts (missing .env.example), −3 pts (proxy path deviation)

---

### ITEM 5 — Frontend Components (Score: 88/100)

| File | Status | Notes |
|------|--------|-------|
| `frontend/src/components/DropZone.jsx` | ✅ Exists | Correct accept config, size guard, spinner |
| `frontend/src/components/ReportTable.jsx` | ✅ Exists | Green/red rows, all columns, es-CL formatting |
| `frontend/src/components/SummaryCard.jsx` | ✅ Exists | All summary fields, verdict banner |
| `frontend/src/components/DownloadButton.jsx` | ✅ Exists | Disabled logic, spinner, correct label |
| `frontend/src/components/ErrorBanner.jsx` | ⚠️ Exists with problems | Expects object but receives string from hook |
| `frontend/src/assets/planvital-logo.png` | ✅ Exists | Present in FILE TREE |
| `frontend/Dockerfile` | ✅ Exists | Present in FILE TREE |

**Bug details:**

**BUG 1 — `ErrorBanner.jsx` receives string instead of `ErrorResponse` object:**
As described in Items 3 and 4, `useValidation.jsx` sets error as a plain string. `ErrorBanner` (line 7) does `const detail = error.detail || 'Ha ocurrido...'` — when `error` is a string, `error.detail` is `undefined`, so it falls back to the default message, losing the actual error text. `error.codigo` will also be `undefined`, showing `ERROR_DESCONOCIDO`. The component itself is correctly implemented per spec; the bug is in the data flowing into it.

**BUG 2 — `DropZone.jsx` prop name mismatch:**
`DropZone` expects prop `onFileDrop` (line 17), and `App.jsx` passes `onFileDrop={handleFileDrop}` — this matches. However, `App.jsx` also passes `selectedFile={selectedFile}` which matches the prop name. No bug here.

**BUG 3 — `DownloadButton.jsx` receives `isLoading` prop but `App.jsx` does not pass it:**
`App.jsx` renders `<DownloadButton sessionId={sessionId} onDownload={downloadReport} disabled={!sessionId} />` — it passes `disabled` as a prop but `DownloadButton` does not accept a `disabled` prop; it uses `isLoading` and `sessionId`. The `isLoading` prop is not passed from `App.jsx`, so the button will never show the downloading spinner from the parent's loading state.

**Penalties:** −8 pts (ErrorBanner data shape mismatch, DownloadButton prop mismatch), −4 pts (minor prop inconsistency)

---

### ITEM 6 — Infrastructure & Deployment (Score: 48/100)

| File | Status | Notes |
|------|--------|-------|
| `docker-compose.yml` | ⚠️ Exists with problems | Backend build context points to `./backend` which has no Dockerfile |
| `.env.example` | ⚠️ Exists with problems | Missing `APP_ENV`, `MAX_FILE_SIZE_MB`, `TOLERANCE` |
| `.gitignore` | ✅ Exists | Present in FILE TREE |
| `run.sh` | ✅ Exists | Present in FILE TREE |
| `README.md` | ✅ Exists | Present in FILE TREE |

**Bug details:**

**BUG 1 — `docker-compose.yml` backend build context (line 4):**
```yaml
backend:
  build:
    context: ./backend
```
There is no `backend/Dockerfile` in the FILE TREE. Docker will fail with `failed to read dockerfile: open backend/Dockerfile: no such file or directory`. The only Dockerfile present is the root-level `Dockerfile` which is a combined monolith (builds frontend + serves via FastAPI on port 8080), incompatible with the compose service split.

**BUG 2 — Root `Dockerfile` port mismatch with `docker-compose.yml`:**
The root `Dockerfile` (line 5) sets `ENV PORT=8080` and exposes 8080. The `docker-compose.yml` maps `8000:8000` for the backend. If the root Dockerfile were used, the health check `curl -f http://localhost:8000/health` would fail because the app listens on 8080.

**BUG 3 — `docker-compose.yml` missing `VITE_API_URL` in `.env.example`:**
The compose file references `${VITE_API_URL}` as a build arg (line 18), but the root `.env.example` does include `VITE_API_URL=http://localhost:8000`. This is present — not a bug. However, `APP_ENV`, `MAX_FILE_SIZE_MB`, and `TOLERANCE` are absent from `.env.example`, so the backend container will use hardcoded defaults.

**BUG 4 — `docker-compose.yml` healthcheck uses `wget` not `curl`:**
```yaml
test: ["CMD-SHELL", "wget -q --spider http://localhost:8000/health"]
```
The plan specifies `curl -f http://localhost:8000/health`. The `python:3.11-slim` base image does not include `wget` by default. If the backend Dockerfile doesn't install `wget` or `curl`, the healthcheck will always fail, causing the frontend container to never start (it depends on `service_healthy`). The root `Dockerfile` does not install either tool.

**BUG 5 — `run.sh` not shown but present — cannot verify content:**
File exists in FILE TREE but content not provided. Assumed present.

**Penalties:** −20 pts (missing `backend/Dockerfile` — compose cannot build), −15 pts (port mismatch 8080 vs 8000), −10 pts (wget not available in slim image — healthcheck fails), −7 pts (incomplete .env.example)

---

## 3. PROBLEMAS CRÍTICOS BLOQUEANTES

| # | Problem | File:Line | Impact | Item |
|---|---------|-----------|--------|------|
| 1 | `backend/Dockerfile` does not exist; `docker-compose.yml` references `build: context: ./backend` which requires it | `docker-compose.yml:4` | `docker compose up --build` fails immediately for backend service | ITEM 2, 6 |
| 2 | `write_annotated_excel` called with wrong argument count and order; returns `None` assigned to `annotated_path` | `backend/app/routers/upload.py:52` | Every POST /upload raises `TypeError` at runtime; no file is ever saved | ITEM 2, 3 |
| 3 | `App.jsx` destructures `validate`, `reset`, `downloadReport` from `useValidation()` but hook exports `handleUpload`, `handleDownload`, `resetState` | `frontend/src/App.jsx:8-14` | Upload button click throws "validate is not a function"; reset and download also broken | ITEM 4 |
| 4 | Root `Dockerfile` exposes port 8080; `docker-compose.yml` maps port 8000:8000 and healthcheck hits 8000 | `Dockerfile:5`, `docker-compose.yml:8` | Backend healthcheck always fails; frontend never starts | ITEM 6 |
| 5 | `docker-compose.yml` healthcheck uses `wget` which is not installed in `python:3.11-slim` | `docker-compose.yml:12` | Backend healthcheck command not found; service never becomes healthy | ITEM 6 |
| 6 | `useValidation.jsx` sets `error` as a plain string; `ErrorBanner` expects `{ detail, codigo }` object | `frontend/src/hooks/useValidation.jsx:55,60,65` | ErrorBanner renders fallback text instead of actual error; `codigo` always shows `ERROR_DESCONOCIDO` | ITEM 3, 4 |

---

## 4. VERIFICACIÓN DE ACCEPTANCE CRITERIA

| AC | Status | Explanation |
|----|--------|-------------|
| **AC 1** — Valid `.xlsx` upload returns HTTP 200 with `ValidationReport` containing `es_valido`, `diferencia`, `valor_miles_calculado`; rows with `abs(diferencia) <= 0.01` marked valid | ⚠️ Partial | `validator.py` logic is correct, but `upload.py` calls `write_annotated_excel` with wrong args causing a `TypeError` before the response is returned. The validation itself would work if the writer call were fixed. |
| **AC 2** — Frontend displays report table with green/red rows and `SummaryCard` showing all summary fields | ⚠️ Partial | `ReportTable` and `SummaryCard` are correctly implemented. However, `App.jsx` calls `validate()` (undefined) instead of `handleUpload()`, so the report is never populated in practice. |
| **AC 3** — Download button triggers `GET /download/{session_id}` returning annotated `.xlsx` with green/red fills and `Content-Disposition: attachment` | ⚠️ Partial | `download.py` is correctly implemented. `excel_writer.py` applies correct fills. But `annotated_path` is `None` in session store (due to writer call bug), so the file path lookup will fail or return a non-existent path. |
| **AC 4** — Non-`.xlsx` or missing-columns upload returns HTTP 400 with `ErrorResponse`; frontend shows error in `ErrorBanner` | ⚠️ Partial | Backend correctly returns 400 `ErrorResponse`. Frontend `ErrorBanner` component is correct, but `useValidation` stores error as a plain string, so `ErrorBanner` renders fallback text instead of the actual error detail. |
| **AC 5** — `GET /health` returns `{"status": "ok"}` with HTTP 200; service starts cleanly with env vars validated | ⚠️ Partial | Health endpoint is correctly implemented. However, the backend container cannot start because `backend/Dockerfile` is missing, so the health endpoint is never reachable via compose. |
| **AC 6** — `./run.sh` builds and starts all containers, healthchecks pass, app accessible at `http://localhost:80` | ❌ Fail | Multiple blockers: missing `backend/Dockerfile`, port mismatch (8080 vs 8000), `wget` not available in slim image for healthcheck. `docker compose up --build` will fail. |

---

## 5. ARCHIVOS FALTANTES

| File | Criticality | Reason |
|------|-------------|--------|
| `backend/Dockerfile` | 🔴 CRÍTICO | `docker-compose.yml` uses `build: context: ./backend`; without this file the backend image cannot be built |
| `frontend/.env.example` | 🟡 MEDIO | Required by plan for `VITE_API_URL`, `VITE_APP_TITLE`, `VITE_MAX_FILE_SIZE_MB` documentation |
| `backend/.env.example` (complete) | 🟡 MEDIO | Exists but missing `APP_ENV`, `MAX_FILE_SIZE_MB`, `TOLERANCE` — effectively incomplete |

---

## 6. RECOMENDACIONES DE ACCIÓN

### 🔴 CRÍTICO — Create `backend/Dockerfile`

The compose file requires `backend/Dockerfile`. Create it:

```dockerfile
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

RUN adduser --disabled-password --gecos "" appuser

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/

RUN chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

### 🔴 CRÍTICO — Fix `write_annotated_excel` call in `upload.py`

**File:** `backend/app/routers/upload.py`, line 52

Current (broken):
```python
annotated_path = write_annotated_excel(file_bytes, report)
```

Fix — compute path first, then call with correct signature:
```python
from app.services.excel_writer import write_annotated_excel, get_output_path

# After validate_excel call:
annotated_path = get_output_path(report.session_id)
write_annotated_excel(report, file_bytes, annotated_path)
```

---

### 🔴 CRÍTICO — Fix hook API name mismatch in `App.jsx`

**File:** `frontend/src/App.jsx`, lines 8–14

Current (broken):
```javascript
const {
  isLoading, report, error, sessionId,
  validate, reset, downloadReport,
} = useValidation();
```

Fix:
```javascript
const {
  isLoading, report, error, sessionId,
  handleUpload, resetState, handleDownload,
} = useValidation();
```

Then update usages:
- Line 30: `await validate(selectedFile)` → `await handleUpload(selectedFile)`
- Line 34: `reset()` → `resetState()`
- Line 95: `onDownload={downloadReport}` → `onDownload={handleDownload}`

---

### 🔴 CRÍTICO — Fix `docker-compose.yml` healthcheck (use `curl`, not `wget`)

**File:** `docker-compose.yml`, lines 12–13

Current:
```yaml
test: ["CMD-SHELL", "wget -q --spider http://localhost:8000/health"]
```

Fix (curl is installed in the backend Dockerfile above):
```yaml
test: ["CMD-SHELL", "curl -f http://localhost:8000/health || exit 1"]
```

---

### 🔴 CRÍTICO — Fix port mismatch between root `Dockerfile` and `docker-compose.yml`

The root `Dockerfile` is a monolith for Cloud Run (port 8080). The compose file expects separate services on ports 8000 and 80. Once `backend/Dockerfile` is created (see above), the root `Dockerfile` is only used for Cloud Run deployment and should not be referenced by compose. No change needed to `docker-compose.yml` once `backend/Dockerfile` exists — but verify the root `Dockerfile` is not accidentally used.

---

### 🔠 ALTO — Fix `useValidation.jsx` error state to use `ErrorResponse` object shape

**File:** `frontend/src/hooks/useValidation.jsx`, lines 50–70

Current (broken — sets string):
```javascript
const detail = responseData?.detail || 'El archivo no pudo ser procesado...';
setError(detail);
```

Fix (set full ErrorResponse object):
```javascript
setError({
  detail: responseData?.detail || 'El archivo no pudo ser procesado.',
  codigo: responseData?.codigo || 'VALIDATION_ERROR',
});
```

Apply the same pattern for all other `setError(...)` calls in the hook (lines 60, 65, 70, etc.), always setting `{ detail, codigo }`.

---

### 🟠 ALTO — Add `TOLERANCE` env var reading in `upload.py`

**File:** `backend/app/routers/upload.py`

Add at module level:
```python
_TOLERANCE: float = float(os.environ.get("TOLERANCE", "0.01"))
```

Then pass it to the validator:
```python
report = validate_excel(file_bytes, filename, tolerance=_TOLERANCE)
```

---

### 🟠 ALTO — Add missing env vars to `.env.example` files

**File:** `.env.example` (root) and `backend/.env.example`

Add:
```bash
APP_ENV=development
MAX_FILE_SIZE_MB=50
TOLERANCE=0.01
```

Create `frontend/.env.example`:
```bash
# API base URL (must be reachable from the browser)
VITE_API_URL=http://localhost:8000
# Browser tab title
VITE_APP_TITLE=Plan Vital Cuadratura
# Maximum upload file size in MB (client-side guard)
VITE_MAX_FILE_SIZE_MB=50
```

---

### 🟡 MEDIO — Fix `DownloadButton` prop in `App.jsx`

**File:** `frontend/src/App.jsx`, line ~95

Current:
```jsx
<DownloadButton sessionId={sessionId} onDownload={downloadReport} disabled={!sessionId} />
```

Fix (pass `isLoading` instead of `disabled`, which `DownloadButton` does not accept):
```jsx
<DownloadButton sessionId={sessionId} onDownload={handleDownload} isLoading={isLoading} />
```

---

### 🟢 BAIXO — Remove double `_validate_env_vars()` call in `main.py`

**File:** `backend/app/main.py`, lines 44 and 22

`_validate_env_vars()` is called in both `create_app()` and the `lifespan` handler. Remove the call from `lifespan` to avoid redundancy:

```python
@asynccontextmanager
async def lifespan(application: FastAPI):
    # Remove: origins = _validate_env_vars()
    tmp_dir = os.environ.get("TMP_DIR", "/tmp/cuadratura")
    os.makedirs(tmp_dir, exist_ok=True)
    logger.info("TMP_DIR ready", extra={"tmp_dir": tmp_dir})
    yield
    logger.info("FastAPI app shutting down")
```

---

## MACHINE_READABLE_ISSUES
```json
[
  {
    "severity": "critical",
    "files": ["docker-compose.yml"],
    "description": "docker-compose.yml references build context ./backend but backend/Dockerfile does not exist",
    "fix_hint": "Create backend/Dockerfile with python:3.11-slim base, install curl, copy requirements.txt and app/, expose 8000, CMD uvicorn app.main:app --host 0.0.0.0 --port 8000"
  },
  {
    "severity": "critical",
    "files": ["backend/app/routers/upload.py"],
    "description": "write_annotated_excel called with 2 args in wrong order; function requires 3 args (report, source_bytes, output_path) and returns None, not a path",
    "fix_hint": "Line 52: replace `annotated_path = write_annotated_excel(file_bytes, report)` with `annotated_path = get_output_path(report.session_id); write_annotated_excel(report, file_bytes, annotated_path)` and import get_output_path from excel_writer"
  },
  {
    "severity": "critical",
    "files": ["frontend/src/App.jsx"],
    "description": "App.jsx destructures validate, reset, downloadReport from useValidation() but hook exports handleUpload, resetState, handleDownload — all three are undefined at runtime",
    "fix_hint": "Line 8-14: change destructuring to { isLoading, report, error, sessionId, handleUpload, resetState, handleDownload }; update all call sites: validate->handleUpload, reset->resetState, downloadReport->handleDownload"
  },
  {
    "severity": "critical",
    "files": ["docker-compose.yml"],
    "description": "Healthcheck uses wget which is not installed in python:3.11-slim; healthcheck always fails so frontend service never starts",
    "fix_hint": "Line 12: change test to [\"CMD-SHELL\", \"curl -f http://localhost:8000/health || exit 1\"] and ensure curl is installed in backend/Dockerfile via apt-get install curl"
  },
  {
    "severity": "critical",
    "files": ["Dockerfile", "docker-compose.yml"],
    "description": "Root Dockerfile sets PORT=8080 and exposes 8080; docker-compose maps 8000:8000 and healthcheck hits port 8000 — port mismatch causes healthcheck failure",
    "fix_hint": "Create backend/Dockerfile exposing port 8000 (separate from root Dockerfile which is for Cloud Run). docker-compose.yml backend service should use build: context: ./backend pointing to the new backend/Dockerfile"
  },
  {
    "severity": "critical",
    "files": ["frontend/src/hooks/useValidation.jsx"],
    "description": "setError() is called with a plain string but ErrorBanner expects an ErrorResponse object { detail: string, codigo: string }; ErrorBanner renders fallback text and unknown codigo",
    "fix_hint": "Replace all setError(string) calls with setError({ detail: responseData?.detail || 'message', codigo: responseData?.codigo || 'ERROR_CODE' }) throughout useValidation.jsx"
  }
]
```