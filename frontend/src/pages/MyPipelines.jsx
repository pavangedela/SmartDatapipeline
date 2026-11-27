import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
  PlusCircle, Upload, Activity, Trash2, GitMerge, FileText, CheckCircle2, Clock
} from 'lucide-react';

const MyPipelines = ({ setActivePage, setSelectedPipelineId }) => {
  const [pipelines, setPipelines] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPipelines();
  }, []);

  const fetchPipelines = async () => {
    try {
      setLoading(true);
      const resp = await pipelineApi.getPipelines();
      setPipelines(resp.data.pipelines || []);
    } catch (err) {
      console.error('Error fetching pipelines:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete pipeline '${name}' and all its processed datasets?`)) {
      try {
        await pipelineApi.deletePipeline(id);
        fetchPipelines();
      } catch (err) {
        alert('Failed to delete pipeline: ' + (err.response?.data?.error || err.message));
      }
    }
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem' }}>
        <Activity size={32} className="animate-spin" style={{ color: 'var(--primary)' }} />
        <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Loading defined pipelines...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>My Configured Pipelines</h2>
          <p>Manage dynamic CSV pipeline definitions, file completeness status, and processing modes.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setActivePage('create-pipeline')}>
          <PlusCircle size={18} /> Create Pipeline
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: '1.5rem' }}>
        {pipelines.length > 0 ? (
          pipelines.map((p) => {
            const isComplete = p.uploaded_file_count >= p.expected_file_count;
            return (
              <div key={p.id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{p.name}</h3>
                      <span style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                        Mode: {p.transformation_mode}
                      </span>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>

                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                    {p.description || 'No description provided.'}
                  </p>

                  <div style={{ background: 'rgba(11, 15, 25, 0.6)', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                      <span>File Progress</span>
                      <span style={{ fontWeight: 700, color: isComplete ? 'var(--accent-emerald)' : 'var(--accent-amber)' }}>
                        {p.uploaded_file_count} / {p.expected_file_count} Files
                      </span>
                    </div>
                    <div className="progress-bar-bg">
                      <div 
                        className="progress-bar-fill" 
                        style={{ width: `${(p.uploaded_file_count / p.expected_file_count) * 100}%` }}
                      />
                    </div>

                    <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <strong>Expected:</strong> {p.expected_files.join(', ')}
                    </div>
                    {p.missing_files && p.missing_files.length > 0 && (
                      <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--accent-amber)' }}>
                        <strong>Missing:</strong> {p.missing_files.join(', ')}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '1rem', borderTop: '1px solid var(--border-glass)' }}>
                  <button 
                    className="btn btn-secondary" 
                    style={{ flex: 1, padding: '0.4rem', fontSize: '0.8rem' }}
                    onClick={() => {
                      setSelectedPipelineId(p.id);
                      setActivePage('upload-files');
                    }}
                  >
                    <Upload size={14} /> Upload
                  </button>
                  <button 
                    className="btn btn-secondary" 
                    style={{ flex: 1, padding: '0.4rem', fontSize: '0.8rem' }}
                    onClick={() => {
                      setSelectedPipelineId(p.id);
                      setActivePage('pipeline-monitor');
                    }}
                  >
                    <Activity size={14} /> Monitor
                  </button>
                  <button 
                    className="btn btn-secondary" 
                    style={{ flex: 1, padding: '0.4rem', fontSize: '0.8rem' }}
                    onClick={() => {
                      setSelectedPipelineId(p.id);
                      setActivePage('relationships');
                    }}
                  >
                    <GitMerge size={14} /> Relate
                  </button>
                  <button 
                    className="btn btn-danger" 
                    style={{ padding: '0.4rem 0.6rem' }}
                    onClick={() => handleDelete(p.id, p.name)}
                    title="Delete Pipeline"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="glass-card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem' }}>
            <FileText size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
            <h3>No Pipelines Defined Yet</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Create a generic pipeline configuration specifying your expected CSV files.</p>
            <button className="btn btn-primary" onClick={() => setActivePage('create-pipeline')}>
              Create Your First Pipeline
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyPipelines;
