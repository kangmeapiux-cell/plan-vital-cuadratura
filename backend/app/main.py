import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.utils.logger import get_logger

logger = get_logger(__name__)


def _validate_env_vars() -> list[str]:
    """Reads and validates required environment variables.

    Returns:
        List of allowed origins parsed from ALLOWED_ORIGINS.

    Raises:
        RuntimeError: If ALLOWED_ORIGINS is not set or empty.
    """
    allowed_origins_raw = os.environ.get("ALLOWED_ORIGINS", "")
    logger.info(
        "Starting FastAPI app",
        extra={"ALLOWED_ORIGINS": allowed_origins_raw},
    )
    if not allowed_origins_raw.strip():
        raise RuntimeError(
            "Required environment variable ALLOWED_ORIGINS is missing or empty. "
            "Set it to a comma-separated list of allowed origins (e.g. http://localhost:3000)."
        )
    origins = [o.strip() for o in allowed_origins_raw.split(",") if o.strip()]
    if not origins:
        raise RuntimeError(
            "ALLOWED_ORIGINS is set but contains no valid origins after parsing."
        )
    return origins


@asynccontextmanager
async def lifespan(application: FastAPI):
    """FastAPI lifespan context manager — validates env vars on startup."""
    origins = _validate_env_vars()
    logger.info(
        "CORS configured",
        extra={"allowed_origins": origins},
    )
    # Ensure TMP_DIR exists
    tmp_dir = os.environ.get("TMP_DIR", "/tmp/cuadratura")
    os.makedirs(tmp_dir, exist_ok=True)
    logger.info("TMP_DIR ready", extra={"tmp_dir": tmp_dir})
    yield
    logger.info("FastAPI app shutting down")


def create_app() -> FastAPI:
    """Application factory — creates and configures the FastAPI instance."""
    # Validate env vars eagerly so the process crashes fast if misconfigured.
    origins = _validate_env_vars()

    application = FastAPI(
        title="Plan Vital Cuadratura",
        version="1.0.0",
        description="Automated cuadratura validation for cobranzas Excel files.",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register routers
    from app.routers.upload import router as upload_router
    from app.routers.download import router as download_router

    application.include_router(upload_router)
    application.include_router(download_router)

    @application.get("/health", tags=["ops"])
    async def health_check():
        """Liveness probe for Cloud Run."""
        return {"status": "ok"}

    logger.info(
        "Routers registered",
        extra={"routers": ["upload_router", "download_router"]},
    )

    return application


app = create_app()
