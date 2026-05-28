import React from 'react';

/**
 * SummaryCard — displays ValidationSummary stats in a card layout.
 *
 * Props:
 *   resumen: ValidationSummary — summary object from the validation report
 *   tieneErrores: boolean — true if there are invalid rows
 */
export default function SummaryCard({ resumen, tieneErrores }) {
  if (!resumen) return null;

  const {
    archivo_nombre,
    total_filas,
    filas_validas,
    filas_invalidas,
    tolerancia_usada,
  } = resumen;

  const isValid = filas_invalidas === 0;

  return (
    <div style={styles.container}>
      {/* Verdict Banner */}
      <div
        style={{
          ...styles.verdictBanner,
          backgroundColor: isValid ? '#16a34a' : '#dc2626',
        }}
        role="status"
        aria-live="polite"
      >
        <span style={styles.verdictIcon}>{isValid ? '✓' : '✗'}</span>
        <span style={styles.verdictText}>
          {isValid ? 'CUADRADO' : 'DESCUADRADO'}
        </span>
        <span style={styles.verdictSubtext}>
          {isValid
            ? 'Todos los totales coinciden dentro de la tolerancia'
            : `${filas_invalidas} fila${filas_invalidas !== 1 ? 's' : ''} con diferencia fuera de tolerancia`}
        </span>
      </div>

      {/* Stats Grid */}
      <div style={styles.statsGrid}>
        <StatItem
          label="Archivo"
          value={archivo_nombre}
          valueStyle={styles.filenameValue}
          icon="📄"
        />
        <StatItem
          label="Total Filas"
          value={total_filas}
          icon="📊"
        />
        <StatItem
          label="Filas Válidas"
          value={filas_validas}
          valueStyle={{ ...styles.statValue, color: '#16a34a', fontWeight: 700 }}
          icon="✅"
        />
        <StatItem
          label="Filas Inválidas"
          value={filas_invalidas}
          valueStyle={{
            ...styles.statValue,
            color: filas_invalidas > 0 ? '#dc2626' : '#6b7280',
            fontWeight: filas_invalidas > 0 ? 700 : 400,
          }}
          icon="❌"
        />
        <StatItem
          label="Tolerancia Usada"
          value={`± ${tolerancia_usada.toLocaleString('es-CL', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
          })} miles`}
          icon="⚖️"
        />
      </div>
    </div>
  );
}

/**
 * StatItem — individual stat display within the SummaryCard grid.
 */
function StatItem({ label, value, valueStyle, icon }) {
  return (
    <div style={styles.statItem}>
      <div style={styles.statIcon}>{icon}</div>
      <div style={styles.statContent}>
        <span style={styles.statLabel}>{label}</span>
        <span style={{ ...styles.statValue, ...valueStyle }}>{value}</span>
      </div>
    </div>
  );
}

const styles = {
  container: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08)',
    overflow: 'hidden',
    marginBottom: '24px',
    border: '1px solid #e5e7eb',
  },
  verdictBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '16px 24px',
    color: '#ffffff',
  },
  verdictIcon: {
    fontSize: '24px',
    fontWeight: 700,
    lineHeight: 1,
    flexShrink: 0,
  },
  verdictText: {
    fontSize: '20px',
    fontWeight: 800,
    letterSpacing: '0.05em',
    flexShrink: 0,
  },
  verdictSubtext: {
    fontSize: '14px',
    fontWeight: 400,
    opacity: 0.9,
    marginLeft: '4px',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
    gap: '0',
    padding: '0',
  },
  statItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '16px 20px',
    borderRight: '1px solid #f3f4f6',
    borderBottom: '1px solid #f3f4f6',
  },
  statIcon: {
    fontSize: '20px',
    flexShrink: 0,
    lineHeight: 1,
  },
  statContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0,
  },
  statLabel: {
    fontSize: '11px',
    fontWeight: 600,
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    whiteSpace: 'nowrap',
  },
  statValue: {
    fontSize: '16px',
    fontWeight: 600,
    color: '#111827',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  filenameValue: {
    fontSize: '13px',
    fontWeight: 500,
    color: '#374151',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: '200px',
  },
};
