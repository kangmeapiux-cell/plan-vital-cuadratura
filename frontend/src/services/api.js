// API service for upload and download endpoints
import axios from 'axios';

/**
 * Uploads an Excel file to the backend /upload endpoint.
 * @param {File} file
 * @returns {Promise<Object>} UploadResponse
 */
export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await axios.post('/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000, // 60s timeout for large files
  });
  return response.data;
}

/**
 * Downloads the annotated Excel file for a given sessionId.
 * @param {string} sessionId
 * @returns {Promise<void>} triggers browser download
 */
export async function downloadReport(sessionId) {
  const response = await axios.get(`/download/${sessionId}`, {
    responseType: 'blob',
  });
  // Create a blob URL and trigger download
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cuadratura_anotado_${sessionId}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.parentNode.removeChild(link);
  window.URL.revokeObjectURL(url);
}
