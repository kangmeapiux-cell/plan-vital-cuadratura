import React, { useState } from 'react';
import useValidation from './hooks/useValidation';
import DropZone from './components/DropZone';
import ErrorBanner from './components/ErrorBanner';
import SummaryCard from './components/SummaryCard';
import ReportTable from './components/ReportTable';
import DownloadButton from './components/DownloadButton';

export default function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const {
    isLoading,
    report,
    error,
    sessionId,
    handleUpload,
    resetState,
    handleDownload,
  } = useValidation();

  const view = report ? 'report' : 'upload';

  const handleFileDrop = (file) => {
    setSelectedFile(file);
  };

  const handleValidate = async () => {
    if (!selectedFile) return;
    await handleUpload(selectedFile);
  };

  const handleReset = () => {
    setSelectedFile(null);
    resetState();
  };

  return (
    <div style={styles.appContainer}>
      <header style={styles.header}>
        <div style={styles.headerContent}>
          <img
            src="/assets/planvital-logo.png"
            alt="Plan Vital"
            style={styles.logo}
            onError={(e) => {
              e.target.style.display = 'none';
            }}
          />
          <div style={styles.headerText}>
            <h1 style={styles.title}>Cuadratura de Cobranzas</h1>
            <p style={styles.subtitle}>Validación automática de totales en pesos y miles</p>
          </div>
        </div>
      </header>

      <main style={styles.main}>
        {view === 'upload' && (
          <div style={styles.uploadView}>
            <div style={styles.card}>
              <h2 style={styles.cardTitle}>Subir Archivo Excel</h2>
              <p style={styles.cardDescription}>
                Suba un archivo <strong>.xlsx</strong> con las columnas{' '}
                <code style={styles.code}>descripcion</code>,{' '}
                <code style={styles.code}>valor_pesos</code> y{' '}
                <code style={styles.code}>valor_miles</code>.
              </p>
              <DropZone onFileDrop={handleFileDrop} selectedFile={selectedFile} />
              {error && <ErrorBanner error={error} />}
              <div style={styles.actions}>
                <button
                  style={{
                    ...styles.validateButton,
                    ...((!selectedFile || isLoading) ? styles.validateButtonDisabled : {}),
                  }}
                  onClick={handleValidate}
                  disabled={!selectedFile || isLoading}
                >
                  {isLoading ? (
                    <span style={styles.loadingContent}>
                      <span style={styles.spinner} />
                      Validando...
                    </span>
                  ) : (
                    'Validar Archivo'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {view === 'report' && report && (
          <div style={styles.reportView}>
            <div style={styles.reportHeader}>
              <div>
                <h2 style={styles.reportTitle}>Resultado de Validación</h2>
                <p style={styles.reportFilename}>
                  Archivo: <strong>{report.resumen.archivo_nombre}</strong>
                </p>
              </div>
              <div style={styles.reportActions}>
                <DownloadButton
                  sessionId={sessionId}
                  onDownload={handleDownload}
                  disabled={!sessionId}
                />
                <button style={styles.newFileButton} onClick={handleReset}>
                  Nuevo Archivo
                </button>
              </div>
            </div>

            {error && <ErrorBanner error={error} />}

            <SummaryCard resumen={report.resumen} tieneErrores={report.tiene_errores} />

            <div style={styles.tableSection}>
              <h3 style={styles.tableSectionTitle}>Detalle por Fila</h3>
              <ReportTable filas={report.filas} />
            </div>

            <div style={styles.timestampRow}>
              <span style={styles.timestamp}>
                Procesado: {new Date(report.timestamp).toLocaleString('es-CL')}
              </span>
            </div>
          </div>
        )}
      </main>

      <footer style={styles.footer}>
        <p style={styles.footerText}>
          Plan Vital &mdash; Herramienta de Cuadratura Interna &mdash; Demo v1.0
        </p>
      </footer>
    </div>
  );
}

const styles = {
  appContainer: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#f5f7fa',
    fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
    color: '#1a1a2e',
  },
  header: {
    backgroundColor: '#003366',
    color: '#ffffff',
    padding: '16px 24px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
  },
  headerContent: {
    maxWidth: '1200px',
    margin: '0 auto',
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
  },
  logo: {
    height: '48px',
    width: 'auto',
    objectFit: 'contain',
  },
  headerText: {
    display: 'flex',
    flexDirection: 'column',
  },
  title: {
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#ffffff',
  },
  subtitle: {
    margin: '4px 0 0 0',
    fontSize: '0.875rem',
    color: '#a8c4e0',
  },
  main: {
    flex: 1,
    maxWidth: '1200px',
    width: '100%',
    margin: '0 auto',
    padding: '32px 24px',
    boxSizing: 'border-box',
  },
  uploadView: {
    display: 'flex',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '40px',
    boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
    width: '100%',
    maxWidth: '600px',
  },
  cardTitle: {
    margin: '0 0 12px 0',
    fontSize: '1.25rem',
    fontWeight: 600,
    color: '#003366',
  },
  cardDescription: {
    margin: '0 0 24px 0',
    fontSize: '0.9rem',
    color: '#555',
    lineHeight: 1.6,
  },
  code: {
    backgroundColor: '#eef2f7',
    padding: '2px 6px',
    borderRadius: '4px',
    fontFamily: 'monospace',
    fontSize: '0.85em',
    color: '#003366',
  },
  actions: {
    marginTop: '24px',
    display: 'flex',
    justifyContent: 'flex-end',
  },
  validateButton: {
    backgroundColor: '#003366',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '12px 28px',
    fontSize: '1rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background-color 0.2s ease',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  validateButtonDisabled: {
    backgroundColor: '#9ab0c8',
    cursor: 'not-allowed',
  },
  loadingContent: {
    display: 'flex',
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
  },
  reportView: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  reportHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '16px',
  },
  reportTitle: {
    margin: '0 0 4px 0',
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#003366',
  },
  reportFilename: {
    margin: 0,
    fontSize: '0.9rem',
    color: '#555',
  },
  reportActions: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  newFileButton: {
    backgroundColor: 'transparent',
    color: '#003366',
    border: '2px solid #003366',
    borderRadius: '8px',
    padding: '10px 20px',
    fontSize: '0.9rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  tableSection: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '24px',
    boxShadow: '0 4px 16px rgba(0,0,0,0.08)',
  },
  tableSectionTitle: {
    margin: '0 0 16px 0',
    fontSize: '1rem',
    fontWeight: 600,
    color: '#003366',
  },
  timestampRow: {
    display: 'flex',
    justifyContent: 'flex-end',
  },
  timestamp: {
    fontSize: '0.8rem',
    color: '#888',
  },
  footer: {
    backgroundColor: '#003366',
    color: '#a8c4e0',
    padding: '16px 24px',
    textAlign: 'center',
  },
  footerText: {
    margin: 0,
    fontSize: '0.85rem',
  },
};
