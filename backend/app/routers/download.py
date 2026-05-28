import os

from fastapi import APIRouter
from fastapi.responses import FileResponse, JSONResponse

from app.models import ErrorResponse
from app.services.session_store import session_store
from app.utils.logger import get_logger

router = APIRouter(tags=["download"])
logger = get_logger(__name__)

_XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _error_response(status_code: int, detail: str, codigo: str) -> JSONResponse:
    """Helper to return a structured ErrorResponse as JSONResponse."""
    return JSONResponse(
        status_code=status_code,
        content=ErrorResponse(detail=detail, codigo=codigo).model_dump(),
    )


@router.get("/download/{session_id}")
async def download_file(session_id: str) -> FileResponse | JSONResponse:
    """Returns the annotated Excel file for a previously processed session.

    Args:
        session_id: UUID4 string returned by the /upload endpoint.

    Returns:
        FileResponse streaming the annotated .xlsx file.

    Raises:
        404: Session not found or expired.
    """
    # --- Retrieve session ---
    entry = session_store.get(session_id)
    if entry is None:
        logger.warning(
            "Session not found for download",
            extra={"session_id": session_id},
        )
        return _error_response(
            404,
            f"Session '{session_id}' not found or has expired.",
            "SESSION_NOT_FOUND",
        )

    report, file_path = entry

    # --- Verify file exists on disk ---
    if not os.path.isfile(file_path):
        logger.error(
            "Annotated file missing from disk",
            extra={"session_id": session_id, "file_path": file_path},
        )
        return _error_response(
            404,
            f"Annotated file for session '{session_id}' is no longer available.",
            "SESSION_NOT_FOUND",
        )

    download_filename = f"cuadratura_anotado_{session_id}.xlsx"

    # --- Audit log ---
    logger.info(
        "Download requested",
        extra={
            "session_id": session_id,
            "file_path": file_path,
            "download_filename": download_filename,
            "filename_original": report.resumen.archivo_nombre,
        },
    )

    return FileResponse(
        path=file_path,
        media_type=_XLSX_MEDIA_TYPE,
        filename=download_filename,
        headers={
            "Content-Disposition": f'attachment; filename="{download_filename}"',
        },
    )
