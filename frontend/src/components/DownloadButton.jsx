import React, { useState } from 'react';

/**
 * DownloadButton — triggers annotated Excel download for a given session.
 *
 * Props:
 *   onDownload {Function} — async callback that performs the download
 *   isLoading  {boolean}  — true while a download is in progress
 *   sessionId  {string|null} — UUID returned by /upload; null disables the button
 */
export default function DownloadButton({ onDownload, isLoading = false, sessionId = null }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const isDisabled = isLoading || isDownloading || !sessionId;

  const handleClick = async () => {
    if (isDisabled) return;
    setIsDownloading(true);
    try {
      await onDownload();
    } finally {
      setIsDownloading(false);
    }
  };

  const showSpinner = isDownloading;

  return (
    <button
      onClick={handleClick}
      disabled={isDisabled}
      title={!sessionId ? 'No hay sesión activa para descargar' : 'Descargar Excel anotado con resultados'}
      style={{
        ...styles.button,
        ...(isDisabled ? styles.buttonDisabled : styles.buttonEnabled),
      }}
      aria-label="Descargar Excel Anotado"
      aria-busy={showSpinner}
    >
      {showSpinner ? (
        <span style={styles.content}>
          <span style={styles.spinner} aria-hidden="true" />
          <span>Descargando...</span>
        </span>
      ) : (
        <span style={styles.content}>
          <DownloadIcon />
          <span>Descargar Excel Anotado</span>
        </span>
      )}
    </button>
  );
}

/** Inline SVG download icon — no external dependency required. */
function DownloadIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

const styles = {
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '10px 20px',
    borderRadius: '6px',
    border: 'none',
    fontSize: '14px',
    fontWeight: '600',
    fontFamily: 'inherit',
    cursor: 'pointer',
    transition: 'background-color 0.2s ease, opacity 0.2s ease, transform 0.1s ease',
    minWidth: '200px',
    height: '42px',
    letterSpacing: '0.01em',
    outline: 'none',
  },
  buttonEnabled: {
    backgroundColor: '#1a7f4b',
    color: '#ffffff',
    boxShadow: '0 2px 4px rgba(26, 127, 75, 0.3)',
  },
  buttonDisabled: {
    backgroundColor: '#9ca3af',
    color: '#ffffff',
    cursor: 'not-allowed',
    boxShadow: 'none',
    opacity: 0.7,
  },
  content: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
  },
  spinner: {
    display: 'inline-block',
    width: '16px',
    height: '16px',
    border: '2px solid rgba(255,255,255,0.4)',
    borderTopColor: '#ffffff',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
    flexShrink: 0,
  },
};
