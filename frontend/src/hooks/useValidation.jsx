import { useState, useCallback } from 'react';
import { uploadFile, downloadReport } from '../services/api.js';

/**
 * useValidation — custom hook managing the full upload/validate/download lifecycle.
 *
 * State:
 *   isLoading  {boolean}          — true while the upload request is in-flight
 *   report     {ValidationReport|null} — populated after a successful upload
 *   error      {ErrorResponse|null}   — error object { detail, codigo } on failure
 *   sessionId  {string|null}       — UUID returned by /upload, used for /download
 *
 * Actions:
 *   handleUpload(file)  — sends file to backend, updates report/error/sessionId
 *   handleDownload()    — triggers annotated Excel download for current sessionId
 *   resetState()        — clears all state so user can start a new validation
 *
 * Returns:
 *   { isLoading, report, error, sessionId, handleUpload, handleDownload, resetState }
 */
export function useValidation() {
  const [isLoading, setIsLoading] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  /**
   * Uploads the given File to the backend validation endpoint.
   * On success: populates `report` and `sessionId`, clears `error`.
   * On failure: populates `error` with an ErrorResponse object, clears `report`.
   *
   * @param {File} file — the .xlsx file to validate
   * @returns {Promise<void>}
   */
  const handleUpload = useCallback(async (file) => {
    if (!file) {
      setError({ detail: 'Por favor seleccione un archivo Excel (.xlsx) para validar.', codigo: 'FILE_MISSING' });
      return;
    }

    // Reset previous results before starting a new upload
    setIsLoading(true);
    setError(null);
    setReport(null);
    setSessionId(null);

    try {
      /** @type {import('../types/index').UploadResponse} */
      const data = await uploadFile(file);

      if (!data || !data.session_id || !data.reporte) {
        throw new Error('Respuesta inesperada del servidor. Intente nuevamente.');
      }

      setSessionId(data.session_id);
      setReport(data.reporte);
    } catch (err) {
      // Axios errors carry a response object; plain errors do not
      const axiosResponse = err?.response;

      if (axiosResponse) {
        const status = axiosResponse.status;
        const responseData = axiosResponse.data;

        if (status === 400 || status === 422) {
          // Backend returned a structured ErrorResponse
          setError({
            detail: responseData?.detail || 'El archivo no pudo ser procesado. Verifique el formato y las columnas requeridas.',
            codigo: responseData?.codigo || 'VALIDATION_ERROR',
          });
        } else if (status === 500) {
          setError({
            detail: responseData?.detail || 'Error interno del servidor. Por favor intente nuevamente o contacte soporte.',
            codigo: responseData?.codigo || 'INTERNAL_SERVER_ERROR',
          });
        } else {
          setError({
            detail: responseData?.detail || `Error inesperado (HTTP ${status}). Por favor intente nuevamente.`,
            codigo: responseData?.codigo || 'UNEXPECTED_ERROR',
          });
        }
      } else if (err?.code === 'ECONNABORTED' || err?.message?.includes('timeout')) {
        setError({
          detail: 'La solicitud tardó demasiado. El archivo puede ser muy grande o el servidor no responde.',
          codigo: 'TIMEOUT_ERROR',
        });
      } else if (err?.message) {
        setError({
          detail: err.message,
          codigo: 'UNKNOWN_ERROR',
        });
      } else {
        setError({
          detail: 'Ocurrió un error desconocido. Por favor intente nuevamente.',
          codigo: 'UNKNOWN_ERROR',
        });
      }

      setReport(null);
      setSessionId(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Triggers the download of the annotated Excel file for the current session.
   * Requires `sessionId` to be set (i.e., a successful upload must have occurred).
   *
   * @returns {Promise<void>}
   */
  const handleDownload = useCallback(async () => {
    if (!sessionId) {
      setError({
        detail: 'No hay sesión activa para descargar. Por favor suba un archivo primero.',
        codigo: 'NO_SESSION',
      });
      return;
    }

    try {
      await downloadReport(sessionId);
    } catch (err) {
      const axiosResponse = err?.response;

      if (axiosResponse) {
        const status = axiosResponse.status;
        const responseData = axiosResponse.data;

        if (status === 404) {
          setError({
            detail: responseData?.detail || 'La sesión ha expirado o no se encontró el archivo. Por favor suba el archivo nuevamente.',
            codigo: responseData?.codigo || 'SESSION_NOT_FOUND',
          });
        } else {
          setError({
            detail: responseData?.detail || `Error al descargar el reporte (HTTP ${status}). Por favor intente nuevamente.`,
            codigo: responseData?.codigo || 'DOWNLOAD_ERROR',
          });
        }
      } else if (err?.message) {
        setError({
          detail: `Error al descargar: ${err.message}`,
          codigo: 'DOWNLOAD_ERROR',
        });
      } else {
        setError({
          detail: 'No se pudo descargar el reporte. Por favor intente nuevamente.',
          codigo: 'DOWNLOAD_ERROR',
        });
      }
    }
  }, [sessionId]);

  /**
   * Resets all state so the user can start a fresh validation.
   */
  const resetState = useCallback(() => {
    setIsLoading(false);
    setReport(null);
    setError(null);
    setSessionId(null);
  }, []);

  return {
    isLoading,
    report,
    error,
    sessionId,
    handleUpload,
    handleDownload,
    resetState,
  };
}

export default useValidation;
