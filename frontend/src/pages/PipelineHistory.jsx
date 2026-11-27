import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
  History, Play, RefreshCw, AlertCircle, Clock
} from 'lucide-react';

const PipelineHistory = ({ selectedPipelineId, setSelectedPipelineId }) => {
  const [pipelines, setPipelines] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchPipelines();
  }, []);

  useEffect(() => {
    if (selectedPipelineId) {
      fetchRuns(selectedPipelineId);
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

  const fetchRuns = async (id) => {
    try {
      setLoading(true);
      const resp = await pipelineApi.getPipelineRuns(id);
      setRuns(resp.data.runs || []);
    } catch (err) {
      console.error('Error fetching pipeline runs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (id) => {
    try {
      await pipelineApi.retryPipeline(id);
      fetchRuns(id);
    } catch (err) {
      alert('Retry failed: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Pipeline Execution History</h2>
          <p>Audit trail of all run executions, duration, record counts, and retry logs.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => fetchRuns(selectedPipelineId)}>
          <RefreshCw size={16} /> Refresh History
        </button>
      </div>

      {/* Select Pipeline */}
      <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Select Pipeline:</label>
          <select 
            className="form-select"
            value={selectedPipelineId || ''} 
            onChange={(e) => setSelectedPipelineId(Number(e.target.value))}
            style={{ fontWeight: 600 }}
          >
            <option value="" disabled>-- Select Pipeline --</option>
            {pipelines.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* History Log Table */}
      <div className="glass-card">
        <div className="table-container">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Run ID</th>
                <th>Status</th>
                <th>Current Stage</th>
                <th>Files</th>
                <th>Records Processed</th>
                <th>Started</th>
                <th>Completed</th>
                <th>Duration</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {runs.length > 0 ? (
                runs.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>#{String(r.id).padStart(4, '0')}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>{r.current_stage}</td>
                    <td>{r.files_processed}</td>
                    <td>{(r.records_processed || 0).toLocaleString()}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {new Date(r.started_at).toLocaleString()}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {r.completed_at ? new Date(r.completed_at).toLocaleString() : 'Running...'}
                    </td>
                    <td>
                      {r.duration_seconds !== null ? `${r.duration_seconds} sec` : 'In progress'}
                    </td>
                    <td>
                      <button 
                        className="btn btn-secondary" 
                        style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                        onClick={() => handleRetry(selectedPipelineId)}
                      >
                        <Play size={12} /> Retry
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                    No execution history recorded for this pipeline yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default PipelineHistory;
