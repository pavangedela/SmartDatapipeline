import React, { useState, useRef } from 'react';
import { pipelineApi } from '../services/api';
import {
  UploadCloud, Sparkles, Download, CheckCircle, AlertCircle,
  RefreshCw, FileText, Table, BarChart3, Eye, Settings2,
  Trash2, ArrowRight, Layers, Hash, Type, Calendar
} from 'lucide-react';

// ── Utility helpers ──────────────────────────────────────────────────────────
const fmtNum = (n) => n?.toLocaleString() ?? '—';

const stepIconMap = {
  columns: <Layers size={15} />,
  trim: <Type size={15} />,
  types: <Hash size={15} />,
  nulls: <Trash2 size={15} />,
  duplicates: <RefreshCw size={15} />,
  outliers: <BarChart3 size={15} />,
};

const dtypeColor = (dtype) => {
  if (dtype.includes('int') || dtype.includes('float')) return 'var(--accent-cyan)';
  if (dtype.includes('datetime')) return 'var(--accent-purple)';
  if (dtype.includes('bool')) return 'var(--accent-amber)';
  return 'var(--text-secondary)';
};

// ── Main Component ────────────────────────────────────────────────────────────
const CSVTransformer = () => {
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('report'); // report | columns | preview
  const fileInputRef = useRef(null);

  // Cleaning options state
  const [options, setOptions] = useState({
    standardize_columns: true,
    strip_whitespace: true,
    convert_types: true,
    fill_missing: true,
    missing_strategy: 'mean',
    drop_duplicates: true,
    remove_outliers: false,
  });

  const toggleOption = (key) =>
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleFileSelect = (files) => {
    const f = files[0];
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.csv')) {
      setError('Only CSV files are supported.');
      return;
    }
    setFile(f);
    setResult(null);
    setError(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(Array.from(e.dataTransfer.files));
  };

  const handleTransform = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(0);
    setResult(null);

    try {
      const resp = await pipelineApi.csvTransform(file, options, (evt) => {
        if (evt.total) setProgress(Math.round((evt.loaded / evt.total) * 100));
      });
      setResult(resp.data);
      setActiveTab('report');
    } catch (err) {
      setError(err.response?.data?.error || 'Transformation failed. Please try again.');
    } finally {
      setProcessing(false);
      setProgress(0);
    }
  };

  const handleDownload = () => {
    if (!result?.session_id) return;
    const url = pipelineApi.csvTransformDownloadUrl(result.session_id);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleaned_${result.original_filename}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const qualityScore = result
    ? Math.round((result.stats.cleaned_rows / result.stats.original_rows) * 100)
    : 0;

  return (
    <div>
      {/* ── Page Header ── */}
      <div className="page-header">
        <div className="page-title">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Sparkles size={26} style={{ color: 'var(--accent-purple)' }} />
            CSV Cleaner &amp; Transformer
          </h2>
          <p>Upload any CSV → configure cleaning rules → download the cleaned dataset</p>
        </div>
        {result && (
          <button
            className="btn btn-primary"
            onClick={handleDownload}
            style={{
              background: 'linear-gradient(135deg, #10b981, #059669)',
              boxShadow: '0 4px 15px rgba(16,185,129,0.4)',
              gap: '0.5rem'
            }}
          >
            <Download size={18} /> Download Cleaned CSV
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: result ? '1fr 2fr' : '1fr', gap: '1.5rem', alignItems: 'start' }}>

        {/* ── LEFT PANEL: Upload + Options ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Upload Zone */}
          <div
            className={`dropzone ${isDragging ? 'active' : ''}`}
            style={{ padding: '2rem 1.5rem', cursor: 'pointer' }}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              accept=".csv"
              ref={fileInputRef}
              style={{ display: 'none' }}
              onChange={(e) => handleFileSelect(Array.from(e.target.files))}
            />
            <UploadCloud size={40} style={{ color: file ? 'var(--accent-emerald)' : 'var(--primary)', marginBottom: '0.75rem' }} />
            {file ? (
              <>
                <p style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--accent-emerald)' }}>
                  <FileText size={16} style={{ display: 'inline', marginRight: '0.3rem' }} />
                  {file.name}
                </p>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  {(file.size / 1024).toFixed(1)} KB &nbsp;·&nbsp; Click to change
                </p>
              </>
            ) : (
              <>
                <p style={{ fontWeight: 600, fontSize: '1rem' }}>Drop CSV file here</p>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>or click to browse</p>
              </>
            )}
          </div>

          {/* Error */}
          {error && (
            <div style={{
              background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.3)',
              borderRadius: '12px', padding: '0.9rem 1rem',
              display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#f43f5e'
            }}>
              <AlertCircle size={18} /> <span style={{ fontSize: '0.88rem' }}>{error}</span>
            </div>
          )}

          {/* Options Card */}
          <div className="glass-card" style={{ padding: '1.25rem' }}>
            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Settings2 size={16} style={{ color: 'var(--accent-purple)' }} /> Cleaning Options
            </h4>

            {[
              { key: 'standardize_columns', label: 'Standardize column names', desc: 'Lowercase, snake_case' },
              { key: 'strip_whitespace', label: 'Strip whitespace', desc: 'Trim text values' },
              { key: 'convert_types', label: 'Auto-convert types', desc: 'Detect numeric & dates' },
              { key: 'drop_duplicates', label: 'Remove duplicate rows', desc: 'Exact row matches' },
              { key: 'remove_outliers', label: 'Remove outliers (IQR)', desc: 'Numeric columns only' },
            ].map(({ key, label, desc }) => (
              <div key={key} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '0.6rem 0', borderBottom: '1px solid var(--border-glass)'
              }}>
                <div>
                  <p style={{ fontSize: '0.88rem', fontWeight: 600 }}>{label}</p>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{desc}</p>
                </div>
                <button
                  onClick={() => toggleOption(key)}
                  style={{
                    width: '44px', height: '24px', borderRadius: '12px', border: 'none',
                    cursor: 'pointer', position: 'relative', flexShrink: 0,
                    background: options[key] ? 'linear-gradient(90deg,var(--primary),var(--accent-cyan))' : 'rgba(255,255,255,0.1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <span style={{
                    position: 'absolute', top: '3px',
                    left: options[key] ? '22px' : '3px',
                    width: '18px', height: '18px', borderRadius: '50%',
                    background: 'white', transition: 'left 0.2s ease'
                  }} />
                </button>
              </div>
            ))}

            {/* Missing strategy */}
            <div style={{ marginTop: '0.75rem' }}>
              <label className="form-label" style={{ fontSize: '0.82rem' }}>
                Handle Missing Values
              </label>
              <select
                className="form-select"
                value={options.missing_strategy}
                onChange={(e) => setOptions(prev => ({ ...prev, missing_strategy: e.target.value }))}
                style={{ fontSize: '0.88rem' }}
                disabled={!options.fill_missing}
              >
                <option value="mean">Fill with Mean (numeric)</option>
                <option value="median">Fill with Median</option>
                <option value="mode">Fill with Mode</option>
                <option value="drop">Drop rows with nulls</option>
                <option value="empty">Replace with empty string</option>
              </select>
            </div>
          </div>

          {/* Transform Button */}
          <button
            className="btn btn-primary"
            onClick={handleTransform}
            disabled={!file || processing}
            style={{
              width: '100%', padding: '0.9rem',
              fontSize: '1rem', fontWeight: 700,
              background: file && !processing
                ? 'linear-gradient(135deg, var(--accent-purple), var(--primary))'
                : undefined,
              boxShadow: file && !processing ? '0 4px 20px rgba(139,92,246,0.4)' : undefined,
              opacity: !file ? 0.5 : 1
            }}
          >
            {processing ? (
              <>
                <RefreshCw size={18} className="spin" style={{ animation: 'spin 1s linear infinite' }} />
                {progress > 0 ? `Uploading... ${progress}%` : 'Transforming...'}
              </>
            ) : (
              <>
                <Sparkles size={18} /> Clean &amp; Transform CSV
              </>
            )}
          </button>
        </div>

        {/* ── RIGHT PANEL: Results ── */}
        {result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

            {/* Stats Banner */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '1rem'
            }}>
              {[
                { label: 'Original Rows', value: fmtNum(result.stats.original_rows), color: 'var(--text-secondary)' },
                { label: 'Cleaned Rows', value: fmtNum(result.stats.cleaned_rows), color: 'var(--accent-emerald)' },
                { label: 'Rows Removed', value: fmtNum(result.stats.rows_removed), color: result.stats.rows_removed > 0 ? 'var(--accent-amber)' : 'var(--text-muted)' },
                { label: 'Quality Score', value: `${qualityScore}%`, color: qualityScore >= 90 ? 'var(--accent-emerald)' : qualityScore >= 70 ? 'var(--accent-amber)' : 'var(--accent-rose)' },
              ].map(({ label, value, color }) => (
                <div key={label} className="glass-card" style={{ padding: '1rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color }}>{value}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.3rem', fontWeight: 600 }}>{label}</div>
                </div>
              ))}
            </div>

            {/* More stats row */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem'
            }}>
              {[
                { label: 'Missing Values Fixed', value: fmtNum(result.stats.missing_values_found) },
                { label: 'Duplicates Removed', value: fmtNum(result.stats.duplicates_removed) },
                { label: 'Outliers Removed', value: fmtNum(result.stats.outliers_removed) },
              ].map(({ label, value }) => (
                <div key={label} style={{
                  background: 'rgba(59,130,246,0.06)', border: '1px solid var(--border-glass)',
                  borderRadius: '10px', padding: '0.75rem', textAlign: 'center'
                }}>
                  <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{value}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Download Banner */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(16,185,129,0.12), rgba(6,182,212,0.08))',
              border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: '14px', padding: '1rem 1.25rem',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <CheckCircle size={22} style={{ color: '#10b981' }} />
                <div>
                  <p style={{ fontWeight: 700, fontSize: '0.95rem', color: '#10b981' }}>
                    Transformation Complete!
                  </p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    cleaned_{result.original_filename} is ready
                  </p>
                </div>
              </div>
              <button
                className="btn"
                onClick={handleDownload}
                style={{
                  background: 'linear-gradient(135deg,#10b981,#059669)',
                  color: 'white', padding: '0.6rem 1.2rem', fontSize: '0.88rem',
                  boxShadow: '0 4px 15px rgba(16,185,129,0.35)'
                }}
              >
                <Download size={16} /> Download
              </button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border-glass)', paddingBottom: '0' }}>
              {[
                { id: 'report', label: 'Transform Report', icon: <Sparkles size={14} /> },
                { id: 'columns', label: 'Column Stats', icon: <BarChart3 size={14} /> },
                { id: 'preview', label: 'Data Preview', icon: <Eye size={14} /> },
              ].map(({ id, label, icon }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.6rem 1rem', borderRadius: '8px 8px 0 0',
                    fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                    border: 'none',
                    background: activeTab === id
                      ? 'rgba(59,130,246,0.15)'
                      : 'transparent',
                    color: activeTab === id ? 'var(--primary)' : 'var(--text-muted)',
                    borderBottom: activeTab === id ? '2px solid var(--primary)' : '2px solid transparent',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {icon} {label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="glass-card" style={{ padding: '1.25rem', minHeight: '300px' }}>

              {/* ── Report Tab ── */}
              {activeTab === 'report' && (
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem' }}>
                    Applied Transformations
                  </h4>
                  {result.transformation_report.length === 0 ? (
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      <CheckCircle size={32} style={{ color: 'var(--accent-emerald)', marginBottom: '0.5rem' }} />
                      <p>No issues found — your data was already clean!</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {result.transformation_report.map((step, i) => (
                        <div key={i} style={{
                          display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                          padding: '0.85rem 1rem', borderRadius: '10px',
                          background: 'rgba(59,130,246,0.06)',
                          border: '1px solid rgba(59,130,246,0.15)',
                          animation: `fadeSlideIn 0.3s ease ${i * 0.07}s both`
                        }}>
                          <div style={{
                            width: '30px', height: '30px', borderRadius: '8px',
                            background: 'linear-gradient(135deg, var(--primary), var(--accent-cyan))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', flexShrink: 0
                          }}>
                            {stepIconMap[step.icon] || <ArrowRight size={15} />}
                          </div>
                          <div>
                            <p style={{ fontWeight: 700, fontSize: '0.9rem' }}>{step.step}</p>
                            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{step.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── Columns Tab ── */}
              {activeTab === 'columns' && (
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem' }}>
                    Column Statistics ({result.columns.length} columns)
                  </h4>
                  <div className="table-container">
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Column</th>
                          <th>Type</th>
                          <th>Nulls</th>
                          <th>Unique</th>
                          <th>Sample Values</th>
                          <th>Range</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.columns.map((col) => (
                          <tr key={col.name}>
                            <td style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>{col.name}</td>
                            <td>
                              <span style={{
                                fontSize: '0.75rem', padding: '0.2rem 0.5rem', borderRadius: '6px',
                                background: 'rgba(255,255,255,0.08)', color: dtypeColor(col.dtype)
                              }}>
                                {col.dtype}
                              </span>
                            </td>
                            <td style={{ color: col.null_count > 0 ? 'var(--accent-amber)' : 'var(--accent-emerald)' }}>
                              {col.null_count}
                            </td>
                            <td>{fmtNum(col.unique_count)}</td>
                            <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              {col.sample.join(' · ')}
                            </td>
                            <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                              {col.min !== undefined
                                ? `${col.min} – ${col.max}`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ── Preview Tab ── */}
              {activeTab === 'preview' && (
                <div>
                  <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem' }}>
                    Data Preview (first 10 rows)
                  </h4>
                  {result.preview.length > 0 ? (
                    <div className="table-container">
                      <table className="custom-table">
                        <thead>
                          <tr>
                            {Object.keys(result.preview[0]).map((col) => (
                              <th key={col}>{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {result.preview.map((row, i) => (
                            <tr key={i}>
                              {Object.values(row).map((val, j) => (
                                <td key={j} style={{ fontSize: '0.82rem', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {val === 'nan' || val === 'None' || val === '' ? (
                                    <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>—</span>
                                  ) : val}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p style={{ color: 'var(--text-muted)' }}>No preview data available.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Spin animation */}
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateX(-10px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .spin { animation: spin 1s linear infinite; }
      `}</style>
    </div>
  );
};

export default CSVTransformer;
