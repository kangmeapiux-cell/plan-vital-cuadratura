import io
import math
import uuid
from datetime import datetime, timezone
from typing import List

import pandas as pd

from app.models import ValidationReport, ValidationRow, ValidationSummary
from app.utils.logger import get_logger

logger = get_logger(__name__)

# Expected column names (positional: A, B, C)
_COL_DESCRIPCION = "descripcion"
_COL_VALOR_PESOS = "valor_pesos"
_COL_VALOR_MILES = "valor_miles"
_REQUIRED_COLUMNS = {_COL_DESCRIPCION, _COL_VALOR_PESOS, _COL_VALOR_MILES}


def _is_numeric(value) -> bool:
    """Returns True if value can be safely converted to float."""
    if value is None:
        return False
    if isinstance(value, (int, float)):
        return not (isinstance(value, float) and math.isnan(value))
    try:
        float(value)
        return True
    except (ValueError, TypeError):
        return False


def _safe_float(value) -> float:
    """Converts value to float; caller must ensure _is_numeric returned True."""
    return float(value)


def validate_excel(
    file_bytes: bytes,
    filename: str,
    tolerance: float = 0.01,
) -> ValidationReport:
    """Reads an Excel file from bytes and validates cuadratura rules.

    Args:
        file_bytes: Raw bytes of the uploaded .xlsx file.
        filename: Original filename (used in the summary).
        tolerance: Maximum allowed absolute difference between valor_miles
                   and valor_miles_calculado (default 0.01).

    Returns:
        A fully populated ValidationReport.

    Raises:
        ValueError: If the file has no sheets or is missing required columns.
                    The exception message contains a 'codigo' attribute via a
                    custom wrapper so callers can extract it.
    """
    logger.info(
        "Starting Excel validation",
        extra={"filename": filename, "tolerance": tolerance, "size_bytes": len(file_bytes)},
    )

    # --- Load workbook ---
    try:
        excel_file = pd.ExcelFile(io.BytesIO(file_bytes), engine="openpyxl")
    except Exception as exc:
        logger.warning("Failed to open Excel file", extra={"error": str(exc)})
        raise _validation_error(
            f"Cannot open Excel file '{filename}': {exc}",
            "INVALID_FILE",
        ) from exc

    sheet_names = excel_file.sheet_names
    if not sheet_names:
        raise _validation_error(
            f"Excel file '{filename}' has no sheets.",
            "NO_SHEETS",
        )

    # Use first sheet (spec does not mandate a specific sheet name for v1)
    sheet_name = sheet_names[0]
    logger.info("Reading sheet", extra={"sheet": sheet_name})

    try:
        df = pd.read_excel(
            io.BytesIO(file_bytes),
            sheet_name=sheet_name,
            engine="openpyxl",
            header=0,
        )
    except Exception as exc:
        logger.warning("Failed to parse sheet", extra={"error": str(exc)})
        raise _validation_error(
            f"Cannot parse sheet '{sheet_name}' in '{filename}': {exc}",
            "PARSE_ERROR",
        ) from exc

    # --- Validate columns ---
    actual_columns = set(str(c).strip().lower() for c in df.columns)
    # Normalise column names
    df.columns = [str(c).strip().lower() for c in df.columns]

    missing = _REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise _validation_error(
            f"Excel file is missing columns: {sorted(missing)}. "
            f"Required columns are: {sorted(_REQUIRED_COLUMNS)}.",
            "MISSING_COLUMNS",
        )

    # --- Process rows ---
    session_id = str(uuid.uuid4())
    timestamp = datetime.now(tz=timezone.utc).isoformat()
    rows: List[ValidationRow] = []

    for idx, raw_row in df.iterrows():
        row_index = int(idx)  # type: ignore[arg-type]

        # descripcion — coerce to string, handle NaN
        raw_desc = raw_row[_COL_DESCRIPCION]
        if pd.isna(raw_desc) if not isinstance(raw_desc, str) else False:
            descripcion = ""
        else:
            descripcion = str(raw_desc).strip()

        raw_pesos = raw_row[_COL_VALOR_PESOS]
        raw_miles = raw_row[_COL_VALOR_MILES]

        # Check for NaN / non-numeric in valor_pesos
        pesos_ok = _is_numeric(raw_pesos)
        miles_ok = _is_numeric(raw_miles)

        if not pesos_ok:
            rows.append(
                ValidationRow(
                    row_index=row_index,
                    descripcion=descripcion,
                    valor_pesos=0.0,
                    valor_miles=0.0,
                    valor_miles_calculado=0.0,
                    diferencia=0.0,
                    es_valido=False,
                    mensaje_error="Non-numeric value in valor_pesos",
                )
            )
            continue

        if not miles_ok:
            valor_pesos = _safe_float(raw_pesos)
            rows.append(
                ValidationRow(
                    row_index=row_index,
                    descripcion=descripcion,
                    valor_pesos=valor_pesos,
                    valor_miles=0.0,
                    valor_miles_calculado=round(valor_pesos / 1000.0, 10),
                    diferencia=0.0,
                    es_valido=False,
                    mensaje_error="Non-numeric value in valor_miles",
                )
            )
            continue

        valor_pesos = _safe_float(raw_pesos)
        valor_miles = _safe_float(raw_miles)
        valor_miles_calculado = valor_pesos / 1000.0
        diferencia = valor_miles - valor_miles_calculado
        es_valido = abs(diferencia) <= tolerance
        mensaje_error: str | None = None
        if not es_valido:
            mensaje_error = (
                f"Diferencia fuera de tolerancia: "
                f"{diferencia:.6f} (tolerancia={tolerance})"
            )

        rows.append(
            ValidationRow(
                row_index=row_index,
                descripcion=descripcion,
                valor_pesos=valor_pesos,
                valor_miles=valor_miles,
                valor_miles_calculado=valor_miles_calculado,
                diferencia=diferencia,
                es_valido=es_valido,
                mensaje_error=mensaje_error,
            )
        )

    total_filas = len(rows)
    filas_validas = sum(1 for r in rows if r.es_valido)
    filas_invalidas = total_filas - filas_validas

    resumen = ValidationSummary(
        total_filas=total_filas,
        filas_validas=filas_validas,
        filas_invalidas=filas_invalidas,
        tolerancia_usada=tolerance,
        archivo_nombre=filename,
    )

    report = ValidationReport(
        session_id=session_id,
        resumen=resumen,
        filas=rows,
        tiene_errores=filas_invalidas > 0,
        timestamp=timestamp,
    )

    logger.info(
        "Validation complete",
        extra={
            "session_id": session_id,
            "filename": filename,
            "total_filas": total_filas,
            "filas_validas": filas_validas,
            "filas_invalidas": filas_invalidas,
        },
    )
    return report


class _ValidationError(ValueError):
    """ValueError subclass that carries a machine-readable error code."""

    def __init__(self, message: str, codigo: str) -> None:
        super().__init__(message)
        self.codigo = codigo


def _validation_error(message: str, codigo: str) -> _ValidationError:
    """Factory for _ValidationError — keeps call sites clean."""
    return _ValidationError(message, codigo)
