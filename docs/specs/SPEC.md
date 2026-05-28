# SPEC.md

## 1. TECHNOLOGY STACK

| Layer | Technology | Version |
|---|---|---|
| Backend Language | Python | 3.11 |
| Backend Framework | FastAPI | 0.111.0 |
| Data Processing | pandas | 2.2.2 |
| Excel I/O | openpyxl | 3.1.2 |
| ASGI Server | uvicorn | 0.29.0 |
| File Validation | python-multipart | 0.0.9 |
| Frontend Framework | React | 18.3.1 |
| File Upload UI | react-dropzone | 14.2.3 |
| HTTP Client | axios | 1.7.2 |
| Build Tool | Vite | 5.2.0 |
| Containerization | Docker | 24+ |
| Orchestration | docker-compose | 3.8 |
| Cloud Deployment | Google Cloud Run | — |
| Node (build only) | Node.js | 20 LTS |

---

## 2. DATA CONTRACTS

### Python Pydantic Models (`backend/app/models.py`)

```python
from pydantic import BaseModel
from typing import List, Optional

class ValidationRow(BaseModel):
    row_index: int                  # 0-based row index in the Excel sheet
    descripcion: str                # Description/label from column A
    valor_pesos: float              # Raw value in pesos from column B
    valor_miles: float              # Raw value in miles (thousands) from column C
    valor_miles_calculado: float    # valor_pesos / 1000, computed by validator
    diferencia: float               # valor_miles - valor_miles_calculado
    es_valido: bool                 # True if abs(diferencia) <= tolerance
    mensaje_error: Optional[str]    # None if valid, error description if invalid

class ValidationSummary(BaseModel):
    total_filas: int                # Total rows processed
    filas_validas: int              # Count of rows where es_valido == True
    filas_invalidas: int            # Count of rows where es_valido == False
    tolerancia_usada: float         # Tolerance value applied (default 0.01)
    archivo_nombre: str             # Original uploaded filename

class ValidationReport(BaseModel):
    session_id: str                 # UUID4 string identifying this upload session
    resumen: ValidationSummary
    filas: List[ValidationRow]
    tiene_errores: bool             # True if filas_invalidas > 0
    timestamp: str                  # ISO 8601 datetime string of processing

class UploadResponse(BaseModel):
    session_id: str                 # UUID4 string, used for /download endpoint
    reporte: ValidationReport

class ErrorResponse(BaseModel):
    detail: str                     # Human-readable error message
    codigo: str                     # Machine-readable error code
```

### TypeScript Interfaces (`frontend/src/types/index.ts`)

```typescript
export interface ValidationRow {
  row_index: number;
  descripcion: string;
  valor_pesos: number;
  valor_miles: number;
  valor_miles_calculado: number;
  diferencia: number;
  es_valido: boolean;
  mensaje_error: string | null;
}

export interface ValidationSummary {
  total_filas: number;
  filas_validas: number;
  filas_invalidas: number;
  tolerancia_usada: number;
  archivo_nombre: string;
}

export interface ValidationReport {
  session_id: string;
  resumen: ValidationSummary;
  filas: ValidationRow[];
  tiene_errores: boolean;
  timestamp: string;
}

export interface UploadResponse {
  session_id: string;
  reporte: ValidationReport;
}

export interface ErrorResponse {
  detail: string;
  codigo: string;
}
```

---

## 3. API ENDPOINTS

### `POST /upload`
- **Description:** Receives an Excel file, runs cuadratura validation, returns full report and session ID for later download.
- **Content-Type:** `multipart/form-data`
- **Request Body:** Form field `file` — `.xlsx` binary file
- **Response 200:** `UploadResponse`
  ```json
  {
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "reporte": {
      "session_id": "550e8400-e29b-41d4-a716-446655440000",
      "resumen": {
        "total_filas": 42,
        "filas_validas": 40,
        "filas_invalidas": 2,
        "tolerancia_usada": 0.01,
        "archivo_nombre": "cobranzas_mayo.xlsx"
      },
      "filas": [ /* array of ValidationRow */ ],
      "tiene_errores": true,
      "timestamp": "2024-05-20T14:30:00Z"
    }
  }
  ```
- **Response 400:** `ErrorResponse` — invalid file type, missing columns, corrupt file
- **Response 422:** `ErrorResponse` — unprocessable entity (pandas parse failure)
- **Response 500:** `ErrorResponse` — unexpected server error

