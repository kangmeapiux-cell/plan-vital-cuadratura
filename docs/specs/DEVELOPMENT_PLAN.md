# DEVELOPMENT PLAN: Plan Vital Cuadratura

## 1. ARCHITECTURE OVERVIEW

**System Components:**
- **Backend (FastAPI):** Receives Excel uploads, runs cuadratura validation via pandas, stores results in-memory per session, generates annotated Excel via openpyxl, exposes `/upload`, `/download/{session_id}`, and `/health` endpoints.
- **Frontend (React 18):** Single-page app with drag-and-drop upload (react-dropzone), displays validation report table with color-coded rows, summary card, and download button. Communicates with backend via axios.
- **Session Store:** In-memory Python dict mapping `session_id → (ValidationReport, annotated_file_path)`. No database. TTL-based expiry.
- **Audit Logger:** Structured Python logger writing one line per successful validation to an in-memory/file audit log.

**Folder Structure (per SPEC §4):**
```
plan-vital-cuadratura/
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── main.py
│       ├── models.py
│       ├── routers/
│       │   ├── __init__.py
│       │   ├── upload.py
│       │   └── download.py
│       ├── services/
│       │   ├── __init__.py
│       │   ├── validator.py
│       │   ├── excel_writer.py
│       │   └── session_store.py
│       └── utils/
│           ├── __init__.py
│           └── logger.py
├── frontend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── types/index.ts
│       ├── hooks/useValidation.jsx
│       ├── services/api.js
│       ├── components/
│       │   ├── DropZone.jsx
│       │   ├── ReportTable.jsx
│       │   ├── SummaryCard.jsx
│       │   ├── DownloadButton.jsx
│       │   └── ErrorBanner.jsx
│       └── assets/planvital-logo.png
├── docker-compose.yml
├── .env.example
├── .gitignore
├── run.sh
└── README.md
```

**Data Flow:**
1. Analyst drags `.xlsx` → React `DropZone` → `useValidation` hook → `api.js` POST `/upload`
2. FastAPI `upload.py` → `validator.py` (pandas reads Excel, validates pesos/miles per row) → `excel_writer.py` (openpyxl annotates) → `session_store.py` (stores report + file path)
3. Response `UploadResponse` → `App.jsx` renders `SummaryCard` + `ReportTable` + `DownloadButton`
4. Download click → `api.js` GET `/download/{session_id}` → binary `.xlsx` stream

---

## 2. ACCEPTANCE CRITERIA

1. Uploading a valid `.xlsx` file with columns `descripcion`, `valor_pesos`, `valor_miles` returns HTTP 200 with a `ValidationReport` containing per-row `es_valido`, `diferencia`, and `valor_miles_calculado` fields; rows where `abs(diferencia) <= 0.01` are marked valid.
2. The frontend displays the validation report table with green rows for valid entries and red rows for invalid entries, plus a `SummaryCard` showing `total_filas`, `filas_validas`, `filas_invalidas`, and `tolerancia_usada`.
3. Clicking the download button triggers `GET /download/{session_id}` and returns an annotated `.xlsx` file with green/red cell fills per row status and `Content-Disposition: attachment`.
4. Uploading a non-`.xlsx` file or a file missing required columns returns HTTP 400 with an `ErrorResponse` containing `detail` and `codigo`; the frontend displays the error in `ErrorBanner`.
5. `GET /health` returns `{"status": "ok"}` with HTTP 200; the service starts cleanly with all required environment variables validated on startup.
6. `./run.sh` from a clean clone builds and starts all containers, all healthchecks pass, and the app is accessible at `http://localhost:80`.

---

## TEAM SCOPE (MANDATORY — PARSED BY THE PIPELINE)

- **role-tl** (technical_lead): Item 1 — Foundation
- **role-be** (backend_developer): Items 2, 3
- **role-fe** (frontend_developer): Items 4, 5
- **role-devops** (devops_support): Item 6

---

## 3. EXECUTABLE ITEMS

---

### ITEM 1: Foundation — Pydantic Models, Config, Logger, Session Store, Init Files

