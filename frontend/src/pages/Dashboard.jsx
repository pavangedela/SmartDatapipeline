import React, { useState, useEffect } from 'react';
import { pipelineApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  Cell, PieChart, Pie, Legend, RadialBarChart, RadialBar
} from 'recharts';
import {
  Layers, Clock, CheckCircle2, AlertTriangle, FileText, Database,
  ArrowRight, Activity, TrendingUp, Shield, Zap, Upload,
  PlusCircle, Wand2, RefreshCw, AlertCircle, CheckCircle,
  Users, BarChart3, Timer, Trash2
} from 'lucide-react';

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmt  = (n) => (n ?? 0).toLocaleString();
const pct  = (n) => `${n ?? 0}%`;
const ago  = (iso) => {
  if (!iso) return '—';
  const diff = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400)return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};
const dur = (sec) => {
  if (!sec && sec !== 0) return '—';
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
};
const scoreColor = (s) => {
  if (s === null || s === undefined) return 'var(--text-muted)';
  if (s >= 90) return '#10b981';
  if (s >= 70) return '#f59e0b';
  return '#f43f5e';
};

// ── Sub-components ────────────────────────────────────────────────────────────
const KpiCard = ({ icon: Icon, label, value, sub, color, onClick }) => (
  <div
    className="glass-card stat-card"
    onClick={onClick}
    style={{ cursor: onClick ? 'pointer' : 'default', transition: 'all 0.2s ease' }}
    onMouseEnter={e => onClick && (e.currentTarget.style.transform = 'translateY(-3px)')}
    onMouseLeave={e => onClick && (e.currentTarget.style.transform = 'translateY(0)')}
  >
    <div className="stat-icon" style={{ background: `${color}22`, color }}>
      <Icon size={22} />
    </div>
    <div className="stat-info">
      <div className="stat-value" style={{ color }}>{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{sub}</div>}
    </div>
  </div>
);

const SectionTitle = ({ children, action }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
    <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{children}</h3>
    {action}
  </div>
);