### `GET /download/{session_id}`
- **Description:** Returns the annotated Excel file for a previously processed session. Rows with errors are highlighted in red; valid rows in green.
- **Path Parameter:** `session_id` — UUID4 string returned by `/upload`
- **Response 200:** Binary `.xlsx` file stream
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="cuadratura_anotado_{session_id}.xlsx"`
- **Response 404:** `ErrorResponse` — session not found or expired

### `GET /health`
- **Description:** Health check for Cloud Run liveness probe.
- **Response 200:**
  ```json
  { "status": "ok" }
  ```

---

## 4. FILE STRUCTURE

```
plan-vital-cuadratura/
├── README.md                          # Project overview, setup instructions, usage
├── .gitignore                         # Ignores __pycache__, node_modules, .env, dist, tmp/
├── .env.example                       # Template for all environment variables
├── docker-compose.yml                 # Orchestrates backend + frontend services locally
├── run.sh                             # One-command local startup script (docker-compose up --build)
│
├── backend/
│   ├── Dockerfile                     # Python 3.11-slim image, exposes port 8000
│   ├── requirements.txt               # All Python dependencies with pinned versions
│   ├── .env.example                   # Backend-specific env vars template
│   └── app/
│       ├── main.py                    # FastAPI app factory, CORS config, router registration
│       ├── models.py                  # All Pydantic models: ValidationRow, ValidationReport, etc.
│       ├── routers/
│       │   ├── __init__.py            # Empty init
│       │   ├── upload.py              # POST /upload endpoint handler
│       │   └── download.py            # GET /download/{session_id} endpoint handler
│       ├── services/
│       │   ├── __init__.py            # Empty init
│       │   ├── validator.py           # Core cuadratura logic: reads Excel, validates pesos vs miles
│       │   ├── excel_writer.py        # Annotates Excel with openpyxl color fills per row status
│       │   └── session_store.py       # In-memory dict mapping session_id → ValidationReport + file path
│       └── utils/
│           ├── __init__.py            # Empty init
│           └── logger.py             # Structured audit logger using Python logging module
│
└── frontend/
    ├── Dockerfile                     # Node 20 build stage → nginx:alpine serve stage, exposes 80
    ├── .env.example                   # Frontend-specific env vars template (VITE_API_URL)
    ├── index.html                     # Vite entry HTML, mounts <div id="root">, loads /src/main.jsx
    ├── vite.config.js                 # Vite config: proxy /api → backend:8000
    ├── package.json                   # React 18, react-dropzone, axios dependencies
    └── src/
        ├── main.jsx                   # ReactDOM.createRoot, renders <App />
        ├── App.jsx                    # Root component: manages page-level state, renders Upload or Report view
        ├── types/
        │   └── index.ts               # All TypeScript interfaces (ValidationRow, ValidationReport, etc.)
        ├── hooks/
        │   └── useValidation.jsx      # Custom hook: useValidation() — upload logic, state, download trigger
        ├── services/
        │   └── api.js                 # axios instance with baseURL, uploadFile(), downloadReport() functions
        ├── components/
        │   ├── DropZone.jsx           # react-dropzone wrapper, accepts .xlsx only, shows file name
        │   ├── ReportTable.jsx        # Renders filas[] as table with color-coded rows
        │   ├── SummaryCard.jsx        # Displays ValidationSummary stats (totals, errors, tolerance)
        │   ├── DownloadButton.jsx     # Triggers GET /download/{session_id} via api.js
        │   └── ErrorBanner.jsx        # Displays ErrorResponse.detail when upload fails
        └── assets/
            └── planvital-logo.png     # Plan Vital brand logo used in header
```

### PORT TABLE

| Service | Listening Port | Path |
|---|---|---|
| backend | 8000 | backend/ |
| frontend | 80 | frontend/ |

---

## 5. ENVIRONMENT VARIABLES

### Backend (`backend/.env.example`)

| Variable | Type | Description | Example Value |
|---|---|---|---|
| `APP_ENV` | string | Runtime environment name | `production` |
| `ALLOWED_ORIGINS` | string | Comma-separated CORS origins | `http://localhost:3000,https://planvital.app` |
| `MAX_FILE_SIZE_MB` | integer | Maximum accepted Excel file size in megabytes | `50` |
| `TOLERANCE` | float | Absolute difference threshold for cuadratura validation | `0.01` |
| `SESSION_TTL_SECONDS` | integer | Seconds before in-memory session expires | `3600` |
| `TMP_DIR` | string | Directory path for storing annotated Excel files | `/tmp/cuadratura` |
| `LOG_LEVEL` | string | Python logging level | `INFO` |

### Frontend (`frontend/.env.example`)

