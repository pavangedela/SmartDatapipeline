import axios from 'axios';

const API_BASE_URL = '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const pipelineApi = {
  // Pipelines
  getPipelines: () => api.get('/pipelines'),
  getPipeline: (id) => api.get(`/pipelines/${id}`),
  createPipeline: (data) => api.post('/pipelines', data),
  deletePipeline: (id) => api.delete(`/pipelines/${id}`),

  // Files
  uploadFile: (pipelineId, file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/pipelines/${pipelineId}/files`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress,
    });
  },
  getPipelineFiles: (pipelineId) => api.get(`/pipelines/${pipelineId}/files`),

  // Execution & Monitoring
  getPipelineStatus: (pipelineId) => api.get(`/pipelines/${pipelineId}/status`),
  getPipelineQuality: (pipelineId) => api.get(`/pipelines/${pipelineId}/quality`),
  getPipelineRuns: (pipelineId) => api.get(`/pipelines/${pipelineId}/runs`),
  retryPipeline: (pipelineId) => api.post(`/pipelines/${pipelineId}/retry`),

  // Relationships
  getPipelineRelationships: (pipelineId) => api.get(`/pipelines/${pipelineId}/relationships`),
  confirmRelationship: (pipelineId, data) => api.post(`/pipelines/${pipelineId}/relationships/confirm`, data),

  // Datasets
  getDatasets: () => api.get('/datasets'),
  getDatasetData: (tableName, params) => api.get(`/datasets/${tableName}`, { params }),
  getDatasetDownloadUrl: (tableName) => `${API_BASE_URL}/datasets/${tableName}/download`,

  // CSV Transform (standalone clean & transform)
  csvTransform: (file, options = {}, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    Object.entries(options).forEach(([k, v]) => formData.append(k, String(v)));
    return api.post('/csv-transform', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },
  csvTransformDownloadUrl: (sessionId) => `${API_BASE_URL}/csv-transform/${sessionId}/download`,

  // Dashboard Stats
  getDashboardStats: () => api.get('/dashboard/stats'),
};

export default api;

