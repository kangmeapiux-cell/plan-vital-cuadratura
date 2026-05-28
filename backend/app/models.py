from pydantic import BaseModel, field_validator
from typing import List, Optional


class ValidationRow(BaseModel):
    row_index: int
    descripcion: str
    valor_pesos: float
    valor_miles: float
    valor_miles_calculado: float
    diferencia: float
    es_valido: bool
    mensaje_error: Optional[str] = None


class ValidationSummary(BaseModel):
    total_filas: int
    filas_validas: int
    filas_invalidas: int
    tolerancia_usada: float
    archivo_nombre: str

    @field_validator('total_filas', 'filas_validas', 'filas_invalidas')
    @classmethod
    def must_be_non_negative(cls, v: int) -> int:
        if v < 0:
            raise ValueError('Value must be non-negative')
        return v


class ValidationReport(BaseModel):
    session_id: str
    resumen: ValidationSummary
    filas: List[ValidationRow]
    tiene_errores: bool
    timestamp: str


class UploadResponse(BaseModel):
    session_id: str
    reporte: ValidationReport


class ErrorResponse(BaseModel):
    detail: str
    codigo: str
