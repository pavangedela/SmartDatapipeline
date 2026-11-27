import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import { 
  CheckCircle2, AlertTriangle, FileText, BarChart2, ShieldCheck, RefreshCw
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend
} from 'recharts';

const DataQuality = ({ selectedPipelineId, setSelectedPipelineId }) => {
  const [pipelines, setPipelines] = useState([]);
  const [qualityData, setQualityData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchPipelines();
  }, []);

  useEffect(() => {
    if (selectedPipelineId) {
      fetchQuality(selectedPipelineId);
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

  const fetchQuality = async (id) => {
    try {
      setLoading(true);
      const resp = await pipelineApi.getPipelineQuality(id);
      setQualityData(resp.data.quality);
    } catch (err) {
      console.error('Error fetching quality metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  const q = qualityData;

  const qualityPie = q ? [
    { name: 'Clean Rows', value: q.clean_rows, color: '#10b981' },
    { name: 'Missing Values', value: q.missing_values, color: '#f59e0b' },
    { name: 'Duplicate Rows', value: q.duplicate_rows, color: '#8b5cf6' },
    { name: 'Invalid Rows', value: q.invalid_rows, color: '#f43f5e' }
  ].filter(d => d.value > 0) : [];

  const fileBarData = q?.file_reports ? q.file_reports.map(f => ({
    name: f.file_name,
    score: f.quality_score,
    clean: f.clean_rows,
    total: f.total_rows
  })) : [];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h2>Data Quality Dashboard</h2>
          <p>Automated validation metrics, clean record percentage, null counts, and duplication reports.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => fetchQuality(selectedPipelineId)}>
          <RefreshCw size={16} /> Refresh Metrics
        </button>
      </div>

      {/* Pipeline Selector */}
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

      {q ? (
        <>
          {/* Summary Stat Cards */}
          <div className="stats-grid">
            <div className="glass-card stat-card">
              <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                <ShieldCheck size={26} />
              </div>
              <div className="stat-info">
                <div className="stat-value" style={{ color: '#10b981' }}>{q.overall_quality_score}%</div>
                <div className="stat-label">Quality Score</div>
              </div>
            </div>

            <div className="glass-card stat-card">
              <div className="stat-icon" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' }}>
                <FileText size={24} />
              </div>
              <div className="stat-info">
                <div className="stat-value">{(q.total_rows || 0).toLocaleString()}</div>
                <div className="stat-label">Total Rows Analyzed</div>
              </div>
            </div>

            <div className="glass-card stat-card">
              <div className="stat-icon" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                <AlertTriangle size={24} />
              </div>
              <div className="stat-info">
                <div className="stat-value">{q.missing_values || 0}</div>
                <div className="stat-label">Missing Values</div>
              </div>
            </div>

            <div className="glass-card stat-card">
              <div className="stat-icon" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
                <BarChart2 size={24} />
              </div>
              <div className="stat-info">
                <div className="stat-value">{q.duplicate_rows || 0}</div>
                <div className="stat-label">Duplicate Rows</div>
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
            <div className="glass-card">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', fontWeight: 600 }}>Quality Score per Dataset File</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={fileBarData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={12} />
                  <Tooltip contentStyle={{ background: '#121826', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} />
                  <Bar dataKey="score" fill="#10b981" name="Quality Score (%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="glass-card">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '1rem', fontWeight: 600 }}>Clean vs Issues Breakdown</h3>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={qualityPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {qualityPie.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#121826', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed File Quality Report Table */}
          <div className="glass-card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '1rem' }}>Dataset Quality Breakdown Table</h3>
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>File Name</th>
                    <th>Total Rows</th>
                    <th>Clean Rows</th>
                    <th>Duplicate Rows</th>
                    <th>Missing Values</th>
                    <th>Invalid Rows</th>
                    <th>Quality Score</th>
                  </tr>
                </thead>
                <tbody>
                  {q.file_reports && q.file_reports.length > 0 ? (
                    q.file_reports.map((f, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>{f.file_name}</td>
                        <td>{f.total_rows}</td>
                        <td style={{ color: '#10b981', fontWeight: 600 }}>{f.clean_rows}</td>
                        <td>{f.duplicate_rows}</td>
                        <td>{f.missing_values}</td>
                        <td>{f.invalid_rows}</td>
                        <td>
                          <span className={`badge ${f.quality_score >= 90 ? 'badge-success' : 'badge-waiting'}`}>
                            {f.quality_score}%
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No detailed quality report available.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="glass-card" style={{ textAlign: 'center', padding: '3rem' }}>
          <ShieldCheck size={48} style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} />
          <h3>No Quality Report Available Yet</h3>
          <p style={{ color: 'var(--text-muted)' }}>
            Upload all required files for this pipeline to trigger automatic execution and view generated data quality reports.
          </p>
        </div>
      )}
    </div>
  );
};

export default DataQuality;
