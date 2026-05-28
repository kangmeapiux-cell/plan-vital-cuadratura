import io
import os
from typing import Optional

import openpyxl
from openpyxl.styles import PatternFill

from app.models import ValidationReport
from app.utils.logger import get_logger

logger = get_logger(__name__)

_GREEN_FILL = PatternFill(start_color="00FF00", end_color="00FF00", fill_type="solid")
_RED_FILL = PatternFill(start_color="FF0000", end_color="FF0000", fill_type="solid")

_DEFAULT_TMP_DIR = "/tmp/cuadratura"


def write_annotated_excel(
    report: ValidationReport,
    source_bytes: bytes,
    output_path: str,
) -> None:
    """Writes an annotated Excel file to *output_path*.

    Each data row is coloured green (valid) or red (invalid) based on the
    ValidationReport.  An extra column 'estado' is appended with 'OK' / 'NOK'
    and another column 'mensaje_error' with the error description when present.

    Args:
        report: The ValidationReport produced by validate_excel.
        source_bytes: Raw bytes of the original uploaded .xlsx file.
        output_path: Absolute path where the annotated file will be written.

    Raises:
        OSError: If output_path is invalid or not writable.
    """
    logger.info(
        "Writing annotated Excel",
        extra={"session_id": report.session_id, "output_path": output_path},
    )

    # Ensure the output directory exists.
    output_dir = os.path.dirname(output_path)
    if output_dir:
        os.makedirs(output_dir, exist_ok=True)

    # Load the original workbook so we preserve formatting / extra sheets.
    wb = openpyxl.load_workbook(io.BytesIO(source_bytes))
    ws = wb.active  # annotate the first (active) sheet

    # Determine the header row (row 1) and find the last used column.
    max_col = ws.max_column or 3
    estado_col = max_col + 1
    error_col = max_col + 2

    # Write header labels for the two new columns.
    ws.cell(row=1, column=estado_col, value="estado")
    ws.cell(row=1, column=error_col, value="mensaje_error")

    # Data rows start at Excel row 2 (row 1 is the header).
    for validation_row in report.filas:
        # Excel row = row_index + 2  (header is row 1, data starts at row 2)
        excel_row = validation_row.row_index + 2
        fill = _GREEN_FILL if validation_row.es_valido else _RED_FILL
        estado_text = "OK" if validation_row.es_valido else "NOK"

        # Apply fill to all existing columns in this row.
        for col in range(1, estado_col + 1):
            cell = ws.cell(row=excel_row, column=col)
            cell.fill = fill

        # Write estado and mensaje_error values.
        ws.cell(row=excel_row, column=estado_col, value=estado_text).fill = fill
        error_cell = ws.cell(
            row=excel_row,
            column=error_col,
            value=validation_row.mensaje_error or "",
        )
        error_cell.fill = fill

    # Validate output_path is writable by attempting to open it.
    try:
        wb.save(output_path)
    except (OSError, PermissionError) as exc:
        logger.error(
            "Failed to save annotated Excel",
            extra={"session_id": report.session_id, "output_path": output_path, "error": str(exc)},
        )
        raise OSError(f"Cannot write to output_path '{output_path}': {exc}") from exc

    logger.info(
        "Annotated Excel saved",
        extra={"session_id": report.session_id, "output_path": output_path},
    )


def get_output_path(session_id: str, tmp_dir: Optional[str] = None) -> str:
    """Returns the canonical output file path for a given session.

    Args:
        session_id: UUID4 string identifying the session.
        tmp_dir: Directory to write files into.  Defaults to TMP_DIR env var
                 or /tmp/cuadratura.

    Returns:
        Absolute path string for the annotated Excel file.
    """
    base_dir = tmp_dir or os.environ.get("TMP_DIR", _DEFAULT_TMP_DIR)
    return os.path.join(base_dir, f"cuadratura_anotado_{session_id}.xlsx")
