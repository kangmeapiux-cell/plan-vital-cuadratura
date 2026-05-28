import os
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from app.models import ErrorResponse, UploadResponse
from app.services.excel_writer import write_annotated_excel, get_output_path
from app.services.session_store import session_store
from app.services.validator import validate_excel
from app.utils.logger import get_logger

router = APIRouter(tags=["upload"])
logger = get_logger(__name__)

_MAX_FILE_SIZE_MB: float = float(os.environ.get("MAX_FILE_SIZE_MB", "10"))
_MAX_FILE_SIZE_BYTES: int = int(_MAX_FILE_SIZE_MB * 1024 * 1024)


def _error_response(status_code: int, detail: str, codigo: str) -> JSONResponse:
    """Helper to return a structured ErrorResponse as JSONResponse."""
    return JSONResponse(
        status_code=status_code,
        content=ErrorResponse(detail=detail, codigo=codigo).model_dump(),
    )


@router.post("/upload", response_model=UploadResponse)
async def upload_file(
    file: Annotated[UploadFile, File(description="Excel .xlsx file to validate")],
) -> JSONResponse:
    """Receives an Excel file, runs cuadratura validation, returns full report.

    Args:
        file: Uploaded .xlsx file via multipart/form-data.

    Returns:
        UploadResponse with session_id and ValidationReport.

    Raises:
        400: Invalid file type, file too large, missing columns, or ValueError from validator.
        422: Pandas parse failure.
        500: Unexpected server error.
    """
    filename = file.filename or ""

    # --- Validate file extension ---
    if not filename.lower().endswith(".xlsx"):
        logger.warning(
            "Invalid file type uploaded",
            extra={"filename": filename},
        )
        return _error_response(
            400,
            f"Invalid file type: '{filename}'. Only .xlsx files are accepted.",
            "INVALID_FILE_TYPE",
        )

    # --- Read file bytes ---
    try:
        file_bytes = await file.read()
    except Exception as exc:
        logger.error("Failed to read uploaded file", extra={"error": str(exc)})
        return _error_response(
            500,
            f"Failed to read uploaded file: {exc}",
            "READ_ERROR",
        )

    # --- Validate file size ---
    if len(file_bytes) > _MAX_FILE_SIZE_BYTES:
        logger.warning(
            "File too large",
            extra={
                "filename": filename,
                "size_bytes": len(file_bytes),
                "max_bytes": _MAX_FILE_SIZE_BYTES,
            },
        )
        return _error_response(
            400,
            f"File '{filename}' exceeds maximum allowed size of {_MAX_FILE_SIZE_MB} MB.",
            "FILE_TOO_LARGE",
        )

    # --- Run validation ---
    try:
        report = validate_excel(file_bytes, filename)
    except ValueError as exc:
        error_msg = str(exc)
        # Determine codigo from the exception message or attribute
        codigo = getattr(exc, "codigo", None)
        if codigo is None:
            # Try to extract from message patterns
            if "PARSE_ERROR" in error_msg:
                codigo = "PARSE_ERROR"
                return _error_response(422, error_msg, codigo)
            elif "MISSING_COLUMNS" in error_msg:
                codigo = "MISSING_COLUMNS"
            elif "INVALID_FILE" in error_msg:
                codigo = "INVALID_FILE"
            elif "NO_SHEETS" in error_msg:
                codigo = "NO_SHEETS"
            else:
                codigo = "VALIDATION_ERROR"
        logger.warning(
            "Validation ValueError",
            extra={"filename": filename, "error": error_msg, "codigo": codigo},
        )
        # Return 422 for PARSE_ERROR, 400 for others
        if codigo == "PARSE_ERROR":
            return _error_response(422, error_msg, codigo)
        return _error_response(400, error_msg, codigo)
    except Exception as exc:
        error_msg = str(exc)
        codigo = getattr(exc, "codigo", None)
        # Check if it's a wrapped validation error with PARSE_ERROR
        if codigo == "PARSE_ERROR" or "PARSE_ERROR" in error_msg:
            logger.warning(
                "Parse error during validation",
                extra={"filename": filename, "error": error_msg},
            )
            return _error_response(422, error_msg, "PARSE_ERROR")
        logger.error(
            "Unexpected error during validation",
            extra={"filename": filename, "error": error_msg},
        )
        return _error_response(
            500,
            f"Unexpected error processing '{filename}': {exc}",
            "INTERNAL_ERROR",
        )

    # --- Write annotated Excel ---
    try:
        annotated_path = get_output_path(report.session_id)
        write_annotated_excel(report, file_bytes, annotated_path)
    except Exception as exc:
        logger.error(
            "Failed to write annotated Excel",
            extra={"session_id": report.session_id, "error": str(exc)},
        )
        return _error_response(
            500,
            f"Failed to generate annotated Excel: {exc}",
            "WRITE_ERROR",
        )

    # --- Save to session store ---
    session_store.save(report.session_id, report, annotated_path)

    # --- Audit log ---
    logger.info(
        "Upload processed successfully",
        extra={
            "session_id": report.session_id,
            "filename": filename,
            "total_filas": report.resumen.total_filas,
            "filas_validas": report.resumen.filas_validas,
            "filas_invalidas": report.resumen.filas_invalidas,
            "tiene_errores": report.tiene_errores,
            "annotated_path": annotated_path,
        },
    )

    response_data = UploadResponse(
        session_id=report.session_id,
        reporte=report,
    )
    return JSONResponse(
        status_code=200,
        content=response_data.model_dump(),
    )
