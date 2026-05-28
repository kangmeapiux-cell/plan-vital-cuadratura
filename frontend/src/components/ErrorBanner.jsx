import React from 'react';

/**
 * ErrorBanner — displays an ErrorResponse with detail and codigo,
 * plus a dismiss button. Returns null when error is null.
 *
 * @param {{ error: import('../types/index').ErrorResponse | null, onDismiss: () => void }} props
 */
export default function ErrorBanner({ error, onDismiss }) {
  if (!error) return null;

  const detail = error.detail || 'Ha ocurrido un error inesperado.';
  const codigo = error.codigo || 'ERROR_DESCONOCIDO';

  return (
    <div style={styles.banner} role="alert" aria-live="assertive">
      <div style={styles.content}>
        <span style={styles.icon} aria-hidden="true">⚠️</span>
        <div style={styles.textBlock}>
          <p style={styles.detail}>{detail}</p>
          <p style={styles.codigo}>
            Código: <code style={styles.code}>{codigo}</code>
          </p>
        </div>
      </div>
      <button
        style={styles.dismissButton}
        onClick={onDismiss}
        aria-label="Cerrar mensaje de error"
        type="button"
      >
        ✕
      </button>
    </div>
  );
}

const styles = {
  banner: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: '#fff5f5',
    border: '1px solid #fc8181',
    borderLeft: '4px solid #e53e3e',
    borderRadius: '6px',
    padding: '12px 16px',
    marginBottom: '16px',
    gap: '12px',
  },
  content: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    flex: 1,
    minWidth: 0,
  },
  icon: {
    fontSize: '18px',
    flexShrink: 0,
    marginTop: '1px',
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  detail: {
    margin: '0 0 4px 0',
    fontSize: '14px',
    fontWeight: '600',
    color: '#c53030',
    lineHeight: '1.4',
    wordBreak: 'break-word',
  },
  codigo: {
    margin: 0,
    fontSize: '12px',
    color: '#742a2a',
    lineHeight: '1.4',
  },
  code: {
    backgroundColor: '#fed7d7',
    padding: '1px 5px',
    borderRadius: '3px',
    fontFamily: 'monospace',
    fontSize: '11px',
    color: '#742a2a',
  },
  dismissButton: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#c53030',
    fontSize: '16px',
    lineHeight: '1',
    padding: '2px 4px',
    borderRadius: '3px',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background-color 0.15s ease',
  },
};
