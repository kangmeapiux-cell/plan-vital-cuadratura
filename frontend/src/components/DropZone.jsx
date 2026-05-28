import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';

const MAX_FILE_SIZE_MB = Number(import.meta.env.VITE_MAX_FILE_SIZE_MB) || 20;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const ACCEPTED_MIME = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
};

/**
 * DropZone component
 *
 * Props:
 *   onFileDrop(file: File) — called when a valid .xlsx file is accepted
 *   selectedFile: File | null — currently selected file (controlled)
 *   isLoading: boolean — shows spinner and disables interaction
 */
export default function DropZone({ onFileDrop, selectedFile, isLoading = false }) {
  const [rejectionError, setRejectionError] = useState(null);

  const onDropAccepted = useCallback(
    (acceptedFiles) => {
      setRejectionError(null);
      if (acceptedFiles.length > 0) {
        onFileDrop(acceptedFiles[0]);
      }
    },
    [onFileDrop]
  );

  const onDropRejected = useCallback((fileRejections) => {
    if (fileRejections.length === 0) return;
    const rejection = fileRejections[0];
    const errors = rejection.errors || [];
    if (errors.some((e) => e.code === 'file-invalid-type')) {
      setRejectionError('Solo se aceptan archivos .xlsx (Excel). Por favor seleccione un archivo válido.');
    } else if (errors.some((e) => e.code === 'file-too-large')) {
      setRejectionError(
        `El archivo supera el tamaño máximo permitido de ${MAX_FILE_SIZE_MB} MB.`
      );
    } else if (errors.some((e) => e.code === 'too-many-files')) {
      setRejectionError('Solo se puede subir un archivo a la vez.');
    } else {
      setRejectionError('Archivo rechazado. Verifique el formato y tamaño.');
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDropAccepted,
    onDropRejected,
    accept: ACCEPTED_MIME,
    maxFiles: 1,
    maxSize: MAX_FILE_SIZE_BYTES,
    disabled: isLoading,
    multiple: false,
  });

  const getBorderColor = () => {
    if (isDragReject) return '#e53e3e';
    if (isDragActive) return '#3182ce';
    if (selectedFile) return '#38a169';
    return '#cbd5e0';
  };

  const getBackgroundColor = () => {
    if (isDragReject) return '#fff5f5';
    if (isDragActive) return '#ebf8ff';
    if (selectedFile) return '#f0fff4';
    return '#f7fafc';
  };

  const containerStyle = {
    border: `2px dashed ${getBorderColor()}`,
    borderRadius: '8px',
    backgroundColor: getBackgroundColor(),
    padding: '40px 24px',
    textAlign: 'center',
    cursor: isLoading ? 'not-allowed' : 'pointer',
    transition: 'border-color 0.2s ease, background-color 0.2s ease',
    outline: 'none',
    userSelect: 'none',
    opacity: isLoading ? 0.7 : 1,
  };

  const iconStyle = {
    fontSize: '48px',
    marginBottom: '12px',
    display: 'block',
  };

  const primaryTextStyle = {
    fontSize: '16px',
    fontWeight: '600',
    color: '#2d3748',
    margin: '0 0 6px 0',
  };

  const secondaryTextStyle = {
    fontSize: '13px',
    color: '#718096',
    margin: '0 0 4px 0',
  };

  const fileNameStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    marginTop: '12px',
    padding: '8px 16px',
    backgroundColor: '#c6f6d5',
    border: '1px solid #9ae6b4',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    color: '#276749',
    maxWidth: '100%',
    wordBreak: 'break-all',
  };

  const rejectionErrorStyle = {
    marginTop: '12px',
    padding: '10px 14px',
    backgroundColor: '#fff5f5',
    border: '1px solid #feb2b2',
    borderRadius: '6px',
    fontSize: '13px',
    color: '#c53030',
    textAlign: 'left',
  };

  const spinnerContainerStyle = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
  };

  const spinnerStyle = {
    width: '36px',
    height: '36px',
    border: '3px solid #e2e8f0',
    borderTop: '3px solid #3182ce',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  };

  const spinnerTextStyle = {
    fontSize: '14px',
    color: '#4a5568',
    fontWeight: '500',
  };

  return (
    <div>
      <div {...getRootProps({ style: containerStyle })}>
        <input {...getInputProps()} />

        {isLoading ? (
          <div style={spinnerContainerStyle}>
            <div style={spinnerStyle} />
            <p style={spinnerTextStyle}>Procesando archivo...</p>
          </div>
        ) : (
          <>
            <span style={iconStyle} role="img" aria-label="archivo Excel">
              📊
            </span>

            {isDragActive && !isDragReject && (
              <p style={primaryTextStyle}>Suelte el archivo aquí...</p>
            )}

            {isDragReject && (
              <p style={{ ...primaryTextStyle, color: '#e53e3e' }}>
                Formato no válido — solo se aceptan archivos .xlsx
              </p>
            )}

            {!isDragActive && !selectedFile && (
              <>
                <p style={primaryTextStyle}>
                  Arrastre su archivo Excel aquí
                </p>
                <p style={secondaryTextStyle}>
                  o haga clic para seleccionar
                </p>
                <p style={secondaryTextStyle}>
                  Solo archivos <strong>.xlsx</strong> · Máximo {MAX_FILE_SIZE_MB} MB
                </p>
              </>
            )}

            {!isDragActive && selectedFile && (
              <>
                <p style={primaryTextStyle}>Archivo seleccionado</p>
                <div style={fileNameStyle}>
                  <span role="img" aria-label="archivo">✅</span>
                  <span>{selectedFile.name}</span>
                  <span style={{ color: '#4a5568', fontWeight: '400', fontSize: '12px' }}>
                    ({(selectedFile.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
                <p style={{ ...secondaryTextStyle, marginTop: '10px' }}>
                  Haga clic o arrastre para cambiar el archivo
                </p>
              </>
            )}
          </>
        )}
      </div>

      {rejectionError && !isLoading && (
        <div style={rejectionErrorStyle} role="alert">
          <strong>⚠️ Archivo rechazado:</strong> {rejectionError}
        </div>
      )}
    </div>
  );
}
