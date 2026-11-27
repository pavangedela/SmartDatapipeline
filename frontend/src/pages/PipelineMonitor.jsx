import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import { 
  Activity, CheckCircle, Clock, AlertTriangle, RefreshCw, Play, Layers, ArrowRight
} from 'lucide-react';

const PipelineMonitor = ({ selectedPipelineId, setSelectedPipelineId }) => {
  const [pipelines, setPipelines] = useState([]);
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(false);

  const STAGES = [
    { id: 'check_required_files', label: '1. Check Required Files' },
    { id: 'discover_csv_files', label: '2. Discover CSV Files' },
    { id: 'extract_data', label: '3. Extract Data' },
    { id: 'validate_data', label: '4. Validate Data' },
    { id: 'profile_data', label: '5. Profile Data' },
    { id: 'clean_data', label: '6. Clean Data' },
    { id: 'transform_data', label: '7. Transform Data' },
    { id: 'load_data', label: '8. Load Data' },
    { id: 'generate_quality_report', label: '9. Quality Report' },
    { id: 'update_pipeline_status', label: '10. Completed' },
  ];

  useEffect(() => {
    fetchPipelines();
  }, []);

  useEffect(() => {
    if (selectedPipelineId) {
      fetchStatus(selectedPipelineId);
      const interval = setInterval(() => fetchStatus(selectedPipelineId), 3000);
      return () => clearInterval(interval);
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

  const fetchStatus = async (id) => {
    try {
      const resp = await pipelineApi.getPipelineStatus(id);
      setStatusData(resp.data);
    } catch (err) {
      console.error('Error fetching status:', err);
    }
  };

  const handleRetry = async () => {
    if (!selectedPipelineId) return;
    try {
      setLoading(true);
      await pipelineApi.retryPipeline(selectedPipelineId);
      fetchStatus(selectedPipelineId);
    } catch (err) {
      alert('Retry failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  const currentRun = statusData?.run;
  const stageLogs = currentRun?.stages || [];

  const getStageStatus = (stageId) => {
    if (!currentRun) return 'PENDING';
    
    // Check stage log
    const match = stageLogs.find(s => s.stage_name === stageId);
    if (match) return match.status;

    if (currentRun.status === 'SUCCESS') return 'SUCCESS';
    if (currentRun.status === 'FAILED') return 'FAILED';
    
    return 'PENDING';
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Visual Pipeline Monitor</h2>
          <p>Real-time stage-by-stage DAG execution tracker and progress monitor.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={() => fetchStatus(selectedPipelineId)}>
            <RefreshCw size={16} /> Refresh Status
          </button>
          {['WAITING_FOR_FILES', 'READY', 'FAILED'].includes(statusData?.status) && (
            <button className="btn btn-primary" onClick={handleRetry} disabled={loading}>
              <Play size={16} /> {statusData?.status === 'FAILED' ? 'Retry Pipeline' : 'Run Pipeline Now'}
            </button>
          )}
        </div>
      </div>

      {/* Select Pipeline */}
      <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Select Pipeline to Monitor:</label>
          <select 
            className="form-select"
            value={selectedPipelineId || ''} 
            onChange={(e) => setSelectedPipelineId(Number(e.target.value))}
            style={{ fontWeight: 600 }}
          >
            <option value="" disabled>-- Select Pipeline --</option>
            {pipelines.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} [{p.status}]
              </option>
            ))}
          </select>
        </div>
      </div>

      {statusData && (
        <>
          {/* Metadata Card */}
          <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.3rem', fontWeight: 700 }}>{statusData.pipeline_name}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Pipeline ID: #{statusData.pipeline_id}</p>
              </div>
              <StatusBadge status={statusData.status} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', background: 'rgba(11, 15, 25, 0.6)', padding: '1rem', borderRadius: '12px' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Current Stage</span>
                <div style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>{currentRun?.current_stage || 'N/A'}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Started At</span>
                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {currentRun?.started_at ? new Date(currentRun.started_at).toLocaleTimeString() : 'N/A'}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Completed At</span>
                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {currentRun?.completed_at ? new Date(currentRun.completed_at).toLocaleTimeString() : 'In Progress / Pending'}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Records Processed</span>
                <div style={{ fontWeight: 600, color: 'var(--accent-emerald)' }}>
                  {(currentRun?.records_processed || 0).toLocaleString()}
                </div>
              </div>
            </div>

            {currentRun?.error_message && (
              <div style={{ background: 'rgba(244, 63, 94, 0.15)', border: '1px solid rgba(244, 63, 94, 0.3)', color: '#f43f5e', padding: '1rem', borderRadius: '10px', marginTop: '1rem' }}>
                <strong>Execution Error:</strong> {currentRun.error_message}
              </div>
            )}
          </div>

          {/* 10-Stage Visual Tracker */}
          <div className="glass-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1.5rem' }}>Execution Stage Pipeline</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {STAGES.map((stg, index) => {
                const st = getStageStatus(stg.id);
                let bgColor = 'rgba(255, 255, 255, 0.03)';
                let borderColor = 'var(--border-glass)';
                let icon = <Clock size={18} style={{ color: 'var(--text-muted)' }} />;

                if (st === 'SUCCESS') {
                  bgColor = 'rgba(16, 185, 129, 0.08)';
                  borderColor = 'rgba(16, 185, 129, 0.3)';
                  icon = <CheckCircle size={18} style={{ color: '#10b981' }} />;
                } else if (st === 'RUNNING') {
                  bgColor = 'rgba(59, 130, 246, 0.12)';
                  borderColor = 'var(--primary)';
                  icon = <Activity size={18} className="animate-spin" style={{ color: '#3b82f6' }} />;
                } else if (st === 'FAILED') {
                  bgColor = 'rgba(244, 63, 94, 0.12)';
                  borderColor = 'rgba(244, 63, 94, 0.4)';
                  icon = <AlertTriangle size={18} style={{ color: '#f43f5e' }} />;
                }

                return (
                  <div key={stg.id} style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.9rem 1.25rem',
                    borderRadius: '12px',
                    background: bgColor,
                    border: `1px solid ${borderColor}`,
                    transition: 'all 0.2s ease'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      {icon}
                      <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{stg.label}</span>
                    </div>
                    <div>
                      <span className={`badge ${
                        st === 'SUCCESS' ? 'badge-success' :
                        st === 'RUNNING' ? 'badge-running' :
                        st === 'FAILED' ? 'badge-failed' : 'badge-waiting'
                      }`}>
                        {st}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PipelineMonitor;