// ── Main Dashboard ────────────────────────────────────────────────────────────
const Dashboard = ({ setActivePage, setSelectedPipelineId }) => {
  const [stats, setStats]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      setLoading(true);
      const res = await pipelineApi.getDashboardStats();
      setStats(res.data);
      setLastRefresh(new Date());
    } catch (err) {
      console.error('Dashboard load error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return (
    <div style={{ textAlign: 'center', padding: '5rem' }}>
      <Activity size={36} style={{ color: 'var(--primary)', animation: 'spin 1s linear infinite' }} />
      <p style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Loading dashboard…</p>
      <style>{`@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  const s = stats || {};
  const issues = s.data_issues || {};
  const pq     = s.pipeline_quality || [];
  const runs   = s.recent_runs || [];
  const feed   = s.activity_feed || [];

  // Chart data
  const qualityBarData = pq
    .filter(p => p.quality_score !== null)
    .map(p => ({ name: p.pipeline_name.length > 12 ? p.pipeline_name.slice(0, 12) + '…' : p.pipeline_name, score: p.quality_score }));

  const statusPieData = [
    { name: 'Success',  value: s.success_runs      || 0, color: '#10b981' },
    { name: 'Failed',   value: s.failed_runs        || 0, color: '#f43f5e' },
    { name: 'Waiting',  value: s.waiting_pipelines  || 0, color: '#f59e0b' },
    { name: 'Running',  value: s.running_pipelines  || 0, color: '#3b82f6' },
  ].filter(d => d.value > 0);

  const issueBarData = [
    { name: 'Missing\nValues', value: issues.missing_values || 0, color: '#f59e0b' },
    { name: 'Duplicates',      value: issues.duplicate_rows  || 0, color: '#8b5cf6' },
    { name: 'Invalid\nRows',   value: issues.invalid_rows    || 0, color: '#f43f5e' },
    { name: 'Clean\nRows',     value: issues.total_clean_rows|| 0, color: '#10b981' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>

      {/* ── Page Header ── */}
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div className="page-title">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <BarChart3 size={26} style={{ color: 'var(--primary)' }} />
            Executive Dashboard
          </h2>
          <p>
            Live data pipeline health &amp; quality overview
            {lastRefresh && (
              <span style={{ marginLeft: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Last updated: {lastRefresh.toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary" onClick={load} style={{ gap: '0.4rem', padding: '0.6rem 1rem' }}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="btn btn-primary" onClick={() => setActivePage('create-pipeline')}>
            <PlusCircle size={15} /> New Pipeline
          </button>
        </div>
      </div>

      {/* ── Row 1: Quick Actions ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
        {[
          { label: 'Create Pipeline',  desc: 'Set up a new ETL job',       icon: PlusCircle,  color: '#3b82f6', page: 'create-pipeline'  },
          { label: 'Upload Files',     desc: 'Push CSVs into a pipeline',   icon: Upload,      color: '#06b6d4', page: 'upload-files'     },
          { label: 'Pipeline Monitor', desc: 'Watch live ETL execution',    icon: Activity,    color: '#10b981', page: 'pipeline-monitor' },
          { label: 'CSV Cleaner',      desc: 'Quick standalone CSV clean',  icon: Wand2,       color: '#8b5cf6', page: 'csv-transformer'  },
        ].map(({ label, desc, icon: Icon, color, page }) => (
          <div
            key={page}
            className="glass-card"
            onClick={() => setActivePage(page)}
            style={{ padding: '1.1rem 1.25rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '1rem', transition: 'all 0.2s ease' }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.borderColor = color; }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = 'var(--border-glass)'; }}
          >
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${color}22`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={20} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: '0.9rem' }}>{label}</p>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{desc}</p>
            </div>
            <ArrowRight size={16} style={{ color: 'var(--text-muted)', marginLeft: 'auto', flexShrink: 0 }} />
          </div>
        ))}
      </div>

      {/* ── Row 2: KPI Cards ── */}
      <div className="stats-grid" style={{ marginBottom: 0 }}>
        <KpiCard icon={Layers}      label="Total Pipelines"    value={fmt(s.total_pipelines)}         color="#3b82f6"  />
        <KpiCard icon={TrendingUp}  label="Success Rate"       value={pct(s.success_rate)}            color="#10b981"  sub={`${fmt(s.success_runs)} of ${fmt(s.total_runs)} runs`} />
        <KpiCard icon={Shield}      label="Avg Quality Score"  value={`${s.average_quality_score ?? 100}%`} color={scoreColor(s.average_quality_score)} sub="across all pipeline runs" />
        <KpiCard icon={Database}    label="Records Processed"  value={fmt(s.total_records_processed)} color="#8b5cf6"  />
        <KpiCard icon={FileText}    label="Files Uploaded"     value={fmt(s.total_files_uploaded)}    color="#06b6d4"  />
        <KpiCard icon={AlertTriangle} label="Failed Runs"      value={fmt(s.failed_runs)}             color={s.failed_runs > 0 ? '#f43f5e' : '#10b981'} sub={s.failed_runs > 0 ? 'Needs attention' : 'All good'} />
      </div>

      {/* ── Row 3: Data Issues Summary + Charts ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.25rem' }}>

        {/* Data Issues breakdown */}
        <div className="glass-card">
          <SectionTitle>Data Issues Found</SectionTitle>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[
              { label: 'Missing Values Fixed',  value: issues.missing_values  || 0, icon: Trash2,      color: '#f59e0b' },
              { label: 'Duplicate Rows Removed',value: issues.duplicate_rows   || 0, icon: RefreshCw,   color: '#8b5cf6' },
              { label: 'Invalid Rows Flagged',  value: issues.invalid_rows     || 0, icon: AlertCircle, color: '#f43f5e' },
              { label: 'Clean Rows Produced',   value: issues.total_clean_rows || 0, icon: CheckCircle, color: '#10b981' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0.75rem', borderRadius: '8px', background: `${color}11` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Icon size={15} style={{ color }} />
                  <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{label}</span>
                </div>
                <span style={{ fontWeight: 800, fontSize: '1rem', color }}>{fmt(value)}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-glass)', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <span>Total raw rows scanned</span>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{fmt(issues.total_raw_rows)}</span>
          </div>
        </div>

        {/* Pipeline Quality Bar Chart */}
        <div className="glass-card">
          <SectionTitle>Quality Score by Pipeline</SectionTitle>
          {qualityBarData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={qualityBarData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} />
                <Tooltip
                  formatter={(v) => [`${v}%`, 'Quality']}
                  contentStyle={{ background: '#121826', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '0.82rem' }}
                />
                <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                  {qualityBarData.map((entry, i) => (
                    <Cell key={i} fill={scoreColor(entry.score)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', flexDirection: 'column', gap: '0.5rem' }}>
              <BarChart3 size={28} style={{ opacity: 0.3 }} />
              <span>No quality data yet</span>
              <span style={{ fontSize: '0.76rem' }}>Run a pipeline to see scores</span>
            </div>
          )}
        </div>

        {/* Run Status Pie */}
        <div className="glass-card">
          <SectionTitle>Run Status Distribution</SectionTitle>
          {statusPieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={statusPieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={72} innerRadius={35} label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                  {statusPieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#121826', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '0.82rem' }} />
                <Legend iconSize={10} wrapperStyle={{ fontSize: '0.8rem' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', flexDirection: 'column', gap: '0.5rem' }}>
              <Activity size={28} style={{ opacity: 0.3 }} />
              <span>No runs yet</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Row 4: Recent Runs + Activity Feed ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '1.25rem' }}>

        {/* Recent Pipeline Runs */}
        <div className="glass-card">
          <SectionTitle
            action={
              <button className="btn btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setActivePage('pipeline-history')}>
                View All <ArrowRight size={13} />
              </button>
            }
          >
            Recent Pipeline Runs
          </SectionTitle>
          <div className="table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Pipeline</th>
                  <th>Status</th>
                  <th>Records</th>
                  <th>Duration</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {runs.length > 0 ? runs.map((r) => (
                  <tr key={r.run_id}>
                    <td>
                      <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{r.pipeline_name}</span>
                      {r.error_message && (
                        <div style={{ fontSize: '0.74rem', color: '#f43f5e', marginTop: '0.15rem', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.error_message}
                        </div>
                      )}
                    </td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>{fmt(r.records)}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}><Timer size={12} style={{ display: 'inline', marginRight: '0.25rem' }} />{dur(r.duration_sec)}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{ago(r.started_at)}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No pipeline runs yet. Upload files to a pipeline to get started.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Activity Feed */}
        <div className="glass-card">
          <SectionTitle>Live Activity Feed</SectionTitle>
          {feed.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', maxHeight: '340px', overflowY: 'auto' }}>
              {feed.map((item, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', padding: '0.6rem 0', borderBottom: i < feed.length - 1 ? '1px solid var(--border-glass)' : 'none' }}>
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                    background: item.status === 'success' ? 'rgba(16,185,129,0.15)' : 'rgba(244,63,94,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {item.type === 'upload'
                      ? <Upload size={13} style={{ color: '#06b6d4' }} />
                      : item.status === 'success'
                        ? <CheckCircle size={13} style={{ color: '#10b981' }} />
                        : <AlertCircle size={13} style={{ color: '#f43f5e' }} />
                    }
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word' }}>{item.message}</p>
                    <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{item.detail}</p>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', flexShrink: 0 }}>{ago(item.time)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '3rem 0' }}>
              <Zap size={28} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
              <p style={{ fontSize: '0.88rem' }}>No activity yet</p>
              <p style={{ fontSize: '0.76rem', marginTop: '0.3rem' }}>Events appear as you upload files and run pipelines</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Row 5: Pipeline Health Cards ── */}
      {pq.length > 0 && (
        <div className="glass-card">
          <SectionTitle
            action={
              <button className="btn btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setActivePage('my-pipelines')}>
                Manage All <ArrowRight size={13} />
              </button>
            }
          >
            Pipeline Health Overview
          </SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.9rem' }}>
            {pq.map((p) => {
              const color = scoreColor(p.quality_score);
              const cleanPct = p.total_rows > 0 ? Math.round((p.clean_rows / p.total_rows) * 100) : null;
              return (
                <div
                  key={p.pipeline_id}
                  style={{
                    padding: '1rem', borderRadius: '12px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border-glass)',
                    cursor: 'pointer', transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = color; e.currentTarget.style.transform = 'translateY(-2px)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-glass)'; e.currentTarget.style.transform = 'translateY(0)'; }}
                  onClick={() => { setSelectedPipelineId(p.pipeline_id); setActivePage('pipeline-monitor'); }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
                    <div>
                      <p style={{ fontWeight: 700, fontSize: '0.92rem' }}>{p.pipeline_name}</p>
                      <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{p.run_count} runs · {p.file_count} files</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>

                  {/* Quality Score bar */}
                  <div style={{ marginBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.3rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Quality Score</span>
                      <span style={{ fontWeight: 700, color }}>{p.quality_score !== null ? `${p.quality_score}%` : 'No runs yet'}</span>
                    </div>
                    <div className="progress-bar-bg" style={{ height: '6px' }}>
                      <div className="progress-bar-fill" style={{ width: `${p.quality_score ?? 0}%`, background: `linear-gradient(90deg, ${color}, ${color}aa)` }} />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    <span>{p.total_rows > 0 ? `${fmt(p.clean_rows)} / ${fmt(p.total_rows)} rows clean` : 'No data yet'}</span>
                    <span>{ago(p.updated_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default Dashboard;
