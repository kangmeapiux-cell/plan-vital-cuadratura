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
