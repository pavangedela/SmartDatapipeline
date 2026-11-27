import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
  UploadCloud, CheckCircle, AlertCircle, FileText, Clock, Play, RefreshCw, FolderPlus
} from 'lucide-react';

const UploadFiles = ({ selectedPipelineId, setSelectedPipelineId, setActivePage }) => {
  const [pipelines, setPipelines] = useState([]);
  const [pipelineDetail, setPipelineDetail] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMessages, setUploadMessages] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchPipelines();
  }, []);

  useEffect(() => {
    if (selectedPipelineId) {
      loadPipelineDetail(selectedPipelineId);
    }
  }, [selectedPipelineId]);

  const fetchPipelines = async () => {
    try {
      const resp = await pipelineApi.getPipelines();
      const list = resp.data.pipelines || [];
      setPipelines(list);

      if (!selectedPipelineId && list.length > 0) {
        setSelectedPipelineId(list[0].id);
      }
    } catch (err) {
      console.error('Error fetching pipelines:', err);
    }
  };

  const loadPipelineDetail = async (id) => {
    try {
      const resp = await pipelineApi.getPipeline(id);
      setPipelineDetail(resp.data.pipeline);
    } catch (err) {
      console.error('Error loading pipeline detail:', err);
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      processUpload(files);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      processUpload(files);
    }
  };

  const processUpload = async (files) => {
    if (!selectedPipelineId) {
      setError('Please select a target pipeline first.');
      return;
    }

    setUploading(true);
    setError(null);
    const msgs = [];

    for (const file of files) {
      try {
        const resp = await pipelineApi.uploadFile(selectedPipelineId, file);
        msgs.push({
          fileName: file.name,
          status: 'SUCCESS',
          message: resp.data.message,
          rows: resp.data.file?.row_count,
          cols: resp.data.file?.column_count,
          size: (file.size / 1024).toFixed(1) + ' KB'
        });
      } catch (err) {
        msgs.push({
          fileName: file.name,
          status: 'ERROR',
          message: err.response?.data?.error || 'Upload failed'
        });
      }
    }

    setUploadMessages(prev => [...msgs, ...prev]);
    setUploading(false);
    
    // Refresh pipeline status & details
    loadPipelineDetail(selectedPipelineId);
    fetchPipelines();
  };

  const progressPercentage = pipelineDetail
    ? Math.round((pipelineDetail.uploaded_file_count / pipelineDetail.expected_file_count) * 100)
    : 0;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Upload Dataset Files</h2>
          <p>Files can be uploaded in ANY order. Completeness check triggers automatic Kafka & Airflow execution.</p>
        </div>
        {pipelines.length === 0 && (
          <button className="btn btn-primary" onClick={() => setActivePage('create-pipeline')}>
            <FolderPlus size={18} /> Create Pipeline First
          </button>
        )}
      </div>

      {/* Target Pipeline Selector */}
      <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" style={{ fontSize: '0.95rem' }}>Select Target Pipeline:</label>
          <select 
            className="form-select" 
            value={selectedPipelineId || ''} 
            onChange={(e) => setSelectedPipelineId(Number(e.target.value))}
            style={{ fontSize: '1rem', fontWeight: 600 }}
          >
            <option value="" disabled>-- Select a Pipeline --</option>
            {pipelines.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.uploaded_file_count}/{p.expected_file_count} files uploaded) - [{p.status}]
              </option>
            ))}
          </select>
        </div>
      </div>

      {pipelineDetail && (
        <>
          {/* File Completeness Status Bar */}
          <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{pipelineDetail.name}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{pipelineDetail.description || 'Dynamic dataset pipeline'}</p>
              </div>
              <StatusBadge status={pipelineDetail.status} />
            </div>

            <div style={{ margin: '1rem 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: '0.4rem' }}>
                <span style={{ fontWeight: 600 }}>
                  File Completeness Progress: {pipelineDetail.uploaded_file_count} / {pipelineDetail.expected_file_count} files
                </span>
                <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{progressPercentage}%</span>
              </div>
              <div className="progress-bar-bg" style={{ height: '10px' }}>
                <div className="progress-bar-fill" style={{ width: `${progressPercentage}%` }} />
              </div>
            </div>

            {/* Missing Files Alert */}
            {pipelineDetail.missing_files && pipelineDetail.missing_files.length > 0 ? (
              <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '10px', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
                <Clock size={18} style={{ color: '#f59e0b' }} />
                <span style={{ fontSize: '0.9rem', color: '#f59e0b' }}>
                  <strong>WAITING_FOR_FILES:</strong> Missing ({pipelineDetail.missing_files.length}): <strong>{pipelineDetail.missing_files.join(', ')}</strong>
                </span>
              </div>
            ) : (
              <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '10px', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <CheckCircle size={18} style={{ color: '#10b981' }} />
                  <span style={{ fontSize: '0.9rem', color: '#10b981' }}>
                    <strong>ALL FILES PRESENT ({pipelineDetail.uploaded_file_count}/{pipelineDetail.expected_file_count}):</strong> Pipeline is ready for 10-stage execution.
                  </span>
                </div>
                <button 
                  className="btn btn-primary" 
                  style={{ padding: '0.4rem 0.9rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  onClick={async () => {
                    try {
                      setUploading(true);
                      await pipelineApi.retryPipeline(pipelineDetail.id);
                      setActivePage('monitor');
                    } catch (err) {
                      setError(err.response?.data?.error || err.message);
                    } finally {
                      setUploading(false);
                    }
                  }}
                  disabled={uploading}
                >
                  <Play size={14} /> Run Pipeline Now
                </button>
              </div>
            )}
          </div>

          {/* Drag & Drop Upload Zone */}
          <div 
            className={`dropzone ${isDragging ? 'active' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            style={{ marginBottom: '1.5rem' }}
          >
            <UploadCloud size={48} style={{ color: 'var(--primary)', marginBottom: '1rem' }} />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              Drag & Drop your CSV files here
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
              Supports multiple CSV files uploaded in any arbitrary sequence
            </p>
            <label className="btn btn-primary" style={{ display: 'inline-flex' }}>
              Select CSV Files
              <input 
                type="file" 
                accept=".csv" 
                multiple 
                style={{ display: 'none' }} 
                onChange={handleFileSelect}
                disabled={uploading}
              />
            </label>
          </div>

          {/* Upload Results Log */}
          {uploadMessages.length > 0 && (
            <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
              <h4 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '1rem' }}>Recent Upload Activity</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {uploadMessages.map((m, idx) => (
                  <div key={idx} style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    padding: '0.6rem 1rem', 
                    borderRadius: '8px',
                    background: m.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(244, 63, 94, 0.08)',
                    border: `1px solid ${m.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(244, 63, 94, 0.2)'}`
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {m.status === 'SUCCESS' ? <CheckCircle size={16} style={{ color: '#10b981' }} /> : <AlertCircle size={16} style={{ color: '#f43f5e' }} />}
                      <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.fileName}</span>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>({m.message})</span>
                    </div>
                    {m.rows !== undefined && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--accent-cyan)' }}>
                        {m.rows} rows × {m.cols} cols | {m.size}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Uploaded Files Table */}
          <div className="glass-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem' }}>Uploaded Files Metadata</h3>
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>File Name</th>
                    <th>Rows</th>
                    <th>Columns</th>
                    <th>File Size</th>
                    <th>Upload Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pipelineDetail.uploaded_files.length > 0 ? (
                    pipelineDetail.uploaded_files.map(uf => (
                      <tr key={uf.id}>
                        <td style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>{uf.file_name}</td>
                        <td>{uf.row_count}</td>
                        <td>{uf.column_count}</td>
                        <td>{(uf.file_size / 1024).toFixed(1)} KB</td>
                        <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                          {new Date(uf.uploaded_at).toLocaleString()}
                        </td>
                        <td><span className="badge badge-success">{uf.upload_status}</span></td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                        No files uploaded for this pipeline yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default UploadFiles;
