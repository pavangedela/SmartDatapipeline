import React, { useState } from 'react';
import { pipelineApi } from '../services/api';
import { PlusCircle, Sparkles, AlertCircle, CheckCircle } from 'lucide-react';

const CreatePipeline = ({ setActivePage, setSelectedPipelineId }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fileCount, setFileCount] = useState(3);
  const [expectedFiles, setExpectedFiles] = useState(['', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleFileCountChange = (count) => {
    const num = Math.max(1, Math.min(20, parseInt(count) || 1));
    setFileCount(num);
    const newFiles = [...expectedFiles];
    while (newFiles.length < num) {
      newFiles.push('');
    }
    setExpectedFiles(newFiles.slice(0, num));
  };

  const handleFileNameChange = (index, value) => {
    const updated = [...expectedFiles];
    updated[index] = value;
    setExpectedFiles(updated);
  };

  const applyPreset = (presetName, fileList, desc) => {
    setName(presetName);
    setDescription(desc);
    setFileCount(fileList.length);
    setExpectedFiles(fileList);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!name.trim()) {
      setError('Please enter a pipeline name.');
      return;
    }

    const validFiles = expectedFiles.map(f => f.trim()).filter(Boolean);
    if (validFiles.length < fileCount) {
      setError(`Please specify all ${fileCount} expected file names.`);
      return;
    }

    try {
      setLoading(true);
      const resp = await pipelineApi.createPipeline({
        name: name.trim(),
        description: description.trim(),
        expected_files: validFiles
      });

      setSuccess(true);
      const createdId = resp.data.pipeline.id;
      setTimeout(() => {
        setSelectedPipelineId(createdId);
        setActivePage('upload-files');
      }, 1200);

    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create pipeline. Check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '900px' }}>
      <div className="page-header">
        <div className="page-title">
          <h2>Create New Data Pipeline</h2>
          <p>Define dynamic expected files configuration. The pipeline will automatically start when all files arrive.</p>
        </div>
      </div>

      {/* Preset Quick Load Buttons */}
      <div className="glass-card" style={{ marginBottom: '1.5rem', background: 'rgba(59, 130, 246, 0.05)', borderColor: 'rgba(59, 130, 246, 0.2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', color: 'var(--accent-cyan)' }}>
          <Sparkles size={18} />
          <strong style={{ fontSize: '0.9rem' }}>Quick Preset Demonstrations (Domain-Agnostic):</strong>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
            onClick={() => applyPreset('Sales Data 2026', ['customers.csv', 'orders.csv', 'products.csv', 'payments.csv', 'inventory.csv'], 'Sales domain pipeline with 5 expected datasets')}
          >
            Sales Pipeline (5 files)
          </button>
          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
            onClick={() => applyPreset('University Data', ['students.csv', 'teachers.csv', 'attendance.csv', 'marks.csv'], 'University academic performance pipeline')}
          >
            University Pipeline (4 files)
          </button>
          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
            onClick={() => applyPreset('HR Analytics', ['employees.csv', 'departments.csv', 'salary.csv', 'attendance.csv'], 'HR payroll and attendance records')}
          >
            HR Pipeline (4 files)
          </button>
        </div>
      </div>

      {error && (
        <div style={{ background: 'rgba(244, 63, 94, 0.15)', border: '1px solid rgba(244, 63, 94, 0.3)', color: '#f43f5e', padding: '1rem', borderRadius: '12px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', color: '#10b981', padding: '1rem', borderRadius: '12px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <CheckCircle size={20} />
          <span>Pipeline configuration created successfully! Redirecting to Upload Files...</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="glass-card">
        <div className="form-group">
          <label className="form-label">Pipeline Name *</label>
          <input 
            type="text" 
            className="form-input" 
            placeholder="e.g. Sales Data 2026 or University Data" 
            value={name} 
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label">Description (Optional)</label>
          <textarea 
            className="form-textarea" 
            rows="2" 
            placeholder="Describe the purpose of this data pipeline..." 
            value={description} 
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Expected Number of Files *</label>
          <input 
            type="number" 
            min="1" 
            max="20" 
            className="form-input" 
            value={fileCount} 
            onChange={(e) => handleFileCountChange(e.target.value)}
            required
          />
        </div>

        <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-glass)' }}>
          <h4 style={{ fontSize: '1rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>Expected CSV File Names</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
            {expectedFiles.map((fname, index) => (
              <div key={index} className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  File #{index + 1} Name
                </label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder={`e.g. file_${index + 1}.csv`} 
                  value={fname} 
                  onChange={(e) => handleFileNameChange(index, e.target.value)}
                  required
                />
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setActivePage('my-pipelines')}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Creating Pipeline...' : 'Save Pipeline Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreatePipeline;