**Goal:** Create ALL shared backend contracts and cross-cutting infrastructure that every other backend item imports: all Pydantic models (`ValidationRow`, `ValidationSummary`, `ValidationReport`, `UploadResponse`, `ErrorResponse`), structured logger (`get_logger`), session store (`SessionStore` class with `save`, `get`, `delete`, TTL eviction), environment config loader, and all `__init__.py` files. Also create the TypeScript interfaces file for the frontend.

**Files to create:**
- `backend/app/models.py` (create) — All Pydantic models: `ValidationRow`, `ValidationSummary`, `ValidationReport`, `UploadResponse`, `ErrorResponse` exactly as defined in SPEC §2
- `backend/app/utils/__init__.py` (create) — Empty init
- `backend/app/utils/logger.py` (create) — `get_logger(name: str) -> logging.Logger`: returns structured JSON logger using Python `logging` module; reads `LOG_LEVEL` from env; formats records as JSON with `timestamp`, `level`, `logger`, `message`, `extra` fields
- `backend/app/services/__init__.py` (create) — Empty init
- `backend/app/services/session_store.py` (create) — `SessionStore` singleton: `save(session_id: str, report: ValidationReport, file_path: str) -> None`; `get(session_id: str) -> tuple[ValidationReport, str] | None`; `delete(session_id: str) -> None`; background TTL eviction using `SESSION_TTL_SECONDS` env var; in-memory dict, no DB
- `backend/app/routers/__init__.py` (create) — Empty init
- `backend/requirements.txt` (create) — Pinned: `fastapi==0.111.0`, `uvicorn==0.29.0`, `pandas==2.2.2`, `openpyxl==3.1.2`, `python-multipart==0.0.9`, `pydantic==2.7.1`, `python-dotenv==1.0.1`
- `backend/.env.example` (create) — All backend env vars: `APP_ENV`, `ALLOWED_ORIGINS`, `MAX_FILE_SIZE_MB`, `TOLERANCE`, `SESSION_TTL_SECONDS`, `TMP_DIR`, `LOG_LEVEL` with descriptions and example values
- `frontend/src/types/index.ts` (create) — All TypeScript interfaces exactly as defined in SPEC §2: `ValidationRow`, `ValidationSummary`, `ValidationReport`, `UploadResponse`, `ErrorResponse`

**Dependencies:** None

**Validation:** `cd backend && python -c "from app.models import ValidationRow, ValidationSummary, ValidationReport, UploadResponse, ErrorResponse; from app.utils.logger import get_logger; from app.services.session_store import SessionStore; print('Foundation OK')"` — must print `Foundation OK` with no import errors.

**Role:** role-tl (technical_lead)

---

### ITEM 2: Backend Core — FastAPI App, Validator Service, Excel Writer

**Goal:** Implement the FastAPI application factory (`main.py`) with CORS, router registration, startup env validation, and `/health` endpoint; implement `validate_excel(file_bytes: bytes, filename: str, tolerance: float) -> ValidationReport` in `validator.py` using pandas (reads sheet, validates column presence, computes `valor_miles_calculado = valor_pesos / 1000`, `diferencia`, `es_valido`, handles empty cells/non-numeric/edge cases); implement `write_annotated_excel(report: ValidationReport, source_bytes: bytes, output_path: str) -> None` in `excel_writer.py` using openpyxl (green fill for valid rows, red fill for invalid rows, writes to `TMP_DIR`).

