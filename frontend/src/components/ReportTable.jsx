import React from 'react';

const styles = {
  wrapper: {
    width: '100%',
    overflowX: 'auto',
    borderRadius: '8px',
    boxShadow: '0 1px 4px rgba(0,0,0,0.10)',
    background: '#fff',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.875rem',
    minWidth: '800px',
  },
  thead: {
    background: '#2c3e50',
    color: '#fff',
  },
  th: {
    padding: '12px 14px',
    textAlign: 'left',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    borderBottom: '2px solid #1a252f',
    letterSpacing: '0.03em',
  },
  thRight: {
    padding: '12px 14px',
    textAlign: 'right',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    borderBottom: '2px solid #1a252f',
    letterSpacing: '0.03em',
  },
  thCenter: {
    padding: '12px 14px',
    textAlign: 'center',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    borderBottom: '2px solid #1a252f',
    letterSpacing: '0.03em',
  },
  tdBase: {
    padding: '10px 14px',
    borderBottom: '1px solid rgba(0,0,0,0.07)',
    verticalAlign: 'middle',
  },
  tdRight: {
    padding: '10px 14px',
    borderBottom: '1px solid rgba(0,0,0,0.07)',
    verticalAlign: 'middle',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
    fontFamily: 'monospace',
  },
  tdCenter: {
    padding: '10px 14px',
    borderBottom: '1px solid rgba(0,0,0,0.07)',
    verticalAlign: 'middle',
    textAlign: 'center',
  },
  rowValid: {
    backgroundColor: '#d4edda',
  },
  rowInvalid: {
    backgroundColor: '#f8d7da',
  },
  badgeOk: {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: '12px',
    background: '#28a745',
    color: '#fff',
    fontWeight: 700,
    fontSize: '0.78rem',
    letterSpacing: '0.04em',
  },
  badgeNok: {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: '12px',
    background: '#dc3545',
    color: '#fff',
    fontWeight: 700,
    fontSize: '0.78rem',
    letterSpacing: '0.04em',
  },
  errorMsg: {
    color: '#721c24',
    fontSize: '0.80rem',
    fontStyle: 'italic',
  },
  emptyState: {
    padding: '40px',
    textAlign: 'center',
    color: '#6c757d',
    fontSize: '0.95rem',
  },
  indexCell: {
    padding: '10px 14px',
    borderBottom: '1px solid rgba(0,0,0,0.07)',
    verticalAlign: 'middle',
    color: '#6c757d',
    fontSize: '0.80rem',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
  },
};

/**
 * Formats a number using Chilean locale (dots as thousands separator, comma as decimal).
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '—';
  return Number(value).toLocaleString('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * ReportTable renders the array of ValidationRow objects as a styled HTML table.
 *
 * Props:
 *   filas {ValidationRow[]} — array of row validation results from the backend
 */
export default function ReportTable({ filas }) {
  if (!filas || filas.length === 0) {
    return (
      <div style={styles.wrapper}>
        <div style={styles.emptyState}>
          No hay filas para mostrar.
        </div>
      </div>
    );
  }

  return (
    <div style={styles.wrapper}>
      <table style={styles.table} aria-label="Detalle de validación de cuadratura">
        <thead style={styles.thead}>
          <tr>
            <th style={styles.thRight}>#</th>
            <th style={styles.th}>Descripción</th>
            <th style={styles.thRight}>Valor Pesos</th>
            <th style={styles.thRight}>Valor Miles</th>
            <th style={styles.thRight}>Miles Calculado</th>
            <th style={styles.thRight}>Diferencia</th>
            <th style={styles.thCenter}>Estado</th>
            <th style={styles.th}>Mensaje</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => {
            const rowStyle = fila.es_valido ? styles.rowValid : styles.rowInvalid;
            return (
              <tr key={fila.row_index} style={rowStyle}>
                <td style={{ ...styles.indexCell, ...rowStyle }}>
                  {fila.row_index + 1}
                </td>
                <td style={{ ...styles.tdBase, ...rowStyle }}>
                  {fila.descripcion || '—'}
                </td>
                <td style={{ ...styles.tdRight, ...rowStyle }}>
                  {formatNumber(fila.valor_pesos, 0)}
                </td>
                <td style={{ ...styles.tdRight, ...rowStyle }}>
                  {formatNumber(fila.valor_miles, 3)}
                </td>
                <td style={{ ...styles.tdRight, ...rowStyle }}>
                  {formatNumber(fila.valor_miles_calculado, 3)}
                </td>
                <td
                  style={{
                    ...styles.tdRight,
                    ...rowStyle,
                    color: fila.es_valido ? '#155724' : '#721c24',
                    fontWeight: fila.es_valido ? 'normal' : 700,
                  }}
                >
                  {formatNumber(fila.diferencia, 3)}
                </td>
                <td style={{ ...styles.tdCenter, ...rowStyle }}>
                  {fila.es_valido ? (
                    <span style={styles.badgeOk} title="Fila válida">✅ OK</span>
                  ) : (
                    <span style={styles.badgeNok} title="Fila inválida">❌ NOK</span>
                  )}
                </td>
                <td style={{ ...styles.tdBase, ...rowStyle }}>
                  {fila.mensaje_error ? (
                    <span style={styles.errorMsg}>{fila.mensaje_error}</span>
                  ) : (
                    <span style={{ color: '#155724', fontSize: '0.80rem' }}>—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
