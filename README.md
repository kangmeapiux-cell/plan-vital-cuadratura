# Plan Vital Cuadratura

Automated Excel cuadratura validation tool for cobranzas process.

## Quick Start

1. Clone the repository
2. Run the startup script:
   ```bash
   ./run.sh
   ```
3. Open http://localhost:80 in your browser

The app will be ready without any manual configuration.

## Architecture

- Backend: Python 3.11, FastAPI, pandas, openpyxl
- Frontend: React 18, react-dropzone, Vite
- Infrastructure: Docker, Docker Compose

## Local Development

### Prerequisites
- Docker 24+
- docker-compose
- (Optional) Node 20 and Python 3.11 for local runs

### Running manually

```bash
# Start all services
docker-compose up --build

# In another terminal, verify backend health
curl http://localhost:8000/health

# Access frontend
open http://localhost:80
```

### Environment Variables

See `.env.example` for all configurable settings. Copy to `.env` and adjust.
The startup script does this automatically.

## API Endpoints

- `POST /upload` - Upload Excel for validation
- `GET /download/{session_id}` - Download annotated Excel
- `GET /health` - Health check

## Project Structure

See DEVELOPMENT_PLAN.md for detailed overview.

## License

Internal demo - no license.