**Files to create:**
- `backend/app/main.py` (create) — FastAPI app factory: validates required env vars on startup (fails fast if missing); configures CORS from `ALLOWED_ORIGINS`; registers `upload_router` and `download_router`; `GET /health` returns `{"status": "ok"}`; uses `get_logger` for structured startup logs
- `backend/app/services/validator.py` (create) — `validate_excel(file_bytes: bytes, filename: str, tolerance: float) -> ValidationReport`: reads Excel with pandas (`openpyxl` engine), validates sheet structure (raises `ValueError` with `codigo` if columns missing or sheet absent), iterates rows building `ValidationRow` list (handles `NaN`, non-numeric → `es_valido=False`, `mensaje_error` set), computes `ValidationSummary`, returns `ValidationReport` with UUID4 `session_id` and ISO 8601 `timestamp`
- `backend/app/services/excel_writer.py` (create) — `write_annotated_excel(report: ValidationReport, source_bytes: bytes, output_path: str) -> None`: loads workbook from `source_bytes` with openpyxl, applies `PatternFill` green (`00FF00`) for valid rows and red (`FF0000`) for invalid rows on all cells in each data row, saves to `output_path`; creates `TMP_DIR` if not exists
- `backend/Dockerfile` (create) — Python 3.11-slim multi-stage build; non-root user `appuser`; `COPY requirements.txt` then `pip install`; `COPY app/ ./app/`; `EXPOSE 8000`; build context: `./backend`; CMD: `uvicorn app.main:app --host 0.0.0.0 --port 8000`

**Dependencies:** Item 1

**Validation:** `cd backend && pip install -r requirements.txt && python -c "from app.services.validator import validate_excel; from app.services.excel_writer import write_annotated_excel; from app.main import app; print('Backend Core OK')"` — must print `Backend Core OK`.

**Role:** role-be (backend_developer)

---

### ITEM 3: Backend Routers — POST /upload and GET /download/{session_id}

**Goal:** Implement the two API route handlers: `POST /upload` in `upload.py` (receives multipart file, validates extension and size, calls `validate_excel`, calls `write_annotated_excel`, saves to `session_store`, returns `UploadResponse`) and `GET /download/{session_id}` in `download.py` (retrieves session from store, streams annotated `.xlsx` file as `FileResponse` with correct headers, returns 404 `ErrorResponse` if not found).

**Files to create:**
- `backend/app/routers/upload.py` (create) — `router = APIRouter()`; `POST /upload`: accepts `file: UploadFile`, validates `.xlsx` extension (400 `ErrorResponse` with `codigo="INVALID_FILE_TYPE"` if wrong), validates file size against `MAX_FILE_SIZE_MB` (400 with `codigo="FILE_TOO_LARGE"`), reads bytes, calls `validate_excel` (catches `ValueError` → 400, `Exception` → 500), calls `write_annotated_excel`, saves to `session_store`, logs audit entry via `get_logger`, returns `UploadResponse`; handles pandas parse failure → 422 `ErrorResponse` with `codigo="PARSE_ERROR"`
- `backend/app/routers/download.py` (create) — `router = APIRouter()`; `GET /download/{session_id}`: retrieves from `session_store` (404 `ErrorResponse` with `codigo="SESSION_NOT_FOUND"` if missing), returns `FileResponse` with `media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"` and `Content-Disposition: attachment; filename="cuadratura_anotado_{session_id}.xlsx"`; logs download event via `get_logger`

**Dependencies:** Item 1, Item 2

**Validation:** Start backend with `cd backend && uvicorn app.main:app --port 8000` and run `curl -s http://localhost:8000/health` — must return `{"status":"ok"}`; `curl -X POST http://localhost:8000/upload` with no file must return 422.

**Role:** role-be (backend_developer)

---

### ITEM 4: Frontend Core — Vite Config, App Shell, API Service, useValidation Hook

**Goal:** Implement the Vite project scaffold (`package.json`, `vite.config.js`, `index.html`, `main.jsx`), the axios API service (`api.js`) with `uploadFile(file: File): Promise<UploadResponse>` and `downloadReport(sessionId: string): Promise<void>`, the `useValidation` custom hook managing upload state (`isLoading`, `report`, `error`, `sessionId`) and download trigger, and the root `App.jsx` component that conditionally renders the upload view or the report view based on state.

