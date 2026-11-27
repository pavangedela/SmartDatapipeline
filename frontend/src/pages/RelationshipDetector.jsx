import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import { 
  GitMerge, CheckCircle, HelpCircle, ArrowRight, ShieldCheck, RefreshCw
} from 'lucide-react';

const RelationshipDetector = ({ selectedPipelineId, setSelectedPipelineId }) => {
  const [pipelines, setPipelines] = useState([]);
  const [relationships, setRelationships] = useState([]);
  const [pipelineInfo, setPipelineInfo] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchPipelines();
  }, []);

  useEffect(() => {
    if (selectedPipelineId) {
      loadRelationships(selectedPipelineId);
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

  const loadRelationships = async (id) => {
    try {
      setLoading(true);
      const [relResp, pipeResp] = await Promise.all([
        pipelineApi.getPipelineRelationships(id),
        pipelineApi.getPipeline(id)
      ]);
      setRelationships(relResp.data.relationships || []);
      setPipelineInfo(pipeResp.data.pipeline);
    } catch (err) {
      console.error('Error loading relationships:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmToggle = async (relId, currentConfirmed) => {
    if (!selectedPipelineId) return;
    try {
      await pipelineApi.confirmRelationship(selectedPipelineId, {
        relationship_id: relId,
        confirmed: !currentConfirmed
      });
      loadRelationships(selectedPipelineId);
    } catch (err) {
      alert('Failed to update relationship confirmation: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Candidate Relationship Detector</h2>
          <p>Heuristic foreign key link detection across uploaded dataset columns. Review before enabling dynamic join mode.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => loadRelationships(selectedPipelineId)}>
          <RefreshCw size={16} /> Re-analyze Relationships
        </button>
      </div>

      {/* Select Pipeline */}
      <div className="glass-card" style={{ marginBottom: '1.5rem' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Select Pipeline to Inspect:</label>
          <select 
            className="form-select"
            value={selectedPipelineId || ''} 
            onChange={(e) => setSelectedPipelineId(Number(e.target.value))}
            style={{ fontWeight: 600 }}
          >
            <option value="" disabled>-- Select Pipeline --</option>
            {pipelines.map(p => (
              <option key={p.id} value={p.id}>{p.name} [{p.transformation_mode}]</option>
            ))}
          </select>
        </div>
      </div>

      {pipelineInfo && (
        <div className="glass-card" style={{ marginBottom: '1.5rem', borderLeft: '4px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                Active Transformation Mode: <span style={{ color: 'var(--accent-cyan)' }}>{pipelineInfo.transformation_mode}</span>
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                {pipelineInfo.transformation_mode === 'RELATIONSHIP_JOIN' 
                  ? 'Datasets with confirmed relationships will be automatically joined during dynamic ETL.'
                  : 'Mode 1 Active: Each CSV is processed and loaded into dynamic PostgreSQL tables independently.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Relationships Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {relationships.length > 0 ? (
          relationships.map((rel) => (
            <div key={rel.id} className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--accent-amber)' }}>
                  <HelpCircle size={18} />
                  <strong style={{ fontSize: '0.95rem' }}>Possible Relationship Detected</strong>
                  <span style={{ fontSize: '0.75rem', background: 'rgba(59, 130, 246, 0.2)', color: 'var(--primary)', padding: '0.1rem 0.5rem', borderRadius: '12px' }}>
                    Confidence: {rel.confidence_score}%
                  </span>
                </div>

                <div style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ color: 'var(--accent-cyan)' }}>{rel.source_file}</span>.<code>{rel.source_column}</code>
                  <ArrowRight size={18} style={{ color: 'var(--text-muted)' }} />
                  <span style={{ color: 'var(--accent-cyan)' }}>{rel.target_file}</span>.<code>{rel.target_column}</code>
                </div>
              </div>

              <div>
                <button 
                  className={`btn ${rel.confirmed ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => handleConfirmToggle(rel.id, rel.confirmed)}
                >
                  {rel.confirmed ? <CheckCircle size={16} /> : <GitMerge size={16} />}
                  {rel.confirmed ? 'Confirmed (Join Enabled)' : 'Confirm Relationship'}
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="glass-card" style={{ textAlign: 'center', padding: '3rem' }}>
            <GitMerge size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
            <h3>No Dynamic Relationships Detected Yet</h3>
            <p style={{ color: 'var(--text-muted)' }}>
              Upload multiple CSV datasets containing matching column headers (e.g. <code>student_id</code> or <code>product_id</code>) to auto-detect candidate foreign keys.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RelationshipDetector;