| Variable | Type | Description | Example Value |
|---|---|---|---|
| `VITE_API_URL` | string | Base URL of the FastAPI backend | `http://localhost:8000` |
| `VITE_APP_TITLE` | string | Browser tab title | `Plan Vital Cuadratura` |
| `VITE_MAX_FILE_SIZE_MB` | integer | Client-side file size guard (must match backend) | `50` |

---

## 6. IMPORT CONTRACTS

### Backend

```python
# backend/app/main.py
from app.routers.upload import router as upload_router
from app.routers.download import router as download_router
from app.utils.logger import get_logger

# backend/app/routers/upload.py
from app.models import UploadResponse, ErrorResponse, ValidationReport
from app.services.validator import validate_excel
from app.services.session_store import save_session

# backend/app/routers/download.py
from app.models import ErrorResponse
from app.services.session_store import get_session
from app.services.excel_writer import write_annotated_excel

# backend/app/services/validator.py
# Exports:
from app.services.validator import validate_excel
# validate_excel(file_bytes: bytes, filename: str, tolerance: float) -> ValidationReport

# backend/app/services/excel_writer.py
# Exports:
from app.services.excel_writer import write_annotated_excel
# write_annotated_excel(report: ValidationReport, original_bytes: bytes) -> bytes

# backend/app/services/session_store.py
# Exports:
from app.services.session_store import save_session, get_session
# save_session(session_id: str, report: ValidationReport, annotated_bytes: bytes) -> None
# get_session(session_id: str) -> tuple[ValidationReport, bytes] | None

# backend/app/utils/logger.py
# Exports:
from app.utils.logger import get_logger
# get_logger(name: str) -> logging.Logger
```

### Frontend

```javascript
// frontend/src/services/api.js — named exports
import { uploadFile, downloadReport } from './services/api'
// uploadFile(file: File): Promise<UploadResponse>
// downloadReport(session_id: string): Promise<Blob>

// frontend/src/hooks/useValidation.jsx — default export
import useValidation from './hooks/useValidation'

// frontend/src/types/index.ts — named exports
import { ValidationRow, ValidationSummary, ValidationReport, UploadResponse, ErrorResponse } from './types'
```

---

## 7. FRONTEND STATE & COMPONENT CONTRACTS

### Hook

```
useValidation() → {
  report: ValidationReport | null,
  loading: boolean,
  error: string | null,
  sessionId: string | null,
  uploadFile: (file: File) => Promise<void>,
  downloadReport: () => Promise<void>,
  resetState: () => void
}
```

- `report` — full `ValidationReport` object after successful upload; `null` before first upload or after reset
- `loading` — `true` while POST /upload or GET /download is in-flight
- `error` — `ErrorResponse.detail` string if last request failed; `null` otherwise
- `sessionId` — UUID string from last successful upload; `null` before upload or after reset
- `uploadFile(file)` — calls `api.uploadFile`, sets `report` and `sessionId` on success, sets `error` on failure
- `downloadReport()` — calls `api.downloadReport(sessionId)`, triggers browser file download
- `resetState()` — sets `report`, `sessionId`, `error` all back to `null`

### Components

```
DropZone
  props: {
    onFileAccepted: (file: File) => void,
    loading: boolean,
    disabled: boolean
  }

ReportTable
  props: {
    filas: ValidationRow[],
    tiene_errores: boolean
  }

SummaryCard
  props: {
    resumen: ValidationSummary
  }

DownloadButton
  props: {
    sessionId: string,
    onDownload: () => void,
    loading: boolean
  }

ErrorBanner
  props: {
    error: string | null
  }
```

CRITICAL: The hook property `uploadFile` is used verbatim in `App.jsx` and `DropZone.jsx`. Never rename to `handleUpload`, `submitFile`, or `processFile`. The hook property `downloadReport` is used verbatim in `DownloadButton.jsx`. Never rename to `handleDownload` or `fetchDownload`.

---

## 8. FILE EXTENSION CONVENTION

- **Frontend language:** JavaScript (not TypeScript for `.jsx` files; `types/index.ts` is the single `.ts` exception for interface definitions only)
- **Component files:** `.jsx` — all React components and hooks use `.jsx`
- **Service/utility files:** `.js` — `api.js`, `vite.config.js`
- **Type definitions:** `.ts` — only `src/types/index.ts`
- **Entry point:** `/src/main.jsx` as referenced in `index.html` as `<script type="module" src="/src/main.jsx"></script>`
- **Never mix:** No `.tsx` files anywhere. No `.js` files inside `src/components/` or `src/hooks/`.
- **Vite config:** `vite.config.js` (JavaScript, not TypeScript)
- **All imports inside `.jsx` files omit the extension** per Vite resolver defaults (e.g., `import useValidation from './hooks/useValidation'`)