**Files to create:**
- `frontend/package.json` (create) — dependencies: `react@18.3.1`, `react-dom@18.3.1`, `react-dropzone@14.2.3`, `axios@1.7.2`; devDependencies: `vite@5.2.0`, `@vitejs/plugin-react`; scripts: `dev`, `build`, `preview`
- `frontend/vite.config.js` (create) — `@vitejs/plugin-react`; server proxy: `/api` → `http://localhost:8000`; build output to `dist/`; reads `VITE_API_URL` from env
- `frontend/index.html` (create) — Vite entry HTML; `<div id="root">`; loads `/src/main.jsx`; title from `VITE_APP_TITLE`
- `frontend/src/main.jsx` (create) — `ReactDOM.createRoot(document.getElementById('root')).render(<App />)`
- `frontend/src/App.jsx` (create) — Root component: holds page-level state (`view: 'upload' | 'report'`); renders header with `planvital-logo.png`; renders `DropZone` + `ErrorBanner` in upload view; renders `SummaryCard` + `ReportTable` + `DownloadButton` in report view; passes `useValidation` hook results as props
- `frontend/src/services/api.js` (create) — axios instance with `baseURL` from `VITE_API_URL` env var; `uploadFile(file)`: POST `/upload` multipart, returns `UploadResponse`; `downloadReport(sessionId)`: GET `/download/{sessionId}` as blob, triggers browser download via `URL.createObjectURL`
- `frontend/src/hooks/useValidation.jsx` (create) — `useValidation()` hook: state `{ isLoading, report, error, sessionId }`; `handleUpload(file)` async function calling `api.uploadFile`, sets report/error; `handleDownload()` calling `api.downloadReport(sessionId)`; returns `{ isLoading, report, error, sessionId, handleUpload, handleDownload }`
- `frontend/.env.example` (create) — `VITE_API_URL`, `VITE_APP_TITLE`, `VITE_MAX_FILE_SIZE_MB` with descriptions and example values

**Dependencies:** Item 1

**Validation:** `cd frontend && npm install && npm run build` — must complete without errors and produce `dist/` directory.

**Role:** role-fe (frontend_developer)

---

### ITEM 5: Frontend Components — DropZone, ReportTable, SummaryCard, DownloadButton, ErrorBanner

**Goal:** Implement all five UI components: `DropZone` (react-dropzone wrapper, `.xlsx` only, shows filename, client-side size guard from `VITE_MAX_FILE_SIZE_MB`, loading spinner during upload), `ReportTable` (renders `filas[]` as HTML table with green/red row background per `es_valido`, shows all `ValidationRow` fields), `SummaryCard` (displays `ValidationSummary` stats in card layout), `DownloadButton` (calls `handleDownload`, disabled while loading), and `ErrorBanner` (displays `ErrorResponse.detail` with dismiss button). Also adds the Plan Vital logo asset placeholder.

**Files to create:**
- `frontend/src/components/DropZone.jsx` (create) — `useDropzone` with `accept: {'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx']}`, `maxFiles: 1`; shows dropped filename; rejects non-`.xlsx` with inline error message; shows spinner (`isLoading` prop); calls `onFileAccepted(file)` prop on valid drop; styled drag-active state
- `frontend/src/components/ReportTable.jsx` (create) — Props: `filas: ValidationRow[]`; renders `<table>` with columns: `#`, `Descripción`, `Valor Pesos`, `Valor Miles`, `Miles Calculado`, `Diferencia`, `Estado`, `Mensaje`; row background `#d4edda` (green) if `es_valido`, `#f8d7da` (red) if not; `Estado` cell shows ✅ OK or ❌ NOK badge; numbers formatted with `toLocaleString('es-CL')`
- `frontend/src/components/SummaryCard.jsx` (create) — Props: `resumen: ValidationSummary`; displays `archivo_nombre`, `total_filas`, `filas_validas`, `filas_invalidas`, `tolerancia_usada`; shows overall verdict banner (green "CUADRADO" if `filas_invalidas === 0`, red "DESCUADRADO" otherwise)
- `frontend/src/components/DownloadButton.jsx` (create) — Props: `onDownload: () => void`, `isLoading: boolean`, `sessionId: string | null`; renders `<button>` disabled when `isLoading || !sessionId`; calls `onDownload` on click; shows download icon and label "Descargar Excel Anotado"
- `frontend/src/components/ErrorBanner.jsx` (create) — Props: `error: ErrorResponse | null`, `onDismiss: () => void`; renders dismissible alert div with `error.detail` and `error.codigo`; returns `null` if `error` is null
- `frontend/src/assets/planvital-logo.png` (create) — Placeholder 1×1 transparent PNG (base64 encoded inline); replaced with real logo in production
- `frontend/Dockerfile` (create) — Multi-stage: stage 1 `node:20-alpine` builds with `npm ci && npm run build` (ARG `VITE_API_URL`); stage 2 `nginx:alpine` copies `dist/` to `/usr/share/nginx/html`; custom `nginx.conf` with `try_files $uri /index.html` for SPA routing; `EXPOSE 80`; non-root nginx user

**Dependencies:** Item 1, Item 4

**Validation:** `cd frontend && npm run build` succeeds; open `dist/index.html` in browser — app renders with DropZone visible and no console errors.

**Role:** role-fe (frontend_developer)

---

### ITEM 6: Infrastructure & Deployment — Docker Compose, run.sh, README, .gitignore

**Goal:** Complete Docker orchestration with zero manual steps: `docker-compose.yml` wiring backend (port 8000) and frontend (port 80) with healthchecks and `depends_on: service_healthy`; `run.sh` that validates Docker is running, builds images, waits for healthy status, and prints access URL; root `.env.example` with all variables; `.gitignore` and README with full setup instructions.

**Files to create:**
- `docker-compose.yml` (create) — version `3.8`; `backend` service: `build: context: ./backend`, `ports: 8000:8000`, env vars from `.env`, `healthcheck: test: curl -f http://localhost:8000/health`, `interval: 10s`, `retries: 5`; `frontend` service: `build: context: ./frontend`, `args: VITE_API_URL`, `ports: 80:80`, `depends_on: backend: condition: service_healthy`, `healthcheck: test: curl -f http://localhost:80`; both services use `restart: unless-stopped`
- `.env.example` (create) — Root-level template combining all backend and frontend env vars with inline comments: `APP_ENV=development`, `ALLOWED_ORIGINS=http://localhost:80`, `MAX_FILE_SIZE_MB=50`, `TOLERANCE=0.01`, `SESSION_TTL_SECONDS=3600`, `TMP_DIR=/tmp/cuadratura`, `LOG_LEVEL=INFO`, `VITE_API_URL=http://localhost:8000`, `VITE_APP_TITLE=Plan Vital Cuadratura`, `VITE_MAX_FILE_SIZE_MB=50`
- `.gitignore` (create) — Excludes: `__pycache__/`, `*.pyc`, `*.pyo`, `.env`, `node_modules/`, `dist/`, `build/`, `tmp/`, `*.log`, `.DS_Store`, `*.xlsx` (generated), `.venv/`, `*.egg-info/`
- `run.sh` (create) — Bash script: checks `docker info` (exits with message if Docker not running); copies `.env.example` to `.env` if `.env` absent; runs `docker-compose up --build -d`; polls `docker-compose ps` until both services healthy (max 120s timeout with 5s intervals); prints `✅ App ready at http://localhost:80`; exits non-zero on timeout
- `README.md` (create) — Sections: **Prerequisites** (Docker 24+, docker-compose); **Clone & Run** (`git clone` → `./run.sh`); **Usage** (upload `.xlsx`, view report, download annotated file); **API Endpoints** (POST /upload, GET /download/{id}, GET /health with request/response examples); **Environment Variables** (table of all vars); **Architecture** (brief component description referencing the data flow); **Stopping** (`docker-compose down`)

**Dependencies:** Items 1, 2, 3, 4, 5

**Validation:** `cp .env.example .env && ./run.sh` — both containers reach healthy status; `curl http://localhost:8000/health` returns `{"status":"ok"}`; `curl http://localhost:80` returns HTML with status 200; no manual steps required beyond `./run.sh`.

**Role:** role-devops (devops_support)